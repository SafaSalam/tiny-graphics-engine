// Rasterising: deciding which squares of a grid stand in for a perfect shape.
// Nothing here knows about the browser. Each function only calls fb.set().

// Bresenham's line (1962). Walk from one end to the other and keep a running
// error: how far the squares have drifted from the true line. When the drift
// gets too big, step sideways. Only whole-number addition is needed.
export function line(fb, x0, y0, x1, y1, color, alpha = 1) {
  x0 = Math.round(x0); y0 = Math.round(y0);
  x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const stepX = x0 < x1 ? 1 : -1, stepY = y0 < y1 ? 1 : -1;
  let error = dx + dy;
  while (true) {
    fb.set(x0, y0, color, alpha);
    if (x0 === x1 && y0 === y1) return;
    const doubled = 2 * error;
    if (doubled >= dy) { error += dy; x0 += stepX; }
    if (doubled <= dx) { error += dx; y0 += stepY; }
  }
}

// Midpoint circle. Work out one eighth of the circle, then mirror each pixel
// into the other seven eighths.
export function circle(fb, cx, cy, radius, color, alpha = 1) {
  cx = Math.round(cx); cy = Math.round(cy);
  for (const [x, y] of circleOctant(Math.round(radius))) {
    // The Set drops mirrored copies that land on the same square, which would
    // otherwise be blended twice.
    const mirrored = new Set([
      [x, y], [y, x], [-y, x], [-x, y], [-x, -y], [-y, -x], [y, -x], [x, -y],
    ].map(([a, b]) => `${a},${b}`));
    for (const key of mirrored) {
      const [a, b] = key.split(',').map(Number);
      fb.set(cx + a, cy + b, color, alpha);
    }
  }
}

function circleOctant(radius) {
  const points = [];
  let x = radius, y = 0, decision = 1 - radius;
  while (x >= y) {
    points.push([x, y]);
    y++;
    if (decision < 0) {
      decision += 2 * y + 1; // midpoint is inside the circle: keep x
    } else {
      x--;
      decision += 2 * (y - x) + 1; // midpoint is outside: move in by one
    }
  }
  return points;
}

// A filled circle is a stack of horizontal rows. The outline tells us how wide
// each row is.
export function fillCircle(fb, cx, cy, radius, color, alpha = 1) {
  cx = Math.round(cx); cy = Math.round(cy);
  const halfWidth = new Map();
  for (const [x, y] of circleOctant(Math.round(radius))) {
    halfWidth.set(y, Math.max(halfWidth.get(y) ?? 0, x));
    halfWidth.set(x, Math.max(halfWidth.get(x) ?? 0, y));
  }
  const r = Math.round(radius);
  for (let y = -r; y <= r; y++) {
    const w = halfWidth.get(Math.abs(y));
    for (let x = -w; x <= w; x++) fb.set(cx + x, cy + y, color, alpha);
  }
}

// Triangle fill with edge functions, the same test a GPU uses. For each pixel
// centre, ask which side of each edge it is on. Inside all three means fill.
export function triangle(fb, a, b, c, color, alpha = 1) {
  // Snap corners to 1/16 of a pixel so the arithmetic below is exact.
  const snap = ([x, y]) => [Math.round(x * 16), Math.round(y * 16)];
  let [A, B, C] = [a, b, c].map(snap);
  const side = (p, q, x, y) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
  const area = side(A, B, C[0], C[1]);
  if (area === 0) return;
  if (area < 0) [B, C] = [C, B];

  // A pixel exactly on an edge shared by two triangles must belong to only one
  // of them. The "top-left rule" picks which.
  const owns = (p, q) => q[1] < p[1] || (q[1] === p[1] && q[0] > p[0]);
  const edges = [[A, B], [B, C], [C, A]].map(([p, q]) => ({ p, q, owns: owns(p, q) }));

  const xs = [A[0], B[0], C[0]], ys = [A[1], B[1], C[1]];
  const minX = Math.max(0, Math.floor(Math.min(...xs) / 16));
  const maxX = Math.min(fb.width - 1, Math.ceil(Math.max(...xs) / 16));
  const minY = Math.max(0, Math.floor(Math.min(...ys) / 16));
  const maxY = Math.min(fb.height - 1, Math.ceil(Math.max(...ys) / 16));
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const inside = edges.every(({ p, q, owns }) => {
        const s = side(p, q, x * 16 + 8, y * 16 + 8);
        return s > 0 || (s === 0 && owns);
      });
      if (inside) fb.set(x, y, color, alpha);
    }
  }
}

// Scanline polygon fill. On each row, find where the edges cross, sort the
// crossings left to right, and fill between them in pairs.
export function polygon(fb, points, color, alpha = 1) {
  const ys = points.map((p) => p[1]);
  const minY = Math.max(0, Math.floor(Math.min(...ys)));
  const maxY = Math.min(fb.height - 1, Math.ceil(Math.max(...ys)));
  for (let y = minY; y <= maxY; y++) {
    const middle = y + 0.5;
    const crossings = [];
    points.forEach(([x0, y0], i) => {
      const [x1, y1] = points[(i + 1) % points.length];
      if ((y0 <= middle) !== (y1 <= middle)) {
        crossings.push(x0 + ((middle - y0) / (y1 - y0)) * (x1 - x0));
      }
    });
    crossings.sort((p, q) => p - q);
    for (let i = 0; i < crossings.length; i += 2) {
      const start = Math.max(0, Math.ceil(crossings[i] - 0.5));
      const end = Math.min(fb.width, Math.ceil(crossings[i + 1] - 0.5));
      for (let x = start; x < end; x++) fb.set(x, y, color, alpha);
    }
  }
}

// Ordered dithering: fake a smooth fade with a few flat colours by comparing
// each pixel against a small repeating pattern of thresholds.
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
export function ditheredSky(fb, y0, y1, colors) {
  for (let y = y0; y < y1; y++) {
    const t = ((y - y0) / Math.max(1, y1 - y0 - 1)) * (colors.length - 1);
    for (let x = 0; x < fb.width; x++) {
      const threshold = (BAYER[y & 3][x & 3] + 0.5) / 16;
      const pick = Math.min(colors.length - 1, Math.floor(t) + (t % 1 > threshold ? 1 : 0));
      fb.set(x, y, colors[pick]);
    }
  }
}

// A smooth line. Instead of picking one square per step, share the colour
// between the two squares the true line passes between. `plot` receives each
// square and how much of the colour it should get, from 0 to 1.
export function smoothLine(plot, x0, y0, x1, y1) {
  const steep = Math.abs(y1 - y0) > Math.abs(x1 - x0);
  if (steep) [x0, y0, x1, y1] = [y0, x0, y1, x1];
  if (x0 > x1) [x0, y0, x1, y1] = [x1, y1, x0, y0];
  const slope = x1 === x0 ? 0 : (y1 - y0) / (x1 - x0);
  for (let x = Math.ceil(x0); x <= x1; x++) {
    const y = y0 + slope * (x - x0), below = Math.floor(y), share = y - below;
    if (steep) {
      plot(below, x, 1 - share);
      plot(below + 1, x, share);
    } else {
      plot(x, below, 1 - share);
      plot(x, below + 1, share);
    }
  }
}
