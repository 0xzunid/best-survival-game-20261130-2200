# Ember Isle — Survive the Night

A complete, original top-down survival game that plays offline in a desktop
browser from its own files. Made for the make.fun bounty
`best-survival-game-20261130-2200` ("Make the best survival game").

## The game

You wash up on Ember Isle with nothing but an axe. Survive **5 nights**:

- **By day** — gather: chop trees for wood, break rocks for stone, pick
  berries for food, pull fiber from tall grass. Hold **E** beside a resource
  (or swing with **SPACE**).
- **By night** — wolves hunt. One comes on night one, one more each night.
  A lit campfire's glow keeps them at bay; a torch pushes them back.
- **Build** — campfire **Q** (5 wood + 3 stone), shelter **R** (10 wood +
  6 fiber), spear **T** (3 wood + 2 stone, longer reach, harder hits),
  torch **Y** (2 wood + 1 fiber).
- **Eat** — **F** eats the best food on hand. Cook raw meat at the fire
  (stand close, press **E**): cooked food heals far more than raw berries.
- **Sleep** — stand by your shelter at night and press **R** to sleep to dawn
  (+30 health, −12 hunger).
- **Win** — live to the dawn of day 6. Lose if your health reaches zero,
  to wolf bites or to starvation.

## Controls

| Key | Action |
| --- | ------ |
| WASD / Arrows | Move |
| E (hold) | Gather / chop / mine / pick |
| E (near fire) | Cook meat |
| Space / Click | Swing axe |
| Q / R / T / Y | Craft campfire / shelter / spear / torch |
| F | Eat |
| P | Pause · H — help · Enter — start · R — restart after the end |

## Play it

```sh
node serve.ts
# open http://localhost:8080/game/index.html
```

No network, no accounts, no build step — plain static files and a canvas.

## Files

- `main.ts` — the entry program: copies `game/` + `screenshots/` to the
  output and writes `dossier.json` (Node 22, standard library only).
- `game/index.html` + `game/src/*.js` — the game itself (ES modules).
- `screenshots/` — four real renders of the game's own code.
- `vendor/makefun-game.ts` — the make.fun dossier library, unchanged.

## License

MIT. See `LICENSE`.
