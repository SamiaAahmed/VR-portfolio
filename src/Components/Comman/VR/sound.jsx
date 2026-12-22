const CHORDS = [[220, 277.2, 329.6, 415.3], [185, 220, 277.2, 329.6], [146.8, 220, 277.2, 370], [164.8, 207.7, 246.9, 370]];

class SoundFx {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.timer = null;
    this.bar = 0;
  }
  init() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.6 : 0;
      this.master.connect(this.ctx.destination);
      this.music = this.ctx.createGain();
      this.music.connect(this.master);
      this.buf = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
      const d = this.buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }
  setEnabled(on) {
    this.enabled = on;
    if (this.ctx) this.master.gain.setTargetAtTime(on ? 0.6 : 0, this.ctx.currentTime, 0.05);
  }
  duck(on) {
    if (this.ctx) this.music.gain.setTargetAtTime(on ? 0.1 : 1, this.ctx.currentTime, 0.3);
  }
  tone({ f = 440, to, d = 0.1, type = 'sine', g = 0.03, at = 0, a = 0.01, out } = {}) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime + at;
    const o = this.ctx.createOscillator();
    const v = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
    v.gain.setValueAtTime(0.0001, t);
    v.gain.exponentialRampToValueAtTime(g, t + a);
    v.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(v).connect(out || this.master);
    o.start(t);
    o.stop(t + d + 0.05);
  }
  noise({ d = 0.3, from = 1400, to = 3800, g = 0.09, at = 0, type = 'bandpass' } = {}) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime + at;
    const s = this.ctx.createBufferSource();
    const f = this.ctx.createBiquadFilter();
    const v = this.ctx.createGain();
    s.buffer = this.buf;
    f.type = type;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + d);
    v.gain.setValueAtTime(0.0001, t);
    v.gain.exponentialRampToValueAtTime(g, t + d * 0.35);
    v.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(f).connect(v).connect(this.master);
    s.start(t);
    s.stop(t + d + 0.05);
  }
  startAmbient() {
    if (this.timer || !this.ctx) return;
    const play = () => {
      const c = CHORDS[this.bar++ % CHORDS.length];
      c.forEach((f) => this.tone({ f, d: 5, a: 1.5, g: 0.025, out: this.music }));
      [0, 2, 1, 3, 2, 1].forEach((n, i) => this.tone({ f: c[n] * 2, d: 0.7, at: i * 0.66, g: 0.018, type: 'triangle', out: this.music }));
    };
    play();
    this.timer = setInterval(play, 4000);
  }
  stopAmbient() {
    clearInterval(this.timer);
    this.timer = null;
  }
  notes(list, step = 0.08, g = 0.035) { list.forEach((f, i) => this.tone({ f, d: 0.25, at: i * step, g })); }
  flip() { this.noise(); }
  riffle(n, step = 0.1) { for (let i = 0; i < n; i++) this.noise({ d: 0.2, g: 0.06, at: i * step }); }
  openBook() { this.noise({ from: 260, to: 900, type: 'lowpass', g: 0.14 }); this.notes([523, 659, 784]); }
  click() { this.tone({ f: 540, to: 430, d: 0.05 }); }
  hover() { this.tone({ f: 880, d: 0.04, g: 0.008 }); }
  pop() { this.tone({ f: 420, to: 620, d: 0.08 }); }
  close() { this.tone({ f: 420, to: 280, d: 0.1 }); }
  chime() { this.notes([659, 880, 1109]); }
  sparkle() { this.notes([1319, 1568, 2093], 0.05, 0.02); }
  warn() { this.notes([330, 262], 0.15); }
  welcome() { this.notes([440, 554, 659, 880], 0.12); }
  grab() {}
}

export const sfx = new SoundFx();

export function haptic(p, strength = 0.3, ms = 30) {
  const a = p?.inputSource?.gamepad?.hapticActuators?.[0];
  if (a?.pulse) a.pulse(strength, ms);
}