import * as THREE from 'three';
import { COLORS, FONTS, HUD } from './constants.js';
import { CanvasPanel } from './CanvasPanel.js';
import { sfx } from './sound.js';
import { fillRR, rr, star, drawWrapped, drawImageCover, loadImage, makeCanvasTexture, catColor } from './draw.js';

const WIN_W = 1.25; // metres
const WIN_H = 0.82;
const PX_W = 1280;
const PX_H = Math.round((PX_W * WIN_H) / WIN_W);
const S = WIN_W / PX_W; // metres per pixel

// content viewport (case study) and video rectangle, in canvas pixels
const VIEW = { x: 40, y: 164, w: 1130, h: 636 };
const VIDEO = { x: 178, y: 164, w: 924, h: 520 };
const easeOutBack = (t) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
const fmt = (s) => {
  if (!isFinite(s)) return '0:00';
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
};

// Draws the scrollable case-study content into a canvas of the right height.
function renderCase(ctx, W, p, imgs) {
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  let y = 8;
  // chips
  const chips = [p.categoryName || 'Project', p.type, p.created_at ? String(new Date(p.created_at).getFullYear()) : null].filter(Boolean);
  let cx = 0;
  chips.forEach((c, i) => {
    ctx.font = `700 26px ${FONTS.body}`;
    const w = ctx.measureText(c).width + 40;
    fillRR(ctx, cx, y, w, 48, 24, i === 0 ? catColor(c) : 'rgba(47,91,255,0.12)', COLORS.ink, 3);
    ctx.fillStyle = COLORS.ink;
    ctx.fillText(c, cx + 20, y + 10);
    cx += w + 14;
  });
  y += 72;
  ctx.fillStyle = COLORS.ink;
  ctx.font = `800 64px ${FONTS.display}`;
  y = drawWrapped(ctx, p.title || 'Untitled', 0, y, W, 72, 3) + 20;

  // hero image
  const hh = 340;
  fillRR(ctx, 0, y, W, hh, 26, 'rgba(198,241,53,0.3)');
  if (imgs.hero) drawImageCover(ctx, imgs.hero, 0, y, W, hh, 26);
  else star(ctx, W / 2, y + hh / 2, 60, 0.2, COLORS.lime, COLORS.ink);
  rr(ctx, 0, y, W, hh, 26);
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 4;
  ctx.stroke();
  y += hh + 40;

  const sections = [
    ['Overview', p.description],
    ['Objectives', p.objectives],
    ['Target audience', p.target_audience],
    ['My role', p.role_contribution],
  ].filter((s) => s[1]);
  if (!sections.length) {
    ctx.fillStyle = '#4A5578';
    ctx.font = `500 36px ${FONTS.body}`;
    y = drawWrapped(ctx, 'The full case study for this project is coming soon.', 0, y, W, 52) + 30;
  }
  sections.forEach(([label, text]) => {
    ctx.font = `700 26px ${FONTS.body}`;
    const lw = ctx.measureText(label).width + 36;
    fillRR(ctx, 0, y, lw, 46, 23, COLORS.blue);
    ctx.fillStyle = COLORS.white;
    ctx.fillText(label, 18, y + 9);
    y += 66;
    ctx.fillStyle = COLORS.ink;
    ctx.font = `500 36px ${FONTS.body}`;
    String(text)
      .split(/\n+/)
      .forEach((para) => {
        y = drawWrapped(ctx, para, 0, y, W, 52) + 12;
      });
    y += 22;
  });

  const gallery = (p.images || []).filter((im) => im.url && im.url !== p.thumbnailUrl).slice(0, 6);
  if (gallery.length) {
    ctx.font = `700 26px ${FONTS.body}`;
    fillRR(ctx, 0, y, 130, 46, 23, COLORS.lime, COLORS.ink, 3);
    ctx.fillStyle = COLORS.ink;
    ctx.fillText('Gallery', 20, y + 9);
    y += 70;
    const cw = (W - 40) / 3;
    gallery.forEach((im, i) => {
      const gx = (i % 3) * (cw + 20);
      const gy = y + Math.floor(i / 3) * 250;
      fillRR(ctx, gx, gy, cw, 230, 18, 'rgba(47,91,255,0.1)');
      const img = imgs.gallery && imgs.gallery[im.url];
      if (img) drawImageCover(ctx, img, gx, gy, cw, 230, 18);
    });
    y += Math.ceil(gallery.length / 3) * 250 + 20;
  }
  return y + 30;
}

export class InfoWindow {
  constructor({ interaction, getIsXR }) {
    this.interaction = interaction;
    this.getIsXR = getIsXR || (() => false);
    this.project = null;
    this.tab = 'case';
    this.scroll = 0;
    this.content = null;
    this.contentH = 0;
    this.imgs = {};
    this.openT = 0;
    this.openTarget = 0;
    this.video = null;
    this.videoErr = false;
    this.videoStarted = false;
    this._redrawClock = 0;

    this.group = new THREE.Group();
    this.group.position.set(...HUD.window);
    this.group.visible = false;
    this.group.scale.setScalar(0.001);

    this.panel = new CanvasPanel({ width: WIN_W, height: WIN_H, px: PX_W, draw: (ctx, w, h, pn) => this._draw(ctx, w, h, pn), onRegion: (id, r, x) => this._onRegion(id, r, x) });
    this.panel.mesh.userData.ui.onScroll = (dy) => this.scrollBy(dy);
    this.group.add(this.panel.mesh);
    interaction.register(this.panel.mesh);

    // video surface sits just in front of the window picture
    this.posterCanvas = document.createElement('canvas');
    this.posterCanvas.width = VIDEO.w;
    this.posterCanvas.height = VIDEO.h;
    this.posterTex = makeCanvasTexture(this.posterCanvas);
    this.videoMesh = new THREE.Mesh(new THREE.PlaneGeometry(VIDEO.w * S, VIDEO.h * S), new THREE.MeshBasicMaterial({ map: this.posterTex, toneMapped: false }));
    this.videoMesh.position.set((VIDEO.x + VIDEO.w / 2 - PX_W / 2) * S, (PX_H / 2 - (VIDEO.y + VIDEO.h / 2)) * S, 0.003);
    this.videoMesh.visible = false;
    this.group.add(this.videoMesh);

    // dashed lines from the window down to the book (set by setAnchor)
    this.lines = new THREE.Group();
    this.lineMat = new THREE.LineDashedMaterial({ color: COLORS.blue, dashSize: 0.025, gapSize: 0.02, transparent: true, opacity: 0 });
    this.lineA = new THREE.Line(new THREE.BufferGeometry(), this.lineMat);
    this.lineB = new THREE.Line(new THREE.BufferGeometry(), this.lineMat);
    this.lines.add(this.lineA, this.lineB);
    this.lines.visible = false;
  }

  setAnchor(object3d, W, H) {
    this.anchor = { obj: object3d, W, H };
  }

  _updateLines() {
    if (!this.anchor) return;
    const { obj, H } = this.anchor;
    obj.updateWorldMatrix(true, true);
    this.group.updateWorldMatrix(true, false);
    const mk = (a, b, line) => {
      line.geometry.setFromPoints([a, b]);
      line.computeLineDistances();
    };
    const bl = this.group.localToWorld(new THREE.Vector3(-WIN_W * 0.3, -WIN_H / 2, 0));
    const br = this.group.localToWorld(new THREE.Vector3(WIN_W * 0.3, -WIN_H / 2, 0));
    const tl = obj.localToWorld(new THREE.Vector3(-0.2, H / 2, 0.02));
    const tr = obj.localToWorld(new THREE.Vector3(0.2, H / 2, 0.02));
    mk(bl, tl, this.lineA);
    mk(br, tr, this.lineB);
  }

  // ---------- open / close ----------
  open(project) {
    this._stopVideo();
    this.project = project;
    this.tab = 'case';
    this.scroll = 0;
    this.imgs = {};
    this.videoErr = false;
    this.videoStarted = false;
    this._disposeVideo();
    this._buildContent();
    this._loadImages();
    this._drawPoster();
    this.group.visible = true;
    this.lines.visible = true;
    this.openTarget = 1;
    this._updateLines();
    sfx.chime();
    this.panel.redraw();
  }

  close() {
    if (this.openTarget === 0) return;
    this._stopVideo();
    this.openTarget = 0;
    sfx.close();
  }

  get isOpen() {
    return this.openTarget === 1;
  }

  setTab(tab) {
    if (this.tab === tab) return;
    this.tab = tab;
    if (tab === 'video') this._ensureVideo();
    else this._stopVideo();
    this.videoMesh.visible = tab === 'video' && this._videoKind() === 'file' && !this.videoErr;
    this.panel.redraw();
  }

  // ---------- content ----------
  _buildContent() {
    const W = VIEW.w;
    const tmp = document.createElement('canvas');
    tmp.width = W;
    tmp.height = 3600;
    const h = renderCase(tmp.getContext('2d'), W, this.project, this.imgs);
    const out = document.createElement('canvas');
    out.width = W;
    out.height = Math.max(10, Math.min(h, 3600));
    out.getContext('2d').drawImage(tmp, 0, 0);
    tmp.width = 0;
    this.content = out;
    this.contentH = out.height;
    this.scroll = Math.min(this.scroll, Math.max(0, this.contentH - VIEW.h));
  }

  _loadImages() {
    const p = this.project;
    const jobs = [];
    if (p.thumbnailUrl) jobs.push(loadImage(p.thumbnailUrl).then((img) => (this.imgs.hero = img)));
    this.imgs.gallery = {};
    (p.images || []).slice(0, 7).forEach((im) => {
      if (im.url && im.url !== p.thumbnailUrl) jobs.push(loadImage(im.url).then((img) => (this.imgs.gallery[im.url] = img)));
    });
    jobs.forEach((j) =>
      j
        .then(() => {
          if (this.project !== p) return;
          this._buildContent();
          this._drawPoster();
          this.panel.redraw();
        })
        .catch(() => {})
    );
  }

  _drawPoster() {
    const c = this.posterCanvas.getContext('2d');
    c.fillStyle = COLORS.ink;
    c.fillRect(0, 0, VIDEO.w, VIDEO.h);
    if (this.imgs.hero) {
      drawImageCover(c, this.imgs.hero, 0, 0, VIDEO.w, VIDEO.h);
      c.fillStyle = 'rgba(14,20,38,0.45)';
      c.fillRect(0, 0, VIDEO.w, VIDEO.h);
    }
    c.beginPath();
    c.arc(VIDEO.w / 2, VIDEO.h / 2, 70, 0, Math.PI * 2);
    c.fillStyle = COLORS.lime;
    c.fill();
    c.beginPath();
    c.moveTo(VIDEO.w / 2 - 20, VIDEO.h / 2 - 34);
    c.lineTo(VIDEO.w / 2 + 38, VIDEO.h / 2);
    c.lineTo(VIDEO.w / 2 - 20, VIDEO.h / 2 + 34);
    c.closePath();
    c.fillStyle = COLORS.ink;
    c.fill();
    this.posterTex.needsUpdate = true;
  }

  scrollBy(dy) {
    if (this.tab !== 'case') return;
    const max = Math.max(0, this.contentH - VIEW.h);
    const next = Math.min(max, Math.max(0, this.scroll + dy));
    if (next !== this.scroll) {
      this.scroll = next;
      this.panel.redraw();
    }
  }

  // ---------- video ----------
  _videoKind() {
    const u = this.project && this.project.video_url;
    if (!u) return 'none';
    return /youtu\.?be|vimeo/i.test(u) ? 'embed' : 'file';
  }

  _ensureVideo() {
    if (this._videoKind() !== 'file' || this.video) return;
    const v = document.createElement('video');
    v.crossOrigin = 'anonymous';
    v.playsInline = true;
    v.preload = 'metadata';
    v.src = this.project.video_url;
    ['play', 'pause', 'ended', 'loadedmetadata', 'volumechange'].forEach((ev) => v.addEventListener(ev, () => this.panel.redraw()));
    v.addEventListener('error', () => {
      this.videoErr = true;
      this.videoMesh.visible = false;
      this.panel.redraw();
    });
    this.video = v;
    this.videoTex = new THREE.VideoTexture(v);
    this.videoTex.colorSpace = THREE.SRGBColorSpace;
  }

  _togglePlay() {
    const v = this.video;
    if (!v) return;
    if (v.paused) {
      if (!this.videoStarted) {
        this.videoStarted = true;
        this.videoMesh.material.map = this.videoTex;
        this.videoMesh.material.needsUpdate = true;
      }
      v.play().catch(() => {
        v.muted = true;
        v.play().catch(() => {});
      });
    } else v.pause();
  }

  _stopVideo() {
    if (this.video && !this.video.paused) this.video.pause();
  }

  pauseForAbsence() {
    this._stopVideo();
  }

  _disposeVideo() {
    if (this.video) {
      this.video.pause();
      this.video.removeAttribute('src');
      this.video.load();
      this.video = null;
    }
    if (this.videoTex) {
      this.videoTex.dispose();
      this.videoTex = null;
    }
    this.videoMesh.material.map = this.posterTex;
    this.videoMesh.material.needsUpdate = true;
    this.videoMesh.visible = false;
  }

  // ---------- clicks ----------
  _onRegion(id, r, x) {
    if (id === 'close') return this.close();
    if (id === 'tab-case') return this.setTab('case');
    if (id === 'tab-video') return this.setTab('video');
    if (id === 'up') return this.scrollBy(-220);
    if (id === 'down') return this.scrollBy(220);
    if (id === 'play') return this._togglePlay();
    if (id === 'mute' && this.video) {
      this.video.muted = !this.video.muted;
      return this.panel.redraw();
    }
    if (id === 'seek' && this.video && this.video.duration) {
      this.video.currentTime = Math.min(1, Math.max(0, (x - r.x) / r.w)) * this.video.duration;
      return this.panel.redraw();
    }
    if (id === 'poster') return this._togglePlay();
    if (id === 'addr' && !this.getIsXR() && this.project && this.project.deployment) window.open(this.project.deployment, '_blank', 'noopener');
    return null;
  }

  // ---------- drawing ----------
  _draw(ctx, w, h, pn) {
    const regions = [];
    const hov = (id) => pn.isHover(id);
    // window frame
    fillRR(ctx, 4, 4, w - 8, h - 8, 40, COLORS.blue);
    ctx.save();
    rr(ctx, 4, 4, w - 8, h - 8, 40);
    ctx.clip();
    ctx.fillStyle = COLORS.deepBlue;
    ctx.fillRect(0, 0, w, 84);
    ctx.restore();
    rr(ctx, 4, 4, w - 8, h - 8, 40);
    ctx.strokeStyle = COLORS.lime;
    ctx.lineWidth = 8;
    ctx.stroke();

    // traffic dots
    ctx.fillStyle = COLORS.lime;
    ctx.beginPath();
    ctx.arc(52, 44, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.white;
    ctx.beginPath();
    ctx.arc(86, 44, 11, 0, Math.PI * 2);
    ctx.fill();

    // browser-style tabs
    const tabs = [
      ['case', 'Case study', 134],
      ['video', 'Video', 424],
    ];
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    tabs.forEach(([id, label, x]) => {
      const active = this.tab === id;
      const isH = hov(`tab-${id}`);
      const tw = 270;
      ctx.beginPath();
      rr(ctx, x, 20, tw, 66, 20);
      ctx.fillStyle = active ? COLORS.lime : isH ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.12)';
      ctx.fill();
      if (active) ctx.fillRect(x, 60, tw, 26);
      ctx.fillStyle = active ? COLORS.ink : COLORS.white;
      ctx.font = `${active ? 800 : 600} 32px ${FONTS.body}`;
      ctx.fillText(label, x + tw / 2, 54);
      regions.push({ id: `tab-${id}`, x, y: 20, w: tw, h: 66 });
    });

    // close
    ctx.beginPath();
    ctx.arc(w - 60, 44, 26, 0, Math.PI * 2);
    ctx.fillStyle = hov('close') ? COLORS.white : 'rgba(255,255,255,0.18)';
    ctx.fill();
    ctx.strokeStyle = hov('close') ? COLORS.ink : COLORS.white;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w - 70, 34);
    ctx.lineTo(w - 50, 54);
    ctx.moveTo(w - 50, 34);
    ctx.lineTo(w - 70, 54);
    ctx.stroke();
    regions.push({ id: 'close', x: w - 90, y: 14, w: 60, h: 60 });

    // address pill
    const p = this.project || {};
    fillRR(ctx, 32, 98, w - 64, 44, 22, 'rgba(0,0,0,0.25)');
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.lime;
    ctx.font = `600 26px ${FONTS.body}`;
    const addr = p.deployment ? p.deployment.replace(/^https?:\/\//, '') : `samia.portfolio/${p.slug || ''}`;
    ctx.fillText(addr, 60, 121);
    if (p.deployment && !this.getIsXR()) regions.push({ id: 'addr', x: 32, y: 98, w: w - 64, h: 44 });

    // content card
    fillRR(ctx, 24, 154, w - 48, h - 154 - 24, 26, COLORS.paper);

    if (this.tab === 'case') this._drawCase(ctx, w, h, regions, hov);
    else this._drawVideoTab(ctx, w, h, regions, hov);

    pn.regions = regions;
  }

  _drawCase(ctx, w, h, regions, hov) {
    if (this.content) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
      ctx.clip();
      ctx.drawImage(this.content, 0, this.scroll, VIEW.w, VIEW.h, VIEW.x, VIEW.y, VIEW.w, VIEW.h);
      ctx.restore();
    }
    const max = Math.max(0, this.contentH - VIEW.h);
    const bx = 1190;
    [
      ['up', 172, 'M-12 6 L0 -8 L12 6'],
      ['down', 740, 'M-12 -6 L0 8 L12 -6'],
    ].forEach(([id, by, path]) => {
      const dis = (id === 'up' && this.scroll <= 0) || (id === 'down' && this.scroll >= max);
      ctx.globalAlpha = dis ? 0.3 : 1;
      fillRR(ctx, bx, by, 56, 56, 16, hov(id) ? COLORS.lime : COLORS.blue);
      ctx.save();
      ctx.translate(bx + 28, by + 28);
      ctx.strokeStyle = hov(id) ? COLORS.ink : COLORS.white;
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke(new Path2D(path));
      ctx.restore();
      ctx.globalAlpha = 1;
      if (!dis) regions.push({ id, x: bx, y: by, w: 56, h: 56 });
    });
    // scrollbar
    const ty = 240;
    const th = 484;
    fillRR(ctx, bx + 20, ty, 16, th, 8, 'rgba(47,91,255,0.18)');
    if (max > 0) {
      const barH = Math.max(50, th * (VIEW.h / this.contentH));
      const barY = ty + (th - barH) * (this.scroll / max);
      fillRR(ctx, bx + 20, barY, 16, barH, 8, COLORS.blue);
    }
  }

  _drawVideoTab(ctx, w, h, regions, hov) {
    const kind = this._videoKind();
    const v = this.video;
    ctx.fillStyle = COLORS.ink;
    rr(ctx, VIDEO.x, VIDEO.y, VIDEO.w, VIDEO.h, 20);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (kind === 'none' || kind === 'embed' || this.videoErr) {
      star(ctx, w / 2, 330, 54, 0.2, COLORS.lime, COLORS.paper);
      ctx.fillStyle = COLORS.cream;
      ctx.font = `800 44px ${FONTS.display}`;
      let msg = 'No video for this project yet';
      let sub = 'Check the case study tab for the full story.';
      if (kind === 'embed') {
        msg = 'This video is hosted online';
        sub = this.getIsXR() ? 'Upload an .mp4 to play it inside VR.' : 'Click the address bar above to open it.';
      }
      if (this.videoErr) {
        msg = 'The video could not load';
        sub = 'Check the file link and try again.';
      }
      ctx.fillText(msg, w / 2, 430);
      ctx.fillStyle = '#A9B8FF';
      ctx.font = `500 30px ${FONTS.body}`;
      ctx.fillText(sub, w / 2, 490);
      if (kind === 'embed' && !this.getIsXR() && this.project.video_url) {
        ctx.fillStyle = COLORS.lime;
        ctx.fillText(this.project.video_url.replace(/^https?:\/\//, ''), w / 2, 540);
      }
      return;
    }
    // controls strip
    const playing = v && !v.paused;
    ctx.beginPath();
    ctx.arc(84, 748, 38, 0, Math.PI * 2);
    ctx.fillStyle = hov('play') ? COLORS.white : COLORS.lime;
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = COLORS.ink;
    ctx.stroke();
    ctx.fillStyle = COLORS.ink;
    if (playing) {
      ctx.fillRect(70, 730, 11, 36);
      ctx.fillRect(90, 730, 11, 36);
    } else {
      ctx.beginPath();
      ctx.moveTo(74, 728);
      ctx.lineTo(102, 748);
      ctx.lineTo(74, 768);
      ctx.closePath();
      ctx.fill();
    }
    regions.push({ id: 'play', x: 40, y: 706, w: 88, h: 84 });
    regions.push({ id: 'poster', x: VIDEO.x, y: VIDEO.y, w: VIDEO.w, h: VIDEO.h });

    const cur = v ? v.currentTime : 0;
    const dur = v && v.duration ? v.duration : 0;
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.ink;
    ctx.font = `600 28px ${FONTS.body}`;
    ctx.fillText(`${fmt(cur)} / ${fmt(dur)}`, 150, 748);
    fillRR(ctx, 330, 740, 550, 18, 9, 'rgba(16,24,43,0.15)');
    if (dur) fillRR(ctx, 330, 740, Math.max(18, 550 * (cur / dur)), 18, 9, COLORS.blue);
    regions.push({ id: 'seek', x: 330, y: 716, w: 550, h: 64 });
    const muted = v ? v.muted : false;
    fillRR(ctx, 930, 718, 230, 60, 30, hov('mute') ? COLORS.lime : COLORS.cream, COLORS.ink, 4);
    ctx.fillStyle = COLORS.ink;
    ctx.textAlign = 'center';
    ctx.fillText(muted ? 'Sound off' : 'Sound on', 1045, 749);
    regions.push({ id: 'mute', x: 930, y: 718, w: 230, h: 60 });
  }

  // ---------- loop ----------
  update(dt) {
    if (this.openT !== this.openTarget) {
      const dir = this.openTarget > this.openT ? 1 : -1;
      this.openT = Math.min(1, Math.max(0, this.openT + (dir * dt) / 0.45));
      if (this.openT === this.openTarget) {
        // finished
      }
    }
    const s = this.openTarget ? easeOutBack(this.openT) : this.openT * this.openT;
    this.group.scale.setScalar(Math.max(0.001, s));
    if (this.openT <= 0 && this.openTarget === 0 && this.group.visible) {
      this.group.visible = false;
      this.lines.visible = false;
    }
    this.lineMat.opacity = Math.min(0.8, this.openT);
    this.videoMesh.visible = this.group.visible && this.tab === 'video' && this._videoKind() === 'file' && !this.videoErr;

    if (this.video && !this.video.paused) {
      this._redrawClock += dt;
      if (this._redrawClock > 0.25) {
        this._redrawClock = 0;
        this.panel.redraw();
      }
    }
  }
}