// Performance review tool (docs/PERFORMANCE_REVIEW.md). Not part of the suite: run it by hand, on production builds.
//   npx vite build --outDir /tmp/a      (one build per version to compare)
//   node test/perf_review.mjs cost   /tmp/a [/tmp/b]     CPU per frame, GL work per frame, garbage, by scene (A and B alternate)
//   node test/perf_review.mjs pixels /tmp/a /tmp/b       are the pictures of both builds the same, pixel by pixel?
//   node test/perf_review.mjs motion /tmp/a [/tmp/b]     steadiness of the hero, the camera and shadows at 60 / 120 / 144 Hz, and input lag in frames
// Frames are stepped (no vsync wait), with a seeded Math.random, on the WebGL renderer. The sandbox has a software GPU, so GPU time is not
// measured; the GL calls are counted instead.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { launchBrowser } from './harness.mjs';

const [mode = 'cost', ...dirs] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const opt = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.split('=')[1] : d; };
const ROUNDS = Number(opt('rounds', 3)), FRAMES = Number(opt('frames', 400)), ONLY = opt('only', '');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/json' };
const serve = (dir) => new Promise((res) => {
  const s = http.createServer((q, r) => {
    const f = path.join(dir, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
    fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(b); } });
  }).listen(0, () => res({ url: `http://localhost:${s.address().port}/`, close: () => s.close() }));
});

// In the page, before the game: a seeded Math.random, a clock that follows stepped frames, and counters on every GL call that matters.
function setup() {
  let a = 0x5eed;
  Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const real = performance.now.bind(performance), base = location.search.includes('still') ? 1.7e12 : Date.now() - real();
  // for the pixel comparison nothing may depend on real time: the clock stands still and no frame runs until the script steps one
  let frozen = location.search.includes('still') ? 1000 : null;
  const timers = new Map(); let tid = 1e6;
  if (frozen) {
    delete window.AudioContext; delete window.webkitAudioContext;          // the audio clock is real time, and a skipped sound draws no random pitch
    window.requestAnimationFrame = () => 0;
    window.setTimeout = (f, ms = 0, ...x) => { timers.set(++tid, { f, x, at: frozen + ms }); return tid; };
    window.setInterval = (f, ms = 0, ...x) => { timers.set(++tid, { f, x, at: frozen + ms, every: Math.max(1, ms) }); return tid; };
    window.clearTimeout = window.clearInterval = (id) => timers.delete(id);
  }
  performance.now = () => frozen ?? real(); Date.now = () => Math.floor(base + performance.now());
  const gl = (window.__gl = { draws: 0, verts: 0, binds: 0, fbos: 0, uploadKB: 0, texUploads: 0, programs: 0 });
  for (const P of [window.WebGLRenderingContext?.prototype, window.WebGL2RenderingContext?.prototype]) {
    if (!P) continue;
    const wrap = (n, f) => { const o = P[n]; P[n] = function (...x) { f(...x); return o.apply(this, x); }; };
    wrap('drawArrays', (m, s, c) => { gl.draws++; gl.verts += c; }); wrap('drawElements', (m, c) => { gl.draws++; gl.verts += c; });
    wrap('bindTexture', () => gl.binds++); wrap('bindFramebuffer', () => gl.fbos++); wrap('useProgram', () => gl.programs++);
    wrap('bufferSubData', (t, o, d) => { gl.uploadKB += (d.byteLength || 0) / 1024; }); wrap('bufferData', (t, d) => { gl.uploadKB += ((d && d.byteLength) || 0) / 1024; });
    wrap('texImage2D', () => gl.texUploads++); wrap('texSubImage2D', () => gl.texUploads++);
  }
  const ch = new MessageChannel(), q = []; ch.port1.onmessage = () => q.shift()?.();
  const yieldNow = () => new Promise((r) => { q.push(r); ch.port2.postMessage(0); });
  window.__real = real;
  // step n frames of dt ms; before(i) and after(i, cpuMs) run around each
  window.__step = async (n, dt, before, after) => {
    const g = window.__ff.game, L = g.loop; if (L.running) L.sleep(); frozen = Math.max(frozen ?? real(), L.lastTime);
    for (let i = 0; i < n; i++) {
      frozen += dt; before?.(i);
      for (const [id, t] of [...timers]) if (timers.has(id) && t.at <= frozen) { if (t.every) t.at += t.every; else timers.delete(id); t.f(...t.x); }
      L.now = frozen; L.rawDelta = L.delta = dt; L.time += dt;
      const t = real(); g.step(frozen, dt); const ms = real() - t;
      L.lastTime = frozen; L.frame++; after?.(i, ms); await yieldNow();
    }
  };
}

const CROWD = `const kinds=['wolf','draugr','bandit','wight'];for(let i=0;i<25;i++)g.addEnemy(kinds[i%4],g.player.x+40+(i%6)*22,g.player.y-40+Math.floor(i/6)*22);`;
const SCENES = {
  reach_run: { q: 'map=forest&spawn=west', run: true },
  reach_crowd: { q: 'map=forest&spawn=west', js: CROWD, fight: true },
  reach_night_crowd: { q: 'map=forest&spawn=west', js: 'S.time=23*60;' + CROWD, fight: true },
  reach_blizzard: { q: 'map=forest&spawn=west', js: `S.weather='blizzard';g.applyWeather();`, run: true },
  highlands_storm: { q: 'map=highlands&spawn=entry', js: `S.weather='storm';g.applyWeather();`, run: true },
  village_night: { q: 'map=village', js: 'S.time=23*60;', run: true },
  boss_crypt: { q: 'map=throne&spawn=entry', js: `const b=g.boss;if(b){g.player.setPosition(b.x,b.y+50);g.player.body.updateFromGameObject?.();}`, fight: true },
  delve_barrow: { q: 'map=barrow0&spawn=entry', js: "g.exits=[];for(let i=0;i<8;i++)g.addEnemy('draugr',g.player.x-30+i*9,g.player.y-40);", fight: true },
  menu_items: { q: 'map=forest&spawn=west', menu: 'ITEMS' },
  menu_map: { q: 'map=forest&spawn=west', menu: 'MAP' },
  title: { q: '', title: true },
};
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const f2 = (x) => (Math.abs(x) >= 100 ? x.toFixed(0) : Math.abs(x) >= 10 ? x.toFixed(1) : x.toFixed(2));

async function openPage(browser, url, q) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
  await page.addInitScript(setup);
  await page.goto(url + '?seed=424242&' + q);
  await page.waitForFunction(() => window.__ff?.game?.isBooted && window.__ff.game.scene.getScenes(true).length, null, { timeout: 60000 });
  return page;
}

async function cost(page, sc) {
  return page.evaluate(async ({ sc, FRAMES }) => {
    const { game, S, keys } = window.__ff, g = game.scene.getScene('Game'), step = window.__step;
    await step(60, 1000 / 60);
    if (!sc.title) { g.player.hurt = () => {}; S.hp = S.maxHp = 9999; if (sc.js) new Function('g', 'S', sc.js)(g, S); if (sc.menu) g.openMenu(-1, sc.menu); await step(150, 1000 / 60); }
    // where the time goes
    const part = {}; const time = (o, k, n) => { const f = o[k]; o[k] = function (...a) { const t = window.__real(); try { return f.apply(this, a); } finally { part[n] = (part[n] || 0) + window.__real() - t; } }; };
    time(game.renderer, 'render', 'render');
    if (!sc.title) { time(g.sys, 'sceneUpdate', 'gameUpdate'); const h = game.scene.getScene('Hud'); if (h?.sys) time(h.sys, 'sceneUpdate', 'hud'); time(g.physics.world.colliders, 'update', 'x'); }
    window.gc?.(); await step(2, 1000 / 60);
    const gl0 = { ...window.__gl }, ms = []; for (const k in part) part[k] = 0;
    let last = performance.memory.usedJSHeapSize, grown = 0, gcs = 0;
    const dirs = ['KeyD', 'KeyS', 'KeyA', 'KeyW'];
    await step(FRAMES, 1000 / 60, (i) => {
      if (sc.run && i % 60 === 0) { dirs.forEach((k) => keys._release(k)); keys._press(dirs[Math.floor(i / 60) % 4]); if (i % 120 === 0) keys._press(dirs[(Math.floor(i / 60) + 1) % 4]); }
      if (sc.fight && i % 20 === 0) { keys._release('KeyJ'); keys._press('KeyJ'); }
    }, (i, t) => { ms.push(t); const m = performance.memory.usedJSHeapSize; if (m >= last) grown += m - last; else gcs++; last = m; });
    const o = { ms, kb: grown / 1024 / FRAMES, gcs };
    for (const k of ['render', 'gameUpdate', 'hud']) o[k] = (part[k] || 0) / FRAMES;
    for (const k in gl0) o[k] = (window.__gl[k] - gl0[k]) / FRAMES;
    o.objs = sc.title ? 0 : g.children.list.length; o.foes = sc.title ? 0 : g.enemies.getLength();
    return o;
  }, { sc, FRAMES });
}

// Hold a direction, and look at where things are on the 320x180 screen each frame, as the renderer rounds them.
async function motion(page, hz) {
  return page.evaluate(async (hz) => {
    const { game, S, keys } = window.__ff, g = game.scene.getScene('Game'), step = window.__step, dt = 1000 / hz, cam = g.cameras.main, p = g.player, out = {};
    await step(60, 1000 / 60); S.hp = S.maxHp = 9999; p.hurt = () => {};
    g.enemies.getChildren().forEach((e) => { e.update = () => {}; e.setPosition(-500, -500); e.body.enable = false; }); g.pend = [];
    // an open lane: no walls, so only the camera and the step are measured
    g.physics.world.colliders.getActive().forEach((c) => { c.active = false; }); g.physics.world.staticTree.clear();
    for (const row of g.layer.layer.data) for (const t of row) t?.resetCollision(false);
    const at = (o) => [Math.floor(o.x) - Math.floor(cam.scrollX), Math.floor(o.y) - Math.floor(cam.scrollY)];      // as Phaser's roundPixels draws them
    const sc0 = S.sp; let lit = [0, 0]; const ul = g.updateLighting; g.updateLighting = function (dt) { const v = this.cameras.main.worldView; lit = [v.x, v.y]; return ul.call(this, dt); };
    for (const [name, ks] of Object.entries({ right: ['KeyD'], left: ['KeyA'], down: ['KeyS'], diag: ['KeyD', 'KeyS'] })) {
      p.setPosition(g.worldW / 2, g.worldH / 2); p.body.reset(p.x, p.y); cam.centerOn(p.x, p.y);
      await step(hz, dt); S.sp = sc0;
      let lag = null; const x0 = p.x, y0 = p.y;
      ks.forEach((k) => keys._press(k));
      await step(Math.round(hz * 1.5), dt, null, (i) => { if (lag === null && Math.hypot(p.x - x0, p.y - y0) > 0.001) lag = i + 1; });
      const hero = [], shad = [], camd = []; let lampsOff = 0; let pc = [Math.floor(cam.scrollX), Math.floor(cam.scrollY)];
      await step(hz * 2, dt, null, () => {
        if (lit[0] !== Math.floor(cam.scrollX) || lit[1] !== Math.floor(cam.scrollY)) lampsOff++;
        const a = at(p), s = at(p.shadow), c = [Math.floor(cam.scrollX), Math.floor(cam.scrollY)];
        hero.push(a); shad.push([s[0] - a[0], s[1] - a[1]]); camd.push(Math.hypot(c[0] - pc[0], c[1] - pc[1])); pc = c;
      });
      ks.forEach((k) => keys._release(k));
      const jumps = (l) => l.reduce((n, v, i) => n + (i && (v[0] !== l[i - 1][0] || v[1] !== l[i - 1][1]) ? 1 : 0), 0) / 2;
      const rest = await (async () => { await step(hz * 2, dt); return at(p); })();
      const m = camd.reduce((x, y) => x + y, 0) / camd.length;
      out[name] = { lag, heroJumps: jumps(hero), shadowJumps: jumps(shad), camUneven: Math.sqrt(camd.reduce((x, y) => x + (y - m) ** 2, 0) / camd.length), lampsOff: lampsOff / 2, heroAt: hero[hero.length - 1], rest };
    }
    return out;
  }, hz);
}

// The picture itself, every 7th frame of a stepped, seeded run, as raw pixels: two builds that draw the same thing give the same hashes.
async function pixels(page, sc) {
  return page.evaluate(async ({ sc, FRAMES }) => {
    await window.__step(3, 1000 / 60);
    const { game, S, keys } = window.__ff, g = game.scene.getScene('Game'), step = window.__step, gl = game.renderer.gl, W = game.canvas.width, H = game.canvas.height;
    const buf = new Uint8Array(W * H * 4), out = []; let last = null;
    const grab = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf); let h = 2166136261; for (let i = 0; i < buf.length; i += 4) h = Math.imul(h ^ (buf[i] | (buf[i + 1] << 8) | (buf[i + 2] << 16)), 16777619); return h >>> 0; };
    await step(60, 1000 / 60);
    if (!sc.title) { g.player.hurt = () => {}; S.hp = S.maxHp = 9999; if (sc.js) new Function('g', 'S', sc.js)(g, S); if (sc.menu) g.openMenu(-1, sc.menu); }
    const dirs = ['KeyD', 'KeyS', 'KeyA', 'KeyW'];
    await step(FRAMES, 1000 / 60, (i) => {
      if (sc.run && i % 60 === 0) { dirs.forEach((k) => keys._release(k)); keys._press(dirs[Math.floor(i / 60) % 4]); }
      if (sc.fight && i % 20 === 0) { keys._release('KeyJ'); keys._press('KeyJ'); }
    }, (i) => { if (i % 7 === 0) { const h = grab(); out.push(h); if (h !== last) last = h; } });
    return out;
  }, { sc, FRAMES });
}

const args = ['--no-sandbox', '--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc'];
const browser = await launchBrowser(args), sites = await Promise.all(dirs.map(serve));
const names = 'ABCD';
if (mode === 'cost') {
  for (const [name, sc] of Object.entries(SCENES)) {
    if (ONLY && !ONLY.split(',').some((o) => name.includes(o))) continue;
    const runs = sites.map(() => []);
    for (let r = 0; r < ROUNDS; r++) for (let i = 0; i < sites.length; i++) {
      const page = await openPage(browser, sites[i].url, sc.title ? '' : 'scene=game&' + sc.q);
      runs[i].push(await cost(page, sc)); await page.close();
    }
    runs.forEach((rs, i) => {
      const med = (k) => pct(rs.map((x) => x[k]), 0.5), P = (p) => pct(rs.map((x) => pct(x.ms, p)), 0.5);
      console.log(`${name.padEnd(18)}${names[i]} cpu ms p50 ${f2(P(0.5))} p95 ${f2(P(0.95))} p99 ${f2(P(0.99))} max ${f2(P(1))} [p50 ${rs.map((x) => f2(pct(x.ms, 0.5))).join(' ')}] | game ${f2(med('gameUpdate'))} hud ${f2(med('hud'))} render ${f2(med('render'))} | draws ${f2(med('draws'))} binds ${f2(med('binds'))} fbo ${f2(med('fbos'))} prog ${f2(med('programs'))} verts ${f2(med('verts'))} up ${f2(med('uploadKB'))}KB tex ${f2(med('texUploads'))} | garbage ${f2(med('kb'))}KB/f gcs ${med('gcs')} | objs ${med('objs')} foes ${med('foes')}`);
    });
  }
} else if (mode === 'pixels') {
  for (const [name, sc] of Object.entries(SCENES)) {
    if (ONLY && !ONLY.split(',').some((o) => name.includes(o))) continue;
    const h = [];
    for (const s of sites) { const page = await openPage(browser, s.url, 'still&' + (sc.title ? '' : 'scene=game&' + sc.q)); h.push(await pixels(page, sc)); await page.close(); }
    const same = h[0].filter((x, i) => h.every((l) => l[i] === x)).length;
    console.log(`${name.padEnd(18)} ${same}/${h[0].length} pictures identical (${new Set(h[0]).size} different ones in the run)`);
  }
} else if (mode === 'motion') {
  for (const hz of opt('hz', '60,144').split(',').map(Number)) for (let i = 0; i < sites.length; i++) {
    const page = await openPage(browser, sites[i].url, 'scene=game&map=forest&spawn=west');
    const m = await motion(page, hz); await page.close();
    for (const [d, r] of Object.entries(m)) console.log(`${hz} Hz ${names[i]} ${d.padEnd(6)} first move after ${r.lag} frame(s) | hero jumps ${r.heroJumps}/s | shadow slips ${r.shadowJumps}/s | light holes off their lamps in ${r.lampsOff} of ${hz} pictures/s | camera step spread ${f2(r.camUneven)} px | hero at ${r.heroAt} moving, ${r.rest} at rest`);
  }
}
await browser.close(); sites.forEach((s) => s.close());
