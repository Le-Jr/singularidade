// The origin story, told as an animated pixel cutscene before the first run (and from "História" in the menu):
// the night shift at Test Zone 7, the researcher entering the reactor chamber, the failure, the flash that
// unmakes them, Omega re-forming from the particles, and everyone who now wants to stop him.
// Click / Enter / Space jumps to the next shot; Esc or "Pular" ends it.
import type { SoundKey } from '../audio/Synth.ts';
import { BOSSES } from '../sim/data/bosses.ts';
import { H, TAU, W } from '../sim/util.ts';
import { sprite } from './pixels.ts';
import { blit, facility, ground, HORIZON, light, moon, omega, ridge, searchlight, sky, vignette, type Ctx } from './scenery.ts';

interface Shot {
  dur: number;
  /** Caption; text between asterisks is highlighted. */
  cap: string;
  /** Sounds fired when the shot's local time crosses `at`. */
  cues?: { at: number; k: SoundKey }[];
  draw(c: Ctx, t: number, d: number): void;
}

interface Speck { x: number; y: number; tx: number; ty: number; vx: number; vy: number; col: string }

const rnd = Math.random;
const ease = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 - Math.pow(1 - k, 3));
const clamp01 = (k: number) => Math.max(0, Math.min(1, k));
const CHARS_PER_S = 42;
/** Fade to/from black at the edges of a shot (s). */
const FADE = 0.45;

/** Opaque pixels of a sprite, scaled and centered on (cx, cy). */
function pixelsOf(img: HTMLCanvasElement, cx: number, cy: number, scale: number) {
  const d = img.getContext('2d')!.getImageData(0, 0, img.width, img.height).data, out: { x: number; y: number; col: string }[] = [];
  for (let j = 0; j < img.height; j++) for (let i = 0; i < img.width; i++) {
    const o = (j * img.width + i) * 4;
    if (d[o + 3] < 128) continue;
    for (let sy = 0; sy < scale; sy += 2) for (let sx = 0; sx < scale; sx += 2) {
      out.push({ x: cx + (i - img.width / 2) * scale + sx, y: cy + (j - img.height / 2) * scale + sy, col: `rgb(${d[o]},${d[o + 1]},${d[o + 2]})` });
    }
  }
  return out;
}

// ---- Shared interior: the reactor test chamber ----
const CH = { x: 236, y: 52, w: 96, h: 128 };

function lab(c: Ctx, t: number, core: number, alarm: number) {
  c.fillStyle = '#120e1c';
  c.fillRect(0, 0, W, H);
  // Wall panels
  c.fillStyle = '#17121f';
  for (let x = 0; x < W; x += 40) c.fillRect(x + 1, 20, 38, 150);
  c.fillStyle = '#0c0912';
  for (let x = 0; x < W; x += 40) c.fillRect(x, 20, 1, 150);
  // Floor with perspective lines
  c.fillStyle = '#0d0a14';
  c.fillRect(0, 170, W, H - 170);
  c.fillStyle = '#1b1528';
  for (let i = 0; i < 6; i++) c.fillRect(0, 172 + i * i * 2, W, 1);
  // Hazard stripes on the floor before the chamber
  for (let x = 190; x < 236; x += 8) { c.fillStyle = 'rgba(255,190,60,0.25)'; c.fillRect(x, 182, 4, 3); }
  // Consoles on the left
  for (let i = 0; i < 3; i++) {
    const x = 18 + i * 52;
    c.fillStyle = '#221b30'; c.fillRect(x, 128, 44, 42);
    c.fillStyle = '#2e2540'; c.fillRect(x, 128, 44, 3);
    c.fillStyle = '#081018'; c.fillRect(x + 6, 136, 32, 18);
    for (let k = 0; k < 5; k++) {
      const on = Math.sin(t * 3 + i * 2 + k * 1.3) > 0;
      c.fillStyle = on ? (k % 2 ? '#7dffb0' : '#ffd25e') : '#2a2238';
      c.fillRect(x + 6 + k * 7, 159, 3, 2);
    }
    // Waveform on the screen
    c.fillStyle = alarm > 0 ? '#ff4a4a' : '#5ad0ff';
    for (let k = 0; k < 30; k++) c.fillRect(x + 7 + k, 145 + Math.round(Math.sin(t * 6 + k * 0.5 + i) * (2 + alarm * 4)), 1, 1);
  }
  // Chamber: metal rings, glass and the core column
  const cx = CH.x + CH.w / 2, pulse = 0.75 + Math.sin(t * 5) * 0.25;
  light(c, cx, CH.y + CH.h / 2, 90 + core * 120, '120,240,220', (0.18 + core * 0.4) * pulse);
  c.fillStyle = '#0f1820';
  c.fillRect(CH.x, CH.y, CH.w, CH.h);
  const cw = 8 + core * 22;
  const g = c.createLinearGradient(cx - cw, 0, cx + cw, 0);
  g.addColorStop(0, 'rgba(90,220,200,0)');
  g.addColorStop(0.5, core > 0.6 ? '#ffffff' : '#bff8ee');
  g.addColorStop(1, 'rgba(90,220,200,0)');
  c.fillStyle = g;
  c.fillRect(cx - cw, CH.y + 10, cw * 2, CH.h - 20);
  c.fillStyle = '#2a2638';
  c.fillRect(CH.x - 6, CH.y - 8, CH.w + 12, 10);
  c.fillRect(CH.x - 6, CH.y + CH.h - 2, CH.w + 12, 10);
  c.fillStyle = '#3c3650';
  c.fillRect(CH.x - 6, CH.y - 8, CH.w + 12, 2);
  // Warning light above the door
  c.fillStyle = alarm > 0 && ((t * 4) | 0) % 2 ? '#ff3a3a' : '#4a1a1a';
  c.fillRect(CH.x - 2, CH.y - 14, 6, 4);
}

/** Glass and door drawn over whoever stands inside the chamber. `door` 0 = open, 1 = shut. */
function chamberFront(c: Ctx, door: number) {
  c.fillStyle = 'rgba(150,230,255,0.08)';
  c.fillRect(CH.x, CH.y, CH.w, CH.h);
  c.fillStyle = 'rgba(255,255,255,0.12)';
  c.fillRect(CH.x + 6, CH.y + 6, 2, CH.h - 12);
  c.fillRect(CH.x + 12, CH.y + 6, 1, CH.h - 12);
  const dh = Math.round(CH.h * door);
  if (dh > 0) {
    c.fillStyle = '#2a2638';
    c.fillRect(CH.x - 4, CH.y, 12, dh);
    c.fillStyle = 'rgba(255,190,60,0.5)';
    for (let y = CH.y + 4; y < CH.y + dh - 2; y += 10) c.fillRect(CH.x - 2, y, 8, 3);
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
  private form: Speck[] = [];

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

  /** Per-shot particle setup (dissolve and re-form). */
  private prepare(i: number) {
    if (i === 3) {
      this.dust = pixelsOf(sprite('human'), W / 2, 112, 4).map(p => {
        const a = Math.atan2(p.y - 112, p.x - W / 2) + (rnd() - 0.5) * 1.2, v = 10 + rnd() * 70;
        return { x: p.x, y: p.y, tx: p.x, ty: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 10, col: rnd() < 0.5 ? '#ffffff' : '#9fd8ff' };
      });
    }
    if (i === 4) {
      this.form = pixelsOf(sprite('omega'), W / 2, 104, 4).map(p => {
        const a = rnd() * TAU, r = 120 + rnd() * 160;
        return { x: W / 2 + Math.cos(a) * r, y: 104 + Math.sin(a) * r * 0.7, tx: p.x, ty: p.y, vx: 0, vy: 0, col: p.col };
      });
    }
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
    if (i !== this.cur) { this.cur = i; this.prepare(i); }
    c.save();
    s.draw(c, lt, s.dur);
    c.restore();
    // Fades between shots (the flash shot starts white instead)
    const k = Math.min(lt / FADE, (s.dur - lt) / FADE);
    if (k < 1 && !(i === 3 && lt < FADE)) {
      c.fillStyle = `rgba(0,0,0,${1 - clamp01(k)})`;
      c.fillRect(0, 0, W, H);
    }
    this.caption(s.cap, lt);
    this.title.hidden = i !== this.shots.length - 1 || lt < 0.6;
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
        // 1. Night exterior of the base
        dur: 5.5, cap: 'Zona de Teste 7. 03:14 da manhã.',
        cues: [{ at: 0.2, k: 'warn' }],
        draw: (c, t) => {
          const pan = -t * 3;
          sky(c, t);
          moon(c, 330 + pan * 0.3, 38);
          ridge(c, -pan * 0.5);
          searchlight(c, 70 + pan, HORIZON, -Math.PI / 2 + Math.sin(t * 0.8) * 0.6);
          searchlight(c, 330 + pan, HORIZON, -Math.PI / 2 + Math.sin(t * 0.6 + 1.5) * 0.6, '255,230,190', 0.12);
          facility(c, t, pan + 10);
          ground(c);
          // Sign at the gate
          c.fillStyle = '#2a2238'; c.fillRect(40 + pan, HORIZON - 26, 64, 16);
          c.fillStyle = '#d8b04a'; c.fillRect(40 + pan, HORIZON - 26, 64, 1);
          c.fillStyle = '#0d0a18'; c.fillRect(46 + pan, HORIZON - 10, 2, 10); c.fillRect(96 + pan, HORIZON - 10, 2, 10);
          c.fillStyle = '#ffd25e'; c.font = 'bold 6px monospace'; c.textAlign = 'center';
          c.fillText('ZONA DE TESTE 7', 72 + pan, HORIZON - 16);
          vignette(c);
        },
      },
      {
        // 2. The researcher walks into the chamber; the door closes
        dur: 6, cap: 'Um teste de rotina. Você entrou na câmara do reator para um último ajuste.',
        cues: [{ at: 5.2, k: 'kill' }],
        draw: (c, t) => {
          lab(c, t, 0.15, 0);
          const k = ease(t / 4.2), x = 30 + k * 222, f = t < 4.2 ? ((t * 5) | 0) % 2 : 0;
          c.fillStyle = 'rgba(0,0,0,0.35)';
          c.beginPath(); c.ellipse(x + 12, 176, 10, 2, 0, 0, TAU); c.fill();
          blit(c, sprite('human', f), x, 140, 3);
          chamberFront(c, ease((t - 4.4) / 0.8));
          vignette(c, 0.5);
        },
      },
      {
        // 3. Failure: alarm, the core flares, the researcher pounds on the locked door
        dur: 6, cap: 'Então o reator falhou. E a porta trancou com você lá dentro.',
        cues: [{ at: 0, k: 'alarm' }, { at: 0.4, k: 'rumble' }, { at: 1.2, k: 'alarm' }, { at: 2.4, k: 'alarm' }, { at: 3, k: 'rumble' }, { at: 3.6, k: 'alarm' }, { at: 4.8, k: 'warn' }],
        draw: (c, t, d) => {
          const k = t / d, shake = 1 + k * 4;
          c.translate(Math.round((rnd() - 0.5) * shake), Math.round((rnd() - 0.5) * shake));
          lab(c, t, 0.2 + k * 0.8, 1);
          const hop = ((t * 2.5) | 0) % 2 ? -2 : 0;
          blit(c, sprite('human', 0), 244, 140 + hop, 3, { flip: true });
          chamberFront(c, 1);
          // Sparks from the chamber
          for (let i = 0; i < 6 + k * 20; i++) {
            c.fillStyle = rnd() < 0.5 ? '#fff6d6' : '#7ff0e0';
            c.fillRect(CH.x + rnd() * CH.w, CH.y + rnd() * CH.h, 1, 1);
          }
          // FALHA on the first console
          if (((t * 3) | 0) % 2) { c.fillStyle = '#ff4a4a'; c.font = 'bold 8px monospace'; c.textAlign = 'center'; c.fillText('FALHA', 40, 150); }
          // Red alarm wash
          c.fillStyle = `rgba(255,30,40,${0.12 + Math.max(0, Math.sin(t * 7.5)) * 0.2})`;
          c.fillRect(-10, -10, W + 20, H + 20);
          vignette(c, 0.7);
        },
      },
      {
        // 4. The flash: the researcher comes apart into particles
        dur: 5, cap: 'Por um instante, você deixou de existir.',
        cues: [{ at: 0, k: 'big' }, { at: 1, k: 'erase' }],
        draw: (c, t) => {
          c.fillStyle = '#05060e';
          c.fillRect(0, 0, W, H);
          light(c, W / 2, 112, 120, '120,180,255', 0.25 * (1 - clamp01((t - 1) / 3)));
          if (t < 1) blit(c, sprite('human', 0), W / 2 - 16, 112 - 24, 4, { glow: '#ffffff', blur: 12 });
          else {
            const dt = t - 1;
            for (const p of this.dust) {
              const a = clamp01(1 - dt / 3.2);
              c.fillStyle = p.col;
              c.globalAlpha = a;
              c.fillRect(Math.round(p.x + p.vx * dt), Math.round(p.y + p.vy * dt), 2, 2);
            }
            c.globalAlpha = 1;
          }
          // White-out at the start
          if (t < 1.2) { c.fillStyle = `rgba(255,255,255,${1 - clamp01(t / 1.2)})`; c.fillRect(0, 0, W, H); }
        },
      },
      {
        // 5. Re-forming: particles converge, orbits spin up, Omega opens his eyes
        dur: 7, cap: 'E então você voltou. Não como humano, mas como *ÔMEGA*.',
        cues: [{ at: 0.3, k: 'reform' }, { at: 3.1, k: 'tp' }, { at: 3.2, k: 'shield' }],
        draw: (c, t) => {
          c.fillStyle = '#03040b';
          c.fillRect(0, 0, W, H);
          sky(c, t * 0.3, '#03040b', '#0a0c22');
          c.fillStyle = '#03040b';
          c.fillRect(0, HORIZON, W, H - HORIZON);
          const k = ease(t / 3), cx = W / 2, cy = 104;
          // Orbit rings spinning up around the forming body
          c.save();
          c.globalCompositeOperation = 'lighter';
          c.strokeStyle = `rgba(120,190,255,${0.15 + k * 0.25})`;
          for (let i = 0; i < 3; i++) {
            c.beginPath();
            c.ellipse(cx, cy, 30 + (1 - k) * 60, 9 + (1 - k) * 14, t * (0.6 + k * 1.6) + (i * Math.PI) / 3, 0, TAU);
            c.stroke();
          }
          c.restore();
          light(c, cx, cy, 40 + k * 70, '110,180,255', 0.1 + k * 0.25);
          if (t < 3.1) {
            for (const p of this.form) {
              c.fillStyle = p.col;
              c.fillRect(Math.round(p.x + (p.tx - p.x) * k), Math.round(p.y + (p.ty - p.y) * k), 2, 2);
            }
          } else {
            omega(c, t, cx, cy, 4);
            // Shock ring when he snaps into being
            const r = (t - 3.1) * 140;
            if (r < 260) {
              c.strokeStyle = `rgba(200,235,255,${1 - r / 260})`;
              c.lineWidth = 3;
              c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.stroke();
              c.lineWidth = 1;
            }
            if (t < 3.4) { c.fillStyle = `rgba(220,240,255,${1 - (t - 3.1) / 0.3})`; c.fillRect(0, 0, W, H); }
          }
          vignette(c, 0.6);
        },
      },
      {
        // 6. The world mobilizes: army, air force, agents, masons, aliens
        dur: 6.5, cap: 'Agora o exército, a força aérea, o serviço secreto, as sociedades secretas e os alienígenas querem te parar.',
        cues: [{ at: 0.2, k: 'rumble' }, { at: 1.4, k: 'zap' }, { at: 3.2, k: 'zap' }, { at: 3.8, k: 'warn' }],
        draw: (c, t) => {
          // A raised battlefield, so the troops stay clear of the caption
          const top = 124;
          sky(c, t, '#0a0410', '#2a0c18');
          searchlight(c, 40, top, -Math.PI / 2 + 0.4 + Math.sin(t) * 0.4, '255,70,60', 0.16);
          searchlight(c, 200, top, -Math.PI / 2 - 0.2 + Math.sin(t * 0.8) * 0.5, '255,70,60', 0.14);
          c.fillStyle = '#100810';
          c.fillRect(0, top, W, H - top);
          c.fillStyle = 'rgba(255,70,60,0.18)';
          c.fillRect(0, top, W, 1);
          // Omega waiting on the right, facing them
          omega(c, t, 352, 112, 2, { flip: true, shadowY: 140 });
          // Rows of soldiers, then tanks, marching in from the left
          for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) {
            const x = -40 + t * 26 - i * 22 - row * 9, y = 126 + row * 11;
            if (x > -20) blit(c, sprite('soldier', ((t * 6 + i + row) | 0) % 2), x, y, 2);
          }
          for (let i = 0; i < 2; i++) {
            const x = -120 + t * 22 - i * 50;
            if (x > -40) blit(c, sprite('tank', ((t * 10) | 0) % 2), x, 100, 2);
          }
          // Agents and masons on the flank
          if (t > 2.2) for (let i = 0; i < 3; i++) {
            const x = -30 + (t - 2.2) * 34 - i * 20;
            blit(c, sprite(i % 2 ? 'mason' : 'agent', ((t * 6 + i) | 0) % 2), x, 104, 2);
          }
          // Jets streaking across
          for (const [at, y] of [[1.2, 40], [3, 62]] as const) {
            const k = (t - at) / 1.4;
            if (k > 0 && k < 1) blit(c, sprite('jet', ((t * 14) | 0) % 2), -40 + k * (W + 80), y, 2);
          }
          // The saucer descends with its beam
          if (t > 3.6) {
            const k = ease((t - 3.6) / 1.5), y = -20 + k * 50;
            c.fillStyle = 'rgba(125,255,176,0.12)';
            c.beginPath(); c.moveTo(150, y + 14); c.lineTo(132, top); c.lineTo(196, top); c.lineTo(178, y + 14); c.fill();
            blit(c, sprite('alien', ((t * 3) | 0) % 2), 150, y, 2);
          }
          vignette(c, 0.55);
        },
      },
      {
        // 7. The heroes arrive, one spotlight at a time
        dur: 5.5, cap: 'E os maiores heróis do mundo também.',
        cues: [{ at: 0.3, k: 'sting' }, { at: 1.3, k: 'sting' }, { at: 2.3, k: 'sting' }, { at: 3.3, k: 'sting' }],
        draw: (c, t) => {
          c.fillStyle = '#07050c';
          c.fillRect(0, 0, W, H);
          c.fillStyle = '#0d0a14';
          c.fillRect(0, 160, W, H - 160);
          BOSSES.forEach((b, i) => {
            const at = 0.3 + i, k = ease((t - at) / 0.5);
            if (t < at) return;
            const x = 62 + i * 92, col = '#' + b.glow.toString(16).padStart(6, '0');
            const r = (b.glow >> 16) & 255, g = (b.glow >> 8) & 255, bl = b.glow & 255;
            // Spotlight cone from above
            const gr = c.createLinearGradient(0, 0, 0, 165);
            gr.addColorStop(0, `rgba(${r},${g},${bl},0)`);
            gr.addColorStop(1, `rgba(${r},${g},${bl},${0.28 * k})`);
            c.fillStyle = gr;
            c.beginPath(); c.moveTo(x - 8, 0); c.lineTo(x - 36, 165); c.lineTo(x + 36, 165); c.lineTo(x + 8, 0); c.fill();
            c.fillStyle = `rgba(${r},${g},${bl},${0.35 * k})`;
            c.beginPath(); c.ellipse(x, 164, 34, 5, 0, 0, TAU); c.fill();
            const sc = 3, y = 110 - 24 - (1 - k) * 30;
            blit(c, sprite('boss' + b.id), x - 24, y, sc, { alpha: k, glow: col, blur: 10 });
          });
          vignette(c, 0.6);
        },
      },
      {
        // 8. Title card over Omega
        dur: 5, cap: 'Sobreviva o máximo que puder.',
        cues: [{ at: 0.4, k: 'lvl' }],
        draw: (c, t) => {
          sky(c, t);
          ridge(c);
          facility(c, t, 0, true);
          ground(c);
          omega(c, t, W / 2, 112, 3, { shadowY: HORIZON + 14 });
          vignette(c, 0.65);
        },
      },
    ];
  }
}
