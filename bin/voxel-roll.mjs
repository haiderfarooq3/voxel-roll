#!/usr/bin/env node
// voxel-roll CLI: new | models | still | sheet | check | render
import { createRequire } from 'node:module';
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../tools/server.mjs';
import { score, wav } from '../tools/music.mjs';

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(SKILL, 'package.json'));
const argv = process.argv.slice(2), cmd = argv[0];
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const flag = (k) => argv.includes('--' + k);
const VALUED = new Set(['--t', '--out', '--model', '--n', '--cols', '--crf', '--ss']);
const pos = []; for (let i = 1; i < argv.length; i++) { if (VALUED.has(argv[i])) { i++; continue; } if (!argv[i].startsWith('--')) pos.push(argv[i]); }
const GPU_ARGS = process.platform === 'win32' ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu']
  : process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=vulkan', '--enable-features=Vulkan', '--enable-gpu', '--ignore-gpu-blocklist'];

if (cmd === 'models') { const { MODELS } = await import('../engine/models.js'); console.log(Object.keys(MODELS).join('\n')); process.exit(0); }
if (cmd === 'new') {
  const dir = path.resolve(pos[0] || 'pieces/roll'); fs.mkdirSync(dir, { recursive: true });
  const p = JSON.parse(fs.readFileSync(path.join(SKILL, 'templates', 'fox', 'piece.json'), 'utf8'));
  if (opt('model')) { p.model = opt('model'); p.name = opt('model') + '-roll'; delete p.params; }
  fs.writeFileSync(path.join(dir, 'piece.json'), JSON.stringify(p, null, 2)); console.log('created', path.join(dir, 'piece.json')); process.exit(0);
}
if (!['still', 'sheet', 'check', 'render'].includes(cmd)) {
  console.log('usage: voxel-roll <new <dir> [--model fox|penguin|frog] | models | still <piece> --t 12 | sheet <piece> | check <piece> | render <piece>>'); process.exit(cmd ? 2 : 0);
}
const PIECE_DIR = path.resolve(pos[0] || '.');
if (!fs.existsSync(path.join(PIECE_DIR, 'piece.json'))) { console.error(`no piece.json in ${PIECE_DIR}`); process.exit(2); }
const PIECE = JSON.parse(fs.readFileSync(path.join(PIECE_DIR, 'piece.json'), 'utf8'));
const OUT = path.join(PIECE_DIR, 'out'); fs.mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright');
const srv = await serve({ '/engine/': path.join(SKILL, 'engine'), '/three/': path.join(SKILL, 'node_modules', 'three'), '/piece/': PIECE_DIR });
const browser = await chromium.launch({ args: flag('no-gpu') ? [] : GPU_ARGS });
const ctx = await browser.newContext({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('  [page error]', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('  [page]', m.text()); });
await page.goto(`http://127.0.0.1:${srv.port}/engine/page.html?ss=${opt('ss', '')}`);
await page.waitForFunction(() => window.READY || window.LOAD_ERROR, null, { timeout: 120000 });
const err = await page.evaluate(() => window.LOAD_ERROR || null);
if (err) { console.error('page failed:', err); process.exit(1); }
const TL = await page.evaluate(() => { const { pickups, arrivals, ...rest } = window.TIMELINE; return { ...rest, pickups, arrivals }; });
const frame = (t, q = 0.95) => page.evaluate(([tt, qq]) => { window.renderFrame(tt); return document.getElementById('c').toDataURL('image/jpeg', qq).split(',')[1]; }, [t, q]);
const done = async () => { await browser.close(); await srv.close(); };
console.log(`${TL.label}: ${TL.blocks} blocks, last pickup ${TL.last.toFixed(2)} s, reveal ${TL.reveal.toFixed(2)} s, ${TL.duration} s`);

if (cmd === 'still') {
  const t = +opt('t', TL.reveal + 1), out = path.resolve(opt('out', path.join(OUT, `still_${t}.jpg`)));
  fs.writeFileSync(out, Buffer.from(await frame(t), 'base64')); console.log(out);
} else if (cmd === 'sheet') {
  const n = +opt('n', 18), cols = +opt('cols', 6), dir = path.join(OUT, 'sheet-frames'); fs.mkdirSync(dir, { recursive: true });
  for (let i = 0; i < n; i++) fs.writeFileSync(path.join(dir, `f${String(i).padStart(3, '0')}.jpg`), Buffer.from(await frame((TL.duration - 0.05) * i / (n - 1), 0.85), 'base64'));
  const out = path.resolve(opt('out', path.join(OUT, 'sheet.jpg')));
  spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(dir, 'f%03d.jpg'), '-vf', `scale=270:-1,tile=${cols}x${Math.ceil(n / cols)}`, '-frames:v', '1', out], { stdio: 'inherit' });
  fs.rmSync(dir, { recursive: true }); console.log(out);
} else if (cmd === 'check') {
  const ts = [0.5, 5, 12, TL.last, TL.morph + 1, TL.reveal + 1];
  let ok = true;
  for (const t of ts) { const a = crypto.createHash('md5').update(await frame(t)).digest('hex'); await frame(Math.max(0, t - 3.3)); const b = crypto.createHash('md5').update(await frame(t)).digest('hex'); if (a !== b) { ok = false; console.log(`  t=${t}: NOT deterministic`); } }
  console.log(ok ? `determinism: same pixels on re-render at ${ts.map((x) => x.toFixed(1)).join(', ')} s` : 'determinism: FAILED');
  const safe = { x0: 60, x1: 960, y0: 200, y1: 1440 }; let bad = 0;
  for (let t = 0; t < TL.duration; t += 0.25) { const bx = await page.evaluate((tt) => window.textBoxes(tt), t); for (const b of bx) if (b.x0 < safe.x0 || b.x1 > safe.x1 || b.y0 < safe.y0 || b.y1 > safe.y1) { bad++; console.log(`  t=${t.toFixed(2)} "${b.text}" outside safe area`, b); } }
  console.log(bad ? `text safe area: ${bad} problems` : 'text safe area: all text inside x 60-960, y 200-1440');
} else {
  const fps = TL.fps, nF = Math.round(TL.duration * fps), name = PIECE.name || 'voxel-roll';
  const wavPath = path.join(OUT, `${name}.score.wav`); fs.writeFileSync(wavPath, wav(score(TL, PIECE.music || {})));
  fs.writeFileSync(path.join(OUT, 'timeline.json'), JSON.stringify({ ...TL, pickups: TL.pickups.length, arrivals: TL.arrivals.length }, null, 2));
  const silent = path.join(OUT, `${name}.video.mp4`);
  const ff = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', opt('crf', '17'), '-pix_fmt', 'yuv420p', '-r', String(fps), '-movflags', '+faststart', silent], { stdio: ['pipe', 'inherit', 'inherit'] });
  const t0 = Date.now();
  for (let i = 0; i < nF; i++) {
    const buf = Buffer.from(await frame(i / fps, 0.96), 'base64');
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    if (i % 90 === 0) console.log(`  frame ${i}/${nF} ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
  ff.stdin.end(); await new Promise((r) => ff.on('close', r));
  // two-pass loudnorm to -14 LUFS
  const m = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', wavPath, '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'], { encoding: 'utf8' });
  const j = JSON.parse(m.stderr.slice(m.stderr.lastIndexOf('{'), m.stderr.lastIndexOf('}') + 1));
  const af = `loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=${j.input_i}:measured_TP=${j.input_tp}:measured_LRA=${j.input_lra}:measured_thresh=${j.input_thresh}:offset=${j.target_offset}:linear=true,aresample=48000`;
  const final = path.resolve(opt('out', path.join(OUT, `${name}.mp4`)));
  const r = spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', silent, '-i', wavPath, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-af', af, '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', final], { stdio: 'inherit' });
  if (r.status !== 0) { console.error('mux failed'); process.exit(1); }
  fs.rmSync(silent);
  const l = spawnSync('ffmpeg', ['-nostats', '-i', final, '-af', 'ebur128=peak=true:framelog=quiet', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  console.log(final); console.log(`loudness ${(/I:\s+(-?[\d.]+) LUFS/.exec(l) || [])[1]} LUFS, peak ${(/Peak:\s+(-?[\d.]+) dBFS/.exec(l) || [])[1]} dBFS, ${nF} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
await done();
