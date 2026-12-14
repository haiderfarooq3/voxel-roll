// A small original score synthesised from scratch (no samples): a plucked arpeggio over a I-V-vi-IV loop, a soft
// bass and shaker while the clump rolls, a rising tick for every pickup, a held chord and riser while the blocks
// fly into place, then a bell arpeggio on the reveal. Deterministic. Returns 48 kHz stereo Float32 channels.
const SR = 48000;
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
function rng(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };

export function score(tl, opts = {}) {
  const dur = tl.duration, n = Math.ceil(dur * SR);
  const L = new Float32Array(n), R = new Float32Array(n);
  const rnd = rng(opts.seed || 11);
  const bpm = opts.bpm || 112, beat = 60 / bpm;
  const key = opts.key ?? 53; // F3
  const prog = opts.prog || [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]]; // I V vi IV
  const add = (t0, f, len, amp, { pan = 0, decay = 0.3, attack = 0.004, partials = [[1, 1], [2, 0.25], [3, 0.08]] } = {}) => {
    const i0 = Math.floor(t0 * SR), m = Math.min(n - i0, Math.floor(len * SR));
    const gl = amp * Math.cos((pan + 1) * Math.PI / 4), gr = amp * Math.sin((pan + 1) * Math.PI / 4);
    for (let j = 0; j < m; j++) {
      const t = j / SR; const env = Math.min(1, t / attack) * Math.exp(-t / decay);
      let s = 0; for (const [h, a] of partials) s += a * Math.sin(2 * Math.PI * f * h * t);
      L[i0 + j] += s * env * gl; R[i0 + j] += s * env * gr;
    }
  };
  const roll0 = tl.start, quiet0 = tl.stop - 0.2, rev = tl.reveal;
  // roll section: arp + bass + shaker
  const level = (t) => (0.55 + 0.45 * smooth(roll0, quiet0, t)) * (1 - smooth(quiet0 - 0.2, quiet0 + 0.3, t)) + smooth(rev - 0.05, rev + 0.2, t) * (1 - smooth(dur - 1.6, dur - 0.1, t));
  const pat = [0, 1, 2, 1, 2, 3, 2, 1];
  for (let b8 = 0; b8 * beat / 2 < dur; b8++) {
    const t = b8 * beat / 2, bar = Math.floor(b8 / 8), ch = prog[bar % prog.length], lv = level(t);
    if (lv < 0.02) continue;
    const step = pat[b8 % 8], note = key + 12 + (step === 3 ? ch[0] + 12 : ch[step]);
    add(t, mtof(note), 0.9, 0.13 * lv, { pan: b8 % 2 ? 0.25 : -0.25, decay: 0.22, partials: [[1, 1], [2, 0.35], [4, 0.06]] });
    if (b8 % 4 === 0) add(t, mtof(key - 12 + ch[0]), 1.2, 0.22 * lv, { decay: 0.45, attack: 0.01, partials: [[1, 1], [2, 0.15]] });
    if (b8 % 2 === 1 && t > roll0 + 1) { // shaker
      const i0 = Math.floor(t * SR), m = Math.floor(0.06 * SR); let lp = 0;
      for (let j = 0; j < m && i0 + j < n; j++) { const w = rnd() * 2 - 1; lp += 0.5 * (w - lp); const s = (w - lp) * Math.exp(-j / (0.018 * SR)) * 0.05 * lv; L[i0 + j] += s; R[i0 + j] += s * 0.8; }
    }
  }
  // pickup ticks (rate limited), climbing a pentatonic ladder
  const penta = [0, 2, 4, 7, 9];
  let lastTick = -1, ti = 0;
  for (const p of tl.pickups) {
    if (p - lastTick < 0.085 || p > quiet0) continue; lastTick = p;
    const st = ti++ % 15, note = key + 24 + penta[st % 5] + 12 * Math.floor(st / 5) - 12;
    add(p, mtof(note), 0.12, 0.07, { pan: (rnd() - 0.5) * 0.8, decay: 0.035, attack: 0.001, partials: [[1, 1], [2.7, 0.3]] });
  }
  // the build: held chord + riser, soft clicks as blocks land
  const m0 = tl.morph - 0.3;
  for (const off of [0, 4, 7, 12]) {
    const f = mtof(key + off), i0 = Math.floor(m0 * SR), m = Math.floor((rev - m0 + 0.2) * SR);
    for (let j = 0; j < m && i0 + j < n; j++) { const t = j / SR, env = smooth(0, 0.6, t) * (1 - smooth(rev - m0 - 0.05, rev - m0 + 0.2, t)); const s = (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(2 * Math.PI * f * 2.003 * t)) * env * 0.05; L[i0 + j] += s; R[i0 + j] += s; }
  }
  { const i0 = Math.floor(m0 * SR), m = Math.floor((rev - m0) * SR); let lp = 0;
    for (let j = 0; j < m && i0 + j < n; j++) { const u = j / m, w = rnd() * 2 - 1, a = 0.02 + 0.5 * u * u; lp += a * (w - lp); const s = lp * u * u * 0.12; L[i0 + j] += s; R[i0 + j] += s; } }
  lastTick = -1;
  for (const a of tl.arrivals) { if (a - lastTick < 0.06 || a > rev + 0.05) continue; lastTick = a; add(a, 900 + rnd() * 500, 0.05, 0.035, { pan: (rnd() - 0.5), decay: 0.012, attack: 0.0005, partials: [[1, 1]] }); }
  // reveal: bell arpeggio and a final ringing chord
  [0, 4, 7, 12, 16].forEach((o, j) => add(rev + j * 0.07, mtof(key + 24 + o), 2.6, 0.09, { decay: 0.9, partials: [[1, 1], [2.76, 0.32], [5.4, 0.12]], pan: (j - 2) * 0.2 }));
  const endT = dur - 2.6;
  [0, 7, 12, 16].forEach((o) => add(endT, mtof(key + o), 2.6, 0.08, { decay: 1.2, attack: 0.02 }));
  // gentle limiter + fade
  for (let i = 0; i < n; i++) { const t = i / SR, f = Math.min(1, t / 0.05) * (1 - smooth(dur - 0.5, dur, t)); L[i] = Math.tanh(L[i] * 1.4) * f; R[i] = Math.tanh(R[i] * 1.4) * f; }
  return { L, R, SR };
}

export function wav({ L, R, SR }) {
  const n = L.length, buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8); buf.write('fmt ', 12); buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { buf.writeInt16LE(Math.round(clamp(L[i], -1, 1) * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(clamp(R[i], -1, 1) * 32767), 46 + i * 4); }
  return buf;
}
