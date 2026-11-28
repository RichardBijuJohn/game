import Phaser from 'phaser';
import { getSharedAudio } from '../systems/AudioSystem.js';
import { createTrackPoints, getTrackInfo, TRACK_PRESETS } from '../systems/TrackSystem.js';

const COLORS = {
  ink: 0x090c12,
  panel: 0x121925,
  border: 0x293449,
  orange: 0xff6b35,
  cyan: 0x37e5dc,
  text: '#edf3ff',
  muted: '#8390a8',
};

export default class TrackSelectScene extends Phaser.Scene {
  constructor() {
    super('TrackSelectScene');
  }

  init(data = {}) {
    this.carDef = data.carDef;
    this.carColor = data.carColor;
    this.selectedTrack = data.trackId || TRACK_PRESETS[0].id;
  }

  create() {
    this.audio = getSharedAudio();
    this.input.on('pointerdown', () => this.audio.unlock());
    this.input.keyboard.on('keydown', () => this.audio.unlock());
    this.cameras.main.setBackgroundColor(COLORS.ink);
    this.add.rectangle(0, 0, 1280, 720, COLORS.ink).setOrigin(0);

    this.add.text(64, 42, 'CHOOSE YOUR ROUTE', {
      fontFamily: 'Barlow Condensed',
      fontSize: '42px',
      fontStyle: '800',
      color: COLORS.text,
      letterSpacing: 3,
    });
    this.add.text(68, 91, '10 COURSES  /  10 DIFFERENT LINES', {
      fontFamily: 'DM Mono',
      fontSize: '11px',
      color: COLORS.cyan,
      letterSpacing: 2,
    });

    this.createTrackCards();
    this.createTrackPreview();
    this.createNavigation();
    this.selectTrack(this.selectedTrack);

    this.input.keyboard.on('keydown-ENTER', () => this.startRace());
    this.input.keyboard.on('keydown-ESC', () => this.goBack());
  }

  createTrackCards() {
    this.trackCards = new Map();
    TRACK_PRESETS.forEach((track, index) => {
      const column = Math.floor(index / 5);
      const row = index % 5;
      const x = 68 + column * 280;
      const y = 132 + row * 96;
      const background = this.add.rectangle(x, y, 258, 82, COLORS.panel)
        .setOrigin(0)
        .setStrokeStyle(1, COLORS.border)
        .setInteractive({ useHandCursor: true });
      const indexText = this.add.text(x + 14, y + 13, String(index + 1).padStart(2, '0'), {
        fontFamily: 'DM Mono',
        fontSize: '12px',
        color: COLORS.cyan,
      });
      const name = this.add.text(x + 46, y + 12, track.name, {
        fontFamily: 'Barlow Condensed',
        fontSize: '20px',
        fontStyle: '700',
        color: COLORS.text,
      });
      const info = getTrackInfo(track.id);
      const stats = this.add.text(x + 46, y + 42, `${info.length}   /   ${info.turns} TURNS   /   ${info.difficulty}`, {
        fontFamily: 'DM Mono',
        fontSize: '9px',
        color: COLORS.muted,
      });

      background.on('pointerover', () => {
        if (this.selectedTrack !== track.id) background.setStrokeStyle(1, 0x53627a);
      });
      background.on('pointerout', () => {
        if (this.selectedTrack !== track.id) background.setStrokeStyle(1, COLORS.border);
      });
      background.on('pointerdown', () => this.selectTrack(track.id));
      this.trackCards.set(track.id, { background, indexText, name, stats });
    });
  }

  createTrackPreview() {
    this.add.rectangle(928, 354, 528, 492, COLORS.panel)
      .setStrokeStyle(1, COLORS.border);
    this.add.text(690, 130, 'COURSE PREVIEW', {
      fontFamily: 'DM Mono',
      fontSize: '10px',
      color: COLORS.muted,
      letterSpacing: 2,
    });

    this.previewGraphics = this.add.graphics();
    this.trackName = this.add.text(690, 523, '', {
      fontFamily: 'Barlow Condensed',
      fontSize: '32px',
      fontStyle: '800',
      color: COLORS.text,
      letterSpacing: 1,
    });
    this.trackDescription = this.add.text(690, 564, '', {
      fontFamily: 'DM Mono',
      fontSize: '11px',
      color: COLORS.muted,
      wordWrap: { width: 470 },
    });
    this.trackStats = this.add.text(690, 620, '', {
      fontFamily: 'DM Mono',
      fontSize: '11px',
      color: COLORS.cyan,
      letterSpacing: 1,
    });
  }

  selectTrack(trackId) {
    const info = getTrackInfo(trackId);
    this.selectedTrack = info.id;
    this.audio.ui();

    this.trackCards.forEach((card, id) => {
      const selected = id === this.selectedTrack;
      card.background
        .setFillStyle(selected ? 0x202c3b : COLORS.panel)
        .setStrokeStyle(selected ? 2 : 1, selected ? COLORS.orange : COLORS.border);
      card.indexText.setColor(selected ? COLORS.orange : COLORS.cyan);
    });

    this.trackName.setText(info.name.toUpperCase());
    this.trackDescription.setText(info.description);
    this.trackStats.setText(`${info.length}   /   ${info.turns} CORNERS   /   ${info.difficulty}`);
    this.drawTrackPreview(info.points);
  }

  drawTrackPreview(points) {
    const graphics = this.previewGraphics;
    graphics.clear();
    const minX = Math.min(...points.map(point => point.x));
    const maxX = Math.max(...points.map(point => point.x));
    const minY = Math.min(...points.map(point => point.y));
    const maxY = Math.max(...points.map(point => point.y));
    const area = { x: 704, y: 170, width: 448, height: 330 };
    const scale = Math.min(area.width / (maxX - minX), area.height / (maxY - minY));
    const offsetX = area.x + (area.width - (maxX - minX) * scale) / 2 - minX * scale;
    const offsetY = area.y + (area.height - (maxY - minY) * scale) / 2 - minY * scale;
    const previewPoints = points.map(point => ({
      x: offsetX + point.x * scale,
      y: offsetY + point.y * scale,
    }));

    graphics.lineStyle(52, 0x080a0e, 1).strokePoints(previewPoints, true);
    graphics.lineStyle(46, 0x5b4b42, 1).strokePoints(previewPoints, true);
    graphics.lineStyle(40, 0x343b45, 1).strokePoints(previewPoints, true);
    graphics.lineStyle(1, 0xaab3bf, 0.6).strokePoints(previewPoints, true);
    graphics.lineStyle(1, 0xe7ebdf, 0.48);
    for (let index = 0; index < previewPoints.length; index += 8) {
      const point = previewPoints[index];
      const next = previewPoints[(index + 1) % previewPoints.length];
      const angle = Phaser.Math.Angle.Between(point.x, point.y, next.x, next.y);
      const normalX = -Math.sin(angle) * 12;
      const normalY = Math.cos(angle) * 12;
      graphics.lineBetween(point.x + normalX, point.y + normalY, point.x - normalX, point.y - normalY);
    }

    const start = previewPoints[0];
    const next = previewPoints[1];
    graphics.fillStyle(COLORS.orange, 1).fillCircle(start.x, start.y, 6);
    graphics.lineStyle(2, COLORS.orange, 0.95)
      .lineBetween(start.x, start.y, start.x + (next.x - start.x) * 4, start.y + (next.y - start.y) * 4);
  }

  createNavigation() {
    const back = this.add.text(68, 682, '← BACK TO GARAGE', {
      fontFamily: 'Barlow Condensed',
      fontSize: '20px',
      fontStyle: '700',
      color: COLORS.muted,
      letterSpacing: 1,
    }).setInteractive({ useHandCursor: true });
    back.on('pointerdown', () => this.goBack());

    const timeTrial = this.add.rectangle(820, 682, 250, 52, COLORS.panel)
      .setStrokeStyle(1, COLORS.cyan)
      .setInteractive({ useHandCursor: true });
    const timeTrialText = this.add.text(820, 682, 'GLOBAL TIME TRIAL', {
      fontFamily: 'Barlow Condensed',
      fontSize: '20px',
      fontStyle: '700',
      color: '#37e5dc',
      letterSpacing: 1,
    }).setOrigin(0.5);
    timeTrial.on('pointerover', () => timeTrial.setFillStyle(0x1a2e3d));
    timeTrial.on('pointerout', () => timeTrial.setFillStyle(COLORS.panel));
    timeTrial.on('pointerdown', () => {
      this.audio.ui();
      this.scene.start('TimeTrialScene', {
        carDef: this.carDef,
        carColor: this.carColor,
        trackId: this.selectedTrack,
      });
    });

    const start = this.add.rectangle(1092, 682, 230, 52, COLORS.orange)
      .setInteractive({ useHandCursor: true });
    this.add.text(1092, 682, 'START RACE  →', {
      fontFamily: 'Barlow Condensed',
      fontSize: '22px',
      fontStyle: '700',
      color: '#090c12',
      letterSpacing: 1,
    }).setOrigin(0.5);
    start.on('pointerover', () => start.setFillStyle(0xff895d));
    start.on('pointerout', () => start.setFillStyle(COLORS.orange));
    start.on('pointerdown', () => this.startRace());
  }

  startRace() {
    this.audio.ui();
    this.scene.start('RaceScene', {
      carDef: this.carDef,
      carColor: this.carColor,
      trackId: this.selectedTrack,
      totalLaps: 3,
    });
  }

  goBack() {
    this.audio.ui();
    this.scene.start('GarageScene', {
      carDef: this.carDef,
      carColor: this.carColor,
      trackId: this.selectedTrack,
    });
  }
}
