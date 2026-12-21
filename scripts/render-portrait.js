// Renders a thread portrait as a vertical 1080 x 1920 video. Needs ffmpeg.
//   npm run reel -- photo.jpg out.mp4
// Opens on a close-up of the finished threads, pulls back to reveal the
// picture, then weaves it again from the first line.
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { Board, PLAN_SIZE, Weaver, exposureAt, linesAt, prepare } from '../src/threads.js';

const [photo = 'images/cat.jpg', out = 'docs/reel.mp4'] = process.argv.slice(2);
const W = 1080, H = 1920, TOP = (H - W) / 2, FPS = 30;
const CLOSE = 1.6, PULL = 3, HOLD = 1, WEAVE = 13, END = 3;
const DETAIL = 3; // the close-up is drawn at 3x so the threads stay sharp
const [FX, FY] = [0.33, 0.36]; // where the close-up looks, as a share of the board

const read = spawnSync('ffmpeg', ['-loglevel', 'error', '-i', photo, '-frames:v', '1', '-vf',
  `crop='min(iw,ih)':'min(iw,ih)',scale=${PLAN_SIZE}:${PLAN_SIZE}`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1 << 26 });
if (read.status !== 0) throw new Error(`Could not read ${photo}: ${read.stderr}`);

const weaver = new Weaver(prepare(read.stdout));
while (weaver.step());
const { lines } = weaver;

const ffmpeg = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(FPS), '-i', '-',
  '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-maxrate', '16M', '-bufsize', '32M', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
const send = async (frame) => { if (!ffmpeg.stdin.write(frame)) await once(ffmpeg.stdin, 'drain'); };

// Average the detailed board down to the screen for one camera position.
function closeUp(board, zoom) {
  const frame = Buffer.alloc(W * H * 4);
  const step = DETAIL / zoom, box = Math.max(1, Math.round(step)), size = board.size;
  const pull = (1 / zoom - 1 / 7) / (1 - 1 / 7); // 0 close up, 1 fully out
  const cx = (FX + (0.5 - FX) * pull) * size, cy = (FY + (0.5 - FY) * pull) * size;
  for (let py = 0; py < H; py++) {
    const y0 = Math.floor(cy + (py - H / 2) * step);
    if (y0 < 0 || y0 + box > size) continue;
    for (let px = 0; px < W; px++) {
      const x0 = Math.floor(cx + (px - W / 2) * step);
      if (x0 < 0 || x0 + box > size) continue;
      let r = 0, g = 0, b = 0;
      for (let y = y0; y < y0 + box; y++) {
        for (let x = x0; x < x0 + box; x++) {
          const i = (y * size + x) * 3;
          r += board.light[i]; g += board.light[i + 1]; b += board.light[i + 2];
        }
      }
      const scale = 255 / (box * box), o = (py * W + px) * 4;
      frame[o] = Math.min(255, r * scale);
      frame[o + 1] = Math.min(255, g * scale);
      frame[o + 2] = Math.min(255, b * scale);
    }
  }
  return frame;
}

const detailed = new Board(W * DETAIL);
detailed.show(lines, Infinity);
for (let f = 0; f < (CLOSE + PULL) * FPS; f++) {
  const t = Math.max(0, f / FPS - CLOSE) / PULL;
  const ease = t * t * (3 - 2 * t);
  const drift = 1 - 0.04 * Math.min(1, f / FPS / CLOSE);
  await send(closeUp(detailed, 7 ** (1 - ease) * (t ? 0.96 ** (1 - ease) : drift)));
}

const board = new Board(W);
const square = new Uint8ClampedArray(W * W * 4);
const flat = (count) => {
  board.show(lines, count);
  board.toPixels(square, exposureAt(board.shown, lines.length));
  const frame = Buffer.alloc(W * H * 4);
  frame.set(square, TOP * W * 4);
  return frame;
};
const whole = flat(Infinity);
for (let f = 0; f < HOLD * FPS; f++) await send(whole);
for (let f = 0; f < WEAVE * FPS; f++) await send(flat(linesAt(f / FPS / WEAVE, lines.length)));
for (let f = 0; f < END * FPS; f++) await send(whole);
ffmpeg.stdin.end();
const [code] = await once(ffmpeg, 'close');
if (code) process.exit(code);
console.log(`${out}: ${lines.length} straight lines`);
