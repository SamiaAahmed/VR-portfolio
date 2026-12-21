import * as THREE from 'three';
import { COLORS, FONTS } from './constants.js';

// ---------- small helpers ----------
export function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rr(ctx, x, y, w, h, r) {
  const R = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + R, y);
  ctx.arcTo(x + w, y, x + w, y + h, R);
  ctx.arcTo(x + w, y + h, x, y + h, R);
  ctx.arcTo(x, y + h, x, y, R);
  ctx.arcTo(x, y, x + w, y, R);
  ctx.closePath();
}

export function fillRR(ctx, x, y, w, h, r, fill, stroke, lw = 4) {
  rr(ctx, x, y, w, h, r);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

export function wrapLines(ctx, text, maxW) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

// Draws wrapped text (textBaseline should be 'top'). Returns the y under the last line.
export function drawWrapped(ctx, text, x, y, maxW, lh, maxLines = 99) {
  let lines = wrapLines(ctx, text, maxW);
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    let last = lines[maxLines - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxW) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last}…`;
  }
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lh));
  return y + lines.length * lh;
}

export function star(ctx, cx, cy, r, rot = 0, fill = COLORS.lime, stroke = null) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 ? r * 0.45 : r;
    ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = Math.max(2, r * 0.1);
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  ctx.restore();
}

export function sparkle(ctx, cx, cy, r, fill = COLORS.cream) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx, cy, cx + r, cy);
  ctx.quadraticCurveTo(cx, cy, cx, cy + r);
  ctx.quadraticCurveTo(cx, cy, cx - r, cy);
  ctx.quadraticCurveTo(cx, cy, cx, cy - r);
  ctx.fillStyle = fill;
  ctx.fill();
}

export function tape(ctx, x, y, w, h, rot = 0, color = 'rgba(198,241,53,0.88)') {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = color;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = 'rgba(16,24,43,0.18)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.restore();
}

export function squiggle(ctx, x, y, w, amp, waves, color, lw = 8) {
  ctx.beginPath();
  for (let i = 0; i <= 60; i++) {
    const t = i / 60;
    const px = x + t * w;
    const py = y + Math.sin(t * waves * Math.PI * 2) * amp;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.stroke();
}

// ---------- images + textures ----------
const imgCache = new Map();
export function loadImage(url) {
  if (!url) return Promise.reject(new Error('no url'));
  if (imgCache.has(url)) return imgCache.get(url);
  const p = new Promise((res, rej) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => res(img);
    img.onerror = () => rej(new Error(`image failed: ${url}`));
    img.src = url;
  });
  imgCache.set(url, p);
  p.catch(() => imgCache.delete(url));
  return p;
}

export function drawImageCover(ctx, img, x, y, w, h, r = 0) {
  ctx.save();
  rr(ctx, x, y, w, h, r);
  ctx.clip();
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const s = Math.max(w / iw, h / ih);
  const sw = w / s;
  const sh = h / s;
  ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
  ctx.restore();
}

export function makeCanvasTexture(canvas, aniso = 4) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

// ---------- paper ----------
export function paperBg(ctx, w, h, { grid = true, step = 32, alpha = 0.07 } = {}) {
  ctx.fillStyle = COLORS.paper;
  ctx.fillRect(0, 0, w, h);
  if (grid) {
    ctx.strokeStyle = `rgba(47,91,255,${alpha})`;
    ctx.lineWidth = 2;
    for (let x = step; x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = step; y < h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  }
  const g = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h * 0.78);
  g.addColorStop(0, 'rgba(120,100,60,0)');
  g.addColorStop(1, 'rgba(120,100,60,0.10)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function spineShade(ctx, w, h, spine) {
  const sw = w * 0.1;
  const g = spine === 'left' ? ctx.createLinearGradient(0, 0, sw, 0) : ctx.createLinearGradient(w, 0, w - sw, 0);
  g.addColorStop(0, 'rgba(16,24,43,0.28)');
  g.addColorStop(1, 'rgba(16,24,43,0)');
  ctx.fillStyle = g;
  if (spine === 'left') ctx.fillRect(0, 0, sw, h);
  else ctx.fillRect(w - sw, 0, sw, h);
}

// side: 'front' = right-hand page (spine on the left), 'back' = left-hand page (spine on the right)
export function drawDecorPage(ctx, w, h, kind, seed = 1, side = 'front') {
  const rnd = mulberry32(seed * 977 + kind.length);
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  if (kind === 'endpaper') {
    ctx.fillStyle = COLORS.deepBlue;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) sparkle(ctx, rnd() * w, rnd() * h, 5 + rnd() * 9, 'rgba(245,240,227,0.4)');
    ctx.save();
    ctx.setLineDash([16, 12]);
    ctx.strokeStyle = COLORS.lime;
    ctx.lineWidth = 4;
    rr(ctx, 28, 28, w - 56, h - 56, 18);
    ctx.stroke();
    ctx.restore();
    spineShade(ctx, w, h, side === 'front' ? 'left' : 'right');
    return;
  }

  paperBg(ctx, w, h, { grid: kind !== 'lines', step: kind === 'grid' ? 40 : 32, alpha: kind === 'grid' ? 0.16 : 0.07 });

  if (kind === 'grid') {
    tape(ctx, w * 0.3, 40, 150, 38, -0.08);
    ctx.save();
    ctx.translate(w * 0.58, h * 0.3);
    ctx.rotate(0.07);
    ctx.fillStyle = COLORS.lime;
    ctx.fillRect(-110, -100, 220, 200);
    ctx.fillStyle = COLORS.ink;
    [-40, 0, 40].forEach((y, i) => ctx.fillRect(-80, y, 160 - i * 40, 8));
    ctx.restore();
    star(ctx, w * 0.26, h * 0.72, 62, 0.3, COLORS.lime, COLORS.ink);
    squiggle(ctx, w * 0.45, h * 0.8, w * 0.4, 14, 3, COLORS.blue, 8);
  } else if (kind === 'lines') {
    ctx.strokeStyle = 'rgba(47,91,255,0.26)';
    ctx.lineWidth = 2;
    for (let y = 150; y < h - 40; y += 50) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,111,168,0.6)';
    ctx.beginPath();
    ctx.moveTo(96, 0);
    ctx.lineTo(96, h);
    ctx.stroke();
    ctx.fillStyle = 'rgba(198,241,53,0.7)';
    ctx.fillRect(150, 70, 300, 34);
    squiggle(ctx, 150, 130, 260, 10, 4, COLORS.salmon, 7);
    star(ctx, w * 0.72, h * 0.72, 56, -0.2, COLORS.sky, COLORS.ink);
    tape(ctx, w * 0.8, 50, 130, 36, 0.12, 'rgba(240,149,122,0.85)');
  } else if (kind === 'doodle') {
    tape(ctx, w * 0.7, 44, 150, 38, 0.1, 'rgba(127,163,255,0.85)');
    ctx.strokeStyle = COLORS.blue;
    ctx.lineWidth = 7;
    ctx.beginPath();
    for (let i = 0; i < 260; i++) {
      const a = i * 0.12;
      const r = 4 + i * 0.5;
      const px = w * 0.34 + Math.cos(a) * r;
      const py = h * 0.34 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = [COLORS.lime, COLORS.salmon, COLORS.sky][i % 3];
      ctx.beginPath();
      ctx.arc(w * 0.55 + rnd() * w * 0.35, h * 0.58 + rnd() * h * 0.3, 14 + rnd() * 20, 0, Math.PI * 2);
      ctx.fill();
    }
    star(ctx, w * 0.75, h * 0.28, 48, 0.2, COLORS.lime, COLORS.ink);
  } else if (kind === 'stickers') {
    ctx.save();
    ctx.setLineDash([18, 12]);
    ctx.strokeStyle = COLORS.blue;
    ctx.lineWidth = 5;
    rr(ctx, 60, 90, w - 120, h * 0.45, 20);
    ctx.stroke();
    ctx.restore();
    star(ctx, w * 0.3, h * 0.3, 70, -0.2, COLORS.lime, COLORS.ink);
    star(ctx, w * 0.62, h * 0.38, 46, 0.4, COLORS.salmon, COLORS.ink);
    star(ctx, w * 0.5, h * 0.7, 56, 0.1, COLORS.sky, COLORS.ink);
    for (let i = 0; i < 14; i++) sparkle(ctx, rnd() * w, rnd() * h, 8 + rnd() * 10, 'rgba(47,91,255,0.5)');
    tape(ctx, w * 0.5, 80, 160, 40, 0.04);
  } else if (kind === 'end') {
    star(ctx, w * 0.5, h * 0.3, 110, 0.15, COLORS.lime, COLORS.ink);
    ctx.fillStyle = COLORS.ink;
    ctx.textAlign = 'center';
    ctx.font = `800 52px ${FONTS.display}`;
    ctx.fillText('That’s the journal', w / 2, h * 0.52);
    ctx.font = `500 28px ${FONTS.body}`;
    ctx.fillStyle = '#4A5578';
    ctx.fillText('Thanks for visiting, Samia', w / 2, h * 0.52 + 70);
    squiggle(ctx, w * 0.3, h * 0.82, w * 0.4, 12, 3, COLORS.blue, 7);
  } else if (kind === 'empty') {
    star(ctx, w * 0.5, h * 0.36, 80, 0.1, COLORS.sky, COLORS.ink);
    ctx.fillStyle = COLORS.ink;
    ctx.textAlign = 'center';
    ctx.font = `800 44px ${FONTS.display}`;
    ctx.fillText('No projects here yet', w / 2, h * 0.55);
    ctx.font = `500 26px ${FONTS.body}`;
    ctx.fillStyle = '#4A5578';
    ctx.fillText('Pick another tab on the right', w / 2, h * 0.55 + 66);
  } else {
    // blank
    ctx.strokeStyle = 'rgba(47,91,255,0.18)';
    ctx.lineWidth = 2;
    for (let y = 150; y < h - 40; y += 50) {
      ctx.beginPath();
      ctx.moveTo(60, y);
      ctx.lineTo(w - 60, y);
      ctx.stroke();
    }
    sparkle(ctx, w * 0.8, h * 0.85, 22, COLORS.blue);
  }
  spineShade(ctx, w, h, side === 'front' ? 'left' : 'right');
}

// ---------- cover ----------
export function drawCoverFromImage(ctx, w, h, img, crop) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  ctx.drawImage(img, crop.x0 * iw, crop.y0 * ih, (crop.x1 - crop.x0) * iw, (crop.y1 - crop.y0) * ih, 0, 0, w, h);
}

// Used until your cover image loads (or if it is missing).
export function drawCoverFallback(ctx, w, h) {
  ctx.fillStyle = '#2B48C9';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(0, h * (0.1 + i * 0.16));
    ctx.quadraticCurveTo(w * 0.5, h * (0.05 + i * 0.16), w, h * (0.14 + i * 0.16));
    ctx.stroke();
  }
  ctx.fillStyle = '#F3D23E';
  ctx.beginPath();
  const top = h * 0.34;
  const bot = h * 0.76;
  ctx.moveTo(w * 0.04, top);
  for (let x = 0.04; x <= 0.96; x += 0.04) ctx.lineTo(w * x, top + (Math.sin(x * 40) * 0.01 + 0.004) * h);
  ctx.lineTo(w * 0.96, bot);
  for (let x = 0.96; x >= 0.04; x -= 0.04) ctx.lineTo(w * x, bot + Math.sin(x * 33) * 0.01 * h);
  ctx.closePath();
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${w * 0.15}px ${FONTS.display}`;
  ctx.fillStyle = '#E0668F';
  ctx.fillText('PORTFOLIO', w / 2 + 4, h * 0.47 + 4);
  ctx.fillStyle = '#2B48C9';
  ctx.fillText('PORTFOLIO', w / 2, h * 0.47);
  ctx.font = `800 ${w * 0.1}px ${FONTS.display}`;
  ctx.fillStyle = '#C94B7E';
  ctx.fillText('SAMIA', w / 2, h * 0.58);
  fillRR(ctx, w * 0.38, h * 0.65, w * 0.24, h * 0.05, h * 0.025, '#2B48C9');
  ctx.fillStyle = '#fff';
  ctx.font = `600 ${w * 0.04}px ${FONTS.body}`;
  ctx.fillText('Journal', w / 2, h * 0.675);
  star(ctx, w * 0.84, h * 0.14, w * 0.07, 0.3, '#F7E39A', '#fff');
  star(ctx, w * 0.17, h * 0.84, w * 0.07, -0.3, '#F7E39A', '#fff');
}

// ---------- project page ----------
const CAT_COLORS = [COLORS.lime, COLORS.sky, COLORS.salmon, '#E1C2FF', COLORS.cream];
export function catColor(name = '') {
  let hsh = 0;
  for (let i = 0; i < name.length; i++) hsh = (hsh * 31 + name.charCodeAt(i)) >>> 0;
  return CAT_COLORS[hsh % CAT_COLORS.length];
}

export function drawProjectPage(ctx, w, h, o) {
  const { project: p, index, img, hover, selected, side } = o;
  paperBg(ctx, w, h, { grid: true });
  const pad = 44;
  tape(ctx, w / 2, 20, 170, 40, -0.03);
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.blue;
  ctx.font = `800 30px ${FONTS.display}`;
  ctx.fillText(`No. ${String(index + 1).padStart(2, '0')}`, pad, 48);

  const cat = p.categoryName || 'Project';
  ctx.font = `700 22px ${FONTS.body}`;
  const cw = ctx.measureText(cat).width + 36;
  fillRR(ctx, w - pad - cw, 44, cw, 40, 20, catColor(cat), COLORS.ink, 3);
  ctx.fillStyle = COLORS.ink;
  ctx.textAlign = 'center';
  ctx.fillText(cat, w - pad - cw / 2, 52);
  ctx.textAlign = 'left';

  const fx = pad;
  const fy = 108;
  const fw = w - pad * 2;
  const fh = 396;
  fillRR(ctx, fx, fy, fw, fh, 22, '#FFFFFF');
  ctx.save();
  ctx.setLineDash([14, 10]);
  ctx.strokeStyle = COLORS.blue;
  ctx.lineWidth = 4;
  rr(ctx, fx - 8, fy - 8, fw + 16, fh + 16, 28);
  ctx.stroke();
  ctx.restore();
  if (img) drawImageCover(ctx, img, fx + 8, fy + 8, fw - 16, fh - 16, 16);
  else {
    fillRR(ctx, fx + 8, fy + 8, fw - 16, fh - 16, 16, 'rgba(198,241,53,0.35)');
    star(ctx, w / 2, fy + fh / 2, 70, 0.2, COLORS.lime, COLORS.ink);
  }

  // open hint on the picture
  const pillW = hover ? 214 : 170;
  fillRR(ctx, fx + fw - pillW - 18, fy + fh - 64, pillW, 46, 23, hover ? COLORS.lime : COLORS.ink, hover ? COLORS.ink : null, 3);
  ctx.fillStyle = hover ? COLORS.ink : COLORS.cream;
  ctx.textAlign = 'center';
  ctx.font = `700 22px ${FONTS.body}`;
  ctx.fillText(hover ? 'Tap to open' : 'Open', fx + fw - pillW / 2 - 18, fy + fh - 52);
  ctx.textAlign = 'left';

  if (selected) {
    fillRR(ctx, fx + 18, fy + 18, 150, 44, 22, COLORS.lime, COLORS.ink, 3);
    ctx.fillStyle = COLORS.ink;
    ctx.font = `800 22px ${FONTS.body}`;
    ctx.fillText('Now open', fx + 38, fy + 29);
  }

  ctx.fillStyle = COLORS.ink;
  ctx.font = `800 46px ${FONTS.display}`;
  const yAfter = drawWrapped(ctx, p.title || 'Untitled', pad, 544, w - pad * 2, 54, 2);
  ctx.fillStyle = '#4A5578';
  ctx.font = `500 24px ${FONTS.body}`;
  drawWrapped(ctx, p.description || '', pad, yAfter + 8, w - pad * 2, 32, yAfter > 620 ? 1 : 2);

  if (hover) {
    ctx.strokeStyle = COLORS.lime;
    ctx.lineWidth = 14;
    rr(ctx, 7, 7, w - 14, h - 14, 14);
    ctx.stroke();
  }
  spineShade(ctx, w, h, side === 'front' ? 'left' : 'right');
}