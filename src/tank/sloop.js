// r31: the outside of the third boat, a classic racing sloop drawn after the Burgess Ten Metre one-design of 1927:
// long overhangs, white topsides with a gold cove line, laid teak decks, varnished mahogany and a tall spruce rig.
// All shapes come from the curves in dims.js (SL), so the hull, the deck, the cabin and the sea around it always agree.
// The sails are for show: they move a little with the weather but never change how the boat goes.
import * as THREE from 'three';
import { SL, isKetch } from './dims.js?v=20261223223119';
import { makeVeneer } from '../graphics/surfaces.js?v=20261223223119';
import { makePlankTexture } from './interior-layout.js?v=20261223223119';
import { mergeStaticMeshes } from '../graphics/mergeStatic.js?v=20261223223119';

export const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
export const texOf = (c, repeat = false) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
const mix = (a, b, t) => a + (b - a) * t;

/** A smooth sheet from a function: fn(u, v) -> [x, y, z, texU, texV]. */
export function sheet(nu, nv, fn, flip = false) {
  const P = [], U = [], I = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const p = fn(i / nu, j / nv); P.push(p[0], p[1], p[2]); U.push(p[3] ?? i / nu, p[4] ?? j / nv); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i * (nv + 1) + j, b = a + 1, c = a + nv + 1, d = c + 1;
    if (flip) I.push(a, b, c, b, d, c); else I.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I); g.computeVertexNormals();
  return g;
}

/** Building tools that all add to one parent group. */
export function kit(root) {
  const up = new THREE.Vector3(0, 1, 0);
  const add = (g, m, parent = root) => { const q = new THREE.Mesh(g, m); q.receiveShadow = true; parent.add(q); return q; };
  const box = (w, h, d, m, x, y, z, parent = root) => { const q = add(new THREE.BoxGeometry(w, h, d), m, parent); q.position.set(x, y, z); return q; };
  const cyl = (r1, r2, h, m, x, y, z, seg = 14, parent = root) => { const q = add(new THREE.CylinderGeometry(r1, r2, h, seg), m, parent); q.position.set(x, y, z); return q; };
  const ball = (r, m, x, y, z, parent = root) => { const q = add(new THREE.SphereGeometry(r, 14, 10), m, parent); q.position.set(x, y, z); return q; };
  const rod = (a, b, r, m, parent = root, seg = 6, r2 = r) => {
    const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), L = d.length();
    const q = add(new THREE.CylinderGeometry(r2, r, L, seg), m, parent); q.position.copy(A).addScaledVector(d, 0.5); q.quaternion.setFromUnitVectors(up, d.divideScalar(L)); return q;
  };
  const tube = (pts, r, m, seg = 40, parent = root, rs = 7) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, rs, false), m, parent);
  const ring = (r, t, m, x, y, z, rx = 0, ry = 0, rz = 0, parent = root, arc = Math.PI * 2) => { const q = add(new THREE.TorusGeometry(r, t, 7, 26, arc), m, parent); q.position.set(x, y, z); q.rotation.set(rx, ry, rz); return q; };
  return { add, box, cyl, ball, rod, tube, ring };
}

const sets = {};
/** Woods, metals and paints of the small boats: red mahogany on the sloop, honey-coloured teak and brass on the ketch. */
export function sloopMats() {
  const teak = isKetch(), key = teak ? 'ketch' : 'sloop'; if (sets[key]) return sets[key];
  const V = makeVeneer(1024);
  const std = (o) => new THREE.MeshStandardMaterial(o), phy = (o) => new THREE.MeshPhysicalMaterial(o);
  const wood = (color, roughness, clearcoat = 0.8) => phy({ map: V.map, normalMap: V.normal, normalScale: new THREE.Vector2(0.22, 0.22), color, roughness, clearcoat, clearcoatRoughness: 0.18 });
  const shared = sets[key] = {
    mahogany: wood(teak ? 0xc98a4e : 0x9a5a34, 0.42), mahoganyDark: wood(teak ? 0x96602f : 0x6e4027, 0.44), spruce: wood(0xe2ac63, 0.42), oak: wood(0xd9b07c, 0.55, 0.15),
    deck: std({ map: makePlankTexture(['#c9a06c', '#d0a876', '#c29763', '#cca470'], '#241f1b', 18, 7), roughness: 0.74 }),
    bronze: std({ color: 0xb98a45, roughness: 0.32, metalness: 0.9 }), bronzeIn: std({ color: 0xb98a45, roughness: 0.32, metalness: 0.9, side: THREE.DoubleSide }),
    steel: std({ color: 0xc9d1d8, roughness: 0.26, metalness: 0.9 }), wire: std({ color: 0x9aa4ad, roughness: 0.4, metalness: 0.8 }), iron: std({ color: 0x2a3036, roughness: 0.6, metalness: 0.6 }),
    rope: std({ color: 0xe9dfc8, roughness: 0.95 }), ropeBlue: std({ color: 0x35557d, roughness: 0.95 }),
    canvas: std({ color: 0xefe6d2, roughness: 0.86 }), buoy: std({ color: 0xf2efe6, roughness: 0.7 }),
    gold: std({ color: 0xe0b04a, roughness: 0.3, metalness: 0.75 }), lead: std({ color: teak ? 0x24406b : 0x8e3b2c, roughness: 0.7 }), rubber: std({ color: 0x1b1d20, roughness: 0.9 }),
    glass: phy({ color: 0xcfe6f0, transparent: true, opacity: 0.34, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false }),
    red: phy({ color: 0xc4231c, roughness: 0.2, clearcoat: 1 }), green: phy({ color: 0x178a4c, roughness: 0.2, clearcoat: 1 }),
  };
  for (const m of Object.values(shared)) m.userData.keep = true; // kept when the boat is rebuilt
  return shared;
}

export const HY0 = -0.6, HY1 = 2.6; // height range painted on the hull texture
export function hullTexture({ side = '#f3f1eb', bottom = '#8f3a2a', boot = '#16402f', gold = '#c9a24a' } = {}) {
  const [c, g] = cv(1024, 1024), Y = (y) => 1024 * (1 - (y - HY0) / (HY1 - HY0));
  g.fillStyle = side; g.fillRect(0, 0, 1024, 1024);
  g.fillStyle = bottom; g.fillRect(0, Y(0.95), 1024, 1024);                 // antifouling
  g.fillStyle = boot; g.fillRect(0, Y(1.09), 1024, Y(0.95) - Y(1.09));    // boot-top
  g.fillStyle = gold; g.fillRect(0, Y(1.105), 1024, 5);
  for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(120,120,110,.06)'; g.fillRect(0, Y(1.24 + i * 0.15), 1024, 2); } // faint plank seams
  for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${Math.random() > 0.5 ? '60,20,12' : '190,110,86'},.10)`; g.fillRect(Math.random() * 1024, Y(0.94) + Math.random() * 500, 4 + Math.random() * 20, 1.5); }
  return texOf(c, true);
}
function sailTexture(kind) {
  const [c, g] = cv(1024, 2048);
  g.fillStyle = '#f2ecdc'; g.fillRect(0, 0, 1024, 2048);
  for (let i = 0; i < 26; i++) { // cloths: narrow panels with a double row of stitching
    const y = i * 2048 / 26; g.fillStyle = i % 2 ? 'rgba(150,130,90,.05)' : 'rgba(255,255,255,.12)'; g.fillRect(0, y, 1024, 2048 / 26);
    g.strokeStyle = 'rgba(120,104,72,.42)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke();
    g.setLineDash([9, 7]); g.lineWidth = 1.4; g.strokeStyle = 'rgba(120,104,72,.5)'; for (const d of [9, 15]) { g.beginPath(); g.moveTo(0, y + d); g.lineTo(1024, y + d); g.stroke(); } g.setLineDash([]);
  }
  for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(110,96,70,${0.02 + Math.random() * 0.04})`; g.lineWidth = 6 + Math.random() * 26; g.beginPath(); const x = Math.random() * 1024, y = Math.random() * 2048; g.moveTo(x, y); g.quadraticCurveTo(x + 120, y + 60, x + 60 + Math.random() * 240, y + 200); g.stroke(); }
  g.strokeStyle = 'rgba(116,98,64,.7)'; g.lineWidth = 16; g.strokeRect(4, 4, 1016, 2040);       // tabling round the edges
  if (kind === 'main') {
    g.fillStyle = 'rgba(150,128,86,.38)'; for (const y of [330, 760, 1190, 1620]) g.fillRect(660, y, 364, 20);  // batten pockets
    for (const y of [1690, 1810]) { g.fillStyle = 'rgba(160,140,100,.22)'; g.fillRect(0, y, 1024, 26); for (let i = 1; i < 12; i++) { g.fillStyle = '#6d5a38'; g.beginPath(); g.arc(i * 85, y + 13, 6, 0, 7); g.fill(); } } // reef points
    g.fillStyle = '#17324f'; g.textAlign = 'center'; g.font = 'bold 260px Georgia, serif'; g.save(); g.translate(430, 880); g.scale(1, 0.62); g.fillText('10', 0, 0); g.font = 'bold 200px Georgia, serif'; g.fillText('31', 0, 250); g.restore();
  }
  return texOf(c);
}
/** Cloth that breathes: a slow ripple, strongest away from the ropes that hold its edges. */
export function sailMaterial(kind, clock) {
  const m = new THREE.MeshStandardMaterial({ map: sailTexture(kind), roughness: 0.92, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = clock; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { float w = sin(uv.x * 3.1416) * 0.7 + uv.x * 0.45; w *= smoothstep(0.0, 0.12, uv.y) * (1.0 - smoothstep(0.86, 1.0, uv.y));
        transformed.x += w * (sin(uT * 1.7 + position.z * 1.25 + position.y * 0.55) * 0.05 + sin(uT * 3.9 - position.z * 2.3 + position.y * 1.1) * 0.014); }`);
  };
  // the numbers must read the right way round from either side: sample them mirrored on the back of the cloth
  if (kind === 'main') { const base = m.onBeforeCompile; m.onBeforeCompile = (s) => { base(s); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `vec2 sUv = vMapUv; if (!gl_FrontFacing && sUv.y > 0.40 && sUv.y < 0.70 && sUv.x > 0.2 && sUv.x < 0.64) sUv.x = 0.84 - sUv.x;
      diffuseColor *= texture2D(map, sUv);`); }; }
  m.customProgramCacheKey = () => 'sloop-sail-r31' + kind; m.userData.unique = true;
  return m;
}
/** Bronze deck gear both small boats carry. */
export function deckGear(root) {
  const X = sloopMats(), { add, box, cyl, ring } = kit(root);
  const cowl = (x, y, z, s = 1) => { // bronze cowl vent on a wooden box, mouth facing forward
    box(0.22 * s, 0.11 * s, 0.3 * s, X.mahogany, x, y + 0.05 * s, z); cyl(0.052 * s, 0.058 * s, 0.15 * s, X.bronze, x, y + 0.17 * s, z - 0.03 * s, 18);
    const g = new THREE.Group(); g.position.set(x, y + 0.29 * s, z - 0.03 * s); root.add(g);
    add(new THREE.SphereGeometry(0.105 * s, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), X.bronzeIn, g).rotation.x = Math.PI / 2; ring(0.103 * s, 0.009 * s, X.bronze, 0, 0, -0.018 * s, 0, 0, 0, g);
  };
  const cleat = (x, y, z, L = 0.22, yaw = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw; root.add(g); for (const d of [-0.22, 0.22]) cyl(0.013, 0.02, 0.05, X.bronze, 0, 0.025, d * L, 10, g); const b = add(new THREE.CapsuleGeometry(0.014, L, 6, 10), X.bronze, g); b.rotation.x = Math.PI / 2; b.position.y = 0.055; };
  const winch = (x, y, z, r = 0.09, h = 0.17) => { cyl(r * 1.12, r * 1.25, 0.03, X.bronze, x, y + 0.015, z, 24); cyl(r * 0.8, r, h * 0.7, X.bronze, x, y + 0.03 + h * 0.35, z, 24); cyl(r * 1.05, r * 0.82, h * 0.25, X.bronze, x, y + 0.03 + h * 0.8, z, 24); cyl(r * 0.45, r * 0.5, 0.02, X.steel, x, y + 0.045 + h * 0.92, z, 12); for (let i = 0; i < 3; i++) ring(r * 0.93, 0.011, X.rope, x, y + 0.05 + i * 0.021, z, Math.PI / 2); };
  return { cowl, cleat, winch };
}
export const MAST_Z = -2.05, BOOM_Y = 3.78, ROOF_EDGE = SL.roof.top - 0.055;
/** Height of the crowned cabin top. */
export const roofY = (x, z) => ROOF_EDGE + 0.055 * (1 - Math.pow(x / (SL.roofHalf(z) + 0.03), 2));

/** Hull planking, long trims, keel fins and laid decks: all follow the curves in dims.js. */
export function hullKit(root) {
  const X = sloopMats(), { add } = kit(root), dy = SL.deckY;
  const zOf = (u) => mix(SL.bow, SL.stern, u < 0.12 ? u * 0.5 : 0.06 + (u - 0.12) * (0.94 / 0.88)); // more slices at the bow
  const skin = (mat) => { for (const s of [-1, 1]) add(sheet(110, 26, (u, v) => {
    const z = zOf(u), a = v * Math.PI / 2, b = SL.beam(z), y0 = SL.bottom(z), y = y0 + (dy(z) - y0) * (1 - Math.cos(a));
    return [s * b * Math.pow(Math.sin(a), 0.9), y, z, z / 4, (y - HY0) / (HY1 - HY0)];
  }, s > 0), mat); };
  const line = (drop, h, out, m) => { // long thin trim that follows the sheer
    for (const s of [-1, 1]) add(sheet(90, 1, (u, v) => { const z = mix(SL.bow + 0.12, SL.stern - 0.02, u), y = dy(z) - drop - v * h; return [s * (SL.half(z, y) + out), y, z, z / 1.4, v]; }, s < 0), m);
  };
  const foil = (y0, y1, lead, trail, thick, n = 14) => add(sheet(n, 28, (u, v) => {
    const y = mix(y0, y1, u), a = v * Math.PI * 2, c = (1 - Math.cos(a)) / 2;
    return [Math.sin(a) * thick(y) * (0.5 + 0.5 * Math.sqrt(Math.max(0, 1 - c))), y, mix(lead(y), trail(y), c), c * 2, y];
  }), X.lead);
  const deckStrip = (z0, z1, inner, n = 24) => { for (const s of [-1, 1]) add(sheet(n, 3, (u, v) => { const z = mix(z0, z1, u), b = SL.beam(z) - 0.14, x = Math.max(0, mix(Math.min(inner(z), b), b, v)); return [s * x, dy(z), z, (b - x) / 1.15, z / 2.2]; }, s < 0), X.deck); };
  const margins = (runs) => { for (const s of [-1, 1]) add(sheet(110, 1, (u, v) => { const z = mix(SL.bow + 0.03, SL.stern, u), b = SL.beam(z); return [s * mix(Math.max(0, b - 0.15), b, v), dy(z) + 0.003, z, z / 1.4, v * 0.12]; }, s < 0), X.mahogany); // covering board
  for (const [a, b] of runs) add(sheet(20, 1, (u, v) => { const z = mix(a, b, u); return [mix(-0.065, 0.065, v), dy(z) + 0.005, z, z / 1.4, v * 0.12]; }, false), X.mahogany); };  // king plank
  const rim = (h, w, lift, inset, m, z0 = SL.bow + 0.06, z1 = SL.stern) => { // square-edged rail that follows the deck edge
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) add(sheet(90, 1, (u, v) => {
      const z = mix(z0, z1, u), b = Math.max(0.012, SL.beam(z) - inset), a = Math.max(0.0, b - w), y = dy(z) + lift;
      const C = [[b, y], [b, y + h], [a, y + h], [a, y], [b, y]], p = C[k], q = C[k + 1];
      return [s * mix(p[0], q[0], v), mix(p[1], q[1], v), z, z / 1.4, v * w];
    }, s > 0), m);
  };
  return { skin, line, rim, foil, deckStrip, margins };
}
/** The low cabin top with its portlights, sliding-hatch runners and skylight. cuts: where the side boards join. */
export function cabinTop(root, cuts, grab0, skin) {
  const X = sloopMats(), { add, box, cyl, rod, tube, ring } = kit(root), dy = SL.deckY, W = SL.well, R = SL.roof, top = ROOF_EDGE, sk = SL.sky, ports = SL.ports;
  for (const s of [-1, 1]) for (let i = 0; i < cuts.length - 1; i++) {
    const a = cuts[i], b = cuts[i + 1], L = b - a, xa = SL.roofHalf(a), xb = SL.roofHalf(b), sh = new THREE.Shape();
    sh.moveTo(0, dy(a) - 0.03); for (let k = 1; k <= 8; k++) sh.lineTo(L * k / 8, dy(mix(a, b, k / 8)) - 0.03); sh.lineTo(L, top); sh.lineTo(0, top); sh.closePath();
    for (const [pz, pr, hh = 0.105] of ports) if (pz > a && pz < b) { const h = new THREE.Path(); h.absellipse(pz - a, SL.portY, pr, hh, 0, Math.PI * 2, true); sh.holes.push(h); }
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.045, bevelEnabled: false, curveSegments: 20 }), p = g.attributes.position, uv = g.attributes.uv;
    for (let k = 0; k < p.count; k++) { const lz = p.getX(k); uv.setXY(k, lz / 1.4, p.getY(k) / 1.4); p.setXYZ(k, s * (mix(xa, xb, lz / L) - 0.045 + p.getZ(k)), p.getY(k), a + lz); }
    if (s > 0) for (let k = 0; k < p.count; k += 3) for (const at of [p, uv]) for (let e = 0; e < at.itemSize; e++) { const n = at.itemSize, q = at.array[k * n + e]; at.array[k * n + e] = at.array[(k + 1) * n + e]; at.array[(k + 1) * n + e] = q; }
    g.computeVertexNormals(); add(g, X.mahogany);
  }
  for (const s of [-1, 1]) for (const [pz, pr, hh = 0.105] of ports) {
    const x = s * SL.roofHalf(pz), yaw = Math.PI / 2 + Math.atan2(SL.roofHalf(pz + 0.1) - SL.roofHalf(pz - 0.1), 0.2) * s;
    for (const off of [0.004, -0.05]) { const q = ring(1, 0.12, X.bronze, x + s * off, SL.portY, pz, 0, yaw); q.scale.set(pr + 0.006, hh + 0.006, 0.13); }
    const gl = add(new THREE.CircleGeometry(1, 30), X.glass); gl.scale.set(pr, hh, 1); gl.rotation.y = yaw; gl.position.set(x - s * 0.02, SL.portY, pz);
  }
  { // front of the cabin top and the boards round the companionway
    const hx = SL.roofHalf(R.z0), H = SL.hatch.hx; box(hx * 2, top - dy(R.z0) + 0.03, 0.045, X.mahogany, 0, (top + dy(R.z0) - 0.03) / 2, R.z0);
    for (const s of [-1, 1]) { const w = SL.roofHalf(R.z1) - H; box(w, top - W.floorY + 0.06, 0.05, X.mahogany, s * (H + w / 2), (top + W.floorY - 0.06) / 2, R.z1 - 0.02); box(0.05, top - W.floorY + 0.04, 0.085, X.mahoganyDark, s * (H + 0.02), (top + W.floorY - 0.02) / 2, R.z1 - 0.01); }
  }
  // Canvas-covered roof with a soft crown, open over the companionway and under the skylight
  const roofPart = (z0, z1, inner) => { for (const s of [-1, 1]) add(sheet(14, 6, (u, v) => { const z = mix(z0, z1, u), x = mix(inner, SL.roofHalf(z) + 0.025, v); return [s * x, roofY(x, z), z, x, z]; }, s < 0), skin); };
  roofPart(R.z0 - 0.03, sk.z0, 0); roofPart(sk.z0, sk.z1, sk.hx); roofPart(sk.z1, SL.hatch.z0, 0); roofPart(SL.hatch.z0, R.z1 + 0.03, SL.hatch.hx);
  for (const s of [-1, 1]) {
    tube(Array.from({ length: 16 }, (_, i) => { const z = mix(R.z0 - 0.03, R.z1 + 0.03, i / 15); return [s * (SL.roofHalf(z) + 0.018), top - 0.012, z]; }), 0.024, X.mahogany, 60);
    rod([s * SL.hatch.hx, top - 0.012, R.z1 + 0.028], [s * (SL.roofHalf(R.z1) + 0.02), top - 0.012, R.z1 + 0.028], 0.024, X.mahogany, root, 8);
    rod([s * 0.7, top + 0.115, grab0], [s * 0.7, top + 0.115, R.z1 - 0.6], 0.016, X.mahogany, root, 10); for (let i = 0; i < 6; i++) box(0.03, 0.1, 0.07, X.mahogany, s * 0.7, top + 0.06, mix(grab0, R.z1 - 0.6, i / 5)); // grab rail
    box(0.035, 0.06, 2.1, X.mahoganyDark, s * (SL.hatch.hx + 0.03), R.top - 0.005, R.z1 - 1.03); // runners for the sliding hatch
  }
  rod([-SL.roofHalf(R.z0) - 0.02, top - 0.012, R.z0 - 0.028], [SL.roofHalf(R.z0) + 0.02, top - 0.012, R.z0 - 0.028], 0.024, X.mahogany, root, 8);
  { // butterfly skylight with bronze guard bars
    const h = 0.12, y0 = top + 0.035, L = sk.z1 - sk.z0, zc = (sk.z0 + sk.z1) / 2, tilt = 0.36, w = sk.hx / Math.cos(tilt) + 0.05;
    for (const s of [-1, 1]) {
      box(0.035, h, L + 0.07, X.mahogany, s * (sk.hx + 0.017), y0 + h / 2, zc); box(sk.hx * 2, h, 0.035, X.mahogany, 0, y0 + h / 2, zc + s * (L / 2 + 0.017));
      const lid = new THREE.Group(); lid.position.set(0, y0 + h + 0.105, zc); lid.rotation.z = -s * tilt; root.add(lid);
      for (const z of [-L / 2 - 0.01, L / 2 + 0.01]) box(w, 0.03, 0.06, X.mahogany, s * w / 2, 0, z, lid);
      for (const x of [w - 0.025, 0.03]) box(0.05, 0.028, L - 0.03, X.mahogany, s * x, 0, 0, lid);
      box(w - 0.08, 0.026, 0.035, X.mahogany, s * w / 2, 0, 0, lid); box(w - 0.08, 0.008, L - 0.05, X.glass, s * w / 2, 0.002, 0, lid);
      for (let i = 0; i < 9; i++) cyl(0.005, 0.005, w - 0.06, X.bronze, s * w / 2, 0.028, -L / 2 + 0.07 + i * (L - 0.14) / 8, 6, lid).rotation.z = Math.PI / 2;
      const sh = new THREE.Shape(); sh.moveTo(-sk.hx - 0.03, 0); sh.lineTo(sk.hx + 0.03, 0); sh.lineTo(0, 0.1); sh.closePath(); add(new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: false }), X.mahogany).position.set(0, y0 + h - 0.01, zc + s * (L / 2 + 0.017) - 0.015);
    }
  }
}
/** Cockpit well: grating, benches, coamings, steps to the side decks. wz: where the sheet winches stand. */
export function cockpitWell(root, wz) {
  const X = sloopMats(), { add, box, rod, tube, ring } = kit(root), { cleat, winch } = deckGear(root), dy = SL.deckY, W = SL.well, R = SL.roof, top = ROOF_EDGE;
  const fy = W.floorY, cz = (W.z0 + W.z1) / 2, cl = W.z1 - W.z0, bz = (W.z1 + W.rampZ) / 2, bl = W.z1 - W.rampZ;
  box(W.hx * 2 + 0.02, 0.04, cl, X.oak, 0, fy - 0.05, cz); // sole with a teak grating on it
  for (let i = 0; i < 11; i++) box(0.026, 0.024, cl - 0.06, X.mahogany, -0.36 + i * 0.072, fy - 0.012, cz); for (let i = 0; i < Math.floor(cl / 0.0855); i++) box(0.76, 0.014, 0.022, X.mahogany, 0, fy - 0.0125, W.z0 + 0.06 + i * 0.0855);
  const seatY = fy + 0.42, coTop = SL.coTop;
  for (const s of [-1, 1]) {
    box(0.03, seatY - fy + 0.05, bl, X.mahogany, s * (W.hx + 0.015), (seatY + fy) / 2 - 0.045, bz); // bench front, slats and back
    for (let i = 0; i < 7; i++) box(0.048, 0.024, bl, X.oak, s * (W.hx + 0.04 + i * 0.053), seatY - 0.012, bz);
    box(W.bench - W.hx, 0.03, bl, X.mahoganyDark, s * (W.hx + W.bench) / 2, seatY - 0.04, bz); box(W.bench - W.hx, seatY - fy, 0.03, X.mahogany, s * (W.hx + W.bench) / 2, (seatY + fy) / 2 - 0.02, W.rampZ + 0.012);
    add(sheet(20, 1, (u, v) => { const z = mix(W.rampZ, W.z1, u); return [s * mix(W.bench - 0.01, W.coam - 0.03, v), mix(seatY - 0.04, coTop(z), v), z, z / 1.4, v * 0.4]; }, s < 0), X.mahogany); // coaming, leaning outward
    add(sheet(20, 1, (u, v) => { const z = mix(W.rampZ, W.z1, u); return [s * mix(W.coam, W.coam - 0.005, v), mix(dy(z) - 0.02, coTop(z), v), z, z / 1.4, v * 0.4]; }, s > 0), X.mahogany);
    tube(Array.from({ length: 9 }, (_, i) => { const z = mix(W.rampZ - 0.03, W.z1 + 0.03, i / 8); return [s * (W.coam - 0.017), coTop(z), z]; }), 0.026, X.mahogany, 30);
    box(W.coam - W.bench + 0.02, coTop(W.rampZ) - seatY + 0.04, 0.035, X.mahogany, s * (W.coam + W.bench) / 2, (coTop(W.rampZ) + seatY - 0.04) / 2, W.rampZ);
    { const a = W.hx + (W.coam + 0.1 - W.hx) / 2, h = dy(W.rampZ) - seatY + 0.02; box(W.bench - a + 0.02, h, 0.03, X.mahogany, s * (a + W.bench) / 2, seatY - 0.03 + h / 2, W.rampZ + 0.004); }
    const y1 = fy + 0.29, w0 = W.hx, wd = W.coam + 0.1 - w0, zc = (W.z0 + W.rampZ) / 2 + 0.01, L = W.rampZ - W.z0 - 0.03; // two steps up to the side deck
    box(wd / 2, 0.035, L, X.oak, s * (w0 + wd * 0.25), y1 - 0.018, zc); box(wd / 2, 0.035, L, X.oak, s * (w0 + wd * 0.75), dy(zc) - 0.012, zc);
    box(0.02, y1 - fy + 0.02, L, X.mahogany, s * (w0 + 0.012), (y1 + fy) / 2 - 0.03, zc); box(0.02, dy(zc) - y1, L, X.mahogany, s * (w0 + wd / 2 + 0.01), (y1 + dy(zc)) / 2 - 0.02, zc);
    box(0.25, 0.09, 0.28, X.mahogany, s * (W.coam + 0.14), dy(wz) + 0.035, wz); winch(s * (W.coam + 0.14), dy(wz) + 0.08, wz, 0.095, 0.19); cleat(s * (W.coam + 0.12), dy(wz + 0.5), wz + 0.5, 0.17); winch(s * 0.62, R.top - 0.03, R.z1 - 0.34, 0.062, 0.12);
    for (let i = 0; i < 5; i++) ring(0.1 - i * 0.004, 0.011, s > 0 ? X.rope : X.ropeBlue, s * 0.64, seatY + 0.012 + i * 0.013, W.rampZ + 0.22, Math.PI / 2 + 0.05 * i); // coiled sheets
  }
  add(sheet(1, 1, (u, v) => [mix(-W.coam, W.coam, u), mix(fy - 0.07, coTop(W.z1), v), W.z1, u * 1.2, v * 0.6], true), X.mahogany);
  add(sheet(1, 1, (u, v) => [mix(-W.coam, W.coam, u), mix(dy(W.z1) - 0.02, coTop(W.z1), v), W.z1 + 0.035, u * 1.2, v * 0.3], false), X.mahogany);
  rod([-W.coam, coTop(W.z1), W.z1 + 0.018], [W.coam, coTop(W.z1), W.z1 + 0.018], 0.027, X.mahogany, root, 10);
  box(W.hx * 2, 0.045, 0.4, X.oak, 0, seatY + 0.02, W.z1 - 0.21); box(W.hx * 2, seatY - fy, 0.03, X.mahogany, 0, (seatY + fy) / 2 - 0.02, W.z1 - 0.4); // helmsman's seat
}

export function buildSloop(tank, root) {
  const X = sloopMats(), { add, box, cyl, ball, rod, tube, ring } = kit(root), { cowl, cleat, winch } = deckGear(root);
  const dy = SL.deckY, W = SL.well, R = SL.roof, top = ROOF_EDGE, sk = SL.sky;
  const std = (o) => new THREE.MeshStandardMaterial(o);

  // ------------------------------------------------------------------ hull
  const topMat = new THREE.MeshPhysicalMaterial({ map: hullTexture(), roughness: 0.24, clearcoat: 0.85, clearcoatRoughness: 0.09 });
  topMat.userData.unique = true;
  const { skin, line, rim, foil, deckStrip, margins } = hullKit(root); skin(topMat);
  { // transom: a small varnished board with the name
    const z = SL.stern, pts = [];
    for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI / 2; pts.push([SL.beam(z) * Math.pow(Math.sin(a), 0.9), SL.bottom(z) + (dy(z) - SL.bottom(z)) * (1 - Math.cos(a))]); }
    const sh = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y))); for (const [x, y] of pts.slice(1).reverse()) sh.lineTo(-x, y);
    add(new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: false }), X.mahogany).position.z = z - 0.012;
    const [c, x] = cv(512, 128); x.textAlign = 'center'; x.fillStyle = '#e8bd5a'; x.strokeStyle = '#3a1a08'; x.lineWidth = 3; x.font = 'bold 62px Georgia, serif'; x.strokeText('IRONHEARTH', 256, 62); x.fillText('IRONHEARTH', 256, 62); x.font = '34px Georgia, serif'; x.fillText('LONDON', 256, 108);
    add(new THREE.PlaneGeometry(0.72, 0.18), std({ map: texOf(c), transparent: true, roughness: 0.4, metalness: 0.2 })).position.set(0, 1.86, z + 0.026);
  }
  line(0.17, 0.028, 0.006, X.gold); line(0.215, 0.007, 0.006, X.gold);
  rim(0.075, 0.045, -0.005, 0.012, X.mahogany);                         // toe rail
  rim(0.05, 0.035, -0.065, -0.026, X.mahogany, SL.bow + 0.25);          // rubbing strake

  // Long keel with a lead shoe, and the rudder hung on its raked trailing edge
  const lead = (y) => mix(-1.9, -4.1, Math.pow(Math.max(0, (y + 1.55) / 1.75), 1.5)), post = (y) => mix(3.2, 5.35, (y + 1.5) / 2.2), ss = THREE.MathUtils.smoothstep;
  foil(-1.02, 0.05, lead, (y) => post(y) - 0.07 - 0.42 * ss(y, -0.86, -0.7) * (1 - ss(y, -0.16, 0)), (y) => 0.13 + 0.05 * (y + 1), 22);
  foil(-1.55, -1.02, lead, (y) => post(y) - 0.07, (y) => 0.13 + 0.09 * Math.sin(Math.PI * Math.min(1, Math.max(0, (y + 1.55) / 0.62))), 10);
  box(0.24, 0.02, 4.9, X.lead, 0, -1.545, 0.65);
  foil(-1.48, 0.72, post, (y) => post(y) + 0.52 + 0.2 * Math.sin(Math.PI * Math.min(1, (y + 1.48) / 2.2)), () => 0.05);
  box(0.09, 0.02, 0.5, X.lead, 0, -1.475, 3.5);
  rod([0, -0.43, 3.6], [0, -0.43, 3.98], 0.03, X.bronze);
  tank.sloopProp = { x: 0, y: -0.43, z: 3.98, r: 0.27 };

  // ------------------------------------------------------------------ deck: planks swung to the shape of the hull
  deckStrip(-8.5, R.z0, () => 0.06, 50); deckStrip(R.z0, R.z1, (z) => SL.roofHalf(z) - 0.03); deckStrip(W.z0, W.z1, () => W.coam - 0.01); deckStrip(W.z1, 8.88, () => 0.06);
  margins([[-8.9, R.z0], [W.z1, SL.stern]]);

  // ------------------------------------------------------------------ low mahogany cabin top with bronze portlights
  cabinTop(root, [R.z0, -2.9, -2.3, -1.65, R.z1], -1.5, X.canvas);
  cowl(-0.46, top + 0.02, -2.75); cowl(0.46, top + 0.02, -2.75); cowl(-0.34, dy(6.05), 6.05, 1.05); cowl(0.34, dy(6.05), 6.05, 1.05);

  // ------------------------------------------------------------------ foredeck
  {
    const z = -4.55, y = dy(z); box(0.62, 0.1, 0.62, X.mahogany, 0, y + 0.05, z); box(0.68, 0.035, 0.68, X.mahogany, 0, y + 0.115, z); // forehatch
    const g = add(new THREE.CircleGeometry(0.17, 28), X.glass); g.rotation.x = -Math.PI / 2; g.position.set(0, y + 0.138, z); ring(0.175, 0.016, X.bronze, 0, y + 0.134, z, Math.PI / 2);
    for (const x of [-0.2, 0.2]) box(0.05, 0.012, 0.16, X.bronze, x, y + 0.138, z + 0.25);
    const wz = -6.35, wy = dy(wz); box(0.3, 0.05, 0.34, X.mahoganyDark, 0, wy + 0.025, wz); cyl(0.075, 0.095, 0.17, X.bronze, 0, wy + 0.13, wz, 20); cyl(0.062, 0.062, 0.42, X.bronze, 0, wy + 0.17, wz, 18).rotation.z = Math.PI / 2; // windlass
    for (const s of [-1, 1]) cyl(0.085, 0.085, 0.02, X.bronze, s * 0.21, wy + 0.17, wz, 20).rotation.z = Math.PI / 2;
    for (let i = 0; i < 32; i++) { const lz = wz - 0.12 - i * 0.072, q = add(new THREE.TorusGeometry(0.024, 0.008, 5, 9), X.iron); q.scale.y = 1.5; q.rotation.set(Math.PI / 2, i % 2 ? Math.PI / 2 : 0, 0); q.position.set(0, dy(lz) + 0.024, lz); } // chain
    const az = -7.0, ay = dy(az) + 0.05; rod([0.24, ay, az - 0.62], [0.24, ay, az + 0.42], 0.022, X.iron); rod([0.05, ay, az + 0.3], [0.43, ay, az + 0.3], 0.018, X.iron); // anchor in its chocks
    tube([[0.05, ay + 0.02, az - 0.36], [0.13, ay, az - 0.56], [0.24, ay, az - 0.64], [0.35, ay, az - 0.56], [0.43, ay + 0.02, az - 0.36]], 0.024, X.iron, 16); for (const s of [-1, 1]) { const q = add(new THREE.ConeGeometry(0.05, 0.12, 3), X.iron); q.scale.z = 0.35; q.position.set(0.24 + s * 0.19, ay + 0.02, az - 0.34); } ring(0.04, 0.01, X.iron, 0.24, ay, az + 0.46, Math.PI / 2);
    box(0.07, 0.03, 0.5, X.bronze, 0, dy(-8.75) + 0.02, -8.78); cyl(0.035, 0.035, 0.07, X.bronze, 0, dy(-9) + 0.045, -8.98, 14).rotation.z = Math.PI / 2; // stemhead
  }
  for (const s of [-1, 1]) { cleat(s * 0.36, dy(-7.35), -7.35, 0.22, s * -0.3); cleat(s * (SL.beam(-1.1) - 0.13), dy(-1.1), -1.1, 0.2); cleat(s * (SL.beam(6.7) - 0.17), dy(6.7), 6.7, 0.24); cleat(s * (SL.beam(8.3) - 0.15), dy(8.3), 8.3, 0.22); }

  // ------------------------------------------------------------------ cockpit
  cockpitWell(root, 4.0);

  // ------------------------------------------------------------------ after deck: mainsheet horse, lazarette, stern gear
  {
    const z = 6.55, y = dy(z); rod([-0.62, y + 0.09, z], [0.62, y + 0.09, z], 0.017, X.bronze, root, 10); for (const s of [-1, 1]) rod([s * 0.62, y, z], [s * 0.62, y + 0.1, z], 0.02, X.bronze, root, 10);
    box(0.7, 0.06, 0.55, X.mahogany, 0, dy(7.25) + 0.03, 7.25); box(0.76, 0.03, 0.61, X.mahoganyDark, 0, dy(7.25) + 0.075, 7.25); box(0.1, 0.012, 0.03, X.bronze, 0, dy(7.25) + 0.095, 7.5);
    for (let i = 0; i < 7; i++) ring(0.15 - i * 0.019, 0.011, X.rope, -0.42, dy(8.05) + 0.014, 8.05, Math.PI / 2);
    const ly = dy(8.1) + 0.4; ring(0.2, 0.055, X.buoy, 0.69, ly, 7.98, 0, Math.PI / 2, -Math.PI * 0.25, root, Math.PI * 1.5); for (const a of [0.35, 1.55, 2.75, 3.95]) { const b = add(new THREE.TorusGeometry(0.2, 0.0565, 10, 5, 0.28), X.red); b.rotation.set(0, Math.PI / 2, a - Math.PI * 0.25); b.position.set(0.69, ly, 7.98); } // lifebuoy
    for (const s of [-1, 1]) tube([[s * 0.17, dy(8.7) + 0.02, 8.68], [s * 0.17, dy(8.8) + 0.12, 8.86], [s * 0.17, 1.9, 9.0], [s * 0.17, 1.2, 9.02], [s * 0.17, 0.62, 9.02]], 0.014, X.steel, 26); for (let i = 0; i < 4; i++) box(0.34, 0.025, 0.07, X.oak, 0, 1.6 - i * 0.29, 9.02); // boarding ladder
  }

  // ------------------------------------------------------------------ guard rails
  const posts = [-7.2, -5.7, -4.2, -2.75, -0.55, 0.95, 2.45, 3.9, 5.4, 6.9], H = 0.64;
  for (const s of [-1, 1]) {
    const at = (z, h) => [s * (SL.beam(z) - 0.055), dy(z) + h, z];
    for (const z of posts) { rod(at(z, 0), at(z, H), 0.0125, X.steel, root, 10, 0.011); cyl(0.028, 0.034, 0.05, X.bronze, ...at(z, 0.025), 12); ball(0.016, X.steel, ...at(z, H)); }
    for (const h of [H - 0.01, H * 0.52]) tube([[s * 0.3, dy(-8.1) + h, -8.1], ...posts.map((z) => at(z, h)), at(8.0, h)], 0.0045, X.wire, 110, root, 5);
    rod([s * 0.28, dy(-8.1), -8.1], [s * 0.3, dy(-8.1) + H, -8.1], 0.0135, X.steel, root, 10); rod([s * 0.07, dy(-8.7), -8.68], [s * 0.18, dy(-8.7) + H, -8.68], 0.0135, X.steel, root, 10); rod(at(8, 0), at(8, H), 0.0135, X.steel, root, 10); rod([s * 0.24, dy(8.8), 8.8], [s * 0.24, dy(8.8) + H, 8.8], 0.0135, X.steel, root, 10);
    for (const h of [H, H * 0.52]) tube([at(8.0, h), [s * 0.56, dy(8.6) + h, 8.6], [s * 0.45, dy(8.7) + h, 8.76], [s * 0.24, dy(8.8) + h, 8.8]], 0.0135, X.steel, 22);
  }
  for (const h of [H, H * 0.52]) tube([[-0.3, dy(-8.1) + h, -8.1], [-0.2, dy(-8.6) + h + 0.02, -8.65], [0, dy(-9) + h + 0.03, -8.98], [0.2, dy(-8.6) + h + 0.02, -8.65], [0.3, dy(-8.1) + h, -8.1]], 0.0135, X.steel, 30); // pulpit

  // ------------------------------------------------------------------ rig: spruce mast, two pairs of spreaders, wire rigging
  const MT = 23.6, HB = 18.4, S1 = 9.2, S2 = 15.2, mz = MAST_Z, WR = 0.0065;
  { const m = add(new THREE.CylinderGeometry(0.055, 0.105, MT - 2.3, 20, 24), X.spruce); m.position.set(0, (MT + 2.3) / 2, mz); m.scale.z = 1.25; const uv = m.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * 15, uv.getX(i) * 0.5); }
  cyl(0.155, 0.17, 0.07, X.bronze, 0, R.top + 0.02, mz, 24); cyl(0.13, 0.17, 0.12, X.canvas, 0, R.top + 0.1, mz, 24); // mast collar and boot
  for (const y of [S1, S2, HB, 5.2]) cyl(0.108, 0.108, 0.1, X.bronze, 0, y, mz, 18).scale.z = 1.25;
  const tip = { [S1]: 0.98, [S2]: 0.72 };
  for (const y of [S1, S2]) for (const s of [-1, 1]) { rod([0, y, mz], [s * tip[y], y + 0.1, mz + 0.06], 0.036, X.spruce, root, 10, 0.022).scale.z = 0.6; ball(0.026, X.bronze, s * tip[y], y + 0.1, mz + 0.06); }
  for (const s of [-1, 1]) {
    const stay = (z, ...pts) => { // chainplate, bottlescrew, wire
      const a = [s * (SL.beam(z) - 0.075), dy(z) + 0.02, z], b = pts[0], d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), k = (n) => [a[0] + d.x * n, a[1] + d.y * n, a[2] + d.z * n];
      box(0.012, 0.16, 0.05, X.bronze, a[0] + s * 0.02, a[1] + 0.03, a[2]); rod(k(0.06), k(0.4), 0.014, X.bronze, root, 10); rod(k(0.14), k(0.32), 0.022, X.bronze, root, 6); rod(k(0.38), b, WR, X.wire);
      for (let i = 0; i < pts.length - 1; i++) rod(pts[i], pts[i + 1], WR, X.wire);
    };
    stay(mz + 0.06, [s * tip[S1], S1 + 0.1, mz + 0.06], [s * tip[S2], S2 + 0.1, mz + 0.06], [0, MT - 0.7, mz]);
    stay(mz - 0.24, [0, S1 - 0.1, mz]); stay(mz + 0.36, [0, S1 - 0.1, mz]); rod([s * tip[S1], S1 + 0.1, mz + 0.06], [0, S2 - 0.1, mz], WR, X.wire);
    rod([s * (SL.beam(6.0) - 0.16), dy(6) + 0.1, 6.0], [0, HB, mz + 0.05], WR, X.wire); cleat(s * (SL.beam(6) - 0.16), dy(6), 5.95, 0.16); // running backstays
    rod([s * 0.11, 3.2, mz + 0.04], [s * 0.06, MT - 0.8, mz + 0.05], 0.0055, X.rope); rod([s * 0.12, 3.2, mz - 0.03], [s * 0.06, HB, mz - 0.05], 0.0055, s > 0 ? X.ropeBlue : X.rope); // halyards
    cleat(s * 0.125, 3.05, mz, 0.15); for (let i = 0; i < 5; i++) ring(0.075, 0.009, s > 0 ? X.ropeBlue : X.rope, s * (0.14 + i * 0.009), 2.93, mz, 0, Math.PI / 2 + (i - 2) * 0.06).scale.y = 1.7;
    const lx = SL.beam(mz) - 0.12; box(0.02, 0.17, 0.3, X.mahogany, s * lx, dy(mz) + 1.0, mz + 0.05); cyl(0.04, 0.045, 0.11, s < 0 ? X.red : X.green, s * (lx + 0.055), dy(mz) + 1.0, mz); cyl(0.05, 0.05, 0.015, X.bronze, s * (lx + 0.055), dy(mz) + 1.063, mz); // side lights
    box(0.03, 0.025, 1.5, X.bronze, s * (SL.beam(0.4) - 0.2), dy(0.4) + 0.015, 0.4); box(0.06, 0.06, 0.1, X.mahoganyDark, s * (SL.beam(0.4) - 0.2), dy(0.4) + 0.055, 0.4); // jib tracks
  }
  const bow = [0, dy(-8.85) + 0.06, -8.8], hd = [0, HB, mz - 0.1];
  rod(bow, hd, 0.008, X.wire); rod([0, dy(8.75) + 0.05, 8.72], [0, MT - 0.1, mz + 0.08], 0.0075, X.wire); rod([0, dy(8.75) + 0.1, 8.7], [0, 2.7, 8.3], 0.016, X.bronze);
  cyl(0.075, 0.075, 0.05, X.bronze, 0, MT + 0.02, mz, 16); ball(0.05, X.gold, 0, MT + 0.09, mz); rod([0, MT, mz + 0.06], [0, MT + 0.55, mz + 0.1], 0.006, X.steel);
  { const [c, x] = cv(256, 96); x.fillStyle = '#b3202a'; x.beginPath(); x.moveTo(0, 0); x.lineTo(256, 48); x.lineTo(0, 96); x.fill(); x.fillStyle = '#f3e7c4'; x.beginPath(); x.moveTo(0, 30); x.lineTo(150, 48); x.lineTo(0, 66); x.fill(); const f = add(new THREE.PlaneGeometry(0.62, 0.26), std({ map: texOf(c), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 })); f.rotation.y = -Math.PI / 2; f.position.set(0, MT + 0.42, mz + 0.42); } // burgee

  // Boom, mainsail and jib. They swing a hand's breadth, nothing more.
  const clock = { value: 0 }, boom = new THREE.Group(), BL = 8.45, by = (d) => BOOM_Y + d * 0.022;
  boom.position.set(0, 0, mz + 0.12); boom.userData.noMerge = true; boom.rotation.y = -0.13; root.add(boom);
  {
    const q = rod([0, BOOM_Y, 0.02], [0, by(BL), BL], 0.062, X.spruce, boom, 16, 0.05); q.scale.x = 0.85; const uv = q.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * 6, uv.getX(i) * 0.4);
    ball(0.055, X.bronze, 0, by(BL), BL, boom); box(0.1, 0.12, 0.12, X.bronze, 0, BOOM_Y, 0.0, boom);
    rod([0, by(1.3) - 0.05, 1.3], [0, 2.75, 0.06], 0.0065, X.wire, boom); for (const d of [7.9, 8.15]) { box(0.045, 0.1, 0.07, X.mahoganyDark, 0, by(d) - 0.11, d, boom); rod([0, by(d) - 0.15, d], [(d - 8) * 0.2, dy(6.55) + 0.12, 6.55 - mz - 0.12 + (d - 8) * 0.2], 0.0075, X.rope, boom); } // kicker and mainsheet
    rod([0, by(8.3), 8.3], [0, MT - 0.4, 0.05], 0.004, X.wire, boom); // topping lift
    for (let i = 0; i < 34; i++) box(0.024, 0.045, 0.05, X.bronze, 0, BOOM_Y + 0.4 + i * 0.57, 0.035, boom); // sail slides
    mergeInto(boom);
    boom.add(new THREE.Mesh(sheet(20, 46, (u, v) => {
      const c = 8.15 * (1 - v) + 0.14 + 0.62 * Math.sin(Math.PI * Math.pow(v, 0.85)), tw = 0.02 + v * 0.2, belly = 0.34 * c / 8 * Math.sin(Math.PI * Math.pow(u, 0.72)) * Math.min(1, v * 7 + 0.05);
      return [-(c * u * Math.sin(tw) + belly), BOOM_Y + 0.11 + u * c * 0.022 * (1 - v) + v * 19.3, 0.05 + c * u * Math.cos(tw), u, v];
    }), sailMaterial('main', clock)));
  }
  const jib = new THREE.Group(); jib.userData.noMerge = true; root.add(jib);
  {
    const on = (t) => bow.map((a, i) => mix(a, hd[i], t)), tack = on(0.115), head = on(0.95), clew = [-0.92, 4.35, -2.75], lead0 = SL.beam(0.4) - 0.2;
    for (let i = 0; i < 22; i++) { const p = on(0.12 + i * 0.0385); ring(0.02, 0.006, X.bronze, p[0], p[1], p[2], 0.4, 0, 0, jib); }
    rod(clew, [-lead0, dy(0.4) + 0.08, 0.4], 0.008, X.ropeBlue, jib); rod([-lead0, dy(0.4) + 0.08, 0.4], [-(W.coam + 0.14), dy(4) + 0.17, 3.92], 0.008, X.ropeBlue, jib);
    tube([clew, [-0.4, 3.9, -3.0], [0.5, 3.3, -2.9], [lead0, dy(0.4) + 0.08, 0.4]], 0.0075, X.ropeBlue, 26, jib); rod([lead0, dy(0.4) + 0.08, 0.4], [W.coam + 0.14, dy(4) + 0.17, 3.92], 0.008, X.ropeBlue, jib);
    rod(tack, on(0.012), 0.006, X.wire, jib); mergeInto(jib);
    jib.add(new THREE.Mesh(sheet(16, 34, (u, v) => { const a = tack.map((q, i) => mix(q, head[i], v)), b = clew.map((q, i) => mix(q, head[i], v)), L = Math.hypot(b[2] - a[2], b[0]), h = 0.085 * L * Math.sin(Math.PI * Math.pow(u, 0.75)); return [mix(a[0], b[0], u) - h, mix(a[1], b[1], u) - 0.18 * Math.sin(Math.PI * u) * Math.max(0, 1 - v * 6), mix(a[2], b[2], u) - 0.16 * Math.sin(Math.PI * v) * u, u, v]; }), sailMaterial('jib', clock)));
  }
  // Ensign on its staff at the stern
  const flag = new THREE.Group(); flag.userData.noMerge = true; flag.position.set(-0.32, dy(8.7), 8.72); flag.rotation.x = 0.26; root.add(flag);
  rod([0, 0, 0], [0, 1.45, 0], 0.014, X.mahogany, flag, 10, 0.01); ball(0.022, X.gold, 0, 1.47, 0, flag);
  {
    const c = redEnsign();
    const g = new THREE.PlaneGeometry(0.86, 0.46, 16, 4); g.translate(0.43, 0, 0); g.rotateY(-Math.PI / 2); const m = add(g, std({ map: texOf(c), side: THREE.DoubleSide, roughness: 0.9 }), flag); m.position.y = 1.17;
    tank.sloopFlag = { mesh: m, base: g.attributes.position.array.slice() };
  }
  tank.sloopRig = { clock, boom, jib };
  root.traverse((o) => { if (o.isMesh && !o.material.transparent) { o.castShadow = true; o.receiveShadow = true; } });
  return topMat;
}
/** The red ensign, painted. */
export function redEnsign() {
    const [c, x] = cv(512, 256); x.fillStyle = '#c8102e'; x.fillRect(0, 0, 512, 256); // red ensign
    const ln = (w, col, a, b, d, e) => { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.moveTo(a, b); x.lineTo(d, e); x.stroke(); };
    x.save(); x.beginPath(); x.rect(0, 0, 256, 128); x.clip(); x.fillStyle = '#012169'; x.fillRect(0, 0, 256, 128);
    ln(26, '#fff', 0, 0, 256, 128); ln(26, '#fff', 256, 0, 0, 128); ln(9, '#c8102e', 0, 0, 256, 128); ln(9, '#c8102e', 256, 0, 0, 128); ln(44, '#fff', 128, 0, 128, 128); ln(44, '#fff', 0, 64, 256, 64); ln(26, '#c8102e', 128, 0, 128, 128); ln(26, '#c8102e', 0, 64, 256, 64); x.restore();
  return c;
}
/** Join the small still parts of a moving group into a few meshes. */
export function mergeInto(g) { const was = g.userData.noMerge; g.userData.noMerge = false; mergeStaticMeshes(g); g.userData.noMerge = was; }

/** Gentle life in the rig: cloth, boom and flag. Speed is never touched. */
export function animateSloop(tank, dt, windMps = 5) {
  const r = tank.sloopRig; if (!r) return;
  const w = Math.min(1.6, 0.5 + windMps / 14); r.clock.value += dt * w; const t = r.clock.value;
  if (r.mizzen) r.mizzen.rotation.y = -0.15 + (Math.sin(t * 0.8 + 1) * 0.014 + Math.sin(t * 1.9) * 0.006) * w;
  r.boom.rotation.y = -0.13 + (Math.sin(t * 0.7) * 0.012 + Math.sin(t * 1.63) * 0.006) * w;
  const f = tank.sloopFlag, p = f.mesh.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) { const z = f.base[i * 3 + 2], y = f.base[i * 3 + 1]; p.setXYZ(i, Math.sin(z * 8 - t * 6.5) * 0.075 * z + 0.12 * z, y - z * z * (0.3 / w) + Math.sin(z * 6 - t * 5) * 0.02 * z, z); }
  p.needsUpdate = true;
}
