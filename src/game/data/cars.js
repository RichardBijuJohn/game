/**
 * Car definitions — each has unique stats (1–10) that affect driving physics.
 */
export const CAR_DEFS = [
  {
    id: 'thunderbolt', name: 'Thunderbolt',
    stats: { speed: 8, acceleration: 6, turbo: 7, grip: 5 },
    color: 0xff6b35, accent: 0xffa366,
    desc: 'Balanced speedster with strong turbo',
  },
  {
    id: 'phantom', name: 'Phantom',
    stats: { speed: 6, acceleration: 8, turbo: 5, grip: 7 },
    color: 0x37e5dc, accent: 0x123f58,
    desc: 'Quick off the line with reliable grip',
  },
  {
    id: 'viper', name: 'Viper',
    stats: { speed: 9, acceleration: 5, turbo: 8, grip: 4 },
    color: 0x9b6cff, accent: 0x321e61,
    desc: 'Raw speed but hard to control',
  },
  {
    id: 'shadow', name: 'Shadow',
    stats: { speed: 7, acceleration: 7, turbo: 6, grip: 6 },
    color: 0xb4c2d9, accent: 0x53627a,
    desc: 'All-rounder with no weaknesses',
  },
  {
    id: 'inferno', name: 'Inferno',
    stats: { speed: 7, acceleration: 5, turbo: 9, grip: 5 },
    color: 0xff273f, accent: 0x8b1a2b,
    desc: 'Devastating turbo, slow off the line',
  },
  {
    id: 'glacier', name: 'Glacier',
    stats: { speed: 5, acceleration: 7, turbo: 4, grip: 9 },
    color: 0x4fc3f7, accent: 0x0277bd,
    desc: 'Supreme grip makes drifting effortless',
  },
];

export const COLOR_OPTIONS = [
  0xff6b35, 0xff273f, 0x9b6cff, 0x37e5dc,
  0x4fc3f7, 0xb4c2d9, 0xffd166, 0xff69b4,
  0x00e676, 0xffffff, 0x1a1a2e, 0xcd7f32,
];

/** Convert a stat value (1–10) into physics constants. */
export function statsToPhysics(stats) {
  return {
    maxSpeed:            420 + stats.speed * 26,
    acceleration:        300 + stats.acceleration * 24,
    reverseAcceleration: 180 + stats.acceleration * 8,
    braking:             520 + stats.grip * 12,
    rollingFriction:     85 + stats.grip * 2,
    normalGrip:          7.5 + stats.grip * 0.7,
    driftGrip:           1.6 + stats.grip * 0.12,
    steering:            2.2 + stats.grip * 0.06,
    nitroBoost:          160 + stats.turbo * 18,
    reverseSpeed:        -120 - stats.speed * 4,
  };
}
