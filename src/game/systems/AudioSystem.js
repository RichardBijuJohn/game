let sharedAudio;

export default class AudioSystem {
  constructor() {
    this.context = null;
    this.master = null;
    this.engine = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.muted = localStorage.getItem('drift-legends-muted') === 'true';
    this.volume = Number(localStorage.getItem('drift-legends-volume') || .32);
  }

  unlock() {
    if (!this.context) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(this.context.destination);
      this.createEngine();
    }

    if (this.context.state === 'suspended') this.context.resume();
  }

  createEngine() {
    this.engine = this.context.createOscillator();
    this.engine.type = 'sawtooth';
    this.engine.frequency.value = 70;
    this.engineFilter = this.context.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 500;
    this.engineGain = this.context.createGain();
    this.engineGain.gain.value = 0;
    this.engine.connect(this.engineFilter).connect(this.engineGain).connect(this.master);
    this.engine.start();
  }

  updateEngine(speed, accelerating, paused) {
    if (!this.context || !this.engine) return;
    const ratio = Math.min(1, speed / 540);
    const now = this.context.currentTime;
    this.engine.frequency.setTargetAtTime(55 + ratio * 170 + (accelerating ? 22 : 0), now, .06);
    this.engineFilter.frequency.setTargetAtTime(350 + ratio * 1300, now, .08);
    this.engineGain.gain.setTargetAtTime(paused ? 0 : .018 + ratio * .045, now, .08);
  }

  tone(frequency, duration = .12, type = 'square', volume = .1) {
    if (!this.context || !this.master || this.muted) return;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    const now = this.context.currentTime;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(.001, now + duration);
    oscillator.connect(gain).connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + duration);
  }

  countdown(isGo) { this.tone(isGo ? 880 : 440, .16, 'square', .12); }
  ui() { this.tone(620, .06, 'sine', .06); }
  handbrake() { this.tone(110, .1, 'sawtooth', .08); }
  collision() { this.tone(72, .2, 'sawtooth', .15); }
  squeal(intensity) {
    if (intensity > .25 && Math.random() < .22) this.tone(900 + intensity * 300, .06, 'sawtooth', .025);
  }

  setMuted(muted) {
    this.muted = muted;
    localStorage.setItem('drift-legends-muted', String(muted));
    if (this.master) this.master.gain.setTargetAtTime(muted ? 0 : this.volume, this.context.currentTime, .03);
  }

  toggleMute() { this.setMuted(!this.muted); }

  changeVolume(amount) {
    this.volume = Math.max(0, Math.min(1, this.volume + amount));
    localStorage.setItem('drift-legends-volume', String(this.volume));
    if (this.master && !this.muted) this.master.gain.setTargetAtTime(this.volume, this.context.currentTime, .03);
  }

  destroy() {
    if (this.engine) this.engine.stop();
    if (this.context) this.context.close();
  }
}

export function getSharedAudio() {
  if (!sharedAudio) sharedAudio = new AudioSystem();
  return sharedAudio;
}
