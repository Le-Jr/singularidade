// Every sound is synthesized with the Web Audio API: no audio files.
// Phaser's own sound manager is disabled (config `audio.noAudio`), this is the only AudioContext.
//
// Mix: sfx bus + music bus → master → compressor → speakers, with a shared reverb send.
// Every play gets a small random detune and, when the sim passes an x, stereo panning,
// so a wall of identical events still sounds alive instead of machine-gunned.
import type { SfxKey } from '../sim/types.ts';
import { W } from '../sim/util.ts';
import { Music, type MusicMood } from './Music.ts';

/** Sim sounds plus the ones only the UI and the story cutscene use. */
export type SoundKey = SfxKey | 'alarm' | 'rumble' | 'reform' | 'sting' | 'charge' | 'awake' | 'jet' | 'saucer' | 'click';

/** Minimum gap (s) between two plays of the same sound, so mass kills don't saturate. */
const GAP: Partial<Record<SoundKey, number>> = {
  shot: 0.08, impact: 0.045, kill: 0.05, boom: 0.07, hit: 0.14, erasekill: 0.05, warn: 0.2, meteor: 0.08, ui: 0.04,
  graze: 0.05, gun: 0.06, cannon: 0.1, chime: 0.12, volley: 0.08,
};

interface ToneOpt { delay?: number; pan?: number; attack?: number; send?: number; detune?: boolean }

const rand = Math.random;
/** Grazes in a row climb this pentatonic ladder. */
const LADDER = [1319, 1568, 1760, 2093, 2349, 2637, 3136, 3520];

export class Synth {
  /** M key: silences everything, on top of the menu settings. */
  muted = false;
  /** Menu settings (persisted by GameScene). */
  sfxOn = true;
  musicOn = true;
  private ac: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private sfxBus: GainNode | null = null;
  private reverb: GainNode | null = null;
  private beamGain: GainNode | null = null;
  private beamFilter: BiquadFilterNode | null = null;
  private music: Music | null = null;
  private last: Partial<Record<SoundKey, number>> = {};
  private beamOn = false;
  private grazeN = 0;

  /** Must run inside a user gesture (browser autoplay rules). */
  init() {
    if (this.ac) { if (this.ac.state === 'suspended') void this.ac.resume(); return; }
    try {
      const ac = new AudioContext();
      const len = ac.sampleRate * 1;
      this.noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = rand() * 2 - 1;

      // Master: gentle glue compression so explosions and music don't clip each other
      const comp = ac.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
      const master = ac.createGain();
      master.gain.value = 0.9;
      master.connect(comp).connect(ac.destination);

      // Reverb: a generated decaying stereo noise impulse (a concrete test bunker)
      const conv = ac.createConvolver(), irLen = ac.sampleRate * 1.6, ir = ac.createBuffer(2, irLen, ac.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = ir.getChannelData(ch);
        for (let i = 0; i < irLen; i++) data[i] = (rand() * 2 - 1) * Math.pow(1 - i / irLen, 3.2);
      }
      conv.buffer = ir;
      this.reverb = ac.createGain();
      this.reverb.gain.value = 0.5;
      this.reverb.connect(conv).connect(master);

      this.sfxBus = ac.createGain();
      this.sfxBus.connect(master);

      // Cosmic Beam drone: always running, gated by beamGain; a slow LFO on the filter makes it breathe
      const o = ac.createOscillator(), o2 = ac.createOscillator(), o3 = ac.createOscillator(), f = ac.createBiquadFilter();
      const lfo = ac.createOscillator(), lfoAmt = ac.createGain();
      this.beamGain = ac.createGain();
      this.beamGain.gain.value = 0;
      o.type = 'sawtooth'; o.frequency.value = 82;
      o2.type = 'square'; o2.frequency.value = 164.5;
      o3.type = 'sawtooth'; o3.frequency.value = 123.6;
      f.type = 'lowpass'; f.frequency.value = 900; f.Q.value = 6;
      lfo.frequency.value = 7; lfoAmt.gain.value = 260;
      lfo.connect(lfoAmt).connect(f.frequency);
      o.connect(f); o2.connect(f); o3.connect(f); f.connect(this.beamGain).connect(this.sfxBus);
      o.start(); o2.start(); o3.start(); lfo.start();
      this.beamFilter = f;

      this.music = new Music(ac, master, this.reverb);
      this.ac = ac;
      this.applySettings();
    } catch {
      this.ac = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    this.applySettings();
    return this.muted;
  }

  setSettings(sfx: boolean, music: boolean) {
    this.sfxOn = sfx;
    this.musicOn = music;
    this.applySettings();
  }

  private applySettings() {
    this.setBeam(false);
    this.music?.setMuted(this.muted || !this.musicOn);
  }

  setBeam(on: boolean) {
    on = on && !this.muted && this.sfxOn;
    if (!this.beamGain || !this.ac || on === this.beamOn) return;
    this.beamOn = on;
    const t = this.ac.currentTime, v = on ? 0.03 : 0;
    this.beamGain.gain.setTargetAtTime(v, t, on ? 0.02 : 0.06);
    if (on) this.beamFilter!.frequency.setTargetAtTime(1100, t, 0.1);
  }

  /** Soundtrack state, set every frame by GameScene. */
  setMood(m: MusicMood) { this.music?.setMood(m); }

  play(k: SoundKey, x?: number) {
    const ac = this.ac;
    if (!ac || this.muted || !this.sfxOn) return;
    const now = ac.currentTime, gap = GAP[k] ?? 0, prev = this.last[k];
    if (prev !== undefined && now - prev < gap) return;
    this.last[k] = now;
    const pan = x === undefined ? 0 : Math.max(-1, Math.min(1, (x / W) * 2 - 1)) * 0.7;
    const p = { pan };
    switch (k) {
      case 'shot':
        this.tone(1700, 620, 0.05, 'square', 0.008, { ...p, detune: true });
        this.tone(850, 300, 0.06, 'triangle', 0.012, { ...p, detune: true });
        break;
      case 'impact':
        this.tone(1100, 380, 0.035, 'triangle', 0.022, { ...p, detune: true });
        this.noise(0.02, 0.03, 3500, { ...p, type: 'highpass' });
        break;
      case 'kill':
        this.noise(0.14, 0.16, 1500, { ...p, type: 'bandpass', q: 1.2, sweepTo: 400 });
        this.tone(340, 48, 0.13, 'triangle', 0.09, { ...p, detune: true });
        this.tone(1900, 500, 0.05, 'square', 0.012, { ...p, detune: true });
        break;
      case 'boom':
        this.noise(0.05, 0.16, 4000, { ...p, type: 'highpass' });
        this.noise(0.5, 0.24, 1400, { ...p, sweepTo: 140, send: 0.3 });
        this.tone(130, 32, 0.4, 'sine', 0.2, { ...p, detune: true });
        this.crackle(0.45, 0.05, p.pan);
        break;
      case 'big':
        this.music?.duck(1.6);
        this.noise(0.08, 0.22, 5000, { ...p, type: 'highpass' });
        this.noise(1.7, 0.34, 2600, { ...p, sweepTo: 110, send: 0.6 });
        this.tone(120, 28, 1.2, 'sawtooth', 0.07, { ...p, send: 0.3 });
        this.tone(70, 22, 1.5, 'sine', 0.26, p);
        this.crackle(1.4, 0.07, p.pan);
        break;
      case 'erase':
        // A breath in, then reality tears
        this.music?.duck(0.9, 0.3);
        this.tone(1800, 45, 0.8, 'sawtooth', 0.05, { ...p, send: 0.4 });
        this.noise(0.6, 0.18, 5200, { ...p, type: 'bandpass', q: 1.5, sweepTo: 300, send: 0.5 });
        this.tone(82, 24, 0.8, 'sine', 0.24, p);
        this.fm(660, 1.41, 5, 1.2, 0.035, { ...p, send: 0.9 });
        this.fm(990, 1.41, 4, 1, 0.02, { ...p, delay: 0.06, send: 0.9 });
        break;
      case 'erasekill': this.tone(2400, 3900, 0.07, 'sine', 0.014, { ...p, detune: true, send: 0.6 }); break;
      case 'tp':
        this.tone(220, 1700, 0.13, 'triangle', 0.08, p);
        this.tone(1700, 3400, 0.14, 'sine', 0.025, { ...p, delay: 0.06, send: 0.7 });
        this.noise(0.18, 0.09, 900, { ...p, type: 'bandpass', q: 1.5, sweepTo: 7000, send: 0.3 });
        this.tone(140, 45, 0.18, 'sine', 0.12, { ...p, delay: 0.08 });
        break;
      case 'hit':
        this.music?.duck(0.3, 0.5);
        this.tone(260, 48, 0.2, 'square', 0.06, p);
        this.tone(95, 40, 0.18, 'sine', 0.16, p);
        this.noise(0.12, 0.16, 900, { ...p, type: 'bandpass', q: 1.5 });
        break;
      case 'shield':
        this.fm(1175, 2.76, 3, 0.7, 0.05, { ...p, send: 0.8 });
        this.fm(1760, 2.76, 2, 0.5, 0.03, { ...p, delay: 0.04, send: 0.8 });
        this.noise(0.08, 0.06, 5000, { ...p, type: 'highpass' });
        break;
      case 'graze': {
        // Consecutive near misses climb the ladder; it resets after a breather
        this.grazeN = prev !== undefined && now - prev < 0.7 ? Math.min(LADDER.length - 1, this.grazeN + 1) : 0;
        const f = LADDER[this.grazeN];
        this.tone(f, f * 1.01, 0.09, 'sine', 0.028, { ...p, send: 0.5 });
        this.noise(0.05, 0.03, 7000, { ...p, type: 'highpass' });
        break;
      }
      case 'gun': this.noise(0.05, 0.035, 2600, { ...p, type: 'bandpass', q: 0.8 }); this.tone(420, 120, 0.05, 'square', 0.008, { ...p, detune: true }); break;
      case 'cannon': this.noise(0.22, 0.11, 1100, { ...p, sweepTo: 160 }); this.tone(150, 42, 0.22, 'sine', 0.13, { ...p, detune: true }); break;
      case 'chime': this.fm(311, 1.5, 3, 0.7, 0.03, { ...p, send: 0.7 }); this.fm(440, 1.5, 2, 0.5, 0.016, { ...p, delay: 0.03, send: 0.7 }); break;
      case 'volley': this.tone(520, 180, 0.14, 'sawtooth', 0.022, { ...p, detune: true }); this.noise(0.1, 0.06, 2400, { ...p, type: 'bandpass', q: 1 }); break;
      case 'lvl':
        this.arp([659, 880, 1109, 1319], 0.055, 'triangle', 0.055);
        this.noise(0.5, 0.05, 1200, { type: 'bandpass', q: 1, sweepTo: 8000, send: 0.5 });
        break;
      case 'offer':
        for (const [i, f] of [1319, 1661, 1976, 2637].entries()) this.tone(f, f, 0.6, 'sine', 0.02, { delay: i * 0.04, attack: 0.05, send: 0.9 });
        break;
      case 'pick':
        this.arp([523, 659, 784, 1047], 0.07, 'square', 0.035);
        this.arp([523, 659, 784, 1047], 0.07, 'triangle', 0.05);
        this.tone(1047, 1047, 0.5, 'triangle', 0.04, { delay: 0.28, send: 0.6 });
        break;
      case 'boss':
        this.music?.duck(2, 0.2);
        this.noise(1.2, 0.2, 300, { sweepTo: 2400, send: 0.4 });
        // Air-raid siren over a detuned brass stab
        this.siren();
        this.tone(110, 55, 1.4, 'sawtooth', 0.08, { attack: 0.08, send: 0.3 });
        this.tone(116, 58, 1.4, 'sawtooth', 0.06, { attack: 0.08, send: 0.3 });
        this.tone(55, 40, 1.4, 'sine', 0.14, { attack: 0.05 });
        break;
      case 'bossdown': this.arp([392, 523, 659, 784, 1047], 0.09, 'triangle', 0.06, 0.35); break;
      case 'zap':
        this.noise(0.18, 0.2, 5000, p);
        this.noise(0.05, 0.12, 3000, { ...p, type: 'highpass' });
        this.tone(1200, 200, 0.18, 'square', 0.04, p);
        break;
      case 'warn':
        this.tone(1180, 1180, 0.06, 'square', 0.025, p);
        this.tone(1180, 1180, 0.06, 'square', 0.025, { ...p, delay: 0.12 });
        break;
      case 'freeze':
        // Tape stop down + a long low gong
        this.tone(1400, 120, 0.9, 'sawtooth', 0.035, { send: 0.6 });
        this.tone(110, 108, 2.2, 'sine', 0.12, { attack: 0.01, send: 0.6 });
        this.tone(220, 218, 1.6, 'triangle', 0.04, { send: 0.6 });
        break;
      case 'unfreeze': this.tone(140, 1400, 0.35, 'sawtooth', 0.03, { send: 0.4 }); break;
      case 'meteor':
        this.noise(0.4, 0.15, 1400, p);
        this.tone(1760, 880, 0.25, 'sine', 0.04, { ...p, send: 0.6 });
        this.tone(90, 30, 0.3, 'sine', 0.12, p);
        break;
      case 'over':
        this.noise(2, 0.28, 1800, { sweepTo: 120, send: 0.6 });
        this.tone(440, 55, 2.2, 'sawtooth', 0.06, { send: 0.5 });
        this.tone(330, 41, 2.4, 'sawtooth', 0.05, { send: 0.5 });
        this.tone(60, 22, 2, 'sine', 0.18);
        break;
      case 'start':
        this.tone(110, 440, 0.9, 'sawtooth', 0.04, { attack: 0.3, send: 0.5 });
        this.arp([440, 660, 880, 1320], 0.1, 'triangle', 0.045, 0.6);
        break;
      case 'ui': this.tone(1800, 1600, 0.025, 'square', 0.012); break;
      case 'click': this.tone(880, 1320, 0.07, 'square', 0.022, { send: 0.3 }); this.tone(1320, 1760, 0.09, 'triangle', 0.03, { delay: 0.05, send: 0.4 }); break;
      case 'alarm':
        // Facility klaxon: four alternating square blasts
        for (let i = 0; i < 4; i++) this.tone(i % 2 ? 520 : 660, i % 2 ? 515 : 655, 0.28, 'square', 0.03, { delay: i * 0.3, attack: 0.01, send: 0.4 });
        break;
      case 'rumble':
        this.noise(2.6, 0.22, 220, { send: 0.3 });
        this.tone(48, 36, 2.6, 'sine', 0.16, { attack: 0.6 });
        break;
      case 'reform':
        this.tone(110, 880, 1.6, 'sine', 0.07, { attack: 1.3, send: 0.7 });
        this.tone(165, 1320, 1.6, 'triangle', 0.03, { attack: 1.3, send: 0.7 });
        this.arp([880, 1109, 1319, 1760], 0.08, 'sine', 0.035, 0.5, 1.3);
        break;
      case 'charge':
        this.tone(70, 900, 1.5, 'sawtooth', 0.04, { attack: 1.2, send: 0.5 });
        this.noise(1.5, 0.08, 400, { type: 'bandpass', q: 2, sweepTo: 7000, send: 0.4 });
        break;
      case 'awake':
        this.tone(55, 54, 2.6, 'sine', 0.24, { attack: 0.01 });
        this.fm(220, 1.41, 6, 2.6, 0.06, { send: 0.9 });
        this.fm(554, 2, 3, 2, 0.03, { delay: 0.05, send: 0.9 });
        this.noise(0.8, 0.1, 6000, { type: 'highpass', send: 0.8 });
        break;
      case 'jet':
        this.noise(1.3, 0.2, 500, { type: 'bandpass', q: 0.8, sweepTo: 3200, send: 0.4 });
        this.tone(420, 150, 1.2, 'sawtooth', 0.025, { attack: 0.4, send: 0.3 });
        break;
      case 'saucer':
        for (let i = 0; i < 5; i++) this.tone(i % 2 ? 620 : 440, i % 2 ? 440 : 620, 0.3, 'sine', 0.045, { delay: i * 0.28, attack: 0.05, send: 0.8 });
        break;
      case 'sting':
        this.noise(0.12, 0.2, 5000, { type: 'highpass', send: 0.5 });
        this.tone(220, 210, 0.6, 'sawtooth', 0.05, { send: 0.4 });
        this.tone(233, 222, 0.6, 'sawtooth', 0.04, { send: 0.4 });
        this.tone(55, 40, 0.6, 'sine', 0.16);
        this.noise(0.25, 0.12, 1200);
        break;
    }
  }

  private out(pan: number, send: number) {
    const ac = this.ac!;
    let node: AudioNode = this.sfxBus!;
    if (pan) { const p = ac.createStereoPanner(); p.pan.value = pan; p.connect(this.sfxBus!); node = p; }
    if (send > 0) {
      const s = ac.createGain();
      s.gain.value = send;
      s.connect(this.reverb!);
      const split = ac.createGain();
      split.connect(node); split.connect(s);
      return split;
    }
    return node;
  }

  /** Oscillator with an exponential pitch and volume sweep. */
  private tone(f1: number, f2: number, dur: number, type: OscillatorType, vol: number, o: ToneOpt = {}) {
    const ac = this.ac!, t = ac.currentTime + (o.delay ?? 0), osc = ac.createOscillator(), g = ac.createGain();
    const k = o.detune ? 1 + (rand() - 0.5) * 0.12 : 1, a = o.attack ?? 0.003;
    osc.type = type;
    osc.frequency.setValueAtTime(f1 * k, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2 * k), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, a + 0.01));
    osc.connect(g).connect(this.out(o.pan ?? 0, o.send ?? 0.12));
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  /** Two-operator FM strike: bells, glass and struck metal. */
  private fm(f: number, ratio: number, index: number, dur: number, vol: number, o: ToneOpt = {}) {
    const ac = this.ac!, t = ac.currentTime + (o.delay ?? 0), car = ac.createOscillator(), mod = ac.createOscillator(), idx = ac.createGain(), g = ac.createGain();
    car.frequency.value = f;
    mod.frequency.value = f * ratio;
    idx.gain.setValueAtTime(f * index, t);
    idx.gain.exponentialRampToValueAtTime(f * 0.02, t + dur * 0.7);
    mod.connect(idx).connect(car.frequency);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    car.connect(g).connect(this.out(o.pan ?? 0, o.send ?? 0.2));
    for (const n of [car, mod]) { n.start(t); n.stop(t + dur + 0.05); }
  }

  /** Falling debris: a handful of tiny random clicks after an explosion. */
  private crackle(dur: number, vol: number, pan: number) {
    for (let i = 0; i < 5; i++) this.tone(200 + rand() * 900, 90, 0.025, 'square', vol * 0.25 * (1 - i / 6), { pan, delay: 0.08 + rand() * dur });
  }

  /** Filtered white noise burst, optionally sweeping the filter. */
  private noise(dur: number, vol: number, freq: number, o: { pan?: number; type?: BiquadFilterType; q?: number; sweepTo?: number; send?: number } = {}) {
    const ac = this.ac!, t = ac.currentTime, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = this.noiseBuf;
    src.loop = true;
    src.playbackRate.value = 0.9 + rand() * 0.2;
    f.type = o.type ?? 'lowpass';
    f.frequency.setValueAtTime(freq, t);
    if (o.sweepTo) f.frequency.exponentialRampToValueAtTime(o.sweepTo, t + dur);
    if (o.q) f.Q.value = o.q;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.out(o.pan ?? 0, o.send ?? 0.12));
    src.start(t, rand() * 0.3);
    src.stop(t + dur);
  }

  private arp(notes: number[], step: number, type: OscillatorType, vol: number, tail = 0.16, delay = 0) {
    notes.forEach((f, i) => this.tone(f, f * 1.002, i === notes.length - 1 ? tail * 2 : tail, type, vol, { delay: delay + i * step, send: 0.45 }));
  }

  private siren() {
    const ac = this.ac!, t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(420, t);
    for (let i = 0; i < 2; i++) {
      o.frequency.linearRampToValueAtTime(840, t + 0.45 + i * 0.9);
      o.frequency.linearRampToValueAtTime(420, t + 0.9 + i * 0.9);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.04, t + 0.1);
    g.gain.setValueAtTime(0.04, t + 1.5);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.9);
    o.connect(g).connect(this.out(0, 0.5));
    o.start(t);
    o.stop(t + 2);
  }
}
