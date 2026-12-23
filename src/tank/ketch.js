// r32: the outside of the fourth boat, a small teak ocean ketch drawn after Suhaili, the 32 ft boat that made the first
// non-stop solo voyage round the world in 1968-69: pointed at both ends, two masts, a bowsprit, a tiller and a rudder hung on the stern.
// All shapes come from the curves in dims.js (SL). As on the sloop, the sails are for show and never change the speed.
import * as THREE from 'three';
import { SL } from './dims.js?v=20261223223119';
import { sheet, kit, sloopMats, deckGear, hullKit, hullTexture, cabinTop, cockpitWell, sailMaterial, mergeInto, redEnsign, roofY, ROOF_EDGE, cv, texOf } from './sloop.js?v=20261223223119';

const mix = (a, b, t) => a + (b - a) * t;
/** The sternpost line: where the rudder hangs, raked aft. */
const post = (y) => 3.72 + (y + 0.79) * 0.425;

export function buildKetch(tank, root) {
  const X = sloopMats(), { add, box, cyl, ball, rod, tube, ring } = kit(root), { cowl, cleat, winch } = deckGear(root), { skin, line, rim, foil, deckStrip, margins } = hullKit(root);
  const dy = SL.deckY, W = SL.well, R = SL.roof, std = (o) => new THREE.MeshStandardMaterial(o);
  const white = std({ color: 0xf3f1eb, roughness: 0.4 }), blue = std({ color: 0x2b5f9e, roughness: 0.35 });

  // ------------------------------------------------------------------ hull
  const topMat = new THREE.MeshPhysicalMaterial({ map: hullTexture({ bottom: '#24406b', boot: '#24406b', gold: '#e9e4d6' }), roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.14 });
  topMat.userData.unique = true; skin(topMat);
  line(0.13, 0.085, 0.006, blue); line(0.235, 0.01, 0.006, X.gold);
  rim(0.1, 0.05, -0.005, 0.012, X.mahogany, SL.bow + 0.06, SL.stern - 0.05); rim(0.045, 0.035, -0.1, -0.024, X.mahogany, SL.bow + 0.2, SL.stern - 0.2); // bulwark and rubbing strake
  const spine = (z0, z1, m, r, n = 24) => tube(Array.from({ length: n + 1 }, (_, i) => { const z = mix(z0, z1, i / n); return [0, SL.bottom(z) - 0.005, z]; }), r, m, n * 3);
  spine(-4.95, -4.27, X.mahogany, 0.05); spine(-4.27, -2.6, X.lead, 0.055); spine(4.44, 4.95, X.mahogany, 0.05); spine(3.6, 4.44, X.lead, 0.055); // stem and sternpost
  rod([0, 2.3, -4.95], [0, 2.56, -4.99], 0.055, X.mahogany, root, 10); rod([0, 2.02, 4.93], [0, 2.26, 5.0], 0.055, X.mahogany, root, 10);

  // Long keel, propeller opening, and the big rudder hung on the outside
  const ss = THREE.MathUtils.smoothstep, lead = (y) => (y < 0 ? mix(-1.9, -3.0, (y + 0.79) / 0.79) : mix(-3.0, -3.66, Math.min(1, y / 0.36)));
  const keel = foil(-0.79, 0.62, lead, (y) => post(y) - 0.02 - 0.34 * ss(y, -0.5, -0.4) * (1 - ss(y, 0, 0.1)), (y) => 0.12 + 0.07 * Math.max(0, y + 0.4), 30);
  { const p = keel.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, Math.min(p.getY(i), SL.bottom(p.getZ(i)) + 0.03)); keel.geometry.computeVertexNormals(); } // the keel stops at the planking, not up in the cabin
  box(0.2, 0.03, 5.3, X.lead, 0, -0.79, 0.98);
  const trail = (y) => post(y) + 0.02 + 0.46 * (0.75 + 0.25 * Math.sin(Math.PI * Math.min(1, (y + 0.72) / 1.5))) - 0.14 * ss(y, 0.7, 1.7);
  foil(-0.72, 0.95, (y) => post(y) + 0.03, trail, () => 0.045, 16);
  { const g = foil(0.95, 1.72, (y) => post(y) + 0.03, trail, () => 0.045, 8); g.material = white; }
  const slab = (pts, x, t, m) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), { depth: t, bevelEnabled: false }), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) / 1.4, uv.getX(i) / 1.4); g.rotateY(-Math.PI / 2); g.translate(x + t / 2, 0, 0); return add(g, m); };
  slab([[post(1.6) + 0.05, 1.6], [post(1.6) + 0.33, 1.6], [post(2.38) + 0.2, 2.38], [post(2.38) + 0.06, 2.38]], 0, 0.1, X.mahogany); // rudder head
  for (const y of [-0.55, 0.35, 1.05, 1.62]) { box(0.13, 0.05, 0.34, X.bronze, 0, y, post(y) + 0.1); rod([0, y - 0.05, post(y) + 0.02], [0, y + 0.06, post(y) + 0.06], 0.02, X.bronze, root, 8); } // hangings
  rod([0, -0.2, 3.4], [0, -0.2, 3.74], 0.026, X.bronze); tank.sloopProp = { x: 0, y: -0.2, z: 3.74, r: 0.2 };

  // Name on both bows
  { const [c, x] = cv(1024, 128); x.textAlign = 'center'; x.fillStyle = '#24406b'; x.font = 'bold 96px Georgia, serif'; x.fillText('IRONHEARTH', 512, 96); const m = std({ map: texOf(c), transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    for (const s of [-1, 1]) add(sheet(16, 2, (u, v) => { const z = mix(-3.95, -2.75, u), y = dy(z) - 0.43 + v * 0.14; return [s * (SL.half(z, y) + 0.008), y, z, s > 0 ? 1 - u : u, v]; }, s < 0), m); }

  // ------------------------------------------------------------------ deck and cabin top, all in teak
  deckStrip(-4.72, R.z0, () => 0.06, 30); deckStrip(R.z0, R.z1, (z) => SL.roofHalf(z) - 0.03); deckStrip(W.z0, W.z1, () => W.coam - 0.01); deckStrip(W.z1, 4.75, () => 0.06);
  margins([[-4.85, R.z0], [W.z1, 4.85]]);
  cabinTop(root, [R.z0, -2.15, -1.8, -0.1, R.z1], 0.62, X.deck);
  cowl(-0.42, ROOF_EDGE + 0.03, -2.1); cowl(0.42, ROOF_EDGE + 0.03, -2.1);
  cockpitWell(root, 2.95);

  // ------------------------------------------------------------------ foredeck: hatch, windlass, anchors, bowsprit
  {
    const z = -3.05, y = dy(z); box(0.6, 0.12, 0.58, X.mahogany, 0, y + 0.05, z); box(0.66, 0.035, 0.64, X.mahogany, 0, y + 0.125, z); for (const x of [-0.18, 0.18]) box(0.05, 0.014, 0.16, X.bronze, x, y + 0.148, z + 0.23);
    const g = add(new THREE.CircleGeometry(0.13, 26), X.glass); g.rotation.x = -Math.PI / 2; g.position.set(0, y + 0.147, z); ring(0.135, 0.015, X.bronze, 0, y + 0.143, z, Math.PI / 2);
    const wz = -3.86, wy = dy(wz); box(0.36, 0.05, 0.24, X.mahoganyDark, 0, wy + 0.025, wz); for (const s of [-1, 1]) { box(0.07, 0.34, 0.1, X.mahogany, s * 0.14, wy + 0.17, wz - 0.04); cyl(0.06, 0.06, 0.08, X.bronze, s * 0.225, wy + 0.2, wz - 0.04, 18).rotation.z = Math.PI / 2; } cyl(0.055, 0.055, 0.22, X.iron, 0, wy + 0.2, wz - 0.04, 18).rotation.z = Math.PI / 2; // bitts and windlass
    rod([0, wy + 0.13, wz - 0.12], [0, 2.7, -6.7], 0.062, X.spruce, root, 18, 0.048); for (const [q, r] of [[-4.95, 0.075], [-6.62, 0.06]]) { const t = (q - wz + 0.12) / (-6.7 - wz + 0.12); cyl(r, r, 0.06, X.bronze, 0, mix(wy + 0.13, 2.7, t), q, 18).rotation.x = Math.PI / 2; }
    rod([0, 2.66, -6.62], [0, 1.06, -4.36], 0.009, X.wire); for (const s of [-1, 1]) rod([0, 2.69, -6.62], [s * (SL.beam(-3.9) - 0.01), dy(-3.9) - 0.12, -3.9], 0.007, X.wire); // bobstay and side stays
    for (let i = 0; i < 9; i++) { const lz = wz - 0.16 - i * 0.07, q = add(new THREE.TorusGeometry(0.022, 0.007, 5, 9), X.iron); q.scale.y = 1.5; q.rotation.set(Math.PI / 2, i % 2 ? Math.PI / 2 : 0, 0); q.position.set(0.1, dy(lz) + 0.024, lz); }
    const ax = -0.4, az = -3.72, ay = dy(az) + 0.05; rod([ax, ay, az - 0.38], [ax + 0.06, ay, az + 0.42], 0.022, X.iron); rod([ax - 0.13, ay, az + 0.33], [ax + 0.24, ay, az + 0.36], 0.018, X.iron); tube([[ax - 0.17, ay + 0.02, az - 0.2], [ax - 0.1, ay, az - 0.35], [ax, ay, az - 0.4], [ax + 0.1, ay, az - 0.35], [ax + 0.17, ay + 0.02, az - 0.2]], 0.022, X.iron, 16); // fisherman anchor
  }
  for (const s of [-1, 1]) { cleat(s * (SL.beam(-3.4) - 0.13), dy(-3.4), -3.4, 0.2, s * -0.35); cleat(s * (SL.beam(0) - 0.13), dy(0), 0, 0.2); cleat(s * (SL.beam(4.3) - 0.15), dy(4.3), 4.3, 0.18, s * 0.5); }

  // ------------------------------------------------------------------ guard rails, bow rail and the big steel rail beyond the rudder
  const posts = [-3.7, -2.6, -1.4, -0.2, 1.0, 2.2, 3.2], H = 0.66, at = (s, z, h) => [s * (SL.beam(z) - 0.055), dy(z) + h, z];
  for (const s of [-1, 1]) {
    for (const z of posts) { rod(at(s, z, 0), at(s, z, H), 0.0125, X.steel, root, 10, 0.011); cyl(0.028, 0.034, 0.05, X.bronze, ...at(s, z, 0.025), 12); ball(0.016, X.steel, ...at(s, z, H)); }
    const end = s > 0 ? 3.86 : 4.0; rod(at(s, end, 0), at(s, end, H), 0.0145, X.steel, root, 10); rod([s * 0.2, dy(-4.6), -4.6], [s * 0.24, dy(-4.6) + H, -4.6], 0.0145, X.steel, root, 10); rod(at(s, -4.1, 0), at(s, -4.1, H), 0.0145, X.steel, root, 10);
    for (const h of [H - 0.01, H * 0.52]) tube([at(s, -4.1, h), ...posts.map((z) => at(s, z, h)), at(s, end, h)], 0.0045, X.wire, 80, root, 5);
  }
  for (const h of [H, H * 0.52]) {
    tube([at(-1, -4.1, h), [-0.26, dy(-4.6) + h, -4.6], [-0.13, dy(-4.9) + h + 0.03, -5.1], [0, dy(-4.9) + h + 0.05, -5.25], [0.13, dy(-4.9) + h + 0.03, -5.1], [0.26, dy(-4.6) + h, -4.6], at(1, -4.1, h)], 0.0145, X.steel, 40);
    tube([at(-1, 4.0, h), [-0.62, dy(4.6) + h, 4.62], [-0.46, 2.12 + h, 5.2], [-0.24, 2.14 + h, 5.56], [0, 2.15 + h, 5.66], [0.24, 2.14 + h, 5.56], [0.46, 2.12 + h, 5.2], [0.58, dy(4.6) + h, 4.7], at(1, 4.37, h)], 0.0145, X.steel, 60);
  }
  rod(at(1, 4.37, 0), at(1, 4.37, H), 0.0145, X.steel, root, 10);
  // V-shaped bumkin that carries the after stay and the mizzen sheet
  for (const s of [-1, 1]) { rod([s * 0.5, dy(4.4) + 0.05, 4.4], [0, 2.24, 6.72], 0.034, X.mahogany, root, 12, 0.028); rod([s * 0.36, 2.2, 5.05], [s * 0.47, 2.12 + H, 5.2], 0.0125, X.steel, root, 8); rod([s * 0.21, 2.22, 5.75], [s * 0.2, 2.14 + H, 5.58], 0.0125, X.steel, root, 8); }
  cyl(0.05, 0.05, 0.07, X.bronze, 0, 2.24, 6.72, 16).rotation.x = Math.PI / 2; rod([0, 2.22, 6.68], [0, 1.0, 4.6], 0.008, X.wire);

  // ------------------------------------------------------------------ wind vane ("the Admiral"): a plywood blade on a steel frame each side
  for (const s of [-1, 1]) {
    const z = s > 0 ? 3.56 : 3.72, x = s * (SL.beam(z) + 0.16), y = dy(z), b = SL.beam(z) - 0.06; rod([x, y + 0.2, z], [x, y + 1.05, z], 0.02, X.steel, root, 12); rod([s * b, y + 0.02, z - 0.22], [x, y + 0.8, z], 0.014, X.steel, root, 10); rod([s * b, y + 0.02, z + 0.12], [x, y + 0.8, z], 0.014, X.steel, root, 10); rod([s * b, y + 0.2, z], [x, y + 0.2, z], 0.014, X.steel, root, 10);
    cyl(0.05, 0.05, 0.04, X.bronze, x, y + 0.86, z, 18); const g = new THREE.Group(); g.position.set(x, y + 1.0, z); g.rotation.y = 0.32; root.add(g); rod([0, 0, 0], [0, 0.72, 0.12], 0.012, X.steel, g, 8); const v = box(0.014, 0.5, 0.36, X.mahogany, 0, 0.5, 0.2, g); v.rotation.x = 0.1; box(0.03, 0.05, 0.372, blue, 0, 0.7, 0.22, g).rotation.x = 0.1; ball(0.045, X.lead, 0, 0.02, -0.2, g); rod([0, 0.02, -0.2], [0, 0.02, 0.05], 0.009, X.steel, g, 8);
  }

  // ------------------------------------------------------------------ rig: two varnished masts, wire rigging
  const WR = 0.0062, [mz, nz] = SL.masts, MT = 13.2, NT = 9.2, S1 = 7.9;
  const mast = (z, y0, y1, r0, r1) => { const m = add(new THREE.CylinderGeometry(r1, r0, y1 - y0, 20, 12), X.spruce); m.position.set(0, (y1 + y0) / 2, z); m.scale.z = 1.15; const uv = m.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * (y1 - y0) * 0.7, uv.getX(i) * 0.5); cyl(r1 + 0.02, r1 + 0.02, 0.05, X.bronze, 0, y1 + 0.02, z, 16); };
  mast(mz, 2.3, MT, 0.1, 0.06); mast(nz, dy(nz) - 0.05, NT, 0.078, 0.048);
  cyl(0.145, 0.165, 0.07, X.bronze, 0, R.top + 0.02, mz, 24); cyl(0.122, 0.16, 0.12, X.canvas, 0, R.top + 0.1, mz, 24); cyl(0.12, 0.14, 0.06, X.bronze, 0, dy(nz) + 0.02, nz, 22); cyl(0.095, 0.125, 0.1, X.canvas, 0, dy(nz) + 0.09, nz, 22);
  for (const y of [S1, 11.4, 4.6]) cyl(0.096, 0.1, 0.08, X.bronze, 0, y, mz, 18); cyl(0.07, 0.072, 0.07, X.bronze, 0, 7.6, nz, 16);
  const stay = (s, z, ...pts) => { // chainplate, bottlescrew, wire
    const a = [s * (SL.beam(z) - 0.02), dy(z) + 0.02, z], b = pts[0], d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), k = (n) => [a[0] + d.x * n, a[1] + d.y * n, a[2] + d.z * n];
    box(0.012, 0.3, 0.05, X.bronze, s * (SL.beam(z) + 0.004), a[1] - 0.03, z); rod(k(0.04), k(0.36), 0.013, X.bronze, root, 10); rod(k(0.12), k(0.28), 0.02, X.bronze, root, 6); rod(k(0.34), b, WR, X.wire); for (let i = 0; i < pts.length - 1; i++) rod(pts[i], pts[i + 1], WR, X.wire);
  };
  const coil = (x, y, z, n, m, r = 0.085, ry = Math.PI / 2) => { for (let i = 0; i < n; i++) ring(r - (i % 2) * 0.006, 0.0085, m, x + (i - n / 2) * 0.012 * Math.sin(ry), y - (i % 3) * 0.008, z + (i - n / 2) * 0.012 * Math.cos(ry), 0, ry + (i - n / 2) * 0.05).scale.y = 1.75; };
  for (const s of [-1, 1]) {
    rod([0, S1, mz], [s * 0.68, S1 + 0.1, mz + 0.05], 0.03, X.spruce, root, 10, 0.02).scale.z = 0.6; ball(0.022, X.bronze, s * 0.68, S1 + 0.1, mz + 0.05);
    stay(s, mz + 0.05, [s * 0.68, S1 + 0.1, mz + 0.05], [0, MT - 0.35, mz]); stay(s, mz - 0.3, [0, S1 - 0.08, mz]); stay(s, mz + 0.42, [0, S1 - 0.08, mz]); stay(s, 3.42, [0, 7.6, nz]); stay(s, 3.78, [0, 7.6, nz]);
    rod([s * 0.105, 3.3, mz + 0.03], [s * 0.06, MT - 0.5, mz + 0.04], 0.005, X.rope); rod([s * 0.115, 3.3, mz - 0.03], [s * 0.06, 11.3, mz - 0.05], 0.005, s > 0 ? X.ropeBlue : X.rope); rod([s * 0.08, 3.1, nz + 0.03], [s * 0.05, NT - 0.3, nz + 0.04], 0.005, X.rope); // halyards
    cleat(s * 0.115, 3.12, mz, 0.14); coil(s * 0.15, 2.98, mz, 6, s > 0 ? X.ropeBlue : X.rope); cleat(s * 0.09, 2.95, nz, 0.12); coil(s * 0.12, 2.82, nz, 5, X.rope, 0.07); coil(s * (SL.beam(1.6) - 0.1), dy(1.6) + H - 0.16, 1.6, 6, s > 0 ? X.rope : X.ropeBlue, 0.095); coil(s * 0.5, 2.6, 4.98, 5, s > 0 ? X.ropeBlue : X.rope, 0.08);
    const lx = SL.beam(mz) - 0.06; box(0.02, 0.16, 0.28, X.mahogany, s * lx, dy(mz) + 1.0, mz + 0.05); cyl(0.038, 0.043, 0.1, s < 0 ? X.red : X.green, s * (lx + 0.052), dy(mz) + 1.0, mz); cyl(0.048, 0.048, 0.014, X.bronze, s * (lx + 0.052), dy(mz) + 1.058, mz); // side lights
  }
  const tip = [0, 2.72, -6.6], jh = [0, MT - 0.25, mz - 0.08], stem = [0, 2.56, -4.92], sh = [0, 9.6, mz - 0.1];
  rod(tip, jh, 0.0075, X.wire); rod(stem, sh, 0.0075, X.wire); rod([0, MT - 0.05, mz + 0.06], [0, NT - 0.05, nz - 0.05], 0.006, X.wire); rod([0, NT - 0.05, nz + 0.05], [0, 2.28, 6.68], 0.0065, X.wire);
  rod([0, MT, mz + 0.05], [0, MT + 0.5, mz + 0.05], 0.006, X.steel); { const [c, x] = cv(256, 96); x.fillStyle = '#2b5f9e'; x.beginPath(); x.moveTo(0, 0); x.lineTo(256, 48); x.lineTo(0, 96); x.fill(); x.fillStyle = '#fff'; x.fillRect(40, 20, 16, 56); x.fillRect(20, 40, 56, 16); const f = add(new THREE.PlaneGeometry(0.5, 0.2), std({ map: texOf(c), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 })); f.rotation.y = -Math.PI / 2; f.position.set(0, MT + 0.38, mz + 0.31); } // burgee

  // Sails. They swing a hand's breadth, nothing more.
  const clock = { value: 0 };
  const boomSail = (z, B, BL, foot, luff, rake, roach, kind) => {
    const g = new THREE.Group(); g.position.set(0, 0, z + 0.11); g.userData.noMerge = true; g.rotation.y = rake; root.add(g);
    const q = rod([0, B, 0.02], [0, B + 0.05, BL], 0.05, X.spruce, g, 16, 0.04); const uv = q.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * BL * 0.7, uv.getX(i) * 0.4); ball(0.045, X.bronze, 0, B + 0.05, BL, g); box(0.08, 0.1, 0.1, X.bronze, 0, B, 0, g);
    rod([0, B + 0.05, BL - 0.04], [0, B + luff + 0.1, 0.02], 0.0035, X.wire, g); for (let i = 0; i < Math.floor(luff / 0.5); i++) box(0.022, 0.04, 0.045, X.bronze, 0, B + 0.35 + i * 0.5, 0.0, g);
    return [g, () => { mergeInto(g); g.add(new THREE.Mesh(sheet(16, 34, (u, v) => { const c = foot * (1 - v) + 0.1 + roach * Math.sin(Math.PI * Math.pow(v, 0.85)), tw = 0.02 + v * 0.18, belly = 0.045 * c * Math.sin(Math.PI * Math.pow(u, 0.72)) * Math.min(1, v * 7 + 0.05); return [-(c * u * Math.sin(tw) + belly), B + 0.09 + u * 0.05 * (1 - v) + v * luff, 0.04 + c * u * Math.cos(tw), u, v]; }), sailMaterial(kind, clock))); }];
  };
  const [boom, sail1] = boomSail(mz, 3.78, 3.72, 3.5, 9.05, -0.13, 0.28, 'plain'), [mizzen, sail2] = boomSail(nz, 3.86, 1.95, 1.78, 5.0, -0.15, 0.03, 'plain');
  rod([0, 3.72, 1.0], [0, 2.75, 0.03], 0.006, X.wire, boom); for (const d of [0, 0.12]) rod([0, 3.77, 3.55 - d], [0.0, 2.78, nz - mz - 0.11 - 0.1], 0.0065, X.rope, boom); box(0.04, 0.1, 0.06, X.mahoganyDark, 0, 3.7, 3.5, boom); // mainsheet to a block on the mizzen mast
  rod([0, 3.85, 1.85], [0.1, 2.3, 6.62 - nz - 0.11], 0.006, X.rope, mizzen); box(0.04, 0.09, 0.06, X.mahoganyDark, 0, 3.78, 1.84, mizzen); sail1(); sail2();
  box(0.09, 0.1, 0.09, X.bronze, 0, 2.76, nz - 0.09);
  const jib = new THREE.Group(); jib.userData.noMerge = true; root.add(jib);
  const headsail = (a0, a1, t0, t1, clew, lz, m) => {
    const on = (t) => a0.map((a, i) => mix(a, a1[i], t)), tack = on(t0), head = on(t1), lx = SL.beam(lz) - 0.14, n = Math.round((t1 - t0) * 24);
    for (let i = 0; i <= n; i++) { const p = on(mix(t0 + 0.01, t1 - 0.02, i / n)); ring(0.018, 0.005, X.bronze, p[0], p[1], p[2], 0.4, 0, 0, jib); }
    rod(clew, [-lx, dy(lz) + 0.06, lz], 0.007, X.ropeBlue, jib); tube([clew, [-0.2, clew[1] - 0.12, clew[2] - 0.15], [0.4, clew[1] - 0.5, clew[2] - 0.05], [lx, dy(lz) + 0.06, lz]], 0.0065, X.ropeBlue, 26, jib); rod(tack, on(0.01), 0.006, X.wire, jib); for (const s of [-1, 1]) box(0.05, 0.08, 0.09, X.mahoganyDark, s * lx, dy(lz) + 0.04, lz, jib);
    return () => jib.add(new THREE.Mesh(sheet(14, 30, (u, v) => { const a = tack.map((q, i) => mix(q, head[i], v)), b = clew.map((q, i) => mix(q, head[i], v)), L = Math.hypot(b[2] - a[2], b[0]), h = 0.085 * L * Math.sin(Math.PI * Math.pow(u, 0.75)); return [mix(a[0], b[0], u) - h, mix(a[1], b[1], u) - 0.12 * Math.sin(Math.PI * u) * Math.max(0, 1 - v * 6), mix(a[2], b[2], u) - 0.1 * Math.sin(Math.PI * v) * u, u, v]; }), m));
  };
  const cloth = sailMaterial('jib', clock), f1 = headsail(tip, jh, 0.14, 0.93, [-0.72, 4.45, -2.55], 0.3, cloth), f2 = headsail(stem, sh, 0.2, 0.93, [-0.5, 4.2, -2.1], -0.55, cloth); mergeInto(jib); f1(); f2();

  // Red ensign on its staff
  const flag = new THREE.Group(); flag.userData.noMerge = true; flag.position.set(-0.34, 2.14, 5.36); flag.rotation.x = 0.3; root.add(flag); rod([0, 0, 0], [0, 1.3, 0], 0.013, X.mahogany, flag, 10, 0.01); ball(0.02, X.gold, 0, 1.32, 0, flag);
  { const g = new THREE.PlaneGeometry(0.76, 0.4, 16, 4); g.translate(0.38, 0, 0); g.rotateY(-Math.PI / 2); const m = add(g, std({ map: texOf(redEnsign()), side: THREE.DoubleSide, roughness: 0.9 }), flag); m.position.y = 1.06; tank.sloopFlag = { mesh: m, base: g.attributes.position.array.slice() }; }

  // ------------------------------------------------------------------ odds and ends: lifebuoy, boathook and oars on the cabin top, boarding ladder
  { const x = -(SL.beam(3.0) - 0.03), y = dy(3) + 0.42, z = 2.72; ring(0.19, 0.052, X.buoy, x, y, z, 0, Math.PI / 2, -Math.PI * 0.25, root, Math.PI * 1.5); for (const a of [0.35, 1.55, 2.75, 3.95]) { const b = add(new THREE.TorusGeometry(0.19, 0.0535, 10, 5, 0.28), X.red); b.rotation.set(0, Math.PI / 2, a - Math.PI * 0.25); b.position.set(x, y, z); } }
  for (const h of [0.035, 0.08]) { const x = -(SL.roofHalf(0) + 0.055); rod([x, SL.deckY(-1.1) + h, -1.1], [x, SL.deckY(1.1) + h, 1.1], 0.017, X.spruce, root, 10); } // oars along the foot of the cabin side
  { const g = new THREE.Group(), z = 4.115; g.position.set(SL.beam(z), 0, z); g.rotation.y = -2.13; root.add(g); const y = dy(z); for (const s of [-1, 1]) tube([[s * 0.16, y + 0.02, 0.12], [s * 0.16, y + 0.12, -0.04], [s * 0.16, y - 0.2, -0.09], [s * 0.16, 1.2, -0.09], [s * 0.16, 0.55, -0.09]], 0.014, X.steel, 26, g); for (let i = 0; i < 4; i++) box(0.32, 0.025, 0.07, X.oak, 0, 1.68 - i * 0.29, -0.09, g); }

  tank.sloopRig = { clock, boom, jib, mizzen };
  root.traverse((o) => { if (o.isMesh && !o.material.transparent) { o.castShadow = true; o.receiveShadow = true; } });
  return topMat;
}
