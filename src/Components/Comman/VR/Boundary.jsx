import * as THREE from 'three';
import { COLORS, FONTS, RING, HUD } from './constants.js';
import { CanvasPanel } from './CanvasPanel.js';
import { makeCanvasTexture, star, sparkle, fillRR } from './draw.js';
import { sfx } from './sound.js';

// The glowing circle on the floor. If the headset leaves it, the journal fades away and a warning follows the visitor's view.
export class Boundary {
  constructor(camera) {
    const [cx, , cz] = RING.CENTER;
    const R = RING.R;
    this.R = R;
    this.center = new THREE.Vector2(cx, cz);
    this.outside = false;
    this.group = new THREE.Group();
    this.group.position.set(cx, 0.012, cz);

    const size = (R + 0.14) * 2;
    const px = 1024;
    const k = px / size;

    // static layer: soft glow + lime ring
    const c1 = document.createElement('canvas');
    c1.width = c1.height = px;
    const a = c1.getContext('2d');
    const g = a.createRadialGradient(px / 2, px / 2, R * 0.2 * k, px / 2, px / 2, (R + 0.12) * k);
    g.addColorStop(0, 'rgba(47,91,255,0)');
    g.addColorStop(0.85, 'rgba(47,91,255,0.28)');
    g.addColorStop(1, 'rgba(47,91,255,0)');
    a.fillStyle = g;
    a.fillRect(0, 0, px, px);
    a.beginPath();
    a.arc(px / 2, px / 2, R * k, 0, Math.PI * 2);
    a.strokeStyle = COLORS.lime;
    a.lineWidth = 0.032 * k;
    a.stroke();
    a.beginPath();
    a.arc(px / 2, px / 2, (R + 0.05) * k, 0, Math.PI * 2);
    a.strokeStyle = 'rgba(245,240,227,0.8)';
    a.lineWidth = 0.006 * k;
    a.stroke();
    const staticMesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: makeCanvasTexture(c1), transparent: true, depthWrite: false }));
    staticMesh.rotation.x = -Math.PI / 2;

    // rotating layer: dashes, text and stars
    const c2 = document.createElement('canvas');
    c2.width = c2.height = px;
    const b = c2.getContext('2d');
    b.save();
    b.setLineDash([0.05 * k, 0.04 * k]);
    b.beginPath();
    b.arc(px / 2, px / 2, (R - 0.06) * k, 0, Math.PI * 2);
    b.strokeStyle = COLORS.blue;
    b.lineWidth = 0.012 * k;
    b.stroke();
    b.restore();
    const text = "STAY INSIDE THE CIRCLE  \u2726  SAMIA'S PORTFOLIO JOURNAL  \u2726  ";
    b.font = `800 ${0.04 * k}px ${FONTS.display}`;
    b.textAlign = 'center';
    b.textBaseline = 'middle';
    b.fillStyle = COLORS.cream;
    const rad = (R - 0.13) * k;
    const tw = b.measureText(text).width;
    const reps = Math.max(1, Math.round((2 * Math.PI * rad) / tw));
    const full = text.repeat(reps);
    const perPx = (2 * Math.PI) / (tw * reps);
    let cum = 0;
    for (const ch of full) {
      const cw = b.measureText(ch).width;
      b.save();
      b.translate(px / 2, px / 2);
      b.rotate((cum + cw / 2) * perPx);
      b.translate(0, -rad);
      b.fillText(ch, 0, 0);
      b.restore();
      cum += cw;
    }
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + 0.2;
      star(b, px / 2 + Math.cos(ang) * (R + 0.09) * k, px / 2 + Math.sin(ang) * (R + 0.09) * k, 0.03 * k, ang, i % 2 ? COLORS.lime : COLORS.sky);
    }
    this.spin = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: makeCanvasTexture(c2), transparent: true, depthWrite: false }));
    this.spin.rotation.x = -Math.PI / 2;
    this.spin.position.y = 0.002;

    // pink ring that pulses when the visitor steps out
    this.warnRing = new THREE.Mesh(new THREE.RingGeometry(R - 0.03, R + 0.03, 96), new THREE.MeshBasicMaterial({ color: COLORS.pink, transparent: true, opacity: 0, depthWrite: false }));
    this.warnRing.rotation.x = -Math.PI / 2;
    this.warnRing.position.y = 0.004;

    this.group.add(staticMesh, this.spin, this.warnRing);

    // head-locked warning
    this.warn = new CanvasPanel({
      width: 0.8,
      height: 0.2,
      px: 1024,
      draw: (ctx, w, h) => {
        fillRR(ctx, 6, 6, w - 12, h - 12, 50, COLORS.navy, COLORS.pink, 8);
        ctx.fillStyle = COLORS.white;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `800 54px ${FONTS.display}`;
        ctx.fillText('Step back into the circle', w / 2, h * 0.38);
        ctx.fillStyle = '#C9D3FF';
        ctx.font = `500 34px ${FONTS.body}`;
        ctx.fillText('The journal returns when you are inside', w / 2, h * 0.7);
      },
    });
    this.warn.mesh.position.set(0, -0.12, -0.85);
    this.warn.mesh.visible = false;
    camera.add(this.warn.mesh);
  }

  update(dt, t, head, active) {
    const dist = Math.hypot(head.x - this.center.x, head.z - this.center.y);
    const was = this.outside;
    if (!active) this.outside = false;
    else if (!this.outside && dist > this.R) this.outside = true;
    else if (this.outside && dist < this.R - 0.1) this.outside = false;
    if (this.outside && !was) sfx.warn();
    if (!this.outside && was) sfx.pop();
    this.spin.rotation.z += dt * 0.12;
    const op = this.outside ? 0.55 + 0.4 * Math.sin(t * 6) : 0;
    this.warnRing.material.opacity += (op - this.warnRing.material.opacity) * Math.min(1, dt * 10);
    this.warn.mesh.visible = this.outside;
    return this.outside;
  }
}