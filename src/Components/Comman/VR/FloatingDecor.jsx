import * as THREE from 'three';
import { COLORS } from './constants.js';
import { mulberry32, makeCanvasTexture, fillRR, rr, star, squiggle } from './draw.js';

function tex(w, h, fn) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  fn(c.getContext('2d'), w, h);
  return makeCanvasTexture(c);
}

// Sticky notes, mini browser windows, stars, squiggles and dust that float around the visitor.
export class FloatingDecor {
  constructor() {
    this.group = new THREE.Group();
    this.items = [];
    const rnd = mulberry32(7);

    const sticky = (color) =>
      tex(256, 256, (c, w, h) => {
        c.fillStyle = color;
        c.fillRect(8, 8, w - 16, h - 16);
        c.fillStyle = COLORS.ink;
        [70, 120, 170].forEach((y, i) => c.fillRect(40, y, 170 - i * 40, 12));
      });
    const miniWin = tex(320, 220, (c, w, h) => {
      fillRR(c, 6, 6, w - 12, h - 12, 22, COLORS.blue, COLORS.lime, 6);
      c.fillStyle = COLORS.deepBlue;
      c.fillRect(12, 12, w - 24, 34);
      c.fillStyle = COLORS.lime;
      c.beginPath();
      c.arc(34, 29, 7, 0, 7);
      c.fill();
      c.fillStyle = '#fff';
      c.beginPath();
      c.arc(56, 29, 7, 0, 7);
      c.fill();
      c.fillRect(34, 76, 130, 14);
      c.fillStyle = 'rgba(255,255,255,0.5)';
      c.fillRect(34, 104, 190, 10);
      c.fillRect(34, 124, 150, 10);
      fillRR(c, 34, 154, 100, 34, 17, COLORS.lime);
    });
    const squig = tex(256, 128, (c, w, h) => squiggle(c, 20, h / 2, w - 40, 22, 2.5, COLORS.lime, 14));
    const starTexA = tex(128, 128, (c) => star(c, 64, 64, 56, 0, COLORS.lime, COLORS.ink));
    const starTexB = tex(128, 128, (c) => star(c, 64, 64, 56, 0, COLORS.salmon, COLORS.ink));
    const starTexC = tex(128, 128, (c) => star(c, 64, 64, 56, 0, COLORS.sky, COLORS.ink));

    const defs = [
      [sticky(COLORS.lime), 0.17, 0.17],
      [sticky(COLORS.sky), 0.16, 0.16],
      [sticky(COLORS.salmon), 0.15, 0.15],
      [miniWin, 0.24, 0.165],
      [squig, 0.22, 0.11],
      [starTexA, 0.1, 0.1],
      [starTexB, 0.08, 0.08],
      [starTexC, 0.09, 0.09],
    ];
    for (let i = 0; i < 22; i++) {
      const [map, w, h] = defs[i % defs.length];
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.05, side: THREE.DoubleSide, toneMapped: false }));
      const ang = rnd() * Math.PI * 2;
      const r = 1.5 + rnd() * 1.0;
      const base = new THREE.Vector3(Math.cos(ang) * r, 0.6 + rnd() * 1.9, Math.sin(ang) * r - 0.4);
      mesh.position.copy(base);
      mesh.lookAt(0, base.y, 0);
      this.group.add(mesh);
      this.items.push({ mesh, base, amp: 0.04 + rnd() * 0.07, sp: 0.4 + rnd() * 0.7, ph: rnd() * 6.28, spin: (rnd() - 0.5) * 0.6, z: (rnd() - 0.5) * 0.5 });
    }

    // dust / stars
    const n = 140;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const ang = rnd() * Math.PI * 2;
      const r = 1.2 + rnd() * 2.2;
      pos.set([Math.cos(ang) * r, 0.2 + rnd() * 2.8, Math.sin(ang) * r - 0.3], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(geo, new THREE.PointsMaterial({ color: COLORS.cream, size: 0.014, transparent: true, opacity: 0.8, sizeAttenuation: true }));
    this.group.add(this.dust);
  }

  update(dt, t) {
    this.items.forEach((it) => {
      it.mesh.position.set(it.base.x, it.base.y + Math.sin(t * it.sp + it.ph) * it.amp, it.base.z + Math.cos(t * it.sp * 0.7 + it.ph) * it.amp * 0.5);
      it.mesh.rotation.z = it.z + Math.sin(t * it.sp * 0.8 + it.ph) * 0.25 + t * it.spin * 0.2;
    });
    this.dust.rotation.y += dt * 0.012;
  }
}