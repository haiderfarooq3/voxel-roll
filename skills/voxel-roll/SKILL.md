---
name: "voxel-roll"
description: "Make a satisfying 'what will it roll into?' Short in code: a small clump of voxel blocks rolls over a checker floor, every block it rolls over sticks to it, the clump grows into a big lumpy ball, stops, and the blocks hop into place one by one to become a voxel animal (fox, penguin, frog, or a new model you build in a few lines). Music only: an original synthesised score with a rising tick for every pickup and a bell on the reveal. three.js in headless Chromium, ffmpeg, 9:16 at 30 fps, -14 LUFS. Free and local, no paid APIs, no voice. Use when the user wants a voxel rolling / katamari-style / 'what will it become' / blocks-roll-into-an-animal Short, or this voxel-roll style."
argument-hint: "[model] [seed]"
---

# voxel-roll

A 27 s guess-the-shape Short. The viewer sees a trail of coloured blocks on the floor and a small clump that starts to roll. Every block the clump touches sticks to it, so it grows into a lumpy ball. At the end it stops, the blocks jump off it one by one from the bottom up and land in place, and the shape turns out to be an animal. Its name pops up, it hops and blinks. The colours on the floor are the only clue, so people watch to the end to check their guess.

Everything runs through `bin/voxel-roll.mjs` in this skill folder. Call it `VR="node <this skill dir>/bin/voxel-roll.mjs"`. Pieces live in the user's project, e.g. `<project>/pieces/<name>/piece.json`.

## 0. Setup
- Node 18+, ffmpeg on PATH, `npm install` in this folder (three.js + Playwright), and `npx playwright install chromium` once.
- `$VR models` lists the built-in models.

## 1. Make a piece
`$VR new <dir> --model fox` writes `piece.json`:
```json
{ "name": "fox-roll", "model": "fox", "seed": 7, "duration": 27, "fps": 30,
  "hook": "WHAT WILL IT ROLL INTO?", "hookSmall": "WHAT WILL IT BECOME?",
  "azimuth": 0.3, "endAzimuth": 0.42,
  "look": { "floorA": "#cfe3d3", "floorB": "#bdd6c4", "sky": "#e7f1ea" } }
```
Optional keys: `params` (model colours and label, e.g. `{ "coat": "#8a5a3b", "label": "RED FOX" }`), `speed` (roll speed multiplier), `pace` (pickup curve, under 1 = sparse at first and busy later, default 0.62), `seedBlocks` (blocks in the starting clump, default 8), `timing` (`last`, `stop`, `morph`, `span`, `each` in seconds), `heading`, `fov`, `exposure`, `endDistance`, `music` (`bpm`, `key` as a MIDI note, `prog` as chord interval lists, `seed`).

Change `seed` for a new path, pickup order and floor layout. Everything is a pure function of the seed and time, so the same piece always renders the same pixels.

## 2. Look before rendering
- `$VR sheet <dir>`: a 6x3 contact sheet of the whole piece in `out/sheet.jpg`. Check that the trail ahead is in frame, the clump never leaves frame, the animal reads clearly at the end, and the name doesn't cover it.
- `$VR still <dir> --t 12`: one full-size frame.

## 3. Check and render
- `$VR check <dir>`: renders 6 times twice and compares the pixels (determinism), and checks every text box every 0.25 s against the Shorts safe area (x 60-960, y 200-1440 on 1080x1920).
- `$VR render <dir>`: renders frames straight into ffmpeg (H.264, CRF 17, yuv420p, 30 fps), writes the score, normalises it to -14 LUFS / -1.5 dBTP in two passes and muxes `out/<name>.mp4`. About 30 s for 27 s of video on a laptop GPU. Run one render at a time.

## 4. New models
Models are built in `engine/models.js` with a tiny voxel kit: `grid()`, `g.fill(inside, colour)` with `ell(cx, cy, cz, rx, ry, rz)`, `box(...)` and `ball(...)`, `g.paint(pred, colour)`, `g.front(x, y, colour, 'eye')` (paints the front-most block of a column, mark eyes with `'eye'` so they blink), then `finish(g, LABEL)`. Only the outer shell is kept. Build facing +z, sitting on y = 0, about 16 wide and 20-24 tall, 500-1000 blocks. Add it to `MODELS` and preview it with `$VR still <dir> --t 26`.

Pick 2-4 strong colours per animal so the floor trail is a fair clue but not a giveaway. Keep it harmless and generic: animals, foods, everyday objects. Don't rebuild other people's characters, mascots or logos.

## 5. Publishing notes
- Title as the question, not the answer ("What will these blocks roll into?"). Keep the animal's name out of the title, the thumbnail text and the tags.
- No voice, so no captions are needed; the hook, counter and name are drawn in the frame.
- The score is made from scratch in `tools/music.mjs` (sine and noise synthesis on a I-V-vi-IV loop), so there's nothing to license.

## Files
- `engine/runtime.js`: the roll simulation (600 Hz fixed step: path, radius from block count, rolling rotation, pickups), the morph, the camera, lights, the floor and the text overlays.
- `engine/models.js`: the voxel kit and the models.
- `tools/music.mjs`: the score. `tools/server.mjs`: the local static server.
- `bin/voxel-roll.mjs`: the CLI.
