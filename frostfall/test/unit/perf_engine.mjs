// The engine-level savings in systems/perf.js, on stand-ins for Phaser's classes (no browser).
//   node test/unit/perf_engine.mjs
import assert from 'node:assert/strict';
import { installQuickSort, installGraphicsMark, graphicsBox } from '../../src/systems/perf.js';

// ---- the depth sort gives exactly the order of a stable sort, nearly sorted or not
class DisplayList { depthSort() { if (this.sortChildrenFlag) { this.list.sort((a, b) => a._depth - b._depth); this.sortChildrenFlag = false; } } }
class Graphics { constructor() { this.commandBuffer = []; } clear() { this.commandBuffer.length = 0; return this; } }
installQuickSort({ GameObjects: { DisplayList } });
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (let run = 0; run < 300; run++) {
  const n = Math.floor(rnd() * 200), list = Array.from({ length: n }, (_, id) => ({ id, _depth: Math.floor(rnd() * 40) }));
  if (run % 2) { list.sort((a, b) => a._depth - b._depth); for (let k = 0; k < 4 && n; k++) list[Math.floor(rnd() * n)]._depth = rnd() * 40; }
  const want = [...list].sort((a, b) => a._depth - b._depth).map((o) => o.id), dl = Object.assign(new DisplayList(), { list, sortChildrenFlag: true });
  dl.depthSort();
  assert.deepEqual(dl.list.map((o) => o.id), want); assert.equal(dl.sortChildrenFlag, false);
}

// ---- the box of a drawing covers everything in it; one with a transform inside is never measured
const buf = [6, 2, 0xffffff, 1, 1, 0, 100, 50, 8, 0, 6.28, false, 0, 9, 7, 0, 1, 3, 90, 60, 30, 5, 5, 200, 10, 4, 210, 12];
assert.deepEqual(graphicsBox(buf), { x0: 88, y0: 8, x1: 212, y1: 67 });
assert.equal(graphicsBox([16, 5, 5, 3, 0, 0, 1, 1]), null);
assert.equal(graphicsBox([]), null);
installGraphicsMark({ GameObjects: { Graphics } });
const g = new Graphics(); g.__still = 99; g.__box = {}; g.clear(); assert.equal(g.__still, 0); assert.equal(g.__box, undefined);
console.log('PERF ENGINE OK');
