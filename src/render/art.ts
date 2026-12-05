// Hand-authored pixel clusters: '.' is transparent; each character is one pixel.
// `glow` lists emissive characters (eyes, visors, engines): textures.ts bakes them into an additive halo
// so enemies stay readable in the dark arena, 20 Minutes Till Dawn style. `alt` is a second animation frame;
// `frames` (when present) replaces rows/alt with a full animation strip.
export interface PixelArt { rows: string[]; pal: Record<string, string>; glow?: string; alt?: string[]; frames?: string[][] }

/** Second frame that only changes the bottom rows (legs, treads, hems). */
const legs = (rows: string[], bottom: string[]) => [...rows.slice(0, rows.length - bottom.length), ...bottom];
/** Second frame that swaps two characters everywhere (tread scroll, blinking lights). */
const swap = (rows: string[], a: string, b: string) => rows.map(r => [...r].map(c => (c === a ? b : c === b ? a : c)).join(''));

// Keep the 12×16 footprint: clones, ghosts and the player share this origin.
// Omega: a serene, luminous blue being floating with pointed feet, blank white eyes and a gold Ω mark
// on the forehead. Two "electrons" orbit him on a tilted ellipse, passing in front of and behind the body.
const OMEGA_HEAD = [
  '....kkkk....',
  '...kBooBk...',
  '...kebbek...',
  '...kbBBbk...',
  '....kddk....',
];
const OMEGA_TORSO = ['..kkbBBbkk..', '.kbBBwwBBbk.', '.kbkbBBbkbk.'];
const OMEGA_LEGS = ['..kbbkkbbk..', '..kbdkkdbk..', '...kbkkbk...', '...kwkkwk...', '....k..k....'];
/** Rows 8–10 for each arm pose of the breathing cycle: hands at the sides, drifting out, open palms. */
const ARMS = {
  down: ['.kbkdBBdkbk.', '.kBkdbbdkBk.', '.kwkttttkwk.'],
  mid: ['.kbkdBBdkbk.', '.kBkdbbdkBk.', 'kw.kttttk.wk'],
  open: ['kbkkdBBdkkbk', 'wk.kdbbdk.kw', '...kttttk...'],
};
/** Casting the beam: the right arm reaches forward (WorldView flips him toward the aim). */
const OMEGA_CAST = [
  ...OMEGA_HEAD,
  '..kkbBBbkkkk',
  '.kbBBwwBBBBw',
  '.kbkbBBbkkkk',
  '.kbkdBBdk...',
  '.kBkdbbdk...',
  '.kwkttttk...',
  ...OMEGA_LEGS,
];

/** Draws the two orbiting electrons (bright head + dim trail) for frame f of n. Behind the body they hide. */
function orbit(rows: string[], f: number, n: number): string[] {
  const g = rows.map(r => [...r.padEnd(12, '.')]);
  const put = (a: number, ch: string) => {
    const x = Math.round(5.5 + Math.cos(a) * 5.6), y = Math.round(8 + Math.sin(a) * 2.6 - Math.cos(a) * 3.2);
    if (x < 0 || x > 11 || y < 0 || y > 15) return;
    const front = Math.sin(a) > 0;
    if (front || g[y][x] === '.') g[y][x] = ch;
  };
  for (const off of [0, Math.PI]) {
    const a = (f / n) * Math.PI * 2 + off;
    put(a - 0.5, 'S');
    put(a, 's');
  }
  return g.map(r => r.join(''));
}

const POSES: (keyof typeof ARMS)[] = ['down', 'down', 'down', 'mid', 'open', 'open', 'open', 'open', 'mid', 'down', 'down', 'down'];
/** Idle frames, then cast frames, in PLAYER.frames. */
export const PLAYER_IDLE = POSES.length;
export const PLAYER_CAST = 4;

const IDLE_FRAMES = POSES.map((pose, f) => {
  const rows = [...OMEGA_HEAD, ...OMEGA_TORSO, ...ARMS[pose], ...OMEGA_LEGS];
  // The forehead mark breathes with the pose; the toes glow brighter when the palms open
  if (pose === 'open') rows[14] = '...kekkek...';
  return orbit(rows, f, PLAYER_IDLE);
});
const CAST_FRAMES = [0, 1, 2, 3].map(f => {
  const rows = [...OMEGA_CAST];
  if (f % 2) rows[6] = '.kbBBwwBBBBe';
  return orbit(rows, f * 3, PLAYER_IDLE);
});

export const PLAYER: PixelArt = {
  rows: IDLE_FRAMES[0],
  frames: [...IDLE_FRAMES, ...CAST_FRAMES],
  pal: {
    k: '#0b2346', d: '#1f5fb8', b: '#3d8cf0', B: '#86c8ff', w: '#e6f6ff', e: '#ffffff',
    o: '#ffd25e', t: '#0a1730', s: '#eefaff', S: '#5aa8ff',
  },
  glow: 'ewosS',
};

/** The human before the accident: a researcher in a lab coat (cutscene only). Faces right. */
const HUMAN = ['..kkkk..', '.khhhhk.', '.kssssk.', '.kgssgk.', '..kssk..', '.kwwwwk.', 'kwWwwWwk', 'kswwwwsk', '.kwwwwk.', '.kpkkpk.', '.kp..pk.', '.kk..kk.'];
export const HUMAN_ART: PixelArt = {
  rows: HUMAN,
  alt: legs(HUMAN, ['..kppk..', '..kppk..', '..kkkk..']),
  pal: { k: '#1a1a24', h: '#3a2a20', s: '#d8a884', g: '#9fd8ff', w: '#c9d2dc', W: '#ffffff', p: '#2c3348' },
};

// Humanoids face right; WorldView flips them toward Omega.
const SOLDIER = [
  '...kkkk...',
  '..kGGGgk..',
  '.kGGgggGk.',
  '.kkvvvvkk.',
  '..ksSssk..',
  '.kgGGgkkkk',
  'kgGggkMMMm',
  'kgkgggkkkk',
  '.kbbbbk...',
  '.kgk.kgk..',
  '.kkk.kkk..',
];
const AGENT = [
  '..kkkk...',
  '.khhhhk..',
  '.khssskk.',
  '.kcLccck.',
  '..ksssk..',
  '.kbwrwbk.',
  'kbbwrwbbk',
  'kskbrbkMM',
  '..kbbbk..',
  '..kbkbk..',
  '.kkk.kkk.',
];
const MASON = [
  '....k....',
  '...kPk...',
  '..kPPPk..',
  '.kPpppPk.',
  '.kpkkkpk.',
  'kpkekekpk',
  '.kpkkkpk.',
  '.kPyWyPk.',
  'kPppyppPk',
  'kPpppppPk',
  'kppPpPppk',
  'kkkkkkkkk',
];
const TANK = [
  '.kkkkkkkkkkkkkk.',
  'ktTkggggggggkTtk',
  'kTtkgGGGGGGgktTk',
  'ktTkgGkkkkGgkTtk',
  'kTtkgkgsGgkgktTk',
  'ktTkgkGGGgkgkTtk',
  'kTtkgGkkkkGgktTk',
  'ktTkgggddgggkTtk',
  'kTtkgggggggykTtk',
  'ktTkdggggggykTtk',
  '.kkkkkkkkkkkkkk.',
];
const JET = [
  '......kk........',
  '.....kGk........',
  'kk..kGgk........',
  'krkkGggkkkkkk...',
  'fFgGGGGGccGGGGkk',
  'krkkgggkkkkkk...',
  'kk..kggk........',
  '.....kgk........',
  '......kk........',
];
const ALIEN = [
  '.....kkkk.....',
  '....kaAAak....',
  '...kaeAAeak...',
  '..kkvvvvvvkk..',
  '.kvVVVVVVVVvk.',
  'kvvlvvLvvlvvvk',
  '..kkvvvvvvkk..',
  '....kbbbbk....',
];

export const ENEMY_ART: Record<string, PixelArt> = {
  soldier: {
    rows: SOLDIER,
    alt: legs(SOLDIER, ['..kgkgk...', '..kkkkk...']),
    pal: { k: '#141a12', g: '#4a5a32', G: '#7f9450', v: '#ff6a2a', s: '#a87a5c', S: '#d8a884', M: '#6d7078', m: '#c9ccd2', b: '#3a3226' },
    glow: 'v',
  },
  agent: {
    rows: AGENT,
    alt: legs(AGENT, ['..kbbbk..', '..kkkk...']),
    pal: { k: '#0e0e18', h: '#2a2938', s: '#c5a291', c: '#151522', L: '#ffffff', b: '#2c2e44', w: '#d8d2d8', r: '#e0405a', M: '#8a8f9e' },
    glow: 'Lr',
  },
  mason: {
    rows: MASON,
    alt: legs(MASON, ['.kpPpPpk.', '.kkkkkkk.']),
    pal: { k: '#1d1226', p: '#4a2d58', P: '#8a5a9a', e: '#ff6aa0', y: '#c49b45', W: '#fff0b0' },
    glow: 'eW',
  },
  tank: {
    rows: TANK,
    alt: swap(TANK, 't', 'T'),
    pal: { k: '#14181e', t: '#33373d', T: '#6c7074', g: '#4c5638', G: '#86925f', d: '#9a6a44', s: '#e8d27a', y: '#ffe08a' },
    glow: 'y',
  },
  jet: {
    rows: JET,
    alt: JET.map(r => r.replace('fF', 'Ff')),
    pal: { k: '#1a1d2c', g: '#4e566e', G: '#a4aaba', r: '#ff6a58', c: '#8ff0ff', f: '#ffb23e', F: '#fff1c0' },
    glow: 'rcfF',
  },
  alien: {
    rows: ALIEN,
    alt: swap(ALIEN, 'l', 'L'),
    pal: { k: '#10222a', a: '#3f8f74', A: '#a7e6bd', e: '#e8ff7a', v: '#4a4a62', V: '#9594ac', l: '#7dffb0', L: '#2a5a4a', b: '#6dffa8' },
    glow: 'elb',
  },
  // Pointing right; the pivot is column 4, row 2 (see MISSILE_ORIGIN).
  missile: {
    rows: ['kk.......', 'FfmmmmMrr', 'fFMMMMMrr', 'kk.......'],
    alt: ['kk.......', 'fFmmmmMrr', 'FfMMMMMrr', 'kk.......'],
    pal: { k: '#252638', f: '#ffb23e', F: '#fff1c0', m: '#737889', M: '#bcc1cc', r: '#ff5665' },
    glow: 'fFr',
  },
};
export const MISSILE_ORIGIN = { x: 4 / 9, y: 2 / 4 };

/** Distinct 16×16 silhouettes; all retain the same boss anchor and scale. */
export const BOSS_ROWS: string[][] = [
  // Aegis: swept hair, high collar, epaulettes and split military cloak.
  [
    '.....kkkkkk.....', '....khhhhhhk....', '....hHHhhhkk....',
    '....kseesSk.....', '.....ksSsk......', '...kkkSSkkk.....',
    '..kcCaCCaCck....', '.kcCCCaCCCCck...', '.kcCCCaaCCCck...',
    '.kcSCaaaaCSck...', '.kcSCccccCSck...', '.kcskllllksck...',
    '.kccklkkklcck...', '.kccklkklkcck...', '..kkklkklkkk....',
    '....kbbkkbbk....',
  ],
  // Volt: winged crown, asymmetric hair and a tapered storm mantle.
  [
    '..ak..aa..ka....', '...ahhHHhha.....', '...khHHHHhhk....',
    '...khseesShk....', '....hksSshhk....', '..kcckSSkCcck...',
    '.kcCCCaCCCCCCk..', 'kcCCkCaaCkCCCck.', 'kccksCaaCskccck.',
    '.kcksCCCCskcck..', '..k.kCaCCk.ck...', '....klCClk......',
    '...kcllllc.k....', '..kccklklcck....', '...kkblkbkk.....',
    '....kbbkbbk.....',
  ],
  // Titan: heavy neck, oversized shoulders, glowing cracks and bare fists.
  [
    '.....kkkkkk.....', '....khHHhhhk....', '....kseesSsk....',
    '....ksSSSssk....', '.....ksSSsk.....', '..kkkCSSCCkkk...',
    '.kCCCaCCCaCCCk..', 'kCCaCCaaCCCaCCk.', 'kCCaCCaaCCCaCCk.',
    'kSSkCCaaCCCkSSk.', 'kSSkkCCCCkkkSSk.', '.kk.kllllk..kk..',
    '....klkklk......', '...kllkkllk.....', '...kllkkllk.....',
    '..kbbbkkbbbk....',
  ],
  // Sentinel: antennae, enclosed visor, angular armor and thruster boots.
  [
    '....a......a....', '....kCkkkkCk....', '....kCHHHCk.....',
    '....kaaaaak.....', '....kCCCCCk.....', '.....kCCk.......',
    '..kkCCaaCCkk....', '.kCCHCaaCHCCk...', 'kCCkCCaaCCkCCk..',
    'kSCkCCaaCCkCSk..', 'kSSkkCCCCkkSSk..', '.kk.kllllk.kk...',
    '....klkklk......', '....klkklk......', '...kCbkkbCk.....',
    '...kaakkkaak....',
  ],
];

/** Emissive characters per boss: eyes everywhere, plus Titan's cracks and Sentinel's visor/thrusters. */
export const BOSS_GLOW = ['e', 'ea', 'ea', 'ea'];

/** Material ramps: outline, hair, highlight, skin, light, eyes, cloak, armor, core, hands, legs, boots. */
export const BOSS_PALETTES: Record<string, string>[] = [
  { k: '#172b32', h: '#284b4b', H: '#648779', s: '#b68a72', S: '#e0b49a', e: '#b5e8dc', c: '#293c43', C: '#467d72', a: '#c9a269', l: '#294c4c', b: '#383039' },
  { k: '#281e40', h: '#b79b63', H: '#e3c991', s: '#bc9398', S: '#e6bfaf', e: '#e3e0ff', c: '#3c2d5a', C: '#81699c', a: '#c6c1ec', l: '#514167', b: '#342a49' },
  { k: '#351e2b', h: '#482737', H: '#79404c', s: '#a04f50', S: '#cd7867', e: '#f4c58b', c: '#63313e', C: '#a65352', a: '#e5a36f', l: '#66363f', b: '#402733' },
  { k: '#23283d', h: '#566178', H: '#c6cfdf', s: '#8494ac', S: '#ced4e1', e: '#a6e4e8', c: '#414b66', C: '#899bb7', a: '#8fd7de', l: '#546078', b: '#32394f' },
];

// 8×8 HUD icons (DOM, rasterized by src/ui/icons.ts). One per evolution id, plus HUD glyphs.
const GOLD = { y: '#c98f2a', Y: '#ffd25e', W: '#fff6d6' };
const HEART_ROWS = ['.rr..rr.', 'rWRrrRRr', 'rRRRRRRr', 'rRRRRRRr', '.rRRRRr.', '..rRRr..', '...rr...', '........'];

export const ICON_ART: Record<string, PixelArt> = {
  beam: { rows: ['.......Y', '......YW', '.....YW.', '....YW..', '...YW...', '..YW....', '.yy.....', 'yy......'], pal: GOLD },
  erase: {
    rows: ['..vvvv..', '.vVVVVv.', 'vVkkkkVv', 'vVkkkkVv', 'vVkkkkVv', 'vVkkkkVv', '.vVVVVv.', '..vvvv..'],
    pal: { v: '#5a3c9e', V: '#9b7bff', k: '#0c0a12' },
  },
  tp: { rows: ['........', '....W...', '....WW..', 'y.Y.WWW.', 'y.Y.WWWW', 'y.Y.WWW.', '....WW..', '....W...'], pal: GOLD },
  time: {
    rows: ['dddddddd', '.cYYYYc.', '..cYYc..', '...cc...', '...cc...', '..cYYc..', '.cYYYYc.', 'dddddddd'],
    pal: { d: '#c98f2a', c: '#9be8ff', Y: '#ffd25e' },
  },
  clone: { rows: ['.YY..yy.', '.YY..yy.', 'YYYYyyyy', '.YY..yy.', '.YY..yy.', '.Y.Y.y.y', '.Y.Y.y.y', '........'], pal: GOLD },
  meteor: { rows: ['y.......', '.y......', '..y.....', '...y.Y..', '....YWY.', '...YWWWY', '....YWY.', '.....Y..'], pal: GOLD },
  phase: {
    rows: ['.cccccc.', 'cCCCCCCc', 'cCWCCCCc', 'cCCCCCCc', 'cCCCCCCc', '.cCCCCc.', '..cCCc..', '...cc...'],
    pal: { c: '#3a8fb0', C: '#9be8ff', W: '#ffffff' },
  },
  bolts: { rows: ['..yYWW..', '........', 'yYWW....', '........', '..yYWW..', '........', 'yYWW....', '........'], pal: GOLD },
  aura: {
    rows: ['..e..e..', 'e.oooo.e', '.oYYYYo.', '.oYWWYo.', '.oYWWYo.', '.oYYYYo.', 'e.oooo.e', '..e..e..'],
    pal: { e: '#ff5a3c', o: '#ff8a3c', Y: '#ffd25e', W: '#fff6d6' },
  },
  body: { rows: HEART_ROWS, pal: { r: '#c98f2a', R: '#ffd25e', W: '#fff6d6' } },
  regen: {
    rows: ['..gGGg..', '..gGGg..', 'gggGGggg', 'GGGWWGGG', 'GGGWWGGG', 'gggGGggg', '..gGGg..', '..gGGg..'],
    pal: { g: '#3fae6a', G: '#9dffbf', W: '#ffffff' },
  },
  heart: { rows: HEART_ROWS, pal: { r: '#b0182a', R: '#ff3b5c', W: '#ffd0d8' } },
  skull: {
    rows: ['..wwww..', '.wwwwww.', 'wwwwwwww', 'wkkwwkkw', 'wkkwwkkw', 'wwwkkwww', '.wwwwww.', '.wdwdwd.'],
    pal: { w: '#f1e8d4', k: '#0c0a12', d: '#8a7fa0' },
  },
  star: { rows: ['...yy...', '...YY...', 'yyYWWYyy', '.yYWWYy.', '..yYYy..', '.yY..Yy.', '.y....y.', '........'], pal: GOLD },
};
