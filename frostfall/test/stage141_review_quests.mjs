// Quest, shop and slot fixes from the December code review: things done before anyone asked, town charts and rumours,
// found pages, contracts over several days, refusing a side quest, and which slot the running game saves to.
import { launch, check, failCount } from './harness.mjs';
const h = await launch();
const G = (f, a) => h.ev(f, a);
await h.open('scene=game&map=village&spawn=start&seed=424242'); await h.sleep(1200);
await G(async () => {
  window.__set = (await import('/src/systems/settings.js')).settings; window.gs = () => window.__ff.game.scene.getScene('Game'); window.__ff.S.flags.introDone = true;
  const dlg = await import('/src/systems/dialogue.js'), real = dlg.dialogue.hud; window.__ans = [];
  dlg.dialogue.hud = { say: async () => {}, choose: async (o) => { window.__opts.push(o); return window.__ans.length ? window.__ans.shift() : o.length - 1; }, hideBox() {}, scene: real.scene };
  window.talk = async (n, a = []) => { window.__ans = [...a]; window.__opts = []; const d = await import('/src/data/dialogue.js'); await d.SCRIPTS[n](); return window.__opts.length; };
});
const king = await G(async () => {
  const S = window.__ff.S, I = await import('/src/systems/inventory.js'); S.quests.king.status = 'inactive'; I.addItem('frostheart');
  S.quests.king.status = 'active'; S.quests.alpha.status = 'active'; S.flags.grimfangDone = true; gs().qT = 0; gs().questTick(9);
  const r = [S.quests.king.status, S.quests.alpha.status]; delete S.inv.frostheart; S.quests.king.status = S.quests.alpha.status = 'done'; return r;
});
check('the Jarl and Grimfang beaten before anyone asks: both quests can be handed in', king[0] === 'relic' && king[1] === 'ready', king.join());

const mirra = await G(async () => { const S = window.__ff.S; S.quests.herbs.status = 'done'; S.flags.alchemy = true; const n = await window.talk('mirra', [1]); return { n, last: window.__opts.at(-1) }; });
check('saying no to a side quest still opens the shop', mirra.n === 2 && mirra.last.includes('Buy'), JSON.stringify(mirra));

const herbs = await G(async () => { const S = window.__ff.S; S.quests.barrows3.status = 'done'; S.quests.herbs.status = 'ready'; delete S.inv.snowberry; delete S.inv.frost_lily; const g = S.gold; await window.talk('mirra'); return { paid: S.gold - g, st: S.quests.herbs.status }; });
check('Mirra does not pay for herbs you no longer have', herbs.paid === 0 && herbs.st === 'active', JSON.stringify(herbs));

const con = await G(async () => {
  const S = window.__ff.S, C = await import('/src/data/contracts.js'); S.contracts = null; let bad = 0, took = 0;
  for (let d = 0; d < 40; d++) {
    S.playtime = d * 720 + 5;
    const c = C.ensureContracts(); if (c.active.some((id) => !c.offers.some((o) => o.id === id))) bad++;
    if (c.offers.length < 4 && c.active.length < 4) bad++;
    const o = c.offers.find((x) => /^(lost|escort)_/.test(x.id) && !c.active.includes(x.id)); if (o && c.active.length < 3) { C.acceptContract(o); took++; }
  }
  const id = S.contracts.active[0], paid = C.completeContract(id, gs()); return { bad, took, paid };
});
check('satchel and pilgrim contracts survive the day change and still pay', con.bad === 0 && con.took >= 1 && con.paid !== false, JSON.stringify(con));

const note = await G(async () => {
  const S = window.__ff.S, N = await import('/src/systems/notes.js'); S.inv.torn_map = 1; const ok = N.readNote('torn_map', gs()); const t = S.flags.noteTargets.tornmap;
  const p = (await import('/src/data/maps.js')).getRegion('reach').pois.find((q) => q.id === t.id); gs().discover(p, 'forest:' + p.id); return { ok, map: t.map, st: S.quests.tornmap.status };
});
check('a page read in the village names a place in the Reach, and finding it pays', note.ok && note.map === 'forest' && note.st === 'done', JSON.stringify(note));

const slot = await G(async () => {
  const S = window.__ff.S, sv = await import('/src/systems/save.js'); S.gold = 1111; sv.saveGame(gs(), { slot: 1 });
  S.gold = 2222; sv.saveGame(gs(), { slot: 2 }); S.gold = 1111; sv.saveGame(gs(), { slot: 1 });
  window.__set.slot = 2; S.gold = 1234; sv.saveGame(gs(), { auto: true }); window.__set.slot = 1;
  return [JSON.parse(sv.exportSave(1)).s.gold, JSON.parse(sv.exportSave(2)).s.gold];
});
check('a silent save stays in the slot being played', slot[0] === 1234 && slot[1] === 2222, slot.join());

const ench = await G(async () => { const S = window.__ff.S, sv = await import('/src/data/services.js'); S.inv.kragnar_core = 1; delete S.flags.emberforged; const a = sv.sellable().includes('kragnar_core'); S.flags.emberforged = true; const b = sv.sellable().includes('kragnar_core'); S.inv.hunting_knife = 2; S.equip.weapon = S.equip.offhand = 'hunting_knife'; return { a, b, worn: sv.sellable().includes('hunting_knife') }; });
check("Kragnar's Core is kept until the Emberforge burns; two worn knives are not spare", !ench.a && ench.b && !ench.worn, JSON.stringify(ench));

await G(() => gs().changeMap('reedwick', 'entry', 'door')); await h.sleep(2500);
const hub = await G(async () => {
  const S = window.__ff.S, SV = await import('/src/data/services2.js'); S.discovered = {}; S.gold = 1000; const r = SV.revealChart(gs(), 90); delete S.flags.waypoint;
  await SV.rumour('Marit', 28); return { r, wp: S.flags.waypoint, all: Object.keys(S.discovered).every((k) => k.startsWith('fens:')), fog: (S.fog.fens || '').includes('1') };
});
check('a chart and a rumour bought in town are about the land outside', hub.r.places > 0 && hub.wp?.map === 'fens' && hub.all && hub.fog, JSON.stringify(hub));

await G(() => gs().changeMap('barrow0', 'entry', 'door')); await h.sleep(2500);
const bar = await G(async () => {
  const S = window.__ff.S; S.bounty = {}; S.quests.barrows3 = { status: 'active' };
  gs().onChampionDown({ champion: true }); const Q = await import('/src/data/quests.js'); return { b: Object.keys(S.bounty), s: Q.QUESTS.barrows3.short(S.quests.barrows3) };
});
check('a fallen barrow guardian counts for The Restless Barrows', bar.b.includes('barrow0') && bar.s.includes('1/3'), JSON.stringify(bar));

// ---- the scene objects are reused: a second game in one session
await h.open('scene=game&map=village&spawn=start&seed=424242'); await h.sleep(1000);
const again = await G(async () => {
  window.__set = (await import('/src/systems/settings.js')).settings; window.__set.hudNumbers = true; const errs = []; window.addEventListener('error', (e) => errs.push(e.message)); 
  const T = window.__ff.game.scene.getScene('Title'); T.slotMode = 'new'; T.dailyMode = true; T.optMode = true;
  await new Promise((r) => setTimeout(r, 400)); window.__ff.game.scene.getScene('Game').scene.stop('Hud'); window.__ff.game.scene.getScene('Game').scene.start('Title');
  await new Promise((r) => setTimeout(r, 1200)); const f = [T.slotMode, T.dailyMode, T.optMode];
  const I = window.__ff.game.scene.getScene('Intro'); I.done = true; T.scene.start('Intro'); await new Promise((r) => setTimeout(r, 800)); const done = I.done; I.scene.start('Game', { map: 'village', spawn: 'start' }); await new Promise((r) => setTimeout(r, 1800)); return { f, done, hud: window.__ff.game.scene.isActive('Hud'), errs };
});
check('title, intro and bar numbers start clean the second time', again.hud && !again.f.some(Boolean) && again.done === false && !again.errs.length, JSON.stringify(again));

// ---- world: footprints on ground you can stand on, one rune puzzle per delve
const world = await G(async () => {
  const { S } = await import('/src/systems/state.js'), R = await import('/src/world/regionquests.js'), M = await import('/src/data/maps.js'), { SOLID_TILES } = await import('/src/config.js'); let bad = 0;
  for (const seed of [241134, 7, 99, 4242]) { S.seed = seed; const reg = M.getRegion('glasswood'); for (const p of R.glassTrail().pts) if (SOLID_TILES.includes(reg.grid[p.y][p.x])) bad++; }
  return bad;
});
check('every print in the Glasswood lies on open ground', world === 0, world);
console.log(failCount() ? 'REVIEW FIXES FAILED' : 'REVIEW FIXES PASSED');
process.exit(failCount() ? 1 : 0);
