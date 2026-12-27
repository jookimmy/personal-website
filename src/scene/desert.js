// A desert: sun and sand in the day, and at night the other lights come on.
import { navigate } from 'astro:transitions/client';
import { Meteor } from './meteor.js';
import {
  FRIENDS, GIRLFRIEND, HERO, OUTLINE, Scarf, clamp, dither, ditheredGradient, drawCactus, drawHeartBubble, drawPerson, lerp, rng,
} from './pixels.js';

const PIXEL = 3; // screen pixels per art pixel
const STEP = 1 / 30;
const HERO_AT = 0.72; // how far across the page the hero sits
const BESIDE = 13; // art pixels from the hero to the girlfriend, on the side away from the scarf
const MAX_FRIENDS = 14;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Back to front. Heights are shares of the screen; `lean` is where along each dune the crest falls.
const DUNES = [
  { base: 0.185, amp: 0.11, width: 190, phase: 0.35, lean: 0.64, light: 0.22, depth: 5, cacti: [[0.1, 'small'], [0.57, 'small']] },
  { base: 0.13, amp: 0.1, width: 250, phase: 0.8, lean: 0.7, light: 0.34, depth: 8, cacti: [[0.4, 'small'], [0.93, 'small']] },
];
const NEAR_CACTI = [[0.12, 'tall'], [0.33, 'small'], [0.92, 'tall']];

const LOOKS = {
  day: {
    sky: [[0, '#7cc4e4'], [0.42, '#b5e0e6'], [0.62, '#fbe3b4'], [0.85, '#ffc98a']],
    readingSky: [[0, '#a4d9e8'], [0.6, '#dceadb'], [1, '#fbe6c0']],
    dunes: [
      { fill: '#eebf84', rim: '#ffe2b0', shade: '#d3935f' },
      { fill: '#dc9a5a', rim: '#f8cb8c', shade: '#b36c40' },
    ],
    near: '#a65d37',
    nearRim: '#e0a066',
    cactus: ['#3c7f55', '#74b56a'],
    glow: 0.3,
  },
  night: {
    sky: [[0, '#141637'], [0.42, '#262560'], [0.62, '#5a3f86'], [0.76, '#c0688a'], [0.9, '#ffb07a']],
    readingSky: [[0, '#141637'], [0.5, '#1f1f52'], [1, '#3a2c68']],
    dunes: [
      { fill: '#543f74', rim: '#8a6797', shade: '#3a2d5f' },
      { fill: '#35295a', rim: '#624c80', shade: '#231d48' },
    ],
    near: '#15122f',
    nearRim: '#40335f',
    cactus: ['#1d2f49', '#3a5a6c'],
    glow: 1,
  },
};

const backCanvas = document.querySelector('#scene-back');
const frontCanvas = document.querySelector('#scene-front');
const back = backCanvas.getContext('2d');
const front = frontCanvas.getContext('2d');

let W, H, viewW, viewH;
let time, look; // 'day' or 'night', and the colors that go with it
let sky, readingSky, glow;
let duneLayers = [];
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
let textEnd = 0; // where the words stop, in screen pixels from the top of the page
const scarf = new Scarf();
const meteor = new Meteor();

// Each dune climbs slowly, comes to a sharp crest and drops off on the other side.
function duneAt(dune, x) {
  const width = dune.width * clamp(W / 480, 0.5, 1.3);
  const at = x / width + dune.phase;
  const n = Math.floor(at);
  const u = at - n;
  const tall = 0.5 + 0.5 * Math.sin(n * 2.4 + dune.phase * 9) ** 2;
  const height = tall * (u < dune.lean ? u / dune.lean : (1 - u) / (1 - dune.lean)) ** 1.5;
  return { height, tall, past: (u - dune.lean) * width }; // `past` is pixels beyond the crest
}
const sink = (dune) => Math.round(H * dune.base * 0.58 * low);
const ridge = (dune, x) => H - Math.round(H * (dune.base + dune.amp * duneAt(dune, x).height)) + sink(dune);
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

// The dunes only ever slide up and down, so each one is painted once.
function paintDune(dune, { fill, rim, shade }) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  for (let x = 0; x < W; x++) {
    const { height, tall, past } = duneAt(dune, x);
    const y = H - Math.round(H * (dune.base + dune.amp * height));
    g.fillStyle = fill;
    g.fillRect(x, y, 1, H - y);
    if (past > 0) {
      // The far side of the crest is in shadow, down to a line that runs off from the peak.
      const peak = H - H * (dune.base + dune.amp * tall);
      const end = Math.min(H, peak + past * 2.2);
      const toTrough = past / ((1 - dune.lean) * dune.width * clamp(W / 480, 0.5, 1.3));
      g.fillStyle = shade;
      for (let k = y; k < end; k++) if (dither(x, k) > (k - y) / (H * 0.17) + toTrough ** 3) g.fillRect(x, k, 1, 1);
    } else {
      g.fillStyle = rim;
      g.fillRect(x, y, 1, 1);
      for (let k = 1; k < 9; k++) if (dither(x, k) > k / 9) g.fillRect(x, y + k, 1, 1);
    }
  }
  for (const [at, size] of dune.cacti) {
    const x = Math.round(at * W);
    drawCactus(g, size, look.cactus, x, H - Math.round(H * (dune.base + dune.amp * duneAt(dune, x).height)) + 4);
  }
  return canvas;
}

function build() {
  time = document.documentElement.dataset.time;
  look = LOOKS[time] ?? LOOKS.night;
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
  sky = ditheredGradient(W, H, look.sky);
  readingSky = ditheredGradient(W, H, look.readingSky);
  const random = rng(12);
  stars = Array.from({ length: Math.round((W * H) / 420) }, () => ({
    x: Math.floor(random() * W), y: Math.floor(random() * H * 0.55), phase: random() * 6, size: random(),
  }));
  lights = Array.from({ length: Math.round(clamp(W / 20, 9, 26)) }, (_, k) => {
    const hill = k % DUNES.length;
    return {
      hill, x: Math.round((random() * 0.96 + 0.02) * W), drop: DUNES[hill].depth + random() * 13,
      on: 2.2 + k * 0.16 + random() * 1.2, phase: random() * 6,
    };
  }).filter((l) => l.hill < DUNES.length - 1 || Math.abs(l.x - W * HERO_AT) > 30);
  if (time === 'day') stars = lights = [];
  duneLayers = DUNES.map((dune, i) => paintDune(dune, look.dunes[i]));
  if (oldW) friends.forEach((f) => (f.x *= W / oldW));
  measureText();
}

// Stars stay out from behind the words.
function measureText() {
  textBoxes = [...document.querySelectorAll('.name, .menu, .page main')].map((el) => el.getBoundingClientRect());
  textEnd = document.querySelector('main').getBoundingClientRect().bottom + scrollY;
}
const behindText = (x, y) =>
  textBoxes.some((r) => x > r.left - 12 && x < r.right + 12 && y > r.top - 6 && y < r.bottom + 8);

function addFriend(x) {
  const taken = (at) => (at > W * HERO_AT - 16 && at < W * HERO_AT + BESIDE + 16) || friends.some((f) => Math.abs(f.x - at) < 13);
  let spot = x;
  for (let k = 0; k < 40 && taken(spot); k++) spot += (k % 2 ? 1 : -1) * (k + 1) * 3;
  friends.push({ x: clamp(spot, 8, W - 8), palette: FRIENDS[friendCount++ % FRIENDS.length], born: t });
  if (friends.length > MAX_FRIENDS) friends.shift();
  cheer = 1.3;
}

function update(dt) {
  if (document.documentElement.dataset.time !== time) build();
  meteor.update(dt);
  t += dt;
  cheer = Math.max(0, cheer - dt);
  low = lerp(low, reading ? 1 : 0, 0.08);
  if (time !== 'day') nextShootingStar -= dt;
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
  g.globalAlpha = 0.55 * alpha * look.glow;
  g.drawImage(glow, Math.round(x - size / 2), Math.round(y - size / 2), size, size);
  g.globalAlpha = alpha;
  g.fillStyle = '#fff1b8';
  g.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 4);
  g.fillStyle = '#ff9d3c';
  g.fillRect(Math.round(x) - 1, Math.round(y) + 2, 3, 1);
  g.globalAlpha = 1;
}

// The sun, or a crescent moon.
function drawOrb() {
  // High up beside the words, or just under them when the screen is too narrow for that.
  const margin = (viewW - 552) / 2 / PIXEL; // 552 is the width of `main`
  const beside = margin > 44;
  const cx = Math.round(beside ? margin / 2 : W * 0.2);
  const cy = Math.round(beside ? Math.max(40, H * 0.17) : Math.max(H * 0.3, textEnd / PIXEL + 12));
  const day = time === 'day';
  const r = day ? 17 : 10;
  back.globalAlpha = 1 - low;
  for (let y = -r * 2; y <= r * 2; y++)
    for (let x = -r * 2; x <= r * 2; x++) {
      const d = Math.hypot(x, y);
      if (d < r) {
        if (!day && Math.hypot(x - 5, y + 3) < r - 1) continue;
        back.fillStyle = day ? '#fff3c4' : '#fdf3e3';
      } else if (day && dither(x + 64, y + 64) < (1 - (d - r) / r) * 0.6) back.fillStyle = '#ffe49a';
      else continue;
      back.fillRect(cx + x, cy + y, 1, 1);
    }
  back.globalAlpha = 1;
}

function drawSky() {
  back.drawImage(sky, 0, 0);
  if (low > 0.01) {
    back.globalAlpha = low;
    back.drawImage(readingSky, 0, 0);
  }
  if (low < 0.99) drawOrb();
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

function drawDunes() {
  // While reading, the dunes move in front so the text slips behind them.
  const g = low > 0.02 ? front : back;
  DUNES.forEach((dune, i) => {
    g.drawImage(duneLayers[i], 0, sink(dune));
    for (const l of lights) {
      const on = reduced ? 1 : clamp((t - l.on) / 0.5);
      if (l.hill !== i || !on) continue;
      const y = Math.round(ridge(dune, l.x) + l.drop);
      const size = Math.round(61 * dune.light);
      g.globalAlpha = clamp(0.6 * on * (0.8 + 0.2 * Math.sin(t * 3 + l.phase) + (cheer > 0 ? 0.35 : 0)));
      g.drawImage(glow, Math.round(l.x - size / 2), Math.round(y - size / 2), size, size);
      g.globalAlpha = on;
      g.fillStyle = OUTLINE;
      g.fillRect(l.x - 1 - i, y - 1 - i, 4 + i * 2, 4 + i * 2);
      g.fillStyle = '#ffe7a0';
      g.fillRect(l.x, y, 2, 2);
      g.globalAlpha = 1;
    }
  });
}

function drawPeople() {
  for (let x = 0; x < W; x++) {
    const y = nearHill(x);
    front.fillStyle = look.near;
    front.fillRect(x, y, 1, H - y);
    front.fillStyle = look.nearRim;
    front.fillRect(x, y, 1, 1);
    if ((x * 7) % 23 < 2) front.fillRect(x, y + 3 + ((x * 5) % 7), 2, 1);
  }
  for (const [at, size] of NEAR_CACTI) drawCactus(front, size, look.cactus, W * at, nearHill(W * at) + 2);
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
  const herX = heroX + BESIDE;
  const herY = nearHill(herX) + 1;
  const bounce = (phase) => (happy ? Math.abs(Math.sin(t * 9 + phase)) * 2 : 0);
  if (time !== 'day') drawLantern(front, herX + 10, herY - 4);
  drawPerson(front, happy ? 'longHairCheer' : 'longHairBack', GIRLFRIEND, herX, herY - bounce(0.8), happy);
  scarf.draw(front, HERO.r);
  drawPerson(front, happy ? 'cheer' : 'back', HERO, heroX, y - bounce(0));
  if (happy) drawHeartBubble(front, heroX + BESIDE / 2, y - 23);
}

function draw() {
  front.clearRect(0, 0, W, H);
  if (!meteor.blank) {
    drawSky();
    drawDunes();
    drawPeople();
  }
  meteor.draw(front);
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
    if (document.documentElement.dataset.time !== time) build();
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

// The name still links home, but a meteor gets there first. This runs before Astro's own link handling.
addEventListener('click', (e) => {
  if (reduced || !e.target.closest?.('.name') || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  const x = W * HERO_AT;
  meteor.launch({
    canvases: [backCanvas, frontCanvas], pixel: PIXEL, x, y: nearHill(x) - 4,
    onReturn() {
      friends = [];
      lanterns = [];
      if (location.pathname !== '/') navigate('/');
    },
  });
}, true);

addEventListener('click', (e) => {
  if (reduced || meteor.active || e.target.closest('a, button') || String(getSelection())) return;
  const x = e.clientX / PIXEL;
  const y = e.clientY / PIXEL;
  if (y > ridge(DUNES.at(-1), x) - 6 && !reading) addFriend(x);
  else lanterns.push({ x, y, phase: Math.random() * 6 });
});

document.addEventListener('pointerover', (e) => {
  if (e.target.closest?.('[data-post]')) cheer = 1.6;
});
