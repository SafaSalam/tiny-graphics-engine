# Tiny graphics engine

[![Live demo](https://img.shields.io/badge/Live%20demo-2EA44F)](https://safasalam.github.io/tiny-graphics-engine/)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)

**There is no picture here, only straight lines.** Give it a photo and the engine rebuilds it from three threads, one red, one green and one blue, pulled between 300 nails.

**[Weave your own photo](https://safasalam.github.io/tiny-graphics-engine/)**

![A cat's face appearing out of red, green and blue straight lines](docs/threads.gif)

I wanted to understand how computers draw, so I built a tiny graphics engine that works out every pixel itself, with no graphics library. Then I pushed its simplest tool, the straight line, as far as I could.

This is project 1 of a series by philsafa: learning computer graphics from the ground up, working towards a free virtual science lab for schools that don't have one.

## What you can do

- **Weave a photo** from your device or camera. It never leaves your device.
- **Pull it apart.** Hide a thread, or slide back to the first line.
- **Save it** as a vertical video or a picture.
- **[See how the engine draws](https://safasalam.github.io/tiny-graphics-engine/how.html)**, pixel by pixel.

## How the portraits work

1. **Put 300 nails in a circle.** Each thread starts at the top nail.
2. **Try every nail.** For each possible line, add up how much light the photo still needs along it.
3. **Keep the best one.** Pick the line that brings the picture closest to the photo, then subtract its light so the next line fixes something else.
4. **Repeat about 10,000 times**, taking turns between red, green and blue.
5. **Let the light add up.** Red, green and blue crossing together look white. Your screen makes every colour the same way.

The code never looks for eyes or a nose, and no AI model is involved in making the picture. It only asks which line helps most. This is in [threads.js](src/threads.js). String art portraits are an existing art form, and choosing the best line each time is a well-known way to plan them.

## How the engine draws

A screen is a grid of small squares. It can't draw a line or a circle, only colour squares in. So every shape comes down to one question: **which squares?**

1. **The picture is a list of numbers.** Each pixel has a red, green, blue and opacity value, stored in one long row. This is called a framebuffer. Drawing means changing numbers in it. ([framebuffer.js](src/framebuffer.js))
2. **Lines.** Walk from one end to the other, keeping track of how far you've drifted from the true line. Drift too far, step sideways. This is Bresenham's algorithm, from the 1960s.
3. **Circles.** Work out one eighth, then mirror it to get the rest.
4. **Triangles.** For each pixel, ask which side of each edge it's on. Inside all three means colour it in. Graphics cards use the same test.
5. **Other shapes.** Go row by row, find where the edges cross, and fill between the crossings.
6. **See-through glass.** Mix the new colour with the one already there.
7. **The sunset.** It uses only six colours. A repeating dot pattern makes your eye see a smooth fade. This is called dithering.

Shapes 2 to 5 and the sunset are in [raster.js](src/raster.js). The picture itself is in [scene.js](src/scene.js).

The browser is never asked to draw a shape. It loads and crops your photo, and shows the finished list of numbers (`putImageData`). The yellow dots and thin guide lines in "Draw your own" are ordinary web page elements sitting on top.

![A science bench under a night sky, drawn pixel by pixel](docs/demo.gif)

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

To make a vertical 1080 x 1920 video from any photo (needs ffmpeg):

```bash
npm run reel -- photo.jpg portrait.mp4
```

The cat is Chelsea, photographed by Stefan van der Walt and released under CC0. The photo comes from [scikit-image](https://scikit-image.org).

## The series

Learning computer graphics from scratch, by philsafa.

| Day | Project |
| --- | --- |
| 1 | [Tiny graphics engine](https://github.com/SafaSalam/tiny-graphics-engine): a photo rebuilt from straight lines |
| 2 | [A cat behind a black hole](https://github.com/SafaSalam/black-hole): light bent live in the browser |
| 3 | [This cat is one flat photo](https://github.com/SafaSalam/cat-3d): a 3D engine in plain JavaScript |
| 3 | [Eau de chat](https://github.com/SafaSalam/eau-de-chat): why glass looks like glass |
| 4 | [Tree from code](https://github.com/SafaSalam/tree-from-code): a tree grown to match a photo |
