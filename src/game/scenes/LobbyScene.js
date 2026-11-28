import Phaser from 'phaser';
import NetworkSystem from '../systems/NetworkSystem.js';
import { CAR_DEFS } from '../data/cars.js';
import { TRACK_PRESETS } from '../systems/TrackSystem.js';
import { getSharedAudio } from '../systems/AudioSystem.js';

const PALETTE = {
  ink: 0x090c12,
  panel: 0x121925,
  panelBorder: 0x222e42,
  orange: 0xff6b35,
  cyan: 0x37e5dc,
  gold: 0xffd166,
  green: 0x00e676,
  red: 0xff273f,
  text: '#edf3ff',
  muted: '#8390a8',
};

export default class LobbyScene extends Phaser.Scene {
  constructor() {
    super('LobbyScene');
  }

  init(data) {
    this.carDef = data?.carDef || CAR_DEFS[0];
    this.carColor = data?.carColor !== undefined ? data.carColor : this.carDef.color;
    this.network = data?.network || null;
    this.phase = this.network ? 2 : 1;
    this.joinCode = '';
    this.isJoiningCode = false;
    this.connectionPending = false;
    this.customWaypoints = [];
    this.loopClosed = false;
  }

  create() {
    this.audio = getSharedAudio();
    this.input.on('pointerdown', () => this.audio.unlock());
    this.input.keyboard.on('keydown', () => this.audio.unlock());

    this.cameras.main.setBackgroundColor(PALETTE.ink);

    // Player name management
    const storedName = localStorage.getItem('drift-legends-name');
    if (storedName) {
      this.playerName = storedName;
    } else {
      this.playerName = 'Racer_' + Phaser.Math.Between(100, 999);
      localStorage.setItem('drift-legends-name', this.playerName);
    }

    // Background decoration
    this.createBackground();

    // Containers for the two phases
    this.phase1Container = this.add.container(0, 0);
    this.phase2Container = this.add.container(0, 0);

    this.createPhase1();
    this.createPhase2();

    // Keyboard handler for join code input
    this.input.keyboard.on('keydown', (event) => this.handleGlobalKey(event));

    // If already have an active network (e.g. rematch from ResultsScene)
    if (this.network) {
      this.switchToPhase2();
      this.network.updateMyInfo(this.carDef.id, this.carColor);
      this.setupNetworkListeners();
    } else {
      this.switchToPhase1();
    }
  }

  createBackground() {
    // Subtle star dust particles
    for (let i = 0; i < 24; i += 1) {
      const x = Phaser.Math.Between(0, 1280);
      const y = Phaser.Math.Between(0, 720);
      this.add.circle(x, y, Phaser.Math.FloatBetween(1, 2), 0x223249, Phaser.Math.FloatBetween(0.2, 0.45));
    }
  }

  /* ═════════════════════════════════════════════════════════════════════
     PHASE 1: ROOM SELECTION
     ═════════════════════════════════════════════════════════════════════ */
  createPhase1() {
    // Title
    const title = this.add.text(640, 80, 'MULTIPLAYER', {
      fontFamily: 'Barlow Condensed',
      fontSize: '52px',
      fontStyle: '800',
      color: PALETTE.text,
      letterSpacing: 4,
    }).setOrigin(0.5);

    // Player Name row
    this.playerNameText = this.add.text(640, 140, `PLAYER: ${this.playerName}`, {
      fontFamily: 'DM Mono',
      fontSize: '16px',
      color: PALETTE.text,
      letterSpacing: 1,
    }).setOrigin(0.5);

    const editNameBtn = this.add.text(640 + 130, 140, '[EDIT]', {
      fontFamily: 'DM Mono',
      fontSize: '13px',
      color: '#37e5dc',
    }).setOrigin(0, 0.5).setInteractive({ useHandCursor: true });

    editNameBtn.on('pointerdown', () => this.promptEditName());

    // Selected car indicator
    const carInfo = this.add.text(640, 175, `CAR: ${this.carDef.name.toUpperCase()}`, {
      fontFamily: 'DM Mono',
      fontSize: '13px',
      color: PALETTE.muted,
      letterSpacing: 1,
    }).setOrigin(0.5);

    // Initial buttons container (CREATE / JOIN)
    this.p1ButtonsContainer = this.add.container(0, 0);

    // CREATE ROOM button (orange, 260x56)
    const createBtn = this.add.rectangle(640, 275, 260, 56, PALETTE.orange)
      .setInteractive({ useHandCursor: true });
    const createText = this.add.text(640, 275, 'CREATE ROOM', {
      fontFamily: 'Barlow Condensed',
      fontSize: '24px',
      fontStyle: '700',
      color: '#090c12',
      letterSpacing: 2,
    }).setOrigin(0.5);
    this.createRoomBtn = createBtn;
    this.createRoomText = createText;

    createBtn.on('pointerover', () => {
      createBtn.setFillStyle(0xff895d);
      this.audio.ui();
    });
    createBtn.on('pointerout', () => createBtn.setFillStyle(PALETTE.orange));
    createBtn.on('pointerdown', () => this.handleCreateRoom());

    // JOIN ROOM button (cyan-tinted, 260x56)
    const joinBtn = this.add.rectangle(640, 355, 260, 56, PALETTE.panel)
      .setStrokeStyle(2, PALETTE.cyan)
      .setInteractive({ useHandCursor: true });
    const joinText = this.add.text(640, 355, 'JOIN ROOM', {
      fontFamily: 'Barlow Condensed',
      fontSize: '24px',
      fontStyle: '700',
      color: '#37e5dc',
      letterSpacing: 2,
    }).setOrigin(0.5);
    this.joinRoomBtn = joinBtn;
    this.joinRoomText = joinText;

    joinBtn.on('pointerover', () => {
      joinBtn.setFillStyle(0x1a2e3d);
      this.audio.ui();
    });
    joinBtn.on('pointerout', () => joinBtn.setFillStyle(PALETTE.panel));
    joinBtn.on('pointerdown', () => this.showJoinCodeInput());

    this.p1ButtonsContainer.add([createBtn, createText, joinBtn, joinText]);

    // 6-box room code input container (initially hidden)
    this.joinInputContainer = this.add.container(0, 0).setVisible(false);
    this.createJoinCodeBoxes();

    // Status / Loading / Error label
    this.statusText = this.add.text(640, 480, '', {
      fontFamily: 'DM Mono',
      fontSize: '15px',
      color: '#ffd166',
      wordWrap: { width: 760 },
    }).setOrigin(0.5);

    // '← BACK' button → GarageScene (pass back carDef/carColor)
    const backBtn = this.add.text(70, 660, '← BACK', {
      fontFamily: 'Barlow Condensed',
      fontSize: '22px',
      fontStyle: '600',
      color: PALETTE.muted,
      letterSpacing: 2,
    }).setOrigin(0, 0.5).setInteractive({ useHandCursor: true });
    this.backBtn = backBtn;

    backBtn.on('pointerover', () => {
      backBtn.setColor(PALETTE.text);
      this.audio.ui();
    });
    backBtn.on('pointerout', () => backBtn.setColor(PALETTE.muted));
    backBtn.on('pointerdown', () => {
      this.audio.ui();
      if (this.network) {
        this.network.destroy();
        this.network = null;
      }
      this.scene.start('GarageScene', { carDef: this.carDef, carColor: this.carColor });
    });

    this.phase1Container.add([
      title,
      this.playerNameText,
      editNameBtn,
      carInfo,
      this.p1ButtonsContainer,
      this.joinInputContainer,
      this.statusText,
      backBtn,
    ]);
  }

  createJoinCodeBoxes() {
    const hint = this.add.text(640, 240, 'ENTER 6-CHARACTER ROOM CODE', {
      fontFamily: 'DM Mono',
      fontSize: '14px',
      color: PALETTE.muted,
      letterSpacing: 1,
    }).setOrigin(0.5);

    this.codeBoxes = [];
    this.codeBoxTexts = [];
    const boxW = 46;
    const boxH = 54;
    const gap = 10;
    const totalW = 6 * boxW + 5 * gap;
    const startX = 640 - totalW / 2 + boxW / 2;
    const y = 300;

    for (let i = 0; i < 6; i += 1) {
      const bx = startX + i * (boxW + gap);
      const bg = this.add.rectangle(bx, y, boxW, boxH, PALETTE.panel)
        .setStrokeStyle(1, PALETTE.panelBorder);
      const txt = this.add.text(bx, y, '', {
        fontFamily: 'Barlow Condensed',
        fontSize: '32px',
        fontStyle: '700',
        color: '#37e5dc',
      }).setOrigin(0.5);

      this.codeBoxes.push(bg);
      this.codeBoxTexts.push(txt);
      this.joinInputContainer.add([bg, txt]);
    }

    // Cancel input button
    const cancelBtn = this.add.text(640, 375, 'CANCEL', {
      fontFamily: 'DM Mono',
      fontSize: '13px',
      color: PALETTE.muted,
      letterSpacing: 1,
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    cancelBtn.on('pointerover', () => cancelBtn.setColor(PALETTE.text));
    cancelBtn.on('pointerout', () => cancelBtn.setColor(PALETTE.muted));
    cancelBtn.on('pointerdown', () => this.hideJoinCodeInput());

    this.joinInputContainer.add([hint, cancelBtn]);
  }

  showJoinCodeInput() {
    this.audio.ui();
    this.isJoiningCode = true;
    this.joinCode = '';
    this.updateJoinCodeDisplay();
    this.p1ButtonsContainer.setVisible(false);
    this.joinInputContainer.setVisible(true);
    this.statusText.setText('');
  }

  hideJoinCodeInput() {
    this.audio.ui();
    this.isJoiningCode = false;
    this.joinCode = '';
    this.joinInputContainer.setVisible(false);
    this.p1ButtonsContainer.setVisible(true);
    this.statusText.setText('');
  }

  updateJoinCodeDisplay() {
    for (let i = 0; i < 6; i += 1) {
      const char = this.joinCode[i] || '';
      this.codeBoxTexts[i].setText(char);
      if (i === this.joinCode.length) {
        this.codeBoxes[i].setStrokeStyle(2, PALETTE.cyan);
      } else if (i < this.joinCode.length) {
        this.codeBoxes[i].setStrokeStyle(1, 0x475569);
      } else {
        this.codeBoxes[i].setStrokeStyle(1, PALETTE.panelBorder);
      }
    }
  }

  handleGlobalKey(event) {
    if (this.phase !== 1 || !this.isJoiningCode) return;

    if (event.key === 'Backspace') {
      if (this.joinCode.length > 0) {
        this.audio.ui();
        this.joinCode = this.joinCode.slice(0, -1);
        this.updateJoinCodeDisplay();
      }
    } else if (event.key === 'Escape') {
      this.hideJoinCodeInput();
    } else if (/^[a-zA-Z0-9]$/.test(event.key) && this.joinCode.length < 6) {
      this.audio.ui();
      this.joinCode += event.key.toUpperCase();
      this.updateJoinCodeDisplay();
      if (this.joinCode.length === 6) {
        this.handleJoinRoom(this.joinCode);
      }
    }
  }

  promptEditName() {
    const entered = window.prompt('Enter your racer name:', this.playerName);
    if (entered && entered.trim()) {
      this.playerName = entered.trim().slice(0, 14);
      localStorage.setItem('drift-legends-name', this.playerName);
      this.playerNameText.setText(`PLAYER: ${this.playerName}`);
      this.audio.ui();
    }
  }

  async handleCreateRoom() {
    if (this.connectionPending || this.phase !== 1) return;
    this.audio.ui();
    this.setConnectionPending(true, 'CREATING ROOM...');
    this.statusText.setColor('#ffd166').setText('CREATING ROOM...');
    const network = new NetworkSystem(this.playerName);
    this.network = network;
    try {
      await network.createRoom();
      network.updateMyInfo(this.carDef.id, this.carColor);
      this.setupNetworkListeners();
      this.switchToPhase2();
    } catch (err) {
      network.destroy();
      if (this.network === network) this.network = null;
      this.statusText.setColor('#ff4757').setText(`Could not create room: ${this.getNetworkErrorMessage(err)}`);
    } finally {
      if (this.phase === 1) this.setConnectionPending(false);
    }
  }

  async handleJoinRoom(code) {
    if (this.connectionPending || this.phase !== 1) return;
    this.setConnectionPending(true, 'CONNECTING...');
    this.statusText.setColor('#ffd166').setText(`CONNECTING TO ROOM ${code}...`);
    const network = new NetworkSystem(this.playerName);
    this.network = network;
    try {
      await network.joinRoom(code);
      network.updateMyInfo(this.carDef.id, this.carColor);
      this.setupNetworkListeners();
      this.switchToPhase2();
    } catch (err) {
      network.destroy();
      if (this.network === network) this.network = null;
      this.statusText.setColor('#ff4757').setText(this.getNetworkErrorMessage(err));
      this.joinCode = '';
      this.updateJoinCodeDisplay();
    } finally {
      if (this.phase === 1) this.setConnectionPending(false);
    }
  }

  setConnectionPending(pending, message = '') {
    this.connectionPending = pending;
    if (pending) {
      this.createRoomBtn.disableInteractive().setFillStyle(0x334155);
      this.joinRoomBtn.disableInteractive().setStrokeStyle(2, 0x334155);
      this.backBtn.disableInteractive();
      this.createRoomText.setText(message);
      this.joinRoomText.setColor(PALETTE.muted);
      return;
    }

    this.createRoomBtn.setInteractive({ useHandCursor: true }).setFillStyle(PALETTE.orange);
    this.joinRoomBtn.setInteractive({ useHandCursor: true }).setStrokeStyle(2, PALETTE.cyan);
    this.backBtn.setInteractive({ useHandCursor: true });
    this.createRoomText.setText('CREATE ROOM');
    this.joinRoomText.setColor('#37e5dc');
  }

  getNetworkErrorMessage(error) {
    if (error?.type === 'network' || error?.type === 'socket-error' || error?.type === 'socket-closed') {
      return 'Matchmaking server unavailable. Check your internet connection and retry.';
    }
    return error?.message || 'Matchmaking failed. Please try again.';
  }

  /* ═════════════════════════════════════════════════════════════════════
     PHASE 2: IN-ROOM LOBBY
     ═════════════════════════════════════════════════════════════════════ */
  createPhase2() {
    // Room code displayed large: 'ROOM: ABCDEF' in Barlow Condensed 36px, with 'COPY' text button
    this.roomCodeText = this.add.text(80, 50, 'ROOM: ------', {
      fontFamily: 'Barlow Condensed',
      fontSize: '36px',
      fontStyle: '800',
      color: PALETTE.text,
      letterSpacing: 2,
    });

    this.copyBtn = this.add.text(370, 58, '[COPY]', {
      fontFamily: 'DM Mono',
      fontSize: '14px',
      color: '#37e5dc',
    }).setInteractive({ useHandCursor: true });

    this.copyBtn.on('pointerdown', () => {
      this.audio.ui();
      if (this.network?.roomCode) {
        navigator.clipboard?.writeText(this.network.roomCode);
        this.copyBtn.setText('[COPIED!]');
        this.time.delayedCall(1500, () => this.copyBtn.setText('[COPY]'));
      }
    });

    // Left side: Player List Panel
    this.createPlayerListPanel();

    // Right side: Host settings panel
    this.createSettingsPanel();

    // Bottom controls
    this.createPhase2BottomControls();

    // Custom track drawing modal
    this.createCustomTrackModal();
    this.roomStatusText = this.add.text(640, 695, '', {
      fontFamily: 'DM Mono',
      fontSize: '11px',
      color: '#ff4757',
      wordWrap: { width: 720 },
    }).setOrigin(0.5);

    this.phase2Container.add([
      this.roomCodeText,
      this.copyBtn,
      this.playerListPanel,
      this.settingsPanel,
      this.p2BottomControls,
      this.customTrackModal,
      this.roomStatusText,
    ]);
  }

  createPlayerListPanel() {
    this.playerListPanel = this.add.container(80, 110);

    const bg = this.add.rectangle(0, 0, 480, 460, PALETTE.panel)
      .setOrigin(0)
      .setStrokeStyle(1, PALETTE.panelBorder);

    this.playerListTitle = this.add.text(24, 20, 'PLAYERS (0/6)', {
      fontFamily: 'Barlow Condensed',
      fontSize: '22px',
      fontStyle: '700',
      color: PALETTE.muted,
      letterSpacing: 1.5,
    });

    this.playerRowsContainer = this.add.container(24, 60);

    this.playerListPanel.add([bg, this.playerListTitle, this.playerRowsContainer]);
  }

  createSettingsPanel() {
    this.settingsPanel = this.add.container(600, 110);

    const bg = this.add.rectangle(0, 0, 600, 460, PALETTE.panel)
      .setOrigin(0)
      .setStrokeStyle(1, PALETTE.panelBorder);

    const title = this.add.text(28, 20, 'RACE SETTINGS', {
      fontFamily: 'Barlow Condensed',
      fontSize: '22px',
      fontStyle: '700',
      color: PALETTE.muted,
      letterSpacing: 1.5,
    });

    // Host Interactive Controls Container
    this.hostControls = this.add.container(28, 60);

    // Laps selection row: [1] [2] [3] [5] [10]
    const lapsLabel = this.add.text(0, 10, 'LAPS', {
      fontFamily: 'DM Mono',
      fontSize: '13px',
      color: PALETTE.muted,
    });

    this.lapButtons = [];
    const lapValues = [1, 2, 3, 5, 10];
    lapValues.forEach((val, i) => {
      const bx = 80 + i * 50;
      const btn = this.add.rectangle(bx, 18, 40, 32, PALETTE.ink)
        .setStrokeStyle(1, PALETTE.panelBorder)
        .setInteractive({ useHandCursor: true });
      const txt = this.add.text(bx, 18, String(val), {
        fontFamily: 'DM Mono',
        fontSize: '14px',
        color: PALETTE.text,
      }).setOrigin(0.5);

      btn.on('pointerdown', () => {
        if (!this.network?.isHost) return;
        this.audio.ui();
        this.network.updateSettings({ laps: val });
        this.updateSettingsUI();
      });

      this.lapButtons.push({ btn, txt, val });
      this.hostControls.add([btn, txt]);
    });

    // Track selection row: [Tokyo Docks] [Mountain Pass] [Desert Sprint] [Draw Custom]
    const trackLabel = this.add.text(0, 80, 'TRACK', {
      fontFamily: 'DM Mono',
      fontSize: '13px',
      color: PALETTE.muted,
    });

    this.trackButtons = [];
    const trackOptions = [
      ...TRACK_PRESETS,
      { id: 'custom', name: 'Draw Custom' },
    ];

    trackOptions.forEach((opt, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const bx = col * 260 + 120;
      const by = 80 + row * 46 + 18;

      const btn = this.add.rectangle(bx, by, 230, 36, PALETTE.ink)
        .setStrokeStyle(1, PALETTE.panelBorder)
        .setInteractive({ useHandCursor: true });
      const txt = this.add.text(bx, by, opt.name, {
        fontFamily: 'Barlow Condensed',
        fontSize: '18px',
        color: PALETTE.text,
        letterSpacing: 1,
      }).setOrigin(0.5);

      btn.on('pointerdown', () => {
        if (!this.network?.isHost) return;
        this.audio.ui();
        if (opt.id === 'custom') {
          this.openCustomTrackEditor();
        } else {
          this.network.updateSettings({ trackId: opt.id, customTrack: null });
          this.updateSettingsUI();
        }
      });

      this.trackButtons.push({ btn, txt, opt });
      this.hostControls.add([btn, txt]);
    });

    // Non-host read-only view container
    this.clientReadOnly = this.add.container(28, 60).setVisible(false);
    this.clientLapsText = this.add.text(0, 14, 'LAPS: 3', {
      fontFamily: 'DM Mono',
      fontSize: '16px',
      color: PALETTE.text,
    });
    this.clientTrackText = this.add.text(0, 60, 'TRACK: Tokyo Docks', {
      fontFamily: 'DM Mono',
      fontSize: '16px',
      color: PALETTE.text,
    });
    this.clientStatusNote = this.add.text(0, 140, 'Host controls race settings', {
      fontFamily: 'DM Mono',
      fontSize: '13px',
      color: PALETTE.muted,
    });
    this.clientReadOnly.add([this.clientLapsText, this.clientTrackText, this.clientStatusNote]);

    this.hostControls.add([lapsLabel, trackLabel]);
    this.settingsPanel.add([bg, title, this.hostControls, this.clientReadOnly]);
  }

  createPhase2BottomControls() {
    this.p2BottomControls = this.add.container(0, 0);

    // 'LEAVE' button at bottom-left
    const leaveBtn = this.add.text(80, 650, 'LEAVE ROOM', {
      fontFamily: 'Barlow Condensed',
      fontSize: '22px',
      fontStyle: '600',
      color: PALETTE.muted,
      letterSpacing: 2,
    }).setOrigin(0, 0.5).setInteractive({ useHandCursor: true });

    leaveBtn.on('pointerover', () => leaveBtn.setColor(PALETTE.text));
    leaveBtn.on('pointerout', () => leaveBtn.setColor(PALETTE.muted));
    leaveBtn.on('pointerdown', () => this.handleLeaveRoom());

    // 'START RACE' button (large orange, only shown for host)
    this.startRaceBtn = this.add.rectangle(1100, 650, 260, 56, PALETTE.orange)
      .setInteractive({ useHandCursor: true });
    this.startRaceText = this.add.text(1100, 650, 'START RACE', {
      fontFamily: 'Barlow Condensed',
      fontSize: '24px',
      fontStyle: '700',
      color: '#090c12',
      letterSpacing: 2,
    }).setOrigin(0.5);

    this.startRaceBtn.on('pointerover', () => {
      if (this.canStartRace()) {
        this.startRaceBtn.setFillStyle(0xff895d);
        this.audio.ui();
      }
    });
    this.startRaceBtn.on('pointerout', () => {
      if (this.canStartRace()) this.startRaceBtn.setFillStyle(PALETTE.orange);
    });
    this.startRaceBtn.on('pointerdown', () => {
      if (this.canStartRace()) {
        this.audio.ui();
        this.network.startGame();
      }
    });

    // Client waiting notice
    this.clientWaitingText = this.add.text(1100, 650, 'WAITING FOR HOST TO START...', {
      fontFamily: 'DM Mono',
      fontSize: '14px',
      color: '#ffd166',
    }).setOrigin(0.5).setVisible(false);

    this.p2BottomControls.add([leaveBtn, this.startRaceBtn, this.startRaceText, this.clientWaitingText]);
  }

  /* ═════════════════════════════════════════════════════════════════════
     CUSTOM TRACK DRAWING MODAL
     ═════════════════════════════════════════════════════════════════════ */
  createCustomTrackModal() {
    this.customTrackModal = this.add.container(0, 0).setVisible(false).setDepth(50);

    // Dark backdrop
    const modalBg = this.add.rectangle(640, 360, 1280, 720, 0x05070a, 0.85)
      .setInteractive();

    // Modal frame
    const frameW = 660;
    const frameH = 490;
    const frame = this.add.rectangle(640, 340, frameW, frameH, PALETTE.panel)
      .setStrokeStyle(2, PALETTE.cyan);

    const title = this.add.text(640, 125, 'DRAW CUSTOM TRACK', {
      fontFamily: 'Barlow Condensed',
      fontSize: '26px',
      fontStyle: '700',
      color: PALETTE.text,
      letterSpacing: 2,
    }).setOrigin(0.5);

    // Drawing area: 600x360 at center
    this.drawAreaW = 600;
    this.drawAreaH = 340;
    this.drawAreaX = 640 - this.drawAreaW / 2;
    this.drawAreaY = 330 - this.drawAreaH / 2;

    const drawAreaBg = this.add.rectangle(640, 330, this.drawAreaW, this.drawAreaH, 0x090c12)
      .setStrokeStyle(1, 0x27364b)
      .setInteractive({ useHandCursor: true });

    this.customTrackGfx = this.add.graphics();

    this.trackStatusText = this.add.text(640, 510, 'CLICK TO PLACE WAYPOINTS • CLICK START POINT TO CLOSE (MIN 8 POINTS)', {
      fontFamily: 'DM Mono',
      fontSize: '11px',
      color: PALETTE.muted,
      letterSpacing: 0.5,
    }).setOrigin(0.5);

    // CLEAR button
    const clearBtn = this.add.rectangle(550, 545, 120, 36, PALETTE.ink)
      .setStrokeStyle(1, PALETTE.panelBorder)
      .setInteractive({ useHandCursor: true });
    const clearText = this.add.text(550, 545, 'CLEAR', {
      fontFamily: 'Barlow Condensed',
      fontSize: '18px',
      color: PALETTE.text,
      letterSpacing: 1,
    }).setOrigin(0.5);

    clearBtn.on('pointerdown', () => {
      this.audio.ui();
      this.clearCustomTrack();
    });

    // APPLY / SAVE button
    this.saveTrackBtn = this.add.rectangle(690, 545, 120, 36, PALETTE.orange)
      .setInteractive({ useHandCursor: true });
    this.saveTrackText = this.add.text(690, 545, 'APPLY', {
      fontFamily: 'Barlow Condensed',
      fontSize: '18px',
      fontStyle: '700',
      color: '#090c12',
      letterSpacing: 1,
    }).setOrigin(0.5);

    this.saveTrackBtn.on('pointerdown', () => {
      if (!this.loopClosed || this.customWaypoints.length < 8) return;
      this.audio.ui();
      this.saveCustomTrack();
    });

    // CANCEL button
    const closeBtn = this.add.text(930, 125, '✕', {
      fontFamily: 'Barlow Condensed',
      fontSize: '24px',
      color: PALETTE.muted,
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    closeBtn.on('pointerdown', () => {
      this.audio.ui();
      this.customTrackModal.setVisible(false);
    });

    // Handle clicks inside drawing area
    drawAreaBg.on('pointerdown', (pointer) => {
      this.handleDrawClick(pointer.x - this.drawAreaX, pointer.y - this.drawAreaY);
    });

    this.customTrackModal.add([
      modalBg,
      frame,
      title,
      drawAreaBg,
      this.customTrackGfx,
      this.trackStatusText,
      clearBtn,
      clearText,
      this.saveTrackBtn,
      this.saveTrackText,
      closeBtn,
    ]);
  }

  openCustomTrackEditor() {
    this.customTrackModal.setVisible(true);
    this.clearCustomTrack();
  }

  clearCustomTrack() {
    this.customWaypoints = [];
    this.loopClosed = false;
    this.redrawCustomTrack();
  }

  handleDrawClick(lx, ly) {
    if (this.loopClosed) return;

    // Check if clicking close to the first point to close loop
    if (this.customWaypoints.length >= 3) {
      const p0 = this.customWaypoints[0];
      const dist = Phaser.Math.Distance.Between(lx, ly, p0.x, p0.y);
      if (dist <= 20) {
        this.loopClosed = true;
        this.audio.ui();
        this.redrawCustomTrack();
        return;
      }
    }

    // Add new waypoint
    this.audio.ui();
    this.customWaypoints.push({ x: lx, y: ly });
    this.redrawCustomTrack();
  }

  redrawCustomTrack() {
    this.customTrackGfx.clear();
    const count = this.customWaypoints.length;
    const ox = this.drawAreaX;
    const oy = this.drawAreaY;

    if (count > 1) {
      // White lines connecting waypoints
      this.customTrackGfx.lineStyle(3, 0xffffff, 0.9);
      this.customTrackGfx.beginPath();
      this.customTrackGfx.moveTo(ox + this.customWaypoints[0].x, oy + this.customWaypoints[0].y);
      for (let i = 1; i < count; i += 1) {
        this.customTrackGfx.lineTo(ox + this.customWaypoints[i].x, oy + this.customWaypoints[i].y);
      }
      if (this.loopClosed) {
        this.customTrackGfx.lineTo(ox + this.customWaypoints[0].x, oy + this.customWaypoints[0].y);
      }
      this.customTrackGfx.strokePath();
    }

    // Draw waypoints
    this.customWaypoints.forEach((pt, i) => {
      const isStart = i === 0;
      const color = isStart && this.loopClosed ? PALETTE.green : PALETTE.orange;
      this.customTrackGfx.fillStyle(color, 1);
      this.customTrackGfx.fillCircle(ox + pt.x, oy + pt.y, 6);
      this.customTrackGfx.lineStyle(1, 0xffffff, 0.8);
      this.customTrackGfx.strokeCircle(ox + pt.x, oy + pt.y, 6);
    });

    // Update status text
    if (this.loopClosed) {
      if (count >= 8) {
        this.trackStatusText.setColor('#00e676')
          .setText(`LOOP CLOSED (${count} POINTS) • READY TO APPLY`);
        this.saveTrackBtn.setFillStyle(PALETTE.orange);
      } else {
        this.trackStatusText.setColor('#ff4757')
          .setText(`LOOP CLOSED BUT ONLY ${count} POINTS (MINIMUM 8 REQUIRED)`);
        this.saveTrackBtn.setFillStyle(0x334155);
      }
    } else {
      this.trackStatusText.setColor(PALETTE.muted)
        .setText(`POINTS: ${count} / 8 MIN • CLICK FIRST POINT TO CLOSE LOOP`);
      this.saveTrackBtn.setFillStyle(0x334155);
    }
  }

  saveCustomTrack() {
    // Normalize coordinates: { x: lx / drawAreaW, y: ly / drawAreaH }
    const normalized = this.customWaypoints.map((p) => ({
      x: Phaser.Math.Clamp(p.x / this.drawAreaW, 0, 1),
      y: Phaser.Math.Clamp(p.y / this.drawAreaH, 0, 1),
    }));

    this.network.updateSettings({
      trackId: 'custom',
      customTrack: normalized,
    });

    this.customTrackModal.setVisible(false);
    this.updateSettingsUI();
  }

  /* ═════════════════════════════════════════════════════════════════════
     PHASE SWITCHING & NETWORK EVENT HANDLERS
     ═════════════════════════════════════════════════════════════════════ */
  switchToPhase1() {
    this.phase = 1;
    this.phase1Container.setVisible(true);
    this.phase2Container.setVisible(false);
    this.hideJoinCodeInput();
  }

  switchToPhase2() {
    this.phase = 2;
    this.phase1Container.setVisible(false);
    this.phase2Container.setVisible(true);

    if (this.network?.roomCode) {
      this.roomCodeText.setText(`ROOM: ${this.network.roomCode}`);
    }

    const isHost = Boolean(this.network?.isHost);
    this.hostControls.setVisible(isHost);
    this.clientReadOnly.setVisible(!isHost);
    this.startRaceBtn.setVisible(isHost);
    this.startRaceText.setVisible(isHost);
    this.clientWaitingText.setVisible(!isHost);

    this.updatePlayerList();
    this.updateSettingsUI();
  }

  setupNetworkListeners() {
    if (!this.network) return;

    this.network.on('room-update', () => {
      this.updatePlayerList();
      this.updateSettingsUI();
    });

    this.network.on('player-joined', () => {
      this.audio.ui();
      this.updatePlayerList();
    });

    this.network.on('player-left', () => {
      this.audio.ui();
      this.updatePlayerList();
    });

    this.network.on('disconnected', () => {
      this.audio.ui();
      this.handleLeaveRoom('Disconnected from the room.');
    });

    this.network.on('network-error', error => {
      this.roomStatusText.setText(`Connection issue: ${this.getNetworkErrorMessage(error)}`);
    });

    this.network.on('game-start', () => {
      const settings = this.network.settings;
      this.scene.start('RaceScene', {
        carDef: this.carDef,
        carColor: this.carColor,
        network: this.network,
        totalLaps: settings.laps,
        trackId: settings.trackId,
        customTrack: settings.customTrack,
        players: this.network.playerList,
      });
    });
  }

  updatePlayerList() {
    if (!this.network) return;
    this.playerRowsContainer.removeAll(true);

    const players = this.network.playerList;
    this.playerListTitle.setText(`PLAYERS (${players.length}/6)`);

    players.forEach((p, i) => {
      const y = i * 60;
      const row = this.add.container(0, y);

      const rowBg = this.add.rectangle(0, 0, 432, 50, PALETTE.ink)
        .setOrigin(0)
        .setStrokeStyle(1, 0x1e293b);

      // Colored dot representing player's car color
      const dotColor = p.carColor !== null && p.carColor !== undefined ? p.carColor : PALETTE.cyan;
      const dot = this.add.circle(22, 25, 8, dotColor);

      // Player Name
      const nameTxt = this.add.text(42, 14, p.name, {
        fontFamily: 'Barlow Condensed',
        fontSize: '20px',
        fontStyle: '700',
        color: PALETTE.text,
      });

      // Car Name
      const car = CAR_DEFS.find((c) => c.id === p.carId);
      const carLabel = car ? car.name : 'Selecting...';
      const carTxt = this.add.text(42, 32, carLabel, {
        fontFamily: 'DM Mono',
        fontSize: '11px',
        color: PALETTE.muted,
      });

      // Host badge
      if (p.isHost) {
        const hostBadge = this.add.text(380, 25, '(HOST)', {
          fontFamily: 'DM Mono',
          fontSize: '12px',
          color: '#ffd166',
        }).setOrigin(0.5);
        row.add(hostBadge);
      }

      row.add([rowBg, dot, nameTxt, carTxt]);
      this.playerRowsContainer.add(row);
    });

    this.updateStartRaceButton();
  }

  updateSettingsUI() {
    if (!this.network) return;
    const settings = this.network.settings;

    // Update Host Lap Buttons highlight
    this.lapButtons.forEach((item) => {
      const isSelected = item.val === settings.laps;
      if (isSelected) {
        item.btn.setFillStyle(PALETTE.orange).setStrokeStyle(1, PALETTE.orange);
        item.txt.setColor('#090c12').setFontStyle('700');
      } else {
        item.btn.setFillStyle(PALETTE.ink).setStrokeStyle(1, PALETTE.panelBorder);
        item.txt.setColor(PALETTE.text).setFontStyle('400');
      }
    });

    // Update Host Track Buttons highlight
    this.trackButtons.forEach((item) => {
      const isSelected = item.opt.id === settings.trackId;
      if (isSelected) {
        item.btn.setFillStyle(PALETTE.orange).setStrokeStyle(1, PALETTE.orange);
        item.txt.setColor('#090c12').setFontStyle('700');
      } else {
        item.btn.setFillStyle(PALETTE.ink).setStrokeStyle(1, PALETTE.panelBorder);
        item.txt.setColor(PALETTE.text).setFontStyle('400');
      }
    });

    // Update Non-Host client read-only text
    this.clientLapsText.setText(`LAPS: ${settings.laps}`);
    const trackPreset = TRACK_PRESETS.find((t) => t.id === settings.trackId);
    const trackName = trackPreset ? trackPreset.name : settings.trackId === 'custom' ? 'Custom Track' : settings.trackId;
    this.clientTrackText.setText(`TRACK: ${trackName}`);
  }

  canStartRace() {
    if (!this.network?.isHost) return false;
    const players = this.network.playerList;
    if (players.length === 0) return false;
    return players.every((p) => p.carId !== null && p.carId !== undefined);
  }

  updateStartRaceButton() {
    if (!this.network?.isHost) return;
    const ready = this.canStartRace();
    if (ready) {
      this.startRaceBtn.setFillStyle(PALETTE.orange);
      this.startRaceText.setText('START RACE');
    } else {
      this.startRaceBtn.setFillStyle(0x334155);
      this.startRaceText.setText('WAITING FOR CARS');
    }
  }

  handleLeaveRoom(message = '') {
    this.audio.ui();
    if (this.network) {
      this.network.destroy();
      this.network = null;
    }
    this.switchToPhase1();
    if (message) this.statusText.setColor('#ff4757').setText(message);
  }
}
