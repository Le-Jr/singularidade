// Builds every texture procedurally at boot (no image files): animated character atlases, bullets, explosions,
// the arena floor, lights and overlays.
import Phaser from 'phaser';
import { H, TAU, W } from '../sim/util.ts';
import { bakeFigure, BOSS_FIG, ENEMY_FIG, OMEGA, SHIELD, TURRET, type Figure } from './figures.ts';
import { bake, glowMat, Rig, type Baked, type Mat } from './rig.ts';

export const TEX = {
  player: 'fig:omega',
  enemy: (type: string) => 'fig:' + type,
  boss: (id: number) => 'fig:boss' + id,
  shield: 'fig:shield',
  turret: 'fig:turret',
  blast: 'fig:blast',
  shot: 'fig:shot',
  ground: 'ground',
  veins: 'veins',
  dark: 'dark',
  glow: 'glow',
  /** White version of `glow`, meant to be tinted. */
  light: 'light',
  fog: 'fog',
  sigil: 'sigil',
  vignette: 'vignette',
};
/** Frame names inside a figure atlas: the sprite, its white hit-flash silhouette and its additive halo. */
export const flashOf = (f: number) => 'f' + f;
export const glowOf = (f: number) => 'g' + f;

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

/** Soft halo around the emissive pixels: each one spreads to its 5×5 neighborhood. */
function halo(b: Baked): ImageData {
  const { w, h, glow } = b, out = new Float32Array(w * h * 3);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const o = (j * w + i) * 4, a = glow[o + 3] / 255;
    if (!a) continue;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const x = i + dx, y = j + dy;
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const d = Math.max(Math.abs(dx), Math.abs(dy)), k = a * (d === 0 ? 0.5 : d === 1 ? 0.13 : 0.05), q = (y * w + x) * 3;
      out[q] += glow[o] * k; out[q + 1] += glow[o + 1] * k; out[q + 2] += glow[o + 2] * k;
    }
  }
  const img = new ImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    // Additive: brightness goes into alpha so the color stays pure
    const m = Math.max(out[i * 3], out[i * 3 + 1], out[i * 3 + 2]);
    if (!m) continue;
    const k = 255 / m;
    img.data.set([out[i * 3] * k, out[i * 3 + 1] * k, out[i * 3 + 2] * k, Math.min(235, m)], i * 4);
  }
  return img;
}

type Kind = 'flash' | 'glow';
/** One canvas per figure holding all its frames (plus flash and glow variants), so a crowd draws in one batch. */
function atlas(scene: Phaser.Scene, key: string, frames: Baked[], extra: Kind[] = ['flash', 'glow']) {
  const { w, h } = frames[0], n = frames.length * (1 + extra.length), cols = Math.min(n, Math.floor(1024 / w)), [c, x] = canvas(cols * w, Math.ceil(n / cols) * h);
  const names: (string | number)[] = [];
  let i = 0;
  const put = (img: ImageData, name: string | number) => { x.putImageData(img, (i % cols) * w, Math.floor(i / cols) * h); names.push(name); i++; };
  frames.forEach((b, f) => {
    put(new ImageData(new Uint8ClampedArray(b.px), w, h), f);
    if (extra.includes('flash')) {
      const fl = new Uint8ClampedArray(b.px);
      for (let q = 0; q < fl.length; q += 4) fl[q] = fl[q + 1] = fl[q + 2] = 255;
      put(new ImageData(fl, w, h), flashOf(f));
    }
    if (extra.includes('glow')) put(halo(b), glowOf(f));
  });
  const tex = scene.textures.addCanvas(key, c)!;
  names.forEach((name, k) => tex.add(name, 0, (k % cols) * w, Math.floor(k / cols) * h, w, h));
}

const addFigure = (scene: Phaser.Scene, key: string, fig: Figure) => atlas(scene, key, Array.from({ length: fig.frames }, (_, f) => bakeFigure(fig, f)));

// ─────────────── Bullets ───────────────

/** Bullet silhouettes. Shape + color together tell the factions apart, also for color-blind players. */
type BulletShape = 'orb' | 'ring' | 'rice' | 'needle' | 'gem' | 'star' | 'plasma' | 'arrow';
const SHAPE: Record<number, BulletShape> = {
  0xff7a3c: 'rice', 0xffb23e: 'orb', 0xff5a3c: 'orb', 0xff3b5c: 'needle', 0xff4a6a: 'gem', 0x9dffbf: 'plasma',
  0x7ff0e0: 'star', 0xd9c6ff: 'arrow', 0xff8a3c: 'orb', 0xffde59: 'ring', 0x6bf3ff: 'needle',
};
/** Shapes that point along their flight, and shapes that spin or pulse instead. */
const AIMED = new Set<BulletShape>(['rice', 'needle', 'arrow']);
export const BULLET_DIRS = 24;
const SPIN_N = 6;

const mix = (c: number, to: number, k: number) => {
  const f = (s: number) => Math.round(((c >> s) & 255) * (1 - k) + ((to >> s) & 255) * k);
  return '#' + ((f(16) << 16) | (f(8) << 8) | f(0)).toString(16).padStart(6, '0');
};

function bulletRig(shape: BulletShape, col: number, r: number, a: number, phase: number): Rig {
  // Saturated rim, pale ring, white heart: reads on any background. The outline is a very dark tint of the color
  const rig = new Rig(mix(col, 0x05020a, 0.86)), m: Mat = glowMat(mix(col, 0x000000, 0.12), mix(col, 0x000000, 0), mix(col, 0xffffff, 0.45), '#ffffff', '#ffffff');
  const rim = glowMat(mix(col, 0x000000, 0)), dark = glowMat(mix(col, 0x05020a, 0.75)), white = glowMat('#ffffff'), c = Math.cos(a), s = Math.sin(a), R = r + 1.1;
  const at = (d: number, n = 0): [number, number] => [c * d - s * n, s * d + c * n];
  const star = (n: number, r1: number, r2: number, rot: number) => Array.from({ length: n * 2 }, (_, i) => { const q = rot + (i * Math.PI) / n, d = i % 2 ? r2 : r1; return [Math.cos(q) * d, Math.sin(q) * d] as [number, number]; });
  switch (shape) {
    case 'rice': rig.cap(m, c * -1.6, s * -1.6, R * 0.72, c * 1.6, s * 1.6, R * 0.86); break;
    case 'needle': rig.cap(m, c * -4.5, s * -4.5, 0.7, c * 1.5, s * 1.5, R * 0.68); break;
    case 'arrow': rig.poly(rim, [at(R + 2), at(-R, R), at(-R * 0.4), at(-R, -R)], 0.5, 0.5); rig.cap(white, c * -0.6, s * -0.6, 0.6, c * 2, s * 2, 0.9); break;
    case 'gem': rig.poly(rim, star(4, R + 1.2, R * 0.72, phase * (Math.PI / 2)), 0.5, 0.5); rig.ell(white, 0, 0, R * 0.42); break;
    case 'star': rig.poly(rim, star(5, R + 1.4, R * 0.6, phase * (TAU / 5)), 0.5, 0.5); rig.ell(white, 0, 0, R * 0.45); break;
    case 'plasma': { const q = R + 0.35 + Math.sin(phase * TAU) * 0.55; rig.ell(m, 0, 0, q, 2 * R + 0.7 - q); break; }
    case 'ring': rig.ell(rim, 0, 0, R + 0.4); rig.ell(dark, 0, 0, R * 0.66); rig.ell(white, 0, 0, R * 0.36); break;
    default: rig.ell(m, 0, 0, R + 0.2);
  }
  return rig;
}

/** Atlas for a bullet color/radius, created on first use. */
export function bulletTexture(scene: Phaser.Scene, col: number, r: number): string {
  const key = `blt:${col}:${r}`;
  if (scene.textures.exists(key)) return key;
  const shape = SHAPE[col] ?? 'orb', aimed = AIMED.has(shape), n = aimed ? BULLET_DIRS : SPIN_N, box = Math.ceil(r * 2 + (aimed ? 12 : 8)) | 1;
  atlas(scene, key, Array.from({ length: n }, (_, i) => bake(bulletRig(shape, col, r, aimed ? (i / n) * TAU : 0, i / n), box, box)), []);
  return key;
}
export const bulletFrame = (col: number, vx: number, vy: number, t: number) =>
  AIMED.has(SHAPE[col] ?? 'orb') ? dirFrame(Math.atan2(vy, vx), BULLET_DIRS) : Math.floor(t * 12) % SPIN_N;

/** Index of angle `a` among `n` baked directions. */
export const dirFrame = (a: number, n: number) => ((Math.round((a / TAU) * n) % n) + n) % n;

export const SHOT_DIRS = 32;
function addShot(scene: Phaser.Scene) {
  const m = glowMat('#1f5fd0', '#3f97f7', '#a8dcff', '#ffffff');
  atlas(scene, TEX.shot, Array.from({ length: SHOT_DIRS }, (_, i) => {
    const a = (i / SHOT_DIRS) * TAU, c = Math.cos(a), s = Math.sin(a);
    return bake(new Rig('#0a1f52').cap(m, -c * 4.5, -s * 4.5, 0.5, c * 2.5, s * 2.5, 1.6), 17, 17);
  }), []);
}

// ─────────────── Explosions ───────────────

export const BLAST_N = 10;
/** Fireball strip: white flash → rolling fire → smoke puffs drifting apart. */
function addBlast(scene: Phaser.Scene) {
  // Fixed puff layout (golden angle) so every frame of the strip belongs to the same explosion
  const puffs = Array.from({ length: 11 }, (_, i) => ({ a: i * 2.4, d: 5 + ((i * 7) % 5) * 1.9, r: 3.8 + ((i * 5) % 4), k: ((i * 3) % 5) / 14 }));
  const fire = glowMat('#c4321c', '#ff6a2a', '#ffb23e', '#fff0a8', '#ffffff'), cool = glowMat('#6a1c1a', '#c4321c', '#ff6a2a', '#ffb23e');
  const smoke: Mat = { ramp: ['#17111c', '#2a2130', '#433748', '#5f5062'] };
  atlas(scene, TEX.blast, Array.from({ length: BLAST_N }, (_, f) => {
    const k = f / (BLAST_N - 1), r = new Rig('#120a14');
    if (f === 0) r.ell(glowMat('#fff0a8', '#ffffff'), 0, 0, 13);
    else for (const p of puffs) {
      const q = Math.max(0, k - p.k), size = p.r * (1.25 - q * 1.05), d = p.d * (0.5 + Math.sqrt(k) * 1.1);
      if (size > 0.6) r.ell(k < 0.38 ? fire : k < 0.62 ? cool : smoke, Math.cos(p.a) * d, Math.sin(p.a) * d - k * k * 7, size);
    }
    return bake(r, 52, 52);
  }), []);
}

// ─────────────── Arena ───────────────

/** Wrecked test-zone floor: slabs, roads, craters and debris around the pit where Omega was born. Dark and desaturated. */
function addGround(scene: Phaser.Scene) {
  const rnd = Math.random, T = 25;
  const [c, g] = canvas(W, H), [vc, v] = canvas(W, H);
  const px = (col: string, x: number, y: number, w = 1, h = 1) => { g.fillStyle = col; g.fillRect(x | 0, y | 0, w, h); };
  // Slabs: each tile gets its own tone, a lit top-left edge and a dark seam
  const tones = ['#231d30', '#201a2c', '#262034', '#1e1929', '#282136', '#221e33'];
  for (let ty = 0; ty < H; ty += T) for (let tx = 0; tx < W; tx += T) {
    g.fillStyle = tones[(rnd() * tones.length) | 0];
    g.fillRect(tx, ty, T, T);
    px('#322a44', tx + 1, ty + 1, T - 2, 1); px('#2c253c', tx + 1, ty + 1, 1, T - 2);
    px('#0f0b17', tx, ty + T - 1, T, 1); px('#0f0b17', tx + T - 1, ty, 1, T);
    px('#3a314e', tx + 3, ty + 3); px('#3a314e', tx + T - 5, ty + 3); px('#3a314e', tx + 3, ty + T - 5); px('#3a314e', tx + T - 5, ty + T - 5);
    if (rnd() < 0.22) { // broken corner showing the dirt below
      const cx = tx + (rnd() < 0.5 ? 1 : T - 9), cy = ty + (rnd() < 0.5 ? 1 : T - 8);
      for (let k = 0; k < 8; k++) { const h = 2 + ((rnd() * 5) | 0); px('#120d1a', cx + k, cy + 1, 1, h); px('#3a3046', cx + k, cy + 1 + h, 1, 1); }
    }
  }
  const noise = ['#2c2540', '#191424', '#302845', '#251f34'];
  for (let i = 0; i < 3600; i++) px(noise[(rnd() * 4) | 0], rnd() * W, rnd() * H, rnd() < 0.2 ? 2 : 1);
  // Service road crossing the zone, with worn lane paint
  g.fillStyle = 'rgba(12,9,18,0.45)'; g.fillRect(0, 158, W, 30); g.fillRect(292, 0, 30, H);
  for (let x = 6; x < W; x += 22) if (rnd() < 0.8 && (x < 284 || x > 322)) px('rgba(216,190,120,0.22)', x, 172, 11, 2);
  for (let y = 4; y < H; y += 22) if (rnd() < 0.8 && (y < 150 || y > 190)) px('rgba(216,190,120,0.22)', 306, y, 2, 11);
  // Tire tracks
  for (let i = 0; i < 5; i++) { let x = rnd() * W, y = rnd() * H, a = rnd() * TAU; const da = (rnd() - 0.5) * 0.04; for (let k = 0; k < 70; k++) { if (k % 3) { px('rgba(8,6,12,0.4)', x, y, 2, 1); px('rgba(8,6,12,0.4)', x + Math.sin(a) * 8, y - Math.cos(a) * 8, 2, 1); } x += Math.cos(a) * 2; y += Math.sin(a) * 2; a += da; } }
  // Oil stains and dim irradiated puddles (teal stays far below bullet brightness)
  for (let i = 0; i < 10; i++) {
    const cx = rnd() * W, cy = rnd() * H, r = 6 + rnd() * 12, teal = rnd() < 0.4;
    g.fillStyle = teal ? 'rgba(60,150,140,0.12)' : 'rgba(6,4,10,0.5)';
    g.beginPath(); g.ellipse(cx, cy, r, r * 0.55, rnd(), 0, TAU); g.fill();
    if (teal) px('rgba(140,230,215,0.16)', cx - r * 0.4, cy - 1, r * 0.6, 1);
  }
  const crater = (cx: number, cy: number, r: number) => {
    g.fillStyle = 'rgba(12,8,16,0.5)'; g.beginPath(); g.ellipse(cx, cy, r + 5, (r + 5) * 0.62, 0, 0, TAU); g.fill();
    g.fillStyle = '#453955'; g.beginPath(); g.ellipse(cx, cy + 1.5, r + 1.5, r * 0.62 + 1.5, 0, 0, TAU); g.fill();
    g.fillStyle = '#17111f'; g.beginPath(); g.ellipse(cx, cy, r, r * 0.6, 0, 0, TAU); g.fill();
    g.fillStyle = '#0b0810'; g.beginPath(); g.ellipse(cx - r * 0.06, cy - r * 0.08, r * 0.78, r * 0.42, 0, 0, TAU); g.fill();
    for (let k = 0; k < r; k++) { const a = rnd() * TAU, d = r + 2 + rnd() * r * 0.8; px(rnd() < 0.5 ? '#3a3048' : '#120d1a', cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.62, 1 + (rnd() < 0.3 ? 1 : 0), 1); }
  };
  for (let i = 0; i < 9; i++) { const a = rnd() * TAU, d = 80 + rnd() * 90; crater(W / 2 + Math.cos(a) * d * 1.15, H / 2 + Math.sin(a) * d * 0.62, 5 + rnd() * 11); }
  // Cracks, some with dead grass tufts
  for (let i = 0; i < 18; i++) {
    let x = rnd() * W, y = rnd() * H;
    g.strokeStyle = '#0d0914'; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += (rnd() - 0.5) * 18; y += (rnd() - 0.5) * 18; g.lineTo(x, y); }
    g.stroke();
    if (rnd() < 0.6) { px('#39452c', x, y - 1, 1, 2); px('#4a5a36', x + 1, y - 2, 1, 3); px('#39452c', x + 2, y - 1, 1, 2); }
  }
  // Ground zero: the pit where the reactor burst, with fissures that still carry its light (`veins`, additive)
  const X = W / 2, Y = H / 2;
  g.strokeStyle = 'rgba(255,210,94,0.10)'; g.lineWidth = 2;
  g.beginPath(); g.arc(X, Y, 58, 0, TAU); g.stroke(); g.lineWidth = 1; g.beginPath(); g.arc(X, Y, 63, 0, TAU); g.stroke();
  crater(X, Y, 30);
  v.lineCap = 'round';
  for (let i = 0; i < 13; i++) {
    let a = (i / 13) * TAU + rnd() * 0.3, x = X + Math.cos(a) * 12, y = Y + Math.sin(a) * 7;
    const n = 7 + ((rnd() * 7) | 0);
    for (let k = 0; k < n; k++) {
      const nx = x + Math.cos(a) * 6, ny = y + Math.sin(a) * 4, f = 1 - k / n;
      g.strokeStyle = '#080510'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
      v.strokeStyle = `rgba(50,120,255,${0.3 * f})`; v.lineWidth = 4; v.beginPath(); v.moveTo(x, y); v.lineTo(nx, ny); v.stroke();
      v.strokeStyle = `rgba(150,210,255,${0.75 * f})`; v.lineWidth = 1; v.beginPath(); v.moveTo(x, y); v.lineTo(nx, ny); v.stroke();
      x = nx; y = ny; a += (rnd() - 0.5) * 0.9;
    }
  }
  const pit = v.createRadialGradient(X, Y, 0, X, Y, 44);
  pit.addColorStop(0, 'rgba(90,170,255,0.5)'); pit.addColorStop(1, 'rgba(30,80,200,0)');
  v.fillStyle = pit; v.fillRect(X - 44, Y - 44, 88, 88);
  g.font = 'bold 9px monospace'; g.fillStyle = 'rgba(255,210,94,0.16)'; g.textAlign = 'center';
  g.fillText('ZONA DE TESTE 7', X, Y + 78);
  // Rubble chunks with a lit top
  for (let i = 0; i < 70; i++) { const x = rnd() * W, y = rnd() * H, w = 2 + ((rnd() * 3) | 0); px('#0d0914', x, y + 1, w + 1, 2); px('#40364f', x, y, w, 2); px('#5a4d6c', x, y, w - 1, 1); }
  // Sandbags, concrete barriers and drums along the edges
  const bags = (x0: number, y0: number, n: number) => { for (let r = 0; r < 2; r++) for (let k = 0; k < n - r; k++) { const x = x0 + k * 7 + r * 3, y = y0 - r * 3; px('#0f0b12', x, y + 3, 7, 2); px('#4a4234', x, y, 6, 4); px('#6a5f4a', x + 1, y, 4, 1); } };
  bags(8, 40, 5); bags(W - 52, H - 14, 6); bags(W - 44, 44, 4); bags(14, H - 26, 4); bags(150, H - 8, 5); bags(120, 32, 4);
  const barrier = (x: number, y: number) => { px('#0d0914', x + 1, y + 5, 20, 3); px('#4c4658', x, y, 20, 6); px('#6e6780', x, y, 20, 1); for (let k = 0; k < 20; k += 6) px('#8a5a2c', x + k, y + 2, 3, 2); };
  barrier(230, 26); barrier(60, 96); barrier(340, 118); barrier(180, 204);
  const drum = (x: number, y: number, col: string) => {
    g.fillStyle = '#0b090e'; g.beginPath(); g.arc(x + 1, y + 2, 5, 0, TAU); g.fill();
    g.fillStyle = col; g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, 3, 0, TAU); g.stroke();
    px('rgba(255,255,255,0.28)', x - 3, y - 3, 2, 1);
  };
  drum(30, 60, '#6a3a2a'); drum(41, 57, '#44583a'); drum(W - 22, H - 36, '#6a3a2a'); drum(W - 60, 34, '#3c4460'); drum(W - 49, 31, '#6a3a2a');
  // Hazard stripes
  g.fillStyle = 'rgba(255,150,60,0.14)';
  for (let i = 0; i < W; i += 8) { g.fillRect(i, H - 3, 4, 3); g.fillRect(i, 0, 4, 3); }
  scene.textures.addCanvas(TEX.ground, c);
  scene.textures.addCanvas(TEX.veins, vc);
}

/** Darkness around Omega's light: transparent in the middle, deep violet at the edges. Drawn under the sprites only. */
function addDark(scene: Phaser.Scene) {
  const w = W * 2, h = H * 2, [c, x] = canvas(w, h);
  const g = x.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, 250);
  g.addColorStop(0, 'rgba(8,4,16,0)');
  g.addColorStop(0.4, 'rgba(8,4,16,0.24)');
  g.addColorStop(1, 'rgba(8,4,16,0.6)');
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  scene.textures.addCanvas(TEX.dark, c);
}

function addLight(scene: Phaser.Scene, key: string, stops: [number, string][]) {
  const [c, x] = canvas(64, 64), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [at, col] of stops) g.addColorStop(at, col);
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  scene.textures.addCanvas(key, c);
}

/** Seamless low mist: soft blobs wrapped around the tile edges. */
function addFog(scene: Phaser.Scene) {
  const S = 256, [c, x] = canvas(S, S);
  for (let i = 0; i < 46; i++) {
    const cx = Math.random() * S, cy = Math.random() * S, r = 18 + Math.random() * 42, a = 0.05 + Math.random() * 0.1;
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      const g = x.createRadialGradient(cx + ox, cy + oy, 0, cx + ox, cy + oy, r);
      g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(cx + ox - r, cy + oy - r, r * 2, r * 2);
    }
  }
  scene.textures.addCanvas(TEX.fog, c);
}

/** The seal that turns under a hero: rings, a star polygon and rune ticks. White, tinted per boss. */
function addSigil(scene: Phaser.Scene) {
  const S = 128, m = S / 2, [c, x] = canvas(S, S);
  x.strokeStyle = '#fff'; x.fillStyle = '#fff'; x.lineWidth = 1.5;
  for (const r of [62, 56, 34]) { x.beginPath(); x.arc(m, m, r, 0, TAU); x.stroke(); }
  for (const off of [0, Math.PI / 3]) { x.beginPath(); for (let i = 0; i < 3; i++) { const a = off + (i * TAU) / 3; x.lineTo(m + Math.cos(a) * 56, m + Math.sin(a) * 56); } x.closePath(); x.stroke(); }
  for (let i = 0; i < 36; i++) { const a = (i / 36) * TAU; x.save(); x.translate(m + Math.cos(a) * 59, m + Math.sin(a) * 59); x.rotate(a); x.fillRect(-2, -1, i % 3 ? 2 : 5, i % 3 ? 1 : 3); x.restore(); }
  scene.textures.addCanvas(TEX.sigil, c);
}

function addVignette(scene: Phaser.Scene) {
  const [c, x] = canvas(W, H);
  const g = x.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, W * 0.64);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(4,0,10,.5)');
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  scene.textures.addCanvas(TEX.vignette, c);
}

export function buildTextures(scene: Phaser.Scene) {
  addFigure(scene, TEX.player, OMEGA);
  for (const [type, fig] of Object.entries(ENEMY_FIG)) addFigure(scene, TEX.enemy(type), fig);
  BOSS_FIG.forEach((fig, id) => addFigure(scene, TEX.boss(id), fig));
  addFigure(scene, TEX.shield, SHIELD);
  addFigure(scene, TEX.turret, TURRET);
  addShot(scene);
  addBlast(scene);
  addGround(scene);
  addDark(scene);
  // Omega's body light is icy blue-white
  addLight(scene, TEX.glow, [[0, 'rgba(190,230,255,.6)'], [0.4, 'rgba(70,150,255,.2)'], [1, 'rgba(0,0,0,0)']]);
  addLight(scene, TEX.light, [[0, 'rgba(255,255,255,.8)'], [0.35, 'rgba(255,255,255,.28)'], [1, 'rgba(255,255,255,0)']]);
  addFog(scene);
  addSigil(scene);
  addVignette(scene);
}
