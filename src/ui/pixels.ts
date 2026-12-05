// Rasterizes code-defined pixel art (render/art.ts) to plain DOM canvases, for everything outside Phaser:
// HUD icons, the title screen and the story cutscene. Results are cached per key.
import { BOSS_PALETTES, BOSS_ROWS, ENEMY_ART, HUMAN_ART, PLAYER, type PixelArt } from '../render/art.ts';

export function rasterize(rows: string[], pal: Record<string, string>): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(...rows.map(r => r.length));
  c.height = rows.length;
  const x = c.getContext('2d')!;
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const p = pal[row[i]];
      if (!p) continue;
      x.fillStyle = p;
      x.fillRect(i, j, 1, 1);
    }
  });
  return c;
}

const cache = new Map<string, HTMLCanvasElement>();

/** Frame `n` of an art (frames strip, or rows/alt). */
function frameRows(art: PixelArt, n: number): string[] {
  const len = art.frames?.length ?? 2, i = ((Math.floor(n) % len) + len) % len;
  if (art.frames) return art.frames[i];
  return i && art.alt ? art.alt : art.rows;
}

/**
 * Sprite canvas by name: 'omega' (frame n of the player strip), 'human', an enemy type ('soldier', 'jet'…)
 * or 'boss0'..'boss3'. Frame n wraps.
 */
export function sprite(name: string, n = 0): HTMLCanvasElement {
  n = Math.floor(n);
  const key = name + ':' + n;
  let c = cache.get(key);
  if (c) return c;
  if (name === 'omega') c = rasterize(frameRows(PLAYER, n), PLAYER.pal);
  else if (name === 'human') c = rasterize(frameRows(HUMAN_ART, n), HUMAN_ART.pal);
  else if (name.startsWith('boss')) { const id = +name.slice(4); c = rasterize(BOSS_ROWS[id], BOSS_PALETTES[id]); }
  else c = rasterize(frameRows(ENEMY_ART[name], n), ENEMY_ART[name].pal);
  cache.set(key, c);
  return c;
}
