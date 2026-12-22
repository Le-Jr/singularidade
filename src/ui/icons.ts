// Icons and portraits as data URLs for <img> tags in the DOM HUD (scaled with image-rendering: pixelated).
// Besides the 16×16 icons it serves head-and-shoulders portraits: 'omega' and 'boss0'..'boss3'.
import { iconRig } from '../render/iconArt.ts';
import { rigCanvas, sprite } from './pixels.ts';

/** Portrait crops in figure units: scale, then the center of the head box and its size. */
const CROP: Record<string, [number, number, number, number]> = {
  omega: [3, 0.6, -5.2, 12], boss0: [2, 1, -10, 17], boss1: [2, 0.6, -9, 17], boss2: [2, 1.6, -11, 22], boss3: [2, 0.8, -10, 18],
};

const cache = new Map<string, string>();

export function iconUrl(key: string): string {
  let url = cache.get(key);
  if (url) return url;
  const crop = CROP[key];
  let c: HTMLCanvasElement;
  if (crop) {
    const [sc, x, y, size] = crop, img = sprite(key, 'idle', 0, sc, 0);
    c = document.createElement('canvas');
    c.width = c.height = size * sc;
    c.getContext('2d')!.drawImage(img, -Math.round(img.width / 2 + (x - size / 2) * sc), -Math.round(img.height / 2 + (y - size / 2) * sc));
  } else c = rigCanvas(iconRig(key), 16);
  url = c.toDataURL();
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
