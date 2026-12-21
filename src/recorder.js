import { Framebuffer } from './framebuffer.js';

// Run the drawing at full speed, but write down every pixel in the order it was
// placed. Playback can then be as slow as we like.
export function record(width, height, steps) {
  const fb = new Framebuffer(width, height);
  const writes = [];
  fb.onWrite = (x, y, r, g, b) => writes.push([x, y, r, g, b]);
  const ranges = steps.map((step) => {
    const start = writes.length;
    step.draw(fb);
    return { step, start, end: writes.length };
  });
  return { width, height, writes, ranges, final: fb };
}

export class Player {
  constructor(recording, background) {
    this.recording = recording;
    this.background = background;
    this.fb = new Framebuffer(recording.width, recording.height);
    this.fb.clear(background);
    this.position = 0;
  }

  // Going forward replays only the new pixels. Going back starts over.
  seek(position) {
    const target = Math.max(0, Math.min(this.recording.writes.length, Math.floor(position)));
    if (target < this.position) {
      this.fb.clear(this.background);
      this.position = 0;
    }
    for (; this.position < target; this.position++) {
      const [x, y, r, g, b] = this.recording.writes[this.position];
      this.fb.set(x, y, [r, g, b]);
    }
  }
}

// Steps have very different pixel counts, so each gets its own share of time.
export function positionAt(recording, seconds) {
  for (const { step, start, end } of recording.ranges) {
    if (seconds < step.seconds) return start + ((end - start) * seconds) / step.seconds;
    seconds -= step.seconds;
  }
  return recording.writes.length;
}

export function secondsAt(recording, position) {
  let seconds = 0;
  for (const { step, start, end } of recording.ranges) {
    if (position < end) return seconds + ((position - start) / (end - start)) * step.seconds;
    seconds += step.seconds;
  }
  return seconds;
}

export function stepAt(recording, position) {
  const index = recording.ranges.findIndex(({ end }) => position < end);
  return index === -1 ? recording.ranges.length - 1 : index;
}
