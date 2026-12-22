// Bakes the game's figures (render/figures.ts) to plain DOM canvases, for everything outside Phaser:
// HUD icons and portraits, the title screen, the boss cut-in and the story cutscene. Results are cached.
import { BOSS_FIG, ENEMY_FIG, HUMAN, OMEGA, SHIELD, TURRET, type Figure } from '../render/figures.ts';
import { bake, type Baked, type Rig } from '../render/rig.ts';

export function toCanvas(b: Baked): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = b.w;
  c.height = b.h;
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(b.px), b.w, b.h), 0, 0);
  return c;
}

/** Bakes any rig centered in a w×h unit box. */
export const rigCanvas = (rig: Rig, w: number, h = w, scale = 1) => toCanvas(bake(rig, w, h, scale));

/** Figure by name: 'omega', 'human', 'shield', 'turret', an enemy type or 'boss0'..'boss3'. */
export function figureOf(name: string): Figure {
  if (name === 'omega') return OMEGA;
  if (name === 'human') return HUMAN;
  if (name === 'shield') return SHIELD;
  if (name === 'turret') return TURRET;
  return name.startsWith('boss') ? BOSS_FIG[+name.slice(4)] : ENEMY_FIG[name];
}

const cache = new Map<string, HTMLCanvasElement>();

/**
 * One frame of a clip, baked at `scale` px per unit (large scales get real detail, not bigger pixels).
 * `t` is in seconds and loops at the clip's own rate; pass a clip with one frame, or `at`, for a still.
 */
export function sprite(name: string, clip: string, t = 0, scale = 1, at?: number): HTMLCanvasElement {
  const fig = figureOf(name), c = fig.clips[clip], i = at ?? ((Math.floor(t * c.fps) % c.n) + c.n) % c.n, key = `${name}:${clip}:${i}:${scale}`;
  let img = cache.get(key);
  if (!img) cache.set(key, img = toCanvas(bake(fig.draw(c.from + i, scale >= 3), fig.w, fig.h, scale)));
  return img;
}
