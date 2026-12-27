// A tiny pixel-art kit: characters drawn from strings, dithering, scarf physics.

export const OUTLINE = '#1b1636';
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export function rng(seed) {
  let s = seed;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

// Each letter is one pixel and picks a color from a palette:
// h hair, l shine in the hair, s skin, b blush, e eyes, m mouth, r scarf, t top, q quilting on the top, p pants, k shoes
const POSES = {
  back: [
    '...h..h.h....',
    '..hhhhhhhh...',
    '.hhhlllhhh..',
    'hhhlhhhllhhh.',
    '.hhhhhhhhhhh.',
    '.hhhhhhhhhh..',
    '.hhhhhhhhhh..',
    '..hhhhhhhh...',
    '...hhhhhh....',
    '....rrrrr....',
    '...ttttttt...',
    '..ttttttttt..',
    '..ttttttttt..',
    '..ppppppppp..',
    '.kpppppppppk.',
  ],
  cheer: [
    '...h..h.h....',
    '..hhhhhhhh...',
    '.hhhlllhhh..',
    'hhhlhhhllhhh.',
    '.hhhhhhhhhhh.',
    '.hhhhshhshh..',
    '.hhssssssss..',
    '..hssessses..',
    '...bsssmbss..',
    '....ssssss...',
    '....rrrrr.ss.',
    '...ttttttttt.',
    '...ttttttt...',
    '...ttttttt...',
    '....pp.pp....',
    '....pp.pp....',
    '....kk.kk....',
  ],
  longHairBack: [
    '....hhhhh....',
    '...hhhhhhh...',
    '..hhlllllhh..',
    '..hllhlhllh..',
    '..hhhhhhhhh..',
    '..hhhhhhhhh..',
    '..hhhhhhhhh..',
    '..hhhhhhhhh..',
    '..thhhhhhht..',
    '.ttthhhhhttt.',
    '.tqthhhhhtqt.',
    '.ttqqhhhqqtt.',
    '..ppppppppp..',
    '.kpppppppppk.',
  ],
  longHairCheer: [
    '....hhhhh....',
    '...hhhhhhh...',
    '..hhlllhhhh..',
    '..hhhhhshhh..',
    '..hhhsssshh..',
    '..hsssssssh..',
    '..hsessseshh.',
    '..hbsssssbhh.',
    '..hhssmmshhh.',
    '..hhhssshhh..',
    '..hhtttttht..',
    '..hhqqqqqhtt.',
    '..hhttttthss.',
    '...hqqqqq....',
    '....pp.pp....',
    '....pp.pp....',
    '....kk.kk....',
  ],
};

const BASE = { s: '#ffd9b8', b: '#ffab94', e: OUTLINE, m: '#c2413a', k: '#4a2a1c' };
export const HERO = { ...BASE, h: '#25232e', l: '#565468', s: '#ffcf9c', r: '#ff4b3e', t: '#fff6e6', p: '#3a5bd9' };
export const GIRLFRIEND = { ...BASE, h: '#30263f', l: '#5f4d70', s: '#ffd6ae', t: '#fbf0cf', q: '#dcc99c', p: '#4a4560' };
export const FRIENDS = [
  { h: '#d9d4e8', t: '#7a55d6', p: '#2b2a4a', r: '#8ce0ff' },
  { h: '#ef7fa6', t: '#e9eef7', p: '#5a3f8a', r: '#ff9ecb' },
  { h: '#e8892b', t: '#3aa981', p: '#26334f', r: '#ffd166' },
  { h: '#7a3b22', t: '#f2b632', p: '#4b5a7a', r: '#b8f28a' },
  { h: '#1f7a8c', t: '#f07f4f', p: '#33405f', r: '#ffe9a8' },
].map((colors) => ({ ...BASE, ...colors }));

const sprites = new Map();
function sprite(pose, palette, flip) {
  const key = `${pose}${palette.h}${palette.t}${flip}`;
  if (sprites.has(key)) return sprites.get(key);
  const rows = POSES[pose];
  const canvas = document.createElement('canvas');
  canvas.width = rows[0].length + 2;
  canvas.height = rows.length + 2;
  const g = canvas.getContext('2d');
  if (flip) {
    g.translate(canvas.width, 0);
    g.scale(-1, 1);
  }
  for (const pass of ['outline', 'fill']) {
    rows.forEach((row, y) =>
      [...row].forEach((letter, x) => {
        if (letter === '.') return;
        g.fillStyle = pass === 'outline' ? OUTLINE : (palette[letter] ?? palette.h); // no shine color, just hair
        if (pass === 'fill') return g.fillRect(x + 1, y + 1, 1, 1);
        g.fillRect(x, y + 1, 3, 1);
        g.fillRect(x + 1, y, 1, 3);
      }),
    );
  }
  sprites.set(key, canvas);
  return canvas;
}

// x is the middle of the feet, y is the row they stand on.
export function drawPerson(g, pose, palette, x, y, flip = false) {
  const s = sprite(pose, palette, flip);
  g.drawImage(s, Math.round(x - s.width / 2), Math.round(y - s.height + 1));
}

// l is the lit edge, c is the rest
const CACTI = {
  tall: [
    '....lcc....', '...lcccc...', '...lcccc...', '...lcccc.lc', '...lcccc.lc', 'lc.lcccc.lc', 'lc.lcccc.lc', 'lc.lcccc.lc',
    'lc.lccccccc', 'lccccccccc.', '.cccccc....', '...lcccc...', '...lcccc...', '...lcccc...', '...lcccc...', '...lcccc...',
    '...lcccc...', '...lcccc...', '...lcccc...',
  ],
  small: ['..lc...', '..lc...', '..lc.lc', 'l.lc.lc', 'l.lcccc', 'lccc...', '..lc...', '..lc...', '..lc...'],
};
// x is the middle of the trunk, y is the row it stands on.
export function drawCactus(g, size, [dark, lit], x, y) {
  const rows = CACTI[size];
  const left = Math.round(x) - (rows[0].length >> 1);
  const top = Math.round(y) - rows.length;
  rows.forEach((row, j) =>
    [...row].forEach((letter, i) => {
      if (letter === '.') return;
      g.fillStyle = letter === 'l' ? lit : dark;
      g.fillRect(left + i, top + j, 1, 1);
    }),
  );
}

export class Scarf {
  points = [];
  update(x, y, wind, t) {
    if (!this.points.length) this.points = Array.from({ length: 9 }, () => [x, y]);
    this.points[0] = [x, y];
    for (let i = 1; i < this.points.length; i++) {
      const p = this.points[i];
      const q = this.points[i - 1];
      p[0] += wind * 0.9;
      p[1] += 0.35 + Math.sin(t * 7 - i * 0.9) * 0.75;
      const dx = p[0] - q[0];
      const dy = p[1] - q[1];
      const d = Math.hypot(dx, dy) || 1;
      if (d > 2) {
        p[0] = q[0] + (dx / d) * 2;
        p[1] = q[1] + (dy / d) * 2;
      }
    }
  }
  draw(g, color) {
    for (const [fill, edge] of [[OUTLINE, 1], [color, 0]]) {
      g.fillStyle = fill;
      this.points.forEach((p, i) => {
        const size = i > this.points.length - 3 ? 1 : 2;
        g.fillRect(Math.round(p[0]) - edge, Math.round(p[1]) - edge, 2 + edge * 2, size + edge * 2);
      });
    }
  }
}

const HEART = ['.#.#.', '#####', '#####', '.###.', '..#..'];
export function drawHeartBubble(g, cx, bottom) {
  const w = 9;
  const h = 9;
  const x = Math.round(cx - w / 2);
  const y = Math.round(bottom - h);
  g.fillStyle = OUTLINE;
  g.fillRect(x, y - 1, w, h + 2);
  g.fillRect(x - 1, y, w + 2, h);
  g.fillRect(x + 3, y + h, 3, 2);
  g.fillStyle = '#fff';
  g.fillRect(x, y, w, h);
  g.fillRect(x + 4, y + h, 1, 1);
  g.fillStyle = '#e0322b';
  HEART.forEach((row, j) => [...row].forEach((c, i) => c === '#' && g.fillRect(x + 2 + i, y + 2 + j, 1, 1)));
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
export const dither = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];

const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export function ditheredGradient(width, height, stops) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  const image = g.createImageData(width, height);
  const colors = stops.map(([at, hex]) => [at, toRgb(hex)]);
  const steps = 5;
  for (let y = 0; y < height; y++) {
    const v = y / height;
    let i = 1;
    while (i < colors.length - 1 && colors[i][0] < v) i++;
    const [from, a] = colors[i - 1];
    const [to, b] = colors[i];
    const f = clamp((v - from) / (to - from));
    for (let x = 0; x < width; x++) {
      const q = clamp(Math.floor(f * steps + dither(x, y)) / steps);
      const k = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) image.data[k + c] = lerp(a[c], b[c], q);
      image.data[k + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  return canvas;
}
