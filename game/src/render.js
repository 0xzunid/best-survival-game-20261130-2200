// render.js — all canvas drawing for Ember Isle: terrain, entities, light,
// HUD, and the title / pause / game-over / win screens. Everything is
// drawn with canvas primitives; no images, no network, no external fonts.
import { clamp, lerp } from './rng.js';
import { WORLD, CENTER, ISLAND_R, SAND_R, NODE } from './world.js';
import { DAY_LEN, DAY_FRACTION, GOAL_DAYS, RECIPES } from './player.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

// Light level 0..1 across one day: 1.0 in daylight, 0.12 at deep night.
export function lightLevel(t) {
  if (t < DAY_FRACTION - 0.08) return 1;
  if (t < DAY_FRACTION) return lerp(1, 0.35, (t - (DAY_FRACTION - 0.08)) / 0.08);
  if (t < DAY_FRACTION + 0.08) return lerp(0.35, 0.12, (t - DAY_FRACTION) / 0.08);
  if (t < 0.94) return 0.12;
  return lerp(0.12, 1, (t - 0.94) / 0.06);
}
export function isNight(t) { return t >= DAY_FRACTION && t < 0.94; }
export function isDusk(t) { return t >= DAY_FRACTION - 0.08 && t < DAY_FRACTION + 0.08; }

// ---- terrain: pre-rendered once per island -------------------------------
export function buildTerrain(world, seedRng) {
  const c = document.createElement('canvas');
  c.width = WORLD; c.height = WORLD;
  const g = c.getContext('2d');

  // Deep water.
  g.fillStyle = '#1d5f8a';
  g.fillRect(0, 0, WORLD, WORLD);
  // Shallow water ring.
  g.fillStyle = '#2f7fb0';
  g.beginPath(); g.arc(CENTER, CENTER, SAND_R + 70, 0, Math.PI * 2); g.fill();
  // Sand beach.
  g.fillStyle = '#e3cd8f';
  g.beginPath(); g.arc(CENTER, CENTER, SAND_R, 0, Math.PI * 2); g.fill();
  // Grass.
  const grass = g.createRadialGradient(CENTER, CENTER, 100, CENTER, CENTER, ISLAND_R);
  grass.addColorStop(0, '#5da24a');
  grass.addColorStop(0.7, '#54984a');
  grass.addColorStop(1, '#4c8a44');
  g.fillStyle = grass;
  g.beginPath(); g.arc(CENTER, CENTER, ISLAND_R, 0, Math.PI * 2); g.fill();

  // Grass patches and sand speckles.
  for (let i = 0; i < 900; i++) {
    const a = seedRng.range(0, Math.PI * 2);
    const r = Math.sqrt(seedRng.next()) * (ISLAND_R - 30);
    const x = CENTER + Math.cos(a) * r, y = CENTER + Math.sin(a) * r;
    g.fillStyle = seedRng.pick(['#67ad55', '#4f8f43', '#6db35c', '#578f47']);
    g.globalAlpha = 0.35;
    g.beginPath(); g.arc(x, y, seedRng.range(8, 30), 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
  for (let i = 0; i < 260; i++) {
    const a = seedRng.range(0, Math.PI * 2);
    const r = ISLAND_R + seedRng.range(0, SAND_R - ISLAND_R);
    const x = CENTER + Math.cos(a) * r, y = CENTER + Math.sin(a) * r;
    g.fillStyle = seedRng.pick(['#d9c184', '#ecd9a4', '#cdb274']);
    g.globalAlpha = 0.5;
    g.beginPath(); g.arc(x, y, seedRng.range(2, 6), 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
  return c;
}

// ---- small drawing helpers ------------------------------------------------
function circle(g, x, y, r, fill) {
  g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
}
function poly(g, pts, fill) {
  g.fillStyle = fill; g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath(); g.fill();
}
function bar(g, x, y, w, h, frac, fill, bg = 'rgba(0,0,0,0.55)') {
  g.fillStyle = bg; g.fillRect(x, y, w, h);
  g.fillStyle = fill; g.fillRect(x + 1, y + 1, (w - 2) * clamp(frac, 0, 1), h - 2);
  g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 1;
  g.strokeRect(x + 0.5, y + 0.5, w, h);
}

// ---- entities -------------------------------------------------------------
function drawNode(g, n, time) {
  const s = n.size;
  const sway = Math.sin(time * 1.3 + n.phase) * 2;
  if (n.kind === NODE.TREE) {
    g.fillStyle = '#6b4a2b';
    g.fillRect(n.x - 4 * s, n.y - 6 * s, 8 * s, 22 * s);
    g.fillStyle = '#2f6b2a';
    circle(g, n.x + sway, n.y - 26 * s, 20 * s, '#2f6b2a');
    circle(g, n.x - 12 * s + sway, n.y - 14 * s, 14 * s, '#3a7d33');
    circle(g, n.x + 12 * s + sway, n.y - 14 * s, 14 * s, '#2a6125');
    if (n.hp < n.maxHp) bar(g, n.x - 16, n.y - 52 * s, 32, 5, n.hp / n.maxHp, '#ffd34d');
  } else if (n.kind === NODE.ROCK) {
    g.fillStyle = '#8d8d94';
    poly(g, [[n.x - 18 * s, n.y + 8 * s], [n.x - 10 * s, n.y - 14 * s], [n.x + 8 * s, n.y - 16 * s], [n.x + 18 * s, n.y + 6 * s], [n.x + 6 * s, n.y + 12 * s], [n.x - 10 * s, n.y + 12 * s]], '#8d8d94');
    g.fillStyle = '#a9a9b0';
    poly(g, [[n.x - 10 * s, n.y - 14 * s], [n.x + 8 * s, n.y - 16 * s], [n.x + 2 * s, n.y - 4 * s]], '#a9a9b0');
    if (n.hp < n.maxHp) bar(g, n.x - 16, n.y - 26 * s, 32, 5, n.hp / n.maxHp, '#ffd34d');
  } else if (n.kind === NODE.BUSH) {
    g.fillStyle = '#2e7d32';
    circle(g, n.x, n.y - 6, 16 * s, '#2e7d32');
    circle(g, n.x - 10 * s, n.y - 2, 11 * s, '#388e3c');
    circle(g, n.x + 10 * s, n.y - 2, 11 * s, '#2a6b2e');
    g.fillStyle = '#e53935';
    circle(g, n.x - 6 * s, n.y - 12, 3.5, '#e53935');
    circle(g, n.x + 7 * s, n.y - 8, 3.5, '#ff5252');
    circle(g, n.x + 1 * s, n.y - 16, 3, '#ef5350');
  } else if (n.kind === NODE.FIBER) {
    g.strokeStyle = '#d9c24a'; g.lineWidth = 2.5;
    for (let i = -2; i <= 2; i++) {
      g.beginPath();
      g.moveTo(n.x + i * 5 * s, n.y + 4);
      g.quadraticCurveTo(n.x + i * 6 * s + sway, n.y - 10 * s, n.x + i * 8 * s + sway, n.y - 18 * s);
      g.stroke();
    }
  }
}

function drawStructure(g, s, time) {
  if (s.kind === 'campfire') {
    g.fillStyle = '#7a7a80';
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      circle(g, s.x + Math.cos(a) * 20, s.y + Math.sin(a) * 14, 5, '#7a7a80');
    }
    if (s.lit) {
      const fl = 1 + Math.sin(time * 9 + s.x) * 0.12;
      g.fillStyle = '#ff7a1a';
      poly(g, [[s.x - 10 * fl, s.y + 6], [s.x, s.y - 22 * fl], [s.x + 10 * fl, s.y + 6]], '#ff7a1a');
      g.fillStyle = '#ffd34d';
      poly(g, [[s.x - 6 * fl, s.y + 6], [s.x, s.y - 13 * fl], [s.x + 6 * fl, s.y + 6]], '#ffd34d');
    }
  } else if (s.kind === 'shelter') {
    g.fillStyle = '#8a6b45';
    poly(g, [[s.x - 34, s.y + 16], [s.x, s.y - 30], [s.x + 34, s.y + 16]], '#8a6b45');
    g.fillStyle = '#a97f52';
    poly(g, [[s.x - 34, s.y + 16], [s.x, s.y - 30], [s.x - 4, s.y + 16]], '#a97f52');
    g.fillStyle = '#3a2c1c';
    poly(g, [[s.x - 9, s.y + 16], [s.x, s.y - 4], [s.x + 9, s.y + 16]], '#3a2c1c');
    g.strokeStyle = '#5d4429'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(s.x - 40, s.y + 16); g.lineTo(s.x + 40, s.y + 16); g.stroke();
  }
}

function drawWolf(g, w, time) {
  const bob = Math.sin(time * 10 + w.phase) * 1.5;
  const flash = w.flash > 0;
  g.save();
  g.translate(w.x, w.y + bob);
  g.fillStyle = flash ? '#ffffff' : '#6e6e78';
  // tail, body, head, ears
  g.beginPath(); g.moveTo(-16, -2); g.lineTo(-28, -8); g.lineTo(-26, 2); g.closePath(); g.fill();
  g.beginPath(); g.ellipse(0, 0, 20, 11, 0, 0, Math.PI * 2); g.fill();
  circle(g, 20, -6, 10, flash ? '#ffffff' : '#7d7d88');
  poly(g, [[14, -14], [18, -24], [22, -13]], flash ? '#ffffff' : '#7d7d88');
  poly(g, [[22, -14], [26, -24], [29, -13]], flash ? '#ffffff' : '#7d7d88');
  g.fillStyle = '#1c1c22';
  circle(g, 24, -8, 2.2, '#1c1c22');
  g.fillStyle = '#e8e8ec';
  circle(g, 30, -4, 3, '#e8e8ec');
  // legs
  g.strokeStyle = flash ? '#ffffff' : '#5a5a64'; g.lineWidth = 4;
  const run = Math.sin(time * 12 + w.phase) * 5;
  g.beginPath(); g.moveTo(-12, 8); g.lineTo(-12 + run, 18); g.stroke();
  g.beginPath(); g.moveTo(10, 8); g.lineTo(10 - run, 18); g.stroke();
  g.restore();
}

function drawPlayer(g, p, time) {
  const bob = p.moving ? Math.sin(time * 11) * 2 : Math.sin(time * 2) * 0.8;
  const hurt = p.hurtCd > 0 && Math.floor(time * 12) % 2 === 0;
  g.save();
  g.translate(p.x, p.y + bob);
  if (hurt) g.globalAlpha = 0.55;
  // shadow
  g.fillStyle = 'rgba(0,0,0,0.28)';
  g.beginPath(); g.ellipse(0, 16 - bob, 14, 5, 0, 0, Math.PI * 2); g.fill();
  // cloak body
  g.fillStyle = '#7a4a21';
  poly(g, [[-11, 14], [-8, -8], [8, -8], [11, 14]], '#7a4a21');
  g.fillStyle = '#5d3717';
  g.fillRect(-11, 8, 22, 6);
  // head + hood
  circle(g, 0, -14, 9, '#e8b98a');
  g.fillStyle = '#7a4a21';
  g.beginPath(); g.arc(0, -15, 10.5, Math.PI * 0.95, Math.PI * 2.05); g.fill();
  // eyes look along facing
  const ex = Math.cos(p.facing) * 3, ey = Math.sin(p.facing) * 2;
  g.fillStyle = '#1c1c22';
  circle(g, -3 + ex, -14 + ey, 1.6, '#1c1c22');
  circle(g, 3 + ex, -14 + ey, 1.6, '#1c1c22');
  // axe in hand, angled by swing
  const sw = p.swing > 0 ? Math.sin((p.swing / 0.3) * Math.PI) * -1.2 : 0;
  const ax = Math.cos(p.facing + sw) * 16, ay = Math.sin(p.facing + sw) * 16;
  g.strokeStyle = '#6b4a2b'; g.lineWidth = 3.5;
  g.beginPath(); g.moveTo(6, 2); g.lineTo(6 + ax, 2 + ay); g.stroke();
  g.fillStyle = '#b9bec7';
  g.beginPath(); g.arc(6 + ax, 2 + ay, 6, 0, Math.PI * 2); g.fill();
  // torch glow handled by the light pass; draw the flame
  if (p.hasTorch && p.torchLit) {
    g.fillStyle = '#ff7a1a';
    circle(g, -12, -6 + Math.sin(time * 9) * 1.5, 5, '#ff7a1a');
    g.fillStyle = '#ffd34d';
    circle(g, -12, -7 + Math.sin(time * 9) * 1.5, 2.8, '#ffd34d');
  }
  g.restore();
  // gather progress ring
  if (p.gatherTarget && p.gatherProg > 0) {
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 4;
    g.beginPath(); g.arc(p.x, p.y - 30, 12, -Math.PI / 2, -Math.PI / 2 + p.gatherProg * Math.PI * 2); g.stroke();
  }
}

// ---- HUD ------------------------------------------------------------------
function fmtClock(day, t) {
  const mins = Math.floor(t * 24 * 60);
  const h = Math.floor(mins / 60), m = mins % 60;
  return `Day ${day} · ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function drawHud(g, s) {
  const p = s.player;
  g.save();
  g.font = '600 15px system-ui, sans-serif';
  // Top-left vitals.
  g.fillStyle = 'rgba(0,0,0,0.45)';
  g.fillRect(14, 12, 250, 64);
  g.fillStyle = '#fff'; g.fillText('❤ HEALTH', 24, 32);
  bar(g, 110, 20, 140, 14, p.hp / p.maxHp, p.hp > 30 ? '#e53935' : '#ff7043');
  g.fillStyle = '#fff'; g.fillText('🍖 HUNGER', 24, 58);
  bar(g, 110, 46, 140, 14, p.hunger / p.maxHunger, '#ff9800');
  // Top-centre day clock.
  g.fillStyle = 'rgba(0,0,0,0.45)';
  g.fillRect(VIEW_W / 2 - 130, 12, 260, 40);
  g.fillStyle = '#fff'; g.textAlign = 'center';
  g.fillText(fmtClock(s.day, s.timeOfDay), VIEW_W / 2, 28);
  const dialX = VIEW_W / 2, dialY = 44, dialR = 5;
  g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 2;
  g.beginPath(); g.arc(dialX, dialY, 12, 0, Math.PI * 2); g.stroke();
  const da = s.timeOfDay * Math.PI * 2 - Math.PI / 2;
  g.fillStyle = isNight(s.timeOfDay) ? '#cfd8ff' : '#ffd34d';
  circle(g, dialX + Math.cos(da) * 12, dialY + Math.sin(da) * 12, 4, isNight(s.timeOfDay) ? '#cfd8ff' : '#ffd34d');
  g.textAlign = 'left';
  // Top-right inventory.
  const inv = [
    ['🪵', p.inv.wood], ['🪨', p.inv.stone], ['🫐', p.inv.berry],
    ['🌾', p.inv.fiber], ['🥩', p.inv.meat], ['🍖', p.inv.cooked],
  ];
  g.fillStyle = 'rgba(0,0,0,0.45)';
  g.fillRect(VIEW_W - 268, 12, 254, 40);
  g.fillStyle = '#fff'; g.font = '600 16px system-ui, sans-serif';
  inv.forEach(([icon, n], i) => {
    g.fillText(`${icon}${n}`, VIEW_W - 258 + i * 42, 38);
  });
  // Objective line.
  g.font = '600 14px system-ui, sans-serif';
  g.fillStyle = 'rgba(0,0,0,0.45)';
  const obj = s.day > GOAL_DAYS ? 'You survived!' : `Survive ${GOAL_DAYS} nights — night ${s.day} ${isNight(s.timeOfDay) ? 'is here: get to the fire!' : 'is coming: build a campfire (Q)'}`;
  const ow = g.measureText(obj).width + 20;
  g.fillRect(VIEW_W / 2 - ow / 2, 58, ow, 24);
  g.fillStyle = '#ffe082'; g.textAlign = 'center';
  g.fillText(obj, VIEW_W / 2, 75);
  g.textAlign = 'left';
  // Craft hints, bottom-left.
  g.font = '13px system-ui, sans-serif';
  const hints = [
    ['Q', 'Campfire', RECIPES.campfire, s.world.structures.some((x) => x.kind === 'campfire')],
    ['R', 'Shelter', RECIPES.shelter, s.world.structures.some((x) => x.kind === 'shelter')],
    ['T', 'Spear', RECIPES.spear, p.hasSpear],
    ['Y', 'Torch', RECIPES.torch, p.hasTorch],
  ];
  let hy = VIEW_H - 92;
  g.fillStyle = 'rgba(0,0,0,0.45)';
  g.fillRect(14, hy - 16, 250, 96);
  g.fillStyle = '#fff';
  hints.forEach(([key, name, rec, owned]) => {
    const cost = Object.entries(rec).filter(([k]) => k !== 'label').map(([k, v]) => `${v}${k[0].toUpperCase()}`).join(' ');
    const afford = owned || Object.entries(rec).every(([k, v]) => k === 'label' || (p.inv[k] ?? 0) >= v);
    g.fillStyle = owned ? '#9e9e9e' : afford ? '#a5d6a7' : '#fff';
    g.fillText(owned ? `✓ ${name}` : `[${key}] ${name} — ${cost}`, 24, hy);
    hy += 20;
  });
  // Controls, bottom-right.
  g.font = '12px system-ui, sans-serif';
  g.fillStyle = 'rgba(0,0,0,0.45)';
  g.fillRect(VIEW_W - 264, VIEW_H - 66, 250, 52);
  g.fillStyle = '#ddd';
  g.fillText('WASD move · E gather · Space attack', VIEW_W - 254, VIEW_H - 46);
  g.fillText('F eat · P pause · H help', VIEW_W - 254, VIEW_H - 26);
  g.restore();
}

// ---- toasts / popups --------------------------------------------------------
function drawToasts(g, s, dt) {
  g.save();
  g.font = '600 14px system-ui, sans-serif';
  g.textAlign = 'center';
  let y = VIEW_H - 110;
  for (const t of s.toasts.slice(-4)) {
    const a = clamp(t.life / 0.6, 0, 1);
    g.globalAlpha = a;
    g.fillStyle = t.tone === 'bad' ? 'rgba(183,28,28,0.9)' : t.tone === 'good' ? 'rgba(46,125,50,0.9)' : 'rgba(0,0,0,0.75)';
    const w = g.measureText(t.text).width + 24;
    g.fillRect(VIEW_W / 2 - w / 2, y - 16, w, 22);
    g.fillStyle = '#fff';
    g.fillText(t.text, VIEW_W / 2, y);
    y -= 26;
  }
  g.restore();
}

// ---- screens ---------------------------------------------------------------
function overlay(g, alpha = 0.62) {
  g.fillStyle = `rgba(6,10,24,${alpha})`;
  g.fillRect(0, 0, VIEW_W, VIEW_H);
}
function bigText(g, text, y, size, color = '#fff') {
  g.font = `800 ${size}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.fillStyle = color;
  g.fillText(text, VIEW_W / 2, y);
  g.textAlign = 'left';
}
function midText(g, text, y, size = 18, color = '#e8e8e8') {
  g.font = `500 ${size}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.fillStyle = color;
  g.fillText(text, VIEW_W / 2, y);
  g.textAlign = 'left';
}

function drawTitle(g, s) {
  overlay(g, 0.55);
  bigText(g, '🔥 EMBER ISLE', 200, 64, '#ffb74d');
  midText(g, 'A survival game — gather by day, survive the wolves by night', 245, 20, '#ffe0b2');
  midText(g, `Survive ${GOAL_DAYS} nights. Build a campfire, cook your food, raise a shelter.`, 280, 17);
  const lines = [
    'WASD / Arrows — move',
    'E — chop, mine, pick, cook at the fire',
    'SPACE — swing your axe    F — eat    Q — campfire    R — shelter',
    'T — spear    Y — torch    P — pause    H — help',
  ];
  lines.forEach((l, i) => midText(g, l, 340 + i * 28, 16, '#cfd8dc'));
  const pulse = 0.65 + Math.sin(s.elapsed * 3) * 0.35;
  g.globalAlpha = pulse;
  bigText(g, 'Press ENTER to land on the isle', 500, 24, '#fff');
  g.globalAlpha = 1;
  midText(g, 'A complete original game — no network, no accounts, just you and the island.', 560, 14, '#90a4ae');
}

function drawPause(g) {
  overlay(g, 0.6);
  bigText(g, 'PAUSED', 300, 48);
  midText(g, 'Press P to keep surviving · H for help', 350, 18);
}

function drawHelp(g) {
  overlay(g, 0.72);
  bigText(g, 'HOW TO SURVIVE', 120, 40, '#ffb74d');
  const lines = [
    '• Trees give wood, rocks give stone, bushes give berries, tall grass gives fiber.',
    '• Hold E beside a resource to work it. SPACE swings your axe — it harvests too.',
    '• Q builds a campfire (5 wood + 3 stone). Its light keeps wolves away and heals you.',
    '• R builds a shelter (10 wood + 6 fiber). Stand by it at night and press R to sleep to dawn.',
    '• Wolves come at night — 1 on night one, one more each night. A spear (T) hits harder.',
    '• Cook meat at the fire: stand close and press E. Cooked food heals much more.',
    '• Eat with F. Hunger empty drains health. Survive to the dawn of day 6 to win.',
  ];
  lines.forEach((l, i) => {
    g.font = '500 17px system-ui, sans-serif';
    g.textAlign = 'left'; g.fillStyle = '#e8e8e8';
    g.fillText(l, 130, 180 + i * 34);
  });
  midText(g, 'Press H to close', 480, 16, '#90a4ae');
}

function drawEnd(g, s, won) {
  overlay(g, 0.66);
  if (won) {
    bigText(g, '☀️ YOU SURVIVED!', 190, 56, '#ffd34d');
    midText(g, `Five nights on Ember Isle — the dawn of day 6 is yours.`, 235, 19);
  } else {
    bigText(g, '💀 THE ISLE CLAIMS YOU', 190, 52, '#ef5350');
    midText(g, s.cause || 'Your journey ends here.', 235, 19);
  }
  const p = s.player;
  const rows = [
    `Days survived: ${Math.min(s.day, GOAL_DAYS)} of ${GOAL_DAYS}`,
    `Wood ${p.gathered.wood} · Stone ${p.gathered.stone} · Berries ${p.gathered.berry} · Fiber ${p.gathered.fiber}`,
    `Wolves slain: ${p.wolvesSlain} · Things crafted: ${p.crafted} · Meals eaten: ${p.eaten}`,
  ];
  rows.forEach((r, i) => midText(g, r, 300 + i * 30, 18));
  const pulse = 0.65 + Math.sin(s.elapsed * 3) * 0.35;
  g.globalAlpha = pulse;
  bigText(g, 'Press R to try again', 430, 22, '#fff');
  g.globalAlpha = 1;
}

// ---- main render ------------------------------------------------------------
export function render(g, s) {
  const p = s.player;
  // Camera follows the player, clamped to the world.
  const camX = clamp(p.x - VIEW_W / 2, 0, WORLD - VIEW_W);
  const camY = clamp(p.y - VIEW_H / 2, 0, WORLD - VIEW_H);

  g.save();
  g.clearRect(0, 0, VIEW_W, VIEW_H);
  g.translate(-camX, -camY);

  // Terrain.
  g.drawImage(s.terrain, 0, 0);

  // Animated shore waves.
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const rr = SAND_R + 8 + i * 16 + Math.sin(s.elapsed * 0.7 + i * 2) * 5;
    g.beginPath(); g.arc(CENTER, CENTER, rr, 0, Math.PI * 2); g.stroke();
  }

  // Decor.
  for (const d of s.world.decor) {
    if (d.kind === 'tuft') {
      g.strokeStyle = '#4c8a44'; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(d.x - 3, d.y); g.lineTo(d.x - 4, d.y - 7 * d.s); g.stroke();
      g.beginPath(); g.moveTo(d.x + 3, d.y); g.lineTo(d.x + 4, d.y - 7 * d.s); g.stroke();
    } else if (d.kind === 'flower') {
      circle(g, d.x, d.y, 3, '#ff8fb3');
      circle(g, d.x + 2, d.y - 2, 2, '#fff176');
    } else {
      circle(g, d.x, d.y, 2.5, '#9e9e9e');
    }
  }

  // Structures, nodes, wolves, player — y-sorted for depth.
  const drawables = [];
  for (const st of s.world.structures) drawables.push({ y: st.y, f: () => drawStructure(g, st, s.elapsed) });
  for (const n of s.world.nodes) {
    if (!n.alive) continue;
    drawables.push({ y: n.y, f: () => drawNode(g, n, s.elapsed) });
  }
  for (const w of s.wolves) drawables.push({ y: w.y, f: () => drawWolf(g, w, s.elapsed) });
  drawables.push({ y: p.y, f: () => drawPlayer(g, p, s.elapsed) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.f();

  // Particles.
  for (const pt of s.particles) {
    g.globalAlpha = clamp(pt.life / pt.max, 0, 1);
    circle(g, pt.x, pt.y, pt.r, pt.color);
  }
  g.globalAlpha = 1;

  // Floating popups.
  g.font = '700 15px system-ui, sans-serif';
  g.textAlign = 'center';
  for (const pp of s.popups) {
    g.globalAlpha = clamp(pp.life / 0.5, 0, 1);
    g.fillStyle = pp.tone === 'bad' ? '#ff8a80' : pp.tone === 'hit' ? '#fff176' : '#c8e6c9';
    g.fillText(pp.text, pp.x, pp.y - (1 - pp.life / pp.max) * 24);
  }
  g.globalAlpha = 1;
  g.textAlign = 'left';

  // Night darkness + fire/torch glow.
  const light = lightLevel(s.timeOfDay);
  if (light < 1) {
    g.fillStyle = `rgba(7,11,38,${(1 - light) * 0.74})`;
    g.fillRect(camX, camY, VIEW_W, VIEW_H);
    g.save();
    g.globalCompositeOperation = 'lighter';
    const glows = [];
    for (const st of s.world.structures) {
      if (st.kind === 'campfire' && st.lit) glows.push([st.x, st.y, 190, 0.55]);
    }
    if (p.hasTorch && p.torchLit) glows.push([p.x, p.y, 130, 0.4]);
    for (const [x, y, r, a] of glows) {
      const grad = g.createRadialGradient(x, y, 8, x, y, r);
      grad.addColorStop(0, `rgba(255,170,60,${a})`);
      grad.addColorStop(1, 'rgba(255,170,60,0)');
      g.fillStyle = grad;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    g.restore();
    // Moon.
    if (isNight(s.timeOfDay)) {
      circle(g, camX + VIEW_W - 110, camY + 90, 26, '#e8ecff');
      circle(g, camX + VIEW_W - 120, camY + 82, 6, '#c5cae9');
      circle(g, camX + VIEW_W - 100, camY + 98, 4, '#c5cae9');
    }
  }
  // Dusk/dawn warmth.
  if (isDusk(s.timeOfDay)) {
    g.fillStyle = 'rgba(255,120,40,0.10)';
    g.fillRect(camX, camY, VIEW_W, VIEW_H);
  }

  g.restore();

  // Screen-space layers.
  if (s.mode === 'play' || s.mode === 'pause' || s.mode === 'help') {
    drawHud(g, s);
    drawToasts(g, s);
    if (s.mode === 'pause') drawPause(g);
    if (s.mode === 'help') drawHelp(g);
  } else if (s.mode === 'title') {
    drawTitle(g, s);
  } else if (s.mode === 'over') {
    drawHud(g, s);
    drawEnd(g, s, false);
  } else if (s.mode === 'win') {
    drawHud(g, s);
    drawEnd(g, s, true);
  }
}
