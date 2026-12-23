// r31: the sloop's provisions. Tins, jars, bottles, sacks and crates packed in like a boat stocked for a long passage.
// Everything shares two painted pictures (labels and plain colours), so hundreds of items join into a few meshes.
import * as THREE from 'three';
import { SL } from './dims.js?v=20261223223119';
import { kit, sheet, sloopMats, roofY } from './sloop.js?v=20261223223119';

const LABELS = [ // name, small print, background, ink
  ['BEANS', 'in tomato sauce', '#1f7f86', '#fff3d6'], ['TOMATOES', 'chopped', '#c23a2a', '#fff3d6'], ['SOUP', 'vegetable', '#e4a632', '#4a2412'], ['PEACHES', 'in juice', '#f0b56a', '#7a2c14'],
  ['SARDINES', 'in olive oil', '#24517f', '#f3e3b0'], ['CORN', 'sweet', '#3f8f4a', '#ffe98a'], ['STEW', 'beef & carrot', '#7c2f24', '#f6dfae'], ['PEAS', 'garden', '#8dbb5a', '#1f3d1c'],
  ['RICE', 'long grain 5 kg', '#efe6d0', '#8a2c20'], ['FLOUR', 'strong white', '#f4eee0', '#27507a'], ['PASTA', 'penne', '#27507a', '#ffd98a'], ['OATS', 'rolled', '#e9d3a2', '#6a3a1c'],
  ['TEA', 'breakfast', '#7d2230', '#f3dca2'], ['COFFEE', 'ground', '#3a2418', '#e9c58c'], ['BISCUITS', "ship's", '#d9b878', '#5a2a18'], ['DOG FOOD', "Rusty's", '#d9632c', '#fff3d6'],
  ['CORNED BEEF', 'prime', '#a8261f', '#f6e3a8'], ['MILK', 'condensed', '#f2ead2', '#24517f'], ['PORRIDGE', 'Scotch oats', '#2f5d50', '#f3e3b0'], ['ONIONS', 'pickled', '#6d7a2c', '#fff3d6'],
  ['BEER', 'pale ale', '#d8a227', '#4a1c12'], ['WHISKY', 'blended', '#2a1c14', '#e9c26a'], ['BEEF CUBES', 'for stock', '#c8451f', '#ffe9b0'], ['PRUNES', 'in syrup', '#3f2a4a', '#f0d9b0'],
];
const ROWS = LABELS.length / 2;
let art = null;
function materials() {
  if (art) return art;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256 * ROWS; const g = c.getContext('2d'); // 2 columns of labels
  LABELS.forEach(([n, sub, bg, ink], i) => {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * 256; g.fillStyle = bg; g.fillRect(x, y, 512, 256); g.fillStyle = ink; g.fillRect(x, y + 16, 512, 7); g.fillRect(x, y + 233, 512, 7);
    g.textAlign = 'center'; for (const d of [128, 384]) { let px = 58; g.font = `bold ${px}px Georgia, serif`; while (g.measureText(n).width > 225) g.font = `bold ${px -= 3}px Georgia, serif`; g.fillText(n, x + d, y + 122); g.font = 'italic 27px Georgia, serif'; g.fillText(sub, x + d, y + 168); g.beginPath(); g.arc(x + d, y + 52, 11, 0, 7); g.fill(); }
  });
  const labels = new THREE.CanvasTexture(c); labels.colorSpace = THREE.SRGBColorSpace; labels.anisotropy = 8;
  const p = document.createElement('canvas'); p.width = p.height = 64; const q = p.getContext('2d'); COLOURS.forEach((k, i) => { q.fillStyle = k[1]; q.fillRect((i % 8) * 8, Math.floor(i / 8) * 8, 8, 8); });
  const flat = new THREE.CanvasTexture(p); flat.colorSpace = THREE.SRGBColorSpace; flat.magFilter = flat.minFilter = THREE.NearestFilter; flat.generateMipmaps = false;
  const m = (o) => { const a = new THREE.MeshStandardMaterial(o); a.userData.keep = true; return a; };
  art = { label: m({ map: labels, roughness: 0.55 }), dull: m({ map: flat, roughness: 0.82 }), shiny: m({ map: flat, roughness: 0.22 }) };
  return art;
}
const COLOURS = [['apple', '#b8261f'], ['green', '#7fae3a'], ['orange', '#e98a22'], ['lemon', '#f0cf3c'], ['potato', '#b58b58'], ['onion', '#b8692c'], ['cabbage', '#8fb869'], ['leek', '#4f8a3c'], ['carrot', '#e06c1c'], ['garlic', '#efe7d6'], ['crust', '#b97a3a'], ['cheese', '#e9bf55'],
  ['rind', '#a82a22'], ['salami', '#7a2a22'], ['ham', '#a5533a'], ['egg', '#dcae82'], ['banana', '#eecb3e'], ['pumpkin', '#d9762a'], ['melon', '#3f7a3c'], ['wine', '#24381f'], ['claret', '#3a1118'], ['oil', '#b79a26'], ['jam', '#7c1626'], ['honey', '#cf8a1e'], ['pickle', '#7d8f3a'], ['olive', '#4b4a24'], ['chilli', '#c4311c'], ['cream', '#f2ead8'], ['blue', '#2c5f8f'], ['hessian', '#c0a377'], ['dark', '#3c2a1a'], ['white', '#f7f5ef'], ['whisky', '#a8641a'], ['beer', '#6a3a14'], ['silver', '#b9bfc4'], ['yellow', '#e6b81e'], ['sky', '#6fa3c8']].map((k) => k);
const idx = Object.fromEntries(COLOURS.map((k, i) => [k[0], i]));

/** The makers of tins, jars, sacks and crates, for either small boat. */
export function goods(I, side) {
  const X = sloopMats(), A = materials(), root = I.group, { add, box, rod, tube, ring } = kit(root), dy = SL.deckY;
  let seed = 7; const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647); };
  const paint = (geo, name) => { const i = idx[name], u = ((i % 8) + 0.5) / 8, v = 1 - (Math.floor(i / 8) + 0.5) / 8, uv = geo.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, u, v); return geo; };
  const label = (geo, i, half = false) => { const uv = geo.attributes.uv, cx = (i % 2) / 2, cy = 1 - (Math.floor(i / 2) + 1) / ROWS; for (let k = 0; k < uv.count; k++) uv.setXY(k, cx + uv.getX(k) * (half ? 0.25 : 0.5), cy + uv.getY(k) / ROWS); return geo; };
  const put = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { geo.type = 'BufferGeometry'; const q = add(geo, m); q.position.set(x, y, z); q.rotation.set(rx, ry, rz); return q; };
  const ball = (r, col, x, y, z, sx = 1, sy = 1, sz = 1, m = A.dull) => { const q = put(paint(new THREE.SphereGeometry(r, 14, 10), col), m, x, y, z, rnd(0, 0.5), rnd(0, 6), 0); q.scale.set(sx, sy, sz); return q; };
  const turned = (prof, col, x, y, z, m = A.shiny, seg = 18) => put(paint(new THREE.LatheGeometry(prof.map((p) => new THREE.Vector2(...p)), seg), col), m, x, y, z, 0, rnd(0, 6), 0);

  // ---- the goods
  const tin = (i, x, y, z, r = 0.036, h = 0.1) => { put(label(new THREE.CylinderGeometry(r, r, h - 0.008, 20, 1, true), i), A.label, x, y + h / 2, z, 0, rnd(-0.6, 0.6) + (x > 0 ? -Math.PI / 2 : Math.PI / 2) - Math.PI / 2, 0); for (const k of [0.004, h - 0.004]) put(new THREE.CylinderGeometry(r + 0.0015, r + 0.0015, 0.007, 20), X.steel, x, y + k, z); };
  const packet = (i, x, y, z, w = 0.05, h = 0.17, d = 0.11) => { put(label(new THREE.BoxGeometry(w, h, d), i, true), A.label, x, y + h / 2, z, 0, rnd(-0.08, 0.08), 0); };
  const jar = (col, x, y, z, r = 0.036, h = 0.1) => { turned([[0, 0.002], [r * 0.9, 0.002], [r * 0.9, h * 0.74], [0, h * 0.74]], col, x, y, z, A.dull); put(new THREE.CylinderGeometry(r, r, h * 0.86, 18, 1, true), X.glass, x, y + h * 0.43, z); put(new THREE.CylinderGeometry(r * 0.9, r * 0.9, h * 0.14, 18), X.gold, x, y + h * 0.92, z); };
  const bottle = (col, x, y, z, h = 0.29, cap = 'claret') => { const r = h * 0.125; turned([[0, 0], [r, 0], [r, h * 0.58], [r * 0.85, h * 0.66], [r * 0.38, h * 0.76], [r * 0.36, h * 0.97], [0, h * 0.97]], col, x, y, z); put(paint(new THREE.CylinderGeometry(r * 0.44, r * 0.42, h * 0.15, 14), cap), A.dull, x, y + h * 0.93, z); put(paint(new THREE.CylinderGeometry(r * 1.012, r * 1.012, h * 0.24, 18, 1, true), 'cream'), A.dull, x, y + h * 0.32, z); };
  const loaf = (x, y, z, ry = 0, l = 1.6) => { const q = ball(0.055, 'crust', x, y + 0.036, z, 1, 0.74, l); q.rotation.set(0, ry, 0); for (let i = -1; i <= 1; i++) { const c = put(paint(new THREE.BoxGeometry(0.05, 0.004, 0.009), 'cream'), A.dull, x + Math.sin(ry) * i * 0.034 * l, y + 0.076 - Math.abs(i) * 0.006, z + Math.cos(ry) * i * 0.034 * l, 0, ry + 0.5, 0); c.visible = true; } };
  const sack = (x, y, z, r, h, i = null, face = 1, open = null) => { // lumpy hessian, tied at the neck or rolled open
    const g = new THREE.LatheGeometry((open ? [[0, 0], [r * 0.85, 0], [r, h * 0.16], [r * 1.03, h * 0.5], [r * 0.95, h * 0.86], [r * 1.02, h * 0.97], [r * 0.96, h], [r * 0.86, h * 0.95], [r * 0.84, h * 0.8]] : [[0, 0], [r * 0.85, 0], [r, h * 0.16], [r * 1.02, h * 0.45], [r * 0.8, h * 0.72], [r * 0.2, h * 0.86], [r * 0.24, h * 0.92], [r * 0.45, h], [r * 0.1, h * 0.97]]).map((p) => new THREE.Vector2(...p)), 26), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const a = Math.atan2(p.getZ(k), p.getX(k)), f = 1 + 0.035 * Math.sin(a * 5 + p.getY(k) * 20) + 0.03 * Math.sin(a * 2 + 1); p.setX(k, p.getX(k) * f); p.setZ(k, p.getZ(k) * f); } g.computeVertexNormals(); const q = put(paint(g, 'hessian'), A.dull, x, y, z); if (open) q.material = A.dull;
    if (!open) ring(r * 0.2, 0.006, X.rope, x, y + h * 0.87, z, Math.PI / 2); if (i != null) { const l = put(label(new THREE.CylinderGeometry(r * 1.07, r * 1.07, h * 0.3, 14, 1, true, face > 0 ? Math.PI / 2 - 0.62 : -Math.PI / 2 - 0.62, 1.24), i, true), A.label, x, y + h * 0.38, z); l.visible = true; }
    if (open) for (let k = 0; k < 13; k++) { const a = k * 2.4, d = r * 0.68 * Math.sqrt(k / 13); ball(r * 0.21, open, x + Math.cos(a) * d, y + h * (0.93 - 0.12 * d / r), z + Math.sin(a) * d, 1, 0.85, open === 'potato' ? 1.3 : 1); }
  };
  const crate = (x, y, z, w, h, d, fill) => { // slatted wooden box; fill(x, y, z, w, d) packs it
    const t = 0.012; box(w, t, d, X.oak, x, y + t / 2, z); const n = Math.max(2, Math.round(h / 0.085)), sh = h / n - 0.012; for (let i = 0; i < n; i++) { const yy = y + (i + 0.5) * h / n + 0.004; for (const s of [-1, 1]) { box(w, sh, t, X.oak, x, yy, z + s * (d / 2 - t / 2)); box(t, sh, d - t * 2, X.oak, x + s * (w / 2 - t / 2), yy, z); } }
    for (const a of [-1, 1]) for (const b of [-1, 1]) box(0.024, h - 0.01, 0.024, X.spruce, x + a * (w / 2 - 0.025), y + h / 2 + 0.004, z + b * (d / 2 - 0.025)); if (fill) fill(x, y + t, z, w - 0.05, d - 0.05, h);
  };
  const heap = (col, r, sx = 1, sy = 1, sz = 1, alt = null) => (x, y, z, w, d, h) => { // two layers of produce, seen from the top
    box(w, 0.01, d, X.oak, x, y + h - r * 2.3, z); let k = 0; for (let a = -w / 2 + r; a <= w / 2 - r * 0.8; a += r * 1.95) for (let b = -d / 2 + r; b <= d / 2 - r * 0.8; b += r * 1.95) { const c = alt && k++ % 3 === 0 ? alt : col; ball(r, c, x + a + rnd(-0.006, 0.006), y + h - r * 1.25 + rnd(0, r * 0.35), z + b + rnd(-0.006, 0.006), sx, sy, sz); }
  };
  const bottles = (cols, hh = 0.29) => (x, y, z, w, d) => { const g = hh * 0.29; for (let a = -w / 2 + g / 2; a <= w / 2 - g / 2 + 0.001; a += g) for (let b = -d / 2 + g / 2; b <= d / 2 - g / 2 + 0.001; b += g) bottle(cols[Math.floor(rnd(0, cols.length))], x + a, y, z + b, hh, ['claret', 'dark', 'lemon'][Math.floor(rnd(0, 3))]); };
  const tins = (list, rows = 2) => (x, y, z, w, d) => { let k = 0; for (let l = 0; l < rows; l++) for (let a = -w / 2 + 0.038; a <= w / 2 - 0.036; a += 0.076) for (let b = -d / 2 + 0.038; b <= d / 2 - 0.036; b += 0.076) tin(list[k++ % list.length], x + a, y + l * 0.101, z + b); };
  const basket = (x, y, z, r, h) => { for (let i = 0; i < 6; i++) ring(r * (0.8 + 0.2 * i / 5), 0.0095, X.oak, x, y + 0.01 + i * h / 5.5, z, Math.PI / 2); put(new THREE.CylinderGeometry(r * 0.82, r * 0.8, 0.012, 22), X.oak, x, y + 0.008, z); for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; rod([x + Math.cos(a) * r * 0.8, y, z + Math.sin(a) * r * 0.8], [x + Math.cos(a) * r, y + h * 0.95, z + Math.sin(a) * r], 0.005, X.spruce, root, 5); } };
  const strung = (x, y, z, n, col, r, m = A.dull) => { rod([x, y, z], [x, y - n * r * 0.95 - 0.05, z], 0.004, X.rope, root, 6); for (let i = 0; i < n; i++) { const a = i * 2.2; ball(r, col, x + Math.cos(a) * r * 0.75, y - 0.06 - i * r * 0.85, z + Math.sin(a) * r * 0.75, 1, 0.92, 1, m); } };
  const sausage = (x, y, z, l, r, col) => { rod([x, y, z], [x, y - 0.05, z], 0.003, X.rope, root, 5); put(paint(new THREE.CapsuleGeometry(r, l, 8, 14), col), A.dull, x, y - 0.05 - r - l / 2, z); for (let i = 0; i < 4; i++) ring(r * 1.01, 0.002, X.rope, x, y - 0.05 - r - l * (i + 0.5) / 4, z, Math.PI / 2); };
  const net = (s, x, y, z0, z1, list) => { // hammock net
    const P = (u, v) => [x + (v - 0.5) * 0.24 * Math.sin(Math.PI * (0.12 + u * 0.76)), y - 0.17 * Math.sin(Math.PI * u) - 0.06 * Math.sin(Math.PI * v), z0 + (z1 - z0) * u], c = (n, f) => Array.from({ length: n }, (_, i) => f(i / (n - 1)));
    for (let k = 0; k <= 5; k++) tube(c(9, (t) => P(t, k / 5)), 0.0025, X.rope, 20, root, 4); for (let i = 1; i < 11; i++) tube(c(6, (t) => P(i / 11, t)), 0.0025, X.rope, 10, root, 4); list.forEach((k, i) => ball(0.036, k, x + (i % 2 ? 0.038 : -0.033), y - 0.185 + (i % 3) * 0.014, z0 + 0.12 + (z1 - z0 - 0.24) * i / (list.length - 1)));
  };
  // A shelf that follows the hull, with a rail to keep things on it in a sea
  const shelf = (s, z0, z1, y, w = 0.15) => {
    const n = 12, L = (u) => z0 + (z1 - z0) * u, xo = (z) => side(z, y) + 0.01, xi = (z) => side(z, y) - w;
    for (const [dyy, up] of [[0, true], [-0.018, false]]) add(sheet(n, 1, (u, v) => { const z = L(u); return [s * (xi(z) + (xo(z) - xi(z)) * v), y + dyy, z, z / 1.4, v * w]; }, up ? s < 0 : s > 0), X.mahogany);
    add(sheet(n, 1, (u, v) => { const z = L(u); return [s * xi(z), y - 0.018 + v * 0.018, z, z / 1.4, v * 0.02]; }, s < 0), X.mahogany);
    for (let i = 0; i < 6; i++) { const a = L(i / 6), b = L((i + 1) / 6); rod([s * (xi(a) + 0.006), y + 0.05, a], [s * (xi(b) + 0.006), y + 0.05, b], 0.006, X.mahogany, root, 8); rod([s * (xi(a) + 0.006), y, a], [s * (xi(a) + 0.006), y + 0.05, a], 0.004, X.bronze, root, 6); }
    rod([s * (xi(z1) + 0.006), y, z1], [s * (xi(z1) + 0.006), y + 0.05, z1], 0.004, X.bronze, root, 6); return (z, k = 0.5) => s * (xi(z) + 0.03 + (w - 0.06) * k);
  };
  const row = (at, y, z0, z1, step, fn) => { for (let z = z0, i = 0; z <= z1 + 0.001; z += step, i++) fn(at(z), y, z, i); };

  return { tin, packet, jar, bottle, loaf, sack, crate, heap, bottles, tins, basket, strung, sausage, net, shelf, row, ball, put, paint, label, turned, rnd, A };
}

export function buildSloopStores(I, { side, solid, act, F, FF }) {
  const { tin, packet, jar, bottle, loaf, sack, crate, heap, bottles, tins, basket, strung, sausage, net, shelf, row, ball, put, paint, label, turned, rnd, A } = goods(I, side), X = sloopMats(), root = I.group, { add, box, rod, tube, ring } = kit(root), dy = SL.deckY;
  // ---- above the galley: two rows of tins, then jars and packets
  { const y = 1.62, at = shelf(1, 0.2, 2.06, y, 0.17); row((z) => at(z, 0.28), y, 0.25, 1.0, 0.078, (x, yy, z, i) => { tin([0, 1, 2, 5, 6, 3, 7][i % 7], x, yy, z); if (i % 5 !== 4) tin([1, 6, 0, 7, 2][i % 5], x, yy + 0.101, z); });
    row((z) => at(z, 0.4), y, 1.09, 1.5, 0.08, (x, yy, z, i) => jar(['jam', 'honey', 'pickle', 'olive', 'chilli', 'honey'][i % 6], x, yy, z, 0.036, 0.12)); row((z) => at(z, 0.45), y, 1.6, 2.0, 0.125, (x, yy, z, i) => packet([10, 11, 13, 12][i % 4], x, yy, z)); }
  // ---- over the starboard settee: tins and preserves, either side of the reading lamp
  { const y = 1.4; let at = shelf(1, -0.84, 0.1, y); row((z) => at(z), y, -0.79, -0.24, 0.079, (x, yy, z, i) => { tin([4, 3, 5, 1, 7, 0][i % 6], x, yy, z); if (i % 4 !== 3) tin([1, 0, 6, 2][i % 4], x, yy + 0.101, z); });
    { const up = shelf(1, -0.84, 0.1, 1.655, 0.17); row((z) => up(z, 0.4), 1.655, -0.78, -0.4, 0.125, (x, yy, z, i) => packet([8, 10, 9, 14][i % 4], x, yy, z, 0.05, 0.15)); row((z) => up(z, 0.35), 1.655, -0.26, 0.05, 0.08, (x, yy, z, i) => jar(['jam', 'honey', 'olive', 'pickle'][i % 4], x, yy, z, 0.036, 0.12)); } row((z) => at(z), y, -0.14, 0.07, 0.09, (x, yy, z, i) => jar(['pickle', 'jam', 'olive'][i % 3], x, yy, z, 0.038, 0.14));
    at = shelf(1, -1.6, -1.16, y); row((z) => at(z), y, -1.54, -1.2, 0.082, (x, yy, z, i) => jar(['honey', 'chilli', 'jam', 'olive', 'pickle'][i % 5], x, yy, z, 0.038, 0.13)); }
  // ---- port: over the table and the chart table
  { const y = 1.42; let at = shelf(-1, -0.12, 0.92, y); row((z) => at(z), y, -0.06, 0.4, 0.079, (x, yy, z, i) => { tin([2, 6, 0, 5, 3, 1][i % 6], x, yy, z); if (i > 0 && i < 5) tin([7, 2, 1, 6][i % 4], x, yy + 0.101, z); }); row((z) => at(z, 0.45), y, 0.53, 0.88, 0.115, (x, yy, z, i) => packet([14, 8, 9, 10][i % 4], x, yy, z));
    { const up = shelf(-1, -0.12, 0.88, 1.665, 0.17); row((z) => up(z, 0.35), 1.665, -0.06, 0.3, 0.08, (x, yy, z, i) => jar(['chilli', 'honey', 'jam', 'pickle', 'olive'][i % 5], x, yy, z, 0.036, 0.12)); row((z) => up(z, 0.35), 1.665, 0.41, 0.84, 0.079, (x, yy, z, i) => tin([4, 0, 3, 6, 1, 5][i % 6], x, yy, z)); }
    at = shelf(-1, 1.04, 1.8, 1.48); row((z) => at(z), 1.48, 1.1, 1.76, 0.083, (x, yy, z, i) => bottle(['wine', 'oil', 'claret', 'wine', 'honey'][i % 5], x, yy, z, 0.27, ['claret', 'dark', 'lemon'][i % 3])); }
  // ---- worktop: eggs, cheese, bread, oil and a big jar of biscuits
  { const y = 0.985; basket(1.12, y, 0.38, 0.12, 0.09); for (let i = 0; i < 12; i++) { const a = i * 2.4, d = 0.082 * Math.sqrt(i / 12); ball(0.024, i % 4 ? 'egg' : 'white', 1.12 + Math.cos(a) * d, y + 0.082 - d * 0.1, 0.38 + Math.sin(a) * d, 1, 1.22, 1); }
    put(paint(new THREE.CylinderGeometry(0.085, 0.085, 0.07, 28, 1, false, 0.5, Math.PI * 2 - 0.9), 'rind'), A.dull, 1.2, y + 0.036, 1.22); put(paint(new THREE.CylinderGeometry(0.08, 0.08, 0.066, 28), 'cheese'), A.dull, 1.2, y + 0.036, 1.22); bottle('oil', 1.27, y, 1.62, 0.25, 'dark'); bottle('claret', 1.2, y, 1.71, 0.29, 'claret'); bottle('wine', 1.27, y, 1.76, 0.29, 'lemon'); jar('crust', 1.22, y, 1.98, 0.06, 0.19); loaf(1.0, y, 0.62 - 0.02, 1.4, 1.7); }
  // ---- hanging from the deck edge over the galley: salami, ham, garlic, onions, chillies
  { const y = dy(0.5) - 0.09, x = 1.0; sausage(x - 0.06, y, 0.24, 0.2, 0.026, 'salami'); sausage(x - 0.06, y, 0.32, 0.16, 0.03, 'ham'); sausage(x - 0.06, y, 0.41, 0.22, 0.024, 'salami'); const hm = ball(0.075, 'ham', x - 0.08, y - 0.2, 0.55, 0.85, 1.5, 0.8); hm.rotation.set(0, 0, 0); rod([x - 0.08, y, 0.55], [x - 0.08, y - 0.1, 0.55], 0.004, X.rope, root, 5); strung(x - 0.06, y, 1.78, 9, 'garlic', 0.026); strung(x - 0.06, y, 1.92, 8, 'onion', 0.034, A.shiny); strung(x - 0.06, y, 1.66, 13, 'chilli', 0.014, A.shiny); }
  net(1, 1.02, 1.8, -1.98, -1.5, ['orange', 'lemon', 'orange', 'green', 'orange', 'lemon']); net(-1, -1.02, 1.88, 0.95, 1.5, ['onion', 'garlic', 'onion', 'potato', 'onion', 'garlic', 'onion']);
  // ---- under the saloon table: bottles, potatoes and apples
  crate(-0.41, F, -0.5, 0.25, 0.22, 0.36, bottles(['wine', 'claret', 'oil'], 0.27)); crate(-0.41, F, -0.08, 0.25, 0.2, 0.36, heap('apple', 0.034, 1, 0.95, 1, 'green'));
  act('stores_table', 'provisions_food', 'E: Take Food from the Crates (+Food)', -0.3, 0.42, -0.28, 0.95);
  // ---- forward: crates and sacks stowed both sides of the berth steps
  { const y = 0.78; // on a low bench: the hull narrows below this, so crates on the floor would go through the planking
    for (const [s, z0, z1] of [[1, -3.54, -2.83], [-1, -3.54, -3.1]]) { const zm = (z0 + z1) / 2, l = z1 - z0; put(new THREE.BoxGeometry(0.4, 0.025, l), X.mahogany, s * 0.8, y - 0.014, zm); put(new THREE.BoxGeometry(0.02, y - 0.026 - FF, l), X.mahogany, s * 0.62, (y - 0.026 + FF) / 2, zm); }
    crate(0.8, y, -3.02, 0.36, 0.3, 0.36, tins([0, 1, 2, 6, 5, 3], 2)); crate(0.8, y + 0.305, -3.02, 0.34, 0.2, 0.34, heap('orange', 0.038, 1, 0.95, 1, 'lemon')); sack(0.79, y, -3.36, 0.14, 0.42, 9, -1); solid(0.6, 1.35, FF, 1.32, -3.54, -2.83);
    crate(-0.8, y, -3.32, 0.36, 0.26, 0.4, heap('potato', 0.036, 1, 0.85, 1.25)); crate(-0.8, y + 0.265, -3.32, 0.36, 0.26, 0.38, (x, yy, z) => { for (const [a, b, r, c] of [[-0.1, -0.09, 0.085, 'cabbage'], [0.09, -0.08, 0.08, 'cabbage'], [-0.02, 0.09, 0.09, 'cabbage']]) ball(r, c, x + a, yy + 0.19, z + b, 1, 0.88, 1); for (let i = 0; i < 7; i++) put(paint(new THREE.ConeGeometry(0.017, 0.16, 10), 'carrot'), A.dull, x + 0.13, yy + 0.22 + (i % 2) * 0.02, z + 0.02 + i * 0.021, 0, 0, 1.45); }); solid(-1.35, -0.6, FF, 1.3, -3.54, -3.1);
    act('stores_fore', 'provisions_food', 'E: Take Food from the Stores (+Food)', 0.72, 1.1, -3.05, 1.0); act('stores_fore_p', 'provisions_food', 'E: Take Food from the Stores (+Food)', -0.7, 1.05, -3.3, 1.0); }
  // sacks at the foot of the berth, and tins along the forward shelves
  for (const s of [-1, 1]) { const y = 1.3; for (let i = 0; i < 9; i++) { const z = -4.02 - i * 0.082; if (z < -4.2 && z > -5.0 && i % 9 === 8) continue; tin([0, 6, 2, 1, 5, 3, 7, 4][(i + (s > 0 ? 3 : 0)) % 8], s * (side(z, y, 0.06) - 0.075), y, z); } }
  // ---- on deck, lashed down: fruit and bottles on the stern locker, melons and water cans on the cabin top
  { const y = dy(7.25) + 0.09, zc = 7.25; crate(-0.17, y, zc, 0.31, 0.2, 0.42, heap('orange', 0.038, 1, 0.95, 1, 'lemon')); crate(0.17, y, zc, 0.31, 0.24, 0.42, bottles(['wine', 'claret', 'oil'], 0.27));
    for (const z of [zc - 0.13, zc + 0.13]) tube([[-0.36, y - 0.03, z], [-0.34, y + 0.2, z], [0, y + 0.26, z], [0.34, y + 0.27, z], [0.36, y - 0.03, z]], 0.007, X.ropeBlue, 40); solid(-0.36, 0.36, 1.9, y + 0.34, zc - 0.25, zc + 0.25); act('stores_stern', 'provisions_food', 'E: Take Food from the Deck Crates (+Food)', 0, y + 0.25, zc, 1.35, {}, 1); }
  { const z = -1.5, x = 0.44, y = roofY(x, z) - 0.005; crate(x, y, z, 0.34, 0.16, 0.5, (a, b, c) => { for (const [i, j, r, k] of [[-0.07, -0.14, 0.085, 'melon'], [0.07, -0.03, 0.09, 'pumpkin'], [-0.07, 0.08, 0.085, 'melon'], [0.07, 0.16, 0.078, 'cabbage']]) ball(r, k, a + i, b + r, c + j, 1.05, 0.86, 1.05); });
    for (let i = 0; i < 3; i++) { const cz = z - 0.2 + i * 0.2, cx = -x; const g = put(paint(new THREE.BoxGeometry(0.28, 0.32, 0.15), 'blue'), A.shiny, cx, y + 0.165, cz); g.visible = true; for (const e of [-1, 1]) rod([cx - 0.1, y + 0.05, cz + e * 0.077], [cx + 0.1, y + 0.28, cz + e * 0.077], 0.007, X.ropeBlue, root, 6); put(paint(new THREE.CylinderGeometry(0.026, 0.026, 0.04, 16), 'white'), A.dull, cx - 0.09, y + 0.34, cz); rod([cx - 0.02, y + 0.355, cz], [cx + 0.1, y + 0.355, cz], 0.011, X.steel, root, 8); rod([cx - 0.02, y + 0.32, cz], [cx - 0.02, y + 0.355, cz], 0.009, X.steel, root, 6); rod([cx + 0.1, y + 0.32, cz], [cx + 0.1, y + 0.355, cz], 0.009, X.steel, root, 6); }
    for (const s of [-1, 1]) tube([[s * 0.68, y + 0.02, z], [s * 0.6, y + (s < 0 ? 0.35 : 0.17), z], [s * 0.44, y + (s < 0 ? 0.345 : 0.215), z], [s * 0.28, y + (s < 0 ? 0.35 : 0.17), z], [s * 0.24, y + 0.02, z]], 0.007, X.rope, 40); }
}
