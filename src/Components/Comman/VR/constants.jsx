// Shared look + layout numbers for the VR journal.
// Colors mirror the portfolio: electric blue, lime, navy, cream, salmon.
export const COLORS = {
  navy: '#0E1426',
  navy2: '#161F3F',
  blue: '#2F5BFF',
  deepBlue: '#1E40B8',
  lime: '#C6F135',
  sky: '#7FA3FF',
  salmon: '#F0957A',
  cream: '#F5F0E3',
  paper: '#F8F4E8',
  ink: '#10182B',
  pink: '#FF6FA8',
  white: '#FFFFFF',
};

// Canvas text uses fonts that are already loaded by your site CSS.
// Change these two names to your portfolio fonts.
export const FONTS = {
  display: '"Bricolage Grotesque", "Poppins", "Arial Black", Impact, sans-serif',
  body: '"Poppins", "Segoe UI", Arial, sans-serif',
};

export const BOOK = {
  W: 0.4, // page width (m)
  H: 0.48, // page height (m)
  COVER_W: 0.41,
  COVER_H: 0.5,
  GAP: 0.0015, // thickness of one leaf in the stack
  SEG: 22, // bend segments per leaf
  FIXED_LEAVES: 3, // cover + 2 decorative leaves that flip past on opening
  POS: [0, 1.0, -0.85], // book centre in the room
  TILT: -1.0, // rad, tilts the book toward the visitor
};

// Ground circle the visitor stands in. Leave it and the journal disappears.
export const RING = { R: 1.0, CENTER: [0, 0, -0.05] };

// How dark the passthrough room gets (0 = untouched, 1 = black)
export const DIM = 0.38;

// Where the book sits inside your cover image (fractions of the image).
// Crops away the cream background and the spine.
export const COVER_CROP = { x0: 0.29, x1: 0.768, y0: 0.06, y1: 0.933 };

export const PAGE_PX = { w: 640, h: 768 };

// World positions of the floating UI
export const HUD = {
  burger: [-0.82, 1.0, -0.8],
  exit: [0.95, 1.0, -0.8],
  menu: [-0.88, 1.42, -0.85],
  intro: [0, 1.5, -1.1],
  window: [0.45, 1.58, -1.25],
  eye: [0, 1.45, 0.3], // things face this point
};