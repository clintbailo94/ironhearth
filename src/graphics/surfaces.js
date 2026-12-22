import * as THREE from 'three';
import { heightCanvasToNormal } from '../textures.js?v=20261222142838';

// r30: finer surfaces for the cabin (wood veneer, bathroom tiles, teak cladding) and the step that gives every box
// soft edges and a wood grain that keeps its real size however long the part is.
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const rand = (seed) => { let r = seed; return () => (r = (r * 16807) % 2147483647) / 2147483647; };
const finish = (c, srgb = true) => {
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

/** Pale wood veneer, grain along U, one tile = 1.4 m. It is tinted by the material, so oak and walnut share it. */
export function makeVeneer(S = 1024) {
  const c = canvas(S, S), g = c.getContext('2d'), hc = canvas(S / 2, S / 2), h = hc.getContext('2d'), rnd = rand(4211);
  g.fillStyle = '#dccfc0'; g.fillRect(0, 0, S, S); h.fillStyle = '#8c8c8c'; h.fillRect(0, 0, S / 2, S / 2);
  // A line that runs along the grain and meets itself at the edges of the tile
  const wave = (ctx, y, k, amp, ph, s) => {
    ctx.beginPath();
    for (let i = 0; i <= 32; i++) { const u = i / 32, a = u * Math.PI * 2, yy = y + Math.sin(a + ph) * amp + Math.sin(a * 2 + ph * 1.7) * amp * 0.45 + Math.sin(a * k + ph * 3) * amp * 0.16; i ? ctx.lineTo(u * s, yy) : ctx.moveTo(0, yy); }
    ctx.stroke();
  };
  for (let i = 0; i < 26; i++) { // broad, soft colour bands
    g.strokeStyle = rnd() > 0.5 ? `rgba(120,88,60,${0.05 + rnd() * 0.08})` : `rgba(255,246,232,${0.06 + rnd() * 0.1})`; g.lineWidth = 16 + rnd() * 60;
    const y = rnd() * S, p = rnd() * 6.28; for (const o of [-S, 0, S]) wave(g, y + o, 3, 14, p, S);
  }
  for (let i = 0; i < 230; i++) { // fine grain
    const y = rnd() * S, p = 1.3 + (y / S) * 2.2, a = 0.05 + rnd() * 0.17, w = 0.6 + rnd() * 1.7, dark = rnd() > 0.28;
    g.strokeStyle = dark ? `rgba(92,60,36,${a})` : `rgba(255,244,226,${a * 0.8})`; g.lineWidth = w;
    for (const o of [-S, 0, S]) wave(g, y + o, 5, 11, p, S);
    if (dark && i % 2) { h.strokeStyle = `rgba(40,40,40,${a * 1.6})`; h.lineWidth = w * 0.7; for (const o of [-S / 2, 0, S / 2]) wave(h, y / 2 + o, 5, 5.5, p, S / 2); }
  }
  for (let i = 0; i < 2600; i++) { // short pores
    const x = rnd() * S, y = rnd() * S; g.fillStyle = `rgba(84,54,32,${0.05 + rnd() * 0.13})`; g.fillRect(x, y, 6 + rnd() * 26, 1);
  }
  return { map: finish(c), normal: heightCanvasToNormal(hc, 0.9, 1, 1) };
}

/** Glazed brick tiles in a half-bond, one tile of the texture = 0.6 x 0.6 m. */
export function makeMetroTiles() {
  const S = 512, c = canvas(S, S), g = c.getContext('2d'), hc = canvas(S, S), h = hc.getContext('2d'), rnd = rand(97);
  g.fillStyle = '#c9ccc8'; g.fillRect(0, 0, S, S); h.fillStyle = '#404040'; h.fillRect(0, 0, S, S);
  const tw = S / 3, th = S / 8, gap = 5;
  for (let r = 0; r < 8; r++) for (let k = -1; k < 3; k++) {
    const x = k * tw + (r % 2 ? tw / 2 : 0) + gap / 2, y = r * th + gap / 2, w = tw - gap, hh = th - gap;
    const key = (k + 3) % 3, v = [243, 238, 246, 240][(r * 5 + key * 3) % 4];
    g.fillStyle = `rgb(${v},${v + 3},${v})`; g.fillRect(x, y, w, hh);
    const lg = g.createLinearGradient(0, y, 0, y + hh); lg.addColorStop(0, 'rgba(255,255,255,.55)'); lg.addColorStop(0.25, 'rgba(255,255,255,0)'); lg.addColorStop(0.85, 'rgba(130,150,150,0)'); lg.addColorStop(1, 'rgba(110,135,135,.22)');
    g.fillStyle = lg; g.fillRect(x, y, w, hh);
    for (let b = 0; b < 5; b++) { h.fillStyle = `rgb(${110 + b * 24},${110 + b * 24},${110 + b * 24})`; h.fillRect(x + b, y + b, w - b * 2, hh - b * 2); }
  }
  void rnd;
  return { map: finish(c), normal: heightCanvasToNormal(hc, 1.5, 1, 1) };
}

/** Large stone floor tiles with soft veins, one tile of the texture = 1.2 m (four tiles of 60 cm). */
export function makeStoneTiles() {
  const S = 1024, c = canvas(S, S), g = c.getContext('2d'), hc = canvas(512, 512), h = hc.getContext('2d'), rnd = rand(733);
  h.fillStyle = '#b0b0b0'; h.fillRect(0, 0, 512, 512);
  for (let r = 0; r < 2; r++) for (let k = 0; k < 2; k++) {
    const x = k * S / 2, y = r * S / 2; g.save(); g.beginPath(); g.rect(x, y, S / 2, S / 2); g.clip();
    g.fillStyle = ['#8fa3a3', '#97aaa9', '#8a9f9f', '#93a7a5'][r * 2 + k]; g.fillRect(x, y, S / 2, S / 2);
    for (let i = 0; i < 46; i++) { const cx = x + rnd() * S / 2, cy = y + rnd() * S / 2, R = 20 + rnd() * 110, q = g.createRadialGradient(cx, cy, 0, cx, cy, R), l = rnd() > 0.5; q.addColorStop(0, l ? 'rgba(210,224,220,.13)' : 'rgba(70,92,94,.12)'); q.addColorStop(1, 'rgba(120,140,140,0)'); g.fillStyle = q; g.fillRect(x, y, S / 2, S / 2); }
    for (let i = 0; i < 6; i++) { g.strokeStyle = `rgba(236,244,240,${0.12 + rnd() * 0.24})`; g.lineWidth = 0.8 + rnd() * 1.8; let px = x + rnd() * S / 2, py = y; g.beginPath(); g.moveTo(px, py); while (py < y + S / 2) { px += (rnd() - 0.5) * 70; py += 24 + rnd() * 30; g.lineTo(px, py); } g.stroke(); }
    g.restore();
  }
  g.fillStyle = '#5f7071'; h.fillStyle = '#303030';
  for (const p of [0, S / 2]) { g.fillRect(p - 3, 0, 6, S); g.fillRect(0, p - 3, S, 6); h.fillRect(p / 2 - 2, 0, 4, 512); h.fillRect(0, p / 2 - 2, 512, 4); }
  g.fillRect(S - 3, 0, 3, S); g.fillRect(0, S - 3, S, 3);
  return { map: finish(c), normal: heightCanvasToNormal(hc, 1.1, 1, 1) };
}

/** Narrow upright boards for the outside of the cabin, one tile = 1 m. */
export function makeCladding() {
  const S = 512, c = canvas(S, S), g = c.getContext('2d'), hc = canvas(S, S), h = hc.getContext('2d'), rnd = rand(61), n = 8, w = S / n;
  for (let i = 0; i < n; i++) {
    g.fillStyle = ['#c08e57', '#c89861', '#b8864f', '#c4935b'][i % 4]; g.fillRect(i * w, 0, w, S);
    for (let k = 0; k < 13; k++) { g.fillStyle = `rgba(${rnd() > 0.4 ? '88,52,24' : '255,226,180'},${0.05 + rnd() * 0.11})`; g.fillRect(i * w + rnd() * w, 0, 0.7 + rnd() * 2.2, S); }
    g.fillStyle = 'rgba(44,26,12,.85)'; g.fillRect(i * w, 0, 3.5, S); g.fillStyle = 'rgba(255,232,196,.25)'; g.fillRect(i * w + 3.5, 0, 1.5, S);
    h.fillStyle = '#b8b8b8'; h.fillRect(i * w, 0, w, S); h.fillStyle = '#202020'; h.fillRect(i * w, 0, 5, S);
  }
  return { map: finish(c), normal: heightCanvasToNormal(hc, 1.6, 1, 1) };
}

// ---------------------------------------------------------------------------------------------------------------
// A box with small rounded edges: six faces, twelve slim edge strips and eight corners, with smooth shading over them
function softBox(w, h, d, r) {
  const X = [w / 2, h / 2, d / 2], I = [X[0] - r, X[1] - r, X[2] - r], P = [], N = [];
  const push = (p, n) => { P.push(p[0], p[1], p[2]); N.push(n[0], n[1], n[2]); };
  const vert = (s, a) => { const p = [s[0] * I[0], s[1] * I[1], s[2] * I[2]], n = [0, 0, 0]; p[a] = s[a] * X[a]; n[a] = s[a]; return [p, n]; };
  const tri = (a, b, c) => { // wind outwards
    const u = [b[0][0] - a[0][0], b[0][1] - a[0][1], b[0][2] - a[0][2]], v = [c[0][0] - a[0][0], c[0][1] - a[0][1], c[0][2] - a[0][2]];
    const cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], m = [a[1][0] + b[1][0] + c[1][0], a[1][1] + b[1][1] + c[1][1], a[1][2] + b[1][2] + c[1][2]];
    const q = cr[0] * m[0] + cr[1] * m[1] + cr[2] * m[2] < 0 ? [a, c, b] : [a, b, c]; for (const t of q) push(t[0], t[1]);
  };
  for (let a = 0; a < 3; a++) {
    const b = (a + 1) % 3, c = (a + 2) % 3;
    for (const s of [-1, 1]) { const m = (sb, sc) => { const v = [0, 0, 0]; v[a] = s; v[b] = sb; v[c] = sc; return vert(v, a); }; const q = [m(-1, -1), m(1, -1), m(1, 1), m(-1, 1)]; tri(q[0], q[1], q[2]); tri(q[0], q[2], q[3]); }
    for (const sb of [-1, 1]) for (const sc of [-1, 1]) { const m = (sa, ax) => { const v = [0, 0, 0]; v[a] = sa; v[b] = sb; v[c] = sc; return vert(v, ax); }; const q = [m(-1, b), m(1, b), m(1, c), m(-1, c)]; tri(q[0], q[1], q[2]); tri(q[0], q[2], q[3]); }
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(vert([x, y, z], 0), vert([x, y, z], 1), vert([x, y, z], 2));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  return g;
}

/**
 * Finish the parts of a model before they are merged.
 * grained: Map(material -> metres per texture tile). Boxes in these materials get grain along their longest side.
 * Every box that is not a wall, floor or lit panel also gets a soft edge.
 */
export function finishParts(roots, grained) {
  let soft = 0, grain = 0; const s = new THREE.Vector3(), done = new Set();
  for (const root of roots) root.traverse((o) => {
    if (!o.isMesh || done.has(o) || o.geometry?.type !== 'BoxGeometry' || Array.isArray(o.material)) return;
    done.add(o);
    const p = o.geometry.parameters; s.copy(o.scale); const D = [p.width * s.x, p.height * s.y, p.depth * s.z];
    const tile = grained.get(o.material), min = Math.min(...D), max = Math.max(...D);
    const flat = o.userData.wall || o.material.isMeshBasicMaterial || o.material.transparent || min < 0.018 || max > 5 || o.geometry.userData.keep;
    if (flat && !tile) return;
    let g = o.geometry;
    if (!flat) {
      g = softBox(D[0], D[1], D[2], Math.min(0.007, min * 0.22)); soft++;
      o.scale.set(1, 1, 1);
    } else { g = g.index ? g.toNonIndexed() : g.clone(); g.scale(s.x, s.y, s.z); o.scale.set(1, 1, 1); }
    const n = g.attributes.normal, q = g.attributes.position, uv = new Float32Array(q.count * 2), T = tile || 1;
    const L = D[0] >= D[1] && D[0] >= D[2] ? 0 : D[1] >= D[2] ? 1 : 2, k = Math.abs(o.position.x * 7.31 + o.position.y * 3.77 + o.position.z * 5.13), ou = k % 1, ov = (k * 1.618) % 1;
    for (let i = 0; i < q.count; i += 3) { // whole triangles share one direction
      const nx = Math.abs(n.getX(i) + n.getX(i + 1) + n.getX(i + 2)), ny = Math.abs(n.getY(i) + n.getY(i + 1) + n.getY(i + 2)), nz = Math.abs(n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2));
      const a = nx >= ny && nx >= nz ? 0 : ny >= nz ? 1 : 2, b = (a + 1) % 3, c = (a + 2) % 3, U = a === L ? (D[b] >= D[c] ? b : c) : L, V = 3 - a - U;
      for (let j = i; j < i + 3; j++) { const v = [q.getX(j), q.getY(j), q.getZ(j)]; uv[j * 2] = v[U] / T + ou; uv[j * 2 + 1] = v[V] / T + ov; }
    }
    if (tile || !o.material.map) { g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); if (tile) grain++; }
    else { // patterned cloth and the like: stretch the picture over each face as before
      for (let i = 0; i < q.count; i += 3) { const nx = Math.abs(n.getX(i) + n.getX(i + 1) + n.getX(i + 2)), ny = Math.abs(n.getY(i) + n.getY(i + 1) + n.getY(i + 2)), nz = Math.abs(n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2)); const a = nx >= ny && nx >= nz ? 0 : ny >= nz ? 1 : 2, U = a === 0 ? 2 : 0, V = a === 1 ? 2 : 1;
        for (let j = i; j < i + 3; j++) { const v = [q.getX(j), q.getY(j), q.getZ(j)]; uv[j * 2] = v[U] / D[U] + 0.5; uv[j * 2 + 1] = v[V] / D[V] + 0.5; } }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    o.geometry.dispose(); o.geometry = g;
  });
  return { soft, grain };
}

/** Painted wall panelling: one raised panel per tile of the texture, lit from above. Tinted by the material. */
export function makePanelling() {
  const S = 512, c = canvas(S, S), g = c.getContext('2d'), hc = canvas(S, S), h = hc.getContext('2d');
  g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, S, S); h.fillStyle = '#a8a8a8'; h.fillRect(0, 0, S, S);
  const m = 64, b = 20, a = 26; // margin, moulding, bevel
  for (let i = 0; i < b; i++) { const v = Math.round(168 - Math.sin((i / b) * Math.PI) * -46 - (i / b) * 70); h.fillStyle = `rgb(${v},${v},${v})`; h.fillRect(m + i, m + i, S - 2 * (m + i), S - 2 * (m + i)); }
  for (let i = 0; i < a; i++) { const v = 98 + Math.round((i / a) * 70), o = m + b + 10 + i; h.fillStyle = `rgb(${v},${v},${v})`; h.fillRect(o, o, S - 2 * o, S - 2 * o); }
  const line = (o, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.strokeRect(o, o, S - 2 * o, S - 2 * o); };
  line(m + b + 5, 12, 'rgba(96,84,70,.20)'); line(m - 2, 5, 'rgba(96,84,70,.14)'); line(m + b + 2, 3, 'rgba(70,60,50,.28)');
  g.fillStyle = 'rgba(80,70,58,.20)'; g.fillRect(m, m, S - 2 * m, 5); g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(m, S - m - 4, S - 2 * m, 4);
  return { map: finish(c), normal: heightCanvasToNormal(hc, 1.5, 1, 1) };
}

/** Pale tongue-and-groove boards for the ceilings, one tile = 1 m, boards run along V. */
export function makeCeilingBoards() {
  const S = 512, c = canvas(S, S), g = c.getContext('2d'), hc = canvas(S, S), h = hc.getContext('2d'), n = 7, w = S / n, rnd = rand(53);
  h.fillStyle = '#c0c0c0'; h.fillRect(0, 0, S, S);
  for (let i = 0; i < n; i++) {
    const v = 236 + Math.round(rnd() * 12); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(i * w, 0, w + 1, S);
    for (let k = 0; k < 9; k++) { g.fillStyle = `rgba(150,128,100,${0.02 + rnd() * 0.05})`; g.fillRect(i * w + rnd() * w, 0, 1 + rnd() * 2, S); }
    g.fillStyle = 'rgba(110,92,72,.34)'; g.fillRect(i * w, 0, 3, S); g.fillStyle = 'rgba(110,92,72,.10)'; g.fillRect(i * w + 3, 0, 4, S);
    h.fillStyle = '#404040'; h.fillRect(i * w, 0, 3, S); h.fillStyle = '#808080'; h.fillRect(i * w + 3, 0, 3, S); h.fillRect(i * w - 3, 0, 3, S);
  }
  return { map: finish(c), normal: heightCanvasToNormal(hc, 1.0, 1, 1) };
}
