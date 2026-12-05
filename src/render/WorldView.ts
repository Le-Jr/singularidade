// Draws a GameState with Phaser objects. Read-only: never mutates the sim.
//
// Two cameras: `world` (enemies, bullets, effects) gets the time-stop desaturation filter,
// `hero` (Omega, clones, rings, texts, UI-in-canvas) keeps its color. Both get the erase invert.
import Phaser from 'phaser';
import { BEAM_LEN, clonePos, STRIKE_WARN } from '../sim/powers.ts';
import type { GameState } from '../sim/types.ts';
import { clamp, H, TAU, W } from '../sim/util.ts';
import { MISSILE_ORIGIN, PLAYER_CAST, PLAYER_IDLE } from './art.ts';
import { bulletTexture, GLOW_PAD, TEX } from './textures.ts';

const ADD = Phaser.BlendModes.ADD;
const rnd = Math.random;

/** Draw order inside each layer. */
const D = {
  ground: 0, decals: 0.3, dark: 0.6, hazards: 1, hazardsAdd: 2, bossGlow: 3, shadows: 3.5, enemies: 4, enemyGlow: 4.5, enemyOverlay: 5, ghosts: 6,
  shots: 7, bullets: 8, beam: 9, partsAdd: 10, parts: 11, strikes: 12, strikesAdd: 13, freeze: 14,
  cloneGlow: 0, clones: 1, playerGlow: 2, playerFx: 3, player: 4, playerHalo: 4.5, rings: 5, texts: 6, ui: 7, vignette: 8, hurt: 9,
};

/** Omega's idle breathing cycle and casting loop (frames/s). */
const IDLE_FPS = 8, CAST_FPS = 12;
/** Omega's energy: icy blue-white, matching his body light. */
const OMEGA_HI = 0xe6f6ff, OMEGA_MID = 0x86c8ff, OMEGA_LO = 0x3d8cf0;

/** Animation rate (frames/s) of the two-frame enemy sprites, and which ones turn to face Omega. */
const ANIM: Record<string, number> = { soldier: 7, agent: 7, mason: 4, tank: 10, jet: 14, alien: 3, missile: 16 };
const FACES = new Set(['soldier', 'agent', 'mason']);
/** Flying enemies cast a smaller shadow further below them. */
const FLYING = new Set(['jet', 'alien', 'missile']);

interface Mote { x: number; y: number; vx: number; vy: number; ph: number }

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

  private g: Record<'decals' | 'shadows' | 'hazards' | 'hazardsAdd' | 'bossGlow' | 'enemyOverlay' | 'beam' | 'partsAdd' | 'parts' | 'strikes' | 'strikesAdd' | 'playerFx' | 'rings' | 'ui', Phaser.GameObjects.Graphics>;
  private enemies: Pool<Phaser.GameObjects.Image>;
  private enemyGlows: Pool<Phaser.GameObjects.Image>;
  private dark: Phaser.GameObjects.Image;
  private motes: Mote[] = [];
  private ghosts: Pool<Phaser.GameObjects.Image>;
  private shots: Pool<Phaser.GameObjects.Image>;
  private bullets: Pool<Phaser.GameObjects.Image>;
  private cloneGlows: Pool<Phaser.GameObjects.Image>;
  private clones: Pool<Phaser.GameObjects.Image>;
  private texts: Pool<Phaser.GameObjects.Text>;
  private freezeTint: Phaser.GameObjects.Rectangle;
  private playerGlow: Phaser.GameObjects.Image;
  private player: Phaser.GameObjects.Image;
  private playerHalo: Phaser.GameObjects.Image;
  private hurtTint: Phaser.GameObjects.Rectangle;
  private shotTex: string;
  private scene: Phaser.Scene;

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
    this.dark = inWorld(scene.add.image(0, 0, TEX.dark), D.dark);
    this.g = {
      decals: gfx('w', D.decals), shadows: gfx('w', D.shadows),
      hazards: gfx('w', D.hazards), hazardsAdd: gfx('w', D.hazardsAdd, true), bossGlow: gfx('w', D.bossGlow, true),
      enemyOverlay: gfx('w', D.enemyOverlay), beam: gfx('w', D.beam, true), partsAdd: gfx('w', D.partsAdd, true),
      parts: gfx('w', D.parts), strikes: gfx('w', D.strikes), strikesAdd: gfx('w', D.strikesAdd, true),
      playerFx: gfx('h', D.playerFx, true), rings: gfx('h', D.rings, true), ui: gfx('h', D.ui),
    };
    this.enemies = imgPool('w', D.enemies);
    this.enemyGlows = imgPool('w', D.enemyGlow, true);
    for (let i = 0; i < 36; i++) this.motes.push({ x: rnd() * W, y: rnd() * H, vx: (rnd() - 0.5) * 4, vy: -1 - rnd() * 3, ph: rnd() * TAU });
    this.ghosts = imgPool('w', D.ghosts);
    this.shots = imgPool('w', D.shots, true);
    this.bullets = imgPool('w', D.bullets, true);
    this.cloneGlows = imgPool('h', D.cloneGlow, true);
    this.clones = imgPool('h', D.clones);
    this.texts = new Pool(() => inHero(
      scene.add.text(0, 0, '', { fontFamily: 'Silkscreen, monospace', fontSize: '8px' }).setOrigin(0.5, 1).setShadow(1, 1, '#000', 0, false, true),
      D.texts,
    ));
    this.freezeTint = inWorld(scene.add.rectangle(0, 0, W, H, 0x5a8cff, 0.1).setOrigin(0).setScrollFactor(0), D.freeze);
    this.playerGlow = inHero(scene.add.image(0, 0, TEX.glow).setBlendMode(ADD), D.playerGlow);
    this.player = inHero(scene.add.image(0, 0, TEX.player).setOrigin(0), D.player);
    this.playerHalo = inHero(scene.add.image(0, 0, TEX.glow2(TEX.player)).setOrigin(0).setBlendMode(ADD), D.playerHalo);
    inHero(scene.add.image(0, 0, TEX.vignette).setOrigin(0).setScrollFactor(0), D.vignette);
    this.hurtTint = inHero(scene.add.rectangle(0, 0, W, H, 0xff2828, 0.12).setOrigin(0).setScrollFactor(0), D.hurt);
    this.shotTex = bulletTexture(scene, OMEGA_MID, 1);
  }

  draw(s: GameState, t: number, v: ViewFlags) {
    for (const k in this.g) this.g[k as keyof typeof this.g].clear();
    // Screen shake: integer camera jitter
    const sh = s.shake, ox = Math.round((rnd() - 0.5) * sh), oy = Math.round((rnd() - 0.5) * sh);
    this.worldCam.setScroll(-ox, -oy);
    this.heroCam.setScroll(-ox, -oy);

    this.dark.setPosition(Math.round(s.P.x), Math.round(s.P.y));
    this.drawDecals(s);
    this.drawHazards(s, t);
    this.drawEnemies(s, t);
    this.drawProjectiles(s, t, v);
    this.drawParticles(s);
    this.drawMotes(s, t);
    this.drawStrikes(s);
    this.freezeTint.setVisible(s.freeze > 0);
    this.drawHero(s, t, v);
    this.drawRingsAndTexts(s);
    this.drawCanvasUi(s, v);
    this.hurtTint.setVisible(s.P.hurt > 0 && !s.P.dead);
    this.applyFilters(s);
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

  private drawEnemies(s: GameState, t: number) {
    const pool = this.enemies, glows = this.enemyGlows, ov = this.g.enemyOverlay, glow = this.g.bossGlow, sh = this.g.shadows;
    const pulse = 0.8 + Math.sin(t * 6) * 0.2;
    pool.begin();
    glows.begin();
    for (const e of s.enemies) {
      const fl = e.flash > 0, img = pool.next();
      img.setAlpha(1).setRotation(0).setScale(1).setFlipX(false);
      const frame = ((e.t * (ANIM[e.type] ?? 0)) | 0) % 2, base = e.boss && e.def ? TEX.boss(e.def.id) : TEX.enemy(e.type);
      const key = frame ? TEX.alt(base) : base, gkey = TEX.glow2(key), hasGlow = !fl && this.scene.textures.exists(gkey);
      if (e.type === 'missile') {
        sh.fillStyle(0x000000, 0.25).fillEllipse(e.x, e.y + 8, 6, 2);
        img.setTexture(key).setOrigin(MISSILE_ORIGIN.x, MISSILE_ORIGIN.y).setPosition(e.x, e.y).setRotation(e.ang);
        if (hasGlow) {
          const fr = this.scene.textures.getFrame(key), gw = fr.width + GLOW_PAD * 2, gh = fr.height + GLOW_PAD * 2;
          glows.next().setTexture(gkey).setOrigin((MISSILE_ORIGIN.x * fr.width + GLOW_PAD) / gw, (MISSILE_ORIGIN.y * fr.height + GLOW_PAD) / gh)
            .setPosition(e.x, e.y).setRotation(e.ang).setScale(1).setFlipX(false).setAlpha(pulse);
        }
        continue;
      }
      if (e.boss && e.def) {
        const def = e.def, bob = Math.sin(e.t * 3) * 1.5, sc = def.scale, half = (16 * sc) / 2;
        sh.fillStyle(0x000000, 0.4).fillEllipse(e.x, e.y + half + 2, 12 * sc - bob, 3 * sc);
        glow.fillStyle(def.glow, 0.35).fillCircle(e.x, e.y, def.r + 6 + Math.sin(e.t * 5) * 2);
        const x = Math.round(e.x - half), y = Math.round(e.y + bob - half);
        img.setTexture(fl ? TEX.flash(key) : key).setOrigin(0).setScale(sc).setPosition(x, y);
        if (hasGlow) glows.next().setTexture(gkey).setOrigin(0).setRotation(0).setFlipX(false).setScale(sc).setAlpha(pulse).setPosition(x - GLOW_PAD * sc, y - GLOW_PAD * sc);
        if (def.id === 0) {
          // Égide's shield always faces Omega
          const a = Math.atan2(s.P.y - e.y, s.P.x - e.x), sx = e.x + Math.cos(a) * 12, sy = e.y + bob + Math.sin(a) * 12 + 4;
          ov.fillStyle(fl ? 0xffffff : 0x6b4320).fillCircle(sx, sy, 8);
          ov.fillStyle(fl ? 0xffffff : 0xe0b85a).fillCircle(sx, sy, 6);
          ov.fillStyle(fl ? 0xffffff : 0x2f8a7e).fillCircle(sx, sy, 3.5);
          ov.fillStyle(0xfff6d6).fillRect(Math.round(sx) - 1, Math.round(sy) - 1, 2, 2);
        }
        if (def.id === 3) ov.fillStyle(0x6bf3ff, 0.6 + Math.sin(e.t * 8) * 0.3).fillRect(Math.round(e.x - 6), Math.round(e.y + bob - 10), 12, 2);
        continue;
      }
      const fr = this.scene.textures.getFrame(key);
      const yOff = e.type === 'alien' ? Math.sin(e.t * 4) : 0;
      const flip = e.type === 'jet' ? e.dir < 0 : FACES.has(e.type) && s.P.x < e.x;
      const x = Math.round(e.x - fr.width / 2), y = Math.round(e.y + yOff - fr.height / 2);
      if (FLYING.has(e.type)) sh.fillStyle(0x000000, 0.28).fillEllipse(e.x, e.y + fr.height / 2 + 6, fr.width * 0.6, 2.5);
      else sh.fillStyle(0x000000, 0.42).fillEllipse(e.x, e.y + fr.height / 2, fr.width * 0.85, 3);
      img.setTexture(fl ? TEX.flash(key) : key).setOrigin(0).setFlipX(flip).setPosition(x, y);
      if (hasGlow) glows.next().setTexture(gkey).setOrigin(0).setRotation(0).setScale(1).setFlipX(flip).setAlpha(pulse).setPosition(x - GLOW_PAD, y - GLOW_PAD);
      if (e.type === 'tank') {
        const tx = e.x + Math.cos(e.ang) * 11, ty = e.y + Math.sin(e.ang) * 11;
        ov.lineStyle(3, fl ? 0xffffff : 0x1f2418).lineBetween(e.x, e.y, tx, ty);
        ov.lineStyle(1, fl ? 0xffffff : 0x86925f).lineBetween(e.x, e.y, tx, ty);
        ov.fillStyle(fl ? 0xffffff : 0x4c5638).fillCircle(e.x, e.y, 3);
      }
      if (e.type === 'alien' && rnd() < 0.5) ov.fillStyle(0xb4ff6b, 0.18).fillRect(Math.round(e.x - 4), Math.round(e.y + 4), 8, 8);
      if (e.hp < e.max && e.max >= 60) {
        const w = 12, bx = Math.round(e.x - w / 2), by = Math.round(e.y - e.r - 6);
        ov.fillStyle(0x000000).fillRect(bx - 1, by - 1, w + 2, 4);
        ov.fillStyle(0x4a1410).fillRect(bx, by, w, 2);
        ov.fillStyle(0xff5a3c).fillRect(bx, by, Math.max(0, (w * e.hp) / e.max) | 0, 2);
      }
    }
    pool.end();
    glows.end();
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
      g.fillStyle(0xd8c8ff, (0.06 + lit * 0.3) * (0.6 + Math.sin(t * 2 + m.ph) * 0.4)).fillRect(Math.round(m.x), Math.round(m.y), 1, 1);
    }
  }

  private drawProjectiles(s: GameState, t: number, v: ViewFlags) {
    const gp = this.ghosts;
    gp.begin();
    for (const gh of s.fx.ghosts) {
      gp.next().setTexture(TEX.flash(TEX.player)).setOrigin(0).setPosition(Math.round(gh.x - 6), Math.round(gh.y - 8)).setAlpha((gh.life / 0.45) * 0.6);
    }
    gp.end();

    this.shots.begin();
    for (const sh of s.shots) this.shots.next().setTexture(this.shotTex).setPosition(sh.x, sh.y);
    this.shots.end();

    this.bullets.begin();
    for (const b of s.bullets) this.bullets.next().setTexture(bulletTexture(this.scene, b.col, b.r)).setPosition(b.x, b.y);
    this.bullets.end();

    const P = s.P;
    if (v.running && !s.over && P.beaming) {
      const g = this.g.beam, bw = s.up.beamW, ca = Math.cos(P.aim), sa = Math.sin(P.aim);
      const x1 = P.x + ca * 6, y1 = P.y + sa * 6, x2 = P.x + ca * BEAM_LEN, y2 = P.y + sa * BEAM_LEN, wob = Math.sin(t * 40) * 1.5;
      g.lineStyle((11 + wob) * bw, OMEGA_LO, 0.3).lineBetween(x1, y1, x2, y2);
      g.lineStyle(5 * bw, OMEGA_MID, 0.6).lineBetween(x1, y1, x2, y2);
      g.lineStyle(2, 0xf6fcff, 1).lineBetween(x1, y1, x2, y2);
      g.fillStyle(OMEGA_HI, 0.8).fillCircle(x1, y1, 4 + wob);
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

  private drawHero(s: GameState, t: number, v: ViewFlags) {
    const P = s.P;
    this.cloneGlows.begin();
    this.clones.begin();
    if (v.running && !P.dead) {
      for (let i = 0; i < s.up.clones; i++) {
        const [cx, cy] = clonePos(s, i);
        this.g.shadows.fillStyle(0x000000, 0.25).fillEllipse(cx, cy + 10, 8, 2);
        this.cloneGlows.next().setTexture(TEX.glow).setPosition(cx, cy).setDisplaySize(28, 28).setAlpha(0.5);
        const cf = (((t * IDLE_FPS) | 0) + (i + 1) * 4) % PLAYER_IDLE;
        this.clones.next().setTexture(TEX.frame(TEX.player, cf)).setOrigin(0).setFlipX(false).setPosition(Math.round(cx - 6), Math.round(cy - 8)).setAlpha(0.7);
      }
    }
    this.cloneGlows.end();
    this.clones.end();

    const visible = !P.dead;
    this.playerGlow.setVisible(visible);
    this.player.setVisible(visible);
    this.playerHalo.setVisible(visible);
    if (!visible) return;
    const bob = Math.sin(t * 2.4) * 1.5, py = P.y + bob, gs = 58 + Math.sin(t * 4) * 4;
    // Omega hovers: the shadow shrinks as he rises
    this.g.shadows.fillStyle(0x000000, 0.35).fillEllipse(P.x, P.y + 10, 10 + bob, 3);
    this.playerGlow.setPosition(P.x, py).setDisplaySize(gs, gs).setAlpha(0.9);
    const g = this.g.playerFx;
    g.lineStyle(1, OMEGA_MID, 0.2 + Math.sin(t * 6) * 0.08).strokeCircle(P.x, py, s.up.auraR + Math.sin(t * 3));
    if (s.up.phase > 0 && s.phaseCd <= 0) g.lineStyle(1, 0x9be8ff, 0.35 + Math.sin(t * 9) * 0.15).strokeCircle(P.x, py, 10);
    for (let i = 0; i < 4; i++) {
      const a = t * 2 + (i * TAU) / 4;
      g.fillStyle(i % 2 ? OMEGA_HI : OMEGA_MID, 1).fillRect(Math.round(P.x + Math.cos(a) * 14), Math.round(py + Math.sin(a) * 7), 1, 1);
    }
    // Breathing cycle while floating, reaching pose while the beam is held; he turns toward the aim
    const casting = v.running && !s.over && P.beaming;
    const n = casting ? PLAYER_IDLE + (((t * CAST_FPS) | 0) % PLAYER_CAST) : ((t * IDLE_FPS) | 0) % PLAYER_IDLE;
    const key = TEX.frame(TEX.player, n), blink = P.inv > 0 && ((t * 20) | 0) % 2 ? 0.45 : 1, flip = Math.cos(P.aim) < 0;
    const px = Math.round(P.x - 6), pyy = Math.round(py - 8);
    this.player.setTexture(P.hurt > 0 ? TEX.flash(key) : key).setFlipX(flip).setPosition(px, pyy).setAlpha(blink);
    this.playerHalo.setTexture(TEX.glow2(key)).setFlipX(flip).setPosition(px - GLOW_PAD, pyy - GLOW_PAD).setAlpha(blink * (0.75 + Math.sin(t * 5) * 0.25));
    // Life bar under the feet, Vampire Survivors style
    const bx = Math.round(P.x - 8), by = Math.round(P.y + 11), fill = Math.round(16 * clamp(P.hp / P.max, 0, 1));
    this.g.ui.fillStyle(0x0c0a12, 0.85).fillRect(bx - 1, by - 1, 18, 4)
      .fillStyle(0x4a1020, 1).fillRect(bx, by, 16, 2)
      .fillStyle(0xff3b5c, 1).fillRect(bx, by, fill, 2);
  }

  private drawRingsAndTexts(s: GameState) {
    const g = this.g.rings;
    for (const r of s.fx.rings) {
      const k = r.t / r.dur, rad = r.max * Math.pow(k, 0.6);
      if (!r.small) g.fillStyle(0xffffff, 0.25 * (1 - k)).fillCircle(r.x, r.y, Math.min(rad, r.inner));
      g.lineStyle(r.small ? 2 : 3, 0xbfe6ff, 1 - k).strokeCircle(r.x, r.y, rad);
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
      g.fillStyle(0xfff6d6, 0.85);
      g.fillRect(mx - 4, my, 3, 1).fillRect(mx + 2, my, 3, 1).fillRect(mx, my - 4, 1, 3).fillRect(mx, my + 2, 1, 3);
    }
  }
}
