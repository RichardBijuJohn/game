import Phaser from 'phaser';
import { CAR_DEFS, COLOR_OPTIONS } from '../data/cars.js';
import { getSharedAudio } from '../systems/AudioSystem.js';
import { TRACK_PRESETS } from '../systems/TrackSystem.js';

const PALETTE = {
  ink: 0x090c12,
  panel: 0x121925,
  panelBorder: 0x222e42,
  orange: 0xff6b35,
  cyan: 0x37e5dc,
  gold: 0xffd166,
  text: '#edf3ff',
  muted: '#8390a8',
  barBg: 0x242e3f,
};

export default class GarageScene extends Phaser.Scene {
  constructor() {
    super('GarageScene');
  }

  init(data = {}) {
    this.initialCarId = data.carDef?.id;
    this.initialCarColor = data.carColor;
  }

  create() {
    this.audio = getSharedAudio();
    this.input.on('pointerdown', () => this.audio.unlock());
    this.input.keyboard.on('keydown', () => this.audio.unlock());

    this.selectedCarIndex = Math.max(0, CAR_DEFS.findIndex(car => car.id === this.initialCarId));
    const selectedCar = CAR_DEFS[this.selectedCarIndex];
    this.selectedColor = this.initialCarColor ?? selectedCar.color;
    this.selectedTrack = 'tokyo';

    this.cameras.main.setBackgroundColor(PALETTE.ink);

    // Subtle star particles
    this.createStarParticles();

    // Title
    this.add.text(640, 52, 'SELECT YOUR CAR', {
      fontFamily: 'Barlow Condensed',
      fontSize: '48px',
      fontStyle: '800',
      color: PALETTE.text,
      letterSpacing: 4,
    }).setOrigin(0.5);

    // Left side: 6 car cards in 3x2 grid
    this.createCarGrid();

    // Right side: Large car preview + color picker + details
    this.createLargePreview();
    this.createTrackPicker();

    // Navigation buttons
    this.createNavButtons();

    // Keyboard shortcuts
    this.input.keyboard.on('keydown-ENTER', () => this.confirmSelection());
    this.input.keyboard.on('keydown-SPACE', () => this.confirmSelection());
    this.input.keyboard.on('keydown-M', () => this.goMultiplayer());
    this.input.keyboard.on('keydown-ESC', () => this.goBack());
  }

  createStarParticles() {
    for (let i = 0; i < 30; i += 1) {
      const x = Phaser.Math.Between(0, 1280);
      const y = Phaser.Math.Between(0, 720);
      const radius = Phaser.Math.FloatBetween(1, 2.5);
      const color = i % 4 === 0 ? PALETTE.orange : i % 4 === 1 ? PALETTE.cyan : 0x7688a4;
      const star = this.add.circle(x, y, radius, color, Phaser.Math.FloatBetween(0.15, 0.5));
      this.tweens.add({
        targets: star,
        alpha: { from: star.alpha, to: Phaser.Math.FloatBetween(0.05, 0.7) },
        duration: Phaser.Math.Between(2000, 4500),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }

  createCarGrid() {
    this.cards = [];
    const startX = 50;
    const startY = 115;
    const cardWidth = 175;
    const cardHeight = 155;
    const gapX = 14;
    const gapY = 16;

    CAR_DEFS.forEach((carDef, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const x = startX + col * (cardWidth + gapX);
      const y = startY + row * (cardHeight + gapY);

      const card = this.add.container(x, y);

      // Card Background
      const bg = this.add.rectangle(0, 0, cardWidth, cardHeight, PALETTE.panel)
        .setOrigin(0)
        .setInteractive({ useHandCursor: true });

      // Border outline
      const border = this.add.graphics();

      // Car Name
      const name = this.add.text(cardWidth / 2, 14, carDef.name.toUpperCase(), {
        fontFamily: 'Barlow Condensed',
        fontSize: '16px',
        fontStyle: '700',
        color: PALETTE.text,
        letterSpacing: 1.5,
      }).setOrigin(0.5);

      // Small procedural car preview graphic (~1.35x scale)
      const carGfx = this.add.graphics();
      carGfx.setPosition(cardWidth / 2, 48);
      const carColor = i === 0 ? this.selectedColor : carDef.color;
      this.drawCar(carGfx, carColor, carDef.accent, 1.35);

      // 4 stat bars: Speed, Acceleration, Turbo, Grip
      const statGfx = this.add.graphics();
      statGfx.setPosition(0, 80);

      card.add([bg, border, name, carGfx, statGfx]);
      this.drawCardStatBars(card, statGfx, carDef.stats);

      bg.on('pointerover', () => {
        if (this.selectedCarIndex !== i) {
          border.clear();
          border.lineStyle(1, 0x475569, 0.9);
          border.strokeRoundedRect(0, 0, cardWidth, cardHeight, 6);
        }
      });

      bg.on('pointerout', () => {
        if (this.selectedCarIndex !== i) {
          border.clear();
          border.lineStyle(1, PALETTE.panelBorder, 0.7);
          border.strokeRoundedRect(0, 0, cardWidth, cardHeight, 6);
        }
      });

      bg.on('pointerdown', () => {
        this.selectCar(i);
      });

      this.cards.push({ card, bg, border, carGfx, carDef, cardWidth, cardHeight });
    });

    this.updateCardSelections();
  }

  drawCardStatBars(card, graphics, stats) {
    graphics.clear();
    const statKeys = [
      { key: 'speed', label: 'SPD' },
      { key: 'acceleration', label: 'ACC' },
      { key: 'turbo', label: 'TRB' },
      { key: 'grip', label: 'GRP' },
    ];

    const barW = 100;
    const barH = 7;
    const startX = 58;

    statKeys.forEach((stat, idx) => {
      const y = idx * 16;
      // Gray background bar (100x8)
      graphics.fillStyle(PALETTE.barBg, 0.9);
      graphics.fillRoundedRect(startX, y, barW, barH, 2);

      // Filled bar proportional to stat/10, orange
      const fillW = Math.max(3, (stats[stat.key] / 10) * barW);
      graphics.fillStyle(PALETTE.orange, 1);
      graphics.fillRoundedRect(startX, y, fillW, barH, 2);
    });

    if (!graphics.textLabels) {
      graphics.textLabels = true;
      statKeys.forEach((stat, idx) => {
        const text = this.add.text(12, 80 + idx * 16 - 2, stat.label, {
          fontFamily: 'DM Mono',
          fontSize: '9px',
          color: PALETTE.muted,
        });
        card.add(text);
      });
    }
  }

  createLargePreview() {
    this.previewX = 890;
    this.previewY = 250;

    // Preview Container with gentle rotation tween
    this.largeCarContainer = this.add.container(this.previewX, this.previewY);
    this.largeCarGfx = this.add.graphics();
    this.largeCarContainer.add(this.largeCarGfx);

    this.tweens.add({
      targets: this.largeCarContainer,
      angle: { from: -8, to: 8 },
      duration: 2800,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Color picker below large preview (12 swatches in a row)
    this.createColorPicker();

    // Large car name & description text below preview and color picker
    this.largeCarName = this.add.text(this.previewX, 470, '', {
      fontFamily: 'Barlow Condensed',
      fontSize: '32px',
      fontStyle: '800',
      color: PALETTE.text,
      letterSpacing: 2,
    }).setOrigin(0.5);

    this.largeCarDesc = this.add.text(this.previewX, 508, '', {
      fontFamily: 'DM Mono',
      fontSize: '14px',
      color: PALETTE.muted,
      align: 'center',
    }).setOrigin(0.5);

    // Large stat bars on the right
    this.largeStatsGfx = this.add.graphics();
    this.largeStatsGfx.setPosition(this.previewX - 180, 532);

    this.updatePreview();
  }

  createTrackPicker() {
    this.add.text(this.previewX, 568, 'CHOOSE YOUR CIRCUIT', {
      fontFamily: 'DM Mono',
      fontSize: '10px',
      color: PALETTE.muted,
      letterSpacing: 2,
    }).setOrigin(0.5);

    this.trackButtons = [];
    TRACK_PRESETS.forEach((track, index) => {
      const x = this.previewX - 150 + index * 150;
      const button = this.add.rectangle(x, 598, 136, 34, PALETTE.panel)
        .setStrokeStyle(1, PALETTE.panelBorder)
        .setInteractive({ useHandCursor: true });
      const label = this.add.text(x, 598, track.name.toUpperCase(), {
        fontFamily: 'DM Mono',
        fontSize: '9px',
        color: PALETTE.muted,
      }).setOrigin(0.5);

      button.on('pointerdown', () => {
        this.selectedTrack = track.id;
        this.audio.ui();
        this.updateTrackButtons();
      });
      this.trackButtons.push({ button, label, track });
    });
    this.updateTrackButtons();
  }

  updateTrackButtons() {
    this.trackButtons.forEach(({ button, label, track }) => {
      const selected = track.id === this.selectedTrack;
      button.setFillStyle(selected ? PALETTE.orange : PALETTE.panel);
      button.setStrokeStyle(1, selected ? PALETTE.orange : PALETTE.panelBorder);
      label.setColor(selected ? '#090c12' : PALETTE.muted);
    });
  }

  createColorPicker() {
    this.colorSwatches = [];
    const swatchSize = 24;
    const gap = 6;
    const totalW = COLOR_OPTIONS.length * swatchSize + (COLOR_OPTIONS.length - 1) * gap;
    const startX = this.previewX - totalW / 2;
    const y = 412;

    COLOR_OPTIONS.forEach((color, i) => {
      const x = startX + i * (swatchSize + gap);
      const container = this.add.container(x, y);

      const swatch = this.add.rectangle(0, 0, swatchSize, swatchSize, color)
        .setOrigin(0)
        .setInteractive({ useHandCursor: true });

      const border = this.add.graphics();

      container.add([swatch, border]);

      swatch.on('pointerdown', () => {
        this.selectedColor = color;
        this.audio.ui();
        this.updatePreview();
        this.updateColorSwatches();
        // Update small preview on selected card
        const currentCard = this.cards[this.selectedCarIndex];
        if (currentCard) {
          this.drawCar(currentCard.carGfx, this.selectedColor, currentCard.carDef.accent, 1.35);
        }
      });

      this.colorSwatches.push({ container, swatch, border, color, swatchSize });
    });

    this.updateColorSwatches();
  }

  updateColorSwatches() {
    this.colorSwatches.forEach((s) => {
      s.border.clear();
      if (s.color === this.selectedColor) {
        // Selected swatch has white border (2px)
        s.border.lineStyle(2, 0xffffff, 1);
        s.border.strokeRoundedRect(-2, -2, s.swatchSize + 4, s.swatchSize + 4, 4);
      } else {
        s.border.lineStyle(1, 0x1e293b, 0.8);
        s.border.strokeRoundedRect(0, 0, s.swatchSize, s.swatchSize, 3);
      }
    });
  }

  selectCar(index) {
    if (this.selectedCarIndex === index) return;
    this.selectedCarIndex = index;
    const carDef = CAR_DEFS[index];
    // Default to car's default color when newly selected
    this.selectedColor = carDef.color;
    this.audio.ui();
    this.updateCardSelections();
    this.updateColorSwatches();
    this.updatePreview();
  }

  updateCardSelections() {
    this.cards.forEach((item, idx) => {
      const isSelected = idx === this.selectedCarIndex;
      item.border.clear();
      if (isSelected) {
        // Selected card highlighted with orange border (2px stroke)
        item.border.lineStyle(2, PALETTE.orange, 1);
        item.border.strokeRoundedRect(0, 0, item.cardWidth, item.cardHeight, 6);
        // Draw with selected color
        this.drawCar(item.carGfx, this.selectedColor, item.carDef.accent, 1.35);
      } else {
        item.border.lineStyle(1, PALETTE.panelBorder, 0.7);
        item.border.strokeRoundedRect(0, 0, item.cardWidth, item.cardHeight, 6);
        this.drawCar(item.carGfx, item.carDef.color, item.carDef.accent, 1.35);
      }
    });
  }

  updatePreview() {
    const carDef = CAR_DEFS[this.selectedCarIndex];
    if (!carDef) return;

    // Redraw large car preview (scale ~3x)
    this.drawCar(this.largeCarGfx, this.selectedColor, carDef.accent, 3.1);

    this.largeCarName.setText(carDef.name.toUpperCase());
    this.largeCarDesc.setText(carDef.desc);

    // Draw detailed stats
    this.largeStatsGfx.clear();
    const statsList = [
      { label: 'SPEED', val: carDef.stats.speed },
      { label: 'ACCEL', val: carDef.stats.acceleration },
      { label: 'TURBO', val: carDef.stats.turbo },
      { label: 'GRIP', val: carDef.stats.grip },
    ];

    const barW = 68;
    const barH = 6;
    statsList.forEach((st, i) => {
      const x = i * 92;
      // Background bar
      this.largeStatsGfx.fillStyle(PALETTE.barBg, 0.9);
      this.largeStatsGfx.fillRoundedRect(x, 16, barW, barH, 2);
      // Fill bar
      this.largeStatsGfx.fillStyle(PALETTE.orange, 1);
      this.largeStatsGfx.fillRoundedRect(x, 16, Math.max(3, (st.val / 10) * barW), barH, 2);
    });

    if (!this.largeStatTexts) {
      this.largeStatTexts = [];
      statsList.forEach((st, i) => {
        const x = this.previewX - 180 + i * 92;
        const txt = this.add.text(x, 532, `${st.label} ${st.val}`, {
          fontFamily: 'DM Mono',
          fontSize: '11px',
          color: PALETTE.muted,
        });
        this.largeStatTexts.push(txt);
      });
    } else {
      statsList.forEach((st, i) => {
        this.largeStatTexts[i].setText(`${st.label} ${st.val}`);
      });
    }
  }

  drawCar(graphics, color, accent, scale = 1) {
    graphics.clear();
    const s = scale;

    // Shadow
    graphics.fillStyle(0x020407, 0.5);
    graphics.fillEllipse(1 * s, 3 * s, 61 * s, 31 * s);

    // Wheels - 4 dark rounded rects with gray hub circles
    graphics.fillStyle(0x07090d);
    graphics.fillRoundedRect(-21 * s, -17 * s, 14 * s, 8 * s, 3 * s);
    graphics.fillRoundedRect(9 * s, -17 * s, 14 * s, 8 * s, 3 * s);
    graphics.fillRoundedRect(-21 * s, 9 * s, 14 * s, 8 * s, 3 * s);
    graphics.fillRoundedRect(9 * s, 9 * s, 14 * s, 8 * s, 3 * s);

    graphics.fillStyle(0x626b78);
    graphics.fillCircle(-14 * s, -13 * s, 2 * s);
    graphics.fillCircle(16 * s, -13 * s, 2 * s);
    graphics.fillCircle(-14 * s, 13 * s, 2 * s);
    graphics.fillCircle(16 * s, 13 * s, 2 * s);

    // Body - main color rect with accent overlay, dark windshield areas, cyan glass, white accent stripe
    graphics.fillStyle(0x070a10, 0.65);
    graphics.fillRoundedRect(-28 * s, -14 * s, 56 * s, 28 * s, 9 * s);

    graphics.fillStyle(color);
    graphics.fillRoundedRect(-26 * s, -13 * s, 52 * s, 26 * s, 8 * s);

    graphics.fillStyle(accent, 0.22);
    graphics.fillRoundedRect(-20 * s, -10 * s, 39 * s, 20 * s, 6 * s);

    graphics.fillStyle(0x101a29);
    graphics.fillRoundedRect(-8 * s, -10 * s, 20 * s, 20 * s, 5 * s);

    graphics.fillStyle(0x7bd8e8, 0.8);
    graphics.fillRoundedRect(-5 * s, -8 * s, 8 * s, 16 * s, 3 * s);

    graphics.fillStyle(0x183b51, 0.95);
    graphics.fillRoundedRect(4 * s, -8 * s, 7 * s, 16 * s, 3 * s);

    graphics.fillStyle(0xffffff, 0.14);
    graphics.fillRoundedRect(-19 * s, -9 * s, 4 * s, 18 * s, 2 * s);

    // Headlights - white/cyan rects
    graphics.fillStyle(0xd9fbff, 0.95);
    graphics.fillRoundedRect(20 * s, -9 * s, 6 * s, 6 * s, 2 * s);
    graphics.fillRoundedRect(20 * s, 3 * s, 6 * s, 6 * s, 2 * s);

    // Brake lights - red rects
    graphics.fillStyle(0xff273f, 1);
    graphics.fillRoundedRect(-26 * s, -9 * s, 6 * s, 6 * s, 2 * s);
    graphics.fillRoundedRect(-26 * s, 3 * s, 6 * s, 6 * s, 2 * s);
  }

  createNavButtons() {
    const btnW = 220;
    const btnH = 56;
    const soloX = 830;
    const multiplayerX = 1080;
    const btnY = 650;

    const soloBtn = this.add.rectangle(soloX, btnY, btnW, btnH, PALETTE.orange)
      .setInteractive({ useHandCursor: true });

    this.add.text(soloX, btnY, 'SOLO RACE  →', {
      fontFamily: 'Barlow Condensed',
      fontSize: '24px',
      fontStyle: '700',
      color: '#090c12',
      letterSpacing: 2,
    }).setOrigin(0.5);

    soloBtn.on('pointerover', () => {
      soloBtn.setFillStyle(0xff895d);
      this.audio.ui();
    });
    soloBtn.on('pointerout', () => soloBtn.setFillStyle(PALETTE.orange));
    soloBtn.on('pointerdown', () => this.confirmSelection());

    const multiplayerBtn = this.add.rectangle(multiplayerX, btnY, btnW, btnH, PALETTE.panel)
      .setStrokeStyle(1, PALETTE.cyan)
      .setInteractive({ useHandCursor: true });
    const multiplayerText = this.add.text(multiplayerX, btnY, 'MULTIPLAYER  →', {
      fontFamily: 'Barlow Condensed',
      fontSize: '22px',
      fontStyle: '700',
      color: '#37e5dc',
      letterSpacing: 1,
    }).setOrigin(0.5);
    multiplayerBtn.on('pointerover', () => {
      multiplayerBtn.setFillStyle(0x1a2e3d);
      multiplayerText.setColor('#edf3ff');
      this.audio.ui();
    });
    multiplayerBtn.on('pointerout', () => {
      multiplayerBtn.setFillStyle(PALETTE.panel);
      multiplayerText.setColor('#37e5dc');
    });
    multiplayerBtn.on('pointerdown', () => this.goMultiplayer());

    // '← BACK' button (text only) at bottom-left
    const backText = this.add.text(70, 650, '← BACK', {
      fontFamily: 'Barlow Condensed',
      fontSize: '22px',
      fontStyle: '600',
      color: PALETTE.muted,
      letterSpacing: 2,
    }).setOrigin(0, 0.5).setInteractive({ useHandCursor: true });

    backText.on('pointerover', () => {
      backText.setColor(PALETTE.text);
      this.audio.ui();
    });
    backText.on('pointerout', () => backText.setColor(PALETTE.muted));
    backText.on('pointerdown', () => this.goBack());
  }

  confirmSelection() {
    this.audio.ui();
    const selectedCarDef = CAR_DEFS[this.selectedCarIndex];
    this.scene.start('RaceScene', {
      carDef: selectedCarDef,
      carColor: this.selectedColor,
      trackId: this.selectedTrack,
      totalLaps: 3,
    });
  }

  goMultiplayer() {
    this.audio.ui();
    this.scene.start('LobbyScene', {
      carDef: CAR_DEFS[this.selectedCarIndex],
      carColor: this.selectedColor,
    });
  }

  goBack() {
    this.audio.ui();
    this.scene.start('MenuScene');
  }
}
