// Best score in localStorage. Private windows or blocked storage must not break the game.
const KEY = 'singularidade_best';

export function loadBest(): number {
  try { return Number(localStorage.getItem(KEY)) || 0; } catch { return 0; }
}

export function saveBest(score: number) {
  try { localStorage.setItem(KEY, String(score)); } catch { /* ignore */ }
}

export interface Settings { sfx: boolean; music: boolean; storySeen: boolean }
const SETTINGS = 'singularidade_settings';

export function loadSettings(): Settings {
  const def: Settings = { sfx: true, music: true, storySeen: false };
  try { return { ...def, ...JSON.parse(localStorage.getItem(SETTINGS) ?? '{}') }; } catch { return def; }
}

export function saveSettings(s: Settings) {
  try { localStorage.setItem(SETTINGS, JSON.stringify(s)); } catch { /* ignore */ }
}
