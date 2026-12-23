// r31: everything you can walk through and use on the sloop: main cabin, forward cabin, washroom, cockpit and deck.
// It is small on purpose: varnished mahogany, cream boards, brass lamps. Shapes follow the hull curves in dims.js.
// Sides: s = -1 port, +1 starboard. The bow is at -z. The cabin floor is at 0.08 m, the forward cabin floor one step up at 0.30 m.
import * as THREE from 'three';
import { SL } from './dims.js?v=20261223223119';
import { sheet, kit, sloopMats, roofY, ROOF_EDGE, MAST_Z } from './sloop.js?v=20261223223119';
import { buildSloopStores } from './sloop-stores.js?v=20261223223119';
import { makePlankTexture } from './interior-layout.js?v=20261223223119';

const mix = (a, b, t) => a + (b - a) * t;
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const texOf = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

/** Everything needed to fit out a small boat's cabin: colours, colliders and joinery that follows the curve of the hull. */
export function cabinKit(I) {
  const M = I._mats, X = sloopMats(), root = I.group, { add, box, cyl, ball, rod, tube, ring } = kit(root);
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const F = 0.08, FF = SL.foreY, W = SL.well, dy = SL.deckY, H = SL.half;
  const boards = M.warmCeiling;
  const C = {
    cream: std({ map: boards.map, normalMap: boards.normalMap, normalScale: new THREE.Vector2(0.4, 0.4), color: 0xf3ead6, roughness: 0.6, side: THREE.DoubleSide }),
    sole: std({ map: makePlankTexture(['#7a4526', '#84502d', '#703d20', '#7d4829'], '#e0c08a', 14, 7), roughness: 0.42 }),
    green: std({ color: 0x2f5a48, roughness: 0.93, normalMap: I.textures.fabricNormal, normalScale: new THREE.Vector2(0.5, 0.5) }),
    piping: std({ color: 0xe9dcc0, roughness: 0.9 }), linen: std({ color: 0xf4efe4, roughness: 0.95, normalMap: I.textures.fabricNormal }),
    navy: std({ color: 0x24405a, roughness: 0.94, normalMap: I.textures.fabricNormal }), red: std({ color: 0xa8322a, roughness: 0.85 }),
    white: std({ color: 0xf7f5ef, roughness: 0.4 }), black: std({ color: 0x1a1d21, roughness: 0.5, metalness: 0.4 }), enamel: std({ color: 0x3e6f8e, roughness: 0.3 }),
    paper: std({ color: 0xf0e6cd, roughness: 0.95 }), leaf: std({ color: 0x4c8b46, roughness: 0.8 }), engine: std({ color: 0x3d6b4a, roughness: 0.4, metalness: 0.4 }),
    orange: std({ color: 0xe5672a, roughness: 0.8 }), oil: std({ color: 0xd9b23a, roughness: 0.55 }), stove: std({ color: 0xcfd6db, roughness: 0.3, metalness: 0.75 }),
  };
  I._woods = [];
  const solid = (x0, x1, y0, y1, z0, z1) => { const c = { minX: Math.min(x0, x1), maxX: Math.max(x0, x1), minY: y0, maxY: y1, minZ: z0, maxZ: z1, active: true }; I.colliders.push(c); return c; };
  const furn = (name, x0, x1, y0, y1, z0, z1) => { I._registerFurniture(name, Math.min(x0, x1), Math.max(x0, x1), y0, y1, z0, z1); return solid(x0, x1, y0, y1, z0, z1); };
  const act = (id, type, label, x, y, z, r = 1.3, data = {}, floor = 0) => { I._addInteractable(id, type, label, x, y, z, r, data); I.interactables[I.interactables.length - 1].floor = floor; };
  const side = (z, y, m = 0.05) => Math.max(0.02, H(z, y) - m); // inside face of the hull lining

  // A shape drawn as a cross-section [x, y] and pulled along the boat; it can follow the curve of the hull.
  const pull = (s, z0, z1, sec, mat, { n = 10, caps = true, smooth = false } = {}) => {
    const m = sec(z0).length;
    const at = (z, k) => { const p = sec(z)[k % m]; return [s * p[0], p[1], z]; };
    if (smooth) add(sheet(n, m, (u, v) => { const z = mix(z0, z1, u), p = at(z, Math.round(v * m)); return [p[0], p[1], z, z / 1.4, v]; }, s > 0), mat);
    else for (let k = 0; k < m; k++) add(sheet(n, 1, (u, v) => { const z = mix(z0, z1, u), a = at(z, k), b = at(z, k + 1), L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [mix(a[0], b[0], v), mix(a[1], b[1], v), z, z / 1.4, v * L / 1.4 + k * 0.31]; }, s > 0), mat);
    if (caps) for (const [z, back] of [[z0, true], [z1, false]]) {
      const pts = sec(z).map(([x, y]) => new THREE.Vector2(s * x, y)); if (s > 0) pts.reverse();
      const g = new THREE.ShapeGeometry(new THREE.Shape(pts)); if (back) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } const nn = g.attributes.normal; for (let i = 0; i < nn.count; i++) nn.setZ(i, -1); }
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 1.4, uv.getY(i) / 1.4);
      const q = add(g, mat); q.position.z = z;
    }
  };
  // Sections run: hull top -> front top -> front bottom -> hull bottom
  const cabinet = (s, z0, z1, front, y0, y1, mat) => pull(s, z0, z1, (z) => [[Math.max(front + 0.02, side(z, y1)), y1], [front, y1], [front, y0], [Math.max(front + 0.02, side(z, y0)), y0]], mat);
  const soft = (pts, r) => { // rounded corners for upholstery
    const o = []; for (let i = 0; i < pts.length; i++) { const p = pts[i], a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length]; const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), ra = Math.min(r, la * 0.45), rb = Math.min(r, lb * 0.45); const A = [p[0] + (a[0] - p[0]) * ra / la, p[1] + (a[1] - p[1]) * ra / la], B = [p[0] + (b[0] - p[0]) * rb / lb, p[1] + (b[1] - p[1]) * rb / lb]; for (let k = 0; k <= 3; k++) { const t = k / 3, u = 1 - t; o.push([A[0] * u * u + p[0] * 2 * u * t + B[0] * t * t, A[1] * u * u + p[1] * 2 * u * t + B[1] * t * t]); } } return o; };
  const seatPad = (s, z0, z1, front, y, h, mat, n = 1) => { for (let i = 0; i < n; i++) { const a = mix(z0, z1, i / n) + 0.006, b = mix(z0, z1, (i + 1) / n) - 0.006; pull(s, a, b, (z) => soft([[side(z, y + h) - 0.01, y + h], [front - 0.015, y + h], [front - 0.015, y], [side(z, y) - 0.01, y]], 0.045), mat, { smooth: true }); tube([[s * (front - 0.017), y + h - 0.035, a + 0.02], [s * (front - 0.017), y + h - 0.035, b - 0.02]], 0.006, C.piping, 6); } };
  const backPad = (s, z0, z1, y0, y1, mat, n = 1, t = 0.12) => { for (let i = 0; i < n; i++) { const a = mix(z0, z1, i / n) + 0.006, b = mix(z0, z1, (i + 1) / n) - 0.006; pull(s, a, b, (z) => { const x0 = side(z, y0) - 0.012, x1 = side(z, y1) - 0.012; return soft([[x1, y1], [x1 - t * 0.8, y1], [x0 - t * 1.25, y0], [x0, y0]], 0.04); }, mat, { smooth: true }); } };
  const pillow = (x, y, z, mat, ry = 0, rx = 0, rz = 0, w = 0.4, h = 0.28) => { const g = new THREE.SphereGeometry(1, 20, 14), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), f = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.55); p.setXYZ(i, f(a) * w / 2, f(b) * h / 2, c * 0.075); } g.computeVertexNormals(); const q = add(g, mat); q.position.set(x, y, z); q.rotation.set(rx, ry, rz, 'YXZ'); return q; };
  const BOOK = [0x7b2d26, 0x27496d, 0x2f5d50, 0xb0803a, 0x5b3a5e, 0xd8c9a3, 0x8a4b2c, 0x35424f].map((c) => std({ color: c, roughness: 0.8 }));
  const books = (x, y, z0, z1, s, seed = 1) => { let z = z0, i = seed; while (z < z1 - 0.04) { const t = 0.018 + ((i * 7) % 5) * 0.006, h = 0.15 + ((i * 5) % 4) * 0.02; const q = box(0.13, h, t, BOOK[(i * 3) % 8], x, y + h / 2, z + t / 2); if (i % 7 === 0) q.rotation.x = 0.08; box(0.132, 0.008, t * 0.9, X.gold, x, y + h * 0.78, z + t / 2); z += t + 0.003; i++; } };
  const pull_ = (x, y, z, s) => { ring(0.016, 0.004, X.bronze, x - s * 0.008, y, z, 0, Math.PI / 2); cyl(0.022, 0.022, 0.004, X.bronze, x, y, z, 14).rotation.z = Math.PI / 2; };
  const doorFace = (s, x, y0, y1, z0, z1, slots = true) => { // raised cupboard door with louvres and a brass ring
    const w = z1 - z0, h = y1 - y0, y = (y0 + y1) / 2, z = (z0 + z1) / 2, px = s * (x - 0.008);
    for (const a of [z0 + 0.022, z1 - 0.022]) box(0.02, h, 0.044, X.mahoganyDark, px, y, a); for (const b of [y0 + 0.022, y1 - 0.022]) box(0.02, 0.044, w - 0.088, X.mahoganyDark, px, b, z);
    if (slots) for (let i = 0; i < Math.floor((h - 0.1) / 0.036); i++) box(0.012, 0.034, w - 0.09, X.mahogany, px, y0 + 0.066 + i * 0.036, z).rotation.z = s * 0.5; else box(0.012, h - 0.09, w - 0.09, X.mahogany, px, y, z);
    pull_(s * (x - 0.02), y + h * 0.18, z1 - 0.022, s);
  };
  const fiddle = (s, x, y, z0, z1, h = 0.05) => { box(0.014, 0.012, z1 - z0, X.mahogany, s * x, y + h, (z0 + z1) / 2); const n = Math.round((z1 - z0) / 0.07); for (let i = 0; i <= n; i++) cyl(0.004, 0.005, h, X.bronze, s * x, y + h / 2, mix(z0 + 0.01, z1 - 0.01, i / n), 8); };

  const floor = (z0, z1, y) => add(sheet(24, 2, (u, v) => { const z = mix(z0, z1, u), hx = side(z, y, 0.03); return [mix(-hx, hx, v), y, z, mix(-hx, hx, v) / 1.1, z / 2]; }, false), C.sole);
  // A wall across the boat in the exact shape of the hull, with openings
  const across = (z, t, mat, holes, x0 = -9, x1 = 9) => {
    const y0 = F - 0.01, R = SL.roofHalf(z) - 0.05, ps = []; for (let i = 0; i <= 10; i++) { const y = mix(y0, dy(z) - 0.08, i / 10); ps.push([side(z, y, 0.04), y]); } ps.push([R, dy(z) - 0.08]); for (let i = 0; i <= 8; i++) { const x = R * (1 - i / 8); ps.push([x, roofY(x, z) - 0.056]); }
    const all = [...ps, ...ps.slice(0, -1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => [Math.min(x1, Math.max(x0, x)), y]), sh = new THREE.Shape(all.map(([x, y]) => new THREE.Vector2(x, y)));
    for (const h of holes) { const p = new THREE.Path(); p.setFromPoints(h.map(([x, y]) => new THREE.Vector2(x, y)).reverse()); sh.holes.push(p); }
    const g = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false }), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) / 1.4, uv.getX(i) / 1.4);
    const q = add(g, mat); q.position.z = z - t / 2; return q;
  };
  const arch = (x0, x1, y0, y1) => { const r = 0.12, o = [[x0, y0], [x1, y0]]; for (let i = 0; i <= 5; i++) { const a = i / 5 * Math.PI / 2; o.push([x1 - r + Math.cos(a) * r, y1 - r + Math.sin(a) * r]); } for (let i = 0; i <= 5; i++) { const a = Math.PI / 2 + i / 5 * Math.PI / 2; o.push([x0 + r + Math.cos(a) * r, y1 - r + Math.sin(a) * r]); } return o; };
  const trim = (pts, z, r = 0.014) => { const p = pts.slice(1); p.push(pts[0]); for (let i = 0; i < p.length - 1; i++) rod([p[i][0], p[i][1], z], [p[i + 1][0], p[i + 1][1], z], r, X.mahoganyDark, root, 8); };
  // The steps, the engine under them and the hatch are the same on both boats; everything hangs from the after end of the cabin top.
  const companion = () => {
  const o = SL.roof.z1 - 2.2, zb = SL.roof.z1 - 0.07;
  // ================================================================== companion steps with the engine under them
  {
    const n = 5, run = 1.12, rise = 1.2 / n; // treads
    for (let i = 0; i < n; i++) { const y = F + rise * (i + 1) - 0.02, z = o + 1.1 + run * (i + 0.5) / n; box(0.62, 0.035, run / n + 0.05, X.oak, 0, y, z); for (let k = 0; k < 3; k++) box(0.56, 0.004, 0.012, M.darkMetal, 0, y + 0.019, z - 0.05 + k * 0.05); if (i > 1) box(0.6, rise - 0.03, 0.014, X.mahogany, 0, y - rise / 2, z - run / n / 2 + 0.02); }
    const slope = Math.atan2(1.2, run); for (const s of [-1, 1]) { const q = box(0.035, 0.15, Math.hypot(run, 1.2) + 0.05, X.mahogany, s * 0.327, F + 0.6 - 0.05, o + 1.66); q.rotation.x = -slope; rod([s * 0.325, 1.02, o + 1.12], [s * 0.325, 1.86, o + 1.95], 0.014, X.bronze, root, 10); rod([s * 0.325, 1.02, o + 1.12], [s * 0.325, 0.2, o + 1.12], 0.012, X.bronze, root, 10); rod([s * 0.325, 1.86, o + 1.95], [s * 0.325, 1.3, o + 2.08], 0.012, X.bronze, root, 10); }
    solid(0.345, 0.46, F, 1.3, o + 1.12, zb); solid(-0.46, -0.345, F, 1.3, o + 1.12, zb);
    box(0.36, 0.26, 0.48, C.engine, 0, 0.32, o + 1.88); box(0.2, 0.1, 0.4, C.engine, 0, 0.49, o + 1.88); for (let i = 0; i < 3; i++) cyl(0.028, 0.028, 0.05, C.black, 0, 0.56, o + 1.74 + i * 0.13); rod([0.17, 0.42, o + 1.7], [0.17, 0.42, o + 2.08], 0.022, X.steel); box(0.42, 0.05, 0.05, C.black, 0, 0.16, o + 1.72);
    const pulley = new THREE.Group(); pulley.position.set(0, 0.32, o + 1.625); pulley.userData.noMerge = true; root.add(pulley); cyl(0.09, 0.09, 0.025, X.steel, 0, 0, 0, 20, pulley).rotation.x = Math.PI / 2; for (let i = 0; i < 4; i++) { const b = box(0.02, 0.07, 0.03, C.black, Math.cos(i * Math.PI / 2) * 0.045, Math.sin(i * Math.PI / 2) * 0.045, -0.004, pulley); b.rotation.z = i * Math.PI / 2 + Math.PI / 2; } I.engineSpin = [pulley];
    act('engine_console', 'engine_check', 'E: Check the Engine (under the steps)', 0, 0.62, o + 1.2, 1.1);
  }
  // Companionway: two little doors and a sliding hatch. Shut, they seal the cabin.
  {
    const y0 = W.floorY - 0.02, h = 2.432 - y0, wd = SL.hatch.hx - 0.001, // the leaves meet in the middle and reach up to the hatch
       z = SL.roof.z1 + 0.005, leaves = [];
    for (const s of [-1, 1]) {
      const p = new THREE.Group(); p.position.set(s * SL.hatch.hx, y0, z); p.userData.noMerge = true; root.add(p); const cx = -s * wd / 2, b = (w, hh, d, m, x, y, zz = 0) => { const q = box(w, hh, d, m, x, y, zz, p); q.castShadow = true; return q; };
      for (const x of [0.024, wd - 0.024]) b(0.048, h, 0.03, X.mahogany, -s * x, h / 2); for (const y of [0.04, h * 0.5, h - 0.035]) b(wd - 0.09, 0.075, 0.029, X.mahogany, cx, y); b(wd - 0.09, h * 0.44, 0.012, X.mahoganyDark, cx, h * 0.27); b(wd - 0.09, h * 0.45, 0.006, X.glass, cx, h * 0.74); if (s < 0) b(0.036, h - 0.004, 0.008, X.mahoganyDark, wd, h / 2, 0.019); // strip over the join
      for (const y of [0.18, h - 0.18]) b(0.05, 0.03, 0.036, X.bronze, -s * 0.024, y); ball(0.016, X.bronze, -s * (wd - 0.03), h * 0.5, 0.028, p); ball(0.016, X.bronze, -s * (wd - 0.03), h * 0.5, -0.028, p); leaves.push(p);
    }
    const hatch = new THREE.Group(), L = SL.roof.z1 - SL.hatch.z0 + 0.07, zShut = SL.hatch.z0 + L / 2 - 0.03; hatch.position.set(0, ROOF_EDGE + 0.1, zShut); hatch.userData.noMerge = true; root.add(hatch);
    const hb = (w, hh, d, m, x, y, zz) => { const q = box(w, hh, d, m, x, y, zz, hatch); q.castShadow = true; }; hb(0.86, 0.024, L, X.mahogany, 0, 0, 0); for (const x of [-0.41, 0.41]) hb(0.035, 0.05, L, X.mahoganyDark, x, -0.018, 0); for (const zz of [-L / 2 + 0.02, L / 2 - 0.02]) hb(0.86, 0.045, 0.035, X.mahoganyDark, 0, -0.004, zz); hb(0.72, 0.034, 0.012, X.mahoganyDark, 0, -0.032, L / 2 + 0.004); hb(0.4, 0.008, 0.36, C.white, 0, 0.014, 0); hb(0.14, 0.02, 0.025, X.bronze, 0, 0.026, L / 2 - 0.1);
    for (const s of [-1, 1]) box(0.02, 0.1, 0.05, X.mahoganyDark, s * (SL.hatch.hx + 0.0115), 2.388, z - 0.004); // jambs carried up to the hatch
    const col = solid(-0.4, 0.4, 0.7, 2.5, z - 0.05, z + 0.05); col.active = false;
    I.doors.door_cockpit = { kind: 'companion', leaves, hatch, zShut, travel: 1.0, collider: col, open: true, stop: null };
    const lbl = () => (I.doors.door_cockpit.open ? 'E: Close the Companionway' : 'E: Open the Companionway');
    act('int_door_cockpit', 'door', lbl, 0, 1.75, o + 1.95, 1.7, { name: 'door_cockpit' }); act('int_door_cockpit_out', 'door', lbl, 0, 1.95, o + 2.35, 1.5, { name: 'door_cockpit' }, 1);
  }
  };
  /** Linings, ribs, deckhead, floors and the two bulkheads. */
  const shell = ({ locker, nose, ribs, beams, foreFloor, lids, oak = false }) => {
  const zb = SL.roof.z1 - 0.07, bz = SL.bulk - 0.04; // aft and main bulkheads
  { // anchor-locker bulkhead closing off the point of the bow, with a small louvred door and ring
    const z = locker, pts = []; for (let i = 0; i <= 14; i++) { const y = mix(Math.max(FF - 0.05, SL.bottom(z) + 0.03), dy(z) - 0.06, i / 14); pts.push(new THREE.Vector2(side(z, y, 0.045), y)); } const all = [...pts, ...pts.slice().reverse().map((p) => new THREE.Vector2(-p.x, p.y))];
    const q = add(new THREE.ShapeGeometry(new THREE.Shape(all)), X.mahogany), uv = q.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) / 1.4, uv.getX(i) / 1.4); q.position.z = z;
    for (const x of [-0.17, 0.17]) box(0.04, 0.5, 0.02, X.mahoganyDark, x, 1.42, z + 0.012); for (const y of [1.18, 1.66]) box(0.38, 0.04, 0.02, X.mahoganyDark, 0, y, z + 0.012); for (let i = 0; i < 11; i++) box(0.3, 0.034, 0.012, X.mahogany, 0, 1.225 + i * 0.04, z + 0.012).rotation.x = 0.5; ring(0.018, 0.004, X.bronze, 0.17, 1.42, z + 0.028);
  }
  { const z = SL.roof.z0 + 0.03, hx = SL.roofHalf(z) - 0.03; add(sheet(12, 1, (u, v) => { const x = mix(-hx, hx, u); return [x, mix(dy(z) - 0.09, roofY(x, z) - 0.05, v), z, x / 1.4, v * 0.2]; }), X.mahogany); } // inside of the cabin front
  for (const s of [-1, 1]) {
    add(sheet(60, 18, (u, v) => { const z = mix(nose, zb, u), y = mix(Math.max(F - 0.02, SL.bottom(z) + 0.03), dy(z) - 0.07, v); return [s * side(z, y, 0.045), y, z, z, y]; }, s < 0), C.cream);
    for (const y of [1.0, 1.42]) tube(Array.from({ length: 26 }, (_, i) => { const z = mix(SL.bulk + 0.05, zb - 0.02, i / 25); return [s * side(z, y, 0.052), y, z]; }), 0.013, X.mahogany, 60); // rubbing battens
    for (let i = 0; i < ribs[2]; i++) { // forward cabin: oak and steel ribs in turn, as on the real boats
      const z = ribs[0] + i * ribs[1], y0 = Math.max(FF, SL.bottom(z) + 0.05);
      tube(Array.from({ length: 12 }, (_, k) => { const y = mix(y0, dy(z) - 0.08, k / 11); return [s * side(z, y, 0.062), y, z]; }), i % 2 && !oak ? 0.012 : 0.02, i % 2 && !oak ? X.iron : X.oak, 26);
    }
    const under = (z0, z1, inner) => add(sheet(24, 2, (u, v) => { const z = mix(z0, z1, u), a = inner(z), b = side(z, dy(z) - 0.07, 0.04); return [s * mix(a, Math.max(a + 0.01, b), v), dy(z) - 0.075, z, z, v * (b - a)]; }, s < 0), C.cream);
    under(SL.roof.z0 - 0.02, zb + 0.02, (z) => SL.roofHalf(z) - 0.05); under(nose, SL.roof.z0 + 0.05, () => 0); // under the side decks and foredeck
    const lid = (z0, z1, inner) => add(sheet(14, 5, (u, v) => { const z = mix(z0, z1, u), x = mix(inner, SL.roofHalf(z) - 0.04, v); return [s * x, roofY(x, z) - 0.055, z, z, x]; }, s < 0), C.cream);
    lid(SL.roof.z0, SL.sky.z0, 0); lid(SL.sky.z0, SL.sky.z1, SL.sky.hx); lid(SL.sky.z1, SL.hatch.z0, 0); lid(SL.hatch.z0, zb + 0.05, SL.hatch.hx);
    add(sheet(30, 1, (u, v) => { const z = mix(SL.roof.z0, zb, u); return [s * (SL.roofHalf(z) - 0.053), dy(z) - 0.1 + v * 0.2, z, z / 1.4, v * 0.14]; }, s < 0), X.mahogany); // board behind the moulding
    tube(Array.from({ length: 14 }, (_, i) => { const z = mix(SL.roof.z0, zb, i / 13); return [s * (SL.roofHalf(z) - 0.055), dy(z) - 0.085, z]; }), 0.017, X.mahogany, 40); // moulding under the coamings
    box(0.02, 0.09, zb - SL.hatch.z0, X.mahogany, s * SL.hatch.hx, ROOF_EDGE - 0.01, (zb + SL.hatch.z0) / 2); box(0.02, 0.1, SL.sky.z1 - SL.sky.z0, X.mahogany, s * SL.sky.hx, ROOF_EDGE + 0.02, (SL.sky.z0 + SL.sky.z1) / 2);
    box(SL.sky.hx * 2, 0.1, 0.02, X.mahogany, 0, ROOF_EDGE + 0.02, s > 0 ? SL.sky.z1 : SL.sky.z0);
  }
  box(SL.hatch.hx * 2 + 0.02, 0.09, 0.02, X.mahogany, 0, ROOF_EDGE - 0.01, SL.hatch.z0);
  for (const z of beams) { // laminated oak deckbeams
    const hx = SL.roofHalf(z) - 0.05; add(sheet(12, 4, (u, v) => { const x = mix(-hx, hx, u), y = roofY(x, z) - 0.058, k = [[-0.024, 0], [-0.024, -0.052], [0.024, -0.052], [0.024, 0], [-0.024, 0]][Math.round(v * 4)]; return [x, y + k[1], z + k[0], x / 1.4, v * 0.15]; }), X.oak);
  }
  floor(SL.foreStep, zb + 0.11, F); floor(foreFloor, SL.foreStep, FF); { const r = Math.min(0.8, side(SL.foreStep, F + 0.05, 0.05)); box(r + 0.375, FF - F, 0.03, X.mahogany, (r - 0.375) / 2, (F + FF) / 2, SL.foreStep + 0.005); } rod([-0.35, FF - 0.004, SL.foreStep + 0.014], [0.76, FF - 0.004, SL.foreStep + 0.014], 0.011, X.bronze);
  for (const z of lids) { box(0.36, 0.004, 0.36, X.mahoganyDark, 0.22, F + 0.002, z); ring(0.024, 0.005, X.bronze, 0.22, F + 0.005, z + 0.13, Math.PI / 2); } // floor hatches

  const gate = arch(0.12, 0.74, F + 0.004, 2.12); // the lower corner follows the hull
  gate.splice(1, 1, ...[0.004, 0.08, 0.16, 0.24, 0.34].map((h) => [Math.min(0.74, side(bz, F + h, 0.1)), F + h]));
  across(bz, 0.045, X.mahogany, [gate]); trim(gate, bz + 0.026); trim(gate, bz - 0.026);
  solid(-1.6, 0.12, F, 1.6, bz - 0.03, bz + 0.03); solid(0.74, 1.6, F, 1.6, bz - 0.03, bz + 0.03);
  const gap = [[-SL.hatch.hx, 1.26], [SL.hatch.hx, 1.26], [SL.hatch.hx, 2.31], [-SL.hatch.hx, 2.31]]; // the way out to the cockpit
  across(zb, 0.03, X.mahogany, [gap]); solid(-1.6, -0.36, F, 1.6, zb - 0.02, zb + 0.03); solid(0.36, 1.6, F, 1.6, zb - 0.02, zb + 0.03);
  };
  return { M, X, root, add, box, cyl, ball, rod, tube, ring, std, F, FF, W, dy, H, C, solid, furn, act, side, pull, cabinet, soft, seatPad, backPad, pillow, books, pull_, doorFace, fiddle, floor, across, arch, trim, companion, shell };
}

export function buildSloopLayout(I) {
  const { M, X, root, add, box, cyl, ball, rod, tube, ring, std, F, FF, W, dy, H, C, solid, furn, act, side, pull, cabinet, soft, seatPad, backPad, pillow, books, pull_, doorFace, fiddle, floor, across, arch, trim, companion, shell } = cabinKit(I);
  // ================================================================== shell: linings, floors, bulkheads, ceiling
  const zb = 2.13, bz = SL.bulk - 0.04;
  shell({ locker: -5.62, nose: -6.0, ribs: [-5.55, 0.4, 8], beams: [-3.1, -2.6, -1.62, -1.06, -0.14, 0.4, 0.94], foreFloor: -3.62, lids: [-0.95, 0.62] });
  across(-1.12, 0.03, X.mahogany, [], -9, -0.32); solid(-1.6, -0.32, F, 1.6, -1.135, -1.105); // washroom wall
  for (const z of [-1.16, -2.05]) box(0.05, 2.1, 0.06, X.mahoganyDark, -0.315, F + 1.08, z);
  // The mast comes down through the cabin to the keel
  { const m = cyl(0.105, 0.11, 2.34, X.spruce, 0, F + 1.16, MAST_Z, 24); m.scale.z = 1.2; for (const [y, r] of [[F + 0.03, 0.15], [2.27, 0.14]]) cyl(r, r + 0.01, 0.06, X.bronze, 0, y, MAST_Z, 24); solid(-0.1, 0.1, F, 2.3, MAST_Z - 0.1, MAST_Z + 0.11);
    const [c, x] = cv(256, 128); x.fillStyle = '#c9a052'; x.fillRect(0, 0, 256, 128); x.strokeStyle = '#4d3410'; x.lineWidth = 5; x.strokeRect(8, 8, 240, 112); x.fillStyle = '#3a270b'; x.textAlign = 'center'; x.font = 'bold 34px Georgia, serif'; x.fillText('IRONHEARTH', 128, 56); x.font = '22px Georgia, serif'; x.fillText('Ten Metre  No. 31', 128, 92);
    box(0.15, 0.075, 0.006, X.bronze, 0, 1.62, MAST_Z + 0.132); const pl = add(new THREE.PlaneGeometry(0.14, 0.066), std({ map: texOf(c), roughness: 0.35, metalness: 0.5 })); pl.position.set(0, 1.62, MAST_Z + 0.137); }

  companion();

  // ================================================================== galley (starboard, aft)
  {
    const s = 1, fx = 0.5, z0 = 0.17, z1 = 2.1, top = 0.98;
    cabinet(s, z0, z1, fx + 0.03, F + 0.09, top - 0.03, X.mahogany); cabinet(s, z0 + 0.01, z1, fx + 0.08, F, F + 0.09, X.mahoganyDark); cabinet(s, z0 - 0.015, z1, fx, top - 0.03, top, M.counterStone); furn('galley', fx, 1.5, F, top + 0.02, z0, z1);
    for (const [a, b] of [[z0 + 0.02, 0.56], [1.24, 1.66], [1.68, z1 - 0.02]]) doorFace(1, fx + 0.03, 0.2, 0.72, a, b); for (const [a, b] of [[z0 + 0.02, 0.56], [1.24, 1.66], [1.68, z1 - 0.02]]) { box(0.02, 0.15, b - a, X.mahoganyDark, fx + 0.024, 0.83, (a + b) / 2); pull_(fx + 0.012, 0.83, (a + b) / 2, 1); }
    // Gimballed cooker
    const sz = 0.9; box(0.05, 0.62, 0.62, C.black, fx + 0.035, 0.52, sz); box(0.03, 0.34, 0.54, C.stove, fx + 0.012, 0.48, sz); box(0.012, 0.17, 0.36, C.black, fx - 0.004, 0.5, sz); rod([fx - 0.03, 0.69, sz - 0.24], [fx - 0.03, 0.69, sz + 0.24], 0.01, X.steel, root, 10); for (const q of [-0.2, 0.2]) rod([fx, 0.69, sz + q], [fx - 0.03, 0.69, sz + q], 0.007, X.steel);
    box(0.03, 0.09, 0.54, C.stove, fx + 0.01, 0.78, sz); for (let i = 0; i < 4; i++) { const k = cyl(0.02, 0.022, 0.025, C.black, fx - 0.012, 0.78, sz - 0.18 + i * 0.12, 16); k.rotation.z = Math.PI / 2; }
    box(0.5, 0.025, 0.56, C.stove, fx + 0.28, top + 0.008, sz); for (const [x, z] of [[fx + 0.17, sz - 0.14], [fx + 0.17, sz + 0.14], [fx + 0.4, sz]]) { cyl(0.05, 0.06, 0.015, C.black, x, top + 0.026, z, 20); for (let i = 0; i < 4; i++) { const r = box(0.13, 0.008, 0.01, M.darkMetal, x, top + 0.042, z); r.rotation.y = i * Math.PI / 4; } }
    for (const z of [sz - 0.29, sz + 0.29]) rod([fx + 0.03, top + 0.07, z], [fx + 0.53, top + 0.07, z], 0.006, X.steel); rod([fx + 0.03, top + 0.07, sz - 0.29], [fx + 0.03, top + 0.07, sz + 0.29], 0.006, X.steel);
    { const kx = fx + 0.17, ky = top + 0.05, kz = sz - 0.14; add(new THREE.LatheGeometry([[0, 0], [0.085, 0], [0.095, 0.03], [0.085, 0.09], [0.05, 0.125], [0, 0.13]].map((p) => new THREE.Vector2(...p)), 26), C.enamel).position.set(kx, ky, kz); ball(0.014, C.black, kx, ky + 0.14, kz); ring(0.075, 0.007, C.black, kx, ky + 0.11, kz, 0, 0, 0, root, Math.PI); rod([kx, ky + 0.05, kz + 0.08], [kx, ky + 0.11, kz + 0.14], 0.012, C.enamel, root, 10, 0.008); } // kettle
    { const px = fx + 0.17, py = top + 0.05, pz = sz + 0.14; cyl(0.085, 0.08, 0.1, X.steel, px, py + 0.05, pz, 26); cyl(0.086, 0.086, 0.01, X.steel, px, py + 0.105, pz, 26); ball(0.013, C.black, px, py + 0.12, pz); rod([px - 0.08, py + 0.07, pz], [px - 0.2, py + 0.09, pz], 0.009, C.black, root, 8); }
    act('galley_stove', 'cook', 'E: Cook a Hot Meal on the Galley Stove', fx, 1.08, sz, 1.25);
    // Sink with hand pump, water bottle, ice box
    const kz = 1.46; cyl(0.15, 0.13, 0.012, X.steel, fx + 0.24, top + 0.004, kz, 30); cyl(0.128, 0.128, 0.004, C.black, fx + 0.24, top + 0.011, kz, 30); ring(0.142, 0.009, X.steel, fx + 0.24, top + 0.012, kz, Math.PI / 2);
    tube([[fx + 0.43, top, kz], [fx + 0.43, top + 0.2, kz], [fx + 0.37, top + 0.26, kz], [fx + 0.28, top + 0.23, kz], [fx + 0.27, top + 0.18, kz]], 0.012, X.bronze, 20); rod([fx + 0.43, top + 0.13, kz + 0.02], [fx + 0.36, top + 0.17, kz + 0.13], 0.007, X.bronze); ball(0.014, X.mahogany, fx + 0.36, top + 0.17, kz + 0.13);
    act('galley_water', 'water', 'E: Drink Fresh Water (Hand Pump)', fx + 0.1, 1.08, kz, 1.2);
    box(0.36, 0.022, 0.32, X.oak, fx + 0.26, top + 0.008, 1.88); box(0.1, 0.012, 0.03, X.bronze, fx + 0.26, top + 0.024, 1.78); act('galley_fridge', 'eat', 'E: Grab Food from the Ice Box', fx, 0.86, 1.88, 1.15); act('provisions_freezer', 'provisions_food', 'E: Restock Food from the Galley Locker (+Food)', fx, 0.42, 1.9, 1.05);
    box(0.24, 0.018, 0.18, X.oak, fx + 0.2, top + 0.012, 0.42); { const b = ball(0.07, std({ color: 0xc58743, roughness: 0.9 }), fx + 0.2, top + 0.06, 0.42); b.scale.set(1.0, 0.68, 1.5); } rod([fx + 0.08, top + 0.03, 0.34], [fx + 0.08, top + 0.03, 0.5], 0.008, X.mahogany); // bread board
    // Shelf behind with plates, mugs, jars and a pot of herbs
    const sy = 1.34; pull(1, z0, z1, (z) => [[side(z, sy + 0.02), sy + 0.02], [side(z, sy) - 0.2, sy + 0.02], [side(z, sy) - 0.2, sy], [side(z, sy), sy]], X.mahogany); { const n = 9; for (let i = 0; i < n; i++) { const a = mix(z0, z1, i / n), b = mix(z0, z1, (i + 1) / n); rod([side(a, sy) - 0.195, sy + 0.07, a], [side(b, sy) - 0.195, sy + 0.07, b], 0.007, X.mahogany); cyl(0.004, 0.004, 0.06, X.bronze, side(a, sy) - 0.195, sy + 0.04, a, 6); } }
    const sx = (z) => side(z, sy) - 0.11; for (let i = 0; i < 6; i++) { const q = cyl(0.085, 0.06, 0.012, C.white, sx(1.62), sy + 0.1, 1.5 + i * 0.026, 26); q.rotation.x = Math.PI / 2; } for (let i = 0; i < 5; i++) { const z = 0.62 + i * 0.1; cyl(0.032, 0.032, 0.088, X.glass, sx(z), sy + 0.0665, z, 16); cyl(0.028, 0.028, 0.06, [C.oil, C.red, C.paper, C.leaf, C.orange][i], sx(z), sy + 0.053, z, 14); cyl(0.033, 0.033, 0.016, X.oak, sx(z), sy + 0.116, z, 16); }
    for (let i = 0; i < 3; i++) I._addMug(sx(1.82) - 0.02, sy + 0.02, 1.76 + i * 0.1, [0x2c6373, 0xf1ece0, 0xb5402f][i]);
    for (let i = 0; i < 4; i++) { const z = 1.22 + i * 0.11, x = side(z, sy) - 0.2; rod([x, sy - 0.01, z], [x, sy - 0.04, z], 0.003, X.bronze); const p = [X.steel, C.black, X.steel, X.oak][i]; rod([x, sy - 0.035, z], [x, sy - 0.17, z], 0.006, p); const b = ball(0.026, p, x, sy - 0.19, z); b.scale.set(0.35, 1, 1); }
    const pot = new THREE.Group(); pot.position.set(sx(0.36), sy + 0.02, 0.36); root.add(pot); box(0.12, 0.09, 0.3, X.oak, 0, 0.045, 0, pot); const sprout = new THREE.Group(); sprout.position.y = 0.09; sprout.userData.noMerge = true; pot.add(sprout); for (let i = 0; i < 14; i++) { const l = ball(0.03, C.leaf, (i % 3 - 1) * 0.03, 0.05 + (i % 4) * 0.016, -0.12 + i * 0.018, sprout); l.scale.set(0.8, 1.2, 0.5); l.rotation.set(i, i * 2, 0); } I.planters.push({ mesh: sprout, index: 0 }); act('planter_0', 'planter', 'E: Tend Fresh Herbs & Greens', sx(0.36) - 0.15, sy + 0.05, 0.36, 1.15, { index: 0 });
    // Brass fire extinguisher and tea towel
    cyl(0.045, 0.045, 0.26, C.red, 0.44, 0.62, 0.115, 18); cyl(0.02, 0.03, 0.05, C.black, 0.44, 0.77, 0.115, 12); box(0.012, 0.26, 0.2, C.linen, fx - 0.036, 0.57, sz); for (const y of [0.5, 0.54]) box(0.014, 0.014, 0.202, C.navy, fx - 0.036, y, sz);
  }

  // ================================================================== chart table (port, aft)
  {
    const s = -1, fx = 0.52, z0 = 1.0, z1 = 2.1, top = 0.82;
    cabinet(s, z0, z1, fx + 0.03, F, top - 0.06, X.mahogany); cabinet(s, z0 - 0.015, z1, fx, top - 0.06, top, X.mahogany); furn('chart_table', -1.5, -fx, F, top + 0.03, z0, z1);
    doorFace(s, fx + 0.03, 0.16, 0.58, z0 + 0.03, 1.52, false); doorFace(s, fx + 0.03, 0.16, 0.58, 1.55, z1 - 0.03, false); box(0.02, 0.09, 0.96, X.mahoganyDark, -(fx + 0.024), 0.67, 1.55); pull_(-(fx + 0.012), 0.67, 1.3, s); pull_(-(fx + 0.012), 0.67, 1.8, s);
    const chart = add(new THREE.PlaneGeometry(0.74, 0.5), new THREE.MeshStandardMaterial({ map: I.mapTex, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); chart.rotation.set(-Math.PI / 2, 0, -Math.PI / 2); chart.position.set(-(fx + 0.3), top + 0.004, 1.52); box(0.54, 0.004, 0.8, C.paper, -(fx + 0.3), top + 0.0012, 1.52);
    rod([-(fx + 0.12), top + 0.014, 1.3], [-(fx + 0.42), top + 0.014, 1.52], 0.008, X.bronze); rod([-(fx + 0.4), top + 0.012, 1.7], [-(fx + 0.15), top + 0.012, 1.78], 0.004, C.red); ring(0.028, 0.004, X.bronze, -(fx + 0.42), top + 0.012, 1.33, Math.PI / 2); // dividers, pencil, magnifier
    { const x = -(fx + 0.5), z = 1.98; cyl(0.05, 0.06, 0.02, X.bronze, x, top + 0.01, z, 20); tube([[x, top + 0.02, z], [x, top + 0.2, z], [x + 0.05, top + 0.27, z - 0.04], [x + 0.12, top + 0.27, z - 0.08]], 0.007, X.bronze, 18); }
    // Shelf of instruments against the hull
    const iy = 1.12, ix = (z) => side(z, iy) - 0.2; pull(s, z0, z1, (z) => [[side(z, iy), iy], [ix(z) - 0.03, iy], [ix(z) - 0.03, iy - 0.02], [side(z, iy), iy - 0.02]], X.mahogany);
    const set = (z, w, h, mat) => box(0.16, h, w, mat, -(ix(z) + 0.075), iy + h / 2, z); set(1.24, 0.28, 0.15, C.black); set(1.62, 0.3, 0.19, X.mahogany); const f = (z) => -(ix(z) - 0.008);
    for (let i = 0; i < 3; i++) { const k = cyl(0.014, 0.016, 0.02, X.steel, f(1.24), iy + 0.05, 1.15 + i * 0.05, 14); k.rotation.z = Math.PI / 2; } const lcd = add(new THREE.PlaneGeometry(0.1, 0.035), new THREE.MeshBasicMaterial({ color: 0x9fd6a0 })); lcd.rotation.y = Math.PI / 2; lcd.position.set(f(1.24) + 0.004, iy + 0.105, 1.17); tube([[f(1.24), iy + 0.06, 1.34], [f(1.24) + 0.05, iy - 0.1, 1.36], [f(1.24) + 0.03, iy - 0.02, 1.4], [f(1.24), iy + 0.08, 1.38]], 0.005, C.black, 24);
    I.cabRadioDialMat = new THREE.MeshBasicMaterial({ color: 0x3a2e1a }); I.cabRadioDialMat.userData.unique = true; const dial = add(new THREE.PlaneGeometry(0.13, 0.05), I.cabRadioDialMat); dial.rotation.y = Math.PI / 2; dial.position.set(f(1.62) + 0.004, iy + 0.135, 1.62); for (let i = 0; i < 6; i++) box(0.006, 0.075, 0.012, X.oak, f(1.62) + 0.002, iy + 0.055, 1.56 + i * 0.022); for (const z of [1.52, 1.725]) { const k = cyl(0.016, 0.018, 0.02, X.bronze, f(1.62), iy + 0.05, z, 16); k.rotation.z = Math.PI / 2; }
    act('vhf_radio', 'radio_tune', 'E: Tune the VHF Radio', f(1.24) + 0.12, 1.2, 1.24, 1.2); act('cab_radio', 'cab_radio', 'E: Toggle the Cabin Radio', f(1.62) + 0.12, 1.2, 1.64, 1.2); books(-(ix(1.95) + 0.08), iy, 1.82, 2.08, s, 4);
    // Clock and barometer on the aft bulkhead, medicine box
    for (const [x, k] of [[-0.56, 0], [-0.75, 1]]) { cyl(0.075, 0.08, 0.035, X.bronze, x, 1.72, zb - 0.035, 28).rotation.x = Math.PI / 2; const [c, g] = cv(128, 128); g.fillStyle = '#f8f3e4'; g.beginPath(); g.arc(64, 64, 63, 0, 7); g.fill(); g.strokeStyle = '#26221c'; g.fillStyle = '#26221c'; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.lineWidth = i % 3 ? 2 : 5; g.beginPath(); g.moveTo(64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50); g.lineTo(64 + Math.cos(a) * 58, 64 + Math.sin(a) * 58); g.stroke(); } g.lineWidth = 5; g.beginPath(); g.moveTo(64, 64); g.lineTo(k ? 90 : 40, k ? 34 : 50); g.stroke(); g.lineWidth = 3; g.beginPath(); g.moveTo(64, 64); g.lineTo(k ? 38 : 70, k ? 92 : 20); g.stroke(); g.font = '11px Georgia'; g.textAlign = 'center'; g.fillText(k ? 'FAIR' : 'SHIP', 64, 98); const d = add(new THREE.CircleGeometry(0.063, 28), std({ map: texOf(c), roughness: 0.5 })); d.rotation.y = Math.PI; d.position.set(x, 1.72, zb - 0.0545); }
    box(0.26, 0.2, 0.1, C.white, 0.62, 1.74, zb - 0.07); box(0.02, 0.1, 0.004, C.red, 0.62, 1.74, zb - 0.122); box(0.1, 0.02, 0.0045, C.red, 0.62, 1.74, zb - 0.122); act('provisions_meds', 'provisions_meds', 'E: Take Medical Supplies from the First-Aid Box (+Meds)', 0.6, 1.62, 1.98, 1.25);
  }

  // ================================================================== saloon: two settees, drop-leaf table, stove, books
  const seatY = 0.46;
  for (const [s, z0, z1, fx, name] of [[-1, -1.08, 0.94, 0.7, 'settee_port'], [1, -1.98, 0.13, 0.68, 'settee_stbd']]) {
    cabinet(s, z0, z1, fx + 0.03, F, seatY - 0.04, X.mahogany); cabinet(s, z0, z1, fx, seatY - 0.04, seatY - 0.01, X.mahoganyDark); furn(name, s * fx, s * 1.5, F, 1.1, z0, z1);
    const n = 3; for (let i = 0; i < n; i++) { const a = mix(z0, z1, i / n) + 0.04, b = mix(z0, z1, (i + 1) / n) - 0.04; box(0.012, 0.24, b - a, X.mahoganyDark, s * (fx + 0.024), 0.25, (a + b) / 2); pull_(s * (fx + 0.014), 0.3, (a + b) / 2, s); }
    seatPad(s, z0 + 0.01, z1 - 0.01, fx, seatY - 0.01, 0.115, C.green, 2); backPad(s, z0 + 0.01, z1 - 0.01, seatY + 0.11, 0.99, C.green, 3);
    const sy = 1.05; pull(s, z0, z1, (z) => [[side(z, sy), sy], [side(z, sy) - 0.2, sy], [side(z, sy) - 0.2, sy - 0.02], [side(z, sy), sy - 0.02]], X.mahogany); // shelf above the backrest
    for (let i = 0; i < 10; i++) { const a = mix(z0, z1, i / 10), b = mix(z0, z1, (i + 1) / 10); rod([s * (side(a, sy) - 0.195), sy + 0.055, a], [s * (side(b, sy) - 0.195), sy + 0.055, b], 0.007, X.mahogany); cyl(0.004, 0.004, 0.06, X.bronze, s * (side(a, sy) - 0.195), sy + 0.03, a, 6); }
    const bx = (z) => s * (side(z, sy) - 0.1); if (s < 0) { books(bx(-0.7), sy, -1.02, -0.42, s, 2); books(bx(0.6), sy, 0.46, 0.86, s, 9); } else { books(bx(-1.6), sy, -1.92, -1.3, s, 5); books(bx(-0.2), sy, -0.16, 0.1, s, 12); }
    pillow(s * (side(z0 + 0.3, 0.72) - 0.2), 0.74, z0 + 0.27, C.red, s * -1.2, 0, 0.1); pillow(s * (side(z1 - 0.3, 0.72) - 0.2), 0.74, z1 - 0.27, C.linen, s * -1.9, 0, -0.08);
    act(name, 'lounge', s < 0 ? 'E: Sit at the Saloon Table' : 'E: Stretch Out on the Settee', s * (fx + 0.12), 0.66, (z0 + z1) / 2 + (s < 0 ? 0.25 : 0), 1.35, { pose: s < 0 ? 'sloopTable' : 'sloopSettee' });
  }
  { const g = new THREE.PlaneGeometry(0.5, 0.62, 10, 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setXYZ(i, p.getX(i) + 0.01 * Math.sin(y * 18), y, y < -0.03 ? -(y + 0.03) * 0 - 0.001 : 0.004 * Math.sin(p.getX(i) * 30)); } g.rotateX(-Math.PI / 2); g.computeVertexNormals(); const q = add(g, M.plaidThrow); q.position.set(0.95, 0.578, -0.45); box(0.012, 0.3, 0.5, M.plaidThrow, 0.655, 0.43, -0.45); } // folded throw over the settee edge
  {
    const x = -0.41, z0 = -0.92, z1 = 0.36, zc = (z0 + z1) / 2, y = 0.76, L = z1 - z0; // table on a turned leg, one leaf down
    box(0.32, 0.028, L, X.mahogany, x, y, zc); box(0.014, 0.2, L - 0.04, X.mahogany, x + 0.17, y - 0.1, zc); for (const e of [-1, 1]) { box(0.32, 0.03, 0.018, X.mahoganyDark, x, y + 0.016, zc + e * (L / 2 - 0.009)); box(0.07, 0.62, 0.05, X.mahogany, x, F + 0.36, zc + e * 0.42); box(0.26, 0.05, 0.07, X.mahoganyDark, x, F + 0.025, zc + e * 0.42); } rod([x, F + 0.2, zc - 0.42], [x, F + 0.2, zc + 0.42], 0.022, X.mahogany, root, 10);
    box(0.016, 0.03, L, X.mahoganyDark, x - 0.152, y + 0.016, zc); box(0.016, 0.03, L, X.mahoganyDark, x + 0.152, y + 0.016, zc); furn('saloon_table', x - 0.17, x + 0.18, F, y + 0.03, z0, z1);
    I._addMug(x + 0.05, y + 0.014, zc + 0.42, 0xb5402f); I._addMug(x - 0.06, y + 0.014, zc + 0.3, 0x2c6373); const bowl = add(new THREE.LatheGeometry([[0, 0], [0.05, 0], [0.11, 0.06], [0.104, 0.06], [0.046, 0.01], [0, 0.01]].map((p) => new THREE.Vector2(...p)), 28), X.oak); bowl.position.set(x, y + 0.014, zc - 0.1); for (let i = 0; i < 6; i++) ball(0.034, [C.red, C.orange, C.leaf][i % 3], x + Math.cos(i * 1.26) * (i === 5 ? 0 : 0.048), y + (i === 5 ? 0.095 : 0.062), zc - 0.1 + Math.sin(i * 1.26) * (i === 5 ? 0 : 0.048));
    box(0.17, 0.018, 0.24, C.navy, x + 0.01, y + 0.024, zc - 0.42).rotation.y = 0.2; box(0.16, 0.02, 0.22, C.paper, x + 0.012, y + 0.042, zc - 0.42).rotation.y = 0.2; act('den_books', 'read_book', 'E: Read a Cosy Book (+Morale)', x + 0.1, y + 0.1, zc - 0.42, 1.2);
  }
  box(0.44, 0.012, 1.5, M.navyRug, 0.22, F + 0.007, -0.55);
  { // charcoal stove in brass on the main bulkhead, starboard side of the way through
    const x = 0.98, z = bz + 0.12, y = 1.2; box(0.26, 0.5, 0.012, X.steel, x, y + 0.02, bz + 0.03); cyl(0.085, 0.095, 0.3, C.black, x, y, z, 26); for (const h of [-0.15, 0.15]) cyl(0.1, 0.1, 0.02, X.bronze, x, y + h, z, 26); box(0.1, 0.1, 0.02, X.bronze, x, y - 0.03, z + 0.085); I._addFlames(x, y - 0.075, z + 0.098, 0.075, 0.08); cyl(0.024, 0.024, 0.68, X.bronze, x, y + 0.44, z, 16); ring(0.032, 0.006, X.bronze, x, y + 0.5, z, Math.PI / 2); solid(0.86, 1.12, y - 0.2, y + 0.3, bz, bz + 0.24);
    I._addFramedArt(-0.62, 1.62, -1.09, 0.42, 0.3, 0, picture()); I._addFramedArt(1.3, 1.55, bz + 0.03, 0.2, 0.26, 0, picture(1));
  }
  { // net of onions and lemons slung under the deck
    const z0 = -0.75, z1 = -0.2, x = -0.98, y = 1.72, P = (u, v) => [x + (v - 0.5) * 0.22 * Math.sin(Math.PI * (0.12 + u * 0.76)), y - 0.17 * Math.sin(Math.PI * u) - 0.06 * Math.sin(Math.PI * v), mix(z0, z1, u)];
    for (let k = 0; k <= 5; k++) tube(Array.from({ length: 9 }, (_, i) => P(i / 8, k / 5)), 0.0025, X.rope, 20, root, 4); for (let i = 1; i < 11; i++) tube(Array.from({ length: 6 }, (_, k) => P(i / 11, k / 5)), 0.0025, X.rope, 10, root, 4); for (let i = 0; i < 7; i++) ball(0.034, [C.oil, C.orange, C.leaf][i % 3], x + (i % 2 ? 0.035 : -0.03), y - 0.19 + (i % 3) * 0.012, mix(z0 + 0.13, z1 - 0.13, i / 6));
  }
  { // guitar in its corner by the bulkhead
    const g = new THREE.Group(); g.position.set(0.86, 0.6, -1.83); g.rotation.set(-0.16, -0.5, 0.12); root.add(g); const b1 = cyl(0.15, 0.15, 0.085, X.spruce, 0, 0.13, 0, 30, g), b2 = cyl(0.115, 0.115, 0.085, X.spruce, 0, 0.34, 0, 30, g); b1.rotation.x = b2.rotation.x = Math.PI / 2; cyl(0.043, 0.043, 0.088, C.black, 0, 0.27, 0, 22, g).rotation.x = Math.PI / 2; box(0.045, 0.46, 0.03, X.mahoganyDark, 0, 0.66, 0.035, g); box(0.06, 0.12, 0.022, X.mahogany, 0, 0.93, 0.025, g); box(0.11, 0.014, 0.012, X.mahoganyDark, 0, 0.14, 0.048, g); for (let i = 0; i < 6; i++) rod([-0.017 + i * 0.007, 0.14, 0.055], [-0.017 + i * 0.007, 0.92, 0.054], 0.0007, X.steel, g, 3);
    act('den_guitar', 'morale_hobby', 'E: Play the Guitar (+Morale)', 0.7, 0.95, -1.75, 1.15);
  }
  // Oilskins and life jackets by the washroom wall; second herb box; deck radio is in the cockpit
  { const sy = 1.05, z = 0.2, x = -(side(z, sy) - 0.1); box(0.12, 0.09, 0.32, X.oak, x, sy + 0.045, z); const sp = new THREE.Group(); sp.position.set(x, sy + 0.09, z); sp.userData.noMerge = true; root.add(sp); for (let i = 0; i < 10; i++) { rod([0, 0, -0.13 + i * 0.028], [(i % 3 - 1) * 0.03, 0.13 + (i % 4) * 0.02, -0.13 + i * 0.028], 0.003, C.leaf, sp, 4); ball(0.022, i % 3 ? C.leaf : C.red, (i % 3 - 1) * 0.03, 0.1 + (i % 4) * 0.025, -0.13 + i * 0.028, sp); } I.planters.push({ mesh: sp, index: 1 }); act('planter_1', 'planter', 'E: Tend Cherry Tomatoes & Basil', x + 0.25, sy + 0.1, z, 1.3, { index: 1 }); }
  for (const s of [-1, 1]) for (const [z] of SL.ports.slice(1, 3)) I._addClosableCurtain(`sloop_${s > 0 ? 's' : 'p'}${z > 0 ? 'a' : 'f'}`, 'Portlight Curtain', s * (SL.roofHalf(z) - 0.085), SL.portY, z, 0.44, 0.2, -s * Math.PI / 2);
  for (const it of I.interactables) if (it.type === 'curtain') { it.floor = 0; it.radius = 1.0; }

  // ================================================================== washroom (port, forward)
  {
    const y = F, zt = -1.62, tx = -0.86; cabinet(-1, -2.08, -1.14, 0.66, y, 0.4, C.white); furn('heads_bench', -1.4, -0.66, y, 0.75, -2.08, -1.14);
    const bowl = add(new THREE.LatheGeometry([[0.1, 0], [0.12, 0.02], [0.17, 0.14], [0.19, 0.17], [0.15, 0.17], [0.12, 0.08], [0, 0.05]].map((p) => new THREE.Vector2(...p)), 28), M.porcelain); bowl.position.set(tx, 0.4, zt); bowl.scale.set(1, 1, 1.15); const seat = ring(0.165, 0.024, X.mahogany, tx, 0.578, zt, Math.PI / 2); seat.scale.set(1, 1.15, 0.6); cyl(0.19, 0.19, 0.016, X.mahogany, tx - 0.2, 0.76, zt, 26).rotation.z = Math.PI / 2 - 0.12; cyl(0.03, 0.035, 0.3, X.bronze, tx + 0.02, 0.55, zt + 0.27, 14); rod([tx + 0.02, 0.7, zt + 0.27], [tx + 0.02, 0.82, zt + 0.27], 0.008, X.steel); ball(0.02, C.black, tx + 0.02, 0.83, zt + 0.27);
    act('marine_toilet', 'toilet', 'E: Use the Marine Toilet', tx + 0.2, 0.62, zt, 1.1);
    const wx = -0.62, wz = -2.0; box(0.4, 0.03, 0.16, M.counterStone, wx, 0.98, wz); cyl(0.1, 0.06, 0.07, M.porcelain, wx, 1.0, wz + 0.02, 26); cyl(0.085, 0.085, 0.004, M.chrome, wx, 1.037, wz + 0.02, 22); tube([[wx, 1.0, wz - 0.05], [wx, 1.13, wz - 0.05], [wx, 1.14, wz], [wx, 1.11, wz + 0.02]], 0.008, X.bronze, 14);
    box(0.34, 0.46, 0.02, X.mahogany, wx, 1.52, bz + 0.035); const mir = add(new THREE.PlaneGeometry(0.28, 0.4), std({ color: 0xdfe8ee, roughness: 0.06, metalness: 1 })); mir.position.set(wx, 1.52, bz + 0.047); mir.userData.noMerge = true; I.mirrors.add(mir, 'heads');
    rod([-1.12, 1.62, -1.16], [-1.12, 1.98, -1.16], 0.009, M.chrome); rod([-1.12, 1.98, -1.16], [-1.0, 2.0, -1.28], 0.009, M.chrome); cyl(0.02, 0.05, 0.03, M.chrome, -0.99, 1.98, -1.29, 18); tube([[-1.12, 1.62, -1.16], [-1.16, 1.3, -1.18], [-1.1, 1.1, -1.17]], 0.007, M.chrome, 14); ball(0.02, X.bronze, -1.1, 1.1, -1.17);
    act('marine_shower', 'shower', 'E: Take a Warm Shower', -0.75, 1.5, -1.3, 1.1); box(0.02, 0.4, 0.22, C.linen, -0.345, 1.2, -1.32); rod([-0.35, 1.42, -1.2], [-0.35, 1.42, -1.46], 0.008, X.bronze); for (let i = 0; i < 9; i++) box(0.3, 0.02, 0.05, X.oak, -0.48, F + 0.012, -2.02 + i * 0.1);
    for (let i = 0; i < 6; i++) { const x = -0.56 + i * 0.03; cyl(0.009, 0.011, 0.07 + (i % 3) * 0.02, [C.white, C.enamel, C.oil][i % 3], wx + 0.09 + i * 0.022, 1.03, wz - 0.05, 10); if (x > 9) break; }
  }

  // ================================================================== forward cabin: V-berth, lockers, dog bed, sail bags
  {
    const y0 = FF, by = 0.82, z0 = -5.62, z1 = -3.56; for (const s of [-1, 1]) {
      pull(s, -6.35, -5.25, (z) => { const y = Math.max(by + 0.03, SL.bottom(z) + 0.1), w = Math.max(0.02, side(z, y, 0.03)); return [[w, y], [0, y], [0, y - 0.01], [w, y - 0.01]]; }, X.mahogany, { n: 14 }); // closes the point of the bow under the pillows
      pull(s, z0 + 0.3, z1, (z) => [[side(z, by, 0.045), by], [0, by], [0, by - 0.03], [side(z, by - 0.03, 0.045), by - 0.03]], X.mahogany, { n: 20 });
      pull(s, z0 + 0.3, z1 + 0.02, (z) => soft([[Math.max(0.05, side(z, by + 0.1, 0.06)), by + 0.13], [0.004, by + 0.13], [0.004, by], [Math.max(0.05, side(z, by, 0.06)), by]], 0.035), C.linen, { n: 20, smooth: true });
      pull(s, -4.85, z1 + 0.035, (z) => { const h = side(z, by + 0.12, 0.05); return soft([[h, by + 0.155 + 0.012 * Math.sin(z * 9)], [s < 0 ? 0 : 0.004, by + 0.172 + 0.01 * Math.sin(z * 7 + 1)], [0.004, by + 0.05], [h, by + 0.05]], 0.03); }, s < 0 ? C.navy : C.navy, { n: 26, smooth: true });
      pillow(s * 0.24, by + 0.24, -5.08, C.linen, s * 0.22, -1.0, 0, 0.42, 0.3);
    }
    add(sheet(2, 12, (u, v) => { const y = mix(y0, by - 0.02, v), h = side(z1, y, 0.04); return [mix(-h, h, u), y, z1 + 0.015, mix(-h, h, u) / 1.4, y]; }), X.mahogany); for (const [a, b] of [[-0.62, -0.03], [0.03, 0.62]]) { box(b - a, 0.32, 0.014, X.mahoganyDark, (a + b) / 2, 0.55, z1 + 0.02); ring(0.018, 0.004, X.bronze, (a + b) / 2, 0.62, z1 + 0.032); } box(1.8, 0.05, 0.035, X.mahoganyDark, 0, by + 0.005, z1 + 0.012); box(1.3, 0.02, 0.44, C.linen, 0, by + 0.172, -4.62); // turned-down sheet
    furn('v_berth', -1.4, 1.4, y0, by + 0.1, z0, z1 + 0.02); act('bed_master', 'bed', 'E: Rest / Sleep in the Forward Berth', 0, by + 0.2, z1 - 0.2, 1.5, { bed: 'master' });
    const hz = -4.55; for (const s of [-1, 1]) { box(0.02, 0.12, 0.6, X.mahogany, s * 0.29, dy(hz) - 0.06, hz); box(0.6, 0.12, 0.02, X.mahogany, 0, dy(hz) - 0.06, hz + s * 0.29); } const lens = add(new THREE.PlaneGeometry(0.56, 0.56), std({ color: 0xdfeef5, roughness: 0.2, metalness: 0.1 })); lens.rotation.x = Math.PI / 2; lens.position.set(0, dy(hz) - 0.05, hz); // forehatch from below
    for (const s of [-1, 1]) { const y = 1.3; pull(s, -5.3, -3.3, (z) => [[side(z, y, 0.06), y], [side(z, y, 0.06) - 0.14, y], [side(z, y, 0.06) - 0.14, y - 0.018], [side(z, y, 0.06), y - 0.018]], X.mahogany, { n: 14 }); for (let i = 0; i < 9; i++) { const a = mix(-5.3, -3.3, i / 9), b = mix(-5.3, -3.3, (i + 1) / 9), q = (z) => [s * (side(z, y, 0.06) - 0.137), y + 0.05, z]; rod(q(a), q(b), 0.006, X.mahogany); rod([q(a)[0], y, a], q(a), 0.004, X.bronze); } books(s * (side(-3.7, y, 0.06) - 0.075), y, -3.85, -3.5, s, s > 0 ? 3 : 6); }
    // Port: hanging locker for weather gear
    const lz0 = -3.02, lz1 = bz - 0.03; cabinet(-1, lz0, lz1, 0.5, y0, 1.9, X.mahogany); doorFace(-1, 0.5, y0 + 0.08, 1.82, lz0 + 0.05, lz1 - 0.05); furn('hanging_locker', -1.4, -0.5, y0, 2.0, lz0, lz1); act('suit_rack', 'suit_rack', 'E: Change Weather Gear / Marine Suit', -0.45, 1.15, (lz0 + lz1) / 2, 1.15);
    for (const [m, z] of [[C.oil, -3.1], [C.orange, -3.2]]) { const q = pull; const x = -(side(z - 0.24, 1.15) - 0.05); const b = box(0.06, 0.6, 0.24, m, x, 1.15, z - 0.1); b.rotation.z = 0.27; rod([x - 0.06, 1.44, z - 0.1], [x - 0.1, 1.48, z - 0.1], 0.008, X.bronze); if (!q) break; }
    // Starboard: small workbench with vice and tools
    const wz0 = -2.78, wz1 = bz - 0.03, wx = 0.8, wy = 1.06; cabinet(1, wz0, wz1, wx, y0, wy, X.oak); cabinet(1, wz0 - 0.01, wz1, wx - 0.02, wy, wy + 0.035, X.oak); furn('workbench', wx, 1.4, y0, wy + 0.05, wz0, wz1); doorFace(1, wx, y0 + 0.06, wy - 0.05, wz0 + 0.03, wz1 - 0.03, false);
    box(0.1, 0.06, 0.12, C.enamel, wx + 0.1, wy + 0.065, -2.62); box(0.1, 0.05, 0.03, X.steel, wx + 0.1, wy + 0.11, -2.655); box(0.1, 0.05, 0.03, X.steel, wx + 0.1, wy + 0.11, -2.59); rod([wx + 0.02, wy + 0.08, -2.72], [wx + 0.18, wy + 0.08, -2.72], 0.006, X.steel); box(0.17, 0.11, 0.26, C.red, wx + 0.16, wy + 0.09, -2.33); ring(0.04, 0.006, X.steel, wx + 0.16, wy + 0.145, -2.33, 0, Math.PI / 2, 0, root, Math.PI);
    for (let i = 0; i < 5; i++) { const z = -2.68 + i * 0.11, x = side(z, 1.5) - 0.05; rod([x, 1.42, z], [x, 1.52, z], 0.01, [C.red, X.mahogany, C.oil, X.mahogany, C.enamel][i], root, 8); rod([x, 1.52, z], [x, 1.62, z], 0.004, X.steel); } act('marine_workbench', 'workbench', 'E: Craft & Repair at the Workbench', wx, wy + 0.1, -2.55, 1.15); act('provisions_parts', 'provisions_parts', 'E: Grab Spare Parts & Tools (+Parts)', wx, 0.72, -2.3, 1.1);
    // Dog bed on the floor and bowls
    const dx = 0.42, dz = -3.24; const d = add(new THREE.TorusGeometry(0.27, 0.075, 12, 30), C.navy); d.rotation.x = Math.PI / 2; d.scale.set(1.05, 0.86, 1); d.position.set(dx, y0 + 0.07, dz); const dc = cyl(0.27, 0.27, 0.07, C.linen, dx, y0 + 0.05, dz, 28); dc.scale.set(1.05, 1, 0.86); I.rustyBedPos = { x: dx, y: y0 + 0.09, z: dz };
    for (const [i, m] of [[0, C.enamel], [1, C.red]]) { const z = 0.12 - i * 0.2, x = 0.38; cyl(0.075, 0.09, 0.05, m, x - 0.8, F + 0.025, z + 0.52, 22); cyl(0.062, 0.062, 0.004, i ? std({ color: 0x6b4428, roughness: 1 }) : std({ color: 0x9fc4d6, roughness: 0.1 }), x - 0.8, F + 0.05, z + 0.52, 20); } act('dog_bowl', 'dog_bowl', 'E: Fill Dog Food & Water Bowls', -0.42, F + 0.1, 0.55, 1.0);
    // Sail bags, coiled lines and a lamp in the point of the bow
    const bag = (x, y, z, r, L, m, ry) => { const q = add(new THREE.CapsuleGeometry(r, L, 8, 18), m); q.rotation.set(0, ry, Math.PI / 2); q.position.set(x, y, z); }; bag(-0.72, 1.45, -4.6, 0.1, 0.4, X.canvas, 1.35); bag(0.74, 1.45, -4.55, 0.1, 0.4, X.canvas, 1.8);
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) ring(0.085, 0.009, s > 0 ? X.rope : X.ropeBlue, s * 0.82 + i * 0.004, 1.86 - 0.1, bz - 0.04 - i * 0.014, 0, 0, 0).scale.y = 1.5;
  }
  // Fresh water: a strapped bottle beside the engine steps that shows how much is left
  { const x = -0.6, z = 1.72; I._addDetailedWaterContainer(x - 0.32, 0.823, z + 0.2); act('provisions_water', 'provisions_water', 'E: Refill Fresh Water from the Reserve Tank (+Water)', -0.5, 0.45, 1.75, 1.05); }

  buildSloopStores(I, { side, solid, act, F, FF }); // food and drink everywhere

  // ================================================================== lamps
  I._addWarmPendant(-0.4, 2.33, -0.28, 1.25, 5, 'cabin', 'Saloon Lamp'); I._addWarmPendant(0.25, 2.33, 0.74, 0.95, 4.2, 'cabin', 'Galley Lamp'); I._addWarmPendant(0.05, 2.32, -2.86, 1.0, 4.2, 'forepeak', 'Forward Cabin Lamp');
  I._addWallSconce(-0.86, 1.86, -1.2, 0.6, 2.8, 'heads', 'Washroom Lamp'); I._addWallSconce(-1.12, 1.55, 1.95, 0.6, 3, 'cabin', 'Chart Table Lamp'); I._addWallSconce(1.16, 1.55, -1.0, 0.6, 3, 'cabin', 'Reading Lamp');
  I._addWallSconce(-0.62, 2.12, 2.24, 0.5, 4, 'cockpit', 'Cockpit Lamp'); I._addWallSconce(0.14, 3.35, MAST_Z - 0.16, 0.55, 5, 'foredeck', 'Foredeck Lamp');
  for (const s of [-1, 1]) { const q = ball(0.02, X.bronze, s * 0.5, 1.5, -5.0); q.visible = true; }

  // ================================================================== cockpit: wheel, throttle, compass, radio, rod, gate
  const fy = W.floorY;
  {
    const z = SL.helm.z - 0.12; cyl(0.05, 0.09, 0.66, X.mahogany, 0, fy + 0.33, z, 20); cyl(0.12, 0.13, 0.03, X.bronze, 0, fy + 0.015, z, 24); box(0.22, 0.12, 0.2, X.mahogany, 0, fy + 0.7, z); solid(-0.12, 0.12, fy, fy + 1.0, z - 0.12, z + 0.16);
    cyl(0.09, 0.1, 0.05, X.bronze, 0, fy + 0.785, z, 26); { const d = add(new THREE.SphereGeometry(0.088, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), X.glass); d.position.set(0, fy + 0.81, z); const [c, g] = cv(128, 128); g.fillStyle = '#101820'; g.beginPath(); g.arc(64, 64, 63, 0, 7); g.fill(); g.fillStyle = '#f4ecd6'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 22px Georgia'; for (const [t, x, y] of [['N', 64, 18], ['E', 110, 64], ['S', 64, 110], ['W', 18, 64]]) g.fillText(t, x, y); g.beginPath(); g.moveTo(64, 32); g.lineTo(72, 64); g.lineTo(64, 96); g.lineTo(56, 64); g.fill(); const card = add(new THREE.CircleGeometry(0.08, 26), std({ map: texOf(c), roughness: 0.6 })); card.rotation.x = -Math.PI / 2; card.position.set(0, fy + 0.8135, z); } // binnacle
    const w = new THREE.Group(); w.position.set(0, fy + 0.62, z + 0.17); w.rotation.x = -0.12; w.userData.noMerge = true; root.add(w); ring(0.27, 0.017, X.mahogany, 0, 0, 0, 0, 0, 0, w); ring(0.25, 0.005, X.bronze, 0, 0, 0.012, 0, 0, 0, w); cyl(0.05, 0.05, 0.06, X.bronze, 0, 0, 0, 20, w).rotation.x = Math.PI / 2; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, c = Math.cos(a), q = Math.sin(a); rod([c * 0.04, q * 0.04, 0], [c * 0.26, q * 0.26, 0], 0.012, X.mahogany, w, 10, 0.009); rod([c * 0.27, q * 0.27, 0], [c * 0.36, q * 0.36, 0], 0.012, X.mahogany, w, 10, 0.009); ball(0.012, i ? X.mahogany : X.bronze, c * 0.36, q * 0.36, 0, w); } I.wheelMesh = w; I.wheels.push(w);
    // Throttle on the starboard bench front, engine dials beside it
    const lx = 0.435, ly = fy + 0.3, lz = z + 0.5, p = new THREE.Group(); p.position.set(lx - 0.03, ly, lz); p.userData.noMerge = true; root.add(p); cyl(0.034, 0.034, 0.03, X.bronze, lx - 0.018, ly, lz, 20).rotation.z = Math.PI / 2; cyl(0.008, 0.008, 0.2, X.steel, 0, 0.1, 0, 10, p); I.leverKnobMat = std({ color: 0x22c55e, roughness: 0.3, metalness: 0.2 }); I.leverKnobMat.userData.unique = true; ball(0.026, I.leverKnobMat, 0, 0.21, 0, p); I.leverPivot = p; I.levers.push(p);
    act('helm_lever', 'lever', 'E: Push/Pull Throttle Lever (START / STOP)', lx - 0.06, ly + 0.25, lz - 0.2, 1.8, {}, 1); act('captain_seat', 'seat', "E: Sit at the Helm", 0, fy + 0.62, 5.0, 1.7, {}, 1);
    for (const [i, x] of [[0, -0.2], [1, 0.2]]) { cyl(0.036, 0.036, 0.02, X.bronze, x, fy + 0.27, W.z1 - 0.415, 20).rotation.x = Math.PI / 2; const q = add(new THREE.CircleGeometry(0.03, 18), i ? C.white : C.paper); q.rotation.y = Math.PI; q.position.set(x, fy + 0.27, W.z1 - 0.4265); }
  }
  for (const s of [-1, 1]) { // cushions, seats, colliders
    const y = fy + 0.42, zc = 3.72; const q = pull; q(s, W.rampZ + 0.42, W.z1 - 0.06, () => soft([[W.bench - 0.015, y + 0.065], [W.hx + 0.02, y + 0.065], [W.hx + 0.02, y + 0.002], [W.bench - 0.015, y + 0.002]], 0.025), C.navy, { smooth: true });
    solid(s * W.hx, s * (W.coam + 0.02), fy - 0.05, SL.coTop(4) + 0.02, W.rampZ, W.z1); act(s < 0 ? 'cockpit_bench' : 'cockpit_bench_s', 'lounge', 'E: Sit in the Cockpit', s * 0.5, y + 0.15, zc, 1.5, { pose: s < 0 ? 'sloopCockpitP' : 'sloopCockpitS' }, 1);
  }
  solid(-W.hx, W.hx, fy - 0.05, fy + 0.5, W.z1 - 0.42, W.z1); solid(-W.coam - 0.02, W.coam + 0.02, fy - 0.05, SL.coTop(W.z1) + 0.02, W.z1 - 0.02, W.z1 + 0.05);
  { // teak box radio lashed on the cabin top, by the hatch
    const x = -0.62, y = roofY(-0.62, 1.6) + 0.01, z = 1.62; box(0.14, 0.15, 0.27, X.oak, x, y + 0.08, z); I.deckRadioDialMat = new THREE.MeshBasicMaterial({ color: 0x332b1c }); I.deckRadioDialMat.userData.unique = true; const d = add(new THREE.PlaneGeometry(0.09, 0.04), I.deckRadioDialMat); d.position.set(x, y + 0.12, z + 0.1365); for (let i = 0; i < 5; i++) box(0.1, 0.006, 0.004, C.black, x, y + 0.03 + i * 0.012, z + 0.136); rod([x + 0.05, y + 0.15, z - 0.1], [x + 0.12, y + 0.5, z - 0.14], 0.003, X.steel); box(0.16, 0.012, 0.03, X.canvas, x, y + 0.158, z);
    act('deck_radio', 'deck_radio', () => (I.deckRadioOn ? 'E: Turn OFF Deck Radio' : 'E: Play Deck Radio Music'), x + 0.1, 2.4, 2.25, 1.4, {}, 1);
  }
  { // fishing rod on the port quarter, stern gate and ladder
    const x = -(SL.beam(7.6) - 0.06), y = dy(7.6); cyl(0.024, 0.02, 0.24, X.bronze, x, y + 0.42, 7.6, 14).rotation.set(0.4, 0, 0.3); rod([x, y + 0.42, 7.6], [x - 0.75, y + 2.2, 8.8], 0.011, C.black, root, 8, 0.003); rod([x + 0.02, y + 0.36, 7.56], [x, y + 0.6, 7.72], 0.017, X.oak, root, 10); cyl(0.034, 0.034, 0.05, X.bronze, x + 0.04, y + 0.62, 7.74, 18).rotation.z = Math.PI / 2; act('fishing_rod', 'fishing_rod', 'E: Cast Fishing Rod (Fish for Food)', x + 0.2, y + 0.7, 7.6, 1.5, {}, 1);
    const g = new THREE.Group(), gy = dy(8.8); g.position.set(-0.24, gy, 8.8); g.userData.noMerge = true; root.add(g); for (const h of [0.33, 0.63]) rod([0, h, 0], [0.47, h, 0], 0.012, X.steel, g, 10); rod([0.47, 0.32, 0], [0.47, 0.64, 0], 0.012, X.steel, g, 10); ball(0.018, X.bronze, 0.47, 0.5, 0, g);
    const c = solid(-0.26, 0.26, gy, gy + 0.9, 8.75, 8.88); I.doors.door_swim_gate = { kind: 'hinged', pivot: g, collider: c, open: false, hingeX: -0.24, hingeZ: 8.8, yBase: gy, width: 0.47, height: 0.64, rotClosed: 0, rotOpen: -1.7, curRot: 0, requireStopped: true };
    act('int_swim_gate', 'swim_gate', (st) => (!I.doors.door_swim_gate.open ? (st && st.stopped ? 'E: Open the Stern Gate' : 'Stern Gate (Stop boat [F] to open)') : 'E: Climb Down & Swim (with Rusty)  |  Close gate when underway'), 0, gy + 0.6, 8.35, 1.5, { name: 'door_swim_gate' }, 1);
    act('sun_pad', 'lounge', 'E: Lie Back on the Foredeck', 0.35, dy(-5.4) + 0.4, -5.4, 1.4, { pose: 'sloopFore' }, 1);
  }
  // Solid things on deck: the cabin top (in slices so it follows its curve), hatch, windlass, sheet horse, locker, vents
  for (let i = 0; i < 9; i++) { const a = mix(SL.roof.z0, SL.hatch.z0, i / 9), b = mix(SL.roof.z0, SL.hatch.z0, (i + 1) / 9), hx = (SL.roofHalf(a) + SL.roofHalf(b)) / 2 + 0.01; solid(-hx, hx, 1.9, 2.6, a, b); }
  for (const s of [-1, 1]) solid(s * SL.hatch.hx, s * 0.93, 1.9, 2.6, SL.hatch.z0, SL.roof.z1);
  solid(-0.34, 0.34, 1.9, 2.6, -4.89, -4.21); solid(-0.22, 0.22, 1.9, 2.7, -6.55, -6.18); solid(-0.64, 0.64, 1.7, 2.4, 6.5, 6.6); solid(-0.38, 0.38, 1.7, 2.4, 6.95, 7.55); solid(-0.46, 0.46, 1.7, 2.5, 5.9, 6.2);
}

/** A small oil painting: 0 = a sloop at sunset, 1 = a lighthouse. */
export function picture(kind = 0) {
  const [c, g] = cv(256, 192), k = g.createLinearGradient(0, 0, 0, 120); k.addColorStop(0, '#355a7d'); k.addColorStop(1, '#f3c58d'); g.fillStyle = k; g.fillRect(0, 0, 256, 192); g.fillStyle = '#1f4a5e'; g.fillRect(0, 118, 256, 74);
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${i % 3 ? '250,214,160' : '20,50,70'},.25)`; g.fillRect((i * 67) % 256, 120 + ((i * 31) % 70), 8 + (i % 5) * 7, 2); }
  if (kind) { g.fillStyle = '#4a3b33'; g.beginPath(); g.ellipse(170, 124, 70, 18, 0, 0, 7); g.fill(); g.fillStyle = '#f2ead8'; g.fillRect(160, 50, 20, 66); g.fillStyle = '#b13a2e'; g.fillRect(160, 66, 20, 14); g.fillRect(160, 92, 20, 12); g.fillRect(156, 42, 28, 9); } else { g.fillStyle = '#f6efdc'; g.beginPath(); g.moveTo(128, 22); g.quadraticCurveTo(174, 80, 176, 116); g.lineTo(130, 116); g.fill(); g.beginPath(); g.moveTo(122, 36); g.quadraticCurveTo(98, 84, 82, 116); g.lineTo(122, 112); g.fill(); g.fillStyle = '#2b1a12'; g.beginPath(); g.moveTo(70, 120); g.lineTo(194, 120); g.quadraticCurveTo(170, 136, 98, 134); g.fill(); g.fillRect(125, 18, 3, 102); }
  return texOf(c);
}
