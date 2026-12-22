import { describe, expect, it } from 'vitest';
import { bakeFigure, BOSS_FIG, ENEMY_FIG, OMEGA, SHIELD, TURRET, type Figure } from '../src/render/figures.ts';
import { iconRig, ICONS } from '../src/render/iconArt.ts';
import { bake } from '../src/render/rig.ts';
import { BOSSES } from '../src/sim/data/bosses.ts';
import { ENEMY_BASE } from '../src/sim/data/enemies.ts';
import { UPGRADES } from '../src/sim/data/upgrades.ts';

const all: [string, Figure][] = [['omega', OMEGA], ['shield', SHIELD], ['turret', TURRET], ...Object.entries(ENEMY_FIG), ...BOSS_FIG.map((f, i) => ['boss' + i, f] as [string, Figure])];

describe('figures', () => {
  it('has a figure for every enemy type and hero, and an icon for every evolution', () => {
    expect(Object.keys(ENEMY_FIG)).toEqual(expect.arrayContaining(Object.keys(ENEMY_BASE)));
    expect(BOSS_FIG).toHaveLength(BOSSES.length);
    expect(ICONS).toEqual(expect.arrayContaining(UPGRADES.map(u => u.id)));
    for (const id of ICONS) expect(bake(iconRig(id), 16, 16).px.some(v => v > 0), id).toBe(true);
  });

  it.each(all)('%s: no frame is empty or cut by the edge of its box', (_name, fig) => {
    for (let f = 0; f < fig.frames; f++) {
      const { w, h, px } = bakeFigure(fig, f), solid = (x: number, y: number) => px[(y * w + x) * 4 + 3] > 0;
      let n = 0, edge = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (solid(x, y)) { n++; if (!x || !y || x === w - 1 || y === h - 1) edge++; }
      expect(n, `frame ${f}`).toBeGreaterThan(20);
      expect(edge, `frame ${f} touches the edge`).toBe(0);
    }
  });
});
