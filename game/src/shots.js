// shots.js — deterministic screenshot scenes for Ember Isle.
// Each preset stages one fixed scene from a seeded world so the four
// screenshots are real renders of the game's own code, reproducible by
// opening game/index.html?shot=<name>&seed=1.
import { makeWolf } from './wolves.js';
import { CENTER } from './world.js';

function placeFire(world, x, y) {
  world.structures.push({ kind: 'campfire', x, y, lit: true, born: 0 });
}
function placeShelter(world, x, y) {
  world.structures.push({ kind: 'shelter', x, y, lit: false, born: 0 });
}

// Stage a scene into the live state object. Called once after world gen.
export function stageShot(state, name, seed) {
  const p = state.player;
  const w = state.world;
  const rng = state.rng;

  // Common: player near the island centre, facing a tree.
  p.x = CENTER + 40; p.y = CENTER + 120;
  p.facing = -Math.PI / 2;

  if (name === 'start') {
    state.mode = 'title';
    state.timeOfDay = 0.12;      // bright morning behind the title
    state.day = 1;
    return;
  }
  if (name === 'play') {
    state.mode = 'play';
    state.timeOfDay = 0.28;      // high morning sun
    state.day = 1;
    // A tree just up-right of the player, mid-chop, with a popup.
    const tree = w.nodes.find((n) => n.kind === 'tree' && n.alive);
    if (tree) {
      tree.x = p.x + 58; tree.y = p.y - 34; tree.hp = 1; tree.maxHp = 3;
      p.facing = Math.atan2(-34, 58);
      p.gatherTarget = tree; p.gatherProg = 0.6;
    }
    p.inv.wood = 4; p.inv.stone = 2; p.inv.berry = 3; p.inv.fiber = 1;
    state.popups.push({ x: p.x, y: p.y - 90, text: '+1 wood', tone: 'good', life: 1, max: 1 });
    state.toasts.push({ text: 'Tree felled', tone: 'info', life: 2.5 });
    return;
  }
  if (name === 'night') {
    state.mode = 'play';
    state.timeOfDay = 0.85;      // deep night
    state.day = 2;
    placeFire(w, p.x + 90, p.y + 40);
    p.inv.wood = 8; p.inv.stone = 5; p.inv.berry = 4; p.inv.fiber = 3; p.inv.meat = 2;
    p.hasTorch = true; p.torchLit = true;
    p.hp = 74;
    // Two wolves circling just outside the firelight.
    const w1 = makeWolf(p.x + 90 + 175, p.y + 40, rng);
    const w2 = makeWolf(p.x + 90 - 160, p.y + 40 + 90, rng);
    w1.wanderA = 0.4; w2.wanderA = 2.6;
    state.wolves.push(w1, w2);
    state.toasts.push({ text: 'Night 2 — the wolves are circling', tone: 'bad', life: 2.5 });
    return;
  }
  if (name === 'end') {
    state.mode = 'win';
    state.timeOfDay = 0.02;      // dawn of day 6
    state.day = 6;
    placeFire(w, p.x + 90, p.y + 40);
    placeShelter(w, p.x - 110, p.y + 30);
    p.inv.wood = 12; p.inv.stone = 6; p.inv.berry = 5; p.inv.fiber = 4; p.inv.cooked = 3;
    p.wolvesSlain = 4; p.crafted = 3; p.eaten = 6;
    p.gathered.wood = 41; p.gathered.stone = 18; p.gathered.berry = 14; p.gathered.fiber = 12;
    return;
  }
  // Unknown shot name: fall back to plain daytime play.
  state.mode = 'play';
  state.timeOfDay = 0.25;
}
