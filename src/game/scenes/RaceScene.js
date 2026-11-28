import Phaser from 'phaser';
import { TrackSystem } from '../systems/TrackSystem.js';
import Car from '../objects/Car.js';
import { CAR_DEFS } from '../data/cars.js';
import HUD from '../ui/HUD.js';
import { getSharedAudio } from '../systems/AudioSystem.js';
import { getDriverProfile, submitLapRecord } from '../systems/LeaderboardSystem.js';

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
    this.bestLap = 0;
    this.driftMedalTier = 0;
    this.audio = getSharedAudio();
    this.touchState = { left: false, right: false, drift: false };
    this.sparkCount = 0;
    this.boostCount = 0;
    this.dustCount = 0;
    this.smokeCount = 0;
    this.syncFrame = 0;
    this.remoteCars = new Map();
    this.rivals = [];
    this.raceEnded = false;
    this.ending = false;
  }

  init(data) {
    this.gameData = data || {};
    this.score = 0;
    this.elapsed = 0;
    this.paused = false;
    this.raceStarted = false;
    this.lap = 1;
    this.lapTime = 0;
    this.driftMedalTier = 0;
    this.lastTrackIndex = 0;
    this.position = 1;
    this.raceEnded = false;
    this.ending = false;
    this.remoteCars = new Map();
    this.rivals = [];
    this.skidMarks = [];
    this.sparkCount = 0;
    this.boostCount = 0;
    this.dustCount = 0;
    this.smokeCount = 0;
    this.syncFrame = 0;

    this.network = this.gameData.network || null;
    this.timeTrial = Boolean(this.gameData.timeTrial);
    this.totalLaps = this.timeTrial ? 1 : (this.gameData.totalLaps || 3);
    this.carDef = this.gameData.carDef || CAR_DEFS[0];
    this.carColor = this.gameData.carColor ?? this.carDef.color;
    this.trackId = this.gameData.trackId || 'tokyo';
    this.bestLapKey = `drift-legends-best-lap-${this.trackId}`;
    this.trackBestScoreKey = `drift-legends-best-score-${this.trackId}`;
    this.trackBestScore = Number(localStorage.getItem(this.trackBestScoreKey) || 0);
    this.driftMedalThresholds = {
      bronze: this.totalLaps * 450,
      silver: this.totalLaps * 900,
      gold: this.totalLaps * 1500,
    };
    const savedBest = localStorage.getItem(this.bestLapKey);
    const previousBest = this.trackId === 'tokyo' ? localStorage.getItem('drift-legends-best-lap') : null;
    this.bestLap = Number(savedBest || previousBest || 0);
  }

  create() {
    this.cameras.main.setBackgroundColor(0x0c1119);
    this.cameras.main.fadeIn(350, 9, 12, 18);
    this.add.rectangle(0, 0, 1600, 900, 0x111924).setOrigin(0);

    const trackParam = this.gameData.customTrack || this.trackId;
    this.track = new TrackSystem(this, trackParam);
    this.keys = this.input.keyboard.addKeys('A,D,LEFT,RIGHT,SPACE,ESC,R');

    const start = this.track.getPoint(0.02);
    const next = this.track.getPoint(0.03);
    const startAngle = Phaser.Math.Angle.Between(start.x, start.y, next.x, next.y);

    this.player = new Car(this, start.x, start.y, this.carDef, this.carColor, true, false);
    this.player.angle = startAngle;
    this.player.sprite.rotation = startAngle;
    this.lastTrackIndex = this.track.getNearest(start.x, start.y).index;

    if (this.timeTrial) {
      this.rivals = [];
    } else if (this.network && this.gameData.players && this.gameData.players.length > 1) {
      this.rivals = [];
      const others = this.gameData.players.filter(p => p.id !== this.network.myId);
      others.forEach((p, idx) => {
        const offset = 0.02 - (idx + 1) * 0.02;
        const pPoint = this.track.getPoint(Phaser.Math.Wrap(offset, 0, 1));
        const carDef = CAR_DEFS.find(c => c.id === p.carId) || CAR_DEFS[(idx + 1) % CAR_DEFS.length];
        const car = new Car(this, pPoint.x, pPoint.y, carDef, p.carColor, false, true);
        car.angle = startAngle;
        car.sprite.rotation = startAngle;
        this.remoteCars.set(p.id, {
          car,
          name: p.name || `Player ${idx + 2}`,
          id: p.id,
          finished: false,
          finishTime: null,
          lapTimes: [],
        });
      });
    } else {
      this.rivals = [
        { carDef: CAR_DEFS[1], color: 0x37e5dc },
        { carDef: CAR_DEFS[3], color: 0xb4c2d9 },
        { carDef: CAR_DEFS[2], color: 0x9b6cff },
      ].map(({ carDef, color }) => {
        const progress = Phaser.Math.FloatBetween(0.005, 0.05);
        const point = this.track.getPoint(progress);
        const rival = new Car(this, point.x, point.y, carDef, color, false, false);
        rival.progress = progress;
        return rival;
      });
    }

    if (this.network) {
      this.networkGameStateListener = (d) => {
        const remote = this.remoteCars.get(d.id);
        if (remote) {
          remote.car.updateRemote(d.x, d.y, d.a, d.s, d.d);
          if (d.l !== undefined) remote.car.lap = d.l;
        }
      };
      this.networkFinishListener = (d) => this.onRemoteFinish(d);

      this.network.on('game-state', this.networkGameStateListener);
      this.network.on('race-finish', this.networkFinishListener);
    }

    this.hud = new HUD(this, this.totalLaps);
    this.createTouchControls();

    this.input.on('pointerdown', () => this.audio.unlock());
    this.input.keyboard.on('keydown', () => this.audio.unlock());
    this.speedOverlay = this.add.rectangle(640, 360, 1280, 720, 0x37e5dc, 0).setScrollFactor(0).setDepth(18);

    this.startCountdown();

    this.input.keyboard.on('keydown-ESC', () => this.togglePause());
    this.input.keyboard.on('keydown-R', () => {
      if (!this.player.finished) {
        this.player.reset(start.x, start.y, startAngle);
      }
    });

    this.events.once('shutdown', () => {
      if (this.network) {
        if (this.networkGameStateListener) this.network.off('game-state', this.networkGameStateListener);
        if (this.networkFinishListener) this.network.off('race-finish', this.networkFinishListener);
      }
    });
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
        } else {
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
    this.scene.restart(this.gameData);
  }

  togglePause() {
    this.paused = !this.paused;
    this.hud.setPaused(this.paused);
    this.audio.updateEngine(this.player.speed, false, this.paused);
  }

  returnToMenu() {
    this.audio.ui();
    if (this.network) {
      this.network.destroy();
    }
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
    this.dustCount += 1;
    const dust = this.add.circle(x, y, Phaser.Math.Between(3, 7), 0xc39a6b, 0.35).setDepth(8);
    this.tweens.add({
      targets: dust,
      alpha: 0,
      scale: 2.4,
      duration: 460,
      onComplete: () => {
        dust.destroy();
        this.dustCount -= 1;
      },
    });
  }

  createTouchControls() {
    const width = this.scale.width;
    const controls = [
      ['◀', 74, 606, 'left'],
      ['▶', 164, 606, 'right'],
      ['DRIFT', width - 150, 640, 'drift'],
    ];
    controls.forEach(([label, x, y, key]) => {
      const button = this.add.text(x, y, label, {
        fontFamily: 'DM Mono',
        fontSize: label.length > 1 ? '10px' : '25px',
        color: '#edf3ff',
        backgroundColor: '#0b111a',
        padding: { left: 13, right: 13, top: 10, bottom: 10 },
      }).setOrigin(0.5).setAlpha(0.35).setScrollFactor(0).setDepth(22).setInteractive();

      button.on('pointerdown', () => {
        this.audio.unlock();
        this.touchState[key] = true;
      });
      button.on('pointerup', () => {
        this.touchState[key] = false;
      });
      button.on('pointerout', () => {
        this.touchState[key] = false;
      });
    });
  }

  spawnSmoke(x, y) {
    if (this.smokeCount > 40) return;
    this.smokeCount += 1;
    const puff = this.add.circle(x, y, Phaser.Math.Between(4, 8), 0xc5d0d8, 0.32).setDepth(8);
    this.tweens.add({
      targets: puff,
      alpha: 0,
      scale: 2.2,
      duration: 430,
      onComplete: () => {
        puff.destroy();
        this.smokeCount -= 1;
      },
    });
  }

  spawnSkidMarks(car) {
    this.skidMarks = this.skidMarks.filter(mark => mark.active);
    car.getRearTirePositions().forEach((tire) => {
      const mark = this.add.rectangle(tire.x, tire.y, 4, 13, 0x11151d, 0.55).setRotation(car.angle).setDepth(7);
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
    const flame = this.add.triangle(x - Math.cos(angle) * 28, y - Math.sin(angle) * 28, 0, 9, 32, 0, 32, 18, 0xffd166, 0.8).setRotation(angle).setDepth(9);
    this.tweens.add({
      targets: flame,
      alpha: 0,
      scale: 0.3,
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
    this.cameras.main.shake(180, 0.008);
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

  handleDrift(car, driftAngle, lateralSpeed, dt) {
    car.getRearTirePositions().forEach(tire => this.spawnSmoke(tire.x, tire.y));
    this.spawnSkidMarks(car);
    this.audio.squeal(Math.min(1, Math.abs(lateralSpeed) / 220));
    this.score += Math.max(1, Math.abs(lateralSpeed) * Phaser.Math.RadToDeg(driftAngle) * 0.012)
      * car.comboMultiplier * dt;
    this.checkDriftMedals();
    if (car.driftTime > 0.18 && Math.floor(car.driftTime * 10) % 8 === 0) {
      const label = car.driftTime > 2.2 ? 'PERFECT DRIFT' : car.driftTime > 1.1 ? 'GREAT DRIFT' : 'NICE DRIFT';
      this.hud.showNotification(label);
    }
  }

  finishDrift(car) {
    if (car.driftTime < 0.22) {
      car.comboMultiplier = 1;
      car.driftTime = 0;
      car.driftPoints = 0;
      return;
    }
    this.score += car.driftPoints * car.comboMultiplier;
    this.checkDriftMedals();
    this.hud.showNotification(car.comboMultiplier >= 2.5 ? 'PERFECT DRIFT' : car.comboMultiplier >= 1.5 ? 'GREAT DRIFT' : 'NICE DRIFT');
    car.driftTime = 0;
    car.driftPoints = 0;
  }

  checkDriftMedals() {
    const thresholds = [
      { score: this.driftMedalThresholds.bronze, label: 'BRONZE' },
      { score: this.driftMedalThresholds.silver, label: 'SILVER' },
      { score: this.driftMedalThresholds.gold, label: 'GOLD' },
    ];
    let earnedTier = this.driftMedalTier;
    while (this.driftMedalTier < thresholds.length && this.score >= thresholds[this.driftMedalTier].score) {
      this.driftMedalTier += 1;
    }
    if (this.driftMedalTier > earnedTier) {
      this.hud.showNotification(`${thresholds[this.driftMedalTier - 1].label} DRIFT MEDAL!`);
    }
  }

  onMajorCollision() {
    this.player.comboMultiplier = 1;
    this.player.driftGrace = 0;
    this.hud.showNotification('COMBO LOST');
  }

  onRemoteFinish(data) {
    const remote = this.remoteCars.get(data.id);
    if (remote) {
      remote.finished = true;
      remote.finishTime = data.finishTime;
      remote.lapTimes = data.lapTimes || [];
      remote.car.finished = true;
    }
    this.checkAllFinished();
  }

  checkAllFinished() {
    if (!this.player.finished) return;
    let allDone = true;
    this.remoteCars.forEach(r => {
      if (!r.finished) allDone = false;
    });

    if (allDone && !this.raceEnded) {
      this.raceEnded = true;
      this.time.delayedCall(1600, () => this.endRace());
    } else if (!this.finishTimeout) {
      this.finishTimeout = this.time.delayedCall(25000, () => {
        if (!this.raceEnded) {
          this.raceEnded = true;
          this.endRace();
        }
      });
    }
  }

  waitForSoloResults() {
    const finishIfReady = () => {
      if (this.ending) return;
      this.soloFinishPoll?.remove();
      this.time.delayedCall(1200, () => this.endRace());
    };

    if (this.rivals.every(rival => rival.finished)) {
      finishIfReady();
      return;
    }

    this.soloFinishPoll = this.time.addEvent({
      delay: 500,
      loop: true,
      callback: () => {
        if (this.rivals.every(rival => rival.finished)) finishIfReady();
      },
    });
    this.time.delayedCall(10000, () => {
      this.soloFinishPoll?.remove();
      this.endRace();
    });
  }

  async endRace() {
    if (this.ending) return;
    this.ending = true;

    let timeTrialRecord = null;
    let timeTrialError = '';
    if (this.timeTrial && this.player.lapTimes.length > 0) {
      try {
        const fastestLap = Math.min(...this.player.lapTimes);
        timeTrialRecord = await submitLapRecord(this.trackId, fastestLap);
      } catch (error) {
        timeTrialError = error.message;
      }
    }

    const list = [];
    list.push({
      id: this.network ? this.network.myId : (this.timeTrial ? getDriverProfile().playerId : 'player'),
      name: this.network ? this.network.playerName : (this.timeTrial ? getDriverProfile().playerName : 'Player'),
      finishTime: this.player.finishTime || this.elapsed,
      lapTimes: this.player.lapTimes,
      carDef: this.carDef,
      carColor: this.carColor,
      isPlayer: true,
    });

    this.remoteCars.forEach(r => {
      list.push({
        id: r.id,
        name: r.name,
        finishTime: r.finishTime || (this.elapsed + 99),
        lapTimes: r.lapTimes,
        carDef: r.car.carDef,
        carColor: r.car.carColor,
        isPlayer: false,
      });
    });

    if (!this.network) {
      this.rivals.forEach((riv, i) => {
        list.push({
          id: `ai-${i}`,
          name: `Rival ${i + 1}`,
          finishTime: riv.finished ? riv.finishTime : null,
          lapTimes: riv.lapTimes,
          carDef: riv.carDef,
          carColor: riv.carColor,
          isPlayer: false,
        });
      });
    }

    list.sort((a, b) => a.finishTime - b.finishTime);
    const results = list.map((item, idx) => ({
      ...item,
      position: idx + 1,
    }));

    const driftScore = Math.floor(this.score);
    const newTrackRecord = driftScore > this.trackBestScore;
    if (newTrackRecord) {
      this.trackBestScore = driftScore;
      localStorage.setItem(this.trackBestScoreKey, String(driftScore));
    }

    this.scene.start('ResultsScene', {
      results,
      network: this.network,
      totalLaps: this.totalLaps,
      carDef: this.carDef,
      carColor: this.carColor,
      driftScore,
      trackBestScore: this.trackBestScore,
      newTrackRecord,
      timeTrial: this.timeTrial,
      trackId: this.trackId,
      timeTrialRecord,
      timeTrialError,
      localBestLap: this.bestLap,
    });
  }

  update(_, delta) {
    if (this.paused || !this.raceStarted) {
      this.audio.updateEngine(0, false, true);
      return;
    }
    const dt = Math.min(delta / 1000, 0.04);
    const opponentsStillRacing = this.network
      ? Array.from(this.remoteCars.values()).some(racer => !racer.finished)
      : this.rivals.some(racer => !racer.finished);
    if (!this.player.finished || opponentsStillRacing) {
      this.elapsed += dt;
    }

    const input = this.player.finished ? {
      left: false, right: false, drift: false,
    } : {
      left: this.keys.A.isDown || this.keys.LEFT.isDown || this.touchState.left,
      right: this.keys.D.isDown || this.keys.RIGHT.isDown || this.touchState.right,
      drift: this.keys.SPACE.isDown || this.touchState.drift,
    };

    this.audio.updateEngine(this.player.speed, !this.player.finished, false);
    if (input.drift && !this.wasDrifting) this.audio.handbrake();
    this.wasDrifting = input.drift;

    this.player.update(input, dt, this.track);

    this.syncFrame = (this.syncFrame || 0) + 1;
    if (this.network && this.syncFrame % 2 === 0) {
      this.network.sendState({
        x: this.player.sprite.x,
        y: this.player.sprite.y,
        a: this.player.angle,
        s: this.player.speed,
        d: this.player.drifting,
        l: this.player.lap,
      });
    }

    this.remoteCars.forEach(r => r.car.update({}, dt, this.track));
    this.rivals.forEach(car => car.update({}, dt, this.track));

    if (!this.player.finished) {
      this.lapTime += dt;
    }

    const trackIndex = this.track.getNearest(this.player.sprite.x, this.player.sprite.y).index;
    if (this.lastTrackIndex > 100 && trackIndex < 20) {
      const completedTime = this.lapTime;
      const previousLap = this.player.lapTimes.length
        ? this.player.lapTimes[this.player.lapTimes.length - 1]
        : null;
      this.player.lapTimes.push(completedTime);
      this.lapTime = 0;

      if (!this.bestLap || completedTime < this.bestLap) {
        this.bestLap = completedTime;
        localStorage.setItem(this.bestLapKey, String(completedTime));
      }
      this.hud.setLastLap(completedTime, previousLap, completedTime <= this.bestLap);

      this.player.lap += 1;
      this.lap = this.player.lap;

      if (this.player.lap > this.totalLaps && !this.player.finished) {
        this.player.finished = true;
        this.player.finishTime = this.elapsed;
        this.hud.showNotification('RACE FINISHED!');

        if (this.network) {
          this.network.sendFinish(this.elapsed, this.player.lapTimes);
          this.checkAllFinished();
        } else {
          this.waitForSoloResults();
        }
      } else {
        this.hud.showNotification('LAP COMPLETE');
      }
    }
    this.lastTrackIndex = trackIndex;

    const racers = [];
    racers.push({
      id: 'player',
      finished: this.player.finished,
      finishTime: this.player.finishTime,
      lap: this.player.lap,
      index: trackIndex,
    });

    this.remoteCars.forEach(r => {
      const idx = this.track.getNearest(r.car.sprite.x, r.car.sprite.y).index;
      racers.push({
        id: r.id,
        finished: r.finished,
        finishTime: r.finishTime,
        lap: r.car.lap,
        index: idx,
      });
    });

    this.rivals.forEach((riv, i) => {
      const idx = this.track.getNearest(riv.sprite.x, riv.sprite.y).index;
      racers.push({
        id: `ai-${i}`,
        finished: riv.finished,
        finishTime: riv.finishTime,
        lap: riv.lap || 1,
        index: idx,
      });
    });

    racers.sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      const progA = a.lap * 128 + a.index;
      const progB = b.lap * 128 + b.index;
      return progB - progA;
    });

    const playerPos = racers.findIndex(r => r.id === 'player') + 1;
    this.position = playerPos > 0 ? playerPos : 1;
    const totalRacers = racers.length;

    const minimapOpponents = this.remoteCars.size > 0 ? this.remoteCars : this.rivals;
    this.hud.update(
      this.player,
      this.score,
      this.lap,
      this.lapTime,
      this.bestLap,
      this.position,
      totalRacers,
      this.track.points,
      minimapOpponents,
      this.driftMedalThresholds,
    );

    this.cameras.main.scrollX = Phaser.Math.Linear(this.cameras.main.scrollX, this.player.sprite.x - this.scale.width / 2, 0.04);
    this.cameras.main.scrollY = Phaser.Math.Linear(this.cameras.main.scrollY, this.player.sprite.y - this.scale.height / 2, 0.04);

    const speedRatio = Phaser.Math.Clamp(this.player.speed / 280, 0, 1);
    this.cameras.main.setZoom(1 - speedRatio * 0.06);
    this.speedOverlay.setAlpha(Math.max(0, speedRatio - 0.72) * 0.08);

    const best = Number(localStorage.getItem('drift-legends-best') || 0);
    if (this.score > best) {
      localStorage.setItem('drift-legends-best', String(Math.floor(this.score)));
    }
  }
}
