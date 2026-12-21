import * as THREE from 'three';
import { COLORS, FONTS, HUD } from './constants.js';
import { CanvasPanel } from './CanvasPanel.js';
import { sfx } from './sound.js';
import { fillRR, rr, star, sparkle, drawWrapped, squiggle } from './draw.js';

const STEP_SEC = 3.8;
const STEPS = [
  { title: 'Welcome to my journal', body: 'A small VR tour of my projects. Everything lives inside the glowing circle on the floor.' },
  { title: 'Flip the pages', body: 'Point and press the trigger, or grab a page and swipe. The arrow buttons work too.' },
  { title: 'Open a project', body: 'Tap a project to open its Case study and Video tabs. Use the side tabs to switch categories.' },
];
const easeOut = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

export class IntroPanel {
  constructor({ interaction, onStart }) {
    this.onStart = onStart;
    this.t = 0;
    this.visible = false;
    this.replay = false;
    this.step = -1;
    this.showT = 0;
    this.target = 0;
    this._acc = 0;
    this.panel = new CanvasPanel({
      width: 1.3,
      height: 0.65,
      px: 1280,
      draw: (ctx, w, h, pn) => this._draw(ctx, w, h, pn),
      onRegion: (id) => {
        if (id === 'start' || id === 'skip') this._finish();
      },
    });
    this.mesh = this.panel.mesh;
    this.mesh.position.set(...HUD.intro);
    this.mesh.lookAt(...HUD.eye);
    this.mesh.visible = false;
    this.mesh.scale.setScalar(0.001);
    interaction.register(this.mesh);
  }

  show({ replay = false } = {}) {
    this.replay = replay;
    this.t = 0;
    this.step = -1;
    this.mesh.visible = true;
    this.target = 1;
    sfx.welcome();
  }

  _finish() {
    if (this.target === 0) return;
    this.target = 0;
    sfx.close();
    if (this.onStart) this.onStart(this.replay);
  }

  update(dt) {
    if (this.showT !== this.target) {
      const d = this.target > this.showT ? 1 : -1;
      this.showT = Math.min(1, Math.max(0, this.showT + (d * dt) / 0.5));
    }
    const s = this.target ? 1 + 1.70158 * Math.pow(this.showT - 1, 3) + 2.70158 * Math.pow(this.showT - 1, 2) : this.showT * this.showT;
    this.mesh.scale.setScalar(Math.max(0.001, s));
    if (this.showT <= 0 && this.target === 0) this.mesh.visible = false;
    if (!this.mesh.visible) return;
    this.t += dt;
    const step = Math.min(STEPS.length - 1, Math.floor(this.t / STEP_SEC));
    if (step !== this.step) {
      this.step = step;
      if (step > 0) sfx.pop();
    }
    this._acc += dt;
    if (this._acc > 1 / 30) {
      this._acc = 0;
      this.panel.redraw();
    }
  }

  _draw(ctx, w, h, pn) {
    const regions = [];
    const t = this.t;
    const step = Math.max(0, this.step);
    const lt = t - step * STEP_SEC; // seconds inside this step
    const last = step === STEPS.length - 1 && lt > 1.2;

    fillRR(ctx, 4, 4, w - 8, h - 8, 44, COLORS.navy);
    ctx.save();
    ctx.setLineDash([22, 14]);
    ctx.strokeStyle = COLORS.lime;
    ctx.lineWidth = 6;
    ctx.lineDashOffset = -t * 18;
    rr(ctx, 18, 18, w - 36, h - 36, 34);
    ctx.stroke();
    ctx.restore();
    for (let i = 0; i < 18; i++) {
      const x = (i * 197) % w;
      const y = (i * 131 + 40) % h;
      sparkle(ctx, x, y, 5 + ((i * 7) % 6), `rgba(245,240,227,${0.25 + 0.25 * Math.sin(t * 2 + i)})`);
    }

    // illustration area (left)
    ctx.save();
    ctx.translate(80, 90);
    this._illustration(ctx, step, lt, t);
    ctx.restore();

    // text (right)
    const a = easeOut(lt / 0.5);
    ctx.globalAlpha = a;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    const tx = 700;
    ctx.fillStyle = COLORS.lime;
    ctx.font = `700 30px ${FONTS.body}`;
    ctx.fillText(`Step ${step + 1} of ${STEPS.length}`, tx, 120 + (1 - a) * 20);
    ctx.fillStyle = COLORS.white;
    ctx.font = `800 62px ${FONTS.display}`;
    const yy = drawWrapped(ctx, STEPS[step].title, tx, 170 + (1 - a) * 20, 520, 70, 2);
    ctx.fillStyle = '#C9D3FF';
    ctx.font = `500 34px ${FONTS.body}`;
    drawWrapped(ctx, STEPS[step].body, tx, yy + 16 + (1 - a) * 20, 520, 48, 5);
    ctx.globalAlpha = 1;

    // progress dots
    STEPS.forEach((_, i) => {
      ctx.beginPath();
      ctx.arc(tx + 16 + i * 42, 530, i === step ? 12 : 8, 0, Math.PI * 2);
      ctx.fillStyle = i === step ? COLORS.lime : 'rgba(255,255,255,0.3)';
      ctx.fill();
    });

    // buttons
    if (last) {
      const pulse = 1 + Math.sin(t * 5) * 0.03;
      const bw = 360 * pulse;
      const bh = 76 * pulse;
      const bx = w - 80 - bw;
      const by = 505 - (bh - 76) / 2;
      fillRR(ctx, bx, by, bw, bh, bh / 2, pn.isHover('start') ? COLORS.white : COLORS.lime, COLORS.ink, 5);
      ctx.fillStyle = COLORS.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 34px ${FONTS.display}`;
      ctx.fillText(this.replay ? 'Back to the journal' : 'Open the journal', bx + bw / 2, by + bh / 2 + 2);
      regions.push({ id: 'start', x: bx, y: by, w: bw, h: bh });
    } else {
      fillRR(ctx, w - 230, 520, 150, 56, 28, pn.isHover('skip') ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.1)', 'rgba(255,255,255,0.4)', 3);
      ctx.fillStyle = COLORS.white;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `600 28px ${FONTS.body}`;
      ctx.fillText(this.replay ? 'Close' : 'Skip', w - 155, 549);
      regions.push({ id: 'skip', x: w - 230, y: 520, w: 150, h: 56 });
    }
    pn.regions = regions;
  }

  _illustration(ctx, step, lt, t) {
    const cx = 270;
    const cy = 250;
    const a = easeOut(lt / 0.5);
    ctx.globalAlpha = a;
    if (step === 0) {
      // glowing floor circle with a visitor in the middle
      for (let i = 0; i < 3; i++) {
        const p = ((t * 0.5 + i / 3) % 1);
        ctx.beginPath();
        ctx.ellipse(cx, cy + 60, 60 + p * 190, 26 + p * 80, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(198,241,53,${0.8 * (1 - p)})`;
        ctx.lineWidth = 6;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.ellipse(cx, cy + 60, 200, 84, 0, 0, Math.PI * 2);
      ctx.strokeStyle = COLORS.lime;
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.fillStyle = COLORS.sky;
      ctx.beginPath();
      ctx.arc(cx, cy - 20, 28, 0, Math.PI * 2);
      ctx.fill();
      fillRR(ctx, cx - 34, cy + 12, 68, 74, 30, COLORS.blue);
      star(ctx, cx + 150, cy - 60 + Math.sin(t * 2) * 6, 22, t, COLORS.lime, COLORS.ink);
    } else if (step === 1) {
      // book + pointer + page flipping
      const bx = cx;
      const by = cy + 20;
      fillRR(ctx, bx - 210, by - 120, 210, 250, 8, COLORS.cream, COLORS.ink, 4);
      fillRR(ctx, bx, by - 120, 210, 250, 8, COLORS.paper, COLORS.ink, 4);
      const f = (Math.sin(t * 2.2 - 1.2) + 1) / 2;
      const wd = 210 * Math.cos(Math.PI * f);
      ctx.fillStyle = f > 0.5 ? COLORS.cream : COLORS.lime;
      ctx.beginPath();
      ctx.moveTo(bx, by - 120);
      ctx.lineTo(bx + wd, by - 120 + 14 * Math.sin(Math.PI * f));
      ctx.lineTo(bx + wd, by + 130 - 14 * Math.sin(Math.PI * f));
      ctx.lineTo(bx, by + 130);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 4;
      ctx.stroke();
      // laser
      const tx = bx + 120 - f * 220;
      ctx.strokeStyle = COLORS.lime;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(bx + 250, by + 230);
      ctx.lineTo(tx, by + 10);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(tx, by + 10, 11, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.white;
      ctx.fill();
      fillRR(ctx, bx + 225, by + 215, 60, 50, 16, '#2A3563', COLORS.sky, 3);
    } else {
      // card -> window with two tabs
      fillRR(ctx, cx - 250, cy - 20, 190, 230, 12, COLORS.paper, COLORS.ink, 4);
      fillRR(ctx, cx - 234, cy - 4, 158, 120, 8, 'rgba(198,241,53,0.6)');
      ctx.fillStyle = COLORS.ink;
      ctx.fillRect(cx - 234, cy + 134, 120, 10);
      ctx.fillRect(cx - 234, cy + 156, 90, 10);
      const k = easeOut((lt - 0.8) / 0.6);
      const ripple = ((lt * 1.2) % 1);
      ctx.strokeStyle = `rgba(255,255,255,${1 - ripple})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx - 155, cy + 60, 10 + ripple * 40, 0, Math.PI * 2);
      ctx.stroke();
      ctx.save();
      ctx.translate(cx + 90, cy + 20);
      ctx.scale(k, k);
      fillRR(ctx, -20, -150, 300, 290, 20, COLORS.blue, COLORS.lime, 5);
      ctx.fillStyle = COLORS.deepBlue;
      ctx.fillRect(-15, -145, 290, 42);
      fillRR(ctx, 0, -138, 120, 34, 12, COLORS.lime);
      fillRR(ctx, 130, -138, 90, 34, 12, 'rgba(255,255,255,0.2)');
      fillRR(ctx, 6, -80, 260, 210, 12, COLORS.paper);
      ctx.fillStyle = COLORS.ink;
      [-60, -30, 0].forEach((y, i) => ctx.fillRect(24, y, 200 - i * 40, 10));
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
}