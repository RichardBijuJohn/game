import Phaser from 'phaser';
import { getSharedAudio } from '../systems/AudioSystem.js';
import { getTrackInfo, TRACK_PRESETS } from '../systems/TrackSystem.js';
import { getTrackRecords } from '../systems/LeaderboardSystem.js';
import { CAR_DEFS } from '../data/cars.js';

const PALETTE = {
  ink: 0x090c12,
  panel: 0x121925,
  border: 0x293449,
  orange: 0xff6b35,
  cyan: 0x37e5dc,
  gold: 0xffd166,
  text: '#edf3ff',
  muted: '#8390a8',
};

export default class TimeTrialScene extends Phaser.Scene {
  constructor() {
    super('TimeTrialScene');
  }

  init(data = {}) {
    this.carDef = data.carDef || CAR_DEFS[0];
    this.carColor = data.carColor ?? this.carDef.color;
    this.selectedTrack = data.trackId || TRACK_PRESETS[0].id;
    this.trackCards = new Map();
    this.selectionRequest = 0;
  }

  create() {
    this.audio = getSharedAudio();
    this.input.on('pointerdown', () => this.audio.unlock());
    this.input.keyboard.on('keydown', () => this.audio.unlock());
    this.cameras.main.setBackgroundColor(PALETTE.ink);
    this.add.rectangle(0, 0, 1280, 720, PALETTE.ink).setOrigin(0);

    this.add.text(64, 42, 'SOLO TIME TRIAL', {
      fontFamily: 'Barlow Condensed',
      fontSize: '42px',
      fontStyle: '800',
      color: PALETTE.text,
      letterSpacing: 3,
    });
    this.add.text(68, 91, 'ONE LAP  /  YOUR LINE  /  GLOBAL COURSE RECORDS', {
      fontFamily: 'DM Mono',
      fontSize: '10px',
      color: PALETTE.cyan,
      letterSpacing: 1,
    });

    this.createTrackCards();
    this.createLeaderboardPanel();
    this.createNavigation();
    this.selectTrack(this.selectedTrack);
    this.loadTrackSummaries();
    this.input.keyboard.on('keydown-ENTER', () => this.startTimeTrial());
    this.input.keyboard.on('keydown-ESC', () => this.goBack());
  }

  createTrackCards() {
    TRACK_PRESETS.forEach((track, index) => {
      const column = Math.floor(index / 5);
      const row = index % 5;
      const x = 68 + column * 235;
      const y = 132 + row * 96;
      const background = this.add.rectangle(x, y, 218, 82, PALETTE.panel)
        .setOrigin(0)
        .setStrokeStyle(1, PALETTE.border)
        .setInteractive({ useHandCursor: true });
      const rank = this.add.text(x + 13, y + 13, String(index + 1).padStart(2, '0'), {
        fontFamily: 'DM Mono',
        fontSize: '11px',
        color: PALETTE.cyan,
      });
      const name = this.add.text(x + 42, y + 12, track.name, {
        fontFamily: 'Barlow Condensed',
        fontSize: '18px',
        fontStyle: '700',
        color: PALETTE.text,
      });
      const record = this.add.text(x + 42, y + 42, 'LOADING RECORD...', {
        fontFamily: 'DM Mono',
        fontSize: '9px',
        color: PALETTE.muted,
      });
      background.on('pointerdown', () => this.selectTrack(track.id));
      background.on('pointerover', () => {
        if (this.selectedTrack !== track.id) background.setStrokeStyle(1, 0x53627a);
      });
      background.on('pointerout', () => {
        if (this.selectedTrack !== track.id) background.setStrokeStyle(1, PALETTE.border);
      });
      this.trackCards.set(track.id, { background, rank, name, record });
    });
  }

  createLeaderboardPanel() {
    this.add.rectangle(866, 362, 482, 474, PALETTE.panel)
      .setStrokeStyle(1, PALETTE.border);
    this.trackName = this.add.text(646, 144, '', {
      fontFamily: 'Barlow Condensed',
      fontSize: '31px',
      fontStyle: '800',
      color: PALETTE.text,
      letterSpacing: 1,
    });
    this.trackDescription = this.add.text(648, 181, '', {
      fontFamily: 'DM Mono',
      fontSize: '10px',
      color: PALETTE.muted,
      wordWrap: { width: 430 },
    });
    this.recordsTitle = this.add.text(648, 236, 'GLOBAL FASTEST LAPS', {
      fontFamily: 'DM Mono',
      fontSize: '10px',
      color: PALETTE.cyan,
      letterSpacing: 1,
    });
    this.recordsList = this.add.container(648, 266);
    this.statusText = this.add.text(648, 638, '', {
      fontFamily: 'DM Mono',
      fontSize: '10px',
      color: PALETTE.muted,
      wordWrap: { width: 425 },
    });
  }

  createNavigation() {
    const back = this.add.text(68, 682, '← BACK TO TRACKS', {
      fontFamily: 'Barlow Condensed',
      fontSize: '20px',
      fontStyle: '700',
      color: PALETTE.muted,
      letterSpacing: 1,
    }).setInteractive({ useHandCursor: true });
    back.on('pointerdown', () => this.goBack());

    const refresh = this.add.text(648, 681, '↻ REFRESH', {
      fontFamily: 'DM Mono',
      fontSize: '11px',
      color: PALETTE.cyan,
    }).setInteractive({ useHandCursor: true });
    refresh.on('pointerdown', () => this.loadRecords(this.selectedTrack));

    const start = this.add.rectangle(1082, 682, 280, 52, PALETTE.orange)
      .setInteractive({ useHandCursor: true });
    this.add.text(1082, 682, 'DRIVE SOLO  →', {
      fontFamily: 'Barlow Condensed',
      fontSize: '22px',
      fontStyle: '700',
      color: '#090c12',
      letterSpacing: 1,
    }).setOrigin(0.5);
    start.on('pointerover', () => start.setFillStyle(0xff895d));
    start.on('pointerout', () => start.setFillStyle(PALETTE.orange));
    start.on('pointerdown', () => this.startTimeTrial());
  }

  selectTrack(trackId) {
    const info = getTrackInfo(trackId);
    this.selectedTrack = info.id;
    this.audio.ui();
    this.trackCards.forEach((card, id) => {
      const selected = id === this.selectedTrack;
      card.background
        .setFillStyle(selected ? 0x202c3b : PALETTE.panel)
        .setStrokeStyle(selected ? 2 : 1, selected ? PALETTE.orange : PALETTE.border);
      card.rank.setColor(selected ? '#ff6b35' : '#37e5dc');
    });
    this.trackName.setText(info.name.toUpperCase());
    this.trackDescription.setText(`${info.description}  /  ${info.length}`);
    this.loadRecords(info.id);
  }

  async loadRecords(trackId) {
    const requestId = ++this.selectionRequest;
    this.recordsTitle.setText('GLOBAL FASTEST LAPS  /  LOADING...');
    this.recordsList.removeAll(true);
    this.statusText.setText('');

    try {
      const records = await getTrackRecords(trackId);
      if (requestId !== this.selectionRequest) return;
      const best = records[0];
      this.trackCards.get(trackId).record.setText(
        best ? `BEST  ${this.formatTime(best.lapTime)}  /  ${best.playerName}` : 'NO GLOBAL LAP YET',
      ).setColor(best ? '#ffd166' : PALETTE.muted);
      this.recordsTitle.setText(`GLOBAL FASTEST LAPS  /  ${records.length}`);

      if (!records.length) {
        this.recordsList.add(this.add.text(0, 20, 'No times yet. Set the first record!', {
          fontFamily: 'DM Mono',
          fontSize: '12px',
          color: PALETTE.muted,
        }));
        return;
      }

      records.slice(0, 10).forEach((record, index) => {
        const y = index * 34;
        this.recordsList.add([
          this.add.text(0, y, String(index + 1).padStart(2, '0'), {
            fontFamily: 'DM Mono',
            fontSize: '11px',
            color: index === 0 ? '#ffd166' : PALETTE.muted,
          }),
          this.add.text(38, y - 2, record.playerName, {
            fontFamily: 'Barlow Condensed',
            fontSize: '17px',
            fontStyle: index === 0 ? '700' : '400',
            color: index === 0 ? '#ffd166' : PALETTE.text,
          }),
          this.add.text(438, y, this.formatTime(record.lapTime), {
            fontFamily: 'DM Mono',
            fontSize: '11px',
            color: index === 0 ? '#ffd166' : PALETTE.text,
          }).setOrigin(1, 0),
        ]);
      });
    } catch (error) {
      if (requestId !== this.selectionRequest) return;
      this.trackCards.get(trackId).record.setText('GLOBAL TIMES UNAVAILABLE').setColor('#ff6b35');
      this.recordsTitle.setText('GLOBAL FASTEST LAPS');
      this.statusText.setText(`${error.message} You can still race; local best laps are saved on this device.`)
        .setColor('#ff6b35');
    }
  }

  async loadTrackSummaries() {
    await Promise.all(TRACK_PRESETS.map(async track => {
      try {
        const records = await getTrackRecords(track.id);
        const best = records[0];
        this.trackCards.get(track.id).record
          .setText(best ? `BEST  ${this.formatTime(best.lapTime)}  /  ${best.playerName}` : 'NO GLOBAL LAP YET')
          .setColor(best ? '#ffd166' : PALETTE.muted);
      } catch {
        this.trackCards.get(track.id).record
          .setText('GLOBAL TIMES UNAVAILABLE')
          .setColor('#ff6b35');
      }
    }));
  }

  formatTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const wholeSeconds = Math.floor(seconds % 60);
    const milliseconds = Math.floor((seconds % 1) * 1000);
    return `${String(minutes).padStart(2, '0')}:${String(wholeSeconds).padStart(2, '0')}.${String(milliseconds).padStart(3, '0')}`;
  }

  startTimeTrial() {
    this.audio.ui();
    this.scene.start('RaceScene', {
      carDef: this.carDef,
      carColor: this.carColor,
      trackId: this.selectedTrack,
      totalLaps: 1,
      timeTrial: true,
    });
  }

  goBack() {
    this.audio.ui();
    this.scene.start('TrackSelectScene', {
      carDef: this.carDef,
      carColor: this.carColor,
      trackId: this.selectedTrack,
    });
  }
}
