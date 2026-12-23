// r32: everything you can walk through and use on the ketch: one small cabin, a forward cabin with two bunks, a tiny cockpit and the deck.
// After Suhaili's 1968 stowage: tins in racks under the bunks, jars and sacks on every shelf, a brass lamp and a little table.
// Sides: s = -1 port, +1 starboard. The bow is at -z. The cabin floor is at 0.08 m, the forward cabin floor one step up at 0.30 m.
import * as THREE from 'three';
import { SL } from './dims.js?v=20261223223119';
import { kit, roofY, MAST_Z, ROOF_EDGE, cv, texOf } from './sloop.js?v=20261223223119';
import { cabinKit, picture } from './sloop-interior.js?v=20261223223119';
import { buildKetchStores } from './ketch-stores.js?v=20261223223119';
import { goods } from './sloop-stores.js?v=20261223223119';

const mix = (a, b, t) => a + (b - a) * t;
const lathe = (p, n = 26) => new THREE.LatheGeometry(p.map((q) => new THREE.Vector2(...q)), n);

/** A drawn paper sailing chart: soundings, compass rose and a pencilled course. */
function seaChart() {
  const [c, x] = cv(768, 520); let sd = 7; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  x.fillStyle = '#efe5c8'; x.fillRect(0, 0, 768, 520); x.fillStyle = '#d9e4dc'; x.fillRect(26, 26, 716, 468);
  const land = (cx, cy, a, b) => { const p = Array.from({ length: 34 }, (_, i) => { const t = i / 34 * Math.PI * 2, k = 0.72 + r() * 0.42; return [cx + Math.cos(t) * a * k, cy + Math.sin(t) * b * k]; }); for (const [col, w] of [['#b9d3d3', 26], ['#c9dcd6', 12]]) { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); p.forEach((q, i) => (i ? x.lineTo(...q) : x.moveTo(...q))); x.closePath(); x.stroke(); } x.fillStyle = '#e6cf95'; x.strokeStyle = '#5b4a2c'; x.lineWidth = 2; x.fill(); x.stroke(); };
  x.save(); x.beginPath(); x.rect(26, 26, 716, 468); x.clip(); land(70, 120, 130, 150); land(690, 420, 170, 130); land(430, 90, 46, 26); land(300, 390, 34, 44); land(520, 250, 22, 16);
  x.strokeStyle = 'rgba(70,80,90,.35)'; x.lineWidth = 1; for (let i = 1; i < 8; i++) { x.beginPath(); x.moveTo(26 + i * 90, 26); x.lineTo(26 + i * 90, 494); x.stroke(); } for (let i = 1; i < 6; i++) { x.beginPath(); x.moveTo(26, 26 + i * 80); x.lineTo(742, 26 + i * 80); x.stroke(); }
  x.fillStyle = '#4b5560'; x.font = 'italic 13px Georgia, serif'; for (let i = 0; i < 90; i++) x.fillText(String(4 + Math.floor(r() * 90)), 200 + r() * 330, 40 + r() * 440); x.restore();
  x.strokeStyle = '#5b4a2c'; x.lineWidth = 3; x.strokeRect(26, 26, 716, 468); x.lineWidth = 1; x.strokeRect(18, 18, 732, 484);
  x.save(); x.translate(190, 400); x.strokeStyle = x.fillStyle = '#9c3f5c'; for (const q of [52, 44]) { x.beginPath(); x.arc(0, 0, q, 0, 7); x.stroke(); } for (let i = 0; i < 8; i++) { x.rotate(Math.PI / 4); x.beginPath(); x.moveTo(0, i % 2 ? -26 : -42); x.lineTo(5, 0); x.lineTo(-5, 0); x.fill(); } x.restore();
  x.strokeStyle = '#a8322a'; x.lineWidth = 3; x.setLineDash([10, 7]); x.beginPath(); x.moveTo(215, 190); x.bezierCurveTo(330, 150, 400, 330, 520, 330); x.stroke(); x.setLineDash([]); x.fillStyle = '#2c2a26'; x.textAlign = 'center'; x.font = 'bold 26px Georgia, serif'; x.fillText('SAILING CHART', 590, 66);
  return texOf(c);
}

export function buildKetchLayout(I) {
  const K = cabinKit(I), { M, X, root, add, box, cyl, ball, rod, tube, ring, std, F, FF, W, dy, C, solid, furn, act, side, pull, cabinet, soft, seatPad, backPad, pillow, books, pull_, doorFace, fiddle, across, companion, shell } = K;
  const G = goods(I, side), { tin, packet, jar, bottle, loaf, sack, crate, heap, bottles, tins, basket, strung, sausage, net, shelf, row, put, paint, rnd, A } = G, fruit = G.ball;
  const zb = SL.roof.z1 - 0.07, bz = SL.bulk - 0.04, mz = SL.masts[0];
  const wool = std({ color: 0xe6d8bb, roughness: 0.97, normalMap: I.textures.fabricNormal }), stripe = std({ color: 0xa8322a, roughness: 0.95 }), blue = std({ color: 0x3d6a94, roughness: 0.94, normalMap: I.textures.fabricNormal });

  shell({ locker: -4.2, nose: -4.55, ribs: [-4.12, 0.33, 5], beams: [-2.2, -1.85, -0.95, 0.18, 0.72], foreFloor: -2.36, lids: [-0.95, 0.5], oak: true });
  // The mast comes down through the cabin to the keel
  { const m = cyl(0.1, 0.105, 2.34, X.spruce, 0, F + 1.16, mz, 24); m.scale.z = 1.15; for (const [y, r] of [[F + 0.03, 0.145], [2.27, 0.135]]) cyl(r, r + 0.01, 0.06, X.bronze, 0, y, mz, 24); solid(-0.1, 0.1, F, 2.3, mz - 0.1, mz + 0.11);
    const [c, x] = cv(256, 128); x.fillStyle = '#c9a052'; x.fillRect(0, 0, 256, 128); x.strokeStyle = '#4d3410'; x.lineWidth = 5; x.strokeRect(8, 8, 240, 112); x.fillStyle = '#3a270b'; x.textAlign = 'center'; x.font = 'bold 27px Georgia, serif'; x.fillText('IRONHEARTH', 128, 56); x.font = '20px Georgia, serif'; x.fillText('Teak ketch  32 ft', 128, 92);
    box(0.15, 0.075, 0.006, X.bronze, 0, 1.62, mz + 0.12); const pl = add(new THREE.PlaneGeometry(0.14, 0.066), std({ map: texOf(c), roughness: 0.35, metalness: 0.5 })); pl.position.set(0, 1.62, mz + 0.125); }
  companion();

  // ------------------------------------------------------------------ racks of tins: round ends facing you, a dab of paint for what is inside
  const CODE = ['chilli', 'yellow', 'sky', 'leek', 'orange', 'white', 'blue'], tinG = new THREE.CylinderGeometry(0.0365, 0.0365, 0.11, 12), rimG = new THREE.TorusGeometry(0.0335, 0.003, 4, 14), dabG = new THREE.CircleGeometry(0.019, 10);
  const lying = (s, x, y, z, k) => { put(tinG.clone(), X.steel, s * (x + 0.055), y, z, 0, 0, Math.PI / 2); put(rimG.clone(), X.wire, s * x, y, z, 0, Math.PI / 2, 0); if (k != null) put(paint(dabG.clone(), CODE[k % CODE.length]), A.dull, s * (x - 0.0015), y, z, 0, -s * Math.PI / 2, 0); };
  const rack = (s, z0, z1, x, y0, rows, gap = null) => { // open shelves behind two battens
    let block = 0; for (let r = 0; r < rows; r++) { const n = Math.floor((z1 - z0 - 0.02) / 0.0775); for (let i = 0; i < n; i++) { const z = z0 + 0.045 + i * 0.0775; if (gap && z > gap[0] && z < gap[1]) continue; if (i % 6 === 0) block++; if (rnd() > 0.035) lying(s, x + rnd(0, 0.012), y0 + 0.038 + r * 0.076, z, (block * 3 + r) % 7); } }
  };

  // ------------------------------------------------------------------ two settee berths over the tins
  const seatY = 0.5;
  for (const [s, z0, z1, fx, name] of [[-1, -1.5, 0.9, 0.7, 'settee_port'], [1, -1.5, 0.26, 0.68, 'settee_stbd']]) {
    cabinet(s, z0, z1, fx + 0.14, F, seatY - 0.04, X.mahoganyDark); cabinet(s, z0, z1, fx, seatY - 0.045, seatY - 0.01, X.mahogany); cabinet(s, z0, z1, fx + 0.005, F, F + 0.035, X.mahogany); furn(name, s * fx, s * 1.5, F, 1.1, z0, z1);
    const n = s < 0 ? 4 : 3; for (let i = 0; i <= n; i++) box(0.13, seatY - F - 0.05, 0.022, X.mahogany, s * (fx + 0.07), (seatY + F) / 2, mix(z0 + 0.011, z1 - 0.011, i / n));
    for (let i = 0; i < n; i++) rack(s, mix(z0, z1, i / n) + 0.006, mix(z0, z1, (i + 1) / n), fx + 0.018, F + 0.038, 4); for (const y of [F + 0.15, F + 0.3]) box(0.008, 0.02, z1 - z0, X.mahogany, s * (fx + 0.004), y, (z0 + z1) / 2);
    seatPad(s, z0 + 0.01, z1 - 0.01, fx, seatY - 0.01, 0.1, wool, s < 0 ? 3 : 2); backPad(s, z0 + 0.01, z1 - 0.01, seatY + 0.1, 0.98, blue, 3, 0.09);
    const sy = 1.05; pull(s, z0, z1, (z) => [[side(z, sy), sy], [side(z, sy) - 0.2, sy], [side(z, sy) - 0.2, sy - 0.02], [side(z, sy), sy - 0.02]], X.mahogany); for (let i = 0; i < 10; i++) { const a = mix(z0, z1, i / 10), b = mix(z0, z1, (i + 1) / 10); rod([s * (side(a, sy) - 0.195), sy + 0.055, a], [s * (side(b, sy) - 0.195), sy + 0.055, b], 0.007, X.mahogany); cyl(0.004, 0.004, 0.06, X.bronze, s * (side(a, sy) - 0.195), sy + 0.03, a, 6); }
    { const pz = s < 0 ? -0.78 : z0 + 0.27; pillow(s * (side(pz, 0.75) - 0.18), 0.74, pz, C.red, s * (s < 0 ? -1.5 : -1.2), 0, 0.1); }
    act(name, 'lounge', s < 0 ? 'E: Sit at the Little Table' : 'E: Stretch Out on the Settee', s * (fx + 0.12), 0.7, s < 0 ? -0.1 : (z0 + z1) / 2, 1.35, { pose: s < 0 ? 'sloopTable' : 'sloopSettee' });
  }
  act('stores_tins_p', 'provisions_food', 'E: Take Tins from under the Bunk (+Food)', -0.66, 0.3, 0.55, 0.95); act('stores_tins_s', 'provisions_food', 'E: Take Tins from under the Bunk (+Food)', 0.64, 0.3, -1.1, 0.95);

  // ------------------------------------------------------------------ little table: kettle, mug, bowl, bread, a book
  {
    const x = -0.41, z0 = -0.75, z1 = 0.13, zc = (z0 + z1) / 2, y = 0.76, L = z1 - z0;
    box(0.34, 0.028, L, X.mahogany, x, y, zc); for (const e of [-1, 1]) { box(0.34, 0.034, 0.018, X.mahoganyDark, x, y + 0.016, zc + e * (L / 2 - 0.009)); box(0.06, 0.62, 0.05, X.mahogany, x, F + 0.36, zc + e * 0.3); box(0.26, 0.05, 0.07, X.mahoganyDark, x, F + 0.025, zc + e * 0.3); box(0.016, 0.034, L, X.mahoganyDark, x + e * 0.162, y + 0.016, zc); } furn('saloon_table', x - 0.18, x + 0.18, F, y + 0.03, z0, z1);
    const t = y + 0.014; add(lathe([[0, 0], [0.078, 0], [0.086, 0.03], [0.076, 0.085], [0.045, 0.118], [0, 0.122]]), X.steel).position.set(x - 0.03, t, zc - 0.02); ball(0.012, C.black, x - 0.03, t + 0.132, zc - 0.02); ring(0.066, 0.006, C.black, x - 0.03, t + 0.105, zc - 0.02, 0, 0.5, 0, root, Math.PI); rod([x + 0.02, t + 0.05, zc + 0.04], [x + 0.055, t + 0.105, zc + 0.085], 0.011, X.steel, root, 10, 0.007); // kettle
    I._addMug(x + 0.08, t, zc + 0.27, 0xf1ece0); add(lathe([[0, 0], [0.045, 0], [0.088, 0.045], [0.082, 0.045], [0.04, 0.008], [0, 0.008]]), C.enamel).position.set(x - 0.04, t, zc + 0.3); put(paint(new THREE.CylinderGeometry(0.07, 0.055, 0.01, 20), 'cream'), A.dull, x - 0.04, t + 0.032, zc + 0.3); rod([x - 0.02, t + 0.035, zc + 0.31], [x + 0.05, t + 0.085, zc + 0.38], 0.005, X.steel); // porridge
    box(0.15, 0.02, 0.2, C.navy, x + 0.02, t + 0.01, zc - 0.29).rotation.y = 0.2; box(0.14, 0.02, 0.19, C.paper, x + 0.022, t + 0.029, zc - 0.29).rotation.y = 0.2; act('den_books', 'read_book', 'E: Read a Cosy Book (+Morale)', x + 0.1, y + 0.1, zc - 0.29, 1.2);
    crate(x, F, zc, 0.26, 0.24, 0.42, bottles(['whisky', 'whisky', 'claret'], 0.28)); act('stores_table', 'provisions_food', 'E: Take Food from the Crate (+Food)', -0.3, 0.42, zc, 0.95);
  }
  box(0.4, 0.012, 1.15, M.navyRug, 0.22, F + 0.007, -0.5);
  { const dx = -0.36, dz = -1.1, d = add(new THREE.TorusGeometry(0.22, 0.065, 12, 30), C.navy); d.rotation.x = Math.PI / 2; d.scale.set(1, 0.95, 1); d.position.set(dx, F + 0.06, dz); const dc = cyl(0.22, 0.22, 0.06, C.linen, dx, F + 0.045, dz, 28); dc.scale.z = 0.95; I.rustyBedPos = { x: dx, y: F + 0.08, z: dz }; } // dog bed in the nook by the mast
  for (const [i, m] of [[0, C.enamel], [1, C.red]]) { const x = -0.42, z = 0.32 + i * 0.2; cyl(0.07, 0.085, 0.05, m, x, F + 0.025, z, 22); cyl(0.058, 0.058, 0.004, i ? std({ color: 0x6b4428, roughness: 1 }) : std({ color: 0x9fc4d6, roughness: 0.1 }), x, F + 0.05, z, 20); } act('dog_bowl', 'dog_bowl', 'E: Fill Dog Food & Water Bowls', -0.4, F + 0.1, 0.42, 1.0);

  // ------------------------------------------------------------------ galley (starboard, aft): two-burner paraffin stove, sink, water pump
  {
    const fx = 0.5, z0 = 0.3, z1 = 1.86, top = 0.98;
    cabinet(1, z0, z1, fx + 0.03, F + 0.09, top - 0.03, X.mahogany); cabinet(1, z0 + 0.01, z1, fx + 0.08, F, F + 0.09, X.mahoganyDark); cabinet(1, z0 - 0.015, z1, fx, top - 0.03, top, X.mahogany); furn('galley', fx, 1.5, F, top + 0.02, z0, z1); fiddle(1, fx + 0.012, top, 0.9, z1 - 0.02, 0.04);
    for (const [a, b] of [[0.9, 1.36], [1.38, z1 - 0.02]]) { doorFace(1, fx + 0.03, 0.2, 0.72, a, b); box(0.02, 0.15, b - a, X.mahoganyDark, fx + 0.024, 0.83, (a + b) / 2); pull_(fx + 0.012, 0.83, (a + b) / 2, 1); }
    const sz = 0.6; box(0.04, 0.58, 0.52, C.black, fx + 0.03, 0.5, sz); rack(1, sz - 0.25, sz + 0.25, fx + 0.02, 0.2, 3); box(0.02, 0.02, 0.52, X.mahogany, fx + 0.004, 0.44, sz); box(0.012, 0.02, 0.52, X.bronze, fx + 0.002, 0.8, sz); // tins under the stove too
    box(0.42, 0.05, 0.5, X.bronze, fx + 0.26, top + 0.02, sz); for (const e of [-1, 1]) { const z = sz + e * 0.125; cyl(0.07, 0.08, 0.018, C.black, fx + 0.25, top + 0.054, z, 22); ring(0.045, 0.008, X.bronze, fx + 0.25, top + 0.068, z, Math.PI / 2); for (let i = 0; i < 4; i++) box(0.15, 0.007, 0.009, M.darkMetal, fx + 0.25, top + 0.078, z).rotation.y = i * Math.PI / 4; const k = cyl(0.018, 0.02, 0.03, X.bronze, fx + 0.035, top + 0.02, z, 16); k.rotation.z = Math.PI / 2; rod([fx + 0.06, top + 0.12, sz + e * 0.25], [fx + 0.46, top + 0.12, sz + e * 0.25], 0.006, X.bronze); rod([fx + 0.06, top + 0.04, sz + e * 0.25], [fx + 0.06, top + 0.12, sz + e * 0.25], 0.006, X.bronze); } rod([fx + 0.06, top + 0.12, sz - 0.25], [fx + 0.06, top + 0.12, sz + 0.25], 0.006, X.bronze); cyl(0.06, 0.06, 0.14, X.bronze, fx + 0.52, top + 0.07, sz, 20);
    { const px = fx + 0.25, py = top + 0.082, pz = sz + 0.125; cyl(0.09, 0.085, 0.11, X.steel, px, py + 0.055, pz, 26); cyl(0.091, 0.091, 0.01, X.steel, px, py + 0.115, pz, 26); ball(0.013, C.black, px, py + 0.13, pz); rod([px - 0.085, py + 0.08, pz], [px - 0.2, py + 0.1, pz], 0.009, C.black, root, 8); add(lathe([[0, 0], [0.07, 0], [0.078, 0.028], [0.07, 0.08], [0.04, 0.11], [0, 0.115]]), C.enamel).position.set(px, py, sz - 0.125); ring(0.06, 0.006, C.black, px, py + 0.1, sz - 0.125, 0, 0, 0, root, Math.PI); }
    act('galley_stove', 'cook', 'E: Cook a Hot Meal on the Paraffin Stove', fx, 1.08, sz, 1.25);
    const kz = 1.12; box(0.32, 0.012, 0.32, C.white, fx + 0.24, top + 0.005, kz); box(0.27, 0.004, 0.27, C.stove, fx + 0.24, top + 0.0125, kz); for (const e of [-1, 1]) { box(0.02, 0.018, 0.32, C.white, fx + 0.24 + e * 0.15, top + 0.016, kz); box(0.32, 0.018, 0.02, C.white, fx + 0.24, top + 0.016, kz + e * 0.15); } ring(0.02, 0.004, X.steel, fx + 0.24, top + 0.0155, kz, Math.PI / 2);
    for (const [q, k] of [[-0.09, X.bronze], [0.09, X.steel]]) { tube([[fx + 0.44, top, kz + q], [fx + 0.44, top + 0.17, kz + q], [fx + 0.38, top + 0.22, kz + q], [fx + 0.31, top + 0.16, kz + q]], 0.011, k, 18); rod([fx + 0.44, top + 0.12, kz + q], [fx + 0.37, top + 0.19, kz + q * 1.7], 0.006, k); ball(0.013, X.mahogany, fx + 0.37, top + 0.19, kz + q * 1.7); }
    act('galley_water', 'water', 'E: Drink Fresh Water (Hand Pump)', fx + 0.05, 1.08, kz, 1.25);
    box(0.34, 0.022, 0.3, X.oak, fx + 0.25, top + 0.008, 1.52); box(0.1, 0.012, 0.03, X.bronze, fx + 0.25, top + 0.024, 1.42); act('galley_fridge', 'eat', 'E: Grab Food from the Cool Box', fx, 0.86, 1.4, 1.25); act('provisions_freezer', 'provisions_food', 'E: Restock Food from the Galley Locker (+Food)', fx, 0.42, 1.15, 1.2);
    // plate shelf, then tins and jars above it
    const sy = 1.33, at = shelf(1, z0 + 0.02, z1 - 0.03, sy, 0.19); for (let i = 0; i < 6; i++) cyl(0.08, 0.055, 0.012, i % 2 ? C.white : C.enamel, at(1.72), sy + 0.092, 1.6 + i * 0.026, 24).rotation.x = Math.PI / 2; for (let i = 0; i < 3; i++) I._addMug(at(1.4, 0.4), sy, 1.3 + i * 0.1, [0xf1ece0, 0x2c6373, 0xb5402f][i]);
    row((z) => at(z, 0.4), sy, 0.68, 1.2, 0.083, (x, y, z, i) => jar(['pickle', 'jam', 'honey', 'cream', 'oil', 'chilli', 'olive'][i % 7], x, y, z, 0.037, 0.135));
    const pot = at(0.47); box(0.11, 0.08, 0.26, X.oak, pot, sy + 0.04, 0.48); const sp = new THREE.Group(); sp.position.set(pot, sy + 0.08, 0.48); sp.userData.noMerge = true; root.add(sp); for (let i = 0; i < 13; i++) { const l = ball(0.027, C.leaf, (i % 3 - 1) * 0.026, 0.045 + (i % 4) * 0.014, -0.1 + i * 0.017, sp); l.scale.set(0.8, 1.2, 0.5); l.rotation.set(i, i * 2, 0); } I.planters.push({ mesh: sp, index: 0 }); act('planter_0', 'planter', 'E: Tend Fresh Herbs & Greens', pot - 0.15, sy + 0.05, 0.48, 1.15, { index: 0 });
    const y2 = 1.58, a2 = shelf(1, z0 + 0.02, z1 - 0.03, y2, 0.17); row((z) => a2(z, 0.3), y2, 0.37, 1.8, 0.078, (x, y, z, i) => { tin([16, 0, 16, 18, 7, 2, 17, 22, 16, 23][i % 10], x, y, z); if (i % 5 < 3) tin([0, 16, 4, 20][i % 4], x, y + 0.101, z); });
    for (let i = 0; i < 4; i++) { const z = 0.95 + i * 0.1, x = side(z, sy) - 0.195, p = [X.steel, C.black, X.steel, X.oak][i]; rod([x, sy - 0.02, z], [x, sy - 0.16, z], 0.006, p); const b = ball(0.025, p, x, sy - 0.18, z); b.scale.set(0.35, 1, 1); }
    bottle('oil', 1.2, top, 1.36, 0.25, 'dark'); bottle('whisky', 1.24, top, 1.68, 0.29, 'dark'); bottle('whisky', 1.16, top, 1.75, 0.29, 'dark'); bottle('claret', 1.24, top, 1.79, 0.28, 'claret'); basket(0.78, top, 1.76, 0.085, 0.07); for (let i = 0; i < 9; i++) { const a = i * 2.4, d = 0.055 * Math.sqrt(i / 9); fruit(0.022, i % 4 ? 'egg' : 'white', 0.78 + Math.cos(a) * d, top + 0.068, 1.76 + Math.sin(a) * d, 1, 1.2, 1); }
    box(0.22, 0.016, 0.17, X.oak, fx + 0.24, top + 0.028, 1.53); loaf(fx + 0.24, top + 0.036, 1.53, 0.2, 1.5);
    const hy = dy(1.0) - 0.09, hx = 1.0; sausage(hx - 0.04, hy, 0.42, 0.18, 0.026, 'salami'); sausage(hx - 0.04, hy, 0.5, 0.14, 0.03, 'ham'); strung(hx - 0.04, hy, 1.78, 8, 'onion', 0.032, A.shiny); strung(hx - 0.04, hy, 1.66, 9, 'garlic', 0.024);
    cyl(0.045, 0.045, 0.24, C.red, 0.6, 1.5, zb - 0.07, 18); cyl(0.018, 0.028, 0.05, C.black, 0.6, 1.64, zb - 0.07, 12);
    box(0.24, 0.19, 0.09, C.white, 0.6, 1.86, zb - 0.065); box(0.02, 0.1, 0.004, C.red, 0.6, 1.86, zb - 0.112); box(0.1, 0.02, 0.0045, C.red, 0.6, 1.86, zb - 0.112); act('provisions_meds', 'provisions_meds', 'E: Take Medical Supplies from the First-Aid Box (+Meds)', 0.5, 1.7, 1.35, 1.3);
  }

  // ------------------------------------------------------------------ chart table and radio (port, aft)
  {
    const s = -1, fx = 0.52, z0 = 0.94, z1 = 1.86, top = 0.86, zc = 1.4;
    cabinet(s, z0, z1, fx + 0.03, F, top - 0.06, X.mahogany); cabinet(s, z0 - 0.015, z1, fx, top - 0.06, top, X.mahogany); furn('chart_table', -1.5, -fx, F, top + 0.03, z0, z1);
    doorFace(s, fx + 0.03, 0.16, 0.62, z0 + 0.03, zc - 0.01, false); doorFace(s, fx + 0.03, 0.16, 0.62, zc + 0.01, z1 - 0.03, false); box(0.02, 0.09, 0.8, X.mahoganyDark, -(fx + 0.024), 0.71, zc); pull_(-(fx + 0.012), 0.71, zc, s);
    const chart = add(new THREE.PlaneGeometry(0.62, 0.46), new THREE.MeshStandardMaterial({ map: I.mapTex, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); chart.rotation.set(-Math.PI / 2, 0, -Math.PI / 2); chart.position.set(-(fx + 0.28), top + 0.004, 1.34); box(0.5, 0.004, 0.68, C.paper, -(fx + 0.28), top + 0.0012, 1.34);
    rod([-(fx + 0.12), top + 0.014, 1.16], [-(fx + 0.4), top + 0.014, 1.34], 0.008, X.bronze); rod([-(fx + 0.4), top + 0.012, 1.5], [-(fx + 0.15), top + 0.012, 1.56], 0.004, C.red);
    { const x = -(fx + 0.17), z = 1.76; box(0.2, 0.07, 0.16, X.mahogany, x, top + 0.035, z); ring(0.05, 0.007, X.bronze, x, top + 0.13, z, 0, Math.PI / 2, -0.4, root, Math.PI * 1.1); rod([x, top + 0.08, z - 0.05], [x, top + 0.2, z], 0.005, X.bronze); rod([x, top + 0.08, z + 0.05], [x, top + 0.2, z], 0.005, X.bronze); cyl(0.012, 0.012, 0.07, X.bronze, x, top + 0.17, z - 0.02, 12).rotation.x = Math.PI / 2; } // sextant on its box
    const iy = 1.14, ix = (z) => side(z, iy) - 0.2; pull(s, z0, z1, (z) => [[side(z, iy), iy], [ix(z) - 0.03, iy], [ix(z) - 0.03, iy - 0.02], [side(z, iy), iy - 0.02]], X.mahogany);
    const set = (z, w, h, mat) => box(0.16, h, w, mat, -(ix(z) + 0.075), iy + h / 2, z), f = (z) => -(ix(z) - 0.008); set(1.12, 0.24, 0.17, C.stove); set(1.46, 0.28, 0.19, X.mahogany); // the big old marine radio and a wooden wireless
    for (let i = 0; i < 3; i++) { const k = cyl(0.015, 0.017, 0.02, C.black, f(1.12), iy + 0.045, 1.05 + i * 0.06, 14); k.rotation.z = Math.PI / 2; } const lcd = add(new THREE.PlaneGeometry(0.13, 0.04), new THREE.MeshBasicMaterial({ color: 0xd9c98a })); lcd.rotation.y = Math.PI / 2; lcd.position.set(f(1.12) + 0.004, iy + 0.12, 1.11); tube([[f(1.12), iy + 0.05, 1.22], [f(1.12) + 0.05, iy - 0.08, 1.24], [f(1.12) + 0.03, iy - 0.02, 1.27], [f(1.12), iy + 0.07, 1.25]], 0.005, C.black, 24);
    I.cabRadioDialMat = new THREE.MeshBasicMaterial({ color: 0x3a2e1a }); I.cabRadioDialMat.userData.unique = true; const dial = add(new THREE.PlaneGeometry(0.13, 0.05), I.cabRadioDialMat); dial.rotation.y = Math.PI / 2; dial.position.set(f(1.46) + 0.004, iy + 0.135, 1.46); for (let i = 0; i < 6; i++) box(0.006, 0.075, 0.012, X.oak, f(1.46) + 0.002, iy + 0.055, 1.4 + i * 0.022); for (const z of [1.36, 1.56]) cyl(0.016, 0.018, 0.02, X.bronze, f(1.46), iy + 0.05, z, 16).rotation.z = Math.PI / 2;
    act('vhf_radio', 'radio_tune', 'E: Tune the Marine Radio', f(1.12) + 0.2, 1.2, 1.1, 1.3); act('cab_radio', 'cab_radio', 'E: Toggle the Cabin Radio', f(1.46) + 0.25, 1.2, 1.34, 1.3); books(-(ix(1.75) + 0.08), iy, 1.64, 1.84, s, 4);
    for (const [x, k] of [[-0.54, 0], [-0.72, 1]]) { cyl(0.075, 0.08, 0.035, X.bronze, x, 1.72, zb - 0.035, 28).rotation.x = Math.PI / 2; const [c, g] = cv(128, 128); g.fillStyle = '#f8f3e4'; g.beginPath(); g.arc(64, 64, 63, 0, 7); g.fill(); g.strokeStyle = g.fillStyle = '#26221c'; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.lineWidth = i % 3 ? 2 : 5; g.beginPath(); g.moveTo(64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50); g.lineTo(64 + Math.cos(a) * 58, 64 + Math.sin(a) * 58); g.stroke(); } g.lineWidth = 5; g.beginPath(); g.moveTo(64, 64); g.lineTo(k ? 90 : 40, k ? 34 : 50); g.stroke(); g.font = '11px Georgia'; g.textAlign = 'center'; g.fillText(k ? 'FAIR' : 'SHIP', 64, 98); const d = add(new THREE.CircleGeometry(0.063, 28), std({ map: texOf(c), roughness: 0.5 })); d.rotation.y = Math.PI; d.position.set(x, 1.72, zb - 0.0545); } // clock and barometer
    { const at = shelf(-1, z0 + 0.02, z1 - 0.03, 1.5, 0.15); row((z) => at(z), 1.5, 1.02, 1.8, 0.083, (x, y, z, i) => bottle(['whisky', 'beer', 'whisky', 'claret'][i % 4], x, y, z, 0.25, ['dark', 'lemon', 'dark', 'claret'][i % 4])); }
    I._addDetailedWaterContainer(-1.0, top, 1.72); act('provisions_water', 'provisions_water', 'E: Refill Fresh Water from the Tank (+Water)', -0.55, 0.5, 1.15, 1.2);
  }

  // ------------------------------------------------------------------ more food on the shelves over both bunks
  { const y = 1.05; row((z) => -(side(z, y) - 0.1), y, -1.44, -0.98, 0.078, (x, yy, z, i) => { tin([16, 19, 0, 5, 2, 23][i % 6], x, yy, z); if (i % 5 !== 4) tin([18, 16, 1, 7][i % 4], x, yy + 0.101, z); }); row((z) => -(side(z, y) - 0.1), y, -0.86, -0.42, 0.083, (x, yy, z, i) => jar(['pickle', 'honey', 'jam', 'olive', 'cream', 'pickle'][i % 6], x, yy, z, 0.038, 0.14)); books(-(side(-0.15, y) - 0.1), y, -0.32, 0.12, -1, 2);
    row((z) => side(z, y) - 0.1, y, -1.44, -0.72, 0.078, (x, yy, z, i) => { tin([0, 16, 18, 6, 17, 1, 22][i % 7], x, yy, z); if (i % 6 !== 5) tin([16, 2, 0, 19, 4][i % 5], x, yy + 0.101, z); }); row((z) => side(z, y) - 0.1, y, -0.6, 0.2, 0.125, (x, yy, z, i) => packet([18, 9, 22, 11, 12, 14, 13][i % 7], x, yy, z));
    const y2 = 1.4; let at = shelf(-1, -1.48, 0.88, y2, 0.16); row((z) => at(z, 0.4), y2, -1.42, -0.52, 0.0785, (x, yy, z, i) => { tin([20, 20, 0, 16, 17, 2][i % 6], x, yy, z); if (i % 7 < 5) tin([20, 16, 5, 19][i % 4], x, yy + 0.101, z); }); row((z) => at(z, 0.4), y2, -0.38, 0.1, 0.115, (x, yy, z, i) => packet([11, 18, 8, 15, 10][i % 5], x, yy, z));
    { const x = at(0.36), z = 0.38, sp = new THREE.Group(); box(0.11, 0.08, 0.3, X.oak, x, y2 + 0.04, z); sp.position.set(x, y2 + 0.08, z); sp.userData.noMerge = true; root.add(sp); for (let i = 0; i < 10; i++) { rod([0, 0, -0.12 + i * 0.026], [(i % 3 - 1) * 0.026, 0.11 + (i % 4) * 0.02, -0.12 + i * 0.026], 0.003, C.leaf, sp, 4); ball(0.02, i % 3 ? C.leaf : C.red, (i % 3 - 1) * 0.026, 0.09 + (i % 4) * 0.02, -0.12 + i * 0.026, sp); } I.planters.push({ mesh: sp, index: 1 }); act('planter_1', 'planter', 'E: Tend Cherry Tomatoes & Basil', x + 0.25, y2 + 0.05, z, 1.35, { index: 1 }); } row((z) => at(z, 0.4), y2, 0.62, 0.86, 0.0785, (x, yy, z, i) => tin([15, 15, 16, 0][i % 4], x, yy, z));
    at = shelf(1, -1.48, 0.24, y2, 0.16); row((z) => at(z, 0.4), y2, -1.42, -0.86, 0.083, (x, yy, z, i) => jar(['jam', 'pickle', 'honey', 'chilli', 'olive', 'cream'][i % 6], x, yy, z, 0.038, 0.14)); row((z) => at(z, 0.4), y2, -0.74, 0.18, 0.0785, (x, yy, z, i) => { tin([16, 21, 0, 18, 16, 7, 2][i % 7], x, yy, z); if (i % 4 !== 3) tin([0, 16, 19][i % 3], x, yy + 0.101, z); }); }
  net(-1, -0.98, 1.84, 0.28, 0.8, ['onion', 'potato', 'onion', 'garlic', 'onion', 'potato']); net(1, 0.98, 1.84, -1.42, -0.92, ['orange', 'lemon', 'orange', 'green', 'orange', 'lemon']); net(1, 0.98, 1.84, -0.8, -0.3, ['apple', 'orange', 'apple', 'lemon', 'apple', 'orange']);
  { // wall chart of the world, a picture and the oilskins on the main bulkhead
    const q = add(new THREE.PlaneGeometry(0.56, 0.38), new THREE.MeshStandardMaterial({ map: seaChart(), roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); q.position.set(-0.76, 1.66, bz + 0.03); box(0.58, 0.4, 0.006, C.paper, -0.76, 1.66, bz + 0.0255); I._addFramedArt(0.98, 1.5, bz + 0.035, 0.24, 0.18, 0, picture());
    for (const [x, m, k] of [[-0.34, C.orange, 1], [-1.02, C.oil, 0]]) { const z = bz + 0.075, y = k ? 1.12 : 1.2; if (k) { rod([x, y + 0.34, bz + 0.025], [x, y + 0.36, bz + 0.09], 0.009, X.bronze); add(lathe([[0.05, 0.32], [0.1, 0.28], [0.115, 0.1], [0.13, -0.24], [0.122, -0.24], [0.1, 0.1], [0.04, 0.3]], 20), m).position.set(x, y, z + 0.005); q.parent.children.at(-1).scale.z = 0.42; for (const e of [-1, 1]) rod([x + e * 0.1, y + 0.26, z], [x + e * 0.16, y - 0.12, z], 0.036, m, root, 12, 0.03); const h = ball(0.075, C.red, x, y + 0.42, z - 0.01); h.scale.set(1, 0.8, 0.6); ball(0.02, C.linen, x, y + 0.49, z - 0.01); } } // orange oilskin and the red woolly hat
    act('suit_rack', 'suit_rack', 'E: Change Weather Gear / Oilskins', -0.32, 1.25, bz + 0.2, 1.25);
  }
  { const g = new THREE.Group(); g.position.set(1.0, 0.63, -1.38); g.rotation.set(-0.12, -0.35, 0.14); g.scale.setScalar(0.72); root.add(g); const b1 = cyl(0.15, 0.15, 0.085, X.spruce, 0, 0.13, 0, 30, g), b2 = cyl(0.115, 0.115, 0.085, X.spruce, 0, 0.34, 0, 30, g); b1.rotation.x = b2.rotation.x = Math.PI / 2; cyl(0.043, 0.043, 0.088, C.black, 0, 0.27, 0, 22, g).rotation.x = Math.PI / 2; box(0.045, 0.3, 0.03, X.mahoganyDark, 0, 0.56, 0.035, g); box(0.06, 0.1, 0.022, X.mahogany, 0, 0.74, 0.025, g); box(0.11, 0.014, 0.012, X.mahoganyDark, 0, 0.14, 0.048, g); for (let i = 0; i < 4; i++) rod([-0.012 + i * 0.008, 0.14, 0.055], [-0.012 + i * 0.008, 0.74, 0.054], 0.0008, X.steel, g, 3); act('den_guitar', 'morale_hobby', 'E: Play the Ukulele (+Morale)', 0.75, 0.9, -1.3, 1.15); } // ukulele
  for (let i = 0; i < 5; i++) ring(0.085, 0.009, X.rope, 0.86 + i * 0.004, 1.86, bz + 0.05 + i * 0.013).scale.y = 1.5; // coiled rope by the way through
  for (const s of [-1, 1]) for (const [z] of SL.ports) I._addClosableCurtain(`ketch_${s > 0 ? 's' : 'p'}${z > 0 ? 'a' : 'f'}`, 'Portlight Curtain', s * (SL.roofHalf(z) - 0.085), SL.portY, z, 0.28, 0.2, -s * Math.PI / 2);
  for (const it of I.interactables) if (it.type === 'curtain') { it.floor = 0; it.radius = 1.0; }

  // ------------------------------------------------------------------ forward cabin: two bunks in the bow, toilet and wash place, workbench
  {
    const y0 = FF, by = 0.82, z0 = -4.2, z1 = -2.3; for (const s of [-1, 1]) {
      pull(s, z0 + 0.3, z1, (z) => [[side(z, by, 0.045), by], [0, by], [0, by - 0.03], [side(z, by - 0.03, 0.045), by - 0.03]], X.mahogany, { n: 20 });
      pull(s, z0 + 0.3, z1 + 0.02, (z) => soft([[Math.max(0.05, side(z, by + 0.1, 0.06)), by + 0.13], [0.004, by + 0.13], [0.004, by], [Math.max(0.05, side(z, by, 0.06)), by]], 0.035), C.linen, { n: 20, smooth: true });
      pull(s, -3.5, z1 + 0.035, (z) => { const h = side(z, by + 0.12, 0.05); return soft([[h, by + 0.155 + 0.012 * Math.sin(z * 9)], [s < 0 ? 0 : 0.004, by + 0.172 + 0.01 * Math.sin(z * 7 + 1)], [0.004, by + 0.05], [h, by + 0.05]], 0.03); }, wool, { n: 24, smooth: true });
      pillow(s * 0.2, by + 0.23, -3.7, C.linen, s * 0.22, -1.0, 0, 0.34, 0.27);
    }
    for (const q of [-2.62, -2.5]) pull(1, q, q + 0.045, (z) => { const h = side(z, by + 0.12, 0.05); return [[h, by + 0.158 + 0.012 * Math.sin(z * 9)], [-h, by + 0.158 + 0.012 * Math.sin(z * 9)], [-h, by + 0.1], [h, by + 0.1]].map(([x, y], i) => [x, i < 2 ? y + 0.018 : y]); }, stripe, { n: 2, caps: false }); // red bands
    for (const s of [-1, 1]) pull(s, -4.23, -3.7, (z) => { const y = Math.max(by + 0.03, SL.bottom(z) + 0.1), w = Math.max(0.02, side(z, y, 0.03)); return [[w, y], [0, y], [0, y - 0.01], [w, y - 0.01]]; }, X.mahogany, { n: 12 }); // closes the point of the bow under the pillows
    // the bunk front is an open rack of tins
    add(new THREE.BoxGeometry(1.6, by - y0 - 0.06, 0.02), X.mahoganyDark).position.set(0, (by + y0) / 2 - 0.02, z1 - 0.13); box(1.84, 0.05, 0.035, X.mahogany, 0, by + 0.005, z1 + 0.012); box(1.5, 0.03, 0.14, X.mahogany, 0, y0 + 0.015, z1 - 0.06); for (const x of [-0.72, -0.36, 0, 0.36, 0.72]) box(0.022, by - y0 - 0.03, 0.13, X.mahogany, x, (by + y0) / 2 - 0.01, z1 - 0.055); for (const y of [0.45, 0.62]) box(1.46, 0.018, 0.008, X.mahogany, 0, y, z1 + 0.004);
    for (let r = 0; r < 6; r++) for (let i = 0; i < 19; i++) { const x = -0.69 + i * 0.0767, y = y0 + 0.068 + r * 0.0745, z = z1 - 0.012 - rnd(0, 0.01); if (rnd() < 0.04 || Math.abs(x) > side(z1, y, 0.09)) continue; put(tinG.clone(), X.steel, x, y, z - 0.055, Math.PI / 2); put(rimG.clone(), X.wire, x, y, z); put(paint(dabG.clone(), CODE[(Math.floor(i / 5) + r) % 7]), A.dull, x, y, z + 0.0015); }
    furn('v_berth', -1.4, 1.4, y0, by + 0.1, z0, z1 + 0.02); act('bed_master', 'bed', 'E: Rest / Sleep in the Forward Bunk', 0, by + 0.2, z1 - 0.2, 1.5, { bed: 'master' }); act('stores_fore', 'provisions_food', 'E: Take Tins from under the Bunk (+Food)', 0.1, 0.55, z1, 0.9);
    const hz = -3.05; for (const s of [-1, 1]) { box(0.02, 0.12, 0.54, X.mahogany, s * 0.27, dy(hz) - 0.06, hz); box(0.54, 0.12, 0.02, X.mahogany, 0, dy(hz) - 0.06, hz + s * 0.27); } const lens = add(new THREE.PlaneGeometry(0.52, 0.52), std({ color: 0xdfeef5, roughness: 0.2, metalness: 0.1 })); lens.rotation.x = Math.PI / 2; lens.position.set(0, dy(hz) - 0.05, hz); // hatch from below
    // shelves of tins and jars down both sides of the bunks
    for (const s of [-1, 1]) { const y = 1.3, at = shelf(s, -3.85, -2.35, y, 0.14); row((z) => at(z), y, -3.78, -2.9, 0.079, (x, yy, z, i) => { tin([16, 0, 20, 2, 5, 18, 23, 1][(i + (s > 0 ? 3 : 0)) % 8], x, yy, z); if (z > -3.5 && i % 4 !== 3) tin([0, 16, 17][i % 3], x, yy + 0.101, z); }); row((z) => at(z), y, -2.78, -2.4, 0.083, (x, yy, z, i) => jar(['pickle', 'honey', 'jam', 'cream', 'olive'][i % 5], x, yy, z, 0.037, 0.13)); }
    const bag = (x, y, z, r, L, m, ry) => { const q = add(new THREE.CapsuleGeometry(r, L, 8, 18), m); q.rotation.set(0, ry, Math.PI / 2); q.position.set(x, y, z); }; bag(0, 1.12, -4.0, 0.1, 0.32, X.canvas, 0.1); bag(0.05, 1.33, -4.04, 0.1, 0.4, X.canvas, -0.1); // sail bags in the point of the bow

    // Port: toilet and wash place
    const tz = -1.95, tx = -0.84; cabinet(-1, z1 + 0.03, bz - 0.03, 0.64, y0, 0.56, C.white); furn('heads_bench', -1.4, -0.64, y0, 0.8, z1 + 0.03, bz - 0.03);
    add(lathe([[0.1, 0], [0.12, 0.02], [0.16, 0.1], [0.18, 0.13], [0.145, 0.13], [0.11, 0.06], [0, 0.04]], 28), M.porcelain).position.set(tx, 0.56, tz); ring(0.158, 0.023, X.mahogany, tx, 0.7, tz, Math.PI / 2).scale.set(1, 1.1, 0.6); cyl(0.18, 0.18, 0.016, X.mahogany, tx - 0.19, 0.87, tz, 26).rotation.z = Math.PI / 2 - 0.12; cyl(0.026, 0.03, 0.22, X.bronze, tx + 0.05, 0.67, tz + 0.24, 14); rod([tx + 0.05, 0.78, tz + 0.24], [tx + 0.05, 0.89, tz + 0.24], 0.008, X.steel); ball(0.02, C.black, tx + 0.05, 0.9, tz + 0.24);
    act('marine_toilet', 'toilet', 'E: Use the Marine Toilet', tx + 0.2, 0.72, tz, 1.1);
    box(0.24, 0.32, 0.018, X.mahogany, -0.5, 1.56, bz - 0.035); const mir = add(new THREE.PlaneGeometry(0.2, 0.28), std({ color: 0xdfe8ee, roughness: 0.06, metalness: 1 })); mir.rotation.y = Math.PI; mir.position.set(-0.5, 1.56, bz - 0.046); mir.userData.noMerge = true; I.mirrors.add(mir, 'forepeak');
    cyl(0.12, 0.09, 0.16, X.steel, -0.74, 0.65, -2.2, 24); ring(0.12, 0.005, X.steel, -0.74, 0.75, -2.2, 0, 0.6, 0, root, Math.PI); rod([-1.02, 1.5, bz - 0.06], [-1.02, 1.86, bz - 0.06], 0.009, M.chrome); rod([-1.02, 1.86, bz - 0.06], [-0.92, 1.88, bz - 0.16], 0.009, M.chrome); cyl(0.02, 0.05, 0.03, M.chrome, -0.91, 1.86, bz - 0.17, 18); tube([[-1.02, 1.5, bz - 0.06], [-1.02, 1.25, bz - 0.09], [-0.98, 1.05, bz - 0.07]], 0.007, M.chrome, 14); // bucket and hand shower
    act('marine_shower', 'shower', 'E: Take a Bucket Shower', -0.6, 1.4, -1.8, 1.1); rod([-0.2, 1.42, bz - 0.035], [-0.02, 1.42, bz - 0.035], 0.008, X.bronze); box(0.15, 0.36, 0.018, C.linen, -0.11, 1.24, bz - 0.04);

    // Starboard: small workbench with a vice and spares
    const wz0 = z1 + 0.03, wz1 = bz - 0.03, wx = 0.8, wy = 1.06; cabinet(1, wz0, wz1, wx, y0, wy, X.oak); cabinet(1, wz0 - 0.005, wz1, wx - 0.02, wy, wy + 0.035, X.oak); furn('workbench', wx, 1.4, y0, wy + 0.05, wz0, wz1); doorFace(1, wx, y0 + 0.06, wy - 0.05, wz0 + 0.03, wz1 - 0.03, false);
    box(0.1, 0.06, 0.12, C.enamel, wx + 0.1, wy + 0.065, -2.14); for (const q of [-0.03, 0.03]) box(0.1, 0.05, 0.025, X.steel, wx + 0.1, wy + 0.11, -2.14 + q); rod([wx + 0.02, wy + 0.08, -2.23], [wx + 0.18, wy + 0.08, -2.23], 0.006, X.steel); box(0.15, 0.1, 0.22, C.red, wx + 0.14, wy + 0.085, -1.8); ring(0.036, 0.006, X.steel, wx + 0.14, wy + 0.135, -1.8, 0, Math.PI / 2, 0, root, Math.PI);
    for (let i = 0; i < 5; i++) { const z = -2.18 + i * 0.11, x = side(z, 1.45) - 0.07; rod([x, 1.38, z], [x, 1.47, z], 0.01, [C.red, X.mahogany, C.oil, X.mahogany, C.enamel][i], root, 8); rod([x, 1.47, z], [x, 1.57, z], 0.004, X.steel); } act('marine_workbench', 'workbench', 'E: Craft & Repair at the Workbench', wx, wy + 0.1, -2.05, 1.15); act('provisions_parts', 'provisions_parts', 'E: Grab Spare Parts & Tools (+Parts)', wx, 0.72, -1.85, 1.1);
  }

  // ------------------------------------------------------------------ lamps
  I._addWarmPendant(-0.4, 2.33, -0.31, 1.3, 5, 'cabin', 'Cabin Oil Lamp'); I._addWarmPendant(0.27, 2.33, 0.45, 0.95, 4.2, 'cabin', 'Galley Lamp'); I._addWarmPendant(0.25, 2.32, -1.98, 1.0, 4.2, 'forepeak', 'Forward Cabin Lamp');
  I._addWallSconce(-1.1, 1.62, 1.75, 0.5, 3, 'cabin', 'Chart Table Lamp'); I._addWallSconce(-0.6, 2.12, SL.roof.z1 + 0.04, 0.5, 4, 'cockpit', 'Cockpit Lamp'); I._addWallSconce(0.14, 3.35, mz - 0.15, 0.55, 5, 'foredeck', 'Foredeck Lamp');

  // ------------------------------------------------------------------ cockpit: tiller, compass, throttle, radio, crates; rod and gate on the quarters
  const fy = W.floorY;
  {
    const outer = new THREE.Group(); outer.position.set(0, 2.3, 5.03); outer.rotation.x = -Math.PI / 2 - 0.085; root.add(outer); // inside this group +y runs forward and z is up, so the tiller swings about its rudder head
    const w = new THREE.Group(); w.userData.noMerge = true; outer.add(w); const f = 5.03 - SL.masts[1]; rod([0, -0.12, 0], [0, f - 0.3, 0.02], 0.036, X.mahogany, w, 14, 0.032); ring(0.3, 0.03, X.mahogany, 0, f, 0.02, 0, 0, 0, w); rod([0, f + 0.3, 0.02], [0, 1.95, 0], 0.03, X.mahogany, w, 14, 0.022); ball(0.034, X.mahogany, 0, 1.96, 0, w); for (const y of [f - 0.32, f + 0.32]) cyl(0.042, 0.042, 0.05, X.bronze, 0, y, 0.02, 16, w); for (let i = 0; i < 5; i++) ring(0.03, 0.006, X.rope, 0, 1.72 + i * 0.012, 0.004, Math.PI / 2, 0, 0, w); I.wheelMesh = w; I.wheels.push(w);
    // helmsman's compass on the after end of the well, throttle on the starboard bench
    const cz = W.z1 - 0.2, cy = fy + 0.465; cyl(0.1, 0.115, 0.07, X.mahogany, 0.2, cy + 0.035, cz, 24); cyl(0.085, 0.09, 0.04, X.bronze, 0.2, cy + 0.085, cz, 24); { const d = add(new THREE.SphereGeometry(0.08, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), X.glass); d.position.set(0.2, cy + 0.105, cz); const [c, g] = cv(128, 128); g.fillStyle = '#101820'; g.beginPath(); g.arc(64, 64, 63, 0, 7); g.fill(); g.fillStyle = '#f4ecd6'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 22px Georgia'; for (const [t, x, y] of [['N', 64, 18], ['E', 110, 64], ['S', 64, 110], ['W', 18, 64]]) g.fillText(t, x, y); g.beginPath(); g.moveTo(64, 32); g.lineTo(72, 64); g.lineTo(64, 96); g.lineTo(56, 64); g.fill(); const card = add(new THREE.CircleGeometry(0.073, 26), std({ map: texOf(c), roughness: 0.6 })); card.rotation.x = -Math.PI / 2; card.position.set(0.2, cy + 0.108, cz); }
    const lx = W.hx + 0.015, ly = fy + 0.3, lz = 2.78, p = new THREE.Group(); p.position.set(lx - 0.03, ly, lz); p.userData.noMerge = true; root.add(p); cyl(0.034, 0.034, 0.03, X.bronze, lx - 0.018, ly, lz, 20).rotation.z = Math.PI / 2; cyl(0.008, 0.008, 0.2, X.steel, 0, 0.1, 0, 10, p); I.leverKnobMat = std({ color: 0x22c55e, roughness: 0.3, metalness: 0.2 }); I.leverKnobMat.userData.unique = true; ball(0.026, I.leverKnobMat, 0, 0.21, 0, p); I.leverPivot = p; I.levers.push(p);
    act('helm_lever', 'lever', 'E: Push/Pull Throttle Lever (START / STOP)', lx - 0.06, ly + 0.25, lz - 0.1, 1.8, {}, 1); act('captain_seat', 'seat', 'E: Sit at the Tiller', -0.1, fy + 0.8, 3.1, 1.7, {}, 1);
  }
  for (const s of [-1, 1]) {
    const y = fy + 0.42; pull(s, W.rampZ + 0.33, W.z1 - 0.05, () => soft([[W.bench - 0.015, y + 0.055], [W.hx + 0.02, y + 0.055], [W.hx + 0.02, y + 0.002], [W.bench - 0.015, y + 0.002]], 0.025), blue, { smooth: true });
    solid(s * W.hx, s * (W.coam + 0.02), fy - 0.05, SL.coTop(3) + 0.02, W.rampZ, W.z1); act(s < 0 ? 'cockpit_bench' : 'cockpit_bench_s', 'lounge', 'E: Sit in the Cockpit', s * 0.5, y + 0.15, 2.8, 1.5, { pose: s < 0 ? 'sloopCockpitP' : 'sloopCockpitS' }, 1);
  }
  solid(-W.hx, W.hx, fy - 0.05, fy + 0.5, W.z1 - 0.42, W.z1); solid(-W.coam - 0.02, W.coam + 0.02, fy - 0.05, SL.coTop(W.z1) + 0.02, W.z1 - 0.02, W.z1 + 0.05);
  solid(-0.12, 0.12, 1.7, 3, SL.masts[1] - 0.1, SL.masts[1] + 0.1); solid(-0.06, 0.06, 1.7, 2.6, 3.6, 5); // mizzen mast and the tiller across the after deck
  { // box radio lashed on the cabin top
    const x = -0.62, z = SL.roof.z1 - 0.58, y = roofY(x, z) + 0.01; box(0.14, 0.15, 0.27, X.oak, x, y + 0.08, z); I.deckRadioDialMat = new THREE.MeshBasicMaterial({ color: 0x332b1c }); I.deckRadioDialMat.userData.unique = true; const d = add(new THREE.PlaneGeometry(0.09, 0.04), I.deckRadioDialMat); d.position.set(x, y + 0.12, z + 0.1365); for (let i = 0; i < 5; i++) box(0.1, 0.006, 0.004, C.black, x, y + 0.03 + i * 0.012, z + 0.136); rod([x + 0.05, y + 0.15, z - 0.1], [x + 0.12, y + 0.5, z - 0.14], 0.003, X.steel);
    act('deck_radio', 'deck_radio', () => (I.deckRadioOn ? 'E: Turn OFF Deck Radio' : 'E: Play Deck Radio Music'), x + 0.1, 2.4, 2.05, 1.4, {}, 1);
  }
  { // fishing rod on the port quarter, side gate with the ladder on the starboard quarter
    const rz = 3.96, x = -(SL.beam(rz) - 0.06), y = dy(rz); cyl(0.024, 0.02, 0.24, X.bronze, x, y + 0.42, rz, 14).rotation.set(0.4, 0, 0.3); rod([x, y + 0.42, rz], [x - 0.8, y + 2.0, rz + 1.0], 0.011, C.black, root, 8, 0.003); rod([x + 0.02, y + 0.36, rz - 0.04], [x, y + 0.6, rz + 0.1], 0.017, X.oak, root, 10); cyl(0.034, 0.034, 0.05, X.bronze, x + 0.04, y + 0.62, rz + 0.12, 18).rotation.z = Math.PI / 2; act('fishing_rod', 'fishing_rod', 'E: Cast Fishing Rod (Fish for Food)', x + 0.25, y + 0.7, rz, 1.5, {}, 1);
    const g = new THREE.Group(), gz = 3.88, gx = SL.beam(gz) - 0.055, gy = dy(gz), rot = -2.13, wd = 0.53; g.position.set(gx, gy, gz); g.rotation.y = rot; g.userData.noMerge = true; root.add(g); for (const h of [0.34, 0.65]) rod([0, h, 0], [wd - 0.02, h + 0.02, 0], 0.012, X.steel, g, 10); rod([wd - 0.02, 0.34, 0], [wd - 0.02, 0.68, 0], 0.012, X.steel, g, 10); ball(0.018, X.bronze, wd - 0.02, 0.5, 0, g);
    const c = solid(0.8, 1.05, gy, gy + 0.9, 3.88, 4.36); I.doors.door_swim_gate = { kind: 'hinged', pivot: g, collider: c, open: false, hingeX: gx, hingeZ: gz, yBase: gy, width: wd, height: 0.66, rotClosed: rot, rotOpen: rot - 1.6, curRot: rot, requireStopped: true };
    act('int_swim_gate', 'swim_gate', (st) => (!I.doors.door_swim_gate.open ? (st && st.stopped ? 'E: Open the Side Gate' : 'Side Gate (Stop boat [F] to open)') : 'E: Climb Down & Swim (with Rusty)  |  Close gate when underway'), 0.72, gy + 0.6, 4.05, 1.4, { name: 'door_swim_gate' }, 1);
    act('sun_pad', 'lounge', 'E: Lie Back on the Foredeck', 0.55, dy(-2.9) + 0.4, -2.9, 1.4, { pose: 'sloopFore' }, 1);
  }
  // ------------------------------------------------------------------ stores lashed on deck: beer, oranges, water cans, potatoes
  { const x = 0.48, z = -1.15, y = roofY(x, z) - 0.005; crate(x, y, z - 0.15, 0.34, 0.16, 0.42, tins([20], 1)); crate(x, y, z + 0.32, 0.34, 0.17, 0.4, heap('orange', 0.038, 1, 0.95, 1, 'lemon'));
    for (let i = 0; i < 4; i++) { const cz = z - 0.27 + i * 0.185, cx = -0.45 + 0.02; put(paint(new THREE.BoxGeometry(0.26, 0.28, 0.14), i % 2 ? 'blue' : 'white'), A.shiny, cx, y + 0.145, cz); put(paint(new THREE.CylinderGeometry(0.024, 0.024, 0.036, 16), i % 2 ? 'white' : 'blue'), A.dull, cx - 0.08, y + 0.3, cz); rod([cx - 0.02, y + 0.315, cz], [cx + 0.1, y + 0.315, cz], 0.01, X.steel, root, 8); for (const e of [-0.02, 0.1]) rod([cx + e, y + 0.28, cz], [cx + e, y + 0.315, cz], 0.008, X.steel, root, 6); }
    for (const zz of [z - 0.15, z + 0.3]) tube([[0.7, y + 0.0, zz], [0.655, y + 0.18, zz], [0.48, y + 0.2, zz], [0.3, y + 0.18, zz], [0.27, y + 0.03, zz]], 0.007, X.ropeBlue, 30); tube([[-0.68, y, z], [-0.58, y + 0.3, z], [-0.43, y + 0.31, z], [-0.28, y + 0.3, z], [-0.25, y + 0.03, z]], 0.007, X.rope, 30);
    act('stores_deck', 'provisions_food', 'E: Take Food from the Deck Crates (+Food)', 0.75, 2.4, -0.95, 1.2, {}, 1); }
  { const y = fy + 0.42, z = W.rampZ + 0.22; sack(-0.63, y, z, 0.13, 0.26, null, 1, 'potato'); }
  buildKetchStores(I, K, G); // the bulk of the stores for an ocean crossing
  // Solid things on deck: the cabin top in slices so it follows its curve, hatch, windlass and bowsprit
  for (let i = 0; i < 9; i++) { const a = mix(SL.roof.z0, SL.hatch.z0, i / 9), b = mix(SL.roof.z0, SL.hatch.z0, (i + 1) / 9), hx = (SL.roofHalf(a) + SL.roofHalf(b)) / 2 + (i < 3 ? -0.09 : 0.01); solid(-hx, hx, 1.9, 2.6, a, b); }
  for (const s of [-1, 1]) solid(s * SL.hatch.hx, s * 0.93, 1.9, 2.6, SL.hatch.z0, SL.roof.z1);
  solid(-0.33, 0.33, 1.9, 2.6, -3.37, -2.73); solid(-0.26, 0.26, 1.9, 2.9, -4.95, -3.74);
}
