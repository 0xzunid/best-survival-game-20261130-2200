// wolves.js — the night threat. Wolves spawn at dusk on the island edge,
// hunt the player, and keep their distance from campfire light and torches.
// A wolf that reaches the player bites; a wolf that is hit twice (thrice
// without a spear) drops meat. Dawn sends the survivors back to the trees.
import { clamp, dist2, angleTo } from './rng.js';
import { CENTER, ISLAND_R } from './world.js';

export const WOLF_SPEED = 132;
export const WOLF_BITE = 12;
export const WOLF_BITE_CD = 1.25;
export const FIRE_KEEPOUT = 165;   // wolves will not enter this radius of a lit fire

export function makeWolf(x, y, rng) {
  return {
    x, y,
    hp: 3,
    speed: WOLF_SPEED * rng.range(0.9, 1.15),
    state: 'hunt',          // hunt | circle | flee
    biteCd: 0,
    flash: 0,
    phase: rng.range(0, Math.PI * 2),
    wanderA: rng.range(0, Math.PI * 2),
  };
}

// How many wolves does tonight bring? One more each night.
export function wolvesTonight(day) { return Math.min(1 + day, 6); }

export function spawnNightWolves(day, rng) {
  const wolves = [];
  const n = wolvesTonight(day);
  for (let i = 0; i < n; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = ISLAND_R - rng.range(60, 160);
    wolves.push(makeWolf(CENTER + Math.cos(a) * r, CENTER + Math.sin(a) * r, rng));
  }
  return wolves;
}

function fireDistance(world, x, y) {
  let best = Infinity;
  for (const s of world.structures) {
    if (s.kind !== 'campfire' || !s.lit) continue;
    best = Math.min(best, Math.sqrt(dist2(x, y, s.x, s.y)));
  }
  return best;
}

// One step for every wolf. Returns events (bites become popups/toasts).
export function stepWolves(wolves, player, world, dt, events) {
  const torch = player.hasTorch && player.torchLit;
  for (const w of wolves) {
    if (w.hp <= 0) continue;
    w.biteCd = Math.max(0, w.biteCd - dt);
    w.flash = Math.max(0, w.flash - dt);

    const dPlayer = Math.hypot(player.x - w.x, player.y - w.y);
    const dFire = fireDistance(world, w.x, w.y);
    const dTorch = torch ? dPlayer : Infinity;   // torch light is centred on the player

    // A wolf will not close within the fire's keep-out ring, and a lit
    // torch pushes it back a little further.
    const keepout = dFire < FIRE_KEEPOUT || (torch && dPlayer < 96);
    if (keepout) {
      // Circle the light at a wary distance.
      w.state = 'circle';
      const cx = dFire < FIRE_KEEPOUT ? world.structures.find((s) => s.kind === 'campfire').x : player.x;
      const cy = dFire < FIRE_KEEPOUT ? world.structures.find((s) => s.kind === 'campfire').y : player.y;
      w.wanderA += dt * 0.55;
      const tx = cx + Math.cos(w.wanderA) * (FIRE_KEEPOUT + 26);
      const ty = cy + Math.sin(w.wanderA) * (FIRE_KEEPOUT + 26);
      const a = angleTo(w.x, w.y, tx, ty);
      w.x += Math.cos(a) * w.speed * 0.6 * dt;
      w.y += Math.sin(a) * w.speed * 0.6 * dt;
      continue;
    }

    w.state = 'hunt';
    if (dPlayer > 30) {
      const a = angleTo(w.x, w.y, player.x, player.y);
      // Slight weaving so the pack does not stack on one line.
      const weave = Math.sin(w.phase + dPlayer * 0.02) * 0.35;
      w.x += Math.cos(a + weave) * w.speed * dt;
      w.y += Math.sin(a + weave) * w.speed * dt;
    } else if (w.biteCd <= 0 && player.hurtCd <= 0) {
      w.biteCd = WOLF_BITE_CD;
      player.hp = clamp(player.hp - WOLF_BITE, 0, 100);
      player.hurtCd = 0.7;
      events.push({ type: 'popup', x: player.x, y: player.y - 30, text: `-${WOLF_BITE}`, tone: 'bad' });
      events.push({ type: 'toast', text: 'A wolf bit you! Get to the fire!', tone: 'bad' });
    }
  }
  return wolves.filter((w) => w.hp > 0);
}
