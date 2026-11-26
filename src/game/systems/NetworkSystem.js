/**
 * PeerJS multiplayer — star topology.
 * Host's PeerJS id = 'driftlegends-' + roomCode.
 * Clients connect to host; host relays game state.
 */
const PREFIX = 'driftlegends-';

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
    this._roomCode = this._code();
    return new Promise((resolve, reject) => {
      this.peer = new Peer(PREFIX + this._roomCode);
      this.peer.on('open', id => {
        this._myId = id;
        this.players.set(id, { id, name: this.playerName, carId: null, carColor: null, isHost: true });
        this._emit('room-update', this._snap());
        resolve(this._roomCode);
      });
      this.peer.on('connection', conn => this._accept(conn));
      this.peer.on('error', reject);
    });
  }

  async joinRoom(code) {
    const Peer = (await import('peerjs')).default;
    this._host = false;
    this._roomCode = code.toUpperCase().trim();
    return new Promise((resolve, reject) => {
      this.peer = new Peer();
      this.peer.on('open', id => {
        this._myId = id;
        const conn = this.peer.connect(PREFIX + this._roomCode, { reliable: true });
        this.hostConn = conn;
        conn.on('open', () => { conn.send({ t: 'join', name: this.playerName }); resolve(); });
        conn.on('data', d => this._clientMsg(d));
        conn.on('close', () => this._emit('disconnected'));
        conn.on('error', reject);
      });
      this.peer.on('error', err => {
        if (err.type === 'peer-unavailable') reject(new Error('Room not found'));
        else reject(err);
      });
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
    this.connections.forEach(c => c.close());
    if (this.hostConn) this.hostConn.close();
    this.peer?.destroy();
    this._listeners = {};
    this.players.clear();
    this.connections.clear();
  }

  get isHost() { return this._host; }
  get roomCode() { return this._roomCode; }
  get myId() { return this._myId; }
  get settings() { return { ...this._settings }; }
  get playerList() { return Array.from(this.players.values()); }
}
