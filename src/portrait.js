import { Board, MAX_LINES, PLAN_SIZE, Weaver, exposureAt, linesAt, prepare } from './threads.js';

const $ = (id) => document.getElementById(id);
const canvas = $('canvas'), context = canvas.getContext('2d'), video = $('video');
const SIZE = canvas.width;
const SECONDS = 16;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pixels = new ImageData(SIZE, SIZE);
const visible = [1, 1, 1];

let weaver = null, board = new Board(SIZE);
let time = 0, last = 0, running = 0, job = 0;

// ---- Weaving and playback ----

function render() {
  board.toPixels(pixels.data, exposureAt(board.shown, total()), visible);
  context.putImageData(pixels, 0, 0);
  $('scrub').max = weaver.done ? weaver.lines.length : MAX_LINES;
  $('scrub').value = board.shown;
  $('count').textContent = `${board.shown.toLocaleString('en')} straight lines`;
}

const total = () => (weaver.done ? weaver.lines.length : MAX_LINES);
const finished = () => weaver.done && board.shown === weaver.lines.length;

function tick(now) {
  const step = Math.min(0.05, (now - last) / 1000);
  last = now;
  const target = linesAt(Math.min(1, (time + step) / SECONDS), total());
  // Work out new lines for a few milliseconds per frame. On a slow device the
  // clock waits, so the animation takes longer instead of freezing the page.
  const deadline = performance.now() + 14;
  while (weaver.lines.length < target && !weaver.done && performance.now() < deadline) weaver.step();
  if (weaver.lines.length >= Math.min(target, total())) time += step;
  board.show(weaver.lines, target);
  render();
  if (finished()) stop();
  else running = requestAnimationFrame(tick);
}

function play() {
  if (finished()) { time = 0; board.show(weaver.lines, 0); }
  last = performance.now();
  cancelAnimationFrame(running);
  running = requestAnimationFrame(tick);
  $('play').textContent = 'Pause';
}

function stop() {
  cancelAnimationFrame(running);
  running = 0;
  $('play').textContent = finished() ? 'Replay' : 'Play';
}

// Weave everything without animating, in slices so the page stays responsive.
async function finish() {
  const mine = job;
  while (!weaver.done) {
    const deadline = performance.now() + 30;
    while (performance.now() < deadline && weaver.step());
    $('count').textContent = `Working out line ${weaver.lines.length.toLocaleString('en')}`;
    await new Promise((resolve) => setTimeout(resolve));
    if (mine !== job) return false;
  }
  return true;
}

async function begin(source, crop) {
  job++;
  const mine = job;
  const small = new OffscreenCanvas(PLAN_SIZE, PLAN_SIZE).getContext('2d');
  small.drawImage(source, ...crop, 0, 0, PLAN_SIZE, PLAN_SIZE);
  weaver = new Weaver(prepare(small.getImageData(0, 0, PLAN_SIZE, PLAN_SIZE).data));
  board = new Board(SIZE);
  time = 0;
  view('weave');
  if (!calm) return play();
  if (await finish() && mine === job) { board.show(weaver.lines, Infinity); time = SECONDS; render(); stop(); }
}

$('play').addEventListener('click', () => (running ? stop() : play()));
$('scrub').addEventListener('input', (event) => {
  stop();
  board.show(weaver.lines, Number(event.target.value));
  // Put the clock where this many lines would be, so Play carries on from here.
  let low = 0, high = 1;
  for (let i = 0; i < 20; i++) {
    const middle = (low + high) / 2;
    if (linesAt(middle, total()) < board.shown) low = middle; else high = middle;
  }
  time = low * SECONDS;
  render();
  stop();
});
for (const button of document.querySelectorAll('[data-thread]')) {
  button.addEventListener('click', () => {
    const channel = Number(button.dataset.thread);
    visible[channel] = visible[channel] ? 0 : 1;
    button.setAttribute('aria-pressed', String(Boolean(visible[channel])));
    render();
  });
}

// ---- Choosing and positioning a photo ----

const framing = { source: null, width: 0, height: 0, x: 0, y: 0 };

function view(name) {
  for (const id of ['weave', 'snap', 'frame']) $(id).hidden = id !== name;
  canvas.classList.toggle('framing', name === 'frame');
  video.hidden = name !== 'snap';
  if (name !== 'snap') closeCamera();
  $('message').textContent = '';
}

function crop() {
  const side = Math.min(framing.width, framing.height) / Number($('zoom').value);
  framing.x = Math.max(side / 2, Math.min(framing.width - side / 2, framing.x));
  framing.y = Math.max(side / 2, Math.min(framing.height - side / 2, framing.y));
  return [framing.x - side / 2, framing.y - side / 2, side, side];
}

function preview() {
  context.clearRect(0, 0, SIZE, SIZE);
  context.save();
  context.beginPath();
  context.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 6, 0, Math.PI * 2);
  context.clip();
  context.drawImage(framing.source, ...crop(), 0, 0, SIZE, SIZE);
  context.restore();
}

function position(source, width, height) {
  stop();
  job++;
  Object.assign(framing, { source, width, height, x: width / 2, y: height * 0.45 });
  $('zoom').value = 1;
  view('frame');
  canvas.setAttribute('aria-label', 'Your photo, ready to be positioned');
  preview();
}

$('zoom').addEventListener('input', preview);
$('start').addEventListener('click', () => {
  canvas.setAttribute('aria-label', 'Your photo made only of red, green and blue straight lines');
  begin(framing.source, crop());
});

canvas.addEventListener('pointerdown', (event) => {
  if (!$('frame').hidden) canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', (event) => {
  if ($('frame').hidden || !canvas.hasPointerCapture(event.pointerId)) return;
  const scale = crop()[2] / canvas.getBoundingClientRect().width;
  framing.x -= event.movementX * scale;
  framing.y -= event.movementY * scale;
  preview();
});

$('file').addEventListener('change', async (event) => {
  const [file] = event.target.files;
  event.target.value = '';
  if (!file) return;
  try {
    const image = await createImageBitmap(file);
    position(image, image.width, image.height);
  } catch {
    $('message').textContent = "This photo can't be opened. Try a JPG or PNG.";
  }
});

function closeCamera() {
  video.srcObject?.getTracks().forEach((track) => track.stop());
  video.srcObject = null;
}

$('camera').addEventListener('click', async () => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 } } });
    stop();
    view('snap');
    video.srcObject = stream;
    await video.play();
  } catch {
    view('weave');
    $('message').textContent = "The camera isn't available. Allow it in your browser, or use a photo.";
  }
});

$('shoot').addEventListener('click', () => {
  if (!video.videoWidth) return;
  // Flip it so the portrait matches the mirror image people just saw.
  const shot = new OffscreenCanvas(video.videoWidth, video.videoHeight);
  const pen = shot.getContext('2d');
  pen.translate(shot.width, 0);
  pen.scale(-1, 1);
  pen.drawImage(video, 0, 0);
  position(shot, shot.width, shot.height);
});

for (const button of document.querySelectorAll('.cancel')) {
  button.addEventListener('click', () => { view('weave'); render(); stop(); });
}

// ---- Saving ----

function download(blob, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

$('save-picture').addEventListener('click', () => canvas.toBlob((blob) => download(blob, 'thread-portrait.png')));

// Plays the weave once into a tall canvas and records it: 1080 x 1920.
$('save-video').addEventListener('click', async () => {
  // H.264 first, because phones and social apps reliably open it.
  const type = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.42E028', 'video/webm', 'video/mp4'].find((t) => globalThis.MediaRecorder?.isTypeSupported(t));
  if (!type || !canvas.captureStream) {
    $('message').textContent = "This browser can't record video. Try Chrome, or save the picture.";
    return;
  }
  stop();
  const controls = document.querySelectorAll('.panel button, .panel input');
  controls.forEach((control) => { control.disabled = true; });
  try {
    if (!await finish()) return;
    $('message').textContent = 'Recording. Keep this tab open for about 20 seconds.';
    const tall = Object.assign(document.createElement('canvas'), { width: 1080, height: 1920 });
    const pen = tall.getContext('2d');
    const recorder = new MediaRecorder(tall.captureStream(30), { mimeType: type, videoBitsPerSecond: 20_000_000 });
    const chunks = [];
    recorder.ondataavailable = (event) => chunks.push(event.data);
    const stopped = new Promise((resolve) => { recorder.onstop = resolve; });
    recorder.start();
    const start = performance.now();
    await new Promise((resolve) => {
      const frame = (now) => {
        const seconds = Math.max(0, (now - start) / 1000);
        board.show(weaver.lines, linesAt(Math.min(1, seconds / SECONDS), weaver.lines.length));
        render();
        pen.fillStyle = '#000';
        pen.fillRect(0, 0, 1080, 1920);
        pen.drawImage(canvas, 0, 420);
        if (seconds < SECONDS + 3) requestAnimationFrame(frame); else resolve();
      };
      requestAnimationFrame(frame);
    });
    recorder.stop();
    await stopped;
    download(new Blob(chunks, { type }), `thread-portrait.${type.startsWith('video/mp4') ? 'mp4' : 'webm'}`);
    $('message').textContent = 'Video saved.';
  } catch {
    $('message').textContent = 'The video could not be recorded. Try again, or save the picture.';
  } finally {
    controls.forEach((control) => { control.disabled = false; });
    time = SECONDS;
    stop();
  }
});

const cat = new Image();
cat.src = 'images/cat.jpg';
await cat.decode();
begin(cat, [0, 0, cat.naturalWidth, cat.naturalHeight]);
