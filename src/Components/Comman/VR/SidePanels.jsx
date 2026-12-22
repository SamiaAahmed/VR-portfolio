import * as THREE from 'three';
import { COLORS, FONTS, HUD } from './constants';
import { CanvasPanel } from './CanvasPanel';
import { drawWrapped, drawImageCover, loadImage, fillRR } from './draw';
import { sfx } from './sound';

const W = 760;
const H = 700;

function frame(ctx, title, icon, hoverClose) {
  fillRR(ctx, 8, 40, W - 50, H - 48, 34, 'rgba(14,16,52,0.93)', 'rgba(190,195,255,0.6)', 5);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 64px ${FONTS.body}`;
  ctx.fillText(title, 48, 110);
  const x = 48 + ctx.measureText(title).width + 50;
  fillRR(ctx, x - 28, 84, 56, 56, 28, '#ffffff');
  fillRR(ctx, W - 92, 40, 80, 80, 40, hoverClose ? '#ffffff' : COLORS.lime);
  ctx.fillStyle = COLORS.ink;
  ctx.textAlign = 'center';
  ctx.font = `800 44px ${FONTS.body}`;
  ctx.fillText(icon, x + 2, 113);
  ctx.fillText('✕', W - 52, 82);
  return { id: 'close', x: W - 96, y: 36, w: 90, h: 90 };
}

class SidePanel {
  constructor({ interaction, position, turn, onClose }) {
    this.project = null;
    this.open = false;
    this.k = 0;
    this.onClose = onClose;
    this.panel = new CanvasPanel({
      width: 0.86,
      height: (0.86 * H) / W,
      px: W,
      draw: (ctx, w, h, pn) => this.draw(ctx, pn),
      onRegion: (id) => this.click(id),
    });
    this.mesh = this.panel.mesh;
    this.mesh.position.set(...position);
    this.mesh.rotation.y = turn;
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
    super({ ...o, position: HUD.casePanel, turn: 0.2 });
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
    if (id === 'up') this.move(-220);
    else if (id === 'down') this.move(220);
    else super.click(id);
  }
  draw(ctx, pn) {
    const p = this.project;
    if (!p) return;
    const close = frame(ctx, 'Case Study', '→', pn.isHover('close'));
    ctx.save();
    ctx.beginPath();
    ctx.rect(40, 170, 640, 420);
    ctx.clip();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const top = 174 - this.scroll;
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 40px ${FONTS.body}`;
    let y = drawWrapped(ctx, p.title, 48, top, 620, 48) + 20;
    const list = p.sections?.length ? p.sections : [['Overview', p.description || 'Case study coming soon.']];
    list.forEach(([label, text]) => {
      ctx.fillStyle = COLORS.lime;
      ctx.font = `700 28px ${FONTS.body}`;
      ctx.fillText(label, 48, y);
      ctx.fillStyle = '#e4e8ff';
      ctx.font = `500 27px ${FONTS.body}`;
      y = drawWrapped(ctx, String(text), 48, y + 42, 620, 38) + 28;
    });
    ctx.restore();
    this.max = Math.max(0, y - top - 420);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const buttons = [['up', '▲', 250], ['down', '▼', 390]].map(([id, label, x]) => {
      fillRR(ctx, x, 608, 110, 60, 30, pn.isHover(id) ? COLORS.lime : '#2b3bcf');
      ctx.fillStyle = pn.isHover(id) ? COLORS.ink : '#ffffff';
      ctx.font = `700 28px ${FONTS.body}`;
      ctx.fillText(label, x + 55, 640);
      return { id, x, y: 608, w: 110, h: 60 };
    });
    pn.regions = [close, ...buttons];
  }
}

export class VideoPanel extends SidePanel {
  constructor(o) {
    super({ ...o, position: HUD.videoPanel, turn: -0.2 });
    this.video = null;
    this.poster = null;
    this.clock = 0;
    const s = 0.86 / W;
    this.screen = new THREE.Mesh(new THREE.PlaneGeometry(640 * s, 390 * s), new THREE.MeshBasicMaterial({ toneMapped: false }));
    this.screen.position.set((367 - W / 2) * s, (H / 2 - 370) * s, 0.003);
    this.screen.visible = false;
    this.screen.raycast = () => {};
    this.mesh.add(this.screen);
  }
  setProject(p) {
    this.stop();
    this.poster = null;
    super.setProject(p);
    if (!p.image) return;
    loadImage(p.image).then((img) => {
      if (this.project !== p) return;
      this.poster = img;
      this.panel.redraw();
    }).catch(() => {});
  }
  stop() {
    if (this.video) {
      this.video.pause();
      this.video.removeAttribute('src');
      this.video.load();
      this.screen.material.map?.dispose();
      this.video = null;
    }
    this.screen.visible = false;
    sfx.duck(false);
  }
  show(on) {
    if (!on) this.video?.pause();
    super.show(on);
  }
  click(id) {
    if (id !== 'play') return super.click(id);
    const src = this.project?.video;
    if (!src) return;
    if (/youtu|vimeo|drive\.google/i.test(src)) return void window.open(src, '_blank', 'noopener');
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
  update(dt) {
    super.update(dt);
    this.clock += dt;
    if (this.video && !this.video.paused && this.clock > 0.25) {
      this.clock = 0;
      this.panel.redraw();
    }
  }
  draw(ctx, pn) {
    const p = this.project;
    if (!p) return;
    const close = frame(ctx, 'Video', '▶', pn.isHover('close'));
    fillRR(ctx, 47, 175, 640, 390, 18, '#05061c');
    if (this.poster) drawImageCover(ctx, this.poster, 47, 175, 640, 390, 18);
    const playing = this.video && !this.video.paused;
    fillRR(ctx, 307, 310, 120, 120, 60, pn.isHover('play') ? '#ffffff' : 'rgba(255,255,255,0.75)');
    ctx.fillStyle = '#7ab800';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 52px ${FONTS.body}`;
    ctx.fillText(playing ? '❚❚' : '▶', 372, 372);
    const t = this.video?.currentTime || 0;
    const ratio = this.video?.duration ? t / this.video.duration : 0;
    fillRR(ctx, 110, 616, 460, 10, 5, 'rgba(255,255,255,0.3)');
    fillRR(ctx, 110, 616, Math.max(12, 460 * ratio), 10, 5, COLORS.lime);
    ctx.fillStyle = COLORS.lime;
    ctx.font = `700 34px ${FONTS.body}`;
    ctx.fillText(playing ? '❚❚' : '▶', 70, 622);
    ctx.fillStyle = '#ffffff';
    ctx.font = `500 26px ${FONTS.body}`;
    ctx.fillText(p.video ? `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}` : 'No video', 634, 622);
    pn.regions = [close, { id: 'play', x: 47, y: 175, w: 640, h: 480 }];
  }
}