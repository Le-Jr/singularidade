// Every character of the game as posed geometry (see rig.ts). Units are arena pixels, origin at the sprite center,
// everyone faces right (+x). `ANIMS` lists the frame ranges of each figure; WorldView picks the clip.
import { bake, glowMat, mat, Rig, type Baked, type Mat, type Pt } from './rig.ts';

const TAU = Math.PI * 2, { sin, cos } = Math;
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export interface Clip { from: number; n: number; fps: number }
export interface Figure {
  /** Box in units; the origin is its center. */
  w: number; h: number;
  frames: number;
  clips: Record<string, Clip>;
  /** `hi` adds the fine anatomy that only reads above 3× (title, cutscene, boss cut-ins). */
  draw(f: number, hi?: boolean): Rig;
}
type PoseFn = (k: number, i: number, hi: boolean) => Rig;

/** Lays clips one after another: [name, frames, fps, pose(phase 0..1, index)]. */
function figure(w: number, h: number, defs: [string, number, number, PoseFn][]): Figure {
  const clips: Record<string, Clip> = {};
  let n = 0;
  for (const [name, count, fps] of defs) { clips[name] = { from: n, n: count, fps }; n += count; }
  return {
    w, h, frames: n, clips,
    draw(f, hi = false) {
      for (const [name, count, , pose] of defs) {
        const i = f - clips[name].from;
        if (i >= 0 && i < count) return pose(i / count, i, hi);
      }
      return defs[0][3](0, 0, hi);
    },
  };
}

export const bakeFigure = (fig: Figure, f: number, scale = 1): Baked => bake(fig.draw(f, scale >= 3), fig.w, fig.h, scale);

// ─────────────────────────────── Ômega ───────────────────────────────

const OM = {
  skin: mat('#0f2f74', '#174fb0', '#2371dd', '#3f97f7', '#7cc4ff', '#d4efff'),
  far: mat('#0e2c69', '#174a9f', '#2468c4', '#3f8ce0'),
  trunk: mat('#081631', '#0c2350', '#14346f'),
  eye: glowMat('#ffffff'),
  mark: glowMat('#ffd25e', '#ffe89a'),
  core: glowMat('#5ab4ff', '#bfe6ff', '#ffffff'),
  hand: glowMat('#9fd8ff', '#ffffff'),
  ribbon: { ramp: ['#3f97f7', '#86cbff', '#d4efff'], glow: true, alpha: 0.8 } as Mat,
  line: mat('#0c2a68'), vein: glowMat('#7cc4ff'),
};

export interface OmegaPose {
  /** Torso tilt, + = forward. */
  lean?: number;
  /** [shoulder, elbow] absolute angles of the near and far arms. */
  near?: Pt; far?: Pt;
  legN?: Pt; legF?: Pt;
  head?: number;
  /** Direction the light ribbons stream to, and how much they wave. */
  flow?: number; wave?: number; phase?: number; len?: number;
  /** 0..1: chest and hands flare. */
  charge?: number;
  /** Closed eyes (cutscene). */
  shut?: boolean;
  dy?: number;
}

/** A serene luminous being: bald, blank white eyes, gold Ω mark, floating with pointed feet and two ribbons of light. */
export function omegaRig(p: OmegaPose = {}, hi = false): Rig {
  const r = new Rig('#061430'), lean = p.lean ?? 0, dy = p.dy ?? 0, ch = p.charge ?? 0, ph = p.phase ?? 0;
  const hx = -lean * 2, hy = 2.6 + dy, up = 6.6;
  const cx = hx + sin(lean) * up, cy = hy - cos(lean) * up; // chest
  const near = p.near ?? [0.35, 0.15], far = p.far ?? [-0.35, -0.1], ln = p.legN ?? [0.12, -0.12], lf = p.legF ?? [-0.1, -0.3];
  const flow = p.flow ?? -0.45, wave = p.wave ?? 0.5, len = p.len ?? 10;
  // Ribbons of light from the shoulder blades
  r.ribbon(OM.ribbon, cx - 1.6, cy - 0.5, flow - 0.28, len, ph, 1.1, 0.6, wave * 1.3);
  r.ribbon(OM.ribbon, cx - 0.8, cy, flow + 0.12, len * 0.85, ph + 1.8, 1, 0.55, wave * 1.3);
  // Far limbs
  const fh = r.limb(OM.far, cx + 2.4, cy - 0.7, far[0], 3.6, far[1], 3.6, 1.35, 1.1, 0.9);
  r.ell(OM.hand, fh[0], fh[1], 0.9 + ch * 0.5);
  r.limb(OM.far, hx + 1, hy, lf[0], 4.2, lf[1], 4.4, 1.6, 1.2, 0.6);
  // Torso: broad chest tapering to the waist
  r.sep().cap(OM.skin, hx, hy, 1.9, cx, cy + 1.4, 2.6);
  r.cap(OM.skin, cx - 2.1, cy, 1.75, cx + 2.1, cy, 1.75);
  r.cap(OM.trunk, hx - 1, hy + 0.3, 1.35, hx + 1, hy + 0.3, 1.35);
  // Near leg
  r.sep().limb(OM.skin, hx - 0.9, hy + 0.8, ln[0], 4.2, ln[1], 4.6, 1.7, 1.3, 0.6);
  if (hi) {
    // Collarbones, sternum, ribs and veins of light
    const at = (u: number, v: number): Pt => [cx + u * cos(lean) - v * sin(lean), cy + v * cos(lean) + u * sin(lean)];
    const ln2 = (m: Mat, a: Pt, b: Pt, w: number) => { const p1 = at(...a), p2 = at(...b); r.cap(m, p1[0], p1[1], w, p2[0], p2[1], w); };
    ln2(OM.line, [-2.2, -0.9], [0.2, -0.5], 0.09); ln2(OM.line, [2.8, -0.9], [0.9, -0.5], 0.09);
    ln2(OM.line, [-1.9, 1.5], [0.3, 1.8], 0.1); ln2(OM.line, [2.4, 1.5], [0.8, 1.8], 0.1);
    ln2(OM.line, [0.5, 2.4], [0.5, 4.9], 0.08); ln2(OM.line, [-0.9, 3.2], [1.7, 3.2], 0.07); ln2(OM.line, [-0.8, 4.3], [1.5, 4.3], 0.07);
    ln2(OM.vein, [0.5, 0.7], [-1.6, -0.2], 0.1); ln2(OM.vein, [0.5, 0.7], [2.4, -0.2], 0.1);
  }
  // Star at the chest
  r.ell(OM.core, cx + 0.5, cy + 0.7, 0.9 + ch * 1.1);
  // Head
  const hd = lean + (p.head ?? 0), nx = cx + sin(lean) * 2, ny = cy - 1.6, ex = nx + sin(hd) * 2.6, ey = ny - cos(hd) * 2.7;
  r.cap(OM.far, nx, ny, 1.1, ex, ey, 1);
  r.sep().ell(OM.skin, ex, ey, 2.45, 2.85, hd * 0.6);
  const X = ex + 0.5, Y = ey;
  if (hi) {
    // Close enough for a face: brow shadow, nose, mouth, almond eyes and the Ω
    r.cap(OM.line, X - 1.75, Y + 0.02, 0.1, X - 0.45, Y + 0.2, 0.13); r.cap(OM.line, X + 1.6, Y + 0.02, 0.1, X + 0.5, Y + 0.2, 0.13);
    r.cap(OM.far, X + 0.08, Y + 0.3, 0.1, X + 0.2, Y + 1.15, 0.16);
    r.cap(OM.line, X - 0.45, Y + 1.78, 0.08, X + 0.65, Y + 1.78, 0.08);
    r.cap(OM.far, ex - 1.9, Y + 0.9, 0.12, ex - 1.2, Y + 2, 0.12);
    if (p.shut) { r.cap(OM.line, X - 1.6, Y + 0.6, 0.09, X - 0.5, Y + 0.65, 0.09); r.cap(OM.line, X + 0.5, Y + 0.65, 0.09, X + 1.5, Y + 0.6, 0.09); }
    else { r.ell(OM.eye, X - 1.05, Y + 0.55, 0.58, 0.3, 0.12); r.ell(OM.eye, X + 1.05, Y + 0.55, 0.55, 0.3, -0.12); }
    for (let k = 0; k <= 12; k++) { const a = 0.85 + (k / 12) * (TAU - 1.7) + Math.PI / 2; r.ell(OM.mark, X + cos(a) * 0.55, Y - 1.35 + sin(a) * 0.52, 0.14); }
    r.dot(OM.mark, X - 0.75, Y - 1.02, 0.42, 0.18, 0.9); r.dot(OM.mark, X + 0.33, Y - 1.02, 0.42, 0.18, 0.9);
  } else {
    r.dot(OM.trunk, X - 1.6, Y + 0.1, 4, 1, 0.99);
    if (!p.shut) { r.dot(OM.eye, X - 1.5, Y + 0.1); r.dot(OM.eye, X + 0.6, Y + 0.1); }
    r.dot(OM.mark, X - 1, Y - 1.7, 2, 1, 0.9);
  }
  // Near arm over everything
  const nh = r.sep().limb(OM.skin, cx - 2.6, cy - 0.5, near[0], 3.7, near[1], 3.8, 1.5, 1.2, 1);
  r.ell(OM.hand, nh[0], nh[1], 1 + ch * 0.6);
  return r;
}

/** Aim slots of the cast clip: from straight up to straight down, facing right. */
export const CAST_DIRS = 7;
const CAST_N = 3;

export const OMEGA = figure(36, 36, [
  // Breathing: hands drift from the sides to open palms and back
  ['idle', 12, 9, (k, _i, hi) => {
    const o = (1 - cos(k * TAU)) / 2;
    return omegaRig({
      near: [lerp(-0.25, -0.75, o), lerp(0.1, -1.15, o)], far: [lerp(0.25, 0.75, o), lerp(0, 1.2, o)],
      legN: [0.05 + o * 0.1, -0.15], legF: [0.18, -0.35 - o * 0.2], phase: k * TAU, charge: o * 0.35, head: -0.04 * o,
    }, hi);
  }],
  // Gliding forward: superman lean, arms and ribbons swept back
  ['move', 8, 14, (k, _i, hi) => omegaRig({
    lean: 0.42, head: -0.32, near: [-0.75 + sin(k * TAU) * 0.08, -1], far: [-0.35, -0.75 + sin(k * TAU) * 0.08], legN: [-0.55, -0.95 + sin(k * TAU) * 0.1],
    legF: [-0.25, -1.1 - sin(k * TAU) * 0.1], flow: -1.25, wave: 0.65, len: 13, phase: k * TAU,
  }, hi)],
  // Drifting backwards while still facing the aim
  ['back', 8, 14, (k, _i, hi) => omegaRig({
    lean: -0.24, head: 0.2, near: [0.5, 1.1 + sin(k * TAU) * 0.1], far: [0.8, 1.4], legN: [0.5, 0.15], legF: [0.75, 0.3 + sin(k * TAU) * 0.1],
    flow: 0.9, wave: 0.6, len: 11, phase: k * TAU,
  }, hi)],
  // Rising and sinking
  ['up', 8, 14, (k, _i, hi) => omegaRig({
    head: -0.1, near: [-0.3, -0.12], far: [0.3, 0.12], legN: [0.02, -0.05], legF: [0.12, -0.05], flow: -0.12, wave: 0.55, len: 14, phase: k * TAU,
  }, hi)],
  ['down', 8, 14, (k, _i, hi) => omegaRig({
    near: [-1, -1.7], far: [1, 1.7], legN: [0.35, -0.6], legF: [0.6, -0.2], flow: Math.PI - 0.5, wave: 0.6, len: 11, phase: k * TAU,
  }, hi)],
  // Beam: the far arm really points along it. Slot d covers -90°..+90°
  ['cast', CAST_DIRS * CAST_N, 14, (_k, i, hi) => {
    const d = Math.floor(i / CAST_N), j = i % CAST_N, a = Math.PI - (d / (CAST_DIRS - 1)) * Math.PI, el = cos(a);
    return omegaRig({
      lean: -0.1 - el * 0.06, head: el * 0.35, near: [a + 0.12, a + 0.04], far: [a - 0.1, a], legN: [-0.35, -0.8], legF: [0.25, -0.25],
      flow: a - Math.PI, wave: 0.7, len: 12, phase: (j / CAST_N) * TAU, charge: 0.7 + (j % 2) * 0.5,
    }, hi);
  }],
  // Erase: folds in around the chest light, then throws his arms open
  ['erase', 7, 18, (_k, i, hi) => {
    const o = [0, 0.75, 1, 1, 0.9, 0.7, 0.4][i];
    return omegaRig({
      near: [lerp(0.5, -1.75, o), lerp(2.2, -1.95, o)], far: [lerp(0.4, 1.75, o), lerp(-2, 1.95, o)], legN: [lerp(0.9, -0.3, o), lerp(-0.6, -0.4, o)],
      legF: [lerp(1, 0.4, o), lerp(-0.4, 0.3, o)], head: lerp(0.35, -0.25, o), phase: i, wave: 0.9, len: 13, charge: 1.4 - o * 0.2, flow: lerp(-0.4, 0, o),
    }, hi);
  }],
  // Teleport arrival: unfolds from a crouch
  ['tp', 5, 20, (_k, i, hi) => {
    const o = i / 4;
    return omegaRig({ lean: lerp(0.5, 0, o), near: [lerp(-1.6, -0.3, o), lerp(-1.9, -0.2, o)], far: [lerp(1.1, 0.3, o), lerp(1.9, 0.2, o)], legN: [lerp(1.2, 0.1, o), lerp(-0.9, -0.15, o)],
      legF: [lerp(0.5, 0.15, o), lerp(-1.4, -0.35, o)], phase: i * 1.3, wave: 0.9, len: 14, charge: 1 - o, flow: Math.PI * (1 - o) - 0.4 }, hi);
  }],
  ['hurt', 2, 16, (_k, i, hi) => omegaRig({ lean: -0.38, head: -0.35, near: [-1.2, -0.5 - i * 0.3], far: [1.2, 0.6 + i * 0.3], legN: [0.7, 0], legF: [0.95, 0.3], phase: i * 2, flow: 0.8, wave: 0.9 }, hi)],
  // Ascension: arms lifted to the sky
  ['ascend', 8, 14, (k, _i, hi) => omegaRig({ near: [-2.5, -2.85 + sin(k * TAU) * 0.1], far: [2.5, 2.85 - sin(k * TAU) * 0.1], legN: [0.05, -0.1], legF: [0.12, -0.2], head: -0.15, phase: k * TAU, wave: 0.8, len: 13, charge: 1.2, flow: 0 }, hi)],
  // Undone: arches back, arms falling open
  ['death', 8, 8, (_k, i, hi) => { const o = i / 7; return omegaRig({ lean: lerp(-0.2, -0.55, o), head: lerp(-0.2, -0.7, o), near: [lerp(-0.8, -1.6, o), lerp(-0.6, -1.9, o)], far: [lerp(0.8, 1.5, o), lerp(0.9, 1.9, o)],
    legN: [0.3, -0.5 - o * 0.4], legF: [0.6, -0.1 - o * 0.5], phase: i, wave: 1, len: 14, charge: 0.6 + o * 1.8, flow: 0.4 }, hi); }],
]);

// ─────────────────────────────── The researcher (cutscene) ───────────────────────────────

const HU = {
  skin: mat('#7a4a38', '#b0785a', '#d8a884', '#f0cba8'), hair: mat('#1c1210', '#33221a', '#4d3527'),
  coat: mat('#6d7690', '#a3adc2', '#d3dbe8', '#ffffff'), coatF: mat('#565e76', '#7d879e', '#a8b2c6'), pants: mat('#171b2a', '#252b40', '#363e58'),
  shoe: mat('#0d0d14', '#23222e'), glass: glowMat('#9fd8ff', '#e6f6ff'), shirt: mat('#24406b', '#35619c'), badge: mat('#c98f2a', '#ffd25e'),
};

export function humanRig(walk: number, o: { near?: Pt; far?: Pt; still?: boolean; head?: number } = {}, hi = false): Rig {
  const r = new Rig('#12101c'), s = o.still ? 0 : sin(walk * TAU), c = o.still ? 0 : cos(walk * TAU), dy = -Math.abs(c) * 0.5 + 0.2;
  const near = o.near ?? [-s * 0.5, -s * 0.5 + 0.25], far = o.far ?? [s * 0.5, s * 0.5 + 0.25];
  const leg = (m: Mat, a: number, lift: number) => { const e = r.limb(m, 0, 2.5 + dy, a, 3.8, a - lift, 3.8, 1.5, 1.2, 1); r.cap(HU.shoe, e[0] - 0.3, e[1] + 0.6, 0.9, e[0] + 1.3, e[1] + 0.8, 0.7); };
  r.limb(HU.coatF, 0.8, -4 + dy, far[0], 3.2, far[1], 3, 1.3, 1.1, 0.9);
  leg(HU.pants, -s * 0.5, Math.max(0, c) * 0.8);
  leg(HU.pants, s * 0.5, Math.max(0, -c) * 0.8);
  // Lab coat, its hem swinging with the step
  r.cap(HU.shirt, 0.6, -4 + dy, 1.8, 0.4, 1, 1.8);
  r.sep().poly(HU.coat, [[-2.7, -5.2 + dy], [1, -5.4 + dy], [1.6, 0 + dy], [2.3 + s * 0.5, 6], [-2.6 + s * 0.8, 6.3], [-2.6, 0 + dy]], 0.95, 0.4);
  r.cap(HU.coat, -1.5, -4.6 + dy, 1.2, 0.6, -4.7 + dy, 1);
  r.dot(HU.badge, 0, -2.4 + dy, 1, 1);
  if (hi) {
    r.poly(HU.coatF, [[0.6, -5.2 + dy], [1.3, -5.2 + dy], [1.1, -1.2 + dy], [0.5, -2.8 + dy]], 0.9, 0.5);
    r.cap(HU.coatF, 1, -1 + dy, 0.09, 1.7 + s * 0.4, 5.8, 0.09); r.cap(HU.coatF, -1.6, 1.6 + dy, 0.09, 0.2, 1.8 + dy, 0.09);
    r.dot(HU.badge, -0.1, -2.6 + dy, 1.2, 0.35, 0);
  }
  // Head
  const hx = 0.5 + (o.head ?? 0), hy = -8 + dy;
  r.cap(HU.skin, 0.2, -5.4 + dy, 1, hx, hy, 1);
  r.sep().ell(HU.skin, hx, hy, 2.3, 2.6);
  r.ell(HU.hair, hx - 0.8, hy - 1.3, 2.4, 1.7, -0.2); r.ell(HU.hair, hx - 1.7, hy - 0.1, 1.1, 1.9);
  if (hi) {
    r.ell(HU.skin, hx + 2.2, hy + 0.5, 0.42, 0.5); r.ell(HU.skin, hx - 0.5, hy + 0.5, 0.5, 0.65);
    r.cap(HU.hair, hx - 0.3, hy - 0.05, 0.08, hx + 1.2, hy, 0.08);
    r.ell(HU.glass, hx + 1.35, hy + 0.15, 0.6, 0.5);
    r.cap(HU.shoe, hx + 1.2, hy + 1.55, 0.09, hx + 1.9, hy + 1.5, 0.09); r.cap(HU.hair, hx + 0.7, hy - 0.75, 0.13, hx + 1.9, hy - 0.7, 0.1);
  } else r.dot(HU.glass, hx + 0.4, hy - 0.2, 1.6, 0.9, 0.2);
  const e = r.sep().limb(HU.coat, -1.2, -4 + dy, near[0], 3.3, near[1], 3, 1.4, 1.2, 1);
  r.ell(HU.skin, e[0], e[1] + 0.3, 0.9);
  return r;
}
export const HUMAN = figure(26, 26, [
  ['walk', 8, 10, (k, _i, hi) => humanRig(k, {}, hi)],
  ['stand', 1, 1, (_k, _i, hi) => humanRig(0, { still: true }, hi)],
  ['pound', 4, 9, (_k, i, hi) => humanRig(0, { still: true, near: [1.6 + (i % 2) * 0.5, 2.2 + (i % 2) * 0.3], far: [2.1 - (i % 2) * 0.5, 2.5 - (i % 2) * 0.3], head: 0.4 }, hi)],
]);

// ─────────────────────────────── Armies ───────────────────────────────

const GUN = mat('#1b1d24', '#4a4e5a', '#8b909d'), MUZZLE = glowMat('#ff9a3c', '#fff3c0');
const SO = { cloth: mat('#26331c', '#435a2c', '#6d8a3f', '#9cb75d'), dark: mat('#1c2715', '#33451f', '#4b6330'), helm: mat('#2b3a1c', '#4d6830', '#86a34c', '#bed07c'), skin: mat('#8a5b44', '#c98f6c'), boot: mat('#15110f', '#2d2620'), belt: mat('#2a2018', '#5a4632'), visor: glowMat('#ff6a2a', '#ffc08a') };

/** Biped legs shared by soldiers and agents. */
function walkLegs(r: Rig, m: Mat, far: Mat, boot: Mat, k: number, hy: number, len: number, rad: number) {
  for (const side of [1, 0]) {
    const s = sin(k * TAU + side * Math.PI), c = cos(k * TAU + side * Math.PI), a = s * 0.65;
    const e = r.limb(side ? far : m, side ? 0.7 : -0.5, hy, a, len, a - Math.max(0, c) * 1, len, rad, rad * 0.85, rad * 0.7);
    r.cap(boot, e[0], e[1] + 0.3, 0.8, e[0] + 1.1, e[1] + 0.4, 0.7);
  }
}

function soldier(k: number, fire = 0): Rig {
  const r = new Rig('#0d130b'), dy = fire ? 0.3 : -Math.abs(cos(k * TAU)) * 0.7, bx = -fire * 0.8;
  walkLegs(r, SO.cloth, SO.dark, SO.boot, fire ? 0.12 : k, 2.2 + dy, 2.2, 1.25);
  r.ell(SO.dark, bx - 2.5, -1.2 + dy, 1.5, 2.4); // backpack
  r.sep().cap(SO.cloth, bx, 1.8 + dy, 1.9, bx, -1.8 + dy, 2.3);
  r.dot(SO.belt, bx - 2, 1.4 + dy, 4, 1, 0.8);
  r.sep().ell(SO.skin, bx + 0.5, -4.4 + dy, 1.9, 1.9);
  r.dot(SO.visor, bx, -5 + dy, 3, 1.1, fire ? 0.9 : 0.2);
  r.ell(SO.helm, bx, -6.2 + dy, 2.8, 1.9); r.dot(SO.helm, bx - 2.6, -5.6 + dy, 5.6, 0.9, 0.3);
  // Rifle at the hip, arm over it
  r.sep().dot(GUN, bx - 0.5, -0.9 + dy, 7, 1.2, 0.5); r.dot(GUN, bx + 0.4, 0.2 + dy, 1.1, 1.4, 0.2); r.dot(GUN, bx + 3.5, -1.3 + dy, 3, 0.6, 0.99);
  r.limb(SO.cloth, bx - 1.6, -1.8 + dy, 0.4, 1.9, 1.35, 2.4, 1.15, 1, 0.9);
  if (fire) { r.ell(MUZZLE, bx + 7.8, -0.4 + dy, 1.9 * fire, 1.5 * fire); }
  return r;
}

const AG = { suit: mat('#0f1020', '#1f2138', '#343858', '#565c86'), far: mat('#0b0c18', '#181a2c', '#262942'), skin: mat('#8a5f54', '#c8a090', '#ecc8b6'), hair: mat('#17141c', '#2c2834', '#4a4456'), shade: mat('#05050c', '#0c0c18'), shirt: mat('#a8a6b8', '#eeeaf4'), tie: glowMat('#ff3b5c', '#ff8aa0'), lens: glowMat('#ffffff') };
function agent(k: number, fire = 0): Rig {
  const r = new Rig('#07070f'), dy = fire ? 0 : -Math.abs(cos(k * TAU)) * 0.7, sw = sin(k * TAU);
  r.limb(AG.far, 1, -3 + dy, fire ? 1.45 : sw * 0.6, 2.4, fire ? 1.5 : sw * 0.6 + 0.3, 2.4, 1.1, 0.95, 0.8);
  walkLegs(r, AG.suit, AG.far, AG.shade, fire ? 0.1 : k, 2.4 + dy, 2.5, 1.2);
  r.sep().poly(AG.suit, [[-2.9, -4 + dy], [2.7, -4 + dy], [2, 1 + dy], [2.6, 4], [-2.8 - (fire ? 0 : Math.abs(sw)), 4.2], [-1.9, 1 + dy]], 0.9, 0.3);
  r.poly(AG.shirt, [[-0.4, -4 + dy], [2, -4 + dy], [0.9, -0.6 + dy]], 0.9, 0.6);
  r.dot(AG.tie, 0.4, -3.4 + dy, 1, 3, 0.2);
  r.sep().ell(AG.skin, 0.4, -6.6 + dy, 1.9, 2.1);
  r.ell(AG.hair, -0.2, -8.1 + dy, 2.2, 1.2); r.ell(AG.hair, -1.2, -7.2 + dy, 0.9, 1.5);
  r.dot(AG.shade, 0, -7.2 + dy, 2.6, 1.1, 0.9); r.dot(AG.lens, 1.4, -7.1 + dy, 0.9, 0.7);
  const a = fire ? 1.6 : -sw * 0.6;
  const h = r.sep().limb(AG.suit, -1.7, -3 + dy, a, 2.6, fire ? 1.57 : a + 0.4, 2.6, 1.2, 1, 0.8);
  r.ell(AG.skin, h[0], h[1], 0.8);
  if (fire) { r.dot(GUN, h[0], h[1] - 1.1, 3.6, 1.1, 0.9); r.ell(MUZZLE, h[0] + 4.6, h[1] - 0.6, 1.7 * fire, 1.2 * fire); }
  return r;
}

const MA = { robe: mat('#1f1029', '#3c2150', '#613a7c', '#9560ac'), in: mat('#0d0614', '#180c22'), trim: mat('#7a5620', '#c49b45', '#ffe08a'), eye: glowMat('#ff4a8a', '#ffc0d8'), orb: glowMat('#ff4a6a', '#ff9ab0', '#ffffff'), book: mat('#5a1626', '#a02a40') };
function mason(k: number, cast = 0): Rig {
  const r = new Rig('#10081a'), w = sin(k * TAU), dy = w * 0.5;
  // Robe with a waving hem
  r.poly(MA.robe, [[-1.8, -4 + dy], [2, -4 + dy], [4 + w * 0.5, 6], [2.4, 7.4 + w * 0.4], [0.8, 6.4], [-0.8, 7.6 - w * 0.4], [-2.4, 6.5], [-4.2 + w * 0.5, 7.2]], 0.8, 0.15);
  r.poly(MA.in, [[-0.4, 0 + dy], [1.2, 0 + dy], [1.7, 6.4], [-0.6, 6.4]], 0.9, 0.2);
  r.dot(MA.trim, -2, 0.2 + dy, 4.6, 0.9, 0.6);
  r.sep().poly(MA.robe, [[0.6, -11.5 + dy], [3.4, -5.4 + dy], [2.6, -2.8 + dy], [-2.6, -2.8 + dy], [-3, -5.4 + dy]], 1, 0.4);
  r.ell(MA.in, 0.7, -5 + dy, 1.9, 1.9);
  r.dot(MA.eye, -0.5, -5.4 + dy, 1, 1, 0.2); r.dot(MA.eye, 1.4, -5.4 + dy, 1, 1, 0.2);
  // Sleeves meet around the relic; when casting they open and it flares
  const o = cast;
  r.sep().limb(MA.robe, -2.2, -2 + dy, lerp(0.5, -1.9, o), 2.4, lerp(1.3, -2.2, o), 2.4, 1.3, 1.2, 1.5);
  r.limb(MA.robe, 2.4, -2 + dy, lerp(-0.3, 1.9, o), 2.2, lerp(-1, 2.2, o), 2, 1.3, 1.2, 1.4);
  r.ell(MA.orb, 0.4, lerp(0.6, -0.6, o) + dy, 1.3 + o * 1.1);
  return r;
}

const TK = { hull: mat('#2c351f', '#4c5a33', '#75864b', '#a7b56f'), tread: mat('#101217', '#24272e', '#454a54', '#6f7580'), dark: mat('#1a2012', '#333d22'), lamp: glowMat('#ffd98a', '#fff6d6'), red: glowMat('#ff5a3c', '#ffb0a0'), rust: mat('#6a4028', '#9a6a44') };
function tankHull(k: number): Rig {
  const r = new Rig('#0c0f0a');
  for (const x of [-10, 6]) {
    r.box(TK.tread, x, -8, 4, 16, 0.35);
    for (let i = 0; i < 5; i++) { const y = -8 + ((i * 3.2 + k * 3.2) % 16); r.dot(TK.tread, x + 0.5, y, 3, 1, 0.8); }
  }
  r.sep().box(TK.hull, -6.5, -7, 13, 14, 0.5);
  r.box(TK.dark, -4.5, 4.4, 9, 1.8, 0.6, 0.5);
  for (const x of [-4, -1, 2]) r.dot(TK.dark, x, 4.8, 2, 1, 0);
  r.dot(TK.rust, -5.4, 1.4, 2, 1, 0.3); r.dot(TK.rust, 3.8, -4.6, 1, 2, 0.8);
  r.dot(TK.lamp, -5.4, -6.8, 1.6, 1.2, 0.8); r.dot(TK.lamp, 3.8, -6.8, 1.6, 1.2, 0.8);
  return r;
}
/** Turret baked at every angle, so the gun stays crisp instead of rotating a bitmap. `kick` slides the barrel back. */
function turret(a: number, kick: number): Rig {
  const r = new Rig('#0c0f0a'), c = cos(a), s = sin(a), l = 12 - kick * 3;
  const behind = s < 0;
  const barrel = () => { r.sep().cap(GUN, c * 3, s * 3 - 1, 1.35, c * l, s * l - 1, 1.15); r.cap(GUN, c * (l - 1), s * (l - 1) - 1, 1.7, c * l, s * l - 1, 1.7); if (kick) r.ell(MUZZLE, c * (l + 2.4), s * (l + 2.4) - 1, 2.6); };
  if (behind) barrel();
  r.sep().ell(TK.dark, 0, 0.6, 5, 4.6); r.ell(TK.hull, 0, -0.6, 4.9, 4.3);
  r.ell(TK.dark, -c * 1.6 - 0.6, -s * 1.6 - 1.2, 1.7, 1.5); r.ell(TK.hull, -c * 1.6 - 0.6, -s * 1.6 - 1.5, 1.3, 1.1);
  r.dot(TK.red, Math.round(-s * 2.4), Math.round(c * 2 - 1), 1, 1, 0.2);
  if (!behind) barrel();
  return r;
}

const JT = { hull: mat('#2b3146', '#4c5670', '#7c88a4', '#c2cbdd'), under: mat('#1c2030', '#333a50', '#4e5872'), glass: glowMat('#4fd4ff', '#d6f7ff'), red: glowMat('#ff5a3c', '#ffb0a0'), flame: glowMat('#ff6a2a', '#ffc85e', '#ffffff'), stripe: mat('#8a2a28', '#d8483c') };
/** Seen from above, wings rocking as it banks. */
function jet(k: number): Rig {
  const r = new Rig('#0d101c'), b = sin(k * TAU) * 0.8, f = 3 + (Math.round(k * 4) % 2) * 2;
  r.cap(JT.flame, -9, -1.3, 1.1, -9 - f, -1.3, 0.3); r.cap(JT.flame, -9, 1.3, 1.1, -9 - f * 0.8, 1.3, 0.3);
  r.poly(JT.under, [[3, -1], [-5, -8 - b], [-8, -8 - b], [-5.5, -1]], 0.5, 0.9);
  r.poly(JT.hull, [[3, 1], [-5, 8 - b], [-8, 8 - b], [-5.5, 1]], 0.7, 0.3);
  r.poly(JT.stripe, [[-3.4, -6.4 - b], [-5, -8 - b], [-7.8, -8 - b], [-7, -6.4 - b]], 0.4, 0.9); r.poly(JT.stripe, [[-3.4, 6.4 - b], [-5, 8 - b], [-7.8, 8 - b], [-7, 6.4 - b]], 0.8, 0.3);
  r.poly(JT.under, [[-7, -1], [-9.6, -4.4], [-11, -4.4], [-9.5, -1]], 0.4, 0.9); r.poly(JT.hull, [[-7, 1], [-9.6, 4.4], [-11, 4.4], [-9.5, 1]], 0.7, 0.3);
  r.sep().cap(JT.hull, -9, 0, 1.9, 5, 0, 1.9); r.cap(JT.hull, 5, 0, 1.8, 11, 0, 0.5);
  r.ell(JT.glass, 4.4, -0.3, 2.3, 0.9);
  r.dot(JT.red, -7, -8 - b, 1, 1, 0.3); r.dot(JT.red, -7, 7.2 - b, 1, 1, 0.3);
  return r;
}

const AL = { hull: mat('#23223a', '#474664', '#7c7c9c', '#c0c2dc'), under: mat('#141426', '#2c2b44', '#45446a'), dome: { ramp: ['#2a7a62', '#4fc09a', '#a8f4d0'], alpha: 0.75 } as Mat, head: mat('#2f6a50', '#66b088', '#b4ecc4'), eye: glowMat('#eaff7a'), light: glowMat('#4dff9a', '#d8ffe8'), off: mat('#1c3a34', '#2a5a4a'), beam: glowMat('#5dffa8', '#d8ffe8') };
function saucer(k: number, i: number): Rig {
  const r = new Rig('#0a1018');
  r.ell(AL.beam, 0, 4.6, 4 + (i % 2) * 0.5, 1.3);
  r.ell(AL.under, 0, 2, 9, 3);
  r.ell(AL.head, 0, -2.6, 2, 2.3); r.dot(AL.eye, -1.8, -3, 1.3, 1.3); r.dot(AL.eye, 0.6, -3, 1.3, 1.3);
  r.ell(AL.dome, 0, -2.4, 4.6, 4.4);
  r.sep().ell(AL.hull, 0, 0.8, 11, 3.2);
  r.ell(AL.under, 0, -0.9, 5, 1.1);
  // Running lights go around the rim
  for (let j = 0; j < 6; j++) { const a = (j / 6 + k / 6) * Math.PI, x = -cos(a) * 9; r.dot((j + i) % 3 ? AL.off : AL.light, x - 0.8, 1.2 + sin(a) * 1.2, 1.7, 1.1, 0.9); }
  return r;
}

const MI = { body: mat('#3c4152', '#7d8496', '#c6ccd8'), tip: glowMat('#ff4a5a', '#ffb0b8'), fin: mat('#5a1f28', '#a83a44') };
function missile(a: number, i: number): Rig {
  const r = new Rig('#12131e'), c = cos(a), s = sin(a), at = (d: number, n = 0): Pt => [c * d - s * n, s * d + c * n], f = 3 + (i % 2) * 2;
  const seg = (m: Mat, d1: number, r1: number, d2: number, r2: number) => { const p = at(d1), q = at(d2); r.cap(m, p[0], p[1], r1, q[0], q[1], r2); };
  seg(JT.flame, -4, 1.3, -4 - f, 0.3);
  r.poly(MI.fin, [at(-2), at(-5, -3), at(-5, 3)], 0.8, 0.3);
  seg(MI.body, -4, 1.3, 3, 1.3); seg(MI.tip, 3.2, 1.2, 5.2, 0.4);
  return r;
}

export const TURRET_DIRS = 24, MISSILE_DIRS = 24;

export const ENEMY_FIG: Record<string, Figure> = {
  soldier: figure(26, 24, [['walk', 8, 11, k => soldier(k)], ['fire', 3, 16, (_k, i) => soldier(0, [1, 0.6, 0.01][i])]]),
  agent: figure(26, 28, [['walk', 8, 13, k => agent(k)], ['fire', 3, 16, (_k, i) => agent(0, [1, 0.6, 0.01][i])]]),
  mason: figure(26, 28, [['walk', 8, 7, k => mason(k)], ['fire', 5, 10, (k, i) => mason(k, [1, 1, 0.8, 0.5, 0.2][i])]]),
  tank: figure(28, 24, [['walk', 4, 8, k => tankHull(k)]]),
  jet: figure(36, 24, [['walk', 8, 16, k => jet(k)]]),
  alien: figure(30, 22, [['walk', 12, 10, (k, i) => saucer(k, i)]]),
  missile: figure(24, 24, [['walk', MISSILE_DIRS * 2, 1, (_k, i) => missile((Math.floor(i / 2) / MISSILE_DIRS) * TAU, i)]]),
};
export const TURRET = figure(40, 40, [
  ['aim', TURRET_DIRS, 1, k => turret(k * TAU, 0)],
  ['fire', TURRET_DIRS, 1, k => turret(k * TAU, 1)],
]);

// ─────────────────────────────── Super-heroes (bosses) ───────────────────────────────

interface Build {
  /** Shoulder half-width, torso, limb and hip radii, leg and arm segment lengths, torso length. */
  sh: number; tr: number; lr: number; leg: number; arm: number; tor: number;
  body: Mat; far: Mat; legs: Mat; boot: Mat; glove: Mat;
}
interface HeroPose { lean?: number; dy?: number; near: Pt; far: Pt; legN?: Pt; legF?: Pt }

/** Shared heroic anatomy. Returns the anchors that each hero dresses up. `back` and `front` draw between layers. */
function hero(r: Rig, b: Build, p: HeroPose, back?: (x: number, y: number) => void) {
  const lean = p.lean ?? 0, hx = -lean * 3, hy = 2 + (p.dy ?? 0), cx = hx + sin(lean) * b.tor, cy = hy - cos(lean) * b.tor;
  back?.(cx, cy);
  const boot = (m: Mat, x: number, y: number, k: number) => r.cap(m, x, y - 1, b.lr * k, x + b.lr * 0.9, y + 0.6, b.lr * 0.8);
  const fh = r.limb(b.far, cx + b.sh, cy, p.far[0], b.arm, p.far[1], b.arm, b.lr * 1.1, b.lr * 0.9, b.lr * 0.75);
  r.ell(b.glove, fh[0], fh[1], b.lr);
  const lf = p.legF ?? [0.3, 0.1], ln = p.legN ?? [-0.2, -0.3];
  const f1 = r.limb(b.far, hx + b.tr * 0.45, hy + 1, lf[0], b.leg, lf[1], b.leg, b.lr * 1.25, b.lr, b.lr * 0.8);
  boot(b.boot, f1[0], f1[1], 1);
  const f2 = r.sep().limb(b.legs, hx - b.tr * 0.4, hy + 1, ln[0], b.leg, ln[1], b.leg, b.lr * 1.35, b.lr * 1.1, b.lr * 0.85);
  boot(b.boot, f2[0], f2[1], 1.05);
  r.sep().cap(b.body, hx, hy, b.tr * 0.78, cx, cy + b.tr * 0.55, b.tr);
  r.cap(b.body, cx - b.sh * 0.72, cy + 0.4, b.tr * 0.62, cx + b.sh * 0.72, cy + 0.4, b.tr * 0.62);
  return { hx, hy, cx, cy, fh, arm: () => { const h = r.sep().limb(b.body, cx - b.sh, cy, p.near[0], b.arm, p.near[1], b.arm, b.lr * 1.25, b.lr, b.lr * 0.85); r.ell(b.glove, h[0], h[1], b.lr * 1.08); return h; } };
}

const EG = {
  suit: mat('#123234', '#1d5552', '#2f8077', '#5cb8a4', '#a6ead6'), far: mat('#0d2426', '#164240', '#236660'), leg: mat('#132a30', '#1f4650', '#346b74'),
  cape: mat('#3a1214', '#7a2224', '#b83a32', '#e0644a'), capeIn: mat('#240a0e', '#4a1418'), boot: mat('#4a2c18', '#8a5a2c', '#c9924a'), gold: mat('#7a5620', '#c98f2a', '#ffd25e', '#fff0b0'),
  skin: mat('#7a4a3a', '#b57f64', '#e0b49a', '#f8dcc4'), hair: mat('#3a2a14', '#7a5a28', '#c49a4a', '#f0d284'), eye: glowMat('#d8fff6'), star: glowMat('#7ff0e0', '#ffffff'),
};
function aegis(k: number, p: HeroPose, o: { cape?: number; hi?: boolean; grit?: boolean } = {}): Rig {
  const r = new Rig('#08181c'), w = sin(k * TAU), cape = o.cape ?? 0;
  const b: Build = { sh: 5, tr: 3.9, lr: 1.75, leg: 5.6, arm: 4.6, tor: 9.5, body: EG.suit, far: EG.far, legs: EG.leg, boot: EG.boot, glove: EG.gold };
  const a = hero(r, b, p, (x, y) => {
    // Military cape split in two tails
    r.poly(EG.capeIn, [[x - 4, y - 1.6], [x + 4, y - 1.6], [x + 5 - cape * 9 + w, y + 18], [x - 1 - cape * 10, y + 16.5 + w]], 0.9, 0.1);
    r.poly(EG.cape, [[x - 5.4, y - 1.4], [x + 1, y - 1.6], [x - 1 - cape * 12 + w, y + 18.5 - w], [x - 5 - cape * 14 + w * 1.4, y + 16.4], [x - 9 - cape * 13 + w, y + 18 + w]], 1, 0.15);
  });
  const { cx, cy, hx, hy } = a;
  // Belt, star breastplate and epaulettes
  r.box(EG.gold, hx - 3.2, hy - 0.6, 6.4, 1.7, 0.6, 0.6); r.dot(EG.star, hx - 0.4, hy - 0.4, 1.4, 1.2, 0.4);
  r.poly(EG.gold, [[cx - 3.6, cy - 1.6], [cx + 0.4, cy + 4.6], [cx + 4.2, cy - 1.6], [cx + 3, cy - 1.8], [cx + 0.4, cy + 2.4], [cx - 2.4, cy - 1.8]], 0.95, 0.4);
  r.ell(EG.star, cx + 0.4, cy + 0.6, 1.1);
  // Head: square jaw, swept hair, high collar, white eyes
  const X = cx + 0.9, Y = cy - 6.2;
  r.cap(EG.skin, cx + 0.3, cy - 2, 1.7, X, Y + 1, 1.7);
  r.sep().ell(EG.skin, X, Y, 2.9, 3.2); r.box(EG.skin, X - 1.7, Y + 1.2, 3.8, 2, 0.5, 0.4);
  r.ell(EG.hair, X - 0.7, Y - 2.2, 3.1, 1.7, -0.15); r.ell(EG.hair, X + 1.5, Y - 2.8, 1.7, 1.1, -0.5); r.ell(EG.hair, X - 2.3, Y - 0.7, 1, 1.9);
  r.dot(EG.far, X - 0.9, Y - 0.9, 3.9, 1.5, 0.4);
  r.dot(EG.eye, X - 0.2, Y - 0.5, 1, 0.7); r.dot(EG.eye, X + 1.7, Y - 0.5, 1, 0.7);
  if (o.hi) { r.cap(EG.skin, X + 1.2, Y + 0.6, 0.25, X + 1.5, Y + 1.3, 0.35); r.cap(EG.boot, X + 0.2, Y + 2.1, 0.12, X + 2, Y + 2.05, 0.12); r.cap(EG.hair, X - 2, Y - 2.8, 0.15, X + 2, Y - 2.9, 0.15); r.cap(EG.far, X - 0.7, Y - 1.1, 0.2, X + 0.8, Y - 0.7, 0.2); r.cap(EG.far, X + 2.8, Y - 1.1, 0.2, X + 1.7, Y - 0.7, 0.2); }
  r.poly(EG.gold, [[cx - 2.6, cy - 3.4], [cx - 1.6, cy - 1.6], [cx + 2.4, cy - 1.6], [cx + 3.2, cy - 3.2], [cx + 2.2, cy - 2.4], [cx - 1.4, cy - 2.4]], 0.9, 0.5);
  a.arm();
  r.sep().ell(EG.gold, cx - 5.2, cy - 0.7, 2.6, 1.7, -0.2); r.ell(EG.gold, cx + 5, cy - 0.7, 2, 1.4, 0.2);
  return r;
}
/** The shield is its own sprite: WorldView swings it toward Omega. */
export const SHIELD = figure(24, 24, [['face', 1, 1, () => {
  const r = new Rig('#1c1006');
  r.ell(EG.gold, 0, 0, 8.4); r.ell(EG.suit, 0, 0, 6.6); r.ell(EG.gold, 0, 0, 4.4); r.ell(EG.suit, 0, 0, 3.2);
  r.poly(EG.star, [[0, -3], [0.9, -0.9], [3, -0.7], [1.3, 0.7], [1.9, 2.8], [0, 1.6], [-1.9, 2.8], [-1.3, 0.7], [-3, -0.7], [-0.9, -0.9]], 0.9, 0.6);
  return r;
}]]);

const VO = {
  suit: mat('#2a1a52', '#48308a', '#6e52c0', '#a48af0', '#dccfff'), far: mat('#1d1238', '#332260', '#4e3890'), leg: mat('#241646', '#3e2a78', '#5e46a4'), boot: mat('#6a5a2c', '#b8a050', '#f0e09a'),
  skin: mat('#8a5c62', '#c49090', '#ecc4b8', '#ffe6da'), hair: mat('#8a7440', '#c8b060', '#f0e29a', '#fffbe0'), wing: mat('#6a62a0', '#a8a0dc', '#e2dcff', '#ffffff'),
  bolt: glowMat('#7b4dff', '#d9c6ff', '#ffffff'), eye: glowMat('#ffffff'), gold: mat('#8a6a2a', '#d8b04a', '#ffe89a'), spear: mat('#5a5a80', '#a0a4d0', '#e8eaff'),
};
function volt(k: number, p: HeroPose, o: { spear?: number; hi?: boolean; spark?: number } = {}): Rig {
  const r = new Rig('#150b2c'), w = sin(k * TAU), w2 = cos(k * TAU);
  const b: Build = { sh: 3.8, tr: 2.9, lr: 1.35, leg: 5.8, arm: 4.5, tor: 8.6, body: VO.suit, far: VO.far, legs: VO.leg, boot: VO.boot, glove: VO.bolt };
  const a = hero(r, b, p, (x, y) => {
    // Wings of light, long hair and a storm mantle
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const an = s * (1.95 - i * 0.36 + w * 0.09), l = 13 - i * 2;
      r.cap(VO.wing, x + s * 1.5, y - 0.5 + i, 1.2, x + sin(an) * l, y + cos(an) * l, 0.35);
    }
    r.ribbon(VO.hair, x - 0.6, y - 5.5, -0.75, 13, k * TAU, 2, 0.5, 0.6); r.ribbon(VO.hair, x - 0.2, y - 5, -0.45, 11, k * TAU + 1, 1.6, 0.4, 0.6);
  });
  const { cx, cy, hx, hy } = a;
  // Armored skirt
  r.poly(VO.gold, [[hx - 3, hy - 0.8], [hx + 3, hy - 0.8], [hx + 3.8 + w * 0.5, hy + 3.2], [hx + 1.4, hy + 2], [hx, hy + 4.2], [hx - 1.6, hy + 2], [hx - 4 + w2 * 0.5, hy + 3.4]], 0.95, 0.3);
  r.poly(VO.gold, [[cx - 3, cy - 0.6], [cx + 0.3, cy + 1], [cx + 3.4, cy - 0.6], [cx + 2.6, cy + 2.4], [cx + 0.3, cy + 3.6], [cx - 2.2, cy + 2.4]], 0.95, 0.4);
  r.ell(VO.bolt, cx + 0.4, cy + 1.6, 1);
  const X = cx + 0.7, Y = cy - 5.4;
  r.cap(VO.skin, cx + 0.2, cy - 1.6, 1.1, X, Y + 1, 1.1);
  r.sep().ell(VO.skin, X, Y, 2.4, 2.8);
  r.ell(VO.hair, X - 0.6, Y - 1.8, 2.8, 1.6, -0.2); r.ell(VO.hair, X - 1.9, Y - 0.2, 1, 2.3);
  // Winged tiara
  r.dot(VO.gold, X - 2, Y - 1.5, 4.4, 0.9, 0.9); r.poly(VO.wing, [[X - 1.6, Y - 1], [X - 4.6, Y - 5.6 + w * 0.4], [X - 0.6, Y - 2.4]], 1, 0.4); r.poly(VO.wing, [[X + 1.6, Y - 1.2], [X + 3.6, Y - 5.4 + w * 0.4], [X + 2.4, Y - 1]], 1, 0.4);
  r.dot(VO.eye, X - 0.5, Y - 0.1, 0.9, 0.7); r.dot(VO.eye, X + 1.2, Y - 0.1, 0.9, 0.7);
  if (o.hi) { r.cap(VO.skin, X + 0.7, Y + 0.6, 0.15, X + 0.9, Y + 1.1, 0.25); r.cap(VO.far, X + 0.1, Y + 1.7, 0.1, X + 1.2, Y + 1.65, 0.1); r.cap(VO.far, X - 0.7, Y - 0.35, 0.12, X + 0.5, Y - 0.1, 0.1); r.cap(VO.far, X + 2.2, Y - 0.35, 0.12, X + 1.2, Y - 0.1, 0.1); }
  // Lightning spear in the near hand
  const an = o.spear ?? 0.25, na = p.near, jx = cx - b.sh + sin(na[0]) * b.arm + sin(na[1]) * b.arm, jy = cy + cos(na[0]) * b.arm + cos(na[1]) * b.arm;
  r.sep().cap(VO.spear, jx - sin(an) * 9, jy + cos(an) * 9, 0.55, jx + sin(an) * 9, jy - cos(an) * 9, 0.55);
  r.cap(VO.bolt, jx + sin(an) * 8.5, jy - cos(an) * 8.5, 1.5 + (o.spark ?? 0), jx + sin(an) * 14, jy - cos(an) * 14, 0.4);
  a.arm();
  r.sep().ell(VO.gold, cx - 4, cy - 0.6, 2, 1.4, -0.3);
  return r;
}

const TI = {
  body: mat('#3a0f16', '#6e1c22', '#a83430', '#d85e48', '#f49a72'), far: mat('#2a0a12', '#4c1420', '#7a2428'), leg: mat('#2c1a24', '#4a2c38', '#6e4450'), boot: mat('#1c1218', '#3a2a32', '#5e4852'),
  rock: mat('#2a1c22', '#4e383e', '#7e6060', '#b09088'), lava: glowMat('#ff5a1c', '#ffae3c', '#fff0b0'), eye: glowMat('#ffe89a'), metal: mat('#2c2c34', '#5a5c68', '#9698a4', '#d0d2dc'),
};
function titan(k: number, p: HeroPose, o: { heat?: number; hi?: boolean } = {}): Rig {
  const r = new Rig('#1c060a'), h = o.heat ?? 0, w = sin(k * TAU);
  const b: Build = { sh: 9, tr: 7, lr: 3.3, leg: 5.6, arm: 7, tor: 11, body: TI.body, far: TI.far, legs: TI.leg, boot: TI.boot, glove: TI.rock };
  const a = hero(r, b, p);
  const { cx, cy, hx, hy, fh } = a;
  r.ell(TI.rock, fh[0], fh[1], 4.2 + h * 0.4);
  r.box(TI.metal, hx - 5.4, hy - 1.4, 10.8, 2.8, 0.55, 0.8); r.ell(TI.lava, hx, hy, 1.5 + h * 0.5);
  // Molten fissures over chest and belly
  const seg = (x1: number, y1: number, x2: number, y2: number, q = 0.55) => r.cap(TI.lava, cx + x1, cy + y1, q + h * 0.35, cx + x2, cy + y2, q * 0.7 + h * 0.2);
  seg(0.5, 1, -3, 3.5); seg(-3, 3.5, -4.8, 2.4); seg(0.5, 1, 3.6, 2.8); seg(3.6, 2.8, 5.4, 1.4); seg(0.5, 1, 0.8, 5.5); seg(0.8, 5.5, -1.2, 8); seg(0.8, 5.5, 2.6, 7.4);
  r.ell(TI.lava, cx + 0.5, cy + 1.2, 1.7 + h + w * 0.2);
  // Small head sunk between the shoulders, rocky crown
  const X = cx + 1.6, Y = cy - 6.4;
  r.cap(TI.body, cx + 0.6, cy - 2.6, 3, X, Y + 1.4, 2.8);
  r.sep().ell(TI.body, X, Y, 3.3, 3.5); r.box(TI.body, X - 1.8, Y + 1.4, 4.4, 2.2, 0.45, 0.5);
  for (const [x, y, q] of [[-2.6, -1.6, 1.7], [-1, -3, 1.7], [1, -3.2, 1.5], [2.6, -2.4, 1.2]]) r.ell(TI.rock, X + x, Y + y, q);
  r.dot(TI.far, X - 1.2, Y - 0.9, 4.4, 1.5, 0); r.dot(TI.eye, X - 0.5, Y - 0.5, 1.2, 0.8); r.dot(TI.eye, X + 1.8, Y - 0.5, 1.2, 0.8);
  if (o.hi) { r.cap(TI.far, X - 0.4, Y + 2.2, 0.2, X + 2.6, Y + 2, 0.2); r.dot(TI.lava, X, Y + 2.05, 0.4, 0.4); r.dot(TI.lava, X + 1.6, Y + 1.95, 0.4, 0.4); r.cap(TI.far, X - 1.4, Y - 1.3, 0.35, X + 0.9, Y - 0.6, 0.25); r.cap(TI.far, X + 3.4, Y - 1.3, 0.35, X + 1.6, Y - 0.6, 0.25); }
  const nh = a.arm();
  r.sep().ell(TI.rock, nh[0], nh[1], 4.6 + h * 0.4); r.cap(TI.lava, nh[0] - 1.8, nh[1] - 0.6, 0.4 + h * 0.4, nh[0] + 1.6, nh[1] + 0.8, 0.4 + h * 0.3);
  // Boulder pauldrons
  r.sep().ell(TI.rock, cx - 9.4, cy - 1.8, 4.6, 3.6, -0.3); r.ell(TI.rock, cx - 11, cy - 4, 2, 1.8); r.cap(TI.lava, cx - 11.4, cy - 1.4, 0.4 + h * 0.2, cx - 7.6, cy - 2.4, 0.4 + h * 0.2);
  r.sep().ell(TI.rock, cx + 9.2, cy - 1.8, 3.6, 3, 0.3);
  return r;
}

const SE = {
  plate: mat('#2a3350', '#4c5a80', '#8496bc', '#c4d2ea', '#ffffff'), far: mat('#1c2338', '#333f5c', '#54648a'), under: mat('#121626', '#20273c', '#323c58'), cy: glowMat('#1fa8c8', '#6bf3ff', '#ffffff'),
  jet: glowMat('#2a9adf', '#8ff4ff', '#ffffff'), gold: mat('#7a6030', '#d0a850', '#ffe8a0'),
};
function sentinel(k: number, p: HeroPose, o: { open?: number; hi?: boolean } = {}): Rig {
  const r = new Rig('#0a0f1e'), w = sin(k * TAU), op = o.open ?? 0;
  const b: Build = { sh: 5.2, tr: 3.8, lr: 1.8, leg: 5.4, arm: 4.7, tor: 9.4, body: SE.plate, far: SE.far, legs: SE.plate, boot: SE.far, glove: SE.under };
  const a = hero(r, b, p, (x, y) => {
    // Floating thruster fins with cyan exhaust
    for (const s of [-1, 1]) {
      const bx = x + s * (8.5 + op * 1.5), by = y - 2 + w * 0.8;
      r.cap(SE.jet, bx, by + 6, 1.2, bx + s * 0.8, by + 11 + w * 1.5, 0.3);
      r.poly(SE.far, [[bx - s * 1.5, by - 5], [bx + s * 2.4, by - 9], [bx + s * 2, by + 5], [bx - s * 1, by + 7]], 0.95, 0.3);
      r.poly(SE.plate, [[bx - s * 0.9, by - 4], [bx + s * 1.8, by - 7], [bx + s * 1.4, by + 2], [bx - s * 0.5, by + 4]], 0.9, 0.35);
      r.dot(SE.cy, bx - 0.4, by - 2, 1, 4, 0.5);
    }
  });
  const { cx, cy, hx, hy } = a;
  r.cap(SE.under, hx, hy, 2.6, hx + 0.2, hy - 3, 2.4);
  r.poly(SE.gold, [[hx - 3, hy - 0.8], [hx + 3, hy - 0.8], [hx + 1.6, hy + 2.6], [hx - 1.4, hy + 2.6]], 0.9, 0.4);
  // Chest plates split around the reactor
  r.sep().poly(SE.plate, [[cx - 4.6 - op, cy - 2], [cx - 0.3 - op, cy - 1.4], [cx - 0.5 - op, cy + 3.8], [cx - 3 - op, cy + 3]], 0.98, 0.3);
  r.poly(SE.plate, [[cx + 5 + op, cy - 2], [cx + 1.1 + op, cy - 1.4], [cx + 1.2 + op, cy + 3.8], [cx + 3.6 + op, cy + 3]], 0.85, 0.2);
  r.ell(SE.cy, cx + 0.4, cy + 1, 1.4 + op * 1.4);
  // Helmet: full visor and antennae
  const X = cx + 0.7, Y = cy - 6;
  r.cap(SE.under, cx + 0.3, cy - 2, 1.5, X, Y + 1.4, 1.5);
  r.cap(SE.far, X + 1.6, Y - 1, 0.5, X + 3.4, Y - 5.6, 0.35); r.cap(SE.plate, X - 1.8, Y - 1, 0.6, X - 3.8, Y - 5.8, 0.4); r.dot(SE.cy, X - 4.3, Y - 6.6, 1, 1, 0.5); r.dot(SE.cy, X + 3, Y - 6.4, 1, 1, 0.5);
  r.sep().ell(SE.plate, X, Y, 3, 3.3); r.box(SE.plate, X - 1.6, Y + 1.4, 3.8, 1.8, 0.5, 0.5);
  r.dot(SE.under, X - 1.7, Y - 1.1, 4.8, 2.2, 0.2); r.dot(SE.cy, X - 1.2, Y - 0.6, 4, 1.1, 0.5);
  if (o.hi) { r.dot(SE.cy, X + 0.6, Y - 0.5, 2, 0.4, 0.99); r.cap(SE.far, X, Y + 1.8, 0.1, X + 2, Y + 1.8, 0.1); r.cap(SE.far, X, Y - 3.1, 0.12, X + 0.4, Y - 1.3, 0.12); r.dot(SE.far, X + 0.2, Y + 2.3, 0.4, 0.7); r.dot(SE.far, X + 1.1, Y + 2.3, 0.4, 0.7); }
  const nh = a.arm();
  r.sep().ell(SE.plate, cx - 5.6, cy - 0.8, 2.9, 2.1, -0.25); r.dot(SE.cy, cx - 6.4, cy - 0.9, 1.6, 0.6, 0.5); r.ell(SE.plate, cx + 5.4, cy - 0.8, 2.2, 1.8, 0.25);
  r.ell(SE.cy, nh[0], nh[1], 0.8 + op);
  // Boot thrusters
  return r;
}

/** Clips: idle (hover), attack (bullet pattern), special (charge, lightning, ground slam, missile battery). */
export const BOSS_FIG: Figure[] = [
  figure(64, 60, [
    ['idle', 8, 8, (k, _i, hi) => aegis(k, { near: [-0.35, 0.1 + sin(k * TAU) * 0.06], far: [0.5, 1.2], dy: sin(k * TAU) * 0.5 }, { hi, cape: 0.1 })],
    ['attack', 4, 12, (k, i, hi) => aegis(k, { lean: 0.16, near: [[-1.2, -1.5], [1, 1.4], [1.5, 1.55], [1.1, 1.3]][i] as Pt, far: [1.1, 1.5], legN: [-0.5, -0.7], legF: [0.6, 0.1] }, { hi, cape: 0.3 })],
    ['special', 4, 14, (k, _i, hi) => aegis(k, { lean: 0.62, near: [0.9, 1.5], far: [1.2, 1.6], legN: [-0.7, -1.1], legF: [-0.3, -0.9] }, { hi, cape: 0.85 })],
  ]),
  figure(64, 60, [
    ['idle', 8, 9, (k, _i, hi) => volt(k, { near: [-0.6, 0.2], far: [0.6, 0.9 + sin(k * TAU) * 0.1], legN: [0.05, -0.25], legF: [0.25, -0.35], dy: sin(k * TAU) * 0.8 }, { hi, spear: 0.2 })],
    ['attack', 6, 14, (k, i, hi) => volt(k, { near: [-2.3, -2.6], far: [1.7, 2.1 + (i % 2) * 0.15], legN: [0.1, -0.5], legF: [0.4, -0.5] }, { hi, spear: 0.1, spark: (i % 2) * 0.8 })],
    ['special', 4, 14, (k, i, hi) => volt(k, { lean: 0.2, near: [0.9, 1.45], far: [-0.4, -0.2], legN: [-0.4, -0.9], legF: [0.4, -0.1] }, { hi, spear: 1.57, spark: 0.6 + (i % 2) * 1.2 })],
  ]),
  figure(80, 72, [
    ['idle', 8, 7, (k, _i, hi) => titan(k, { near: [-0.35, 0.15 + sin(k * TAU) * 0.05], far: [0.4, 0.05], dy: 3 + sin(k * TAU) * 0.5, legN: [-0.35, -0.1], legF: [0.35, 0.1] }, { hi })],
    ['attack', 5, 10, (k, i, hi) => titan(k, { near: [[-0.9, -2], [-1.5, -2.6], [-1.6, -2.7], [-1.2, -1.8], [-0.7, -0.6]][i] as Pt, far: [[0.9, 2], [1.5, 2.6], [1.6, 2.7], [1.2, 1.8], [0.7, 0.6]][i] as Pt, dy: 3, legN: [-0.4, -0.1], legF: [0.4, 0.1] }, { hi, heat: [0.5, 1, 1, 0.7, 0.3][i] })],
    ['special', 6, 12, (k, i, hi) => titan(k, { lean: [-0.15, -0.2, 0.3, 0.42, 0.42, 0.25][i], near: [[-2.4, -2.8], [-2.6, -3], [0.5, 0.4], [0.35, 0.1], [0.35, 0.1], [0, 0.1]][i] as Pt, far: [[2.3, 2.8], [2.5, 3], [0.8, 0.4], [0.7, 0.2], [0.7, 0.2], [0.5, 0.1]][i] as Pt, dy: [2, 1.5, 5, 5.5, 5.5, 4][i], legN: [-0.7, 0.2], legF: [0.7, -0.1] }, { hi, heat: [0.6, 0.8, 1.2, 1.2, 1, 0.5][i] })],
  ]),
  figure(64, 60, [
    ['idle', 8, 9, (k, _i, hi) => sentinel(k, { near: [-0.35, 0.1], far: [0.45, 0.8], legN: [0.05, -0.15], legF: [0.2, -0.2], dy: sin(k * TAU) * 0.8 }, { hi })],
    ['attack', 6, 14, (k, i, hi) => sentinel(k, { near: [-1.5, -1.9], far: [1.5, 1.9], legN: [-0.1, -0.4], legF: [0.3, 0] }, { hi, open: 0.6 + (i % 2) * 0.3 })],
    ['special', 5, 10, (k, i, hi) => sentinel(k, { lean: -0.12, near: [1.2, 1.5], far: [1.4, 1.6], legN: [-0.3, -0.7], legF: [0.4, 0] }, { hi, open: [0.3, 1, 1.2, 0.8, 0.3][i] })],
  ]),
];
