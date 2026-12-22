// A hunt that can always be finished (DA25): the Vale holds only 5 to 9 dew sprites, and a killed crew stays away six days, so
// The Thieving Sprites could run dry. While a step marked `back: region` needs more kills than there are creatures left there,
// the fallen ones come back, one screen or more away from you.
import { registerTicker } from '../scenes/gameHooks.js';
import { S } from '../systems/state.js';
import { T } from '../config.js';
import { isGone } from '../systems/bless.js';
import { CHAINS } from '../data/regions4_story.js';

const AWAY = 340;      // px from the player: outside the picture, and past the range where the world wakes its creatures (300)
let steps = null;
export function restock(sc) {
  steps ||= CHAINS.flatMap((c) => c.steps).filter((st) => st.goal.back);
  for (const st of steps) {
    const q = S.quests[st.qid], [kind, n] = st.goal.kills;
    if (q?.status !== 'active' || sc.mapId !== st.goal.back) continue;
    const need = n - ((S.kills[kind] || 0) - (q.base || 0)); if (need <= 0) continue;
    const all = sc.built.entities.filter((e) => e.t === 'enemy' && e.kind === kind), gone = all.filter((e) => isGone(`${sc.mapId}:${e._i}`));
    if (all.length - gone.length >= need) continue;
    for (const e of gone) {
      const wx = (e.x + 0.5) * T, wy = (e.y + 0.5) * T, key = `${sc.mapId}:${e._i}`;
      if (Math.hypot(wx - sc.player.x, wy - sc.player.y) < AWAY) continue;
      delete S.killed[key];
      if (!sc.pend.some((p) => p.key === key && !p.live?.dead)) sc.pend.push({ spec: { ...e }, key, wx, wy, live: null });
    }
  }
}
registerTicker('huntRestock', (sc, dt) => {
  if (!sc.def.stream || !sc.player) return;
  sc.restockT = (sc.restockT || 0) - dt; if (sc.restockT > 0) return;
  sc.restockT = 1; restock(sc);
}, 2367);
