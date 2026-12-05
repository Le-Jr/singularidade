// Procedural soundtrack: a 132 BPM step sequencer in A minor (Am · F · G · Em) whose layers follow the run.
// Menu: only the pad. Each threat tier adds kick, bass, hats and an echoing arpeggio; a boss adds snare,
// a harsher lead and an open filter. Low life adds a heartbeat and muffles the mix; time stop muffles it further.
// Scheduled with a look-ahead timer so timing stays tight even when frames drop.

export interface MusicMood {
  /** false on the menu, pause and game over. */
  playing: boolean;
  /** 0..3, grows with the threat tier. */
  level: number;
  boss: boolean;
  /** 0..1, how close Omega is to dying. */
  danger: number;
  frozen: boolean;
  over: boolean;
}

const BPM = 132, STEP = 60 / BPM / 4, LOOKAHEAD = 0.14;
/** Chord tones in semitones from A, one chord per bar. */
const CHORDS = [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -2, 2]];
/** Bass line per 16th step: offset in the chord (0 root, 1 third, 2 fifth) and octave, -1 = rest. */
const BASS: [number, number][] = [[0, 0], [-1, 0], [0, 0], [0, 1], [-1, 0], [0, 0], [2, 0], [-1, 0], [0, 0], [-1, 0], [0, 1], [0, 0], [-1, 0], [2, 0], [1, 0], [2, 0]];
const ARP = [0, 1, 2, 1, 2, 0, 1, 2, 0, 2, 1, 2, 0, 1, 2, 1];
const hz = (semi: number, oct: number) => 55 * Math.pow(2, semi / 12 + oct);

export class Music {
  private ac: AudioContext;
  private bus: GainNode;
  private filter: BiquadFilterNode;
  private reverb: AudioNode;
  private delay: DelayNode;
  private noise: AudioBuffer;
  private mood: MusicMood = { playing: false, level: 0, boss: false, danger: 0, frozen: false, over: false };
  private muted = false;
  private next = 0;
  private step = 0;
  private padUntil = 0;

  constructor(ac: AudioContext, master: AudioNode, reverb: AudioNode) {
    this.ac = ac;
    this.reverb = reverb;
    this.filter = ac.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 18000;
    this.bus = ac.createGain();
    this.bus.gain.value = 0;
    this.bus.connect(this.filter).connect(master);
    // Dotted-eighth echo for the arpeggio
    this.delay = ac.createDelay(1);
    this.delay.delayTime.value = STEP * 3;
    const fb = ac.createGain(), wet = ac.createGain();
    fb.gain.value = 0.35; wet.gain.value = 0.5;
    this.delay.connect(fb).connect(this.delay);
    this.delay.connect(wet).connect(this.bus);
    const len = ac.sampleRate * 0.5;
    this.noise = ac.createBuffer(1, len, ac.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.next = ac.currentTime + 0.1;
    setInterval(() => this.tick(), 25);
  }

  setMuted(m: boolean) { this.muted = m; this.applyMix(); }

  setMood(m: MusicMood) {
    const o = this.mood;
    if (o.playing === m.playing && o.level === m.level && o.boss === m.boss && o.frozen === m.frozen && o.over === m.over
      && Math.abs(o.danger - m.danger) < 0.05) return;
    this.mood = { ...m };
    this.applyMix();
  }

  private applyMix() {
    const m = this.mood, t = this.ac.currentTime;
    const vol = this.muted || m.over ? 0 : m.playing ? 0.55 : 0.3;
    this.bus.gain.setTargetAtTime(vol, t, m.over ? 0.6 : 0.25);
    const cut = m.frozen ? 500 : m.danger > 0.5 ? 1400 : 18000;
    this.filter.frequency.setTargetAtTime(cut, t, 0.15);
  }

  private tick() {
    const ac = this.ac;
    if (ac.state !== 'running') return;
    // A throttled background tab can fall behind: skip ahead instead of firing a burst of late notes
    if (this.next < ac.currentTime) this.next = ac.currentTime + 0.05;
    while (this.next < ac.currentTime + LOOKAHEAD) {
      this.play(this.step, this.next);
      this.next += STEP;
      this.step = (this.step + 1) % 64;
    }
  }

  private play(step: number, t: number) {
    const m = this.mood, s16 = step % 16, chord = CHORDS[(step / 16) | 0];
    if (this.muted || m.over) return;
    // Pad: one long chord per bar
    if (s16 === 0 && t >= this.padUntil - 0.01) {
      for (const n of chord) for (const det of [-6, 6]) this.osc('sawtooth', hz(n, 2), t, STEP * 16, 0.012, { attack: 0.5, cutoff: m.boss ? 1400 : 800, detune: det });
      this.padUntil = t + STEP * 16;
    }
    if (!m.playing) return;
    const L = m.level, boss = m.boss;
    // Kick: four on the floor from tier 1, double-time pickups during bosses
    if (L >= 1 && (s16 % 4 === 0 || (boss && s16 === 14))) this.kick(t);
    // Hats: offbeat 8ths, then 16ths
    if (s16 % 4 === 2 || (L >= 2 && s16 % 2 === 1)) this.hat(t, s16 % 4 === 2 ? 0.035 : 0.016);
    // Snare on 2 and 4 during bosses and the last tier
    if ((boss || L >= 3) && (s16 === 4 || s16 === 12)) this.snare(t);
    // Bass
    const b = BASS[s16];
    if (L >= 1 && b[0] >= 0) this.osc(boss ? 'square' : 'sawtooth', hz(chord[b[0]], b[1]), t, STEP * 0.9, boss ? 0.045 : 0.055, { cutoff: boss ? 1600 : 900, envCut: true });
    // Arpeggio with echo
    if (L >= 2 || boss) {
      const n = chord[ARP[s16]];
      this.osc(boss ? 'sawtooth' : 'square', hz(n, boss ? 4 : 3 + (s16 >= 8 ? 1 : 0)), t, STEP * 0.8, boss ? 0.014 : 0.011, { cutoff: boss ? 3500 : 2400, echo: true });
    }
    // Heartbeat when close to death
    if (m.danger > 0.5 && (s16 === 0 || s16 === 3)) this.osc('sine', s16 === 0 ? 62 : 55, t, 0.16, 0.16 * m.danger, { pitchDrop: 0.6 });
  }

  private osc(type: OscillatorType, f: number, t: number, dur: number, vol: number,
    o: { attack?: number; cutoff?: number; detune?: number; envCut?: boolean; echo?: boolean; pitchDrop?: number } = {}) {
    const ac = this.ac, osc = ac.createOscillator(), g = ac.createGain(), flt = ac.createBiquadFilter();
    osc.type = type;
    osc.frequency.setValueAtTime(f, t);
    if (o.pitchDrop) osc.frequency.exponentialRampToValueAtTime(f * o.pitchDrop, t + dur);
    if (o.detune) osc.detune.value = o.detune;
    flt.type = 'lowpass';
    const cut = o.cutoff ?? 4000;
    flt.frequency.setValueAtTime(cut, t);
    if (o.envCut) { flt.frequency.setValueAtTime(cut * 1.8, t); flt.frequency.exponentialRampToValueAtTime(cut * 0.35, t + dur); flt.Q.value = 7; }
    const a = o.attack ?? 0.005;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + a);
    g.gain.setValueAtTime(vol, t + Math.max(a, dur * 0.6));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + (o.attack ? 0.4 : 0.02));
    osc.connect(flt).connect(g).connect(this.bus);
    if (o.echo) { g.connect(this.delay); g.connect(this.reverb); }
    osc.start(t);
    osc.stop(t + dur + 0.5);
  }

  private kick(t: number) {
    const ac = this.ac, o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g).connect(this.bus);
    o.start(t);
    o.stop(t + 0.25);
  }

  private hat(t: number, vol: number) { this.burst(t, 0.035, vol, 'highpass', 7500); }

  private snare(t: number) {
    this.burst(t, 0.16, 0.09, 'bandpass', 1900);
    this.osc('triangle', 190, t, 0.08, 0.05, { pitchDrop: 0.6 });
  }

  private burst(t: number, dur: number, vol: number, type: BiquadFilterType, freq: number) {
    const ac = this.ac, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = this.noise;
    f.type = type;
    f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.bus);
    src.start(t, Math.random() * 0.3);
    src.stop(t + dur);
  }
}
