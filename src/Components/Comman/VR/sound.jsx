// All sound effects are synthesized with the Web Audio API, so there are no audio files to add.
class SoundFx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuf = null;
    this.enabled = true;
    this.ambient = null;
  }

  // Call from a user gesture (the Enter button) so the browser allows audio.
  init() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.8 : 0;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setEnabled(on) {
    this.enabled = on;
    if (this.master) this.master.gain.setTargetAtTime(on ? 0.8 : 0, this.ctx.currentTime, 0.05);
  }

  get ready() {
    return !!this.ctx && this.enabled;
  }

  tone({ f = 440, to = null, d = 0.12, type = 'sine', g = 0.2, at = 0 } = {}) {
    if (!this.ready) return;
    const t = this.ctx.currentTime + at;
    const o = this.ctx.createOscillator();
    const gn = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(g, t + 0.01);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(gn).connect(this.master);
    o.start(t);
    o.stop(t + d + 0.03);
  }

  noise({ d = 0.25, from = 800, to = 3000, q = 0.8, g = 0.25, at = 0, type = 'bandpass' } = {}) {
    if (!this.ready) return;
    const t = this.ctx.currentTime + at;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + d);
    const gn = this.ctx.createGain();
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(g, t + d * 0.3);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + d);
    src.connect(f).connect(gn).connect(this.master);
    src.start(t, Math.random() * 1.5);
    src.stop(t + d + 0.05);
  }

  flip() {
    this.noise({ d: 0.34, from: 900, to: 4200, q: 0.7, g: 0.3 });
    this.noise({ d: 0.14, from: 260, to: 700, type: 'lowpass', g: 0.14, at: 0.2 });
  }
  riffle(n, step = 0.1) {
    for (let i = 0; i < n; i++) {
      this.noise({ d: 0.22, from: 1000 + Math.random() * 600, to: 3800, g: 0.2, at: i * step });
    }
  }
  grab() {
    this.tone({ f: 200, to: 320, d: 0.06, type: 'square', g: 0.04 });
  }
  click() {
    this.tone({ f: 880, to: 1320, d: 0.07, type: 'triangle', g: 0.12 });
  }
  hover() {
    this.tone({ f: 1500, d: 0.03, type: 'sine', g: 0.035 });
  }
  openBook() {
    this.tone({ f: 120, to: 55, d: 0.4, type: 'sine', g: 0.3 });
    this.noise({ d: 0.45, from: 300, to: 1600, g: 0.2 });
  }
  pop() {
    this.tone({ f: 300, to: 700, d: 0.12, type: 'sine', g: 0.18 });
    this.tone({ f: 900, to: 1400, d: 0.1, type: 'triangle', g: 0.08, at: 0.05 });
  }
  chime() {
    [660, 880, 1320].forEach((f, i) => this.tone({ f, d: 0.5, g: 0.09, at: i * 0.08 }));
  }
  close() {
    this.tone({ f: 700, to: 300, d: 0.15, type: 'sine', g: 0.14 });
  }
  warn() {
    this.tone({ f: 220, to: 170, d: 0.4, type: 'sawtooth', g: 0.07 });
  }
  welcome() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone({ f, d: 0.4, type: 'triangle', g: 0.08, at: i * 0.09 }));
  }

  // Soft looping pad in the background.
  startAmbient() {
    if (!this.ctx || this.ambient) return;
    const t = this.ctx.currentTime;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05, t + 3);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    const oscs = [110, 164.8, 220.5].map((f) => {
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      o.detune.value = (Math.random() - 0.5) * 14;
      o.connect(lp);
      o.start();
      return o;
    });
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.12;
    const lg = this.ctx.createGain();
    lg.gain.value = 200;
    lfo.connect(lg).connect(lp.frequency);
    lfo.start();
    lp.connect(g).connect(this.master);
    this.ambient = { g, oscs, lfo };
  }
}

export const sfx = new SoundFx();

// Controller vibration (Quest controllers)
export function haptic(pointer, strength = 0.3, ms = 30) {
  try {
    const gp = pointer && pointer.inputSource && pointer.inputSource.gamepad;
    if (!gp) return;
    const a = gp.hapticActuators && gp.hapticActuators[0];
    if (a && a.pulse) a.pulse(strength, ms);
    else if (gp.vibrationActuator && gp.vibrationActuator.playEffect) {
      gp.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength });
    }
  } catch (e) {
    /* haptics are optional */
  }
}