import Phaser from 'phaser';
import { CAR_DEFS, statsToPhysics } from '../data/cars.js';

export default class Car {
  constructor(scene, x, y, carDef, carColor = null, isPlayer = false, isRemote = false) {
    this.scene = scene;
    this.isPlayer = isPlayer;
    this.isRemote = isRemote;

    this.carDef = (carDef && carDef.stats) ? carDef : CAR_DEFS[0];
    this.carColor = carColor ?? this.carDef.color;
    this.accent = this.carDef.accent ?? 0xffffff;
    this.physics = statsToPhysics(this.carDef.stats);

    this.velocity = new Phaser.Math.Vector2();
    this.angle = -Math.PI / 2;
    this.speed = 0;
    this.progress = isPlayer ? 0.02 : Phaser.Math.FloatBetween(0.08, 0.36);
    this.lapStartedAt = 0;

    this.drifting = false;
    this.driftTime = 0;
    this.driftPoints = 0;
    this.comboMultiplier = 1;
    this.driftGrace = 0;
    this.collisionCooldown = 0;

    // Remote interpolation
    this.targetX = x;
    this.targetY = y;
    this.targetAngle = -Math.PI / 2;

    // Lap tracking
    this.lap = 1;
    this.finished = false;
    this.finishTime = 0;
    this.lapTimes = [];

    this.sprite = scene.add.container(x, y).setDepth(isPlayer ? 12 : 10);
    this.createSportsCarGraphic(this.carColor, this.accent);
  }

  createSportsCarGraphic(color, accent) {
    const shadow = this.scene.add.graphics();
    shadow.fillStyle(0x020407, 0.5).fillEllipse(1, 3, 61, 31);
    this.sprite.add(shadow);

    const wheels = this.scene.add.graphics();
    wheels.fillStyle(0x07090d).fillRoundedRect(-21, -17, 14, 8, 3).fillRoundedRect(9, -17, 14, 8, 3)
      .fillRoundedRect(-21, 9, 14, 8, 3).fillRoundedRect(9, 9, 14, 8, 3);
    wheels.fillStyle(0x626b78).fillCircle(-14, -13, 2).fillCircle(16, -13, 2).fillCircle(-14, 13, 2).fillCircle(16, 13, 2);
    this.sprite.add(wheels);

    const body = this.scene.add.graphics();
    body.fillStyle(0x070a10, 0.65).fillRoundedRect(-28, -14, 56, 28, 9);
    body.fillStyle(color).fillRoundedRect(-26, -13, 52, 26, 8);
    body.fillStyle(accent, 0.22).fillRoundedRect(-20, -10, 39, 20, 6);
    body.fillStyle(0x101a29).fillRoundedRect(-8, -10, 20, 20, 5);
    body.fillStyle(0x7bd8e8, 0.8).fillRoundedRect(-5, -8, 8, 16, 3);
    body.fillStyle(0x183b51, 0.95).fillRoundedRect(4, -8, 7, 16, 3);
    body.fillStyle(0xffffff, 0.14).fillRoundedRect(-19, -9, 4, 18, 2);
    this.sprite.add(body);

    this.headlights = this.scene.add.graphics();
    this.headlights.fillStyle(0xd9fbff, 0.95).fillRoundedRect(20, -9, 6, 6, 2).fillRoundedRect(20, 3, 6, 6, 2);
    this.sprite.add(this.headlights);

    this.brakeLights = this.scene.add.graphics();
    this.brakeLights.fillStyle(0xff273f, 1).fillRoundedRect(-26, -9, 6, 6, 2).fillRoundedRect(-26, 3, 6, 6, 2);
    this.brakeLights.setAlpha(0);
    this.sprite.add(this.brakeLights);

    this.driftGlow = this.scene.add.graphics();
    this.driftGlow.lineStyle(2, 0xffb347, 0.9).strokeRoundedRect(-30, -16, 60, 32, 10);
    this.driftGlow.setAlpha(0);
    this.sprite.add(this.driftGlow);
  }

  updateRemote(x, y, angle, speed, drifting) {
    this.targetX = x;
    this.targetY = y;
    this.targetAngle = angle;
    this.speed = speed;
    this.drifting = drifting;
  }

  update(input, dt, track) {
    if (this.isRemote) {
      const follow = 1 - Math.exp(-dt * 12);
      this.sprite.x = Phaser.Math.Linear(this.sprite.x, this.targetX, follow);
      this.sprite.y = Phaser.Math.Linear(this.sprite.y, this.targetY, follow);
      const angleDiff = Phaser.Math.Angle.Wrap(this.targetAngle - this.angle);
      this.angle += angleDiff * follow;
      this.sprite.rotation = this.angle;
      this.updateVisualState(false, this.drifting);
      return;
    }

    if (!this.isPlayer) {
      this.updateAi(dt, track);
      return;
    }

    const forward = new Phaser.Math.Vector2(Math.cos(this.angle), Math.sin(this.angle));
    const right = new Phaser.Math.Vector2(-forward.y, forward.x);
    const forwardSpeed = this.velocity.dot(forward);
    const lateralSpeed = this.velocity.dot(right);
    const steering = (input.left ? -1 : 0) + (input.right ? 1 : 0);
    const handbrake = input.drift && Math.abs(forwardSpeed) > 85;

    if (input.up) {
      const boostAcceleration = input.nitro ? this.physics.nitroBoost : 0;
      this.velocity.add(forward.clone().scale((this.physics.acceleration + boostAcceleration) * dt));
    } else if (input.down && forwardSpeed > 15) {
      this.velocity.add(forward.clone().scale(-this.physics.braking * dt));
    } else if (input.down) {
      this.velocity.add(forward.clone().scale(-this.physics.reverseAcceleration * dt));
    }

    const surface = track.getSurface(this.sprite.x, this.sprite.y);
    this.offRoad = surface.name !== 'road';
    const surfaceGrip = surface.grip;
    const targetGrip = (handbrake ? this.physics.driftGrip : this.physics.normalGrip) * surfaceGrip;
    this.velocity.add(right.clone().scale(-lateralSpeed * Math.min(1, targetGrip * dt)));
    if (!input.up && !input.down) {
      this.velocity.add(this.velocity.clone().scale(-Math.min(1, (this.physics.rollingFriction * dt) / Math.max(100, this.velocity.length()))));
    }

    const speedRatio = Phaser.Math.Clamp(Math.abs(forwardSpeed) / this.physics.maxSpeed, 0, 1);
    const reverseDirection = forwardSpeed < -10 ? -1 : 1;
    this.angle += steering * this.physics.steering * (0.22 + speedRatio * 0.95) * reverseDirection * (handbrake ? 1.25 : 1) * dt;

    const maxAllowedSpeed = input.nitro && input.up ? (this.physics.maxSpeed + this.physics.nitroBoost) : this.physics.maxSpeed;
    this.velocity.limit(maxAllowedSpeed);

    if (this.velocity.dot(forward) < this.physics.reverseSpeed) {
      this.velocity = forward.clone().scale(this.physics.reverseSpeed).add(right.clone().scale(lateralSpeed));
    }

    this.sprite.x += this.velocity.x * dt * surface.speed;
    this.sprite.y += this.velocity.y * dt * surface.speed;
    this.speed = this.velocity.length();
    this.sprite.rotation = this.angle;

    if (this.offRoad && this.speed > 80 && Math.random() < dt * 18) {
      this.scene.spawnDust(this.sprite.x, this.sprite.y);
    }
    this.resolveTrackCollision(track, dt);
    this.updateVisualState(input.down || forwardSpeed < -5, handbrake);

    if (Math.abs(lateralSpeed) > 115 && !handbrake) {
      this.scene.audio.squeal(Math.min(1, Math.abs(lateralSpeed) / 220));
    }
    this.updateDrift(handbrake, forwardSpeed, lateralSpeed, dt);

    if (input.nitro && input.up && forwardSpeed > 280) {
      this.scene.spawnBoost(this.sprite.x, this.sprite.y, this.angle);
    }
  }

  updateAi(dt, track) {
    if (this.finished) return;
    this.progress += dt * 0.035;
    if (this.progress >= 1) {
      this.progress -= 1;
      this.lapTimes.push(this.scene.elapsed - this.lapStartedAt);
      this.lapStartedAt = this.scene.elapsed;
      this.lap += 1;
      if (this.lap > this.scene.totalLaps) {
        this.finished = true;
        this.finishTime = this.scene.elapsed;
        return;
      }
    }

    const target = track.getPoint(this.progress);
    const next = track.getPoint(this.progress + 0.01);
    this.angle = Phaser.Math.Angle.Between(target.x, target.y, next.x, next.y);
    const follow = 1 - Math.exp(-dt * 10);
    this.sprite.x = Phaser.Math.Linear(this.sprite.x, target.x, follow);
    this.sprite.y = Phaser.Math.Linear(this.sprite.y, target.y, follow);
    this.sprite.rotation = this.angle;
    this.speed = this.physics ? (this.physics.maxSpeed * 0.55) : 240;
  }

  resolveTrackCollision(track, dt) {
    this.collisionCooldown = Math.max(0, this.collisionCooldown - dt);
    const nearest = track.getNearest(this.sprite.x, this.sprite.y);
    if (nearest.distance <= 72) return;

    const safePoint = track.points[nearest.index];
    const normal = new Phaser.Math.Vector2(safePoint.x - this.sprite.x, safePoint.y - this.sprite.y).normalize();
    this.sprite.x = safePoint.x + normal.x * 46;
    this.sprite.y = safePoint.y + normal.y * 46;
    const intoWall = this.velocity.dot(normal);
    if (intoWall > 0 && this.collisionCooldown === 0) {
      this.velocity.subtract(normal.clone().scale(intoWall * 1.45));
      this.velocity.scale(0.42);
      this.scene.onMajorCollision();
      this.scene.showCollision(this.sprite.x, this.sprite.y);
      this.collisionCooldown = 0.28;
    }
  }

  updateVisualState(braking, handbrake) {
    this.brakeLights.setAlpha(braking ? 1 : 0);
    this.driftGlow.setAlpha(handbrake && this.drifting ? 0.8 : 0);
    this.headlights.setAlpha(this.offRoad ? 0.7 : 1);
  }

  showCollisionFlash() {
    this.driftGlow.setAlpha(1);
    this.scene.tweens.add({ targets: this.driftGlow, alpha: 0, duration: 240 });
  }

  updateDrift(handbrake, forwardSpeed, lateralSpeed, dt) {
    const velocityAngle = this.velocity.length() > 10 ? this.velocity.angle() : this.angle;
    const driftAngle = Math.abs(Phaser.Math.Angle.Wrap(velocityAngle - this.angle));
    const isDrifting = handbrake && Math.abs(forwardSpeed) > 100 && driftAngle > Phaser.Math.DegToRad(7);

    if (isDrifting) {
      if (!this.drifting && this.driftGrace <= 0) this.comboMultiplier = 1;
      this.drifting = true;
      this.driftTime += dt;
      this.comboMultiplier = Math.min(5, this.comboMultiplier + dt * 0.18);
      this.driftPoints += Math.max(1, Math.abs(forwardSpeed) * Phaser.Math.RadToDeg(driftAngle) * 0.018) * dt;
      this.scene.handleDrift(this, driftAngle, lateralSpeed, dt);
    } else if (this.drifting) {
      this.drifting = false;
      this.scene.finishDrift(this);
      this.driftGrace = 1.3;
    } else if (this.driftGrace > 0) {
      this.driftGrace -= dt;
    } else {
      this.comboMultiplier = 1;
    }
  }

  getRearTirePositions() {
    const rear = new Phaser.Math.Vector2(Math.cos(this.angle + Math.PI), Math.sin(this.angle + Math.PI));
    const side = new Phaser.Math.Vector2(-rear.y, rear.x);
    return [
      { x: this.sprite.x + rear.x * 17 + side.x * 10, y: this.sprite.y + rear.y * 17 + side.y * 10 },
      { x: this.sprite.x + rear.x * 17 - side.x * 10, y: this.sprite.y + rear.y * 17 - side.y * 10 },
    ];
  }

  reset(x, y, angle = -Math.PI / 2) {
    this.sprite.setPosition(x, y);
    this.targetX = x;
    this.targetY = y;
    this.targetAngle = angle;
    this.angle = angle;
    this.sprite.rotation = angle;
    this.velocity.set(0, 0);
    this.speed = 0;
    this.drifting = false;
    this.driftTime = 0;
    this.driftPoints = 0;
    this.comboMultiplier = 1;
    this.finished = false;
    this.finishTime = 0;
  }
}
