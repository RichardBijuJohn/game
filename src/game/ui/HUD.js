import Phaser from 'phaser';

export default class HUD {
  constructor(scene, totalLaps = 3) {
    this.scene = scene;
    this.totalLaps = totalLaps;
    this.elements = [];

    const width = scene.scale.width;
    const right = width - 160;

    // ─── TOP-LEFT STATS PANEL ───
    const panel = scene.add.rectangle(20, 18, 370, 146, 0x090c12, 0.88).setOrigin(0).setStrokeStyle(1, 0x2b394e);
    this.elements.push(panel);

    this.elements.push(scene.add.text(36, 26, 'DRIFT SCORE', { fontFamily: 'DM Mono', fontSize: '10px', color: '#8390a8' }));
    this.scoreText = scene.add.text(36, 40, '000000', { fontFamily: 'DM Mono', fontSize: '26px', fontStyle: '700', color: '#ff6b35' });
    this.elements.push(this.scoreText);

    this.lapText = scene.add.text(36, 80, `LAP  1 / ${this.totalLaps}`, { fontFamily: 'DM Mono', fontSize: '12px', fontStyle: '700', color: '#edf3ff' });
    this.positionText = scene.add.text(145, 80, 'POS  1 / 4', { fontFamily: 'DM Mono', fontSize: '12px', fontStyle: '700', color: '#ffd166' });
    this.elements.push(this.lapText, this.positionText);

    this.elements.push(scene.add.text(220, 26, 'LAP TIME', { fontFamily: 'DM Mono', fontSize: '9px', color: '#8390a8' }));
    this.timerText = scene.add.text(220, 40, '00:00.000', { fontFamily: 'DM Mono', fontSize: '12px', fontStyle: '500', color: '#37e5dc' });
    this.lastLapText = scene.add.text(220, 62, 'LAST  --:--.---', { fontFamily: 'DM Mono', fontSize: '9px', color: '#8390a8' });
    this.bestText = scene.add.text(220, 82, 'BEST  --:--.---', { fontFamily: 'DM Mono', fontSize: '9px', color: '#8390a8' });
    this.elements.push(this.timerText, this.lastLapText, this.bestText);

    this.elements.push(scene.add.text(36, 108, 'DRIFT MEDAL', {
      fontFamily: 'DM Mono', fontSize: '9px', color: '#8390a8',
    }));
    this.challengeText = scene.add.text(220, 108, 'BRONZE  0 / 0', {
      fontFamily: 'DM Mono', fontSize: '9px', color: '#ff6b35',
    });
    this.challengeBar = scene.add.graphics();
    this.elements.push(this.challengeText, this.challengeBar);

    // ─── TOP-RIGHT MINIMAP PANEL ───
    this.minimapX = right;
    this.minimapY = 18;
    this.minimapW = 140;
    this.minimapH = 100;

    const mapBg = scene.add.rectangle(this.minimapX, this.minimapY, this.minimapW, this.minimapH, 0x090c12, 0.8).setOrigin(0).setStrokeStyle(1, 0x2b394e);
    const mapLabel = scene.add.text(this.minimapX + 8, this.minimapY + 6, 'TRACK MAP', { fontFamily: 'DM Mono', fontSize: '8px', color: '#8390a8' });
    this.elements.push(mapBg, mapLabel);

    this.minimapTrackGfx = scene.add.graphics();
    this.minimapDotsGfx = scene.add.graphics();
    this.elements.push(this.minimapTrackGfx, this.minimapDotsGfx);
    this.cachedTrackKey = null;

    // ─── ACTION BUTTONS (BELOW MINIMAP) ───
    this.createButton(right, 126, 'RESTART', () => scene.restartRace());
    this.createButton(right, 156, 'MENU', () => scene.returnToMenu());
    this.createButton(right, 186, 'PAUSE', () => scene.togglePause());
    this.createButton(right, 216, 'MUTE', () => scene.toggleMute());
    this.createButton(right, 246, 'VOL +', () => scene.changeVolume(0.08));
    this.createButton(right + 72, 246, 'VOL -', () => scene.changeVolume(-0.08));

    // ─── ANALOG SPEEDOMETER GAUGE (BOTTOM-LEFT) ───
    this.gaugeCenterX = 105;
    this.gaugeCenterY = 600;
    this.gaugeRadius = 70;

    this.gaugeStaticGfx = scene.add.graphics();
    this.gaugeDynamicGfx = scene.add.graphics();
    this.elements.push(this.gaugeStaticGfx, this.gaugeDynamicGfx);
    this.drawStaticGauge();

    this.speedText = scene.add.text(this.gaugeCenterX, this.gaugeCenterY - 14, '000', {
      fontFamily: 'Barlow Condensed', fontSize: '46px', fontStyle: '800', color: '#edf3ff',
    }).setOrigin(0.5);

    this.elements.push(scene.add.text(this.gaugeCenterX, this.gaugeCenterY + 18, 'KM/H', {
      fontFamily: 'DM Mono', fontSize: '10px', color: '#37e5dc',
    }).setOrigin(0.5));

    this.gearText = scene.add.text(this.gaugeCenterX, this.gaugeCenterY + 33, 'GEAR  N', {
      fontFamily: 'DM Mono', fontSize: '11px', color: '#8390a8',
    }).setOrigin(0.5);

    this.elements.push(this.speedText, this.gearText);

    // ─── CENTER COMBO & NOTIFICATIONS ───
    this.driftScorePopup = scene.add.text(640, 205, '', {
      fontFamily: 'Barlow Condensed', fontSize: '38px', fontStyle: '800', color: '#ffd166', stroke: '#090c12', strokeThickness: 7,
    }).setOrigin(0.5).setAlpha(0);

    this.notification = scene.add.text(640, 255, '', {
      fontFamily: 'Barlow Condensed', fontSize: '32px', fontStyle: '700', color: '#ff6b35', stroke: '#090c12', strokeThickness: 7,
    }).setOrigin(0.5);

    this.countdown = scene.add.text(640, 330, '', {
      fontFamily: 'Barlow Condensed', fontSize: '92px', fontStyle: '800', color: '#edf3ff', stroke: '#090c12', strokeThickness: 10,
    }).setOrigin(0.5);

    this.pauseText = scene.add.text(640, 315, 'PAUSED', {
      fontFamily: 'Barlow Condensed', fontSize: '58px', fontStyle: '700', color: '#edf3ff', stroke: '#090c12', strokeThickness: 8,
    }).setOrigin(0.5).setVisible(false);

    this.elements.push(this.driftScorePopup, this.notification, this.countdown, this.pauseText);

    // ─── CONTROLS LEGEND ───
    this.controlsHelp = scene.add.text(205, 688, 'A / D OR ← / →  TURN   •   SPACE  DRIFT   •   ESC  PAUSE', {
      fontFamily: 'DM Mono', fontSize: '11px', color: '#7b879b',
    });
    this.elements.push(this.controlsHelp);

    this.elements.forEach(element => element.setScrollFactor(0).setDepth(20));

    this.lastComboMultiplier = 1;
    this.isComboTweenRunning = false;
  }

  setLastLap(lapTime, previousLap, isBest) {
    const comparison = previousLap === null
      ? ''
      : `  ${lapTime < previousLap ? '-' : '+'}${Math.abs(lapTime - previousLap).toFixed(2)}s`;
    this.lastLapText
      .setText(`LAST  ${this.formatTimeMs(lapTime)}${isBest ? '  BEST!' : comparison}`)
      .setColor(isBest ? '#ffd166' : '#8390a8');
  }

  drawStaticGauge() {
    const gfx = this.gaugeStaticGfx;
    gfx.clear();

    const cx = this.gaugeCenterX;
    const cy = this.gaugeCenterY;
    const r = this.gaugeRadius;

    // Background arc from 210° to 330°
    gfx.lineStyle(6, 0x1a2030, 0.95);
    gfx.beginPath();
    gfx.arc(cx, cy, r, Phaser.Math.DegToRad(210), Phaser.Math.DegToRad(330), false);
    gfx.strokePath();

    // Ticks at 0–180 km/h.
    for (let kmh = 0; kmh <= 180; kmh += 20) {
      const ratio = kmh / 180;
      const deg = 210 + ratio * 120;
      const rad = Phaser.Math.DegToRad(deg);
      const isMajor = kmh % 100 === 0;

      const innerR = r - (isMajor ? 12 : 7);
      const outerR = r + 2;

      gfx.lineStyle(isMajor ? 2.5 : 1.5, isMajor ? 0x8390a8 : 0x3d4b60, 0.9);
      gfx.lineBetween(
        cx + Math.cos(rad) * innerR,
        cy + Math.sin(rad) * innerR,
        cx + Math.cos(rad) * outerR,
        cy + Math.sin(rad) * outerR,
      );
    }
  }

  drawGauge(speed) {
    const gfx = this.gaugeDynamicGfx;
    gfx.clear();

    const kmh = Math.round(speed * 0.42);
    const clampedKmh = Phaser.Math.Clamp(kmh, 0, 180);
    const ratio = clampedKmh / 180;

    const startDeg = 210;
    const needleDeg = startDeg + ratio * 120;
    const needleRad = Phaser.Math.DegToRad(needleDeg);

    const cx = this.gaugeCenterX;
    const cy = this.gaugeCenterY;

    // Active speed arc
    if (ratio > 0.02) {
      gfx.lineStyle(5, kmh > 160 ? 0xff273f : kmh > 110 ? 0xff6b35 : 0x37e5dc, 0.85);
      gfx.beginPath();
      gfx.arc(cx, cy, this.gaugeRadius, Phaser.Math.DegToRad(startDeg), needleRad, false);
      gfx.strokePath();
    }

    // Needle line
    const needleLen = 58;
    gfx.lineStyle(3, 0xff6b35, 1);
    gfx.lineBetween(
      cx,
      cy,
      cx + Math.cos(needleRad) * needleLen,
      cy + Math.sin(needleRad) * needleLen,
    );

    // Center pin
    gfx.fillStyle(0xff6b35, 1);
    gfx.fillCircle(cx, cy, 5);
    gfx.fillStyle(0x090c12, 1);
    gfx.fillCircle(cx, cy, 2);
  }

  drawMinimap(trackPoints, playerX, playerY, remoteCars) {
    if (!trackPoints || trackPoints.length < 2) return;

    const pad = 10;
    const innerW = this.minimapW - pad * 2;
    const innerH = this.minimapH - pad * 2;

    if (this.cachedTrackPoints !== trackPoints) {
      this.cachedTrackPoints = trackPoints;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (let i = 0; i < trackPoints.length; i++) {
        const p = trackPoints[i];
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      this.mapBounds = { minX, maxX, minY, maxY };
      this.mapScaleX = innerW / (maxX - minX || 1);
      this.mapScaleY = innerH / (maxY - minY || 1);

      this.minimapTrackGfx.clear();
      this.minimapTrackGfx.lineStyle(2, 0x3d4b60, 0.7);

      const scaledPoints = trackPoints.map(p => ({
        x: this.minimapX + pad + (p.x - minX) * this.mapScaleX,
        y: this.minimapY + pad + (p.y - minY) * this.mapScaleY,
      }));

      this.minimapTrackGfx.strokePoints(scaledPoints, true);
    }

    const { minX, minY } = this.mapBounds;
    const dotsGfx = this.minimapDotsGfx;
    dotsGfx.clear();

    // Draw opponents
    if (remoteCars) {
      const renderCar = (carObj, color) => {
        if (!carObj || !carObj.sprite) return;
        const mx = this.minimapX + pad + (carObj.sprite.x - minX) * this.mapScaleX;
        const my = this.minimapY + pad + (carObj.sprite.y - minY) * this.mapScaleY;
        dotsGfx.fillStyle(color || 0x37e5dc, 0.95);
        dotsGfx.fillCircle(mx, my, 2.5);
      };

      if (remoteCars instanceof Map) {
        remoteCars.forEach(r => renderCar(r.car, r.car.carColor));
      } else if (Array.isArray(remoteCars)) {
        remoteCars.forEach(riv => renderCar(riv, riv.carColor));
      }
    }

    // Draw player dot
    const px = this.minimapX + pad + (playerX - minX) * this.mapScaleX;
    const py = this.minimapY + pad + (playerY - minY) * this.mapScaleY;
    dotsGfx.fillStyle(0xff6b35, 1);
    dotsGfx.fillCircle(px, py, 3.5);
    dotsGfx.fillStyle(0xffffff, 0.9);
    dotsGfx.fillCircle(px, py, 1.5);
  }

  createButton(x, y, label, action) {
    const button = this.scene.add.text(x, y, `[ ${label} ]`, {
      fontFamily: 'DM Mono', fontSize: '10px', color: '#8390a8', backgroundColor: '#0b111a', padding: { left: 7, right: 7, top: 5, bottom: 5 },
    }).setOrigin(0).setScrollFactor(0).setDepth(22).setInteractive({ useHandCursor: true });

    button.on('pointerover', () => {
      button.setColor('#ff6b35');
      this.scene.audio.ui();
    });
    button.on('pointerout', () => button.setColor('#8390a8'));
    button.on('pointerdown', action);
    this.elements.push(button);
  }

  update(car, score, lap, lapTime, bestLap, position, totalPlayers = 4, trackPoints = null, remoteCars = null, medalThresholds = null) {
    const kmh = Math.round(car.speed * 0.42);

    this.speedText.setText(String(kmh).padStart(3, '0'));
    this.scoreText.setText(String(Math.floor(score)).padStart(6, '0'));
    this.gearText.setText(`GEAR  ${kmh < 1 ? 'N' : Math.min(6, Math.ceil(kmh / 35))}`);
    this.timerText.setText(this.formatTimeMs(lapTime));
    this.bestText.setText(`BEST  ${bestLap ? this.formatTimeMs(bestLap) : '--:--.---'}`);
    this.positionText.setText(`POS  ${position} / ${totalPlayers}`);
    this.lapText.setText(`LAP  ${Math.min(lap, this.totalLaps)} / ${this.totalLaps}`);
    this.updateDriftChallenge(score, medalThresholds);

    // Speedometer needle and arc
    this.drawGauge(car.speed);

    // Minimap
    if (trackPoints) {
      this.drawMinimap(trackPoints, car.sprite.x, car.sprite.y, remoteCars);
    }

    // Drift / Combo popup
    if (car.drifting) {
      const currentPoints = Math.floor(car.driftPoints * car.comboMultiplier);
      const text = `+${currentPoints} COMBO x${car.comboMultiplier.toFixed(1)}`;
      this.driftScorePopup.setText(text).setAlpha(1);

      if (car.comboMultiplier > this.lastComboMultiplier + 0.1 && !this.isComboTweenRunning) {
        this.isComboTweenRunning = true;
        this.scene.tweens.add({
          targets: this.driftScorePopup,
          scale: 1.25,
          duration: 90,
          yoyo: true,
          onComplete: () => {
            this.driftScorePopup.setScale(1);
            this.isComboTweenRunning = false;
          },
        });
      }
      this.lastComboMultiplier = car.comboMultiplier;
    } else {
      if (this.driftScorePopup.alpha > 0) {
        this.driftScorePopup.setAlpha(0);
      }
      this.lastComboMultiplier = 1;
    }
  }

  updateDriftChallenge(score, thresholds) {
    if (!thresholds) return;
    const tiers = [
      { name: 'BRONZE', score: thresholds.bronze, color: 0xcd7f32 },
      { name: 'SILVER', score: thresholds.silver, color: 0xb4c2d9 },
      { name: 'GOLD', score: thresholds.gold, color: 0xffd166 },
    ];
    const completed = tiers.filter(tier => score >= tier.score).length;
    const next = tiers[completed];
    const previousScore = completed > 0 ? tiers[completed - 1].score : 0;
    const progress = next
      ? Phaser.Math.Clamp((score - previousScore) / (next.score - previousScore), 0, 1)
      : 1;

    this.challengeText
      .setText(next
        ? `${next.name}  ${Math.floor(score).toLocaleString()} / ${next.score.toLocaleString()}`
        : 'GOLD MEDAL EARNED')
      .setColor(next ? `#${next.color.toString(16).padStart(6, '0')}` : '#ffd166');

    this.challengeBar.clear();
    this.challengeBar.fillStyle(0x263244, 1).fillRoundedRect(36, 130, 338, 6, 3);
    if (progress > 0) {
      this.challengeBar.fillStyle(next ? next.color : 0xffd166, 1)
        .fillRoundedRect(36, 130, 338 * progress, 6, 3);
    }
  }

  formatTimeMs(seconds) {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    const ms = Math.floor((seconds % 1) * 1000);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}.${ms.toString().padStart(3, '0')}`;
  }

  showCountdown(text) {
    this.countdown.setText(text).setAlpha(1).setScale(0.65);
    this.scene.tweens.add({ targets: this.countdown, scale: 1, duration: 180, yoyo: true, hold: 480 });
  }

  showNotification(text) {
    this.notification.setText(text).setAlpha(1).setScale(0.8);
    this.scene.tweens.add({
      targets: this.notification,
      scale: 1,
      duration: 140,
      yoyo: true,
      hold: 550,
      onComplete: () => this.notification.setAlpha(0),
    });
  }

  setPaused(value) {
    this.pauseText.setVisible(value);
  }
}
