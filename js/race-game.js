(() => {
'use strict';
const $ = id => document.getElementById(id);
const app = $('app'), canvas = $('c');
const isTouch = matchMedia('(pointer: coarse)').matches;
const FK=window.FurnitureKit, NEW0=5000,boot=window.OCBoot;const paint=()=>new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));let vehicleTerrain=null,renderZones=null,portalSystem=null,travelActive=false;
$('btnStart').disabled=true; $('err').style.display='block'; $('err').textContent='Loading new furniture and animated models…';
document.body.classList.add(isTouch ? 'touch' : 'desk');

/* ---------- world data ---------- */
const W = 512, D = 384, H = 48, SEA = 0, FLAT = 14, CS = 16, NCX = W / CS, NCZ = D / CS, SEED = 7;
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
const UPPER0=1320,DOUBLE0=1500;
const isUpperSlab=v=>v>=UPPER0&&v<UPPER0+120;
const isDoubleSlab=v=>v>=DOUBLE0&&v<DOUBLE0+225;
const shapeColor=v=>isUpperSlab(v)?((v-UPPER0)>>3):isDoubleSlab(v)?Math.floor((v-DOUBLE0)/15):((v-SHAPE0)>>3);
const shapeTop=v=>isUpperSlab(v)||isDoubleSlab(v)||((v-SHAPE0)&4)?1:.5;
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
  if(isUpperSlab(v))return [[0,.5,0,1,1,1]];
  if(isDoubleSlab(v))return [[0,0,0,1,.5,1],[0,.5,0,1,1,1]];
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
FK.defs.forEach((d,i)=>{NAMEOF[NEW0+i]=d.name;});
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
 for(let z=0;z<D;z++)for(let x=0;x<W;x++){const h=raceHeights[z*W+x],road=!!raceRoad[z*W+x];for(let y=0;y<h;y++)world[I(x,y,z)]=y===0?BEDROCK:road?STONE:SAND;}
}

/* ---------- saved edits ---------- */
const KEY = 'opencraft.race.v12.world', edits = new Map();
function loadEdits() { try { const raw=localStorage.getItem(KEY);const a=JSON.parse(raw||'[]');for(const [i,b]of a)edits.set(i,b);
 if(raw===null){const old=JSON.parse(localStorage.getItem('opencraft.race.v11.blocks')||'{}');for(const [k,v] of Object.entries(old)){const [x,y,z]=k.split(',').map(Number),b=({1:3,2:4,3:9,4:7,5:3,6:9})[v];if(inB(x,y+16,z)&&b)edits.set(I(x,y+16,z),b);}if(edits.size)saveSoon();}
 }catch(e){} }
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
scene.fog = new THREE.Fog(SKY, 72, 128);
const camera = new THREE.PerspectiveCamera(72, 1, 0.1, 220);
camera.rotation.order = 'YXZ';
const QL = [Math.min(window.devicePixelRatio || 1, 1.5), 1, .75, .6].filter((v, i, a) => i === 0 || v < a[i - 1]);
let q = 0;
function resize() { const w = app.clientWidth || innerWidth, h = app.clientHeight || innerHeight; renderer.setPixelRatio(QL[q]); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 250)); try { new ResizeObserver(resize).observe(app); } catch (e) {} resize();

const ambU = { value: new THREE.Vector3(1, 1, 1) }; /* time-of-day tint: 1,1,1 in daylight, dark blue at night */
const hlU = { uHN: { value: 0 }, uHP: { value: Array.from({length:8},()=>new THREE.Vector3()) }, uHD: { value: Array.from({length:8},()=>new THREE.Vector3()) }, uHS: { value: Array.from({length:8},()=>new THREE.Vector4()) }, uHC: { value: Array.from({length:8},()=>new THREE.Vector3()) } }; /* v18: vehicle head/tail lights that really light the terrain */
const mat = new THREE.MeshBasicMaterial({ map: atlas, vertexColors: true, alphaTest: 0.5 });
mat.onBeforeCompile = sh => { /* every vertex also carries 'bl' = light from torches/lamps (0..1, 2 = glows by itself) */
  sh.uniforms.uAmb = ambU; Object.assign(sh.uniforms, hlU);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float bl;\nvarying float vBL;\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBL = bl;\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uAmb;\nvarying float vBL;\nvarying vec3 vWP;\nuniform int uHN;\nuniform vec3 uHP[8];\nuniform vec3 uHD[8];\nuniform vec4 uHS[8];\nuniform vec3 uHC[8];\nvec3 hlOne(int i){ vec3 dv = vWP - uHP[i]; float d2 = dot(dv, dv); float r = uHS[i].z; if (d2 >= r * r) return vec3(0.0); float dist = sqrt(d2); float c = dot(dv, uHD[i]) / max(dist, 0.001); float cone = smoothstep(uHS[i].y, uHS[i].x, c); if (cone <= 0.0) return vec3(0.0); float att = 1.0 - dist / r; return uHC[i] * uHS[i].w * cone * att * att; }').replace('#include <color_fragment>', '#include <color_fragment>\n{ vec3 lf = vBL > 1.5 ? vec3(1.0) : (uAmb + vec3(1.0, 0.8, 0.52) * pow(clamp(vBL, 0.0, 1.0), 1.5) * (vec3(1.0) - uAmb)); vec3 hl = vec3(0.0); if (uHN > 0) hl += hlOne(0); if (uHN > 1) hl += hlOne(1); diffuseColor.rgb *= lf + hl * (vec3(1.0) - uAmb); }');
};
mat.customProgramCacheKey = () => 'oc-voxel-light';
const lodMat=new THREE.MeshBasicMaterial({vertexColors:true});lodMat.onBeforeCompile=mat.onBeforeCompile;lodMat.customProgramCacheKey=()=> 'oc-coarse-light';
let coarseTerrain=null;const lodChunks=[],lodColors=new Map();
function lodColor(v){if(lodColors.has(v))return lodColors.get(v);let t;if(isShape(v))t=COLOR_TILE0+shapeColor(v);else t=BT[v]?.[2]??3;const data=atlasCv.getContext('2d').getImageData((t%16)*16,Math.floor(t/16)*16,16,16).data;let rr=0,gg=0,bb=0,n=0;for(let i=0;i<data.length;i+=4)if(data[i+3]>127){rr+=data[i];gg+=data[i+1];bb+=data[i+2];n++;}const c=n?[rr/n/255,gg/n/255,bb/n/255]:[.45,.55,.35];lodColors.set(v,c);return c;}
function buildLod(k){return;let m=lodChunks[k];if(!m){m=lodChunks[k]=new THREE.Mesh(emptyChunkGeometry,lodMat);m.name='Coarse terrain LOD '+k;m.userData.lod=2;m.updateMatrix();m.matrixAutoUpdate=false;}if(m._resident)m.geometry.dispose();m.geometry=coarseTerrain.build(k%NCX,Math.floor(k/NCX));m._resident=true;if(m.parent!==scene)scene.add(m);}
function releaseLod(k){const m=lodChunks[k];if(!m||!m._resident)return;scene.remove(m);m.geometry.dispose();m.geometry=emptyChunkGeometry;m._resident=false;m.visible=false;}
function lodBytes(k){const g=lodChunks[k]?._resident&&lodChunks[k].geometry;if(!g)return 0;let n=g.index?g.index.array.byteLength:0;for(const a in g.attributes)n+=g.attributes[a].array.byteLength;return n;}
const water = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), new THREE.MeshBasicMaterial({ color: 0x3a78c9, transparent: true, opacity: 0.62, depthWrite: false }));
water.rotation.x = -Math.PI / 2; water.position.set(W / 2, SEA + 0.9, D / 2); water.visible=false; scene.add(water);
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
const AOL = [.55, .72, .86, 1], chunks = [], dirty = new Set(),emptyChunkGeometry=new THREE.BufferGeometry();
function buildGeometry(cx, cz) {
  const pos = [], col = [], uv = [], idx = [], bl = [], x0 = cx * CS, z0 = cz * CS; let vc = 0; const LV = (a, b, c) => inB(a, b, c) ? blight[I(a, b, c)] : 0;
  for (let y = 0; y < H; y++) for (let z = z0; z < z0 + CS; z++) for (let x = x0; x < x0 + CS; x++) {
    const b = world[I(x, y, z)]; if (!b || b >= DOOR0) continue;
    const bk=I(x,y,z),baseCell=raceBase(x,y,z)!==0&&!edits.has(bk);
    if(baseCell&&!NB6.some(d=>inB(x+d[0],y+d[1],z+d[2])&&edits.has(I(x+d[0],y+d[1],z+d[2]))&&!get(x+d[0],y+d[1],z+d[2])))continue;
    if (b >= SHAPE0) { /* coloured slab / stair: a few boxes, one flat colour */
      const colour=shapeColor(b);
      shapeBoxes(b).forEach((bx, bi) => { const t=COLOR_TILE0+(isDoubleSlab(b)&&bi===1?(b-DOUBLE0)%15:colour),tu=(t%16)/16+1/32,tv=1-(Math.floor(t/16)+.5)/ROWS;for (let fi = 0; fi < 6; fi++) {
        const f = FACES[fi], ax = f.n[0] ? 0 : f.n[1] ? 1 : 2, sg = f.n[ax], pl = sg > 0 ? bx[3 + ax] : bx[ax];
        if (isDoubleSlab(b)&&((bi===0&&fi===2)||(bi===1&&fi===3)))continue;
        if (!isDoubleSlab(b)&&bi === 1 && fi === 3) continue; /* hidden underside of the upper step */
        if ((sg > 0 ? pl >= 1 : pl <= 0) && opaque(get(x + f.n[0], y + f.n[1], z + f.n[2]))) continue;
        for (let c = 0; c < 4; c++) { pos.push(x + (f.c[c][0] ? bx[3] : bx[0]), y + (f.c[c][1] ? bx[4] : bx[1]), z + (f.c[c][2] ? bx[5] : bx[2])); col.push(f.sh, f.sh, f.sh); uv.push(tu, tv); bl.push(Math.max(LV(x, y, z), LV(x + f.n[0], y + f.n[1], z + f.n[2])) / 15); }
        idx.push(vc, vc + 1, vc + 2, vc, vc + 2, vc + 3); vc += 4;
      } });
      continue;
    }
    for (let fi = 0; fi < 6; fi++) {
      const f = FACES[fi], nb = get(x + f.n[0], y + f.n[1], z + f.n[2]);
      if(baseCell&&(!inB(x+f.n[0],y+f.n[1],z+f.n[2])||!edits.has(I(x+f.n[0],y+f.n[1],z+f.n[2]))||nb))continue;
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
function rebuild(cx,cz){const k=cz*NCX+cx;let m=chunks[k];if(!m){m=chunks[k]=new THREE.Mesh(emptyChunkGeometry,mat);m.name='Terrain chunk '+cx+','+cz;m.updateMatrix();m.matrixAutoUpdate=false;}if(m._resident)m.geometry.dispose();m.geometry=buildGeometry(cx,cz);m._resident=true;if(m.parent!==scene)scene.add(m);}
function releaseChunk(k){const m=chunks[k];if(!m||!m._resident)return;scene.remove(m);m.geometry.dispose();m.geometry=emptyChunkGeometry;m._resident=false;m.visible=false;}
function chunkBytes(k){const m=chunks[k];if(!m||!m._resident)return 0;let bytes=m.geometry.index?m.geometry.index.array.byteLength:0;for(const name in m.geometry.attributes)bytes+=m.geometry.attributes[name].array.byteLength;return bytes;}
function rebuildAll(){if(vehicleTerrain){vehicleTerrain.rebuild();if(vehicleSim)vehicleSim.wakeAll();}dirty.clear();if(renderZones){renderZones.invalidateAll(true);renderZones.update(camera,performance.now(),true);}else for(let k=0;k<NCX*NCZ;k++)dirty.add(k);}

function setBlock(x, y, z, b) {
  const old = world[I(x, y, z)]; world[I(x, y, z)] = b;if(vehicleTerrain){vehicleTerrain.updateColumn(x,z);if(vehicleSim)vehicleSim.invalidateTerrain(x,z);} edits.set(I(x, y, z), b); raceUpdateMask(x,y,z); saveSoon();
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
  FK.collision(px,py,pz,PW,PH,add);
  vehiclePlayerCollision(px,py,pz,add);
  return r;
}
const collides = (px, py, pz) => hitInfo(px, py, pz).hit;
let primaryCar=null, activeTruck=null, vehicleSim=null,camNeedsSnap=true;
let carMesh = null; const car = { on: false, x: 0, y: 0, z: 0, h: 0, v: 0, p: 0, stuck: 0 };
let CAR_HW = 1.4, CAR_HL = 2.3, CAR_H = 2.05; /* car box: half width, half length, height */
function carLocal(px, pz) { const dx = px - car.x, dz = pz - car.z, c = Math.cos(car.h), s = Math.sin(car.h); return [dx * c - dz * s, dx * s + dz * c]; }
function carHitsPlayer(px, py, pz) { if (!carMesh || car.on) return false; const [a, b] = carLocal(px, pz); return Math.abs(a) < CAR_HW + PW && Math.abs(b) < CAR_HL + PW && py < car.y + CAR_H && py + PH > car.y + .05; }
function cellHitsCarBox(cx, cz, x, z, h, e) { /* does grid cell (cx,cz) overlap the car's footprint rectangle at (x,z) heading h? exact test */
  const c = Math.cos(h), s = Math.sin(h), dx = cx + .5 - x, dz = cz + .5 - z, sup = .5 * (Math.abs(c) + Math.abs(s));
  return Math.abs(dx * c - dz * s) < CAR_HW + sup - e && Math.abs(dx * s + dz * c) < CAR_HL + sup - e && Math.abs(dx) < Math.abs(CAR_HW * c) + Math.abs(CAR_HL * s) + .5 - e && Math.abs(dz) < Math.abs(CAR_HW * s) + Math.abs(CAR_HL * c) + .5 - e;
}
/* All vehicle contacts use the same oriented-box profiles, including the original spawned car. */
function vehicleProfile(model){if(model&&model.entry.profile){const q=model.entry.profile;return {hw:q.hw,hl:q.hl,height:q.height};}return model&&!model.entry.legacyCar?{hw:1.97,hl:2.73,height:3.25}:{hw:1.4,hl:2.3,height:2.05};}
const fleetCache=[];let fleetRevision=-1,fleetPrimary=null;
function vehicleBodies(){if(fleetRevision===FK.revision&&fleetPrimary===primaryCar?.mesh)return fleetCache;fleetCache.length=0;if(primaryCar)fleetCache.push({mesh:primaryCar.mesh,model:null,...vehicleProfile(null)});for(const m of FK.instances.values())if(m.entry.vehicle)fleetCache.push({mesh:m.root,model:m,...vehicleProfile(m)});fleetRevision=FK.revision;fleetPrimary=primaryCar?.mesh;return fleetCache;}

function boxesOverlap2D(a,b,pad=.035){
 const ac=Math.cos(a.h),as=Math.sin(a.h),bc=Math.cos(b.h),bs=Math.sin(b.h),dx=b.x-a.x,dz=b.z-a.z;
 for(const [ux,uz] of [[ac,-as],[as,ac],[bc,-bs],[bs,bc]]){const ra=a.hw*Math.abs(ux*ac-uz*as)+a.hl*Math.abs(ux*as+uz*ac),rb=b.hw*Math.abs(ux*bc-uz*bs)+b.hl*Math.abs(ux*bs+uz*bc);if(Math.abs(dx*ux+dz*uz)>=ra+rb+pad)return false;}return true;
}
function vehicleContact(x,z,h,y){const moving={x,z,h,hw:CAR_HW,hl:CAR_HL};for(const b of vehicleBodies()){if(b.mesh===carMesh)continue;const p=b.mesh.position;if(y+CAR_H<=p.y+.04||y>=p.y+b.height-.04)continue;if(boxesOverlap2D(moving,{x:p.x,z:p.z,h:b.mesh.rotation.y,hw:b.hw,hl:b.hl}))return true;}return false;}
function vehiclePlayerCollision(px,py,pz,add){for(const b of vehicleBodies()){if(car.on&&b.mesh===carMesh)continue;const p=b.mesh.position;if(py+PH<=p.y+.04||py>=p.y+b.height)continue;if(boxesOverlap2D({x:px,z:pz,h:0,hw:PW,hl:PW},{x:p.x,z:p.z,h:b.mesh.rotation.y,hw:b.hw,hl:b.hl},0)){const c=Math.cos(b.mesh.rotation.y),s=Math.sin(b.mesh.rotation.y),ex=Math.abs(b.hw*c)+Math.abs(b.hl*s),ez=Math.abs(b.hw*s)+Math.abs(b.hl*c);add(p.x-ex,p.y,p.z-ez,p.x+ex,p.y+b.height,p.z+ez);}}}
function carBlocksCell(x,y,z){return !placementSpaceFree(cellPlacementParts(x,y,z,3),null,new Set([I(x,y,z)]));}

function placeCar() {
 if(!window.makeCar)return;
 if(primaryCar)carMesh=primaryCar.mesh;
 if(!carMesh){carMesh=window.makeCar(THREE,4.5);carMesh.rotation.order='YXZ';scene.add(carMesh);}
 const p=raceAt(9),h=p.h+Math.PI,x=p.x+Math.cos(p.h)*-4,z=p.z-Math.sin(p.h)*-4;
 Object.assign(car,{on:false,x,y:16,z,h,v:0,p:0,stuck:0});carMesh.position.set(x,16,z);carMesh.rotation.set(0,h,0);primaryCar={mesh:carMesh,state:{...car}};syncDriveUI();
}

function spawn() {const p=raceAt(0);Object.assign(P,{x:p.x-Math.sin(p.h)*5,y:16.01,z:p.z-Math.cos(p.h)*5,vx:0,vy:0,vz:0,yaw:p.h+Math.PI,pitch:-.12,fly:false});syncFly();}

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
// Each button owns its own pointer IDs. One finger cannot cancel another control.
const heldButtons = [];
const holdBtn = (id, on, off) => {
 const b=$(id), held=new Set(); heldButtons.push({b,held,off});
 b.addEventListener('pointerdown',e=>{if(!playing)return;e.preventDefault();held.add(e.pointerId);try{b.setPointerCapture(e.pointerId);}catch(_){}on();});
 const release=e=>{if(!held.delete(e.pointerId))return;if(!held.size)off();};
 b.addEventListener('pointerup',release);b.addEventListener('pointercancel',release);b.addEventListener('lostpointercapture',release);
 b.addEventListener('pointerleave',e=>{if(!b.hasPointerCapture(e.pointerId))release(e);});
};
function resetAllTouch(){
 for(const id of [joy?.id,look?.id])if(id!==undefined)try{if(zone.hasPointerCapture(id))zone.releasePointerCapture(id);}catch(_){}
 joy=null;look=null;joyV.f=joyV.s=0;joyKnob.style.transform='';crack.visible=false;
 for(const item of heldButtons){for(const id of item.held)try{if(item.b.hasPointerCapture(id))item.b.releasePointerCapture(id);}catch(_){}item.held.clear();item.off();}
 jumpHeld=downHeld=false;gasH=brkH=lftH=rgtH=false;hold=null;for(const k in keys)keys[k]=false;
}
zone.addEventListener('lostpointercapture',endPtr);
holdBtn('btnJump', () => jumpHeld = true, () => jumpHeld = false);
holdBtn('btnDown', () => downHeld = true, () => downHeld = false);
let gasH = false, brkH = false, lftH = false, rgtH = false;
holdBtn('btnGas', () => gasH = true, () => gasH = false); holdBtn('btnBrake', () => brkH = true, () => brkH = false);
holdBtn('btnLeft', () => lftH = true, () => lftH = false); holdBtn('btnRight', () => rgtH = true, () => rgtH = false);

/* v15 touch recovery: a finger that vanished with the removed race-world iframe must never leave a control stuck or block other fingers */
const __act=new Set();
addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')return;if(__act.size===0&&(joy||look||heldButtons.some(x=>x.held.size)||gasH||brkH||lftH||rgtH))resetAllTouch();__act.add(e.pointerId);},true);
const __endAct=e=>{__act.delete(e.pointerId);if(__act.size===0&&e.pointerType!=='mouse')setTimeout(()=>{if(__act.size===0&&(joy||look||heldButtons.some(x=>x.held.size)))resetAllTouch();},0);};
addEventListener('pointerup',__endAct,true);addEventListener('pointercancel',__endAct,true);
addEventListener('touchend',e=>{if(e.touches.length===0)__act.clear();},true);addEventListener('touchcancel',e=>{if(e.touches.length===0)__act.clear();},true);


/* v15: stale-touch recovery (after returning from another world, an orphaned finger must never block the controls) */
const __ptrs=new Set();
const __stuck=()=>!!(joy||look||heldButtons.some(x=>x.held.size)||gasH||brkH||lftH||rgtH);
addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')return;if(__ptrs.size===0&&__stuck())resetAllTouch();__ptrs.add(e.pointerId);},true);
const __up=e=>{if(e.pointerType==='mouse')return;__ptrs.delete(e.pointerId);if(__ptrs.size===0)setTimeout(()=>{if(__ptrs.size===0&&__stuck())resetAllTouch();},0);};
addEventListener('pointerup',__up,true);addEventListener('pointercancel',__up,true);
const __clr=e=>{if(!e.touches||e.touches.length===0)__ptrs.clear();};
addEventListener('touchend',__clr,true);addEventListener('touchcancel',__clr,true);
addEventListener('focus',()=>{__ptrs.clear();});document.addEventListener('visibilitychange',()=>{__ptrs.clear();});

function syncDriveUI() { app.classList.toggle('driving', car.on); ['btnGas', 'btnBrake', 'btnLeft', 'btnRight', 'btnUnstick'].forEach(id => { $(id).hidden = !car.on; }); const lt = car.on && activeTruck && activeTruck.entry.lights; $('btnLights').hidden = !lt; if (lt) { if (lightsCar !== activeTruck) { FK.setLights(activeTruck, true); lightsCar = activeTruck; } } else lightsCar = null; }
var lightsCar = null;
$('btnLights').addEventListener('click', () => { if (car.on && activeTruck && activeTruck.entry.lights) FK.setLights(activeTruck, !activeTruck.lightsOn); });
addEventListener('keydown', e => { if (e.code === 'KeyL' && car.on && activeTruck && activeTruck.entry.lights) FK.setLights(activeTruck, !activeTruck.lightsOn); });
$('bagClose').addEventListener('click', closeBag);
$('btnFs').addEventListener('click', () => { try { const d = document.documentElement, r = (d.requestFullscreen || d.webkitRequestFullscreen).call(d); if (r && r.catch) r.catch(() => {}); } catch (e) {} });
$('btnFly').addEventListener('click', () => { if (car.on) return; P.fly = !P.fly; P.vy = 0; syncFly(); });
$('btnMenu').addEventListener('click', pause);

/* hotbar + bag */
const hotbar = $('hotbar'), slots = [], nameEl = $('blockname'), bag = $('bag'), bagGrid = $('bagGrid'); let nameT = 0, atlasURL = '', bagOpen = false;
function icon(el, b) {
  if(b===4900){el.style.background='radial-gradient(ellipse,#48e9ff 0%,#145ecc 38%,#062759 58%,#2bd6ff 62%,#062759 69%)';return;}
  if(b>=NEW0){el.style.backgroundImage=`url(${doorIcons[b]||''})`;el.style.backgroundSize='contain';el.style.backgroundPosition='center';el.style.backgroundRepeat='no-repeat';return;}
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
function showCat(c) { bagGrid.classList.toggle('furniture-grid',FK.defs.some(d=>d.category===c)); bagItems.forEach(d => { d.hidden = d.dataset.cat !== c; }); Object.keys(catBtns).forEach(k => catBtns[k].classList.toggle('on', k === c)); bagGrid.scrollTop = 0; }
function buildBag() {
  const nB = 11 + (window.EXTRA_BLOCKS || []).length;
  const dcat = {}; DEFS.forEach((d, i) => { if (!d.hidden) (dcat[d.cat || 'Doors'] = dcat[d.cat || 'Doors'] || []).push(DOORI + i); });
  [['Portal',[4900]], ['Basic', PLACEABLE.filter(b => b < nB).concat(BASIC_EXTRA)], ['Blocks', PLACEABLE.filter(b => b >= nB)], ['Colors', COLOR_CUBES], ['Slabs', P4.colors.map((c, i) => SHAPEI + i * 2)], ['Stairs', P4.colors.map((c, i) => SHAPEI + i * 2 + 1)], ...Object.entries(dcat), ...Object.entries(FK.defs.reduce((a,d,i)=>{(a[d.category]=a[d.category]||[]).push(NEW0+i);return a;},{}))].forEach(([name, ids]) => {
    if (!ids.length) return;
    const cb = document.createElement('button'); cb.className = 'cat'; cb.textContent = name; cb.addEventListener('click', () => showCat(name)); $('bagCats').appendChild(cb); catBtns[name] = cb;
    ids.forEach(b => {
      const d = document.createElement('button'); d.className = 'bagitem'; d.dataset.cat = name; d.setAttribute('aria-label', NAMEOF[b]);
      const ic = document.createElement('div'); ic.className = 'ico'; icon(ic, b); d.append(ic); d.title = NAMEOF[b]; if(b>=NEW0){d.classList.add('new-model');const label=document.createElement('span');label.className='model-name';label.textContent=NAMEOF[b];d.appendChild(label);}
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
const placementRay=new THREE.Ray(),placementRayPoint=new THREE.Vector3(),placementRayBox=new THREE.Box3();
function worldRaycast(ox,oy,oz,dx,dy,dz,max){placementRay.origin.set(ox,oy,oz);placementRay.direction.set(dx,dy,dz);let x=Math.floor(ox),y=Math.floor(oy),z=Math.floor(oz);const sx=dx>0?1:-1,sy=dy>0?1:-1,sz=dz>0?1:-1,tdx=dx?Math.abs(1/dx):Infinity,tdy=dy?Math.abs(1/dy):Infinity,tdz=dz?Math.abs(1/dz):Infinity;let tx=dx?(dx>0?x+1-ox:ox-x)*tdx:Infinity,ty=dy?(dy>0?y+1-oy:oy-y)*tdy:Infinity,tz=dz?(dz>0?z+1-oz:oz-z)*tdz:Infinity,t=0,n=[0,0,0];
 while(t<=max){if(inB(x,y,z)&&get(x,y,z)){const v=get(x,y,z);if(isShape(v)){let best=Infinity,hit=null;for(const box of shapeBoxes(v)){placementRayBox.min.set(x+box[0],y+box[1],z+box[2]);placementRayBox.max.set(x+box[3],y+box[4],z+box[5]);const q=placementRay.intersectBox(placementRayBox,placementRayPoint);if(!q)continue;const distance=q.distanceTo(placementRay.origin);if(distance>max||distance>=best)continue;const nn=[0,0,0];let near=Infinity;for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){const face=(sign<0?placementRayBox.min:placementRayBox.max).getComponent(axis),diff=Math.abs(q.getComponent(axis)-face);if(diff<near){near=diff;nn.fill(0);nn[axis]=sign;}}best=distance;hit={x,y,z,n:nn,point:q.toArray()};}if(hit)return FK.ray(ox,oy,oz,dx,dy,dz,max,hit);}else if(n[0]||n[1]||n[2]){const point=[ox+dx*t,oy+dy*t,oz+dz*t];return FK.ray(ox,oy,oz,dx,dy,dz,max,{x,y,z,n,point});}}
 if(tx<ty&&tx<tz){x+=sx;t=tx;tx+=tdx;n=[-sx,0,0];}else if(ty<tz){y+=sy;t=ty;ty+=tdy;n=[0,-sy,0];}else{z+=sz;t=tz;tz+=tdz;n=[0,0,-sz];}}
 return FK.ray(ox,oy,oz,dx,dy,dz,max,null);}

function raycast(ox,oy,oz,dx,dy,dz,max){const h=worldRaycast(ox,oy,oz,dx,dy,dz,max);return portalSystem?portalSystem.pick(ox,oy,oz,dx,dy,dz,max,h):h;}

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
const _pm = new THREE.Matrix4(), printInst = {};let doorRenderRevision=0;
const printGroupKey=(type,k)=>type+':'+(Math.floor((k%W)/CS)+Math.floor((Math.floor(k/W)%D)/CS)*NCX);
function printAdd(type, k, x, y, z) { /* One instanced batch per print type per chunk; far batches detach independently. */
  const group=printGroupKey(type,k);let p=printInst[group];if(!p)p=printInst[group]={mesh:null,keys:[],idx:new Map(),cap:0,part:DoorKit.part(type),chunk:Math.floor(z/CS)*NCX+Math.floor(x/CS)};
  if (p.keys.length >= p.cap) { const cap = Math.max(8, p.cap * 2), m = new THREE.InstancedMesh(p.part.g, p.part.mat, cap); m.frustumCulled = false;
    if (p.mesh) { for (let i = 0; i < p.keys.length; i++) { p.mesh.getMatrixAt(i, _pm); m.setMatrixAt(i, _pm); } scene.remove(p.mesh); p.mesh.dispose(); } p.mesh = m; p.cap = cap; scene.add(m); }
  const i = p.keys.length; _pm.makeTranslation(x + .5, y, z + .5); p.mesh.setMatrixAt(i, _pm); p.keys.push(k); p.idx.set(k, i); p.mesh.count = p.keys.length; p.mesh.instanceMatrix.needsUpdate = true;
}
function printDel(k, type) {
  const p = printInst[printGroupKey(type,k)]; if (!p || !p.idx.has(k)) return; const i = p.idx.get(k), last = p.keys.length - 1;
  if (i !== last) { p.mesh.getMatrixAt(last, _pm); p.mesh.setMatrixAt(i, _pm); const lk = p.keys[last]; p.keys[i] = lk; p.idx.set(lk, i); }
  p.keys.pop(); p.idx.delete(k); p.mesh.count = p.keys.length; p.mesh.instanceMatrix.needsUpdate = true;if(!p.keys.length){scene.remove(p.mesh);p.mesh.dispose();delete printInst[printGroupKey(type,k)];}
}
function dropDoor(k, d) {doorRenderRevision++; if (d.print) printDel(k, d.type); else scene.remove(d.root); doorMeshes.delete(k); }
function doorSync(x, y, z, quiet) {doorRenderRevision++;
  const k = I(x, y, z), b = world[k], have = doorMeshes.get(k);
  if (b >= DOOR0 && !((b - DOOR0) & 1)) {
    const v = b - DOOR0, type = v >> 4, dir = (v >> 2) & 3, open = (v >> 1) & 1, d = dk(type), c = d.border !== undefined ? borderConn(x, y, z) : null, sig = c ? c.join() : '';
    if(have&&have.type===type&&have.dir===dir&&have.sig===sig){have.open=open;if(have._renderZone!==1)for(const leaf of have.leaves)leaf.g.rotation.y=open?leaf.ang:0;return;}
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
function syncAllDoors() {doorRenderRevision++;
  doorMeshes.forEach(d => { if (!d.print) scene.remove(d.root); }); doorMeshes.clear(); Object.keys(printInst).forEach(t => { if(printInst[t].mesh){scene.remove(printInst[t].mesh);printInst[t].mesh.dispose();} delete printInst[t]; }); if (!window.DoorKit) return;
  for (let k = 0; k < world.length; k++) { const b = world[k]; if (b >= DOOR0 && !((b - DOOR0) & 1)) { const x = k % W, z = Math.floor(k / W) % D, y = Math.floor(k / (W * D)); doorSync(x, y, z, true); } }
}
function doorAnim(dt) { const now = performance.now() / 1000; doorMeshes.forEach(d => {if(d._renderZone!==undefined&&d._renderZone!==1)return; d.leaves.forEach(l => { const t = d.open ? l.ang : 0, c = l.g.rotation.y; if (c !== t) l.g.rotation.y = Math.abs(t - c) < .01 ? t : c + (t - c) * Math.min(1, 14 * dt); }); if (d.glow) { const g = dk(d.type).glow, t = now * 1 + d.ph, f = g.f ? 1 + .08 * Math.sin(t * 11) + .05 * Math.sin(t * 23.7 + 1.3) : 1; d.glow.scale.setScalar(g.r * 2 * f); } }); }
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
function placeShape(x,y,z,item,h){const c=(item-SHAPEI)>>1,kind=(item-SHAPEI)&1,fx=-Math.sin(P.yaw),fz=-Math.cos(P.yaw),dir=Math.abs(fx)>Math.abs(fz)?(fx>0?1:3):(fz>0?0:2);let upper=false;
 if(!kind&&h){const old=get(h.x,h.y,h.z);if(h.n[1]===-1&&isUpperSlab(old)){x=h.x;y=h.y;z=h.z;upper=false;}else if(h.n[1]===1&&isShape(old)&&!isUpperSlab(old)&&!isDoubleSlab(old)&&!((old-SHAPE0)&4)){x=h.x;y=h.y;z=h.z;upper=true;}else if(h.n[1]===-1)upper=true;else if(h.n[1]===0&&h.point)upper=h.point[1]-Math.floor(h.point[1])>=.5;}
 if(!inB(x,y,z)||y<1)return;const old=get(x,y,z);let id=kind?SHAPE0+c*8+4+dir:upper?UPPER0+c*8:SHAPE0+c*8;
 if(old){const lower=isShape(old)&&!isUpperSlab(old)&&!isDoubleSlab(old)&&!((old-SHAPE0)&4);if(!kind&&lower&&upper)id=DOUBLE0+shapeColor(old)*15+c;else if(!kind&&isUpperSlab(old)&&!upper)id=DOUBLE0+c*15+shapeColor(old);else return;}
 const parts=cellPlacementParts(x,y,z,kind?SHAPE0+c*8+4+dir:upper?UPPER0+c*8:SHAPE0+c*8);if(!placementSpaceFree(parts,null,new Set([I(x,y,z)])))return;
 world[I(x,y,z)]=id;const hit=collides(P.x,P.y,P.z);world[I(x,y,z)]=old;if(hit)return;setBlock(x,y,z,id);}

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
    if (!inB(cx, y + k, cz) || y < 1 || world[I(cx, y + k, cz)]) return;
  }
  for(const [cx,cz,t]of cells){const candidate=DoorKit.make(THREE,t);candidate.root.position.set(cx+.5,y,cz+.5);candidate.root.rotation.y=dir*Math.PI/2;if(d.mount==='wall'){candidate.root.position.x-=.5*Math.sin(dir*Math.PI/2);candidate.root.position.z-=.5*Math.cos(dir*Math.PI/2);candidate.root.position.y+=.15;}else if(d.mount==='ceiling')candidate.root.position.y+=1;if(!placementSpaceFree(PV.rootParts(candidate.root),null))return;}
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
  if (lk.q.length) { lk.q.shift(); lk.qset.delete(I(nxt.x, nxt.y, nxt.z)); if (!nxt.furniture && !world[I(nxt.x, nxt.y, nxt.z)]) return; } else lk.lock = null; /* resting finger: dig on, a new layer is fine */
  act('break', nxt); lk.last = now; try { navigator.vibrate && navigator.vibrate(8); } catch (e) {}
}
function act(kind, h) {
  if (car.on) return;
  h = h || target(); if (!h) return;
  if(h.portal!==undefined){if(kind==='break')portalSystem.remove(h.portal);return;}
  if(kind==='place'&&hot[sel]===4900){portalSystem.place(h,P.yaw);return;}
  if(h.furniture){if(kind==='break'){const m=FK.instances.get(h.furniture);if(m&&m.root===carMesh){carMesh=null;car.on=false;syncDriveUI();}FK.remove(h.furniture);return;}const m=FK.instances.get(h.furniture);if(hot[sel]>=NEW0&&!(m&&m.clips.length&&hot[sel]===NEW0+m.type)){FK.place(hot[sel],h,P);return;}if(m&&m.clips.length){FK.toggle(h.furniture);return;}if(!h.point)return;}
  if(kind==='place' && hot[sel]>=NEW0){FK.place(hot[sel],h,P);return;}
  const hv = world[I(h.x, h.y, h.z)];
  if (hv >= DOOR0) { if (kind === 'break') { removeDoor(h.x, h.y, h.z); return; } const kd = dk((hv - DOOR0) >> 4).kind; if (kd === 'light') return; if (kd !== 'fence' && kd !== 'window' && kd !== 'print') { toggleDoor(h.x, h.y, h.z); return; } }
  if (kind === 'break') { if(h.y>0){let remaining=0;if(isDoubleSlab(hv)){const lower=Math.floor((hv-DOUBLE0)/15),upper=(hv-DOUBLE0)%15;remaining=(h.point?h.point[1]-h.y>=.5:h.n[1]>=0)?SHAPE0+lower*8:UPPER0+upper*8;}setBlock(h.x,h.y,h.z,remaining);}return;}
  const x = h.x + h.n[0], y = h.y + h.n[1], z = h.z + h.n[2];
  if (hot[sel] >= SHAPEI && hot[sel] < SHAPEI + 100) { placeShape(x, y, z, hot[sel],h); return; }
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
  if (y >= 0 && isShape(world[I(xi, y, zi)])) return y + shapeTop(world[I(xi,y,zi)]);
  return y + 1;
}
const carPts = []; for (const a of [-1.4, -.7, 0, .7, 1.4]) for (const b of [-2.3, -1.5, -.75, 0, .75, 1.5, 2.3]) carPts.push([a, b]);
function carPt(x, z, h, a, b) { return [x + a * Math.cos(h) + b * Math.sin(h), z - a * Math.sin(h) + b * Math.cos(h)]; }
/* how much the car must be lifted to stand on the highest block under its footprint (null = blocked: too high or water) */
function carNeed(x, z, h, y) {
  const ex=Math.abs(CAR_HW*Math.cos(h))+Math.abs(CAR_HL*Math.sin(h)),ez=Math.abs(CAR_HW*Math.sin(h))+Math.abs(CAR_HL*Math.cos(h));
  if(!FK.free(new THREE.Box3(new THREE.Vector3(x-ex,y+.12,z-ez),new THREE.Vector3(x+ex,y+CAR_H,z+ez)),activeTruck?activeTruck.id:null,true))return null;
  if(vehicleContact(x,z,h,y))return null;
  const c = Math.cos(h), s = Math.sin(h), hx = Math.abs(CAR_HW * c) + Math.abs(CAR_HL * s) + .5, hz = Math.abs(CAR_HW * s) + Math.abs(CAR_HL * c) + .5; let need = -99;
  for (let cz = Math.floor(z - hz); cz <= Math.floor(z + hz); cz++) for (let cx = Math.floor(x - hx); cx <= Math.floor(x + hx); cx++) {
    if (!cellHitsCarBox(cx, cz, x, z, h, .03)) continue;
    const top = colTop(cx + .5, cz + .5, y + CAR_H + .45); if (top < SEA + 1.2 || top - y > 1.1) return null; if (top - y > need) need = top - y;
  }
  return need;
}
function carFree(x,z,h,y){if(vehicleSim)return vehicleSim.canPlace(carMesh,x,y,z,h);const n=carNeed(x,z,h,y);return n!==null&&n<=.3;}
const currentDriveState={},wantedCamera=new THREE.Vector3();let hudText='';
function syncVehicleState(){if(!vehicleSim||!carMesh)return;const state=vehicleSim.state(carMesh,currentDriveState);if(state)Object.assign(car,state);if(car.on){P.x=car.x;P.y=car.y;P.z=car.z;P.vx=P.vy=P.vz=0;}const hud=$('vehicleTelemetry');if(hud&&state){const speed=Math.round(Math.hypot(state.vx,state.vz)*3.6),phase=state.grounded?(Math.abs(state.p)>.065?(state.p>0?'CLIMB':'DESCEND'):'GROUND'):'AIRBORNE',text='<b>'+speed+'</b> km/h <span>'+phase+' · '+(state.mass/1000).toFixed(2)+' t</span>';if(text!==hudText){hud.innerHTML=text;hudText=text;}}}

function driveStep(dt){if(!vehicleSim)return;const f=Math.max(-1,Math.min(1,(keys.KeyW?1:0)-(keys.KeyS?1:0)+joyV.f+(gasH?1:0)-(brkH?1:0))),s=Math.max(-1,Math.min(1,(keys.KeyD?1:0)-(keys.KeyA?1:0)+joyV.s+(rgtH?1:0)-(lftH?1:0)));vehicleSim.update(dt,{forward:f,steer:s,brake:jumpHeld||keys.Space});syncVehicleState();}

function unstickCar(){if(vehicleSim){vehicleSim.reset(carMesh);syncVehicleState();if(activeTruck)FK.persist();camNeedsSnap=true;return;}
 const x=VX+19.5,z=VZ+.5,y=colTop(x,z,H-1);Object.assign(car,{x,y,z,v:0,p:0,stuck:0});if(carMesh){carMesh.position.set(x,y,z);carMesh.rotation.set(0,car.h,0);}}
function chaseCam(dt){const d=8.3+Math.abs(car.v)*.15,cx=car.x+Math.sin(car.h)*d,cz=car.z+Math.cos(car.h)*d,cy=Math.max(car.y+(activeTruck&&activeTruck.entry.profile?activeTruck.entry.profile.cam:activeTruck&&!activeTruck.entry.legacyCar?5.2:4.3),colTop(cx,cz,car.y+12)+1.25),wanted=wantedCamera.set(cx,cy,cz);if(camNeedsSnap){camera.position.copy(wanted);camNeedsSnap=false}else camera.position.lerp(wanted,1-Math.exp(-6*dt));camera.lookAt(car.x-Math.sin(car.h)*1.4,car.y+1.25,car.z-Math.cos(car.h)*1.4);}

function originalToggleDrive() {
  if (!carMesh || !playing) return;
  if (!car.on) {
    chooseNearbyVehicle();
    if (Math.hypot(P.x - car.x, P.z - car.z) > 5) return;
    if (!carFree(car.x, car.z, car.h, car.y)) unstickCar();
    car.on = true; camNeedsSnap=true;if(vehicleSim)vehicleSim.setDriver(carMesh); P.fly = false; syncFly(); hold = null; syncDriveUI();
  } else {
    car.on = false; if(vehicleSim)vehicleSim.setDriver(null); if(activeTruck)FK.persist(); else if(primaryCar)primaryCar.state={...car}; gasH = brkH = lftH = rgtH = false; syncDriveUI();
    for (const sd of [2.8, -2.8, 3.8, -3.8]) {
      const [px, pz] = carPt(car.x, car.z, car.h, sd, 0), y = colTop(px, pz, car.y + 4);
      if (!collides(px, y + .01, pz)) { Object.assign(P, { x: px, y: y + .01, z: pz, yaw: car.h }); return; }
    }
    Object.assign(P, { x: car.x, y: car.y + 3.5, z: car.z, yaw: car.h });
  }
}
function toggleDrive(){const wasOn=car.on;originalToggleDrive();raceDriveTransition(wasOn);}
const selectedState={};
function chooseNearbyVehicle(){if(car.on)return;const list=vehicleBodies();let best=null,bestD=Infinity;for(let i=0;i<list.length;i++){const item=list[i],p=item.mesh.position,dx=P.x-p.x,dz=P.z-p.z,d2=dx*dx+dz*dz;if(d2<bestD){bestD=d2;best=item;}}if(!best)return;if(best.mesh!==carMesh){if(carMesh===primaryCar?.mesh)primaryCar.state={...car};carMesh=best.mesh;activeTruck=best.model;const profile=vehicleProfile(activeTruck);CAR_HW=profile.hw;CAR_HL=profile.hl;CAR_H=profile.height;}const state=vehicleSim?vehicleSim.state(carMesh,selectedState):null;if(state)Object.assign(car,state);else Object.assign(car,{x:carMesh.position.x,y:carMesh.position.y,z:carMesh.position.z,h:carMesh.rotation.y});car.on=false;}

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
  if(racePhase==='countdown'&&racePausedAt){raceDeadline+=performance.now()-racePausedAt;racePausedAt=0;}
  playing = true; overlay.hidden = true; $('btnStart').textContent = 'Resume';
  try { if (!isTouch) { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } } catch (e) {}
  try { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {}); } catch (e) {}
}
function pause() { if(playing&&racePhase==='countdown')racePausedAt=performance.now();playing = false; resetAllTouch(); joyBase.style.display = 'none'; overlay.hidden = false; try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) {} }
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
  if(vehicleSim)vehicleSim.setDriver(null);FK.clear();activeTruck=null;
  edits.clear(); try { localStorage.removeItem(KEY); } catch (x) {} generate(); computeLightAll(); rebuildAll(); syncAllDoors(); spawn(); placeCar(); for(const c of raceChunks.values()){c.mask.fill(255);c.texture.needsUpdate=true;} raceSetupCars();
});

/* ---------- main loop ---------- */
/* ---------- day and night ---------- */
const TOD = { mode: 'auto', t: .12 }; try { const m = localStorage.getItem('opencraft.race.v12.time'); if (m === 'day' || m === 'night' || m === 'auto') TOD.mode = m; if (m === 'night') TOD.t = .75; else if (m === 'day') TOD.t = .25; } catch (e) {}
const sunMesh = new THREE.Sprite(new THREE.SpriteMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 4, 32, 32, 32); r.addColorStop(0, 'rgba(255,250,220,1)'); r.addColorStop(.35, 'rgba(255,230,150,1)'); r.addColorStop(.42, 'rgba(255,210,110,.45)'); r.addColorStop(1, 'rgba(255,190,90,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })(), fog: false, depthWrite: false, transparent: true }));
const moonMesh = new THREE.Sprite(new THREE.SpriteMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = 'rgba(225,232,255,1)'; g.beginPath(); g.arc(32, 32, 20, 0, 7); g.fill(); g.fillStyle = 'rgba(185,195,230,.55)'; for (const [x, y, r] of [[26, 26, 5], [38, 36, 4], [30, 42, 3], [40, 24, 3]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } const gl = g.createRadialGradient(32, 32, 18, 32, 32, 32); gl.addColorStop(0, 'rgba(200,215,255,.35)'); gl.addColorStop(1, 'rgba(200,215,255,0)'); g.fillStyle = gl; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })(), fog: false, depthWrite: false, transparent: true }));
sunMesh.scale.setScalar(26); moonMesh.scale.setScalar(20); scene.add(sunMesh, moonMesh);
const starGeo = new THREE.BufferGeometry(), starPos = []; { const r = mulberry(11); for (let i = 0; i < 420; i++) { const u = r() * 2 - 1, a = r() * 6.2832, k = Math.sqrt(1 - u * u); starPos.push(Math.cos(a) * k * 175, Math.abs(u) * 175 * .98 + 6, Math.sin(a) * k * 175); } }
starGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(starPos), 3));
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false })); scene.add(stars);
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
let nightNow = 0;const oldAmbient=[-1,-1,-1];
function updateSky(dt) {
  if (TOD.mode === 'auto') TOD.t = (TOD.t + dt / 600) % 1; /* a whole day takes 10 minutes */
  else { let d = (TOD.mode === 'day' ? .25 : .75) - TOD.t; d -= Math.round(d); TOD.t = (TOD.t + d * Math.min(1, dt * 1.4) + 1) % 1; }
  const a = TOD.t * 6.2832, elev = Math.sin(a), day = sm(-.14, .22, elev), tw = Math.exp(-Math.pow(elev / .16, 2)); nightNow = 1 - day;
  const ar = mix(.17, 1, day) * (1 + .04 * tw), ag = mix(.21, 1, day) * (1 - .1 * tw * day), ab = mix(.36, 1, day) * (1 - .26 * tw * day);
  ambU.value.set(Math.min(1, ar), ag, ab);
  let r = mix(.02, .557, day), g = mix(.035, .788, day), b = mix(.1, 1, day); const k = tw * .6 * (.3 + .7 * day); r = mix(r, 1, k); g = mix(g, .55, k); b = mix(b, .3, k);
  if (uw) { r = .165 * ar; g = .37 * ag; b = .66 * ab; }
  scene.background.setRGB(r, g, b); scene.fog.color.setRGB(r, g, b); FK.fillLights(hlU, camera.position, nightNow);
  const cp = camera.position, dx = Math.cos(a), dy = Math.sin(a);
  sunMesh.position.set(cp.x + dx * 150, cp.y + dy * 150, cp.z + .3 * 150); moonMesh.position.set(cp.x - dx * 150, cp.y - dy * 150, cp.z - .3 * 150);
  sunMesh.visible = dy > -.12 && !uw; moonMesh.visible = dy < .12 && !uw; stars.position.copy(cp); stars.material.opacity = uw ? 0 : Math.max(0, Math.min(1, (nightNow - .45) * 2.2));
  cmat.color.setRGB(mix(.22, 1, day) * (1 + .03 * tw), mix(.25, 1, day) * (1 - .12 * tw * day), mix(.4, 1, day) * (1 - .3 * tw * day));
  water.material.color.setRGB(.227 * ar, .471 * ag, .788 * ab);
  if(Math.abs(oldAmbient[0]-ar)+Math.abs(oldAmbient[1]-ag)+Math.abs(oldAmbient[2]-ab)>.004){oldAmbient[0]=ar;oldAmbient[1]=ag;oldAmbient[2]=ab;if(window.DoorKit)DoorKit.ambient(ar,ag,ab,nightNow);FK.ambient(ar,ag,ab);} if (carMesh&&carMesh.material) carMesh.material.color.setRGB(ar, ag, ab);
}
$('btnTime').addEventListener('click', () => { TOD.mode = TOD.mode === 'auto' ? 'day' : TOD.mode === 'day' ? 'night' : 'auto'; try { localStorage.setItem('opencraft.race.v12.time', TOD.mode); } catch (e) {} $('btnTime').textContent = 'Time: ' + (TOD.mode === 'auto' ? 'Auto' : TOD.mode === 'day' ? 'Day' : 'Night'); });
$('btnTime').textContent = 'Time: ' + (TOD.mode === 'auto' ? 'Auto' : TOD.mode === 'day' ? 'Day' : 'Night');
/* Racing world feature: uses the original game engine and the supplied chunked track. */
const raceMeta=window.RACE_TRACK_META;
function raceDecode(s){const t=atob(s),a=new Uint8Array(t.length);for(let i=0;i<t.length;i++)a[i]=t.charCodeAt(i);return a;}
const raceHeights=raceDecode(raceMeta.height),raceRoad=raceDecode(raceMeta.mask),raceRoute=raceMeta.path,raceLengths=[0];
for(let i=1;i<raceRoute.length;i++)raceLengths.push(raceLengths[i-1]+Math.hypot(raceRoute[i][0]-raceRoute[i-1][0],raceRoute[i][1]-raceRoute[i-1][1]));
const raceLength=raceLengths[raceLengths.length-1],raceChunks=new Map(),racePending=new Map();
function raceBase(x,y,z){if(!inB(x,y,z))return 0;const h=raceHeights[z*W+x];return y<h?(y===0?BEDROCK:(raceRoad[z*W+x]?STONE:SAND)):0;}
function raceAt(d){d=Math.max(0,Math.min(raceLength,d));let a=0,b=raceLengths.length-1;while(a+1<b){const m=(a+b)>>1;if(raceLengths[m]<d)a=m;else b=m;}const p=raceRoute[a],q=raceRoute[Math.min(a+1,raceRoute.length-1)],t=(d-raceLengths[a])/(raceLengths[Math.min(a+1,raceLengths.length-1)]-raceLengths[a]||1);return{x:p[0]+(q[0]-p[0])*t,z:p[1]+(q[1]-p[1])*t,h:Math.atan2(q[0]-p[0],q[1]-p[1])};}
function raceNearest(x,z){let best=Infinity,index=0;for(let i=0;i<raceRoute.length;i++){const p=raceRoute[i],d=(p[0]-x)**2+(p[1]-z)**2;if(d<best){best=d;index=i;}}return{distance:raceLengths[index],off:Math.sqrt(best)};}
function racePost(type,detail){try{if(parent!==window)parent.postMessage({type,...detail},'*');}catch(e){}}
function raceMaskValue(chunk,x,y,z){const xx=x-chunk.cx*32,zz=z-chunk.cz*32;if(xx<0||xx>=32||zz<0||zz>=32||y<0||y>=H)return;const k=I(x,y,z);chunk.mask[(y*32+zz)*32+xx]=edits.has(k)&&raceBase(x,y,z)!==get(x,y,z)?0:255;chunk.texture.needsUpdate=true;}
function raceUpdateMask(x,y,z){const c=raceChunks.get(Math.floor(x/32)+':'+Math.floor(z/32));if(c)raceMaskValue(c,x,y,z);}
window.registerTrackChunk=function(cx,cz,count,encoded){const key=cx+':'+cz,job=racePending.get(key);if(!job)return;try{
 const raw=raceDecode(encoded),geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(raw.buffer,0,count*3),3));geo.setAttribute('color',new THREE.BufferAttribute(new Uint8Array(raw.buffer,count*12,count*4),4,true));geo.computeVertexNormals();geo.computeBoundingSphere();
 const mask=new Uint8Array(256*192).fill(255),texture=new THREE.DataTexture(mask,256,192,THREE.LuminanceFormat);texture.magFilter=texture.minFilter=THREE.NearestFilter;texture.needsUpdate=true;
 const material=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
 material.onBeforeCompile=sh=>{sh.uniforms.raceAmbient=ambU;sh.uniforms.raceMask={value:texture};sh.uniforms.raceTile={value:new THREE.Vector2(cx*32,cz*32)};sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vRaceWorld; varying vec3 vRaceNormal;').replace('#include <begin_vertex>','#include <begin_vertex>\nvRaceWorld=(modelMatrix*vec4(position,1.0)).xyz; vRaceNormal=normal;');sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D raceMask; uniform vec2 raceTile; uniform vec3 raceAmbient; varying vec3 vRaceWorld; varying vec3 vRaceNormal;').replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nvec3 rp=vRaceWorld-vRaceNormal*0.01; vec2 localp=rp.xz-raceTile; if(localp.x<0.0||localp.y<0.0||localp.x>=32.0||localp.y>=32.0) discard; float yy=floor(rp.y); if(yy>=0.0 && yy<48.0){float ix=yy*1024.0+floor(localp.y)*32.0+floor(localp.x); vec2 uvv=vec2(mod(ix,256.0)+0.5,floor(ix/256.0)+0.5)/vec2(256.0,192.0); if(texture2D(raceMask,uvv).r<0.5) discard;}').replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb *= raceAmbient;');};
 material.customProgramCacheKey=()=> 'race-track-mask-v12';
 const mesh=new THREE.Mesh(geo,material);mesh.position.y=16;scene.add(mesh);const chunk={cx,cz,mesh,geo,material,texture,mask};raceChunks.set(key,chunk);
 edits.forEach((v,i)=>{const x=i%W,z=Math.floor(i/W)%D,y=Math.floor(i/(W*D));if(Math.floor(x/32)===cx&&Math.floor(z/32)===cz)raceMaskValue(chunk,x,y,z);});racePending.delete(key);job.resolve();
 }catch(e){racePending.delete(key);job.reject(e);}};
function raceLoad(cx,cz){const key=cx+':'+cz;if(raceChunks.has(key))return Promise.resolve();if(racePending.has(key))return racePending.get(key).promise;let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});racePending.set(key,{promise,resolve,reject});const script=document.createElement('script');script.src='js/track-chunks/'+cx+'_'+cz+'.js';script.onload=()=>script.remove();script.onerror=()=>{script.remove();racePending.delete(key);reject(Error('Could not load track section '+key));};document.head.appendChild(script);return promise;}
function raceStream(flush){const px=car.on?car.x:P.x,pz=car.on?car.z:P.z,cx=Math.max(0,Math.min(15,Math.floor(px/32))),cz=Math.max(0,Math.min(11,Math.floor(pz/32))),need=[];
 for(let z=Math.max(0,cz-2);z<=Math.min(11,cz+2);z++)for(let x=Math.max(0,cx-2);x<=Math.min(15,cx+2);x++)need.push([x,z]);need.sort((a,b)=>Math.max(Math.abs(a[0]-cx),Math.abs(a[1]-cz))-Math.max(Math.abs(b[0]-cx),Math.abs(b[1]-cz)));
 for(const [key,c]of raceChunks){if(Math.abs(c.cx-cx)>3||Math.abs(c.cz-cz)>3){scene.remove(c.mesh);c.geo.dispose();c.material.dispose();c.texture.dispose();raceChunks.delete(key);}}
 const work=need.filter(([x,z])=>!raceChunks.has(x+':'+z)&&!racePending.has(x+':'+z)).slice(0,flush?25:3).map(([x,z])=>raceLoad(x,z));if(!flush)work.forEach(p=>p.catch(e=>integrationMessage(e.message)));return Promise.all(work);}
let raceRival=null,raceActive=false,raceWinner=null,raceAiDistance=9,raceAiSpeed=0,racePhase='ready',raceDeadline=0,raceGoUntil=0,racePausedAt=0,racePreviewScene=null,racePreviewCamera=null;
function raceSetupCars(){
 const st=raceAt(9),h=st.h+Math.PI, small=primaryCar.mesh;
 small.position.set(st.x+Math.cos(st.h)*-4,16,st.z-Math.sin(st.h)*-4);small.rotation.set(0,h,0);Object.assign(car,{x:small.position.x,y:16,z:small.position.z,h,v:0,on:false});primaryCar.state={...car};
 let truck=[...FK.instances.values()].find(m=>m.id==='race-monster-truck'&&m.entry.key==='monster/blockcrusher-monster-truck.glb');
 if(!truck)truck=FK.addRecord({id:'race-monster-truck',key:'monster/blockcrusher-monster-truck.glb',position:[st.x+Math.cos(st.h)*4,16,st.z-Math.sin(st.h)*4],angle:h},true);
 else {truck.root.position.set(st.x+Math.cos(st.h)*4,16,st.z-Math.sin(st.h)*4);truck.root.rotation.set(0,h,0);}
 raceRival=truck;fleetRevision=-1;vehicleSim.setDriver(null);vehicleSim.sync();vehicleSim.teleport(small,[small.position.x,16,small.position.z],h);vehicleSim.teleport(truck.root,[truck.root.position.x,16,truck.root.position.z],h);carMesh=small;activeTruck=null;CAR_HW=1.4;CAR_HL=2.3;CAR_H=2.05;syncDriveUI();raceActive=false;raceWinner=null;racePhase='ready';raceAiSpeed=0;raceDeadline=0;raceGoUntil=0;racePausedAt=0;$('raceCountdown').hidden=true;
}
function raceDriveTransition(wasOn){
 if(!wasOn&&car.on&&racePhase==='ready'){
  raceActive=true;racePhase='countdown';raceWinner=null;raceAiSpeed=0;
  const rival=carMesh===primaryCar.mesh?raceRival.root:primaryCar.mesh;raceAiDistance=raceNearest(rival.position.x,rival.position.z).distance;
  raceDeadline=performance.now()+3000;raceGoUntil=0;$('raceCountdownNumber').textContent='3';$('raceCountdown').hidden=false;integrationMessage('Get ready to race!');
 }else if(wasOn&&!car.on&&(racePhase==='countdown'||racePhase==='racing')){
  raceActive=false;racePhase='ended';raceAiSpeed=0;$('raceCountdown').hidden=true;integrationMessage('Race ended — you left the vehicle.');
 }
}
function raceFinish(winner){if(!raceActive||racePhase!=='racing')return;raceActive=false;racePhase='finished';raceAiSpeed=0;$('raceCountdown').hidden=true;raceWinner=winner;const won=winner===carMesh;$('raceWinnerTitle').textContent=won?'You win!':'AI wins!';$('raceWinnerDetail').textContent=won?'You crossed the finish first.':'The rival crossed the finish first.';$('raceWinnerName').textContent='WINNER · '+(winner===primaryCar.mesh?'Small Car':'Monster Truck');
 racePreviewScene=new THREE.Scene();racePreviewScene.background=new THREE.Color(0x092952);racePreviewScene.add(new THREE.HemisphereLight(0xd3ecff,0x5a6380,1.3));const light=new THREE.DirectionalLight(0xffffff,1.2);light.position.set(5,9,-6);racePreviewScene.add(light);const clone=winner.clone(true);clone.visible=true;clone.position.set(0,0,0);clone.rotation.set(0,0,0);racePreviewScene.add(clone);clone.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(clone),center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3()),extent=Math.max(size.x,size.y,size.z,1);racePreviewCamera=new THREE.PerspectiveCamera(38,(app.clientWidth||innerWidth)/(app.clientHeight||innerHeight),.1,500);racePreviewCamera.position.copy(center).add(new THREE.Vector3(extent*1.35,extent*.85,-extent*1.65));racePreviewCamera.lookAt(center);$('raceResult').hidden=false;document.body.classList.add('race-results');playing=false;try{document.exitPointerLock();}catch(e){}
}
$('btnRaceRestart').addEventListener('click',()=>{if(car.on)toggleDrive();resetAllTouch();raceSetupCars();spawn();resume();integrationMessage('New race ready — choose a vehicle.');});
$('raceResultOK').addEventListener('click',()=>{$('raceResult').hidden=true;document.body.classList.remove('race-results');racePreviewScene=racePreviewCamera=null;playing=true;if(car.on)toggleDrive();integrationMessage('Race finished. Return home through a HOME portal.');});
function racePlayerCrossed(x,z){const p=raceNearest(x,z),end=raceAt(raceLength),along=(x-end.x)*Math.sin(end.h)+(z-end.z)*Math.cos(end.h);return p.distance>=raceLength-25&&p.off<14&&along>=0;}
function raceTick(dt){
 raceStream(false);if(!playing||!raceActive||!car.on)return;
 const now=performance.now();
 if(racePhase==='countdown'){
  const remaining=raceDeadline-now;
  if(remaining>0){$('raceCountdownNumber').textContent=String(Math.ceil(remaining/1000));return;}
  racePhase='racing';raceGoUntil=now+650;$('raceCountdownNumber').textContent='GO!';integrationMessage('Race started!');return;
 }
 if(raceGoUntil&&now>=raceGoUntil){raceGoUntil=0;$('raceCountdown').hidden=true;}
 if(racePhase!=='racing')return;
 if(racePlayerCrossed(car.x,car.z)){raceFinish(carMesh);return;}
 const rival=carMesh===primaryCar.mesh?raceRival.root:primaryCar.mesh;
 raceAiSpeed=Math.min(175/3.6,raceAiSpeed+17*dt);raceAiDistance=Math.min(raceLength,raceAiDistance+raceAiSpeed*dt);
 const a=raceAt(raceAiDistance),lane=rival===primaryCar.mesh?-4:4,x=a.x+Math.cos(a.h)*lane,z=a.z-Math.sin(a.h)*lane;
 vehicleSim.teleport(rival,[x,colTop(x,z,H-1),z],a.h+Math.PI);
 if(raceAiDistance>=raceLength-1)raceFinish(rival);
}

let last = performance.now(), fN = 0, fT = 0, lowRuns = 0, warm = 3, uw = false;
function frame(now) {
  requestAnimationFrame(frame);
  if(travelActive){last=now;return;}
  const raw = (now - last) / 1000, dt = Math.min(.05, raw); last = now;
  if (playing) { if(car.on){if(racePhase!=='countdown')driveStep(dt);}else{physics(dt);if(vehicleSim)vehicleSim.update(dt,null);} if (hold && now > hold.next) { act(hold.k); hold.next = now + 180; } }
  raceTick(dt);
  if (car.on) chaseCam(dt); else { camera.position.set(P.x, P.y + EYE, P.z); camera.rotation.set(P.pitch, P.yaw, 0); }
  if(!car.on)chooseNearbyVehicle();
  { const near = !!carMesh && Math.hypot(P.x - car.x, P.z - car.z) < 5 && Math.abs(P.y - car.y) < 4, show = playing && (car.on || near); if (drvBtn.hidden === show) drvBtn.hidden = !show; const lb = car.on ? 'Exit' : 'Drive'; if (drvBtn.dataset.l !== lb) { drvBtn.dataset.l = lb; drvBtn.textContent = lb; } }
  if(dirty.size){dirty.forEach(k=>renderZones.invalidate(k));dirty.clear();}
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
  const under = false;
  if (under !== uw) { uw = under; scene.fog.near = under ? 1 : 72; scene.fog.far = under ? 26 : 128; }
  renderZones.update(camera,now);renderZones.process(4,2);syncRenderObjects(now);
  doorAnim(dt); if(playing)FK.update(dt,P); updateSky(dt);
  if(portalSystem)portalSystem.update(now,playing&&!car.on);
  renderer.render(racePreviewScene||scene, racePreviewCamera||camera);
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
async function begin(){try{
 NAMEOF[4900]='Home Portal';boot.set(63,'Preparing inventory','Restoring your saved furniture and hotbar…');await paint();FK.init(scene,{message:integrationMessage,free:furnitureSpaceFree});buildHotbar();buildBag();loadEdits();
 boot.set(66,'Building your world','Terrain and saved block changes');await paint();generate();applyEdits();
 boot.set(70,'Preparing light','Day/night and placed lights');await paint();computeLightAll();
 syncAllDoors();spawn();placeCar();
 NAMEOF[4900]='Home Portal';portalSystem=WorldPortals.create(THREE,{scene,player:P,message:integrationMessage,persist:()=>{FK.persist();try{localStorage.setItem(KEY,JSON.stringify(Array.from(edits)));}catch(e){}},suspend:on=>{travelActive=on;resetAllTouch();if(on){playing=false;try{document.exitPointerLock();}catch(e){}}else{playing=true;overlay.hidden=true;placeJoy();}},clear:(x,y,z,yaw)=>{const ex=Math.abs(Math.cos(yaw))*1.9+Math.abs(Math.sin(yaw))*.6,ez=Math.abs(Math.sin(yaw))*1.9+Math.abs(Math.cos(yaw))*.6;return placementSpaceFree(PV.boxParts(new THREE.Box3(new THREE.Vector3(x-ex,y,z-ez),new THREE.Vector3(x+ex,y+5,z+ez))),null);}});selectSlot(0);nameEl.classList.remove('on');camera.position.set(P.x,P.y+EYE,P.z);camera.rotation.set(P.pitch,P.yaw,0);camera.updateMatrixWorld(true);
 coarseTerrain=CoarseTerrain.create(THREE,{world,width:W,depth:D,height:H,chunkSize:CS,normalise:v=>v>=DOOR0?0:v,color:lodColor,light:(x,y,z)=>blight[I(x,y,z)]/15});
 renderZones=RenderZones.create(THREE,{width:W,depth:D,height:H,chunkSize:CS,range:80,farRange:128,buildLod,releaseLod,visibleLod:(k,v)=>{if(lodChunks[k])lodChunks[k].visible=v;},lodBytes,build:k=>rebuild(k%NCX,Math.floor(k/NCX)),release:releaseChunk,visible:(k,v)=>{if(chunks[k])chunks[k].visible=v;},bytes:chunkBytes});renderZones.update(camera,performance.now(),true);const initialNeeded=renderZones.pending;let completed=0;
 while(renderZones.pending){completed+=renderZones.process(6,2);boot.set(72+completed/Math.max(1,initialNeeded)*19,'Preparing your render zones',completed+' / '+initialNeeded+' full-detail, ready margin and far LOD meshes');await paint();}dirty.clear();syncRenderObjects(performance.now(),true);

 boot.set(92,'Caching terrain physics','Build once; only edited columns update later');await paint();vehicleTerrain=VehicleTerrain.create({width:W,depth:D,height:H,world,shape0:SHAPE0,door0:DOOR0,leaves:LEAVES,shapeBoxes});vehicleTerrain.rebuild();
 vehicleSim=VehiclePhysics.create(THREE,{terrain:vehicleTerrain,fleetVersion:()=>FK.revision,bodies:vehicleBodies,top:colTop,width:W,depth:D,height:H,sea:SEA,furnitureFree:(box,id)=>FK.free(box,id,true),save:()=>FK.persist()});vehicleSim.sync();
 raceSetupCars(); racePost('oc-race-progress',{progress:90,detail:'Loading the racing track…'}); await raceStream(true);
 boot.set(96,'Warming up graphics','Reusing loaded meshes, textures and shaders');await paint();camera.position.set(P.x,P.y+EYE,P.z);camera.rotation.set(P.pitch,P.yaw,0);renderZones.update(camera,performance.now(),true);syncRenderObjects(performance.now(),true);renderer.compile(scene,camera);renderer.render(scene,camera);await paint();
 addEventListener('pagehide',()=>{try{renderer.dispose();renderer.forceContextLoss();}catch(e){}FK.persist();try{localStorage.setItem(KEY,JSON.stringify(Array.from(edits)));}catch(e){}});$('btnStart').disabled=false;$('err').style.color='#2d6b47';$('err').textContent='Ready · 37 items · four render zones active';
 window.OpenCraftIntegration={ready:true,catalog:FK.defs.map((d,i)=>({id:NEW0+i,name:d.name,category:d.category})),get placedCount(){return FK.instances.size},get driving(){return car.on},get performance(){return {assets:FK.stats,placement:PlacementVolumes.stats,physics:vehicleSim.stats,terrain:vehicleTerrain.stats,zones:renderZones.stats,lod:coarseTerrain.stats,renderObjects:{...renderObjectStats},drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles}},openBag};
 if(new URLSearchParams(location.search).has('test'))Object.assign(window.OpenCraftIntegration,{race:{chunks:raceChunks,routeLength:raceLength,at:raceAt,nearest:raceNearest,get active(){return raceActive},get aiDistance(){return raceAiDistance},get aiSpeed(){return raceAiSpeed},get phase(){return racePhase},get countdownRemaining(){return Math.max(0,raceDeadline-performance.now())},get rival(){return raceRival},finish:raceFinish,crossed:racePlayerCrossed,stream:raceStream,setupCars:raceSetupCars,preview:()=>({scene:racePreviewScene,camera:racePreviewCamera})},inputState:()=>({joy:joy?joy.id:null,look:look?look.id:null,lookMode:look?look.mode||'look':null,joyF:joyV.f,joyS:joyV.s,gas:gasH,left:lftH,right:rgtH,brake:brkH,held:heldButtons.map(x=>({id:x.b.id,count:x.held.size}))}),player:P,scene,car,world,get,inB,setBlock,rebuildAll,act,hitInfo,raycast,place:(item,h)=>FK.place(item,h,P),free:furnitureSpaceFree,toggleDrive,chooseNearbyVehicle,physics,driveStep,carNeed,carFree,unstickCar,vehicleContact,vehicleBodies,boxesOverlap2D,vehicleProfile,getPrimary:()=>primaryCar,getCar:()=>carMesh,getSim:()=>vehicleSim,getTerrain:()=>vehicleTerrain,getPortals:()=>portalSystem,travelActive:()=>travelActive,getZones:()=>renderZones,getChunks:()=>chunks,getLodChunks:()=>lodChunks,getCamera:()=>camera,streamNow,doorMeshes,printInst,syncAllDoors,placementSpaceFree,cellPlacementParts,placeShape,placeDoor,shapeBoxes,shapeTop,hot,selectSlot,keys,resume,pause});
 boot.finish();resume();last=performance.now();racePost('oc-race-ready',{progress:100});requestAnimationFrame(frame);
 }catch(e){console.error(e);boot.fail(e.message);racePost('oc-race-error',{message:e.message});$('err').textContent='Could not prepare game: '+e.message;}}

const loadImg = (src, y, next) => { if (!src) return next(); const im = new Image(); im.onload = () => { atlasCv.getContext('2d').drawImage(im, 0, y); next(); }; im.onerror = next; im.src = src; };
let lastObjectZoneRevision=-1,lastObjectFurnitureRevision=-1,lastObjectDoorRevision=-1,lastObjectCull=-999;const renderObjectBox=new THREE.Box3();
const renderObjectStats={visible:0,margin:0,far:0,printBatches:0,passes:0};
function setRenderObject(root,zone,owner){if(!root)return;const previous=owner?owner._renderZone:root.userData.renderZone;if(zone!==1){if(root.parent===scene)scene.remove(root);root.visible=false;}else{if(root.parent!==scene)scene.add(root);root.visible=true;}if(owner)owner._renderZone=zone;else root.userData.renderZone=zone;return previous;}
function syncRenderObjects(now,force=false){if(!renderZones)return;if(!force&&lastObjectZoneRevision===renderZones.revision&&lastObjectFurnitureRevision===FK.revision&&lastObjectDoorRevision===doorRenderRevision&&now-lastObjectCull<100)return;
 lastObjectCull=now;lastObjectZoneRevision=renderZones.revision;lastObjectFurnitureRevision=FK.revision;lastObjectDoorRevision=doorRenderRevision;renderObjectStats.visible=renderObjectStats.margin=renderObjectStats.far=renderObjectStats.printBatches=0;renderObjectStats.passes++;
 const count=z=>{if(z===1)renderObjectStats.visible++;else if(z===2)renderObjectStats.margin++;else renderObjectStats.far++;};
 for(const m of FK.instances.values()){const zone=car.on&&m.root===carMesh?1:renderZones.classifyBox(FK.bounds(m));setRenderObject(m.root,zone,m);count(zone);}
 if(primaryCar){const zone=car.on&&carMesh===primaryCar.mesh?1:renderZones.classifyBox(renderObjectBox.setFromObject(primaryCar.mesh));setRenderObject(primaryCar.mesh,zone,null);count(zone);}
 for(const [k,d]of doorMeshes){if(d.print||!d.root)continue;const x=k%W,z=Math.floor(k/W)%D,y=Math.floor(k/(W*D));renderObjectBox.min.set(x-.8,y-.6,z-.8);renderObjectBox.max.set(x+1.8,y+2.6,z+1.8);const zone=renderZones.classifyBox(renderObjectBox),previous=setRenderObject(d.root,zone,d);if(zone===1&&previous!==1)for(const leaf of d.leaves)leaf.g.rotation.y=d.open?leaf.ang:0;count(zone);}
 for(const key in printInst){const p=printInst[key];if(!p.mesh)continue;const zone=p.keys.length?renderZones.zones[p.chunk]:0;setRenderObject(p.mesh,zone,p);renderObjectStats.printBatches++;count(zone);}
}
function streamNow(){if(!renderZones)return null;if(!car.on){camera.position.set(P.x,P.y+EYE,P.z);camera.rotation.set(P.pitch,P.yaw,0);}camera.updateMatrixWorld(true);renderZones.update(camera,performance.now(),true);syncRenderObjects(performance.now(),true);return renderZones.stats;}

function integrationMessage(text){nameEl.textContent=text;nameEl.classList.add('on');clearTimeout(nameT);nameT=setTimeout(()=>nameEl.classList.remove('on'),2600);}
const PV=window.PlacementVolumes;
function cellPlacementParts(x,y,z,v){if(isShape(v)){const list=[];for(const b of shapeBoxes(v))list.push(...PV.boxParts(new THREE.Box3(new THREE.Vector3(x+b[0],y+b[1],z+b[2]),new THREE.Vector3(x+b[3],y+b[4],z+b[5]))));return list;}if(v>=DOOR0){const base=y-((v-DOOR0)&1),d=doorMeshes.get(I(x,base,z));if(d&&!d.print&&d.root)return PV.rootParts(d.root);}return PV.boxParts(new THREE.Box3(new THREE.Vector3(x,y,z),new THREE.Vector3(x+1,y+1,z+1)));}
function placementSpaceFree(parts,except,ignoreCells){const b=PV.bounds(parts);if(b.min.x<0||b.min.z<0||b.max.x>W||b.max.z>D||b.min.y<0||b.max.y>H)return false;const playerBox=new THREE.Box3(new THREE.Vector3(P.x-PW,P.y,P.z-PW),new THREE.Vector3(P.x+PW,P.y+PH,P.z+PW));if(PV.hit(parts,PV.boxParts(playerBox)))return false;
 for(const m of FK.instances.values()){if(m.id===except||!b.intersectsBox(FK.bounds(m)))continue;if(PV.hit(parts,PV.rootParts(m.root)))return false;}
 if(primaryCar&&b.intersectsBox(new THREE.Box3().setFromObject(primaryCar.mesh))&&PV.hit(parts,PV.rootParts(primaryCar.mesh)))return false;
 for(const [key,d]of doorMeshes){if(d.print||!d.root||ignoreCells?.has(key))continue;const state=d.dir+'|'+d.sig+'|'+d.leaves.map(l=>l.g.rotation.y).join(',');if(d._placementState!==state){d._placementParts=PV.rootParts(d.root);d._placementBox=PV.bounds(d._placementParts);d._placementState=state;}if(b.intersectsBox(d._placementBox)&&PV.hit(parts,d._placementParts))return false;}
 const checked=new Set();for(let y=Math.floor(b.min.y+.001);y<=Math.floor(b.max.y-.001);y++)for(let z=Math.floor(b.min.z+.001);z<=Math.floor(b.max.z-.001);z++)for(let x=Math.floor(b.min.x+.001);x<=Math.floor(b.max.x-.001);x++){const k=I(x,y,z),v=get(x,y,z);if(!v||ignoreCells?.has(k))continue;if(v>=DOOR0&&!doorMeshes.get(k-(((v-DOOR0)&1)?W*D:0))?.print)continue;if(v>=DOOR0){const base=k-(((v-DOOR0)&1)?W*D:0);if(checked.has(base))continue;checked.add(base);}if(PV.hit(parts,cellPlacementParts(x,y,z,v)))return false;}return true;}
function furnitureSpaceFree(b,except,model){return placementSpaceFree(model?PV.rootParts(model.root):PV.boxParts(b),except);}

FK.load(THREE,(done,total,name)=>boot.set(done/total*35,'Loading models & textures',done+' / '+total+' · '+name)).then(async()=>{
 for(let i=0;i<FK.defs.length;i++){doorIcons[NEW0+i]=FK.icon(THREE,renderer,i);if(i%4===3){boot.set(35+(i+1)/FK.defs.length*10,'Preparing inventory previews',(i+1)+' / '+FK.defs.length);await paint();}}
 boot.set(46,'Loading original blocks','Offline texture atlas and original models');await paint();
 loadImg(window.EXTRA_TILES,16,()=>loadImg(P2.tiles,96,()=>loadImg(P3.tiles,P2.rows*16,()=>loadImg(P4.tiles,COLOR_TILE0,()=>{boot.set(54,'Preparing doors, lights & gates','Loading original assets once');if(!window.DoorKit||!DEFS.length){shapeIcons();return start();}DoorKit.load(THREE,async()=>{for(let i=0;i<DEFS.length;i++){doorIcons[DOORI+i]=DoorKit.icon(THREE,renderer,i);if(i%8===7){boot.set(54+(i+1)/DEFS.length*8,'Preparing original previews',(i+1)+' / '+DEFS.length);await paint();}}shapeIcons();start();});}))));
}).catch(e=>{console.error(e);boot.fail(e.message);$('err').textContent='Could not load the model pack: '+e.message;});

/* whole game is always shown landscape: on a portrait touch screen the page is rotated 90 degrees */
function layoutRot() {
  const want = isTouch && innerHeight > innerWidth; rotOn = want;
  app.classList.toggle('rot', want); app.style.width = want ? innerHeight + 'px' : ''; app.style.height = want ? innerWidth + 'px' : '';
  document.body.style.setProperty('--slotw', want ? Math.min(44, (innerHeight - 16) / 9 - 4) + 'px' : ''); resize(); placeJoy();
}
addEventListener('resize', layoutRot); addEventListener('orientationchange', () => setTimeout(layoutRot, 250)); layoutRot();

})();
