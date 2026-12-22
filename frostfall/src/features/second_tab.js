// The game was open in two tabs and the one that saved is closed (SY18). If it wrote a newer save than this game grew from, the
// player chooses: load that save, or carry on here and save over it. With nothing newer to lose this tab simply saves again.
// The rules of who saves are in systems/save.js (tabs, askTabs, takeOver); the title screen takes over by itself.
import { registerTicker } from '../scenes/gameHooks.js';
import { S } from '../systems/state.js';
import { ui } from '../systems/ui.js';
import { bus } from '../systems/bus.js';
import { runScript, say, choose } from '../systems/dialogue.js';
import { tabs, takeOver, newerSave, homeSlot, loadGame, saveGame, fmtTime } from '../systems/save.js';

const ago = (t) => { const m = Math.max(0, Math.floor((Date.now() - t) / 60000)); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 2880 ? `${Math.floor(m / 60)} h ago` : `${Math.floor(m / 1440)} days ago`; };

export async function askWhichGame(sc) {
  const newer = newerSave();
  if (!newer) { takeOver(); bus.emit('toast', 'THE OTHER TAB IS CLOSED. THIS TAB SAVES AGAIN', 15); saveGame(sc, { quiet: true }); return; }
  await say('', `The other tab is closed. Its save in slot ${homeSlot()} is newer than this game: level ${newer.level}, ${fmtTime(newer.playtime)} played, saved ${ago(newer.t)}. Here: level ${S.charLevel || 1}, ${fmtTime(S.playtime)}.`);
  const c = await choose(['Load the newer save', 'Keep this game and save over it', 'Decide later (this tab does not save)']);
  if (!tabs.gone) { bus.emit('toast', 'THE OTHER TAB IS OPEN AGAIN. THIS TAB WILL NOT SAVE', 11); return; }
  if (c === 0) {
    if (!loadGame(homeSlot())) return;
    takeOver(); ui.releaseAll();
    sc.scene.restart({ map: S.map, spawn: S.spawn, pos: S.x != null ? { x: S.x, y: S.y } : null });
    bus.emit('toast', 'GAME LOADED', 15);
  } else if (c === 1) { takeOver(); saveGame(sc, { slot: homeSlot() }); } else tabs.later = true;      // asks again at the next SAVE GAME or campfire
}

registerTicker('secondTab', (sc) => {
  if (!tabs.gone || tabs.later || !sc.safeToSave() || ui.modal) return;
  runScript(() => askWhichGame(sc));
}, 2369);
