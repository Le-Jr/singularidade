// Builds every texture procedurally at boot (no image files): sprites, flash silhouettes, bullets, ground, glow, vignette.
import Phaser from 'phaser';
import { H, TAU, W } from '../sim/util.ts';
import { BOSS_GLOW, BOSS_PALETTES, ENEMY_ART, BOSS_ROWS, PLAYER, type PixelArt } from './art.ts';

export const TEX = {
  player: 'spr:player',
  enemy: (type: string) => 'spr:' + type,
  boss: (id: number) => 'spr:boss' + id,
  /** White silhouette used for the 60 ms hit flash. */
  flash: (key: string) => key + ':flash',
  /** Animation frame n (0 is the base key). */
  frame: (key: string, n: number) => (n ? key + ':' + n : key),
  /** Second animation frame (falls back to the first when the art has no `alt`). */
  alt: (key: string) => key + ':1',
  /** Additive halo of the emissive pixels, padded by GLOW_PAD on every side. */
  glow2: (key: string) => key + ':glow',
  ground: 'ground',
  dark: 'dark',
  glow: 'glow',
  vignette: 'vignette',
};

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

/** Padding (px) around a sprite's emissive halo texture. */
export const GLOW_PAD = 2;

function paint(rows: string[], pal: Record<string, string>, w: number, h: number) {
  const [c, x] = canvas(w, h);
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

function silhouette(src: HTMLCanvasElement) {
  const [f, fx] = canvas(src.width, src.height);
  fx.drawImage(src, 0, 0);
  fx.globalCompositeOperation = 'source-in';
  fx.fillStyle = '#fff';
  fx.fillRect(0, 0, src.width, src.height);
  return f;
}

/** Soft halo around each emissive pixel: a faint 5×5, a brighter 3×3 and the pixel itself. */
function halo(rows: string[], pal: Record<string, string>, glow: string, w: number, h: number) {
  const P = GLOW_PAD, [c, x] = canvas(w + P * 2, h + P * 2);
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (!glow.includes(row[i]) || !pal[row[i]]) continue;
      x.fillStyle = pal[row[i]];
      x.globalAlpha = 0.12; x.fillRect(i, j, 5, 5);
      x.globalAlpha = 0.3; x.fillRect(i + 1, j + 1, 3, 3);
      x.globalAlpha = 0.9; x.fillRect(i + P, j + P, 1, 1);
    }
  });
  return c;
}

function addSprite(scene: Phaser.Scene, key: string, art: PixelArt) {
  const frames = art.frames ?? [art.rows, art.alt ?? art.rows];
  const w = Math.max(...frames.flat().map(r => r.length)), h = Math.max(...frames.map(f => f.length));
  frames.forEach((rows, n) => {
    const k = TEX.frame(key, n), c = paint(rows, art.pal, w, h);
    scene.textures.addCanvas(k, c);
    scene.textures.addCanvas(TEX.flash(k), silhouette(c));
    if (art.glow) scene.textures.addCanvas(TEX.glow2(k), halo(rows, art.pal, art.glow, w, h));
  });
}

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

/** Radial-gradient bullet texture, created on first use per color/radius. */
export function bulletTexture(scene: Phaser.Scene, col: number, r: number): string {
  const key = `blt:${col}:${r}`;
  if (scene.textures.exists(key)) return key;
  const s = Math.ceil((r + 3) * 2) + 1, m = s / 2;
  const [c, x] = canvas(s, s);
  const g = x.createRadialGradient(m, m, 0, m, m, m);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(Math.min(0.85, (r * 0.7) / m), hex(col));
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.beginPath();
  x.arc(m, m, m, 0, TAU);
  x.fill();
  scene.textures.addCanvas(key, c);
  return key;
}

/** Wrecked test-zone floor: beveled concrete slabs, stains, scorch, rubble, sandbags and drums. Dark and desaturated. */
function addGround(scene: Phaser.Scene) {
  const rnd = Math.random, T = 25;
  const [c, g] = canvas(W, H);
  const px = (col: string, x: number, y: number, w = 1, h = 1) => { g.fillStyle = col; g.fillRect(x | 0, y | 0, w, h); };
  g.fillStyle = '#15111c';
  g.fillRect(0, 0, W, H);
  // Slabs: each tile gets its own tone, a lit top-left edge and a dark seam
  const tones = ['#17131f', '#15111c', '#191422', '#14101a', '#1a1524'];
  for (let ty = 0; ty < H; ty += T) for (let tx = 0; tx < W; tx += T) {
    g.fillStyle = tones[(rnd() * tones.length) | 0];
    g.fillRect(tx, ty, T, T);
    px('#211b2c', tx + 1, ty + 1, T - 2, 1); px('#1e1828', tx + 1, ty + 1, 1, T - 2);
    px('#0d0a12', tx, ty + T - 1, T, 1); px('#0d0a12', tx + T - 1, ty, 1, T);
    if (rnd() < 0.18) { // broken corner
      const cx = tx + (rnd() < 0.5 ? 1 : T - 7), cy = ty + (rnd() < 0.5 ? 1 : T - 6);
      for (let k = 0; k < 6; k++) px('#0f0c15', cx + k, cy + ((rnd() * 4) | 0), 1, 2);
    }
  }
  const noise = ['#1c1726', '#110e17', '#201a2b', '#181320'];
  for (let i = 0; i < 4200; i++) px(noise[(rnd() * 4) | 0], rnd() * W, rnd() * H, rnd() < 0.2 ? 2 : 1);
  // Oil stains and dim irradiated puddles (teal stays far below bullet brightness)
  for (let i = 0; i < 9; i++) {
    const cx = rnd() * W, cy = rnd() * H, r = 6 + rnd() * 12, teal = rnd() < 0.35;
    g.fillStyle = teal ? 'rgba(60,140,130,0.07)' : 'rgba(5,4,8,0.45)';
    g.beginPath(); g.ellipse(cx, cy, r, r * 0.55, rnd(), 0, TAU); g.fill();
    if (teal) { g.fillStyle = 'rgba(120,220,200,0.08)'; g.fillRect(cx - r * 0.4, cy - 1, r * 0.5, 1); }
  }
  // Craters with a lit lower rim
  for (let i = 0; i < 11; i++) {
    const cx = rnd() * W, cy = rnd() * H, r = 5 + rnd() * 14;
    g.fillStyle = 'rgba(20,12,24,0.6)';
    g.beginPath(); g.ellipse(cx, cy, r + 4, (r + 4) * 0.6, 0, 0, TAU); g.fill();
    g.fillStyle = '#0c0910';
    g.beginPath(); g.ellipse(cx, cy, r, r * 0.6, 0, 0, TAU); g.fill();
    g.strokeStyle = '#2c2338'; g.lineWidth = 1;
    g.beginPath(); g.ellipse(cx, cy + 1, r + 1, r * 0.6 + 1, 0, Math.PI * 0.05, Math.PI * 0.95); g.stroke();
    for (let k = 0; k < 5; k++) { const a = rnd() * TAU, d = r + 3 + rnd() * 6; px('#231c2d', cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.6, 2, 1); }
  }
  // Cracks, some with dead grass tufts
  for (let i = 0; i < 16; i++) {
    let x = rnd() * W, y = rnd() * H;
    g.strokeStyle = '#0b0910'; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += (rnd() - 0.5) * 18; y += (rnd() - 0.5) * 18; g.lineTo(x, y); }
    g.stroke();
    if (rnd() < 0.5) { px('#2a3022', x, y - 1, 1, 2); px('#343a26', x + 1, y - 2, 1, 3); px('#2a3022', x + 2, y - 1, 1, 2); }
  }
  // Painted target circle and test-zone stencil in the middle
  g.strokeStyle = 'rgba(255,210,94,0.05)'; g.lineWidth = 2;
  g.beginPath(); g.arc(W / 2, H / 2, 46, 0, TAU); g.stroke();
  g.beginPath(); g.arc(W / 2, H / 2, 30, 0, TAU); g.stroke();
  g.font = 'bold 22px monospace'; g.fillStyle = 'rgba(255,210,94,0.045)'; g.textAlign = 'center';
  g.fillText('ZONA DE TESTE 7', W / 2, H / 2 + 8);
  // Scorch marks from earlier tests
  for (let i = 0; i < 6; i++) {
    const cx = rnd() * W, cy = rnd() * H, gr = g.createRadialGradient(cx, cy, 0, cx, cy, 14);
    gr.addColorStop(0, 'rgba(0,0,0,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(cx - 14, cy - 14, 28, 28);
  }
  // Rubble chunks with a lit top
  for (let i = 0; i < 46; i++) { const x = rnd() * W, y = rnd() * H, w = 2 + ((rnd() * 3) | 0); px('#0c0a10', x, y + 1, w, 2); px('#2a2233', x, y, w, 1); }
  // Sandbag walls along the edges
  const bags = (x0: number, y0: number, n: number) => {
    for (let k = 0; k < n; k++) { px('#0e0b10', x0 + k * 6, y0 + 3, 6, 2); px('#2e2a24', x0 + k * 6, y0, 5, 3); px('#3c372d', x0 + k * 6 + 1, y0, 3, 1); }
  };
  bags(8, 14, 5); bags(W - 46, H - 22, 6); bags(W - 40, 30, 4); bags(14, H - 40, 3);
  // Oil drums seen from above
  const drum = (x: number, y: number, col: string) => {
    g.fillStyle = '#0b090e'; g.beginPath(); g.arc(x + 1, y + 2, 5, 0, TAU); g.fill();
    g.fillStyle = col; g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.beginPath(); g.arc(x, y, 3, 0, TAU); g.stroke();
    px('rgba(255,255,255,0.12)', x - 3, y - 3, 2, 1);
  };
  drum(30, 24, '#3a2a22'); drum(41, 22, '#2f3a2a'); drum(W - 22, H - 36, '#3a2a22'); drum(W - 60, 18, '#2c2f3a');
  // Hazard stripes
  g.fillStyle = 'rgba(255,90,60,0.07)';
  for (let i = 0; i < 10; i++) { g.fillRect(i * 8, H - 6, 4, 6); g.fillRect(W - 80 + i * 8, 0, 4, 6); }
  scene.textures.addCanvas(TEX.ground, c);
}

/** Darkness around Omega's light: transparent in the middle, deep violet at the edges. Drawn under the sprites only. */
function addDark(scene: Phaser.Scene) {
  const w = W * 2, h = H * 2, [c, x] = canvas(w, h);
  const g = x.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, 240);
  g.addColorStop(0, 'rgba(6,3,12,0)');
  g.addColorStop(0.45, 'rgba(6,3,12,0.3)');
  g.addColorStop(1, 'rgba(6,3,12,0.62)');
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  scene.textures.addCanvas(TEX.dark, c);
}

function addGlow(scene: Phaser.Scene) {
  const [c, x] = canvas(64, 64);
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  // Omega's body light: icy blue-white
  g.addColorStop(0, 'rgba(190,230,255,.6)');
  g.addColorStop(0.4, 'rgba(70,150,255,.2)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  scene.textures.addCanvas(TEX.glow, c);
}

function addVignette(scene: Phaser.Scene) {
  const [c, x] = canvas(W, H);
  const g = x.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,.5)');
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  scene.textures.addCanvas(TEX.vignette, c);
}

export function buildTextures(scene: Phaser.Scene) {
  addSprite(scene, TEX.player, PLAYER);
  for (const [type, art] of Object.entries(ENEMY_ART)) addSprite(scene, TEX.enemy(type), art);
  BOSS_PALETTES.forEach((pal, id) => addSprite(scene, TEX.boss(id), { rows: BOSS_ROWS[id], pal, glow: BOSS_GLOW[id] }));
  addGround(scene);
  addDark(scene);
  addGlow(scene);
  addVignette(scene);
}
