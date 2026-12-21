// Rebuild a photo from straight lines. Three threads (red, green, blue) are
// pulled between nails on a ring. Light adds up: where all three cross, you see
// white, which is also how the pixels in your screen make colour.
import { line, smoothLine } from './raster.js';

export const NAILS = 300;
export const PLAN_SIZE = 360; // the photo is planned at this many pixels across
export const MAX_LINES = 12000;
const BRIGHTNESS = 0.05; // how much light one line adds
const MIN_GAP = 8; // skip nails so close together that the line is just the rim

export function nailAt(index, size) {
  const angle = (index / NAILS) * Math.PI * 2 - Math.PI / 2;
  const radius = size / 2 - size / 180;
  const centre = (size - 1) / 2;
  return [centre + Math.cos(angle) * radius, centre + Math.sin(angle) * radius];
}

// Turn photo pixels (red, green, blue, opacity) into three light maps. Stretch
// the contrast, and dim the rim so a bright background doesn't steal lines.
export function prepare(rgba) {
  const count = PLAN_SIZE * PLAN_SIZE;
  const greys = Float32Array.from({ length: count }, (_, i) => (rgba[i * 4] + rgba[i * 4 + 1] + rgba[i * 4 + 2]) / 3).sort();
  const dark = greys[Math.floor(count * 0.01)];
  const range = Math.max(40, greys[Math.floor(count * 0.99)] - dark);
  return [0, 1, 2].map((channel) => Float32Array.from({ length: count }, (_, i) => {
    const x = (i % PLAN_SIZE) - PLAN_SIZE / 2, y = Math.floor(i / PLAN_SIZE) - PLAN_SIZE / 2;
    const rim = Math.max(0, Math.min(1, (Math.hypot(x, y) / (PLAN_SIZE / 2) - 0.55) / 0.45));
    const light = Math.max(0, Math.min(1, (rgba[i * 4 + channel] - dark) / range));
    return light * 0.95 * (1 - 0.55 * rim * rim);
  }));
}

// Chooses the lines. `missing` is the light the photo still needs. From the
// nail each thread is on, try every other nail and keep the line that brings
// the picture closest to the photo. Then subtract it and go again.
export class Weaver {
  constructor(missing) {
    this.missing = missing;
    this.lines = []; // each is [from nail, to nail, channel]
    this.threads = [0, 1, 2].map((channel) => ({ channel, nail: 0, previous: -1, done: false }));
    this.turn = 0;
    this.cache = new Map();
  }

  get done() {
    return this.lines.length >= MAX_LINES || this.threads.every((thread) => thread.done);
  }

  pixelsBetween(a, b) {
    const key = Math.min(a, b) * NAILS + Math.max(a, b);
    let pixels = this.cache.get(key);
    if (!pixels) {
      const found = [];
      const collect = { set: (x, y) => found.push(y * PLAN_SIZE + x) };
      line(collect, ...nailAt(Math.min(a, b), PLAN_SIZE), ...nailAt(Math.max(a, b), PLAN_SIZE));
      pixels = Int32Array.from(found);
      this.cache.set(key, pixels);
    }
    return pixels;
  }

  // Adds one line. The threads take turns.
  step() {
    if (this.done) return false;
    let thread;
    do thread = this.threads[this.turn++ % 3]; while (thread.done);
    const missing = this.missing[thread.channel];
    let best = -1, bestGain = 0;
    for (let nail = 0; nail < NAILS; nail++) {
      const gap = Math.abs(nail - thread.nail);
      if (Math.min(gap, NAILS - gap) < MIN_GAP || nail === thread.previous) continue;
      const pixels = this.pixelsBetween(thread.nail, nail);
      let sum = 0;
      for (let i = 0; i < pixels.length; i++) sum += missing[pixels[i]];
      // How much the squared error drops if this line is added.
      const gain = 2 * BRIGHTNESS * sum - BRIGHTNESS * BRIGHTNESS * pixels.length;
      if (gain > bestGain) { bestGain = gain; best = nail; }
    }
    if (best === -1) {
      thread.done = true; // no line helps any more
      return !this.done && this.step();
    }
    for (const pixel of this.pixelsBetween(thread.nail, best)) missing[pixel] -= BRIGHTNESS;
    this.lines.push([thread.nail, best, thread.channel]);
    thread.previous = thread.nail;
    thread.nail = best;
    return true;
  }
}

// Holds the light on the board. Because light only adds, a line can be taken
// away again by subtracting it, which is what makes rewinding instant.
export class Board {
  constructor(size) {
    this.size = size;
    this.light = new Float32Array(size * size * 3);
    this.shown = 0;
  }

  apply([from, to, channel], sign) {
    // Thinner lines need to be brighter to add the same light overall.
    const strength = sign * BRIGHTNESS * (this.size / PLAN_SIZE);
    smoothLine((x, y, share) => {
      this.light[(y * this.size + x) * 3 + channel] += strength * share;
    }, ...nailAt(from, this.size), ...nailAt(to, this.size));
  }

  show(lines, count) {
    count = Math.max(0, Math.min(lines.length, count));
    while (this.shown < count) this.apply(lines[this.shown++], 1);
    while (this.shown > count) this.apply(lines[--this.shown], -1);
    if (count === 0) this.light.fill(0);
  }

  // Write the light into screen pixels. `exposure` brightens everything, like
  // a camera in a dark room. `visible` can hide some threads.
  toPixels(rgba, exposure = 1, visible = [1, 1, 1]) {
    const [r, g, b] = visible.map((on) => on * exposure * 255);
    for (let i = 0, j = 0; i < this.light.length; i += 3, j += 4) {
      rgba[j] = this.light[i] * r;
      rgba[j + 1] = this.light[i + 1] * g;
      rgba[j + 2] = this.light[i + 2] * b;
      rgba[j + 3] = 255;
    }
  }
}

// Start with single lines you can follow, then speed up. `t` goes from 0 to 1.
export const linesAt = (t, total) => Math.min(total, Math.ceil(total * (0.004 * t + 0.996 * t ** 2.6)));

// One thread on its own is very faint, so start with a high exposure and ease
// it back to normal as the picture fills in.
export const exposureAt = (count, total) => 1 + 8 * (1 - count / Math.max(1, total)) ** 9;
