// A steady picture while you move (features/steady_view.js) and no wasted frame between a key and the move (systems/perf.js).
//   node test/stage144_steady.mjs
import { launch, check, failCount } from './harness.mjs';
const h = await launch({ paused: true });
await h.open('scene=game&map=forest&spawn=west&seed=424242');
await h.frames(60);
for (const hz of [60, 120]) {
  const r = await h.ev(async (hz) => {
    const { S, keys, game } = window.__ff, g = game.scene.getScene('Game'), p = g.player, cam = g.cameras.main, dt = 1000 / hz, step = (n, f) => window.__ffStep.frames(n, dt, f);
    // an open lane with nobody in it
    g.enemies.getChildren().forEach((e) => { e.update = () => {}; e.body.enable = false; }); g.pend = []; p.hurt = () => {};
    g.physics.world.colliders.getActive().forEach((c) => { c.active = false; }); g.physics.world.staticTree.clear();
    for (const row of g.layer.layer.data) for (const t of row) t.resetCollision(false);
    p.setPosition(g.worldW / 2, g.worldH / 2); p.body.reset(p.x, p.y); await step(2 * hz);
    const at = (o) => [Math.floor(o.x) - cam.scrollX, Math.floor(o.y) - cam.scrollY], x0 = p.x, whole = Number.isInteger(cam.scrollX);
    const rest0 = at(p); let lag = 0, i = 0;
    keys._press('KeyD'); await step(5, () => { i++; if (!lag && p.x > x0) lag = i; return false; });
    await step(hz * 2);
    let hero = 0, shadow = 0, lights = 0, was = at(p), n = 0, lit = null; const ul = g.updateLighting; g.updateLighting = function (d) { lit = cam.worldView.x; return ul.call(this, d); };
    S.time = 23 * 60;
    await step(hz, () => { const a = at(p), s = at(p.shadow); if (a[0] !== was[0] || a[1] !== was[1]) hero++; if (s[0] !== a[0] || s[1] !== a[1] + 7) shadow++; if (lit !== cam.scrollX) lights++; was = a; n++; return false; });
    delete g.updateLighting; keys._release('KeyD'); await step(3 * hz);
    return { lag, hero, shadow, lights, n, rest0, rest: at(p), run: was, whole };
  }, hz);
  const j = JSON.stringify(r);
  check(`${hz} Hz: the frame that reads the key shows the move`, r.lag === 1, j);
  check(`${hz} Hz: running, the hero holds still on the screen`, r.n === hz && r.hero <= 1, j);
  check(`${hz} Hz: the shadow never slips from under the hero`, r.shadow === 0, j);
  check(`${hz} Hz: the light holes are cut for the picture they are drawn in`, r.lights === 0, j);
  check(`${hz} Hz: the camera trails about as far as before, and centres the hero at rest`, r.run[0] >= 164 && r.run[0] <= 172 && r.rest[0] === 160 && r.rest[1] === 90, j);
}
// a menu or a conversation freezes the world, not the end of the camera's ease: the lights must follow it
const f = await h.ev(async () => {
  const { keys, game } = window.__ff, g = game.scene.getScene('Game'), cam = g.cameras.main; let lit = null; const ul = g.updateLighting; g.updateLighting = function (d) { lit = cam.worldView.x; return ul.call(this, d); };
  keys._press('KeyA'); await window.__ffStep.frames(60, 1000 / 60); keys._release('KeyA'); g.openMenu(-1, 'ITEMS');
  const x0 = cam.scrollX, t = g.player.x; let off = 0; await window.__ffStep.frames(60, 1000 / 60, () => { if (lit !== cam.scrollX) off++; return false; });
  return { off, moved: cam.scrollX - x0, still: g.player.x - t };
});
check('frozen world: the lights keep to the camera while it settles', f.off === 0, JSON.stringify(f));
check('no page errors', h.errors.length === 0, h.errors.join('\n'));
await h.close();
console.log(failCount() ? 'STEADY FAILED' : 'STEADY OK');
process.exit(failCount() ? 1 : 0);
