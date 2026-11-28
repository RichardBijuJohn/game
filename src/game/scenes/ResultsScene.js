import Phaser from 'phaser';
import { getSharedAudio } from '../systems/AudioSystem.js';

const PALETTE = {
  ink: 0x090c12,
  panel: 0x121925,
  panelBorder: 0x222e42,
  orange: 0xff6b35,
  cyan: 0x37e5dc,
  gold: 0xffd166,
  silver: 0xb4c2d9,
  bronze: 0xcd7f32,
  text: '#edf3ff',
  muted: '#8390a8',
};

export default class ResultsScene extends Phaser.Scene {
  constructor() {
    super('ResultsScene');
  }

  init(data) {
    this.results = data?.results || [];
    this.network = data?.network || null;
    this.carDef = data?.carDef || null;
    this.carColor = data?.carColor !== undefined ? data.carColor : 0xff6b35;
    this.totalLaps = data?.totalLaps || 3;
    this.driftScore = Number(data?.driftScore || 0);
    this.trackBestScore = Number(data?.trackBestScore || 0);
    this.newTrackRecord = Boolean(data?.newTrackRecord);
    this.timeTrial = Boolean(data?.timeTrial);
    this.trackId = data?.trackId || 'tokyo';
    this.timeTrialRecord = data?.timeTrialRecord || null;
    this.timeTrialError = data?.timeTrialError || '';
    this.localBestLap = Number(data?.localBestLap || 0);

    // Fallback data for standalone testing
    if (!this.results || this.results.length === 0) {
      this.results = [
        { id: 'p1', name: 'Player 1', position: 1, finishTime: 68.42, lapTimes: [22.8, 22.7, 22.92] },
        { id: 'p2', name: 'Rival Alpha', position: 2, finishTime: 71.18, lapTimes: [23.5, 23.8, 23.88] },
        { id: 'p3', name: 'Rival Beta', position: 3, finishTime: 75.64, lapTimes: [24.9, 25.1, 25.64] },
        { id: 'p4', name: 'Rival Gamma', position: 4, finishTime: null, lapTimes: [] },
      ];
    }
  }

  create() {
    this.audio = getSharedAudio();
    this.input.on('pointerdown', () => this.audio.unlock());
    this.input.keyboard.on('keydown', () => this.audio.unlock());

    this.cameras.main.setBackgroundColor(PALETTE.ink);

    // Dark background with subtle gold/orange gradient overlay
    this.createBackground();

    // Title 'RACE RESULTS' in Barlow Condensed 56px, gold color
    this.add.text(640, 68, this.timeTrial ? 'TIME TRIAL COMPLETE' : 'RACE RESULTS', {
      fontFamily: 'Barlow Condensed',
      fontSize: '56px',
      fontStyle: '800',
      color: '#ffd166',
      letterSpacing: 4,
    }).setOrigin(0.5);

    if (this.timeTrial) this.createTimeTrialSummary();
    else this.createDriftSummary();

    // Leaderboard list, centered
    this.createLeaderboard();

    // Buttons
    this.createButtons();

    // Keyboard navigation
    this.input.keyboard.on('keydown-ESC', () => this.returnToMenu());
    this.input.keyboard.on('keydown-ENTER', () => {
      if (this.timeTrial) this.retryTimeTrial();
      else if (this.network) this.startRematch();
      else this.returnToMenu();
    });
  }

  createTimeTrialSummary() {
    const playerLap = this.results.find(entry => entry.isPlayer)?.lapTimes?.[0] || 0;
    const globalRank = this.timeTrialRecord?.rank;
    const globalResult = this.timeTrialError
      ? 'GLOBAL BOARD OFFLINE'
      : globalRank === 1
        ? 'GLOBAL #1!'
        : globalRank
          ? `GLOBAL #${globalRank}`
          : 'RECORD SUBMITTED';
    const globalColor = this.timeTrialError ? '#ff6b35' : globalRank === 1 ? '#ffd166' : PALETTE.cyan;

    this.add.rectangle(640, 123, 760, 48, PALETTE.panel)
      .setStrokeStyle(1, this.timeTrialError ? PALETTE.orange : globalRank === 1 ? PALETTE.gold : PALETTE.panelBorder);
    this.add.text(290, 109, 'YOUR FASTEST LAP', {
      fontFamily: 'DM Mono',
      fontSize: '9px',
      color: PALETTE.muted,
    });
    this.add.text(290, 125, this.formatTime(playerLap), {
      fontFamily: 'Barlow Condensed',
      fontSize: '20px',
      fontStyle: '800',
      color: '#edf3ff',
    });
    this.add.text(640, 109, 'LOCAL TRACK BEST', {
      fontFamily: 'DM Mono',
      fontSize: '9px',
      color: PALETTE.muted,
    }).setOrigin(0.5, 0);
    this.add.text(640, 125, this.formatTime(this.localBestLap), {
      fontFamily: 'Barlow Condensed',
      fontSize: '20px',
      fontStyle: '800',
      color: PALETTE.text,
    }).setOrigin(0.5, 0);
    this.add.text(990, 109, 'GLOBAL POSITION', {
      fontFamily: 'DM Mono',
      fontSize: '9px',
      color: PALETTE.muted,
    }).setOrigin(1, 0);
    this.add.text(990, 125, globalResult, {
      fontFamily: 'Barlow Condensed',
      fontSize: '18px',
      fontStyle: '800',
      color: globalColor,
    }).setOrigin(1, 0);
    if (this.timeTrialError) {
      this.add.text(640, 152, this.timeTrialError, {
        fontFamily: 'DM Mono',
        fontSize: '10px',
        color: '#ff6b35',
        wordWrap: { width: 720 },
        align: 'center',
      }).setOrigin(0.5, 0);
    }
  }

  createDriftSummary() {
    const thresholds = [
      { name: 'BRONZE', score: this.totalLaps * 450, color: PALETTE.bronze },
      { name: 'SILVER', score: this.totalLaps * 900, color: PALETTE.silver },
      { name: 'GOLD', score: this.totalLaps * 1500, color: PALETTE.gold },
    ];
    const medal = thresholds.filter(tier => this.driftScore >= tier.score).pop();
    const record = this.newTrackRecord
      ? 'NEW TRACK RECORD!'
      : `BEST ${this.trackBestScore.toLocaleString()}`;

    this.add.rectangle(640, 123, 760, 48, PALETTE.panel)
      .setStrokeStyle(1, medal?.color || PALETTE.panelBorder);
    this.add.text(290, 109, 'DRIFT MEDAL', {
      fontFamily: 'DM Mono',
      fontSize: '9px',
      color: PALETTE.muted,
    });
    this.add.text(290, 125, medal?.name || 'KEEP SLIDING', {
      fontFamily: 'Barlow Condensed',
      fontSize: '20px',
      fontStyle: '800',
      color: medal ? `#${medal.color.toString(16).padStart(6, '0')}` : PALETTE.text,
    });
    this.add.text(640, 109, 'DRIFT SCORE', {
      fontFamily: 'DM Mono',
      fontSize: '9px',
      color: PALETTE.muted,
    }).setOrigin(0.5, 0);
    this.add.text(640, 125, this.driftScore.toLocaleString(), {
      fontFamily: 'Barlow Condensed',
      fontSize: '20px',
      fontStyle: '800',
      color: PALETTE.text,
    }).setOrigin(0.5, 0);
    this.add.text(990, 109, 'COURSE RECORD', {
      fontFamily: 'DM Mono',
      fontSize: '9px',
      color: PALETTE.muted,
    }).setOrigin(1, 0);
    this.add.text(990, 125, record, {
      fontFamily: 'Barlow Condensed',
      fontSize: '18px',
      fontStyle: '800',
      color: this.newTrackRecord ? '#ffd166' : PALETTE.text,
    }).setOrigin(1, 0);
  }

  createBackground() {
    // Gradient overlay using graphics
    const glow = this.add.graphics();
    glow.fillStyle(PALETTE.gold, 0.05);
    glow.fillEllipse(640, 100, 720, 260);

    glow.fillStyle(PALETTE.orange, 0.04);
    glow.fillEllipse(640, 200, 600, 220);

    // Floating gold/orange particles
    for (let i = 0; i < 28; i += 1) {
      const x = Phaser.Math.Between(0, 1280);
      const y = Phaser.Math.Between(0, 720);
      const radius = Phaser.Math.FloatBetween(1, 2.5);
      const color = i % 3 === 0 ? PALETTE.gold : i % 3 === 1 ? PALETTE.orange : 0x475569;
      const particle = this.add.circle(x, y, radius, color, Phaser.Math.FloatBetween(0.15, 0.45));

      this.tweens.add({
        targets: particle,
        y: y - Phaser.Math.Between(15, 35),
        alpha: { from: particle.alpha, to: 0.05 },
        duration: Phaser.Math.Between(3000, 6000),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }

  createLeaderboard() {
    const listContainer = this.add.container(640, 185);

    // Sort entries: finished players first sorted by position/finishTime, DNF at bottom
    const sorted = [...this.results].sort((a, b) => {
      const aFinished = a.finishTime !== null && a.finishTime !== undefined && a.finishTime > 0;
      const bFinished = b.finishTime !== null && b.finishTime !== undefined && b.finishTime > 0;
      if (aFinished && bFinished) return a.finishTime - b.finishTime;
      if (aFinished) return -1;
      if (bFinished) return 1;
      return 0;
    });

    const rowW = 680;
    const rowH = 52;
    const rowGap = 8;

    sorted.forEach((entry, idx) => {
      const isFinished = entry.finishTime !== null && entry.finishTime !== undefined && entry.finishTime > 0;
      const pos = idx + 1;
      const y = idx * (rowH + rowGap);

      const row = this.add.container(0, y);

      // Determine colors & styling per place
      let badgeColor = 0x1e293b;
      let badgeTextColor = '#edf3ff';
      let rowBorderColor = PALETTE.panelBorder;
      let nameColor = '#edf3ff';
      let nameFontSize = '18px';
      let timeColor = '#edf3ff';
      let timeFontSize = '16px';
      let trophy = '';

      if (pos === 1 && isFinished) {
        badgeColor = PALETTE.gold;
        badgeTextColor = '#090c12';
        rowBorderColor = PALETTE.gold;
        nameColor = '#ffd166';
        nameFontSize = '28px';
        timeColor = '#ffd166';
        timeFontSize = '20px';
        trophy = ' 🏆';
      } else if (pos === 2 && isFinished) {
        badgeColor = PALETTE.silver;
        badgeTextColor = '#090c12';
        rowBorderColor = PALETTE.silver;
        nameColor = '#b4c2d9';
        nameFontSize = '22px';
        timeColor = '#b4c2d9';
        timeFontSize = '18px';
      } else if (pos === 3 && isFinished) {
        badgeColor = PALETTE.bronze;
        badgeTextColor = '#090c12';
        rowBorderColor = PALETTE.bronze;
        nameColor = '#cd7f32';
        nameFontSize = '22px';
        timeColor = '#cd7f32';
        timeFontSize = '18px';
      } else if (!isFinished) {
        nameColor = PALETTE.muted;
        timeColor = '#ff4757';
      }

      // Row panel background
      const rowBg = this.add.rectangle(0, 0, rowW, rowH, PALETTE.panel)
        .setStrokeStyle(1, rowBorderColor);

      // Position badge: colored rectangle behind the number
      const badgeW = pos === 1 ? 40 : 34;
      const badgeH = pos === 1 ? 40 : 34;
      const badgeX = -rowW / 2 + 36;
      const badgeBg = this.add.rectangle(badgeX, 0, badgeW, badgeH, badgeColor, 0.95);

      const badgeText = this.add.text(badgeX, 0, `${pos}.`, {
        fontFamily: 'Barlow Condensed',
        fontSize: pos === 1 ? '22px' : '18px',
        fontStyle: '800',
        color: badgeTextColor,
      }).setOrigin(0.5);

      // Player Name (with trophy for 1st place)
      const nameX = -rowW / 2 + 76;
      const nameText = this.add.text(nameX, 0, `${entry.name || 'Racer'}${trophy}`, {
        fontFamily: 'Barlow Condensed',
        fontSize: nameFontSize,
        fontStyle: '700',
        color: nameColor,
        letterSpacing: 1,
      }).setOrigin(0, 0.5);

      // Finish Time (MM:SS.ms or 'DNF')
      const timeX = rowW / 2 - 36;
      const timeStr = this.formatTime(entry.finishTime);
      const timeText = this.add.text(timeX, 0, timeStr, {
        fontFamily: 'DM Mono',
        fontSize: timeFontSize,
        fontStyle: '500',
        color: timeColor,
        letterSpacing: 1,
      }).setOrigin(1, 0.5);

      // Best lap subtext if available
      if (entry.lapTimes && entry.lapTimes.length > 0) {
        const validLaps = entry.lapTimes.filter((t) => t > 0);
        if (validLaps.length > 0) {
          const bestLap = Math.min(...validLaps);
          const bestLapText = this.add.text(timeX - 110, 0, `BEST: ${this.formatTime(bestLap)}`, {
            fontFamily: 'DM Mono',
            fontSize: '11px',
            color: PALETTE.muted,
          }).setOrigin(1, 0.5);
          row.add(bestLapText);
        }
      }

      row.add([rowBg, badgeBg, badgeText, nameText, timeText]);
      listContainer.add(row);
    });

    this.createLapSplits(sorted);
  }

  createLapSplits(sorted) {
    const player = sorted.find(entry => entry.isPlayer) || sorted[0];
    const laps = (player?.lapTimes || []).filter(time => Number.isFinite(time) && time > 0);
    if (!laps.length) return;

    const panelY = 190 + sorted.length * 60;
    const fastestLap = Math.min(...laps);
    this.add.rectangle(640, panelY + 40, 680, 82, PALETTE.panel)
      .setStrokeStyle(1, PALETTE.panelBorder);
    this.add.text(640, panelY + 14, 'YOUR LAP SPLITS  /  GOLD = FASTEST', {
      fontFamily: 'DM Mono',
      fontSize: '10px',
      color: PALETTE.muted,
      letterSpacing: 1,
    }).setOrigin(0.5);

    const columns = Math.min(5, laps.length);
    const cardWidth = 118;
    const gap = 8;
    const startX = 640 - (columns * cardWidth + (columns - 1) * gap) / 2;
    laps.forEach((time, index) => {
      const row = Math.floor(index / 5);
      const column = index % 5;
      const x = startX + column * (cardWidth + gap);
      const y = panelY + 34 + row * 24;
      const fastest = time === fastestLap;
      this.add.rectangle(x + cardWidth / 2, y + 10, cardWidth, 20, fastest ? 0x4a3b1a : 0x090c12)
        .setStrokeStyle(1, fastest ? PALETTE.gold : PALETTE.panelBorder);
      this.add.text(x + cardWidth / 2, y + 10, `LAP ${index + 1}  ${this.formatTime(time)}`, {
        fontFamily: 'DM Mono',
        fontSize: '9px',
        color: fastest ? '#ffd166' : PALETTE.text,
      }).setOrigin(0.5);
    });
  }

  formatTime(seconds) {
    if (seconds === null || seconds === undefined || isNaN(seconds) || seconds <= 0) {
      return 'DNF';
    }
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    const ms = Math.floor((seconds % 1) * 100);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${ms.toString().padStart(2, '0')}`;
  }

  createButtons() {
    if (this.timeTrial) {
      this.createTimeTrialButtons();
      return;
    }
    const hasNetwork = Boolean(this.network);

    if (hasNetwork) {
      // 'REMATCH' button (orange, shown only if network exists)
      const rematchX = 760;
      const rematchY = 645;
      const rematchBtn = this.add.rectangle(rematchX, rematchY, 220, 52, PALETTE.orange)
        .setInteractive({ useHandCursor: true });
      const rematchText = this.add.text(rematchX, rematchY, 'REMATCH', {
        fontFamily: 'Barlow Condensed',
        fontSize: '24px',
        fontStyle: '700',
        color: '#090c12',
        letterSpacing: 2,
      }).setOrigin(0.5);

      rematchBtn.on('pointerover', () => {
        rematchBtn.setFillStyle(0xff895d);
        this.audio.ui();
      });
      rematchBtn.on('pointerout', () => rematchBtn.setFillStyle(PALETTE.orange));
      rematchBtn.on('pointerdown', () => this.startRematch());

      // 'BACK TO MENU' button (muted)
      const menuX = 520;
      const menuY = 645;
      const menuBtn = this.add.rectangle(menuX, menuY, 220, 52, PALETTE.panel)
        .setStrokeStyle(1, PALETTE.panelBorder)
        .setInteractive({ useHandCursor: true });
      const menuText = this.add.text(menuX, menuY, 'BACK TO MENU', {
        fontFamily: 'Barlow Condensed',
        fontSize: '22px',
        fontStyle: '600',
        color: PALETTE.muted,
        letterSpacing: 2,
      }).setOrigin(0.5);

      menuBtn.on('pointerover', () => {
        menuBtn.setStrokeStyle(1, 0x475569);
        menuText.setColor(PALETTE.text);
        this.audio.ui();
      });
      menuBtn.on('pointerout', () => {
        menuBtn.setStrokeStyle(1, PALETTE.panelBorder);
        menuText.setColor(PALETTE.muted);
      });
      menuBtn.on('pointerdown', () => this.returnToMenu());
    } else {
      // Single button when no network: 'BACK TO MENU' centered
      const menuX = 640;
      const menuY = 645;
      const menuBtn = this.add.rectangle(menuX, menuY, 240, 52, PALETTE.panel)
        .setStrokeStyle(1, PALETTE.panelBorder)
        .setInteractive({ useHandCursor: true });
      const menuText = this.add.text(menuX, menuY, 'BACK TO MENU', {
        fontFamily: 'Barlow Condensed',
        fontSize: '22px',
        fontStyle: '600',
        color: PALETTE.muted,
        letterSpacing: 2,
      }).setOrigin(0.5);

      menuBtn.on('pointerover', () => {
        menuBtn.setStrokeStyle(1, 0x475569);
        menuText.setColor(PALETTE.text);
        this.audio.ui();
      });
      menuBtn.on('pointerout', () => {
        menuBtn.setStrokeStyle(1, PALETTE.panelBorder);
        menuText.setColor(PALETTE.muted);
      });
      menuBtn.on('pointerdown', () => this.returnToMenu());
    }
  }

  createTimeTrialButtons() {
    const back = this.add.rectangle(520, 645, 260, 52, PALETTE.panel)
      .setStrokeStyle(1, PALETTE.panelBorder)
      .setInteractive({ useHandCursor: true });
    const backLabel = this.add.text(520, 645, 'GLOBAL TIMES', {
      fontFamily: 'Barlow Condensed',
      fontSize: '22px',
      fontStyle: '700',
      color: PALETTE.text,
      letterSpacing: 1,
    }).setOrigin(0.5);
    back.on('pointerover', () => back.setStrokeStyle(1, PALETTE.cyan));
    back.on('pointerout', () => back.setStrokeStyle(1, PALETTE.panelBorder));
    back.on('pointerdown', () => this.returnToTimeTrials());

    const retry = this.add.rectangle(810, 645, 260, 52, PALETTE.orange)
      .setInteractive({ useHandCursor: true });
    this.add.text(810, 645, 'RACE AGAIN  →', {
      fontFamily: 'Barlow Condensed',
      fontSize: '22px',
      fontStyle: '700',
      color: '#090c12',
      letterSpacing: 1,
    }).setOrigin(0.5);
    retry.on('pointerover', () => retry.setFillStyle(0xff895d));
    retry.on('pointerout', () => retry.setFillStyle(PALETTE.orange));
    retry.on('pointerdown', () => this.retryTimeTrial());
    this.timeTrialBackButton = back;
    this.timeTrialBackLabel = backLabel;
  }

  returnToTimeTrials() {
    this.audio.ui();
    this.scene.start('TimeTrialScene', {
      carDef: this.carDef,
      carColor: this.carColor,
      trackId: this.trackId,
    });
  }

  retryTimeTrial() {
    this.audio.ui();
    this.scene.start('RaceScene', {
      carDef: this.carDef,
      carColor: this.carColor,
      trackId: this.trackId,
      totalLaps: 1,
      timeTrial: true,
    });
  }

  startRematch() {
    this.audio.ui();
    this.scene.start('LobbyScene', {
      network: this.network,
      carDef: this.carDef,
      carColor: this.carColor,
    });
  }

  returnToMenu() {
    this.audio.ui();
    if (this.timeTrial) {
      this.returnToTimeTrials();
      return;
    }
    if (this.network) {
      this.network.destroy();
      this.network = null;
    }
    this.scene.start('MenuScene');
  }
}
