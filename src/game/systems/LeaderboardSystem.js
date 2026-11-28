const API_BASE = import.meta.env.VITE_LEADERBOARD_API_URL || '/api';
const DRIVER_ID_KEY = 'drift-legends-driver-id';
const NAME_KEY = 'drift-legends-name';

export function getDriverProfile() {
  let playerId = localStorage.getItem(DRIVER_ID_KEY);
  if (!playerId) {
    playerId = crypto.randomUUID();
    localStorage.setItem(DRIVER_ID_KEY, playerId);
  }

  let playerName = localStorage.getItem(NAME_KEY);
  if (!playerName) {
    playerName = `Racer_${Math.floor(100 + Math.random() * 900)}`;
    localStorage.setItem(NAME_KEY, playerName);
  }

  return { playerId, playerName };
}

async function request(path, options) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, options);
  } catch (error) {
    throw new Error('Global records are unavailable. Check your connection and try again.', { cause: error });
  }

  let data;
  try {
    data = await response.json();
  } catch (error) {
    throw new Error('The records server returned an invalid response.', { cause: error });
  }
  if (!response.ok) throw new Error(data.error || `Records request failed (${response.status}).`);
  return data;
}

export async function getTrackRecords(trackId) {
  const data = await request(`/tracks/${encodeURIComponent(trackId)}/records`);
  if (!Array.isArray(data.records)) throw new Error('The records server returned an invalid leaderboard.');
  return data.records;
}

export function submitLapRecord(trackId, lapTime) {
  const profile = getDriverProfile();
  return request(`/tracks/${encodeURIComponent(trackId)}/records`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...profile, lapTime }),
  });
}
