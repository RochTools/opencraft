(() => {
'use strict';
const $ = id => document.getElementById(id);
const app = $('app'), canvas = $('c');
const isTouch = matchMedia('(pointer: coarse)').matches;
document.body.classList.add(isTouch ? 'touch' : 'desk');

/* ---------- world data ---------- */
const W = 192, D = 192, H = 40, SEA = 12, FLAT = 14, CS = 16, NCX = W / CS, NCZ = D / CS, SEED = 7;
const world = new Uint16Array(W * H * D);
const I = (x, y, z) => (y * D + z) * W + x;
const inB = (x, y, z) => x >= 0 && x < W && y >= 0 && y < H && z >= 0 && z < D;
const get = (x, y, z) => inB(x, y, z) ? world[I(x, y, z)] : 0;
const GRASS = 1, DIRT = 2, STONE = 3, SAND = 4, LOG = 5, LEAVES = 6, PLANKS = 7, COBBLE = 8, GLASS = 9, BEDROCK = 10;
const DOOR0 = 2000, DOORI = 1000, DEFS = window.DOOR_DEFS || []; let doorIcons = {};
function shapeIcons() { /* little front-view pictures of the coloured slabs and stairs */
  P4.colors.forEach((c, i) => {
    const sh = (hex, k) => { const n = parseInt(hex.slice(1), 16); return `rgb(${Math.min(255, Math.round((n >> 16) * k))},${Math.min(255, Math.round(((n >> 8) & 255) * k))},${Math.min(255, Math.round((n & 255) * k))})`; };
    for (let kind = 0; kind < 2; kind++) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 32; const g = cv.getContext('2d');
      const rect = (x, y, w, h, k) => { g.fillStyle = sh(c.hex, k); g.fillRect(x, y, w, h); };
      rect(2, 18, 28, 10, 1); rect(2, 14, 28, 4, 1.3); if (kind) { rect(2, 6, 14, 12, 1); rect(2, 2, 14, 4, 1.3); }
      g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 1; g.strokeRect(2.5, 14.5, 27, 13); if (kind) g.strokeRect(2.5, 2.5, 13, 15);
      doorIcons[SHAPEI + i * 2 + kind] = cv.toDataURL('image/png');
    }
  });
}
const SHAPE0 = 1200, SHAPEI = 1100; /* coloured slabs/stairs: world id = SHAPE0 + color*8 + kind*4 + dir; item id = SHAPEI + color*2 + kind */
const isShape = v => v >= SHAPE0 && v < DOOR0;
const opaque = b => b !== 0 && b !== LEAVES && b !== GLASS && b < SHAPE0;
/* ---------- block light: torches, lamps and lava spread light (15 -> 0, one step per block, stopped by solid blocks) ---------- */
const blight = new Uint8Array(W * H * D), EMIT = new Map(); let LAVA = -1;
const emitLevel = v => v >= DOOR0 ? (dk((v - DOOR0) >> 4).lvl || 0) : (v === LAVA ? 14 : 0);
const NB6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
function flood(q) {
  for (let head = 0; head < q.length; head++) {
    const k = q[head], lv = blight[k]; if (lv <= 1) continue; const x = k % W, z = ((k / W) | 0) % D, y = (k / (W * D)) | 0;
    for (const d of NB6) { const nx = x + d[0], ny = y + d[1], nz = z + d[2]; if (nx < 0 || nz < 0 || ny < 0 || nx >= W || nz >= D || ny >= H) continue;
      const nk = nx + nz * W + ny * W * D; if (blight[nk] >= lv - 1 || opaque(world[nk])) continue; blight[nk] = lv - 1; q.push(nk); }
  }
}
function computeLightAll() {
  blight.fill(0); EMIT.clear(); const li = Object.keys(NAMEOF).find(k => NAMEOF[k] === 'Lava'); LAVA = li === undefined ? -1 : +li; const q = [];
  for (let k = 0; k < world.length; k++) { const v = world[k]; if (!v) continue; const e = emitLevel(v); if (e) { EMIT.set(k, e); blight[k] = e; q.push(k); } }
  flood(q);
}
function relight(x, y, z) { /* redo the light in a box around one changed block, then rebuild the chunks it touches */
  const R = 15, x0 = Math.max(0, x - R), x1 = Math.min(W - 1, x + R), y0 = Math.max(0, y - R), y1 = Math.min(H - 1, y + R), z0 = Math.max(0, z - R), z1 = Math.min(D - 1, z + R), q = [];
  for (let yy = y0; yy <= y1; yy++) for (let zz = z0; zz <= z1; zz++) { const b = zz * W + yy * W * D; for (let xx = x0; xx <= x1; xx++) blight[b + xx] = 0; }
  for (const [k, lv] of EMIT) { const ex = k % W, ez = ((k / W) | 0) % D, ey = (k / (W * D)) | 0; if (ex >= x0 && ex <= x1 && ey >= y0 && ey <= y1 && ez >= z0 && ez <= z1) { blight[k] = lv; q.push(k); } }
  const shell = (xx, yy, zz) => { if (xx < 0 || yy < 0 || zz < 0 || xx >= W || yy >= H || zz >= D) return; const k = xx + zz * W + yy * W * D; if (blight[k] > 1) q.push(k); };
  for (let yy = y0; yy <= y1; yy++) for (let zz = z0; zz <= z1; zz++) { shell(x0 - 1, yy, zz); shell(x1 + 1, yy, zz); }
  for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) { shell(xx, yy, z0 - 1); shell(xx, yy, z1 + 1); }
  for (let zz = z0; zz <= z1; zz++) for (let xx = x0; xx <= x1; xx++) { shell(xx, y0 - 1, zz); shell(xx, y1 + 1, zz); }
  flood(q);
  for (let cz = Math.floor(z0 / CS); cz <= Math.floor(z1 / CS); cz++) for (let cx = Math.floor(x0 / CS); cx <= Math.floor(x1 / CS); cx++) if (cx >= 0 && cx < NCX && cz >= 0 && cz < NCZ) dirty.add(cz * NCX + cx);
}
function shapeBoxes(v) {
  const k = (v - SHAPE0) & 7, dir = k & 3; if (!(k >> 2)) return [[0, 0, 0, 1, .5, 1]];
  return [[0, 0, 0, 1, .5, 1], [[0, .5, .5, 1, 1, 1], [.5, .5, 0, 1, 1, 1], [0, .5, 0, 1, 1, .5], [0, .5, 0, .5, 1, 1]][dir]]; /* dir 0:+z 1:+x 2:-z 3:-x is the tall side */
}
/* atlas tile of [top, side, bottom] per block */
const tb = (t, s, b) => [s, s, t, b, s, s];   /* tiles per face: +x -x +y -y +z -z */
const BT = [null, tb(0,1,2), tb(2,2,2), tb(3,3,3), tb(4,4,4), tb(6,5,6), tb(7,7,7), tb(8,8,8), tb(9,9,9), tb(10,10,10), tb(11,11,11)];
const NAMEOF = { 1: 'Grass', 2: 'Dirt', 3: 'Stone', 4: 'Sand', 5: 'Log', 6: 'Leaves', 7: 'Planks', 8: 'Cobblestone', 9: 'Glass' }, FB = {};
(window.EXTRA_BLOCKS || []).forEach((e, i) => { const id = 11 + i; BT[id] = e.t; NAMEOF[id] = e.n; if (e.f) FB[id] = 1; });
const P2 = window.PACK2 || { rows: 6, blocks: [] }, P3 = window.PACK3 || { rows: 0, blocks: [] }, ROWS = P2.rows + P3.rows + (window.PACK4 ? window.PACK4.rows : 0);
P2.blocks.forEach((e, i) => { const id = 11 + (window.EXTRA_BLOCKS || []).length + i; BT[id] = e.t; NAMEOF[id] = e.n; });
const PLACEABLE = Object.keys(NAMEOF).map(Number);
DEFS.forEach((d, i) => { NAMEOF[DOORI + i] = d.name; });
const P4 = window.PACK4 || { rows: 0, colors: [], tiles: '' }, COLOR_TILE0 = (P2.rows + P3.rows) * 16, COLOR_CUBES = [];
P4.colors.forEach((c, i) => { const id = 11 + (window.EXTRA_BLOCKS || []).length + P2.blocks.length + P3.blocks.length + i; BT[id] = [0, 1, 2, 3, 4, 5].map(() => COLOR_TILE0 + i); NAMEOF[id] = c.n; COLOR_CUBES.push(id); NAMEOF[SHAPEI + i * 2] = c.n + ' Slab'; NAMEOF[SHAPEI + i * 2 + 1] = c.n + ' Stair'; });
const BASIC_EXTRA = []; /* extra blocks that live in the Basic category (pack 3) */
P3.blocks.forEach((e, i) => { const id = 11 + (window.EXTRA_BLOCKS || []).length + P2.blocks.length + i; BT[id] = e.t.map(k => k + P2.rows * 16); NAMEOF[id] = e.n; BASIC_EXTRA.push(id); });
let hot = [1, 2, 3, 4, 5, 6, 7, 8, 9];

/* ---------- texture atlas (4x4 tiles of 16px, drawn in code) ---------- */
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const atlasCv = document.createElement('canvas'); atlasCv.width = 256; atlasCv.height = ROWS * 16;
(function paintAtlas() {
  const ctx = atlasCv.getContext('2d'), rng = mulberry(99);
  const tile = (i, fn) => {
    const img = ctx.createImageData(16, 16);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const c = fn(x, y), o = (y * 16 + x) * 4;
      img.data[o] = c[0]; img.data[o+1] = c[1]; img.data[o+2] = c[2]; img.data[o+3] = c.length > 3 ? c[3] : 255;
    }
    ctx.putImageData(img, (i % 16) * 16, Math.floor(i / 16) * 16);
  };
  const n = (c, a) => { const d = (rng() - .5) * 2 * a; return [c[0] + d, c[1] + d, c[2] + d]; };
  const dirt = [134, 96, 67];
  tile(0, () => n([96, 160, 56], 16));
  tile(1, (x, y) => (y < 3 || (y === 3 && rng() < .5)) ? n([96, 160, 56], 16) : n(dirt, 14));
  tile(2, () => n(dirt, 14));
  tile(3, () => n([125, 125, 125], 14));
  tile(4, () => n([219, 207, 153], 8));
  tile(5, (x) => n([102, 81, 50], 8).map(v => v + ((x * 7) % 5 === 0 ? -18 : 0)));
  tile(6, (x, y) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); return d > 6.5 ? n([102, 81, 50], 8) : n(Math.floor(d) % 2 ? [186, 149, 96] : [166, 129, 80], 6); });
  tile(7, () => rng() < .18 ? [0, 0, 0, 0] : n([58, 125, 43], 24));
  tile(8, (x, y) => n([176, 136, 80], 8).map(v => v + (y % 4 === 3 ? -28 : 0)));
  tile(9, (x, y) => { const b = 120 + (((x >> 2) * 13 + (y >> 2) * 29) % 5) * 9 - 18; const m = (x % 5 === 0 || y % 5 === 0) ? -26 : 0; return n([b + m, b + m, b + m], 8); });
  tile(10, (x, y) => (x === 0 || y === 0 || x === 15 || y === 15) ? [200, 230, 240] : ((x === y || x === y + 1) && x > 2 && x < 7 ? [255, 255, 255] : [0, 0, 0, 0]));
  tile(11, () => n([50, 50, 50], 25));
})();
const atlas = new THREE.CanvasTexture(atlasCv);
atlas.magFilter = atlas.minFilter = THREE.NearestFilter; atlas.generateMipmaps = false;

/* ---------- terrain + village generation ---------- */
function hash(x, z) { let h = Math.imul(x, 374761393) + Math.imul(z, 668265263) + SEED * 144665 | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967295; }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, z) => { let a = 1, f = 1, s = 0, t = 0; for (let i = 0; i < 4; i++) { s += a * vnoise(x * f, z * f); t += a; a *= .5; f *= 2; } return s / t; };
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function heightAt(x, z) {
  const e = 4 + fbm(x / 26, z / 26) * 28;
  const d = Math.hypot((x - W / 2) / (W / 2), (z - D / 2) / (D / 2));
  let h = 5 + (e - 5) * sstep(1.0, 0.55, d);
  h += (FLAT - h) * sstep(34, 22, Math.hypot(x - VX, z - VZ));
  return Math.max(2, Math.min(30, Math.round(h)));
}
const VX = W / 2, VZ = D / 2;
function box(x0, y0, z0, x1, y1, z1, b) { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (inB(x, y, z)) world[I(x, y, z)] = b; }
function house(x0, z0, w, d, door) {
  const y0 = FLAT, x1 = x0 + w - 1, z1 = z0 + d - 1;
  box(x0, y0, z0, x1, y0, z1, COBBLE);
  box(x0, y0 + 1, z0, x1, y0 + 4, z1, PLANKS);
  box(x0 + 1, y0 + 1, z0 + 1, x1 - 1, y0 + 4, z1 - 1, 0);
  for (const [cx, cz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) box(cx, y0 + 1, cz, cx, y0 + 4, cz, LOG);
  const mx = x0 + (w >> 1), mz = z0 + (d >> 1);
  const dc = door === 'S' ? [mx, z1] : door === 'N' ? [mx, z0] : door === 'W' ? [x0, mz] : [x1, mz];
  const win = [[x0, mz], [x1, mz], [x0 + 2, z0], [x1 - 2, z0], [x0 + 2, z1], [x1 - 2, z1]];
  const wt = 4 + ((x0 + z0) % 6 + 6) % 6; /* window style for this house */
  for (const [wx, wz] of win) if (!(wx === dc[0] && wz === dc[1]) && !(Math.abs(wx - dc[0]) < 2 && wz === dc[1])) {
    if (DEFS.length > 9) world[I(wx, y0 + 2, wz)] = DOOR0 + wt * 16 + (wz === z0 ? 2 : wz === z1 ? 0 : wx === x0 ? 3 : 1) * 4; /* faces outwards */
    else box(wx, y0 + 2, wz, wx, y0 + 2, wz, GLASS);
  }
  box(dc[0], y0 + 1, dc[1], dc[0], y0 + 2, dc[1], 0);
  if (DEFS.length) { const dd = door === 'S' ? 0 : door === 'N' ? 2 : door === 'W' ? 3 : 1; world[I(dc[0], y0 + 1, dc[1])] = DOOR0 + dd * 4; world[I(dc[0], y0 + 2, dc[1])] = DOOR0 + dd * 4 + 1; }
  for (let k = 0; ; k++) { const xa = x0 - 1 + k, xb = x1 + 1 - k, za = z0 - 1 + k, zb = z1 + 1 - k; if (xa > xb || za > zb) break; box(xa, y0 + 5 + k, za, xb, y0 + 5 + k, zb, PLANKS); }
}
function path(x1, z1, x2, z2) {
  for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) box(x, FLAT, z1, x, FLAT, z1, DIRT);
  for (let z = Math.min(z1, z2); z <= Math.max(z1, z2); z++) box(x2, FLAT, z, x2, FLAT, z, DIRT);
}
function generate() {
  world.fill(0);
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const h = heightAt(x, z), sandy = h <= SEA + 1, rocky = h >= 24;
    for (let y = 0; y <= h; y++) {
      let b = STONE;
      if (y === 0) b = BEDROCK;
      else if (y === h) b = rocky ? STONE : sandy ? SAND : GRASS;
      else if (y >= h - 3 && !rocky) b = sandy ? SAND : DIRT;
      world[I(x, y, z)] = b;
    }
  }
  const rnd = mulberry(SEED * 31);
  for (let i = 0; i < 320 * (W * D) / (96 * 96); i++) {
    const x = 3 + Math.floor(rnd() * (W - 6)), z = 3 + Math.floor(rnd() * (D - 6));
    let top = H - 1; while (top > 0 && !world[I(x, top, z)]) top--;
    if (Math.hypot(x - VX, z - VZ) < 25 || world[I(x, top, z)] !== GRASS) continue;
    const th = 4 + Math.floor(rnd() * 2);
    for (let t = 1; t <= th; t++) world[I(x, top + t, z)] = LOG;
    for (let dy = th - 2; dy <= th + 1; dy++) {
      const r = dy <= th ? 2 : 1;
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) === r && Math.abs(dz) === r && (r === 2 || rnd() < .5)) continue;
        if (inB(x + dx, top + dy, z + dz) && !world[I(x + dx, top + dy, z + dz)]) world[I(x + dx, top + dy, z + dz)] = LEAVES;
      }
    }
  }
  path(VX - 9, VZ - 7, VX, VZ); path(VX + 5, VZ - 9, VX, VZ); path(VX - 9, VZ + 6, VX, VZ); path(VX + 5, VZ + 9, VX, VZ);
  house(VX - 12, VZ - 13, 7, 6, 'S'); house(VX + 6, VZ - 12, 6, 7, 'W'); house(VX - 11, VZ + 7, 6, 6, 'N'); house(VX + 6, VZ + 6, 8, 6, 'W');
  box(VX - 1, FLAT, VZ - 1, VX + 1, FLAT + 2, VZ + 1, COBBLE);
  box(VX, FLAT - 3, VZ, VX, FLAT + 2, VZ, 0); box(VX, FLAT - 3, VZ, VX, FLAT - 3, VZ, SAND);
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(VX + dx, FLAT + 3, VZ + dz, VX + dx, FLAT + 4, VZ + dz, LOG);
  box(VX - 1, FLAT + 5, VZ - 1, VX + 1, FLAT + 5, VZ + 1, PLANKS);
}

/* ---------- saved edits ---------- */
const KEY = 'opencraft.v2', edits = new Map();
function loadEdits() { try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); for (const [i, b] of a) edits.set(i, b); } catch (e) {} }
let saveT = 0;
function saveSoon() { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(Array.from(edits))); } catch (e) {} }, 700); }
function applyEdits() { edits.forEach((b, i) => { if (i < world.length) world[i] = b; }); }

/* ---------- renderer / scene ---------- */
const SKY = 0x8ec9ff, WATER_FOG = 0x2a5fa8;
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); }
catch (e) { const er = $('err'); er.style.display = 'block'; er.textContent = 'Your browser cannot run 3D graphics (WebGL). Please try another browser.'; $('btnStart').disabled = true; return; }
const scene = new THREE.Scene();
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 40, 110);
const camera = new THREE.PerspectiveCamera(72, 1, 0.1, 220);
camera.rotation.order = 'YXZ';
const QL = [Math.min(window.devicePixelRatio || 1, 1.5), 1, .75, .6].filter((v, i, a) => i === 0 || v < a[i - 1]);
let q = 0;
function resize() { const w = app.clientWidth || innerWidth, h = app.clientHeight || innerHeight; renderer.setPixelRatio(QL[q]); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 250)); try { new ResizeObserver(resize).observe(app); } catch (e) {} resize();

const ambU = { value: new THREE.Vector3(1, 1, 1) }; /* time-of-day tint: 1,1,1 in daylight, dark blue at night */
const mat = new THREE.MeshBasicMaterial({ map: atlas, vertexColors: true, alphaTest: 0.5 });
mat.onBeforeCompile = sh => { /* every vertex also carries 'bl' = light from torches/lamps (0..1, 2 = glows by itself) */
  sh.uniforms.uAmb = ambU;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float bl;\nvarying float vBL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBL = bl;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uAmb;\nvarying float vBL;').replace('#include <color_fragment>', '#include <color_fragment>\n{ vec3 lf = vBL > 1.5 ? vec3(1.0) : (uAmb + vec3(1.0, 0.8, 0.52) * pow(clamp(vBL, 0.0, 1.0), 1.5) * (vec3(1.0) - uAmb)); diffuseColor.rgb *= lf; }');
};
mat.customProgramCacheKey = () => 'oc-voxel-light';
const water = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), new THREE.MeshBasicMaterial({ color: 0x3a78c9, transparent: true, opacity: 0.62, depthWrite: false }));
water.rotation.x = -Math.PI / 2; water.position.set(W / 2, SEA + 0.9, D / 2); scene.add(water);
const clouds = [], cmat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
{ const r = mulberry(5); for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(12 + r() * 16, 2, 8 + r() * 8), cmat); m.position.set(-40 + r() * (W + 80), 48 + r() * 5, -40 + r() * (D + 80)); scene.add(m); clouds.push(m); } }
const hl = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)), new THREE.LineBasicMaterial({ color: 0x000000 }));
hl.visible = false; scene.add(hl);
const crack = new THREE.Mesh(new THREE.BoxGeometry(1.012, 1.012, 1.012), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .3, depthWrite: false }));
crack.visible = false; scene.add(crack);

/* ---------- chunk meshing (hidden faces skipped, cheap vertex shading) ---------- */
const FACES = [
  { n: [1,0,0],  c: [[1,0,1],[1,0,0],[1,1,0],[1,1,1]], k: 1, sh: .82 },
  { n: [-1,0,0], c: [[0,0,0],[0,0,1],[0,1,1],[0,1,0]], k: 1, sh: .82 },
  { n: [0,1,0],  c: [[0,1,1],[1,1,1],[1,1,0],[0,1,0]], k: 0, sh: 1 },
  { n: [0,-1,0], c: [[0,0,0],[1,0,0],[1,0,1],[0,0,1]], k: 2, sh: .5 },
  { n: [0,0,1],  c: [[0,0,1],[1,0,1],[1,1,1],[0,1,1]], k: 1, sh: .68 },
  { n: [0,0,-1], c: [[1,0,0],[0,0,0],[0,1,0],[1,1,0]], k: 1, sh: .68 },
];
FACES.forEach(f => {
  const ax = f.n[0] ? 0 : f.n[1] ? 1 : 2, o = [0, 1, 2].filter(a => a !== ax);
  f.ao = f.c.map(cc => {
    const s1 = cc[o[0]] ? 1 : -1, s2 = cc[o[1]] ? 1 : -1, a = f.n.slice(), b = f.n.slice(), c = f.n.slice();
    a[o[0]] += s1; b[o[1]] += s2; c[o[0]] += s1; c[o[1]] += s2; return [a, b, c];
  });
});
const AOL = [.55, .72, .86, 1], chunks = [], dirty = new Set();
function buildGeometry(cx, cz) {
  const pos = [], col = [], uv = [], idx = [], bl = [], x0 = cx * CS, z0 = cz * CS; let vc = 0; const LV = (a, b, c) => inB(a, b, c) ? blight[I(a, b, c)] : 0;
  for (let y = 0; y < H; y++) for (let z = z0; z < z0 + CS; z++) for (let x = x0; x < x0 + CS; x++) {
    const b = world[I(x, y, z)]; if (!b || b >= DOOR0) continue;
    if (b >= SHAPE0) { /* coloured slab / stair: a few boxes, one flat colour */
      const t = COLOR_TILE0 + ((b - SHAPE0) >> 3), tu = (t % 16) / 16 + 1 / 32, tv = 1 - (Math.floor(t / 16) + .5) / ROWS;
      shapeBoxes(b).forEach((bx, bi) => { for (let fi = 0; fi < 6; fi++) {
        const f = FACES[fi], ax = f.n[0] ? 0 : f.n[1] ? 1 : 2, sg = f.n[ax], pl = sg > 0 ? bx[3 + ax] : bx[ax];
        if (bi === 1 && fi === 3) continue; /* hidden underside of the upper step */
        if ((sg > 0 ? pl >= 1 : pl <= 0) && opaque(get(x + f.n[0], y + f.n[1], z + f.n[2]))) continue;
        for (let c = 0; c < 4; c++) { pos.push(x + (f.c[c][0] ? bx[3] : bx[0]), y + (f.c[c][1] ? bx[4] : bx[1]), z + (f.c[c][2] ? bx[5] : bx[2])); col.push(f.sh, f.sh, f.sh); uv.push(tu, tv); bl.push(Math.max(LV(x, y, z), LV(x + f.n[0], y + f.n[1], z + f.n[2])) / 15); }
        idx.push(vc, vc + 1, vc + 2, vc, vc + 2, vc + 3); vc += 4;
      } });
      continue;
    }
    for (let fi = 0; fi < 6; fi++) {
      const f = FACES[fi], nb = get(x + f.n[0], y + f.n[1], z + f.n[2]);
      if (opaque(nb) || (nb === b && (b === GLASS || b === LEAVES))) continue;
      const t = BT[b][fi], u0 = (t % 16) / 16 + .0005, v0 = 1 - (Math.floor(t / 16) + 1) / ROWS + .0005, s = 1 / 16 - .001, sv = 1 / ROWS - .001;
      const ao = [], lt = [];
      for (let c = 0; c < 4; c++) {
        const [a, bb, cc] = f.ao[c], s1 = opaque(get(x + a[0], y + a[1], z + a[2])) ? 1 : 0, s2 = opaque(get(x + bb[0], y + bb[1], z + bb[2])) ? 1 : 0, cr = opaque(get(x + cc[0], y + cc[1], z + cc[2])) ? 1 : 0;
        ao.push(s1 && s2 ? 0 : 3 - (s1 + s2 + cr));
        let ls = LV(x + f.n[0], y + f.n[1], z + f.n[2]), ln = 1; /* smooth light: average of the open cells around this corner */
        if (!s1) { ls += LV(x + a[0], y + a[1], z + a[2]); ln++; } if (!s2) { ls += LV(x + bb[0], y + bb[1], z + bb[2]); ln++; } if (!cr) { ls += LV(x + cc[0], y + cc[1], z + cc[2]); ln++; }
        lt.push(ls / ln / 15);
      }
      const uvs = [[0,0],[1,0],[1,1],[0,1]];
      for (let c = 0; c < 4; c++) {
        pos.push(x + f.c[c][0], y + f.c[c][1], z + f.c[c][2]);
        const sh = FB[b] ? 1 : f.sh * AOL[ao[c]]; col.push(sh, sh, sh); bl.push(FB[b] ? 2 : lt[c]);
        uv.push(u0 + uvs[c][0] * s, v0 + uvs[c][1] * sv);
      }
      if (ao[0] + ao[2] < ao[1] + ao[3]) idx.push(vc + 1, vc + 2, vc + 3, vc + 1, vc + 3, vc); else idx.push(vc, vc + 1, vc + 2, vc, vc + 2, vc + 3);
      vc += 4;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute('bl', new THREE.BufferAttribute(new Float32Array(bl), 1));
  g.setIndex(new THREE.BufferAttribute(vc > 65000 ? new Uint32Array(idx) : new Uint16Array(idx), 1));
  g.computeBoundingSphere(); return g;
}
function rebuild(cx, cz) {
  const k = cz * NCX + cx; let m = chunks[k];
  if (!m) { m = chunks[k] = new THREE.Mesh(new THREE.BufferGeometry(), mat); scene.add(m); }
  m.geometry.dispose(); m.geometry = buildGeometry(cx, cz);
}
function rebuildAll() { for (let cz = 0; cz < NCZ; cz++) for (let cx = 0; cx < NCX; cx++) rebuild(cx, cz); dirty.clear(); }
function setBlock(x, y, z, b) {
  const old = world[I(x, y, z)]; world[I(x, y, z)] = b; edits.set(I(x, y, z), b); saveSoon();
  { const oe = emitLevel(old), ne = emitLevel(b), k = I(x, y, z); if (oe) EMIT.delete(k); if (ne) EMIT.set(k, ne);
    if ((EMIT.size || oe) && (oe !== ne || opaque(old) !== opaque(b))) { let near = oe || ne; if (!near) for (const e of EMIT.keys()) { if (Math.abs(e % W - x) <= 15 && Math.abs(((e / W) | 0) % D - z) <= 15 && Math.abs(((e / (W * D)) | 0) - y) <= 15) { near = true; break; } } if (near) relight(x, y, z); } }
  if (old >= DOOR0 || b >= DOOR0) { doorSync(x, y, z); if ((old === 0 || old >= DOOR0) && (b === 0 || b >= DOOR0)) return; }
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const cx = Math.floor((x + dx) / CS), cz = Math.floor((z + dz) / CS); if (cx >= 0 && cx < NCX && cz >= 0 && cz < NCZ) dirty.add(cz * NCX + cx); }
}

/* ---------- player ---------- */
const PW = .3, PH = 1.8, EYE = 1.62;
const P = { x: W / 2 + .5, y: 20, z: D / 2 - 3.5, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: -.12, ground: false, fly: false };
const solidAt = (x, y, z) => y < 0 || x < 0 || x >= W || z < 0 || z >= D ? true : y >= H ? false : (world[I(x, y, z)] !== 0 && !(world[I(x, y, z)] >= DOOR0 && ((world[I(x, y, z)] - DOOR0) & 2)));
function hitInfo(px, py, pz) { /* player box vs blocks: {hit, top, bot, left, right, near, far} of the boxes it overlaps */
  const x0 = Math.floor(px - PW), x1 = Math.floor(px + PW), y0 = Math.floor(py), y1 = Math.floor(py + PH - .001), z0 = Math.floor(pz - PW), z1 = Math.floor(pz + PW);
  const ax0 = px - PW, ax1 = px + PW, az0 = pz - PW, az1 = pz + PW, ay1 = py + PH, r = { hit: false, top: -1e9, bot: 1e9, left: 1e9, right: -1e9, near: 1e9, far: -1e9 };
  const add = (a, b, c, d, e, f) => { r.hit = true; if (e > r.top) r.top = e; if (b < r.bot) r.bot = b; if (a < r.left) r.left = a; if (d > r.right) r.right = d; if (c < r.near) r.near = c; if (f > r.far) r.far = f; };
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const v = y < 0 || x < 0 || x >= W || z < 0 || z >= D || y >= H ? -1 : world[I(x, y, z)];
    if (v >= SHAPE0 && v < DOOR0) { for (const b of shapeBoxes(v)) if (ax1 > x + b[0] && ax0 < x + b[3] && ay1 > y + b[1] && py < y + b[4] && az1 > z + b[2] && az0 < z + b[5]) add(x + b[0], y + b[1], z + b[2], x + b[3], y + b[4], z + b[5]); }
    else if (solidAt(x, y, z)) add(x, y, z, x + 1, y + 1, z + 1);
  }
  if (carHitsPlayer(px, py, pz)) add(car.x - CAR_HL, car.y + .05, car.z - CAR_HL, car.x + CAR_HL, car.y + CAR_H, car.z + CAR_HL);
  return r;
}
const collides = (px, py, pz) => hitInfo(px, py, pz).hit;
let carMesh = null; const car = { on: false, x: 0, y: 0, z: 0, h: 0, v: 0, p: 0, stuck: 0 };
const CAR_HW = 1.4, CAR_HL = 2.3, CAR_H = 2.05; /* car box: half width, half length, height */
function carLocal(px, pz) { const dx = px - car.x, dz = pz - car.z, c = Math.cos(car.h), s = Math.sin(car.h); return [dx * c - dz * s, dx * s + dz * c]; }
function carHitsPlayer(px, py, pz) { if (!carMesh || car.on) return false; const [a, b] = carLocal(px, pz); return Math.abs(a) < CAR_HW + PW && Math.abs(b) < CAR_HL + PW && py < car.y + CAR_H && py + PH > car.y + .05; }
function cellHitsCarBox(cx, cz, x, z, h, e) { /* does grid cell (cx,cz) overlap the car's footprint rectangle at (x,z) heading h? exact test */
  const c = Math.cos(h), s = Math.sin(h), dx = cx + .5 - x, dz = cz + .5 - z, sup = .5 * (Math.abs(c) + Math.abs(s));
  return Math.abs(dx * c - dz * s) < CAR_HW + sup - e && Math.abs(dx * s + dz * c) < CAR_HL + sup - e && Math.abs(dx) < Math.abs(CAR_HW * c) + Math.abs(CAR_HL * s) + .5 - e && Math.abs(dz) < Math.abs(CAR_HW * s) + Math.abs(CAR_HL * c) + .5 - e;
}
function carBlocksCell(x, y, z) { return !!carMesh && y < car.y + CAR_H + .6 && y + 1 > car.y - .6 && cellHitsCarBox(x, z, car.x, car.z, car.h, -.02); }
function placeCar() {
  if (!window.makeCar) return; if (!carMesh) { carMesh = window.makeCar(THREE, 4.5); carMesh.rotation.order = 'YXZ'; scene.add(carMesh); }
  car.on = false; car.v = 0; car.h = 0; carMesh.rotation.set(0, 0, 0); syncDriveUI();
  const x = VX + 19, z = VZ; let y = H - 1; while (y > 0 && (!world[I(x, y, z)] || (edits.has(I(x, y, z)) && edits.get(I(x, y, z))))) y--; /* start from natural ground, ignoring blocks the player built here */ carMesh.position.set(x + .5, y + 1, z + .5); car.x = x + .5; car.y = y + 1; car.z = z + .5; car.p = 0;
  if (!carFree(car.x, car.z, car.h, car.y)) unstickCar();
}
function spawn() {
  let y = H - 1; while (y > 0 && !world[I(VX, y, VZ - 4)]) y--;
  Object.assign(P, { x: VX + .5, y: y + 1.01, z: VZ - 3.5, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: -.12, fly: false });
  syncFly();
}

/* ---------- input ---------- */
const keys = {}, joyV = { f: 0, s: 0 };
let jumpHeld = false, downHeld = false, sel = 0, playing = false;
const LP = 250, BREAK_MS = 450;
function syncFly() { $('btnFly').classList.toggle('on', P.fly); $('btnDown').hidden = !P.fly; }
addEventListener('keydown', e => {
  if (!playing) return; keys[e.code] = true;
  if (e.code === 'Space') e.preventDefault();
  if (e.code === 'KeyR') toggleDrive();
  if (e.code === 'KeyT' && car.on) unstickCar();
  if (e.code === 'KeyF' && !car.on) { P.fly = !P.fly; P.vy = 0; syncFly(); }
  if (e.code === 'KeyE') openBag();
  if (e.code === 'Digit9') openBag(); else if (/^Digit[1-8]$/.test(e.code)) selectSlot(+e.code.slice(5) - 1);
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
addEventListener('wheel', e => { if (playing) selectSlot((sel + (e.deltaY > 0 ? 1 : 8)) % 9); }, { passive: true });
document.addEventListener('mousemove', e => { if (playing && document.pointerLockElement === canvas) { P.yaw -= e.movementX * .0022; P.pitch = Math.max(-1.55, Math.min(1.55, P.pitch - e.movementY * .0022)); } });
let hold = null;
canvas.addEventListener('mousedown', e => {
  if (!playing || isTouch) return;
  if (document.pointerLockElement !== canvas) { try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (x) {} return; }
  const k = e.button === 2 ? 'place' : 'break'; act(k); hold = { k, next: performance.now() + 320 };
});
addEventListener('mouseup', () => { hold = null; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('pointerlockchange', () => { if (!isTouch && playing && document.pointerLockElement !== canvas) pause(); });

/* touch: left half = joystick, right half = look / tap to act */
const zone = $('zone'), joyBase = $('joyBase'), joyKnob = $('joyKnob'); let joy = null, look = null, rotOn = false;
const jc = { x: 84, y: 300 };
function pt(e) { const r = app.getBoundingClientRect(); return rotOn ? { x: e.clientY - r.top, y: r.right - e.clientX } : { x: e.clientX - r.left, y: e.clientY - r.top }; }
function pointerJoy(p) { const R = 48; let dx = p.x - jc.x, dy = p.y - jc.y; const l = Math.hypot(dx, dy); if (l > R) { dx *= R / l; dy *= R / l; } joyKnob.style.transform = `translate(${dx}px,${dy}px)`; joyV.s = dx / R; joyV.f = -dy / R; }
function placeJoy() { jc.x = 84; jc.y = app.clientHeight - 84; joyBase.style.left = jc.x + 'px'; joyBase.style.top = jc.y + 'px'; joyBase.style.display = isTouch ? 'block' : 'none'; }
zone.addEventListener('pointerdown', e => {
  if (!playing || car.on) return; try { zone.setPointerCapture(e.pointerId); } catch (x) {}
  const p = pt(e);
  if (!joy && Math.hypot(p.x - jc.x, p.y - jc.y) < 82) { joy = { id: e.pointerId }; joyKnob.style.transform = ''; pointerJoy(p); }
  else if (!look) look = { id: e.pointerId, x: p.x, y: p.y, sx: p.x, sy: p.y, t: performance.now(), moved: false, broke: false, key: null, bs: 0 };
});
zone.addEventListener('pointermove', e => {
  if (joy && e.pointerId === joy.id) {
    pointerJoy(pt(e));
  } else if (look && e.pointerId === look.id) {
    const p = pt(e);
    if (look.mode === 'break') { if (Math.hypot(p.x - look.ax, p.y - look.ay) > 5) { eraseSweep(look, p.x, p.y); look.x = p.x; look.y = p.y; look.ax = p.x; look.ay = p.y; look.moved_t = performance.now(); } }
    else if (!look.moved && !car.on && Math.hypot(p.x - look.sx, p.y - look.sy) > 10 && performance.now() - look.t >= LP) { /* held first, then dragged: erase mode */
      const t0 = performance.now(); look.mode = 'break'; look.moved = true; look.lock = null; look.q = []; look.qset = new Set(); look.last = t0; look.moved_t = t0; look.ax = p.x; look.ay = p.y; crack.visible = false; look.key = null; try { navigator.vibrate && navigator.vibrate(18); } catch (err) {}
      eraseQueue(look, look.sx, look.sy); look.x = look.sx; look.y = look.sy; eraseSweep(look, p.x, p.y); look.x = p.x; look.y = p.y;
    } else {
      P.yaw -= (p.x - look.x) * .0055; P.pitch = Math.max(-1.55, Math.min(1.55, P.pitch - (p.y - look.y) * .0055));
      look.x = p.x; look.y = p.y; if (Math.hypot(p.x - look.sx, p.y - look.sy) > 10) look.moved = true;
    }
  }
});
const endPtr = e => {
  if (joy && e.pointerId === joy.id) { joy = null; joyV.f = joyV.s = 0; joyKnob.style.transform = ''; }
  else if (look && e.pointerId === look.id) { const lk = look; crack.visible = false; look = null; if (lk.mode === 'break') for (const qh of lk.q) if (world[I(qh.x, qh.y, qh.z)]) act('break', qh); /* blocks the finger already passed over still go when it lifts */ if (!lk.moved && !lk.broke && e.type === 'pointerup' && performance.now() - lk.t < LP) { try { const th = targetAt(lk.x, lk.y); if (th) act('place', th); } catch (err) { console.error(err); } } }
};
zone.addEventListener('pointerup', endPtr); zone.addEventListener('pointercancel', endPtr);
const holdBtn = (id, on, off) => { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); on(); }); ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => b.addEventListener(t, off)); };
holdBtn('btnJump', () => jumpHeld = true, () => jumpHeld = false);
holdBtn('btnDown', () => downHeld = true, () => downHeld = false);
let gasH = false, brkH = false, lftH = false, rgtH = false;
holdBtn('btnGas', () => gasH = true, () => gasH = false); holdBtn('btnBrake', () => brkH = true, () => brkH = false);
holdBtn('btnLeft', () => lftH = true, () => lftH = false); holdBtn('btnRight', () => rgtH = true, () => rgtH = false);
function syncDriveUI() { app.classList.toggle('driving', car.on); ['btnGas', 'btnBrake', 'btnLeft', 'btnRight', 'btnUnstick'].forEach(id => { $(id).hidden = !car.on; }); }
$('bagClose').addEventListener('click', closeBag);
$('btnFs').addEventListener('click', () => { try { const d = document.documentElement, r = (d.requestFullscreen || d.webkitRequestFullscreen).call(d); if (r && r.catch) r.catch(() => {}); } catch (e) {} });
$('btnFly').addEventListener('click', () => { if (car.on) return; P.fly = !P.fly; P.vy = 0; syncFly(); });
$('btnMenu').addEventListener('click', pause);

/* hotbar + bag */
const hotbar = $('hotbar'), slots = [], nameEl = $('blockname'), bag = $('bag'), bagGrid = $('bagGrid'); let nameT = 0, atlasURL = '', bagOpen = false;
function icon(el, b) {
  if (b >= DOORI && b < DOOR0) { el.style.backgroundImage = `url(${doorIcons[b] || ''})`; el.style.backgroundSize = 'auto 100%'; el.style.backgroundPosition = 'center'; el.style.backgroundRepeat = 'no-repeat'; return; }
  el.style.backgroundRepeat = ''; const t = BT[b][4]; el.style.backgroundImage = `url(${atlasURL})`; el.style.backgroundSize = `1600% ${ROWS * 100}%`; el.style.backgroundPosition = `${(t % 16) / 15 * 100}% ${Math.floor(t / 16) / (ROWS - 1) * 100}%`; }
function saveHot() { try { localStorage.setItem(KEY + '.hot', JSON.stringify(hot)); } catch (e) {} }
function buildHotbar() {
  try { const h = JSON.parse(localStorage.getItem(KEY + '.hot') || 'null'); if (Array.isArray(h) && h.length === 9 && h.every(b => NAMEOF[b])) hot = h; } catch (e) {}
  hot.slice(0, 8).forEach((b, i) => {
    const s = document.createElement('div'); s.className = 'slot'; s.setAttribute('role', 'button'); const ic = document.createElement('div'); ic.className = 'ico'; icon(ic, b);
    s.appendChild(ic); s.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); selectSlot(i); }); hotbar.appendChild(s); slots.push(s);
  });
  const more = document.createElement('div'); more.className = 'slot more'; more.setAttribute('role', 'button'); more.setAttribute('aria-label', 'All blocks'); more.textContent = '\u2022\u2022\u2022';
  more.addEventListener('pointerdown', e => { e.stopPropagation(); }); more.addEventListener('click', e => { e.stopPropagation(); openBag(); }); hotbar.appendChild(more);
}
const bagItems = [], catBtns = {};
function showCat(c) { bagItems.forEach(d => { d.hidden = d.dataset.cat !== c; }); Object.keys(catBtns).forEach(k => catBtns[k].classList.toggle('on', k === c)); bagGrid.scrollTop = 0; }
function buildBag() {
  const nB = 11 + (window.EXTRA_BLOCKS || []).length;
  const dcat = {}; DEFS.forEach((d, i) => { if (!d.hidden) (dcat[d.cat || 'Doors'] = dcat[d.cat || 'Doors'] || []).push(DOORI + i); });
  [['Basic', PLACEABLE.filter(b => b < nB).concat(BASIC_EXTRA)], ['Blocks', PLACEABLE.filter(b => b >= nB)], ['Colors', COLOR_CUBES], ['Slabs', P4.colors.map((c, i) => SHAPEI + i * 2)], ['Stairs', P4.colors.map((c, i) => SHAPEI + i * 2 + 1)], ...Object.entries(dcat)].forEach(([name, ids]) => {
    if (!ids.length) return;
    const cb = document.createElement('button'); cb.className = 'cat'; cb.textContent = name; cb.addEventListener('click', () => showCat(name)); $('bagCats').appendChild(cb); catBtns[name] = cb;
    ids.forEach(b => {
      const d = document.createElement('button'); d.className = 'bagitem'; d.dataset.cat = name; d.setAttribute('aria-label', NAMEOF[b]);
      const ic = document.createElement('div'); ic.className = 'ico'; icon(ic, b); d.append(ic); d.title = NAMEOF[b];
      d.addEventListener('click', () => { hot[sel] = b; icon(slots[sel].firstChild, b); saveHot(); selectSlot(sel); closeBag(); }); bagItems.push(d); bagGrid.appendChild(d);
    });
  });
  showCat('Basic');
}
function layoutBag() {
  const w = app.clientWidth, h = app.clientHeight, portrait = h > w;
  bag.classList.toggle('rot', portrait); bag.style.width = portrait ? h + 'px' : ''; bag.style.height = portrait ? w + 'px' : '';
}
addEventListener('resize', () => { if (bagOpen) layoutBag(); });
bag.addEventListener('click', e => { if (e.target === bag) closeBag(); });
function openBag() { if (bagOpen) return; bagOpen = true; layoutBag(); playing = false; hold = null; jumpHeld = downHeld = false; joy = look = null; joyV.f = joyV.s = 0; joyBase.style.display = 'none'; crack.visible = false; bag.hidden = false; try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) {} }
function closeBag() { placeJoy(); bagOpen = false; bag.hidden = true; resume(); }
function selectSlot(i) { sel = i; slots.forEach((s, k) => s.classList.toggle('sel', k === i)); nameEl.textContent = NAMEOF[hot[i]]; nameEl.classList.add('on'); clearTimeout(nameT); nameT = setTimeout(() => nameEl.classList.remove('on'), 1400); }

/* ---------- ray picking + block actions ---------- */
function raycast(ox, oy, oz, dx, dy, dz, max) {
  let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
  const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, tdx = dx ? Math.abs(1 / dx) : Infinity, tdy = dy ? Math.abs(1 / dy) : Infinity, tdz = dz ? Math.abs(1 / dz) : Infinity;
  let tx = dx ? (dx > 0 ? x + 1 - ox : ox - x) * tdx : Infinity, ty = dy ? (dy > 0 ? y + 1 - oy : oy - y) * tdy : Infinity, tz = dz ? (dz > 0 ? z + 1 - oz : oz - z) * tdz : Infinity, t = 0, n = [0, 0, 0];
  while (t <= max) {
    if (inB(x, y, z) && world[I(x, y, z)]) return n[0] || n[1] || n[2] ? { x, y, z, n } : null;
    if (tx < ty && tx < tz) { x += sx; t = tx; tx += tdx; n = [-sx, 0, 0]; } else if (ty < tz) { y += sy; t = ty; ty += tdy; n = [0, -sy, 0]; } else { z += sz; t = tz; tz += tdz; n = [0, 0, -sz]; }
  }
  return null;
}
function target() {
  const cp = Math.cos(P.pitch); return raycast(P.x, P.y + EYE, P.z, -Math.sin(P.yaw) * cp, Math.sin(P.pitch), -Math.cos(P.yaw) * cp, 6);
}
const _v = new THREE.Vector3();
function targetAt(px, py) {
  camera.updateMatrixWorld();
  _v.set((px / app.clientWidth) * 2 - 1, -((py / app.clientHeight) * 2 - 1), .5).unproject(camera).sub(camera.position).normalize();
  return raycast(camera.position.x, camera.position.y, camera.position.z, _v.x, _v.y, _v.z, 6);
}
/* ---------- doors (stored as two voxels: id = DOOR0 + type*16 + dir*4 + open*2 + top) ---------- */
const doorMeshes = new Map();
const isBorderFam = t => { const d = dk(t); return d.border !== undefined || d.post === true; }; /* garden borders and their posts connect to each other */
function borderConn(x, y, z) { return [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => { const v = inB(x + dx, y, z + dz) ? world[I(x + dx, y, z + dz)] : 0; return v >= DOOR0 && isBorderFam((v - DOOR0) >> 4); }); }
const _pm = new THREE.Matrix4(), printInst = {};
function printAdd(type, k, x, y, z) { /* printed blocks are drawn as one instanced mesh per print, so hundreds of them stay cheap */
  let p = printInst[type]; if (!p) p = printInst[type] = { mesh: null, keys: [], idx: new Map(), cap: 0, part: DoorKit.part(type) };
  if (p.keys.length >= p.cap) { const cap = Math.max(64, p.cap * 2), m = new THREE.InstancedMesh(p.part.g, p.part.mat, cap); m.frustumCulled = false;
    if (p.mesh) { for (let i = 0; i < p.keys.length; i++) { p.mesh.getMatrixAt(i, _pm); m.setMatrixAt(i, _pm); } scene.remove(p.mesh); p.mesh.dispose(); } p.mesh = m; p.cap = cap; scene.add(m); }
  const i = p.keys.length; _pm.makeTranslation(x + .5, y, z + .5); p.mesh.setMatrixAt(i, _pm); p.keys.push(k); p.idx.set(k, i); p.mesh.count = p.keys.length; p.mesh.instanceMatrix.needsUpdate = true;
}
function printDel(k, type) {
  const p = printInst[type]; if (!p || !p.idx.has(k)) return; const i = p.idx.get(k), last = p.keys.length - 1;
  if (i !== last) { p.mesh.getMatrixAt(last, _pm); p.mesh.setMatrixAt(i, _pm); const lk = p.keys[last]; p.keys[i] = lk; p.idx.set(lk, i); }
  p.keys.pop(); p.idx.delete(k); p.mesh.count = p.keys.length; p.mesh.instanceMatrix.needsUpdate = true;
}
function dropDoor(k, d) { if (d.print) printDel(k, d.type); else scene.remove(d.root); doorMeshes.delete(k); }
function doorSync(x, y, z, quiet) {
  const k = I(x, y, z), b = world[k], have = doorMeshes.get(k);
  if (b >= DOOR0 && !((b - DOOR0) & 1)) {
    const v = b - DOOR0, type = v >> 4, dir = (v >> 2) & 3, open = (v >> 1) & 1, d = dk(type), c = d.border !== undefined ? borderConn(x, y, z) : null, sig = c ? c.join() : '';
    if (have && have.type === type && have.dir === dir && have.sig === sig) { have.open = open; return; }
    if (have) dropDoor(k, have);
    if (d.kind === 'print') { printAdd(type, k, x, y, z); doorMeshes.set(k, { print: true, leaves: [], type, dir, open, sig }); return; }
    let m, rot = dir * Math.PI / 2;
    if (c && (c[0] || c[1]) && (c[2] || c[3])) m = DoorKit.makeCorner(THREE, type, c); /* a turn: two half panels + post */
    else { m = DoorKit.make(THREE, type); if (c && (c[0] || c[1])) rot = 0; else if (c && (c[2] || c[3])) rot = Math.PI / 2; } /* straight run follows its neighbours */
    let px = x + .5, py = y, pz = z + .5;
    if (d.mount === 'wall') { px -= .5 * Math.sin(rot); pz -= .5 * Math.cos(rot); py += .15; } else if (d.mount === 'ceiling') py += 1; /* torch on a wall / lamp hanging from the ceiling */
    m.root.position.set(px, py, pz); m.root.rotation.y = rot; m.leaves.forEach(l => { l.g.rotation.y = open ? l.ang : 0; }); scene.add(m.root);
    const gl = d.glow ? DoorKit.glow(THREE, type) : null; if (gl) m.root.add(gl);
    doorMeshes.set(k, { root: m.root, leaves: m.leaves, type, dir, open, sig, glow: gl, ph: Math.random() * 6.28 });
    if (!quiet && isBorderFam(type)) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nv = inB(x + dx, y, z + dz) ? world[I(x + dx, y, z + dz)] : 0; if (nv >= DOOR0 && !((nv - DOOR0) & 1)) doorSync(x + dx, y, z + dz, true); }
  } else if (have && b < DOOR0) {
    dropDoor(k, have);
    if (!quiet && isBorderFam(have.type)) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nv = inB(x + dx, y, z + dz) ? world[I(x + dx, y, z + dz)] : 0; if (nv >= DOOR0 && !((nv - DOOR0) & 1)) doorSync(x + dx, y, z + dz, true); }
  }
}
function syncAllDoors() {
  doorMeshes.forEach(d => { if (!d.print) scene.remove(d.root); }); doorMeshes.clear(); Object.keys(printInst).forEach(t => { if (printInst[t].mesh) scene.remove(printInst[t].mesh); delete printInst[t]; }); if (!window.DoorKit) return;
  for (let k = 0; k < world.length; k++) { const b = world[k]; if (b >= DOOR0 && !((b - DOOR0) & 1)) { const x = k % W, z = Math.floor(k / W) % D, y = Math.floor(k / (W * D)); doorSync(x, y, z, true); } }
}
function doorAnim(dt) { const now = performance.now() / 1000; doorMeshes.forEach(d => { d.leaves.forEach(l => { const t = d.open ? l.ang : 0, c = l.g.rotation.y; if (c !== t) l.g.rotation.y = Math.abs(t - c) < .01 ? t : c + (t - c) * Math.min(1, 14 * dt); }); if (d.glow) { const g = dk(d.type).glow, t = now * 1 + d.ph, f = g.f ? 1 + .08 * Math.sin(t * 11) + .05 * Math.sin(t * 23.7 + 1.3) : 1; d.glow.scale.setScalar(g.r * 2 * f); } }); }
const dk = t => DEFS[t] || {};
const fenceAt = (x, y, z) => inB(x, y, z) && world[I(x, y, z)] >= DOOR0 && ['fence', 'gate'].includes(dk((world[I(x, y, z)] - DOOR0) >> 4).kind);
function doorBase(x, y, z) { return ((world[I(x, y, z)] - DOOR0) & 1) ? y - 1 : y; }
const latVec = dir => [[1, 0], [0, -1], [-1, 0], [0, 1]][dir]; /* local +x of an object, in world x/z, for each direction */
function partnerCell(x, yb, z) { /* the other half of a double gate, if this is one */
  const v = world[I(x, yb, z)] - DOOR0, d = dk(v >> 4); if (d.partner === undefined) return null;
  const L = latVec((v >> 2) & 3), px = x + L[0] * d.pside, pz = z + L[1] * d.pside; if (!inB(px, yb, pz)) return null;
  const pv = world[I(px, yb, pz)] - DOOR0; return pv >= 0 && (pv >> 4) === d.partner && ((pv >> 2) & 3) === ((v >> 2) & 3) ? [px, pz] : null;
}
function toggleDoor(x, y, z) {
  const yb = doorBase(x, y, z), open = (((world[I(x, yb, z)] - DOOR0) >> 1) & 1) ^ 1, pc = partnerCell(x, yb, z);
  const flip = (cx, cz) => { const vb = world[I(cx, yb, cz)], nb = open ? (vb | 2) : (vb & ~2); setBlock(cx, yb, cz, nb); if (dk((nb - DOOR0) >> 4).kind === 'door') setBlock(cx, yb + 1, cz, nb + 1); };
  flip(x, z); if (pc) flip(pc[0], pc[1]);
}
function removeDoor(x, y, z) {
  const yb = doorBase(x, y, z), pc = partnerCell(x, yb, z);
  const rm = (cx, cz) => { const two = dk((world[I(cx, yb, cz)] - DOOR0) >> 4).kind === 'door'; setBlock(cx, yb, cz, 0); if (two) setBlock(cx, yb + 1, cz, 0); };
  rm(x, z); if (pc) rm(pc[0], pc[1]);
}
function placeShape(x, y, z, item) { /* coloured slab / stair */
  if (!inB(x, y, z) || y < 1 || world[I(x, y, z)] || carBlocksCell(x, y, z)) return;
  const c = (item - SHAPEI) >> 1, kind = (item - SHAPEI) & 1, fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
  const dir = Math.abs(fx) > Math.abs(fz) ? (fx > 0 ? 1 : 3) : (fz > 0 ? 0 : 2), id = SHAPE0 + c * 8 + kind * 4 + (kind ? dir : 0);
  world[I(x, y, z)] = id; const hit = collides(P.x, P.y, P.z); world[I(x, y, z)] = 0; if (hit) return;
  setBlock(x, y, z, id);
}
function placeDoor(x, y, z, type, face) {
  const d = dk(type), two = d.kind === 'door', n = two ? 2 : 1, light = d.kind === 'light', fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
  let dir = Math.abs(fx) > Math.abs(fz) ? (fx > 0 ? 1 : 3) : (fz > 0 ? 0 : 2);
  if (d.kind === 'fence' || d.kind === 'gate') dir = (fenceAt(x + 1, y, z) || fenceAt(x - 1, y, z)) ? 0 : (fenceAt(x, y, z + 1) || fenceAt(x, y, z - 1)) ? 1 : (dir & 1) ? 0 : 1; /* join the fence line */
  else if (d.front) dir = ((Math.round(P.yaw / (Math.PI / 2)) % 4) + 4) % 4; /* decorated front towards you */
  if (light) {
    if (d.mount === 'wall') { if (!face || face[1] !== 0) return; dir = face[0] > 0 ? 1 : face[0] < 0 ? 3 : face[2] > 0 ? 0 : 2; const wx = x - face[0], wz = z - face[2], wv = inB(wx, y, wz) ? world[I(wx, y, wz)] : 0; if (!wv || wv >= DOOR0) return; } /* a wall torch needs a wall */
    else if (d.mount === 'floor') { const bv = y >= 1 ? world[I(x, y - 1, z)] : 0; if (!bv || bv >= DOOR0) return; dir = 0; } /* a torch / candle / lantern stands on a block */
    else dir = 0;
  }
  const cells = [[x, z, type]]; if (d.partner !== undefined) { const L = latVec(dir); cells.push([x + L[0] * d.pside, z + L[1] * d.pside, d.partner]); }
  for (const [cx, cz] of cells) for (let k = 0; k < n; k++) {
    if (!inB(cx, y + k, cz) || y < 1 || world[I(cx, y + k, cz)] || carBlocksCell(cx, y + k, cz)) return;
    if (!light && cx + 1 > P.x - PW && cx < P.x + PW && cz + 1 > P.z - PW && cz < P.z + PW && y + k + 1 > P.y && y + k < P.y + PH) return;
  }
  for (const [cx, cz, t] of cells) { const b = DOOR0 + t * 16 + dir * 4 + (light ? 2 : 0); /* lamps are not solid (open bit) */ setBlock(cx, y, cz, b); if (two) setBlock(cx, y + 1, cz, b + 1); }
}
/* press and hold, then drag: blocks under the finger break one after another at a calm pace; keep holding and it keeps digging */
const ERASE_STEP = 130, ERASE_IDLE = 190; /* ms per block while dragging / while the finger rests */
function eraseQueue(lk, x, y) { /* remember the blocks the finger passes over (one wall layer at a time) */
  const h = targetAt(x, y); if (!h) return;
  const obj = world[I(h.x, h.y, h.z)] >= DOOR0, ax = h.n[0] ? 0 : h.n[1] ? 1 : 2, layer = ax === 0 ? h.x : ax === 1 ? h.y : h.z;
  if (!obj) { if (lk.lock && (lk.lock.ax !== ax || lk.lock.layer !== layer)) return; if (!lk.lock) lk.lock = { ax, layer }; }
  const key = I(h.x, h.y, h.z); if (lk.qset.has(key) || lk.q.length >= 60) return; lk.q.push(h); lk.qset.add(key);
}
function eraseSweep(lk, px, py) {
  const dx = px - lk.x, dy = py - lk.y, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 10));
  for (let i = 1; i <= n; i++) eraseQueue(lk, lk.x + dx * i / n, lk.y + dy * i / n);
}
function eraseTick(lk, now) {
  const idle = now - lk.moved_t > 140, step = lk.q.length ? Math.max(60, ERASE_STEP - 10 * lk.q.length) : ERASE_IDLE;
  let nxt = lk.q[0] || null; if (!nxt && idle) { nxt = targetAt(lk.x, lk.y); if (nxt && nxt.y <= 0) nxt = null; }
  if (nxt) { crack.visible = true; crack.position.set(nxt.x + .5, nxt.y + .5, nxt.z + .5); crack.material.opacity = .45; } else crack.visible = false;
  if (!nxt || now - lk.last < step) return;
  if (lk.q.length) { lk.q.shift(); lk.qset.delete(I(nxt.x, nxt.y, nxt.z)); if (!world[I(nxt.x, nxt.y, nxt.z)]) return; } else lk.lock = null; /* resting finger: dig on, a new layer is fine */
  act('break', nxt); lk.last = now; try { navigator.vibrate && navigator.vibrate(8); } catch (e) {}
}
function act(kind, h) {
  if (car.on) return;
  h = h || target(); if (!h) return;
  const hv = world[I(h.x, h.y, h.z)];
  if (hv >= DOOR0) { if (kind === 'break') { removeDoor(h.x, h.y, h.z); return; } const kd = dk((hv - DOOR0) >> 4).kind; if (kd === 'light') return; if (kd !== 'fence' && kd !== 'window' && kd !== 'print') { toggleDoor(h.x, h.y, h.z); return; } }
  if (kind === 'break') { if (h.y > 0) setBlock(h.x, h.y, h.z, 0); return; }
  const x = h.x + h.n[0], y = h.y + h.n[1], z = h.z + h.n[2];
  if (hot[sel] >= SHAPEI && hot[sel] < SHAPEI + 100) { placeShape(x, y, z, hot[sel]); return; }
  if (hot[sel] >= DOORI && hot[sel] < DOORI + 100) { placeDoor(x, y, z, hot[sel] - DOORI, h.n); return; }
  if (!inB(x, y, z) || y < 1 || world[I(x, y, z)] || carBlocksCell(x, y, z)) return;
  if (x + 1 > P.x - PW && x < P.x + PW && z + 1 > P.z - PW && z < P.z + PW && y + 1 > P.y && y < P.y + PH) return;
  setBlock(x, y, z, hot[sel]);
}


/* ---------- driving ---------- */
const drvBtn = $('btnDrive');
function colTop(x, z, fromY) {
  if (x < 0 || z < 0 || x >= W || z >= D) return 99;
  const xi = Math.floor(x), zi = Math.floor(z); let y = Math.min(H - 1, Math.floor(fromY));
  while (y >= 0) { const b = world[I(xi, y, zi)]; if (b && b !== LEAVES && !(b >= DOOR0 && ((b - DOOR0) & 2))) break; y--; } /* leaves are not ground */
  if (y >= 0 && isShape(world[I(xi, y, zi)])) return y + ((((world[I(xi, y, zi)] - SHAPE0) >> 2) & 1) ? 1 : .5);
  return y + 1;
}
const carPts = []; for (const a of [-1.4, -.7, 0, .7, 1.4]) for (const b of [-2.3, -1.5, -.75, 0, .75, 1.5, 2.3]) carPts.push([a, b]);
function carPt(x, z, h, a, b) { return [x + a * Math.cos(h) + b * Math.sin(h), z - a * Math.sin(h) + b * Math.cos(h)]; }
/* how much the car must be lifted to stand on the highest block under its footprint (null = blocked: too high or water) */
function carNeed(x, z, h, y) {
  const c = Math.cos(h), s = Math.sin(h), hx = Math.abs(CAR_HW * c) + Math.abs(CAR_HL * s) + .5, hz = Math.abs(CAR_HW * s) + Math.abs(CAR_HL * c) + .5; let need = -99;
  for (let cz = Math.floor(z - hz); cz <= Math.floor(z + hz); cz++) for (let cx = Math.floor(x - hx); cx <= Math.floor(x + hx); cx++) {
    if (!cellHitsCarBox(cx, cz, x, z, h, .03)) continue;
    const top = colTop(cx + .5, cz + .5, y + 2.5); if (top < SEA + 1.2 || top - y > 1.1) return null; if (top - y > need) need = top - y;
  }
  return need;
}
function carFree(x, z, h, y) { const n = carNeed(x, z, h, y); return n !== null && n <= .3; }
function driveStep(dt) {
  const f = Math.max(-1, Math.min(1, (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) + joyV.f + (gasH ? 1 : 0) - (brkH ? 1 : 0))), s = Math.max(-1, Math.min(1, (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + joyV.s + (rgtH ? 1 : 0) - (lftH ? 1 : 0)));
  if (f > .05) car.v += f * (car.v < 0 ? 26 : 11) * dt; else if (f < -.05) car.v += f * (car.v > 0 ? 24 : 9) * dt; else car.v -= Math.sign(car.v) * Math.min(Math.abs(car.v), 5 * dt);
  if (jumpHeld || keys.Space) car.v -= Math.sign(car.v) * Math.min(Math.abs(car.v), 30 * dt);
  car.v = Math.max(-5, Math.min(16, car.v));
  const steps = Math.max(1, Math.min(10, Math.ceil(Math.abs(car.v) * dt / .25))), sd = dt / steps;
  /* move to (nx,nz): 1 = moved, 2 = lifted itself up a step first (moves on the next sub-step), 0 = blocked */
  const tryMove = (nx, nz) => { const nd = carNeed(nx, nz, car.h, car.y); if (nd === null) return 0; if (nd <= .3) { car.x = nx; car.z = nz; return 1; } car.y += Math.min(nd, 8 * sd); return 2; };
  for (let n = 0; n < steps; n++) {
    const nh = car.h - s * Math.min(1, Math.abs(car.v) / 5) * 1.8 * (car.v >= 0 ? 1 : -1) * sd;
    if (carFree(car.x, car.z, nh, car.y)) car.h = nh; /* turning never pushes into a wall */
    const dx = -Math.sin(car.h) * car.v * sd, dz = -Math.cos(car.h) * car.v * sd;
    let r = tryMove(car.x + dx, car.z + dz);
    if (!r) { r = tryMove(car.x + dx, car.z); if (r === 1) car.v *= .7; }
    if (!r) { r = tryMove(car.x, car.z + dz); if (r === 1) car.v *= .7; }
    if (!r) { car.v = 0; break; }
  }
  const need = carNeed(car.x, car.z, car.h, car.y); /* stand on the highest block under the whole car, so it never sinks into one */
  if (need !== null) car.y += need * (need > 0 ? Math.min(1, 24 * dt) : Math.min(1, 10 * dt));
  const [fx, fz] = carPt(car.x, car.z, car.h, 0, -1.9), [rx, rz] = carPt(car.x, car.z, car.h, 0, 1.9);
  const ft = colTop(fx, fz, car.y + 2.5), rt = colTop(rx, rz, car.y + 2.5);
  car.p += (Math.atan2(Math.max(-1, Math.min(1, ft - rt)) * .4, 3.8) - car.p) * Math.min(1, 10 * dt);
  carMesh.position.set(car.x, car.y + Math.abs(Math.sin(car.p)) * 2.1, car.z); carMesh.rotation.set(car.p, car.h, 0); /* tilt about the middle, lowest end stays on the ground */
  if (carFree(car.x, car.z, car.h, car.y)) car.stuck = 0; else if ((car.stuck += dt) > .6) unstickCar();
  P.x = car.x; P.y = car.y; P.z = car.z; P.vx = P.vy = P.vz = 0;
}
function unstickCar() {
  const spots = [[car.x, car.z, 0]];
  for (let r = 2; r <= 12; r += 2) for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; spots.push([car.x + Math.cos(a) * r, car.z + Math.sin(a) * r, r]); }
  spots.push([VX + 19.5, VZ + .5, 20]);
  const free = []; for (const [x, z, r] of spots) { const y = colTop(x, z, car.y + 6); if (carFree(x, z, car.h, y)) free.push([x, z, y, r]); }
  if (free.length) { /* prefer low, real ground over the top of a pile of blocks, then the nearest spot */
    const low = Math.min(...free.map(f => f[2])); free.sort((a, b) => (a[3] + 6 * (a[2] - low)) - (b[3] + 6 * (b[2] - low)));
    Object.assign(car, { x: free[0][0], z: free[0][1], y: free[0][2], v: 0, p: 0, stuck: 0 });
  }
  carMesh.position.set(car.x, car.y, car.z); carMesh.rotation.set(0, car.h, 0);
}
function chaseCam() {
  const d = 7 + Math.abs(car.v) * .12; let cx = car.x + Math.sin(car.h) * d, cz = car.z + Math.cos(car.h) * d;
  const cy = Math.max(car.y + 4.2, colTop(cx, cz, car.y + 12) + 1.3);
  camera.position.set(cx, cy, cz); camera.rotation.set(-.3, car.h, 0);
}
function toggleDrive() {
  if (!carMesh || !playing) return;
  if (!car.on) {
    if (Math.hypot(P.x - car.x, P.z - car.z) > 5) return;
    if (!carFree(car.x, car.z, car.h, car.y)) unstickCar();
    car.on = true; car.v = 0; P.fly = false; syncFly(); hold = null; syncDriveUI();
  } else {
    car.on = false; car.v = 0; gasH = brkH = lftH = rgtH = false; syncDriveUI();
    for (const sd of [2.8, -2.8, 3.8, -3.8]) {
      const [px, pz] = carPt(car.x, car.z, car.h, sd, 0), y = colTop(px, pz, car.y + 4);
      if (!collides(px, y + .01, pz)) { Object.assign(P, { x: px, y: y + .01, z: pz, yaw: car.h }); return; }
    }
    Object.assign(P, { x: car.x, y: car.y + 3.5, z: car.z, yaw: car.h });
  }
}
drvBtn.addEventListener('click', toggleDrive);
$('btnUnstick').addEventListener('click', () => { if (car.on) unstickCar(); });

/* ---------- physics ---------- */
function physics(dt) {
  const f = Math.max(-1, Math.min(1, (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) + joyV.f)), s = Math.max(-1, Math.min(1, (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + joyV.s));
  let wx = -Math.sin(P.yaw) * f + Math.cos(P.yaw) * s, wz = -Math.cos(P.yaw) * f - Math.sin(P.yaw) * s; const wl = Math.hypot(wx, wz); if (wl > 1) { wx /= wl; wz /= wl; }
  const inWater = !P.fly && P.y + .5 < SEA + .9, jump = jumpHeld || keys.Space, down = downHeld || keys.ShiftLeft || keys.ShiftRight;
  const sp = P.fly ? 10 : inWater ? 2.6 : 4.4; P.vx = wx * sp; P.vz = wz * sp;
  if (P.fly) P.vy = (jump ? 7 : 0) - (down ? 7 : 0);
  else if (inWater) { P.vy -= 9 * dt; if (jump) P.vy += 26 * dt; P.vy = Math.max(-3.5, Math.min(3.5, P.vy)); }
  else { P.vy = Math.max(-40, P.vy - 26 * dt); if (jump && P.ground) P.vy = 8.4; }
  const wasGround = P.ground; P.ground = false;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(P.vx), Math.abs(P.vy), Math.abs(P.vz)) * dt / .3)), h = dt / n; let hitH = false;
  for (let i = 0; i < n; i++) {
    const stepUp = (ax, az) => { if (P.fly || !wasGround) return false; const yy = Math.floor(P.y * 2 + 1e-3) / 2 + .5; if (yy - P.y > .55 || collides(ax, yy + 1e-4, az)) return false; P.y = yy + 1e-4; return true; }; /* walk up half-block steps */
    let nx = P.x + P.vx * h; { const q = hitInfo(nx, P.y, P.z); if (q.hit && !stepUp(nx, P.z)) { hitH = true; nx = P.vx > 0 ? q.left - PW - 1e-4 : q.right + PW + 1e-4; } } P.x = nx;
    let nz = P.z + P.vz * h; { const q = hitInfo(P.x, P.y, nz); if (q.hit && !stepUp(P.x, nz)) { hitH = true; nz = P.vz > 0 ? q.near - PW - 1e-4 : q.far + PW + 1e-4; } } P.z = nz;
    let ny = P.y + P.vy * h;
    { const q = hitInfo(P.x, ny, P.z); if (q.hit) { if (P.vy < 0) { ny = q.top + 1e-4; P.ground = true; } else ny = q.bot - PH - 1e-4; P.vy = 0; } }
    P.y = ny;
  }
  if (hitH && wasGround && !P.fly && wl > .1 && !collides(P.x + wx * .35, P.y + 1.05, P.z + wz * .35)) P.vy = 7.8;
  if (P.y < -20) spawn();
}

/* ---------- menu / lifecycle ---------- */
const overlay = $('overlay');
function resume() { placeJoy();
  playing = true; overlay.hidden = true; $('btnStart').textContent = 'Resume';
  try { if (!isTouch) { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } } catch (e) {}
  try { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {}); } catch (e) {}
}
function pause() { playing = false; hold = null; jumpHeld = downHeld = false; joy = look = null; joyV.f = joyV.s = 0; joyBase.style.display = 'none'; overlay.hidden = false; try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) {} }
$('btnStart').addEventListener('click', resume);
(function buildCredits() {
  const list = $('creditList'), cr = $('credits');
  (window.CREDITS || []).forEach(c => {
    const d = document.createElement('div'); d.className = 'citem';
    const b = document.createElement('b'); b.textContent = c.title; const sp = document.createElement('span'); sp.textContent = c.by + ' \u2022 ' + c.license;
    const ln = document.createElement('div');
    c.links.forEach(l => { const a = document.createElement('a'); a.href = l.url; a.textContent = l.label; a.target = '_blank'; a.rel = 'noopener'; ln.appendChild(a); });
    d.append(b, sp, ln); list.appendChild(d);
  });
  $('btnCredits').addEventListener('click', () => { cr.hidden = false; cr.scrollTop = 0; });
  $('creditsClose').addEventListener('click', () => { cr.hidden = true; });
})();
let resetArm = 0;
$('btnReset').addEventListener('click', e => {
  const b = e.currentTarget;
  if (!resetArm) { b.textContent = 'Sure? Tap again to erase'; resetArm = setTimeout(() => { resetArm = 0; b.textContent = 'New World'; }, 3500); return; }
  clearTimeout(resetArm); resetArm = 0; b.textContent = 'New World';
  edits.clear(); try { localStorage.removeItem(KEY); } catch (x) {} generate(); computeLightAll(); rebuildAll(); syncAllDoors(); spawn(); placeCar();
});

/* ---------- main loop ---------- */
/* ---------- day and night ---------- */
const TOD = { mode: 'auto', t: .12 }; try { const m = localStorage.getItem('opencraft.time'); if (m === 'day' || m === 'night' || m === 'auto') TOD.mode = m; if (m === 'night') TOD.t = .75; else if (m === 'day') TOD.t = .25; } catch (e) {}
const sunMesh = new THREE.Sprite(new THREE.SpriteMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 4, 32, 32, 32); r.addColorStop(0, 'rgba(255,250,220,1)'); r.addColorStop(.35, 'rgba(255,230,150,1)'); r.addColorStop(.42, 'rgba(255,210,110,.45)'); r.addColorStop(1, 'rgba(255,190,90,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })(), fog: false, depthWrite: false, transparent: true }));
const moonMesh = new THREE.Sprite(new THREE.SpriteMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = 'rgba(225,232,255,1)'; g.beginPath(); g.arc(32, 32, 20, 0, 7); g.fill(); g.fillStyle = 'rgba(185,195,230,.55)'; for (const [x, y, r] of [[26, 26, 5], [38, 36, 4], [30, 42, 3], [40, 24, 3]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } const gl = g.createRadialGradient(32, 32, 18, 32, 32, 32); gl.addColorStop(0, 'rgba(200,215,255,.35)'); gl.addColorStop(1, 'rgba(200,215,255,0)'); g.fillStyle = gl; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })(), fog: false, depthWrite: false, transparent: true }));
sunMesh.scale.setScalar(26); moonMesh.scale.setScalar(20); scene.add(sunMesh, moonMesh);
const starGeo = new THREE.BufferGeometry(), starPos = []; { const r = mulberry(11); for (let i = 0; i < 420; i++) { const u = r() * 2 - 1, a = r() * 6.2832, k = Math.sqrt(1 - u * u); starPos.push(Math.cos(a) * k * 175, Math.abs(u) * 175 * .98 + 6, Math.sin(a) * k * 175); } }
starGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(starPos), 3));
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false })); scene.add(stars);
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
let nightNow = 0;
function updateSky(dt) {
  if (TOD.mode === 'auto') TOD.t = (TOD.t + dt / 600) % 1; /* a whole day takes 10 minutes */
  else { let d = (TOD.mode === 'day' ? .25 : .75) - TOD.t; d -= Math.round(d); TOD.t = (TOD.t + d * Math.min(1, dt * 1.4) + 1) % 1; }
  const a = TOD.t * 6.2832, elev = Math.sin(a), day = sm(-.14, .22, elev), tw = Math.exp(-Math.pow(elev / .16, 2)); nightNow = 1 - day;
  const ar = mix(.17, 1, day) * (1 + .04 * tw), ag = mix(.21, 1, day) * (1 - .1 * tw * day), ab = mix(.36, 1, day) * (1 - .26 * tw * day);
  ambU.value.set(Math.min(1, ar), ag, ab);
  let r = mix(.02, .557, day), g = mix(.035, .788, day), b = mix(.1, 1, day); const k = tw * .6 * (.3 + .7 * day); r = mix(r, 1, k); g = mix(g, .55, k); b = mix(b, .3, k);
  if (uw) { r = .165 * ar; g = .37 * ag; b = .66 * ab; }
  scene.background.setRGB(r, g, b); scene.fog.color.setRGB(r, g, b);
  const cp = camera.position, dx = Math.cos(a), dy = Math.sin(a);
  sunMesh.position.set(cp.x + dx * 150, cp.y + dy * 150, cp.z + .3 * 150); moonMesh.position.set(cp.x - dx * 150, cp.y - dy * 150, cp.z - .3 * 150);
  sunMesh.visible = dy > -.12 && !uw; moonMesh.visible = dy < .12 && !uw; stars.position.copy(cp); stars.material.opacity = uw ? 0 : Math.max(0, Math.min(1, (nightNow - .45) * 2.2));
  cmat.color.setRGB(mix(.22, 1, day) * (1 + .03 * tw), mix(.25, 1, day) * (1 - .12 * tw * day), mix(.4, 1, day) * (1 - .3 * tw * day));
  water.material.color.setRGB(.227 * ar, .471 * ag, .788 * ab);
  if (window.DoorKit) DoorKit.ambient(ar, ag, ab, nightNow); if (carMesh) carMesh.material.color.setRGB(ar, ag, ab);
}
$('btnTime').addEventListener('click', () => { TOD.mode = TOD.mode === 'auto' ? 'day' : TOD.mode === 'day' ? 'night' : 'auto'; try { localStorage.setItem('opencraft.time', TOD.mode); } catch (e) {} $('btnTime').textContent = 'Time: ' + (TOD.mode === 'auto' ? 'Auto' : TOD.mode === 'day' ? 'Day' : 'Night'); });
$('btnTime').textContent = 'Time: ' + (TOD.mode === 'auto' ? 'Auto' : TOD.mode === 'day' ? 'Day' : 'Night');
let last = performance.now(), fN = 0, fT = 0, lowRuns = 0, warm = 3, uw = false;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000, dt = Math.min(.05, raw); last = now;
  if (playing) { if (car.on) driveStep(dt); else physics(dt); if (hold && now > hold.next) { act(hold.k); hold.next = now + 180; } }
  if (car.on) chaseCam(); else { camera.position.set(P.x, P.y + EYE, P.z); camera.rotation.set(P.pitch, P.yaw, 0); }
  { const near = !!carMesh && Math.hypot(P.x - car.x, P.z - car.z) < 5 && Math.abs(P.y - car.y) < 4, show = playing && (car.on || near); if (drvBtn.hidden === show) drvBtn.hidden = !show; const lb = car.on ? 'Exit' : 'Drive'; if (drvBtn.dataset.l !== lb) { drvBtn.dataset.l = lb; drvBtn.textContent = lb; } }
  if (dirty.size) { dirty.forEach(k => rebuild(k % NCX, Math.floor(k / NCX))); dirty.clear(); }
  const h = playing && !isTouch && !car.on ? target() : null; hl.visible = !!h; if (h) hl.position.set(h.x + .5, h.y + .5, h.z + .5);
  if (playing && look && !look.moved && now - look.t > LP) {
    const tg = targetAt(look.x, look.y);
    if (tg && tg.y > 0) {
      const key = tg.x + ',' + tg.y + ',' + tg.z; if (look.key !== key) { look.key = key; look.bs = now; }
      const pr = Math.min(1, (now - look.bs) / BREAK_MS);
      crack.visible = true; crack.position.set(tg.x + .5, tg.y + .5, tg.z + .5); crack.material.opacity = .1 + .6 * pr;
      if (pr >= 1) { act('break', tg); look.broke = true; look.key = null; try { navigator.vibrate && navigator.vibrate(12); } catch (e) {} }
    } else { crack.visible = false; look.key = null; }
  } else if (playing && look && look.mode === 'break') eraseTick(look, now);
  else crack.visible = false;
  for (const c of clouds) { c.position.x += dt * .9; if (c.position.x > W + 50) c.position.x = -50; }
  const under = P.y + EYE < SEA + .9;
  if (under !== uw) { uw = under; scene.fog.near = under ? 1 : 40; scene.fog.far = under ? 26 : 110; }
  doorAnim(dt); updateSky(dt);
  renderer.render(scene, camera);
  fN++; fT += raw; warm -= raw;
  if (fT >= .5) {
    const fps = fN / fT; $('fps').textContent = Math.round(fps) + ' fps'; fN = 0; fT = 0;
    lowRuns = (playing && warm <= 0 && fps < 32) ? lowRuns + 1 : 0;
    if (lowRuns >= 4 && q < QL.length - 1) { q++; resize(); lowRuns = 0; warm = 3; }
  }
}

function start() {
  atlas.needsUpdate = true;
  atlasCv.toBlob(bl => { atlasURL = URL.createObjectURL(bl); begin(); });
}
function begin() {
  buildHotbar(); buildBag(); loadEdits(); generate(); applyEdits(); computeLightAll(); rebuildAll(); syncAllDoors(); spawn(); placeCar(); selectSlot(0); nameEl.classList.remove('on');
  requestAnimationFrame(frame);
}
const loadImg = (src, y, next) => { if (!src) return next(); const im = new Image(); im.onload = () => { atlasCv.getContext('2d').drawImage(im, 0, y); next(); }; im.onerror = next; im.src = src; };
loadImg(window.EXTRA_TILES, 16, () => loadImg(P2.tiles, 96, () => loadImg(P3.tiles, P2.rows * 16, () => loadImg(P4.tiles, COLOR_TILE0, () => { if (!window.DoorKit || !DEFS.length) { shapeIcons(); return start(); } DoorKit.load(THREE, () => { DEFS.forEach((d, i) => { doorIcons[DOORI + i] = DoorKit.icon(THREE, renderer, i); }); shapeIcons(); start(); }); }))));
/* whole game is always shown landscape: on a portrait touch screen the page is rotated 90 degrees */
function layoutRot() {
  const want = isTouch && innerHeight > innerWidth; rotOn = want;
  app.classList.toggle('rot', want); app.style.width = want ? innerHeight + 'px' : ''; app.style.height = want ? innerWidth + 'px' : '';
  document.body.style.setProperty('--slotw', want ? Math.min(44, (innerHeight - 16) / 9 - 4) + 'px' : ''); resize(); placeJoy();
}
addEventListener('resize', layoutRot); addEventListener('orientationchange', () => setTimeout(layoutRot, 250)); layoutRot();

})();
