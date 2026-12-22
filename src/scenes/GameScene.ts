// The only scene: owns the run flow (title → story cutscene on the first run → play → pause/evolution → game over → title)
// and wires sim, view, input, audio, HUD, title screen and cutscene.
import Phaser from 'phaser';
import { Synth } from '../audio/Synth.ts';
import { Controls } from '../input/Controls.ts';
import { buildTextures } from '../render/textures.ts';
import { WorldView } from '../render/WorldView.ts';
import { Sim, STEP } from '../sim/Sim.ts';
import type { SimEvent } from '../sim/types.ts';
import { Cutscene } from '../ui/Cutscene.ts';
import { Hud } from '../ui/Hud.ts';
import { lockLandscape, portraitTouch } from '../ui/orientation.ts';
import { loadBest, loadSettings, saveBest, saveSettings } from '../ui/storage.ts';
import { TitleScreen } from '../ui/TitleScreen.ts';

/** Max fixed steps per rendered frame, so a long hitch doesn't spiral. */
const MAX_STEPS = 4;

export class GameScene extends Phaser.Scene {
  private sim = new Sim();
  private view!: WorldView;
  private controls!: Controls;
  private hud = new Hud();
  private synth = new Synth();
  private running = false;
  private paused = false;
  private overShown = false;
  private acc = 0;
  /** Time dilation for dramatic beats: hit-stop (scale 0) and slow motion. Real seconds left. */
  private slow = { t: 0, k: 1 };
  private best = loadBest();
  private settings = loadSettings();
  private title!: TitleScreen;
  /** The story cutscene (public for playtests: `__singularidade.cut.seek(t)`). */
  cut!: Cutscene;

  constructor() { super('game'); }

  create() {
    buildTextures(this);
    this.view = new WorldView(this);
    this.controls = new Controls(this, {
      isRunning: () => this.running,
      isChoosing: () => this.sim.s.choosing,
      onPause: () => { if (this.running && !this.sim.s.over) this.togglePause(); },
      onMute: () => {
        this.synth.init();
        this.hud.showBanner(this.synth.toggleMute() ? 'Som desligado' : 'Som ligado', '', 0.9);
      },
      onChoose: i => this.choose(i),
      onBlur: () => this.autoPause(),
      onTouchMode: () => this.hud.setTouch(),
    });
    this.hud.setBest(this.best);
    this.synth.setSettings(this.settings.sfx, this.settings.music);
    this.hud.setSettings(this.settings.sfx, this.settings.music);
    this.title = new TitleScreen();
    this.cut = new Cutscene(k => this.synth.play(k));
    this.title.start();
    this.hud.showMenu();
    // Turning the phone upright hides the game behind the rotate screen, so stop the clock
    portraitTouch.addEventListener('change', e => { if (e.matches) this.autoPause(); });
    // Starting from a tap is the user gesture that fullscreen and the landscape lock need
    const on = (id: string, f: () => void) => document.getElementById(id)!.addEventListener('click', f);
    on('startBtn', () => { lockLandscape(); this.synth.init(); if (this.settings.storySeen) this.start(); else this.story(true); });
    on('storyBtn', () => { lockLandscape(); this.synth.init(); this.story(false); });
    on('againBtn', () => { lockLandscape(); this.start(); });
    on('resumeBtn', () => this.togglePause());
    on('quitBtn', () => this.toTitle());
    on('menuBtn', () => this.toTitle());
    on('ctlBtn', () => this.hud.showControls(true));
    on('ctlBack', () => this.hud.showControls(false));
    on('sfxBtn', () => this.setSettings(!this.settings.sfx, this.settings.music));
    on('musBtn', () => this.setSettings(this.settings.sfx, !this.settings.music));
    // UI ticks on hover/press of any button (cards, menu, touch powers)
    const stage = document.getElementById('stage')!;
    let hovered: Element | null = null;
    // The first gesture anywhere wakes the audio, so the title music starts before a run
    stage.addEventListener('pointerdown', () => this.synth.init());
    addEventListener('keydown', () => this.synth.init());
    stage.addEventListener('pointerover', e => {
      const b = (e.target as HTMLElement).closest?.('.upc, .btn, .mbtn') ?? null;
      if (b && b !== hovered) this.synth.play('ui');
      hovered = b;
    });
    stage.addEventListener('focusin', e => { if ((e.target as HTMLElement).matches?.('.upc, .mbtn')) this.synth.play('ui'); });
    stage.addEventListener('click', e => { if ((e.target as HTMLElement).closest?.('.btn, .mbtn')) this.synth.play('click'); });
    // Debug handle for the console and automated playtests: window.__singularidade.sim.s
    (window as unknown as Record<string, unknown>).__singularidade = this;
  }

  get state() { return this.sim.s; }

  /** Plays the origin story; afterwards either starts a run (first "Jogar") or returns to the title ("História"). */
  private story(thenPlay: boolean) {
    this.hud.hideOverlays();
    this.title.stop();
    this.cut.play(() => {
      this.settings.storySeen = true;
      saveSettings(this.settings);
      if (thenPlay) this.start(); else this.toTitle();
    });
  }

  private toTitle() {
    this.running = false;
    this.paused = false;
    this.overShown = false;
    this.sim = new Sim();
    this.controls.reset();
    this.hud.hideOverlays();
    this.hud.hideBoss();
    this.hud.showMenu();
    this.title.start();
  }

  private setSettings(sfx: boolean, music: boolean) {
    this.settings.sfx = sfx;
    this.settings.music = music;
    saveSettings(this.settings);
    this.synth.init();
    this.synth.setSettings(sfx, music);
    this.hud.setSettings(sfx, music);
  }

  start(seed?: number) {
    this.synth.init();
    this.sim = new Sim(seed);
    this.running = true;
    this.paused = false;
    this.overShown = false;
    this.acc = 0;
    this.controls.reset();
    this.title.stop();
    this.hud.hideOverlays();
    this.hud.hideBoss();
    this.hud.setThreat(this.sim.s.threat);
    this.slow = { t: 0, k: 1 };
    this.hud.resetRun();
    this.hud.showBanner('Ômega desperta', 'Sobreviva o máximo que puder', 2.2);
    this.synth.play('start');
  }

  /** Bends time for `sec` real seconds. The sim still advances in fixed steps, just fewer of them. */
  private bend(sec: number, k: number) {
    // A short hit-stop never cuts a longer slow motion
    if (this.slow.t < sec) this.slow = { t: sec, k };
  }

  private autoPause() {
    if (this.running && !this.sim.s.over && !this.paused && !this.sim.s.choosing) this.togglePause();
  }

  private togglePause() {
    this.paused = !this.paused;
    this.hud.setPaused(this.paused);
  }

  private choose(i: number) {
    if (this.sim.chooseUpgrade(i)) this.hud.closeUpgrade();
  }

  update(_time: number, deltaMs: number) {
    const s = this.sim.s, dt = Math.min(0.1, deltaMs / 1000);
    const active = this.running && !this.paused && !s.choosing;
    if (active) {
      this.slow.t -= dt;
      this.acc += dt * (this.slow.t > 0 ? this.slow.k : 1);
      let n = 0;
      while (this.acc >= STEP && n < MAX_STEPS && !s.choosing) {
        this.sim.step(STEP, this.controls.sample());
        this.acc -= STEP;
        n++;
      }
      if (n === MAX_STEPS) this.acc = 0;
      this.handle(this.sim.drain());
      this.hud.tick(dt);
      this.hud.sync(s, dt);
    } else this.acc = 0;

    this.synth.setBeam(active && !s.over && s.P.beaming);
    this.synth.setMood({
      playing: this.running && !this.paused && !s.over, over: this.running && s.P.dead,
      level: s.t < 20 ? 0 : s.t < 60 ? 1 : s.t < 135 ? 2 : 3, boss: !!s.boss, bossId: s.boss?.def?.id ?? 0,
      story: this.cut.playing ? this.cut.tension : -1,
      danger: s.P.dead ? 0 : Math.max(0, 1 - s.P.hp / (s.P.max * 0.3)), frozen: s.freeze > 0,
    });
    const c = this.controls;
    this.view.draw(s, this.time.now / 1000, { running: this.running, touch: c.touch, mouseX: c.mouse.x, mouseY: c.mouse.y, joy: c.joy });
  }

  private handle(events: SimEvent[]) {
    // The sim announces a new threat tier right before its banner; style that banner as a threat alert
    let threatNow = false;
    for (const e of events) {
      switch (e.type) {
        case 'sfx':
          this.synth.play(e.key, e.x);
          if (e.key === 'erase') { this.bend(0.07, 0); this.view.punch(1); }
          else if (e.key === 'hit') this.bend(0.035, 0);
          else if (e.key === 'tp') this.view.punch(0.5);
          else if (e.key === 'over') { this.bend(1.1, 0.4); this.view.punch(1); }
          break;
        case 'banner': this.hud.showBanner(e.title, e.sub, e.dur, threatNow ? 'threat' : ''); threatNow = false; break;
        case 'threat': this.hud.setThreat(e.name); threatNow = true; break;
        case 'boss-spawn': this.hud.showBoss(e.name, e.id); this.bend(1.5, 0.3); break;
        case 'boss-down': this.hud.hideBoss(); this.bend(1.1, 0.35); this.view.punch(1); break;
        case 'upgrade-offer':
          this.controls.releaseHolds();
          this.hud.openUpgrade(e.reason, e.cards, this.sim.s.lv, i => this.choose(i));
          break;
        case 'game-over': this.showOver(); break;
      }
    }
  }

  private showOver() {
    if (this.overShown) return;
    this.overShown = true;
    const s = this.sim.s, isBest = s.score > this.best;
    if (isBest) { this.best = s.score; saveBest(this.best); }
    this.hud.showOver(s, this.best, isBest);
  }
}
