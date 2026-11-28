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
    if (isPlayer) {
      this.physics.maxSpeed *= 1.35;
      this.physics.acceleration *= 1.25;
    }

    this.velocity = new Phaser.Math.Vector2();
    this.angle = -Math.PI / 2;
    this.speed = 0;
    this.progress = isPlayer ? 0.02 : Phaser.Math.FloatBetween(0.08, 0.36);
    this.lapStartedAt = 0;
    this.aiPace = Phaser.Math.FloatBetween(0.96, 1.04);
    this.aiLaneOffset = Phaser.Math.FloatBetween(-32, 32);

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

    this.velocity.add(forward.clone().scale(this.physics.acceleration * dt));

    const surface = track.getSurface(this.sprite.x, this.sprite.y);
    this.offRoad = surface.name !== 'road';
    const surfaceGrip = surface.grip;
    const targetGrip = (handbrake ? this.physics.driftGrip : this.physics.normalGrip) * surfaceGrip;
    this.velocity.add(right.clone().scale(-lateralSpeed * Math.min(1, targetGrip * dt)));
    this.velocity.add(this.velocity.clone().scale(-Math.min(1, (this.physics.rollingFriction * dt) / Math.max(100, this.velocity.length()))));

    const speedRatio = Phaser.Math.Clamp(Math.abs(forwardSpeed) / this.physics.maxSpeed, 0, 1);
    const reverseDirection = forwardSpeed < -10 ? -1 : 1;
    this.angle += steering * this.physics.steering * (0.22 + speedRatio * 0.95) * reverseDirection * (handbrake ? 1.25 : 1) * dt;

    this.velocity.limit(this.physics.maxSpeed);

    this.sprite.x += this.velocity.x * dt * surface.speed;
    this.sprite.y += this.velocity.y * dt * surface.speed;
    this.resolveTrackCollision(track, dt);
    this.speed = this.velocity.length();
    this.sprite.rotation = this.angle;

    if (this.offRoad && this.speed > 45 && Math.random() < dt * 18) {
      this.scene.spawnDust(this.sprite.x, this.sprite.y);
    }
    this.updateVisualState(false, handbrake);

    if (Math.abs(lateralSpeed) > 115 && !handbrake) {
      this.scene.audio.squeal(Math.min(1, Math.abs(lateralSpeed) / 220));
    }
    this.updateDrift(handbrake, forwardSpeed, lateralSpeed, dt);

  }

  updateAi(dt, track) {
    if (this.finished) return;
    const pointIndex = Math.floor(this.progress * track.points.length) % track.points.length;
    const current = track.points[pointIndex];
    const nextSegment = track.points[(pointIndex + 1) % track.points.length];
    const afterNext = track.points[(pointIndex + 2) % track.points.length];
    const currentAngle = Phaser.Math.Angle.Between(current.x, current.y, nextSegment.x, nextSegment.y);
    const nextAngle = Phaser.Math.Angle.Between(nextSegment.x, nextSegment.y, afterNext.x, afterNext.y);
    const cornering = Phaser.Math.Clamp(
      Math.abs(Phaser.Math.Angle.Wrap(nextAngle - currentAngle)) * 0.12,
      0,
      0.14,
    );
    const targetSpeed = this.physics.maxSpeed * this.aiPace * (1 - cornering);
    const trackLength = track.length;
    this.progress += (targetSpeed / trackLength) * dt;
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
    const laneX = -Math.sin(this.angle) * this.aiLaneOffset;
    const laneY = Math.cos(this.angle) * this.aiLaneOffset;
    this.sprite.x = Phaser.Math.Linear(this.sprite.x, target.x + laneX, follow);
    this.sprite.y = Phaser.Math.Linear(this.sprite.y, target.y + laneY, follow);
    this.sprite.rotation = this.angle;
    this.speed = targetSpeed;
  }

  resolveTrackCollision(track, dt) {
    this.collisionCooldown = Math.max(0, this.collisionCooldown - dt);
    const nearest = track.getNearest(this.sprite.x, this.sprite.y);
    const safeDistance = track.safeDistance;
    if (nearest.distance <= safeDistance) return;

    const offset = new Phaser.Math.Vector2(
      this.sprite.x - nearest.point.x,
      this.sprite.y - nearest.point.y,
    );
    const normal = offset.normalize();
    this.sprite.x = nearest.point.x + normal.x * safeDistance;
    this.sprite.y = nearest.point.y + normal.y * safeDistance;

    const outwardSpeed = this.velocity.dot(normal);
    if (outwardSpeed > 0) {
      this.velocity.subtract(normal.scale(outwardSpeed));
      if (this.collisionCooldown === 0) {
        this.velocity.scale(0.82);
        this.collisionCooldown = 0.35;
      }
    }

    const start = track.points[nearest.index];
    const end = track.points[(nearest.index + 1) % track.points.length];
    const tangent = new Phaser.Math.Vector2(end.x - start.x, end.y - start.y).normalize();
    const forward = new Phaser.Math.Vector2(Math.cos(this.angle), Math.sin(this.angle));
    if (forward.dot(tangent) < 0) tangent.negate();
    const targetAngle = Math.atan2(tangent.y, tangent.x);
    const angleDelta = Phaser.Math.Angle.Wrap(targetAngle - this.angle);
    this.angle = Phaser.Math.Angle.Wrap(this.angle + Phaser.Math.Clamp(angleDelta, -dt * 4, dt * 4));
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
