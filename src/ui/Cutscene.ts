// The origin story, told as an animated pixel cutscene before the first run (and from "História" in the menu):
// the night shift at Test Zone 7, the researcher locked in with the reactor, the flash that unmakes them, Omega
// putting himself back together atom by atom, his first act, and everyone who now wants to stop him.
// Click / Enter / Space jumps to the next shot; Esc or "Pular" ends it.
import type { SoundKey } from '../audio/Synth.ts';
import { omegaRig, TURRET_DIRS } from '../render/figures.ts';
import { BOSSES } from '../sim/data/bosses.ts';
import { H, TAU, W } from '../sim/util.ts';
import { rigCanvas, sprite } from './pixels.ts';
import { blit, facility, ground, HORIZON, light, moon, omega, ridge, searchlight, sky, vignette, type Ctx } from './scenery.ts';

interface Shot {
  id: string;
  dur: number;
  /** Caption; text between asterisks is highlighted. */
  cap: string;
  /** How tense the score is during the shot, 0 (night) to 1 (war). */
  tension: number;
  /** Sounds fired when the shot's local time crosses `at`. */
  cues?: { at: number; k: SoundKey }[];
  draw(c: Ctx, t: number, d: number): void;
}

interface Speck { x: number; y: number; tx: number; ty: number; vx: number; vy: number; d: number; col: string }

const rnd = Math.random;
const clamp01 = (k: number) => Math.max(0, Math.min(1, k));
const ease = (k: number) => 1 - Math.pow(1 - clamp01(k), 3);
const inOut = (k: number) => { k = clamp01(k); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
/** Cheap deterministic noise for things that must hold still between frames. */
const hash = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
const CHARS_PER_S = 40;
/** Fade to/from black at the edges of a shot (s). */
const FADE = 0.4;

/** Opaque pixels of a sprite centered on (cx, cy), one out of `step`². */
function pixelsOf(img: HTMLCanvasElement, cx: number, cy: number, step = 2) {
  const d = img.getContext('2d')!.getImageData(0, 0, img.width, img.height).data, out: { x: number; y: number; col: string }[] = [];
  for (let j = 0; j < img.height; j += step) for (let i = 0; i < img.width; i += step) {
    const o = (j * img.width + i) * 4;
    if (d[o + 3] > 128) out.push({ x: cx + i - img.width / 2, y: cy + j - img.height / 2, col: `rgb(${d[o]},${d[o + 1]},${d[o + 2]})` });
  }
  return out;
}

/** Zooms the camera around a point. */
function camera(c: Ctx, x: number, y: number, z: number) { c.translate(W / 2, H / 2); c.scale(z, z); c.translate(-x, -y); }

// ---- Shared interior: the reactor test chamber ----
const CH = { x: 236, y: 46, w: 100, h: 130 }, FLOOR = 176;

function lab(c: Ctx, t: number, core: number, alarm: number) {
  c.fillStyle = '#141021';
  c.fillRect(0, 0, W, H);
  // Wall panels with rivets, pipes and a cable tray
  for (let x = 0; x < W; x += 40) {
    c.fillStyle = '#1c1730'; c.fillRect(x + 1, 24, 38, FLOOR - 24);
    c.fillStyle = '#2a2344'; c.fillRect(x + 1, 24, 38, 1); c.fillRect(x + 1, 24, 1, FLOOR - 24);
    c.fillStyle = '#0c0914'; c.fillRect(x, 24, 1, FLOOR - 24); c.fillRect(x + 1, 98, 38, 1);
    c.fillStyle = '#3a3258'; for (const [dx, dy] of [[4, 28], [34, 28], [4, 93], [34, 93]]) c.fillRect(x + dx, dy, 1, 1);
  }
  for (const [y, h, col, hi] of [[8, 5, '#2c2542', '#463c66'], [16, 4, '#3a2a26', '#6a4a34']] as const) { c.fillStyle = col; c.fillRect(0, y, W, h); c.fillStyle = hi; c.fillRect(0, y, W, 1); for (let x = 20; x < W; x += 66) { c.fillStyle = '#0c0914'; c.fillRect(x, y - 1, 3, h + 2); } }
  // Reflective floor
  c.fillStyle = '#0e0b18';
  c.fillRect(0, FLOOR, W, H - FLOOR);
  c.fillStyle = '#211a36';
  for (let i = 0; i < 6; i++) c.fillRect(0, FLOOR + 1 + i * i * 2, W, 1);
  for (let x = 186; x < CH.x - 6; x += 8) { c.fillStyle = 'rgba(255,190,60,0.4)'; c.fillRect(x, FLOOR + 6, 4, 3); }
  // Consoles on the left
  for (let i = 0; i < 3; i++) {
    const x = 12 + i * 56;
    light(c, x + 24, 142, 44, alarm ? '255,70,70' : '80,190,255', 0.14);
    c.fillStyle = '#241d38'; c.fillRect(x, 126, 48, FLOOR - 126);
    c.fillStyle = '#3a3058'; c.fillRect(x, 126, 48, 3);
    c.fillStyle = '#171126'; c.fillRect(x + 3, 164, 42, 9);
    c.fillStyle = '#04080f'; c.fillRect(x + 5, 132, 38, 22);
    c.fillStyle = alarm ? '#2a0a10' : '#07202e'; c.fillRect(x + 6, 133, 36, 20);
    c.fillStyle = alarm ? '#ff5a5a' : '#5ad0ff';
    if (i === 1) for (let k = 0; k < 9; k++) { const h = 3 + Math.abs(Math.sin(t * 2.3 + k * 1.7)) * (8 + alarm * 6); c.fillRect(x + 8 + k * 4, 152 - h, 2, h); }
    else for (let k = 0; k < 34; k++) c.fillRect(x + 7 + k, 143 + Math.round(Math.sin(t * 6 + k * 0.5 + i) * (3 + alarm * 5)), 1, 1);
    for (let k = 0; k < 7; k++) { c.fillStyle = Math.sin(t * 3 + i * 2 + k * 1.3) > 0 ? (alarm ? '#ff4a4a' : k % 2 ? '#7dffb0' : '#ffd25e') : '#332a4c'; c.fillRect(x + 5 + k * 6, 158, 3, 2); }
  }
  // Chamber: metal rings, glass and the core column
  const cx = CH.x + CH.w / 2, pulse = 0.75 + Math.sin(t * 5) * 0.25;
  light(c, cx, CH.y + CH.h / 2, 100 + core * 140, '90,190,255', (0.22 + core * 0.45) * pulse);
  c.fillStyle = '#0c1424';
  c.fillRect(CH.x, CH.y, CH.w, CH.h);
  c.fillStyle = '#16233c';
  for (let y = CH.y + 8; y < CH.y + CH.h; y += 16) c.fillRect(CH.x, y, CH.w, 3);
  const cw = 9 + core * 26, g = c.createLinearGradient(cx - cw, 0, cx + cw, 0);
  g.addColorStop(0, 'rgba(60,140,255,0)');
  g.addColorStop(0.35, 'rgba(110,190,255,0.7)');
  g.addColorStop(0.5, '#ffffff');
  g.addColorStop(0.65, 'rgba(110,190,255,0.7)');
  g.addColorStop(1, 'rgba(60,140,255,0)');
  c.fillStyle = g;
  c.fillRect(cx - cw, CH.y + 2, cw * 2, CH.h - 4);
  // Containment rings sliding on the column
  for (let i = 0; i < 4; i++) { const y = CH.y + 18 + i * 30 + Math.sin(t * (1.5 + core * 5) + i) * (3 + core * 6); c.fillStyle = '#4a5a88'; c.fillRect(cx - 17, y, 34, 4); c.fillStyle = '#a8c0f0'; c.fillRect(cx - 17, y, 34, 1); c.fillStyle = '#0c1424'; c.fillRect(cx - 17, y + 4, 34, 1); }
  for (const [y, h] of [[CH.y - 10, 12], [CH.y + CH.h - 2, 12]] as const) { c.fillStyle = '#322a4c'; c.fillRect(CH.x - 7, y, CH.w + 14, h); c.fillStyle = '#5a4e80'; c.fillRect(CH.x - 7, y, CH.w + 14, 2); for (let x = CH.x - 4; x < CH.x + CH.w + 4; x += 10) { c.fillStyle = 'rgba(255,190,60,0.55)'; c.fillRect(x, y + 5, 5, 3); } }
  // Beacon above the door
  const on = alarm > 0 && ((t * 4) | 0) % 2 === 0;
  c.fillStyle = on ? '#ff4a4a' : '#4a1a1a';
  c.fillRect(CH.x + 6, CH.y - 16, 7, 6);
  if (on) light(c, CH.x + 9, CH.y - 13, 60, '255,60,60', 0.5);
}

/** Glass and door drawn over whoever stands inside the chamber. `door` 0 = open, 1 = shut. */
function chamberFront(c: Ctx, door: number) {
  c.fillStyle = 'rgba(150,210,255,0.09)';
  c.fillRect(CH.x, CH.y, CH.w, CH.h);
  c.fillStyle = 'rgba(255,255,255,0.16)';
  c.beginPath(); c.moveTo(CH.x + 14, CH.y + 2); c.lineTo(CH.x + 30, CH.y + 2); c.lineTo(CH.x + 8, CH.y + CH.h - 4); c.lineTo(CH.x + 2, CH.y + CH.h - 4); c.fill();
  c.fillRect(CH.x + CH.w - 8, CH.y + 4, 2, CH.h - 8);
  const dh = Math.round(CH.h * door);
  if (dh <= 0) return;
  c.fillStyle = '#3a3058'; c.fillRect(CH.x - 6, CH.y, 14, dh);
  c.fillStyle = '#5a4e80'; c.fillRect(CH.x - 6, CH.y, 2, dh);
  c.fillStyle = 'rgba(255,190,60,0.7)';
  for (let y = CH.y + 4; y < CH.y + dh - 3; y += 10) c.fillRect(CH.x - 3, y, 9, 4);
}

function ellipse(c: Ctx, x: number, y: number, rx: number, ry: number, col: string) { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill(); }

/** Star streaks rushing past the camera. */
function warp(c: Ctx, t: number, speed: number, alpha: number) {
  for (let i = 0; i < 110; i++) {
    const a = hash(i) * TAU, z = (hash(i + 500) + t * speed) % 1, r = z * z * 260, l = 1 + z * z * speed * 40;
    c.strokeStyle = `rgba(${i % 3 ? '150,200,255' : '255,255,255'},${z * alpha})`;
    c.beginPath(); c.moveTo(W / 2 + Math.cos(a) * r, 104 + Math.sin(a) * r); c.lineTo(W / 2 + Math.cos(a) * (r + l), 104 + Math.sin(a) * (r + l)); c.stroke();
  }
}

export class Cutscene {
  private ov: HTMLElement;
  private cap: HTMLElement;
  private title: HTMLElement;
  private c: CanvasRenderingContext2D;
  private sfx: (k: SoundKey) => void;
  private shots: Shot[];
  private starts: number[] = [];
  private total = 0;
  private t = 0;
  private last = 0;
  private raf = 0;
  private onEnd: (() => void) | null = null;
  private capShown = '';
  /** Shot whose particles are set up; -1 forces a rebuild. */
  private cur = -1;
  private dust: Speck[] = [];
  private face: HTMLCanvasElement[] = [];

  constructor(sfx: (k: SoundKey) => void) {
    this.sfx = sfx;
    this.ov = document.getElementById('cutOv')!;
    this.cap = document.getElementById('cutCap')!;
    this.title = document.getElementById('cutTitle')!;
    const cv = document.getElementById('cutArt') as HTMLCanvasElement;
    cv.width = W;
    cv.height = H;
    this.c = cv.getContext('2d')!;
    this.c.imageSmoothingEnabled = false;
    this.shots = this.buildShots();
    for (const s of this.shots) { this.starts.push(this.total); this.total += s.dur; }
    cv.addEventListener('click', () => this.next());
    document.getElementById('cutSkip')!.addEventListener('click', () => this.end());
    addEventListener('keydown', e => {
      if (!this.playing || e.repeat) return;
      if (e.key === 'Escape') { e.preventDefault(); this.end(); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.next(); }
    });
  }

  get playing() { return !this.ov.hidden; }
  /** Tension of the current shot (0..1), read by the soundtrack. */
  get tension() { return this.shots[this.shotAt(this.t)].tension; }

  play(onEnd: () => void) {
    this.onEnd = onEnd;
    this.ov.hidden = false;
    (document.activeElement as HTMLElement | null)?.blur();
    this.seek(0);
    this.last = performance.now();
    const loop = (now: number) => {
      const prev = this.t;
      // rAF timestamps can precede the performance.now() taken at start: never step backwards
      this.t += Math.max(0, Math.min(0.05, (now - this.last) / 1000));
      this.last = now;
      this.cues(prev, this.t);
      if (this.t >= this.total) { this.end(); return; }
      this.draw();
      this.raf = requestAnimationFrame(loop);
    };
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(loop);
  }

  /** Debug/playtest: jump to an absolute time (s). */
  seek(t: number) {
    this.t = Math.max(0, Math.min(this.total - 0.01, t));
    this.cur = -1;
    this.draw();
  }

  /** Debug/playtest: jump `lt` seconds into a shot by its id. */
  seekShot(id: string, lt: number) { this.seek(this.starts[this.shots.findIndex(s => s.id === id)] + lt); }

  get duration() { return this.total; }

  private next() {
    const i = this.shotAt(this.t);
    if (i + 1 >= this.shots.length) { this.end(); return; }
    this.t = this.starts[i + 1];
    this.cues(this.t - 0.0001, this.t);
  }

  end() {
    if (!this.playing) return;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.ov.hidden = true;
    this.title.hidden = true;
    const cb = this.onEnd;
    this.onEnd = null;
    cb?.();
  }

  private shotAt(t: number) {
    let i = 0;
    while (i + 1 < this.shots.length && t >= this.starts[i + 1]) i++;
    return i;
  }

  /** Per-shot setup: particle clouds and the big face are only built when needed. */
  private prepare(id: string) {
    if (id === 'desfeito') {
      this.dust = pixelsOf(sprite('human', 'stand', 0, 5), W / 2, 104).map(p => {
        const a = Math.atan2(p.y - 104, p.x - W / 2) + (rnd() - 0.5) * 1.2, v = 10 + rnd() * 80;
        return { ...p, tx: 0, ty: 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 14, d: (p.y - 40) / 130 + rnd() * 0.3, col: rnd() < 0.35 ? '#ffffff' : rnd() < 0.5 ? '#9fd8ff' : p.col };
      });
    }
    if (id === 'reforma') {
      this.dust = pixelsOf(sprite('omega', 'idle', 0, 5, 6), W / 2, 104).map(p => ({ x: rnd() * TAU, y: 110 + rnd() * 180, tx: p.x, ty: p.y, vx: 0, vy: 0, d: rnd() * 0.45, col: p.col }));
    }
    if (id === 'olhos' && !this.face.length) this.face = [true, false].map(shut => rigCanvas(omegaRig({ shut, near: [-0.12, 0], far: [0.12, 0], dy: 7 }, true), 24, 14, 17));
  }

  private cues(from: number, to: number) {
    this.shots.forEach((s, i) => {
      for (const q of s.cues ?? []) {
        const at = this.starts[i] + q.at;
        if (at > from && at <= to) this.sfx(q.k);
      }
    });
  }

  private draw() {
    const i = this.shotAt(this.t), s = this.shots[i], lt = this.t - this.starts[i], c = this.c;
    if (i !== this.cur) { this.cur = i; this.prepare(s.id); }
    c.save();
    s.draw(c, lt, s.dur);
    c.restore();
    // Fades between shots (the flash and the opening eyes cut hard instead)
    const hardIn = s.id === 'desfeito', hardOut = s.id === 'falha';
    const k = Math.min(hardIn ? 1 : lt / FADE, hardOut ? 1 : (s.dur - lt) / FADE);
    if (k < 1) {
      c.fillStyle = `rgba(0,0,0,${1 - clamp01(k)})`;
      c.fillRect(0, 0, W, H);
    }
    this.caption(s.cap, lt);
    this.title.hidden = s.id !== 'titulo' || lt < 0.6;
  }

  /** Typewriter caption; `*word*` renders highlighted. Captions are constant strings from this file. */
  private caption(text: string, lt: number) {
    const n = Math.max(0, Math.floor((lt - 0.35) * CHARS_PER_S));
    let vis = text.slice(0, n);
    if (vis === this.capShown) return;
    this.capShown = vis;
    if ((vis.split('*').length - 1) % 2) vis += '*';
    this.cap.innerHTML = vis.replace(/\*([^*]*)\*/g, '<b>$1</b>');
  }

  private buildShots(): Shot[] {
    return [
      {
        // Night exterior: slow pan along the guarded base
        id: 'base', dur: 5.5, tension: 0, cap: 'Zona de Teste 7. 03:14 da manhã.',
        cues: [{ at: 0.2, k: 'warn' }],
        draw: (c, t) => {
          const pan = 16 - t * 7;
          sky(c, t);
          moon(c, 330 + pan * 0.3, 40);
          ridge(c, 20 - pan * 0.5);
          searchlight(c, 70 + pan, HORIZON, -Math.PI / 2 + Math.sin(t * 0.8) * 0.6);
          searchlight(c, 330 + pan, HORIZON, -Math.PI / 2 + Math.sin(t * 0.6 + 1.5) * 0.6, '255,230,190', 0.12);
          facility(c, t, pan + 10);
          light(c, 210 + pan, HORIZON - 24, 60, '120,190,255', 0.12 + Math.sin(t * 5) * 0.04);
          ground(c);
          // Gate sign and the night patrol
          c.fillStyle = '#2a2238'; c.fillRect(34 + pan, HORIZON - 28, 76, 18);
          c.fillStyle = '#d8b04a'; c.fillRect(34 + pan, HORIZON - 28, 76, 1); c.fillRect(34 + pan, HORIZON - 11, 76, 1);
          c.fillStyle = '#0d0a18'; c.fillRect(42 + pan, HORIZON - 10, 2, 10); c.fillRect(100 + pan, HORIZON - 10, 2, 10);
          c.fillStyle = '#ffd25e'; c.font = 'bold 7px monospace'; c.textAlign = 'center';
          c.fillText('ZONA DE TESTE 7', 72 + pan, HORIZON - 16);
          blit(c, sprite('tank', 'walk', 0), 300 + pan, HORIZON + 6);
          blit(c, sprite('turret', 'aim', 0, 1, TURRET_DIRS / 2), 300 + pan, HORIZON + 6);
          for (const [x, v] of [[60, 9], [190, 9], [380, -9]] as const) {
            const px = x + t * v + pan;
            light(c, px + v * 1.8, HORIZON + 14, 20, '255,200,120', 0.25);
            blit(c, sprite('soldier', 'walk', t), px, HORIZON + 9, { flip: v < 0 });
          }
          vignette(c);
        },
      },
      {
        // The researcher crosses the lab into the chamber; the door drops
        id: 'camara', dur: 6, tension: 0.15, cap: 'Um teste de rotina. Você entrou na câmara do reator para um último ajuste.',
        cues: [{ at: 5.1, k: 'cannon' }],
        draw: (c, t) => {
          camera(c, 200 + inOut(t / 6) * 26, 112 - inOut(t / 6) * 4, 1 + inOut(t / 6) * 0.12);
          lab(c, t, 0.12, 0);
          const k = Math.min(1, t / 4.4), x = 26 + k * 248;
          ellipse(c, x, FLOOR + 5, 13, 2.5, 'rgba(0,0,0,0.45)');
          blit(c, sprite('human', k < 1 ? 'walk' : 'stand', t, 2.6), x, 150);
          chamberFront(c, ease((t - 4.7) / 0.5));
          vignette(c, 0.55);
        },
      },
      {
        // Alarm: the core flares and the researcher pounds on the glass
        id: 'falha', dur: 6, tension: 0.7, cap: 'Então o reator falhou. E a porta trancou com você lá dentro.',
        cues: [{ at: 0, k: 'alarm' }, { at: 0.4, k: 'rumble' }, { at: 1.2, k: 'alarm' }, { at: 2.4, k: 'alarm' }, { at: 3, k: 'rumble' }, { at: 3.6, k: 'alarm' }, { at: 4.6, k: 'charge' }],
        draw: (c, t, d) => {
          const k = t / d, shake = 1 + k * 5, z = 1.05 + inOut(k) * 0.75;
          c.translate(Math.round((rnd() - 0.5) * shake), Math.round((rnd() - 0.5) * shake));
          camera(c, 226 + inOut(k) * 36, 112 + inOut(k) * 14, z);
          lab(c, t, 0.2 + k * 0.8, 1);
          ellipse(c, 264, FLOOR + 5, 13, 2.5, 'rgba(0,0,0,0.45)');
          blit(c, sprite('human', 'pound', t, 2.6), 264, 150, { flip: true });
          chamberFront(c, 1);
          // Arcs snapping from the core to the walls
          c.strokeStyle = 'rgba(200,235,255,0.9)';
          for (let i = 0; i < 1 + k * 5; i++) {
            let x = CH.x + CH.w / 2, y = CH.y + 10 + rnd() * (CH.h - 20);
            c.beginPath(); c.moveTo(x, y);
            const dir = rnd() < 0.5 ? -1 : 1;
            for (let q = 0; q < 6; q++) { x += dir * (4 + rnd() * 6); y += (rnd() - 0.5) * 16; c.lineTo(x, y); }
            c.stroke();
          }
          if (((t * 3) | 0) % 2) { c.fillStyle = '#ff6a6a'; c.font = 'bold 9px monospace'; c.textAlign = 'center'; c.fillText('FALHA', 148, 147); }
          c.fillStyle = `rgba(255,30,40,${0.08 + Math.max(0, Math.sin(t * 7.5)) * 0.16})`;
          c.fillRect(-50, -50, W + 100, H + 100);
          vignette(c, 0.6);
          c.fillStyle = `rgba(230,245,255,${Math.pow(clamp01((k - 0.8) / 0.2), 2)})`;
          c.fillRect(-50, -50, W + 100, H + 100);
        },
      },
      {
        // The flash: a body of light that comes apart from the feet up
        id: 'desfeito', dur: 5.5, tension: 0.1, cap: 'Por um instante, você deixou de existir.',
        cues: [{ at: 0, k: 'big' }, { at: 0.9, k: 'erase' }],
        draw: (c, t) => {
          c.fillStyle = '#05060e';
          c.fillRect(0, 0, W, H);
          const cx = W / 2, cy = 104, fade = 1 - clamp01((t - 1) / 3.6);
          light(c, cx, cy, 170, '120,180,255', 0.4 * fade);
          // God rays behind the silhouette
          c.save();
          c.globalCompositeOperation = 'lighter';
          c.translate(cx, cy);
          for (let i = 0; i < 14; i++) { c.rotate(TAU / 14 + t * 0.002); c.fillStyle = `rgba(150,200,255,${0.07 * fade * (1 + Math.sin(t * 3 + i * 2))})`; c.beginPath(); c.moveTo(0, 0); c.lineTo(-14, -240); c.lineTo(14, -240); c.fill(); }
          c.restore();
          for (const p of this.dust) {
            const q = Math.max(0, t - 0.8 - (1 - p.d) * 1.6), a = clamp01(1 - q / 2.2);
            if (a <= 0) continue;
            c.globalAlpha = a;
            c.fillStyle = q > 0 || t < 0.5 ? (p.col[0] === 'r' ? '#dff0ff' : p.col) : p.col;
            c.fillRect(Math.round(p.x + p.vx * q), Math.round(p.y + p.vy * q - q * q * 8), 2, 2);
          }
          c.globalAlpha = 1;
          vignette(c, 0.6);
          if (t < 1.2) { c.fillStyle = `rgba(255,255,255,${1 - clamp01(t / 1.2)})`; c.fillRect(0, 0, W, H); }
        },
      },
      {
        // Re-forming in the void: atoms spiral in and settle into a new body
        id: 'reforma', dur: 6.5, tension: 0.3, cap: 'Átomo por átomo, você aprendeu a existir de novo.',
        cues: [{ at: 0.3, k: 'reform' }, { at: 1.8, k: 'charge' }, { at: 4.4, k: 'tp' }, { at: 4.4, k: 'shield' }],
        draw: (c, t) => {
          const cx = W / 2, cy = 104, k = clamp01(t / 4.4);
          c.fillStyle = '#02030a';
          c.fillRect(0, 0, W, H);
          warp(c, t, 0.12 + k * 0.5, 0.8);
          light(c, cx, cy, 50 + k * 110, '90,160,255', 0.1 + k * 0.35);
          c.save();
          c.globalCompositeOperation = 'lighter';
          for (let i = 0; i < 3; i++) {
            c.strokeStyle = `rgba(120,190,255,${0.15 + k * 0.4})`;
            c.beginPath(); c.ellipse(cx, cy, 74 + (1 - k) * 60, 20 + (1 - k) * 16, t * (0.5 + k * 1.5) + (i * Math.PI) / 3, 0, TAU); c.stroke();
          }
          c.restore();
          if (t < 4.4) for (const p of this.dust) {
            const q = inOut((k - p.d) / 0.55), a = p.x + (1 - q) * (3 + k * 2), r = p.y * (1 - q);
            c.fillStyle = q > 0.95 ? p.col : '#9fd8ff';
            c.fillRect(Math.round(p.tx * q + (cx + Math.cos(a) * r) * (1 - q)), Math.round(p.ty * q + (cy + Math.sin(a) * r * 0.6) * (1 - q)), q > 0.6 ? 2 : 1, q > 0.6 ? 2 : 1);
          } else {
            omega(c, 0, cx, cy, 5, { clip: 'ascend', at: Math.floor(t * 12) % 8 });
            const r = (t - 4.4) * 190;
            for (const [dr, w] of [[0, 4], [24, 2], [44, 1]]) if (r > dr) { c.strokeStyle = `rgba(200,235,255,${Math.max(0, 1 - r / 330)})`; c.lineWidth = w; c.beginPath(); c.arc(cx, cy, r - dr, 0, TAU); c.stroke(); }
            c.lineWidth = 1;
            if (t < 4.8) { c.fillStyle = `rgba(230,245,255,${1 - (t - 4.4) / 0.4})`; c.fillRect(0, 0, W, H); }
          }
          vignette(c, 0.6);
        },
      },
      {
        // Extreme close-up: the eyes open
        id: 'olhos', dur: 4.5, tension: 0.35, cap: 'Quando abriu os olhos, já não era humano.',
        cues: [{ at: 1.6, k: 'awake' }],
        draw: (c, t) => {
          const open = t > 1.6, z = 1 + t * 0.03, o = clamp01((t - 1.6) / 0.25);
          c.fillStyle = '#02030a';
          c.fillRect(0, 0, W, H);
          c.save();
          camera(c, W / 2, H / 2, z);
          light(c, W / 2, 110, 190, '70,140,255', 0.2 + o * 0.15);
          blit(c, this.face[open ? 1 : 0], W / 2 - 14, 106);
          // Darkness lifts from the face as the light comes on
          c.fillStyle = `rgba(2,3,12,${0.62 - o * 0.52})`;
          c.fillRect(-20, -20, W + 40, H + 40);
          c.restore();
          if (open) {
            const f = Math.max(0, 1 - (t - 1.6) / 1.4);
            for (const ex of [-26, 13]) { light(c, W / 2 + ex * z, 91, 16 + f * 40, '150,210,255', 0.28 + f * 0.35); c.fillStyle = `rgba(230,245,255,${0.12 + f * 0.6})`; const w = 40 + f * 150; c.fillRect(W / 2 + ex * z - w / 2, 91, w, 1); }
            if (t < 1.85) { c.fillStyle = `rgba(230,245,255,${0.8 - (t - 1.6) * 3.2})`; c.fillRect(0, 0, W, H); }
          }
          vignette(c, 0.8);
        },
      },
      {
        // First contact: the garrison opens fire, he raises a hand, and the bullets simply stop
        id: 'medo', dur: 7, tension: 0.6, cap: 'Atiraram. Nada chegou até você. Deram um nome ao medo: *ÔMEGA*.',
        cues: [{ at: 0.7, k: 'gun' }, { at: 0.9, k: 'gun' }, { at: 1.1, k: 'gun' }, { at: 1.3, k: 'gun' }, { at: 1.5, k: 'gun' }, { at: 2.1, k: 'freeze' }, { at: 4.5, k: 'erase' }],
        draw: (c, t) => {
          sky(c, t * 0.4, '#050714', '#1a1438');
          ridge(c);
          facility(c, t, 60, true);
          ground(c);
          const ox = 262, oy = 92, stop = t > 2.1, gone = clamp01((t - 4.5) / 0.7);
          light(c, ox, HORIZON - 30, 100, '80,150,255', 0.2);
          omega(c, stop ? 0.3 + (t - 2.1) * 0.15 : t, ox, oy, 4, { flip: true, shadowY: HORIZON + 26, clip: t > 4.4 ? 'ascend' : stop ? 'cast' : 'idle', at: t > 4.4 ? Math.floor(t * 10) % 8 : stop ? 9 + (Math.floor(t * 10) % 3) : undefined });
          const firing = t > 0.6 && t < 2.1;
          for (let i = 0; i < 7; i++) {
            const x = 22 + (i % 4) * 24 + (i > 3 ? 12 : 0), y = i > 3 ? 176 : 162, f = Math.floor(t * 14 + i * 1.7) % 4, scared = t > 5 ? (t - 5) * -26 : 0;
            ellipse(c, x + scared, y + 17, 11, 2.5, 'rgba(0,0,0,0.5)');
            if (firing && f < 2) light(c, x + 18, y - 1, 26, '255,190,90', 0.5);
            blit(c, scared ? sprite('soldier', 'walk', t * 1.5 + i, 2) : sprite('soldier', 'fire', 0, 2, firing ? Math.min(2, f) : 2), x + scared, y, { flip: scared < 0 });
          }
          // Tracers: they race in, freeze in a halo around him, then dissolve
          for (let i = 0; i < 46; i++) {
            const born = 0.65 + hash(i) * 1.45, sx = 44 + hash(i + 9) * 70, sy = 158 + hash(i + 3) * 16, a = 2.05 + ((i * 7) % 46) * 0.042, r = 52 + (i % 4) * 13 + hash(i + 70) * 5;
            if (t < born) continue;
            const ex = ox + Math.cos(a) * r, ey = oy + Math.sin(a) * r * 0.9 + 8, k = Math.min(1, (t - born) / 0.35), x = sx + (ex - sx) * k, y = sy + (ey - sy) * k - gone * gone * 26;
            if (gone >= 1) continue;
            const q = Math.atan2(ey - sy, ex - sx);
            light(c, x, y, 5, '255,140,60', 0.35 * (1 - gone));
            c.strokeStyle = gone > 0 ? `rgba(220,240,255,${1 - gone})` : '#ffb05e';
            c.beginPath(); c.moveTo(x - Math.cos(q) * 5, y - Math.sin(q) * 5); c.lineTo(x, y); c.stroke();
            c.fillStyle = '#ffffff'; c.fillRect(Math.round(x), Math.round(y), 1, 1);
          }
          if (stop && t < 2.7) { const r = (t - 2.1) * 260; c.strokeStyle = `rgba(190,230,255,${1 - (t - 2.1) / 0.6})`; c.lineWidth = 2; c.beginPath(); c.arc(ox, oy, r, 0, TAU); c.stroke(); c.lineWidth = 1; }
          if (gone > 0 && gone < 1) { c.fillStyle = `rgba(210,235,255,${0.5 * (1 - gone)})`; c.fillRect(0, 0, W, H); }
          vignette(c, 0.6);
        },
      },
      {
        // The world mobilizes against him
        id: 'exercitos', dur: 6.5, tension: 0.85, cap: 'Agora exércitos, agentes, sociedades secretas e até alienígenas querem te parar.',
        cues: [{ at: 0.2, k: 'rumble' }, { at: 1.2, k: 'jet' }, { at: 2.6, k: 'jet' }, { at: 3.4, k: 'warn' }, { at: 3.8, k: 'saucer' }],
        draw: (c, t) => {
          // A raised battlefield, so the troops stay clear of the caption
          const top = 118;
          c.translate(Math.round((rnd() - 0.5) * 1.6), Math.round((rnd() - 0.5) * 1.6));
          sky(c, t, '#12040e', '#5a1a20');
          light(c, 60, top, 190, '255,90,50', 0.3);
          for (const [x, o, col] of [[30, 0.4, '255,120,80'], [170, -0.2, '255,90,70'], [300, 0.1, '255,140,90']] as const) searchlight(c, x, top, -Math.PI / 2 + o + Math.sin(t * 0.9 + x) * 0.4, col, 0.18);
          c.fillStyle = '#1a0c14';
          c.fillRect(-5, top, W + 10, H - top);
          for (let i = 0; i < 90; i++) { c.fillStyle = i % 2 ? '#26121c' : '#10070d'; c.fillRect(hash(i) * W, top + hash(i + 200) * 100, 3, 1); }
          c.fillStyle = 'rgba(255,120,80,0.5)';
          c.fillRect(-5, top, W + 10, 1);
          if (t > 3.6) {
            // The saucer descends with its beam
            const y = -30 + ease((t - 3.6) / 1.4) * 74;
            const g = c.createLinearGradient(0, y, 0, top + 14);
            g.addColorStop(0, 'rgba(125,255,176,0.5)'); g.addColorStop(1, 'rgba(125,255,176,0.05)');
            c.fillStyle = g;
            c.beginPath(); c.moveTo(208, y + 8); c.lineTo(178, top + 14); c.lineTo(262, top + 14); c.lineTo(232, y + 8); c.fill();
            blit(c, sprite('alien', 'walk', t, 3), 220, y, { glow: '#5dffa8', blur: 8 });
          }
          for (const [at, y] of [[1.2, 34], [1.45, 54], [2.6, 26]] as const) {
            const k = (t - at) / 1.1;
            if (k > 0 && k < 1) { const x = -50 + k * (W + 100); light(c, x - 24, y, 30, '255,150,60', 0.5); blit(c, sprite('jet', 'walk', t, 2), x, y); }
          }
          // Masons and agents on the ridge, tanks behind the infantry
          if (t > 2) for (let i = 0; i < 5; i++) blit(c, sprite(i % 2 ? 'mason' : 'agent', 'walk', t + i * 0.2, 2), -30 + (t - 2) * 40 - i * 26, top - 4);
          for (let i = 0; i < 2; i++) { const x = -20 + t * 24 - i * 76; blit(c, sprite('tank', 'walk', t, 2), x, top + 12); blit(c, sprite('turret', 'aim', 0, 2, TURRET_DIRS - 1), x, top + 12); }
          for (let row = 0; row < 3; row++) for (let i = 0; i < 8; i++) blit(c, sprite('soldier', 'walk', t + (i * 3 + row) * 0.09, 2), 20 + t * 30 - i * 27 - row * 11, top + 26 + row * 14);
          omega(c, t, 350, 88, 3, { flip: true, shadowY: 132, clip: 'idle' });
          vignette(c, 0.5);
        },
      },
      {
        // The heroes, comic-book style: four slanted panels slam in
        id: 'herois', dur: 6.5, tension: 1, cap: 'E os maiores heróis do mundo também.',
        cues: [{ at: 0.2, k: 'sting' }, { at: 1.2, k: 'sting' }, { at: 2.2, k: 'sting' }, { at: 3.2, k: 'sting' }],
        draw: (c, t) => {
          c.fillStyle = '#07050c';
          c.fillRect(0, 0, W, H);
          BOSSES.forEach((b, i) => {
            const at = 0.2 + i, k = ease((t - at) / 0.35);
            if (t < at) return;
            const x = i * 104 - 14, dy = (i % 2 ? 1 : -1) * (1 - k) * 230, sl = 22, r = (b.glow >> 16) & 255, g = (b.glow >> 8) & 255, bl = b.glow & 255;
            c.save();
            c.translate(0, dy);
            c.beginPath(); c.moveTo(x + sl, 18); c.lineTo(x + 100 + sl, 18); c.lineTo(x + 100 - sl * 0.6, 178); c.lineTo(x - sl * 0.6, 178); c.closePath();
            c.save();
            c.clip();
            const gr = c.createLinearGradient(0, 18, 0, 178);
            gr.addColorStop(0, `rgb(${r * 0.25 + 8},${g * 0.25 + 6},${bl * 0.25 + 14})`); gr.addColorStop(1, `rgb(${r * 0.7},${g * 0.7},${bl * 0.7})`);
            c.fillStyle = gr; c.fillRect(x - 20, 18, 150, 160);
            // Speed lines
            for (let q = 0; q < 12; q++) { c.fillStyle = `rgba(255,255,255,${0.06 + hash(q + i * 20) * 0.12})`; c.fillRect(x - 20 + ((hash(q * 3 + i) * 160 + t * 120) % 160), 20 + hash(q * 7 + i) * 156, 24 + hash(q) * 30, 1); }
            const sc = b.id === 2 ? 3 : 4, cx = x + 52, cy = b.id === 2 ? 118 : 124;
            light(c, cx, cy - 30, 80, `${Math.min(255, r + 60)},${Math.min(255, g + 60)},${Math.min(255, bl + 60)}`, 0.5);
            blit(c, sprite('boss' + b.id, t - at < 1.4 ? 'attack' : 'idle', t, sc), cx + (1 - k) * 30, cy);
            if (b.id === 0) blit(c, sprite('shield', 'face', 0, sc), cx + 24, cy + 6);
            c.restore();
            c.strokeStyle = '#f1e8d4'; c.lineWidth = 2; c.stroke(); c.lineWidth = 1;
            c.restore();
            const f = 1 - clamp01((t - at - 0.2) / 0.3);
            if (f > 0 && t > at + 0.2) { c.fillStyle = `rgba(255,255,255,${f * 0.35})`; c.fillRect(0, 0, W, H); }
          });
          vignette(c, 0.4);
        },
      },
      {
        // Title card over Omega
        id: 'titulo', dur: 5, tension: 0.4, cap: 'Sobreviva o máximo que puder.',
        cues: [{ at: 0.4, k: 'lvl' }],
        draw: (c, t) => {
          sky(c, t);
          ridge(c);
          facility(c, t, 0, true);
          ground(c);
          light(c, W / 2, HORIZON - 20, 140, '80,150,255', 0.25);
          omega(c, t, W / 2, 118, 4, { shadowY: HORIZON + 14 });
          vignette(c, 0.65);
        },
      },
    ];
  }
}
