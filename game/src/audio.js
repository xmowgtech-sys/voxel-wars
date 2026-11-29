// Procedural Web Audio sound engine for VoxelWars (zero external audio files)

class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (this.muted) return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  tone(freq, endFreq, dur, type = 'square', gain = 0.12) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    }
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur);
  }

  noise(dur, gain = 0.12, cutoff = 1200) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
    src.connect(filter).connect(g).connect(this.ctx.destination);
    src.start();
  }

  place() { this.tone(190, 260, 0.06, 'triangle', 0.14); }
  mine() { this.noise(0.08, 0.11, 900); this.tone(150, 95, 0.07, 'square', 0.07); }
  hit() { this.noise(0.07, 0.14, 1600); this.tone(240, 110, 0.09, 'sawtooth', 0.12); }
  hurt() { this.tone(180, 75, 0.14, 'sawtooth', 0.15); }
  jump() { this.tone(260, 420, 0.08, 'sine', 0.08); }
  pickup(kind) {
    const base = kind === 'diamond' ? 880 : kind === 'gold' ? 660 : 520;
    this.tone(base, base * 1.25, 0.09, 'sine', 0.09);
  }
  buy() {
    this.tone(523, 523, 0.07, 'triangle', 0.11);
    setTimeout(() => this.tone(784, 784, 0.11, 'triangle', 0.11), 65);
  }
  error() { this.tone(160, 110, 0.12, 'sawtooth', 0.1); }
  gravityFlip(up) {
    this.tone(up ? 240 : 620, up ? 760 : 210, 0.24, 'sine', 0.13);
    this.noise(0.18, 0.07, 2200);
  }
  fireball() { this.noise(0.28, 0.2, 620); this.tone(140, 45, 0.26, 'sawtooth', 0.14); }
  bedBreak() {
    this.noise(0.55, 0.24, 480);
    this.tone(190, 48, 0.55, 'sawtooth', 0.18);
    setTimeout(() => this.tone(140, 42, 0.4, 'square', 0.13), 120);
  }
  victory() {
    [523, 659, 784, 1046].forEach((f, i) =>
      setTimeout(() => this.tone(f, f * 1.02, 0.2, 'triangle', 0.13), i * 110),
    );
  }
  defeat() {
    [330, 294, 247, 196].forEach((f, i) =>
      setTimeout(() => this.tone(f, f * 0.96, 0.24, 'sawtooth', 0.11), i * 130),
    );
  }
}

export const sfx = new SoundFX();
