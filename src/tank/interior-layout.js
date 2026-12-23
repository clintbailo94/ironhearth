// r29: the doubled boat. Builds three decks at the size set in dims.js: below deck (grand suite with its own lounge, master
// bedroom, wet room, reading nook, entertainment room, storage, engine room), main deck (galley, dinette, saloon, indoor
// helm, side decks, foredeck lounge, big aft patio) and the open-air bridge. Pieces that existed before are placed with place().
import * as THREE from 'three';
import { LOWER_FLOOR_Y as Y0, UPPER_FLOOR_Y as Y1, ROOF_Y as Y2, LOW, CABIN, DECK, FLY, STAIR1, STAIR2, deckHalfX } from './dims.js?v=20261223223119';
import { makeHerringboneCarpetTex, makePaintingTex } from './interior.js?v=20261223223119';
import { buildWetRoom } from './wetroom.js?v=20261223223119';
import { makeWaterMaterial } from './effects.js?v=20261223223119';
import { makePanelRunner, buildDetails } from './details.js?v=20261223223119';

const CEIL0 = 2.43;          // underside of the ceiling below deck
const CEIL1 = Y2 - 0.19;     // underside of the cabin ceiling
export const PORTHOLE_Y = 1.98;
export const PORTHOLES = {
  port: [-1.75, -0.4, 1.9, 3.7],
  stbd: [-1.7, 0.4, 3.2],
  engine: [5.75],
};
// Wide hull windows for the grand suite (z centre, width)
export const SUITE_WINDOWS = [[-5.7, 1.5], [-3.75, 1.3]];
// Cabin side windows (z centre, width), shared with the outside shell
export const SIDE_WINDOWS = [[-3.2, 1.75], [-1.05, 1.75], [1.1, 1.75]];
export const FRONT_WINDOWS = [[-2.15, 2.1, 'Forward Galley Window'], [2.2, 2.2, 'Indoor Helm Window']];
export const FRONT_DOOR = { x: -0.32, w: 0.98 };
export const AFT_DOOR = { x: 0, w: 1.56 };
export const WIN_Y = Y1 + 1.36, WIN_H = 0.92;

const REF = { creamWall: [4.4, 2], indoorCarpet: [4.46, 3.54], teakFloor: [4.46, 2.0], darkTeak: [2, 1.4], warmCeiling: [4, 4] };

/** Laid planks with thin seams, 2 m x 2 m a tile. dark = rubber caulking (open decks) or a hairline joint (indoor oak). */
export function makePlankTexture(tones, seam, planks, seamPx) {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const w = S / planks;
  for (let i = 0; i < planks; i++) {
    const joint = rnd() * S;
    for (const [a, b] of [[0, joint], [joint, S]]) {
      g.fillStyle = tones[Math.floor(rnd() * tones.length)]; g.fillRect(i * w, a, w, b - a);
      for (let k = 0; k < 16; k++) { g.strokeStyle = `rgba(${rnd() > 0.5 ? '70,38,14' : '255,226,180'},${0.04 + rnd() * 0.09})`; g.lineWidth = 0.6 + rnd() * 1.8; const x = i * w + rnd() * w; g.beginPath(); g.moveTo(x, a); g.bezierCurveTo(x + rnd() * 5 - 2.5, a + (b - a) * 0.3, x + rnd() * 5 - 2.5, a + (b - a) * 0.7, x, b); g.stroke(); }
    }
    g.fillStyle = seam; g.fillRect(i * w, joint - seamPx / 2, w, seamPx);
  }
  g.fillStyle = seam; for (let i = 0; i <= planks; i++) g.fillRect(i * w - seamPx / 2, 0, seamPx, S);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function buildLayout(I) {
  const M = I._mats;
  // ------------------------------------------------------------------ extra materials
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const X = {
    gelcoat: std({ color: 0xf1efe9, roughness: 0.34, metalness: 0.04 }),
    white: std({ color: 0xf6f4ef, roughness: 0.5 }),
    walnut: std({ map: I.veneer.map, normalMap: I.veneer.normal, normalScale: new THREE.Vector2(0.35, 0.35), color: 0x9c6d4b, roughness: 0.46, metalness: 0 }),
    oak: std({ map: I.veneer.map, normalMap: I.veneer.normal, normalScale: new THREE.Vector2(0.35, 0.35), color: 0xdcb07e, roughness: 0.5, metalness: 0 }),
    deck: std({ map: makePlankTexture(['#c89a63', '#d0a470', '#bf905a', '#c99f6c'], '#2b2622', 18, 6), roughness: 0.7 }),
    floor: std({ map: makePlankTexture(['#a9794a', '#b18354', '#9f7143', '#aa7d50'], '#5a3a20', 13, 3), roughness: 0.5, metalness: 0.02 }),
    graphite: std({ color: 0x1b2027, roughness: 0.42, metalness: 0.35 }),
    velvet: std({ color: 0x3b2f58, roughness: 0.96, normalMap: I.textures.sofaFabricNormal }),
    blush: std({ color: 0xd9b8a4, roughness: 0.94, normalMap: I.textures.fabricNormal }),
    navyFabric: std({ color: 0x24405a, roughness: 0.93, normalMap: I.textures.fabricNormal }),
    deckCushion: std({ color: 0xe9e4d8, roughness: 0.92, normalMap: I.textures.fabricNormal }),
    leather: std({ color: 0x7a4a2c, roughness: 0.55, metalness: 0.03 }),
    marble: std({ color: 0xf2efe9, roughness: 0.22, metalness: 0.03 }),
    glow: new THREE.MeshBasicMaterial({ color: 0xffd9a0 }),
    glowBlue: new THREE.MeshBasicMaterial({ color: 0x5fb8ff }),
    glowViolet: new THREE.MeshBasicMaterial({ color: 0x9a6bff }),
    ledRed: new THREE.MeshBasicMaterial({ color: 0xff4b3e }),
    ledGreen: new THREE.MeshBasicMaterial({ color: 0x3be477 }),
    engineBlue: std({ color: 0x2f5f86, roughness: 0.42, metalness: 0.45 }),
    engineGrey: std({ color: 0x8c969f, roughness: 0.4, metalness: 0.7 }),
    rubber: std({ color: 0x15181c, roughness: 0.92 }),
    leaf: std({ color: 0x3f7d45, roughness: 0.8 }),
    leafLight: std({ color: 0x6aa35a, roughness: 0.8 }),
    paper: std({ color: 0xf3ead6, roughness: 0.9 }),
    mirror: std({ color: 0xdfe8ee, roughness: 0.06, metalness: 1.0 }),
    fire: new THREE.MeshBasicMaterial({ color: 0xff9a3d }),
    poolWater: makeWaterMaterial({ color: 0x49b8cf, opacity: 0.8, hot: 1 }),
    glowSponge: std({ color: 0xe8c46a, roughness: 0.95 }),
  };
  for (const m of [X.glow, X.glowBlue, X.glowViolet]) { m.userData.unique = true; I.accents.push({ mat: m, on: m.color.clone() }); }
  I._woods = [X.walnut, X.oak];
  const suiteRug = std({ map: makeHerringboneCarpetTex('#b9a7b6', '#a28ea4', 5, 4), roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const cineCarpet = std({ map: makeHerringboneCarpetTex('#2b2b3d', '#383a55', 5, 5), roughness: 0.97 });
  const deckGrip = std({ map: makeHerringboneCarpetTex('#3a424b', '#59636e', 6, 6), roughness: 0.8, metalness: 0.3 });
  const plaid = M.plaidThrow;

  // ------------------------------------------------------------------ small helpers
  // Box whose texture keeps its real-world size however long the wall or floor is
  const wall = (w, h, d, mat, x, y, z, collide = false) => {
    const m = I._addBox(w, h, d, mat, x, y, z, collide); m.userData.wall = true;
    const key = Object.keys(REF).find((k) => M[k] === mat);
    const [rw, rh] = key ? REF[key] : [2, 2];
    const uv = m.geometry.attributes.uv, n = m.geometry.attributes.normal;
    for (let i = 0; i < uv.count; i++) {
      const ax = Math.abs(n.getX(i)) > 0.5, ay = Math.abs(n.getY(i)) > 0.5;
      const su = (ax ? d : w) / rw, sv = (ay ? d : h) / rh;
      uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
    }
    return m;
  };
  const box = (w, h, d, mat, x, y, z, c = false) => I._addBox(w, h, d, mat, x, y, z, c);
  const add = (m, x, y, z, rx = 0, ry = 0, rz = 0) => { m.position.set(x, y, z); m.rotation.set(rx, ry, rz); I.group.add(m); return m; };
  const cyl = (r1, r2, h, mat, x, y, z, rx = 0, rz = 0, seg = 14) => add(new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat), x, y, z, rx, 0, rz);
  const sph = (r, mat, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = add(new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), mat), x, y, z); m.scale.set(sx, sy, sz); return m; };
  const torus = (r, t, mat, x, y, z, rx = 0, ry = 0, arc = Math.PI * 2) => add(new THREE.Mesh(new THREE.TorusGeometry(r, t, 8, 20, arc), mat), x, y, z, rx, ry, 0);
  // Soft upholstered block: a box with rounded edges
  const cushion = (w, h, d, mat, x, y, z, rx = 0, rz = 0) => {
    const r = Math.min(w, h, d) * 0.32;
    const s = new THREE.Shape();
    const hw = w / 2 - r, hd = d / 2 - r;
    s.moveTo(-hw, -d / 2 + 0.0001); s.lineTo(hw, -d / 2); s.quadraticCurveTo(w / 2, -d / 2, w / 2, -hd);
    s.lineTo(w / 2, hd); s.quadraticCurveTo(w / 2, d / 2, hw, d / 2); s.lineTo(-hw, d / 2);
    s.quadraticCurveTo(-w / 2, d / 2, -w / 2, hd); s.lineTo(-w / 2, -hd); s.quadraticCurveTo(-w / 2, -d / 2, -hw, -d / 2);
    const b = r * 0.6;
    const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.01, h - b * 2), bevelEnabled: true, bevelThickness: b, bevelSize: b * 0.7, bevelOffset: -b * 0.7, bevelSegments: 2, curveSegments: 4 });
    g.translate(0, 0, -(h - b * 2) / 2); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true;
    return add(m, x, y, z, rx, 0, rz);
  };
  const solid = (x0, x1, y0, y1, z0, z1) => { const c = { minX: x0, maxX: x1, minY: y0, maxY: y1, minZ: z0, maxZ: z1, active: true }; I.colliders.push(c); return c; };
  const furn = (name, x0, x1, y0, y1, z0, z1) => { I._registerFurniture(name, x0, x1, y0, y1, z0, z1); return solid(x0, x1, y0, y1, z0, z1); };

  // Put a piece that is written in its own coordinates somewhere else: `from` lands on `to`, turned by quarter turns.
  const place = (fn, from, to, { rot = 0, ids = null } = {}) => {
    const c = [1, 0, -1, 0][rot & 3], s = [0, 1, 0, -1][rot & 3];
    const map = (x, z) => [c * (x - from[0]) + s * (z - from[1]) + to[0], -s * (x - from[0]) + c * (z - from[1]) + to[1]];
    const prev = I.group;
    const sub = new THREE.Group();
    const o = map(0, 0);
    sub.position.set(o[0], 0, o[1]); sub.rotation.y = (rot & 3) * Math.PI / 2;
    prev.add(sub);
    const n = [I.colliders.length, I.furnitureBoxes.length, I.interactables.length, Object.keys(I.doors).length];
    const bed0 = I.rustyBedPos;
    I.group = sub;
    try { fn.call(I); } finally { I.group = prev; }
    const shift = (b) => {
      const [ax, az] = map(b.minX, b.minZ), [bx, bz] = map(b.maxX, b.maxZ);
      b.minX = Math.min(ax, bx); b.maxX = Math.max(ax, bx); b.minZ = Math.min(az, bz); b.maxZ = Math.max(az, bz);
    };
    for (const b of I.colliders.slice(n[0])) shift(b);
    for (const b of I.furnitureBoxes.slice(n[1])) { shift(b); if (ids) b.name += ids.suffix || '_2'; }
    for (const it of I.interactables.slice(n[2])) {
      const p = map(it.pos.x, it.pos.z); it.pos.x = p[0]; it.pos.z = p[1];
      if (ids) { it.id = ids.id || `${it.id}_2`; if (ids.pose) it.data = { ...it.data, pose: ids.pose }; if (ids.label) { it.label = ids.label; it.labelFn = () => ids.label; } }
    }
    for (const d of Object.values(I.doors).slice(n[3])) if (d.hingeX != null) { const p = map(d.hingeX, d.hingeZ); d.hingeX = p[0]; d.hingeZ = p[1]; }
    if (I.rustyBedPos !== bed0) { const p = map(I.rustyBedPos.x, I.rustyBedPos.z); I.rustyBedPos = { x: p[0], y: I.rustyBedPos.y, z: p[1] }; }
    return map;
  };
  const lower = (fn) => I._withLowerDeck(fn);

  const plant = (x, y, z, s = 1, tall = false) => {
    cyl(0.15 * s, 0.11 * s, 0.26 * s, X.white, x, y + 0.13 * s, z);
    cyl(0.135 * s, 0.135 * s, 0.02 * s, X.rubber, x, y + 0.255 * s, z);
    const n = tall ? 9 : 7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + s, h = (tall ? 0.75 : 0.4) * s * (0.8 + (i % 3) * 0.18), r = (tall ? 0.16 : 0.12) * s;
      const g = new THREE.SphereGeometry(1, 7, 5); g.scale(0.055 * s, h * 0.5, 0.018 * s);
      const m = new THREE.Mesh(g, i % 2 ? X.leaf : X.leafLight);
      m.position.set(x + Math.cos(a) * r, y + 0.26 * s + h * 0.45, z + Math.sin(a) * r);
      m.rotation.set(Math.sin(a) * 0.42, -a, -Math.cos(a) * 0.42, 'YXZ');
      I.group.add(m);
    }
  };
  const bookRow = (x, y, z, len, axis = 'z', seed = 1) => {
    const cols = [0x9e3d2b, 0x2c5674, 0x4b7458, 0xc7923a, 0x6b4c7a, 0xb85c3c, 0xe6dcc6];
    let p = -len / 2, i = seed;
    while (p < len / 2 - 0.05) {
      const w = 0.032 + ((i * 7) % 5) * 0.007, h = 0.19 + ((i * 3) % 4) * 0.018;
      const m = std({ color: cols[(i * 5) % cols.length], roughness: 0.85 });
      if (axis === 'z') box(0.15, h, w, m, x, y + h / 2, z + p + w / 2); else box(w, h, 0.15, m, x + p + w / 2, y + h / 2, z);
      p += w + 0.004; i++;
    }
  };
  // Pick-your-size modern sofa. Faces local -Z (rot 0); rot in quarter turns.
  const sofa = (cx, cz, y, width, rot, fabric, { name, base = X.walnut, accent = M.terracottaFabric, arms = true, throwOn = true, depth = 0.86 } = {}) => {
    place(() => {
      const d = depth;
      box(width, 0.16, d - 0.06, base, 0, y + 0.16, 0);
      for (const lx of [-width / 2 + 0.1, width / 2 - 0.1]) for (const lz of [-d / 2 + 0.1, d / 2 - 0.1]) cyl(0.02, 0.016, 0.09, M.brass, lx, y + 0.045, lz);
      const aw = arms ? 0.17 : 0, inner = width - aw * 2, n = Math.max(1, Math.round(inner / 0.72)), cw = inner / n;
      for (let i = 0; i < n; i++) {
        const x = -inner / 2 + cw * (i + 0.5);
        cushion(cw - 0.012, 0.19, d - 0.2, fabric, x, y + 0.33, -0.09);
        cushion(cw - 0.012, 0.46, 0.2, fabric, x, y + 0.6, d / 2 - 0.15, 0.14);
      }
      if (arms) for (const s of [-1, 1]) cushion(aw, 0.4, d - 0.04, fabric, s * (width / 2 - aw / 2), y + 0.38, 0);
      const pl = (x, m) => { const p = cushion(0.4, 0.13, 0.4, m, x, y + 0.58, d / 2 - 0.33, 1.25); p.rotation.z = 0.08; };
      pl(-inner / 2 + 0.26, accent); if (width > 1.5) pl(inner / 2 - 0.26, M.creamFabric);
      if (throwOn && width > 1.5) { box(0.44, 0.02, d - 0.3, plaid, inner / 2 - 0.62, y + 0.44, -0.12); box(0.44, 0.24, 0.02, plaid, inner / 2 - 0.62, y + 0.32, -d / 2 + 0.018); }
      furn(name, -width / 2, width / 2, y, y + 0.86, -d / 2, d / 2);
    }, [0, 0], [cx, cz], { rot });
  };
  const armchair = (cx, cz, y, rot, fabric, name) => sofa(cx, cz, y, 0.92, rot, fabric, { name, throwOn: false, depth: 0.84 });
  // Looking glass that really reflects the room (see graphics/mirrors.js)
  const mirror = (geo, x, y, z, ry, room) => { const m = new THREE.Mesh(geo, X.mirror); m.position.set(x, y, z); m.rotation.y = ry; I.group.add(m); return I.mirrors.add(m, room); };
  const roundTable = (x, z, y, r, h, top, name) => {
    cyl(r, r, 0.045, top, x, y + h, z, 0, 0, 28); cyl(0.045, 0.06, h - 0.02, M.brass, x, y + h / 2, z); cyl(r * 0.55, r * 0.6, 0.025, M.darkMetal, x, y + 0.013, z, 0, 0, 24);
    furn(name, x - r * 0.86, x + r * 0.86, y, y + h, z - r * 0.86, z + r * 0.86);
  };
  const tray = (x, y, z) => { // coffee, book and candle
    box(0.34, 0.016, 0.24, X.walnut, x, y + 0.01, z); I._addMug(x - 0.09, y + 0.018, z - 0.03, 0x2c6373); I._addMug(x + 0.03, y + 0.018, z + 0.05, 0xc96b4b);
    cyl(0.028, 0.028, 0.07, X.paper, x + 0.12, y + 0.053, z - 0.05); sph(0.009, X.glow, x + 0.12, y + 0.1, z - 0.05, 1, 1.6, 1);
  };
  const diningChair = (x, z, y, rot, fabric = M.creamFabric) => place(() => {
    cushion(0.46, 0.09, 0.46, fabric, 0, y + 0.46, 0); cushion(0.44, 0.42, 0.07, fabric, 0, y + 0.74, 0.21, 0.12);
    for (const a of [-0.19, 0.19]) for (const b of [-0.19, 0.19]) cyl(0.016, 0.012, 0.43, X.walnut, a, y + 0.215, b);
    solid(-0.22, 0.22, y, y + 0.9, -0.22, 0.24);
  }, [0, 0], [x, z], { rot });
  const ceilingStrip = (w, d, x, y, z, mat = X.glow) => box(w, 0.012, d, mat, x, y, z);
  const downlights = (pts, y) => { for (const [x, z] of pts) { cyl(0.055, 0.055, 0.012, M.brass, x, y, z); cyl(0.038, 0.038, 0.014, X.glow, x, y - 0.003, z); } };

  const H = { M, X, std, wall, box, add, cyl, sph, torus, cushion, solid, furn, place, plant, tray, bookRow, CEIL0 };
  const panels = makePanelRunner(I, H); // wall panelling, see details.js

  // Stairs with solid sides, glowing treads and a handrail
  const stairs = (S, yb, yt, wood) => {
    const n = 10, w = S.x1 - S.x0, cx = (S.x0 + S.x1) / 2, run = Math.abs(S.zTop - S.zBottom), dir = Math.sign(S.zTop - S.zBottom);
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n, sy = yb + (yt - yb) * ((i + 1) / n) - 0.02, sz = S.zBottom + (S.zTop - S.zBottom) * f;
      if (i < n - 1) box(w - 0.06, 0.04, run / n + 0.03, wood, cx, sy, sz);
      box(w - 0.06, (yt - yb) / n - 0.03, 0.02, X.white, cx, sy - (yt - yb) / n / 2, sz - dir * (run / n / 2));
      box(w - 0.1, 0.008, 0.014, X.glow, cx, sy - 0.026, sz - dir * (run / n / 2 + 0.012));
      box(w - 0.06, 0.012, 0.022, M.brass, cx, sy + 0.02, sz - dir * (run / n / 2 + 0.004));
    }
    const len = Math.hypot(run, yt - yb), ang = Math.atan2(yt - yb, run) * dir;
    for (const sx of [S.x0 + 0.015, S.x1 - 0.015]) { const m = box(0.03, 0.2, len, wood, sx, (yb + yt) / 2 - 0.04, (S.zBottom + S.zTop) / 2); m.rotation.x = -ang; }
    return { len, ang };
  };

  // =====================================================================================================
  // BELOW DECK
  // =====================================================================================================
  const h0 = CEIL0 - Y0, mid0 = Y0 + h0 / 2, HX = LOW.halfX;
  const inner0 = LOW.corrX0, inner1 = LOW.lobbyX1;
  const doorH0 = 1.94;
  // Wall along X or Z with one doorway (lintel above, teak frame round it)
  // paint: colour of the panelling on the [-, +] side of the wall (null = none)
  const WH = 0.92;
  const wallX = (z, x0, x1, door = null, paint = []) => {
    const seg = (a, b) => { if (b - a > 0.02) { wall(b - a, h0, 0.07, M.creamWall, (a + b) / 2, mid0, z, true); [-1, 1].forEach((s, i) => { if (paint[i]) panels('x', Math.max(a, -HX + 0.045), Math.min(b, HX - 0.045), z + s * 0.035, s, Y0, WH, paint[i], CEIL0); }); } };
    if (!door) { seg(x0, x1); } else {
      seg(x0, door[0]); seg(door[1], x1);
      wall(door[1] - door[0], h0 - doorH0, 0.07, M.creamWall, (door[0] + door[1]) / 2, Y0 + doorH0 + (h0 - doorH0) / 2, z);
      for (const e of door) box(0.045, doorH0, 0.105, M.darkTeak, e, Y0 + doorH0 / 2, z);
      box(door[1] - door[0] + 0.045, 0.05, 0.105, M.darkTeak, (door[0] + door[1]) / 2, Y0 + doorH0, z);
    }
  };
  const wallZ = (x, z0, z1, door = null, paint = []) => {
    const seg = (a, b) => { if (b - a > 0.02) { wall(0.07, h0, b - a, M.creamWall, x, mid0, (a + b) / 2, true); [-1, 1].forEach((s, i) => { if (paint[i]) panels('z', a, b, x + s * 0.035, s, Y0, WH, paint[i], CEIL0); }); } };
    if (!door) { seg(z0, z1); return; }
    seg(z0, door[0]); seg(door[1], z1);
    wall(0.07, h0 - doorH0, door[1] - door[0], M.creamWall, x, Y0 + doorH0 + (h0 - doorH0) / 2, (door[0] + door[1]) / 2);
    for (const e of door) box(0.105, doorH0, 0.045, M.darkTeak, x, Y0 + doorH0 / 2, e);
    box(0.105, 0.05, door[1] - door[0] + 0.045, M.darkTeak, x, Y0 + doorH0, (door[0] + door[1]) / 2);
  };

  lower(() => {
    // Floors
    wall(HX * 2, 0.08, LOW.engZ - LOW.suiteZ, M.indoorCarpet, 0, Y0 - 0.04, (LOW.engZ + LOW.suiteZ) / 2);
    wall(HX * 2, 0.08, LOW.suiteZ - LOW.z0, M.indoorCarpet, 0, Y0 - 0.04, (LOW.suiteZ + LOW.z0) / 2);
    box(HX * 2, 0.08, LOW.z1 - LOW.engZ, deckGrip, 0, Y0 - 0.04, (LOW.engZ + LOW.z1) / 2);
    // Oak planks along the corridor and lobby
    wall(inner0 * -1 + LOW.corrX1 + 0.02, 0.012, LOW.engZ - LOW.suiteZ - 0.08, X.floor, (inner0 + LOW.corrX1) / 2, Y0 + 0.006, (LOW.engZ + LOW.suiteZ) / 2);
    wall(inner1 - LOW.corrX1 - 0.02, 0.012, LOW.engZ - STAIR1.zBottom - 0.04, X.floor, (inner1 + LOW.corrX1) / 2 + 0.01, Y0 + 0.006, (LOW.engZ + STAIR1.zBottom) / 2);
    I._addFloorWithHole(-HX, HX, LOW.z0, LOW.z1, STAIR1.x0, STAIR1.x1, STAIR1.zTop, STAIR1.zBottom, CEIL0 + 0.015, 0.03, M.warmCeiling, 1);

    // Hull sides with portholes, wide windows in the suite
    const side = (s, z0, z1, holes) => {
      I._addPortholeWall(s * HX, z0, z1, Y0, CEIL0, holes, PORTHOLE_Y, 0.21, 0.09);
      holes.forEach((z, i) => I._addPorthole(`${s < 0 ? 'Port' : 'Starboard'} Porthole ${z0 > 4 ? 'E' : ''}${i + 1}`, s * HX, PORTHOLE_Y, z, 0.21, s));
    };
    side(-1, LOW.suiteZ, LOW.engZ, PORTHOLES.port);
    side(1, LOW.suiteZ, LOW.engZ, PORTHOLES.stbd);
    side(-1, LOW.engZ, LOW.z1, PORTHOLES.engine);
    side(1, LOW.engZ, LOW.z1, PORTHOLES.engine);
    for (const s of [-1, 1]) {
      const x = s * HX, wy = 1.99, wh = 0.44;
      wall(0.09, wy - wh / 2 - Y0, LOW.suiteZ - LOW.z0, M.creamWall, x, (Y0 + wy - wh / 2) / 2, (LOW.suiteZ + LOW.z0) / 2);
      wall(0.09, CEIL0 - wy - wh / 2, LOW.suiteZ - LOW.z0, M.creamWall, x, (CEIL0 + wy + wh / 2) / 2, (LOW.suiteZ + LOW.z0) / 2);
      let p = LOW.z0;
      for (const [z, w] of [...SUITE_WINDOWS, [LOW.suiteZ, 0]]) { const e = z - w / 2; wall(0.09, wh, e - p, M.creamWall, x, wy, (p + e) / 2); p = z + w / 2; }
      solid(x - 0.05, x + 0.05, Y0, CEIL0, LOW.z0, LOW.suiteZ);
      SUITE_WINDOWS.forEach(([z, w], i) => I._addWindow(`${s < 0 ? 'Port' : 'Starboard'} Suite Window ${i + 1}`, x, wy, z, w, wh, Math.PI / 2, s, 1));
    }
    wallX(LOW.z0, -HX, HX, null, [null, 'white']); wallX(LOW.z1, -HX, HX);
    for (const [s, a, b, k] of [[-1, LOW.z0, LOW.suiteZ, 'white'], [1, LOW.z0, LOW.suiteZ, 'white'], [-1, LOW.suiteZ, LOW.bedZ, 'sage'], [-1, LOW.wetZ, LOW.engZ, 'navy'], [1, LOW.suiteZ, LOW.cineZ, 'navy'], [1, LOW.cineZ, LOW.engZ, 'white']]) panels('z', a + 0.035, b - 0.035, s * (HX - 0.045), -s, Y0, WH, k, CEIL0);

    // Room walls
    // (the walls that face several rooms are panelled room by room)
    wallX(LOW.suiteZ, -HX, HX, [-0.88, -0.02], ['white', null]);
    wallX(LOW.engZ, -HX, HX, [-0.88, -0.02]);
    panels('x', -HX + 0.045, inner0 - 0.035, LOW.suiteZ + 0.035, 1, Y0, WH, 'sage', CEIL0); panels('x', 0.0, inner1 - 0.035, LOW.suiteZ + 0.035, 1, Y0, WH, 'white', CEIL0);
    panels('x', -HX + 0.045, inner0, LOW.engZ - 0.035, -1, Y0, WH, 'navy', CEIL0); panels('x', 0.0, inner1 - 0.035, LOW.engZ - 0.035, -1, Y0, WH, 'white', CEIL0); panels('x', inner1 + 0.035, HX - 0.045, LOW.engZ - 0.035, -1, Y0, WH, 'white', CEIL0);
    wallZ(inner0, LOW.suiteZ, LOW.bedZ, [-0.35, 0.42], ['sage', 'white']);
    wallZ(inner0, LOW.bedZ, LOW.wetZ, [1.75, 2.45], [null, 'white']);
    wallX(LOW.bedZ, -HX, inner0 - 0.035, null, ['sage', null]); wallX(LOW.wetZ, -HX, inner0, null, [null, 'navy']);
    wallZ(inner1, LOW.suiteZ, LOW.cineZ, [1.28, 2.0], ['white', 'navy']);
    wallZ(inner1, LOW.cineZ, LOW.engZ, [2.45, 3.2], ['white', 'white']);
    wallX(LOW.cineZ, inner1 + 0.035, HX, null, ['navy', 'white']);
    // Panelled side and end of the stairs
    wall(0.05, h0, STAIR1.zBottom - STAIR1.zTop, X.oak, STAIR1.x0 - 0.035, mid0, 0, false);
    solid(STAIR1.x0 - 0.07, STAIR1.x0 - 0.01, Y0, CEIL0, STAIR1.zTop, STAIR1.zBottom);
    wall(inner1 - STAIR1.x0 + 0.03, h0, 0.05, X.oak, (inner1 + STAIR1.x0) / 2 - 0.03, mid0, STAIR1.zTop - 0.035, false);
    solid(STAIR1.x0 - 0.06, inner1, Y0, CEIL0 - 0.02, STAIR1.zTop - 0.06, STAIR1.zTop - 0.01);

    const dh = doorH0 - 0.03;
    I._addHingedDoor('door_suite', 'Grand Suite Door', -0.86, Y0, LOW.suiteZ, 0.82, dh, 0, 1);
    I._addHingedDoor('door_engine', 'Engine Room Door', -0.86, Y0, LOW.engZ, 0.82, dh, 0, -1);
    I._addHingedDoor('door_bedroom', 'Master Bedroom Door', inner0, Y0, 0.4, 0.73, dh, Math.PI / 2, 1);
    I._addHingedDoor('door_wetroom', 'Wet Room Door', inner0, Y0, 1.77, 0.66, dh, -Math.PI / 2, -1);
    I._addHingedDoor('door_cinema', 'Entertainment Room Door', inner1, Y0, 1.98, 0.68, dh, Math.PI / 2, -1);
    I._addHingedDoor('door_storage', 'Storage & Provisions Door', inner1, Y0, 2.47, 0.71, dh, -Math.PI / 2, 1);

    stairs(STAIR1, Y0, Y1, X.walnut);
    const g = cyl(0.016, 0.016, 2.6, M.brass, inner1 - 0.09, (Y0 + Y1) / 2 + 0.75, 0); g.rotation.x = Math.PI / 2 - Math.atan2(Y1 - Y0, 2.4) * -1;

    // Ceiling details: beams and lines of little downlights
    for (const z of [-2.0, -0.6, 2.4, 3.8]) box(HX * 2 - 0.1, 0.045, 0.09, M.darkTeak, 0, CEIL0 - 0.022, z).visible = z !== -0.6;
    downlights([[-0.45, -1.8], [-0.45, -0.4], [-0.45, 1.0], [-0.45, 3.2], [0.65, 2.9]], CEIL0 - 0.006);

    // ---------------------------------------------------------------- hallway + alcove + reading nook
    const art = [makePaintingTex('#1d4b6e', '#f0a66c', '#14384f', '#fff3c4'), makePaintingTex('#3a6b8c', '#c8dce8', '#22526b', '#fff8d6'), makePaintingTex('#523a63', '#f3b38a', '#2b3554', '#ffe9b8'), makePaintingTex('#6fa7b8', '#f7e7cf', '#2f7c83', '#ffffff')];
    I._addFramedArt(LOW.corrX1 + 0.035, Y0 + 1.4, 0.2, 0.7, 0.46, -Math.PI / 2, art[1]);
    I._addFramedArt(LOW.corrX1 + 0.035, Y0 + 1.4, -0.75, 0.5, 0.36, -Math.PI / 2, art[3]);
    // Alcove by the suite door: drinks cabinet, plant and mirror
    box(0.86, 0.8, 0.36, X.walnut, 0.72, Y0 + 0.4, -1.47); box(0.9, 0.035, 0.4, X.marble, 0.72, Y0 + 0.82, -1.47);
    furn('alcove_cabinet', 0.27, 1.16, Y0, Y0 + 0.86, -1.68, -1.27);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { cyl(0.04, 0.04, 0.02, M.darkMetal, 0.42 + i * 0.2, Y0 + 0.2 + j * 0.2, -1.655, Math.PI / 2); cyl(0.014, 0.014, 0.05, M.brass, 0.42 + i * 0.2, Y0 + 0.2 + j * 0.2, -1.66, Math.PI / 2); }
    cyl(0.03, 0.04, 0.24, X.glowBlue, 0.42, Y0 + 0.96, -1.46); cyl(0.05, 0.05, 0.17, M.glassPane, 0.98, Y0 + 0.92, -1.42);
    plant(0.7, Y0 + 0.84, -1.46, 0.62);
    // Reading nook (port, aft): window seat with drawers, bookshelf, washer and dryer
    box(1.7, 0.36, 0.72, X.walnut, -3.55, Y0 + 0.18, LOW.engZ - 0.42); furn('nook_bench', -4.4, -2.68, Y0, Y0 + 0.5, LOW.engZ - 0.8, LOW.engZ - 0.04);
    for (const dx of [-0.42, 0.42]) { box(0.76, 0.24, 0.02, X.oak, -3.55 + dx, Y0 + 0.18, LOW.engZ - 0.785); cyl(0.008, 0.008, 0.18, M.brass, -3.55 + dx, Y0 + 0.24, LOW.engZ - 0.805, 0, Math.PI / 2); }
    cushion(1.68, 0.14, 0.7, X.navyFabric, -3.55, Y0 + 0.43, LOW.engZ - 0.42);
    for (const [px, m] of [[-4.12, M.terracottaFabric], [-3.7, M.creamFabric], [-3.0, X.blush]]) cushion(0.42, 0.13, 0.42, m, px, Y0 + 0.7, LOW.engZ - 0.2, 1.3);
    I._addInteractable('nook_bench', 'lounge', 'E: Curl Up in the Reading Nook', -3.3, Y0 + 0.62, LOW.engZ - 0.8, 1.8, { pose: 'nookBench' });
    box(0.34, 1.9, 1.3, X.walnut, -4.24, Y0 + 0.0 + 0.95, 2.93 + 0.0).visible = false;
    for (const y of [0.05, 0.42, 0.79, 1.16, 1.53, 1.9]) box(1.5, 0.03, 0.26, X.walnut, -3.6, Y0 + y, 3.08);
    for (const x of [-4.35, -3.6, -2.85]) box(0.03, 1.88, 0.26, X.walnut, x, Y0 + 0.97, 3.08);
    [0.07, 0.44, 0.81, 1.18, 1.55].forEach((y, r) => { bookRow(-3.98, Y0 + y, 3.08, 0.66, 'x', r + 2); if (r % 2) bookRow(-3.3, Y0 + y, 3.08, 0.5, 'x', r + 5); else { sph(0.07, [M.brass, X.leafLight, M.terracottaFabric][r / 2 | 0], -3.35, Y0 + y + 0.07, 3.08); I._addMug(-3.05, Y0 + y, 3.08, 0x3a6b8c); } });
    furn('nook_shelves', -4.4, -2.83, Y0, Y0 + 1.95, 2.94, 3.22);
    for (const [y, l] of [[0.44, 'w'], [1.32, 'd']]) { box(0.62, 0.84, 0.56, X.white, -2.42, Y0 + y, 3.24); cyl(0.2, 0.2, 0.03, X.graphite, -2.42, Y0 + y + 0.02, 3.53, Math.PI / 2, 0, 22); torus(0.21, 0.02, M.chrome, -2.42, Y0 + y + 0.02, 3.535); box(0.5, 0.08, 0.01, X.graphite, -2.42, Y0 + y + 0.34, 3.525); sph(0.008, l === 'w' ? X.glowBlue : X.ledGreen, -2.24, Y0 + y + 0.34, 3.535); }
    furn('washer_dryer', -2.74, -2.1, Y0, Y0 + 1.76, 2.94, 3.55);
    I._addInteractable('nook_books', 'read_book', 'E: Pick a Book from the Library (+Morale)', -3.4, Y0 + 1.2, 3.3, 1.7);
    box(1.6, 0.012, 0.9, M.navyRug, -2.6, Y0 + 0.012, 3.98).visible = false;

    // ---------------------------------------------------------------- master bedroom
    place(I._furnBed, [-2.18, -1.62], [-4.41, LOW.suiteZ + 0.04]);
    place(I._furnWardrobe, [-0.55, -1.62], [-1.12, LOW.suiteZ + 0.04]);
    box(0.4, 0.5, 0.4, X.walnut, -3.02, Y0 + 0.25, -2.3); box(0.43, 0.03, 0.43, X.oak, -3.02, Y0 + 0.51, -2.3); furn('bedside', -3.22, -2.82, Y0, Y0 + 0.55, -2.52, -2.1);
    cyl(0.05, 0.06, 0.16, M.brass, -3.02, Y0 + 0.6, -2.34); cyl(0.08, 0.12, 0.15, X.paper, -3.02, Y0 + 0.76, -2.34); box(0.13, 0.03, 0.19, X.navyFabric, -2.93, Y0 + 0.54, -2.2);
    // Low chest of drawers with mirror
    box(1.5, 0.72, 0.42, X.walnut, -3.3, Y0 + 0.36, LOW.bedZ - 0.26); box(1.54, 0.03, 0.45, X.oak, -3.3, Y0 + 0.735, LOW.bedZ - 0.26); furn('bedroom_dresser', -4.06, -2.54, Y0, Y0 + 0.8, LOW.bedZ - 0.49, LOW.bedZ - 0.04);
    for (const dx of [-0.5, 0, 0.5]) for (const y of [0.2, 0.52]) { box(0.46, 0.28, 0.02, X.oak, -3.3 + dx, Y0 + y, LOW.bedZ - 0.475); cyl(0.007, 0.007, 0.14, M.brass, -3.3 + dx, Y0 + y + 0.06, LOW.bedZ - 0.495, 0, Math.PI / 2); }
    cyl(0.34, 0.34, 0.02, M.brass, -3.3, Y0 + 1.38, LOW.bedZ - 0.05, Math.PI / 2, 0, 32); mirror(new THREE.CircleGeometry(0.315, 40), -3.3, Y0 + 1.38, LOW.bedZ - 0.066, Math.PI, 'bedroom');
    plant(-3.88, Y0 + 0.75, LOW.bedZ - 0.26, 0.6); tray(-2.85, Y0 + 0.75, LOW.bedZ - 0.27);
    I._addFramedArt(-2.05, Y0 + 1.35, LOW.suiteZ + 0.055, 0.62, 0.44, 0, art[0]);
    wall(1.5, 0.014, 1.9, M.navyRug, -2.25, Y0 + 0.012, -0.95);

    // ---------------------------------------------------------------- bathroom
    buildWetRoom(I, { ...H, art });

    // ---------------------------------------------------------------- storage
    box(HX - inner1 - 0.1, 0.014, LOW.engZ - LOW.cineZ - 0.1, deckGrip, (HX + inner1) / 2, Y0 + 0.012, (LOW.engZ + LOW.cineZ) / 2);
    place(I._furnShelving, [2.18, -0.46], [4.41, LOW.cineZ + 0.08]);
    place(I._furnFreezer, [1.01, 1.82], [1.72, LOW.engZ - 0.04]);
    place(I._furnWaterTank, [1.84, 1.82], [2.72, LOW.engZ - 0.04]);
    place(I._furnToolBench, [1.26, -0.56], [2.85, LOW.cineZ + 0.05]);
    for (const [x, c] of [[1.75, 0xf97316], [1.95, 0xf97316]]) { const v = std({ color: c, roughness: 0.8 }); box(0.16, 0.42, 0.1, v, x, Y0 + 1.35, LOW.cineZ + 0.1); box(0.03, 0.42, 0.105, M.darkMetal, x, Y0 + 1.35, LOW.cineZ + 0.1); }

    // ---------------------------------------------------------------- entertainment room
    const cx0 = inner1 + 0.035, cx1 = HX - 0.045, ccx = (cx0 + cx1) / 2, czF = LOW.suiteZ + 0.035;
    wall(cx1 - cx0, 0.014, LOW.cineZ - LOW.suiteZ - 0.1, cineCarpet, ccx, Y0 + 0.012, (LOW.cineZ + LOW.suiteZ) / 2);
    box(cx1 - cx0, h0, 0.02, X.graphite, ccx, mid0, czF + 0.012);
    box(2.34, 1.34, 0.05, X.rubber, ccx, Y0 + 1.24, czF + 0.05);
    I._addCinemaScreen(ccx, Y0 + 1.24, czF + 0.08, 2.26, 1.27);
    box(2.5, 0.02, 0.02, X.glowViolet, ccx, Y0 + 1.95, czF + 0.03); box(2.5, 0.02, 0.02, X.glowBlue, ccx, Y0 + 0.53, czF + 0.03);
    box(2.3, 0.34, 0.36, X.walnut, ccx, Y0 + 0.22, czF + 0.22); furn('cinema_unit', ccx - 1.15, ccx + 1.15, Y0, Y0 + 0.45, czF, czF + 0.42);
    box(1.2, 0.07, 0.1, X.graphite, ccx, Y0 + 0.43, czF + 0.24); box(0.3, 0.06, 0.22, X.white, ccx - 0.85, Y0 + 0.42, czF + 0.22); sph(0.007, X.glowBlue, ccx - 0.75, Y0 + 0.43, czF + 0.335);
    for (const x of [ccx - 1.38, ccx + 1.38]) { box(0.24, 1.05, 0.28, X.graphite, x, Y0 + 0.53, czF + 0.2); for (const [y, r] of [[0.3, 0.08], [0.55, 0.08], [0.82, 0.045]]) { cyl(r, r, 0.012, M.darkMetal, x, Y0 + y, czF + 0.345, Math.PI / 2); torus(r, 0.008, M.chrome, x, Y0 + y, czF + 0.35); } }
    // Upholstered acoustic panels with a warm line of light
    for (let i = 0; i < 4; i++) { cushion(0.05, 1.0, 0.78, i % 2 ? X.velvet : X.navyFabric, cx0 + 0.03, Y0 + 1.2, -2.05 + i * 0.84); }
    box(0.02, 0.02, 3.4, X.glowViolet, cx0 + 0.02, Y0 + 1.86, -0.8); box(0.02, 0.02, 4.2, X.glowViolet, cx1 - 0.01, Y0 + 0.3, -0.3);
    // Two rows: deep cinema sofa and bar stools behind it
    sofa(3.12, 0.05, Y0, 2.05, 0, X.velvet, { name: 'cinema_sofa', accent: X.navyFabric, depth: 0.98 });
    I._addInteractable('cinema_sofa', 'lounge', 'E: Sink into the Cinema Sofa & Watch', ccx, Y0 + 0.6, -0.5, 1.9, { pose: 'cinemaSofa' });
    I._addInteractable('cinema_screen', 'saloon_tv', () => (I.tvOn ? 'E: Turn OFF the Big Screen' : 'E: Turn On the Big Screen (Music & Film)'), ccx, Y0 + 1.2, czF + 0.4, 2.1);
    roundTable(ccx - 0.1, -1.12, Y0, 0.3, 0.38, X.walnut, 'cinema_table');
    cyl(0.09, 0.07, 0.13, X.paper, ccx - 0.18, Y0 + 0.47, -1.1); for (let i = 0; i < 9; i++) sph(0.024, M.creamFabric, ccx - 0.18 + Math.cos(i * 2.4) * 0.05, Y0 + 0.545, -1.1 + Math.sin(i * 2.4) * 0.05); box(0.05, 0.02, 0.16, X.graphite, ccx + 0.06, Y0 + 0.415, -1.16);
    // Arcade cabinet
    const ax = 4.02, az = 1.45;
    box(0.62, 1.7, 0.66, X.graphite, ax, Y0 + 0.85, az); furn('arcade', ax - 0.4, ax + 0.33, Y0, Y0 + 1.75, az - 0.35, az + 0.35);
    { const s = box(0.03, 0.44, 0.52, X.glowBlue, ax - 0.3, Y0 + 1.22, az); s.rotation.z = -0.16; s.position.x = ax - 0.325; }
    box(0.26, 0.05, 0.6, X.velvet, ax - 0.38, Y0 + 0.92, az); cyl(0.01, 0.01, 0.1, M.chrome, ax - 0.4, Y0 + 0.99, az - 0.16); sph(0.03, X.ledRed, ax - 0.4, Y0 + 1.05, az - 0.16);
    for (let i = 0; i < 4; i++) cyl(0.018, 0.018, 0.02, [X.ledRed, X.glowBlue, X.ledGreen, X.glow][i], ax - 0.42 + (i % 2) * 0.07, Y0 + 0.955, az + 0.04 + i * 0.05);
    box(0.02, 0.16, 0.6, X.glowViolet, ax - 0.325, Y0 + 1.6, az);
    I._addInteractable('arcade', 'morale_hobby', 'E: Play the Arcade Machine (+Morale)', ax - 0.5, Y0 + 1.1, az, 1.7);
    // Snack bar on the aft wall
    box(1.5, 0.92, 0.42, X.walnut, 2.72, Y0 + 0.46, LOW.cineZ - 0.26); box(1.56, 0.04, 0.48, X.marble, 2.72, Y0 + 0.94, LOW.cineZ - 0.27); furn('snack_bar', 1.95, 3.5, Y0, Y0 + 1.0, LOW.cineZ - 0.5, LOW.cineZ - 0.04);
    box(0.5, 0.62, 0.03, M.glassPane, 2.35, Y0 + 0.44, LOW.cineZ - 0.49); for (let i = 0; i < 5; i++) cyl(0.028, 0.028, 0.12, [X.ledRed, X.glowBlue, X.ledGreen, X.glow, X.paper][i], 2.17 + i * 0.09, Y0 + 0.4, LOW.cineZ - 0.46);
    box(0.36, 0.42, 0.3, M.glassPane, 3.18, Y0 + 1.19, LOW.cineZ - 0.24); box(0.4, 0.1, 0.34, X.ledRed, 3.18, Y0 + 1.44, LOW.cineZ - 0.24); for (let i = 0; i < 22; i++) sph(0.028, M.creamFabric, 3.05 + (i % 5) * 0.06, Y0 + 1.01 + Math.floor(i / 10) * 0.045, LOW.cineZ - 0.32 + (i % 4) * 0.05);
    I._addFramedArt(2.45, Y0 + 1.5, LOW.cineZ - 0.055, 0.66, 0.44, Math.PI, art[2]);
    // Star-light ceiling
    for (let i = 0; i < 46; i++) { const a = i * 2.399, r = 0.24 * Math.sqrt(i); sph(0.007 + (i % 3) * 0.003, X.paper, ccx + Math.cos(a) * r * 0.9, CEIL0 - 0.004, -0.4 + Math.sin(a) * r * 1.25).material = X.glow; }

    // ---------------------------------------------------------------- grand suite with its own lounge
    const zs0 = LOW.z0 + 0.04;
    // King bed (starboard), headboard on the forward wall
    const kx = 1.75, kz = zs0 + 1.15;
    box(1.98, 0.26, 2.16, X.walnut, kx, Y0 + 0.17, kz); box(1.7, 0.08, 1.9, X.graphite, kx, Y0 + 0.04, kz); box(1.9, 0.01, 2.1, X.glow, kx, Y0 + 0.035, kz);
    furn('king_bed', kx - 1.0, kx + 1.0, Y0, Y0 + 0.8, zs0, kz + 1.09);
    cushion(1.9, 0.24, 2.06, M.creamFabric, kx, Y0 + 0.42, kz); cushion(1.98, 0.12, 1.42, X.blush, kx, Y0 + 0.57, kz + 0.34); cushion(1.96, 0.05, 0.3, X.white, kx, Y0 + 0.62, kz - 0.36);
    box(1.99, 0.03, 0.5, plaid, kx, Y0 + 0.645, kz + 0.72);
    for (let i = 0; i < 6; i++) cushion(0.42, 0.86, 0.1, i % 2 ? X.blush : X.velvet, kx - 1.05 + i * 0.42, Y0 + 0.92, zs0 + 0.07);
    for (const px of [-0.5, 0.5]) { cushion(0.74, 0.17, 0.46, X.white, kx + px, Y0 + 0.66, zs0 + 0.42, 0.35); cushion(0.6, 0.15, 0.36, X.blush, kx + px, Y0 + 0.74, zs0 + 0.6, 0.55); }
    cushion(0.5, 0.14, 0.26, M.sageQuilt, kx, Y0 + 0.74, zs0 + 0.8, 0.6);
    I._addInteractable('bed_guest', 'bed', 'E: Rest / Sleep in the Grand Suite', kx - 0.95, Y0 + 0.7, kz + 0.35, 2.0, { bed: 'guest' });
    for (const s of [-1, 1]) {
      const nx = kx + s * 1.3; if (nx > 4.2) continue;
      box(0.5, 0.46, 0.42, X.walnut, nx, Y0 + 0.3, zs0 + 0.24); box(0.52, 0.025, 0.44, X.marble, nx, Y0 + 0.54, zs0 + 0.24); furn(`suite_bedside_${s}`, nx - 0.26, nx + 0.26, Y0, Y0 + 0.58, zs0, zs0 + 0.47);
      cyl(0.05, 0.07, 0.05, M.brass, nx, Y0 + 0.58, zs0 + 0.2); cyl(0.012, 0.012, 0.2, M.brass, nx, Y0 + 0.7, zs0 + 0.2); sph(0.1, X.paper, nx, Y0 + 0.86, zs0 + 0.2);
    }
    box(1.7, 0.4, 0.46, X.velvet, kx, Y0 + 0.22, kz + 1.42).visible = false;
    cushion(1.5, 0.16, 0.42, X.velvet, kx, Y0 + 0.42, kz + 1.38); box(1.46, 0.05, 0.38, X.walnut, kx, Y0 + 0.32, kz + 1.38); for (const lx of [-0.66, 0.66]) box(0.05, 0.3, 0.34, M.brass, kx + lx, Y0 + 0.15, kz + 1.38); furn('suite_bench', kx - 0.75, kx + 0.75, Y0, Y0 + 0.52, kz + 1.15, kz + 1.6);
    // Walk-in wardrobe wall (starboard aft) and dressing table
    mirror(new THREE.PlaneGeometry(0.36, 1.7), 3.16, Y0 + 1.0, LOW.suiteZ - 0.565, Math.PI, 'suite');
    box(1.9, 2.0, 0.5, X.walnut, 3.4, Y0 + 1.0, LOW.suiteZ - 0.29); furn('suite_wardrobe', 2.45, 4.38, Y0, Y0 + 2.0, LOW.suiteZ - 0.56, LOW.suiteZ - 0.04);
    for (let i = 0; i < 4; i++) { box(0.44, 1.86, 0.02, X.oak, 2.69 + i * 0.47, Y0 + 1.0, LOW.suiteZ - 0.55); cyl(0.008, 0.008, 0.3, M.brass, 2.69 + i * 0.47 + (i % 2 ? -0.17 : 0.17), Y0 + 1.0, LOW.suiteZ - 0.575); }
    box(0.42, 0.05, 1.1, X.marble, 4.18, Y0 + 0.74, -4.4); box(0.36, 0.7, 0.05, X.walnut, 4.2, Y0 + 0.36, -4.9); box(0.36, 0.7, 0.05, X.walnut, 4.2, Y0 + 0.36, -3.9); furn('dressing_table', 3.96, 4.4, Y0, Y0 + 0.78, -4.96, -3.84);
    cyl(0.17, 0.15, 0.4, X.blush, 3.72, Y0 + 0.24, -4.4); cyl(0.26, 0.26, 0.02, M.brass, 4.385, Y0 + 1.14, -4.4, 0, Math.PI / 2, 32); mirror(new THREE.CircleGeometry(0.242, 40), 4.37, Y0 + 1.14, -4.4, -Math.PI / 2, 'suite'); for (const [z, m] of [[-4.6, X.glowBlue], [-4.5, X.glow], [-4.2, X.blush]]) cyl(0.02, 0.026, 0.09, m, 4.2, Y0 + 0.81, z);
    // Private lounge (port): sofa, armchair, marble table, fireplace with TV-style frame
    wall(3.0, 0.014, 3.2, suiteRug, -2.75, Y0 + 0.012, -4.8);
    sofa(-3.92, -4.85, Y0, 2.3, 3, X.blush, { name: 'suite_sofa', accent: X.velvet });
    armchair(-2.75, LOW.suiteZ - 0.62, Y0, 0, X.velvet, 'suite_armchair');
    roundTable(-2.7, -4.85, Y0, 0.42, 0.4, X.marble, 'suite_table'); tray(-2.72, Y0 + 0.425, -4.82);
    I._addInteractable('suite_sofa', 'lounge', 'E: Relax in the Suite Lounge', -3.4, Y0 + 0.6, -4.85, 1.9, { pose: 'suiteSofa' });
    box(1.9, 1.98, 0.22, X.white, -2.6, Y0 + 0.99, zs0 + 0.11); furn('fireplace', -3.56, -1.64, Y0, Y0 + 2.0, zs0, zs0 + 0.26);
    box(1.3, 0.42, 0.06, X.graphite, -2.6, Y0 + 0.5, zs0 + 0.215); I._addFlames(-2.6, Y0 + 0.31, zs0 + 0.25, 1.1); box(1.4, 0.03, 0.07, M.brass, -2.6, Y0 + 0.73, zs0 + 0.22); box(1.4, 0.03, 0.07, M.brass, -2.6, Y0 + 0.27, zs0 + 0.22);
    I._addFramedArt(-2.6, Y0 + 1.35, zs0 + 0.24, 1.05, 0.62, 0, art[2]);
    plant(-4.1, Y0, zs0 + 0.34, 1.15, true); plant(-1.3, Y0, zs0 + 0.32, 0.95, true); plant(-4.1, Y0, LOW.suiteZ - 0.32, 1.0, true);
    I._addFramedArt(1.1, Y0 + 1.4, LOW.suiteZ - 0.055, 0.8, 0.5, Math.PI, art[3]);
    // Raised ceiling panel with hidden light
    box(3.3, 0.03, 2.6, X.white, -2.4, CEIL0 - 0.03, -4.75); box(3.36, 0.014, 2.66, X.glow, -2.4, CEIL0 - 0.012, -4.75); box(2.6, 0.03, 2.4, X.white, 1.75, CEIL0 - 0.03, -5.0); box(2.66, 0.014, 2.46, X.glow, 1.75, CEIL0 - 0.012, -5.0);

    // ---------------------------------------------------------------- engine room
    const ez = (LOW.engZ + LOW.z1) / 2;
    box(HX * 2 - 0.1, h0, 0.012, X.gelcoat, 0, mid0, LOW.z1 - 0.045); box(HX * 2 - 0.1, h0, 0.012, X.gelcoat, 0, mid0, LOW.engZ + 0.045).visible = false;
    I.engineSpin = [];
    for (const s of [-1, 1]) {
      const ex = s * 2.35, em = X.engineBlue;
      for (const bx of [-0.3, 0.3]) box(0.12, 0.16, 1.9, M.darkMetal, ex + bx, Y0 + 0.08, ez + 0.05);
      box(0.72, 0.5, 1.5, em, ex, Y0 + 0.45, ez + 0.05); box(0.5, 0.26, 1.36, X.engineGrey, ex, Y0 + 0.82, ez + 0.05);
      for (let i = 0; i < 6; i++) { box(0.4, 0.09, 0.17, em, ex, Y0 + 0.99, ez - 0.52 + i * 0.225); cyl(0.022, 0.022, 0.05, M.brass, ex, Y0 + 1.05, ez - 0.52 + i * 0.225); const p = cyl(0.028, 0.028, 0.3, X.engineGrey, ex - s * 0.33, Y0 + 0.86, ez - 0.52 + i * 0.225, 0, 0.7 * s); void p; }
      cyl(0.06, 0.06, 1.4, X.engineGrey, ex - s * 0.42, Y0 + 0.76, ez + 0.05, Math.PI / 2); // manifold
      cyl(0.14, 0.14, 0.2, M.darkMetal, ex + s * 0.1, Y0 + 1.02, ez + 0.83, Math.PI / 2); cyl(0.09, 0.09, 1.0, M.chrome, ex + s * 0.1, Y0 + 1.6, ez + 0.95); // turbo + exhaust
      cyl(0.11, 0.11, 0.3, X.white, ex + s * 0.42, Y0 + 0.62, ez - 0.35); cyl(0.09, 0.09, 0.26, X.graphite, ex + s * 0.42, Y0 + 0.62, ez); // filters
      const mk = (y, r) => { const g2 = new THREE.Group(); g2.position.set(ex, Y0 + y, ez - 0.76); g2.userData.noMerge = true; const w = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.07, 20), X.rubber); w.rotation.x = Math.PI / 2; g2.add(w); for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(r * 1.8, 0.03, 0.08), M.chrome); b.rotation.z = k * Math.PI / 3; g2.add(b); } I.group.add(g2); I.engineSpin.push(g2); };
      mk(0.4, 0.19); mk(0.78, 0.13);
      furn(`engine_${s}`, ex - 0.5, ex + 0.5, Y0, Y0 + 1.15, ez - 0.84, ez + 1.02);
      for (const [y, m] of [[1.55, M.copper], [1.7, X.engineBlue], [1.85, M.chrome]]) cyl(0.025, 0.025, LOW.z1 - LOW.engZ - 0.2, m, s * (HX - 0.18), Y0 + y, ez, Math.PI / 2);
      box(0.3, 0.55, 1.5, X.white, s * (HX - 0.24), Y0 + 0.32, ez + 0.1); furn(`battery_${s}`, s > 0 ? HX - 0.4 : -HX, s > 0 ? HX : -HX + 0.4, Y0, Y0 + 0.65, ez - 0.7, ez + 0.9);
      for (let i = 0; i < 4; i++) { box(0.012, 0.4, 0.3, X.graphite, s * (HX - 0.395), Y0 + 0.32, ez - 0.48 + i * 0.37); sph(0.01, X.ledGreen, s * (HX - 0.405), Y0 + 0.46, ez - 0.48 + i * 0.37); }
    }
    // Hand rails along the walkway and a control panel at the aft end
    for (const s of [-1, 1]) for (const y of [0.5, 0.95]) cyl(0.015, 0.015, 1.9, M.chrome, s * 1.62, Y0 + y, ez + 0.1, Math.PI / 2);
    box(1.7, 0.9, 0.28, X.graphite, 0.2, Y0 + 0.45, LOW.z1 - 0.2); furn('engine_console', -0.7, 1.1, Y0, Y0 + 1.6, LOW.z1 - 0.4, LOW.z1 - 0.04);
    box(1.7, 0.72, 0.1, X.engineGrey, 0.2, Y0 + 1.3, LOW.z1 - 0.12);
    for (let i = 0; i < 5; i++) { cyl(0.085, 0.085, 0.02, X.paper, -0.42 + i * 0.31, Y0 + 1.46, LOW.z1 - 0.18, Math.PI / 2, 0, 20); torus(0.088, 0.012, M.brass, -0.42 + i * 0.31, Y0 + 1.46, LOW.z1 - 0.19); const n = box(0.008, 0.07, 0.006, X.ledRed, -0.42 + i * 0.31, Y0 + 1.48, LOW.z1 - 0.195); n.rotation.z = 0.7 - i * 0.35; }
    for (let i = 0; i < 9; i++) { sph(0.014, i % 4 === 1 ? X.glow : X.ledGreen, -0.44 + i * 0.16, Y0 + 1.2, LOW.z1 - 0.175); box(0.03, 0.05, 0.02, i % 3 ? M.darkMetal : X.ledRed, -0.44 + i * 0.16, Y0 + 1.1, LOW.z1 - 0.175); }
    I._addInteractable('engine_console', 'engine_check', 'E: Check the Engines', 0.1, Y0 + 1.25, LOW.z1 - 0.6, 1.8);
    // Fire extinguisher, spare tools on the wall
    cyl(0.06, 0.06, 0.4, X.ledRed, 0.3, Y0 + 0.8, LOW.engZ + 0.13); cyl(0.02, 0.03, 0.08, X.graphite, 0.3, Y0 + 1.04, LOW.engZ + 0.13);
    box(1.0, 0.7, 0.02, X.walnut, 1.15, Y0 + 1.35, LOW.engZ + 0.05); for (let i = 0; i < 7; i++) { cyl(0.012, 0.012, 0.22 + (i % 3) * 0.08, i % 2 ? M.chrome : X.ledRed, 0.74 + i * 0.135, Y0 + 1.4, LOW.engZ + 0.075); cyl(0.024, 0.024, 0.018, M.chrome, 0.74 + i * 0.135, Y0 + 1.53, LOW.engZ + 0.075, Math.PI / 2); }
  });

  // =====================================================================================================
  // MAIN DECK
  // =====================================================================================================
  const CX = CABIN.halfX, h1 = CEIL1 - Y1, mid1 = Y1 + h1 / 2, cz0 = CABIN.z0, cz1 = CABIN.z1;
  I._addFloorWithHole(-CX, CX, cz0, cz1, STAIR1.x0, STAIR1.x1, STAIR1.zTop, STAIR1.zBottom, Y1 - 0.025, 0.05, X.floor, 2);
  // Outside decks: patio, side decks, foredeck (tapers to the bow)
  wall(DECK.halfX * 2, 0.07, DECK.aftZ - cz1 + 0.06, X.deck, 0, Y1 - 0.035, (DECK.aftZ + cz1) / 2 + 0.03);
  for (const s of [-1, 1]) wall(DECK.halfX - CX, 0.07, cz1 - cz0, X.deck, s * (DECK.halfX + CX) / 2, Y1 - 0.035, (cz0 + cz1) / 2);
  {
    const sh = new THREE.Shape(); const pts = [[-DECK.halfX, cz0], [DECK.halfX, cz0], [DECK.halfX, DECK.taperZ], [DECK.bowHalfX, DECK.foreZ], [-DECK.bowHalfX, DECK.foreZ], [-DECK.halfX, DECK.taperZ]];
    pts.forEach(([x, z], i) => (i ? sh.lineTo(x, -z) : sh.moveTo(x, -z)));
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: false }); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 2, p.getZ(i) / 2);
    const m = new THREE.Mesh(g, X.deck); m.position.y = Y1 - 0.07; m.receiveShadow = true; I.group.add(m);
  }
  I._addFloorWithHole(-CX, CX, cz0, cz1, STAIR2.x0 - 0.02, STAIR2.x1 + 0.02, STAIR2.zBottom - 0.2, STAIR2.zTop + 0.08, CEIL1 + 0.015, 0.03, M.warmCeiling, 1);
  for (const z of [-3.3, -2.1, -0.9, 0.3]) box(CX * 2 - 0.1, 0.06, 0.1, X.walnut, 0, CEIL1 - 0.03, z);
  ceilingStrip(0.03, cz1 - cz0 - 0.5, -1.55, CEIL1 - 0.004, (cz0 + cz1) / 2 - 0.2); ceilingStrip(0.03, cz1 - cz0 - 0.5, 1.75, CEIL1 - 0.004, (cz0 + cz1) / 2);
  downlights([[-0.4, -3.8], [-0.4, -2.7], [-0.4, -1.5], [2.4, -1.5], [0.1, 2.6], [-1.6, 1.4]], CEIL1 - 0.006);

  // Inner lining with window openings
  const wTop = WIN_Y + WIN_H / 2, wBot = WIN_Y - WIN_H / 2;
  for (const s of [-1, 1]) {
    const x = s * (CX - 0.022), L = cz1 - cz0;
    wall(0.044, wBot - Y1, L, M.creamWall, x, (Y1 + wBot) / 2, (cz0 + cz1) / 2); wall(0.044, CEIL1 - wTop, L, M.creamWall, x, (CEIL1 + wTop) / 2, (cz0 + cz1) / 2);
    let p = cz0;
    for (const [z, w] of [...SIDE_WINDOWS, [cz1, 0]]) { const e = z - w / 2; if (e - p > 0.02) wall(0.044, WIN_H, e - p, M.creamWall, x, WIN_Y, (p + e) / 2); p = z + w / 2; }
    box(0.16, 0.04, L - 0.1, X.walnut, s * (CX - 0.08), wBot - 0.02, (cz0 + cz1) / 2); panels('z', cz0 + 0.044, cz1 - 0.055, s * (CX - 0.044), -s, Y1, wBot - Y1 - 0.055, 'white', CEIL1);
    solid(x - 0.09, x + 0.12, Y1, CEIL1, cz0 - 0.08, cz1 + 0.06);
    const nm = s < 0 ? 'Port' : 'Starboard';
    SIDE_WINDOWS.forEach(([z, w], i) => { const l = `${nm} ${['Forward', 'Middle', 'Aft'][i]} Saloon Window`; I._addWindow(l, s * (CX + 0.045), WIN_Y, z, w, WIN_H, Math.PI / 2, s, 1); if (!(s < 0 && i === 2)) I._addClosableCurtain(`curtain_${nm}_${i}`, `${nm} ${['Forward', 'Middle', 'Aft'][i]} Curtains`, s * (CX - 0.1), WIN_Y + 0.02, z, w - 0.1, WIN_H, s * -Math.PI / 2); });
  }
  {
    const z = cz0 + 0.022, d0 = FRONT_DOOR.x - FRONT_DOOR.w / 2, d1 = FRONT_DOOR.x + FRONT_DOOR.w / 2, dh = 2.0;
    for (const [a, b] of [[-CX, d0], [d1, CX]]) { wall(b - a, wBot - Y1, 0.044, M.creamWall, (a + b) / 2, (Y1 + wBot) / 2, z); wall(b - a, CEIL1 - wTop, 0.044, M.creamWall, (a + b) / 2, (CEIL1 + wTop) / 2, z); solid(a, b, Y1, CEIL1, cz0 - 0.1, cz0 + 0.06); box(b - a, 0.04, 0.16, X.walnut, (a + b) / 2, wBot - 0.02, cz0 + 0.08); panels('x', Math.max(a, -CX + 0.044), Math.min(b, CX - 0.044), cz0 + 0.044, 1, Y1, wBot - Y1 - 0.055, 'white', CEIL1); }
    let p = -CX;
    const holes = [[FRONT_WINDOWS[0][0], FRONT_WINDOWS[0][1]], [FRONT_DOOR.x, FRONT_DOOR.w], [FRONT_WINDOWS[1][0], FRONT_WINDOWS[1][1]], [CX, 0]];
    for (const [x, w] of holes) { const e = x - w / 2; if (e - p > 0.02) wall(e - p, WIN_H, 0.044, M.creamWall, (p + e) / 2, WIN_Y, z); p = x + w / 2; }
    wall(FRONT_DOOR.w, CEIL1 - Y1 - dh, 0.1, M.creamWall, FRONT_DOOR.x, Y1 + dh + (CEIL1 - Y1 - dh) / 2, cz0 - 0.01);
    for (const x of [d0, d1]) box(0.06, dh, 0.16, X.walnut, x, Y1 + dh / 2, cz0 - 0.01); box(FRONT_DOOR.w + 0.06, 0.06, 0.16, X.walnut, FRONT_DOOR.x, Y1 + dh, cz0 - 0.01);
    for (const [x, w, n] of FRONT_WINDOWS) I._addWindow(n, x, WIN_Y, cz0 - 0.045, w, WIN_H, 0, -1, n.includes('Helm') ? 1 : 2);
    I._addClosableCurtain('curtain_saloon_l', 'Galley Window Curtains', FRONT_WINDOWS[0][0], WIN_Y + 0.02, cz0 + 0.12, 2.0, WIN_H, 0);
    I._addSlidingWeatherDoor('door_foredeck', 'Foredeck Door', FRONT_DOOR.x, Y1, cz0 - 0.02, FRONT_DOOR.w - 0.04, dh - 0.02);
  }
  {
    const d0 = AFT_DOOR.x - AFT_DOOR.w / 2, d1 = AFT_DOOR.x + AFT_DOOR.w / 2, dh = 2.0;
    for (const [a, b] of [[-CX, d0], [d1, CX]]) { wall(b - a, h1, 0.11, M.creamWall, (a + b) / 2, mid1, cz1, true); panels('x', Math.max(a, -CX + 0.044), Math.min(b, CX - 0.044), cz1 - 0.055, -1, Y1, WH, 'white', CEIL1); }
    wall(AFT_DOOR.w, h1 - dh, 0.11, M.creamWall, AFT_DOOR.x, Y1 + dh + (h1 - dh) / 2, cz1);
    for (const x of [d0, d1]) box(0.07, dh, 0.15, X.walnut, x, Y1 + dh / 2, cz1); box(AFT_DOOR.w + 0.07, 0.07, 0.15, X.walnut, AFT_DOOR.x, Y1 + dh, cz1);
    I._addSlidingWeatherDoor('door_cockpit', 'Aft Weather Door', AFT_DOOR.x, Y1, cz1, AFT_DOOR.w - 0.06, dh - 0.02);
  }

  // Stairwell guard on the main deck (glass, open only at the top step)
  for (const x of [STAIR1.x0 - 0.03, STAIR1.x1 + 0.03]) { box(0.02, 0.8, STAIR1.zBottom - STAIR1.zTop, M.glassPane, x, Y1 + 0.45, 0); box(0.05, 0.04, STAIR1.zBottom - STAIR1.zTop + 0.05, X.walnut, x, Y1 + 0.92, 0); solid(x - 0.025, x + 0.025, Y1, Y1 + 0.95, STAIR1.zTop, STAIR1.zBottom + 0.05); for (const z of [STAIR1.zTop, 0, STAIR1.zBottom]) cyl(0.018, 0.018, 0.92, M.brass, x, Y1 + 0.46, z); }
  box(STAIR1.x1 - STAIR1.x0, 0.8, 0.02, M.glassPane, 0.7, Y1 + 0.45, STAIR1.zBottom + 0.03); box(STAIR1.x1 - STAIR1.x0 + 0.1, 0.04, 0.05, X.walnut, 0.7, Y1 + 0.92, STAIR1.zBottom + 0.03); solid(STAIR1.x0 - 0.05, STAIR1.x1 + 0.05, Y1, Y1 + 0.95, STAIR1.zBottom + 0.005, STAIR1.zBottom + 0.055);

  // Stairs to the bridge with a panelled side, cupboards under them
  stairs(STAIR2, Y1, Y2, X.walnut);
  {
    const sh = new THREE.Shape(); sh.moveTo(STAIR2.zBottom, Y1); sh.lineTo(STAIR2.zTop + 0.4, Y1); sh.lineTo(STAIR2.zTop + 0.4, Y2 - 0.3); sh.lineTo(STAIR2.zTop, Y2 - 0.3); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false }); g.rotateY(-Math.PI / 2);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2, uv.getY(i) / 2);
    const m = new THREE.Mesh(g, X.oak); m.position.x = STAIR2.x1 + 0.06; I.group.add(m);
    solid(STAIR2.x1 + 0.005, STAIR2.x1 + 0.065, Y1, Y2 - 0.12, STAIR2.zBottom + 0.12, STAIR2.zTop + 0.45);
    solid(STAIR2.x0, STAIR2.x1, Y1, Y2 - 0.2, STAIR2.zTop + 0.04, STAIR2.zTop + 0.45);
    for (const [z, hh] of [[2.35, 1.0], [2.85, 1.4]]) { box(0.012, hh, 0.44, X.walnut, STAIR2.x1 + 0.068, Y1 + 0.08 + hh / 2, z); sph(0.018, M.brass, STAIR2.x1 + 0.085, Y1 + 0.08 + hh * 0.6, z - 0.17); }
    const r = cyl(0.016, 0.016, 2.9, M.brass, STAIR2.x1 + 0.03, (Y1 + Y2) / 2 + 0.72, 1.9); r.rotation.x = Math.PI / 2 - Math.atan2(Y2 - Y1, 2.2);
  }

  // ---------------------------------------------------------------- galley (port forward) with island
  place(I._furnGalley, [-2.18, -1.56], [-3.4, cz0 + 0.62]);
  box(1.35, 0.86, 0.56, X.walnut, -2.7, Y1 + 0.43, cz0 + 0.33); box(1.4, 0.05, 0.6, X.marble, -2.7, Y1 + 0.875, cz0 + 0.33); furn('galley_return', -3.4, -2.0, Y1, Y1 + 0.92, cz0 + 0.04, cz0 + 0.62);
  for (const dx of [-0.44, 0, 0.44]) { box(0.41, 0.66, 0.02, X.oak, -2.7 + dx, Y1 + 0.47, cz0 + 0.62); cyl(0.008, 0.008, 0.16, M.brass, -2.7 + dx, Y1 + 0.72, cz0 + 0.64, 0, Math.PI / 2); }
  cyl(0.055, 0.055, 0.2, X.graphite, -2.2, Y1 + 1.0, cz0 + 0.3); box(0.22, 0.34, 0.3, X.graphite, -2.95, Y1 + 1.07, cz0 + 0.27); box(0.16, 0.03, 0.1, M.chrome, -2.95, Y1 + 1.0, cz0 + 0.46); // coffee machine
  plant(-2.55, Y1 + 0.9, cz0 + 0.3, 0.5);
  const ix = -1.62, iz = -2.5;
  box(0.62, 0.86, 1.35, X.navyFabric, ix, Y1 + 0.43, iz).material = std({ color: 0x24405a, roughness: 0.5 }); box(0.8, 0.055, 1.55, X.marble, ix, Y1 + 0.89, iz); furn('galley_island', ix - 0.4, ix + 0.4, Y1, Y1 + 0.94, iz - 0.78, iz + 0.78);
  cyl(0.17, 0.09, 0.09, X.walnut, ix, Y1 + 0.965, iz - 0.35); for (let i = 0; i < 6; i++) sph(0.05, [X.ledRed, X.glow, X.leafLight][i % 3], ix + Math.cos(i * 1.1) * 0.08, Y1 + 1.03 + (i > 4 ? 0.05 : 0), iz - 0.35 + Math.sin(i * 1.1) * 0.08).material = std({ color: [0xc0392b, 0xe8a33d, 0x7fae4a][i % 3], roughness: 0.5 });
  box(0.34, 0.02, 0.22, X.oak, ix, Y1 + 0.93, iz + 0.3); sph(0.09, M.terracottaFabric, ix, Y1 + 0.98, iz + 0.3, 1.4, 0.7, 0.7);
  for (const z of [iz - 0.4, iz + 0.4]) { cyl(0.18, 0.17, 0.07, X.leather, ix + 0.62, Y1 + 0.67, z); cyl(0.025, 0.025, 0.62, M.brass, ix + 0.62, Y1 + 0.34, z); cyl(0.17, 0.18, 0.02, M.brass, ix + 0.62, Y1 + 0.012, z); torus(0.13, 0.01, M.brass, ix + 0.62, Y1 + 0.24, z, Math.PI / 2); solid(ix + 0.46, ix + 0.78, Y1, Y1 + 0.7, z - 0.16, z + 0.16); }

  // ---------------------------------------------------------------- dinette (port midships)
  const dz = -0.62;
  box(0.62, 0.4, 1.62, X.walnut, -3.07, Y1 + 0.2, dz); cushion(0.6, 0.14, 1.6, M.sofaFabric, -3.06, Y1 + 0.46, dz); for (let i = 0; i < 3; i++) cushion(0.14, 0.42, 0.52, M.sofaFabric, -3.3, Y1 + 0.72, dz - 0.54 + i * 0.54, 0, 0.1);
  furn('dinette_bench', -3.4, -2.76, Y1, Y1 + 0.86, dz - 0.82, dz + 0.82);
  box(0.72, 0.045, 1.2, X.oak, -2.32, Y1 + 0.74, dz); for (const z of [-0.36, 0.36]) { cyl(0.035, 0.05, 0.72, M.brass, -2.32, Y1 + 0.36, dz + z); } furn('dinette_table', -2.66, -1.98, Y1, Y1 + 0.78, dz - 0.6, dz + 0.6);
  for (const z of [-0.32, 0.32]) { cyl(0.12, 0.09, 0.015, X.white, -2.5, Y1 + 0.77, dz + z, 0, 0, 22); cyl(0.12, 0.09, 0.015, X.white, -2.14, Y1 + 0.77, dz + z, 0, 0, 22); cyl(0.03, 0.022, 0.1, M.glassPane, -2.5, Y1 + 0.81, dz + z + 0.17); }
  cyl(0.045, 0.06, 0.16, M.terracottaFabric, -2.32, Y1 + 0.84, dz); for (let i = 0; i < 6; i++) { cyl(0.003, 0.003, 0.2, X.leaf, -2.32 + Math.cos(i) * 0.03, Y1 + 0.99, dz + Math.sin(i) * 0.03, 0.15 * Math.sin(i), 0.15 * Math.cos(i)); sph(0.026, [X.blush, M.creamFabric, X.velvet][i % 3], -2.32 + Math.cos(i) * 0.06, Y1 + 1.1, dz + Math.sin(i) * 0.06); }
  diningChair(-1.68, dz - 0.32, Y1, 1); diningChair(-1.68, dz + 0.32, Y1, 1);
  I._addInteractable('dinette', 'lounge', 'E: Sit at the Dinette', -2.8, Y1 + 0.6, dz + 0.75, 1.7, { pose: 'dinette' });

  // ---------------------------------------------------------------- indoor helm (starboard forward)
  const hx = 2.2, hz = cz0 + 0.42;
  box(2.36, 0.84, 0.66, X.walnut, hx, Y1 + 0.42, hz - 0.03); furn('indoor_helm', hx - 1.2, hx + 1.22, Y1, Y1 + 1.0, cz0 + 0.04, hz + 0.33);
  { const d = box(2.4, 0.06, 0.74, X.graphite, hx, Y1 + 0.875, hz - 0.01); d.rotation.x = 0.06; const p = box(2.3, 0.3, 0.05, X.graphite, hx, Y1 + 0.98, hz - 0.16); p.rotation.x = -0.5; }
  I._softGlowMats = I._softGlowMats || [];
  { // one real chart screen, one radar, one engine page
    const mk = (map, x, w) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.24), new THREE.MeshBasicMaterial({ map, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.position.set(x, Y1 + 0.993, hz - 0.128); m.rotation.x = -0.5; m.receiveShadow = false; I.group.add(m); };
    mk(I.mapTex, hx, 0.5); mk(screenTex('radar'), hx - 0.62, 0.4); mk(screenTex('engine'), hx + 0.62, 0.4);
  }
  for (let i = 0; i < 8; i++) { box(0.032, 0.014, 0.022, i % 3 ? M.chrome : X.ledGreen, hx - 1.0 + i * 0.055, Y1 + 0.915, hz + 0.2); }
  I._addHelmControls(hx, Y1 + 0.98, hz + 0.44, hx + 0.52, Y1 + 0.9, hz + 0.18);
  sph(0.075, M.glassPane, hx + 0.96, Y1 + 0.96, hz + 0.08); sph(0.05, M.brass, hx + 0.96, Y1 + 0.95, hz + 0.08); I._addMug(hx - 0.55, Y1 + 0.91, hz + 0.18, 0x2c6373);
  I._addInteractable('indoor_helm_lever', 'lever', 'E: Push/Pull Indoor Helm Throttle (START / STOP)', hx + 0.52, Y1 + 1.05, hz + 0.3, 1.8);
  { // leather helm seat
    const sx = hx, sz = hz + 1.02;
    cyl(0.24, 0.26, 0.03, M.chrome, sx, Y1 + 0.015, sz, 0, 0, 22); cyl(0.05, 0.06, 0.44, M.chrome, sx, Y1 + 0.24, sz); cushion(0.64, 0.17, 0.56, X.leather, sx, Y1 + 0.54, sz); cushion(0.62, 0.66, 0.15, X.leather, sx, Y1 + 0.95, sz + 0.27, 0.1); cushion(0.36, 0.17, 0.12, X.leather, sx, Y1 + 1.36, sz + 0.31, 0.1);
    for (const s of [-1, 1]) cushion(0.08, 0.07, 0.42, X.leather, sx + s * 0.35, Y1 + 0.77, sz + 0.02);
    furn('helm_seat', sx - 0.38, sx + 0.38, Y1, Y1 + 1.2, sz - 0.28, sz + 0.36);
    I._addInteractable('indoor_seat', 'lounge', 'E: Sit at the Indoor Helm', sx, Y1 + 0.75, sz, 1.6, { pose: 'helmSeat' });
  }

  // ---------------------------------------------------------------- saloon (starboard midships and aft)
  place(I._furnWorkbench, [2.18, -1.54], [3.4, -2.3]);
  place(I._furnBookshelf, [2.17, -0.35], [3.4, -0.95]);
  place(I._furnSofa, [2.18, 0.66], [3.38, 1.15]);
  wall(1.75, 0.014, 2.3, M.navyRug, 2.2, Y1 + 0.013, 1.2);
  // Item 6: small coffee table in front of the sofa
  const tx = 2.12, tz = 1.15;
  cushion(0.5, 0.05, 0.86, X.walnut, tx, Y1 + 0.4, tz); box(0.4, 0.02, 0.74, X.oak, tx, Y1 + 0.17, tz); for (const a of [-0.2, 0.2]) for (const b of [-0.36, 0.36]) cyl(0.016, 0.012, 0.39, M.brass, tx + a, Y1 + 0.195, tz + b);
  furn('coffee_table', tx - 0.25, tx + 0.25, Y1, Y1 + 0.43, tz - 0.43, tz + 0.43); tray(tx, Y1 + 0.425, tz - 0.12); box(0.17, 0.02, 0.24, X.navyFabric, tx + 0.02, Y1 + 0.436, tz + 0.24); box(0.16, 0.018, 0.22, M.terracottaFabric, tx + 0.02, Y1 + 0.455, tz + 0.24).rotation.y = 0.25; box(0.2, 0.03, 0.26, X.paper, tx, Y1 + 0.196, tz - 0.1);
  place(I._furnTv, [1.48, 1.8], [2.72, cz1 - 0.08]);
  place(I._furnGuitar, [0.86, 1.62], [-1.15, cz1 - 0.24]);
  place(I._furnDogBed, [-0.46, 1.26], [-1.95, 2.55]);
  for (const [cy, col] of [[Y1 + 1.6, 0xf8f4e8], [Y1 + 1.3, 0xe8eff5]]) { cyl(0.105, 0.115, 0.034, M.brass, -1.15, cy, cz1 - 0.075, Math.PI / 2, 0, 22); cyl(0.086, 0.086, 0.036, std({ color: col, roughness: 0.45 }), -1.15, cy, cz1 - 0.077, Math.PI / 2, 0, 22); box(0.008, 0.06, 0.004, X.graphite, -1.15, cy + 0.025, cz1 - 0.098); box(0.045, 0.008, 0.004, X.graphite, -1.13, cy, cz1 - 0.098); }
  plant(1.45, Y1, cz1 - 0.3, 0.9, true);
  // Slim floor lamp beside the sofa
  cyl(0.14, 0.15, 0.025, M.brass, 3.12, Y1 + 0.013, 0.28); cyl(0.012, 0.012, 1.5, M.brass, 3.12, Y1 + 0.76, 0.28); cyl(0.1, 0.17, 0.22, X.paper, 3.12, Y1 + 1.58, 0.28);
  // Glass-front drinks cabinet aft of the stairs
  I._addFramedArt(CX - 0.05, Y1 + 1.4, 2.55, 0.74, 0.5, -Math.PI / 2, makePaintingTex('#254e6b', '#f5c48c', '#17405a', '#fff3c4'));

  // ---------------------------------------------------------------- aft patio
  place(I._furnPlanters, [0, 2.2], [0, cz1 + 0.34]);
  place(I._furnDeckRadio, [-1.32, 1.93], [-1.75, cz1 + 0.06]);
  place(I._furnAftSofa, [-0.78, 3.72], [-1.75, DECK.aftZ - 0.3]);
  place(I._furnBbq, [1.62, 3.66], [3.55, DECK.aftZ - 0.35]);
  place(I._furnRod, [-1.92, 3.78], [-3.7, DECK.aftZ - 0.06]);
  place(I._furnSwimGate, [0.75, 3.86], [0.75, DECK.aftZ + 0.02]);
  sofa(-3.72, 6.35, Y1, 2.1, 3, X.deckCushion, { name: 'patio_lounge', base: M.teakFloor, accent: X.navyFabric });
  I._addInteractable('patio_lounge', 'lounge', 'E: Relax in the Patio Lounge', -3.25, Y1 + 0.6, 6.35, 1.9, { pose: 'patioLounge' });
  armchair(-1.95, 5.15, Y1, 2, X.deckCushion, 'patio_chair');
  // Fire-bowl table
  cyl(0.5, 0.42, 0.34, X.graphite, -2.35, Y1 + 0.17, 6.5, 0, 0, 28); cyl(0.54, 0.54, 0.035, X.marble, -2.35, Y1 + 0.36, 6.5, 0, 0, 30); cyl(0.2, 0.2, 0.02, X.rubber, -2.35, Y1 + 0.378, 6.5, 0, 0, 20); I._addFlames(-2.35, Y1 + 0.385, 6.5, 0.3, 0.34, true); furn('fire_table', -2.8, -1.9, Y1, Y1 + 0.4, 6.05, 6.95);
  wall(2.6, 0.014, 2.7, std({ map: makeHerringboneCarpetTex('#d9cdb6', '#8fa5ad', 4, 4), roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), -2.5, Y1 + 0.012, 6.35);
  // Outdoor dining for four
  roundTable(2.35, 5.75, Y1, 0.62, 0.74, M.teakFloor, 'patio_table');
  diningChair(2.35, 4.85, Y1, 2, X.navyFabric); diningChair(2.35, 6.65, Y1, 0, X.navyFabric); diningChair(1.45, 5.75, Y1, 3, X.navyFabric); diningChair(3.25, 5.75, Y1, 1, X.navyFabric);
  tray(2.35, Y1 + 0.765, 5.75); cyl(0.09, 0.07, 0.11, X.walnut, 2.62, Y1 + 0.82, 5.95);
  plant(-3.9, Y1, 7.95, 1.1, true); plant(3.9, Y1, 4.2 + 0.1, 1.0, true); solid(3.75, 4.05, Y1, Y1 + 0.5, 4.15, 4.45);
  // Slim posts holding up the bridge overhang, string lights between them
  for (const s of [-1, 1]) { cyl(0.05, 0.05, Y2 - Y1 - 0.1, X.gelcoat, s * 3.3, (Y1 + Y2) / 2 - 0.05, 5.55); solid(s * 3.3 - 0.06, s * 3.3 + 0.06, Y1, Y2, 5.49, 5.61); }
  for (let i = 0; i <= 12; i++) sph(0.026, X.glow, -3.2 + i * 0.533, Y2 - 0.3 - Math.abs(Math.sin(i * Math.PI / 4)) * 0.12, 5.55);
  downlights([[-2.4, 4.4], [0, 4.4], [2.4, 4.4]], Y2 - 0.2);

  // ---------------------------------------------------------------- side decks + foredeck lounge
  for (const s of [-1, 1]) for (const z of [-3.6, -1.4, 0.8, 3.0]) { box(0.02, 0.05, 0.16, X.glow, s * (CX + 0.1), Y1 + 0.16, z); }
  sofa(-2.35, -6.1, Y1, 1.7, 3, X.deckCushion, { name: 'foredeck_sofa_p', base: M.teakFloor, accent: X.navyFabric });
  sofa(2.35, -6.1, Y1, 1.7, 1, X.deckCushion, { name: 'foredeck_sofa_s', base: M.teakFloor, accent: M.terracottaFabric });
  I._addInteractable('foredeck_lounge_p', 'lounge', 'E: Relax in the Foredeck Lounge (Port)', -1.95, Y1 + 0.6, -6.1, 1.7, { pose: 'foreSofaP' });
  I._addInteractable('foredeck_lounge_s', 'lounge', 'E: Relax in the Foredeck Lounge (Starboard)', 1.95, Y1 + 0.6, -6.1, 1.7, { pose: 'foreSofaS' });
  cushion(0.86, 0.06, 1.0, M.teakFloor, 0, Y1 + 0.4, -6.15); for (const a of [-0.34, 0.34]) for (const b of [-0.4, 0.4]) cyl(0.022, 0.018, 0.38, M.chrome, a, Y1 + 0.19, -6.15 + b); furn('foredeck_table', -0.43, 0.43, Y1, Y1 + 0.44, -6.65, -5.65); tray(0, Y1 + 0.43, -6.05);
  // Twin sun pads at the bow
  for (const s of [-1, 1]) { box(0.9, 0.16, 1.45, M.teakFloor, s * 0.62, Y1 + 0.08, -7.75); cushion(0.88, 0.13, 1.42, X.deckCushion, s * 0.62, Y1 + 0.22, -7.75); cushion(0.8, 0.12, 0.3, X.navyFabric, s * 0.62, Y1 + 0.32, -7.2); }
  furn('sun_pads', -1.1, 1.1, Y1, Y1 + 0.4, -8.48, -7.02);
  I._addInteractable('sun_pad', 'lounge', 'E: Lie Back on the Bow Sun Pad', 0.62, Y1 + 0.5, -7.1, 1.7, { pose: 'sunPad' });
  // Anchor windlass and cleats at the very front
  cyl(0.11, 0.13, 0.2, M.chrome, 0, Y1 + 0.1, -8.75); cyl(0.07, 0.07, 0.3, M.chrome, 0, Y1 + 0.2, -8.75, 0, Math.PI / 2); solid(-0.16, 0.16, Y1, Y1 + 0.35, -8.9, -8.6);
  plant(-3.0, Y1, cz0 - 0.35, 0.8); plant(3.0, Y1, cz0 - 0.35, 0.8); for (const s of [-1, 1]) solid(s * 3 - 0.13, s * 3 + 0.13, Y1, Y1 + 0.4, cz0 - 0.48, cz0 - 0.22);

  // =====================================================================================================
  // BRIDGE (open air)
  // =====================================================================================================
  const hatch = { x0: STAIR2.x0 - 0.02, x1: STAIR2.x1 + 0.02, z0: STAIR2.zBottom - 0.2, z1: STAIR2.zTop + 0.08 };
  {
    const f = (x0, x1, z0, z1) => { if (x1 - x0 > 0.02) wall(x1 - x0, 0.05, z1 - z0, X.deck, (x0 + x1) / 2, Y2 - 0.025, (z0 + z1) / 2); };
    f(-FLY.halfX, FLY.halfX, FLY.z0, hatch.z0); f(-FLY.halfX, FLY.halfX, hatch.z1, FLY.z1); f(-FLY.halfX, hatch.x0, hatch.z0, hatch.z1); f(hatch.x1, FLY.halfX, hatch.z0, hatch.z1);
  }
  {
    // Raised lip round the opening: the shut hatch sits on it, so no daylight shows under its edge
    for (const x of [hatch.x0 - 0.004, hatch.x1 + 0.004]) box(0.008, 0.016, hatch.z1 - hatch.z0 + 0.016, X.walnut, x, Y2 + 0.008, (hatch.z0 + hatch.z1) / 2);
    for (const z of [hatch.z0 - 0.004, hatch.z1 + 0.004]) box(hatch.x1 - hatch.x0, 0.016, 0.008, X.walnut, (hatch.x0 + hatch.x1) / 2, Y2 + 0.008, z);
    // Item 9: weatherproof hatch over the stairs. It starts closed and only the player opens it.
    const w = hatch.x1 - hatch.x0, d = hatch.z1 - hatch.z0, zc = (hatch.z0 + hatch.z1) / 2;
    const pv = new THREE.Group(); pv.position.set(hatch.x0, Y2 + 0.02, zc); pv.userData.noMerge = true;
    const part = (bw, bh, bd, m, x, y, z = 0) => { const q = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), m); q.position.set(x, y, z); pv.add(q); return q; };
    part(w, 0.06, d, X.gelcoat, w / 2, 0.03); part(w + 0.02, 0.018, d + 0.02, M.darkMetal, w / 2, 0.004); part(w * 0.62, 0.066, d * 0.62, M.windowTint, w / 2, 0.034); part(0.02, 0.05, 0.3, M.brass, w - 0.1, 0.09); part(0.02, 0.05, 0.3, M.brass, w - 0.1, -0.03);
    for (const z of [-0.4, 0.4]) part(w - 0.1, 0.014, 0.05, M.chrome, w / 2, 0.066, z * d);
    // Lined underside, so it looks finished from the stairs instead of a black hole
    const lining = std({ color: 0xf1e8d8, roughness: 0.8, emissive: 0x6b5a44, emissiveIntensity: 0.32 });
    part(w * 0.98, 0.012, d * 0.18, lining, w / 2, -0.012, -d * 0.4); part(w * 0.98, 0.012, d * 0.18, lining, w / 2, -0.012, d * 0.4);
    part(w * 0.18, 0.012, d * 0.64, lining, w * 0.1, -0.012); part(w * 0.18, 0.012, d * 0.64, lining, w * 0.9, -0.012);
    for (const z of [-0.3, 0, 0.3]) part(w * 0.64, 0.014, 0.03, X.walnut, w / 2, -0.013, z * d);
    part(w * 0.62, 0.004, d * 0.64, std({ color: 0x31475a, roughness: 0.15, metalness: 0.2, emissive: 0x1c2c3a, emissiveIntensity: 0.6 }), w / 2, -0.007);
    I.group.add(pv);
    const col = { minX: hatch.x0, maxX: hatch.x1, minY: Y2 - 0.05, maxY: Y2 + 0.4, minZ: hatch.z0, maxZ: hatch.z1, active: true };
    const stop = { minX: STAIR2.x0, maxX: STAIR2.x1, minY: Y1, maxY: Y2 + 0.1, minZ: STAIR2.zBottom + 0.78, maxZ: STAIR2.zTop, active: true }; // head-height limit while it is shut
    I.colliders.push(col, stop);
    I.doors.door_bridge_hatch = { kind: 'hatch', pivot: pv, collider: col, stop, open: false, rotClosed: 0, rotOpen: 1.6, curRot: 0 };
    const lbl = () => (I.doors.door_bridge_hatch.open ? 'E: Close Weatherproof Bridge Hatch' : 'E: Open Weatherproof Bridge Hatch');
    I._addInteractable('int_bridge_hatch_top', 'door', lbl, hatch.x1 + 0.05, Y2 + 0.62, zc + 0.6, 2.0, { name: 'door_bridge_hatch' });
    I._addInteractable('int_bridge_hatch_bot', 'door', lbl, -2.93, Y1 + 1.75, STAIR2.zBottom + 0.5, 2.1, { name: 'door_bridge_hatch' });
    // Guard rail round the opening (open at the top step)
    I._addInteriorRailing(hatch.x1 + 0.04, hatch.z0, hatch.x1 + 0.04, hatch.z1, Y2, 0.92, 4); I._addInteriorRailing(hatch.x0, hatch.z0 - 0.04, hatch.x1 + 0.04, hatch.z0 - 0.04, Y2, 0.92, 2);
    solid(hatch.x1 + 0.01, hatch.x1 + 0.07, Y2, Y2 + 0.95, hatch.z0, hatch.z1); solid(hatch.x0, hatch.x1 + 0.07, Y2, Y2 + 0.95, hatch.z0 - 0.07, hatch.z0 - 0.01);
  }
  place(I._furnBridgeHelm, [0, -1.46], [0, FLY.z0 + 0.14]);
  place(I._furnChart, [-1.48, -0.22], [-3.3, -1.75]);
  place(I._furnBridgeBench, [1.52, 0.42], [3.36, -0.7]);
  sofa(1.75, 1.05, Y2, 1.9, 0, X.deckCushion, { name: 'bridge_sofa', base: M.teakFloor, accent: X.navyFabric, throwOn: false });
  roundTable(1.85, -0.35, Y2, 0.42, 0.42, M.teakFloor, 'bridge_table'); tray(1.85, Y2 + 0.445, -0.35);
  I._addInteractable('bridge_sofa', 'lounge', 'E: Relax on the Bridge Sofa', 1.75, Y2 + 0.6, 0.6, 1.8, { pose: 'bridgeSofa' });
  place(I._furnLounger, [0.96, 2.16], [2.85, 3.4]);
  place(I._furnLounger, [0.96, 2.16], [1.95, 3.4], { ids: { id: 'fly_lounger_2', pose: 'roofLounger2' } });
  place(I._furnDeckChair, [-0.18, 2.52], [0.6, 5.0]);
  { // hot tub
    const x = -1.35, z = 4.76, r = 0.84;
    cyl(r, r, 0.62, M.darkTeak, x, Y2 + 0.31, z, 0, 0, 32); torus(r - 0.06, 0.075, X.gelcoat, x, Y2 + 0.64, z, Math.PI / 2); const w = add(new THREE.Mesh(new THREE.CircleGeometry(r - 0.11, 40).rotateX(-Math.PI / 2), X.poolWater), x, Y2 + 0.605, z); w.userData.noMerge = true; I.tubWater = X.poolWater;
    for (let i = 0; i < 18; i++) box(0.012, 0.58, 0.02, X.walnut, x + Math.cos(i / 18 * 6.283) * (r + 0.002), Y2 + 0.31, z + Math.sin(i / 18 * 6.283) * (r + 0.002)).rotation.y = -i / 18 * 6.283;
    for (const a of [0.4, 2.2, 4.0]) sph(0.09, X.navyFabric, x + Math.cos(a) * (r - 0.08), Y2 + 0.72, z + Math.sin(a) * (r - 0.08), 1.5, 0.7, 1);
    box(0.5, 0.26, 0.34, M.teakFloor, x + r + 0.22, Y2 + 0.13, z); furn('hot_tub', x - r, x + r, Y2, Y2 + 0.72, z - r, z + r); solid(x + r, x + r + 0.46, Y2, Y2 + 0.3, z - 0.17, z + 0.17);
    I._addInteractable('hot_tub', 'lounge', 'E: Soak in the Hot Tub', x + 0.7, Y2 + 0.7, z - 0.3, 1.8, { pose: 'hotTub' });
  }
  { // wet bar
    box(0.52, 0.9, 1.5, X.gelcoat, -0.95, Y2 + 0.45, 1.9); box(0.6, 0.045, 1.6, X.marble, -0.95, Y2 + 0.92, 1.9); furn('bridge_bar', -1.25, -0.65, Y2, Y2 + 0.98, 1.1, 2.7);
    cyl(0.1, 0.07, 0.1, M.chrome, -0.95, Y2 + 0.99, 1.5); for (let i = 0; i < 3; i++) cyl(0.028, 0.03, 0.2, [X.leaf, M.glassPane, X.leather][i], -1.02 + (i % 2) * 0.1, Y2 + 1.04, 1.95 + i * 0.1);
    for (const z of [1.55, 2.2]) { cyl(0.17, 0.16, 0.06, X.navyFabric, -0.42, Y2 + 0.68, z); cyl(0.025, 0.025, 0.64, M.chrome, -0.42, Y2 + 0.33, z); cyl(0.16, 0.17, 0.02, M.chrome, -0.42, Y2 + 0.012, z); solid(-0.57, -0.27, Y2, Y2 + 0.7, z - 0.15, z + 0.15); }
  }
  const B = FLY.halfX - 0.03;
  I._addInteriorRailing(-B, FLY.z0 + 1.4, -B, FLY.z1 - 0.03, Y2, 0.98, 8); I._addInteriorRailing(B, FLY.z0 + 1.4, B, FLY.z1 - 0.03, Y2, 0.98, 8); I._addInteriorRailing(-B, FLY.z1 - 0.03, B, FLY.z1 - 0.03, Y2, 0.98, 7);
  for (const s of [-1, 1]) box(0.024, 0.72, FLY.z1 - FLY.z0 - 1.45, M.glassPane, s * (B - 0.02), Y2 + 0.45, (FLY.z1 + FLY.z0 + 1.4) / 2);
  box(B * 2 - 0.06, 0.72, 0.024, M.glassPane, 0, Y2 + 0.45, FLY.z1 - 0.055);
  plant(3.1, Y2, 5.3, 0.95, true); plant(-3.1, Y2, 5.35, 0.95, true); plant(3.12, Y2, 0.75, 0.8); for (const [x, z] of [[3.1, 5.3], [-3.1, 5.35], [3.12, 0.75]]) solid(x - 0.14, x + 0.14, Y2, Y2 + 0.5, z - 0.14, z + 0.14);
  for (let i = 0; i <= 14; i++) sph(0.026, X.glow, -3.3 + i * 0.471, Y2 + 1.95 - Math.abs(Math.sin(i * Math.PI / 7)) * 0.2, 5.6);
  for (const s of [-1, 1]) cyl(0.022, 0.022, 2.0, M.chrome, s * 3.36, Y2 + 1.0, 5.6);

  // =====================================================================================================
  // OUTSIDE RAILS on the main deck (stern has the swim gate opening)
  // =====================================================================================================
  const rail = (x0, z0, x1, z1, posts) => { I._addInteriorRailing(x0, z0, x1, z1, Y1, 0.98, posts); };
  const rx = DECK.halfX - 0.01;
  for (const s of [-1, 1]) { rail(s * rx, DECK.taperZ, s * rx, DECK.aftZ, 12); rail(s * rx, DECK.taperZ, s * (DECK.bowHalfX - 0.01), DECK.foreZ + 0.02, 3); }
  rail(-DECK.bowHalfX, DECK.foreZ + 0.02, DECK.bowHalfX, DECK.foreZ + 0.02, 3);
  rail(-rx, DECK.aftZ, 0.33, DECK.aftZ, 5); rail(1.17, DECK.aftZ, rx, DECK.aftZ, 3);
  solid(-DECK.halfX, 0.34, Y1, Y1 + 1.0, DECK.aftZ - 0.05, DECK.aftZ + 0.1); solid(1.16, DECK.halfX, Y1, Y1 + 1.0, DECK.aftZ - 0.05, DECK.aftZ + 0.1);

  buildDetails(I, { ...H, lower });

  // =====================================================================================================
  // LIGHTS
  // =====================================================================================================
  lower(() => {
    I._addWallSconce(-4.36, Y0 + 1.3, -2.1, 1.35, 4.6, 'bedroom', 'Master Bedroom');
    I._addWarmPendant(-2.3, CEIL0, -0.6, 1.4, 5.0, 'bedroom', 'Master Bedroom');
    I._addWarmPendant(-2.9, CEIL0, 1.7, 1.5, 4.8, 'wetroom', 'Wet Room');
    I._addWarmPendant(-0.45, CEIL0, -1.2, 1.2, 4.4, 'hallway', 'Below-Deck Hallway');
    I._addWarmPendant(0.1, CEIL0, 2.9, 1.5, 5.4, 'hallway', 'Below-Deck Hallway');
    I._addWarmPendant(-3.1, CEIL0, 3.95, 1.3, 4.2, 'hallway', 'Reading Nook');
    I._addWarmPendant(2.85, CEIL0, 3.3, 1.6, 5.0, 'storage', 'Storage & Provisions');
    I._addWarmPendant(2.8, CEIL0, 1.0, 1.15, 5.2, 'cinema', 'Entertainment Room', 0xb08cff);
    I._addWarmPendant(2.8, CEIL0, -1.5, 0.85, 4.4, 'cinema', 'Entertainment Room', 0x7fb0ff);
    I._addWarmPendant(-2.7, CEIL0 - 0.04, -4.85, 1.7, 6.0, 'suite', 'Grand Suite Lounge');
    I._addWarmPendant(1.75, CEIL0 - 0.04, -4.6, 1.5, 5.8, 'suite', 'Grand Suite');
    I._addWarmPendant(-1.3, CEIL0, 5.8, 1.7, 6.0, 'engine', 'Engine Room', 0xe8f1ff);
    I._addWarmPendant(1.3, CEIL0, 5.8, 1.7, 6.0, 'engine', 'Engine Room', 0xe8f1ff);
  });
  I._addWarmPendant(-1.62, CEIL1, -2.85, 1.5, 5.6, 'saloon', 'Galley'); I._addWarmPendant(-1.62, CEIL1, -2.15, 0.7, 3.6, 'saloon', 'Galley');
  I._addWarmPendant(-2.32, CEIL1, -0.62, 1.4, 5.0, 'saloon', 'Dinette');
  I._addWarmPendant(2.12, CEIL1, 1.15, 1.75, 6.4, 'saloon', 'Main Saloon');
  I._addWarmPendant(2.2, CEIL1, -3.0, 0.95, 4.6, 'saloon', 'Indoor Helm');
  I._addWarmPendant(-2.4, Y2 - 0.12, 5.2, 1.5, 6.4, 'cockpit', 'Aft Deck'); I._addWarmPendant(2.35, Y2 - 0.12, 5.3, 1.4, 6.0, 'cockpit', 'Aft Deck');
  I._addDeckLamp(-1.45, Y1 + 0.5, -4.6, 1.3, 6.5, 'foredeck', 'Foredeck Lounge');
  I._addDeckLamp(2.6, Y2 + 0.5, -2.3, 0.9, 5.0, 'bridge', 'Bridge'); I._addDeckLamp(-0.15, Y2 + 0.5, 5.35, 1.0, 6.0, 'bridge', 'Bridge');
  void deckHalfX;
}

function screenTex(kind) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 154; const x = c.getContext('2d');
  x.fillStyle = '#061722'; x.fillRect(0, 0, 256, 154); x.font = 'bold 13px monospace';
  if (kind === 'radar') {
    x.strokeStyle = 'rgba(80,230,160,.55)'; for (const r of [22, 44, 66]) { x.beginPath(); x.arc(128, 80, r, 0, 7); x.stroke(); }
    x.beginPath(); x.moveTo(62, 80); x.lineTo(194, 80); x.moveTo(128, 14); x.lineTo(128, 146); x.stroke();
    const g = x.createRadialGradient(128, 80, 2, 128, 80, 66); g.addColorStop(0, 'rgba(90,255,170,.6)'); g.addColorStop(1, 'rgba(90,255,170,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(128, 80); x.arc(128, 80, 66, -1.5, -0.7); x.fill();
    x.fillStyle = '#9dffd0'; for (const [a, b] of [[150, 44], [96, 60], [170, 100]]) { x.beginPath(); x.arc(a, b, 3, 0, 7); x.fill(); } x.fillText('RADAR 6nm', 6, 16);
  } else {
    x.fillStyle = '#8fd3ff'; x.fillText('ENGINES', 8, 18);
    for (let i = 0; i < 2; i++) { const cx = 70 + i * 116; x.strokeStyle = '#27445a'; x.lineWidth = 9; x.beginPath(); x.arc(cx, 84, 36, 2.4, 7.0); x.stroke(); x.strokeStyle = '#48e08a'; x.beginPath(); x.arc(cx, 84, 36, 2.4, 5.2); x.stroke(); x.fillStyle = '#eaf6ff'; x.fillText('1850', cx - 16, 88); x.fillStyle = '#7fa4bd'; x.fillText(i ? 'STBD' : 'PORT', cx - 16, 136); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
