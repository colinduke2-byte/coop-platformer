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
  World.update = function (time, delta) { this.__time = time; this.__due = Math.min(delta, 50); };
  World.postUpdate = function () {
    if (this.__due > 0) { const d = this.__due; this.__due = 0; up.call(this, this.__time, d); }
    return post.call(this);
  };
  World.update.__clamped = true;
}

// Frame-rate cap from settings (0 = match the screen). Changing it restarts the frame loop with the new pacing.
export function applyFpsCap(game, cap) {
  const loop = game.loop;
  const n = cap > 0 ? cap : 0;
  if (loop.fpsLimit === n) return;
  loop.fpsLimit = n; loop.hasFpsLimit = n > 0; loop._limitRate = n > 0 ? 1000 / n : 0;
  if (loop.running) { loop.sleep(); loop.wake(); }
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
    if ((t !== 'Image' && t !== 'Sprite') || o.scrollFactorX !== 1 || o.noCull) continue;
    const w = o.displayWidth, h = o.displayHeight;
    const left = o.x - w * o.originX, top = o.y - h * o.originY;
    const out = left > x1 || top > y1 || left + w < x0 || top + h < y0;
    if (out) { if (o.cameraFilter !== id) o.cameraFilter = id; } else { if (o.cameraFilter === id) o.cameraFilter = 0; shown++; }
  }
  return shown;
}
// true when the object is currently skipped by the main camera (its per-frame animation can wait)
export const culled = (o) => o.cameraFilter !== 0 && o.cameraFilter !== undefined;
