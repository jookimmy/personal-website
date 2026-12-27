// The hill at night. You start out alone, and then the other lights come on.
import {
  FRIENDS, HERO, OUTLINE, Scarf, clamp, dither, ditheredGradient, drawHeartBubble, drawPerson, lerp, rng,
} from './pixels.js';

const PIXEL = 3; // screen pixels per art pixel
const STEP = 1 / 30;
const HERO_AT = 0.72; // how far across the page the hero sits
const MAX_FRIENDS = 14;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// base height, fill, rim, and the shape of the ridge
const HILLS = [
  { base: 0.4, fill: '#3a2f68', rim: '#5b4488', freq: 0.019, phase: 2, amp: 8, light: 0.14, depth: 1 },
  { base: 0.3, fill: '#2a2557', rim: '#43397c', freq: 0.026, phase: 0.6, amp: 7, light: 0.22, depth: 4 },
  { base: 0.19, fill: '#1c1b45', rim: '#322e68', freq: 0.017, phase: 4, amp: 9, light: 0.34, depth: 8 },
];

const backCanvas = document.querySelector('#scene-back');
const frontCanvas = document.querySelector('#scene-front');
const back = backCanvas.getContext('2d');
const front = frontCanvas.getContext('2d');

let W, H, viewW, viewH;
let sky, readingSky, glow;
let stars = [];
let lights = [];
let friends = [];
let friendCount = 0;
let lanterns = [];
let shootingStar = null;
let nextShootingStar = 4;
let t = 0;
let cheer = 0; // seconds of waving left
let low = 0; // 0 on normal pages, 1 while reading a post
let reading = false;
let textBoxes = [];
const scarf = new Scarf();

const ridge = (hill, x) =>
  Math.round(
    H - (H * hill.base * lerp(1, 0.42, low) + hill.amp * Math.sin(x * hill.freq + hill.phase) +
      hill.amp * 0.4 * Math.sin(x * hill.freq * 2.7 + hill.phase * 2)),
  );
const nearHill = (x) => {
  const u = (x - W * HERO_AT) / (W * 0.42);
  return Math.round(H - (Math.max(0, 1 - u * u) * H * 0.105 + H * 0.055) * lerp(1, 0.62, low));
};

function makeGlow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 61;
  const g = canvas.getContext('2d');
  g.fillStyle = '#ffb84d';
  for (let y = 0; y < 61; y++)
    for (let x = 0; x < 61; x++) {
      const d = Math.hypot(x - 30, y - 30) / 30;
      if (d < 1 && dither(x, y) < (1 - d) ** 1.6 * 0.75) g.fillRect(x, y, 1, 1);
    }
  return canvas;
}

function build() {
  const oldW = W;
  viewW = innerWidth;
  viewH = innerHeight;
  W = Math.ceil(viewW / PIXEL);
  H = Math.ceil(viewH / PIXEL);
  for (const canvas of [backCanvas, frontCanvas]) {
    canvas.width = W;
    canvas.height = H;
    canvas.style.width = `${W * PIXEL}px`;
    canvas.style.height = `${H * PIXEL}px`;
  }
  sky = ditheredGradient(W, H, [[0, '#141637'], [0.42, '#262560'], [0.62, '#5a3f86'], [0.76, '#c0688a'], [0.9, '#ffb07a']]);
  readingSky = ditheredGradient(W, H, [[0, '#141637'], [0.5, '#1f1f52'], [1, '#3a2c68']]);
  const random = rng(12);
  stars = Array.from({ length: Math.round((W * H) / 420) }, () => ({
    x: Math.floor(random() * W), y: Math.floor(random() * H * 0.55), phase: random() * 6, size: random(),
  }));
  lights = Array.from({ length: Math.round(clamp(W / 9, 18, 52)) }, (_, k) => {
    const hill = k % 3;
    return {
      hill, x: Math.round((random() * 0.96 + 0.02) * W), drop: HILLS[hill].depth + random() * 13,
      on: 2.2 + k * 0.16 + random() * 1.2, phase: random() * 6,
    };
  }).filter((l) => l.hill < 2 || Math.abs(l.x - W * HERO_AT) > 30);
  if (oldW) friends.forEach((f) => (f.x *= W / oldW));
  measureText();
}

// Stars stay out from behind the words.
function measureText() {
  textBoxes = [...document.querySelectorAll('.page header, .page main')].map((el) => el.getBoundingClientRect());
}
const behindText = (x, y) =>
  textBoxes.some((r) => x > r.left - 12 && x < r.right + 12 && y > r.top - 6 && y < r.bottom + 8);

function addFriend(x) {
  const taken = (at) => Math.abs(at - W * HERO_AT) < 16 || friends.some((f) => Math.abs(f.x - at) < 13);
  let spot = x;
  for (let k = 0; k < 40 && taken(spot); k++) spot += (k % 2 ? 1 : -1) * (k + 1) * 3;
  friends.push({ x: clamp(spot, 8, W - 8), palette: FRIENDS[friendCount++ % FRIENDS.length], born: t });
  if (friends.length > MAX_FRIENDS) friends.shift();
  cheer = 1.3;
}

function update(dt) {
  t += dt;
  cheer = Math.max(0, cheer - dt);
  low = lerp(low, reading ? 1 : 0, 0.08);
  nextShootingStar -= dt;
  if (nextShootingStar < 0) {
    shootingStar = { x: W * (0.1 + Math.random() * 0.6), y: H * (0.04 + Math.random() * 0.16), age: 0 };
    nextShootingStar = 7 + Math.random() * 7;
  }
  if (shootingStar && (shootingStar.age += dt * 1.5) > 1) shootingStar = null;
  lanterns = lanterns.filter((l) => l.y > -20);
  for (const l of lanterns) {
    l.y -= 8 * dt;
    l.x += Math.sin(t * 0.8 + l.phase) * 2.2 * dt;
  }
  scarf.update(W * HERO_AT - 3, nearHill(W * HERO_AT) - 6, -1.1, t);
}

function drawLantern(g, x, y, alpha = 1, scale = 1) {
  const size = Math.round(61 * scale);
  g.globalAlpha = 0.55 * alpha;
  g.drawImage(glow, Math.round(x - size / 2), Math.round(y - size / 2), size, size);
  g.globalAlpha = alpha;
  g.fillStyle = '#fff1b8';
  g.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 4);
  g.fillStyle = '#ff9d3c';
  g.fillRect(Math.round(x) - 1, Math.round(y) + 2, 3, 1);
  g.globalAlpha = 1;
}

function drawSky() {
  back.drawImage(sky, 0, 0);
  if (low > 0.01) {
    back.globalAlpha = low;
    back.drawImage(readingSky, 0, 0);
  }
  back.fillStyle = '#fff';
  for (const s of stars) {
    if (behindText(s.x * PIXEL, s.y * PIXEL)) continue;
    back.globalAlpha = (0.35 + 0.65 * Math.max(0, Math.sin(t * (0.5 + s.size) + s.phase))) * (1 - s.y / (H * 0.6));
    back.fillRect(s.x, s.y, 1, 1);
    if (s.size > 0.93) {
      back.fillRect(s.x - 1, s.y, 3, 1);
      back.fillRect(s.x, s.y - 1, 1, 3);
    }
  }
  if (shootingStar) {
    const { x, y, age } = shootingStar;
    for (let i = 0; i < 22; i++) {
      back.globalAlpha = (1 - i / 22) * (1 - age);
      back.fillRect(Math.round(x + age * 90 - i * 2), Math.round(y + age * 34 - i * 0.75), i < 4 ? 2 : 1, 1);
    }
  }
  back.globalAlpha = 1;
  for (const l of lanterns) {
    drawLantern(back, l.x, l.y, 1, 0.7);
    back.fillStyle = '#ffcf70';
    back.fillRect(Math.round(l.x) - 2, Math.round(l.y) - 3, 5, 6);
    back.fillStyle = '#fff1b8';
    back.fillRect(Math.round(l.x) - 1, Math.round(l.y), 3, 3);
  }
}

function drawHills() {
  // While reading, the hills move in front so the text slips behind them.
  const g = low > 0.02 ? front : back;
  HILLS.forEach((hill, i) => {
    for (let x = 0; x < W; x++) {
      const y = ridge(hill, x);
      g.fillStyle = hill.fill;
      g.fillRect(x, y, 1, H - y);
      g.fillStyle = hill.rim;
      g.fillRect(x, y, 1, 1);
      for (let k = 1; k < 9; k++) if (dither(x, k) > k / 9) g.fillRect(x, y + k, 1, 1);
    }
    for (const l of lights) {
      const on = reduced ? 1 : clamp((t - l.on) / 0.5);
      if (l.hill !== i || !on) continue;
      const y = Math.round(ridge(hill, l.x) + l.drop);
      const size = Math.round(61 * hill.light);
      g.globalAlpha = clamp(0.6 * on * (0.8 + 0.2 * Math.sin(t * 3 + l.phase) + (cheer > 0 ? 0.35 : 0)));
      g.drawImage(glow, Math.round(l.x - size / 2), Math.round(y - size / 2), size, size);
      g.globalAlpha = on;
      if (i) {
        g.fillStyle = OUTLINE;
        g.fillRect(l.x - i * 2, y - 1 - i, i + 1, 3 + i * 2);
      }
      g.fillStyle = '#ffe7a0';
      g.fillRect(l.x, y, i ? 2 : 1, i ? 2 : 1);
      g.globalAlpha = 1;
    }
  });
}

function drawPeople() {
  for (let x = 0; x < W; x++) {
    const y = nearHill(x);
    front.fillStyle = '#0f1030';
    front.fillRect(x, y, 1, H - y);
    front.fillStyle = '#2a2a60';
    front.fillRect(x, y, 1, 1);
    const tuft = (x * 7) % 23;
    if (tuft < 3) front.fillRect(x, y - 1 - (tuft % 2), 1, 2);
  }
  const heroX = W * HERO_AT;
  for (const f of friends) {
    const age = t - f.born;
    const y = nearHill(f.x) + 1;
    const hop = age < 0.45 ? -Math.sin((age / 0.45) * Math.PI) * 7 : 0;
    const waving = age < 1.6 || cheer > 0;
    const bounce = waving ? -Math.abs(Math.sin(t * 9 + f.x)) * 2 : 0;
    drawLantern(front, f.x + 7, y - 6 + hop, clamp(age * 3), 0.8);
    drawPerson(front, waving ? 'cheer' : 'back', f.palette, f.x, y + hop + bounce, f.x > heroX);
  }
  const y = nearHill(heroX) + 1;
  const happy = cheer > 0 && friends.length > 0;
  drawLantern(front, heroX + 10, y - 4);
  scarf.draw(front, HERO.r);
  drawPerson(front, happy ? 'cheer' : 'back', HERO, heroX, y - (happy ? Math.abs(Math.sin(t * 9)) * 2 : 0));
  if (happy) drawHeartBubble(front, heroX, y - 23);
}

function draw() {
  front.clearRect(0, 0, W, H);
  drawSky();
  drawHills();
  drawPeople();
}

let last = performance.now();
let owed = 0;
function frame(now) {
  requestAnimationFrame(frame);
  owed += Math.min(0.1, (now - last) / 1000);
  last = now;
  if (owed < STEP) return;
  while (owed >= STEP) {
    owed -= STEP;
    update(STEP);
  }
  draw();
}

glow = makeGlow();
reading = low = 'reading' in document.body.dataset ? 1 : 0;
build();
for (let i = 0; i < 8; i++) update(STEP);
draw();
if (!reduced) requestAnimationFrame(frame);

// The canvases survive page changes, so the scene only needs to hear about the new page.
document.addEventListener('astro:page-load', () => {
  reading = 'reading' in document.body.dataset;
  measureText();
  if (reduced) {
    low = reading ? 1 : 0;
    draw();
  }
});

addEventListener('scroll', () => {
  measureText();
  if (reduced) draw();
}, { passive: true });

addEventListener('resize', () => {
  // Phones resize the window as the address bar hides. That isn't worth a redraw from scratch.
  if (innerWidth === viewW && innerHeight <= viewH && viewH - innerHeight < 120) return;
  build();
  if (reduced) draw();
});

addEventListener('click', (e) => {
  if (reduced || e.target.closest('a, button') || String(getSelection())) return;
  const x = e.clientX / PIXEL;
  const y = e.clientY / PIXEL;
  if (y > ridge(HILLS[2], x) - 6 && !reading) addFriend(x);
  else lanterns.push({ x, y, phase: Math.random() * 6 });
});

document.addEventListener('pointerover', (e) => {
  if (e.target.closest?.('[data-post]')) cheer = 1.6;
});
