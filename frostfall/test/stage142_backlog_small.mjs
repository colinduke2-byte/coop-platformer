// The small items of docs/REVIEW_BACKLOG.md: SHOCK, Duellists against every third blow, ground bursts and their casters, Ragna's
// price, the Court's page in New Game+, pirates and dew sprites, town stock, Light gear, and the items nobody could find.
import { launch, check, failCount, FRAME_MS } from './harness.mjs';
const h = await launch({ paused: true });
const G = (f, a) => h.ev(f, a);
const wait = (ms) => h.frames(Math.max(1, Math.round(ms / FRAME_MS)));
await h.open('scene=game&map=village&spawn=start&seed=424242'); await wait(900);
await G(async () => {
  window.__ff.S.flags.introDone = true; window.gs = () => window.__ff.game.scene.getScene('Game');
  const dlg = await import('/src/systems/dialogue.js'), real = dlg.dialogue.hud; window.__ans = [];
  dlg.dialogue.hud = { say: async (w, t) => { window.__said.push(t); }, choose: async (o) => { window.__opts.push(o); return window.__ans.length ? window.__ans.shift() : o.length - 1; }, hideBox() {}, scene: real.scene };
  window.talk = async (n, a = []) => { window.__ans = [...a]; window.__opts = []; window.__said = []; const d = await import('/src/data/dialogue.js'); await (typeof n === 'function' ? n() : d.SCRIPTS[n]()); };
  window.arena = (w, off = null) => {
    const g = gs(), S = window.__ff.S, p = g.player; g.enemies.getChildren().slice().forEach((e) => e.destroy()); g.enemies.clear(); g.pend.length = 0;
    for (const z of g.zones) { z.disc.destroy(); z.rg.destroy(); } g.zones.length = 0;
    p.setPosition(300, 250); p.body.setVelocity(0, 0); p.mode = 'free'; p.stunT = 0; p.lockT = 0; p.invuln = 0; p.iframes = 0; p.swing = null; p.face = { x: 1, y: 0 }; p.blocking = false; p.comboT = 0; p.comboN = 0; p.statuses = null; p.lastPerfect = -9;
    S.hp = 100; S.sp = 100; S.inv[w] = 1; S.equip.weapon = w; S.equip.offhand = off; if (off) S.inv[off] = 1; g.hitStopT = 0;
  };
});

// ---- #4 SHOCK
const shock = await G(async () => {
  window.arena('iron_sword'); const g = gs(), St = await import('/src/systems/status.js');
  const e = g.addEnemy('bandit', 330, 250), hit = () => { e.hp = e.maxHp = 5000; e.staggerT = 0; e.poise = 0; return e.takeHit({ dmg: 100, kx: 1, ky: 0, kb: 0, src: 'shout' }); };
  const a = hit(); St.applyStatus(e, 'shock', {}); const b = hit(); e.isBoss = true; const c = hit(); e.isBoss = false; return { a, b, c };
});
check('SHOCK: a foe takes 25% more, a boss does not', Math.abs(shock.b / shock.a - 1.25) < 0.02 && shock.c === shock.a, JSON.stringify(shock));

// ---- #6 Duellist: three real taps with each kind of weapon
const duel = {};
for (const w of ['iron_sword', 'hunting_spear', 'iron_halberd', 'iron_greatsword', 'hunting_knife', 'hand_axe', 'iron_mace']) {
  await G((w) => {
    window.arena(w); const g = gs(), e = g.addEnemy('knight', 318, 250); e.cfg = { ...e.cfg, detect: 0, speed: 0, chase: 0, armored: false, shield: false }; e.hp = e.maxHp = 90000; e.duellist = true; e.noKnock = true; window.__par = 0; window.__blows = 0; window.__e = e;
    const ot = g.fx.text; g.fx.text = function (x, y, s, ...r) { if (s === 'PARRIED') window.__par++; return ot.call(this, x, y, s, ...r); }; window.__undo = () => { g.fx.text = ot; };
  }, w);
  for (let i = 0; i < 3; i++) {
    await G(() => { const e = window.__e, p = gs().player; e.setPosition(p.x + 18, p.y); e.body.reset(e.x, e.y); e.state = 'chase'; e.stun = 0; e.staggerT = 0; e.poise = 0; e.face = { x: -1, y: 0 }; e.cd = 9; p.invuln = 9; window.__ff.S.sp = 100; window.__hp = e.hp; });
    await h.tap('KeyJ', 2, 0);
    await h.until(() => { const p = window.__ff.game.scene.getScene('Game').player; const e = window.__e; e.stun = Math.min(e.stun, 0.01); e.face = { x: -1, y: 0 }; return !p.swing && p.lockT <= 0; }, 80);
    await G(() => { if (window.__e.hp < window.__hp) window.__blows++; });
  }
  duel[w] = await G(() => { window.__undo(); return { parried: window.__par, landed: window.__blows }; });
}
check('a Duellist parries the third blow of a sword, spear, halberd, greatsword and dagger', ['iron_sword', 'hunting_spear', 'iron_halberd', 'iron_greatsword', 'hunting_knife'].every((w) => duel[w].parried === 1 && duel[w].landed === 2), JSON.stringify(duel));
check('weapons with no third blow are never parried', ['hand_axe', 'iron_mace'].every((w) => duel[w].parried === 0 && duel[w].landed === 3), JSON.stringify(duel));

// ---- #7 a ground burst, dodged or parried
const burst = await G(async () => {
  const one = (dist, how, boss = false) => {
    window.arena('iron_sword', 'iron_shield'); const g = gs(), p = g.player, e = g.addEnemy('conjurer', p.x + dist, p.y); e.alerted = true; e.stun = 0; e.setState('windup', 1); if (boss) e.isBoss = true;
    p.face = { x: 1, y: 0 };
    if (how === 'dodge') { p.mode = 'roll'; p.iframes = 1; p.rollStart = g.t; } else { p.blocking = true; p.blockT = 0; }
    const c = p.body.center; g.addZone(c.x + 4, c.y, 20, 0, 5, e); g.updateZones(0.01);
    const r = { stun: e.stun, state: e.state, hp: window.__ff.S.hp, did: how === 'dodge' ? p.lastPerfect === g.t : !!p.parried, counter: how === 'dodge' ? p.counterT > 0 : p.riposteT > 0 }; e.isBoss = false; p.blocking = false; p.parried = false; return r;
  };
  const out = { farDodge: one(110, 'dodge'), farParry: one(110, 'parry'), nearDodge: one(24, 'dodge'), nearParry: one(24, 'parry'), bossDodge: one(24, 'dodge', true), bossParry: one(24, 'parry', true) };
  // the burst's own effects still land
  window.arena('iron_sword'); const g = gs(), p = g.player, e = g.addEnemy('conjurer', p.x + 110, p.y); e.cfg = { ...e.cfg, inflicts: [{ type: 'poison', chance: 1, t: 5, dps: 1 }] };
  const c = p.body.center; g.addZone(c.x, c.y, 20, 0, 5, e); g.updateZones(0.01); out.poison = !!p.statuses?.poison;
  return out;
});
check('a burst dodged or parried from afar rewards you but leaves its caster alone', ['farDodge', 'farParry'].every((k) => burst[k].did && burst[k].counter && burst[k].stun === 0 && burst[k].state === 'windup' && burst[k].hp === 100), JSON.stringify(burst));
check('a caster right beside you is still stunned; a boss never is', burst.nearDodge.stun > 0 && burst.nearParry.stun > 0 && burst.bossDodge.state === 'windup' && burst.bossParry.state === 'windup', JSON.stringify(burst));
check('the burst still carries its own effects', burst.poison === true, JSON.stringify(burst));

// ---- #9 Ragna
const rag = await G(async () => {
  const S = window.__ff.S, { ragna } = await import('/src/data/dialogue.js'); const out = {};
  S.follower = false; S.gold = 200; S.quests.company.status = 'inactive'; S.hearts = {}; await window.talk(ragna, [0]); out.first = 200 - S.gold; out.f1 = S.follower;
  for (const st of ['active', 'ready', 'done']) { S.follower = false; S.gold = 0; S.quests.company.status = st; await window.talk(ragna, [0]); out[st] = S.follower && S.companion === 'ragna' && S.gold === 0; }
  S.follower = false; S.quests.company.status = 'inactive'; return out;
});
check('Ragna costs 150 gold before her quest and nothing after', rag.first === 150 && rag.f1 && rag.active && rag.ready && rag.done, JSON.stringify(rag));

// ---- #11 the page, in a first run and in New Game+
const page = await G(async () => {
  const S = window.__ff.S, C = await import('/src/data/chapter3.js'), P = await import('/src/entities/Props.js'), out = {}, flags = { ...S.flags };
  const read = async (map) => { window.__said = []; await P.Lore.prototype.interact.call({ id: 'foundry', scene: { mapId: map } }); };
  S.ngPlus = 0; delete S.flags.foundryPage; S.lore.foundry = true; out.old = C.pageRead();                    // a save from before this fix
  S.ngPlus = 1; out.ng = C.pageRead();
  S.quests.missingpage.status = 'active'; const seals = S.inv.seal_court || 0; await window.talk('brannoch'); out.noSeal = (S.inv.seal_court || 0) === seals && S.quests.missingpage.status === 'active';
  await read('underdeep'); out.deep = C.pageRead(); await read('ashen'); out.peaks = C.pageRead();
  await window.talk('brannoch'); out.seal = S.quests.missingpage.status === 'done';
  S.ngPlus = 0; S.flags = flags; S.quests.missingpage.status = 'inactive'; delete S.lore.foundry; delete S.inv.seal_court; return out;
});
check('New Game+ asks for the page at the foundry on the Peaks again; a first run keeps what it has read', page.old && !page.ng && page.noSeal && !page.deep && page.peaks && page.seal, JSON.stringify(page));

// ---- #3 pirates
const pir = await G(async () => {
  const S = window.__ff.S, { bus } = await import('/src/systems/bus.js'), R = await import('/src/data/regions3_story.js'), { QUESTS, TARGETS } = await import('/src/data/quests.js'), M = await import('/src/data/maps.js'), out = {};
  const tick = () => new Promise((r) => queueMicrotask(r)), kill = async (kind, map) => { bus.emit('enemy:killed', kind, { scene: { mapId: map } }); await tick(); await tick(); };
  const q = S.quests.channel; S.kills.harpooner = 7;
  Object.assign(q, { status: 'active', base: 5 }); delete q.crew;            // a quest under way in an old save: two harpooners down
  out.old = R.piratesDown(q); await kill('bandit', 'forest'); out.reach = R.piratesDown(q); await kill('wreckcrab', 'coast'); out.crab = R.piratesDown(q);
  await kill('bandit', 'coast'); await kill('reaver', 'smugglercove'); await kill('harpooner', 'coast'); out.five = R.piratesDown(q); out.text = QUESTS.channel.short(q);
  out.mark = TARGETS.channel(q)?.map; await window.talk('salt_guildmaster'); out.said = window.__said[0]; out.still = q.status;
  await kill('archer', 'coast'); out.six = R.piratesDown(q); out.told = q.told; await window.talk('salt_guildmaster'); out.done = q.status;
  const seed = S.seed; out.few = []; for (const s of [1000, 8919, 1337, 42, 777, 5, 99999, 123456, 424242, 241134]) { S.seed = s; const n = M.getRegion('coast').entities.filter((e) => e.t === 'enemy' && R.PIRATES.includes(e.kind)).length; if (n < 12) out.few.push([s, n]); } S.seed = seed; M.getRegion('coast');
  return out;
});
check('Clear the Channel counts every pirate of the coast, and an old quest keeps its harpooners', pir.old === 2 && pir.reach === 2 && pir.crab === 2 && pir.five === 5 && /pirates 5\/6/i.test(pir.text) && pir.mark === 'coast' && pir.said.startsWith('5 of 6') && pir.still === 'active' && pir.six === 6 && pir.told && pir.done === 'done', JSON.stringify(pir));
check('ten worlds each hold at least twelve pirates on the coast', pir.few.length === 0, JSON.stringify(pir.few));

// ---- #5 town stock
const stock = await G(async () => {
  const D = await import('/src/data/stock.js'), S = window.__ff.S, who = ['Trapper', 'Hermit', 'Pim', 'Odda', 'Rannveig', 'Grimhild', 'Clan Trader', 'Fenn', 'Bollard', 'Rosalind', 'Hazel', 'Jamila'];
  const n = who.map((w) => D.dailyWares(w, 2).length), day = () => who.map((w) => D.dailyWares(w, 2).map((x) => x.id).join()).join('|'), pt = S.playtime, a = day(); S.playtime = pt + 720; const b = day(); S.playtime = pt; const early = new Set(); const f = S.flags; S.flags = {}; for (let s = 1; s < 300; s++) { S.seed = s; for (const w of D.dailyWares('Rosalind', 3)) early.add(w.id); } S.flags = f; S.seed = 424242;
  const I = (await import('/src/data/items.js')).ITEMS;
  return { n, changes: a !== b, crossbowEarly: early.has('crossbow') || early.has('gem_topaz'), cross: I.harbor_crossbow.name, whistle: 'frost_hound_bone' in I };
});
check('all twelve merchants have daily wares that change, and no late gear early', stock.n.every((x) => x === 2) && stock.changes && !stock.crossbowEarly, JSON.stringify(stock));

// ---- #12 where the lost items are
const lost = await G(async () => {
  const S = window.__ff.S, sv = await import('/src/systems/save.js'), E = (await import('/src/data/enemies.js')).ENEMIES, M = await import('/src/data/maps.js'), SV = await import('/src/data/services.js'); 
  const src = await (await fetch('/src/data/regions3_story.js')).text();
  S.inv.frost_hound_bone = 1; S.stash = { frost_hound_bone: 1, iron_ingot: 2 }; S.found.frost_hound_bone = true; sv.saveGame(gs(), { slot: 1, quiet: true }); const ok = sv.loadGame(1);
  return { ok, inv: S.inv.frost_hound_bone, stash: S.stash.frost_hound_bone, ing: S.stash.iron_ingot, drop: E.sentinel.loot.drops.some((d) => d[0] === 'nordic_greatsword'), n: M.getRegion('kingdom').entities.filter((e) => e.kind === 'sentinel').length, sold: /salt_smith[^\n]*harbor_crossbow/.test(src), stats: SV.sellable().length >= 0 };
});
check("Cormac sells the Harbour Crossbow, the Old Kingdom's sentinels drop the Nordic Greatsword, and a save with a Hound Whistle loads without it", lost.ok && !lost.inv && !lost.stash && lost.ing === 2 && lost.drop && lost.n >= 3 && lost.sold, JSON.stringify(lost));

// ---- #8 Light gear
const light = await G(async () => {
  const L = await import('/src/systems/genloot.js'), S = window.__ff.S, { ITEMS } = await import('/src/data/items.js'), bad = []; let bows = 0;
  for (let i = 0; i < 3000; i++) { const slot = ['weapon', 'bow', 'armor', 'helmet'][i % 4], it = L.genItem(i % 4, Math.random, 3, { slot }), txt = it.affixLines.join('. '); if (slot === 'bow') { if (/Light/.test(it.name) || it.costMul || it.moveMul) bows++; } if (/CHEAPER/.test(txt)) bad.push(txt); if (/SWINGS COST/.test(txt) && (slot !== 'weapon' || it.moveMul)) bad.push(slot); if (/% SPEED/.test(txt) && (slot === 'weapon' || it.costMul)) bad.push(slot + txt); }
  const old = (type, slot, extra) => ({ name: 'Light Thing', type, slot, icon: ['sword_steel', 4], gen: true, rarity: 'magic', tier: 0, costMul: 0.85, moveMul: 1.04, affixLines: ['CHEAPER, QUICKER'], desc: 'MAGIC. DAMAGE 12. CHEAPER, QUICKER. X.', value: 9, ...extra });
  S.gen.g_oldw = old('weapon', 'weapon', { dmg: 12 }); S.gen.g_olda = old('armor', 'armor', { armor: 0.1 }); S.gen.g_oldb = old('bow', undefined, { dmg: 9 }); L.rehydrateGen(); L.rehydrateGen();
  const v = (id) => { const i = ITEMS[id]; return [i.affixLines.join(), i.desc, i.costMul ?? null, i.moveMul ?? null]; }; const out = { bad: bad.slice(0, 3), bows, w: v('g_oldw'), a: v('g_olda'), b: v('g_oldb') }; for (const k of ['g_oldw', 'g_olda', 'g_oldb']) { delete S.gen[k]; delete ITEMS[k]; } return out;
});
check('Light gear says only what that piece does, and bows no longer roll it', !light.bad.length && !light.bows, JSON.stringify(light));
check('Light gear from an old save loads with the right text', light.w[0] === 'SWINGS COST 15% LESS' && light.w[2] === 0.85 && light.w[3] === null && light.a[0] === '+4% SPEED' && light.a[2] === null && light.a[3] === 1.04 && light.b[0] === '' && light.b[1] === 'MAGIC. DAMAGE 12. X.', JSON.stringify(light));

// ---- #3 dew sprites come back while Dahlia needs more
await G(() => gs().changeMap('vale', 'start', 'door')); await wait(2500);
const dew = await G(async () => {
  const S = window.__ff.S, B = await import('/src/systems/bless.js'), F = await import('/src/features/hunt_restock.js'), { TARGETS } = await import('/src/data/quests.js'), g = gs(), out = { map: g.mapId };
  const all = g.built.entities.filter((e) => e.t === 'enemy' && e.kind === 'dewsprite'), left = () => all.filter((e) => !B.isGone('vale:' + e._i)).length;
  for (const e of all) { B.markGone('vale:' + e._i, 'camp'); S.bounty[e.camp] = true; } g.pend = g.pend.filter((p) => p.spec.kind !== 'dewsprite');
  F.restock(g); out.idle = left();                                            // no quest: they stay away
  const q = S.quests.dew3; q.status = 'active'; q.base = S.kills.dewsprite || 0; out.none = TARGETS.dew3(q); F.restock(g); out.back = left(); out.pend = g.pend.filter((p) => p.spec.kind === 'dewsprite').length; out.mark = !!TARGETS.dew3(q); out.n = all.length;
  F.restock(g); out.twice = g.pend.filter((p) => p.spec.kind === 'dewsprite').length;
  const pe = g.pend.find((p) => p.spec.kind === 'dewsprite'); g.player.setPosition(pe.wx + 60, pe.wy); g.streamTick(); out.live = pe.live?.kind; q.status = 'inactive'; return out;
});
check('dew sprites come back while the quest needs them, are marked, and only then', dew.map === 'vale' && dew.idle === 0 && !dew.none && dew.back >= dew.n - 2 && dew.back > 0 && dew.pend === dew.back && dew.twice === dew.pend && dew.mark && dew.live === 'dewsprite', JSON.stringify(dew));

// ---- #13 the Arena screen says how gear counts
await G(() => { const g = gs(); g.scene.stop('Hud'); g.scene.start('ArenaSetup'); }); await wait(500);
const ar = await G(() => { const s = window.__ff.game.scene.getScene('ArenaSetup'); s.sel = s.list.findIndex((x) => x.id === 'own'); s.refresh(); return { t: s.info.map((o) => o.text), w: Math.max(...s.info.map((o) => o.x + o.width)) }; });
await h.shot('s142_arena');
check('Arena setup says gear counts as +10 at most', ar.t.some((l) => /GEAR.*\+10 AT MOST/.test(l)) && ar.w <= 318, JSON.stringify(ar));
check('no page errors', h.errors.length === 0, h.errors.join('\n'));
await h.close();
console.log(failCount() ? 'BACKLOG SMALL FAILED' : 'BACKLOG SMALL PASSED');
process.exit(failCount() ? 1 : 0);
