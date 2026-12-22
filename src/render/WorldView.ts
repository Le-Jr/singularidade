// Draws a GameState with Phaser objects. Read-only: never mutates the sim.
//
// Two cameras: `world` (enemies, bullets, effects) gets the time-stop desaturation filter,
// `hero` (Omega, clones, rings, texts, UI-in-canvas) keeps its color. Both get bloom and the erase invert.
// Animation is derived here from sim state (cooldown jumps, movement): the sim knows nothing about frames.
import Phaser from 'phaser';
import { BEAM_LEN, clonePos, STRIKE_WARN } from '../sim/powers.ts';
import type { Enemy, GameState } from '../sim/types.ts';
import { clamp, H, TAU, W } from '../sim/util.ts';
import { BLAST_DUR } from '../sim/fx.ts';
import { LAST_LIGHT } from '../sim/Sim.ts';
import { BOSS_FIG, CAST_DIRS, ENEMY_FIG, MISSILE_DIRS, OMEGA, SHIELD, TURRET, TURRET_DIRS } from './figures.ts';
import { BLAST_N, bulletFrame, bulletTexture, dirFrame, flashOf, glowOf, SHOT_DIRS, TEX } from './textures.ts';

const ADD = Phaser.BlendModes.ADD;
const rnd = Math.random;

/** Draw order inside each layer. */
const D = {
  ground: 0, veins: 0.1, decals: 0.3, fog: 0.4, spots: 0.5, dark: 0.6, sigil: 0.8, hazards: 1, hazardsAdd: 2, bossGlow: 3, shadows: 3.5, enemies: 4, enemyGlow: 4.5, enemyOverlay: 5,
  ghosts: 6, blasts: 6.2, beam: 6.5, shots: 7, partsAdd: 7.5, parts: 7.6, bulletGlow: 8, bullets: 8.5, strikes: 12, strikesAdd: 13, freeze: 14,
  trail: 0, cloneGlow: 0.2, clones: 1, playerGlow: 2, playerFx: 3, player: 4, playerHalo: 4.5, orbit: 4.6, rings: 5, texts: 6, ui: 7, vignette: 8, hurt: 9,
};

/** Omega's energy: icy blue-white, matching his body light. */
const OMEGA_HI = 0xe6f6ff, OMEGA_MID = 0x86c8ff, OMEGA_LO = 0x3d8cf0;

/** Which enemies turn to face Omega, and where their feet touch the ground (px below center). */
const FACES = new Set(['soldier', 'agent', 'mason']);
const FEET: Record<string, number> = { soldier: 8, agent: 9, mason: 8, tank: 8 };
/** Flying enemies cast a smaller shadow further below them. */
const FLYING = new Set(['jet', 'alien', 'missile']);

/** Color of the air (mist and dust) as the threat grows; a hero replaces it with their own. */
const AIR: [number, number][] = [[0, 0x5a4ab0], [20, 0x8a6a3a], [40, 0xb8543a], [60, 0x3a55a8], [80, 0xb03a3a], [105, 0x9a2a7a], [135, 0x2aa06a], [220, 0xa03ab0]];

interface Mote { x: number; y: number; vx: number; vy: number; ph: number }
interface Trail { x: number; y: number; f: number; flip: boolean; life: number }
/** Per-enemy animation memory: last cooldowns seen, and when the last shot/special started. */
interface Act { cd: number; cdB: number; shot: number; special: number }

/** Grows on demand and hides what was not used this frame. */
class Pool<T extends Phaser.GameObjects.Image | Phaser.GameObjects.Text> {
  private items: T[] = [];
  private used = 0;
  private make: () => T;
  constructor(make: () => T) { this.make = make; }
  begin() { this.used = 0; }
  next(): T {
    let o = this.items[this.used];
    if (!o) { o = this.make(); this.items.push(o); }
    this.used++;
    o.setVisible(true);
    return o;
  }
  end() { for (let i = this.used; i < this.items.length; i++) this.items[i].setVisible(false); }
}

export interface ViewFlags {
  running: boolean;
  touch: boolean;
  mouseX: number; mouseY: number;
  joy: { ox: number; oy: number; x: number; y: number } | null;
}

export class WorldView {
  private worldCam: Phaser.Cameras.Scene2D.Camera;
  private heroCam: Phaser.Cameras.Scene2D.Camera;
  private world: Phaser.GameObjects.Layer;
  private hero: Phaser.GameObjects.Layer;
  private worldFx: Phaser.Filters.ColorMatrix | null = null;
  private heroFx: Phaser.Filters.ColorMatrix | null = null;

  private g: Record<'decals' | 'shadows' | 'hazards' | 'hazardsAdd' | 'enemyOverlay' | 'beam' | 'partsAdd' | 'parts' | 'strikes' | 'strikesAdd' | 'playerFx' | 'orbit' | 'rings' | 'ui', Phaser.GameObjects.Graphics>;
  private enemies: Pool<Phaser.GameObjects.Image>;
  private enemyGlows: Pool<Phaser.GameObjects.Image>;
  private lights: Pool<Phaser.GameObjects.Image>;
  private spots: Phaser.GameObjects.Image[];
  private fog: Phaser.GameObjects.TileSprite[];
  private veins: Phaser.GameObjects.Image;
  private sigil: Phaser.GameObjects.Image;
  private dark: Phaser.GameObjects.Image;
  private motes: Mote[] = [];
  private ghosts: Pool<Phaser.GameObjects.Image>;
  private blasts: Pool<Phaser.GameObjects.Image>;
  private shots: Pool<Phaser.GameObjects.Image>;
  private bullets: Pool<Phaser.GameObjects.Image>;
  private bulletGlows: Pool<Phaser.GameObjects.Image>;
  private trails: Pool<Phaser.GameObjects.Image>;
  private cloneGlows: Pool<Phaser.GameObjects.Image>;
  private clones: Pool<Phaser.GameObjects.Image>;
  private texts: Pool<Phaser.GameObjects.Text>;
  private freezeTint: Phaser.GameObjects.Rectangle;
  private playerGlow: Phaser.GameObjects.Image;
  private player: Phaser.GameObjects.Image;
  private playerHalo: Phaser.GameObjects.Image;
  private hurtTint: Phaser.GameObjects.Rectangle;
  private scene: Phaser.Scene;

  // View-only animation state (never fed back into the sim)
  private acts = new WeakMap<Enemy, Act>();
  private order: Enemy[] = [];
  private trail: Trail[] = [];
  private trailT = 0;
  private hero_ = { clip: '', since: 0, erCd: 0, tpCd: 0, lvl: 1, freeze: 0 };
  private air = { r: 0x5a, g: 0x4a, b: 0xb0 };
  private lastT = 0;
  private zoom = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.worldCam = scene.cameras.main;
    this.heroCam = scene.cameras.add(0, 0, W, H);
    this.world = scene.add.layer();
    this.hero = scene.add.layer();
    this.worldCam.ignore(this.hero);
    this.heroCam.ignore(this.world);
    // Filters only exist on WebGL
    if (this.worldCam.filters) {
      // Bloom: whatever is close to white spills light around it. Cheap at 400×225
      for (const [cam, amount] of [[this.worldCam, 0.55], [this.heroCam, 0.4]] as const) {
        const pf = cam.filters!.internal.addParallelFilters();
        pf.top.addThreshold(0.55, 1);
        pf.top.addBlur(1, 2, 2, 1.1, 0xffffff, 3);
        pf.blend.blendMode = ADD;
        pf.blend.amount = amount;
      }
      this.worldFx = this.worldCam.filters.internal.addColorMatrix();
      this.heroFx = this.heroCam.filters.internal.addColorMatrix();
      this.worldFx.active = this.heroFx.active = false;
    }

    const inWorld = <T extends Phaser.GameObjects.GameObject & { setDepth(d: number): T }>(o: T, d: number) => { o.setDepth(d); this.world.add(o); return o; };
    const inHero = <T extends Phaser.GameObjects.GameObject & { setDepth(d: number): T }>(o: T, d: number) => { o.setDepth(d); this.hero.add(o); return o; };
    const gfx = (layer: 'w' | 'h', d: number, add = false) => {
      const g = scene.add.graphics();
      if (add) g.setBlendMode(ADD);
      return layer === 'w' ? inWorld(g, d) : inHero(g, d);
    };
    const imgPool = (layer: 'w' | 'h', d: number, add = false) => new Pool(() => {
      const img = scene.add.image(0, 0, TEX.player).setOrigin(0.5);
      if (add) img.setBlendMode(ADD);
      return layer === 'w' ? inWorld(img, d) : inHero(img, d);
    });

    inWorld(scene.add.image(0, 0, TEX.ground).setOrigin(0), D.ground);
    this.veins = inWorld(scene.add.image(0, 0, TEX.veins).setOrigin(0).setBlendMode(ADD), D.veins);
    this.fog = [0, 1].map(() => inWorld(scene.add.tileSprite(0, 0, W, H, TEX.fog).setOrigin(0).setBlendMode(ADD), D.fog));
    this.spots = [0, 1].map(() => inWorld(scene.add.image(0, 0, TEX.light).setBlendMode(ADD).setTint(0xffe2b0), D.spots));
    this.dark = inWorld(scene.add.image(0, 0, TEX.dark), D.dark);
    this.sigil = inWorld(scene.add.image(0, 0, TEX.sigil).setBlendMode(ADD), D.sigil);
    this.g = {
      decals: gfx('w', D.decals), shadows: gfx('w', D.shadows),
      hazards: gfx('w', D.hazards), hazardsAdd: gfx('w', D.hazardsAdd, true),
      enemyOverlay: gfx('w', D.enemyOverlay), beam: gfx('w', D.beam, true), partsAdd: gfx('w', D.partsAdd, true),
      parts: gfx('w', D.parts), strikes: gfx('w', D.strikes), strikesAdd: gfx('w', D.strikesAdd, true),
      playerFx: gfx('h', D.playerFx, true), orbit: gfx('h', D.orbit, true), rings: gfx('h', D.rings, true), ui: gfx('h', D.ui),
    };
    this.lights = imgPool('w', D.bossGlow, true);
    this.enemies = imgPool('w', D.enemies);
    this.enemyGlows = imgPool('w', D.enemyGlow, true);
    for (let i = 0; i < 44; i++) this.motes.push({ x: rnd() * W, y: rnd() * H, vx: (rnd() - 0.5) * 6, vy: -1 - rnd() * 5, ph: rnd() * TAU });
    this.ghosts = imgPool('w', D.ghosts);
    this.blasts = imgPool('w', D.blasts);
    this.shots = imgPool('w', D.shots, true);
    this.bulletGlows = imgPool('w', D.bulletGlow, true);
    this.bullets = imgPool('w', D.bullets);
    this.trails = imgPool('h', D.trail, true);
    this.cloneGlows = imgPool('h', D.cloneGlow, true);
    this.clones = imgPool('h', D.clones);
    this.texts = new Pool(() => inHero(
      scene.add.text(0, 0, '', { fontFamily: 'Silkscreen, monospace', fontSize: '8px' }).setOrigin(0.5, 1).setShadow(1, 1, '#000', 0, false, true),
      D.texts,
    ));
    this.freezeTint = inWorld(scene.add.rectangle(0, 0, W, H, 0x5a8cff, 0.1).setOrigin(0).setScrollFactor(0), D.freeze);
    this.playerGlow = inHero(scene.add.image(0, 0, TEX.glow).setBlendMode(ADD), D.playerGlow);
    this.player = inHero(scene.add.image(0, 0, TEX.player, 0).setOrigin(0), D.player);
    this.playerHalo = inHero(scene.add.image(0, 0, TEX.player, glowOf(0)).setOrigin(0).setBlendMode(ADD), D.playerHalo);
    inHero(scene.add.image(0, 0, TEX.vignette).setOrigin(0).setScrollFactor(0), D.vignette);
    this.hurtTint = inHero(scene.add.rectangle(0, 0, W, H, 0xff2828, 0.14).setOrigin(0).setScrollFactor(0), D.hurt);
  }

  /** Brief camera push-in (0..1), for the moments that deserve a hit. */
  punch(k: number) { this.zoom = Math.max(this.zoom, k); }

  draw(s: GameState, t: number, v: ViewFlags) {
    const dt = clamp(t - this.lastT, 0, 0.1);
    this.lastT = t;
    for (const k in this.g) this.g[k as keyof typeof this.g].clear();
    // Screen shake: integer camera jitter
    const sh = s.shake, ox = Math.round((rnd() - 0.5) * sh), oy = Math.round((rnd() - 0.5) * sh);
    this.zoom = Math.max(0, this.zoom - dt * 4);
    for (const c of [this.worldCam, this.heroCam]) { c.setScroll(-ox, -oy); c.setZoom(1 + this.zoom * this.zoom * 0.06); }

    this.dark.setPosition(Math.round(s.P.x), Math.round(s.P.y));
    this.drawAir(s, t, dt);
    this.drawDecals(s);
    this.drawHazards(s, t);
    this.enemies.begin();
    this.enemyGlows.begin();
    this.lights.begin();
    this.drawEnemies(s, t);
    this.drawCorpses(s, t);
    this.drawBlasts(s);
    this.drawProjectiles(s, t, v);
    this.drawParticles(s);
    this.drawMotes(s, t);
    this.drawStrikes(s);
    this.enemies.end();
    this.enemyGlows.end();
    this.lights.end();
    this.freezeTint.setVisible(s.freeze > 0);
    this.drawHero(s, t, dt, v);
    this.drawRingsAndTexts(s);
    this.drawCanvasUi(s, v);
    this.hurtTint.setVisible(s.P.hurt > 0 && !s.P.dead);
    this.applyFilters(s);
  }

  /** Mist, patrol spotlights and the glow of the pit. The air takes the color of the current threat. */
  private drawAir(s: GameState, t: number, dt: number) {
    let col = AIR[0][1];
    for (const [at, c] of AIR) if (s.t >= at) col = c;
    if (s.boss?.def) col = s.boss.def.glow;
    const a = this.air, k = Math.min(1, dt * 1.2);
    a.r += (((col >> 16) & 255) - a.r) * k; a.g += (((col >> 8) & 255) - a.g) * k; a.b += ((col & 255) - a.b) * k;
    const tint = (Math.round(a.r) << 16) | (Math.round(a.g) << 8) | Math.round(a.b), still = s.freeze > 0;
    this.fog.forEach((f, i) => {
      f.setTint(tint).setAlpha(i ? 0.5 : 0.7);
      if (!still) { f.tilePositionX = Math.round(t * (i ? -5 : 8)); f.tilePositionY = Math.round(t * (i ? 3 : 2) + i * 90); }
    });
    this.veins.setAlpha(0.8 + Math.sin(t * 1.4) * 0.2 + Math.sin(t * 3.7) * 0.08);
    // Two spotlights sweep the zone and drift toward Omega; they give way when a hero lands
    this.spots.forEach((l, i) => {
      const hunt = 0.45 + Math.sin(t * 0.23 + i * 2) * 0.4;
      const sx = W / 2 + Math.sin(t * 0.31 + i * 2.4) * 170, sy = H / 2 + Math.sin(t * 0.43 + i * 1.7) * 90;
      l.setPosition(sx + (s.P.x - sx) * hunt, sy + (s.P.y - sy) * hunt).setDisplaySize(120, 74).setAlpha(s.boss || still ? 0.06 : 0.2);
    });
    const b = s.boss;
    this.sigil.setVisible(!!b);
    if (b?.def) this.sigil.setPosition(b.x, b.y + 4).setRotation(b.t * 0.5).setTint(b.def.glow).setScale((b.def.id === 2 ? 1.05 : 0.8) * Math.min(1, b.t * 0.8)).setAlpha(0.6 + Math.sin(b.t * 3) * 0.15);
  }

  private applyFilters(s: GameState) {
    if (!this.worldFx || !this.heroFx) return;
    const frozen = s.freeze > 0, inverted = s.invert > 0;
    this.worldFx.active = frozen || inverted;
    this.heroFx.active = inverted;
    const wm = this.worldFx.colorMatrix.reset();
    if (frozen) wm.saturate(-0.85, true);
    if (inverted) wm.negative(true);
    const hm = this.heroFx.colorMatrix.reset();
    if (inverted) hm.negative(true);
  }

  private drawHazards(s: GameState, t: number) {
    const g = this.g.hazards, ga = this.g.hazardsAdd;
    for (const h of s.hazards) {
      if (h.type === 'laser') {
        const x2 = h.x + Math.cos(h.a) * 500, y2 = h.y + Math.sin(h.a) * 500;
        if (h.warn > 0) {
          g.lineStyle(1, 0xffe14d, ((t * 20) | 0) % 2 ? 0.55 : 0.2).lineBetween(h.x, h.y, x2, y2);
        } else {
          ga.lineStyle(9, 0xc8aaff, 0.5).lineBetween(h.x, h.y, x2, y2);
          ga.lineStyle(2, 0xffffff, 1).beginPath().moveTo(h.x, h.y);
          for (let k = 1; k <= 12; k++) { const f = k / 12; ga.lineTo(h.x + (x2 - h.x) * f + (rnd() - 0.5) * 6, h.y + (y2 - h.y) * f + (rnd() - 0.5) * 6); }
          ga.strokePath();
        }
      } else {
        g.lineStyle(3, 0xff8a3c, 0.8).strokeCircle(h.x, h.y, h.r);
        g.lineStyle(1, 0xffde59, 0.4).strokeCircle(h.x, h.y, Math.max(0, h.r - 4));
      }
    }
  }

  private drawDecals(s: GameState) {
    const g = this.g.decals;
    for (const d of s.fx.decals) {
      const k = d.life / d.max, a = Math.min(1, k * 2.5);
      g.fillStyle(0x050308, 0.5 * a).fillEllipse(d.x, d.y, d.r * 2.2, d.r * 1.2);
      g.fillStyle(0x0a0710, 0.6 * a).fillEllipse(d.x, d.y, d.r * 1.2, d.r * 0.7);
      // A few embers that cool down first
      for (let i = 0; i < 3; i++) {
        const ang = d.rot + i * 2.1, rr = d.r * (0.4 + i * 0.2);
        g.fillStyle(d.col, 0.55 * k * k).fillRect(Math.round(d.x + Math.cos(ang) * rr), Math.round(d.y + Math.sin(ang) * rr * 0.55), 1, 1);
      }
    }
  }

  /** Notices cooldown jumps to know when an enemy just fired (the sim does not track animation). */
  private act(e: Enemy, t: number): Act {
    let a = this.acts.get(e);
    if (!a) this.acts.set(e, a = { cd: e.boss ? e.cdA : e.cd, cdB: e.cdB, shot: -9, special: -9 });
    const cd = e.boss ? e.cdA : e.cd;
    if (cd > a.cd + 0.02 || e.burst > 0) a.shot = t;
    if (e.boss && e.cdB > a.cdB + 0.02) a.special = t;
    a.cd = cd; a.cdB = e.cdB;
    return a;
  }

  private sprite(key: string, w: number, h: number, x: number, y: number, f: number, flash: boolean, flip: boolean, pulse: number, glowTint = 0xffffff) {
    const px = Math.round(x) - w / 2, py = Math.round(y) - h / 2;
    this.enemies.next().setTexture(key, flash ? flashOf(f) : f).setOrigin(0).setAlpha(1).setScale(1).setFlipX(flip).setPosition(px, py).setCrop();
    if (!flash) this.enemyGlows.next().setTexture(key, glowOf(f)).setOrigin(0).setTint(glowTint).setFlipX(flip).setAlpha(pulse).setPosition(px, py);
  }

  private light(x: number, y: number, size: number, col: number, alpha: number) {
    this.lights.next().setTexture(TEX.light).setOrigin(0.5).setPosition(x, y).setDisplaySize(size, size).setTint(col).setAlpha(alpha);
  }

  private drawEnemies(s: GameState, t: number) {
    const ov = this.g.enemyOverlay, sh = this.g.shadows, pulse = 0.85 + Math.sin(t * 6) * 0.15;
    // Painter's order by height on screen, so a crowd overlaps naturally
    this.order.length = 0;
    for (const e of s.enemies) this.order.push(e);
    this.order.sort((a, b) => a.y - b.y);
    for (const e of this.order) {
      if (e.boss && e.def) { this.drawBoss(s, e, t, pulse); continue; }
      const fig = ENEMY_FIG[e.type], key = TEX.enemy(e.type), fl = e.flash > 0, a = this.act(e, t);
      let f = Math.floor(e.t * fig.clips.walk.fps) % fig.clips.walk.n, y = e.y;
      const fire = fig.clips.fire;
      if (fire) { const k = Math.floor((t - a.shot) * fire.fps); if (k >= 0 && k < fire.n) f = fire.from + k; }
      if (e.type === 'missile') f = dirFrame(e.ang, MISSILE_DIRS) * 2 + (Math.floor(e.t * 16) % 2);
      if (e.type === 'alien') y += Math.sin(e.t * 4) * 1.5;
      if (e.type === 'jet') y += Math.sin(e.t * 5);
      const flip = e.type === 'jet' ? e.dir < 0 : FACES.has(e.type) && s.P.x < e.x;
      if (FLYING.has(e.type)) sh.fillStyle(0x000000, 0.3).fillEllipse(e.x, e.y + (e.type === 'missile' ? 9 : 17), e.type === 'missile' ? 7 : 18, e.type === 'missile' ? 2 : 4);
      else sh.fillStyle(0x000000, 0.45).fillEllipse(e.x, e.y + FEET[e.type], e.type === 'tank' ? 22 : 11, e.type === 'tank' ? 5 : 3.5);
      if (e.type === 'alien') this.light(e.x, e.y + 14, 30, 0x5dffa8, 0.28 + Math.sin(e.t * 9) * 0.08);
      if (e.type === 'missile') this.light(e.x - Math.cos(e.ang) * 6, e.y - Math.sin(e.ang) * 6, 18, 0xff8a3c, 0.4 + rnd() * 0.15);
      if (e.type === 'jet') this.light(e.x - e.dir * 12, e.y, 20, 0xff8a3c, 0.4 + rnd() * 0.15);
      this.sprite(key, fig.w, fig.h, e.x, y, f, fl, flip, pulse);
      if (e.type === 'tank') {
        const since = t - a.shot, clip = since < 0.12 ? TURRET.clips.fire : TURRET.clips.aim;
        this.sprite(TEX.turret, TURRET.w, TURRET.h, e.x, e.y, clip.from + dirFrame(e.ang, TURRET_DIRS), fl, false, pulse);
      }
      if (fire && t - a.shot < 0.08) this.light(e.x + (flip ? -8 : 8), e.y, 22, e.type === 'mason' ? 0xff4a6a : 0xffb23e, 0.6);
      if (e.hp < e.max && e.max >= 60) {
        const w = 12, bx = Math.round(e.x - w / 2), by = Math.round(e.y - fig.h / 2 - 1);
        ov.fillStyle(0x000000).fillRect(bx - 1, by - 1, w + 2, 4);
        ov.fillStyle(0x4a1410).fillRect(bx, by, w, 2);
        ov.fillStyle(0xff5a3c).fillRect(bx, by, Math.max(0, (w * e.hp) / e.max) | 0, 2);
      }
    }
  }

  private drawBoss(s: GameState, e: Enemy, t: number, pulse: number) {
    const def = e.def!, fig = BOSS_FIG[def.id], a = this.act(e, t), fl = e.flash > 0, big = def.id === 2, flip = s.P.x < e.x;
    const { idle, attack, special } = fig.clips, laser = def.id === 1 && s.hazards.some(h => h.type === 'laser');
    let f = idle.from + (Math.floor(e.t * idle.fps) % idle.n);
    const ka = Math.floor((t - a.shot) * attack.fps), ks = Math.floor((t - a.special) * special.fps);
    if (e.charging > 0 || laser) f = special.from + (Math.floor(e.t * special.fps) % special.n);
    else if (def.id >= 2 && ks >= 0 && ks < special.n) f = special.from + ks;
    // Spirals fire nonstop: loop the pose. Volleys play it once
    else if (def.id % 2 && t - a.shot < 0.2) f = attack.from + (Math.floor(e.t * attack.fps) % attack.n);
    else if (ka >= 0 && ka < attack.n) f = attack.from + ka;
    const bob = big ? 0 : Math.sin(e.t * 3) * 1.5, y = e.y + bob;
    this.g.shadows.fillStyle(0x000000, 0.45).fillEllipse(e.x, e.y + (big ? 27 : 23), big ? 40 : 24 - bob, big ? 8 : 5);
    this.light(e.x, y, def.r * 7 + Math.sin(e.t * 5) * 5, def.glow, 0.55);
    // Speed echoes while charging
    if (e.charging > 0) for (let i = 1; i < 4; i++) {
      const gx = Math.round(e.x - Math.cos(e.ca) * i * 11) - fig.w / 2, gy = Math.round(y - Math.sin(e.ca) * i * 11) - fig.h / 2;
      this.enemyGlows.next().setTexture(TEX.boss(def.id), flashOf(f)).setOrigin(0).setTint(def.col).setFlipX(flip).setAlpha(0.35 - i * 0.09).setPosition(gx, gy);
    }
    this.sprite(TEX.boss(def.id), fig.w, fig.h, e.x, y, f, false, flip, pulse);
    // The beam refreshes the hit flash every tick: a full white silhouette would hide the hero, so lighten it instead
    if (fl) this.enemyGlows.next().setTexture(TEX.boss(def.id), flashOf(f)).setOrigin(0).setTint(0xffffff).setFlipX(flip).setAlpha(0.3 + 0.15 * Math.sin(t * 50)).setPosition(Math.round(e.x) - fig.w / 2, Math.round(y) - fig.h / 2);
    if (def.id === 0) {
      // Égide's shield always faces Omega
      const q = Math.atan2(s.P.y - e.y, s.P.x - e.x), r = e.charging > 0 ? 17 : 14;
      this.sprite(TEX.shield, SHIELD.w, SHIELD.h, e.x + Math.cos(q) * r, y + Math.sin(q) * r * 0.8 + 1, 0, false, false, pulse);
    }
  }

  /** Fallen enemies: a white silhouette that bursts, or thin slices rising when erased from existence. */
  private drawCorpses(s: GameState, t: number) {
    for (const c of s.fx.corpses) {
      const boss = c.type === 'boss', fig = boss ? BOSS_FIG[c.id] : ENEMY_FIG[c.type], key = boss ? TEX.boss(c.id) : TEX.enemy(c.type), k = c.t / c.dur;
      const f = c.type === 'missile' ? dirFrame(c.ang, MISSILE_DIRS) * 2 : 0, flip = s.P.x < c.x && c.type !== 'jet', x = Math.round(c.x) - fig.w / 2, y = Math.round(c.y) - fig.h / 2;
      if (boss) {
        // The hero shudders and burns out in place
        const j = Math.round((rnd() - 0.5) * 4), white = ((t * 24) | 0) % 2 === 0 || k > 0.8;
        this.enemies.next().setTexture(key, white ? flashOf(f) : f).setOrigin(0).setScale(1).setAlpha(k > 0.8 ? (1 - k) * 5 : 1).setFlipX(flip).setCrop().setPosition(x + j, y + k * 6);
        this.light(c.x, c.y, 60 + k * 120, 0xfff0c0, 0.3 + k * 0.6);
      } else if (c.erased) {
        for (let i = 0; i < 6; i++) {
          const h = fig.h / 6, q = clamp(k * 1.7 - (i / 6) * 0.7, 0, 1);
          if (q >= 1) continue;
          this.enemyGlows.next().setTexture(key, flashOf(f)).setOrigin(0).setTint(0xcfeaff).setFlipX(flip).setAlpha((1 - q) * 0.9).setCrop(0, i * h, fig.w, h)
            .setPosition(x + Math.round(Math.sin(i * 2.4 + c.x) * q * 9), y - Math.round(q * q * 22));
        }
      } else {
        this.enemies.next().setTexture(key, flashOf(f)).setOrigin(0.5).setCrop().setFlipX(flip).setAlpha(1 - k).setScale(1 + k * 0.5, 1 - k * 0.6).setPosition(Math.round(c.x), Math.round(c.y + k * 3));
      }
    }
  }

  private drawBlasts(s: GameState) {
    this.blasts.begin();
    for (const b of s.fx.blasts) {
      if (b.t < 0) continue;
      const k = b.t / BLAST_DUR;
      this.blasts.next().setTexture(TEX.blast, Math.min(BLAST_N - 1, Math.floor(k * BLAST_N))).setPosition(Math.round(b.x), Math.round(b.y)).setScale(b.r / 18).setAlpha(k > 0.75 ? 0.75 : 1);
      if (k < 0.6) this.light(b.x, b.y, b.r * 6, 0xff9a4a, 0.75 * (1 - k / 0.6));
    }
    this.blasts.end();
  }

  /** Dust drifting up through Omega's light. View-only state; it stops with time. */
  private drawMotes(s: GameState, t: number) {
    const g = this.g.partsAdd, still = s.freeze > 0;
    for (const m of this.motes) {
      if (!still) {
        m.x += m.vx / 60; m.y += m.vy / 60;
        if (m.y < -2) { m.y = H + 2; m.x = rnd() * W; }
        if (m.x < -2) m.x = W + 2; else if (m.x > W + 2) m.x = -2;
      }
      const d = Math.hypot(m.x - s.P.x, m.y - s.P.y), lit = Math.max(0, 1 - d / 160);
      g.fillStyle(m.ph > 3 ? 0xffc890 : 0xd8c8ff, (0.1 + lit * 0.35) * (0.6 + Math.sin(t * 2 + m.ph) * 0.4)).fillRect(Math.round(m.x), Math.round(m.y), 1, 1);
    }
  }

  private drawProjectiles(s: GameState, t: number, v: ViewFlags) {
    const gp = this.ghosts;
    gp.begin();
    for (const gh of s.fx.ghosts) {
      const k = gh.life / 0.45;
      gp.next().setTexture(TEX.player, flashOf(OMEGA.clips.tp.from)).setOrigin(0.5).setTint(OMEGA_MID).setPosition(Math.round(gh.x), Math.round(gh.y)).setAlpha(k * 0.7).setScale(k, 2 - k);
    }
    gp.end();

    this.shots.begin();
    for (const sh of s.shots) this.shots.next().setTexture(TEX.shot, dirFrame(Math.atan2(sh.vy, sh.vx), SHOT_DIRS)).setPosition(Math.round(sh.x), Math.round(sh.y));
    this.shots.end();

    this.bullets.begin();
    this.bulletGlows.begin();
    for (const b of s.bullets) {
      // Newborn bullets pop from the muzzle; a soft halo in the faction color carries them through the dark
      const pop = b.t < 0.12 ? (0.12 - b.t) / 0.12 : 0, size = (b.r + 2) * 4.2 * (1 + pop);
      this.bulletGlows.next().setTexture(TEX.light).setPosition(b.x, b.y).setDisplaySize(size, size).setTint(b.col).setAlpha(0.42 + pop * 0.5);
      this.bullets.next().setTexture(bulletTexture(this.scene, b.col, b.r), bulletFrame(b.col, b.vx, b.vy, b.t)).setPosition(Math.round(b.x), Math.round(b.y)).setScale(1 + pop * 0.6);
    }
    this.bullets.end();
    this.bulletGlows.end();

    const P = s.P;
    if (v.running && !s.over && P.beaming) {
      const g = this.g.beam, bw = s.up.beamW, ca = Math.cos(P.aim), sa = Math.sin(P.aim);
      const x1 = P.x + ca * 13, y1 = P.y - 4 + sa * 13, x2 = P.x + ca * BEAM_LEN, y2 = P.y + sa * BEAM_LEN, wob = Math.sin(t * 40) * 1.5;
      g.lineStyle((16 + wob) * bw, 0x1f4fd0, 0.28).lineBetween(x1, y1, x2, y2);
      g.lineStyle((9 + wob) * bw, OMEGA_LO, 0.5).lineBetween(x1, y1, x2, y2);
      g.lineStyle(5 * bw, OMEGA_MID, 0.8).lineBetween(x1, y1, x2, y2);
      g.lineStyle(2.4 * bw, 0xffffff, 1).lineBetween(x1, y1, x2, y2);
      // Two strands of light winding around the core, and pulses racing along it
      for (const q of [0, Math.PI]) {
        g.lineStyle(1, OMEGA_HI, 0.75).beginPath().moveTo(x1, y1);
        for (let d = 6; d < BEAM_LEN - 20; d += 7) { const o = Math.sin(d * 0.11 - t * 26 + q) * 7 * bw * Math.min(1, d / 40); g.lineTo(x1 + ca * d - sa * o, y1 + sa * d + ca * o); }
        g.strokePath();
      }
      for (let i = 0; i < 6; i++) { const d = ((t * 520 + i * 80) % BEAM_LEN); g.fillStyle(0xffffff, 0.7).fillCircle(x1 + ca * d, y1 + sa * d, 2.6 * bw); }
      this.light(x1, y1, 46 + wob * 6, OMEGA_MID, 0.9);
      for (let d = 60; d < BEAM_LEN; d += 60) this.light(x1 + ca * d, y1 + sa * d, 64 * bw, OMEGA_LO, 0.28);
    }
  }

  private drawParticles(s: GameState) {
    const ga = this.g.partsAdd, gn = this.g.parts;
    for (const p of s.fx.parts) {
      if (p.add) ga.fillStyle(p.col, Math.min(1, (p.life / p.max) * 1.5)).fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
      else gn.fillStyle(p.col, p.life / p.max).fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
    }
  }

  private drawStrikes(s: GameState) {
    const g = this.g.strikes, ga = this.g.strikesAdd;
    for (const st of s.strikes) {
      const k = 1 - st.t / STRIKE_WARN;
      g.lineStyle(1, 0x9be8ff, 0.3 + k * 0.5).strokeCircle(st.x, st.y, 22 * (1 - k * 0.5));
      const sy = st.y - 140 * (1 - k), sx = st.x - 60 * (1 - k);
      ga.lineStyle(2, 0xfff6d6, 0.7).lineBetween(sx - 24, sy - 56, sx, sy);
      ga.fillStyle(0xffffff, 1).fillCircle(sx, sy, 3);
    }
  }

  /** Picks Omega's frame: one-shot actions first, then beam, flight direction and breathing. */
  private heroFrame(s: GameState, t: number, v: ViewFlags, flip: boolean): number {
    const P = s.P, h = this.hero_, c = OMEGA.clips;
    if (P.dead) return c.death.from + clamp(Math.floor((1 - (s.overT - LAST_LIGHT) / (1.5 - LAST_LIGHT)) * c.death.n), 0, c.death.n - 1);
    const go = (clip: string) => { h.clip = clip; h.since = t; };
    if (P.erCd > h.erCd + 0.1) go('erase');
    else if (P.tpCd > h.tpCd + 0.1) go('tp');
    else if (s.lvl > h.lvl || s.freeze > h.freeze + 0.1) go('ascend');
    h.erCd = P.erCd; h.tpCd = P.tpCd; h.lvl = s.lvl; h.freeze = s.freeze;
    if (h.clip) {
      const clip = c[h.clip], i = Math.floor((t - h.since) * clip.fps);
      if (i >= 0 && i < clip.n) return clip.from + i;
      h.clip = '';
    }
    const loop = (n: string) => c[n].from + (Math.floor(t * c[n].fps) % c[n].n);
    if (P.hurt > 0) return loop('hurt');
    if (!v.running) return loop('idle');
    if (P.beaming) {
      const el = Math.atan2(Math.sin(P.aim), Math.abs(Math.cos(P.aim))), n = c.cast.n / CAST_DIRS;
      return c.cast.from + Math.round((el / Math.PI + 0.5) * (CAST_DIRS - 1)) * n + (Math.floor(t * c.cast.fps) % n);
    }
    if (Math.hypot(P.mx, P.my) > 0.2) {
      if (Math.abs(P.my) > Math.abs(P.mx) * 1.5) return loop(P.my < 0 ? 'up' : 'down');
      return loop(P.mx > 0 !== flip ? 'move' : 'back');
    }
    return loop('idle');
  }

  private drawHero(s: GameState, t: number, dt: number, v: ViewFlags) {
    const P = s.P, w = OMEGA.w, h = OMEGA.h, idle = OMEGA.clips.idle;
    this.cloneGlows.begin();
    this.clones.begin();
    if (v.running && !P.dead) {
      for (let i = 0; i < s.up.clones; i++) {
        const [cx, cy] = clonePos(s, i);
        this.g.shadows.fillStyle(0x000000, 0.25).fillEllipse(cx, cy + 13, 9, 2.5);
        this.cloneGlows.next().setTexture(TEX.glow).setPosition(cx, cy).setDisplaySize(32, 32).setAlpha(0.6);
        const cf = (Math.floor(t * idle.fps) + (i + 1) * 4) % idle.n;
        this.clones.next().setTexture(TEX.player, cf).setOrigin(0).setTint(0xb8a8ff).setFlipX(cx > P.x).setPosition(Math.round(cx) - w / 2, Math.round(cy) - h / 2).setAlpha(0.62 + Math.sin(t * 9 + i) * 0.1);
      }
    }
    this.cloneGlows.end();
    this.clones.end();

    const visible = !P.dead || s.overT > LAST_LIGHT, flip = Math.cos(P.aim) < 0, f = this.heroFrame(s, t, v, flip);
    // Inverted, an additive halo would show its square: drop it for those few frames
    this.playerGlow.setVisible(visible && s.invert <= 0);
    this.player.setVisible(visible);
    this.playerHalo.setVisible(visible);
    const still = this.hero_.clip === '' && !P.beaming && Math.hypot(P.mx, P.my) < 0.2;
    const bob = Math.sin(t * 2.4) * (still ? 1.5 : 0.6), py = P.y - 2 + bob, px = Math.round(P.x) - w / 2, pyy = Math.round(py) - h / 2;

    // Afterimages while he flies
    this.trails.begin();
    this.trailT -= dt;
    if (visible && v.running && !still && this.trailT <= 0) { this.trailT = 0.045; this.trail.push({ x: px, y: pyy, f, flip, life: 0.24 }); }
    for (const q of this.trail) {
      q.life -= dt;
      if (q.life > 0) this.trails.next().setTexture(TEX.player, flashOf(q.f)).setOrigin(0).setFlipX(q.flip).setTint(OMEGA_LO).setAlpha(q.life * 1.3).setPosition(q.x, q.y);
    }
    while (this.trail.length && this.trail[0].life <= 0) this.trail.shift();
    this.trails.end();
    if (!visible) return;

    const dying = P.dead ? 1 - (s.overT - LAST_LIGHT) / (1.5 - LAST_LIGHT) : 0, gs = 74 + Math.sin(t * 4) * 5 + dying * 110;
    // Omega hovers: the shadow shrinks as he rises
    this.g.shadows.fillStyle(0x000000, 0.4).fillEllipse(P.x, P.y + 14, 12 + bob * 1.4, 3.5);
    this.playerGlow.setPosition(P.x, py).setDisplaySize(gs, gs).setAlpha(0.8 + dying * 0.2);
    const g = this.g.playerFx, front = this.g.orbit;
    // Aura: a broken ring that turns
    for (let i = 0; i < 6; i++) { const a = t * 0.9 + (i * TAU) / 6; g.lineStyle(1, OMEGA_MID, 0.3 + Math.sin(t * 6) * 0.08).beginPath().arc(P.x, P.y, s.up.auraR + Math.sin(t * 3), a, a + 0.72).strokePath(); }
    if (s.up.phase > 0 && s.phaseCd <= 0) {
      g.fillStyle(0x9be8ff, 0.1).fillCircle(P.x, py, 14);
      g.lineStyle(1, 0x9be8ff, 0.5 + Math.sin(t * 9) * 0.2).strokeCircle(P.x, py, 14);
      g.lineStyle(1, 0xffffff, 0.6).beginPath().arc(P.x, py, 12, t * 2, t * 2 + 0.9).strokePath();
    }
    // Two electrons on crossed orbits: comet tails, hidden behind the body on the far side
    for (let o = 0; o < 2; o++) for (let i = 0; i < 9; i++) {
      const a = t * 5.2 + o * 2.6 - i * 0.13, tilt = o ? 0.5 : -0.5, u = Math.cos(a) * 14, q = Math.sin(a) * 4.5;
      const x = Math.round(P.x + u * Math.cos(tilt) - q * Math.sin(tilt)), y = Math.round(py + u * Math.sin(tilt) + q * Math.cos(tilt));
      (Math.sin(a) > 0 ? front : g).fillStyle(i ? OMEGA_MID : 0xffffff, 1 - i / 9).fillRect(x, y, i ? 1 : 2, i ? 1 : 2);
    }
    const blink = P.inv > 0 && ((t * 20) | 0) % 2 ? 0.45 : 1, white = P.dead && ((t * 22) | 0) % 2 === 0;
    this.player.setTexture(TEX.player, white ? flashOf(f) : f).setFlipX(flip).setPosition(px, pyy).setAlpha(blink).setTint(P.hurt > 0 ? 0xff7a8a : 0xffffff);
    this.playerHalo.setTexture(TEX.player, glowOf(f)).setFlipX(flip).setPosition(px, pyy).setAlpha(blink * (0.85 + Math.sin(t * 5) * 0.15));
    if (P.dead) return;
    const ui = this.g.ui;
    // Focus: holding the beam slows him down, so show exactly what can be hit
    if (P.beaming || s.bullets.some(b => Math.abs(b.x - P.x) < 26 && Math.abs(b.y - P.y) < 26)) {
      const x = Math.round(P.x), y = Math.round(P.y);
      ui.fillStyle(0x061430, 1).fillRect(x - 2, y - 1, 5, 3).fillRect(x - 1, y - 2, 3, 5);
      ui.fillStyle(0xffffff, 1).fillRect(x - 1, y - 1, 3, 3).fillStyle(0xff3b5c, 1).fillRect(x, y, 1, 1);
    }
    // Life bar under the feet, Vampire Survivors style: only once he has been hurt
    if (P.hp < P.max * 0.995) {
      const bx = Math.round(P.x - 8), by = Math.round(P.y + 17), fill = Math.round(16 * clamp(P.hp / P.max, 0, 1));
      ui.fillStyle(0x0c0a12, 0.85).fillRect(bx - 1, by - 1, 18, 4)
        .fillStyle(0x4a1020, 1).fillRect(bx, by, 16, 2)
        .fillStyle(0xff3b5c, 1).fillRect(bx, by, fill, 2);
    }
  }

  private drawRingsAndTexts(s: GameState) {
    const g = this.g.rings;
    for (const r of s.fx.rings) {
      const k = r.t / r.dur, rad = r.max * Math.pow(k, 0.6);
      if (!r.small) {
        g.fillStyle(0xffffff, 0.25 * (1 - k)).fillCircle(r.x, r.y, Math.min(rad, r.inner));
        // Rays tearing outward from the erase
        for (let i = 0; i < 20; i++) { const a = i * 2.4, q = rad * (0.55 + ((i * 7) % 5) * 0.08); g.lineStyle(1, OMEGA_HI, 0.8 * (1 - k)).lineBetween(r.x + Math.cos(a) * q, r.y + Math.sin(a) * q, r.x + Math.cos(a) * rad, r.y + Math.sin(a) * rad); }
      }
      g.lineStyle(r.small ? 2 : 4, 0xbfe6ff, 1 - k).strokeCircle(r.x, r.y, rad);
      g.lineStyle(1, OMEGA_LO, 0.7 * (1 - k)).strokeCircle(r.x, r.y, rad * 0.86);
    }
    this.texts.begin();
    for (const tx of s.fx.texts) {
      const o = this.texts.next();
      if (o.text !== tx.txt) o.setText(tx.txt);
      o.setColor('#' + tx.col.toString(16).padStart(6, '0')).setPosition(Math.round(tx.x), Math.round(tx.y) + 2).setAlpha(Math.min(1, tx.life * 2));
    }
    this.texts.end();
  }

  private drawCanvasUi(s: GameState, v: ViewFlags) {
    const g = this.g.ui;
    if (v.joy) {
      const j = v.joy;
      g.lineStyle(1, 0xffd25e, 0.35).strokeCircle(j.ox, j.oy, 28);
      g.fillStyle(0xffd25e, 0.4).fillCircle(j.ox + clamp(j.x - j.ox, -28, 28), j.oy + clamp(j.y - j.oy, -28, 28), 9);
    }
    if (!v.touch && v.running && !s.over) {
      const mx = Math.round(v.mouseX), my = Math.round(v.mouseY);
      // Bracket reticle: dark backing so it reads over bullets, ember when the beam is on
      for (const [c, o] of [[0x0a0610, 1], [s.P.beaming ? 0x86c8ff : 0xffd25e, 0]] as const) {
        g.fillStyle(c, o ? 0.7 : 1);
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) g.fillRect(mx + sx * 5 - (sx > 0 ? 2 : 0) + o, my + sy * 5 + o, 3, 1).fillRect(mx + sx * 5 + o, my + sy * 5 - (sy > 0 ? 2 : 0) + o, 1, 3);
        g.fillRect(mx + o, my + o, 1, 1);
      }
    }
  }
}
