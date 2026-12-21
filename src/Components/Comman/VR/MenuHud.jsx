import * as THREE from 'three';
import { COLORS, FONTS, HUD } from './constants.js';
import { CanvasPanel } from './CanvasPanel.js';
import { sfx } from './sound.js';
import { fillRR, star } from './draw.js';

const face = (obj) => {
  obj.lookAt(...HUD.eye);
};

// Burger menu (top-left of the scene), Exit XR button, and the menu panel with Home / Help / Sound.
export class MenuHud {
  constructor({ interaction, onHome, onHelp, onExit }) {
    this.onHome = onHome;
    this.onHelp = onHelp;
    this.onExit = onExit;
    this.soundOn = true;
    this.menuOpen = false;
    this.menuT = 0;
    this.group = new THREE.Group(); // burger + menu (hidden when the visitor leaves the circle)
    this.group.visible = false;
    this.exitGroup = new THREE.Group(); // Exit XR stays reachable at all times in XR
    this.exitGroup.visible = false;

    this.burger = new CanvasPanel({
      width: 0.11,
      height: 0.11,
      px: 256,
      draw: (ctx, w, h, pn) => {
        fillRR(ctx, 8, 8, w - 16, h - 16, 44, pn.isHover('b') ? '#243169' : COLORS.navy2, this.menuOpen ? COLORS.lime : COLORS.blue, 8);
        ctx.fillStyle = COLORS.white;
        [76, 120, 164].forEach((y) => fillRR(ctx, 62, y - 7, 132, 14, 7, COLORS.white));
      },
      regions: [{ id: 'b', x: 0, y: 0, w: 256, h: 256 }],
      onRegion: () => this.toggle(),
    });
    this.burger.mesh.position.set(...HUD.burger);
    face(this.burger.mesh);

    this.exit = new CanvasPanel({
      width: 0.3,
      height: 0.1,
      px: 600,
      draw: (ctx, w, h, pn) => {
        fillRR(ctx, 8, 8, w - 16, h - 16, (h - 16) / 2, pn.isHover('e') ? '#243169' : COLORS.navy2, COLORS.salmon, 8);
        ctx.fillStyle = COLORS.white;
        ctx.font = `600 66px ${FONTS.body}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Exit XR', w / 2, h / 2 + 4);
      },
      regions: [{ id: 'e', x: 0, y: 0, w: 600, h: 200 }],
      onRegion: () => this.onExit && this.onExit(),
    });
    this.exit.mesh.position.set(...HUD.exit);
    face(this.exit.mesh);

    this.menu = new CanvasPanel({
      width: 0.44,
      height: 0.5,
      px: 528,
      draw: (ctx, w, h, pn) => this._drawMenu(ctx, w, h, pn),
      onRegion: (id) => this._item(id),
    });
    this.menu.mesh.position.set(...HUD.menu);
    face(this.menu.mesh);
    this.menu.mesh.visible = false;
    this.menu.mesh.scale.setScalar(0.001);

    this.group.add(this.burger.mesh, this.menu.mesh);
    this.exitGroup.add(this.exit.mesh);
    interaction.register(this.burger.mesh);
    interaction.register(this.exit.mesh);
    interaction.register(this.menu.mesh);
  }

  show() {
    this.group.visible = true;
  }

  setXR(on) {
    this.exitGroup.visible = on;
  }

  toggle(force) {
    this.menuOpen = force === undefined ? !this.menuOpen : force;
    this.burger.redraw();
    if (this.menuOpen) this.menu.mesh.visible = true;
  }

  _item(id) {
    if (id === 'home') {
      this.toggle(false);
      if (this.onHome) this.onHome();
    } else if (id === 'help') {
      this.toggle(false);
      if (this.onHelp) this.onHelp();
    } else if (id === 'sound') {
      this.soundOn = !this.soundOn;
      sfx.setEnabled(this.soundOn);
      this.menu.redraw();
    } else if (id === 'hide') this.toggle(false);
  }

  _drawMenu(ctx, w, h, pn) {
    fillRR(ctx, 6, 6, w - 12, h - 12, 40, COLORS.navy, COLORS.lime, 6);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.lime;
    ctx.font = `800 40px ${FONTS.display}`;
    ctx.fillText('Menu', 44, 66);
    star(ctx, w - 70, 66, 24, 0.3, COLORS.lime, null);
    const items = [
      ['home', 'Back to the first page'],
      ['help', 'How to use this'],
      ['sound', this.soundOn ? 'Sound: on' : 'Sound: off'],
      ['hide', 'Close menu'],
    ];
    const regions = [];
    items.forEach(([id, label], i) => {
      const y = 120 + i * 92;
      fillRR(ctx, 34, y, w - 68, 76, 38, pn.isHover(id) ? COLORS.lime : 'rgba(255,255,255,0.08)', pn.isHover(id) ? COLORS.ink : 'rgba(255,255,255,0.25)', 3);
      ctx.fillStyle = pn.isHover(id) ? COLORS.ink : COLORS.white;
      ctx.font = `600 34px ${FONTS.body}`;
      ctx.fillText(label, 68, y + 40);
      regions.push({ id, x: 34, y, w: w - 68, h: 76 });
    });
    pn.regions = regions;
  }

  update(dt) {
    const target = this.menuOpen ? 1 : 0;
    this.menuT += (target - this.menuT) * Math.min(1, dt * 12);
    this.menu.mesh.scale.setScalar(Math.max(0.001, this.menuT));
    if (this.menuT < 0.02 && !this.menuOpen) this.menu.mesh.visible = false;
  }
}