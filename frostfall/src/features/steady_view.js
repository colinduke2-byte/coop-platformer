// A steady picture while you move (docs/PERFORMANCE_REVIEW.md). Runs once per frame, after the bodies have moved and before
// anything is drawn. Visual only: no rule, speed or timing depends on it.
//  - Camera. Phaser's follow rounds its position down every frame and carries on from the rounded value, so the hero trembled
//    by a pixel dozens of times a second, sat off-centre in a different way for each direction, and followed faster on a
//    120 Hz screen. Here the smooth position keeps its fractions, eases by time instead of by frame, and the hero's place on
//    the screen only changes when the ease really moves it.
//  - What a body carries (shadow, held blade or shield, nocked arrow) is placed by its update, before the body moves: it is
//    carried along by the same step, so it no longer trails a pixel behind.
//  - Health bars and the lock-on brackets are drawn where their owner is now.
//  - The darkness layer's light holes are cut for this frame's camera, not the last one's, so lights stay on their lamps.
import { registerListener } from '../scenes/gameHooks.js';
import { W, H } from '../config.js';
import { TUNE } from '../data/tuning.js';

const CARRIED = ['shadow', 'heldImg', 'aim', 'weaponImg'];
function carry(o) {
  const b = o?.body;
  if (!b || !b.enable || !b.moves || b.world?.isPaused) return;
  const dx = b._tx, dy = b._ty;                                // what Body.postUpdate just added to the sprite
  if (!dx && !dy) return;
  for (let i = 0; i < CARRIED.length; i++) { const c = o[CARRIED[i]]; if (c?.scene && c.visible) { c.x += dx; c.y += dy; } }
}

// The hero's distance from the smooth scroll position as whole pixels; it keeps its value until that is clearly wrong.
const hold = (was, now) => (was === null || Math.abs(now - was) > 0.75 ? Math.round(now) : was);

function follow(sc, st, ms) {
  const cam = sc.cameras.main, p = sc.player;
  if (!p?.active) return;
  const k = 1 - Math.pow(1 - TUNE.steadyView.follow, Math.min(ms, 50) * 0.06);        // the share per 1/60 s, whatever the screen's rate
  const ease = (from, to) => (Math.abs(to - from) < 0.01 ? to : from + (to - from) * k);
  const x = cam.clampX(ease(st.x ?? p.x - W / 2, p.x - W / 2)), y = cam.clampY(ease(st.y ?? p.y - H / 2, p.y - H / 2));
  st.ox = hold(st.ox, p.x - x); st.oy = hold(st.oy, p.y - y);
  st.x = x; st.y = y;
  cam.scrollX = Math.floor(cam.clampX(Math.floor(p.x) - st.ox)); cam.scrollY = Math.floor(cam.clampY(Math.floor(p.y) - st.oy));
  // the camera refreshes these only when it draws; the lights, the HUD's markers and the sound's stereo read them before that
  cam.midPoint.set(cam.scrollX + W / 2, cam.scrollY + H / 2);
  cam.worldView.setTo(cam.scrollX, cam.scrollY, W, H);
}

registerListener('scene:game', (sc) => {
  const st = { x: null, y: null, ox: null, oy: null, lx: null, ly: null }, cam = sc.cameras.main;
  cam.stopFollow();
  const after = (time, ms) => {
    carry(sc.player);
    const foes = sc.enemies?.getChildren(); if (foes) for (let i = 0; i < foes.length; i++) carry(foes[i]);
    carry(sc.follower); carry(sc.hound); carry(sc.pony);
    follow(sc, st, ms);
    if (sc.barsDue) { sc.barsDue = false; sc.drawBars(); }
    if (sc.player?.target) sc.player.drawLock();
    if (sc.lightsDue || cam.scrollX !== st.lx || cam.scrollY !== st.ly) { sc.lightsDue = false; st.lx = cam.scrollX; st.ly = cam.scrollY; sc.updateLighting(0); }
  };
  sc.events.on('postupdate', after);
  sc.events.once('shutdown', () => sc.events.off('postupdate', after));
}, 'steadyView');
