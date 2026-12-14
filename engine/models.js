// Voxel models built in code. Each builder returns { label, voxels: [{ x, y, z, c, part }] } with y = 0 on the floor,
// the model centred on x/z and facing +z (toward the camera at the end). Only the outer shell is kept, so a model
// is a few hundred to about a thousand blocks: every block is one that gets rolled up from the floor.

const key = (x, y, z) => `${x},${y},${z}`;

export function grid() {
  const m = new Map();
  const g = {
    set(x, y, z, c, part = '') { m.set(key(x, y, z), { x, y, z, c, part }); },
    get(x, y, z) { return m.get(key(x, y, z)); },
    has(x, y, z) { return m.has(key(x, y, z)); },
    del(x, y, z) { m.delete(key(x, y, z)); },
    all() { return [...m.values()]; },
    // fill every integer point where inside(x, y, z) is true, inside the box lo..hi
    fill(inside, c, lo = [-20, 0, -20], hi = [20, 40, 20], part = '') {
      for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) if (inside(x, y, z)) g.set(x, y, z, c, part);
      return g;
    },
    paint(pred, c, part) { for (const v of m.values()) if (pred(v.x, v.y, v.z, v)) { v.c = c; if (part !== undefined) v.part = part; } return g; },
    // paint the front-most block (largest z) of the column at x, y
    front(x, y, c, part) { let best = null; for (const v of m.values()) if (v.x === x && v.y === y && (!best || v.z > best.z)) best = v; if (best) { best.c = c; if (part !== undefined) best.part = part; } return best; },
    shell() { for (const v of [...m.values()]) { const { x, y, z } = v; if (g.has(x + 1, y, z) && g.has(x - 1, y, z) && g.has(x, y + 1, z) && g.has(x, y - 1, z) && g.has(x, y, z + 1) && g.has(x, y, z - 1)) v.hidden = true; } for (const [k, v] of [...m.entries()]) if (v.hidden) m.delete(k); return g; },
  };
  return g;
}
export const ell = (cx, cy, cz, rx, ry, rz) => (x, y, z) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2 <= 1;
export const box = (x0, x1, y0, y1, z0, z1) => (x, y, z) => x >= x0 && x <= x1 && y >= y0 && y <= y1 && z >= z0 && z <= z1;
export const ball = (cx, cy, cz, r) => ell(cx, cy, cz, r, r, r);

function finish(g, label) {
  g.shell();
  const vs = g.all();
  const minY = Math.min(...vs.map((v) => v.y));
  const xs = vs.map((v) => v.x), zs = vs.map((v) => v.z);
  const mx = Math.round((Math.min(...xs) + Math.max(...xs)) / 2), mz = Math.round((Math.min(...zs) + Math.max(...zs)) / 2);
  for (const v of vs) { v.y -= minY; v.x -= mx; v.z -= mz; }
  return { label, voxels: vs };
}

// ---------- fox: sitting, orange coat, cream chest and muzzle, dark paws and ear tips, curled tail ----------
function fox(p = {}) {
  const O = p.coat || '#e8772e', C = p.cream || '#f6e6cc', D = p.dark || '#3b2a22';
  const g = grid();
  g.fill(ell(0, 6, -0.5, 5.2, 6.2, 4.6), O);
  g.fill(ell(0, 15, 0.5, 5.4, 4.4, 4.3), O);
  g.paint((x, y, z) => y >= 2 && y <= 11 && Math.abs(x) <= 2.6 && z >= 1, C);
  g.paint((x, y, z) => y >= 12 && y <= 14 && Math.abs(x) >= 3 && z >= 0, C);
  g.fill(box(-2, 2, 12, 14, 3, 6), C);
  g.fill(box(-1, 1, 12, 12, 5, 6), C);
  for (const s of [-1, 1]) {
    for (let y = 18; y <= 23; y++) {
      const half = (23 - y) * 0.55 + 0.6;
      for (let x = -9; x <= 9; x++) if (Math.abs(x - s * 3) <= half) for (let z = 0; z <= 1; z++) g.set(x, y, z, y >= 22.5 ? D : (z === 1 && Math.abs(x - s * 3) <= half - 1 && y <= 21 ? C : O));
    }
    g.fill(box(s * 3 - 1, s * 3 + (s > 0 ? 0 : 0) + 1 - 1, 0, 1, 2, 5), D);
    g.fill(box(s * 2 - (s > 0 ? 0 : 1), s * 2 + (s > 0 ? 1 : 0), 2, 6, 2, 3), O);
  }
  for (let u = 0; u <= 1.0001; u += 0.04) {
    const x = 5.2 + 2.2 * Math.sin(u * Math.PI * 0.85), y = 1.6 + 2.4 * u, z = -3.5 + 6.5 * u, r = 2.3 - 0.7 * u;
    g.fill(ball(x, y, z, r), u > 0.78 ? C : O, [Math.floor(x - r) - 1, Math.max(0, Math.floor(y - r) - 1), Math.floor(z - r) - 1], [Math.ceil(x + r) + 1, Math.ceil(y + r) + 1, Math.ceil(z + r) + 1]);
  }
  g.paint((x, y, z) => y <= 1 && Math.abs(x) <= 4 && z >= 2, D);
  for (const s of [-1, 1]) { g.front(s * 2, 16, D, 'eye'); g.front(s * 2, 17, D, 'eye'); }
  g.front(0, 14, D); g.front(-1, 14, D); g.front(1, 14, D);
  return finish(g, p.label || 'FOX');
}

// ---------- penguin: navy back, white belly and face, orange beak and feet, little flippers ----------
function penguin(p = {}) {
  const N = p.coat || '#23314f', W = p.cream || '#f4f1ea', Y = p.beak || '#f2a03a';
  const g = grid();
  g.fill(ell(0, 8.5, 0, 5.2, 8.5, 4.6), N);
  g.fill(ell(0, 18, 0.3, 4.4, 3.8, 4), N);
  g.paint((x, y, z) => ell(0, 8, 2.2, 3.8, 6.8, 3.6)(x, y, z) && z >= 1, W);
  g.paint((x, y, z) => y >= 15 && y <= 20 && Math.abs(x) <= 3 && z >= 1.5, W);
  for (const s of [-1, 1]) {
    g.fill(ell(s * 5.4, 9, 0, 1.3, 4.8, 2.2), N);
    g.fill(box(s * 2 - 1, s * 2 + 1, 0, 0, 1, 5), Y);
  }
  g.fill(box(-1, 1, 15, 16, 4, 6), Y);
  g.fill(box(0, 0, 15, 15, 7, 7), Y);
  for (const s of [-1, 1]) { g.front(s * 2, 17, '#10131c', 'eye'); g.front(s * 2, 18, '#10131c', 'eye'); }
  return finish(g, p.label || 'PENGUIN');
}

// ---------- frog: green body, pale belly, bulging eyes, wide mouth, folded legs ----------
function frog(p = {}) {
  const G = p.coat || '#5fa83a', L = p.cream || '#cfe6a0', D = p.dark || '#24331b', Wt = '#f7f7ef';
  const g = grid();
  g.fill(ell(0, 5.5, 0, 6.5, 5.5, 5.5), G);
  g.fill(ell(0, 10, 1.5, 5.2, 3.2, 4.2), G);
  g.paint((x, y, z) => y <= 7 && z >= 2 && Math.abs(x) <= 4, L);
  for (const s of [-1, 1]) {
    g.fill(ball(s * 3.3, 12.5, 2.2, 2.3), G);
    g.fill(ell(s * 6.2, 2, 1, 2.6, 2.2, 4), G);
    g.fill(box(s * 3 - 1, s * 3 + 1, 0, 0, 4, 7), G);
  }
  for (const s of [-1, 1]) { g.front(s * 3, 12, Wt); g.front(s * 3, 13, D, 'eye'); g.front(s * 4, 12, Wt); g.front(s * 4, 13, Wt); g.front(s * 3, 11, Wt); }
  for (let x = -3; x <= 3; x++) g.front(x, 8, D);
  return finish(g, p.label || 'FROG');
}

export const MODELS = { fox, penguin, frog };
export function buildModel(name, params) {
  const f = MODELS[name];
  if (!f) throw new Error(`unknown model "${name}" (have: ${Object.keys(MODELS).join(', ')})`);
  return f(params || {});
}
