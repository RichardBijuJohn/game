import { createServer } from 'node:http';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serverDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectDirectory = path.resolve(serverDirectory, '..');
const distDirectory = path.join(projectDirectory, 'dist');
const dataFile = process.env.LEADERBOARD_FILE || path.join(serverDirectory, 'data', 'lap-records.json');
const allowedTracks = new Set([
  'tokyo', 'mountain', 'desert', 'harbor', 'switchback',
  'coastline', 'canyon', 'neon', 'badlands', 'grandprix',
]);
const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};
const requestCounts = new Map();
let records = await loadRecords();
let writeQueue = Promise.resolve();

async function loadRecords() {
  try {
    const stored = JSON.parse(await readFile(dataFile, 'utf8'));
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) {
      throw new Error('Leaderboard data must be a JSON object.');
    }
    return stored;
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}

function sendJson(response, status, data) {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  response.end(JSON.stringify(data));
}

function rateLimit(request, response) {
  const now = Date.now();
  const key = request.socket.remoteAddress || 'unknown';
  const bucket = requestCounts.get(key);
  if (!bucket || now - bucket.startedAt >= 60000) {
    requestCounts.set(key, { startedAt: now, count: 1 });
    return false;
  }
  bucket.count += 1;
  if (bucket.count <= 90) return false;
  sendJson(response, 429, { error: 'Too many requests. Please try again in a minute.' });
  return true;
}

function readRequestBody(request) {
  return new Promise((resolve, reject) => {
    let body = '';
    let tooLarge = false;
    request.setEncoding('utf8');
    request.on('data', chunk => {
      if (tooLarge) return;
      if (body.length + chunk.length > 4096) tooLarge = true;
      else body += chunk;
    });
    request.on('end', () => {
      if (tooLarge) {
        reject(new Error('Request body is too large.'));
        return;
      }
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error('Request body must be valid JSON.'));
      }
    });
    request.on('error', reject);
  });
}

async function saveRecords() {
  writeQueue = writeQueue.catch(() => {}).then(async () => {
    await mkdir(path.dirname(dataFile), { recursive: true });
    const temporaryFile = `${dataFile}.tmp`;
    await writeFile(temporaryFile, JSON.stringify(records), 'utf8');
    await rename(temporaryFile, dataFile);
  });
  await writeQueue;
}

async function serveStatic(pathname, method, response) {
  const requestedPath = pathname === '/' ? 'index.html' : decodeURIComponent(pathname.slice(1));
  const filePath = path.resolve(distDirectory, requestedPath);
  if (!filePath.startsWith(`${distDirectory}${path.sep}`)) {
    sendJson(response, 400, { error: 'Invalid file path.' });
    return;
  }

  try {
    const content = await readFile(filePath);
    response.writeHead(200, {
      'content-type': mimeTypes[path.extname(filePath)] || 'application/octet-stream',
      'x-content-type-options': 'nosniff',
    });
    response.end(method === 'HEAD' ? undefined : content);
  } catch (error) {
    if (error.code === 'ENOENT' && path.extname(pathname) === '') {
      try {
        const index = await readFile(path.join(distDirectory, 'index.html'));
        response.writeHead(200, { 'content-type': mimeTypes['.html'] });
        response.end(method === 'HEAD' ? undefined : index);
        return;
      } catch (indexError) {
        if (indexError.code !== 'ENOENT') throw indexError;
      }
    } else if (error.code !== 'ENOENT') {
      throw error;
    }
    sendJson(response, 404, { error: 'Not found.' });
  }
}

const server = createServer(async (request, response) => {
  if (rateLimit(request, response)) return;
  const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
  const match = url.pathname.match(/^\/api\/tracks\/([a-z0-9-]+)\/records$/);

  if (match) {
    const trackId = match[1];
    if (!allowedTracks.has(trackId)) {
      sendJson(response, 404, { error: 'Track not found.' });
      return;
    }

    if (request.method === 'GET') {
      const trackRecords = Object.values(records[trackId] || {})
        .sort((a, b) => a.lapTime - b.lapTime)
        .slice(0, 50);
      sendJson(response, 200, { records: trackRecords });
      return;
    }

    if (request.method === 'POST') {
      let body;
      try {
        body = await readRequestBody(request);
      } catch (error) {
        sendJson(response, 400, { error: error.message });
        return;
      }

      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        sendJson(response, 400, { error: 'Request body must be a JSON object.' });
        return;
      }

      const playerId = typeof body.playerId === 'string' ? body.playerId : '';
      const playerName = typeof body.playerName === 'string' ? body.playerName.trim() : '';
      const lapTime = Number(body.lapTime);
      if (!/^[\w-]{16,64}$/.test(playerId)
        || !playerName
        || playerName.length > 14
        || /[\u0000-\u001f\u007f]/.test(playerName)
        || !Number.isFinite(lapTime)
        || lapTime < 5
        || lapTime > 600) {
        sendJson(response, 400, {
          error: 'Provide a valid player id, name (1–14 characters), and lap time (5–600 seconds).',
        });
        return;
      }

      const trackRecords = records[trackId] || {};
      const previous = trackRecords[playerId];
      const isPersonalBest = !previous || lapTime < previous.lapTime;
      if (isPersonalBest) {
        records[trackId] = {
          ...trackRecords,
          [playerId]: {
            playerId,
            playerName,
            lapTime: Number(lapTime.toFixed(3)),
            updatedAt: new Date().toISOString(),
          },
        };
        try {
          await saveRecords();
        } catch (error) {
          records[trackId] = trackRecords;
          console.error('Unable to persist leaderboard record:', error);
          sendJson(response, 500, { error: 'Could not save this lap record. Please try again.' });
          return;
        }
      } else if (playerName !== previous.playerName) {
        records[trackId] = {
          ...trackRecords,
          [playerId]: { ...previous, playerName },
        };
        try {
          await saveRecords();
        } catch (error) {
          records[trackId] = trackRecords;
          console.error('Unable to persist leaderboard name update:', error);
          sendJson(response, 500, { error: 'Could not update this leaderboard entry.' });
          return;
        }
      }

      const leaderboard = Object.values(records[trackId])
        .sort((a, b) => a.lapTime - b.lapTime)
        .slice(0, 50);
      sendJson(response, 200, {
        isPersonalBest,
        record: records[trackId][playerId],
        rank: leaderboard.findIndex(record => record.playerId === playerId) + 1,
        records: leaderboard,
      });
      return;
    }

    response.setHeader('allow', 'GET, POST');
    sendJson(response, 405, { error: 'Method not allowed.' });
    return;
  }

  if (url.pathname.startsWith('/api/')) {
    sendJson(response, 404, { error: 'API route not found.' });
    return;
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    sendJson(response, 405, { error: 'Method not allowed.' });
    return;
  }

  try {
    await serveStatic(url.pathname, request.method, response);
  } catch (error) {
    console.error('Unable to serve static file:', error);
    sendJson(response, 500, { error: 'Could not serve this page.' });
  }
});

const port = Number(process.env.PORT || 3001);
server.listen(port, '0.0.0.0', () => {
  console.log(`Drift Legends leaderboard server listening on port ${port}`);
});
