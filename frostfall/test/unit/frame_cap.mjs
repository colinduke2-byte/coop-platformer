// The frame cap (Settings > FRAME RATE): even pacing at the rate it names, on any screen (systems/perf.js installFrameLimiter).
//   node test/unit/frame_cap.mjs
import assert from 'node:assert/strict';
import { installFrameLimiter } from '../../src/systems/perf.js';

class TimeStep {
  constructor(cap) { Object.assign(this, { _limitRate: 1000 / cap, smoothStep: true, hist: Array(10).fill(1000 / 60), at: 0, delta: 0, time: 0, lastTime: 0, frame: 0, nextFpsUpdate: 1e9, framesThisSecond: 0, drawn: [], told: 0 }); }
  smoothDelta(d) { this.hist[this.at++ % 10] = d; return this.hist.reduce((a, b) => a + b) / 10; }     // Phaser's 10-frame average
  callback(t, d) { this.drawn.push(this.frame); this.told += d; }
  stepLimitFPS() {}
}
installFrameLimiter({ Core: { TimeStep } });
for (const [cap, hz, gaps] of [[60, 60, [1]], [60, 59.94, [1]], [30, 60, [2]], [60, 120, [2]], [30, 120, [4]], [60, 144, [2, 3]], [60, 75, [1, 2]], [30, 144, [4, 5]], [60, 50, [1]]]) {
  const ts = new TimeStep(cap); let r = 11; const jitter = () => ((r = (r * 16807) % 2147483647) / 2147483647 - 0.5) * 0.3;
  for (let i = 1; i <= hz * 10; i++) ts.stepLimitFPS((i * 1000) / hz + jitter());
  const late = ts.drawn.filter((f) => f > hz), seen = [...new Set(late.slice(1).map((f, i) => f - late[i]))].sort();       // the first second settles
  const fps = ts.drawn.length / 10, want = Math.min(cap, hz);
  assert.ok(Math.abs(fps - want) < 1, `${cap} on ${hz} Hz: ${fps} pictures a second`);
  assert.ok(seen.every((g) => gaps.includes(g)), `${cap} on ${hz} Hz: gaps of ${seen} refreshes`);
  assert.ok(Math.abs(ts.told - 10000) < 60, `${cap} on ${hz} Hz: the game was told ${ts.told} ms of 10000`);
}
console.log('FRAME CAP OK');
