import * as THREE from 'three';
import { sfx } from './sound';

const asset = (name) => `${process.env.PUBLIC_URL}/vr/${name}`;
const PX = 2.29 / 756;
const DEPTH = 3.2 / 2.2;
const at = (x, y) => [(x - 672) * PX, 1.5 - (y - 378) * PX, -1.05];

export class Environment {
  constructor({ interaction, onPedestal, onFolder, onTerminal }) {
    this.group = new THREE.Group();
    this.group.add(new THREE.HemisphereLight('#ffffff', '#2b3bcf', 2.2));
    const loader = new THREE.TextureLoader();
    const load = (name) => {
      const t = loader.load(asset(name));
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    const basic = (map, extra) => new THREE.MeshBasicMaterial({ map, toneMapped: false, ...extra });

    this.flat = new THREE.Mesh(new THREE.PlaneGeometry(1344 * PX * DEPTH, 756 * PX * DEPTH), basic(load('room.jpg')));
    this.flat.position.set(0, 1.5, -2);
    const curvedMap = load('room.jpg');
    curvedMap.wrapS = THREE.RepeatWrapping;
    curvedMap.repeat.x = -1;
    const arc = (1344 * PX * DEPTH) / 3.2;
    this.curved = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.2, 756 * PX * DEPTH, 64, 1, true, Math.PI - arc / 2, arc),
      basic(curvedMap, { side: THREE.BackSide })
    );
    this.curved.position.set(0, 1.5, 1.2);
    this.group.add(this.flat, this.curved);

    const spot = new THREE.Mesh(new THREE.PlaneGeometry(510 * PX, 120 * PX), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    spot.position.set(...at(672, 620));
    this._click(interaction, spot, onPedestal);

    this.open = 0;
    this.decor = [
      ['folder.png', 266, 136, 96, 104, onFolder],
      ['star.png', 104, 215, 80, 78],
      ['checker.png', 383, 213, 66, 82],
      ['sparkle.png', 952, 235, 52, 66],
      ['terminal.png', 1209, 145, 126, 106, onTerminal],
    ].map(([name, x, y, w, h, fn]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w * PX, h * PX), basic(load(name), { transparent: true, alphaTest: 0.05 }));
      m.position.set(...at(x, y));
      const item = { m, y: m.position.y, hover: false, spin: 0 };
      this._click(interaction, m, fn, item);
      return item;
    });
  }

  _click(interaction, mesh, fn, item) {
    mesh.userData.ui = {
      cursor: 'pointer',
      onHover: (on) => {
        if (item) item.hover = on;
        if (on) sfx.hover();
      },
      onClick: () => {
        sfx.sparkle();
        if (item) item.spin = 1;
        if (fn) fn();
      },
    };
    this.group.add(mesh);
    interaction.register(mesh);
  }

  update(dt, t, isOpen, xr) {
    this.flat.visible = !xr;
    this.curved.visible = xr;
    this.open += ((isOpen ? 1 : 0) - this.open) * Math.min(1, dt * 4);
    this.decor.forEach((d, i) => {
      d.spin = Math.max(0, d.spin - dt);
      d.m.visible = this.open > 0.02;
      d.m.scale.setScalar(Math.max(0.001, this.open * (d.hover ? 1.15 : 1)));
      d.m.position.y = d.y + Math.sin(t * 1.2 + i) * 0.025;
      d.m.rotation.z = Math.sin(t * 0.8 + i) * 0.08 + d.spin * d.spin * Math.PI * 2;
    });
  }
}