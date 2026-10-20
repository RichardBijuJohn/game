export default class HUD {
  constructor(scene) {
    this.scene = scene;
    const right = scene.scale.width - 164;
    const elements = [];
    const panel = scene.add.rectangle(20, 18, 360, 126, 0x080c13, .9).setOrigin(0).setStrokeStyle(1, 0x2b394e);
    elements.push(panel);
    elements.push(scene.add.text(38, 30, 'SPEED', { fontFamily: 'DM Mono', fontSize: '10px', color: '#8390a8' }));
    this.speedText = scene.add.text(36, 43, '000', { fontFamily: 'Barlow Condensed', fontSize: '58px', fontStyle: '700', color: '#edf3ff' });
    elements.push(this.speedText);
    elements.push(scene.add.text(132, 78, 'KM/H', { fontFamily: 'DM Mono', fontSize: '10px', color: '#37e5dc' }));
    this.gearText = scene.add.text(198, 34, 'GEAR  N', { fontFamily: 'DM Mono', fontSize: '12px', color: '#edf3ff' });
    this.timerText = scene.add.text(198, 58, 'LAP  00:00.00', { fontFamily: 'DM Mono', fontSize: '12px', color: '#ffb347' });
    this.bestText = scene.add.text(198, 82, 'BEST  --:--.--', { fontFamily: 'DM Mono', fontSize: '11px', color: '#8390a8' });
    elements.push(this.gearText, this.timerText, this.bestText);
    elements.push(scene.add.text(404, 28, 'DRIFT SCORE', { fontFamily: 'DM Mono', fontSize: '10px', color: '#8390a8' }));
    this.scoreText = scene.add.text(402, 44, '000000', { fontFamily: 'DM Mono', fontSize: '24px', color: '#ff6b35' });
    this.comboText = scene.add.text(404, 78, '', { fontFamily: 'DM Mono', fontSize: '12px', color: '#ffd166' });
    elements.push(this.scoreText, this.comboText);
    this.positionText = scene.add.text(Math.max(560, right), 28, 'POS  1 / 4', { fontFamily: 'DM Mono', fontSize: '12px', color: '#37e5dc' });
    this.lapText = scene.add.text(Math.max(560, right), 50, 'LAP  1 / 3', { fontFamily: 'DM Mono', fontSize: '12px', color: '#edf3ff' });
    elements.push(this.positionText, this.lapText);
    this.notification = scene.add.text(640, 250, '', { fontFamily: 'Barlow Condensed', fontSize: '32px', fontStyle: '700', color: '#ff6b35', stroke: '#090c12', strokeThickness: 7 }).setOrigin(.5);
    this.countdown = scene.add.text(640, 330, '', { fontFamily: 'Barlow Condensed', fontSize: '92px', fontStyle: '800', color: '#edf3ff', stroke: '#090c12', strokeThickness: 10 }).setOrigin(.5);
    this.pauseText = scene.add.text(640, 315, 'PAUSED', { fontFamily: 'Barlow Condensed', fontSize: '58px', fontStyle: '700', color: '#edf3ff', stroke: '#090c12', strokeThickness: 8 }).setOrigin(.5).setVisible(false);
    elements.push(this.notification, this.countdown, this.pauseText);
    this.createButton(Math.max(560, right), 92, 'RESTART', () => scene.restartRace());
    this.createButton(Math.max(560, right), 126, 'MENU', () => scene.returnToMenu());
    this.createButton(Math.max(560, right), 160, 'PAUSE', () => scene.togglePause());
    this.createButton(Math.max(560, right), 194, 'MUTE', () => scene.toggleMute());
    this.createButton(Math.max(560, right), 228, 'VOL +', () => scene.changeVolume(.08));
    this.createButton(Math.max(640, right + 80), 228, 'VOL -', () => scene.changeVolume(-.08));
    elements.push(scene.add.text(24, 680, 'WASD DRIVE   •   SPACE DRIFT   •   SHIFT NITRO   •   ESC PAUSE', { fontFamily: 'DM Mono', fontSize: '11px', color: '#7b879b' }));
    elements.forEach((element) => element.setScrollFactor(0).setDepth(20));
  }

  createButton(x, y, label, action) {
    const button = this.scene.add.text(x, y, `[ ${label} ]`, { fontFamily: 'DM Mono', fontSize: '10px', color: '#8390a8', backgroundColor: '#0b111a', padding: { left: 7, right: 7, top: 5, bottom: 5 } }).setOrigin(0).setScrollFactor(0).setDepth(22).setInteractive({ useHandCursor: true });
    button.on('pointerover', () => { button.setColor('#ff6b35'); this.scene.audio.ui(); });
    button.on('pointerout', () => button.setColor('#8390a8'));
    button.on('pointerdown', action);
  }

  update(car, score, lap, lapTime, bestLap, position) {
    const kmh = Math.round(car.speed * .42);
    this.speedText.setText(String(kmh).padStart(3, '0'));
    this.scoreText.setText(String(Math.floor(score)).padStart(6, '0'));
    this.comboText.setText(car.drifting ? `x${car.comboMultiplier.toFixed(1)} COMBO` : '');
    this.gearText.setText(`GEAR  ${kmh < 1 ? 'N' : Math.min(6, Math.ceil(kmh / 35))}`);
    this.timerText.setText(`LAP  ${this.formatTime(lapTime)}`);
    this.bestText.setText(`BEST ${bestLap ? this.formatTime(bestLap) : '--:--.--'}`);
    this.positionText.setText(`POS  ${position} / 4`);
    this.lapText.setText(`LAP  ${Math.min(lap, 3)} / 3`);
  }

  formatTime(seconds) {
    return `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toFixed(2).padStart(5, '0')}`;
  }

  showCountdown(text) {
    this.countdown.setText(text).setAlpha(1).setScale(.65);
    this.scene.tweens.add({ targets: this.countdown, scale: 1, duration: 180, yoyo: true, hold: 480 });
  }

  showNotification(text) {
    this.notification.setText(text).setAlpha(1).setScale(.8);
    this.scene.tweens.add({ targets: this.notification, scale: 1, duration: 140, yoyo: true, hold: 550, onComplete: () => this.notification.setAlpha(0) });
  }

  setPaused(value) { this.pauseText.setVisible(value); }
}
