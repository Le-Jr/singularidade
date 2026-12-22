// A tiny pixel-art rasterizer: characters are described as posed volumes (capsules, ellipses, plates, pixels) and
// baked into sprites with a fixed top-left light, short color ramps and a hue-tinted outline. Because a figure is
// geometry and not a bitmap, the same pose bakes at 1× for the arena and at 3–10× for the title and the cutscene,
// and an animation is just the same function evaluated at several phases. Pure TypeScript: no DOM, no Phaser.

/** Dark → light. Lit materials pick a step from the surface normal; emissive ones go from rim to core. */
export interface Mat { ramp: string[]; /** Emits light: ignores shading and feeds the additive halo. */ glow?: boolean; /** 0..1 opacity (default 1). */ alpha?: number }

interface Shape {
  mat: Mat;
  /** Coverage test at (x, y) for an output of `scale` px per unit: null outside, or the light level 0..1. */
  at(x: number, y: number, scale: number): number | null;
  x0: number; y0: number; x1: number; y1: number;
  /** Starts a new layer: whatever is underneath gets a dark contact line around it. */
  sep: boolean;
  /** Index of a shape it grows out of (elbow, knee): no contact line between the two. */
  kin: number;
}

export interface Baked { w: number; h: number; /** RGBA */ px: Uint8ClampedArray; /** Same size; only emissive pixels. */ glow: Uint8ClampedArray }
export type Pt = [number, number];

// Key light from the top-left, slightly toward the viewer
const L = (() => { const v = [-0.5, -0.72, 0.52], n = Math.hypot(...v); return v.map(k => k / n); })();
const lit = (nx: number, ny: number) => {
  const d = Math.min(1, nx * nx + ny * ny);
  return Math.max(0, Math.min(0.999, 0.3 + 0.7 * (nx * L[0] + ny * L[1] + Math.sqrt(1 - d) * L[2])));
};

export const mat = (...ramp: string[]): Mat => ({ ramp });
export const glowMat = (...ramp: string[]): Mat => ({ ramp, glow: true });

export class Rig {
  readonly shapes: Shape[] = [];
  outline: string;
  private nextSep = false;
  constructor(outline: string) { this.outline = outline; }

  /** The next shape is separated from what is below it by a dark line. */
  sep() { this.nextSep = true; return this; }

  private add(m: Mat, x0: number, y0: number, x1: number, y1: number, at: Shape['at']) {
    this.shapes.push({ mat: m, at, x0, y0, x1, y1, sep: this.nextSep, kin: -1 });
    this.nextSep = false;
    return this;
  }

  /** Tapered capsule from (x1,y1,r1) to (x2,y2,r2). */
  cap(m: Mat, x1: number, y1: number, r1: number, x2: number, y2: number, r2: number) {
    const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy, R = Math.max(r1, r2);
    return this.add(m, Math.min(x1, x2) - R, Math.min(y1, y2) - R, Math.max(x1, x2) + R, Math.max(y1, y2) + R, (x, y) => {
      const t = l ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / l)) : 0, r = r1 + (r2 - r1) * t;
      const ex = x - (x1 + dx * t), ey = y - (y1 + dy * t), d = Math.hypot(ex, ey);
      if (d > r) return null;
      return m.glow ? 1 - d / r : lit(ex / r, ey / r);
    });
  }

  ell(m: Mat, cx: number, cy: number, rx: number, ry = rx, rot = 0) {
    const c = Math.cos(rot), s = Math.sin(rot), R = Math.max(rx, ry);
    return this.add(m, cx - R, cy - R, cx + R, cy + R, (x, y) => {
      const dx = x - cx, dy = y - cy, u = (dx * c + dy * s) / rx, v = (-dx * s + dy * c) / ry, d = u * u + v * v;
      if (d > 1) return null;
      return m.glow ? 1 - Math.sqrt(d) : lit(u * c - v * s, u * s + v * c);
    });
  }

  /** Flat plate. `from`/`to` are light levels at its top and bottom (a cheap gradient for cloth and armor). */
  poly(m: Mat, pts: Pt[], from = 0.75, to = 0.35) {
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys);
    return this.add(m, Math.min(...xs), y0, Math.max(...xs), y1, (x, y) => {
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i], [xj, yj] = pts[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
      return inside ? from + ((to - from) * (y - y0)) / Math.max(0.01, y1 - y0) : null;
    });
  }

  /** Beveled box: lit top and left edges, dark bottom and right. */
  box(m: Mat, x: number, y: number, w: number, h: number, level = 0.55, bevel = 1) {
    return this.add(m, x, y, x + w, y + h, (px, py) => {
      if (px < x || py < y || px >= x + w || py >= y + h) return null;
      if (m.glow) return 0.8;
      if (py < y + bevel || px < x + bevel) return Math.min(1, level + 0.28);
      if (py >= y + h - bevel || px >= x + w - bevel) return Math.max(0, level - 0.3);
      return level;
    });
  }

  /**
   * Flat accent rectangle: eyes, buttons, stripes. `level` picks the ramp step directly.
   * At 1× it snaps to the pixel grid (at least one pixel), so faces survive every pose.
   */
  dot(m: Mat, x: number, y: number, w = 1, h = 1, level = 0.99) {
    return this.add(m, x - 1, y - 1, x + w + 1, y + h + 1, (px, py, scale) => {
      if (scale > 1.5) return px >= x && py >= y && px < x + w && py < y + h ? level : null;
      const X = Math.round(x), Y = Math.round(y);
      return px >= X && py >= Y && px < X + Math.max(1, Math.round(w)) && py < Y + Math.max(1, Math.round(h)) ? level : null;
    });
  }

  /** Two-segment limb. Angles are absolute: 0 points down, positive swings toward +x. Returns the end point. */
  limb(m: Mat, x: number, y: number, a1: number, l1: number, a2: number, l2: number, r0: number, r1: number, r2: number): Pt {
    const jx = x + Math.sin(a1) * l1, jy = y + Math.cos(a1) * l1, ex = jx + Math.sin(a2) * l2, ey = jy + Math.cos(a2) * l2;
    const s = this.nextSep;
    this.cap(m, x, y, r0, jx, jy, r1);
    this.nextSep = s;
    this.cap(m, jx, jy, r1, ex, ey, r2);
    this.shapes[this.shapes.length - 1].kin = this.shapes.length - 2;
    return [ex, ey];
  }

  /** Waving strip (ribbons, tails, plumes) made of short capsules. */
  ribbon(m: Mat, x: number, y: number, ang: number, len: number, phase: number, r0: number, r1: number, wave = 0.5, n = 7) {
    let px = x, py = y;
    for (let i = 1; i <= n; i++) {
      const k = i / n, a = ang + Math.sin(phase - k * 4) * wave * k;
      const qx = px + Math.sin(a) * (len / n), qy = py + Math.cos(a) * (len / n);
      this.cap(m, px, py, r0 + (r1 - r0) * ((i - 1) / n), qx, qy, r0 + (r1 - r0) * k);
      px = qx; py = qy;
    }
    return this;
  }
}

const rgbCache = new Map<string, [number, number, number]>();
function rgb(hex: string): [number, number, number] {
  let c = rgbCache.get(hex);
  if (!c) { const n = parseInt(hex.slice(1), 16); c = [n >> 16, (n >> 8) & 255, n & 255]; rgbCache.set(hex, c); }
  return c;
}

/** Bakes a figure whose origin (0,0) sits at the center of a w×h unit box, at `scale` pixels per unit. */
export function bake(rig: Rig, w: number, h: number, scale = 1): Baked {
  const W = Math.round(w * scale), H = Math.round(h * scale), px = new Uint8ClampedArray(W * H * 4), glow = new Uint8ClampedArray(W * H * 4);
  const owner = new Int16Array(W * H).fill(-1), ox = w / 2, oy = h / 2;
  rig.shapes.forEach((s, id) => {
    const i0 = Math.max(0, Math.floor((s.x0 + ox) * scale) - 1), i1 = Math.min(W - 1, Math.ceil((s.x1 + ox) * scale) + 1);
    const j0 = Math.max(0, Math.floor((s.y0 + oy) * scale) - 1), j1 = Math.min(H - 1, Math.ceil((s.y1 + oy) * scale) + 1);
    const hit: number[] = [], n = s.mat.ramp.length;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const v = s.at((i + 0.5) / scale - ox, (j + 0.5) / scale - oy, scale);
      if (v === null) continue;
      hit.push(j * W + i, Math.max(0, Math.min(n - 1, Math.floor(v * n))));
    }
    if (s.sep) {
      // Contact line: neighbors of the new layer that belong to older ones go dark
      const [r, g, b] = rgb(rig.outline), mine = new Set<number>();
      for (let k = 0; k < hit.length; k += 2) mine.add(hit[k]);
      for (const o of mine) for (const d of [-1, 1, -W, W]) {
        const q = o + d;
        if (q < 0 || q >= W * H || mine.has(q) || owner[q] < 0 || owner[q] === s.kin) continue;
        px[q * 4] = r; px[q * 4 + 1] = g; px[q * 4 + 2] = b; px[q * 4 + 3] = 255; glow[q * 4 + 3] = 0;
      }
    }
    for (let k = 0; k < hit.length; k += 2) {
      const o = hit[k], q = o * 4, [r, g, b] = rgb(s.mat.ramp[hit[k + 1]]), a = s.mat.alpha ?? 1;
      if (a < 1) {
        // Translucent layers tint what is below, or stay see-through over nothing
        const A = px[q + 3] / 255, out = a + A * (1 - a);
        px[q] = (r * a + px[q] * A * (1 - a)) / out; px[q + 1] = (g * a + px[q + 1] * A * (1 - a)) / out; px[q + 2] = (b * a + px[q + 2] * A * (1 - a)) / out;
        px[q + 3] = out * 255;
      } else {
        px[q] = r; px[q + 1] = g; px[q + 2] = b; px[q + 3] = 255;
        owner[o] = id;
      }
      if (s.mat.glow) { glow[q] = r; glow[q + 1] = g; glow[q + 2] = b; glow[q + 3] = 255 * a; } else if (a === 1) glow[q + 3] = 0;
    }
  });
  // Silhouette outline, one output pixel, only around opaque bodies
  const [r, g, b] = rgb(rig.outline);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const o = j * W + i;
    if (owner[o] >= 0) continue;
    if ((i > 0 && owner[o - 1] >= 0) || (i < W - 1 && owner[o + 1] >= 0) || (j > 0 && owner[o - W] >= 0) || (j < H - 1 && owner[o + W] >= 0)) {
      px[o * 4] = r; px[o * 4 + 1] = g; px[o * 4 + 2] = b; px[o * 4 + 3] = 255; glow[o * 4 + 3] = 0;
    }
  }
  return { w: W, h: H, px, glow };
}
