// Same tokens as samiaabdelrehim.com: electric blue, lime, pink and periwinkle on deep navy. Fonts: Syne + DM Sans.
export const COLORS = {
  navy: '#0a0f55',
  navy2: '#10187a',
  blue: '#2347f5',
  deepBlue: '#2b3bcf',
  lime: '#b2ff00',
  sky: '#6b6cff', // periwinkle
  salmon: '#ff3d9a',
  pink: '#ff3d9a',
  cream: '#ffffff',
  paper: '#e9e9e9',
  ink: '#0d0d12',
  white: '#ffffff',
  muted: '#3a3d52',
};

export const FONTS = {
  display: '"Syne", "Arial Black", sans-serif',
  body: '"DM Sans", "Segoe UI", Arial, sans-serif',
};

export const BOOK = {
  W: 0.4, // page width (m)
  H: 0.48, // page height (m)
  COVER_W: 0.41,
  COVER_H: 0.5,
  GAP: 0.0015, // thickness of one sheet in the stack
  SEG: 22, // bend segments per sheet
  FIXED_LEAVES: 3, // cover + 2 plain sheets that flip past when the book opens
  POS: [0, 1.05, -0.85], // book centre in the room
  TILT: -1.0, // tilts the book toward the visitor
};

// The circle on the floor. Leave it and the journal disappears.
export const RING = { R: 1.0, CENTER: [0, 0, -0.05] };

// How dark the real room gets in passthrough (0 = untouched, 1 = black)
export const DIM = 0.38;

// Only used if you pass your own cover image (fractions of the image to keep).
export const COVER_CROP = { x0: 0.29, x1: 0.768, y0: 0.06, y1: 0.933 };

export const PAGE_PX = { w: 640, h: 768 };

// World positions of the floating UI
export const HUD = {
  burger: [-0.82, 1.0, -0.8],
  exit: [0.95, 1.0, -0.8],
  menu: [-0.78, 0.68, -0.72],
  intro: [0, 1.45, -1.1],
  casePanel: [1.0, 1.55, -1.25],
  videoPanel: [-1.0, 1.55, -1.25],
  eye: [0, 1.45, 0.3], // everything faces this point
};