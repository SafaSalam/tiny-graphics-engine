# Tiny graphics engine

I wanted to understand how computers draw, so I built a tiny graphics engine that works out every pixel itself. No graphics library.

**[Try the live demo](https://safasalam.github.io/tiny-graphics-engine/)**

![A science bench under a night sky, drawn pixel by pixel](docs/demo.gif)

This is project 1 of a series by philsafa: learning computer graphics from the ground up, working towards a free virtual science lab for schools that don't have one.

## What you can do

- **Watch it draw.** The picture above is built from 33,968 pixel writes. Slow it down, scrub through it, and see which technique is being used.
- **Draw your own.** Drag a line, circle or triangle and see which squares the engine picks. Then raise the screen size and watch the jagged edges melt away.

## How it works

A screen is a grid of small squares. It can't draw a line or a circle, only colour squares in. So every shape comes down to one question: **which squares?**

1. **The picture is a list of numbers.** Each pixel has a red, green, blue and opacity value, stored in one long row. This is called a framebuffer. Drawing means changing numbers in it. ([framebuffer.js](src/framebuffer.js))
2. **Lines.** Walk from one end to the other, keeping track of how far you've drifted from the true line. Drift too far, step sideways. This is Bresenham's algorithm, from the 1960s.
3. **Circles.** Work out one eighth, then mirror it to get the rest.
4. **Triangles.** For each pixel, ask which side of each edge it's on. Inside all three means colour it in. Graphics cards use the same test.
5. **Other shapes.** Go row by row, find where the edges cross, and fill between the crossings.
6. **See-through glass.** Mix the new colour with the one already there.
7. **The sunset.** It uses only six colours. A repeating dot pattern makes your eye see a smooth fade. This is called dithering.

Shapes 2 to 5 and the sunset are in [raster.js](src/raster.js). The picture itself is in [scene.js](src/scene.js).

The browser's canvas is used once, to show the finished list of numbers (`putImageData`). It is never asked to draw a shape. The yellow dots and thin guide lines in "Draw your own" are ordinary web page elements sitting on top.

**The rainbow is fake.** I placed the light beam by hand, and a real prism wouldn't bend it that way. Simulating light properly comes later in the series.

## Run it

There is nothing to install. You need Python for the local server and Node 22 or newer for the tests.

```bash
npm start
```

Then open http://localhost:8000.

```bash
npm test
```

To make the vertical 1080 x 1920 video (needs ffmpeg):

```bash
npm run reel
```
