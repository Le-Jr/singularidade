// Animated title screen behind the main menu: night over the wrecked test zone, the reactor dome split open
// and glowing, searchlights hunting, soldiers marching on the horizon, a jet passing and Omega floating above it all.
// Also handles arrow-key navigation between the menu buttons.
import { H, TAU, W } from '../sim/util.ts';
import { sprite } from './pixels.ts';
import { blit, facility, ground, HORIZON, leftShade, light, moon, omega, ridge, searchlight, sky, vignette } from './scenery.ts';

interface Mote { x: number; y: number; v: number; ph: number }

export class TitleScreen {
  private c: CanvasRenderingContext2D;
  private menu: HTMLElement;
  private raf = 0;
  private last = 0;
  private t = 0;
  private motes: Mote[] = Array.from({ length: 40 }, () => ({ x: Math.random() * W, y: Math.random() * H, v: 3 + Math.random() * 6, ph: Math.random() * TAU }));

  constructor() {
    const cv = document.getElementById('menuArt') as HTMLCanvasElement;
    cv.width = W;
    cv.height = H;
    this.c = cv.getContext('2d')!;
    this.c.imageSmoothingEnabled = false;
    this.menu = document.getElementById('menu')!;
    addEventListener('keydown', e => this.nav(e));
  }

  start() {
    if (this.raf) return;
    this.last = performance.now();
    const loop = (now: number) => {
      // rAF timestamps can precede the performance.now() taken at start: never step backwards
      this.t += Math.max(0, Math.min(0.1, (now - this.last) / 1000));
      this.last = now;
      this.draw(this.t);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  /** Arrow keys move focus between the visible menu buttons; Enter/Space activate them natively. */
  private nav(e: KeyboardEvent) {
    if (this.menu.hidden || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
    const btns = [...this.menu.querySelectorAll<HTMLButtonElement>('.titleCol:not([hidden]) .mbtn')];
    if (!btns.length) return;
    e.preventDefault();
    const i = btns.indexOf(document.activeElement as HTMLButtonElement);
    const next = i < 0 ? 0 : (i + (e.key === 'ArrowDown' ? 1 : btns.length - 1)) % btns.length;
    btns[next].focus();
  }

  private draw(t: number) {
    const c = this.c;
    sky(c, t);
    moon(c, 352, 34);
    ridge(c);
    // Searchlights from both ends of the base, hunting the sky
    searchlight(c, 60, HORIZON, -Math.PI / 2 + Math.sin(t * 0.5) * 0.7, '255,90,70', 0.13, 200);
    searchlight(c, 345, HORIZON, -Math.PI / 2 + Math.sin(t * 0.37 + 2) * 0.6, '255,230,190', 0.12, 200);
    facility(c, t, 100, true);
    ground(c);
    // The army holds the fence line: a tank rolls by, soldiers patrol with their visors glowing
    const tx = ((t * 5) % (W + 160)) - 80;
    blit(c, sprite('tank', 'walk', t), tx, HORIZON + 6);
    blit(c, sprite('turret', 'aim', 0, 1, 21), tx, HORIZON + 6);
    for (let i = 0; i < 8; i++) blit(c, sprite('soldier', 'walk', t + i * 0.13), ((t * 9 + i * 56) % (W + 40)) - 20, HORIZON + 14 + (i % 3) * 5);
    // A jet crossing high every 9 s
    const jt = t % 9;
    if (jt < 2.4) blit(c, sprite('jet', 'walk', t), -30 + (jt / 2.4) * (W + 60), 40);
    // Omega above the broken dome
    const ox = 296, oy = 84;
    light(c, ox, HORIZON - 30, 80, '80,150,255', 0.14);
    omega(c, t, ox, oy, 5, { flip: true, shadowY: HORIZON + 26 });
    // Dust rising through his light
    for (const m of this.motes) {
      m.y -= m.v / 60;
      if (m.y < -2) { m.y = H + 2; m.x = Math.random() * W; }
      const lit = Math.max(0, 1 - Math.hypot(m.x - ox, m.y - oy) / 170);
      c.fillStyle = `rgba(200,225,255,${(0.08 + lit * 0.5) * (0.6 + Math.sin(t * 2 + m.ph) * 0.4)})`;
      c.fillRect(m.x | 0, m.y | 0, 1, 1);
    }
    leftShade(c, 0.8);
    vignette(c, 0.55);
  }
}
