// world.js — Ember Isle: island generation, resource nodes, dawn regrowth.
// The island is a disc of grass ringed by sand and water. Resources are
// scattered by seeded RNG so every seed gives a different but fixed island.
import { makeRng, clamp } from './rng.js';

export const WORLD = 2400;          // world is WORLD x WORLD px
export const ISLAND_R = 980;        // grass radius from centre
export const SAND_R = 1060;         // sand ring outer radius
export const CENTER = WORLD / 2;

export const NODE = { TREE: 'tree', ROCK: 'rock', BUSH: 'bush', FIBER: 'fiber' };

export function makeWorld(seed) {
  const rng = makeRng(seed);
  const nodes = [];
  const cx = CENTER, cy = CENTER;

  function scatter(kind, count, minR, maxR) {
    for (let i = 0; i < count; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = Math.sqrt(rng.next()) * (maxR - minR) + minR;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      nodes.push({
        id: nodes.length,
        kind,
        x, y,
        hp: kind === NODE.TREE ? 3 : kind === NODE.ROCK ? 3 : 1,
        maxHp: kind === NODE.TREE ? 3 : kind === NODE.ROCK ? 3 : 1,
        phase: rng.range(0, Math.PI * 2),   // sway / shimmer phase
        size: rng.range(0.85, 1.25),
        regrow: kind === NODE.BUSH,
        alive: true,
      });
    }
  }

  scatter(NODE.TREE, 64, 90, ISLAND_R - 70);
  scatter(NODE.ROCK, 26, 90, ISLAND_R - 70);
  scatter(NODE.BUSH, 30, 90, ISLAND_R - 70);
  scatter(NODE.FIBER, 34, 90, ISLAND_R - 70);

  // Decorative grass tufts and flowers (no gameplay effect).
  const decor = [];
  for (let i = 0; i < 420; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = Math.sqrt(rng.next()) * (ISLAND_R - 40);
    decor.push({
      x: cx + Math.cos(a) * r,
      y: cy + Math.sin(a) * r,
      kind: rng.pick(['tuft', 'tuft', 'tuft', 'flower', 'flower', 'pebble']),
      hue: rng.range(-8, 8),
      s: rng.range(0.7, 1.3),
    });
  }

  return { seed, nodes, decor, structures: [], day: 1 };
}

// Distance from the island centre; used for water / sand / grass tests.
export function radiusAt(x, y) {
  const dx = x - CENTER, dy = y - CENTER;
  return Math.sqrt(dx * dx + dy * dy);
}

export function isWater(x, y) { return radiusAt(x, y) > SAND_R; }
export function isSand(x, y) { const r = radiusAt(x, y); return r > ISLAND_R && r <= SAND_R; }

// Keep an entity inside the walkable island (sand is walkable, water is not).
export function clampToIsland(x, y, margin = 26) {
  const r = radiusAt(x, y);
  const max = SAND_R - margin;
  if (r <= max) return { x, y };
  const s = max / r;
  return { x: CENTER + (x - CENTER) * s, y: CENTER + (y - CENTER) * s };
}

// Nearest living node of any kind within range of (x, y).
export function nearestNode(world, x, y, range) {
  let best = null, bestD = range * range;
  for (const n of world.nodes) {
    if (!n.alive) continue;
    const dx = n.x - x, dy = n.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

// Harvest yields for one hit on a node. Returns {gained, depleted}.
export function hitNode(node) {
  if (!node.alive) return { gained: {}, depleted: false };
  node.hp -= 1;
  const gained = {};
  if (node.kind === NODE.TREE) gained.wood = 1;
  else if (node.kind === NODE.ROCK) gained.stone = 1;
  else if (node.kind === NODE.BUSH) gained.berry = 2;
  else if (node.kind === NODE.FIBER) gained.fiber = 2;
  if (node.hp <= 0) {
    node.alive = false;
    if (node.kind === NODE.TREE) gained.wood += 1;   // felling bonus
    if (node.kind === NODE.ROCK) gained.stone += 1;
    return { gained, depleted: true };
  }
  return { gained, depleted: false };
}

// At dawn: berry bushes regrow, a few fresh nodes sprout, nothing else resets.
export function dawnRegrow(world, rng) {
  let regrown = 0;
  for (const n of world.nodes) {
    if (n.kind === NODE.BUSH && !n.alive) {
      n.alive = true; n.hp = 1; n.maxHp = 1; regrown++;
    }
  }
  const sprouts = [
    { kind: NODE.TREE, n: 3 }, { kind: NODE.BUSH, n: 3 },
    { kind: NODE.FIBER, n: 4 }, { kind: NODE.ROCK, n: 1 },
  ];
  for (const s of sprouts) {
    for (let i = 0; i < s.n; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = Math.sqrt(rng.next()) * (ISLAND_R - 160) + 90;
      world.nodes.push({
        id: world.nodes.length,
        kind: s.kind,
        x: CENTER + Math.cos(a) * r,
        y: CENTER + Math.sin(a) * r,
        hp: s.kind === NODE.BUSH || s.kind === NODE.FIBER ? 1 : 3,
        maxHp: s.kind === NODE.BUSH || s.kind === NODE.FIBER ? 1 : 3,
        phase: rng.range(0, Math.PI * 2),
        size: rng.range(0.85, 1.25),
        regrow: s.kind === NODE.BUSH,
        alive: true,
      });
    }
  }
  return regrown;
}

export { clamp };
