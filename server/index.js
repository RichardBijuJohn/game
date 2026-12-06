import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serverDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectDirectory = path.resolve(serverDirectory, '..');
const distDirectory = path.join(projectDirectory, 'dist');
const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

function sendJson(response, status, data) {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  response.end(JSON.stringify(data));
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
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    sendJson(response, 405, { error: 'Method not allowed.' });
    return;
  }

  try {
    const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
    await serveStatic(url.pathname, request.method, response);
  } catch (error) {
    console.error('Unable to serve static file:', error);
    sendJson(response, 500, { error: 'Could not serve this page.' });
  }
});

const port = Number(process.env.PORT || 3001);
server.listen(port, '0.0.0.0', () => {
  console.log(`Drift Legends static server listening on port ${port}`);
});
