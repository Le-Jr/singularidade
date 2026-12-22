// DOM HUD and overlays (menu, pause, evolution cards, game over) drawn over the canvas.
// Markup lives in index.html, styles in src/style.css. Text scales with the CSS variable --u.
import { THREATS } from '../sim/data/enemies.ts';
import { UPGRADES, type UpgradeId } from '../sim/data/upgrades.ts';
import { xpToNext } from '../sim/state.ts';
import type { GameState, UpgradeCard } from '../sim/types.ts';
import { H, W } from '../sim/util.ts';
import { BOSSES } from '../sim/data/bosses.ts';
import { icon, iconUrl } from './icons.ts';
import { sprite } from './pixels.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** Kill streak: seconds allowed between kills, and the count where it starts to show. */
const COMBO_WINDOW = 2.2, COMBO_MIN = 5;

export const fmtTime = (sec: number) => {
  const s = Math.floor(sec);
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
};
const fmtNum = (n: number) => n.toLocaleString('pt-BR');

/** Inventory slots, Vampire Survivors style: active powers on top (the 3 base ones are always owned), passives below. */
const INV_POWERS: { id: UpgradeId; name: string; base?: boolean }[] = [
  { id: 'beam', name: 'Raio Cósmico', base: true }, { id: 'erase', name: 'Apagar', base: true }, { id: 'tp', name: 'Teleporte', base: true },
  { id: 'time', name: 'Parar o Tempo' }, { id: 'clone', name: 'Clones Quânticos' }, { id: 'meteor', name: 'Chuva de Estrelas' },
  { id: 'phase', name: 'Escudo de Fase' },
];
const INV_PASSIVE: UpgradeId[] = ['bolts', 'aura', 'body', 'regen'];
const MAX = Object.fromEntries(UPGRADES.map(u => [u.id, u.max])) as Record<UpgradeId, number>;
const NAME = Object.fromEntries(UPGRADES.map(u => [u.id, u.name])) as Record<UpgradeId, string>;

function slot(id: UpgradeId, owned: boolean, level: number, title: string): HTMLElement {
  const d = document.createElement('div');
  d.className = 'slot' + (owned ? '' : ' empty') + (level >= MAX[id] ? ' max' : '');
  if (!owned) return d;
  d.title = title;
  d.append(icon(id));
  if (level > 0) {
    const b = document.createElement('b');
    b.className = 'lv';
    b.textContent = level >= MAX[id] ? 'MAX' : String(level);
    d.append(b);
  }
  return d;
}

/** Fills two inventory rows from the evolution levels. Unowned slots stay as empty frames. */
function fillInv(top: HTMLElement, bottom: HTMLElement, lv: GameState['lv']) {
  top.replaceChildren(...INV_POWERS.map(p => {
    const l = lv[p.id] ?? 0;
    return slot(p.id, !!p.base || l > 0, l, l && p.base ? `${p.name} · ${NAME[p.id]} ${l}` : p.name);
  }));
  bottom.replaceChildren(...INV_PASSIVE.map(id => slot(id, (lv[id] ?? 0) > 0, lv[id] ?? 0, NAME[id])));
}

export class Hud {
  private bannerT = 0;
  private el = {
    hpBar: $('hpBar'), hpLag: $('hpLag'), hpTxt: $('hpTxt'), bossLag: $('bossLag'), bossIco: $<HTMLImageElement>('bossIco'),
    lowHp: $('lowHp'), status: $('status'), pips: $('pips'), tErase: $('tErase'), tTp: $('tTp'), tTime: $('tTime'), lvlTxt: $('lvlTxt'), xpBar: $('xpBar'),
    time: $('time'), score: $('scoreTxt'), kills: $('killTxt'),
    bossBox: $('bossBox'), bossName: $('bossName'), bossBar: $('bossBar'),
    threat: $('threatTxt'),
    cdErase: $('cdErase'), pwErase: $('pwErase'), cdTp: $('cdTp'), pwTp: $('pwTp'), cdTime: $('cdTime'), pwTime: $('pwTime'),
    invPowers: $('invPowers'), invPassive: $('invPassive'), upInvPowers: $('upInvPowers'), upInvPassive: $('upInvPassive'),
    mErase: $('mErase'), mTp: $('mTp'), mTime: $('mTime'),
    combo: $('combo'), comboN: $('comboN'), comboBar: $('comboBar'), cutin: $('cutin'), cutName: $('cutName'), cutSub: $('cutSub'),
    banner: $('banner'), bTitle: $('bTitle'), bSub: $('bSub'),
    menu: $('menu'), pause: $('pauseOv'), up: $('upOv'), upKick: $('upKick'), upList: $('upList'), over: $('overOv'),
    best: $('bestTxt'), best2: $('bestTxt2'),
  };
  private touch = false;
  private invKey = '';
  private kills = -1;
  private bumpT = 0;
  private hurtT = 0;
  private bossHp = 1;
  private wait: Record<string, boolean> = {};
  private combo = 0;
  private comboT = 0;
  private cutT = 0;
  private hudRects: { el: HTMLElement; x: number; y: number; w: number; h: number }[] = [];
  private rectT = 0;

  constructor() {
    for (const img of document.querySelectorAll<HTMLImageElement>('#stage img[data-icon]')) img.src = iconUrl(img.dataset.icon!);
    this.el.pips.replaceChildren(...THREATS.map(() => document.createElement('i')));
  }

  /** Title screen with the main button list (the controls sub-panel closed). */
  showMenu() {
    this.el.menu.hidden = false;
    this.showControls(false);
  }

  showControls(on: boolean) {
    $('titleMain').hidden = on;
    $('ctlPanel').hidden = !on;
    $(on ? 'ctlBack' : 'startBtn').focus({ preventScroll: true });
  }

  setSettings(sfx: boolean, music: boolean) {
    $('sfxBtn').querySelector('b')!.textContent = sfx ? 'ligados' : 'desligados';
    $('musBtn').querySelector('b')!.textContent = music ? 'ligada' : 'desligada';
    $('sfxBtn').classList.toggle('off', !sfx);
    $('musBtn').classList.toggle('off', !music);
  }

  /** Restarts a one-shot CSS animation class. */
  private flash(el: HTMLElement, cls: string) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  /** Cooldown overlay, seconds left and a "ready" flash on the frame where it comes back. */
  private cooldown(key: string, box: HTMLElement, cd: HTMLElement, txt: HTMLElement | null, left: number, max: number) {
    const w = left > 0;
    cd.style.setProperty('--cd', String(left / max));
    box.classList.toggle('wait', w);
    if (txt) txt.textContent = w ? (left < 1 ? left.toFixed(1) : String(Math.ceil(left))) : '';
    if (this.wait[key] && !w) this.flash(box, 'ready');
    this.wait[key] = w;
  }

  setTouch() {
    this.touch = true;
    $('stage').classList.add('touch');
    $('mob').hidden = false;
    $('powers').style.display = 'none';
    $('ctlDesk').hidden = true;
    $('ctlMob').hidden = false;
  }

  showBanner(title: string, sub = '', dur = 2.4, kind: '' | 'threat' = '') {
    const b = this.el.banner;
    b.classList.remove('threat');
    if (kind) b.classList.add(kind);
    this.flash(b, 'pop');
    this.el.bTitle.textContent = title;
    this.el.bSub.textContent = sub;
    this.el.banner.classList.add('on');
    this.bannerT = dur;
  }

  /** Clears everything that belongs to the previous run. */
  resetRun() {
    this.combo = this.comboT = this.cutT = 0;
    this.kills = -1;
    this.el.combo.classList.remove('on');
    this.el.cutin.classList.remove('on');
  }

  /** Kill streak: grows while kills keep coming. Pure feedback, it does not change the score. */
  private syncCombo(gain: number, dt: number) {
    const c = this.el.combo;
    if (gain > 0) {
      this.combo += gain;
      this.comboT = COMBO_WINDOW;
      if (this.combo >= COMBO_MIN) {
        this.el.comboN.textContent = String(this.combo);
        c.dataset.tier = this.combo >= 100 ? '3' : this.combo >= 50 ? '2' : this.combo >= 25 ? '1' : '0';
        c.classList.add('on');
        this.flash(this.el.comboN, 'bump');
      }
    } else if (this.comboT > 0 && (this.comboT -= dt) <= 0) {
      this.combo = 0;
      c.classList.remove('on');
    }
    this.el.comboBar.style.transform = `scaleX(${Math.max(0, this.comboT / COMBO_WINDOW).toFixed(3)})`;
  }

  /** Plates turn translucent while Omega or a hero is underneath them. */
  private syncOverlap(s: GameState, dt: number) {
    if ((this.rectT -= dt) <= 0) {
      // Layout reads are expensive: refresh the boxes twice a second
      this.rectT = 0.5;
      const st = $('stage').getBoundingClientRect();
      this.hudRects = [this.el.status, $('inv'), $('clock'), $('stats'), $('powers'), this.el.bossBox].map(el => {
        const r = el.getBoundingClientRect();
        return { el, x: ((r.left - st.left) / st.width) * W, y: ((r.top - st.top) / st.height) * H, w: (r.width / st.width) * W, h: (r.height / st.height) * H };
      });
    }
    for (const r of this.hudRects) {
      const under = (x: number, y: number, m: number) => r.w > 0 && x > r.x - m && x < r.x + r.w + m && y > r.y - m && y < r.y + r.h + m;
      r.el.classList.toggle('ghost', under(s.P.x, s.P.y, 12) || (!!s.boss && under(s.boss.x, s.boss.y, 16)));
    }
  }

  /** Advances UI timers. Only called while the game is running, so banners freeze on pause like the world. */
  tick(dt: number) {
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) this.el.banner.classList.remove('on');
    this.bumpT -= dt;
    this.hurtT -= dt;
    if (this.cutT > 0 && (this.cutT -= dt) <= 0) this.el.cutin.classList.remove('on');
  }

  sync(s: GameState, dt: number) {
    const P = s.P, el = this.el;
    const hpPct = (P.hp / P.max) * 100 + '%';
    el.hpBar.style.width = hpPct;
    el.hpLag.style.width = hpPct;
    el.hpTxt.textContent = Math.ceil(P.hp) + ' / ' + P.max;
    el.hpBar.parentElement!.classList.toggle('low', P.hp < P.max * 0.3);
    if (P.hurt > 0.07 && this.hurtT <= 0) { this.flash(el.status, 'hurt'); this.hurtT = 0.25; }
    el.lowHp.style.setProperty('--low', P.dead ? '0' : String(Math.max(0, 1 - P.hp / (P.max * 0.35)).toFixed(2)));
    el.lvlTxt.textContent = 'Nv ' + s.lvl;
    el.xpBar.style.width = Math.min(100, (s.xp / xpToNext(s.lvl)) * 100) + '%';
    el.time.textContent = fmtTime(s.t);
    el.score.textContent = fmtNum(s.score);
    this.syncCombo(this.kills < 0 ? 0 : s.kills - this.kills, dt);
    this.syncOverlap(s, dt);
    if (s.kills !== this.kills) {
      el.kills.textContent = String(s.kills);
      if (this.kills >= 0 && this.bumpT <= 0) { this.flash(el.kills.parentElement!, 'bump'); this.bumpT = 0.12; }
      this.kills = s.kills;
    }
    if (s.boss) {
      const k = Math.max(0, s.boss.hp / s.boss.max);
      el.bossBar.style.width = el.bossLag.style.width = k * 100 + '%';
      if (k < this.bossHp - 0.004) { this.flash(el.bossBox, 'hit'); this.bossHp = k; }
    }
    const invKey = JSON.stringify(s.lv);
    if (invKey !== this.invKey) {
      this.invKey = invKey;
      fillInv(el.invPowers, el.invPassive, s.lv);
    }
    const hasTime = s.up.time > 0;
    el.pwTime.hidden = !hasTime;
    el.mTime.hidden = !hasTime;
    this.cooldown('erase', el.pwErase, el.cdErase, el.tErase, P.erCd, s.up.eraseCd);
    this.cooldown('tp', el.pwTp, el.cdTp, el.tTp, P.tpCd, s.up.tpCd);
    if (hasTime) this.cooldown('time', el.pwTime, el.cdTime, el.tTime, s.tsCd, s.tsMax);
    if (this.touch) {
      this.cooldown('mErase', el.mErase, el.mErase, null, P.erCd, s.up.eraseCd);
      this.cooldown('mTp', el.mTp, el.mTp, null, P.tpCd, s.up.tpCd);
      if (hasTime) this.cooldown('mTime', el.mTime, el.mTime, null, s.tsCd, s.tsMax);
    }
  }

  setThreat(name: string) {
    this.el.threat.textContent = name;
    const idx = THREATS.findIndex(t => t.name === name);
    [...this.el.pips.children].forEach((p, i) => p.classList.toggle('on', i <= idx));
  }

  showBoss(name: string, id: number) {
    this.el.bossBox.hidden = false;
    this.el.bossName.textContent = name;
    this.el.bossIco.src = iconUrl('boss' + id);
    this.el.bossBar.style.width = this.el.bossLag.style.width = '100%';
    this.bossHp = 1;
    $('hud').classList.add('bossing');
    this.rectT = 0;
    // The boss banner arrives just before this event: the cut-in takes over its text
    this.el.banner.classList.remove('on');
    this.bannerT = 0;
    this.el.cutName.textContent = name;
    this.el.cutSub.textContent = this.el.bSub.textContent;
    const art = $<HTMLCanvasElement>('cutArtB'), def = BOSSES[id], scale = id === 2 ? 4 : 6, img = sprite('boss' + id, 'attack', 0, scale, id === 2 ? 1 : 2);
    art.width = 260; art.height = 130;
    const c = art.getContext('2d')!;
    c.drawImage(img, Math.round(130 - img.width / 2), Math.round(id === 2 ? 78 - img.height * 0.4 : 82 - img.height * 0.36));
    this.el.cutin.style.setProperty('--boss', '#' + def.glow.toString(16).padStart(6, '0'));
    this.flash(this.el.cutin, 'on');
    this.cutT = 1.7;
  }
  hideBoss() {
    this.el.bossBox.hidden = true;
    $('hud').classList.remove('bossing');
  }

  openUpgrade(reason: string, cards: UpgradeCard[], lv: GameState['lv'], onPick: (i: number) => void) {
    this.el.upKick.textContent = reason;
    fillInv(this.el.upInvPowers, this.el.upInvPassive, lv);
    const list = this.el.upList;
    list.replaceChildren();
    cards.forEach((c, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'upc' + (c.isNew ? ' new' : c.level + 1 === c.max ? ' maxed' : '');
      b.style.animationDelay = i * 0.07 + 's';
      const box = document.createElement('div');
      box.className = 'upIco';
      box.append(icon(c.id));
      const head = document.createElement('div');
      head.className = 'upTop';
      const h = document.createElement('h3');
      h.textContent = c.name;
      const tag = document.createElement('span');
      tag.className = 'tag' + (c.isNew ? ' new' : '');
      tag.textContent = c.isNew ? 'Novo!' : c.level + 1 === c.max ? `Nível ${c.max} · máx` : `Nível ${c.level + 1}`;
      head.append(h, tag);
      const p = document.createElement('p');
      p.textContent = c.desc;
      b.append(box, head, p);
      if (!this.touch) {
        const k = document.createElement('span');
        k.className = 'key';
        k.textContent = String(i + 1);
        b.append(k);
      }
      b.addEventListener('click', () => onPick(i));
      list.append(b);
    });
    this.el.up.hidden = false;
    (list.firstElementChild as HTMLElement | null)?.focus({ preventScroll: true });
  }
  closeUpgrade() { this.el.up.hidden = true; }

  setPaused(p: boolean) { this.el.pause.hidden = !p; }

  hideOverlays() {
    for (const o of [this.el.menu, this.el.over, this.el.pause, this.el.up]) o.hidden = true;
  }

  setBest(best: number) {
    const t = best ? 'Recorde: ' + fmtNum(best) + ' pontos' : '';
    this.el.best.textContent = t;
    this.el.best2.textContent = t;
  }

  showOver(s: GameState, best: number, isBest: boolean) {
    $('oTime').textContent = fmtTime(s.t);
    $('oKills').textContent = String(s.kills);
    $('oErased').textContent = String(s.erased);
    $('oGraze').textContent = String(s.grazes);
    $('oHeroes').textContent = String(s.heroes);
    $('oLvl').textContent = String(s.lvl);
    $('oScore').textContent = fmtNum(s.score);
    this.setBest(best);
    if (isBest) this.el.best2.textContent = 'Novo recorde!';
    this.el.over.hidden = false;
    this.hideBoss();
  }
}
