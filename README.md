# voxel-roll

A free Claude Code skill that makes "what will it roll into?" Shorts in code. A small clump of voxel blocks rolls over a checker floor, every block it touches sticks to it, the clump grows, stops, and the blocks hop into place to become a voxel animal.

![strip](docs/strip.jpg)

Demo: [docs/demo.mp4](docs/demo.mp4)

- three.js in headless Chromium, rendered straight into ffmpeg (1080x1920, 30 fps)
- the roll is simulated on a fixed 600 Hz clock, so the same seed always gives the same pixels
- built-in models: fox, penguin, frog, and a small voxel kit to add your own in a few lines
- an original synthesised score (no samples): a pickup tick that climbs a pentatonic ladder, a riser while the blocks fly, a bell on the reveal, normalised to -14 LUFS
- checks for determinism and the Shorts text safe area
- no paid APIs, no keys, no voice

## Use

```bash
npm install
npx playwright install chromium
node bin/voxel-roll.mjs new pieces/fox --model fox
node bin/voxel-roll.mjs sheet pieces/fox     # contact sheet
node bin/voxel-roll.mjs check pieces/fox     # determinism + safe area
node bin/voxel-roll.mjs render pieces/fox    # pieces/fox/out/fox-roll.mp4
```

In Claude Code, put this folder in `~/.claude/skills/voxel-roll` and ask for "a voxel roll Short where the blocks roll into a penguin". See [SKILL.md](SKILL.md) for the piece options and how to build a new model.

## Licence

MIT. The Fredoka font is under the SIL Open Font License (see `engine/fonts/Fredoka-OFL.txt`).

Want one made for your product or channel instead? [Pick a style and say what it's for](https://haiderfarooq.dev/content#start). Or ask for [a style of your own](https://haiderfarooq.dev/content?style=own#start), as finished videos or as a skill like this one.
