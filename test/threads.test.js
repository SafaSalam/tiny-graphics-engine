import test from 'node:test';
import assert from 'node:assert/strict';
import { smoothLine } from '../src/raster.js';
import { Board, NAILS, PLAN_SIZE, Weaver, linesAt, nailAt, prepare } from '../src/threads.js';

// A red disc on black.
function redDisc() {
  const rgba = new Uint8ClampedArray(PLAN_SIZE * PLAN_SIZE * 4);
  for (let y = 0; y < PLAN_SIZE; y++) for (let x = 0; x < PLAN_SIZE; x++) {
    if (Math.hypot(x - 180, y - 180) < 70) rgba[(y * PLAN_SIZE + x) * 4] = 255;
  }
  return rgba;
}
const squaredError = (maps) => maps.reduce((sum, map) => sum + map.reduce((s, v) => s + v * v, 0), 0);

test('a smooth line shares exactly one unit of colour per step', () => {
  const perColumn = new Map();
  smoothLine((x, y, share) => perColumn.set(x, (perColumn.get(x) ?? 0) + share), 2, 3, 20, 9.5);
  assert.equal(perColumn.size, 19);
  for (const sum of perColumn.values()) assert.ok(Math.abs(sum - 1) < 1e-9);
});

test('every nail, and the smooth lines between them, stay on the board', () => {
  for (const size of [PLAN_SIZE, 1080]) for (let a = 0; a < NAILS; a += 3) for (let b = 0; b < NAILS; b += 7) {
    if (a !== b) smoothLine((x, y) => assert.ok(x >= 0 && y >= 0 && x < size && y < size), ...nailAt(a, size), ...nailAt(b, size));
  }
});

test('every line brings the picture closer, threads never break, and colour goes where it should', () => {
  const weaver = new Weaver(prepare(redDisc()));
  let error = squaredError(weaver.missing);
  for (let i = 0; i < 60; i++) {
    assert.ok(weaver.step());
    const next = squaredError(weaver.missing);
    assert.ok(next < error);
    error = next;
  }
  const nail = [0, 0, 0];
  for (const [from, to, channel] of weaver.lines) {
    assert.equal(from, nail[channel]);
    nail[channel] = to;
    assert.equal(channel, 0); // the photo is only red
  }
});

test('a black photo needs no lines', () => {
  const weaver = new Weaver(prepare(new Uint8ClampedArray(PLAN_SIZE * PLAN_SIZE * 4)));
  assert.equal(weaver.step(), false);
  assert.ok(weaver.done);
});

test('rewinding gives the same picture as never having gone past', () => {
  const weaver = new Weaver(prepare(redDisc()));
  for (let i = 0; i < 80; i++) weaver.step();
  const straight = new Board(PLAN_SIZE), rewound = new Board(PLAN_SIZE);
  straight.show(weaver.lines, 30);
  rewound.show(weaver.lines, 80);
  rewound.show(weaver.lines, 30);
  straight.light.forEach((v, i) => assert.ok(Math.abs(v - rewound.light[i]) < 1e-4));
});

test('the animation starts slowly and ends on the last line', () => {
  assert.equal(linesAt(0, 12000), 0);
  assert.ok(linesAt(0.05, 12000) < 15);
  assert.equal(linesAt(1, 11234), 11234);
});
