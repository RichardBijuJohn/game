import Phaser from 'phaser';
import { TrackSystem } from '../systems/TrackSystem.js';
import Car from '../objects/Car.js';
import HUD from '../ui/HUD.js';
import { getSharedAudio } from '../systems/AudioSystem.js';

export default class RaceScene extends Phaser.Scene {
  constructor() {
    super('RaceScene');
    this.score = 0;
    this.elapsed = 0;
    this.paused = false;
    this.skidMarks = [];
    this.raceStarted = false;
    this.lap = 1;
    this.lapTime = 0;
    this.lastTrackIndex = 0;
    this.position = 1;
    this.bestLap = Number(localStorage.getItem('drift-legends-best-lap') || 0);
    this.audio = getSharedAudio();
    this.touchState = { up: false, down: false, left: false, right: false, drift: false, nitro: false };
    this.sparkCount = 0;
    this.boostCount = 0;
  }

  create() {
    this.cameras.main.setBackgroundColor(0x0c1119);
    this.cameras.main.fadeIn(350, 9, 12, 18);
    this.add.rectangle(0, 0, 1600, 900, 0x111924).setOrigin(0);
    this.track = new TrackSystem(this);
    this.keys = this.input.keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE,SHIFT,ESC,R');

    const start = this.track.getPoint(.02);
    const next = this.track.getPoint(.03);
    const startAngle = Phaser.Math.Angle.Between(start.x, start.y, next.x, next.y);
    this.player = new Car(this, start.x, start.y, 0xff6b35, true);
    this.player.angle = startAngle;
    this.rivals = [
      new Car(this, this.track.getPoint(.08).x, this.track.getPoint(.08).y, 0x37e5dc, false, 0x123f58),
      new Car(this, this.track.getPoint(.14).x, this.track.getPoint(.14).y, 0xb4c2d9, false, 0x53627a),
      new Car(this, this.track.getPoint(.2).x, this.track.getPoint(.2).y, 0x9b6cff, false, 0x321e61),
    ];
    this.hud = new HUD(this);
    this.createTouchControls();
    this.input.on('pointerdown', () => this.audio.unlock());
    this.input.keyboard.on('keydown', () => this.audio.unlock());
    this.speedOverlay = this.add.rectangle(640, 360, 1280, 720, 0x37e5dc, 0).setScrollFactor(0).setDepth(18);
    this.startCountdown();
    this.input.keyboard.on('keydown-ESC', () => {
      this.togglePause();
    });
    this.input.keyboard.on('keydown-R', () => this.player.reset(start.x, start.y, startAngle));
  }

  startCountdown() {
    let count = 3;
    this.hud.showCountdown(String(count));
    this.audio.countdown(false);
    this.countdownTimer = this.time.addEvent({
      delay: 800,
      repeat: 3,
      callback: () => {
        count -= 1;
        if (count > 0) {
          this.hud.showCountdown(String(count));
          this.audio.countdown(false);
        }
        else {
          this.raceStarted = true;
          this.hud.showCountdown('GO!');
          this.audio.countdown(true);
          this.time.delayedCall(650, () => this.hud.countdown.setAlpha(0));
        }
      },
    });
  }

  restartRace() {
    this.audio.ui();
    this.scene.restart();
  }

  togglePause() {
    this.paused = !this.paused;
    this.hud.setPaused(this.paused);
    this.audio.updateEngine(this.player.speed, false, this.paused);
  }

  returnToMenu() {
    this.audio.ui();
    this.cameras.main.fadeOut(250, 9, 12, 18);
    this.time.delayedCall(250, () => this.scene.start('MenuScene'));
  }

  toggleMute() {
    this.audio.unlock();
    this.audio.toggleMute();
  }

  changeVolume(amount) {
    this.audio.unlock();
    this.audio.changeVolume(amount);
  }

  spawnDust(x, y) {
    if (this.dustCount > 24) return;
    this.dustCount = (this.dustCount || 0) + 1;
    const dust = this.add.circle(x, y, Phaser.Math.Between(3, 7), 0xc39a6b, .35).setDepth(8);
    this.tweens.add({ targets: dust, alpha: 0, scale: 2.4, duration: 460, onComplete: () => { dust.destroy(); this.dustCount -= 1; } });
  }

  createTouchControls() {
    const width = this.scale.width;
    const controls = [
      ['◀', 74, 606, 'left'], ['▶', 164, 606, 'right'],
      ['▲', width - 80, 575, 'up'], ['▼', width - 80, 660, 'down'],
      ['DRIFT', width - 230, 640, 'drift'], ['NITRO', width - 350, 640, 'nitro'],
    ];
    controls.forEach(([label, x, y, key]) => {
      const button = this.add.text(x, y, label, {
        fontFamily: 'DM Mono', fontSize: label.length > 1 ? '10px' : '25px',
        color: '#edf3ff', backgroundColor: '#0b111a', padding: { left: 13, right: 13, top: 10, bottom: 10 },
      }).setOrigin(.5).setAlpha(.35).setScrollFactor(0).setDepth(22).setInteractive();
      button.on('pointerdown', () => { this.audio.unlock(); this.touchState[key] = true; });
      button.on('pointerup', () => { this.touchState[key] = false; });
      button.on('pointerout', () => { this.touchState[key] = false; });
    });
  }

  spawnSmoke(x, y) {
    if (this.smokeCount > 40) return;
    this.smokeCount = (this.smokeCount || 0) + 1;
    const puff = this.add.circle(x, y, Phaser.Math.Between(4, 8), 0xc5d0d8, .32).setDepth(8);
    this.tweens.add({ targets: puff, alpha: 0, scale: 2.2, duration: 430, onComplete: () => { puff.destroy(); this.smokeCount -= 1; } });
  }

  spawnSkidMarks(car) {
    this.skidMarks = this.skidMarks.filter((mark) => mark.active);
    car.getRearTirePositions().forEach((tire) => {
      const mark = this.add.rectangle(tire.x, tire.y, 4, 13, 0x11151d, .55).setRotation(car.angle).setDepth(7);
      this.skidMarks.push(mark);
      this.tweens.add({
        targets: mark,
        alpha: 0,
        duration: 10000,
        onComplete: () => mark.destroy(),
      });
      while (this.skidMarks.length > 130) {
        const oldest = this.skidMarks.shift();
        if (oldest.active) oldest.destroy();
      }
    });
  }

  spawnBoost(x, y, angle) {
    if (this.boostCount >= 5) return;
    this.boostCount += 1;
    const flame = this.add.triangle(x - Math.cos(angle) * 28, y - Math.sin(angle) * 28, 0, 9, 32, 0, 32, 18, 0xffd166, .8).setRotation(angle).setDepth(9);
    this.tweens.add({
      targets: flame,
      alpha: 0,
      scale: .3,
      duration: 180,
      onComplete: () => {
        flame.destroy();
        this.boostCount -= 1;
      },
    });
  }

  showCollision(x, y) {
    if (this.sparkCount >= 12) return;
    this.player.showCollisionFlash();
    this.audio.collision();
    this.cameras.main.shake(180, .008);
    for (let i = 0; i < 6; i += 1) {
      if (this.sparkCount >= 12) break;
      this.sparkCount += 1;
      const spark = this.add.circle(x, y, Phaser.Math.Between(2, 4), 0xffd166).setDepth(14);
      this.tweens.add({
        targets: spark,
        x: x + Phaser.Math.Between(-35, 35),
        y: y + Phaser.Math.Between(-35, 35),
        alpha: 0,
        duration: 260,
        onComplete: () => {
          spark.destroy();
          this.sparkCount -= 1;
        },
      });
    }
  }

  handleDrift(car, driftAngle, lateralSpeed) {
    car.getRearTirePositions().forEach((tire) => this.spawnSmoke(tire.x, tire.y));
    this.spawnSkidMarks(car);
    this.audio.squeal(Math.min(1, Math.abs(lateralSpeed) / 220));
    this.score += Math.max(1, Math.abs(lateralSpeed) * Phaser.Math.RadToDeg(driftAngle) * .012) * car.comboMultiplier;
    if (car.driftTime > .18 && Math.floor(car.driftTime * 10) % 8 === 0) {
      const label = car.driftTime > 2.2 ? 'PERFECT DRIFT' : car.driftTime > 1.1 ? 'GREAT DRIFT' : 'NICE DRIFT';
      this.hud.showNotification(label);
    }
  }

  finishDrift(car) {
    if (car.driftTime < .22) {
      car.comboMultiplier = 1;
      car.driftTime = 0;
      car.driftPoints = 0;
      return;
    }
    this.score += car.driftPoints * car.comboMultiplier;
    this.hud.showNotification(car.comboMultiplier >= 2.5 ? 'PERFECT DRIFT' : car.comboMultiplier >= 1.5 ? 'GREAT DRIFT' : 'NICE DRIFT');
    car.driftTime = 0;
    car.driftPoints = 0;
  }

  onMajorCollision() {
    this.player.comboMultiplier = 1;
    this.player.driftGrace = 0;
    this.hud.showNotification('COMBO LOST');
  }

  update(_, delta) {
    if (this.paused || !this.raceStarted) {
      this.audio.updateEngine(0, false, true);
      return;
    }
    const dt = Math.min(delta / 1000, .04);
    this.elapsed += dt;
    const input = {
      up: this.keys.W.isDown || this.keys.UP.isDown || this.touchState.up,
      down: this.keys.S.isDown || this.keys.DOWN.isDown || this.touchState.down,
      left: this.keys.A.isDown || this.keys.LEFT.isDown || this.touchState.left,
      right: this.keys.D.isDown || this.keys.RIGHT.isDown || this.touchState.right,
      drift: this.keys.SPACE.isDown || this.touchState.drift,
      nitro: this.keys.SHIFT.isDown || this.touchState.nitro,
    };
    this.audio.updateEngine(this.player.speed, input.up, false);
    if (input.drift && !this.wasDrifting) this.audio.handbrake();
    this.wasDrifting = input.drift;
    this.player.update(input, dt, this.track);
    this.rivals.forEach((car) => car.update({}, dt, this.track));
    this.lapTime += dt;
    const trackIndex = this.track.getNearest(this.player.sprite.x, this.player.sprite.y).index;
    if (this.lastTrackIndex > 100 && trackIndex < 20) {
      const completedTime = this.lapTime;
      this.lap += 1;
      this.lapTime = 0;
      if (!this.bestLap || completedTime < this.bestLap) {
        this.bestLap = completedTime;
        localStorage.setItem('drift-legends-best-lap', String(completedTime));
      }
      this.hud.showNotification('LAP COMPLETE');
    }
    this.lastTrackIndex = trackIndex;
    const progress = [this.player, ...this.rivals].map((car) => this.track.getNearest(car.sprite.x, car.sprite.y).index);
    this.position = 1 + progress.filter((value) => value > trackIndex).length;
    this.hud.update(this.player, this.score, this.lap, this.lapTime, this.bestLap, this.position);
    this.cameras.main.scrollX = Phaser.Math.Linear(this.cameras.main.scrollX, this.player.sprite.x - this.scale.width / 2, .04);
    this.cameras.main.scrollY = Phaser.Math.Linear(this.cameras.main.scrollY, this.player.sprite.y - this.scale.height / 2, .04);
    if (this.elapsed > 1 && this.player.speed > 120) this.score += dt * 3;
    const speedRatio = Phaser.Math.Clamp(this.player.speed / 520, 0, 1);
    this.cameras.main.setZoom(1 - speedRatio * .06);
    this.speedOverlay.setAlpha(Math.max(0, speedRatio - .72) * .08);
    const best = Number(localStorage.getItem('drift-legends-best') || 0);
    if (this.score > best) localStorage.setItem('drift-legends-best', String(Math.floor(this.score)));
  }
}
