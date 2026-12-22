---
name: pixel-art-and-sfx
description: Art and audio direction for Singularidade — the code-defined pixel sprite format, palette and faction colors, readability rules, visual effects in Phaser 4, and the Web Audio synth recipes for sound effects. Use when creating or changing sprites, colors, particles, screen effects, HUD styling or sounds.
---

# Pixel art and synthesized audio

There are **no image or audio files**. Every character is a posed figure in `src/render/figures.ts`, rasterized by `src/render/rig.ts` and packed into atlases by `src/render/textures.ts`; every sound is synthesized in `src/audio/Synth.ts`. Keep it that way unless the user asks otherwise.

## Visual direction

"Modern pixel art (32-bit)": low-res sprites plus effects old consoles couldn't do — additive glow, radial gradients, hundreds of particles, screen shake, color inversion.

- Internal resolution **400×225**, scaled up with nearest-neighbor (`pixelArt: true`). Sprite positions are rounded to whole pixels.
- Setting: 3:14 AM in a wrecked military test zone. Dark purple ground, craters, cracks, test grid, warning stripes.
- **Readability rule:** Ômega is the most luminous thing on screen: a blue body with a white core and a large icy-blue halo; his beam, shots, aura and power rings are icy blue too (`OMEGA_*` in WorldView). Enemy bullets are saturated per faction. The ground stays dark and desaturated. A new element must not break this: no pale-blue/white enemy bullets, no bright ground details.

## Sprite format

A figure is a box, a set of clips and a pose function that returns a `Rig`:

```ts
const SKIN = mat('#7a4a30', '#b87a52', '#e8b48a'), EYE = glowMat('#ff5a3c', '#fff6d6');
drone: figure(26, 24, [
  ['walk', 8, 10, k => new Rig('#120a14').cap(SKIN, 0, -4, 3, 0, 4, 2).sep().ell(SKIN, 0, -7, 3).dot(EYE, 1, -7)],
]),
```

- Clips are `[name, frames, fps, (phase 0..1, index, hi) => Rig]`. Coordinates are game units from the center of the box, y down.
- Shapes: `cap` (tapered capsule), `ell`, `poly`, `box`, `dot` (snapped pixel), `limb` (two segments), `ribbon`. Later shapes cover earlier ones; `sep()` puts a dark contact line around the next one.
- `mat(dark…light)` ramps have 3 to 6 steps. `glowMat` ignores the light and feeds the additive halo; every enemy needs some, so it reads in the dark arena.
- `hi` is true at 3× and above (title, cutscene, cut-in): add fine anatomy only there.
- The outline is a near-black of the figure's own hue. Leave a 1 px margin: `tests/figures.test.ts` fails when a frame touches the edge of its box.
- White silhouettes and halos are generated per frame (`flashOf(n)`, `glowOf(n)`). Heroes lighten instead of flashing white.
- Anything that aims is pre-baked per direction (`TURRET_DIRS`, `MISSILE_DIRS`, `CAST_DIRS`), never rotated at runtime.
- Boxes are bigger than hitboxes (`r` in the sim). Art never changes collisions.

## Palette

UI tokens (`src/style.css` `:root`): `--void #0c0a12`, `--ink #f1e8d4`, `--dim #8a7fa0`, `--gold #ffd25e` (UI highlights, Ômega's Ω mark), `--ember #ff5a3c` (danger, bosses, "Novo poder"), `--violet #9b7bff` (XP).

Faction bullet colors (`BULLET` in `src/sim/data/enemies.ts`, boss `col` in `bosses.ts`): soldiers `#ff7a3c`, tanks `#ffb23e`, jets `#ff5a3c`, agents `#ff3b5c`, masons `#ff4a6a`, aliens `#9dffbf`, Égide `#7ff0e0`, Valquíria `#d9c6ff`, Titã `#ff8a3c`/`#ffde59`, Sentinela `#6bf3ff`. A new faction gets a hue not already taken. Bullet textures (white core → color → transparent) are generated per color/radius by `bulletTexture()`.

Typography: **Pixelify Sans** (titles, big numbers) and **Silkscreen** (labels, HUD, uppercase with letter-spacing), from Google Fonts with monospace fallback.

## Effects in Phaser 4 (WorldView)

| Effect | How |
|---|---|
| Glow, beam, bullets, sparks | `Phaser.BlendModes.ADD` on the image/Graphics |
| Particles | sim `part()`/`boom()` with `fxRnd()`, drawn as 1–2 px rects in `drawParticles` |
| Expanding ring | `shockRing()` in `sim/fx.ts` |
| Screen shake | set `s.shake` (decays 25/s); WorldView jitters both cameras |
| Invert flash | set `s.invert` (s); ColorMatrix `negative()` on both cameras |
| Time-stop grey | world camera ColorMatrix `saturate(-0.85)` + blue tint rect; hero layer keeps color |
| Hurt tint | automatic from `P.hurt` |

Put Ômega-related visuals in the `hero` layer and world visuals in the `world` layer, with a depth from `D`.

## Sound recipes (`src/audio/Synth.ts`, `src/audio/Music.ts`)

Mix: sfx bus + music bus → master → compressor, plus a convolver reverb fed by per-sound sends. Primitives:
- `tone(f1, f2, dur, type, vol, { delay, pan, attack, send, detune })` — oscillator with exponential pitch sweep and volume decay.
- `noise(dur, vol, freqHz, { pan, type, q, sweepTo, send })` — filtered looping white noise.
- `fm(f, ratio, index, dur, vol, opts)`: bells, glass and struck metal; `crackle(dur, vol, pan)`: falling debris.
- `arp(notes, step, type, vol)` for jingles, `siren()` for the boss alert.

Pass the event's arena x (`sim.sfx('kill', e.x)`) for stereo panning. Use `detune: true` on anything that repeats a lot. Recipes and the soundtrack layer table are in `docs/09-arte-e-audio.md`; keep it in sync.

The soundtrack (`Music`) reads a `MusicMood` set every frame by `GameScene` (threat level 0–3, boss, danger, frozen, playing, over). Songs are data (`MAIN`, `BOSS_SONGS`): check long lead notes against the bar's chord. Add layers in `playRun`/`playTitle`/`playStory`; keep the music bus quieter than sfx.

To add one: add the key to `SfxKey` (`sim/types.ts`), a `case` in `Synth.play`, an optional throttle in `GAP`, and call `sim.sfx('<key>', x)` from the sim. Keep volumes ≤ 0.1 (0.3 for big noise) and throttle anything that can fire many times per frame. Audio only starts after a user gesture (`Synth.init()` on "DESPERTAR" or the M key).

Update `docs/09-arte-e-audio.md` when sprites, palette or sounds change.
