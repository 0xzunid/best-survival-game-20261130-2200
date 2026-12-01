// player.js — the survivor: movement, gathering, crafting, eating, fighting.
// All numbers are tuned for a 90-second day: a day of gathering, a night
// of wolves, and a reason to build before dark.
import { clamp, dist2 } from './rng.js';
import { clampToIsland, nearestNode, hitNode, NODE } from './world.js';

export const PLAYER_SPEED = 205;      // px per second
export const INTERACT_RANGE = 74;     // px to a node
export const ATTACK_RANGE = 88;       // px axe reach (112 with spear)
export const ATTACK_ARC = 1.15;       // radians either side of facing
export const DAY_LEN = 90;            // seconds per full day
export const DAY_FRACTION = 0.62;     // share of the day that is daylight
export const GOAL_DAYS = 5;           // survive this many nights to win

export const RECIPES = {
  campfire: { wood: 5, stone: 3, label: 'Campfire' },
  shelter: { wood: 10, fiber: 6, label: 'Shelter' },
  spear: { wood: 3, stone: 2, label: 'Spear' },
  torch: { wood: 2, fiber: 1, label: 'Torch' },
};

export function makePlayer() {
  return {
    x: 1200, y: 1500,           // spawn south of centre
    vx: 0, vy: 0,
    facing: -Math.PI / 2,        // up
    moving: false,
    hp: 100, maxHp: 100,
    hunger: 100, maxHunger: 100,
    inv: { wood: 0, stone: 0, berry: 0, fiber: 0, meat: 0, cooked: 0 },
    hasSpear: false,
    hasTorch: false,
    torchLit: false,
    swing: 0,                    // axe swing animation timer
    swingCd: 0,
    hurtCd: 0,                   // brief invulnerability after a bite
    gatherCd: 0,
    gatherTarget: null,
    gatherProg: 0,
    gathered: { wood: 0, stone: 0, berry: 0, fiber: 0, meat: 0 },
    crafted: 0,
    wolvesSlain: 0,
    eaten: 0,
  };
}

export function canAfford(inv, recipe) {
  return Object.entries(recipe).every(([k, v]) => k === 'label' || (inv[k] ?? 0) >= v);
}

export function payFor(inv, recipe) {
  for (const [k, v] of Object.entries(recipe)) {
    if (k !== 'label') inv[k] -= v;
  }
}

// Craft a structure/item at the player's feet. Returns a message or null.
export function craft(player, world, kind, time) {
  const recipe = RECIPES[kind];
  if (!recipe) return null;
  if (kind === 'spear' && player.hasSpear) return 'Already carrying a spear';
  if (kind === 'torch' && player.hasTorch) return 'Already carrying a torch';
  if (kind === 'campfire' && world.structures.some((s) => s.kind === 'campfire')) {
    return 'One campfire is enough — tend it';
  }
  if (kind === 'shelter' && world.structures.some((s) => s.kind === 'shelter')) {
    return 'Shelter already built';
  }
  if (!canAfford(player.inv, recipe)) {
    const missing = Object.entries(recipe)
      .filter(([k, v]) => k !== 'label' && (player.inv[k] ?? 0) < v)
      .map(([k, v]) => `${v - (player.inv[k] ?? 0)} ${k}`).join(', ');
    return `Need ${missing} for ${recipe.label}`;
  }
  payFor(player.inv, recipe);
  player.crafted++;
  if (kind === 'spear') { player.hasSpear = true; return 'Spear crafted — longer reach, harder hits'; }
  if (kind === 'torch') { player.hasTorch = true; player.torchLit = true; return 'Torch lit — wolves hate the light'; }
  const s = { kind, x: player.x + Math.cos(player.facing) * 46, y: player.y + Math.sin(player.facing) * 46, lit: kind === 'campfire', born: time };
  world.structures.push(s);
  return kind === 'campfire'
    ? 'Campfire built — its light keeps wolves away'
    : 'Shelter built — sleep here at night to skip to dawn';
}

// Eat the best food on hand: cooked meat > cooked berry > raw berry.
export function eat(player) {
  const inv = player.inv;
  if (inv.cooked > 0) {
    inv.cooked--; player.hunger = clamp(player.hunger + 42, 0, 100);
    player.hp = clamp(player.hp + 22, 0, 100); player.eaten++;
    return 'Ate cooked meat (+42 food, +22 health)';
  }
  if (inv.berry > 0) {
    inv.berry--; player.hunger = clamp(player.hunger + 16, 0, 100);
    player.hp = clamp(player.hp + 7, 0, 100); player.eaten++;
    return 'Ate berries (+16 food, +7 health)';
  }
  return 'No food — pick berries from bushes';
}

// Cook raw meat at a lit campfire (press E near the fire while carrying meat).
export function cookAtFire(player, fire) {
  if (!fire || fire.kind !== 'campfire' || !fire.lit) return null;
  if (player.inv.meat <= 0) return null;
  const n = player.inv.meat;
  player.inv.meat = 0;
  player.inv.cooked += n;
  return `Cooked ${n} meat at the campfire`;
}

export function nearestFire(world, x, y, range = 130) {
  let best = null, bestD = range * range;
  for (const s of world.structures) {
    if (s.kind !== 'campfire') continue;
    const d = dist2(x, y, s.x, s.y);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
}

export function nearestShelter(world, x, y, range = 130) {
  for (const s of world.structures) {
    if (s.kind === 'shelter' && dist2(x, y, s.x, s.y) < range * range) return s;
  }
  return null;
}

// One simulation step for the player. `input` carries the pressed keys.
// Returns an array of event objects the main loop turns into popups/sounds.
export function stepPlayer(player, world, input, dt, events) {
  // Movement.
  let mx = 0, my = 0;
  if (input.left) mx -= 1;
  if (input.right) mx += 1;
  if (input.up) my -= 1;
  if (input.down) my += 1;
  const moving = mx !== 0 || my !== 0;
  player.moving = moving;
  if (moving) {
    const len = Math.hypot(mx, my);
    mx /= len; my /= len;
    player.facing = Math.atan2(my, mx);
    const nx = player.x + mx * PLAYER_SPEED * dt;
    const ny = player.y + my * PLAYER_SPEED * dt;
    const c = clampToIsland(nx, ny);
    player.x = c.x; player.y = c.y;
  }

  // Timers.
  player.swing = Math.max(0, player.swing - dt);
  player.swingCd = Math.max(0, player.swingCd - dt);
  player.hurtCd = Math.max(0, player.hurtCd - dt);
  player.gatherCd = Math.max(0, player.gatherCd - dt);

  // Hunger drains; starvation hurts.
  player.hunger = clamp(player.hunger - dt * (100 / 165), 0, 100);
  if (player.hunger <= 0) {
    player.hp = clamp(player.hp - dt * 2.2, 0, 100);
    player.starveToast = (player.starveToast ?? 0) - dt;
    if (player.starveToast <= 0) {
      player.starveToast = 4;
      events.push({ type: 'toast', text: 'Starving! Eat something', tone: 'bad' });
    }
  }

  // Campfire warmth slowly heals when standing in its light.
  const fire = nearestFire(world, player.x, player.y, 150);
  if (fire) player.hp = clamp(player.hp + dt * 1.1, 0, 100);

  // Gathering: hold E near a node; progress fills, then a hit lands.
  const node = nearestNode(world, player.x, player.y, INTERACT_RANGE);
  if (input.interact && node && player.gatherCd <= 0) {
    if (player.gatherTarget !== node) { player.gatherTarget = node; player.gatherProg = 0; }
    const need = node.kind === NODE.BUSH || node.kind === NODE.FIBER ? 0.45 : 0.8;
    player.gatherProg += dt / need;
    if (player.gatherProg >= 1) {
      const { gained, depleted } = hitNode(node);
      for (const [k, v] of Object.entries(gained)) {
        player.inv[k] = (player.inv[k] ?? 0) + v;
        player.gathered[k] = (player.gathered[k] ?? 0) + v;
        events.push({ type: 'popup', x: node.x, y: node.y - 20, text: `+${v} ${k}`, tone: 'good' });
      }
      if (depleted) {
        events.push({ type: 'toast', text: node.kind === NODE.TREE ? 'Tree felled' : node.kind === NODE.ROCK ? 'Rock broken' : 'Picked clean', tone: 'info' });
      }
      player.gatherProg = 0;
      player.gatherCd = 0.18;
      player.swing = 0.25;
    }
  } else {
    player.gatherTarget = null;
    player.gatherProg = 0;
  }
  return events;
}

// Axe swing: hits nodes and wolves in front of the player.
export function swingAxe(player, world, wolves, events) {
  if (player.swingCd > 0) return;
  player.swingCd = 0.42;
  player.swing = 0.3;
  const range = player.hasSpear ? 118 : ATTACK_RANGE;
  const dmg = player.hasSpear ? 2 : 1;
  let hitAny = false;
  for (const w of wolves) {
    if (w.hp <= 0) continue;
    const d = Math.hypot(w.x - player.x, w.y - player.y);
    if (d > range) continue;
    const a = Math.atan2(w.y - player.y, w.x - player.x);
    let diff = Math.abs(a - player.facing);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff > ATTACK_ARC) continue;
    w.hp -= dmg;
    w.flash = 0.18;
    w.x += Math.cos(a) * 26; w.y += Math.sin(a) * 26;
    events.push({ type: 'popup', x: w.x, y: w.y - 18, text: `-${dmg}`, tone: 'hit' });
    hitAny = true;
    if (w.hp <= 0) {
      player.wolvesSlain++;
      player.inv.meat = (player.inv.meat ?? 0) + 2;
      player.gathered.meat = (player.gathered.meat ?? 0) + 2;
      events.push({ type: 'toast', text: 'Wolf down — +2 meat (cook it at the fire)', tone: 'good' });
      events.push({ type: 'popup', x: w.x, y: w.y - 34, text: '+2 meat', tone: 'good' });
    }
  }
  if (!hitAny) {
    // A swing at a tree or rock also harvests it (faster than holding E).
    const node = nearestNode(world, player.x, player.y, range);
    if (node) {
      const { gained, depleted } = hitNode(node);
      for (const [k, v] of Object.entries(gained)) {
        player.inv[k] = (player.inv[k] ?? 0) + v;
        player.gathered[k] = (player.gathered[k] ?? 0) + v;
        events.push({ type: 'popup', x: node.x, y: node.y - 20, text: `+${v} ${k}`, tone: 'good' });
      }
      if (depleted) events.push({ type: 'toast', text: node.kind === NODE.TREE ? 'Tree felled' : 'Rock broken', tone: 'info' });
    }
  }
}
