// docs/REVIEW_BACKLOG.md 1 and 2: up / down buttons for menus on a touch screen, and a second tab that can save again once the
// first one is closed, without ever writing over a newer save unasked.
import { launch, check, failCount } from './harness.mjs';
const h = await launch();
const { page } = h;

// ------------------------------------------------------------------ touch
const rects = () => page.evaluate(() => {
  const r = (e) => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, r: b.right, b: b.bottom, on: getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' }; };
  const all = [...document.querySelectorAll('#touch-ui > div')].filter((e) => r(e).on);
  return { up: r(document.querySelector('[data-menu="up"]')), down: r(document.querySelector('[data-menu="down"]')), canvas: r(document.querySelector('canvas')), others: all.filter((e) => !e.dataset.menu).map(r), w: innerWidth, h: innerHeight };
});
const hits = (a, b) => a.x < b.r - 0.5 && b.x < a.r - 0.5 && a.y < b.b - 0.5 && b.y < a.b - 0.5;
const press = async (which) => { const l = page.locator(`#touch-ui [data-menu="${which}"]`); await l.dispatchEvent('pointerdown'); await h.sleep(90); await l.dispatchEvent('pointerup'); await h.sleep(90); };
const cursor = () => h.ev(() => window.__ff.game.scene.getScene('Menu').cursor);
await page.setViewportSize({ width: 844, height: 390 });
await h.open('scene=game&map=village&spawn=start&touch=1&seed=424242'); await h.sleep(900);
await h.ev(async () => { const { ITEMS } = await import('/src/data/items.js'); window.__ff.S.flags.introDone = true; for (const k of Object.keys(ITEMS).slice(0, 30)) window.__ff.S.inv[k] = 1; });
const play = await rects();
check('no up / down buttons while playing', !play.up.on && !play.down.on, JSON.stringify(play.up));
for (const [w, hh, name] of [[844, 390, 'a wide phone'], [667, 375, 'a 16:9 phone'], [740, 360, 'a phone just wider than the picture'], [1024, 768, 'a tablet']]) {
  await page.setViewportSize({ width: w, height: hh }); await h.sleep(400);
  const before = (await rects()).canvas;
  await h.ev(() => window.__ff.game.scene.getScene('Game').openMenu(0)); await h.sleep(500);
  const r = await rects();
  const clear = [r.up, r.down].every((b) => b.on && b.x >= 0 && b.b <= r.h && !hits(b, r.canvas) && r.others.every((o) => !hits(b, o))) && !hits(r.up, r.down) && r.canvas.r <= r.w + 1;
  const at = await cursor(); for (let i = 0; i < 8; i++) await press('down'); const far = await cursor(); await press('up'); const back = await cursor();
  // a tap on a row still lands on that row after the picture has moved over
  const c = r.canvas, k = (c.r - c.x) / 320; await h.ev(() => { const m = window.__ff.game.scene.getScene('Menu'); m.cursor = 0; m.scroll = 0; m.dirty = true; }); await h.sleep(80);
  await page.mouse.click(c.x + 60 * k, c.y + 76 * k); await h.sleep(120); const tapped = await cursor();
  await h.ev(() => window.__ff.game.scene.getScene('Menu').close()); await h.sleep(450);
  const a = await rects();
  check(`${name}: the buttons cover neither the picture nor another button, and scroll past the sixth item`, clear && at === 0 && far === 8 && back === 7 && tapped === 2, JSON.stringify({ up: r.up, canvas: c, at, far, back, tapped }));
  check(`${name}: they go away and the picture is back where it was`, !a.up.on && !a.down.on && Math.abs(a.canvas.x - before.x) < 1 && Math.abs(a.canvas.r - before.r) < 1, JSON.stringify([a.canvas, before]));
}
await page.setViewportSize({ width: 667, height: 375 }); await h.sleep(300);
const talk = await h.ev(async () => { const d = await import('/src/systems/dialogue.js'); d.runScript(async () => { window.__c = await d.choose(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']); }); return true; }); await h.sleep(400);
for (let i = 0; i < 6; i++) await press('down');
const sel = await h.ev(() => window.__ff.game.scene.getScene('Hud').dlg?.sel);
check('they pick an option far down a conversation', talk && sel === 6, String(sel));
await h.shot('s143_talk');

// ------------------------------------------------------------------ two tabs
const G = (p, fn, a) => p.evaluate(`(${fn})(${JSON.stringify(a ?? null)})`);
const ready = (p) => p.waitForFunction(() => window.__ff?.game.scene.getScene('Game')?.player?.mode === 'free' && !document.hidden, null, { timeout: 60000 });
const game = 'scene=game&map=village&spawn=start&seed=424242';
const prep = async () => { window.__ff.S.flags.introDone = true; window.__sv = await import('/src/systems/save.js'); window.__ui = (await import('/src/systems/ui.js')).ui; return true; };
const save = async (p, gold) => G(p, (g) => { window.__ff.S.gold = g; return window.__sv.saveGame(window.__ff.game.scene.getScene('Game'), { slot: 1 }); }, gold);
const stored = (p) => G(p, () => JSON.parse(localStorage.getItem('frostfall_save_v1')).s.gold);
const tabs = (p) => G(p, () => ({ ...window.__sv.tabs, holds: window.__ui.holdTags(), dlg: window.__ff.game.scene.getScene('Hud').dlg?.choices?.length || 0 }));
const second = async (q = game) => { const p = await ctx.newPage(); p.on('pageerror', (e) => h.errors.push(e.message)); await p.goto(`${base}?renderer=canvas&${q}`, { timeout: 90000 }); return p; };
const pick = async (p, n) => { for (let i = 0; i < 12 && !(await tabs(p)).dlg; i++) { await p.keyboard.press('KeyE', { delay: 60 }); await p.waitForTimeout(250); } for (let i = 0; i < n; i++) { await p.keyboard.press('KeyS', { delay: 60 }); await p.waitForTimeout(120); } await p.keyboard.press('KeyE', { delay: 60 }); await p.waitForTimeout(500); };
const talking = (p) => p.waitForFunction(() => window.__ui.holdTags().includes('script'), null, { timeout: 20000 });
const round = async () => {                              // tab A plays and saves; tab B is open beside it with an older game
  const a = await second(); await ready(a); await G(a, prep); await save(a, 100);
  const b = await second(); await ready(b); await G(b, prep); await b.waitForTimeout(300);
  await G(b, () => window.__sv.loadGame(1)); await G(b, () => { window.__ff.S.gold = 55; });
  return [a, b];
};
const base = page.url().split('?')[0]; await page.goto('about:blank');      // only the tabs below are open now
const ctx = await page.context().browser().newContext({ viewport: { width: 960, height: 540 } });

// keep this game
let [a, b] = await round();
const t1 = await tabs(b), refused = await save(b, 55), kept = await stored(b), aStill = await save(a, 200);
check('while the first tab is open the second one does not save, and the first still does', t1.other && !t1.gone && refused === false && kept === 100 && aStill === true, JSON.stringify({ t1, refused, kept, aStill }));
await b.waitForTimeout(3200);
check('the first tab still answers, so nothing is offered', !(await tabs(b)).gone);
await a.close({ runBeforeUnload: false }); await b.bringToFront(); await talking(b);
check('once it is closed the second tab asks, and has written nothing yet', (await stored(b)) === 200 && (await tabs(b)).other);
await b.screenshot({ path: new URL('./out/s143_tabs.png', import.meta.url).pathname });
await pick(b, 2);                                          // decide later
const later = await tabs(b), quiet = await G(b, () => window.__sv.saveGame(window.__ff.game.scene.getScene('Game'), { quiet: true }));
await b.waitForTimeout(600);
check('"decide later" leaves the newer save alone and does not nag', later.gone && later.later && quiet === false && (await stored(b)) === 200 && !(await tabs(b)).holds.length, JSON.stringify(later));
await save(b, 55); await talking(b); await pick(b, 1);
const own = await tabs(b), bak = await G(b, () => JSON.parse(localStorage.getItem('frostfall_save_v1_bak')).s.gold);
check('saving by hand asks again; "keep this game" saves it, with the other one as its backup', !own.other && (await stored(b)) === 55 && bak === 200, JSON.stringify({ own, bak, st: await stored(b) }));
await b.close();

// load the newest
[a, b] = await round(); await save(a, 300); await a.close(); await b.bringToFront(); await talking(b); await pick(b, 0); await b.waitForTimeout(1500);
const nw = await G(b, () => ({ gold: window.__ff.S.gold, map: window.__ff.game.scene.getScene('Game').mapId, holds: window.__ui.holdTags() })), sv = await save(b, 301);
check('"load the newer save" loads it, and this tab saves from then on', nw.gold === 300 && nw.map === 'village' && !nw.holds.length && sv && (await stored(b)) === 301, JSON.stringify({ nw, sv }));

// nothing newer: no question
const c = await second(); await ready(c); await G(c, prep); await c.waitForTimeout(300); await G(c, () => window.__sv.loadGame(1));
await G(b, () => { window.__ff.S.quick = true; }); await b.close(); await c.bringToFront();
await c.waitForFunction(() => !window.__sv.tabs.other, null, { timeout: 15000 });
check('with nothing newer in the slot the second tab just saves again', !(await tabs(c)).holds.includes('script'));

// a first tab that slept while another took its place: it must not save over the newer game when it wakes
await G(c, () => { window.__ff.S.quick = false; }); await save(c, 400);
await G(c, () => localStorage.setItem('frostfall_owner', 'someone-else'));
const woke = await save(c, 1);
check('a tab that was replaced while asleep stops saving', woke === false && (await stored(c)) === 400 && (await tabs(c)).other);
await c.close();

// the title screen has nothing to lose: it takes over by itself
const d = await second(); await ready(d); await G(d, prep); await save(d, 500);
const e = await second('scene=title'); await e.waitForFunction(() => window.__ff?.game.scene.isActive('Title'), null, { timeout: 60000 }); await e.waitForTimeout(700);
const w1 = await G(e, () => window.__ff.game.scene.getScene('Title').tabWarn); await d.close(); await e.bringToFront();
await e.waitForFunction(() => window.__ff.game.scene.getScene('Title').tabWarn === false, null, { timeout: 15000 });
check('the title screen warns, then takes over once the other tab is closed', w1 === true && (await stored(e)) === 500);
await e.close();
check('no page errors', h.errors.length === 0, h.errors.join('\n'));
await h.close();
console.log(failCount() ? 'TOUCH AND TABS FAILED' : 'TOUCH AND TABS PASSED');
process.exit(failCount() ? 1 : 0);
