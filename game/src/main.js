// main.js — Ember Isle bootstrap, game loop, input, day cycle, win/lose.
// A complete original survival game: gather by day, survive wolves by
// night, build a campfire and a shelter, and live to the dawn of day 6.
import { makeRng, clamp } from './rng.js';
import { makeWorld, dawnRegrow, CENTER } from './world.js';
import { makePlayer, stepPlayer, swingAxe, craft, eat, cookAtFire, nearestFire, nearestShelter, DAY_LEN, DAY_FRACTION, GOAL_DAYS } from './player.js';
import { spawnNightWolves, stepWolves } from './wolves.js';
import { render, buildTerrain, lightLevel, isNight, VIEW_W, VIEW_H } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const SEED = Number(params.get('seed') || '1') || 1;
const SHOT = params.get('shot') || '';
const TEST = params.get('test') === '1';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const rng = makeRng(SEED);
const world = makeWorld(SEED);
const terrainRng = makeRng(SEED * 7919 + 13);
const terrain = buildTerrain(world, terrainRng);

const state = {
  mode: 'title',
  world, terrain,
  player: makePlayer(),
  wolves: [],
  day: 1,
  timeOfDay: 0.08,
  elapsed: 0,
  toasts: [],
  popups: [],
  particles: [],
  cause: null,
  nightSpawned: false,
  rng,
  seed: SEED,
};

const input = { up: false, down: false, left: false, right: false, interact: false };
const keys = {};

function toast(text, tone = 'info') {
  state.toasts.push({ text, tone, life: 3 });
  if (state.toasts.length > 5) state.toasts.shift();
}
function burst(x, y, color, n = 8) {
  for (let i = 0; i < n; i++) {
    const a = rng.range(0, Math.PI * 2);
    const sp = rng.range(30, 90);
    state.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20,
      r: rng.range(2, 4.5), color, life: rng.range(0.4, 0.8), max: 0.8,
    });
  }
}

function handleEvents(events) {
  for (const e of events) {
    if (e.type === 'toast') toast(e.text, e.tone);
    else if (e.type === 'popup') state.popups.push({ ...e, life: 1, max: 1 });
  }
}

function startGame() {
  const keepWorld = state.mode === 'title' && state.day === 1 && state.elapsed < 1;
  if (!keepWorld) {
    // Fresh run: regenerate the island from the same seed.
    const fresh = makeWorld(SEED);
    state.world.nodes = fresh.nodes;
    state.world.decor = fresh.decor;
    state.world.structures = [];
    state.player = makePlayer();
    state.wolves = [];
    state.day = 1;
    state.timeOfDay = 0.08;
    state.nightSpawned = false;
    state.cause = null;
  }
  state.toasts = [];
  state.popups = [];
  state.particles = [];
  state.mode = 'play';
  toast('Day 1 — gather wood, stone and berries before dark', 'info');
}

function endGame(won, cause) {
  state.mode = won ? 'win' : 'over';
  state.cause = cause || null;
  state.wolves = [];
}

function sleepToDawn() {
  const shelter = nearestShelter(state.world, state.player.x, state.player.y, 150);
  if (!shelter) { toast('No shelter nearby — build one with R', 'bad'); return; }
  if (!isNight(state.timeOfDay)) { toast('Sleep at night, when the wolves are out', 'info'); return; }
  state.player.hp = clamp(state.player.hp + 30, 0, 100);
  state.player.hunger = clamp(state.player.hunger - 12, 0, 100);
  advanceDay(true);
  toast('You slept through the night — dawn breaks', 'good');
}

function advanceDay(slept) {
  state.day += 1;
  state.timeOfDay = 0.02;
  state.nightSpawned = false;
  state.wolves = [];
  const regrown = dawnRegrow(state.world, state.rng);
  if (state.day > GOAL_DAYS) {
    endGame(true);
    return;
  }
  toast(`Day ${state.day} — the bushes regrew (${regrown} back). ${GOAL_DAYS - state.day + 1} night${GOAL_DAYS - state.day + 1 === 1 ? '' : 's'} to go`, 'info');
}

function tick(dt) {
  state.elapsed += dt;
  const p = state.player;

  if (state.mode !== 'play') {
    // Title / end screens still animate the world behind them.
    if (state.mode === 'title') state.timeOfDay = 0.12;
    return;
  }

  // Day clock.
  const prevT = state.timeOfDay;
  state.timeOfDay += dt / DAY_LEN;
  if (state.timeOfDay >= 1) {
    state.timeOfDay -= 1;
    advanceDay(false);
    if (state.mode !== 'play') return;
  }
  // Nightfall: the wolves arrive.
  if (!state.nightSpawned && prevT < DAY_FRACTION && state.timeOfDay >= DAY_FRACTION) {
    state.nightSpawned = true;
    const pack = spawnNightWolves(state.day, state.rng);
    state.wolves.push(...pack);
    toast(`Night ${state.day} — ${pack.length} ${pack.length === 1 ? 'wolf' : 'wolves'} on the hunt. Get to the fire!`, 'bad');
  }

  const events = [];
  stepPlayer(p, state.world, input, dt, events);
  state.wolves = stepWolves(state.wolves, p, state.world, dt, events);
  handleEvents(events);

  // Death by wolf or starvation.
  if (p.hp <= 0) {
    endGame(false, p.hunger <= 0 ? 'Starved on the island — hunger reached zero.' : 'Torn down by wolves in the dark.');
    return;
  }

  // Toasts / popups / particles age.
  for (const t of state.toasts) t.life -= dt;
  state.toasts = state.toasts.filter((t) => t.life > 0);
  for (const pp of state.popups) pp.life -= dt;
  state.popups = state.popups.filter((pp) => pp.life > 0);
  for (const pt of state.particles) {
    pt.life -= dt;
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 160 * dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
}

function swing() {
  const events = [];
  swingAxe(state.player, state.world, state.wolves, events);
  handleEvents(events);
}

function onKeyDown(e) {
  const k = e.key.toLowerCase();
  keys[k] = true;
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (k === 'arrowup' || k === 'w') input.up = true;
  if (k === 'arrowdown' || k === 's') input.down = true;
  if (k === 'arrowleft' || k === 'a') input.left = true;
  if (k === 'arrowright' || k === 'd') input.right = true;
  if (k === 'e') input.interact = true;

  if (e.repeat) return;
  const p = state.player;
  if (k === 'enter') {
    if (state.mode === 'title') startGame();
    return;
  }
  if (k === ' ') {
    if (state.mode === 'play') swing();
    return;
  }
  if (state.mode !== 'play') {
    if (k === 'r' && (state.mode === 'over' || state.mode === 'win')) startGame();
    return;
  }
  if (k === 'p') { state.mode = 'pause'; return; }
  if (k === 'h') { state.mode = 'help'; return; }
  if (k === 'f') { const m = eat(p); if (m) toast(m, 'good'); return; }
  if (k === 'q' || k === 'r' || k === 't' || k === 'y') {
    if (k === 'r' && nearestShelter(state.world, p.x, p.y, 150) && isNight(state.timeOfDay)) {
      sleepToDawn();
      return;
    }
    const kind = k === 'q' ? 'campfire' : k === 'r' ? 'shelter' : k === 't' ? 'spear' : 'torch';
    const msg = craft(p, state.world, kind, state.elapsed);
    if (msg) toast(msg, msg.startsWith('Need') || msg.startsWith('Already') || msg.startsWith('One') || msg.startsWith('Shelter already') ? 'bad' : 'good');
    return;
  }
  if (k === 'e') {
    // Cooking happens on key press near a fire (gathering is hold-to-work).
    const fire = nearestFire(state.world, p.x, p.y, 130);
    const cooked = cookAtFire(p, fire);
    if (cooked) toast(cooked, 'good');
  }
}

function onKeyUp(e) {
  const k = e.key.toLowerCase();
  keys[k] = false;
  if (k === 'arrowup' || k === 'w') input.up = false;
  if (k === 'arrowdown' || k === 's') input.down = false;
  if (k === 'arrowleft' || k === 'a') input.left = false;
  if (k === 'arrowright' || k === 'd') input.right = false;
  if (k === 'e') input.interact = false;
  if (k === 'p' && state.mode === 'pause') state.mode = 'play';
  if (k === 'h' && state.mode === 'help') state.mode = 'play';
}

addEventListener('keydown', onKeyDown);
addEventListener('keyup', onKeyUp);
canvas.addEventListener('mousedown', (e) => {
  if (state.mode !== 'play') return;
  const rect = canvas.getBoundingClientRect();
  const sx = (e.clientX - rect.left) * (canvas.width / rect.width);
  const sy = (e.clientY - rect.top) * (canvas.height / rect.height);
  // Click to walk toward a point is not implemented; a click swings the axe
  // toward the click instead.
  const p = state.player;
  p.facing = Math.atan2(sy - VIEW_H / 2, sx - VIEW_W / 2);
  swing();
});

// Stage a deterministic screenshot scene, if requested.
if (SHOT) {
  stageShot(state, SHOT, SEED);
  // In shot mode the simulation is frozen, so staged toasts never age.
  state.toasts.forEach((t) => { t.life = 99; });
}

// Main loop with a fixed-step accumulator (deterministic update order).
let last = performance.now();
let acc = 0;
const STEP = 1 / 60;
let frames = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (SHOT) {
    // A staged screenshot scene: animate (flames, sway) but do not simulate,
    // so the scene stays exactly as staged.
    state.elapsed += dt;
  } else {
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 5) {
      tick(STEP);
      acc -= STEP;
      n++;
    }
  }
  render(ctx, state);
  frames++;
  if (SHOT && frames === 2) window.__shotReady = true;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Test hook: only when ?test=1. The playtest drives the real update path.
if (TEST) {
  window.__ember = {
    state,
    input,
    tick,
    startGame,
    craft: (kind) => craft(state.player, state.world, kind, state.elapsed),
    eat: () => eat(state.player),
    swing,
    lightLevel: () => lightLevel(state.timeOfDay),
  };
}
