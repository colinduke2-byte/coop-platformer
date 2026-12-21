// Shared NPC services: buying, selling, forging, enchanting, brewing. All dialogue-driven.
import { S } from '../systems/state.js';
import { itemWeight } from '../systems/burden.js';
import { diff } from '../systems/difficulty.js';
import { say, choose } from '../systems/dialogue.js';
import { bus } from '../systems/bus.js';
import { ITEMS } from './items.js';
import { addItem, removeItem, count, addArrows } from '../systems/inventory.js';
import { TUNE } from './tuning.js';
import { FURNITURE } from './maps.js';
import { recalc } from '../systems/stats.js';
import { sfx } from '../audio/sfx.js';
import { durOn, durOf, durShown, durMax, repairCost, repairItem, damaged } from '../systems/durability.js';
import { noteSold } from './stock.js';
import { sellPrice } from '../systems/prices.js';
import { rarityIndex, reforgeGen, ascendGen, RARITY } from '../systems/genloot.js';
import { ngLevel } from '../systems/ngplus.js';
import { setOf } from '../systems/sets.js';
import { own } from '../systems/instances.js';
import { COOKABLE, cook } from '../systems/food.js';
import { listScreen, TABS } from '../scenes/ShopScene.js';
import { maxLevel, UPGRADE_COST, UPGRADE_SLOTS, kindOf, upgraded, gainText, gainBeforeAfter } from '../systems/upgrades.js';
import { trimSockets } from '../systems/sockets.js';

// Pick one entry from a long list, four at a time. Returns the index or -1 (back).
export async function pick(options, back = 'Back') {
  let page = 0;
  const per = 4;
  for (;;) {
    const slice = options.slice(page * per, page * per + per);
    const more = (page + 1) * per < options.length;
    const labels = [...slice, ...(more ? ['More...'] : []), back];
    const c = await choose(labels);
    if (c < slice.length) return page * per + c;
    if (more && c === slice.length) { page++; continue; }
    return -1;
  }
}

const bp = (w) => Math.max(1, Math.round(w.price * diff().price));   // shop buy price on the current difficulty
export { sellPrice };

// Short stat lines for the detail pane of the list screens.
const CLASS_LINE = { light: 'FAST, QUIET', medium: 'BALANCED', heavy: 'SLOW, +CARRY' };
// An item's speed with its armour class folded in (body armour in full, a helmet at half, like burden.classMix).
export function totalMove(it) {
  const W = TUNE.player.weights[it.weight], cls = W && (it.type === 'armor' || it.type === 'helmet') ? (it.type === 'helmet' ? 1 + (W.move - 1) * 0.5 : W.move) : 1;
  return (it.moveMul ?? 1) * cls;
}
export function statLines(id) {
  const it = ITEMS[id];
  if (!it) return [];
  const out = [];
  const lv = S.upgrades?.[id] || 0, kd = kindOf(it);
  if (it.dmg) out.push([`DAMAGE ${Math.round((kd === 'staff' ? it.dmg : upgraded(kd, lv, it.dmg)) * 10) / 10}${lv && kd !== 'staff' ? ' (+' + lv + ')' : ''}`, 6]);
  if (it.armor) out.push([`ARMOR ${Math.round(upgraded(kd, lv, it.armor) * 1000) / 10}%${lv ? ' (+' + lv + ')' : ''}`, 6]);
  if (it.block) out.push([`BLOCKS ${Math.round(upgraded(kd, lv, it.block) * 100)}%${lv ? ' (+' + lv + ')' : ''}`, 6]);
  if (it.type === 'weapon2h') out.push(['TWO-HANDED', 15]);
  { const el = S.enchants?.[id] || it.elem; if (el) out.push([`HITS AS ${el.type.toUpperCase()} +${el.power}${S.enchants?.[id] ? ' (ENCHANT)' : ''}`, el.type === 'fire' ? 12 : el.type === 'frost' ? 15 : 13]); }   // PR-13
  if (it.style === 'dagger') { out.push(['FAST. SNEAK AND BACK HITS HURT', 15]); if (it.pierce) out.push([`4TH HIT PIERCES ${Math.round(it.pierce * 100)}% ARMOUR`, 15]); if (it.assassinate) out.push(['SNEAK KILLS ANY NON-BOSS', 14]); if (it.crit) out.push([`CRIT ${Math.round(it.crit * 100)}%`, 13]); for (const f of it.inflict || []) out.push([`${f.type.toUpperCase()}${f.sneakOnly ? ' ON SNEAK ATTACK' : ''}`, 11]); }
  if (it.style === 'staff') {
    out.push(['WEAK IN MELEE. HEAVY ATTACK: FREE BOLT', 15]);
    if (it.spellMul || lv) out.push([`SPELLS +${Math.round((upgraded('staff', lv, it.spellMul ?? 1) - 1) * 100)}%${lv ? ' (+' + lv + ')' : ''}`, 8]);
    for (const [k, v] of Object.entries(it.elemMul || {})) out.push([`${k.toUpperCase()} SPELLS +${Math.round((v - 1) * 100)}%`, 8]);
    for (const [k, v] of Object.entries(it.spellCost || {})) out.push([`${k.toUpperCase()} COSTS ${v <= 0.5 ? 'HALF' : '-' + Math.round((1 - v) * 100) + '%'}`, 8]);
    if (it.mpRegenMul) out.push([`MANA REGEN +${Math.round((it.mpRegenMul - 1) * 100)}%`, 8]);
    if (it.freeEvery) out.push([`EVERY ${it.freeEvery}TH CAST IS FREE`, 13]);
    if (it.spellCrit) out.push([`SPELL CRIT ${Math.round(it.spellCrit * 100)}%`, 13]);
    if (it.chainAdd) out.push(['LIGHTNING CHAINS +1', 13]);
    if (it.rootChance) out.push([`${Math.round(it.rootChance * 100)}% OF FROST BOLTS ROOT`, 15]);
    if (it.wardMul || it.wardTime) out.push(['STRONGER, LONGER WARD', 15]);
    if (it.slowAdd) out.push(['FROST SLOWS LONGER', 15]);
  }
  if (it.style === 'halberd') {
    out.push(['WIDE SWEEPS. OVERHEAD PLANT STAGGERS', 15]);
    if (it.pull) out.push(['HOOK PULLS SMALL FOES IN', 15]);
    if (it.vsUndead) out.push([`UNDEAD +${Math.round((it.vsUndead - 1) * 100)}%`, 13]);
    if (it.plantStun) out.push(['LONGER STAGGER', 15]);
    if (it.swingGuard) out.push([`-${Math.round(it.swingGuard * 100)}% DAMAGE WHILE SWINGING`, 8]);
    if (it.pierce) out.push([`PLANT PIERCES ${Math.round(it.pierce * 100)}% ARMOUR`, 15]);
    if (it.killFreeze) out.push(['KILLS FREEZE NEARBY FOES', 15]);
    if (it.crit) out.push([`CRIT ${Math.round(it.crit * 100)}%`, 13]);
    for (const f of it.inflict || []) out.push([`${f.type.toUpperCase()}`, 11]);
  }
  if (it.style === 'spear') out.push(['LONG REACH', 15]); else if (it.style === 'mace') out.push(['BREAKS GUARDS', 15]); else if (it.style === 'axe') out.push(['HEAVY CHOPS', 15]);
  if (durOn() && ['weapon', 'weapon2h', 'bow', 'armor', 'helmet', 'shield'].includes(it.type)) out.push([`DURABILITY ${durShown(id)}/${durMax(id)}`, durOf(id) <= 0 ? 11 : 5]);
  if (it.weight) out.push([`${it.weight.toUpperCase()}${it.type === 'helmet' ? ' HELM' : ''}: ${CLASS_LINE[it.weight]}`, it.weight === 'heavy' ? 11 : it.weight === 'light' ? 8 : 5]);
  if (itemWeight(id) >= 1) out.push([`WEIGHT ${itemWeight(id)}`, 4]);
  // speed: the item's own and its armour class together (PR-09), so a heavy piece shows what it really costs
  const mv = totalMove(it);
  if (Math.abs(mv - 1) >= 0.005) out.push([`SPEED ${mv > 1 ? '+' : ''}${Math.round((mv - 1) * 100)}%${it.weight && it.weight !== 'medium' && (it.type === 'armor' || it.type === 'helmet') ? ' WITH CLASS' : ''}`, mv > 1 ? 8 : 11]);
  if (it.detectMul) out.push(['HARDER TO SPOT', 8]);
  if (it.manaCostMul) out.push(['SPELLS COST -15%', 8]);
  if (it.spRegenMul) out.push(['STAMINA REGEN -20%', 11]);
  for (const [k, n] of [['maxHp', 'HEALTH'], ['maxMp', 'MANA'], ['maxSp', 'STAMINA']]) if (it[k]) out.push([`+${it[k]} ${n}`, 8]);
  return out;
}

// ---------------------------------------------------------------------- buy
export async function buyMenu(who, wares) {
  await listScreen({
    title: who.toUpperCase() + ': BUY',
    hint: 'E BUY   ESC DONE',
    qty: true,
    rows: () => wares.map((w) => {
      const have = w.once && count(w.id), pr = bp(w);
      const ok = !have && S.gold >= pr;
      return {
        id: w.id, name: w.name || ITEMS[w.id].name, tag: have ? 'OWNED' : pr + 'G', ok, tagCol: have ? 4 : ok ? 13 : 11,
        sub: have ? 'ALREADY OWNED' : ok ? 'CAN AFFORD' : `NEED ${pr - S.gold} G`,
        lines: [...statLines(w.id), w.id === 'arrows' ? [`YOU HAVE ${S.arrows}`, 4] : [`YOU HAVE ${count(w.id)}`, 4]],
        desc: w.id === 'arrows' ? 'Ten arrows for the bow. Missed shots can be picked up again.' : null,
      };
    }),
    onSelect: (i, ui) => {
      const w = wares[i];
      // R picks how many (1, 5, 10 or as many as you can afford); stops at the first thing that runs out
      let bought = 0;
      for (let k = 0; k < (w.once ? 1 : ui.qty ?? 1); k++) {
        if (w.once && count(w.id)) { if (!bought) { ui.say('YOU ALREADY CARRY ONE', 4); sfx.play('deny'); } break; }
        if (S.gold < bp(w)) { if (!bought) { ui.say('NOT ENOUGH GOLD', 11); sfx.play('deny'); } break; }
        if (w.id === 'arrows' && S.arrows >= TUNE.player.bow.maxArrows) { if (!bought) { ui.say('QUIVER IS FULL', 4); sfx.play('deny'); } break; }
        S.gold -= bp(w);
        if (w.id === 'arrows') addArrows(w.n);
        else addItem(w.id, w.n || 1);
        bought++;
      }
      if (bought) { ui.say(`BOUGHT ${bought > 1 ? bought + ' X ' : ''}${(w.name || ITEMS[w.id].name).toUpperCase()}`, 8); sfx.play('coin'); }
    },
  });
}

// --------------------------------------------------------------------- sell
// Selling the last of one of these asks first (PR-07): Rare or Legendary, a set piece, a unique, or anything upgraded, enchanted or socketed.
export const isPrecious = (id) => rarityIndex(ITEMS[id] || {}) >= 2 || !!setOf(id) || !!ITEMS[id]?.unique || (S.upgrades?.[id] || 0) > 0 || !!S.enchants?.[id] || !!S.runes?.[id] || !!S.sockets?.[id]?.some(Boolean);
const wornN = (id) => Object.values(S.equip).filter((e) => e === id).length;       // 2 when a pair is held, one in each hand
export function sellable() {
  return Object.keys(S.inv).filter((id) => ITEMS[id] && ITEMS[id].type !== 'quest' && (S.inv[id] > wornN(id)) && !(id === 'kragnar_core' && !S.flags.emberforged));     // the Emberforge needs one, and there are only two
}
// Junk: trade goods with no use (hides, tusks, oil...). One row at the top of the sell list sells all of it.
export const junkItems = () => sellable().filter((id) => ITEMS[id].type === 'junk' || ITEMS[id].junk);
export function sellJunk() {
  let n = 0, gold = 0;
  for (const id of junkItems()) { const k = S.inv[id] - wornN(id); S.inv[id] -= k; if (S.inv[id] <= 0) delete S.inv[id]; const g = sellPrice(id) * k; S.gold += g; noteSold(id, k, g); n += k; gold += g; }
  return { n, gold };
}
export async function sellMenu(who) {
  if (!sellable().length) { await say(who, 'You have nothing I would buy.'); return; }
  const avail = (id) => S.inv[id] - wornN(id);
  // value / name / type order (G); and "precious": selling the last of something rare, unique or named asks first
  const sorted = (ui) => { const l = sellable(), k = ui?.sort || 0; return l.sort(k === 0 ? (a, b) => sellPrice(b) - sellPrice(a) : k === 1 ? (a, b) => ITEMS[a].name.localeCompare(ITEMS[b].name) : (a, b) => String(ITEMS[a].type).localeCompare(String(ITEMS[b].type)) || ITEMS[a].name.localeCompare(ITEMS[b].name)); };
  const precious = (id, n) => n >= avail(id) && isPrecious(id);
  const sellN = (id, n, ui) => {
    S.inv[id] -= n; if (S.inv[id] <= 0) delete S.inv[id];
    S.gold += sellPrice(id) * n; noteSold(id, n, sellPrice(id) * n);
    ui.say(`SOLD ${n} FOR ${sellPrice(id) * n}G`, 13);
    sfx.play('coin');
  };
  await listScreen({
    title: who.toUpperCase() + ': SELL',
    hint: 'E SELL  Q SELL ALL  ESC DONE',
    qty: true, sorts: ['VALUE', 'NAME', 'TYPE'],
    empty: 'NOTHING LEFT TO SELL',
    rows: (ui) => {
      const j = junkItems(), jg = j.reduce((a, id) => a + sellPrice(id) * avail(id), 0);
      const top = j.length ? [{ id: null, name: 'SELL ALL JUNK', tag: `${jg}G`, ok: true, sub: `${j.length} KINDS OF TRADE GOODS`, lines: [['HIDES, TUSKS, OIL AND THE LIKE.', 4], ['GEAR, GEMS AND POTIONS ARE KEPT.', 4]] }] : [];
      return [...top, ...sorted(ui).map((id) => ({
        id, name: ITEMS[id].name, tag: `x${avail(id)}  ${sellPrice(id)}G`, ok: true,
        sub: `WORTH ${sellPrice(id)}G EACH`, lines: statLines(id),
      }))];
    },
    onSelect: (i, ui) => {
      const off = junkItems().length ? 1 : 0;
      if (off && i === 0) { const r = sellJunk(); ui.say(`SOLD ${r.n} FOR ${r.gold}G`, 13); sfx.play('coin'); return; }
      const id = sorted(ui)[i - off]; if (!id) return;
      const n = Math.min(avail(id), ui.qty ?? 1);
      if (precious(id, n) && !ui.confirm('sell:' + id, `SELL YOUR LAST ${ITEMS[id].name.toUpperCase()}? E AGAIN`)) return;
      sellN(id, n, ui);
    },
    onAlt: (i, ui) => {
      const off = junkItems().length ? 1 : 0; if (off && i === 0) return; const id = sorted(ui)[i - off]; if (!id) return;
      if (precious(id, avail(id)) && !ui.confirm('sellall:' + id, `SELL ALL ${ITEMS[id].name.toUpperCase()}? Q AGAIN`)) return;
      sellN(id, avail(id), ui);
    },
  });
}

// -------------------------------------------------------------------- forge
// A requirement line that reads as one: "✓ 50 GOLD (HAVE 2374)" in green, "■ 3 FROST LILY (HAVE 1)" in red.
export const need = (label, have, n) => [`${have >= n ? '✓' : '■'} ${n} ${label} (HAVE ${have})`, have >= n ? 8 : 11];
// ---- gear upgrades, +1 to +10 (tables and maths in systems/upgrades.js)
const slotKind = (id) => kindOf(ITEMS[id]);
const costReady = (c) => S.gold >= c.gold && count(c.mat) >= c.n && (!c.mat2 || count(c.mat2) >= c.n2);
const costLines = (c) => [
  need('GOLD', S.gold, c.gold),
  need(ITEMS[c.mat].name.toUpperCase(), count(c.mat), c.n),
  ...(c.mat2 ? [need(ITEMS[c.mat2].name.toUpperCase(), count(c.mat2), c.n2)] : []),
];
const costTag = (c) => `${c.gold}G`;
// Buy the next level for what is equipped in `slot`, if this smith can (cap) and you can afford it. Returns 'ok', 'short', 'cap', 'max' or 'none'.
export function buyUpgrade(slot, cap = 3) {
  const id = S.equip[slot];
  if (!id || !slotKind(id)) return 'none';
  S.upgrades = S.upgrades || {};
  const lv = S.upgrades[id] || 0;
  if (lv >= maxLevel()) return 'max';
  if (lv >= cap) return 'cap';
  const c = UPGRADE_COST[lv + 1];
  if (!costReady(c)) return 'short';
  S.gold -= c.gold; removeItem(c.mat, c.n); if (c.mat2) removeItem(c.mat2, c.n2);
  S.upgrades[own(id, slot)] = lv + 1; recalc();            // PR-08: this copy, not every copy of the item
  return 'ok';
}
const CAP_LINE = { 3: 'I can go no further. Emberhold smiths can.', 6: 'Only the Great Anvil goes past +6.' };
export async function upgradeMenu(who, slot, cap = 3) {
  const id = S.equip[slot];
  if (!id || !slotKind(id)) { await say(who, 'You have nothing equipped there that I can improve.'); return; }
  S.upgrades = S.upgrades || {};
  const kind = slotKind(id);
  if ((S.upgrades[id] || 0) >= maxLevel()) { await say(who, `That ${ITEMS[id].name} is as good as it will ever be.`); return; }
  if ((S.upgrades[id] || 0) >= cap) { await say(who, CAP_LINE[cap] || 'I cannot take it further.'); return; }
  await listScreen({
    title: 'FORGE: ' + (UPGRADE_SLOTS.find(([k]) => k === slot)?.[1] || 'GEAR'),
    hint: 'E UPGRADE   ESC DONE',
    rows: () => {
      const id = S.equip[slot], cur = S.upgrades[id] || 0;       // re-read: the first upgrade makes the worn copy its own item (PR-08)
      if (cur >= maxLevel()) return [{ id, name: ITEMS[id].name + ` +${maxLevel()}`, tag: 'MAX', ok: false, tagCol: 4, sub: 'FULLY UPGRADED', lines: statLines(id) }];
      if (cur >= cap) return [{ id, name: ITEMS[id].name + ` +${cur}`, tag: 'LIMIT', ok: false, tagCol: 4, sub: 'FORGE LIMIT REACHED', lines: statLines(id), desc: CAP_LINE[cap] || '' }];
      const c = UPGRADE_COST[cur + 1], ok = costReady(c);
      return [{
        id, name: `${ITEMS[id].name} +${cur + 1}`, tag: costTag(c), ok, sub: ok ? 'READY' : 'NEED MATERIALS',
        lines: [[gainBeforeAfter(kind, cur, kind === 'staff' ? ITEMS[id].spellMul ?? 1 : ITEMS[id].dmg || ITEMS[id].armor || ITEMS[id].block) || gainText(kind, cur), 8], [gainText(kind, cur), 8], ...costLines(c), ...statLines(id)],
        desc: c.mat === 'iron_ingot' ? 'Bandits carry iron ingots.' : c.mat === 'ash_iron' ? 'Ash iron comes from the Deep Mines.' : c.mat2 === 'winters_echo' ? 'An Ascended temper. A Winter\'s Echo lingers where a boss falls in New Game+.' : 'Ember ore and heart shards come from the deep forges and the fallen guardians.',
      }];
    },
    onSelect: (i, ui) => {
      const r = buyUpgrade(slot, cap);
      const id = S.equip[slot], cur = S.upgrades[id] || 0;
      if (r === 'short') { sfx.play('deny'); ui.say('NOT ENOUGH GOLD OR MATERIALS', 11); return; }
      if (r !== 'ok') return;
      sfx.play('forge'); bus.emit('toast', `${ITEMS[id].name.toUpperCase()} +${cur}`, 13);
      ui.say('UPGRADED TO +' + cur, 8);
    },
  });
}
// ---- PR-19: transfer a temper. Move every forge level of one item onto the piece you wear in its place (same kind: weapon,
// bow, staff, armour, helmet, shield), for a share of the gold those levels cost and no materials. The old item drops to +0.
// A smith only moves levels up to what it can forge itself.
export const transferCost = (lv, from = 0) => { let g = 0; for (let l = from + 1; l <= lv; l++) g += UPGRADE_COST[l].gold; return Math.ceil(g * TUNE.economy.transferShare); };
export const transferSources = (slot) => { const to = S.equip[slot], k = slotKind(to); return !to || !k ? [] : Object.keys(S.inv).filter((id) => id !== to && S.inv[id] > 0 && slotKind(id) === k && (S.upgrades?.[id] || 0) > (S.upgrades?.[to] || 0)); };
export function transferTemper(fromId, slot, cap = 3) {
  const to = S.equip[slot];
  if (!to || !transferSources(slot).includes(fromId)) return 'no';
  const lv = S.upgrades[fromId];
  if (lv > cap) return 'cap';
  const cost = transferCost(lv, S.upgrades[to] || 0);
  if (S.gold < cost) return 'short';
  S.gold -= cost; S.upgrades[own(to, slot)] = lv; delete S.upgrades[fromId]; recalc();
  return 'ok';
}
async function transferMenu(who, cap) {
  const slots = UPGRADE_SLOTS.filter(([slot]) => transferSources(slot).length);
  if (!slots.length) { await say(who, 'Wear the piece you want tempered, and carry the old one I tempered before. Same kind of thing, mind.'); return; }
  const c = await choose([...slots.map(([slot, name]) => `${name}: ${ITEMS[S.equip[slot]].name}`), 'Back']);
  if (c >= slots.length) return;
  const slot = slots[c][0]; let to = S.equip[slot];
  await listScreen({
    title: 'TRANSFER TO ' + ITEMS[to].name.toUpperCase(), hint: 'E TRANSFER   ESC DONE', empty: 'NOTHING TO TRANSFER',
    rows: () => transferSources(slot).map((id) => {
      const lv = S.upgrades[id], cost = transferCost(lv, S.upgrades[to] || 0), ok = lv <= cap && S.gold >= cost;
      return { id, name: `${ITEMS[id].name} +${lv}`, tag: lv > cap ? 'LIMIT' : cost + 'G', ok, tagCol: ok ? 13 : 11, sub: lv > cap ? `THIS FORGE GOES TO +${cap}` : `${ITEMS[to].name.toUpperCase()} BECOMES +${lv}`, lines: [need('GOLD', S.gold, cost), ['NO MATERIALS. THE OLD PIECE DROPS TO +0', 4], ...statLines(to)] };
    }),
    onSelect: (i, ui) => {
      const id = transferSources(slot)[i]; if (!id) return;
      const r = transferTemper(id, slot, cap);
      if (r !== 'ok') { sfx.play('deny'); ui.say(r === 'cap' ? 'BEYOND THIS FORGE' : 'NOT ENOUGH GOLD', 11); return; }
      to = S.equip[slot];                    // a handcrafted piece became its own copy, with a new id
      sfx.play('forge'); ui.say(`${ITEMS[to].name.toUpperCase()} IS NOW +${S.upgrades[to]}`, 8);
    },
  });
}
// Pick which equipped piece to improve, then the forge screen. `cap` is the highest level this smith can do.
export async function gearUpgradeMenu(who, cap = 3) {
  for (;;) {
    const have = UPGRADE_SLOTS.filter(([slot]) => S.equip[slot] && slotKind(S.equip[slot]));
    if (!have.length) { await say(who, 'You carry nothing I can improve.'); return; }
    const canMove = UPGRADE_SLOTS.some(([slot]) => transferSources(slot).length);
    const c = await choose([...have.map(([slot, name]) => `${name}: ${ITEMS[S.equip[slot]].name}${S.upgrades?.[S.equip[slot]] ? ' +' + S.upgrades[S.equip[slot]] : ''}`), ...(canMove ? ['Transfer a temper'] : []), 'Back']);
    if (canMove && c === have.length) { await transferMenu(who, cap); if (TABS.next != null) return; continue; }
    if (c >= have.length) return;
    await upgradeMenu(who, have[c][0], cap);
    if (TABS.next != null) return;                 // the player tabbed to another smith screen
  }
}

export const ENCHANTS = [
  { type: 'fire', name: 'Flame', mat: 'bone_dust', n: 3, gold: 90, power: 5, desc: 'hits count as FIRE (+5)' },
  { type: 'frost', name: 'Frost', mat: 'frost_lily', n: 3, gold: 90, power: 4, desc: 'hits count as FROST (+4) and slow' },
  { type: 'shock', name: 'Storm', mat: 'wolf_fang', n: 3, gold: 90, power: 6, desc: 'hits count as SHOCK (+6)' },
];
export async function enchantMenu(who) {
  const id = S.equip.weapon;
  if (!id) { await say(who, 'Wield a weapon first.'); return; }
  const rows = () => ENCHANTS.map((e) => {
    const have = count(e.mat), ok = S.gold >= e.gold && have >= e.n;
    return {
      id: e.mat, name: e.name + ' Enchant', tag: e.gold + 'G', ok,
      sub: S.enchants[S.equip.weapon]?.type === e.type ? 'ACTIVE' : ok ? 'READY' : 'NEED MATERIALS',
      desc: `Your ${ITEMS[id].name}: ${e.desc}. An element hits the weak x1.5 and gets through armour far better; some foes resist it.${ITEMS[id].elem && ITEMS[id].elem.type !== e.type ? ' Replaces its own ' + ITEMS[id].elem.type.toUpperCase() + '.' : ' Replaces any other enchant.'}`,
      tagCol: S.gold >= e.gold ? 13 : 11,                      // the price is red only when the gold is what is missing
      lines: [need(ITEMS[e.mat].name.toUpperCase(), have, e.n), need('GOLD', S.gold, e.gold)],
    };
  });
  await listScreen({
    title: 'ENCHANT: ' + ITEMS[id].name.toUpperCase(), hint: 'E ENCHANT   ESC DONE', rows,
    onSelect: (i, ui) => {
      const e = ENCHANTS[i];
      const cur = S.enchants[S.equip.weapon], base = ITEMS[id].elem;
      if (cur?.type === e.type) { sfx.play('deny'); ui.say('THAT ENCHANT IS ALREADY ON IT', 4); return; }
      if (!cur && base?.type === e.type && base.power >= e.power) { sfx.play('deny'); ui.say(`ITS OWN ${base.type.toUpperCase()} IS STRONGER`, 11); return; }
      if (S.gold < e.gold || count(e.mat) < e.n) { sfx.play('deny'); ui.say(`NEED ${e.n} ${ITEMS[e.mat].name.toUpperCase()} AND ${e.gold} GOLD`, 11); return; }
      const ownEl = ITEMS[id].elem;            // PR-13: overwriting the weapon's own element asks first
      if (ownEl && ownEl.type !== e.type && !S.enchants[S.equip.weapon] && !ui.confirm('ench:' + id + e.type, `REPLACE ITS OWN ${ownEl.type.toUpperCase()}? E AGAIN`)) return;
      S.gold -= e.gold; removeItem(e.mat, e.n);
      S.enchants[own(S.equip.weapon, 'weapon')] = { type: e.type, power: e.power };
      sfx.play('forge');
      bus.emit('toast', `${ITEMS[id].name.toUpperCase()} ENCHANTED: ${e.name.toUpperCase()}`, 15);
      ui.say(e.name.toUpperCase() + ' ENCHANT APPLIED', 15);
    },
  });
}

// ------------------------------------------------------------------ alchemy
export const RECIPES = [
  { id: 'hp_potion', needs: { snowberry: 2 } },
  { id: 'mp_potion', needs: { frost_lily: 2 } },
  { id: 'sp_potion', needs: { wolf_fang: 1, snowberry: 1 } },
  { id: 'hp_potion_g', needs: { snowberry: 3, wolf_fang: 1 } },
  { id: 'mp_potion_g', needs: { frost_lily: 3, bone_dust: 1 } },
  { id: 'berserker_draught', needs: { wolf_fang: 2, bone_dust: 1 } },
  { id: 'quicksilver_tonic', needs: { frost_lily: 1, snowberry: 1, wolf_fang: 1 } },
  { id: 'nightsight_elixir', needs: { frost_lily: 2, bone_dust: 1 } },
  { id: 'ironhide_brew', needs: { iron_ingot: 1, snowberry: 2, hide: 1 } },
  { id: 'frostward_tonic', needs: { frost_lily: 2, bone_dust: 2 } },
  { id: 'fen_tonic', needs: { marsh_orchid: 2, snowberry: 1 } },
  { id: 'bogward_brew', needs: { marsh_orchid: 2, bone_dust: 1 } },
  { id: 'moonlit_draught', needs: { moonpetal: 2, frost_lily: 1 } },
  { id: 'storm_brew', needs: { storm_feather: 2, frost_lily: 1 } },
];
const canBrew = (r) => Object.entries(r.needs).every(([k, n]) => count(k) >= n);
export async function brewMenu(who = 'Alchemy') {
  await listScreen({
    title: 'ALCHEMY', hint: 'E BREW   ESC DONE',
    rows: () => RECIPES.map((r) => {
      const ok = canBrew(r);
      return {
        id: r.id, name: ITEMS[r.id].name, tag: `x${count(r.id)}`, ok, tagCol: 4, sub: ok ? 'READY TO BREW' : 'NEED ITEMS',
        lines: Object.entries(r.needs).map(([k, n]) => need(ITEMS[k].name.toUpperCase(), count(k), n)),
      };
    }),
    onSelect: (i, ui) => {
      const r = RECIPES[i];
      if (!canBrew(r)) { sfx.play('deny'); ui.say('MISSING INGREDIENTS (HERBS AND REGION FINDS)', 11); return; }
      for (const [k, n] of Object.entries(r.needs)) removeItem(k, n);
      addItem(r.id);
      ui.say('BREWED ' + ITEMS[r.id].name.toUpperCase(), 8);
      sfx.play('potion');
    },
  });
}

// ----------------------------------------------------------------- fletching
export const FLETCH = [
  { id: 'fire_arrow', n: 5, arrows: 5, mat: 'bone_dust', matN: 1, gold: 12 },
  { id: 'bleed_arrow', n: 5, arrows: 5, mat: 'wolf_fang', matN: 1, gold: 12 },
];
export async function fletchMenu() {
  const can = (f) => S.arrows >= f.arrows && count(f.mat) >= f.matN && S.gold >= f.gold;
  await listScreen({
    title: 'FLETCHING', hint: 'E CRAFT   ESC DONE',
    rows: () => FLETCH.map((f) => ({
      id: f.id, name: `${ITEMS[f.id].name} x${f.n}`, tag: `${f.gold}G`, ok: can(f), sub: can(f) ? 'READY' : 'NEED ITEMS',
      lines: [need('ARROWS', S.arrows, f.arrows), need(ITEMS[f.mat].name.toUpperCase(), count(f.mat), f.matN), [`YOU HAVE ${count(f.id)}`, 4]],
    })),
    onSelect: (i, ui) => {
      const f = FLETCH[i];
      if (!can(f)) { sfx.play('deny'); ui.say('NEED ARROWS, A MATERIAL AND GOLD', 11); return; }
      S.arrows -= f.arrows; removeItem(f.mat, f.matN); S.gold -= f.gold; addItem(f.id, f.n);
      ui.say('CRAFTED ' + f.n + ' ' + ITEMS[f.id].name.toUpperCase(), 8); sfx.play('potion');
    },
  });
}

// ---------------------------------------------------------------- furnishing
export async function furnishMenu(scene) {
  S.flags.furn = S.flags.furn || {};
  await listScreen({
    title: 'FURNISH THE COTTAGE', hint: 'E BUY   ESC DONE',
    rows: () => FURNITURE.map((f) => {
      const own = !!S.flags.furn[f.id], ok = !own && S.gold >= f.price;
      return { id: f.tex === 'cauldron' ? 'snowberry' : null, name: f.name, tag: own ? 'OWNED' : f.price + 'G', tagCol: own ? 4 : ok ? 13 : 11, ok, sub: own ? 'IN THE ROOM' : ok ? 'CAN AFFORD' : `NEED ${f.price - S.gold} G`, desc: f.desc };
    }),
    onSelect: (i, ui) => {
      const f = FURNITURE[i];
      if (S.flags.furn[f.id]) { ui.say('YOU ALREADY HAVE THAT', 4); return; }
      if (S.gold < f.price) { sfx.play('deny'); ui.say('NOT ENOUGH GOLD', 11); return; }
      S.gold -= f.price; S.flags.furn[f.id] = true;
      scene.addFurniture(f);
      sfx.play('coin'); ui.say('PLACED: ' + f.name.toUpperCase(), 8);
    },
  });
}
export { recalc };

// Campfire cooking: turn fish and game into a five-minute meal buff.
export async function cookMenu() {
  await listScreen({
    title: 'CAMPFIRE', hint: 'E COOK   ESC DONE',
    rows: () => {
      const l = COOKABLE();
      if (!l.length) return [{ id: 'none', name: 'NOTHING TO COOK', tag: '', ok: false, tagCol: 4, sub: 'FISH AT ICE HOLES, HUNT DEER', lines: [] }];
      return l.map((r) => ({ id: r.to, name: ITEMS[r.to].name, tag: 'x' + count(r.to), ok: true, tagCol: 4, sub: r.label.toUpperCase(), lines: [[ITEMS[r.to].desc.toUpperCase().slice(0, 40), 5]] }));
    },
    onSelect: (i, ui) => {
      const l = COOKABLE();
      if (!l[i]) { sfx.play('deny'); return; }
      cook(l[i]);
      ui.say('COOKED ' + ITEMS[l[i].to].name.toUpperCase(), 8);
    },
  });
}

// ------------------------------------------------- repair, reforge, buy back
export async function repairMenu(who) {
  if (!durOn()) { await say(who, 'Your gear is not wearing out. (Turn on DURABILITY in Pause > System if you want it to.)'); return; }
  await listScreen({
    title: 'REPAIR', hint: 'E REPAIR   Q REPAIR ALL   ESC DONE', empty: 'EVERYTHING YOU CARRY IS IN GOOD SHAPE',
    rows: () => damaged().map((id) => {
      const c = repairCost(id), ok = S.gold >= c;
      return { id, name: ITEMS[id].name, tag: c + 'G', ok, tagCol: ok ? 13 : 11, sub: `${durShown(id)}/${durMax(id)}${durOf(id) <= 0 ? '  BROKEN' : ''}`, lines: statLines(id) };
    }),
    onSelect: (i, ui) => {
      const id = damaged()[i]; if (!id) return;
      const c = repairCost(id);
      if (S.gold < c) { sfx.play('deny'); ui.say('NOT ENOUGH GOLD', 11); return; }
      S.gold -= c; repairItem(id); sfx.play('upgrade'); ui.say('REPAIRED ' + ITEMS[id].name.toUpperCase(), 8);
    },
    onAlt: (i, ui) => {
      const all = damaged(), total = all.reduce((a, id) => a + repairCost(id), 0);
      if (!all.length) return;
      if (S.gold < total) { sfx.play('deny'); ui.say(`NEED ${total} GOLD FOR EVERYTHING`, 11); return; }
      S.gold -= total; all.forEach(repairItem); sfx.play('upgrade'); ui.say('ALL GEAR REPAIRED', 8);
    },
  });
}

const reforgeCost = (id) => ({ gold: 50 + 60 * rarityIndex(ITEMS[id]), ingots: 1 + rarityIndex(ITEMS[id]) });
const reforgeable = () => Object.keys(S.inv).filter((id) => ITEMS[id]?.gen && S.inv[id] > 0);
export async function reforgeMenu(who) {
  if (!reforgeable().length) { await say(who, 'I can only reforge the strange gear you find out in the Reach. Bring me some.'); return; }
  await listScreen({
    title: 'REFORGE', hint: 'E REFORGE   ESC DONE',
    rows: () => reforgeable().map((id) => {
      const c = reforgeCost(id), ok = S.gold >= c.gold && count('iron_ingot') >= c.ingots;
      return { id, name: ITEMS[id].name, tag: `${c.gold}G ${c.ingots}I`, ok, tagCol: ok ? 13 : 11, sub: ok ? 'NEW AFFIXES' : 'NEED GOLD AND INGOTS', lines: statLines(id), desc: ITEMS[id].desc };
    }),
    onSelect: (i, ui) => {
      const id = reforgeable()[i]; if (!id) return;
      const c = reforgeCost(id);
      if (S.gold < c.gold || count('iron_ingot') < c.ingots) { sfx.play('deny'); ui.say(`NEED ${c.gold} GOLD AND ${c.ingots} INGOT${c.ingots > 1 ? 'S' : ''}`, 11); return; }
      S.gold -= c.gold; removeItem('iron_ingot', c.ingots);
      reforgeGen(id); trimSockets(id); recalc(); sfx.play('upgrade'); ui.say('REFORGED: ' + ITEMS[id].name.toUpperCase(), 8);
    },
  });
}

// ---- PR-26: Ascend a generated item one rarity at the Great Anvil (Magic -> Rare -> Legendary, and Mythic in New Game+)
export const ascendCost = (id) => { const nx = RARITY[rarityIndex(ITEMS[id]) + 1]; return nx ? TUNE.economy.ascend[nx.id] || null : null; };
const ascendable = () => Object.keys(S.inv).filter((id) => ITEMS[id]?.gen && S.inv[id] > 0 && ascendCost(id) && rarityIndex(ITEMS[id]) >= 1 && (!RARITY[rarityIndex(ITEMS[id]) + 1].ngOnly || ngLevel() > 0));
const costOk = (c) => Object.entries(c).every(([k, n]) => (k === 'gold' ? S.gold : count(k)) >= n);
export function ascendItem(id) {
  const c = ascendCost(id);
  if (!c || !ascendable().includes(id)) return 'no';
  if (!costOk(c)) return 'short';
  for (const [k, n] of Object.entries(c)) if (k === 'gold') S.gold -= n; else removeItem(k, n);
  ascendGen(id); trimSockets(id); recalc();
  return 'ok';
}
export async function ascendMenu(who) {
  if (!ascendable().length) { await say(who, 'The Anvil raises found gear a rank: Magic to Rare, Rare to Legendary. Bring me some.'); return; }
  await listScreen({
    title: 'ASCEND', hint: 'E ASCEND   ESC DONE',
    rows: () => ascendable().map((id) => {
      const c = ascendCost(id), ok = costOk(c), nx = RARITY[rarityIndex(ITEMS[id]) + 1];
      return { id, name: ITEMS[id].name, tag: `${c.gold}G`, ok, tagCol: ok ? 13 : 11, sub: `TO ${nx.name.toUpperCase()}`, lines: [...Object.entries(c).filter(([k]) => k !== 'gold').map(([k, n]) => need(ITEMS[k].name.toUpperCase(), count(k), n)), need('GOLD', S.gold, c.gold), ...statLines(id)], desc: 'A higher rank and new affixes, rolled again. ' + (ITEMS[id].desc || '') };
    }),
    onSelect: (i, ui) => {
      const id = ascendable()[i]; if (!id) return;
      const r = ascendItem(id);
      if (r !== 'ok') { sfx.play('deny'); ui.say('NOT ENOUGH GOLD OR MATERIALS', 11); return; }
      sfx.play('forge'); ui.say('ASCENDED: ' + ITEMS[id].name.toUpperCase(), 14);
    },
  });
}

export async function buybackMenu(who) {
  const list = () => (S.buyback || []).filter((r) => r.n > 0 && ITEMS[r.id]);
  if (!list().length) { await say(who, 'You have not sold me anything lately.'); return; }
  await listScreen({
    title: who.toUpperCase() + ': BUY BACK', hint: 'E BUY ONE   ESC DONE', empty: 'NOTHING TO BUY BACK',
    rows: () => list().map((r) => { const p = Math.max(1, Math.round(r.paid / r.n * 1.2)); return { id: r.id, name: ITEMS[r.id].name, tag: `x${r.n}  ${p}G`, ok: S.gold >= p, tagCol: S.gold >= p ? 13 : 11, sub: `SOLD FOR ${Math.round(r.paid / r.n)}G EACH`, lines: statLines(r.id) }; }),
    onSelect: (i, ui) => {
      const r = list()[i]; if (!r) return;
      const p = Math.max(1, Math.round(r.paid / r.n * 1.2));
      if (S.gold < p) { sfx.play('deny'); ui.say('NOT ENOUGH GOLD', 11); return; }
      S.gold -= p; r.paid -= Math.round(r.paid / r.n); r.n--; addItem(r.id); sfx.play('coin'); ui.say('BOUGHT BACK ' + ITEMS[r.id].name.toUpperCase(), 8);
    },
  });
}

// ----------------------------------------------------------------- home stash
export async function stashMenu() {
  S.stash = S.stash || {};
  const carried = () => Object.keys(S.inv).filter((id) => ITEMS[id] && S.inv[id] > wornN(id) && ITEMS[id].type !== 'quest');
  const stored = () => Object.keys(S.stash).filter((id) => S.stash[id] > 0 && ITEMS[id]);
  for (;;) {
    const c = await choose(['Put things in the stash', 'Take things out', 'Close']);
    if (c === 0) {
      await listScreen({ title: 'STASH: DEPOSIT', hint: 'E PUT  Q PUT ALL  ESC DONE', empty: 'NOTHING TO STORE', qty: true,
        rows: () => carried().map((id) => ({ id, name: ITEMS[id].name, tag: 'x' + (S.inv[id] - wornN(id)), ok: true, sub: 'IN YOUR PACK', lines: statLines(id) })),
        onSelect: (i, ui) => { const id = carried()[i]; if (!id) return; const n = Math.min(ui.qty ?? 1, S.inv[id] - wornN(id)); S.inv[id] -= n; if (S.inv[id] <= 0) delete S.inv[id]; S.stash[id] = (S.stash[id] || 0) + n; sfx.play('select'); ui.say(`STORED ${n > 1 ? n + ' X ' : ''}${ITEMS[id].name.toUpperCase()}`, 8); },
        onAlt: (i, ui) => { const id = carried()[i]; if (!id) return; const n = S.inv[id] - wornN(id); S.inv[id] -= n; if (S.inv[id] <= 0) delete S.inv[id]; S.stash[id] = (S.stash[id] || 0) + n; sfx.play('select'); ui.say(`STORED ${n}`, 8); } });
    } else if (c === 1) {
      await listScreen({ title: 'STASH: TAKE', hint: 'E TAKE  Q TAKE ALL  ESC DONE', empty: 'THE STASH IS EMPTY', qty: true,
        rows: () => stored().map((id) => ({ id, name: ITEMS[id].name, tag: 'x' + S.stash[id], ok: true, sub: 'IN THE STASH', lines: statLines(id) })),
        onSelect: (i, ui) => { const id = stored()[i]; if (!id) return; const n = Math.min(ui.qty ?? 1, S.stash[id]); S.stash[id] -= n; if (S.stash[id] <= 0) delete S.stash[id]; addItem(id, n); sfx.play('select'); ui.say(`TOOK ${n > 1 ? n + ' X ' : ''}${ITEMS[id].name.toUpperCase()}`, 8); },
        onAlt: (i, ui) => { const id = stored()[i]; if (!id) return; const n = S.stash[id]; delete S.stash[id]; addItem(id, n); sfx.play('select'); ui.say(`TOOK ${n}`, 8); } });
    } else return;
  }
}
