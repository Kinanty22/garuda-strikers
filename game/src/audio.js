// audio.js — all sound is synthesised live with WebAudio: no audio files, no
// network. Whistle, kick thump, pass click, goal horn and a crowd-cheer noise
// burst, all original synth. Safe to call before any user gesture (no-ops).
export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    } catch {
      this.ctx = null;
    }
  }

  tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch {
      /* audio is decoration, never fatal */
    }
  }

  noise(dur, vol = 0.25, filterFreq = 1200, delay = 0) {
    if (!this.ctx || this.muted) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = filterFreq;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(filter).connect(gain).connect(this.ctx.destination);
      src.start(t0);
    } catch {
      /* audio is decoration, never fatal */
    }
  }

  click() { this.tone(880, 0.06, 'square', 0.08); }
  pass() { this.tone(520, 0.09, 'triangle', 0.16, 780); }
  kick() { this.tone(150, 0.12, 'sine', 0.3, 60); this.noise(0.06, 0.1, 500); }
  bounce() { this.tone(220, 0.05, 'sine', 0.08, 140); }
  whistle(times = 1) {
    for (let i = 0; i < times; i++) this.tone(2350, 0.28, 'square', 0.1, 2100, i * 0.34);
  }
  goal() {
    // Horn: three rising notes, then the crowd roars.
    this.tone(392, 0.5, 'sawtooth', 0.14, 523);
    this.tone(523, 0.5, 'sawtooth', 0.14, 659, 0.12);
    this.tone(659, 0.8, 'sawtooth', 0.16, 784, 0.24);
    this.noise(1.6, 0.3, 900, 0.15);
    this.noise(1.2, 0.2, 2400, 0.3);
  }
  save() { this.noise(0.25, 0.18, 700); this.tone(300, 0.2, 'sine', 0.12, 120); }
}
