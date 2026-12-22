// Painted pixel scenery for the title screen and the story cutscene: a plain 2D canvas at the game's
// 400×225 resolution, scaled up with nearest-neighbor by CSS. No Phaser; cosmetic Math.random only.
import { H, TAU, W } from '../sim/util.ts';
import { sprite } from './pixels.ts';

export type Ctx = CanvasRenderingContext2D;

export const HORIZON = 168;

const rnd = Math.random;
const STARS = Array.from({ length: 140 }, () => ({ x: rnd() * W, y: rnd() * HORIZON, b: 0.25 + rnd() * 0.75, ph: rnd() * TAU, big: rnd() < 0.08 }));
/** Far ridge profile, one height per 4 px. */
const RIDGE = Array.from({ length: W / 4 + 2 }, (_, i) => 18 + Math.sin(i * 0.35) * 8 + Math.sin(i * 0.9) * 4 + rnd() * 3);
const SPECKS = Array.from({ length: 260 }, () => ({ x: rnd() * W, y: HORIZON + rnd() * (H - HORIZON), c: rnd() < 0.5 ? '#16101f' : '#0a0710' }));
const WINDOWS = Array.from({ length: 14 }, (_, i) => ({ x: 128 + (i % 7) * 18, y: 146 + ((i / 7) | 0) * 9, ph: rnd() * TAU }));

export function sky(c: Ctx, t: number, top = '#04050f', bottom = '#1c1032') {
  const g = c.createLinearGradient(0, 0, 0, HORIZON);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  c.fillStyle = g;
  c.fillRect(0, 0, W, HORIZON);
  for (const s of STARS) {
    c.globalAlpha = s.b * (0.55 + Math.sin(t * 1.7 + s.ph) * 0.45);
    c.fillStyle = s.big ? '#ffffff' : '#c9c2ff';
    c.fillRect(s.x | 0, s.y | 0, 1, 1);
    if (s.big) { c.fillRect((s.x | 0) - 1, s.y | 0, 3, 1); c.fillRect(s.x | 0, (s.y | 0) - 1, 1, 3); }
  }
  c.globalAlpha = 1;
}

export function moon(c: Ctx, x: number, y: number) {
  c.fillStyle = 'rgba(200,190,255,0.08)';
  c.beginPath(); c.arc(x, y, 22, 0, TAU); c.fill();
  c.fillStyle = '#d8d0f0';
  c.beginPath(); c.arc(x, y, 12, 0, TAU); c.fill();
  c.fillStyle = '#b4aad6';
  c.beginPath(); c.arc(x + 3, y - 2, 3, 0, TAU); c.fill();
  c.beginPath(); c.arc(x - 4, y + 4, 2, 0, TAU); c.fill();
}

export function ridge(c: Ctx, shift = 0) {
  c.fillStyle = '#110b1f';
  c.beginPath();
  c.moveTo(0, HORIZON);
  for (let i = 0; i < RIDGE.length; i++) c.lineTo(i * 4 - (shift % 4), HORIZON - RIDGE[(i + ((shift / 4) | 0)) % RIDGE.length]);
  c.lineTo(W, HORIZON);
  c.fill();
}

export function ground(c: Ctx, col = '#0c0814') {
  c.fillStyle = col;
  c.fillRect(0, HORIZON, W, H - HORIZON);
  for (const s of SPECKS) { c.fillStyle = s.c; c.fillRect(s.x | 0, s.y | 0, 2, 1); }
  c.fillStyle = 'rgba(155,123,255,0.12)';
  c.fillRect(0, HORIZON, W, 1);
}

/**
 * The test facility on the horizon: hall with lit windows, reactor dome, chimney with a red beacon and a fence.
 * `ruined` cracks the dome open and fills it with Omega's blue light (title screen, after the accident).
 */
export function facility(c: Ctx, t: number, x0 = 0, ruined = false) {
  c.save();
  c.translate(Math.round(x0), 0);
  const base = HORIZON;
  // Reactor dome
  c.fillStyle = '#100c1c';
  c.beginPath(); c.arc(200, base - 22, 34, Math.PI, 0); c.fill();
  c.fillRect(166, base - 22, 68, 22);
  c.strokeStyle = '#2a2240';
  c.beginPath(); c.arc(200, base - 22, 30, Math.PI * 1.1, Math.PI * 1.6); c.stroke();
  if (ruined) {
    const g = c.createRadialGradient(200, base - 46, 2, 200, base - 46, 40);
    g.addColorStop(0, 'rgba(160,215,255,0.55)');
    g.addColorStop(1, 'rgba(60,120,255,0)');
    c.fillStyle = g;
    c.fillRect(160, base - 90, 80, 70);
    // Jagged glowing fissure across the dome
    c.fillStyle = '#bfe6ff';
    for (const [x, y] of [[184, -48], [187, -47], [190, -45], [192, -43], [195, -44], [198, -42], [201, -40], [204, -41], [207, -39], [210, -37], [213, -36]]) c.fillRect(x, base + y, 3, 1);
  }
  // Hall
  c.fillStyle = '#0d0a18';
  c.fillRect(120, base - 28, 130, 28);
  c.fillStyle = '#1a1428';
  c.fillRect(120, base - 28, 130, 1);
  for (const w of WINDOWS) {
    const on = Math.sin(t * 0.7 + w.ph) > -0.6;
    c.fillStyle = on ? (ruined ? '#5a8ad8' : '#d8b04a') : '#1a1428';
    c.fillRect(w.x, w.y, 3, 2);
  }
  // Chimney with a blinking beacon
  c.fillStyle = '#0d0a18';
  c.fillRect(270, base - 64, 8, 64);
  c.fillRect(268, base - 66, 12, 3);
  if (((t * 1.5) | 0) % 2 === 0) {
    c.fillStyle = 'rgba(255,60,60,0.25)'; c.fillRect(270, base - 72, 8, 6);
    c.fillStyle = '#ff4a4a'; c.fillRect(273, base - 70, 2, 2);
  }
  // Antenna mast
  c.fillStyle = '#0d0a18';
  c.fillRect(96, base - 46, 2, 46);
  c.fillRect(92, base - 40, 10, 1);
  c.fillRect(93, base - 30, 8, 1);
  // Fence
  c.fillStyle = '#16101f';
  for (let x = 20; x < 380; x += 7) c.fillRect(x, base - 6, 1, 7);
  c.fillRect(20, base - 6, 360, 1);
  c.fillRect(20, base - 3, 360, 1);
  c.restore();
}

/** Sweeping searchlight cone from (x, y), additive. */
export function searchlight(c: Ctx, x: number, y: number, ang: number, col = '255,240,200', alpha = 0.16, len = 190) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  const g = c.createRadialGradient(x, y, 0, x, y, len);
  g.addColorStop(0, `rgba(${col},${alpha})`);
  g.addColorStop(1, `rgba(${col},0)`);
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(x, y);
  c.arc(x, y, len, ang - 0.09, ang + 0.09);
  c.closePath();
  c.fill();
  c.restore();
}

/** Radial additive light. */
export function light(c: Ctx, x: number, y: number, r: number, col: string, alpha: number) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${col},${alpha})`);
  g.addColorStop(1, `rgba(${col},0)`);
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
  c.restore();
}

/** Draws a baked sprite centered on (x, y), optionally mirrored, glowing or faded. */
export function blit(c: Ctx, img: HTMLCanvasElement, x: number, y: number, o: { flip?: boolean; alpha?: number; glow?: string; blur?: number } = {}) {
  const px = Math.round(x - img.width / 2), py = Math.round(y - img.height / 2);
  c.save();
  c.globalAlpha = o.alpha ?? 1;
  if (o.glow) { c.shadowColor = o.glow; c.shadowBlur = o.blur ?? 8; }
  if (o.flip) { c.translate(px + img.width, py); c.scale(-1, 1); c.drawImage(img, 0, 0); }
  else c.drawImage(img, px, py);
  c.restore();
}

/** Omega floating with his body light, orbiting electrons and the shadow under him. (x, y) is his center. */
export function omega(c: Ctx, t: number, x: number, y: number, scale: number, o: { flip?: boolean; alpha?: number; shadowY?: number; clip?: string; at?: number } = {}) {
  const bob = Math.sin(t * 2.4) * 0.9 * scale, a = o.alpha ?? 1;
  if (o.shadowY !== undefined) {
    c.fillStyle = `rgba(0,0,0,${0.4 * a})`;
    c.beginPath(); c.ellipse(x, o.shadowY, (7 + bob * 0.2) * scale, 1.4 * scale, 0, 0, TAU); c.fill();
  }
  light(c, x, y + bob, 34 * scale, '110,180,255', 0.26 * a);
  electrons(c, t, x, y + bob, scale, a, false);
  blit(c, sprite('omega', o.clip ?? 'idle', t, scale, o.at), x, y + bob, { flip: o.flip, alpha: a, glow: 'rgba(120,200,255,0.9)', blur: 4 * scale });
  electrons(c, t, x, y + bob, scale, a, true);
}

/** The two electrons on crossed orbits, split into the halves behind and in front of the body. */
function electrons(c: Ctx, t: number, x: number, y: number, scale: number, a: number, front: boolean) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let o = 0; o < 2; o++) for (let i = 0; i < 26; i++) {
    const q = t * 3 + o * 2.6 - i * 0.06, tilt = o ? 0.5 : -0.5, u = Math.cos(q) * 14 * scale, v = Math.sin(q) * 4.5 * scale;
    if (Math.sin(q) > 0 !== front) continue;
    c.fillStyle = i < 2 ? `rgba(255,255,255,${a})` : `rgba(134,200,255,${(1 - i / 26) * 0.8 * a})`;
    const s = i < 2 ? Math.max(2, scale * 0.8) : 1;
    c.fillRect(Math.round(x + u * Math.cos(tilt) - v * Math.sin(tilt) - s / 2), Math.round(y + u * Math.sin(tilt) + v * Math.cos(tilt) - s / 2), s, s);
  }
  c.restore();
}

/** Dark band fading in from the left, so DOM text stays readable over the art. */
export function leftShade(c: Ctx, k = 0.75) {
  const g = c.createLinearGradient(0, 0, W * 0.62, 0);
  g.addColorStop(0, `rgba(4,3,10,${k})`);
  g.addColorStop(1, 'rgba(4,3,10,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
}

export function vignette(c: Ctx, k = 0.6) {
  const g = c.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.62);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,0,0,${k})`);
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
}
