// A framebuffer is the picture before it is a picture: one long row of numbers,
// four per pixel (red, green, blue, opacity). Everything the engine draws ends
// up as a write into this array.
export class Framebuffer {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.data = new Uint8ClampedArray(width * height * 4);
    this.onWrite = null; // lets the recorder watch pixels being placed, in order
    this.clear();
  }

  clear([r, g, b] = [0, 0, 0]) {
    for (let i = 0; i < this.data.length; i += 4) {
      this.data[i] = r;
      this.data[i + 1] = g;
      this.data[i + 2] = b;
      this.data[i + 3] = 255;
    }
  }

  // Rows are stored one after another, so (x, y) lives at y * width + x.
  set(x, y, [r, g, b], alpha = 1) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const i = (y * this.width + x) * 4;
    const d = this.data;
    d[i] = d[i] + (r - d[i]) * alpha;
    d[i + 1] = d[i + 1] + (g - d[i + 1]) * alpha;
    d[i + 2] = d[i + 2] + (b - d[i + 2]) * alpha;
    if (this.onWrite) this.onWrite(x, y, d[i], d[i + 1], d[i + 2]);
  }

  get(x, y) {
    const i = (y * this.width + x) * 4;
    return [this.data[i], this.data[i + 1], this.data[i + 2]];
  }
}
