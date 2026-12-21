import * as THREE from 'three';
import { COLORS, BOOK, PAGE_PX, COVER_CROP } from './constants.jsx';
import { CanvasPanel } from './CanvasPanel.jsx';
import { sfx, haptic } from './sound.jsx';
import {
  drawProjectPage,
  drawDecorPage,
  drawCoverFallback,
  drawCoverFromImage,
  loadImage,
  makeCanvasTexture,
  fillRR,
  star,
  sparkle,
} from './draw.jsx';

const { W, H, COVER_W, COVER_H, GAP, SEG, FIXED_LEAVES: D } = BOOK;
const PI = Math.PI;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeOutBack = (t) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
const BOW = 0.32; // how much a page belly-bends while flipping
const TAB_COLORS = [COLORS.lime, COLORS.sky, COLORS.salmon, '#E1C2FF'];

const _plane = new THREE.Plane();
const _n = new THREE.Vector3();
const _p = new THREE.Vector3();
const _v = new THREE.Vector3();

function makeFaceTexture(kind, seed, side) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 614;
  drawDecorPage(c.getContext('2d'), c.width, c.height, kind, seed, side);
  return { tex: makeCanvasTexture(c) };
}

// One page of a project (a canvas texture that redraws on hover / when its picture loads).
class ProjectPage {
  constructor(project, index, side) {
    this.project = project;
    this.index = index;
    this.side = side;
    this.hover = false;
    this.selected = false;
    this.img = null;
    this.requested = false;
    this.leafIndex = -1;
    this.canvas = document.createElement('canvas');
    this.canvas.width = PAGE_PX.w;
    this.canvas.height = PAGE_PX.h;
    this.ctx = this.canvas.getContext('2d');
    this.texture = makeCanvasTexture(this.canvas);
    this.draw();
  }
  draw() {
    drawProjectPage(this.ctx, this.canvas.width, this.canvas.height, {
      project: this.project,
      index: this.index,
      img: this.img,
      hover: this.hover,
      selected: this.selected,
      side: this.side,
    });
    this.texture.needsUpdate = true;
  }
  loadImage() {
    if (this.requested || !this.project.thumbnailUrl) return;
    this.requested = true;
    loadImage(this.project.thumbnailUrl)
      .then((img) => {
        this.img = img;
        this.draw();
      })
      .catch(() => {});
  }
}

// One sheet of paper. Front = right-hand page, back = left-hand page once flipped.
class Leaf {
  constructor(book, index, w, h, front, back) {
    this.book = book;
    this.index = index;
    this.w = w;
    this.h = h;
    this.theta = 0;
    this._prev = 0;
    this.vel = 0;
    this.curl = 0;
    this.anim = null;
    this.dragging = false;
    this.facePages = { front: front.page || null, back: back.page || null };
    this.textures = [front.tex, back.tex];
    this.gF = this._geo(false);
    this.gB = this._geo(true);
    this.front = new THREE.Mesh(this.gF, new THREE.MeshBasicMaterial({ map: front.tex, vertexColors: true, side: THREE.FrontSide }));
    this.back = new THREE.Mesh(this.gB, new THREE.MeshBasicMaterial({ map: back.tex, vertexColors: true, side: THREE.BackSide }));
    this.group = new THREE.Group();
    this.group.add(this.front, this.back);
    this.front.userData.ui = book._faceUI(this, 'front');
    this.back.userData.ui = book._faceUI(this, 'back');
    this.xs = new Float32Array(SEG + 1);
    this.zs = new Float32Array(SEG + 1);
    this.shF = new Float32Array(SEG + 1);
    this.shB = new Float32Array(SEG + 1);
    this.bend();
  }

  _geo(flipU) {
    const g = new THREE.PlaneGeometry(this.w, this.h, SEG, 1);
    g.translate(this.w / 2, 0, 0);
    if (flipU) {
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
    }
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
    return g;
  }

  flipTo(to, { delay = 0, dur = 0.8 } = {}) {
    const dist = Math.abs(to - this.theta) / PI;
    this.anim = { from: this.theta, to, t: -delay, dur: dur * Math.max(0.35, dist) };
  }

  update(dt) {
    if (this.anim) {
      const a = this.anim;
      a.t += dt;
      if (a.t >= 0) {
        const u = clamp(a.t / a.dur, 0, 1);
        this.theta = a.from + (a.to - a.from) * easeInOut(u);
        if (u >= 1) {
          this.theta = a.to;
          this.anim = null;
        }
      }
    }
    const v = dt > 0 ? (this.theta - this._prev) / dt : 0;
    this._prev = this.theta;
    this.vel += (v - this.vel) * Math.min(1, dt * 12);
    const targetCurl = this.dragging ? 0 : clamp(-this.vel * 0.05, -0.7, 0.7);
    const oldCurl = this.curl;
    this.curl += (targetCurl - this.curl) * Math.min(1, dt * 14);
    if (Math.abs(v) > 1e-5 || Math.abs(this.curl - oldCurl) > 1e-5 || Math.abs(this.curl) > 1e-4) this.bend();
  }

  // Bends the sheet like paper: each slice is turned a little less than the one before it.
  bend() {
    const n = SEG;
    const ds = this.w / n;
    const th = this.theta;
    const dev = -BOW * Math.sin(th) + this.curl;
    const t = th / PI;
    const total = this.book.leafTotal;
    const zOff = 0.0008 + (total - this.index) * GAP * (1 - t) + (this.index + 1) * GAP * t;
    let x = 0;
    let z = 0;
    for (let i = 0; i <= n; i++) {
      const aV = th + dev * (i / n);
      if (i > 0) {
        const am = th + dev * ((i - 0.5) / n);
        x += ds * Math.cos(am);
        z += ds * Math.sin(am);
      }
      this.xs[i] = x;
      this.zs[i] = z + zOff;
      const dot = -Math.sin(aV) * -0.25 + Math.cos(aV) * 0.97;
      this.shF[i] = clamp(0.8 + 0.2 * dot, 0.55, 1);
      this.shB[i] = clamp(0.8 - 0.2 * dot, 0.55, 1);
    }
    for (const [g, sh] of [
      [this.gF, this.shF],
      [this.gB, this.shB],
    ]) {
      const pos = g.attributes.position;
      const col = g.attributes.color;
      for (let i = 0; i < pos.count; i++) {
        const ix = i % (n + 1);
        pos.setXYZ(i, this.xs[ix], pos.getY(i), this.zs[ix]);
        col.setXYZ(i, sh[ix], sh[ix], sh[ix]);
      }
      pos.needsUpdate = true;
      col.needsUpdate = true;
      g.computeBoundingSphere();
    }
  }

  dispose() {
    this.gF.dispose();
    this.gB.dispose();
    this.front.material.dispose();
    this.back.material.dispose();
    this.textures.forEach((t) => t.dispose());
  }
}

export class Book {
  constructor({ interaction, onSelectProject, onSpreadChange, getIsXR, coverUrl }) {
    this.interaction = interaction;
    this.onSelectProject = onSelectProject;
    this.onSpreadChange = onSpreadChange;
    this.getIsXR = getIsXR || (() => false);
    this.leaves = [];
    this.pages = [];
    this.projects = [];
    this.tabs = [];
    this.c = 0; // how many leaves are flipped to the left side
    this.leafTotal = D + 2;
    this.busy = false;
    this.press = null;
    this.selectedId = null;
    this._waiters = [];
    this.appearing = false;
    this.appearT = 0;
    this.appeared = false;
    this.controlsT = 0;
    this.activeCat = 'all';

    this.object = new THREE.Group();
    this.object.position.set(...BOOK.POS);
    this.object.visible = false;
    this.tilt = new THREE.Group();
    this.tilt.rotation.x = BOOK.TILT;
    this.tilt.scale.setScalar(0.001);
    this.shift = new THREE.Group();
    this.tilt.add(this.shift);
    this.object.add(this.tilt);

    this._buildBase();
    this._buildBoards();
    this._buildControls();

    // fixed leaves: cover + decorative sheets that flip past when the book opens
    const cover = makeFaceTexture('blank', 1, 'front');
    const cc = document.createElement('canvas');
    cc.width = 820;
    cc.height = 1000;
    drawCoverFallback(cc.getContext('2d'), cc.width, cc.height);
    this.coverCanvas = cc;
    cover.tex.dispose();
    const coverFront = { tex: makeCanvasTexture(cc) };
    this.coverTex = coverFront.tex;
    this._addLeaf(new Leaf(this, 0, COVER_W, COVER_H, coverFront, makeFaceTexture('endpaper', 2, 'back')));
    const kinds = [
      ['grid', 'lines'],
      ['doodle', 'grid'],
    ];
    for (let i = 1; i < D; i++) {
      this._addLeaf(new Leaf(this, i, W, H, makeFaceTexture(kinds[i - 1][0], 10 + i, 'front'), makeFaceTexture(kinds[i - 1][1], 20 + i, 'back')));
    }
    this._buildDynamic([]);
    if (coverUrl) {
      loadImage(coverUrl)
        .then((img) => {
          drawCoverFromImage(cc.getContext('2d'), cc.width, cc.height, img, COVER_CROP);
          this.coverTex.needsUpdate = true;
        })
        .catch(() => {});
    }
  }

  // ---------- static parts ----------
  _buildBase() {
    const base = new THREE.Group();
    base.rotation.x = -PI / 2;
    base.position.set(0, -0.14, 0.08);
    const m1 = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshBasicMaterial({ color: COLORS.navy2, transparent: true, opacity: 0.88 }));
    m1.scale.set(0.66, 0.5, 1);
    const m2 = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshBasicMaterial({ color: '#1A2660', transparent: true, opacity: 0.9 }));
    m2.scale.set(0.5, 0.36, 1);
    m2.position.z = 0.002;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 64), new THREE.MeshBasicMaterial({ color: COLORS.blue, transparent: true, opacity: 0.7 }));
    ring.scale.set(0.66, 0.5, 1);
    ring.position.z = 0.003;
    base.add(m1, m2, ring);
    this.object.add(base);
  }

  _buildBoards() {
    const mat = new THREE.MeshBasicMaterial({ color: '#1F3FAE' });
    const geo = new THREE.BoxGeometry(COVER_W, COVER_H, 0.012);
    this.rightBoard = new THREE.Mesh(geo, mat);
    this.rightBoard.position.set(COVER_W / 2, 0, -0.006);
    this.leftBoardPivot = new THREE.Group();
    this.leftBoard = new THREE.Mesh(geo, mat);
    this.leftBoard.position.set(-COVER_W / 2, 0, -0.006);
    this.leftBoardPivot.add(this.leftBoard);
    this.leftBoardPivot.scale.x = 0.001;
    const blockGeo = new THREE.BoxGeometry(W - 0.008, H - 0.01, 1).translate(0, 0, 0.5);
    const blockMat = new THREE.MeshBasicMaterial({ color: '#EDE5CE' });
    this.blockR = new THREE.Mesh(blockGeo, blockMat);
    this.blockR.position.x = W / 2;
    this.blockL = new THREE.Mesh(blockGeo, blockMat);
    this.blockL.position.x = -W / 2;
    this.shift.add(this.rightBoard, this.leftBoardPivot, this.blockR, this.blockL);
  }

  _buildControls() {
    this.controls = new THREE.Group();
    this.controls.visible = false;
    this.tilt.add(this.controls);

    const arrowDraw = (dir) => (ctx, w, h, pn) => {
      const on = pn.isHover('b');
      const off = pn.disabled;
      ctx.globalAlpha = off ? 0.35 : 1;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, w * 0.46, 0, PI * 2);
      ctx.fillStyle = on ? COLORS.white : COLORS.lime;
      ctx.fill();
      ctx.lineWidth = 8;
      ctx.strokeStyle = COLORS.ink;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w / 2 - dir * 14, h / 2 - 28);
      ctx.lineTo(w / 2 + dir * 16, h / 2);
      ctx.lineTo(w / 2 - dir * 14, h / 2 + 28);
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = COLORS.ink;
      ctx.stroke();
    };
    this.prevBtn = new CanvasPanel({ width: 0.075, height: 0.075, px: 192, draw: arrowDraw(-1), regions: [{ id: 'b', x: 0, y: 0, w: 192, h: 192 }], onRegion: () => this.prev() });
    this.nextBtn = new CanvasPanel({ width: 0.075, height: 0.075, px: 192, draw: arrowDraw(1), regions: [{ id: 'b', x: 0, y: 0, w: 192, h: 192 }], onRegion: () => this.next() });
    this.prevBtn.mesh.position.set(-0.17, -0.31, 0.012);
    this.nextBtn.mesh.position.set(0.17, -0.31, 0.012);

    this.counter = new CanvasPanel({
      width: 0.26,
      height: 0.06,
      px: 520,
      draw: (ctx, w, h) => {
        fillRR(ctx, 4, 4, w - 8, h - 8, h / 2, COLORS.navy2, COLORS.blue, 5);
        ctx.fillStyle = COLORS.cream;
        ctx.font = '600 44px "Poppins", "Segoe UI", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(this._spreadLabel(), w / 2, h / 2 + 2);
      },
    });
    this.counter.mesh.position.set(0, -0.31, 0.012);

    this.hint = new CanvasPanel({
      width: 0.8,
      height: 0.055,
      px: 1280,
      draw: (ctx, w, h) => {
        ctx.fillStyle = '#A9B8FF';
        ctx.font = '500 42px "Poppins", "Segoe UI", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(this._hintText(), w / 2, h / 2);
      },
    });
    this.hint.mesh.position.set(0, -0.385, 0.012);
    this.hint.mesh.visible = false;

    this.coverLabel = new CanvasPanel({
      width: 0.34,
      height: 0.09,
      px: 680,
      draw: (ctx, w, h) => {
        fillRR(ctx, 8, 8, w - 16, h - 16, (h - 16) / 2, COLORS.lime, COLORS.ink, 6);
        ctx.fillStyle = COLORS.ink;
        ctx.font = '800 54px "Bricolage Grotesque", "Poppins", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Flip the cover', w / 2, h / 2 + 3);
      },
    });
    this.coverLabel.mesh.position.set(0, COVER_H / 2 + 0.08, 0.03);
    this.coverLabel.mesh.visible = false;

    this.controls.add(this.prevBtn.mesh, this.nextBtn.mesh, this.counter.mesh);
    this.tilt.add(this.hint.mesh, this.coverLabel.mesh);
    this.interaction.register(this.prevBtn.mesh);
    this.interaction.register(this.nextBtn.mesh);
  }

  _hintText() {
    const xr = this.getIsXR();
    if (this.c === 0) return xr ? 'Point at the cover and press the trigger, or grab it and swipe' : 'Click the cover, or drag it to open the journal';
    return xr ? 'Point and press the trigger to flip pages. Tap a project to open it' : 'Click or drag a page to flip it. Click a project to open it';
  }

  refreshHint() {
    this.hint.redraw();
  }

  // ---------- leaves ----------
  _addLeaf(leaf) {
    this.leaves.push(leaf);
    this.shift.add(leaf.group);
    this.interaction.register(leaf.front);
    this.interaction.register(leaf.back);
  }

  _removeLeaf(leaf) {
    this.shift.remove(leaf.group);
    this.interaction.unregister(leaf.front);
    this.interaction.unregister(leaf.back);
    leaf.dispose();
  }

  _projectFace(list, k) {
    const page = new ProjectPage(list[k], k, k % 2 === 0 ? 'back' : 'front');
    this.pages.push(page);
    return { tex: page.texture, page };
  }

  _buildDynamic(list) {
    while (this.leaves.length > D) this._removeLeaf(this.leaves.pop());
    this.pages.forEach((p) => p.texture.dispose());
    this.pages = [];
    this.projects = list;
    const P = list.length;
    const lastLeaf = P <= 1 ? D : D + 1 + Math.floor((P - 2) / 2);
    const total = lastLeaf + 2;
    this.leafTotal = total;
    const blank = (side, seed) => makeFaceTexture('blank', seed, side);
    for (let i = D; i < total; i++) {
      let front;
      let back;
      if (i === D) {
        front = makeFaceTexture('stickers', 11, 'front');
        back = P ? this._projectFace(list, 0) : makeFaceTexture('empty', 3, 'back');
      } else if (i === total - 1) {
        front = makeFaceTexture('end', 5, 'front');
        back = blank('back', 6);
      } else {
        const m = i - D - 1;
        front = 2 * m + 1 < P ? this._projectFace(list, 2 * m + 1) : blank('front', 30 + i);
        back = 2 * m + 2 < P ? this._projectFace(list, 2 * m + 2) : blank('back', 40 + i);
      }
      const leaf = new Leaf(this, i, W, H, front, back);
      if (front.page) front.page.leafIndex = i;
      if (back.page) back.page.leafIndex = i;
      this._addLeaf(leaf);
    }
    this.leaves.forEach((l) => l.bend());
    this.pages.forEach((p) => {
      p.selected = p.project.id === this.selectedId;
    });
    this._emit();
  }

  _loadNear() {
    const ref = Math.max(this.c, D + 1);
    this.pages.forEach((p) => {
      if (Math.abs(p.leafIndex - ref) <= 3) p.loadImage();
    });
  }

  // Swap the project list (used by the category tabs). Pages flip back, swap, then flip forward again.
  async setProjects(list) {
    this._pending = list;
    if (this._rebuilding) return;
    this._rebuilding = true;
    try {
      while (this._pending) {
        const next = this._pending;
        this._pending = null;
        const wasOpen = this.c > 0;
        if (this.c > D) {
          this.busy = true;
          await this.goTo(D, { stagger: 0.06, dur: 0.45 });
        }
        this._buildDynamic(next);
        if (wasOpen) {
          this.busy = true;
          await this.goTo(D + 1, { stagger: 0.08, dur: 0.55 });
        }
        this.busy = false;
      }
    } finally {
      this._rebuilding = false;
      this.busy = false;
    }
  }

  // ---------- flipping ----------
  get maxC() {
    return this.leaves.length - 1;
  }

  goTo(target, o = {}) {
    target = clamp(target, 0, this.maxC);
    const from = this.c;
    if (target === from) return Promise.resolve();
    this.c = target;
    const fwd = target > from;
    const idx = [];
    if (fwd) for (let i = from; i < target; i++) idx.push(i);
    else for (let i = from - 1; i >= target; i--) idx.push(i);
    const stg = idx.length > 1 ? o.stagger ?? 0.1 : 0;
    const dur = o.dur ?? (idx.length > 1 ? 0.55 : 0.85);
    idx.forEach((i, k) => this.leaves[i].flipTo(fwd ? PI : 0, { delay: k * stg, dur }));
    if (idx.length > 1) sfx.riffle(idx.length, stg);
    else sfx.flip();
    this._emit();
    return new Promise((res) => this._waiters.push(res));
  }

  _go(target, o) {
    if (this.busy) return Promise.resolve();
    this.busy = true;
    return this.goTo(target, o).finally(() => {
      this.busy = false;
    });
  }

  open() {
    sfx.openBook();
    return this._go(D + 1, { stagger: 0.17, dur: 0.78 });
  }
  next() {
    if (this.busy) return;
    if (this.c === 0) this.open();
    else if (this.c < this.maxC) this._go(this.c + 1);
  }
  prev() {
    if (this.busy) return;
    if (this.c === D + 1) this._go(0, { stagger: 0.12, dur: 0.6 });
    else if (this.c > D + 1) this._go(this.c - 1);
  }
  home() {
    if (this.busy) return;
    if (this.c === 0) this.open();
    else this._go(D + 1, { stagger: 0.08, dur: 0.55 });
  }
  get isOpen() {
    return this.c > 0;
  }

  _advance(dir, leaf) {
    if (dir > 0) {
      if (this.c === 0) return this.open();
      if (this.c < this.maxC) return this._go(this.c + 1);
      leaf.flipTo(0, { dur: 0.4 });
    } else {
      if (this.c === D + 1) return this._go(0, { stagger: 0.12, dur: 0.6 });
      if (this.c > D + 1) return this._go(this.c - 1);
      leaf.flipTo(PI, { dur: 0.4 });
    }
    return null;
  }

  // ---------- hand dragging ----------
  _faceUI(leaf, side) {
    return {
      drag: true,
      cursor: 'grab',
      onHover: (on) => this._hoverPage(leaf, side, on),
      onPress: (p) => this._press(leaf, side, p),
      onMove: (ray) => this._move(ray),
      onRelease: (p) => this._release(leaf, side, p),
    };
  }

  _localX(ray) {
    this.shift.updateWorldMatrix(true, false);
    const m = this.shift.matrixWorld;
    _n.set(0, 0, 1).transformDirection(m);
    _p.set(0, 0, 0.01).applyMatrix4(m);
    _plane.setFromNormalAndCoplanarPoint(_n, _p);
    const hit = ray.intersectPlane(_plane, _v);
    if (!hit) return null;
    this.shift.worldToLocal(_v);
    return _v.x;
  }

  _press(leaf, side, p) {
    if (this.busy) {
      this.press = null;
      return;
    }
    const mode = leaf.index === this.c ? 'fwd' : leaf.index === this.c - 1 ? 'back' : null;
    const sx = this._localX(p.ray);
    this.press = { leaf, side, mode, pointer: p, startX: sx, radius: clamp(Math.abs(sx || W), 0.1, leaf.w), dragging: false };
  }

  _move(ray) {
    const pr = this.press;
    if (!pr || !pr.mode || pr.startX == null) return;
    const x = this._localX(ray);
    if (x == null) return;
    if (!pr.dragging) {
      const moved = x - pr.startX;
      if (Math.abs(moved) < 0.03) return;
      if (pr.mode === 'fwd' ? moved > 0 : moved < 0) return;
      pr.dragging = true;
      pr.leaf.anim = null;
      pr.leaf.dragging = true;
      sfx.grab();
      haptic(pr.pointer, 0.4, 25);
    }
    pr.leaf.theta = Math.acos(clamp(x / pr.radius, -1, 1));
  }

  _release(leaf, side, p) {
    const pr = this.press;
    this.press = null;
    if (!pr) return;
    if (!pr.dragging) {
      this._clickFace(leaf, side, p);
      return;
    }
    leaf.dragging = false;
    const th = leaf.theta;
    const v = leaf.vel;
    if (pr.mode === 'fwd') {
      const flip = (th > PI * 0.4 && v > -0.5) || v > 2.5;
      if (flip) this._advance(1, leaf);
      else leaf.flipTo(0, { dur: 0.35 });
    } else {
      const flip = (th < PI * 0.6 && v < 0.5) || v < -2.5;
      if (flip) this._advance(-1, leaf);
      else leaf.flipTo(PI, { dur: 0.35 });
    }
  }

  _clickFace(leaf, side, p) {
    if (this.busy) return;
    if (this.c === 0 && leaf.index === 0) {
      this.open();
      return;
    }
    const page = leaf.facePages[side];
    if (page && page.project) {
      sfx.click();
      haptic(p, 0.5, 40);
      if (this.onSelectProject) this.onSelectProject(page.project);
    }
  }

  _hoverPage(leaf, side, on) {
    const page = leaf.facePages[side];
    if (!page || page.hover === on) return;
    page.hover = on;
    page.draw();
    if (on) sfx.hover();
  }

  setSelected(id) {
    this.selectedId = id;
    this.pages.forEach((p) => {
      const s = p.project.id === id;
      if (s !== p.selected) {
        p.selected = s;
        p.draw();
      }
    });
  }

  // ---------- category tabs ----------
  setCategories(cats, activeId, onPick) {
    this.tabs.forEach((t) => {
      this.shift.remove(t.panel.mesh);
      this.interaction.unregister(t.panel.mesh);
      t.panel.texture.dispose();
    });
    this.tabs = [];
    this.activeCat = activeId;
    this.onPickCategory = onPick;
    cats.slice(0, 8).forEach((c, i) => {
      const tab = { id: c.id, name: c.name, idx: i, curX: 0, scale: 0 };
      tab.panel = new CanvasPanel({
        width: 0.14,
        height: 0.046,
        px: 448,
        draw: (ctx, w, h, pn) => this._drawTab(ctx, w, h, tab, pn),
        regions: [{ id: 'tab', x: 0, y: 0, w: 448, h: 147 }],
        onRegion: () => this.onPickCategory && this.onPickCategory(c.id),
      });
      tab.panel.mesh.position.set(W + 0.045, H / 2 - 0.05 - i * 0.058, 0.008);
      tab.panel.mesh.rotation.z = (i % 2 ? 1 : -1) * 0.025;
      tab.panel.mesh.scale.setScalar(0.001);
      this.shift.add(tab.panel.mesh);
      this.interaction.register(tab.panel.mesh);
      this.tabs.push(tab);
    });
  }

  setActiveCategory(id) {
    this.activeCat = id;
    this.tabs.forEach((t) => t.panel.redraw());
  }

  _drawTab(ctx, w, h, tab, pn) {
    const active = tab.id === this.activeCat;
    const hov = pn.isHover('tab');
    const col = TAB_COLORS[tab.idx % TAB_COLORS.length];
    fillRR(ctx, 6, 6, w - 12, h - 12, 22, col, active ? COLORS.white : COLORS.ink, active ? 9 : 4);
    if (hov) {
      fillRR(ctx, 6, 6, w - 12, h - 12, 22, 'rgba(255,255,255,0.35)');
    }
    ctx.fillStyle = COLORS.ink;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `${active ? 800 : 600} 46px "Poppins", "Segoe UI", Arial, sans-serif`;
    let label = tab.name;
    while (label.length > 3 && ctx.measureText(label).width > w - 120) label = label.slice(0, -2);
    if (label !== tab.name) label += '…';
    if (active) star(ctx, 56, h / 2, 18, 0.2, COLORS.ink);
    ctx.fillText(label, active ? 86 : 50, h / 2 + 3);
  }

  // ---------- state + labels ----------
  _spreadLabel() {
    const P = this.projects.length;
    if (this.c === 0) return 'Closed';
    if (!P) return 'No projects yet';
    const kl = 2 * (this.c - 1 - D);
    const kr = 2 * (this.c - D) - 1;
    const nums = [kl < P ? kl + 1 : null, kr < P ? kr + 1 : null].filter((n) => n !== null);
    if (!nums.length) return `${P} projects`;
    return `${nums.join(' - ')} of ${P}`;
  }

  _emit() {
    this.counter.redraw();
    this.hint.redraw();
    this.prevBtn.disabled = this.c === 0;
    this.nextBtn.disabled = this.c >= this.maxC;
    this.prevBtn.regions[0].disabled = this.prevBtn.disabled;
    this.nextBtn.regions[0].disabled = this.nextBtn.disabled;
    this.prevBtn.redraw();
    this.nextBtn.redraw();
    this._loadNear();
    if (this.onSpreadChange) this.onSpreadChange({ c: this.c, open: this.c > 0 });
  }

  // ---------- appear + loop ----------
  appear() {
    this.object.visible = true;
    this.appearing = true;
    this.appearT = 0;
    sfx.pop();
    this.hint.mesh.visible = true;
    return new Promise((res) => {
      this._appearDone = res;
    });
  }

  update(dt, t) {
    if (this.appearing) {
      this.appearT += dt / 0.95;
      const u = clamp(this.appearT, 0, 1);
      this.tilt.scale.setScalar(Math.max(0.001, easeOutBack(u)));
      this.object.position.y = BOOK.POS[1] - 0.22 * (1 - easeOut(u));
      if (u >= 1) {
        this.appearing = false;
        this.appeared = true;
        if (this._appearDone) this._appearDone();
      }
    }
    if (!this.object.visible) return;
    this.tilt.position.y = Math.sin(t * 1.3) * 0.005;

    this.leaves.forEach((l) => l.update(dt));
    if (this._waiters.length && !this.leaves.some((l) => l.anim || l.dragging)) {
      const w = this._waiters;
      this._waiters = [];
      w.forEach((r) => r());
    }

    const open = smooth(0, 1, this.leaves[0].theta / PI);
    this.shift.position.x = (-COVER_W / 2) * (1 - open);
    this.leftBoardPivot.scale.x = Math.max(0.001, open);
    let flipped = 0;
    this.leaves.forEach((l) => {
      if (l.theta > PI / 2) flipped++;
    });
    const total = this.leaves.length;
    this.blockR.scale.z = Math.max(0.0005, (total - flipped) * GAP - 0.0004);
    this.blockL.scale.z = Math.max(0.0005, flipped * GAP - 0.0004);

    // controls + tabs fade in once the book is open
    const wantControls = this.appeared && this.c >= D + 1 && this.leaves[0].theta > PI * 0.95 ? 1 : 0;
    this.controlsT += (wantControls - this.controlsT) * Math.min(1, dt * 8);
    this.controls.visible = this.controlsT > 0.02;
    this.controls.scale.setScalar(Math.max(0.001, this.controlsT));

    this.tabs.forEach((tab, i) => {
      const target = tab.id === this.activeCat ? 0.024 : tab.panel.hoverId ? 0.012 : 0;
      tab.curX += (target - tab.curX) * Math.min(1, dt * 12);
      tab.panel.mesh.position.x = W + 0.045 + tab.curX;
      const s = smooth(0.82 + i * 0.012, 1, open);
      tab.panel.mesh.scale.setScalar(Math.max(0.001, s));
      tab.panel.mesh.visible = s > 0.02;
    });

    const showLabel = this.appeared && this.c === 0 && !this.busy;
    this.coverLabel.mesh.visible = showLabel;
    if (showLabel) {
      this.coverLabel.mesh.position.y = COVER_H / 2 + 0.08 + Math.sin(t * 2.4) * 0.012;
    }
    this._lastC = this.c;
  }
}