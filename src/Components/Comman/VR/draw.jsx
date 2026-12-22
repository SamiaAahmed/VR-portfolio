import * as THREE from 'three';
import { COLORS, FONTS } from './constants';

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

// Draws wrapped text (set textBaseline to 'top' first). Returns the y under the last line.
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

// kept so older files that import them still build; the new design does not use them
export function star(ctx, cx, cy, r, rot = 0, fill = COLORS.lime) {
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.4, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}
export const sparkle = star;
export function tape() {}
export function squiggle() {}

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

// ---------- paper (blueprint grid, like the site) ----------
export function paperBg(ctx, w, h, { grid = true, step = 40, alpha = 0.09 } = {}) {
  ctx.fillStyle = COLORS.paper;
  ctx.fillRect(0, 0, w, h);
  if (grid) {
    ctx.strokeStyle = `rgba(35,71,245,${alpha})`;
    ctx.lineWidth = 1.5;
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
  const g = ctx.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, h * 0.8);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(10,15,85,0.07)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function spineShade(ctx, w, h, spine) {
  const sw = w * 0.12;
  const g = spine === 'left' ? ctx.createLinearGradient(0, 0, sw, 0) : ctx.createLinearGradient(w, 0, w - sw, 0);
  g.addColorStop(0, 'rgba(10,15,85,0.26)');
  g.addColorStop(1, 'rgba(10,15,85,0)');
  ctx.fillStyle = g;
  if (spine === 'left') ctx.fillRect(0, 0, sw, h);
  else ctx.fillRect(w - sw, 0, sw, h);
}

function crossMark(ctx, x, y, s = 10) {
  ctx.strokeStyle = 'rgba(35,71,245,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - s, y);
  ctx.lineTo(x + s, y);
  ctx.moveTo(x, y - s);
  ctx.lineTo(x, y + s);
  ctx.stroke();
}

// side: 'front' = right-hand page (spine on the left), 'back' = left-hand page (spine on the right)
export function drawDecorPage(ctx, w, h, kind, seed = 1, side = 'front') {
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  const spine = side === 'front' ? 'left' : 'right';

  if (kind === 'endpaper') {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, COLORS.deepBlue);
    g.addColorStop(1, COLORS.navy2);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = COLORS.lime;
    ctx.fillRect(48, h - 96, 120, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = `700 26px ${FONTS.body}`;
    ctx.fillText('Portfolio 2026', 48, h - 74);
    spineShade(ctx, w, h, spine);
    return;
  }

  paperBg(ctx, w, h);
  const pad = 48;

  if (kind === 'title') {
    ctx.fillStyle = COLORS.ink;
    ctx.font = `800 82px ${FONTS.display}`;
    ctx.fillText('Selected', pad, h * 0.32);
    ctx.fillText('work', pad, h * 0.32 + 88);
    ctx.fillStyle = COLORS.lime;
    ctx.fillRect(pad, h * 0.32 + 200, 160, 12);
    ctx.fillStyle = COLORS.muted;
    ctx.font = `500 28px ${FONTS.body}`;
    ctx.fillText('UX/UI design and frontend', pad, h * 0.32 + 236);
    ctx.fillStyle = COLORS.blue;
    ctx.font = `700 24px ${FONTS.body}`;
    ctx.fillText('Samia · 2026', pad, h - 80);
  } else if (kind === 'end') {
    ctx.fillStyle = COLORS.ink;
    ctx.font = `800 64px ${FONTS.display}`;
    ctx.fillText('Thanks for', pad, h * 0.34);
    ctx.fillText('visiting.', pad, h * 0.34 + 72);
    ctx.fillStyle = COLORS.lime;
    ctx.fillRect(pad, h * 0.34 + 170, 140, 12);
    ctx.fillStyle = COLORS.muted;
    ctx.font = `500 28px ${FONTS.body}`;
    ctx.fillText('Use the arrows to go back through the book.', pad, h * 0.34 + 206);
  } else if (kind === 'empty') {
    ctx.fillStyle = COLORS.ink;
    ctx.font = `800 52px ${FONTS.display}`;
    ctx.fillText('Nothing here', pad, h * 0.38);
    ctx.fillText('yet.', pad, h * 0.38 + 60);
    ctx.fillStyle = COLORS.lime;
    ctx.fillRect(pad, h * 0.38 + 140, 120, 10);
    ctx.fillStyle = COLORS.muted;
    ctx.font = `500 26px ${FONTS.body}`;
    ctx.fillText('Pick another tab on the right.', pad, h * 0.38 + 172);
  } else {
    // plain blueprint sheet with registration marks
    crossMark(ctx, 48, 48);
    crossMark(ctx, w - 48, 48);
    crossMark(ctx, 48, h - 48);
    crossMark(ctx, w - 48, h - 48);
    ctx.fillStyle = COLORS.lime;
    ctx.fillRect(pad, h - 96, 70, 6);
  }
  spineShade(ctx, w, h, spine);
}

// ---------- cover ----------
export function drawCoverFromImage(ctx, w, h, img, crop) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  ctx.drawImage(img, crop.x0 * iw, crop.y0 * ih, (crop.x1 - crop.x0) * iw, (crop.y1 - crop.y0) * ih, 0, 0, w, h);
}

// The default cover, in the style of the site.
export function drawCover(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, COLORS.blue);
  g.addColorStop(1, COLORS.deepBlue);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 2;
  for (let x = 60; x < w; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 60; y < h; y += 60) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.fillStyle = COLORS.lime;
  ctx.fillRect(80, 120, w - 160, 10);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.lime;
  ctx.font = `800 190px ${FONTS.display}`;
  ctx.fillText('Samia', 70, h * 0.55);
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 46px ${FONTS.body}`;
  ctx.fillText('UX/UI design', 84, h * 0.55 + 70);
  ctx.fillText('and frontend', 84, h * 0.55 + 126);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = `500 34px ${FONTS.body}`;
  ctx.fillText('Portfolio 2026', 84, h * 0.55 + 190);
  // pink dot with lime ring, bottom right
  ctx.beginPath();
  ctx.arc(w - 170, h - 170, 80, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.pink;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(w - 170, h - 170, 104, 0, Math.PI * 2);
  ctx.strokeStyle = COLORS.lime;
  ctx.lineWidth = 8;
  ctx.stroke();
  const s = ctx.createLinearGradient(0, 0, 70, 0);
  s.addColorStop(0, 'rgba(10,15,85,0.5)');
  s.addColorStop(1, 'rgba(10,15,85,0)');
  ctx.fillStyle = s;
  ctx.fillRect(0, 0, 70, h);
}

// ---------- project page ----------
const pad2 = (n) => String(n).padStart(2, '0');

export function drawProjectPage(ctx, w, h, o) {
  const { project: p, index, img, hover, selected, side } = o;
  paperBg(ctx, w, h);
  const pad = 48;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  ctx.fillStyle = COLORS.blue;
  ctx.font = `800 66px ${FONTS.display}`;
  ctx.fillText(pad2(index + 1), pad, 36);

  const cat = p.category || 'Project';
  ctx.font = `700 22px ${FONTS.body}`;
  const cw = ctx.measureText(cat).width + 36;
  fillRR(ctx, w - pad - cw, 54, cw, 40, 20, COLORS.lime);
  ctx.fillStyle = COLORS.ink;
  ctx.textAlign = 'center';
  ctx.fillText(cat, w - pad - cw / 2, 62);
  ctx.textAlign = 'left';

  // picture with the lime offset block, like the site
  const ix = pad;
  const iy = 132;
  const iw = w - pad * 2;
  const ih = Math.round((iw * 10) / 16);
  fillRR(ctx, ix + 12, iy + 12, iw, ih, 8, COLORS.lime);
  if (img) drawImageCover(ctx, img, ix, iy, iw, ih, 8);
  else {
    fillRR(ctx, ix, iy, iw, ih, 8, COLORS.deepBlue);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 80px ${FONTS.display}`;
    ctx.textAlign = 'center';
    ctx.fillText((p.title || '?').slice(0, 2), ix + iw / 2, iy + ih / 2 - 40);
    ctx.textAlign = 'left';
  }

  ctx.fillStyle = COLORS.ink;
  ctx.font = `800 44px ${FONTS.display}`;
  const titleLines = Math.min(2, wrapLines(ctx, p.title || 'Untitled', w - pad * 2).length);
  const yAfter = drawWrapped(ctx, p.title || 'Untitled', pad, 512, w - pad * 2, 50, 2);
  ctx.fillStyle = COLORS.muted;
  ctx.font = `500 24px ${FONTS.body}`;
  drawWrapped(ctx, p.description || p.overview || '', pad, yAfter + 10, w - pad * 2, 33, titleLines === 1 ? 3 : 2);

  // bottom row
  const meta = [p.role, p.type].filter(Boolean).join('  ·  ');
  if (meta) {
    ctx.fillStyle = COLORS.blue;
    ctx.font = `700 22px ${FONTS.body}`;
    let m = meta;
    while (m.length > 4 && ctx.measureText(m).width > w - pad * 2 - 200) m = `${m.slice(0, -2)}…`;
    ctx.fillText(m, pad, h - 66);
  }
  const label = hover ? 'View project' : 'View';
  ctx.font = `700 22px ${FONTS.body}`;
  const bw = ctx.measureText(label).width + 44;
  fillRR(ctx, w - pad - bw, h - 76, bw, 44, 22, hover ? COLORS.lime : COLORS.ink);
  ctx.fillStyle = hover ? COLORS.ink : '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(label, w - pad - bw / 2, h - 64);
  ctx.textAlign = 'left';

  if (selected) {
    ctx.font = `700 20px ${FONTS.body}`;
    fillRR(ctx, w / 2 - 62, 14, 124, 32, 16, COLORS.blue);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText('Now open', w / 2, 21);
    ctx.textAlign = 'left';
  }
  if (hover) {
    ctx.strokeStyle = COLORS.blue;
    ctx.lineWidth = 6;
    rr(ctx, 4, 4, w - 8, h - 8, 6);
    ctx.stroke();
  }
  spineShade(ctx, w, h, side === 'front' ? 'left' : 'right');
}

// ---------- floating window frame (Case study / Video panels) ----------
// Returns the clickable close region.
export function drawWindow(ctx, w, h, { label, accent, hoverClose }) {
  fillRR(ctx, 4, 4, w - 8, h - 8, 34, COLORS.deepBlue);
  ctx.save();
  rr(ctx, 4, 4, w - 8, h - 8, 34);
  ctx.clip();
  ctx.fillStyle = COLORS.navy;
  ctx.fillRect(0, 0, w, 84);
  ctx.restore();
  ctx.fillStyle = COLORS.lime;
  ctx.beginPath();
  ctx.arc(48, 44, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(80, 44, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = `700 28px ${FONTS.body}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const tw = ctx.measureText(label).width + 52;
  fillRR(ctx, 116, 20, tw, 48, 24, accent);
  ctx.fillStyle = COLORS.ink;
  ctx.fillText(label, 142, 45);
  ctx.beginPath();
  ctx.arc(w - 56, 44, 24, 0, Math.PI * 2);
  ctx.fillStyle = hoverClose ? '#ffffff' : 'rgba(255,255,255,0.16)';
  ctx.fill();
  ctx.strokeStyle = hoverClose ? COLORS.ink : '#ffffff';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w - 65, 35);
  ctx.lineTo(w - 47, 53);
  ctx.moveTo(w - 47, 35);
  ctx.lineTo(w - 65, 53);
  ctx.stroke();
  rr(ctx, 4, 4, w - 8, h - 8, 34);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 5;
  ctx.stroke();
  return { id: 'close', x: w - 90, y: 12, w: 68, h: 64 };
}