// voxel-roll runtime: a clump of blocks rolls over a checker floor, every block it touches sticks to it, it grows,
// stops, and the blocks hop into place to become a voxel animal. renderFrame(t) is a pure function of t: the whole
// roll (path, radius, rotation, every pickup) is simulated once at load on a fixed 600 Hz clock.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildModel } from './models.js';

const Q = new URLSearchParams(location.search);
const piece = await (await fetch('/piece/piece.json', { cache: 'no-store' })).json();
const W = 1080, H = 1920, SS = +(Q.get('ss') || piece.supersample || 1.5);
const FPS = piece.fps || 30, DUR = piece.duration || 27;
const T = { start: 0.8, last: piece.lastPickup || 19.6, ...(piece.timing || {}) };
T.stop = T.stop ?? T.last + 0.7; T.morph = T.morph ?? T.stop + 0.25; T.span = T.span ?? 2.2; T.each = T.each ?? 0.85;
T.reveal = T.morph + T.span + T.each;
const LOOK = { floorA: '#cfe3d3', floorB: '#bdd6c4', sky: '#e7f1ea', text: '#ffffff', ink: '#2b3a33', accent: '#ffd166', ...(piece.look || {}) };

function rng(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rnd = rng(piece.seed || 7);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const backOut = (u) => { const c = 1.6; return 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2; };

// ---------- model and pickup order ----------
const model = buildModel(piece.model || 'fox', piece.params);
const V = model.voxels; const N = V.length;
const order = V.map((_, i) => i); for (let i = N - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
const SEED_N = piece.seedBlocks || 8;
const M = N - SEED_N;
const pickT = new Float64Array(N).fill(-1);
for (let k = 0; k < M; k++) pickT[order[SEED_N + k]] = T.start + 1.4 + (T.last - T.start - 1.4) * Math.pow((k + 1) / M, piece.pace || 0.62);

// ---------- simulate the roll ----------
const HZ = 600, STEPS = Math.ceil(DUR * HZ) + 2;
const cx = new Float64Array(STEPS), cy = new Float64Array(STEPS), cz = new Float64Array(STEPS), qa = new Float64Array(STEPS * 4), cnt = new Int32Array(STEPS);
const tx = new Float64Array(STEPS), tz = new Float64Array(STEPS), tr = new Float64Array(STEPS), th_ = new Float64Array(STEPS);
const floorPos = V.map(() => new THREE.Vector3()), floorYaw = new Float64Array(N), local = V.map(() => new THREE.Vector3());
const radiusFor = (n) => 0.55 + 0.6 * Math.cbrt(n);
{
  const c = new THREE.Vector3(0, 0, 0), q = new THREE.Quaternion(), dq = new THREE.Quaternion(), axis = new THREE.Vector3(), d = new THREE.Vector3(), tmp = new THREE.Vector3();
  let s = 0, n = SEED_N, rS = radiusFor(n), ctx = 0, ctz = 0, crr = rS, sth = null;
  for (let k = 0; k < SEED_N; k++) {
    const i = order[k], u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, rr = rS * (0.55 + 0.45 * rnd());
    local[i].set(Math.sqrt(1 - u * u) * Math.cos(a), u, Math.sqrt(1 - u * u) * Math.sin(a)).multiplyScalar(rr);
  }
  const byTime = order.slice(SEED_N); let next = 0;
  const th0 = piece.heading || 0;
  for (let k = 0; k < STEPS; k++) {
    const t = k / HZ, dt = 1 / HZ;
    while (next < byTime.length && pickT[byTime[next]] <= t) {
      const i = byTime[next++];
      const th = th0 + 0.75 * Math.sin(s / 11) + 0.35 * Math.sin(s / 4.3 + 1.3);
      d.set(Math.sin(th), 0, -Math.cos(th));
      const side = new THREE.Vector3(-d.z, 0, d.x);
      const u = (rnd() * 2 - 1) * rS * 0.8, f = Math.sqrt(Math.max(0.05, rS * rS * 0.9 - u * u));
      floorPos[i].set(c.x + d.x * f + side.x * u, 0.5, c.z + d.z * f + side.z * u);
      floorYaw[i] = rnd() * Math.PI * 2;
      tmp.copy(floorPos[i]).sub(c).normalize().multiplyScalar(rS * (0.9 + 0.2 * rnd()));
      local[i].copy(tmp.applyQuaternion(q.clone().invert()));
      n++;
    }
    rS += (radiusFor(n) - rS) * (1 - Math.exp(-dt / 0.3));
    const v = (piece.speed || 1) * (2.3 + 1.0 * rS) * smooth(T.start, T.start + 1.2, t) * (1 - smooth(T.last - 0.3, T.stop, t));
    const th = th0 + 0.75 * Math.sin(s / 11) + 0.35 * Math.sin(s / 4.3 + 1.3);
    d.set(Math.sin(th), 0, -Math.cos(th));
    c.x += d.x * v * dt; c.z += d.z * v * dt; c.y = rS; s += v * dt;
    axis.set(-d.z, 0, d.x).normalize(); // up x d
    dq.setFromAxisAngle(axis, (v * dt) / rS); q.premultiply(dq);
    const a = 1 - Math.exp(-dt / 0.25);
    ctx += (c.x - ctx) * a; ctz += (c.z - ctz) * a; crr += (rS - crr) * (1 - Math.exp(-dt / 0.6));
    if (k === 0) { ctx = c.x; ctz = c.z; crr = rS; }
    cx[k] = c.x; cy[k] = c.y; cz[k] = c.z; qa[k * 4] = q.x; qa[k * 4 + 1] = q.y; qa[k * 4 + 2] = q.z; qa[k * 4 + 3] = q.w; cnt[k] = n;
    sth = sth === null ? th : sth + (th - sth) * (1 - Math.exp(-dt / 1.4));
    tx[k] = ctx; tz[k] = ctz; tr[k] = crr; th_[k] = sth;
  }
}
const idx = (t) => clamp(Math.round(t * HZ), 0, STEPS - 1);

// ---------- the end pose ----------
const endK = idx(T.morph);
const endC = new THREE.Vector3(cx[endK], 0, cz[endK]);
const AZ_END = piece.endAzimuth ?? 0.42;
const heightOf = Math.max(...V.map((v) => v.y)) + 1, widthOf = Math.max(...V.map((v) => Math.abs(v.x))) * 2 + 1;
const yawQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), AZ_END);
const target = V.map((v) => new THREE.Vector3(v.x, v.y + 0.5, v.z).applyQuaternion(yawQ).add(endC));
const morph0 = new Float64Array(N);
{ const ranks = V.map((v, i) => [v.y + rnd() * 2.5, i]).sort((a, b) => a[0] - b[0]); ranks.forEach(([, i], r) => { morph0[i] = T.morph + (T.span * r) / N; }); }

// ---------- scene ----------
const out = document.getElementById('c'); out.width = W; out.height = H;
const o2d = out.getContext('2d');
const glc = document.createElement('canvas');
const renderer = new THREE.WebGLRenderer({ canvas: glc, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); renderer.setSize(Math.round(W * SS), Math.round(H * SS), false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = piece.exposure || 1.05;
const scene = new THREE.Scene(); scene.background = new THREE.Color(LOOK.sky); scene.fog = new THREE.Fog(LOOK.sky, 70, 190);
const camera = new THREE.PerspectiveCamera(piece.fov || 46, W / H, 0.1, 600);
scene.add(new THREE.HemisphereLight(0xffffff, new THREE.Color(LOOK.floorB), 1.5));
const sun = new THREE.DirectionalLight(0xfff4e6, 2.3); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
{
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d');
  x.fillStyle = LOOK.floorA; x.fillRect(0, 0, 256, 256); x.fillStyle = LOOK.floorB; x.fillRect(0, 0, 128, 128); x.fillRect(128, 128, 128, 128);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(250, 250); tex.anisotropy = 8;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1000, 1000), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
}
const mesh = new THREE.InstancedMesh(new RoundedBoxGeometry(0.97, 0.97, 0.97, 2, 0.09), new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0 }), N);
mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh);
const baseCol = V.map((v) => { const c = new THREE.Color(v.c); const j = 1 + (rnd() - 0.5) * 0.09; c.r *= j; c.g *= j; c.b *= j; return c; });
const blinkCol = new THREE.Color(piece.blinkColor || (V.find((v) => v.part !== 'eye' && v.y > heightOf * 0.6) || V[0]).c);
baseCol.forEach((c, i) => mesh.setColorAt(i, c));

// ---------- text ----------
const font = new FontFace('Fredoka', 'url(/engine/fonts/Fredoka-Variable.ttf)', { weight: '300 700' });
await font.load(); document.fonts.add(font);
function label(text, x, y, size, { alpha = 1, scale = 1, fill = LOOK.text, stroke = LOOK.ink, weight = 700, sw } = {}) {
  if (alpha <= 0) return null;
  o2d.save(); o2d.globalAlpha = alpha; o2d.translate(x, y); o2d.scale(scale, scale);
  o2d.font = `${weight} ${size}px Fredoka`; o2d.textAlign = 'center'; o2d.textBaseline = 'middle'; o2d.lineJoin = 'round';
  o2d.lineWidth = sw ?? size * 0.2; o2d.strokeStyle = stroke; o2d.strokeText(text, 0, 0); o2d.fillStyle = fill; o2d.fillText(text, 0, 0);
  const w = o2d.measureText(text).width * scale; o2d.restore();
  return { text, x0: x - w / 2, x1: x + w / 2, y0: y - (size * scale) / 2, y1: y + (size * scale) / 2 };
}

// ---------- frame ----------
const m4 = new THREE.Matrix4(), P = new THREE.Vector3(), Qt = new THREE.Quaternion(), Qf = new THREE.Quaternion(), S1 = new THREE.Vector3(1, 1, 1);
const Pc = new THREE.Vector3(), Pl = new THREE.Vector3(), camA = new THREE.Vector3(), camB = new THREE.Vector3(), lookA = new THREE.Vector3(), lookB = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
let BOXES = [];
function renderFrame(t) {
  const k = idx(t);
  const C = Pc.set(cx[k], cy[k], cz[k]);
  const q = Qt.set(qa[k * 4], qa[k * 4 + 1], qa[k * 4 + 2], qa[k * 4 + 3]);
  const hop = t > T.reveal + 0.35 ? Math.max(0, Math.sin(clamp((t - T.reveal - 0.35) / 0.42) * Math.PI)) * 1.1 : 0;
  const blink = (t > T.reveal + 1.5 && t < T.reveal + 1.62) || (t > T.reveal + 1.75 && t < T.reveal + 1.85);
  for (let i = 0; i < N; i++) {
    const pt = pickT[i];
    if (pt > t) { Qf.setFromAxisAngle(Y, floorYaw[i]); m4.compose(floorPos[i], Qf, S1); mesh.setMatrixAt(i, m4); continue; }
    P.copy(local[i]).applyQuaternion(q).add(C); Qf.copy(q);
    if (pt >= 0 && t < pt + 0.12) { const e = smooth(0, 1, (t - pt) / 0.12); P.lerpVectors(floorPos[i], P, e); Qf.setFromAxisAngle(Y, floorYaw[i]).slerp(q, e); }
    if (t >= morph0[i]) {
      const u = clamp((t - morph0[i]) / T.each), e = backOut(u);
      P.lerp(target[i], clamp(e, 0, 1.08)); P.y += Math.sin(Math.PI * clamp(u * 1.15)) * 2.2;
      Qf.slerp(yawQ, smooth(0, 1, u));
      if (u >= 1) { P.copy(target[i]); Qf.copy(yawQ); }
      P.y += hop;
    }
    m4.compose(P, Qf, S1); mesh.setMatrixAt(i, m4);
    if (V[i].part === 'eye') mesh.setColorAt(i, blink ? blinkCol : baseCol[i]);
  }
  mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;

  // camera: trail the clump, then glide round to face the finished animal
  const r = tr[k], D = 10 + 3.3 * r, Hh = 9.5 + 3.3 * r, az = -th_[k] + (piece.azimuth ?? 0.3) + 0.12 * Math.sin(t * 0.23);
  camA.set(tx[k] + Math.sin(az) * D, Hh, tz[k] + Math.cos(az) * D);
  lookA.set(tx[k] - Math.sin(az) * D * 0.42, r * 0.7, tz[k] - Math.cos(az) * D * 0.42);
  const De = piece.endDistance || Math.max(heightOf * 1.95, widthOf * 2.9), el = 0.3;
  camB.set(endC.x + Math.sin(AZ_END) * De * Math.cos(el), heightOf * 0.5 + De * Math.sin(el), endC.z + Math.cos(AZ_END) * De * Math.cos(el));
  lookB.set(endC.x, heightOf * 0.62, endC.z);
  const e = smooth(T.last - 0.6, T.morph + 1.6, t);
  camera.position.lerpVectors(camA, camB, e); camera.lookAt(Pl.lerpVectors(lookA, lookB, e));
  const sr = Math.max(14, r * 4 + 8, e * heightOf * 1.4);
  sun.position.set(Pl.x + 18, Pl.y + 40, Pl.z + 12); sun.target.position.copy(Pl);
  Object.assign(sun.shadow.camera, { left: -sr, right: sr, top: sr, bottom: -sr, near: 1, far: 140 }); sun.shadow.camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  o2d.imageSmoothingQuality = 'high'; o2d.drawImage(glc, 0, 0, W, H);

  // overlays: hook, block counter, the name at the end
  BOXES = [];
  const hookBig = 1 - smooth(2.6, 3.1, t);
  const pop = (a) => backOut(clamp((t - a) / 0.35));
  BOXES.push(label(piece.hook || 'WHAT WILL IT ROLL INTO?', W / 2, 330, 64, { alpha: hookBig * smooth(0.05, 0.25, t), scale: pop(0.05) }));
  BOXES.push(label(piece.hookSmall || 'WHAT WILL IT BECOME?', W / 2, 300, 50, { alpha: smooth(2.7, 3.1, t) * (1 - smooth(T.morph - 0.4, T.morph, t)), weight: 600 }));
  const picked = cnt[k];
  BOXES.push(label(`${picked} / ${N} BLOCKS`, W / 2, 420, 40, { alpha: smooth(0.6, 1.0, t) * (1 - smooth(T.morph - 0.4, T.morph, t)), weight: 600, fill: LOOK.accent }));
  BOXES.push(label(model.label, W / 2, 360, 150, { alpha: smooth(T.reveal - 0.05, T.reveal + 0.1, t), scale: pop(T.reveal - 0.05) }));
  BOXES = BOXES.filter(Boolean);
}

window.renderFrame = renderFrame;
window.textBoxes = (t) => { renderFrame(t); return BOXES; };
window.TIMELINE = { duration: DUR, fps: FPS, blocks: N, label: model.label, ...T, pickups: [...pickT].filter((x) => x >= 0).sort((a, b) => a - b), arrivals: [...morph0].map((x) => x + T.each).sort((a, b) => a - b) };
window.READY = true;
