import * as THREE from 'three';
import { COLORS, FONTS } from './constants';
import { makeCanvasTexture, fillRR } from './draw';
import { sfx } from './sound';

const glow = (color) => new THREE.MeshBasicMaterial({ color });
const solid = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.2 });
const canvasTex = (w, h, fn) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  fn(c.getContext('2d'));
  return makeCanvasTexture(c);
};

export class Environment {
  constructor({ interaction, onPedestal, onFolder, onTerminal }) {
    this.interaction = interaction;
    this.group = new THREE.Group();
    this.live = [];
    this.spinners = [];
    this.floaters = [];
    const add = (geo, mat, x = 0, y = 0, z = 0, parent = this.group) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    };
    this.group.add(new THREE.HemisphereLight('#ffffff', '#2b3bcf', 2.2));
    add(new THREE.CylinderGeometry(5, 5, 7, 48, 1, true), new THREE.MeshBasicMaterial({ color: '#0b0c3a', side: THREE.BackSide }), 0, 3, 0);
    add(new THREE.CircleGeometry(5, 64), solid('#5b5fc7'), 0, -0.01, 0).rotation.x = -Math.PI / 2;
    this.group.add(new THREE.GridHelper(10, 24, COLORS.lime, '#3a45b8'));

    [[2.6, 1.15, 0.045, COLORS.lime, 0], [2.4, 0.85, 0.018, COLORS.sky, 0.14], [2.2, 1.0, 0.014, '#c9d3ff', -0.12]].forEach(([y, r, tube, color, tilt]) => {
      const ring = add(new THREE.TorusGeometry(r, tube, 12, 96), glow(color), 0, y, -1.4);
      ring.rotation.x = Math.PI / 2 + tilt;
      this.spinners.push({ m: ring, tilt });
    });

    [-1.15, -0.55, 0.55, 1.15].forEach((a, i) => {
      const arch = new THREE.Group();
      arch.position.set(Math.sin(a) * 4.3, 0, -Math.cos(a) * 4.3);
      arch.rotation.y = -a;
      const color = i % 2 ? '#d9dcff' : COLORS.blue;
      add(new THREE.TorusGeometry(0.55, 0.14, 12, 40, Math.PI), solid(color), 0, 1.5, 0, arch);
      add(new THREE.TorusGeometry(0.4, 0.025, 8, 40, Math.PI), glow(COLORS.lime), 0, 1.5, 0.05, arch);
      [-0.55, 0.55].forEach((x) => add(new THREE.BoxGeometry(0.28, 1.5, 0.28), solid(color), x, 0.75, 0, arch));
      for (let s = 0; s < 4; s++) add(new THREE.BoxGeometry(1.6 - s * 0.15, 0.09, 0.25), solid('#1b2180'), 0, 0.045 + s * 0.09, 0.7 - s * 0.2, arch);
      this.group.add(arch);
    });

    this.ticker = canvasTex(2048, 128, (c) => {
      c.fillStyle = COLORS.navy2;
      c.fillRect(0, 0, 2048, 128);
      c.font = `800 58px ${FONTS.display}`;
      c.textBaseline = 'middle';
      let x = 20;
      ['Game', 'Development', 'UX/UI', 'Branding', 'Photography'].forEach((word, i) => {
        c.fillStyle = i % 2 ? COLORS.lime : '#ffffff';
        c.fillText(word, x, 68);
        x += c.measureText(word).width + 30;
        c.fillStyle = COLORS.pink;
        c.fillText('*', x, 68);
        x += 60;
      });
    });
    this.ticker.wrapS = THREE.RepeatWrapping;
    this.ticker.repeat.x = 2;
    const side = new THREE.MeshBasicMaterial({ map: this.ticker });
    const base = add(new THREE.CylinderGeometry(0.5, 0.5, 0.13, 64), [side, solid(COLORS.navy), solid(COLORS.navy)], 0, 0.8, -1);
    [[0.5, 0.865], [0.34, 0.87], [0.5, 0.735]].forEach(([r, y]) => {
      add(new THREE.TorusGeometry(r, 0.012, 8, 96), glow(COLORS.lime), 0, y, -1).rotation.x = Math.PI / 2;
    });
    add(new THREE.CylinderGeometry(0.2, 0.3, 0.74, 32), solid('#151a66'), 0, 0.37, -1);
    this._click(base, onPedestal);

    const card = new THREE.Group();
    card.position.set(-0.98, 0.83, -0.8);
    card.rotation.y = 0.42;
    add(new THREE.BoxGeometry(0.52, 0.36, 0.06), solid(COLORS.blue), 0, 0, -0.032, card);
    add(new THREE.BoxGeometry(0.03, 0.32, 0.07), glow(COLORS.lime), -0.245, 0, -0.025, card);
    const face = canvasTex(640, 440, (c) => {
      fillRR(c, 6, 6, 628, 428, 40, COLORS.ink);
      c.textAlign = 'center';
      c.fillStyle = '#ffffff';
      c.font = `800 100px ${FONTS.display}`;
      c.fillText('Samia', 320, 140);
      c.fillText('Ahmed', 320, 240);
      c.fillStyle = COLORS.lime;
      c.fillRect(190, 265, 260, 10);
      c.fillStyle = '#ffffff';
      c.font = `500 40px ${FONTS.body}`;
      c.fillText('UX/UI Designer', 320, 340);
      c.fillText('Frontend Developer', 320, 392);
    });
    this._click(add(new THREE.PlaneGeometry(0.47, 0.32), new THREE.MeshBasicMaterial({ map: face, transparent: true }), 0.01, 0, 0.002, card), null, card);
    this.group.add(card);

    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      const r = i % 2 ? 0.04 : 0.09;
      shape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
    }
    const starGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.025, bevelSize: 0.008, bevelThickness: 0.008 });
    [[-1.55, 2.0, COLORS.lime], [-0.62, 0.98, COLORS.lime], [0.66, 2.02, COLORS.pink], [1.6, 0.95, COLORS.pink]].forEach(([x, y, color]) => {
      this._float(add(starGeo, glow(color), x, y, -1.15));
    });

    const icon = (label, bg, x, y, fn) => {
      const map = canvasTex(256, 200, (c) => {
        fillRR(c, 8, 8, 240, 184, 34, bg, COLORS.lime, 10);
        c.fillStyle = bg === COLORS.lime ? COLORS.ink : COLORS.lime;
        c.font = `800 58px ${FONTS.display}`;
        c.textAlign = 'center';
        c.fillText(label, 128, 122);
      });
      const m = add(new THREE.PlaneGeometry(0.22, 0.17), new THREE.MeshBasicMaterial({ map, transparent: true }), x, y, -1.2);
      this._float(m);
      this._click(m, fn);
    };
    icon('Work', COLORS.lime, -1.05, 2.0, onFolder);
    icon('♫ >_', COLORS.navy, 1.12, 2.0, onTerminal);
  }

  _float(m) {
    this.floaters.push({ m, y: m.position.y, boost: 0 });
    if (!m.userData.ui) this._click(m);
  }

  _click(mesh, fn, target = mesh) {
    let entry = this.live.find((e) => e.target === target);
    if (!entry) {
      entry = { target, hover: false, mesh };
      this.live.push(entry);
    }
    mesh.userData.ui = {
      cursor: 'pointer',
      onHover: (on) => {
        entry.hover = on;
        if (on) sfx.hover();
      },
      onClick: () => {
        sfx.sparkle();
        const f = this.floaters.find((x) => x.m === mesh);
        if (f) f.boost = 1;
        if (fn) fn();
      },
    };
    this.interaction.register(mesh);
  }

  update(dt, t) {
    this.ticker.offset.x = (t * 0.02) % 1;
    this.spinners.forEach((s, i) => {
      s.m.rotation.y = Math.sin(t * 0.4 + i * 2) * s.tilt;
    });
    this.floaters.forEach((f, i) => {
      f.boost = Math.max(0, f.boost - dt);
      f.m.position.y = f.y + Math.sin(t * 1.2 + i) * 0.035;
      f.m.rotation.y = f.boost * f.boost * Math.PI * 4 + Math.sin(t * 0.8 + i) * 0.25;
    });
    this.live.forEach((e) => {
      if (e.target.isMesh && e.target.geometry.type === 'CylinderGeometry') return;
      const s = e.target.scale.x + ((e.hover ? 1.12 : 1) - e.target.scale.x) * Math.min(1, dt * 10);
      e.target.scale.setScalar(s);
    });
  }
}