import test from 'node:test';
import assert from 'node:assert/strict';
import { Framebuffer } from '../src/framebuffer.js';
import { circle, fillCircle, line, polygon, triangle } from '../src/raster.js';
import { Player, positionAt, record, secondsAt } from '../src/recorder.js';
import { HEIGHT, STEPS, WIDTH } from '../src/scene.js';

const WHITE = [255, 255, 255];
function trace(size, draw) {
  const fb = new Framebuffer(size, size);
  const pixels = [];
  fb.onWrite = (x, y) => pixels.push([x, y]);
  draw(fb);
  return pixels;
}
const unique = (pixels) => new Set(pixels.map(String));

test('pixels outside the framebuffer are ignored', () => {
  assert.equal(trace(4, (fb) => { fb.set(-1, 0, WHITE); fb.set(4, 0, WHITE); fb.set(0, 4, WHITE); }).length, 0);
});

test('half opacity mixes with what is behind', () => {
  const fb = new Framebuffer(1, 1);
  fb.set(0, 0, [200, 100, 0], 0.5);
  assert.deepEqual(fb.get(0, 0), [100, 50, 0]);
});

test('lines in every direction reach both ends, have no gaps and stay within half a pixel', () => {
  for (let x1 = 0; x1 <= 20; x1++) for (let y1 = 0; y1 <= 20; y1++) {
    const p = trace(21, (fb) => line(fb, 10, 10, x1, y1, WHITE));
    assert.deepEqual(p[0], [10, 10]);
    assert.deepEqual(p.at(-1), [x1, y1]);
    const dx = x1 - 10, dy = y1 - 10, longest = Math.max(Math.abs(dx), Math.abs(dy));
    assert.equal(p.length, longest + 1);
    p.forEach(([x, y], i) => {
      if (i) assert.ok(Math.max(Math.abs(x - p[i - 1][0]), Math.abs(y - p[i - 1][1])) === 1);
      if (longest) assert.ok(Math.abs(dx * (y - 10) - dy * (x - 10)) / longest <= 0.5);
    });
  }
});

test('circles are symmetrical, hug the true radius and never repeat a pixel', () => {
  for (let r = 0; r <= 20; r++) {
    const p = trace(41, (fb) => circle(fb, 20, 20, r, WHITE));
    const set = unique(p);
    assert.equal(set.size, p.length);
    for (const [x, y] of p) {
      assert.ok(set.has(String([40 - x, y])) && set.has(String([y, x])));
      assert.ok(Math.abs(Math.hypot(x - 20, y - 20) - r) < 1);
    }
  }
});

test('a filled circle covers its outline with no repeats', () => {
  const filled = trace(41, (fb) => fillCircle(fb, 20, 20, 13, WHITE));
  const set = unique(filled);
  assert.equal(set.size, filled.length);
  for (const p of trace(41, (fb) => circle(fb, 20, 20, 13, WHITE))) assert.ok(set.has(String(p)));
});

test('triangles that share edges leave no gaps and no overlaps', () => {
  const corners = [[0, 0], [16, 0], [16, 16], [0, 16]];
  for (const centre of [[8, 8], [8.5, 8.5], [5.3, 11.7], [0.5, 3.5]]) {
    const p = trace(16, (fb) => corners.forEach((c, i) => triangle(fb, centre, c, corners[(i + 1) % 4], WHITE)));
    assert.equal(p.length, 256);
    assert.equal(unique(p).size, 256);
  }
});

test('polygon fill handles a notch', () => {
  // A 10 x 10 square with a 4 x 5 notch cut from the top.
  const p = trace(12, (fb) => polygon(fb, [[1, 1], [4, 1], [4, 6], [8, 6], [8, 1], [11, 1], [11, 11], [1, 11]], WHITE));
  assert.equal(p.length, 80);
  assert.equal(unique(p).size, 80);
});

test('slow playback ends on exactly the picture the engine drew, even after rewinding', () => {
  const recording = record(WIDTH, HEIGHT, STEPS);
  const player = new Player(recording, [0, 0, 0]);
  for (const at of [500, 9000, 100, Infinity]) player.seek(at);
  assert.deepEqual(player.fb.data, recording.final.data);
});

test('time and position convert both ways', () => {
  const recording = record(WIDTH, HEIGHT, STEPS);
  for (const s of [0, 1, 5.5, 12]) assert.ok(Math.abs(secondsAt(recording, positionAt(recording, s)) - s) < 1e-6);
});
