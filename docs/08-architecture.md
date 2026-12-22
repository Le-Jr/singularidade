# Architecture

Technical reference for the Phaser 4 + TypeScript version (v2.0). The original single-file vanilla JS version lives in `legacy/` for comparison.

## Overview

```
index.html            DOM: <canvas id="game">, HUD (#hud), overlays (#menu, #pauseOv, #upOv, #overOv)
src/main.ts           fit() sizes #stage to 16:9 and sets --u; creates Phaser.Game (WebGL, pixelArt, Scale.FIT)
src/scenes/GameScene  run flow + fixed-step loop; routes SimEvents to audio and HUD
src/sim/              game logic, no Phaser/DOM (runs in Node)
src/render/           rig (pixel-art rasterizer), figures and iconArt (posed art), textures (atlases), WorldView (draws GameState)
src/input/Controls    keyboard, mouse, touch joystick, mobile buttons → SimInput
src/audio/Synth       Web Audio synthesizer (sfx, mix bus)
src/audio/Music       procedural step-sequencer soundtrack
src/ui/TitleScreen    animated title scene behind the main menu (2D canvas), arrow-key menu navigation
src/ui/Cutscene       origin-story cutscene: 10 timed shots, captions, sound cues, score tension, next/skip
src/ui/scenery        shared 2D-canvas painting helpers (sky, base, searchlights, Omega) for title and cutscene
src/ui/pixels         bakes figures to DOM canvases at any scale (icons, title, cutscene, cut-in), cached
src/ui/storage        best score and settings (sfx, music, storySeen) in localStorage
src/ui/               DOM HUD/overlays, HUD icons, best-score storage
tests/                vitest (sim, figures)
tools/                balance.ts (headless bot runs), playtest.ts (headless Chromium screenshots)
```

The key decision is the **sim/render split**. `src/sim` holds all gameplay and is deterministic for a given seed and input sequence. Phaser is only a view and an input source. This makes the game testable without a browser and opens the door to replays.

```
Controls ──SimInput──▶ Sim.step(1/60) ──mutates──▶ GameState ──read──▶ WorldView (Phaser)
                           │
                           └──SimEvent[]──▶ GameScene.handle ──▶ Synth (sfx), Hud (banners, boss bar, cards, game over)
```

## Game loop

```ts
// GameScene.update
if (running && !paused && !state.choosing) {
  acc += min(0.1, delta);
  while (acc >= STEP && steps < 4 && !state.choosing) { sim.step(STEP, controls.sample()); acc -= STEP; }
  handle(sim.drain()); hud.tick(dt); hud.sync(state);
}
view.draw(state, time, flags);   // always, so the frozen scene stays visible behind overlays
```

`STEP = 1/60`. At most 4 steps per frame; the accumulator is dropped after a long hitch.

### `Sim.step(dt, input)` order

1. Cosmetic fx (texts, particles, rings, ghosts, decals), shake and invert decay.
2. If game over: only bullets move and `overT` counts down to the `game-over` event.
3. If an evolution is pending and `upDelay` elapsed: `openUpgrade()` (sets `choosing`, emits `upgrade-offer`) and return.
4. Advance `t`, threat tier (emits `threat` + banner).
5. Player movement, aim, cooldowns, regen; consume one-shot inputs (`erase`, `tp`, `time`).
6. Clones, falling stars, bolts or beam, player shots.
7. **If time is frozen, return here.**
8. Boss spawn check, spawner, `updEnemy` for each enemy, hazards, enemy bullets vs player.

## Determinism

- `sim.rnd()` is a seeded mulberry32 used for everything that affects gameplay.
- `fxRnd()` (Math.random) is used for cosmetic randomness only: particles and the conditionals that decide whether to spawn them.
- `new Sim(seed)`; `GameScene.start(seed?)` accepts a seed (random by default).

## State model

All run state is one `GameState` object (`src/sim/types.ts`), created by `createState(seed)`:

```ts
{
  seed, t, score, kills, erased, heroes, lvl, xp, dmgMult,
  P: { x, y, hp, max, inv, tpCd, erCd, hurt, dead, aim, beaming, mx, my },
  enemies, bullets, shots, hazards, strikes,
  fx: { parts, rings, texts, ghosts, decals },
  spawnT, nextBoss, bossCount, boss, shake, invert, shotT, threat, over, overT,
  up: { bolts, beamW, beamDmg, eraseR, eraseCd, tpCd, tpBlast, auraR, auraDmg, regen, clones, time, meteor, phase },
  lv, choices, choosing, pendingUp, upDelay, upReason,
  freeze, tsCd, tsMax, phaseCd, cloneT, meteorT
}
```

Arrays are compacted in place with `compact(arr, keep)`. Soft caps: bullets ≤ 950, particles ≤ 1400. Colors are `0xRRGGBB` numbers.

`Enemy` has one fixed shape for every type (unused fields stay at zero) so all enemies share a hidden class; bosses set `boss: true` and `def`.

## Data tables

| Table | File |
|---|---|
| `ENEMY_BASE`, `UNLOCK`, `THREATS`, `BULLET` | `src/sim/data/enemies.ts` |
| `BOSSES`, `FIRST_BOSS_AT`, `BOSS_INTERVAL` | `src/sim/data/bosses.ts` |
| `UPGRADES` (each with `desc(level)` and `apply(state)`) | `src/sim/data/upgrades.ts` |
| Figures (Omega, enemies, `BOSS_FIG`) and icons | `src/render/figures.ts`, `src/render/iconArt.ts` |

## Enemies and bosses

- `spawnEnemy(sim, type, x?, y?)` scales HP by `1 + t/110` and places the enemy on a random edge unless coordinates are given.
- `updEnemy` holds per-type behavior in a `switch`. `keep()` holds a preferred distance while strafing.
- Bullet helpers `shoot`, `ring`, `fan` (in `combat.ts`) apply `dmScale` to damage and `bScale` to speed.
- `updBoss` branches on `def.id` with two timers: `cdA` (main pattern) and `cdB` (special). Hazards: `laser` (telegraphed segment) and `shock` (expanding ring that hits once).
- `bossDown` heals 25%, clears bullets and hazards, schedules the next boss and queues an evolution.

## Player powers

| Function (`powers.ts`) | Trigger |
|---|---|
| `updateAttacks` | bolts automatically; beam while `input.beam` |
| `doErase` | `input.erase` (Space / E / button) |
| `doTp` | `input.tp` (Shift / right click / L / button) |
| `doTime` | `input.time` (Q / button), after unlocking |
| `updateClones`, `updateStrikes` | automatic, after unlocking |
| phase shield | inside `damagePlayer` |
| aura | inside `updEnemy` |

All damage to the player goes through `damagePlayer(sim, amount, continuous)`.

## Upgrade system

`queueUpgrade(sim, reason, delay)` stacks evolution screens. `openUpgrade` filters `UPGRADES` below `max`, shuffles with `sim.rnd`, keeps 3 and emits `upgrade-offer` with display-ready cards. `Sim.chooseUpgrade(i)` applies the card, increments `lv[id]`, and grants 1 s of invulnerability.

## Rendering (`src/render/WorldView.ts`)

- Internal resolution 400×225, `pixelArt: true`, `Scale.FIT` inside `#stage`.
- All textures are generated at boot by `buildTextures()`: one atlas per figure (`TEX.player`, `TEX.enemy(type)`, `TEX.boss(id)`…), shaped bullets per color/radius (lazy), ground, veins, lights, fog, sigil, vignette.
- **Two cameras, two layers.** `world` layer (ground, hazards, enemies, bullets, beam, particles, falling stars) is drawn by the main camera; `hero` layer (clones, Ômega, rings, floating texts, joystick, crosshair, vignette, hurt tint) by a second camera. During time stop only the world camera gets a desaturating ColorMatrix filter, so Ômega keeps his color. The erase flash applies `negative()` to both.
- Ordering inside a layer uses `setDepth` with the constants in `D`.
- Figures (`figures.ts`) are functions `pose → Rig`; `rig.ts` rasterizes them with a fixed light, short ramps, an outline and an emissive mask. Both are pure TypeScript and tested in Node. Each atlas holds, per frame `n`, the sprite (`n`), its white silhouette (`flashOf(n)`) and its additive halo (`glowOf(n)`). `heroFrame` picks Omega's clip; `act()` infers enemy shots from cooldown jumps, so the sim knows nothing about animation.
- Both cameras carry a bloom filter. `punch(k)` is a short camera zoom called by `GameScene`.
- World layer order: ground → decals → `dark` (Omega-centered radial darkness, so only the floor dims) → hazards → shadows → enemies → glows → … Dust motes are view-only state in `WorldView` and freeze during time stop.
- Sprites, bullets, shots, ghosts, clones and texts use grow-only pools that hide unused objects each frame. Lines, circles and particles are redrawn each frame in a few `Graphics` objects (normal and additive).
- Screen shake jitters both camera scrolls by an integer offset; the vignette and hurt tint have `scrollFactor(0)`.

## Time dilation

`GameScene.bend(sec, k)` scales the real time fed to the accumulator (0 = hit-stop, 0.3 = slow motion). The sim still runs whole `STEP`s, so determinism is untouched.

## Input (`src/input/Controls.ts`)

- Keyboard and pointer come from Phaser's input plugin; one-shot actions are latched into `SimInput` flags that the sim clears when consumed.
- Touch: the first touch on the left 60% creates the virtual joystick (`(joy − origin) / 28`, clamped to length 1). Touch mode turns on automatically on coarse-pointer devices or on the first touch, switches the HUD to mobile buttons and enables auto-aim.
- Window blur clears keys and auto-pauses.

## Audio (`src/audio/Synth.ts`)

Phaser's sound manager is disabled (`audio.noAudio`). `Synth` owns one AudioContext created on the first user gesture. Graph: sfx bus + music bus → master gain → DynamicsCompressor → destination, plus a shared ConvolverNode reverb (generated noise impulse) fed by per-sound send gains. `tone()` / `noise()` take options for stereo pan, attack, reverb send and random detune; a persistent beam drone is gated by `setBeam()` (only on state change); per-key throttling lives in `GAP`.

`sim.sfx(key, x?)` may pass the arena x of the event; `GameScene` forwards it and `Synth` maps it to a StereoPanner (±0.7). The x is carried in the event only, so it never touches determinism.

`Music` (`src/audio/Music.ts`) is a look-ahead step sequencer (setInterval 25 ms, 160 ms horizon) that plays `Song` data: bpm, scale, 8-bar progression, lead and drum patterns. `MAIN` covers the title and the run, `BOSS_SONGS[id]` the heroes. `GameScene` calls `synth.setMood({ playing, level, boss, bossId, danger, frozen, over, story })` every frame; `story` is `Cutscene.tension` (or -1) and drives the cutscene score. `duck(sec)` lowers the music under big sounds. `schedule(until)` is public so the soundtrack can be rendered in an `OfflineAudioContext`. If a background tab falls behind, the scheduler skips ahead instead of firing late notes.

## Title screen and cutscene

Both are DOM overlays (`#menu.title`, `#cutOv`) holding their own 400×225 `<canvas>`, painted with the 2D API and scaled with `image-rendering: pixelated`; they never touch Phaser or the sim. Sprites come from `ui/pixels.ts` (`sprite(name, clip, t, scale, at?)` for `omega`, enemy types, `boss0`..`boss3`, `human`), baked once per frame and scale. Each runs its own `requestAnimationFrame` loop only while visible (`TitleScreen.start/stop`, `Cutscene.play/end`); time steps are clamped to ≥ 0 because the first rAF timestamp can precede `performance.now()`.

Flow in `GameScene`: title → "Jogar" → cutscene if `settings.storySeen` is false (then a run) or straight to a run; "História" plays the cutscene and returns to the title; "Menu" on pause/game over calls `toTitle()` (fresh `Sim`, title loop restarted). `Cutscene` takes a `sfx` callback (wired to `Synth.play`, which accepts the sim's `SfxKey`s plus cutscene-only keys: `alarm`, `rumble`, `reform`, `sting`, `charge`, `awake`, `jet`, `saucer`). Shots are data: `{ dur, cap, cues, draw(ctx, t, dur) }`; `seekShot(id, t)` is public for playtests (`__singularidade.cut.seekShot('olhos', 2)`). `.ov` has `z-index: 5`, above HUD children that set their own z-index.

## HUD (`src/ui/Hud.ts`)

DOM over the canvas, scaled through the CSS variable `--u` (CSS pixels per game unit). Layout follows Vampire Survivors / 20 Minutes Till Dawn / Soul Knight: segmented XP strip on top; `.plate` framed panels (pixel border via stacked box-shadows, gold corner brackets via `::before` gradients) for the status block (Omega portrait, segmented HP bar with a delayed `.lag` trail), the clock (threat chip + tier pips) and the tallies; inventory (rebuilt only when `s.lv` changes) top-left; boss bar with portrait and lag trail; skill bar bottom-center with a conic cooldown driven by `--cd`, seconds left, and a `ready` flash on the frame a power comes back. One-shot CSS animations are restarted with `Hud.flash(el, cls)`. `#lowHp` opacity follows `--low`. `GameScene` marks the banner that follows a `threat` event; `showBoss` replaces the boss banner with the `#cutin` portrait and adds `.bossing` to `#hud` (compact clock). `syncOverlap` adds `.ghost` to plates with Omega or a hero underneath; `syncCombo` runs the cosmetic kill streak. Icons are 16×16 rigs in `src/render/iconArt.ts`, rasterized to data URLs by `src/ui/icons.ts`. The small life bar under Ômega is drawn in the canvas by `WorldView.drawHero`.

**Orientation and touch scale** (`src/ui/orientation.ts`): landscape only. On a touch device in portrait, CSS shows `#rotate` and hides `#wrap`, and `GameScene` pauses the run on the `portraitTouch` media query change. Starting a run on a touch device requests fullscreen + `screen.orientation.lock('landscape')` (Android; fails silently elsewhere). `fit()` sets `--u0`; `#stage` derives `--u` from it, ×1.5 for the HUD once `Hud.setTouch()` adds `.touch` (×1 for overlays, ×1.25 for the evolution screen, whose cards go side by side). On resize, `main.ts` calls `scale.getParentBounds()` before `scale.refresh()`, since refresh reuses the cached parent size.

## Tooling

| Command | What |
|---|---|
| `npm run dev` | Vite dev server |
| `npm run build` | typecheck + production build in `dist/` |
| `npm test` | vitest over the sim |
| `npm run sim -- [runs] [kite\|idle]` | seeded headless bot runs with survival percentiles |
| `npm run playtest [-- url]` | headless Chromium (playwright-core + local browser) screenshots in `.playtest/` |

Debug handle: `window.__singularidade` (the GameScene). `__singularidade.state` is the live GameState.

## Tuning cheat sheet

| Want to change | Where |
|---|---|
| Player HP | `createState()` → `P` |
| Player speed | `Sim.step` → `spd` |
| Base power values | `createState()` → `up` |
| Enemy stats | `ENEMY_BASE` |
| Unlock times / weights | `UNLOCK` |
| Difficulty curves | `dmScale`, `bScale` (state.ts), `hm` in `spawnEnemy`, interval in `updateSpawner` |
| Boss timing | `FIRST_BOSS_AT`, `BOSS_INTERVAL` |
| Upgrade cadence | `s.lvl % 5` in `gainXp` |
| XP curve | `xpToNext` |
