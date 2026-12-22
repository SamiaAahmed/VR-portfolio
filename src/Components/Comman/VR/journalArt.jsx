import { COLORS, FONTS } from './constants';
import { drawImageCover, drawWrapped, fillRR, rr } from './draw';

function star(c, x, y, r) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const d = i % 2 ? r * 0.48 : r;
    c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  c.closePath();
  c.fillStyle = '#ffd43b';
  c.strokeStyle = '#ffffff';
  c.lineWidth = 10;
  c.stroke();
  c.fill();
}

export function drawJournalCover(c, w, h) {
  c.fillStyle = '#2450a8';
  c.fillRect(0, 0, w, h);
  c.beginPath();
  for (let x = 60; x <= w - 60; x += 70) c.lineTo(x, h * 0.3 + (x % 140 ? 18 : -8));
  for (let x = w - 60; x >= 60; x -= 70) c.lineTo(x, h * 0.72 + (x % 140 ? -14 : 12));
  c.closePath();
  c.fillStyle = '#ffc93c';
  c.fill();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#1d3a8f';
  c.font = `800 100px ${FONTS.display}`;
  c.fillText('PORTFOLIO', w / 2, h * 0.43, w - 180);
  c.fillStyle = COLORS.pink;
  c.font = `800 80px ${FONTS.display}`;
  c.fillText('SAMIA', w / 2, h * 0.54);
  fillRR(c, w / 2 - 130, h * 0.61, 260, 70, 35, '#2450a8');
  c.fillStyle = '#ffffff';
  c.font = `700 38px ${FONTS.body}`;
  c.fillText('Journal', w / 2, h * 0.61 + 36);
  c.fillStyle = '#142f66';
  c.fillRect(w - 110, 0, 36, h);
  star(c, w - 180, 170, 70);
  star(c, 160, h - 190, 78);
}

export function drawJournalPage(page) {
  const { ctx: c, project: p, index, img, hover, selected, side } = page;
  const { width: w, height: h } = page.canvas;
  c.fillStyle = COLORS.paper;
  c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(35,71,245,0.14)';
  for (let y = 120; y < h - 30; y += 34) c.fillRect(30, y, w - 60, 2);
  const g = c.createLinearGradient(side === 'front' ? 0 : w, 0, side === 'front' ? 90 : w - 90, 0);
  g.addColorStop(0, 'rgba(10,15,85,0.3)');
  g.addColorStop(1, 'rgba(10,15,85,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  c.textAlign = 'left';
  c.textBaseline = 'top';
  c.fillStyle = COLORS.ink;
  c.font = `800 40px ${FONTS.display}`;
  c.fillText(side === 'back' ? 'Projects' : p.category || 'Project', 44, 40, w - 88);
  const grad = c.createLinearGradient(44, 110, w - 44, 470);
  grad.addColorStop(0, '#3fb8c4');
  grad.addColorStop(1, '#8a4df0');
  fillRR(c, 40, 108, w - 80, 380, 18, '#ffffff');
  fillRR(c, 54, 122, w - 108, 352, 12, grad);
  if (img) drawImageCover(c, img, 74, 142, w - 148, 312, 10);
  c.fillStyle = COLORS.ink;
  c.font = `800 38px ${FONTS.display}`;
  const y = drawWrapped(c, p.title, 44, 512, w - 88, 44, 2);
  c.fillStyle = COLORS.muted;
  c.font = `500 25px ${FONTS.body}`;
  drawWrapped(c, p.description, 44, y + 12, w - 88, 34, 3);
  fillRR(c, 44, h - 76, 210, 48, 24, hover || selected ? COLORS.lime : COLORS.ink);
  c.fillStyle = hover || selected ? COLORS.ink : '#ffffff';
  c.font = `700 23px ${FONTS.body}`;
  c.fillText(selected ? 'Now open' : 'View project', 72, h - 64);
  c.fillStyle = COLORS.blue;
  c.fillText(String(index + 1), w - 70, h - 64);
  if (hover) {
    c.strokeStyle = COLORS.blue;
    c.lineWidth = 8;
    rr(c, 6, 6, w - 12, h - 12, 10);
    c.stroke();
  }
  page.texture.needsUpdate = true;
}