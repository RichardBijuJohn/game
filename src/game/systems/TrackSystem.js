import Phaser from 'phaser';

export const TRACK_PRESETS = [
  { id: 'tokyo', name: 'Tokyo Docks' },
  { id: 'mountain', name: 'Mountain Pass' },
  { id: 'desert', name: 'Desert Sprint' },
];

export class TrackSystem {
  constructor(scene, trackIdOrCustom = 'tokyo') {
    this.scene = scene;
    this.points = [];
    this.generateTrack(trackIdOrCustom);
    this.draw();
  }

  generateTrack(trackIdOrCustom) {
    if (Array.isArray(trackIdOrCustom)) {
      this.generateCustomTrack(trackIdOrCustom);
    } else {
      const presetId = typeof trackIdOrCustom === 'string' ? trackIdOrCustom.toLowerCase() : 'tokyo';
      this.generatePreset(presetId);
    }
  }

  generatePreset(presetId) {
    this.points = [];
    if (presetId === 'mountain') {
      const cx = 640;
      const cy = 400;
      for (let i = 0; i < 128; i++) {
        const t = (i / 128) * Math.PI * 2;
        const r = 300 + Math.sin(t * 4) * 60 + Math.cos(t * 7) * 25;
        const ox = Math.sin(t * 3) * 40;
        const oy = Math.cos(t * 5) * 30;
        this.points.push({
          x: cx + Math.cos(t) * r + ox,
          y: cy + Math.sin(t) * (r * 0.65) + oy,
        });
      }
    } else if (presetId === 'desert') {
      const cx = 650;
      const cy = 380;
      for (let i = 0; i < 128; i++) {
        const t = (i / 128) * Math.PI * 2;
        const r = 400 + Math.sin(t * 2) * 80;
        this.points.push({
          x: cx + Math.cos(t) * r,
          y: cy + Math.sin(t) * (r * 0.55) + Math.sin(t * 3) * 35,
        });
      }
    } else {
      // Default: Tokyo Docks
      const cx = 650;
      const cy = 390;
      for (let i = 0; i < 128; i++) {
        const t = (i / 128) * Math.PI * 2;
        const hairpin = Math.exp(-Math.pow(Phaser.Math.Angle.Wrap(t - 4.7) / 0.28, 2)) * 72;
        const chicane = Math.sin(t * 5) * 18;
        this.points.push({
          x: cx + Math.cos(t) * (374 + Math.sin(t * 3) * 48 - hairpin),
          y: cy + Math.sin(t) * (228 + Math.cos(t * 2) * 35 + chicane),
        });
      }
    }
  }

  generateCustomTrack(rawPoints) {
    this.points = [];
    if (!rawPoints || rawPoints.length < 2) {
      this.generatePreset('tokyo');
      return;
    }

    const scaled = rawPoints.map(p => ({
      x: p.x * 1200 + 50,
      y: p.y * 700 + 50,
    }));

    const n = scaled.length;
    const segLens = [];
    let totalDist = 0;

    for (let i = 0; i < n; i++) {
      const next = scaled[(i + 1) % n];
      const len = Phaser.Math.Distance.Between(scaled[i].x, scaled[i].y, next.x, next.y);
      segLens.push(len);
      totalDist += len;
    }

    if (totalDist <= 0) {
      this.generatePreset('tokyo');
      return;
    }

    for (let i = 0; i < 128; i++) {
      const targetDist = (i / 128) * totalDist;
      let accumulated = 0;
      for (let j = 0; j < n; j++) {
        const segLen = segLens[j];
        if (accumulated + segLen >= targetDist || j === n - 1) {
          const segDist = targetDist - accumulated;
          const t = segLen > 0 ? Math.min(1, Math.max(0, segDist / segLen)) : 0;
          const p1 = scaled[j];
          const p2 = scaled[(j + 1) % n];
          this.points.push({
            x: p1.x + (p2.x - p1.x) * t,
            y: p1.y + (p2.y - p1.y) * t,
          });
          break;
        }
        accumulated += segLen;
      }
    }
  }

  draw() {
    const grass = this.scene.add.graphics();
    grass.fillStyle(0x10251e).fillRect(0, 0, 1600, 900);
    for (let i = 0; i < 180; i += 1) {
      const x = Phaser.Math.Between(0, 1400);
      const y = Phaser.Math.Between(0, 820);
      grass.fillStyle(i % 3 ? 0x173326 : 0x245139, Phaser.Math.FloatBetween(0.2, 0.55)).fillRect(x, y, Phaser.Math.Between(2, 9), 2);
    }

    const track = this.scene.add.graphics();
    track.lineStyle(138, 0x6a5747).strokePoints(this.points, true);
    track.lineStyle(124, 0x1a2023).strokePoints(this.points, true);
    track.lineStyle(104, 0x353b42).strokePoints(this.points, true);
    track.lineStyle(2, 0x8b9297, 0.55).strokePoints(this.points, true);
    track.lineStyle(1, 0xc6cbd0, 0.3).strokePoints(this.points, true);

    for (let i = 0; i < this.points.length; i += 1) {
      const p = this.points[i];
      const next = this.points[(i + 1) % this.points.length];
      const angle = Phaser.Math.Angle.Between(p.x, p.y, next.x, next.y);
      const normal = new Phaser.Math.Vector2(-Math.sin(angle), Math.cos(angle));
      for (const side of [-1, 1]) {
        const curb = { x: p.x + normal.x * side * 54, y: p.y + normal.y * side * 54 };
        this.scene.add.rectangle(curb.x, curb.y, 10, 16, i % 8 < 4 ? 0xf2f2ed : 0xd94b35).setRotation(angle).setDepth(5);
      }
      if (i % 6 === 0) {
        const dash = { x: p.x, y: p.y };
        track.lineStyle(2, 0xe7ebdf, 0.42).lineBetween(dash.x - normal.x * 24, dash.y - normal.y * 24, dash.x + normal.x * 24, dash.y + normal.y * 24);
      }
    }

    this.drawStartLine();
    this.drawScenery();
  }

  drawStartLine() {
    const p = this.points[3] || this.points[0];
    const next = this.points[4] || this.points[1];
    const angle = Phaser.Math.Angle.Between(p.x, p.y, next.x, next.y);
    const normal = new Phaser.Math.Vector2(-Math.sin(angle), Math.cos(angle));
    for (let i = -4; i < 5; i += 1) {
      this.scene.add.rectangle(
        p.x + normal.x * i * 11,
        p.y + normal.y * i * 11,
        11,
        12,
        i % 2 === 0 ? 0xf3f6f4 : 0x171c21,
      ).setRotation(angle).setDepth(5);
    }
    this.scene.add.text(p.x + 20, p.y - 83, 'START / FINISH', { fontFamily: 'DM Mono', fontSize: '10px', color: '#ffb347', letterSpacing: 2 }).setRotation(angle);
  }

  drawScenery() {
    for (let i = 0; i < 48; i += 1) {
      const p = this.points[(i * 11 + 9) % this.points.length];
      const nextP = this.points[(i * 11 + 10) % this.points.length];
      const angle = Phaser.Math.Angle.Between(p.x, p.y, nextP.x, nextP.y);
      const side = i % 2 ? 1 : -1;
      const x = p.x - Math.sin(angle) * side * Phaser.Math.Between(78, 112);
      const y = p.y + Math.cos(angle) * side * Phaser.Math.Between(78, 112);
      if (i % 4 === 0) this.drawTree(x, y);
      else if (i % 4 === 1) this.drawLight(x, y);
      else if (i % 4 === 2) this.drawBarrier(x, y, angle);
      else this.drawCone(x, y);
    }
  }

  drawTree(x, y) {
    const tree = this.scene.add.graphics().setDepth(3);
    tree.fillStyle(0x101912, 0.5).fillEllipse(x + 3, y + 5, 28, 12);
    tree.fillStyle(0x5b3d2e).fillRect(x - 3, y + 2, 6, 17);
    tree.fillStyle(0x1d6b43).fillCircle(x, y - 4, 15).fillStyle(0x2c8d55).fillCircle(x - 5, y - 9, 9);
  }

  drawLight(x, y) {
    const light = this.scene.add.graphics().setDepth(4);
    light.fillStyle(0x29333a).fillRect(x - 2, y - 18, 4, 24);
    light.fillStyle(0xffd27c, 0.95).fillCircle(x, y - 20, 5);
    light.fillStyle(0xffd27c, 0.08).fillCircle(x, y - 20, 18);
  }

  drawBarrier(x, y, angle) {
    this.scene.add.rectangle(x, y, 36, 8, 0xe8e4d8).setRotation(angle).setDepth(4);
    this.scene.add.rectangle(x - Math.cos(angle) * 12, y - Math.sin(angle) * 12, 6, 8, 0xd94b35).setRotation(angle).setDepth(5);
    this.scene.add.rectangle(x + Math.cos(angle) * 6, y + Math.sin(angle) * 6, 6, 8, 0xd94b35).setRotation(angle).setDepth(5);
  }

  drawCone(x, y) {
    const cone = this.scene.add.graphics().setDepth(5);
    cone.fillStyle(0xf47b35).fillTriangle(x, y - 7, x - 5, y + 5, x + 5, y + 5);
    cone.fillStyle(0xffffff).fillRect(x - 4, y - 1, 8, 3);
  }

  getPoint(progress) {
    if (!this.points.length) return { x: 0, y: 0 };
    const wrapped = Phaser.Math.Wrap(progress, 0, 1);
    const index = Math.floor(wrapped * this.points.length) % this.points.length;
    return this.points[index];
  }

  getNearest(x, y) {
    let best = { index: 0, distance: Infinity };
    this.points.forEach((point, index) => {
      const distance = Phaser.Math.Distance.Between(x, y, point.x, point.y);
      if (distance < best.distance) best = { index, distance };
    });
    return best;
  }

  getSurface(x, y) {
    return this.getNearest(x, y).distance <= 50 ? { name: 'road', grip: 1, speed: 1 } : { name: 'gravel', grip: 0.55, speed: 0.72 };
  }
}
