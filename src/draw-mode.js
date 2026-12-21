import { Framebuffer } from './framebuffer.js';
import { circle, line, triangle } from './raster.js';

const $ = (id) => document.getElementById(id);
const SVG = 'http://www.w3.org/2000/svg';
const VIEW_W = 90, VIEW_H = 160; // overlay units; handles are stored in these
const NIGHT = [27, 26, 74], PINK = [217, 115, 155];

const SHAPES = {
  line: {
    idea: 'The engine walks along the line one square at a time. When it drifts too far from the true line, it steps sideways.',
    handles: [[18, 122], [72, 46]],
    names: ['Start of line', 'End of line'],
    outline: ([a, b]) => ['line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1] }],
    draw: (fb, [a, b]) => line(fb, a[0] - 0.5, a[1] - 0.5, b[0] - 0.5, b[1] - 0.5, PINK),
    reason: 'This square is the closest one to the true line at this point.',
  },
  circle: {
    idea: 'The engine works out one eighth of the circle and mirrors it. Watch the squares appear in matching sets.',
    handles: [[45, 80], [75, 80]],
    names: ['Centre of circle', 'Edge of circle'],
    outline: ([c, e]) => ['circle', { cx: c[0], cy: c[1], r: Math.hypot(e[0] - c[0], e[1] - c[1]) }],
    draw: (fb, [c, e]) => circle(fb, c[0] - 0.5, c[1] - 0.5, Math.hypot(e[0] - c[0], e[1] - c[1]), PINK),
    reason: 'Each point worked out in the first eighth gives up to eight squares, one per mirror image.',
  },
  triangle: {
    idea: 'For each square, the engine asks which side of every edge its centre is on. Inside all three edges means colour it in.',
    handles: [[45, 38], [16, 112], [76, 122]],
    names: ['First corner', 'Second corner', 'Third corner'],
    outline: (p) => ['polygon', { points: p.map((q) => q.join(',')).join(' ') }],
    draw: (fb, [a, b, c]) => triangle(fb, a, b, c, PINK),
    reason: 'The centre of this square is inside all three edges, so it gets coloured in.',
  },
};

function element(name, attributes, parent) {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  parent?.append(node);
  return node;
}

export function startDrawing(show) {
  const overlay = $('overlay');
  const grid = element('g', { class: 'grid' }, overlay);
  const outline = element('g', { class: 'true-shape' }, overlay);
  const latest = element('rect', { class: 'latest' }, overlay);
  const handles = element('g', {}, overlay);
  let shape = SHAPES.line, writes = [], columns = 0;

  // Recompute which squares the engine picks. The walk slider jumps to the end
  // so that dragging always shows the finished shape.
  function redraw() {
    const width = Number($('resolution').value), height = Math.round((width * 16) / 9);
    const scale = width / VIEW_W;
    const fb = new Framebuffer(width, height);
    writes = [];
    fb.onWrite = (x, y) => writes.push([x, y]);
    shape.draw(fb, shape.handles.map(([x, y]) => [x * scale, y * scale]));

    outline.replaceChildren(element(...shape.outline(shape.handles)));
    shape.handles.forEach(([x, y], i) => handles.children[i].setAttribute('transform', `translate(${x} ${y})`));
    if (columns !== width) drawGrid(width, height);
    $('resolution-label').textContent = `Screen size: ${width} by ${height} pixels`;
    $('walk').max = Math.max(1, writes.length);
    $('walk').value = writes.length;
    walk();
  }

  function drawGrid(width, height) {
    columns = width;
    const size = VIEW_W / width;
    let d = '';
    for (let x = 1; x < width; x++) d += `M${x * size} 0V${VIEW_H}`;
    for (let y = 1; y < height; y++) d += `M0 ${y * size}H${VIEW_W}`;
    grid.replaceChildren(element('path', { d }));
  }

  function walk() {
    const width = Number($('resolution').value), height = Math.round((width * 16) / 9);
    const count = Math.min(writes.length, Number($('walk').value));
    const fb = new Framebuffer(width, height);
    fb.clear(NIGHT);
    for (let i = 0; i < count; i++) fb.set(...writes[i], PINK);
    show(fb);

    const partWay = count > 0 && count < writes.length;
    latest.toggleAttribute('hidden', !partWay);
    if (partWay) {
      const [x, y] = writes[count - 1], size = VIEW_W / width;
      for (const [k, v] of Object.entries({ x: x * size, y: y * size, width: size, height: size })) latest.setAttribute(k, v);
    }
    $('walk-label').textContent = `Square ${count} of ${writes.length}`;
    $('reason').textContent = partWay ? shape.reason : 'Slide back to replay the squares in the order they were chosen.';
  }

  function moveHandle(index, x, y) {
    shape.handles[index] = [Math.max(0, Math.min(VIEW_W, x)), Math.max(0, Math.min(VIEW_H, y))];
    redraw();
  }

  function choose(name) {
    shape = SHAPES[name];
    for (const button of document.querySelectorAll('[data-shape]')) {
      button.setAttribute('aria-pressed', String(button.dataset.shape === name));
    }
    $('shape-idea').textContent = shape.idea;
    handles.replaceChildren(...shape.handles.map((_, index) => {
      const handle = element('g', { class: 'handle', tabindex: 0, role: 'button', 'aria-label': `${shape.names[index]}. Use arrow keys to move.` });
      element('circle', { class: 'hit', r: 7 }, handle);
      element('circle', { class: 'dot', r: 2.4 }, handle);
      handle.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        handle.focus({ focusVisible: false });
        handle.setPointerCapture(event.pointerId);
      });
      handle.addEventListener('pointermove', (event) => {
        if (!handle.hasPointerCapture(event.pointerId)) return;
        const box = overlay.getBoundingClientRect();
        moveHandle(index, ((event.clientX - box.left) / box.width) * VIEW_W, ((event.clientY - box.top) / box.height) * VIEW_H);
      });
      handle.addEventListener('keydown', (event) => {
        const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
        if (!move) return;
        event.preventDefault();
        const step = VIEW_W / Number($('resolution').value);
        const [x, y] = shape.handles[index];
        moveHandle(index, x + move[0] * step, y + move[1] * step);
      });
      return handle;
    }));
    redraw();
  }

  for (const button of document.querySelectorAll('[data-shape]')) {
    button.addEventListener('click', () => choose(button.dataset.shape));
  }
  $('resolution').addEventListener('input', redraw);
  $('walk').addEventListener('input', walk);

  const screen = $('screen');
  const sceneLabel = screen.getAttribute('aria-label');
  return {
    enter() {
      overlay.toggleAttribute('hidden', false);
      screen.setAttribute('aria-label', 'A shape made of large square pixels');
      choose(Object.keys(SHAPES).find((name) => SHAPES[name] === shape));
    },
    leave() {
      overlay.toggleAttribute('hidden', true);
      screen.setAttribute('aria-label', sceneLabel);
    },
  };
}
