/**
 * PeerJS multiplayer — star topology.
 * Host's PeerJS id = 'driftlegends-' + roomCode.
 * Clients connect to host; host relays game state.
 */
const PREFIX = 'driftlegends-';
const SIGNALING_TIMEOUT_MS = 15000;

export default class NetworkSystem {
  constructor(playerName) {
    this.playerName = playerName || 'Player';
    this.peer = null;
    this.connections = new Map();
    this._host = false;
    this._roomCode = null;
    this.hostConn = null;
    this.players = new Map();
    this._myId = null;
    this._listeners = {};
    this._settings = { laps: 3, trackId: 'tokyo', customTrack: null };
  }

  /* ─── event bus ─── */
  on(evt, fn) { (this._listeners[evt] ??= []).push(fn); return this; }
  off(evt, fn) { const a = this._listeners[evt]; if (a) this._listeners[evt] = a.filter(f => f !== fn); }
  _emit(evt, d) { (this._listeners[evt] || []).forEach(fn => fn(d)); }

  /* ─── helpers ─── */
  _code() {
    const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    return Array.from({ length: 6 }, () => c[Math.floor(Math.random() * c.length)]).join('');
  }

  _snap() { return { players: this.playerList, settings: { ...this._settings } }; }

  /* ─── room lifecycle ─── */
  async createRoom() {
    const Peer = (await import('peerjs')).default;
    this._host = true;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      this._roomCode = this._code();
      this.peer = new Peer(PREFIX + this._roomCode);
      this.peer.on('connection', conn => this._accept(conn));

      try {
        this._myId = await this._waitForPeerOpen(this.peer);
        this.players.set(this._myId, {
          id: this._myId,
          name: this.playerName,
          carId: null,
          carColor: null,
          isHost: true,
        });
        this._emit('room-update', this._snap());
        return this._roomCode;
      } catch (error) {
        this.peer.destroy();
        this.peer = null;
        if (error.type !== 'unavailable-id' || attempt === 2) {
          this._host = false;
          this._roomCode = null;
          throw error;
        }
      }
    }

    throw new Error('Could not reserve a room code. Please try again.');
  }

  async joinRoom(code) {
    const Peer = (await import('peerjs')).default;
    this._host = false;
    this._roomCode = code.toUpperCase().trim();
    if (!/^[A-Z0-9]{6}$/.test(this._roomCode)) {
      throw new Error('Room codes must contain 6 letters or numbers.');
    }

    this.peer = new Peer();
    await this._waitForPeerOpen(this.peer);
    this._myId = this.peer.id;

    return new Promise((resolve, reject) => {
      let settled = false;
      const timeout = setTimeout(() => {
        fail(new Error('Timed out connecting to the room. Check the code and try again.'));
      }, SIGNALING_TIMEOUT_MS);
      const cleanup = () => {
        clearTimeout(timeout);
        this.peer.off('error', onPeerError);
        this.hostConn.off('error', onConnectionError);
        this.hostConn.off('close', onConnectionClose);
      };
      const fail = error => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(error);
      };
      const onPeerError = error => {
        fail(error.type === 'peer-unavailable'
          ? new Error('Room not found. Check the code and try again.')
          : error);
      };
      const onConnectionError = error => {
        if (settled) this._emit('network-error', error);
        else onPeerError(error);
      };
      const onConnectionClose = () => {
        if (settled) this._emit('disconnected');
        else fail(new Error('Could not connect to that room. Check the code and try again.'));
      };

      this.hostConn = this.peer.connect(PREFIX + this._roomCode, { reliable: true });
      this.peer.on('error', onPeerError);
      this.hostConn.on('error', onConnectionError);
      this.hostConn.on('close', onConnectionClose);
      this.hostConn.on('data', data => {
        this._clientMsg(data);
        if (!settled && data.t === 'room-update') {
          settled = true;
          cleanup();
          this.peer.on('error', error => this._emit('network-error', error));
          this.hostConn.on('error', error => this._emit('network-error', error));
          this.hostConn.on('close', () => this._emit('disconnected'));
          resolve();
        } else if (!settled && data.t === 'join-error') {
          fail(new Error(data.message || 'Could not join this room.'));
        }
      });
      this.hostConn.on('open', () => {
        if (settled) return;
        this.hostConn.send({ t: 'join', name: this.playerName });
      });
    });
  }

  _waitForPeerOpen(peer) {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        cleanup();
        reject(new Error('Timed out reaching the matchmaking server. Check your internet connection and try again.'));
      }, SIGNALING_TIMEOUT_MS);
      const cleanup = () => {
        clearTimeout(timeout);
        peer.off('open', onOpen);
        peer.off('error', onError);
      };
      const onOpen = id => {
        cleanup();
        peer.on('error', error => this._emit('network-error', error));
        resolve(id);
      };
      const onError = error => {
        cleanup();
        reject(error);
      };

      peer.on('open', onOpen);
      peer.on('error', onError);
    });
  }

  _accept(conn) {
    this.connections.set(conn.peer, conn);
    conn.on('data', d => this._hostMsg(conn, d));
    conn.on('close', () => this._drop(conn.peer));
  }

  /* ─── host message handler ─── */
  _hostMsg(conn, d) {
    switch (d.t) {
      case 'join': {
        if (!this.players.has(conn.peer) && this.players.size >= 6) {
          conn.send({ t: 'join-error', message: 'This room is full.' });
          break;
        }
        const p = { id: conn.peer, name: d.name, carId: null, carColor: null, isHost: false };
        this.players.set(conn.peer, p);
        this._emit('player-joined', p);
        this._bcast();
        break;
      }
      case 'car': {
        const p = this.players.get(conn.peer);
        if (p) { p.carId = d.carId; p.carColor = d.carColor; }
        this._bcast();
        break;
      }
      case 'state':
        d.id = conn.peer;
        this._relay(d, conn.peer);
        this._emit('game-state', d);
        break;
      case 'finish':
        d.id = conn.peer;
        this._relay(d, conn.peer);
        this._emit('race-finish', d);
        break;
    }
  }

  /* ─── client message handler ─── */
  _clientMsg(d) {
    switch (d.t) {
      case 'room-update':
        this.players = new Map(d.players.map(p => [p.id, p]));
        this._settings = d.settings;
        this._emit('room-update', d);
        break;
      case 'game-start':
        this._emit('game-start', d);
        break;
      case 'state':
        this._emit('game-state', d);
        break;
      case 'finish':
        this._emit('race-finish', d);
        break;
      case 'join-error':
        this._emit('join-error', d);
        break;
    }
  }

  /* ─── broadcast helpers ─── */
  _relay(data, exclude) {
    this.connections.forEach((c, id) => { if (id !== exclude) c.send(data); });
  }
  _bcast() {
    const snap = { t: 'room-update', ...this._snap() };
    this.connections.forEach(c => c.send(snap));
    this._emit('room-update', snap);
  }

  /* ─── public API ─── */
  sendState(obj) {
    const msg = { t: 'state', id: this._myId, ...obj };
    if (this._host) this._relay(msg);
    else this.hostConn?.send(msg);
  }

  updateMyInfo(carId, carColor) {
    if (this._host) {
      const p = this.players.get(this._myId);
      if (p) { p.carId = carId; p.carColor = carColor; }
      this._bcast();
    } else {
      this.hostConn?.send({ t: 'car', carId, carColor });
    }
  }

  updateSettings(patch) {
    if (!this._host) return;
    Object.assign(this._settings, patch);
    this._bcast();
  }

  startGame() {
    if (!this._host) return;
    const msg = { t: 'game-start', players: this.playerList, settings: { ...this._settings } };
    this.connections.forEach(c => c.send(msg));
    this._emit('game-start', msg);
  }

  sendFinish(finishTime, lapTimes) {
    const msg = { t: 'finish', id: this._myId, name: this.playerName, finishTime, lapTimes };
    if (this._host) this._relay(msg);
    else this.hostConn?.send(msg);
    this._emit('race-finish', msg);
  }

  _drop(id) {
    this.players.delete(id);
    this.connections.delete(id);
    this._emit('player-left', { id });
    if (this._host) this._bcast();
  }

  destroy() {
    const connections = Array.from(this.connections.values());
    const hostConn = this.hostConn;
    const peer = this.peer;
    this._listeners = {};
    this.players.clear();
    this.connections.clear();
    this.peer = null;
    this.hostConn = null;
    this._myId = null;
    this._roomCode = null;
    this._host = false;
    connections.forEach(connection => connection.close());
    hostConn?.close();
    peer?.destroy();
  }

  get isHost() { return this._host; }
  get roomCode() { return this._roomCode; }
  get myId() { return this._myId; }
  get settings() { return { ...this._settings }; }
  get playerList() { return Array.from(this.players.values()); }
}
