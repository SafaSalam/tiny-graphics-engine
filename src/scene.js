import { circle, ditheredSky, fillCircle, line, polygon, triangle } from './raster.js';

export const WIDTH = 108; // times 10 this is 1080 x 1920, a phone screen
export const HEIGHT = 192;

const hex = (s) => [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
const SKY = ['1b1a4a', '2c2a72', '4b3f98', '8655a8', 'd9739b', 'f7a98b'].map(hex);
const SPECTRUM = ['ff4d5e', 'ff9142', 'ffd447', '58d68a', '3fb8f0', '5a6cf0', 'a35cf0'].map(hex);
const [MOON, CRATER, WHITE, FAR, NEAR, WOOD, WOOD_LIT, WOOD_DARK, GLASS, LIQUID, LIQUID_LIT] =
  ['fff3c9', 'ecd9a0', 'ffffff', '5b3f86', '34296b', 'a4574f', 'd98662', '5e2f4c', 'cfe6ff', '2fc4a5', '9df2cf'].map(hex);

const STARS = [[12, 12], [47, 9], [70, 22], [95, 13], [84, 40], [61, 48], [101, 58], [9, 66], [77, 65], [55, 28], [20, 80], [92, 78], [38, 71], [104, 32], [5, 38]];

// Drawn back to front, like a painter: each step covers what is behind it.
// `focus` is where the camera sits in the rendered video: [x, y, zoom].
export const STEPS = [
  {
    name: 'Sky',
    idea: 'Only six colours. A repeating pattern of dots tricks your eye into seeing a smooth fade.',
    technique: 'Ordered dithering',
    seconds: 2.6,
    focus: [54, 96, 1],
    draw: (fb) => ditheredSky(fb, 0, 150, SKY),
  },
  {
    name: 'Stars',
    idea: 'A star is the simplest drawing there is: change the colour of one pixel.',
    technique: 'Writing to the framebuffer',
    seconds: 1.2,
    focus: [54, 60, 1.5],
    draw(fb) {
      STARS.forEach(([x, y], i) => {
        fb.set(x, y, WHITE);
        if (i % 4 === 0) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) fb.set(x + a, y + b, WHITE, 0.4);
      });
    },
  },
  {
    name: 'Moon',
    idea: 'The engine works out one eighth of the outline and mirrors the rest, then fills it row by row.',
    technique: 'Midpoint circle',
    seconds: 2.6,
    focus: [28, 38, 3],
    draw(fb) {
      circle(fb, 28, 38, 18, MOON, 0.25);
      circle(fb, 28, 38, 15, MOON);
      fillCircle(fb, 28, 38, 15, MOON);
      fillCircle(fb, 23, 34, 3, CRATER);
      fillCircle(fb, 33, 43, 4, CRATER);
      fillCircle(fb, 34, 30, 2, CRATER);
    },
  },
  {
    name: 'Hills',
    idea: 'On each row, find where the edges cross it, then fill the space between them.',
    technique: 'Scanline polygon fill',
    seconds: 2,
    focus: [54, 128, 1.5],
    draw(fb) {
      polygon(fb, [[0, 122], [14, 113], [30, 124], [49, 108], [70, 122], [88, 111], [108, 121], [108, 160], [0, 160]], FAR);
      polygon(fb, [[0, 138], [22, 127], [46, 137], [74, 126], [108, 139], [108, 192], [0, 192]], NEAR);
    },
  },
  {
    name: 'Bench',
    idea: 'More polygons, with straight lines on top for the wood grain.',
    technique: 'Polygons and lines',
    seconds: 2,
    focus: [54, 150, 1.6],
    draw(fb) {
      for (const x of [14, 86]) polygon(fb, [[x, 160], [x + 8, 160], [x + 8, 192], [x, 192]], WOOD_DARK);
      polygon(fb, [[8, 148], [100, 148], [106, 156], [2, 156]], WOOD_LIT);
      polygon(fb, [[2, 156], [106, 156], [106, 163], [2, 163]], WOOD);
      line(fb, 12, 151, 60, 151, WOOD);
      line(fb, 44, 153, 96, 153, WOOD);
      line(fb, 2, 156, 105, 156, MOON, 0.5);
    },
  },
  {
    name: 'Flask',
    idea: 'A circle for the bulb and a few lines for the neck. The glass is see-through because each pixel is mixed with what is behind it.',
    technique: 'Alpha blending',
    seconds: 2.4,
    focus: [24, 133, 3],
    draw(fb) {
      fillCircle(fb, 23, 138, 10, GLASS, 0.25);
      for (let y = 138; y <= 146; y++) {
        const half = Math.floor(Math.sqrt(81 - (y - 138) ** 2));
        line(fb, 23 - half, y, 23 + half, y, LIQUID);
      }
      line(fb, 14, 138, 32, 138, LIQUID_LIT);
      for (const [x, y] of [[20, 143], [26, 141], [24, 134], [21, 130]]) fb.set(x, y, LIQUID_LIT);
      circle(fb, 23, 138, 10, GLASS);
      polygon(fb, [[20, 114], [27, 114], [27, 129], [20, 129]], GLASS, 0.25);
      line(fb, 20, 114, 20, 128, GLASS);
      line(fb, 26, 114, 26, 128, GLASS);
      line(fb, 18, 113, 28, 113, WHITE);
      line(fb, 17, 133, 17, 136, WHITE);
    },
  },
  {
    name: 'Prism',
    idea: 'For every pixel, ask one question about each edge: which side am I on? Inside all three means fill it.',
    technique: 'Triangle fill with edge functions',
    seconds: 2.4,
    focus: [54, 108, 2.4],
    draw(fb) {
      polygon(fb, [[52, 119], [56, 119], [56, 148], [52, 148]], WOOD_DARK);
      polygon(fb, [[45, 145], [63, 145], [66, 149], [42, 149]], WOOD_DARK);
      polygon(fb, [[38, 116], [70, 116], [70, 119], [38, 119]], WOOD);
      triangle(fb, [54, 84], [35, 116], [73, 116], GLASS, 0.35);
      triangle(fb, [54, 84], [54, 116], [73, 116], WHITE, 0.2);
      line(fb, 54, 84, 35, 115, WHITE);
      line(fb, 54, 84, 72, 115, WHITE);
      line(fb, 35, 115, 72, 115, WHITE);
    },
  },
  {
    name: 'Light',
    idea: 'A beam made of lines goes in, seven triangles fan out. They share edges, but no pixel is coloured twice.',
    technique: 'Lines, triangles and blending',
    seconds: 3,
    focus: [62, 96, 1.4],
    draw(fb) {
      for (const [shift, alpha] of [[-1, 0.35], [0, 0.95], [1, 0.35]]) line(fb, 34 + shift, 54, 44 + shift, 100, MOON, alpha);
      line(fb, 45, 101, 62, 100, WHITE, 0.8);
      const exit = [63, 100];
      SPECTRUM.forEach((color, i) => {
        triangle(fb, exit, [108, 84 + i * 7], [108, 91 + i * 7], color, 0.8);
      });
    },
  },
];

export function drawScene(fb) {
  for (const step of STEPS) step.draw(fb);
}
