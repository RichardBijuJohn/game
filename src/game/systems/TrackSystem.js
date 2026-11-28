import Phaser from 'phaser';

const TRACK_SHAPES = [
  { id: 'tokyo', name: 'Tokyo Docks', style: 'city', difficulty: 'BALANCED', description: 'Wide waterfront sweepers and one tight hairpin.', controls: [[-340, -40], [-300, -170], [-150, -220], [45, -205], [250, -145], [340, -35], [270, 75], [115, 82], [15, 25], [-95, 55], [-250, 145], [-355, 88]] },
  { id: 'mountain', name: 'Mountain Pass', style: 'mountain', difficulty: 'HARD', description: 'A climbing ribbon packed with quick direction changes.', controls: [[-350, 20], [-310, -150], [-180, -200], [-80, -130], [25, -220], [180, -190], [330, -100], [240, -15], [335, 65], [205, 155], [65, 110], [-75, 215], [-225, 160], [-355, 100]] },
  { id: 'desert', name: 'Desert Sprint', style: 'desert', difficulty: 'EASY', description: 'Long open straights with a fast, flowing return.', controls: [[-390, -25], [-330, -155], [-140, -205], [90, -190], [305, -130], [395, -30], [335, 95], [170, 170], [-55, 190], [-285, 140], [-395, 55]] },
  { id: 'harbor', name: 'Harbor Run', style: 'city', difficulty: 'EASY', description: 'A broad oval around the container yards.', controls: [[-390, -25], [-350, -150], [-180, -210], [50, -215], [270, -165], [385, -65], [365, 75], [215, 170], [-15, 210], [-250, 155], [-380, 65]] },
  { id: 'switchback', name: 'Switchback', style: 'mountain', difficulty: 'EXPERT', description: 'Linked hairpins demand precise steering and patience.', controls: [[-350, 100], [-310, -55], [-190, -145], [-35, -90], [110, -210], [285, -150], [350, -35], [230, 15], [345, 115], [205, 205], [40, 130], [-110, 210], [-275, 160]] },
  { id: 'coastline', name: 'Coastline', style: 'coast', difficulty: 'BALANCED', description: 'A long seaside route with a sweeping S-bend.', controls: [[-385, 50], [-320, -100], [-155, -205], [60, -215], [250, -135], [380, -40], [300, 30], [180, -5], [35, 75], [-55, 165], [-220, 205], [-365, 130]] },
  { id: 'canyon', name: 'Canyon Loop', style: 'mountain', difficulty: 'HARD', description: 'An uneven loop winding through narrow canyon bends.', controls: [[-330, -100], [-195, -205], [-45, -150], [95, -220], [300, -150], [365, -15], [280, 100], [160, 45], [45, 170], [-115, 210], [-295, 140], [-375, 10]] },
  { id: 'neon', name: 'Neon Circuit', style: 'city', difficulty: 'EXPERT', description: 'A compact street course with a technical chicane.', controls: [[-320, -100], [-190, -200], [-30, -185], [75, -100], [215, -205], [350, -130], [300, -20], [155, 15], [290, 100], [180, 195], [25, 115], [-105, 205], [-285, 130], [-360, 10]] },
  { id: 'badlands', name: 'Badlands Rally', style: 'desert', difficulty: 'HARD', description: 'A rough, long lap through broad and narrow turns.', controls: [[-390, 40], [-335, -120], [-205, -210], [-40, -150], [100, -215], [300, -160], [385, -30], [290, 50], [360, 145], [175, 205], [5, 135], [-145, 210], [-300, 145], [-375, 80]] },
  { id: 'grandprix', name: 'Grand Prix', style: 'race', difficulty: 'BALANCED', description: 'A full-length circuit of straights, sweeps and a chicane.', controls: [[-395, -75], [-275, -190], [-80, -215], [140, -190], [360, -110], [390, 10], [250, 55], [370, 140], [250, 205], [30, 180], [-80, 105], [-215, 195], [-380, 125]] },
];

export const TRACK_PRESETS = TRACK_SHAPES.map(({ id, name }) => ({ id, name }));

export function createTrackPoints(trackId, sampleCount = 128) {
  const shape = TRACK_SHAPES.find(track => track.id === trackId) || TRACK_SHAPES[0];
  const controls = shape.controls;
  const points = [];
  for (let index = 0; index < sampleCount; index += 1) {
    const progress = (index / sampleCount) * controls.length;
    const segment = Math.floor(progress);
    const t = progress - segment;
    const p0 = controls[(segment - 1 + controls.length) % controls.length];
    const p1 = controls[segment % controls.length];
    const p2 = controls[(segment + 1) % controls.length];
    const p3 = controls[(segment + 2) % controls.length];
    const t2 = t * t;
    const t3 = t2 * t;
    points.push({
      x: 640 + 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
      y: 430 + 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
    });
  }
  return points;
}

export function getTrackInfo(trackId) {
  const shape = TRACK_SHAPES.find(track => track.id === trackId) || TRACK_SHAPES[0];
  const points = createTrackPoints(shape.id);
  let length = 0;
  let turns = 0;
  let previousAngle = null;
  for (let index = 0; index < points.length; index += 1) {
    const point = points[index];
    const next = points[(index + 1) % points.length];
    length += Phaser.Math.Distance.Between(point.x, point.y, next.x, next.y);
    if (index % 6 !== 0) continue;
    const angle = Phaser.Math.Angle.Between(point.x, point.y, next.x, next.y);
    if (previousAngle !== null && Math.abs(Phaser.Math.Angle.Wrap(angle - previousAngle)) > 0.24) turns += 1;
    previousAngle = angle;
  }
  return {
    ...shape,
    points,
    length: `${(length / 1000).toFixed(2)} km`,
    turns,
  };
}

export class TrackSystem {
  constructor(scene, trackIdOrCustom = 'tokyo') {
    this.scene = scene;
    this.points = [];
    this.safeDistance = 78;
    this.generateTrack(trackIdOrCustom);
    this.draw();
  }

  generateTrack(trackIdOrCustom) {
    if (Array.isArray(trackIdOrCustom)) {
      this.presetId = 'custom';
      this.generateCustomTrack(trackIdOrCustom);
    } else {
      const presetId = typeof trackIdOrCustom === 'string' ? trackIdOrCustom.toLowerCase() : 'tokyo';
      this.generatePreset(presetId);
    }
    this.length = this.points.reduce((total, point, index) => {
      const next = this.points[(index + 1) % this.points.length];
      return total + Phaser.Math.Distance.Between(point.x, point.y, next.x, next.y);
    }, 0);
  }

  generatePreset(presetId) {
    const shape = TRACK_SHAPES.find(track => track.id === presetId) || TRACK_SHAPES[0];
    this.presetId = shape.id;
    this.trackStyle = shape.style;
    this.points = createTrackPoints(shape.id);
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
    const terrain = {
      city: { ground: 0x101923, marks: [0x1b2b38, 0x223441] },
      mountain: { ground: 0x10251e, marks: [0x183a2c, 0x24513a] },
      desert: { ground: 0x645033, marks: [0x80683e, 0x514129] },
      coast: { ground: 0x12313a, marks: [0x1a4651, 0x22606a] },
      race: { ground: 0x171b28, marks: [0x252b3a, 0x35384a] },
      custom: { ground: 0x141d28, marks: [0x202c3b, 0x2a3948] },
    }[this.trackStyle || this.presetId] || { ground: 0x141d28, marks: [0x202c3b, 0x2a3948] };
    const grass = this.scene.add.graphics();
    grass.fillStyle(terrain.ground).fillRect(0, 0, 1600, 900);
    for (let i = 0; i < 180; i += 1) {
      const x = Phaser.Math.Between(0, 1400);
      const y = Phaser.Math.Between(0, 820);
      grass.fillStyle(terrain.marks[i % terrain.marks.length], Phaser.Math.FloatBetween(0.2, 0.55));
      if (this.trackStyle === 'desert') {
        grass.fillEllipse(x, y, Phaser.Math.Between(5, 16), Phaser.Math.Between(2, 5));
      } else if (this.trackStyle === 'city') {
        grass.fillRect(x, y, Phaser.Math.Between(3, 10), Phaser.Math.Between(2, 5));
      } else {
        grass.fillTriangle(x, y - 5, x - 6, y + 4, x + 7, y + 4);
      }
    }

    const track = this.scene.add.graphics();
    track.lineStyle(218, 0x6a5747).strokePoints(this.points, true);
    track.lineStyle(196, 0x1a2023).strokePoints(this.points, true);
    track.lineStyle(176, 0x353b42).strokePoints(this.points, true);
    track.lineStyle(2, 0x8b9297, 0.55).strokePoints(this.points, true);
    track.lineStyle(1, 0xc6cbd0, 0.3).strokePoints(this.points, true);

    for (let i = 0; i < this.points.length; i += 1) {
      const p = this.points[i];
      const next = this.points[(i + 1) % this.points.length];
      const angle = Phaser.Math.Angle.Between(p.x, p.y, next.x, next.y);
      const normal = new Phaser.Math.Vector2(-Math.sin(angle), Math.cos(angle));
      for (const side of [-1, 1]) {
        const curb = { x: p.x + normal.x * side * 82, y: p.y + normal.y * side * 82 };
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
      const x = p.x - Math.sin(angle) * side * Phaser.Math.Between(112, 152);
      const y = p.y + Math.cos(angle) * side * Phaser.Math.Between(112, 152);
      if (this.trackStyle === 'desert') {
        if (i % 3 === 0) this.drawCactus(x, y);
        else if (i % 3 === 1) this.drawRock(x, y);
        else this.drawBarrier(x, y, angle);
      } else if (this.trackStyle === 'mountain') {
        if (i % 4 === 0) this.drawTree(x, y);
        else if (i % 4 === 1) this.drawRock(x, y);
        else if (i % 4 === 2) this.drawBarrier(x, y, angle);
        else this.drawCone(x, y);
      } else if (this.trackStyle === 'city') {
        if (i % 4 === 0) this.drawBuilding(x, y);
        else if (i % 4 === 1) this.drawLight(x, y);
        else if (i % 4 === 2) this.drawBarrier(x, y, angle);
        else this.drawCone(x, y);
      } else if (this.trackStyle === 'coast') {
        if (i % 4 === 0) this.drawRock(x, y);
        else if (i % 4 === 1) this.drawLight(x, y);
        else if (i % 4 === 2) this.drawBarrier(x, y, angle);
        else this.drawCone(x, y);
      } else {
        if (i % 3 === 0) this.drawBarrier(x, y, angle);
        else if (i % 3 === 1) this.drawLight(x, y);
        else this.drawCone(x, y);
      }
    }
  }

  drawCactus(x, y) {
    const cactus = this.scene.add.graphics().setDepth(4);
    cactus.fillStyle(0x183c30).fillRoundedRect(x - 4, y - 15, 8, 29, 3);
    cactus.fillRoundedRect(x - 12, y - 8, 8, 5, 2).fillRect(x - 12, y - 12, 4, 9);
    cactus.fillRoundedRect(x + 4, y - 1, 8, 5, 2).fillRect(x + 8, y - 6, 4, 10);
  }

  drawRock(x, y) {
    const rock = this.scene.add.graphics().setDepth(4);
    rock.fillStyle(this.trackStyle === 'desert' ? 0x9b8054 : 0x536052, 0.9);
    rock.fillTriangle(x - 12, y + 6, x - 4, y - 8, x + 5, y + 6);
    rock.fillTriangle(x - 3, y + 6, x + 5, y - 5, x + 13, y + 6);
  }

  drawBuilding(x, y) {
    const building = this.scene.add.graphics().setDepth(3);
    building.fillStyle(0x0b1119, 0.65).fillRect(x - 12, y - 12, 24, 28);
    building.fillStyle(0x314254).fillRect(x - 10, y - 10, 20, 23);
    building.fillStyle(0x56cfdd, 0.7);
    building.fillRect(x - 6, y - 7, 4, 4);
    building.fillRect(x + 2, y - 7, 4, 4);
    building.fillStyle(0xffb45e, 0.7).fillRect(x - 6, y + 1, 4, 4).fillRect(x + 2, y + 1, 4, 4);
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
    for (let index = 0; index < this.points.length; index += 1) {
      const start = this.points[index];
      const end = this.points[(index + 1) % this.points.length];
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const lengthSquared = dx * dx + dy * dy;
      const along = lengthSquared > 0
        ? Phaser.Math.Clamp(((x - start.x) * dx + (y - start.y) * dy) / lengthSquared, 0, 1)
        : 0;
      const point = { x: start.x + dx * along, y: start.y + dy * along };
      const distance = Phaser.Math.Distance.Between(x, y, point.x, point.y);
      if (distance < best.distance) best = { index, distance, point };
    }
    return best;
  }

  getSurface(x, y) {
    const distance = this.getNearest(x, y).distance;
    if (distance <= 64) return { name: 'road', grip: 1, speed: 1 };
    if (distance <= this.safeDistance) {
      const edge = (distance - 64) / (this.safeDistance - 64);
      return { name: 'road', grip: 1 - edge * 0.35, speed: 1 - edge * 0.3 };
    }
    return { name: 'gravel', grip: 0.5, speed: 0.5 };
  }
}
