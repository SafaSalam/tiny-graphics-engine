// Renders the drawing as a vertical 1080 x 1920 video, using the engine itself
// for the picture and ffmpeg only to pack the frames. Needs ffmpeg installed.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { Player, positionAt, record } from '../src/recorder.js';
import { HEIGHT, STEPS, WIDTH } from '../src/scene.js';

const out = process.argv[2] ?? 'docs/bench.mp4';
const W = 1080, H = 1920, FPS = 30, INTRO = 1.3, OUTRO = 3;
const BACKGROUND = [18, 17, 52];

const recording = record(WIDTH, HEIGHT, STEPS);
const player = new Player(recording, BACKGROUND);
const drawing = STEPS.reduce((sum, step) => sum + step.seconds, 0);
const total = INTRO + drawing + OUTRO;

const ffmpeg = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-r', String(FPS), '-i', '-',
  '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });

const WIDE = [WIDTH / 2, HEIGHT / 2, 1];
const camera = [...WIDE];

function focusAt(seconds) {
  for (const step of STEPS) {
    if (seconds < step.seconds) return step.focus;
    seconds -= step.seconds;
  }
  return WIDE;
}

function renderFrame(fb) {
  const frame = Buffer.allocUnsafe(W * H * 3);
  const zoom = camera[2], cell = (W / WIDTH) * zoom;
  const spanX = WIDTH / zoom, spanY = HEIGHT / zoom;
  const left = Math.max(0, Math.min(WIDTH - spanX, camera[0] - spanX / 2));
  const top = Math.max(0, Math.min(HEIGHT - spanY, camera[1] - spanY / 2));
  const grid = Math.max(0, Math.min(1, (zoom - 1.6) / 1)) * 0.3; // show pixel edges up close
  const rowBytes = W * 3;
  let o = 0, previous = null;
  for (let py = 0; py < H; py++) {
    const sy = top + py / cell, y = Math.min(HEIGHT - 1, Math.floor(sy));
    const edgeY = (sy - y) * cell < 2;
    // Rows crossing the same engine pixels are identical, so copy them.
    const key = y * 2 + (edgeY ? 1 : 0);
    if (key === previous) {
      frame.copy(frame, o, o - rowBytes, o);
      o += rowBytes;
      continue;
    }
    previous = key;
    for (let px = 0; px < W; px++) {
      const sx = left + px / cell, x = Math.min(WIDTH - 1, Math.floor(sx));
      const i = (y * WIDTH + x) * 4;
      const shade = edgeY || (sx - x) * cell < 2 ? 1 - grid : 1;
      frame[o++] = fb.data[i] * shade;
      frame[o++] = fb.data[i + 1] * shade;
      frame[o++] = fb.data[i + 2] * shade;
    }
  }
  return frame;
}

for (let f = 0; f < total * FPS; f++) {
  const seconds = f / FPS - INTRO;
  if (seconds >= 0) {
    player.seek(positionAt(recording, seconds));
    const focus = focusAt(seconds);
    for (let k = 0; k < 3; k++) camera[k] += (focus[k] - camera[k]) * 0.12;
  }
  const frame = renderFrame(seconds < 0 ? recording.final : player.fb);
  if (!ffmpeg.stdin.write(frame)) await once(ffmpeg.stdin, 'drain');
}
ffmpeg.stdin.end();
const [code] = await once(ffmpeg, 'close');
if (code) process.exit(code);
console.log(`${out}: ${total.toFixed(1)} s, ${recording.writes.length} pixels placed`);
