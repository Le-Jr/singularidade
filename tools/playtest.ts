// Automated visual playtest: drives the real game in headless Chromium and saves screenshots to .playtest/.
// Usage: npm run dev (other terminal), then npm run playtest [-- http://localhost:5173/]
// Needs a local Chromium/Chrome; set CHROME_PATH if it is not at a standard location.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { chromium, type Page } from 'playwright-core';

const url = process.argv[2] ?? 'http://localhost:5173/';
const out = '.playtest';
const candidates = [process.env.CHROME_PATH, '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
const executablePath = candidates.find(p => p && existsSync(p));
if (!executablePath) throw new Error('No Chromium found. Set CHROME_PATH.');
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ executablePath, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors: string[] = [];
const watch = (p: Page) => {
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
};
/** Evaluates `expr` in the page with `g` = the debug handle exposed by GameScene (g.state is the GameState). */
const game = (p: Page, expr: string) => p.evaluate(`(g => (${expr}))(window.__singularidade)`);
const shot = (p: Page, name: string) => p.screenshot({ path: `${out}/${name}.png` });

// Desktop run
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
watch(page);
await page.goto(url);
await page.waitForTimeout(1200);
await shot(page, '01-menu');
await page.click('#ctlBtn');
await page.waitForTimeout(150);
await shot(page, '01a-controls');
await page.click('#ctlBack');
// First "Jogar" plays the story cutscene: one screenshot per shot, then Esc skips straight into the run
await page.click('#startBtn');
const cuts: [string, number][] = [['base', 3], ['camara', 3.4], ['falha', 4.2], ['desfeito', 1.9], ['reforma', 2.6], ['reforma', 4.9], ['olhos', 1.8], ['medo', 2.9], ['exercitos', 4.4], ['herois', 3.6], ['titulo', 2.5]];
for (const [i, [name, t]] of cuts.entries()) {
  await game(page, `g.cut.seekShot('${name}', ${t})`);
  await page.waitForTimeout(350);
  await shot(page, `01b-cut-${String(i + 1).padStart(2, '0')}-${name}`);
}
await page.keyboard.press('Escape');
await page.waitForTimeout(100);
if (!(await game(page, 'g.running'))) errors.push('Esc did not skip the cutscene into a run');
await page.mouse.move(900, 300);
await page.keyboard.down('d');
await page.waitForTimeout(1000);
await page.keyboard.up('d');
await page.mouse.down();
await page.waitForTimeout(700);
await shot(page, '02-beam');
await page.mouse.up();
await page.keyboard.press(' ');
await page.waitForTimeout(50);
await shot(page, '03-erase');
// Fast-forward to the first hero with every unlockable power
await game(page, 'Object.assign(g.state.up, { time: 1, clones: 2, meteor: 2, phase: 1 }), Object.assign(g.state.lv, { time: 1, clone: 2, meteor: 2, phase: 1, beam: 1, aura: 4, regen: 2 }), g.state.P.max = g.state.P.hp = 1e9, g.state.t = 69.5');
await page.waitForTimeout(1300);
await shot(page, '04a-cutin');
await page.waitForTimeout(4200);
await shot(page, '04-boss');
await page.keyboard.press('q');
await page.waitForTimeout(300);
await shot(page, '05-timestop');
await game(page, "g.state.pendingUp = 1, g.state.upDelay = 0, g.state.upReason.push('Playtest')");
await page.waitForTimeout(500);
await shot(page, '06-upgrade');
await page.keyboard.press('1');
await game(page, 'g.state.P.max = 1000, g.state.P.hp = 1, g.state.P.inv = 0, g.state.up.phase = 0');
await page.waitForTimeout(5000);
await shot(page, '07-over');
const stats = await game(page, '({ t: g.state.t, kills: g.state.kills, over: g.state.over, fps: Math.round(g.game.loop.actualFps) })');
// Back to the title from the game-over screen; the story is not replayed on the next "Jogar"
await page.click('#menuBtn');
await page.waitForTimeout(400);
await shot(page, '07b-title-again');
if (await page.isHidden('#menu')) errors.push('MENU on the game-over screen did not open the title');
await page.click('#startBtn');
await page.waitForTimeout(100);
if (!(await game(page, 'g.running')) || (await page.isVisible('#cutOv'))) errors.push('second "Jogar" should start a run without the cutscene');

// Phone run (touch controls), landscape
const phone = await (await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })).newPage();
watch(phone);
await phone.goto(url);
await phone.waitForTimeout(800);
await shot(phone, '08-mobile-menu');
await phone.tap('#startBtn');
await phone.waitForTimeout(300);
await game(phone, "g.cut.seekShot('olhos', 2.5)");
await phone.waitForTimeout(400);
await shot(phone, '08b-mobile-cut');
await phone.tap('#cutSkip');
await phone.waitForTimeout(2000);
await game(phone, 'g.state.up.time = 1, Object.assign(g.state.lv, { time: 1, aura: 2 })');
await phone.tap('#mErase');
await phone.waitForTimeout(600);
await shot(phone, '09-mobile');
await game(phone, "g.state.pendingUp = 1, g.state.upDelay = 0, g.state.upReason.push('Playtest')");
await phone.waitForTimeout(500);
await shot(phone, '10-mobile-upgrade');
await phone.tap('.upc');
// Turning the phone upright shows the rotate screen and pauses the run
await phone.setViewportSize({ width: 390, height: 844 });
await phone.waitForTimeout(400);
await shot(phone, '11-mobile-portrait');
if (!(await game(phone, 'g.paused'))) errors.push('run did not pause when the phone turned upright');
await phone.setViewportSize({ width: 844, height: 390 });
await phone.waitForTimeout(400);
const fitW = await phone.evaluate(() => [document.getElementById('game')!.clientWidth, document.getElementById('stage')!.clientWidth]);
if (Math.abs(fitW[0] - fitW[1]) > 2) errors.push(`canvas ${fitW[0]}px wide in a ${fitW[1]}px stage after rotating back`);
await shot(phone, '12-mobile-back');

// Contact sheet of the actual runtime atlases, enlarged with nearest-neighbor.
const sprites = await page.evaluate(() => {
  const scene = (window as any).__singularidade;
  const cells: [string, string, number][] = [['omega', 'Ômega', 6], ['omega', 'Voo', 13], ['omega', 'Raio', 53], ['omega', 'Apagar', 67], ['soldier', 'Soldado', 2], ['agent', 'Agente', 9], ['mason', 'Maçom', 9], ['tank', 'Tanque', 0],
    ['jet', 'Caça', 0], ['alien', 'Alien', 0], ['missile', 'Míssil', 3], ['turret', 'Torre', 3], ['boss0', 'Égide', 0], ['boss1', 'Valquíria', 9], ['boss2', 'Titã', 9], ['boss3', 'Sentinela', 9]];
  const canvas = document.createElement('canvas');
  canvas.width = 1280; canvas.height = 1200;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#16121e'; ctx.fillRect(0, 0, 1280, 1200);
  cells.forEach(([key, label, frame], i) => {
    const f = scene.textures.getFrame('fig:' + key, frame), z = f.width > 40 ? 4 : 6, x = (i % 4) * 320, y = Math.floor(i / 4) * 300;
    ctx.drawImage(f.source.image, f.cutX, f.cutY, f.width, f.height, x + (320 - f.width * z) / 2, y + (270 - f.height * z) / 2, f.width * z, f.height * z);
    ctx.fillStyle = '#f1e8d4'; ctx.font = '16px monospace'; ctx.textAlign = 'center';
    ctx.fillText(label, x + 160, y + 285);
  });
  return canvas.toDataURL('image/png').split(',')[1];
});
writeFileSync(`${out}/13-sprites.png`, Buffer.from(sprites, 'base64'));

await browser.close();
console.log('stats', JSON.stringify(stats));
console.log(`screenshots in ${out}/`);
if (errors.length) {
  console.error('console errors:\n' + errors.join('\n'));
  process.exit(1);
}
