import * as THREE from 'three';
import { makeCanvasTexture } from './draw.js';
import { sfx, haptic } from './sound.js';

// A flat 3D panel whose picture is drawn with the 2D canvas API.
// "regions" are clickable rectangles in canvas pixels. The same panel works with a mouse and with Quest controllers.
export class CanvasPanel {
  constructor({ width, height, px = 512, draw, regions = [], onRegion = null, alphaTest = 0.04 }) {
    this.width = width;
    this.height = height;
    this.pxW = px;
    this.pxH = Math.round((px * height) / width);
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.pxW;
    this.canvas.height = this.pxH;
    this.ctx = this.canvas.getContext('2d');
    this.texture = makeCanvasTexture(this.canvas);
    this.material = new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, alphaTest, toneMapped: false });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), this.material);
    this.drawFn = draw;
    this.regions = regions;
    this.onRegion = onRegion;
    this.hoverId = null;
    this.mesh.userData.ui = {
      cursor: 'default',
      onHover: (on) => {
        if (!on) this.setHover(null);
      },
      onPointMove: (hit, p) => this._move(hit, p),
      onClick: (hit, p) => this._click(hit, p),
      panel: this,
    };
    this.redraw();
  }

  _px(hit) {
    return [hit.uv.x * this.pxW, (1 - hit.uv.y) * this.pxH];
  }

  regionAt(x, y) {
    for (let i = this.regions.length - 1; i >= 0; i--) {
      const r = this.regions[i];
      if (r.disabled) continue;
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
    }
    return null;
  }

  _move(hit, p) {
    const [x, y] = this._px(hit);
    const r = this.regionAt(x, y);
    const id = r ? r.id : null;
    if (id !== this.hoverId) {
      this.hoverId = id;
      this.mesh.userData.ui.cursor = id ? 'pointer' : 'default';
      if (id) {
        sfx.hover();
        haptic(p, 0.15, 15);
      }
      this.redraw();
    }
  }

  setHover(id) {
    if (this.hoverId !== id) {
      this.hoverId = id;
      this.mesh.userData.ui.cursor = id ? 'pointer' : 'default';
      this.redraw();
    }
  }

  _click(hit, p) {
    const [x, y] = this._px(hit);
    const r = this.regionAt(x, y);
    if (!r) return;
    sfx.click();
    haptic(p, 0.4, 35);
    if (this.onRegion) this.onRegion(r.id, r, x, y);
  }

  isHover(id) {
    return this.hoverId === id;
  }

  redraw() {
    const { ctx } = this;
    ctx.save();
    ctx.clearRect(0, 0, this.pxW, this.pxH);
    if (this.drawFn) this.drawFn(ctx, this.pxW, this.pxH, this);
    ctx.restore();
    this.texture.needsUpdate = true;
  }
}