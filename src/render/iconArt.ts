// 16×16 HUD icons drawn with the same rig as the characters. One per evolution id, plus HUD glyphs.
import { glowMat, mat, Rig, type Pt } from './rig.ts';

const GOLD = mat('#7a4a10', '#c98f2a', '#ffd25e', '#fff6d6'), ICE = mat('#174fb0', '#3f97f7', '#86cbff', '#e6f6ff'), RED = mat('#7a0f24', '#c41e3a', '#ff3b5c', '#ff9aac');
const VIO = mat('#2e1a66', '#5a3cc6', '#9b7bff', '#d8caff'), GREEN = mat('#1c6a44', '#3fae6a', '#7df0a8', '#e0ffec'), BONE = mat('#6a6080', '#b0a6bc', '#f1e8d4', '#ffffff'), INK = mat('#0c0a12');
const WHITE = glowMat('#e6f6ff', '#ffffff'), FIRE = glowMat('#ff5a3c', '#ff9a3c', '#ffd25e', '#fff6d6'), BLUE = glowMat('#2371dd', '#3f97f7', '#86cbff', '#ffffff');
const poly4 = (cx: number, cy: number, r: number, q: number, n: number, rot = 0): Pt[] =>
  Array.from({ length: n * 2 }, (_, i) => { const a = rot + (i * Math.PI) / n, d = i % 2 ? q : r; return [cx + Math.sin(a) * d, cy - Math.cos(a) * d] as Pt; });
const heart = (r: Rig, m: typeof RED) => r.ell(m, -2.9, -1.8, 3.6, 3.4).ell(m, 2.9, -1.8, 3.6, 3.4).poly(m, [[-6.2, -0.4], [6.2, -0.4], [0, 6.6]], 0.62, 0.2).ell(m, -2.6, -1.6, 3.1, 3).dot(WHITE, -4, -3.6, 2, 1);

const draw: Record<string, (r: Rig) => unknown> = {
  beam: r => r.cap(BLUE, -4.6, 4.6, 2, 7, -7, 2.4).ell(BLUE, -4.4, 4.4, 3.2),
  erase: r => { r.ell(VIO, 0, 0, 6.8); r.ell(INK, 0.4, 0.5, 4.6); r.ell(WHITE, -4.4, -4.4, 1.2); r.dot(VIO, 0, 0, 1, 1, 0.99); r.dot(VIO, 2, 2, 1, 1, 0.6); },
  tp: r => { r.poly(ICE, [[0, -6.4], [7, 0], [0, 6.4], [0, 2.6], [-2.4, 2.6], [-2.4, -2.6], [0, -2.6]], 1, 0.3); r.dot(ICE, -4.6, -2.6, 1.4, 5.2, 0.6); r.dot(ICE, -7, -2.6, 1.2, 5.2, 0.2); },
  time: r => { r.poly(ICE, [[-4.4, -5], [4.4, -5], [0.8, 0], [4.4, 5], [-4.4, 5], [-0.8, 0]], 0.5, 0.9); r.poly(GOLD, [[-2.6, -3], [2.6, -3], [0, 0]], 0.99, 0.6); r.poly(GOLD, [[-3.4, 4.6], [0, 1.8], [3.4, 4.6]], 0.99, 0.6); r.box(GOLD, -5.6, -7, 11.2, 2.2, 0.55, 1); r.box(GOLD, -5.6, 4.8, 11.2, 2.2, 0.55, 1); },
  clone: r => { for (const [x, m] of [[3.2, VIO], [-2.4, ICE]] as const) { r.sep().poly(m, [[x - 3.6, 6.6], [x - 3, 0.4], [x + 3, 0.4], [x + 3.6, 6.6]], 0.8, 0.3); r.sep().ell(m, x, -2.8, 2.9, 3.2); } r.dot(WHITE, -3.6, -3); r.dot(WHITE, -1, -3); },
  meteor: r => { r.cap(FIRE, 2, 2, 3.6, -7, -7, 0.4); r.poly(GOLD, poly4(2.4, 2.4, 5.4, 2.3, 5, 0.2), 0.99, 0.4); r.ell(WHITE, 2.2, 2, 1.3); },
  phase: r => { r.poly(ICE, [[0, -7], [6.4, -4.6], [5.8, 1.6], [0, 7], [-5.8, 1.6], [-6.4, -4.6]], 0.8, 0.2); r.poly(BLUE, [[0, -4.6], [4, -3.2], [3.6, 0.8], [0, 4.4], [-3.6, 0.8], [-4, -3.2]], 0.3, 0.6); r.dot(WHITE, -3, -3, 1, 4); },
  bolts: r => { for (const [y, x] of [[-4.8, 0], [0, 2], [4.8, 0]] as const) r.cap(BLUE, x - 6, y, 0.6, x + 3.4, y, 1.9); },
  aura: r => { r.poly(FIRE, poly4(0, 0, 7.6, 4.6, 8), 0.1, 0.1); r.poly(FIRE, poly4(0, 0, 5.6, 3.8, 8, 0.39), 0.4, 0.4); r.ell(FIRE, 0, 0, 3.6); },
  body: r => heart(r, GOLD),
  regen: r => { r.box(GREEN, -2.4, -6.6, 4.8, 13.2, 0.6, 1); r.box(GREEN, -6.6, -2.4, 13.2, 4.8, 0.6, 1); r.dot(GREEN, -1.4, -5, 2.8, 10, 0.6); r.dot(WHITE, -1, -1, 2, 2); },
  heart: r => heart(r, RED),
  skull: r => { r.box(BONE, -3, 2, 6, 4.4, 0.6, 0.6); r.ell(BONE, 0, -1.6, 6, 5.2); r.ell(INK, -2.4, -1, 1.7, 1.8); r.ell(INK, 2.4, -1, 1.7, 1.8); r.dot(INK, -0.5, 1.4, 1, 1.4); r.dot(INK, -1.6, 4.2, 0.8, 2.4); r.dot(INK, 0.8, 4.2, 0.8, 2.4); },
  star: r => { r.poly(GOLD, poly4(0, 0.4, 7.4, 3.1, 5), 0.99, 0.3); r.ell(WHITE, -0.8, -0.8, 1.2); },
};

export const ICONS = Object.keys(draw);
export function iconRig(id: string): Rig {
  const r = new Rig('#08060e');
  draw[id](r);
  return r;
}
