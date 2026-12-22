// Procedural soundtrack: a look-ahead step sequencer that plays "songs" written as data (tempo, scale, chords, lead).
// - Title: the main theme on slow bells over a pad.
// - Run: the main theme in 16-bar cycles. Each threat tier adds layers; bars 9-16 carry the melody.
// - Bosses: every hero has their own theme (tempo, mode, riff and drum feel).
// - Story cutscene: a free-floating score whose tension (0..1) comes from the shot on screen.
// Low life adds a heartbeat and muffles the mix; time stop muffles it further. Kicks duck everything else (sidechain).

export interface MusicMood {
  /** false on the menu, pause and game over. */
  playing: boolean;
  /** 0..3, grows with the threat tier. */
  level: number;
  boss: boolean;
  /** Which hero's theme to play while `boss` is on. */
  bossId: number;
  /** 0..1, how close Omega is to dying. */
  danger: number;
  frozen: boolean;
  over: boolean;
  /** Cutscene tension 0..1, or -1 outside the cutscene. */
  story: number;
}

const LOOKAHEAD = 0.16;
const MINOR = [0, 2, 3, 5, 7, 8, 10], HARMONIC = [0, 2, 3, 5, 7, 8, 11], PHRYGIAN = [0, 1, 3, 5, 7, 8, 10], DORIAN = [0, 2, 3, 5, 7, 9, 10];

/** Lead note: [bar, 16th step, scale degree, length in 16ths]. */
type Note = [number, number, number, number];
interface Song {
  bpm: number;
  /** Semitones from A. */
  root: number;
  scale: number[];
  /** Chord root (scale degree) of each of the 8 bars in a phrase. */
  prog: number[];
  lead: Note[];
  /** 16-step patterns: bass = chord tone (0 root, 1 third, 2 fifth, 3 octave) or '.'; kick/snare/hat = 'x' (or 'o' for soft). */
  bass: string; kick: string; snare: string; hat: string; arp: string;
  leadType: OscillatorType;
}

export const MAIN: Song = {
  bpm: 136, root: 0, scale: MINOR, prog: [0, 0, 5, 6, 0, 3, 5, 4],
  lead: [
    [0, 0, 4, 6], [0, 6, 2, 2], [0, 8, 4, 4], [0, 12, 5, 4], [1, 0, 4, 8], [1, 8, 2, 4], [1, 12, 1, 4],
    [2, 0, 0, 6], [2, 6, 2, 2], [2, 8, 5, 8], [3, 0, 4, 4], [3, 4, 3, 4], [3, 8, 1, 8],
    [4, 0, 4, 6], [4, 6, 5, 2], [4, 8, 7, 8], [5, 0, 5, 6], [5, 6, 4, 2], [5, 8, 3, 8],
    [6, 0, 2, 4], [6, 4, 4, 4], [6, 8, 5, 4], [6, 12, 7, 4], [7, 0, 8, 10], [7, 10, 6, 2], [7, 12, 4, 4],
  ],
  bass: '0.03.02.0.30.212', kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', arp: '0121201202120121', leadType: 'sawtooth',
};

/** One theme per hero, in the order of data/bosses.ts. */
export const BOSS_SONGS: Song[] = [
  { // Capitão Égide: a stubborn military march
    bpm: 146, root: 5, scale: HARMONIC, prog: [0, 0, 3, 4, 0, 5, 3, 4],
    lead: [
      [0, 0, 0, 3], [0, 3, 0, 1], [0, 4, 4, 4], [0, 8, 3, 3], [0, 11, 2, 1], [0, 12, 1, 4], [1, 0, 2, 6], [1, 6, 1, 2], [1, 8, 0, 8],
      [2, 0, 3, 3], [2, 3, 3, 1], [2, 4, 5, 4], [2, 8, 7, 6], [2, 14, 5, 2], [3, 0, 4, 8], [3, 8, 6, 8],
      [4, 0, 7, 3], [4, 3, 7, 1], [4, 4, 9, 4], [4, 8, 8, 3], [4, 11, 7, 1], [4, 12, 6, 4], [5, 0, 7, 8], [5, 8, 5, 8], [6, 0, 3, 4], [6, 4, 5, 4], [6, 8, 7, 4], [6, 12, 9, 4], [7, 0, 8, 12],
    ],
    bass: '0..00.0.0..02.1.', kick: 'x...x..xx...x...', snare: 'o.oox.o.o.oox.oo', hat: 'x.x.x.x.x.x.x.x.', arp: '0.2.0.2.1.2.1.2.', leadType: 'sawtooth',
  },
  { // Valquíria Volt: fast, electric, never still
    bpm: 164, root: 2, scale: HARMONIC, prog: [0, 5, 3, 4, 0, 5, 6, 4],
    lead: [
      [0, 0, 7, 2], [0, 2, 8, 2], [0, 4, 9, 4], [0, 8, 8, 2], [0, 10, 7, 2], [0, 12, 6, 4], [1, 0, 7, 6], [1, 6, 5, 2], [1, 8, 2, 8],
      [2, 0, 5, 2], [2, 2, 7, 2], [2, 4, 10, 4], [2, 8, 9, 2], [2, 10, 7, 2], [2, 12, 5, 4], [3, 0, 6, 8], [3, 8, 8, 8],
      [4, 0, 11, 3], [4, 3, 9, 3], [4, 6, 7, 2], [4, 8, 11, 3], [4, 11, 9, 3], [4, 14, 7, 2], [5, 0, 12, 8], [5, 8, 9, 8], [6, 0, 10, 4], [6, 4, 8, 4], [6, 8, 6, 4], [6, 12, 8, 4], [7, 0, 11, 12],
    ],
    bass: '0303030303030303', kick: 'x..x..x.x..x..x.', snare: '....x.......x..o', hat: 'xoxoxoxoxoxoxoxo', arp: '0123210301232103', leadType: 'square',
  },
  { // Titã Carmesim: half-time and crushing
    bpm: 124, root: -5, scale: PHRYGIAN, prog: [0, 0, 1, 0, 0, 5, 1, 0],
    lead: [
      [0, 0, 0, 6], [0, 6, 1, 2], [0, 8, 0, 8], [1, 0, 3, 6], [1, 6, 2, 2], [1, 8, 1, 8], [2, 0, 1, 4], [2, 4, 3, 4], [2, 8, 5, 8], [3, 0, 4, 12],
      [4, 0, 7, 6], [4, 6, 8, 2], [4, 8, 7, 8], [5, 0, 5, 8], [5, 8, 4, 8], [6, 0, 3, 4], [6, 4, 1, 4], [6, 8, 3, 8], [7, 0, 0, 14],
    ],
    bass: '0.00..0.0.00.1..', kick: 'x.....x.x.x.....', snare: '........x......o', hat: 'x...x...x...x...', arp: '0...2...1...2...', leadType: 'sawtooth',
  },
  { // Sentinela Estelar: syncopated machine funk from orbit
    bpm: 150, root: 7, scale: DORIAN, prog: [0, 3, 0, 6, 0, 3, 5, 6],
    lead: [
      [0, 0, 4, 3], [0, 3, 4, 3], [0, 6, 6, 4], [0, 12, 7, 4], [1, 0, 5, 3], [1, 3, 7, 3], [1, 6, 9, 10], [2, 0, 4, 3], [2, 3, 4, 3], [2, 6, 2, 4], [2, 12, 4, 4], [3, 0, 6, 12],
      [4, 0, 11, 3], [4, 3, 9, 3], [4, 6, 7, 4], [4, 12, 9, 4], [5, 0, 10, 3], [5, 3, 9, 3], [5, 6, 7, 10], [6, 0, 9, 4], [6, 4, 7, 4], [6, 8, 5, 8], [7, 0, 6, 6], [7, 6, 8, 8],
    ],
    bass: '0..3..0.3.0..32.', kick: 'x..x..x...x.x...', snare: '....x.......x...', hat: 'x.xxx.xxx.xxx.xx', arp: '0231023102310231', leadType: 'square',
  },
];

export class Music {
  private ac: BaseAudioContext;
  private bus: GainNode;
  /** Everything but the drums goes through here and dips on each kick. */
  private pump: GainNode;
  private filter: BiquadFilterNode;
  private reverb: AudioNode;
  private delay: DelayNode;
  private duckGain: GainNode;
  private noise: AudioBuffer;
  private mood: MusicMood = { playing: false, level: 0, boss: false, bossId: 0, danger: 0, frozen: false, over: false, story: -1 };
  private muted = false;
  private next = 0;
  /** Absolute 16th-note counter; restarts when the song changes. */
  private step = 0;
  private song = MAIN;
  private wasPlaying = false;

  /** `auto` = schedule with a timer (live audio). Offline renders call `schedule` themselves. */
  constructor(ac: BaseAudioContext, master: AudioNode, reverb: AudioNode, auto = true) {
    this.ac = ac;
    this.reverb = reverb;
    this.filter = ac.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 18000;
    this.bus = ac.createGain();
    this.bus.gain.value = 0;
    this.duckGain = ac.createGain();
    this.bus.connect(this.filter).connect(this.duckGain).connect(master);
    this.pump = ac.createGain();
    this.pump.connect(this.bus);
    // Dotted-eighth echo for plucks and leads
    this.delay = ac.createDelay(1);
    this.delay.delayTime.value = (60 / MAIN.bpm / 4) * 3;
    const fb = ac.createGain(), wet = ac.createGain();
    fb.gain.value = 0.36; wet.gain.value = 0.45;
    this.delay.connect(fb).connect(this.delay);
    this.delay.connect(wet).connect(this.pump);
    const len = ac.sampleRate;
    this.noise = ac.createBuffer(1, len, ac.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.next = ac.currentTime + 0.1;
    if (auto) setInterval(() => this.tick(), 25);
  }

  setMuted(m: boolean) { this.muted = m; this.applyMix(); }

  setMood(m: MusicMood) {
    const o = this.mood;
    if (o.playing === m.playing && o.level === m.level && o.boss === m.boss && o.bossId === m.bossId && o.frozen === m.frozen && o.over === m.over
      && o.story === m.story && Math.abs(o.danger - m.danger) < 0.05) return;
    this.mood = { ...m };
    this.applyMix();
  }

  /** Ducks the music under a big moment and lets it swell back over `sec`. */
  duck(sec: number, to = 0.25) {
    const g = this.duckGain.gain, t = this.ac.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(to, t, 0.02);
    g.setTargetAtTime(1, t + sec * 0.4, sec * 0.3);
  }

  private applyMix() {
    const m = this.mood, t = this.ac.currentTime;
    const vol = this.muted || m.over ? 0 : m.story >= 0 ? 0.6 : m.playing ? 0.5 : 0.42;
    this.bus.gain.setTargetAtTime(vol, t, m.over ? 0.6 : 0.25);
    const cut = m.frozen ? 420 : m.danger > 0.5 ? 1500 : 18000;
    this.filter.frequency.setTargetAtTime(cut, t, 0.15);
  }

  private tick() {
    const ac = this.ac;
    if (ac.state !== 'running') return;
    // A throttled background tab can fall behind: skip ahead instead of firing a burst of late notes
    if (this.next < ac.currentTime) this.next = ac.currentTime + 0.05;
    this.schedule(ac.currentTime + LOOKAHEAD);
  }

  /** Queues every step that starts before `until`. */
  schedule(until: number) {
    while (this.next < until) {
      const m = this.mood, song = m.playing && m.boss ? BOSS_SONGS[m.bossId % BOSS_SONGS.length] : MAIN;
      if (song !== this.song || m.playing !== this.wasPlaying) {
        this.song = song;
        this.wasPlaying = m.playing;
        this.step = 0;
        this.delay.delayTime.setValueAtTime((60 / song.bpm / 4) * 3, this.next);
      }
      const len = 60 / song.bpm / 4;
      if (!this.muted && !m.over) {
        if (m.story >= 0) this.playStory(this.step, this.next, len, m.story);
        else if (!m.playing) this.playTitle(this.step, this.next, len);
        else this.playRun(this.step, this.next, len);
      }
      this.next += len;
      this.step++;
    }
  }

  /** Frequency of a scale degree (any octave) in the current song. */
  private hz(deg: number, oct: number, song = this.song) {
    const n = song.scale.length, i = ((deg % n) + n) % n;
    return 55 * Math.pow(2, (song.root + song.scale[i]) / 12 + oct + Math.floor(deg / n));
  }

  private pad(deg: number, t: number, dur: number, vol: number, cutoff: number, oct = 2) {
    for (const n of [0, 2, 4]) for (const det of [-7, 7]) this.osc('sawtooth', this.hz(deg + n, oct), t, dur, vol, { attack: dur * 0.25, cutoff, detune: det });
  }

  // ---- Title: the theme at half speed on glassy bells ----
  private playTitle(step: number, t: number, len: number) {
    const s = this.song, bar = Math.floor(step / 32) % 8, s32 = step % 32;
    if (s32 === 0) {
      this.pad(s.prog[bar], t, len * 32, 0.016, 900);
      this.osc('sine', this.hz(s.prog[bar], 0), t, len * 30, 0.1, { attack: 0.4 });
    }
    if (step % 8 === 4) this.bell(this.hz(s.prog[bar] + [0, 2, 4, 2][Math.floor(s32 / 8)], 3), t, 0.018, 1.2);
    for (const [b, st, deg, n] of s.lead) if (b === bar && st * 2 === s32) this.bell(this.hz(deg, 4), t, 0.045, Math.max(1.4, n * len * 2));
  }

  // ---- Story: drone, sparse piano-like notes, then pulse and drums as the tension climbs ----
  private playStory(step: number, t: number, len: number, k: number) {
    const s = this.song, bar = Math.floor(step / 32) % 8, s32 = step % 32, s16 = step % 16;
    if (s32 === 0) {
      this.pad(s.prog[bar], t, len * 32, 0.015 + k * 0.008, 500 + k * 1500);
      this.osc('sawtooth', this.hz(0, 0), t, len * 32, 0.05, { attack: 0.6, cutoff: 160 + k * 200 });
    }
    if (k < 0.75) for (const [b, st, deg, n] of s.lead) if (b === bar && st * 2 === s32) this.bell(this.hz(deg, 3), t, 0.05 * (1 - k * 0.5), Math.max(1.2, n * len * 2));
    if (k >= 0.3 && s16 % 4 === 0) this.osc('triangle', this.hz(s.prog[bar], 1), t, len * 2, 0.05 + k * 0.05, { cutoff: 500, envCut: true });
    if (k >= 0.55 && s16 % 2 === 0) this.osc('sawtooth', this.hz(s.prog[bar] + [0, 2, 4, 7][(s16 / 2) % 4], 2), t, len * 1.4, 0.018, { cutoff: 1500, echo: true });
    if (k >= 0.6 && (s16 === 0 || s16 === 6 || s16 === 10)) this.taiko(t, s16 === 0 ? 0.22 : 0.13);
    if (k >= 0.8) {
      for (const [b, st, deg, n] of s.lead) if (b === Math.floor(step / 16) % 8 && st === s16) this.lead(this.hz(deg, 3), t, n * len, 0.03, 'sawtooth');
      if (s16 % 4 === 2) this.hat(t, 0.03);
      if (s16 === 12) this.snare(t, 0.7);
    }
  }

  // ---- Run and bosses ----
  private playRun(step: number, t: number, len: number) {
    const m = this.mood, s = this.song, boss = m.boss, L = boss ? 3 : m.level;
    const s16 = step % 16, bar = Math.floor(step / 16) % 16, p = bar % 8, chord = s.prog[p], chorus = boss || bar >= 8, fill = p === 7 && L >= 1;
    // Turnaround: the last bar of a phrase rolls into a crash
    if (s16 === 0 && p === 0 && L >= 1) this.crash(t, boss ? 0.09 : 0.06);
    if (s16 === 0) this.pad(chord, t, len * 16, 0.013, boss ? 1700 : 900 + L * 200);
    const hit = (pat: string) => (pat[s16] === 'x' ? 1 : pat[s16] === 'o' ? 0.4 : 0);

    const kick = L >= 1 ? hit(s.kick) : 0;
    if (kick && !(fill && s16 >= 12)) this.kick(t, kick);
    const hat = hit(s.hat);
    if (hat) this.hat(t, hat * 0.034);
    if (L >= 2 && s16 % 2) this.hat(t, 0.014);
    if (L >= 1 && s16 === 14 && p % 2) this.openHat(t);
    const sn = L >= 2 ? hit(s.snare) : L === 1 && s16 === 12 ? 0.6 : 0;
    if (sn && !(fill && s16 >= 12)) this.snare(t, sn);
    if (fill && s16 >= 8 && (s16 >= 12 || s16 % 2 === 0)) this.snare(t, 0.35 + (s16 - 8) * 0.08);

    const b = s.bass[s16];
    if (L >= 1 && b !== '.') {
      const deg = chord + [0, 2, 4, 7][+b], f = this.hz(deg, 0);
      this.osc(boss ? 'square' : 'sawtooth', f, t, len * 0.92, boss ? 0.07 : 0.075, { cutoff: boss ? 1300 : 800, envCut: true });
      this.osc('sine', f, t, len * 0.92, 0.1);
    }
    // Plucked arpeggio, brighter in the chorus
    const a = s.arp[s16];
    if ((L >= 2 || (L === 1 && bar >= 4) || (L === 0 && s16 % 4 === 0)) && a !== '.') {
      this.osc(boss ? 'sawtooth' : 'square', this.hz(chord + [0, 2, 4, 7][+a], 3), t, len * 0.8, boss ? 0.013 : 0.012, { cutoff: chorus ? 3200 : 1900, envCut: true, echo: true });
    }
    // Melody: hinted from tier 1, doubled an octave up on the last one
    if (chorus && L >= 1) for (const [lb, st, deg, n] of s.lead) if (lb === p && st === s16) {
      this.lead(this.hz(deg, 3), t, n * len * 0.95, boss ? 0.036 : 0.026 + L * 0.004, s.leadType);
      if (L >= 3) this.lead(this.hz(deg, 4), t, n * len * 0.95, 0.011, 'triangle');
    }
    // Heartbeat when close to death
    if (m.danger > 0.5 && (s16 === 0 || s16 === 3)) this.osc('sine', s16 === 0 ? 62 : 55, t, 0.16, 0.2 * m.danger, { pitchDrop: 0.6, dry: true });
  }

  // ---- Voices ----

  private env(g: GainNode, t: number, vol: number, attack: number, dur: number, release: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.setValueAtTime(vol, t + Math.max(attack, dur * 0.6));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + release);
  }

  private osc(type: OscillatorType, f: number, t: number, dur: number, vol: number,
    o: { attack?: number; cutoff?: number; detune?: number; envCut?: boolean; echo?: boolean; pitchDrop?: number; dry?: boolean } = {}) {
    const ac = this.ac, osc = ac.createOscillator(), g = ac.createGain(), flt = ac.createBiquadFilter(), release = o.attack ? 0.4 : 0.02;
    osc.type = type;
    osc.frequency.setValueAtTime(f, t);
    if (o.pitchDrop) osc.frequency.exponentialRampToValueAtTime(f * o.pitchDrop, t + dur);
    if (o.detune) osc.detune.value = o.detune;
    flt.type = 'lowpass';
    const cut = o.cutoff ?? 4000;
    flt.frequency.setValueAtTime(cut, t);
    if (o.envCut) { flt.frequency.setValueAtTime(cut * 2, t); flt.frequency.exponentialRampToValueAtTime(cut * 0.35, t + dur); flt.Q.value = 6; }
    this.env(g, t, vol, o.attack ?? 0.005, dur, release);
    osc.connect(flt).connect(g).connect(o.dry ? this.bus : this.pump);
    if (o.echo) { g.connect(this.delay); g.connect(this.reverb); }
    osc.start(t);
    osc.stop(t + dur + release + 0.05);
  }

  /** Singing lead: two detuned oscillators, delayed vibrato, echo. */
  private lead(f: number, t: number, dur: number, vol: number, type: OscillatorType) {
    const ac = this.ac, g = ac.createGain(), flt = ac.createBiquadFilter(), lfo = ac.createOscillator(), depth = ac.createGain();
    flt.type = 'lowpass'; flt.Q.value = 2;
    flt.frequency.setValueAtTime(1200, t); flt.frequency.linearRampToValueAtTime(3400, t + 0.04); flt.frequency.exponentialRampToValueAtTime(1700, t + dur + 0.05);
    lfo.frequency.value = 5.5;
    depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(f * 0.009, t + Math.max(0.15, dur));
    this.env(g, t, vol, 0.012, dur, 0.08);
    for (const det of [-8, 8]) {
      const o = ac.createOscillator();
      o.type = type; o.frequency.value = f; o.detune.value = det;
      lfo.connect(depth).connect(o.frequency);
      o.connect(flt); o.start(t); o.stop(t + dur + 0.15);
    }
    flt.connect(g).connect(this.pump);
    g.connect(this.delay); g.connect(this.reverb);
    lfo.start(t); lfo.stop(t + dur + 0.15);
  }

  /** Two-operator FM bell. */
  private bell(f: number, t: number, vol: number, dur: number) {
    const ac = this.ac, car = ac.createOscillator(), mod = ac.createOscillator(), idx = ac.createGain(), g = ac.createGain();
    car.frequency.value = f; mod.frequency.value = f * 3.01;
    idx.gain.setValueAtTime(f * 1.4, t); idx.gain.exponentialRampToValueAtTime(f * 0.05, t + dur * 0.5);
    mod.connect(idx).connect(car.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    car.connect(g).connect(this.pump);
    g.connect(this.delay); g.connect(this.reverb);
    for (const o of [car, mod]) { o.start(t); o.stop(t + dur + 0.05); }
  }

  private kick(t: number, k = 1) {
    const ac = this.ac, o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(170, t);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.1);
    g.gain.setValueAtTime(0.42 * k, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    o.connect(g).connect(this.bus);
    o.start(t);
    o.stop(t + 0.26);
    this.burst(t, 0.012, 0.09 * k, 'highpass', 3000);
    // Sidechain
    const p = this.pump.gain;
    p.setValueAtTime(0.45, t);
    p.linearRampToValueAtTime(1, t + 0.17);
  }

  private taiko(t: number, vol: number) {
    this.osc('sine', 92, t, 0.4, vol, { pitchDrop: 0.45, dry: true });
    this.burst(t, 0.09, vol * 0.3, 'lowpass', 500);
  }

  private hat(t: number, vol: number) { this.burst(t, 0.035, vol, 'highpass', 8000); }
  private openHat(t: number) { this.burst(t, 0.18, 0.026, 'highpass', 7000); }
  private crash(t: number, vol: number) { this.burst(t, 1.5, vol, 'highpass', 4500, true); }

  private snare(t: number, k = 1) {
    this.burst(t, 0.17, 0.13 * k, 'bandpass', 2100, true);
    this.burst(t, 0.05, 0.05 * k, 'highpass', 5000);
    this.osc('triangle', 210, t, 0.09, 0.09 * k, { pitchDrop: 0.6, dry: true });
  }

  private burst(t: number, dur: number, vol: number, type: BiquadFilterType, freq: number, wet = false) {
    const ac = this.ac, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = this.noise;
    src.loop = true;
    f.type = type;
    f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.bus);
    if (wet) g.connect(this.reverb);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur);
  }
}
