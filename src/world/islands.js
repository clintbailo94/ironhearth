import * as THREE from 'three';
import { SEA_LEVEL } from './ocean.js?v=20261223223119';

// r29 (owner #7): real-looking islands instead of cones. Each one is a small height-field terrain with eroded ridges,
// beaches, jungle, bare rock and trees, coloured per vertex with baked sunlight, then tinted for day / night / weather.
// Four kinds: volcanic peak, long jungle ridge, sandy palm cay, limestone stacks.

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function makeNoise(seed) {
  const h = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const noise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v;
  };
  const fbm = (x, y, o = 4) => { let s = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y); n += a; x = x * 2.03 + 11.3; y = y * 2.03 + 7.7; a *= 0.5; } return s / n; };
  const ridge = (x, y, o = 4) => { let s = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { const r = 1 - Math.abs(noise(x, y) * 2 - 1); s += a * r * r; n += a; x = x * 2.1 + 5.1; y = y * 2.1 + 3.3; a *= 0.5; } return s / n; };
  return { noise, fbm, ridge };
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const C = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const FOAM = C(0xf4fbff), WET = C(0xb99c6d), SAND = C(0xecd9ac), GRASS = C(0x7fa14a), JUNGLE = C(0x3f7a37), DEEP = C(0x24572e), ROCK = C(0x8d8274), DARKROCK = C(0x5d5650), LIME = C(0xcfc7b4);
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Build one island. Local X runs along the boat's track, Z is depth. Returns a geometry with vertex colours. */
export function buildIslandGeometry(kind, seed) {
  const R = rng(seed), N = makeNoise(seed & 0xffff);
  const P = {
    volcano: { lx: 84 + R() * 22, lz: 52 + R() * 10, h: 46 + R() * 16, nx: 92, nz: 56, trees: 420, palms: 34 },
    ridge: { lx: 112 + R() * 24, lz: 40 + R() * 10, h: 28 + R() * 12, nx: 112, nz: 46, trees: 520, palms: 40 },
    cay: { lx: 34 + R() * 14, lz: 20 + R() * 7, h: 3.2 + R() * 1.4, nx: 52, nz: 34, trees: 40, palms: 34 },
    stacks: { lx: 48 + R() * 16, lz: 26 + R() * 8, h: 26 + R() * 12, nx: 84, nz: 48, trees: 170, palms: 10 },
  }[kind];
  // Main summits, each a soft hill in the envelope
  const hills = [];
  if (kind === 'volcano') { hills.push([(R() - 0.5) * 0.3, 0.05, 0.62, 1]); hills.push([-0.55 + R() * 0.15, 0.1, 0.36, 0.42]); hills.push([0.5 + R() * 0.2, -0.05, 0.34, 0.36]); }
  if (kind === 'ridge') for (let i = 0; i < 5; i++) hills.push([-0.72 + i * 0.36 + (R() - 0.5) * 0.16, (R() - 0.5) * 0.3, 0.34 + R() * 0.16, 0.55 + R() * 0.5]);
  if (kind === 'stacks') for (let i = 0; i < 6; i++) hills.push([-0.75 + i * 0.29 + (R() - 0.5) * 0.14, (R() - 0.5) * 0.7, 0.13 + R() * 0.1, 0.42 + R() * 0.62]);
  const crater = kind === 'volcano' ? hills[0] : null;
  const ox = R() * 50, oz = R() * 50;
  const height = (x, z) => {
    const u = x / P.lx, v = z / P.lz;
    const warp = (N.fbm(u * 2.2 + ox, v * 2.2 + oz, 3) - 0.5) * 0.62;
    const coast = 1 - Math.hypot(u, v) + warp; // > 0 on land
    let e = 0;
    for (const [hx, hz, r, s] of hills) {
      const d = Math.hypot(u - hx, (v - hz) * 0.85) / r;
      if (kind === 'stacks') e = Math.max(e, s * smooth(1.25, 0.72, d + (N.fbm(u * 9 + ox, v * 9, 3) - 0.5) * 0.7));
      else e = Math.max(e, s * Math.exp(-d * d * 1.7)) + s * 0.12 * Math.exp(-d * d * 0.9);
    }
    const land = smooth(-0.02, 0.22, coast), er = N.ridge(u * 4.2 + ox, v * 4.2 * (P.lz / P.lx) * 1.6 + oz, 5);
    let y;
    if (kind === 'cay') y = -2.4 + smooth(-0.15, 0.34, coast) * (P.h + 2.4) + (N.fbm(u * 6, v * 6, 3) - 0.5) * 0.9 * land;
    else {
      const shelf = -3 + smooth(-0.16, 0.16, coast) * 4.6; // beach shelf
      y = shelf + land * (e * P.h * (kind === 'stacks' ? 0.86 + er * 0.22 : 0.62 + er * 0.62) + N.fbm(u * 14 + 3, v * 14, 3) * 2.2);
      if (crater) { const d = Math.hypot(u - crater[0], (v - crater[1]) * 0.85); if (d < 0.13) y -= smooth(0.13, 0.03, d) * P.h * 0.24; }
    }
    return y;
  };
  const pos = [], col = [], idx = [];
  const W = P.nx + 1, H = [], sx = (P.lx * 2.5) / P.nx, sz = (P.lz * 2.5) / P.nz;
  for (let j = 0; j <= P.nz; j++) for (let i = 0; i <= P.nx; i++) {
    const x = (i - P.nx / 2) * sx, z = (j - P.nz / 2) * sz, y = height(x, z);
    H.push(y); pos.push(x, Math.max(y, -3), z);
  }
  // Baked light: a mid-morning sun over the viewer's shoulder, with a bright cool sky fill
  const L = new THREE.Vector3(R() < 0.5 ? -0.55 : 0.55, 0.62, 0.56).normalize(), n = new THREE.Vector3();
  const nrm = (i, j) => { const a = Math.max(i - 1, 0), b = Math.min(i + 1, P.nx), c = Math.max(j - 1, 0), d = Math.min(j + 1, P.nz); return n.set(-(H[j * W + b] - H[j * W + a]) / ((b - a) * sx), 1, -(H[d * W + i] - H[c * W + i]) / ((d - c) * sz)).normalize(); };
  const lightOf = (nx, ny, nz) => { const d = nx * L.x + ny * L.y + nz * L.z, back = -nx * L.x * 0.3 + ny * L.y - nz * L.z; return 0.34 + 0.2 * ny + 0.72 * Math.max(0, d) + 0.16 * Math.max(0, back); };
  for (let j = 0; j <= P.nz; j++) for (let i = 0; i <= P.nx; i++) {
    const k = j * W + i, y = H[k], x = pos[k * 3], z = pos[k * 3 + 2], m = nrm(i, j), slope = 1 - m.y;
    const g = N.fbm(x * 0.16 + 9, z * 0.16, 3), top = y / P.h;
    let c = y < 0.55 ? mix(FOAM, WET, smooth(0.15, 0.55, y + (g - 0.5) * 0.35)) : mix(WET, SAND, smooth(0.5, 1.1, y));
    const green = smooth(1.5, 3.0, y + (g - 0.5) * 1.8);
    let veg = mix(GRASS, JUNGLE, smooth(0.32, 0.62, g)); veg = mix(veg, DEEP, smooth(0.45, 0.8, N.fbm(x * 0.07, z * 0.07 + 4, 3)) * 0.8);
    c = mix(c, veg, green);
    const stone = kind === 'stacks' ? LIME : mix(ROCK, DARKROCK, N.fbm(x * 0.1, y * 0.5, 2));
    c = mix(c, stone, smooth(kind === 'stacks' ? 0.3 : 0.42, kind === 'stacks' ? 0.55 : 0.66, slope + (g - 0.5) * 0.22) * smooth(1.2, 2.6, y));
    if (kind === 'volcano') c = mix(c, mix(DARKROCK, ROCK, g), smooth(0.7, 0.95, top + (g - 0.5) * 0.3) * 0.9);
    if (kind !== 'cay') { const strata = 0.92 + 0.12 * Math.sin(y * 1.7 + g * 5); if (slope > 0.4) c = c.map((q) => q * strata); }
    const lit = lightOf(m.x, m.y, m.z) * (0.9 + g * 0.2);
    col.push(c[0] * lit, c[1] * lit, c[2] * lit);
  }
  for (let j = 0; j < P.nz; j++) for (let i = 0; i < P.nx; i++) {
    const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
    if (Math.max(H[a], H[b], H[c], H[d]) < -1.4) continue; // nothing under the sea
    if ((i + j) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b);
  }
  // Trees: rounded jungle crowns and leaning palms, all in the same mesh
  const tri = (a, b, c, color) => {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    n.set(e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]).normalize(); if (n.y < 0) n.negate();
    const l = lightOf(n.x, n.y, n.z), o = pos.length / 3; pos.push(...a, ...b, ...c); for (let q = 0; q < 3; q++) col.push(color[0] * l, color[1] * l, color[2] * l); idx.push(o, o + 1, o + 2);
  };
  const ico = new THREE.IcosahedronGeometry(1, 0).toNonIndexed().attributes.position;
  const slopeAt = (x, z) => Math.hypot(height(x + 1, z) - height(x - 1, z), height(x, z + 1) - height(x, z - 1)) / 2;
  let placed = 0;
  for (let t = 0; t < P.trees * 6 && placed < P.trees; t++) {
    const x = (R() * 2 - 1) * P.lx * 1.1, z = (R() * 2 - 1) * P.lz * 1.1, y = height(x, z);
    if (y < 2.6 || y > P.h * (kind === 'volcano' ? 0.72 : 1.4) || slopeAt(x, z) > (kind === 'stacks' ? 1.6 : 1.15)) continue;
    // Sit in the lowest ground nearby, so nothing floats on a sharp ridge line
    const gy = Math.min(y, height(x + 1.3, z), height(x - 1.3, z), height(x, z + 1.3), height(x, z - 1.3));
    placed++; const r = 1.0 + R() * 1.5, f = 0.7 + R() * 0.5, cc = mix(mix(JUNGLE, DEEP, R()), GRASS, R() * 0.35), tw = R() * 6.28, ca = Math.cos(tw), sa = Math.sin(tw), v = [];
    for (let q = 0; q < ico.count; q++) { const a = ico.getX(q) * r, b = ico.getY(q) * r * f, c = ico.getZ(q) * r; v.push([x + a * ca - c * sa, gy + r * 0.3 + b, z + a * sa + c * ca]); }
    for (let q = 0; q < v.length; q += 3) tri(v[q], v[q + 1], v[q + 2], cc);
  }
  placed = 0;
  for (let t = 0; t < P.palms * 14 && placed < P.palms; t++) {
    const x = (R() * 2 - 1) * P.lx * 1.15, z = (R() * 2 - 1) * P.lz * 1.15, y = height(x, z);
    if (y < 1.05 || y > 3.6 || slopeAt(x, z) > 0.8) continue;
    placed++; const h = 5 + R() * 3.4, lean = R() * 6.28, lx = Math.cos(lean) * h * 0.24, lz = Math.sin(lean) * h * 0.24, tr = C(0x8a6c48), lf = mix(C(0x4d8a38), C(0x7ba83f), R());
    const top = [x + lx, y + h, z + lz], mid = [x + lx * 0.35, y + h * 0.5, z + lz * 0.35];
    for (const [w0, w1, p, q] of [[0.24, 0.17, [x, y - 0.4, z], mid], [0.17, 0.12, mid, top]]) for (let s = 0; s < 3; s++) { const a = (s / 3) * 6.28, b = ((s + 1) / 3) * 6.28; const A = [p[0] + Math.cos(a) * w0, p[1], p[2] + Math.sin(a) * w0], B = [p[0] + Math.cos(b) * w0, p[1], p[2] + Math.sin(b) * w0], D = [q[0] + Math.cos(a) * w1, q[1], q[2] + Math.sin(a) * w1], E = [q[0] + Math.cos(b) * w1, q[1], q[2] + Math.sin(b) * w1]; tri(A, B, D, tr); tri(B, E, D, tr); }
    for (let s = 0; s < 8; s++) { const a = (s / 8) * 6.28 + R() * 0.5, len = 2.3 + R() * 0.9, dx = Math.cos(a), dz = Math.sin(a), wx = -dz * 0.36, wz = dx * 0.36; const m1 = [top[0] + dx * len * 0.55, top[1] + 0.5, top[2] + dz * len * 0.55], tip = [top[0] + dx * len, top[1] - 0.9 - R() * 0.5, top[2] + dz * len]; tri(top, [m1[0] + wx, m1[1], m1[2] + wz], [m1[0] - wx, m1[1], m1[2] - wz], lf); tri([m1[0] + wx, m1[1], m1[2] + wz], tip, [m1[0] - wx, m1[1], m1[2] - wz], lf); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
  geo.computeBoundingSphere(); geo.userData = { kind, seed, triangles: idx.length / 3 };
  return geo;
}

export class DistantIslands {
  constructor(scene, ocean = null, addLog = null) {
    this.scene = scene;
    this.ocean = ocean;
    this.addLog = addLog;
    this.islands = [];
    this.timer = 18 + Math.random() * 16; // first sighting after ~18-34 s of sailing
    this.maxActive = 2;
    this.spawnCount = 0;
    this._fwd = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._toTank = new THREE.Vector3();
    this._day = new THREE.Color(1.0, 1.0, 1.0);
    this._grey = new THREE.Color(0.46, 0.52, 0.58);
    this._night = new THREE.Color(0.035, 0.05, 0.085);
    this._golden = new THREE.Color(1.0, 0.72, 0.52);
    this._haze = new THREE.Color();
    this._col = new THREE.Color();
  }

  spawnIsland(opts = {}) {
    if (this.islands.length >= this.maxActive + 1) return null;
    const big = opts.big != null ? !!opts.big : Math.random() < 0.55;
    const kind = opts.kind || (big ? (Math.random() < 0.5 ? 'volcano' : 'ridge') : Math.random() < 0.5 ? 'cay' : 'stacks');
    const side = opts.side != null ? (opts.side < 0 ? -1 : 1) : Math.random() < 0.5 ? -1 : 1;
    const dist = opts.dist != null ? opts.dist : big ? 165 + Math.random() * 40 : 115 + Math.random() * 50;
    const fwd = opts.fwd ? opts.fwd : this._fwd.set(0, 0, -1);
    const tankPos = opts.tankPos;
    if (!tankPos) return null;

    this._right.set(-fwd.z, 0, fwd.x).normalize();
    const ahead = opts.ahead != null ? opts.ahead : 20 + Math.random() * 70; // comes up ahead, then slides past the beam
    const x = tankPos.x + this._right.x * side * dist + fwd.x * ahead;
    const z = tankPos.z + this._right.z * side * dist + fwd.z * ahead;

    const geo = buildIslandGeometry(kind, opts.seed != null ? opts.seed : (Math.random() * 1e9) | 0);
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true, transparent: true, opacity: 0, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, SEA_LEVEL - 0.1, z);
    // Long axis along the boat's track; the sunny side (local +Z) faces the boat
    mesh.rotation.y = Math.atan2(-this._right.x * side, -this._right.z * side);
    this.scene.add(mesh);

    const island = { mesh, mat, big, kind, side, age: opts.age || 0, life: (big ? 260 : 220) + Math.random() * 120, dist };
    this.islands.push(island);
    this.spawnCount++;
    if (this.addLog) {
      const what = { volcano: 'A volcanic island rises', ridge: 'A long jungle island comes up', cay: 'A little palm island comes up', stacks: 'Limestone sea stacks come up' }[kind];
      this.addLog(`${what} off the ${side < 0 ? 'port' : 'starboard'} beam.`, 'info');
    }
    return island;
  }

  _drop(i) {
    const isl = this.islands[i];
    this.scene.remove(isl.mesh);
    isl.mesh.geometry.dispose();
    isl.mat.dispose();
    this.islands.splice(i, 1);
  }

  reset() {
    for (let i = this.islands.length - 1; i >= 0; i--) this._drop(i);
    this.timer = 18 + Math.random() * 16;
  }

  update(dt, tankPos, tankFwd, weather = null, dayFraction = 0.45) {
    const wCur = typeof weather === 'string' ? weather : (weather && weather.current) || 'clear';
    const isGolden = wCur === 'sunrise' || wCur === 'sunset';
    const bright = wCur === 'summer' || wCur === 'clear' || wCur === 'heatwave';
    const sunElev = Math.sin((dayFraction - 0.25) * Math.PI * 2);
    const dayF = THREE.MathUtils.clamp((sunElev + 0.18) / 0.55, 0, 1);

    // Occasional sightings: one every ~70-165 s, at most 2 at once
    if (this.islands.length < this.maxActive && tankFwd) {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.timer = 70 + Math.random() * 95;
        this._fwd.copy(tankFwd);
        this.spawnIsland({ tankPos, fwd: this._fwd });
      }
    }

    for (let i = this.islands.length - 1; i >= 0; i--) {
      const isl = this.islands[i];
      isl.age += dt;
      this._toTank.set(tankPos.x - isl.mesh.position.x, 0, tankPos.z - isl.mesh.position.z);
      const d = this._toTank.length();
      if (isl.age >= isl.life || d > 262 || d < 50) { this._drop(i); continue; }
      // Fades in and out through the sea haze instead of popping
      const fade = Math.min(1, isl.age / 7, (isl.life - isl.age) / 7, (262 - d) / 22);
      const solid = fade >= 0.995;
      if (isl.mat.transparent === solid) { isl.mat.transparent = !solid; isl.mat.needsUpdate = true; }
      isl.mat.opacity = solid ? 1 : Math.max(0, fade);
      const base = isGolden ? this._golden : bright ? this._day : this._grey;
      this._col.copy(this._night).lerp(base, isGolden ? 1 : Math.pow(dayF, 0.8));
      if (this.scene.fog) { this._haze.copy(this.scene.fog.color); this._col.lerp(this._haze, THREE.MathUtils.clamp((d - 90) / 900, 0.02, 0.16)); }
      isl.mat.color.copy(this._col);
    }
  }
}
