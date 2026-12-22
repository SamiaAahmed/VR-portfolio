// Very soft paper sounds only (no music, no beeps). Everything is synthesized, so there are no audio files.
class SoundFx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuf = null;
    this.enabled = true;
  }

  // Call from a user gesture (a button press) so the browser allows audio.
  init() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.5 : 0;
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
    if (this.master) this.master.gain.setTargetAtTime(on ? 0.5 : 0, this.ctx.currentTime, 0.05);
  }

  get ready() {
    return !!this.ctx && this.enabled;
  }

  tone({ f = 440, to = null, d = 0.1, type = 'sine', g = 0.03, at = 0 } = {}) {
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

  noise({ d = 0.25, from = 800, to = 3000, q = 0.6, g = 0.08, at = 0, type = 'bandpass' } = {}) {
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
    gn.gain.exponentialRampToValueAtTime(g, t + d * 0.35);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + d);
    src.connect(f).connect(gn).connect(this.master);
    src.start(t, Math.random() * 1.5);
    src.stop(t + d + 0.05);
  }

  // one page turning
  flip() {
    this.noise({ d: 0.32, from: 1400, to: 3800, g: 0.09 });
  }
  // several pages turning quickly
  riffle(n, step = 0.1) {
    for (let i = 0; i < n; i++) this.noise({ d: 0.2, from: 1500 + Math.random() * 500, to: 3600, g: 0.065, at: i * step });
  }
  // book opening: a low soft thud
  openBook() {
    this.noise({ d: 0.35, from: 260, to: 900, type: 'lowpass', g: 0.12 });
  }
  // button press: a tiny dry tick
  click() {
    this.tone({ f: 540, to: 430, d: 0.05, g: 0.035 });
  }
  pop() {
    this.tone({ f: 420, to: 520, d: 0.07, g: 0.025 });
  }
  close() {
    this.tone({ f: 400, to: 320, d: 0.07, g: 0.025 });
  }

  // intentionally silent
  hover() {}
  grab() {}
  chime() {}
  warn() {}
  welcome() {}
  startAmbient() {}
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