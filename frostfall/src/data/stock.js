// Daily shop rotation and buy-back. The stock changes every in-game day and differs per run seed.
import { S } from '../systems/state.js';
import { today } from '../systems/bless.js';
import { ITEMS } from './items.js';
import { storyFraction } from '../systems/enemyscale.js';

const rngFor = (who) => {
  let h = ((S.seed || 1) ^ (today() * 2654435761) ^ [...who].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) >>> 0;
  return () => { h = (Math.imul(h ^ (h >>> 15), 2246822507) + 3266489917) >>> 0; return h / 4294967296; };
};

// [id, price x value, bundle size (optional), story share needed (optional, PR-11: no endgame gear in the first village)]
export const POOLS = {
  Hilda: [['woodsmans_bill', 1.9], ['iron_halberd', 1.8, 0, 0.1], ['warhammer', 1.9, 0, 0.55], ['crossbow', 1.8, 0, 0.3], ['hand_axe', 1.9], ['hunting_spear', 1.9], ['iron_mace', 1.9], ['bearded_axe', 2.1], ['ash_spear', 2.1], ['war_mace', 2.1], ['steel_sword', 1.9], ['hunter_garb', 1.9], ['iron_helm', 1.9], ['leather_cap', 1.9], ['bulwark_helm', 1.7, 0, 0.3], ['bulwark_plate', 1.7, 0, 0.3], ['iron_shield', 1.9], ['iron_greatsword', 1.8], ['skinning_knife', 1.9], ['fire_arrow', 2, 6]],
  Mirra: [['walking_staff', 2], ['frost_circlet', 1.8], ['hunter_hood', 1.8], ['hazel_staff', 1.6], ['tome_embernova', 1.5], ['tome_glacier', 1.5], ['tome_blink', 1.6], ['tome_shock', 1.6], ['tome_nova', 1.6], ['tome_wolf', 1.6], ['tome_meteor', 1.5], ['berserker_draught', 2], ['quicksilver_tonic', 2], ['nightsight_elixir', 2], ['ironhide_brew', 2], ['frostward_tonic', 2], ['mp_potion_g', 2], ['hp_potion_g', 2]],
  // everyone else who asks: the traders and smiths of the other towns, the hamlets, trapper, hermit (DA26). Nothing here is on
  // one of their own fixed lists; prices follow Hilda's and Mirra's.
  hub: [['berserker_draught', 2], ['quicksilver_tonic', 2], ['nightsight_elixir', 2], ['ironhide_brew', 2], ['frostward_tonic', 2], ['mp_potion_g', 2], ['fire_arrow', 2, 6], ['bleed_arrow', 2, 6], ['lockpick', 2.5, 5],
    ['warm_amulet', 2], ['mana_ring', 2], ['bear_charm', 2], ['skinning_knife', 1.9], ['hunter_garb', 1.9], ['hunter_hood', 1.8], ['iron_helm', 1.9], ['bearded_axe', 2.1], ['ash_spear', 2.1], ['war_mace', 2.1],
    ['iron_halberd', 1.8, 0, 0.1], ['gem_amber', 2.2, 0, 0.2], ['gem_sapphire', 2.2, 0, 0.2], ['gem_emerald', 2.2, 0, 0.2], ['gem_topaz', 2.2, 0, 0.2], ['crossbow', 1.8, 0, 0.3]],
};

// n wares for today: [{ id, price, once?, n?, name? }]
export function dailyWares(who, n = 3) {
  const story = storyFraction(), pool = (POOLS[who] || POOLS.hub).filter((w) => !(w[3] > story)), R = rngFor(who), out = [];
  while (out.length < n && pool.length) {
    const [id, mul, qty] = pool.splice(Math.floor(R() * pool.length), 1)[0];
    if (!ITEMS[id]) continue;
    const price = Math.round(ITEMS[id].value * mul);
    out.push(qty ? { id, price: Math.round(price * qty * 0.8), n: qty, name: `${ITEMS[id].name} x${qty}` } : { id, price, once: !(ITEMS[id].type === 'potion' || ITEMS[id].type === 'elixir' || ITEMS[id].type === 'ammo') });
  }
  return out;
}

// Sold items you may buy back (last 8), at 120% of what you were paid.
export function noteSold(id, n, paid) {
  S.buyback = S.buyback || [];
  const row = S.buyback.find((r) => r.id === id);
  if (row) { row.n += n; row.paid += paid; } else S.buyback.unshift({ id, n, paid });
  S.buyback = S.buyback.slice(0, 8);
}
