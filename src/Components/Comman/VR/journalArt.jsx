import { COLORS, FONTS, PAGE_PX } from './constants';
import { drawImageCover, drawWrapped, fillRR, rr } from './draw';

const TABS = ['#8ee07a', '#ffd43b', '#ff6fae', '#4fd1c5', '#b594ff'];

export function drawJournalPage(page) {
  const { ctx: c, project: p, img, hover, selected, side } = page;
  const { w, h } = PAGE_PX;
  c.fillStyle = COLORS.paper;
  c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(60,60,90,0.09)';
  for (let y = 96; y < h - 20; y += 38) c.fillRect(34, y, w - 68, 2);
  const edge = side === 'front' ? 0 : w;
  const g = c.createLinearGradient(edge, 0, edge + (side === 'front' ? 110 : -110), 0);
  g.addColorStop(0, 'rgba(30,25,50,0.3)');
  g.addColorStop(1, 'rgba(30,25,50,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  c.textAlign = 'left';
  c.textBaseline = 'top';
  c.fillStyle = COLORS.ink;
  if (side === 'back') {
    c.font = `800 42px ${FONTS.display}`;
    c.fillText('PROJECTS', 54, 36);
  }
  c.shadowColor = 'rgba(0,0,0,0.22)';
  c.shadowBlur = 18;
  fillRR(c, 48, 108, w - 96, 450, 12, '#ffffff');
  c.shadowColor = 'transparent';
  const grad = c.createLinearGradient(64, 124, w - 64, 542);
  grad.addColorStop(0, '#46c3c0');
  grad.addColorStop(1, '#9b5cf0');
  fillRR(c, 62, 122, w - 124, 422, 6, grad);
  if (img) drawImageCover(c, img, 90, 150, w - 180, 366, 12);
  c.fillStyle = COLORS.ink;
  c.font = `800 34px ${FONTS.body}`;
  const y = drawWrapped(c, p.title, 54, 584, w - 108, 40, 2);
  c.fillStyle = COLORS.muted;
  c.font = `500 26px ${FONTS.body}`;
  drawWrapped(c, p.description, 54, y + 8, w - 108, 34, y > 630 ? 2 : 3);
  if (hover || selected) {
    c.strokeStyle = hover ? COLORS.blue : '#9bd600';
    c.lineWidth = 8;
    rr(c, 44, 104, w - 88, 458, 14);
    c.stroke();
  }
  page.texture.needsUpdate = true;
}

export function drawJournalTab(c, w, h, tab, active, hover) {
  fillRR(c, 4, 4, w - 8, h - 8, 26, TABS[tab.idx % TABS.length], active || hover ? '#ffffff' : null, 10);
  c.fillStyle = COLORS.ink;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `${active ? 800 : 700} 58px ${FONTS.body}`;
  c.fillText(tab.name, w / 2, h / 2, w - 50);
}