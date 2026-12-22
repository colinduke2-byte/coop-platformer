// Engine-level savings that every scene shares.

// setDepth() always asks the scene to re-sort its whole display list, even when the depth did not change. Standing
// characters, resting pickups and NPCs call it every frame, so a scene with ~1,200 objects was re-sorted every frame.
// Here a call that changes nothing (within half a pixel of y-based depth) does nothing.
export function installDepthGuard(Phaser) {
  const G = Phaser.GameObjects;
  for (const name of Object.keys(G)) {
    const proto = G[name]?.prototype;
    if (!proto || typeof proto.setDepth !== 'function' || proto.setDepth.__guarded) continue;
    const orig = proto.setDepth;
    const guarded = function (value) {
      if (value === this._depth || (value !== undefined && Math.abs(value - this._depth) < 0.5 && Math.abs(value) < 90000)) return this;
      return orig.call(this, value);
    };
    guarded.__guarded = true;
    proto.setDepth = guarded;
  }
}

// BitmapText.setFont re-measures the text every call, even with the same font; the HUD calls it every frame.
export function installFontGuard(Phaser) {
  const BT = Phaser.GameObjects.BitmapText?.prototype;
  if (!BT || BT.setFont.__guarded) return;
  const orig = BT.setFont;
  BT.setFont = function (font, size, align) { if (font === this.font && size === undefined && align === undefined) return this; return orig.call(this, font, size, align); };
  BT.setFont.__guarded = true;
}

// Physics runs on the real frame time (fixedStep off) so 120 / 144 Hz screens move bodies every frame instead of every
// other one. A long frame (a hitch, a background tab) is clamped to 50 ms so nothing can tunnel through a wall.
// Phaser steps the bodies BEFORE the scene's update, so a key pressed this frame set a speed that was only used, and seen, a
// whole frame later. Here the step waits until just after the scene's update: bodies and game code still take strict turns, in
// the same order, but the frame that reads the key is the frame that shows the move.
export function installPhysicsClamp(Phaser) {
  const World = Phaser.Physics?.Arcade?.World?.prototype;
  if (!World || World.update.__clamped) return;
  const up = World.update, post = World.postUpdate;
  World.update = function (time, delta) {
    this.__time = time; this.__due = Math.min(delta, 50);
    // whoever was put somewhere else since the last step (a door, a journey, a push out of a wall): the scene's update must find
    // the body where the sprite is, as it did when the step came first. Else the way-out-of-walls check reads the old spot.
    if (!this.isPaused) this.bodies.iterate((b) => { if (b.enable && b.gameObject) b.updateFromGameObject(); });
  };
  World.postUpdate = function () {
    if (this.__due > 0) { const d = this.__due; this.__due = 0; up.call(this, this.__time, d); }
    return post.call(this);
  };
  World.update.__clamped = true;
}

// Phaser's own frame limiter drops whatever time is left over at each picture, and compares against exactly 1000 / cap: a
// 60 FPS cap on a 60 Hz screen drew about 40 pictures a second, unevenly, and 48 on a 120 or 144 Hz one. Here a cap that
// divides the screen's rate draws every 1st, 2nd, 3rd... refresh exactly, and any other cap keeps the leftover time.
export function installFrameLimiter(Phaser) {
  const TS = Phaser.Core?.TimeStep?.prototype;
  if (!TS || TS.stepLimitFPS.__even) return;
  TS.stepLimitFPS = function (time) {
    this.now = time;
    const raw = this.rawDelta = Math.max(0, time - this.lastTime), d = this.smoothStep ? this.smoothDelta(raw) : raw;
    this.time += raw;
    this.delta += d;                                             // time since the last picture: what the game is told
    if (time >= this.nextFpsUpdate) this.updateFPS(time);
    const L = this._limitRate, n = L / (d || 1), whole = Math.round(n);
    this.__n = (this.__n || 0) + 1; this.__acc = (this.__acc || 0) + d;
    const due = whole >= 1 && Math.abs(n - whole) < 0.03 * whole ? this.__n >= whole : n < 1 || this.__acc >= L - d / 2;
    if (due) {
      this.framesThisSecond++;
      this.__n = 0; this.__acc = Math.abs(this.__acc - L) < L ? this.__acc - L : 0;
      this.callback(time, this.delta);
      this.delta = 0;
    }
    this.lastTime = time;
    this.frame++;
  };
  TS.stepLimitFPS.__even = true;
}

// Frame-rate cap from settings (0 = match the screen). Changing it restarts the frame loop with the new pacing.
export function applyFpsCap(game, cap) {
  const loop = game.loop;
  const n = cap > 0 ? cap : 0;
  if (loop.fpsLimit === n) return;
  loop.fpsLimit = n; loop.hasFpsLimit = n > 0; loop._limitRate = n > 0 ? 1000 / n : 0;
  if (loop.running) { loop.sleep(); loop.wake(); }
}

// Keeping the display list in depth order. Something moves up or down every frame, so the whole list (~1,500 objects in the
// Reach) went through a full merge sort every frame, though only a handful were out of place. An insertion pass over a nearly
// sorted list only touches those; equal depths keep their order, exactly as Phaser's stable sort does.
export function installQuickSort(Phaser) {
  const DL = Phaser.GameObjects.DisplayList?.prototype;
  if (!DL || DL.depthSort.__quick) return;
  const orig = DL.depthSort;
  DL.depthSort = function () {
    if (!this.sortChildrenFlag) return;
    const l = this.list;
    let budget = l.length * 4 + 64;
    for (let i = 1; i < l.length; i++) {
      const o = l[i], d = o._depth;
      let j = i - 1;
      if (!(l[j]._depth > d)) continue;
      while (j >= 0 && l[j]._depth > d) { l[j + 1] = l[j]; j--; budget--; }
      l[j + 1] = o;
      if (budget < 0) { orig.call(this); return; }                // badly out of order (a map just loaded): the full sort is quicker
    }
    this.sortChildrenFlag = false;
  };
  DL.depthSort.__quick = true;
}

// The box around everything a Graphics object draws, or null when that cannot be told cheaply (transforms inside).
const PARAMS = { 0: 7, 1: 0, 2: 0, 3: 4, 4: 2, 5: 2, 6: 3, 7: 2, 8: 0, 9: 0, 10: 6, 11: 6 };       // command -> numbers after it (Phaser's graphics/Commands.js)
export function graphicsBox(buf) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, pad = 1;
  const add = (x, y) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
  for (let i = 0; i < buf.length;) {
    const op = buf[i], n = PARAMS[op];
    if (n === undefined) return null;
    const a = i + 1;
    if (op === 0) { const r = Math.abs(buf[a + 2]); add(buf[a] - r, buf[a + 1] - r); add(buf[a] + r, buf[a + 1] + r); }
    else if (op === 3) { add(buf[a], buf[a + 1]); add(buf[a] + buf[a + 2], buf[a + 1] + buf[a + 3]); }
    else if (op === 6) pad = Math.max(pad, buf[a]);
    else if (op !== 7) for (let k = 0; k < n; k += 2) add(buf[a + k], buf[a + k + 1]);
    i = a + n;
  }
  return x0 > x1 ? null : { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad };
}
// Graphics that draw the world once and never again (cairns, cracks, flooded halls) can be skipped off screen too. clear() marks
// a redraw: only one that has stood still for a second is measured, so anything animated is always drawn.
export function installGraphicsMark(Phaser) {
  const G = Phaser.GameObjects.Graphics?.prototype;
  if (!G || G.clear.__marked) return;
  const orig = G.clear;
  G.clear = function () { this.__still = 0; this.__box = undefined; return orig.call(this); };
  G.clear.__marked = true;
}
const plain = (o) => o.scrollFactorX === 1 && o.scrollFactorY === 1 && o._scaleX === 1 && o._scaleY === 1 && o._rotation === 0;
function graphicsOut(o, x0, y0, x1, y1) {
  const n = o.commandBuffer.length;
  if (o.__len !== n) { o.__len = n; o.__still = 0; o.__box = undefined; }
  if ((o.__still = (o.__still || 0) + 1) < 60) return false;
  if (o.__box === undefined) o.__box = plain(o) ? graphicsBox(o.commandBuffer) : null;
  const b = o.__box;
  return !!b && plain(o) && (b.x0 + o.x > x1 || b.y0 + o.y > y1 || b.x1 + o.x < x0 || b.y1 + o.y < y0);
}

// Off-screen culling for a scene's world-space images and sprites. Phaser only culls tilemaps; in the Hollow Reach
// ~1,190 of ~1,210 objects are off screen at any moment and were still batched every frame. Culled objects get the
// camera in their cameraFilter, which skips them in rendering without touching their own visible flag (so game code
// that hides or shows things keeps working). Checked every frame: moving objects are always right.
export function cullScene(scene, margin = 40) {
  const cam = scene.cameras.main;
  const v = cam.worldView;
  const x0 = v.x - margin, y0 = v.y - margin, x1 = v.right + margin, y1 = v.bottom + margin;
  const id = cam.id;
  const list = scene.children.list;
  let shown = 0;
  for (let i = 0; i < list.length; i++) {
    const o = list[i];
    const t = o.type;
    if (o.scrollFactorX !== 1 || o.noCull) continue;
    let out;
    if (t === 'Image' || t === 'Sprite') {
      // displayWidth / displayHeight written out: two getters fewer for each of ~1,400 objects a frame
      const f = o.frame, w = Math.abs(o._scaleX * f.realWidth), h = Math.abs(o._scaleY * f.realHeight);
      const left = o.x - w * o.originX, top = o.y - h * o.originY;
      out = left > x1 || top > y1 || left + w < x0 || top + h < y0;
    } else if (t === 'Graphics') out = graphicsOut(o, x0, y0, x1, y1);
    else continue;
    if (out) { if (o.cameraFilter !== id) o.cameraFilter = id; } else { if (o.cameraFilter === id) o.cameraFilter = 0; shown++; }
  }
  return shown;
}
// true when the object is currently skipped by the main camera (its per-frame animation can wait)
export const culled = (o) => o.cameraFilter !== 0 && o.cameraFilter !== undefined;
