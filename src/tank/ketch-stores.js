// r32: the ketch stocked for an ocean crossing. Stencilled cases, a whisky cask, water carboys and two lashed water tanks on deck.
import * as THREE from 'three';
import { SL } from './dims.js?v=20261223223119';
import { kit, sloopMats, roofY, cv, texOf } from './sloop.js?v=20261223223119';

const STENCILS = [['', ''], ['WHISKY', '12 BOTTLES'], ['CORNED BEEF', '48 TINS'], ['FRESH WATER', '12 BOTTLES'], ['BEANS', '48 TINS'], ["SHIP'S BISCUIT", '20 LB'], ['STEW', '48 TINS'], ['BRANDY', '12 BOTTLES']];
let wood = null;
function stencilled() {
  if (wood) return wood;
  const n = STENCILS.length, [c, g] = cv(512, 256 * n); let q = 5; const r = () => (q = (q * 16807) % 2147483647) / 2147483647;
  STENCILS.forEach(([a, b], i) => {
    const y = i * 256; g.save(); g.beginPath(); g.rect(0, y, 512, 256); g.clip();
    for (let k = 0; k < 4; k++) { g.fillStyle = ['#c39a62', '#b98f58', '#caa26b', '#bd945c'][(k + i) % 4]; g.fillRect(0, y + k * 64, 512, 64); g.globalAlpha = 0.16; g.strokeStyle = '#6a4420'; for (let j = 0; j < 9; j++) { const yy = y + k * 64 + r() * 64; g.beginPath(); g.moveTo(0, yy); g.bezierCurveTo(170, yy + r() * 8 - 4, 340, yy + r() * 8 - 4, 512, yy); g.stroke(); } g.globalAlpha = 1; g.fillStyle = '#5b3a1c'; g.fillRect(0, y + k * 64, 512, 3); for (const x of [14, 498]) { g.beginPath(); g.arc(x, y + k * 64 + 32, 3.5, 0, 7); g.fill(); } }
    if (a) { g.fillStyle = '#2b1a10'; g.textAlign = 'center'; let px = 88; do g.font = `bold ${px -= 2}px Georgia, serif`; while (g.measureText(a).width > 420); g.fillText(a, 256, y + 138); g.font = 'bold 36px Georgia, serif'; g.fillText(b, 256, y + 196); }
    g.restore();
  });
  wood = new THREE.MeshStandardMaterial({ map: texOf(c), roughness: 0.85 }); wood.userData.keep = true; return wood;
}

export function buildKetchStores(I, K, G) {
  const { F, FF, W, dy, solid, act, side } = K, { tin, packet, jar, bottle, sack, crate, heap, bottles, tins, strung, sausage, net, shelf, row, put, paint, rnd, A } = G, X = sloopMats(), root = I.group, { add, box, cyl, rod, tube, ring } = kit(root), S = stencilled(), N = STENCILS.length;
  // ---- makers
  const caseBox = (i, x, y, z, w, h, d) => { // closed wooden case, the name on all four sides
    const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) { const f = Math.floor(k / 4), c = f === 2 || f === 3 ? 0 : i; uv.setXY(k, uv.getX(k), 1 - (c + 1 - uv.getY(k)) / N); } put(g, S, x, y + h / 2, z);
    for (const s of [-1, 1]) for (const e of [-1, 1]) box(w + 0.008, h + 0.004, 0.02, X.oak, x, y + h / 2 + 0.001, z + e * (d / 2 - 0.035)); return y + h + 0.003;
  };
  const carboy = (x, y, z, r = 0.13, h = 0.42) => { // blue water jug
    const p = [[0, 0], [r * 0.94, 0], [r, 0.02]]; for (let i = 0; i < 4; i++) { const a = 0.04 + i * h * 0.17; p.push([r, a], [r, a + h * 0.11], [r * 0.95, a + h * 0.14]); } p.push([r, h * 0.76], [r * 0.7, h * 0.88], [r * 0.3, h * 0.93], [r * 0.3, h]);
    put(paint(new THREE.LatheGeometry(p.map((q) => new THREE.Vector2(...q)), 26), 'sky'), A.shiny, x, y, z); put(paint(new THREE.CylinderGeometry(r * 0.36, r * 0.36, 0.035, 18), 'white'), A.dull, x, y + h, z); return y + h;
  };
  const cask = (x, y, z, r, L, up, text) => { // oak barrel, on end or lying with its head to the middle of the boat
    const q = new THREE.Group(); q.position.set(x, y, z); root.add(q); if (!up) q.rotation.z = x < 0 ? -Math.PI / 2 : Math.PI / 2;
    const p = Array.from({ length: 11 }, (_, i) => { const t = i / 10; return new THREE.Vector2(r * (0.82 + 0.18 * Math.sin(Math.PI * t)), L * (t - 0.5)); }); const b = add(new THREE.LatheGeometry(p, 28), X.oak, q); b.castShadow = true;
    for (const t of [0.06, 0.28, 0.72, 0.94]) { const m = cyl(r * (0.82 + 0.18 * Math.sin(Math.PI * t)) + 0.004, r * (0.82 + 0.18 * Math.sin(Math.PI * t)) + 0.004, 0.022, X.steel, 0, L * (t - 0.5), 0, 28, q); m.castShadow = false; }
    for (const e of [-1, 1]) cyl(r * 0.81, r * 0.81, 0.012, X.oak, 0, e * (L / 2 - 0.018), 0, 28, q);
    if (text) { const [c, g] = cv(256, 256); g.fillStyle = '#c49b63'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#6f4a24'; for (let i = 1; i < 5; i++) { g.beginPath(); g.moveTo(i * 51, 0); g.lineTo(i * 51, 256); g.stroke(); } g.fillStyle = '#2b1a10'; g.textAlign = 'center'; g.font = 'bold 46px Georgia, serif'; g.fillText(text, 128, 118); g.font = 'bold 26px Georgia, serif'; g.fillText('9 GALLONS', 128, 156); const d = add(new THREE.CircleGeometry(r * 0.78, 28), new THREE.MeshStandardMaterial({ map: texOf(c), roughness: 0.8 })); d.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2; d.position.set(x - Math.sign(x) * (L / 2 - 0.008), y, z); }
    return q;
  };

  // ---- port settee, aft end: cases of whisky, an open crate of it and the cask on top
  const sy = 0.598;
  { const y = caseBox(1, -0.92, sy, 0.36, 0.38, 0.25, 0.31); caseBox(7, -0.92, sy, 0.7, 0.38, 0.25, 0.31); crate(-0.92, y, 0.36, 0.37, 0.17, 0.3, bottles(['whisky'], 0.28));
    for (const e of [-0.1, 0.1]) box(0.05, 0.05, 0.24, X.oak, -0.92 + e, y + 0.025, 0.7); cask(-0.91, y + 0.19, 0.7, 0.15, 0.36, false, 'WHISKY'); rod([-0.74, y + 0.08, 0.7], [-0.69, y + 0.08, 0.7], 0.011, X.bronze, root, 10); rod([-0.7, y + 0.08, 0.7], [-0.7, y + 0.045, 0.7], 0.009, X.bronze, root, 10); rod([-0.705, y + 0.08, 0.68], [-0.705, y + 0.115, 0.7], 0.006, X.bronze, root, 8);
    act('stores_whisky', 'provisions_food', 'E: Take a Bottle and a Bite from the Whisky Crate (+Food)', -0.72, 1.0, 0.45, 0.95); }
  // ---- port settee, forward end: a tall stack of tins and potatoes
  { let y = caseBox(2, -0.91, sy, -1.21, 0.38, 0.23, 0.4); y = caseBox(4, -0.91, y, -1.21, 0.37, 0.21, 0.39); crate(-0.91, y, -1.21, 0.36, 0.17, 0.38, heap('potato', 0.036, 1, 0.85, 1.25)); }
  // ---- starboard settee, aft end: water and beef
  { let y = caseBox(3, 0.9, sy, 0.03, 0.38, 0.25, 0.4); crate(0.9, y, 0.03, 0.37, 0.17, 0.39, bottles(['sky'], 0.27)); sack(0.93, sy, -0.31, 0.115, 0.36, 9, -1); act('stores_water_s', 'provisions_water', 'E: Take Bottled Water (+Water)', 0.72, 1.0, 0.03, 0.9); }
  // ---- the empty stretch of shelf: whisky; third shelves high up on both sides
  row((z) => -(side(z, 1.05) - 0.1), 1.05, 0.24, 0.86, 0.083, (x, y, z, i) => bottle(i % 4 === 3 ? 'claret' : 'whisky', x, y, z, 0.25, i % 2 ? 'dark' : 'lemon'));
  { const y = 1.665; let at = shelf(-1, -1.48, 0.16, y, 0.13); row((z) => at(z), y, -1.42, 0.12, 0.0785, (x, yy, z, i) => tin([16, 0, 6, 18, 20, 3, 1][i % 7], x, yy, z)); at = shelf(1, -1.48, 0.24, y, 0.13); row((z) => at(z), y, -1.42, 0.2, 0.0785, (x, yy, z, i) => tin([0, 16, 23, 2, 17, 5, 16][i % 7], x, yy, z)); }
  // ---- backs of the galley and the chart table
  row((z) => side(z, 1.03) - 0.075, 0.98, 0.36, 1.28, 0.0785, (x, y, z, i) => tin([16, 12, 0, 13, 6, 17][i % 6], x, y, z));
  row((z) => -(side(z, 0.93) - 0.085), 0.86, 0.99, 1.5, 0.0785, (x, y, z, i) => { tin([4, 16, 0, 2][i % 4], x, y, z); tin([16, 6, 18][i % 3], x, y + 0.101, z); });
  // ---- more nets and hams under the deck
  net(-1, -0.98, 1.84, -1.42, -0.92, ['potato', 'onion', 'potato', 'garlic', 'onion', 'potato']); net(-1, -0.98, 1.84, -0.8, -0.3, ['orange', 'lemon', 'apple', 'orange', 'lemon', 'orange']);
  { const y = dy(0) - 0.09; for (const [i, k] of ['salami', 'ham', 'salami'].entries()) sausage(-0.95, y, -0.14 + i * 0.09, 0.15 + (i % 2) * 0.05, 0.025, k); strung(-0.95, y, 0.17, 8, 'onion', 0.03, A.shiny); }

  // ---- forward cabin: the port bunk is a store, stacked and roped in; you sleep to starboard
  { const y = 0.995; let t = caseBox(1, -0.35, y, -2.57, 0.38, 0.25, 0.3); caseBox(2, -0.76, y, -2.57, 0.38, 0.25, 0.3); crate(-0.35, t, -2.57, 0.37, 0.17, 0.29, bottles(['whisky', 'whisky', 'claret'], 0.28)); crate(-0.76, t, -2.57, 0.36, 0.22, 0.29, tins([16, 0, 6, 16, 18], 2));
    for (const [x, z] of [[-0.31, -2.88], [-0.6, -2.88], [-0.31, -3.16]]) carboy(x, y, z); sack(-0.6, y, -3.17, 0.13, 0.42, 8, 1); sack(-0.31, y, -3.43, 0.12, 0.36, 9, 1);
    for (const h of [0.14, 0.34]) tube([[-0.14, y + h, -3.5], [-0.142, y + h - 0.012, -3.0], [-0.142, y + h, -2.41], [-0.5, y + h, -2.395], [-0.97, y + h, -2.41]], 0.008, X.rope, 40);
    act('stores_bunk', 'provisions_food', 'E: Take Food from the Stores on the Bunk (+Food)', -0.5, 1.2, -2.42, 1.2); act('stores_bunk_w', 'provisions_water', 'E: Take a Water Jug (+Water)', -0.14, 1.15, -2.9, 1.2); }
  for (const s of [-1, 1]) { const y = 1.61, at = shelf(s, -3.7, -2.35, y, 0.13); row((z) => at(z), y, -3.64, -2.4, 0.0785, (x, yy, z, i) => tin([0, 16, 5, 20, 6, 16, 2][(i + (s > 0 ? 2 : 0)) % 7], x, yy, z)); net(s, s * 0.74, 1.98, -3.15, -2.55, s < 0 ? ['onion', 'potato', 'garlic', 'onion', 'potato', 'onion'] : ['orange', 'lemon', 'orange', 'apple', 'orange', 'lemon']); }
  for (const y of [1.3, 1.6]) { const at = shelf(-1, -2.25, -1.7, y, 0.14); row((z) => at(z), y, -2.2, -1.74, y < 1.5 ? 0.0785 : 0.083, (x, yy, z, i) => { if (y < 1.5) { tin([16, 2, 0, 7][i % 4], x, yy, z); tin([0, 16, 18][i % 3], x, yy + 0.101, z); } else jar(['pickle', 'honey', 'jam', 'olive'][i % 4], x, yy, z, 0.037, 0.13); }); }
  { const y = 1.66, at = shelf(1, -2.25, -1.68, y, 0.14); row((z) => at(z), y, -2.19, -1.73, 0.115, (x, yy, z, i) => packet([14, 13, 12, 11][i % 4], x, yy, z, 0.05, 0.14, 0.1)); }

  // ---- on deck: two big water tanks in chocks on the cabin top, each held down by ropes to ringbolts
  const label = (() => { const [c, g] = cv(1024, 256); g.fillStyle = '#f5f3ea'; g.fillRect(0, 0, 1024, 256); g.fillStyle = '#1f4e7c'; g.fillRect(0, 14, 1024, 12); g.fillRect(0, 230, 1024, 12); g.textAlign = 'center'; g.font = 'bold 118px Georgia, serif'; g.fillText('FRESH WATER', 512, 156); g.font = '40px Georgia, serif'; g.fillText('100 litres', 512, 206); return new THREE.MeshStandardMaterial({ map: texOf(c), roughness: 0.5 }); })();
  const r = 0.185, L = 0.86, zc = 0.02;
  for (const s of [-1, 1]) {
    const x = s * 0.67, base = roofY(0.67, zc) - 0.004, y = base + 0.045 + r;
    const prof = [[0, -L / 2 - 0.045], [r * 0.6, -L / 2 - 0.035], [r * 0.93, -L / 2 - 0.008], [r, -L / 2 + 0.03]]; for (const k of [-0.32, 0.32]) prof.push([r, k - 0.02], [r + 0.007, k - 0.012], [r + 0.007, k + 0.012], [r, k + 0.02]); prof.push([r, L / 2 - 0.03], [r * 0.93, L / 2 + 0.008], [r * 0.6, L / 2 + 0.035], [0, L / 2 + 0.045]);
    put(paint(new THREE.LatheGeometry(prof.map((p) => new THREE.Vector2(...p)), 36), 'blue'), A.shiny, x, y, zc, Math.PI / 2);
    for (const e of [-1, 1]) { // lettering on both flanks
      const n = 14, g = new THREE.PlaneGeometry(0.46, 1, 1, n), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getY(i) * 0.75, u = p.getX(i); p.setXYZ(i, e * Math.cos(a + 0.12) * (r + 0.004), Math.sin(a + 0.12) * (r + 0.004), -e * u); } g.computeVertexNormals(); const m = add(g, label); m.position.set(x, y, zc); }
    for (const z of [-0.36, 0, 0.36]) for (const e of [-1, 1]) { const w = box(0.1, 0.075, 0.06, X.oak, x + e * 0.13, base + 0.036, zc + z); w.rotation.z = e * 0.35; } box(0.05, 0.03, 0.86, X.oak, x - 0.17, base + 0.012, zc); box(0.05, 0.03, 0.86, X.oak, x + 0.17, base + 0.012, zc);
    cyl(0.05, 0.055, 0.035, X.bronze, x, y + r + 0.012, zc, 22); box(0.07, 0.014, 0.016, X.bronze, x, y + r + 0.035, zc); // filler cap
    { const z = zc + L / 2 + 0.03, h = y - 0.09; rod([x, h, z - 0.03], [x, h, z + 0.055], 0.013, X.bronze, root, 12); rod([x, h, z + 0.05], [x, h - 0.05, z + 0.05], 0.011, X.bronze, root, 12); box(0.06, 0.01, 0.014, X.bronze, x, h + 0.03, z + 0.035); rod([x, h, z + 0.035], [x, h + 0.03, z + 0.035], 0.006, X.bronze, root, 8); } // tap
    const R = r + 0.014, over = (z0, z1, m, rad) => { const pts = [[x - 0.225, base + 0.02, zc + z0]]; for (let i = 0; i <= 14; i++) { const t = i / 14, a = Math.PI * (1.08 - 1.16 * t); pts.push([x + Math.cos(a) * R, y + Math.sin(a) * R, zc + z0 + (z1 - z0) * t]); } pts.push([x + 0.225, base + 0.02, zc + z1]); tube(pts, rad, m, 60); };
    for (const [a, b] of [[-0.27, -0.27], [0.27, 0.27], [-0.4, -0.4], [0.4, 0.4]]) { over(a, b, X.rope, 0.0115); for (const e of [-1, 1]) ring(0.02, 0.005, X.bronze, x + e * 0.228, base + 0.018, zc + a, 0, Math.PI / 2); }
    for (const [a, b] of [[-0.27, 0.27], [0.27, -0.27]]) over(a, b, X.ropeBlue, 0.009);
    for (let i = 0; i < 4; i++) ring(0.05 - i * 0.004, 0.009, X.rope, x, y + r + 0.024 + i * 0.006, zc + 0.27, Math.PI / 2); // spare end coiled on top
    solid(x - 0.21, x + 0.21, 1.9, y + r, zc - L / 2 - 0.05, zc + L / 2 + 0.05);
    act(s < 0 ? 'deck_tank_p' : 'deck_tank_s', 'provisions_water', 'E: Fill Up from the Deck Water Tank (+Water)', s * 0.95, 2.45, zc, 1.1, {}, 1);
  }
  // ---- a water barrel on the port quarter, roped to the deck
  { const x = -0.58, z = 4.12, y = dy(z), h = 0.5; cask(x, y + h / 2 + 0.005, z, 0.165, h, true); for (const a of [0.14, 0.34]) ring(0.172, 0.011, X.rope, x, y + a, z, Math.PI / 2); for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; rod([x + Math.cos(a) * 0.17, y + 0.34, z + Math.sin(a) * 0.17], [x + Math.cos(a) * 0.23, y + 0.005, z + Math.sin(a) * 0.23], 0.008, X.rope, root, 8); } solid(x - 0.17, x + 0.17, y, y + h, z - 0.17, z + 0.17); }
}
