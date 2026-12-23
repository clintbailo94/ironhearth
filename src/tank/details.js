import * as THREE from 'three';
import { LOWER_FLOOR_Y as Y0, UPPER_FLOOR_Y as Y1, LOW, CABIN, DECK, FLY, STAIR1, STAIR2 } from './dims.js?v=20261223204323';
import { makePanelling, makeCladding } from '../graphics/surfaces.js?v=20261223204323';

// r30: the finishing touches. Panelled walls with a rail and cornice, switches and sockets, fireplace surround, engine-room
// pipework, cladding on the outside of the cabin, and small things on shelves and tables.
export const PAINT = { white: 0xf3ecdf, sage: 0xaebfae, navy: 0x4a6785, blush: 0xe3cdbd };

/** Wall panelling. run(axis, a, b, at, side, y0, y1, paint, ceil): axis = way the wall runs, side = which way it faces. */
export function makePanelRunner(I, { M, X, std, wall, box }) {
  const T = makePanelling(), mats = {};
  const paint = (k) => mats[k] || (mats[k] = std({ map: T.map, normalMap: T.normal, normalScale: new THREE.Vector2(0.75, 0.75), color: PAINT[k], roughness: 0.52 }));
  return (axis, a, b, at, side, y0, h, k = 'white', ceil = 0) => {
    const L = b - a; if (L < 0.03) return;
    const c = (a + b) / 2, t = 0.012, x = axis === 'x', put = (len, hh, dd, m, y, off, w = false) => { const p = [x ? len : dd, hh, x ? dd : len, m, x ? c : at + side * off, y, x ? at + side * off : c]; return w ? wall(...p) : box(...p); };
    const p = put(L, h, t, paint(k), y0 + h / 2, t / 2, true), n = Math.max(1, Math.round(L / 0.56)), uv = p.geometry.attributes.uv, q = p.geometry.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, ((x ? q.getX(i) : q.getZ(i)) / L + 0.5) * n, q.getY(i) / h + 0.5);
    p.receiveShadow = true;
    put(L, 0.11, 0.02, M.darkTeak, y0 + 0.055, 0.011); put(L, 0.032, 0.034, M.darkTeak, y0 + h + 0.012, 0.017); put(L, 0.014, 0.02, M.darkTeak, y0 + h - 0.02, 0.01);
    if (ceil) { put(L, 0.05, 0.022, X.white, ceil - 0.025, 0.011); put(L, 0.02, 0.044, X.white, ceil - 0.01, 0.022); }
  };
}

export function buildDetails(I, H) {
  const { M, X, std, wall, box, add, cyl, sph, torus, cushion, lower, CEIL0 } = H, HX = LOW.halfX;
  // Light switches and sockets: a brass plate facing along +/-x or +/-z
  const plate = (x, y, z, axis, s, socket = false) => {
    const w = 0.085, f = (a, b, m, o, dy = 0, dx = 0) => (axis === 'x' ? box(0.008, b, a, m, x + s * o, y + dy, z + dx) : box(a, b, 0.008, m, x + dx, y + dy, z + s * o));
    f(w, w, M.brass, 0.004);
    if (socket) for (const dx of [-0.018, 0.018]) f(0.012, 0.026, X.graphite, 0.0065, 0, dx); else for (const dx of [-0.018, 0.018]) f(0.012, 0.026, X.white, 0.009, 0, dx);
  };
  const vent = (x, y, z, w, h, axis, s) => { const f = (a, b, m, o, dy = 0) => (axis === 'x' ? box(0.012, b, a, m, x + s * o, y + dy, z) : box(a, b, 0.012, m, x, y + dy, z + s * o)); f(w, h, X.white, 0.006); for (let i = 0; i < 5; i++) f(w - 0.04, 0.008, M.darkMetal, 0.013, -h / 2 + 0.03 + i * (h - 0.06) / 4); };

  lower(() => {
    const cx0 = LOW.corrX0, lx1 = LOW.lobbyX1, sw = Y0 + 1.18, so = Y0 + 0.3;
    // Switches by every door, sockets near the floor, air vents up high
    plate(-0.02 + 0.14, sw, LOW.suiteZ - 0.035, 'z', -1); plate(-0.02 + 0.14, sw, LOW.suiteZ + 0.035, 'z', 1); plate(-0.02 + 0.14, sw, LOW.engZ - 0.035, 'z', -1); plate(-0.02 + 0.14, sw, LOW.engZ + 0.035, 'z', 1);
    plate(cx0 + 0.035, sw, 0.56, 'x', 1); plate(cx0 - 0.035, sw, 0.56, 'x', -1); plate(cx0 + 0.035, sw, 2.58, 'x', 1); plate(lx1 - 0.035, sw, 2.28, 'x', -1); plate(lx1 + 0.035, sw, 1.14, 'x', 1); plate(lx1 + 0.035, sw, 3.34, 'x', 1);
    plate(cx0 + 0.047, so, -1.4, 'x', 1, true); plate(-2.62, so, LOW.suiteZ + 0.047, 'z', 1, true); plate(0.62, so, LOW.suiteZ - 0.047, 'z', -1, true); plate(-1.4, so, LOW.suiteZ - 0.047, 'z', -1, true);
    vent(-0.45, Y0 + 2.0, LOW.suiteZ + 0.035, 0.34, 0.1, 'z', 1); vent(1.9, Y0 + 1.9, LOW.suiteZ - 0.035, 0.4, 0.12, 'z', -1); vent(-2.9, Y0 + 1.92, LOW.bedZ - 0.035, 0.36, 0.11, 'z', -1); vent(3.6, Y0 + 1.92, LOW.engZ - 0.035, 0.36, 0.11, 'z', -1);

    // Stairs: brackets for the handrail, and a post that finishes the panelled side
    const slope = (Y1 - Y0) / 2.4, rail = (z) => (Y0 + Y1) / 2 + 0.75 - z * slope;
    for (const z of [-0.82, 0, 0.82]) { cyl(0.007, 0.007, 0.09, M.brass, lx1 - 0.062, rail(z) - 0.03, z, 0, Math.PI / 2 - 0.35); cyl(0.024, 0.024, 0.01, M.brass, lx1 - 0.034, rail(z) - 0.045, z, 0, Math.PI / 2); }
    for (const z of [-0.97, 0.97]) sph(0.024, M.brass, lx1 - 0.09, rail(z), z);
    box(0.09, CEIL0 - Y0, 0.07, X.walnut, STAIR1.x0 - 0.04, (CEIL0 + Y0) / 2, STAIR1.zBottom + 0.02); box(0.07, 0.11, STAIR1.zBottom - STAIR1.zTop, X.walnut, STAIR1.x0 - 0.045, Y0 + 0.055, 0);
    for (const z of [-0.9, -0.3, 0.3, 0.9]) box(0.012, CEIL0 - Y0 - 0.14, 0.012, X.walnut, STAIR1.x0 - 0.063, (CEIL0 + Y0) / 2 + 0.05, z);

    // ---- grand suite: mantelpiece, hearth, logs, framed ceiling panels
    const fx = -2.6, fz = LOW.z0 + 0.04 + 0.22;
    box(2.04, 0.06, 0.4, X.walnut, fx, Y0 + 0.98, fz - 0.06); box(1.92, 0.035, 0.34, X.walnut, fx, Y0 + 0.935, fz - 0.07); for (const s of [-1, 1]) { box(0.16, 0.92, 0.05, X.walnut, fx + s * 0.86, Y0 + 0.46, fz + 0.02); box(0.19, 0.1, 0.07, X.walnut, fx + s * 0.86, Y0 + 0.05, fz + 0.025); box(0.09, 0.6, 0.012, X.oak, fx + s * 0.86, Y0 + 0.5, fz + 0.05); }
    box(1.9, 0.045, 0.42, X.graphite, fx, Y0 + 0.022, fz + 0.2);
    const bark = std({ color: 0x3a2417, roughness: 0.95 }), cut = std({ color: 0xc89b66, roughness: 0.8 }), ember = new THREE.MeshBasicMaterial({ color: 0xff6a1e });
    for (const [dx, dy, r, len, tilt, yaw] of [[-0.2, 0.05, 0.036, 0.5, 0.05, 0.12], [0.24, 0.05, 0.034, 0.46, -0.04, -0.16], [0.02, 0.11, 0.032, 0.52, 0.1, 0.05]]) {
      const L = new THREE.Group(); L.position.set(fx + dx, Y0 + 0.285 + dy, fz + 0.035); L.rotation.set(0, yaw * 0.3, Math.PI / 2 + tilt); I.group.add(L);
      L.add(new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.08, len, 10), bark)); for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.88, r * 0.88, 0.004, 10), cut); e.position.y = s * len / 2; L.add(e); }
    }
    for (let i = 0; i < 16; i++) sph(0.011 + (i % 3) * 0.004, i % 3 ? ember : bark, fx - 0.5 + i * 0.067, Y0 + 0.292, fz + 0.03 + (i % 2) * 0.012);
    // On the mantel: clock, candlesticks, a small model yacht
    cyl(0.085, 0.085, 0.05, M.brass, fx, Y0 + 1.095, fz - 0.02, Math.PI / 2, 0, 26).visible = false;
    for (const [dx, hh] of [[-0.82, 0.16], [-0.7, 0.11]]) { cyl(0.03, 0.035, 0.012, M.brass, fx + dx, Y0 + 1.017, fz - 0.03); cyl(0.007, 0.007, hh, M.brass, fx + dx, Y0 + 1.02 + hh / 2, fz - 0.03); cyl(0.011, 0.011, 0.11, X.paper, fx + dx, Y0 + 1.07 + hh, fz - 0.03); sph(0.007, X.glow, fx + dx, Y0 + 1.14 + hh, fz - 0.03, 1, 1.9, 1); }
    { const bx = fx + 0.78, by = Y0 + 1.012, bz = fz - 0.03; box(0.24, 0.018, 0.08, X.walnut, bx, by + 0.009, bz); cyl(0.006, 0.006, 0.04, M.brass, bx, by + 0.035, bz); sph(0.03, X.oak, bx, by + 0.07, bz, 3.2, 0.7, 0.9); cyl(0.003, 0.003, 0.26, X.walnut, bx, by + 0.2, bz); for (const [s, w] of [[1, 0.085], [-1, 0.065]]) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, s * w, 0, 0, 0, 0.21, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2)); add(new THREE.Mesh(g, sail), bx + s * 0.005, by + 0.095, bz + 0.002); } }
    for (const [px, pz, w, d] of [[-2.4, -4.75, 3.36, 2.66], [1.75, -5.0, 2.66, 2.46]]) {
      for (const s of [-1, 1]) { box(w + 0.18, 0.055, 0.075, X.walnut, px, CEIL0 - 0.034, pz + s * (d / 2 + 0.05)); box(0.075, 0.055, d + 0.02, X.walnut, px + s * (w / 2 + 0.05), CEIL0 - 0.034, pz); }
    }
    // Curtains-free suite wall: a tall lamp, a throw basket and books on the lounge table side
    cyl(0.14, 0.15, 0.022, M.brass, -3.95, Y0 + 0.012, -3.42); cyl(0.011, 0.011, 1.45, M.brass, -3.95, Y0 + 0.74, -3.42); cyl(0.11, 0.18, 0.22, X.paper, -3.95, Y0 + 1.52, -3.42);
    { const w = M.creamFabric; cyl(0.2, 0.16, 0.3, X.oak, -1.55, Y0 + 0.15, LOW.suiteZ - 0.32, 0, 0, 22); torus(0.2, 0.014, X.walnut, -1.55, Y0 + 0.3, LOW.suiteZ - 0.32, Math.PI / 2); cushion(0.26, 0.12, 0.22, w, -1.56, Y0 + 0.34, LOW.suiteZ - 0.32, 0.2, 0.15); cushion(0.2, 0.1, 0.2, X.blush, -1.49, Y0 + 0.38, LOW.suiteZ - 0.36, -0.2, -0.25); H.solid(-1.76, -1.34, Y0, Y0 + 0.4, LOW.suiteZ - 0.53, LOW.suiteZ - 0.1); }

    // ---- bedroom: books and glasses, framed prints over the bed, slippers
    box(0.5, 0.02, 0.12, X.oak, -3.9, Y0 + 1.62, LOW.suiteZ + 0.1); H.bookRow(-3.9, Y0 + 1.632, LOW.suiteZ + 0.1, 0.34, 'x', 4);
    for (const s of [-1, 1]) cushion(0.085, 0.045, 0.22, X.navyFabric, -2.6 + s * 0.06, Y0 + 0.042, -1.55);

    // ---- reading nook: drawer and door ring on the washer, blanket, wall light
    box(0.2, 0.09, 0.012, X.engineGrey, -2.6, Y0 + 0.78, 3.527); box(0.62, 0.012, 0.565, X.engineGrey, -2.42, Y0 + 0.88, 3.24); for (const y of [0.44, 1.32]) { cyl(0.165, 0.165, 0.012, M.windowTint, -2.42, Y0 + y + 0.02, 3.548, Math.PI / 2, 0, 26); box(0.02, 0.07, 0.02, M.chrome, -2.2, Y0 + y + 0.02, 3.548); cyl(0.024, 0.024, 0.02, M.chrome, -2.42, Y0 + y + 0.34, 3.535, Math.PI / 2, 0, 18); }
    cushion(0.5, 0.03, 0.66, M.plaidThrow, -2.98, Y0 + 0.515, LOW.engZ - 0.42);

    // ---- entertainment room: side art and marquee on the arcade machine
    const ax = 4.02, az = 1.45; for (const s of [-1, 1]) { const m = s > 0 ? X.glowViolet : X.glowBlue; for (let i = 0; i < 4; i++) { const b = box(0.5 - i * 0.09, 0.05, 0.012, i % 2 ? X.velvet : X.navyFabric, ax + 0.02, Y0 + 0.4 + i * 0.12, az + s * 0.334); b.rotation.z = 0.5; } box(0.6, 0.014, 0.012, m, ax, Y0 + 1.68, az + s * 0.334); box(0.014, 1.5, 0.012, m, ax + 0.29, Y0 + 0.9, az + s * 0.334); }
    box(0.012, 0.3, 0.34, X.engineGrey, ax - 0.314, Y0 + 0.4, az); for (const dz of [-0.07, 0.07]) { box(0.012, 0.08, 0.05, X.graphite, ax - 0.322, Y0 + 0.45, az + dz); box(0.012, 0.02, 0.006, X.ledRed, ax - 0.329, Y0 + 0.45, az + dz); }

    // ---- engine room: pipework, cable tray, console doors and floor markings
    const z1 = LOW.z1 - 0.05, copper = M.copper;
    for (const [y, m, r] of [[2.0, copper, 0.02], [1.93, X.engineBlue, 0.024], [1.85, M.chrome, 0.016]]) cyl(r, r, HX * 2 - 0.5, m, 0, Y0 + y, z1 - 0.06, 0, Math.PI / 2);
    for (let i = 0; i < 9; i++) box(0.03, 0.26, 0.05, M.darkMetal, -3.6 + i * 0.9, Y0 + 1.93, z1 - 0.035);
    for (const [x, m, top] of [[-1.35, copper, 2.0], [1.45, X.engineBlue, 1.93], [-3.3, copper, 2.0], [3.3, M.chrome, 1.85]]) { cyl(0.018, 0.018, top - 0.4, m, x, Y0 + 0.4 + (top - 0.4) / 2, z1 - 0.06); torus(0.045, 0.009, X.ledRed, x, Y0 + 1.1, z1 - 0.11); cyl(0.006, 0.006, 0.06, M.brass, x, Y0 + 1.1, z1 - 0.085, Math.PI / 2); for (const a of [0, Math.PI / 2]) box(0.085, 0.008, 0.008, X.ledRed, x, Y0 + 1.1, z1 - 0.11).rotation.z = a; box(0.1, 0.05, 0.06, M.darkMetal, x, Y0 + 0.42, z1 - 0.06); }
    for (const x of [-0.42, 0.2, 0.82]) { box(0.54, 0.66, 0.018, X.engineGrey, x, Y0 + 0.47, LOW.z1 - 0.345); box(0.02, 0.14, 0.024, M.chrome, x + 0.2, Y0 + 0.52, LOW.z1 - 0.36); for (let i = 0; i < 4; i++) box(0.24, 0.01, 0.022, X.graphite, x - 0.06, Y0 + 0.66 + i * 0.028, LOW.z1 - 0.346); }
    box(1.76, 0.035, 0.34, X.engineGrey, 0.2, Y0 + 0.915, LOW.z1 - 0.21); for (let i = 0; i < 6; i++) { cyl(0.012, 0.012, 0.03, i % 2 ? M.chrome : X.ledRed, -0.4 + i * 0.24, Y0 + 0.945, LOW.z1 - 0.29); }
    const yellow = std({ color: 0xe6b422, roughness: 0.7 }); for (const s of [-1, 1]) for (let i = 0; i < 12; i++) box(0.06, 0.004, 0.085, i % 2 ? yellow : X.rubber, s * 1.5, Y0 + 0.004, LOW.engZ + 0.5 + i * 0.17).visible = i % 2 === 1;
    for (const x of [-2.35, 2.35]) { box(0.36, 0.03, LOW.z1 - LOW.engZ - 0.3, M.darkMetal, x, CEIL0 - 0.12, (LOW.engZ + LOW.z1) / 2); for (let i = 0; i < 3; i++) cyl(0.012, 0.012, LOW.z1 - LOW.engZ - 0.3, [X.rubber, X.ledRed, X.engineBlue][i], x - 0.08 + i * 0.08, CEIL0 - 0.092, (LOW.engZ + LOW.z1) / 2, Math.PI / 2); }
    { const c = document.createElement('canvas'); c.width = 256; c.height = 96; const g = c.getContext('2d'); g.fillStyle = '#f2c230'; g.fillRect(0, 0, 256, 96); g.fillStyle = '#1a1a1a'; g.fillRect(6, 6, 244, 84); g.fillStyle = '#f2c230'; g.font = 'bold 30px Arial'; g.textAlign = 'center'; g.fillText('ENGINE ROOM', 128, 44); g.font = '18px Arial'; g.fillText('Ear protection required', 128, 72); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; add(new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.15), std({ map: t, roughness: 0.5 })), -1.3, Y0 + 1.6, LOW.engZ + 0.045); }
  });

  // =================================================================== main deck: outside of the cabin and patio
  {
    const T = makeCladding(), clad = std({ map: T.map, normalMap: T.normal, normalScale: new THREE.Vector2(0.7, 0.7), color: 0xe9d6bd, roughness: 0.5 }), cx = CABIN.halfX, zA = CABIN.z1 + 0.055, hh = CABIN_TOP - Y1;
    for (const s of [-1, 1]) { // teak boards either side of the patio doors
      const a = 0.82, b = cx + 0.05, w = b - a, p = wall(w, hh - 0.1, 0.016, clad, s * (a + b) / 2, Y1 + hh / 2 + 0.05, zA + 0.008), uv = p.geometry.attributes.uv, q = p.geometry.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, q.getX(i), q.getY(i));
      box(w, 0.1, 0.03, X.graphite, s * (a + b) / 2, Y1 + 0.05, zA + 0.014); box(0.05, hh, 0.034, X.walnut, s * (b - 0.02), Y1 + hh / 2, zA + 0.016);
      // A lantern on each side of the doors
      const lx = s * 1.12, ly = Y1 + 1.72; box(0.06, 0.16, 0.02, M.brass, lx, ly, zA + 0.026); box(0.02, 0.02, 0.1, M.brass, lx, ly + 0.05, zA + 0.07); cyl(0.05, 0.05, 0.012, M.brass, lx, ly + 0.06, zA + 0.12); cyl(0.04, 0.04, 0.12, M.glassPane, lx, ly - 0.006, zA + 0.12); cyl(0.02, 0.02, 0.07, X.glow, lx, ly - 0.02, zA + 0.12); cyl(0.05, 0.05, 0.012, M.brass, lx, ly - 0.072, zA + 0.12);
    }
    box(1.64, hh - 2.06, 0.016, clad, 0, Y1 + 2.06 + (hh - 2.06) / 2, zA + 0.008);
    // Boot tray, coiled rope and hooks with a jacket beside the door
    box(0.5, 0.016, 0.3, X.rubber, 1.35, Y1 + 0.02, zA + 0.24).visible = false;
  }
  { // Bridge bar: slatted front, shelf, sink; a cool box by the loungers
    const bx = -0.95, bz = 1.9; for (let i = 0; i < 13; i++) box(0.018, 0.74, 0.085, M.teakFloor, bx + 0.266, Y2 + 0.45, bz - 0.66 + i * 0.11); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) box(0.085, 0.74, 0.018, M.teakFloor, bx - 0.17 + i * 0.11, Y2 + 0.45, bz + s * 0.756);
    box(0.54, 0.06, 1.52, X.graphite, bx, Y2 + 0.03, bz); cyl(0.013, 0.013, 1.4, M.chrome, bx + 0.33, Y2 + 0.2, bz, Math.PI / 2); for (const s of [-1, 1]) cyl(0.01, 0.01, 0.08, M.chrome, bx + 0.3, Y2 + 0.2, bz + s * 0.6, 0, Math.PI / 2);
    cyl(0.13, 0.11, 0.012, X.engineGrey, bx, Y2 + 0.945, bz - 0.4, 0, 0, 24).visible = false; torus(0.05, 0.007, M.chrome, bx - 0.12, Y2 + 1.04, bz + 0.5, 0, Math.PI / 2, Math.PI); for (let i = 0; i < 3; i++) { cyl(0.028, 0.02, 0.09, M.glassPane, bx + 0.12, Y2 + 0.99, bz - 0.05 + i * 0.09); }
  }
  void DECK; void FLY; void STAIR2;
}
const Y2 = 4.95, CABIN_TOP = Y2 - 0.19;
const sail = new THREE.MeshStandardMaterial({ color: 0xf6f1e4, roughness: 0.9, side: THREE.DoubleSide });
