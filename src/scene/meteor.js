// Click the name and a meteor takes out the whole page. Then the desert comes back.
import { clamp, dither, lerp } from './pixels.js';

const FALL = 1.1; // seconds until it lands
const BURN = 2.7; // seconds of wreckage
const RETURN = 0.9; // seconds for the page to come back
const GRAVITY = 280;
const WAVE = 620; // how fast the shockwave travels, in art pixels a second
const VOID = '#120b1c';
const FIRE = ['#fff6d6', '#ffcf70', '#ff9d3c', '#e0452b', '#7a1f2b', '#33203a'];
// The fireball is a few discs, each growing over the last one: [color, starts after]
const BLAST = [['#e0452b', 0], ['#ff9d3c', 0.05], ['#ffcf70', 0.12], ['#e0452b', 0.3], ['#7a1f2b', 0.42], [VOID, 0.55]];

function disc(g, cx, cy, r, color) {
  g.fillStyle = color;
  const top = Math.max(0, Math.ceil(cy - r));
  const bottom = Math.min(g.canvas.height - 1, Math.floor(cy + r));
  for (let y = top; y <= bottom; y++) {
    const half = Math.round(Math.sqrt(r * r - (y - cy) ** 2));
    g.fillRect(Math.round(cx) - half, y, half * 2 + 1, 1);
  }
}

// A see-through grid of void: solid at 0, gone at 1.
function drawDissolve(g, progress) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 4;
  const p = tile.getContext('2d');
  p.fillStyle = VOID;
  for (let i = 0; i < 16; i++) if (dither(i & 3, i >> 2) > progress) p.fillRect(i & 3, i >> 2, 1, 1);
  g.fillStyle = g.createPattern(tile, 'repeat');
  g.fillRect(0, 0, g.canvas.width, g.canvas.height);
}

// Copies every visible letter and logo into its own element, exactly where it already sits.
function liftLetters(layer, pixel) {
  const letters = [];
  const lift = (el, box) => {
    layer.append(el);
    letters.push({ el, homeX: box.left / pixel, homeY: box.top / pixel, turn: 0, spin: (Math.random() - 0.5) * 900 });
  };
  const walker = document.createTreeWalker(document.querySelector('.page'), NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (walker.nextNode() && letters.length < 1500) {
    const node = walker.currentNode;
    if (!node.data.trim()) continue;
    const { font, color } = getComputedStyle(node.parentElement);
    for (let i = 0; i < node.length; i++) {
      if (!node.data[i].trim()) continue;
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const box = range.getBoundingClientRect();
      if (!box.width || box.bottom < 0 || box.top > innerHeight) continue;
      const el = document.createElement('span');
      el.textContent = node.data[i];
      Object.assign(el.style, {
        position: 'absolute', left: `${box.left}px`, top: `${box.top}px`, font, color, lineHeight: `${box.height}px`,
      });
      lift(el, box);
    }
  }
  for (const svg of document.querySelectorAll('.page svg')) {
    const box = svg.getBoundingClientRect();
    if (box.bottom < 0) continue;
    const el = svg.cloneNode(true);
    Object.assign(el.style, { position: 'absolute', left: `${box.left}px`, top: `${box.top}px`, color: getComputedStyle(svg).color });
    lift(el, box);
  }
  return letters;
}

export class Meteor {
  active = false;

  // `canvases` are what gets blown up, `x` and `y` is where it lands, and `onReturn` runs in the dark.
  launch({ canvases, pixel, x, y, onReturn }) {
    if (this.active) return;
    Object.assign(this, { active: true, landed: false, returned: false, age: 0, canvases, pixel, x, y, onReturn });
    this.pieces = [];
    this.fire = [];
  }

  // True while there is nothing left of the scene to draw.
  get blank() {
    return this.active && this.landed && !this.returned;
  }

  update(dt) {
    if (!this.active) return;
    this.age += dt;
    if (!this.landed) {
      if (this.age >= FALL) this.land();
      return;
    }
    const since = this.age - FALL;
    for (const p of this.pieces) {
      if (since < p.wait) continue;
      p.vy += GRAVITY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (!p.el) continue;
      p.turn += p.spin * dt;
      const dx = (p.x - p.homeX) * this.pixel;
      const dy = (p.y - p.homeY) * this.pixel;
      p.el.style.transform = `translate(${dx}px, ${dy}px) rotate(${p.turn}deg)`;
    }
    for (const f of this.fire) {
      f.age += dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vx *= 0.96;
      f.vy = f.vy * 0.96 - 14 * dt;
    }
    this.fire = this.fire.filter((f) => f.age < f.life);
    if (!this.returned && since > BURN) {
      this.returned = true;
      this.pieces = [];
      this.layer.remove();
      this.onReturn();
    }
    if (since > BURN + RETURN) this.active = false;
  }

  land() {
    this.landed = true;
    const { width: W, height: H } = this.canvases[0];
    const wreck = document.createElement('canvas');
    wreck.width = W;
    wreck.height = H;
    const g = wreck.getContext('2d');
    for (const canvas of this.canvases) g.drawImage(canvas, 0, 0);
    this.wreck = wreck;

    const size = (this.size = Math.max(8, Math.ceil(Math.sqrt((W * H) / 2600))));
    for (let y = 0; y < H; y += size) for (let x = 0; x < W; x += size) this.pieces.push({ homeX: x, homeY: y });

    this.layer = document.createElement('div');
    this.layer.setAttribute('aria-hidden', 'true');
    Object.assign(this.layer.style, { position: 'fixed', inset: 0, zIndex: 3, overflow: 'hidden', pointerEvents: 'none' });
    this.pieces.push(...liftLetters(this.layer, this.pixel));
    document.body.append(this.layer);

    for (const p of this.pieces) {
      const dx = p.homeX - this.x;
      const dy = p.homeY - this.y;
      const far = Math.hypot(dx, dy) || 1;
      const push = 70 + 9000 / (far + 45) + Math.random() * 90;
      p.x = p.homeX;
      p.y = p.homeY;
      p.vx = (dx / far) * push + (Math.random() - 0.5) * 50;
      p.vy = (dy / far) * push - Math.random() * 60;
      p.wait = far / WAVE;
    }
    for (let i = 0; i < 260; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() ** 0.6 * 260;
      this.fire.push({
        x: this.x, y: this.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 60,
        size: 2 + Math.random() * 8, age: 0, life: 0.6 + Math.random() * 2.6,
      });
    }
  }

  draw(g) {
    if (!this.active) return;
    if (!this.landed) return this.drawFall(g);
    const { width: W, height: H } = g.canvas;
    const since = this.age - FALL;
    if (this.returned) drawDissolve(g, clamp((since - BURN) / RETURN));
    else {
      g.fillStyle = VOID;
      g.fillRect(0, 0, W, H);
      const shake = 9 * clamp(1 - since / 0.9);
      const shakeX = Math.round((Math.random() - 0.5) * shake);
      const shakeY = Math.round((Math.random() - 0.5) * shake);
      g.save();
      g.translate(shakeX, shakeY);
      for (const [color, after] of BLAST) {
        const p = clamp((since - after) / 0.8);
        if (p) disc(g, this.x, this.y, (1 - (1 - p) ** 2) * Math.hypot(W, H) * 1.1, color);
      }
      for (const p of this.pieces) {
        if (p.el || p.y > H) continue;
        g.drawImage(this.wreck, p.homeX, p.homeY, this.size, this.size, Math.round(p.x), Math.round(p.y), this.size, this.size);
      }
      g.restore();
      this.layer.style.transform = `translate(${shakeX * this.pixel}px, ${shakeY * this.pixel}px)`;
    }
    for (const f of this.fire) {
      const p = f.age / f.life;
      disc(g, f.x, f.y, f.size * (1 - p * 0.8), FIRE[Math.min(FIRE.length - 1, Math.floor(p * FIRE.length))]);
    }
    const flash = clamp(1 - since / 0.35);
    if (flash) {
      g.globalAlpha = flash;
      g.fillStyle = '#fff';
      g.fillRect(0, 0, W, H);
      g.globalAlpha = 1;
    }
  }

  drawFall(g) {
    const at = (age) => {
      const p = clamp(age / FALL) ** 1.8;
      return [lerp(-24, this.x, p), lerp(-34, this.y, p), lerp(4, 13, p)];
    };
    // The tail is where the meteor just was, oldest first.
    for (let i = 26; i > 0; i--) {
      const [x, y, r] = at(this.age - i * 0.011);
      const wobble = (Math.random() - 0.5) * i * 0.35;
      disc(g, x + wobble, y + wobble, r * (1 - i / 28), FIRE[Math.min(4, 1 + Math.floor(i / 6))]);
    }
    const [x, y, r] = at(this.age);
    disc(g, x, y, r + 1, '#ffcf70');
    disc(g, x - 1, y - 1, r - 1, '#5a3038');
    disc(g, x - r * 0.35, y - r * 0.2, r * 0.25, '#38202c');
    disc(g, x + r * 0.25, y - r * 0.45, r * 0.18, '#38202c');
  }
}
