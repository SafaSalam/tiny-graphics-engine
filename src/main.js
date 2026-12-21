import { startDrawing } from './draw-mode.js';
import { startWatching } from './watch-mode.js';

const canvas = document.getElementById('screen');
const context = canvas.getContext('2d');

// The only canvas call in the project that touches pixels. The browser is just
// handed a finished framebuffer, never asked to draw a shape.
function show(fb) {
  if (canvas.width !== fb.width || canvas.height !== fb.height) {
    canvas.width = fb.width;
    canvas.height = fb.height;
  }
  context.putImageData(new ImageData(fb.data, fb.width, fb.height), 0, 0);
}

const modes = { watch: startWatching(show), draw: startDrawing(show) };

function choose(name) {
  for (const button of document.querySelectorAll('[data-mode]')) {
    button.setAttribute('aria-pressed', String(button.dataset.mode === name));
  }
  for (const [key, mode] of Object.entries(modes)) {
    document.getElementById(key).hidden = key !== name;
    if (key !== name) mode.leave();
  }
  modes[name].enter();
}

for (const button of document.querySelectorAll('[data-mode]')) {
  button.addEventListener('click', () => choose(button.dataset.mode));
}
choose('watch');
