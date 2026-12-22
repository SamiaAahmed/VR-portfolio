import * as THREE from 'three';
import { COLORS, FONTS, HUD } from './constants';
import { CanvasPanel } from './CanvasPanel';
import { drawWindow, drawWrapped, drawImageCover, loadImage, fillRR } from './draw';
import { sfx } from './sound';

class SidePanel {
  constructor({ interaction, position, onClose }) {
    this.project = null;
    this.open = false;
    this.k = 0;
    this.onClose = onClose;
    this.panel = new CanvasPanel({
      width: 0.76,
      height: 0.62,
      px: 760,
      draw: (ctx, w, h, pn) => this.draw(ctx, w, h, pn),
      onRegion: (id) => this.click(id),
    });
    this.mesh = this.panel.mesh;
    this.mesh.position.set(...position);
    this.mesh.lookAt(...HUD.eye);
    this.mesh.visible = false;
    interaction.register(this.mesh);
  }
  setProject(p) {
    this.project = p;
    this.panel.redraw();
  }
  show(on) {
    if (on && !this.project) return;
    if (on !== this.open) (on ? sfx.pop : sfx.close).call(sfx);
    this.open = on;
  }
  click(id) {
    if (id === 'close') this.onClose(this);
  }
  update(dt) {
    this.k += ((this.open ? 1 : 0) - this.k) * Math.min(1, dt * 9);
    this.mesh.visible = this.k > 0.02;
    this.mesh.scale.setScalar(Math.max(0.001, this.k));
  }
}

export class CasePanel extends SidePanel {
  constructor(o) {
    super({ ...o, position: HUD.casePanel });
    this.scroll = 0;
    this.max = 0;
    this.mesh.userData.ui.onScroll = (dy) => this.move(dy * 0.6);
  }
  setProject(p) {
    this.scroll = 0;
    super.setProject(p);
  }
  move(d) {
    const next = Math.max(0, Math.min(this.max, this.scroll + d));
    if (next === this.scroll) return;
    this.scroll = next;
    this.panel.redraw();
  }
  click(id) {
    if (id === 'up') this.move(-200);
    else if (id === 'down') this.move(200);
    else super.click(id);
  }
  draw(ctx, w, h, pn) {
    const p = this.project;
    if (!p) return;
    const close = drawWindow(ctx, w, h, { label: 'Case study', accent: COLORS.lime, hoverClose: pn.isHover('close') });
    ctx.save();
    ctx.beginPath();
    ctx.rect(36, 100, w - 72, h - 190);
    ctx.clip();
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    const top = 108 - this.scroll;
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 42px ${FONTS.display}`;
    let y = drawWrapped(ctx, p.title, 36, top, w - 72, 50) + 18;
    const list = p.sections?.length ? p.sections : [['Overview', p.description || 'Case study coming soon.']];
    list.forEach(([label, text]) => {
      ctx.fillStyle = COLORS.lime;
      ctx.font = `700 27px ${FONTS.body}`;
      ctx.fillText(label, 36, y);
      ctx.fillStyle = '#e4e8ff';
      ctx.font = `500 25px ${FONTS.body}`;
      y = drawWrapped(ctx, String(text), 36, y + 40, w - 72, 35) + 26;
    });
    ctx.restore();
    this.max = Math.max(0, y - top - (h - 200));
    const buttons = [['up', 'Scroll up', w / 2 - 190], ['down', 'Scroll down', w / 2 + 10]].map(([id, label, x]) => {
      fillRR(ctx, x, h - 76, 180, 52, 26, pn.isHover(id) ? COLORS.lime : COLORS.navy);
      ctx.fillStyle = pn.isHover(id) ? COLORS.ink : '#ffffff';
      ctx.font = `700 24px ${FONTS.body}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x + 90, h - 49);
      return { id, x, y: h - 76, w: 180, h: 52 };
    });
    pn.regions = [close, ...buttons];
  }
}

export class VideoPanel extends SidePanel {
  constructor(o) {
    super({ ...o, position: HUD.videoPanel });
    this.video = null;
    this.screen = new THREE.Mesh(new THREE.PlaneGeometry(0.69, 0.39), new THREE.MeshBasicMaterial({ toneMapped: false }));
    this.screen.position.set(0, 0.025, 0.003);
    this.screen.visible = false;
    this.mesh.add(this.screen);
    this.poster = null;
  }
  setProject(p) {
    this.stop();
    this.poster = null;
    super.setProject(p);
    if (p.image) {
      loadImage(p.image).then((img) => {
        if (this.project !== p) return;
        this.poster = img;
        this.panel.redraw();
      }).catch(() => {});
    }
  }
  stop() {
    if (this.video) {
      this.video.pause();
      this.video.removeAttribute('src');
      this.video.load();
      this.screen.material.map?.dispose();
      this.screen.material.map = null;
      this.video = null;
    }
    this.screen.visible = false;
    sfx.duck(false);
  }
  show(on) {
    if (!on) this.video?.pause();
    super.show(on);
  }
  play() {
    const src = this.project?.video;
    if (!src) return;
    if (/youtu|vimeo|drive\.google/i.test(src)) {
      window.open(src, '_blank', 'noopener');
      return;
    }
    if (!this.video) {
      const v = document.createElement('video');
      v.crossOrigin = 'anonymous';
      v.playsInline = true;
      v.src = src;
      v.onplay = () => { sfx.duck(true); this.panel.redraw(); };
      v.onpause = () => { sfx.duck(false); this.panel.redraw(); };
      this.video = v;
      this.screen.material.map = new THREE.VideoTexture(v);
      this.screen.material.map.colorSpace = THREE.SRGBColorSpace;
      this.screen.material.needsUpdate = true;
      this.screen.visible = true;
    }
    if (this.video.paused) this.video.play().catch(() => {});
    else this.video.pause();
  }
  click(id) {
    if (id === 'play') this.play();
    else super.click(id);
  }
  draw(ctx, w, h, pn) {
    const p = this.project;
    if (!p) return;
    const close = drawWindow(ctx, w, h, { label: 'Video', accent: COLORS.sky, hoverClose: pn.isHover('close') });
    fillRR(ctx, 35, 90, w - 70, 390, 16, COLORS.ink);
    if (this.poster) drawImageCover(ctx, this.poster, 35, 90, w - 70, 390, 16);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    fillRR(ctx, w / 2 - 150, h - 100, 300, 64, 32, pn.isHover('play') ? '#ffffff' : COLORS.lime);
    ctx.fillStyle = COLORS.ink;
    ctx.font = `700 28px ${FONTS.body}`;
    const playing = this.video && !this.video.paused;
    ctx.fillText(!p.video ? 'No video yet' : playing ? 'Pause video' : 'Play video', w / 2, h - 67);
    pn.regions = [close, { id: 'play', x: w / 2 - 150, y: h - 100, w: 300, h: 64 }, { id: 'play', x: 35, y: 90, w: w - 70, h: 390 }];
  }
}