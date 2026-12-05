// Rasterizes ICON_ART to data URLs once, for <img> tags in the DOM HUD (scaled up with image-rendering: pixelated).
// Besides the 8×8 icons it serves portraits cropped from the game sprites: 'omega', 'boss0'..'boss3' and 'spr:<enemy>'.
import { BOSS_PALETTES, BOSS_ROWS, ENEMY_ART, ICON_ART, PLAYER, type PixelArt } from '../render/art.ts';
import { rasterize } from './pixels.ts';

function resolve(key: string): PixelArt | undefined {
  if (key === 'omega') return { rows: PLAYER.rows.slice(0, 10), pal: PLAYER.pal };
  if (key.startsWith('boss')) { const id = +key.slice(4); return { rows: BOSS_ROWS[id].slice(0, 9), pal: BOSS_PALETTES[id] }; }
  if (key.startsWith('spr:')) return ENEMY_ART[key.slice(4)];
  return ICON_ART[key];
}

const cache = new Map<string, string>();

export function iconUrl(key: string): string {
  let url = cache.get(key);
  if (url) return url;
  const art = resolve(key);
  if (!art) return '';
  url = rasterize(art.rows, art.pal).toDataURL();
  cache.set(key, url);
  return url;
}

export function icon(key: string, cls = 'ico'): HTMLImageElement {
  const img = document.createElement('img');
  img.className = cls;
  img.alt = '';
  img.src = iconUrl(key);
  return img;
}
