import * as THREE from 'three';
import { LOWER_FLOOR_Y as Y, LOW } from './dims.js?v=20261222142838';
import { makePuffSprite } from './tank.js?v=20261222142838';
import { makeMetroTiles, makeStoneTiles } from '../graphics/surfaces.js?v=20261222142838';
import { loft, makeWaterMaterial, makeSpray, makeFoam } from './effects.js?v=20261222142838';

// r30: the bathroom. Bath under the porthole, walk-in shower, toilet, wide basin with a lit mirror, heated towel rail.
export const BATH = { x: -4.0, z: 1.79, hw: 0.39, hd: 0.83, h: 0.57, full: 0.42, empty: 0.15 };

export function buildWetRoom(I, H) {
  const { M, X, std, box, wall, cyl, sph, torus, add, furn, solid, plant } = H;
  const x0 = -LOW.halfX + 0.046, x1 = LOW.corrX0 - 0.036, z0 = LOW.bedZ + 0.036, z1 = LOW.wetZ - 0.036, top = 2.43, W = x1 - x0, D = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const T = makeMetroTiles(), S = makeStoneTiles();
  const tile = std({ map: T.map, normalMap: T.normal, normalScale: new THREE.Vector2(0.6, 0.6), color: 0xf4f6f2, roughness: 0.16, metalness: 0.02, envMapIntensity: 0.8 });
  const sage = std({ map: T.map, normalMap: T.normal, normalScale: new THREE.Vector2(0.6, 0.6), color: 0x9fbfb4, roughness: 0.16, metalness: 0.02, envMapIntensity: 0.8 });
  const stone = std({ map: S.map, normalMap: S.normal, normalScale: new THREE.Vector2(0.5, 0.5), color: 0xe4ebe8, roughness: 0.34 });
  const enamel = new THREE.MeshPhysicalMaterial({ color: 0xfbfbf8, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.06, side: THREE.DoubleSide });
  const chrome = M.chrome, brass = M.brass;
  // A flat tiled panel whose tiles keep their real size (6 rows to 45 cm)
  const panel = (w, h, d, m, x, y, z) => {
    const b = wall(w, h, d, m, x, y, z), uv = b.geometry.attributes.uv, n = b.geometry.attributes.normal, p = b.geometry.attributes.position;
    for (let i = 0; i < uv.count; i++) { const ax = Math.abs(n.getX(i)) > 0.5, ay = Math.abs(n.getY(i)) > 0.5; uv.setXY(i, (ax ? p.getZ(i) + z : p.getX(i) + x) / 0.6, (ay ? p.getZ(i) + z : p.getY(i) + y - Y) / 0.6); }
    return b;
  };

  // ---- floor and tiled walls
  { const f = wall(W, 0.02, D, stone, cx, Y + 0.012, cz), uv = f.geometry.attributes.uv, p = f.geometry.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 1.2, p.getZ(i) / 1.2); }
  const t = 0.012, half = 1.2, cap = 0.03;
  const low = (ax, a, b, at, m = tile) => { // half-height tiles with a rounded rail on top
    const c = (a + b) / 2, L = b - a;
    if (ax === 'x') { panel(L, half, t, m, c, Y + half / 2, at); box(L, cap, t + 0.012, X.white, c, Y + half + cap / 2, at); }
    else { panel(t, half, L, m, at, Y + half / 2, c); box(t + 0.012, cap, L, X.white, at, Y + half + cap / 2, c); }
  };
  const sx0 = -1.98; // the shower takes the forward corner beside the door
  low('x', x0, sx0, z0 + t / 2); low('x', x0, x1, z1 - t / 2); low('z', z0, z1, x0 + t / 2); low('z', 2.5, z1, x1 - t / 2); low('z', 1.71, 1.72, x1 - t / 2);
  const hh = top - Y - 0.02;
  panel(x1 - sx0, hh, t, sage, (x1 + sx0) / 2, Y + hh / 2, z0 + t / 2); panel(t, hh, 1.7 - z0, sage, x1 - t / 2, Y + hh / 2, (1.7 + z0) / 2);
  box(0.014, hh, 0.02, chrome, sx0, Y + hh / 2, z0 + 0.01);

  // ---- bath
  {
    const { x, z, hw, hd, h } = BATH;
    const shell = new THREE.Mesh(loft([[hw * 0.78, hd * 0.88, 0.27, 0.02], [hw * 0.82, hd * 0.9, 0.29, 0.05], [hw * 0.93, hd * 0.965, 0.33, 0.34], [hw * 0.97, hd * 0.985, 0.345, h - 0.05], [hw, hd, 0.355, h - 0.028], [hw + 0.004, hd + 0.004, 0.36, h - 0.012], [hw - 0.006, hd - 0.006, 0.35, h], [hw - 0.03, hd - 0.03, 0.33, h + 0.002], [hw - 0.05, hd - 0.05, 0.31, h - 0.012], [hw - 0.06, hd - 0.065, 0.3, h - 0.06], [hw - 0.085, hd - 0.11, 0.28, 0.28], [hw - 0.13, hd - 0.2, 0.24, 0.13], [hw - 0.19, hd - 0.29, 0.18, 0.1]], 10), enamel);
    shell.castShadow = shell.receiveShadow = true; add(shell, x, Y, z);
    cyl(0.026, 0.026, 0.006, chrome, x, Y + 0.105, z + 0.3); torus(0.03, 0.005, chrome, x, Y + 0.108, z + 0.3, Math.PI / 2); // plug
    cyl(0.024, 0.024, 0.01, chrome, x, Y + 0.43, z + hd - 0.078, Math.PI / 2 - 0.12); // overflow
    furn('bath_tub', x0, x + hw, Y, Y + h + 0.02, z - hd, z1);
    // Tiled ledge at the tap end, with the taps on it
    const lz = (z + hd + z1) / 2 + 0.005, ld = z1 - (z + hd) + 0.03, lh = h + 0.05, lw = x + hw + 0.01 - x0, lx = x0 + lw / 2;
    panel(lw, lh, ld, tile, lx, Y + lh / 2, lz + 0.01); box(lw + 0.02, 0.03, ld + 0.03, X.marble, lx + 0.005, Y + lh + 0.015, lz - 0.004);
    const ty = Y + lh + 0.03, tz = lz - 0.01;
    cyl(0.024, 0.028, 0.02, brass, x, ty + 0.01, tz); cyl(0.014, 0.014, 0.2, brass, x, ty + 0.11, tz);
    { const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0.2, 0), new THREE.Vector3(0, 0.29, -0.06), new THREE.Vector3(0, 0.19, -0.22)), g = new THREE.TubeGeometry(c, 14, 0.014, 10); add(new THREE.Mesh(g, brass), x, ty, tz); cyl(0.017, 0.017, 0.02, brass, x, ty + 0.182, tz - 0.222, 0.4); }
    for (const s of [-1, 1]) { cyl(0.02, 0.024, 0.05, brass, x + s * 0.13, ty + 0.025, tz); box(0.09, 0.014, 0.016, brass, x + s * 0.13, ty + 0.062, tz); box(0.016, 0.014, 0.09, brass, x + s * 0.13, ty + 0.062, tz); sph(0.008, s < 0 ? X.ledRed : X.glowBlue, x + s * 0.13, ty + 0.072, tz); }
    // Candles, plant and bottles on the ledge
    for (const [dx, ch, r] of [[-0.31, 0.09, 0.024], [-0.25, 0.06, 0.028]]) { cyl(r, r, ch, X.paper, x + dx, ty + ch / 2, tz + 0.03); sph(0.007, X.glow, x + dx, ty + ch + 0.012, tz + 0.03, 1, 1.9, 1); }
    plant(x + 0.3, ty, tz + 0.02, 0.42);
    // Bamboo tray across the bath with a book, a glass and a sponge
    const by = Y + h + 0.012; for (const s of [-1, 1]) box(hw * 2 + 0.03, 0.016, 0.022, X.oak, x, by, z - 0.02 + s * 0.075); for (let i = 0; i < 6; i++) box(0.075, 0.012, 0.19, X.oak, x - 0.24 + i * 0.096, by + 0.013, z - 0.02);
    box(0.12, 0.024, 0.16, X.navyFabric, x - 0.16, by + 0.031, z - 0.02).rotation.y = 0.2; box(0.112, 0.018, 0.152, X.paper, x - 0.158, by + 0.032, z - 0.02).rotation.y = 0.2; cyl(0.026, 0.017, 0.07, M.glassPane, x + 0.06, by + 0.054, z - 0.01); H.cushion(0.1, 0.045, 0.07, X.glowSponge, x + 0.2, by + 0.042, z - 0.02);
    // Head cushion and a towel over the side
    H.cushion(0.28, 0.16, 0.07, X.white, x, Y + h - 0.02, z - hd + 0.085, -0.35);
    box(0.012, 0.36, 0.3, X.blush, x + hw + 0.012, Y + h - 0.16, z - 0.42); box(0.1, 0.012, 0.3, X.blush, x + hw - 0.035, Y + h + 0.014, z - 0.42);

    // Water, foam, running tap and steam (moved in I._updateWater)
    const wm = makeWaterMaterial({ color: 0x9fdde4, opacity: 0.55 });
    const shape = loft([[hw - 0.066, hd - 0.075, 0.3, 0]], 10), water = new THREE.Mesh(shape, wm); water.userData.noMerge = true; add(water, x, Y + BATH.empty, z); water.visible = false;
    // Fine foam: hundreds of small bubbles, heaped at the tap end and thinning out towards you
    const N = 620, rnd = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
    const foam = makeFoam(N, (i) => {
      const a = i * 2.399, r = Math.sqrt((i + 0.5) / N), heap = Math.max(0, 1 - r * 1.05);
      const fx = Math.cos(a) * r * (hw - 0.085), fz = 0.2 + Math.sin(a) * r * 0.5;
      return [fx, fz, 0.007 + rnd(i, 1) ** 3 * 0.016, 0.002 + heap * 0.05 * (0.55 + 0.45 * Math.sin(fx * 13 + 1) * Math.cos(fz * 11)) * (0.6 + rnd(i, 2) * 0.5)];
    });
    add(foam, x, Y + BATH.empty, z); foam.visible = false;
    const stream = cyl(0.0075, 0.0105, 1, std({ color: 0xdff4ff, transparent: true, opacity: 0.55, roughness: 0.05 }), x, Y + 0.5, tz - 0.232, 0, 0, 8); stream.userData.noMerge = true; stream.visible = false;
    const steam = []; for (let i = 0; i < 7; i++) { const s = makePuffSprite(0xffffff, 0.5, 0); s.userData.noMerge = true; s.material.depthTest = false; s.renderOrder = 8; /* soft puffs, never cut off by the tray */ s.visible = false; add(s, x, Y + 0.7, z); steam.push(s); }
    I.bath = { water, foam, stream, steam, fill: 0, tapY: ty + 0.175 };
    I._addInteractable('bath_tub', 'bath', 'E: Run a Warm Bath & Soak', x + 0.42, Y + 0.62, z - 0.05, 1.75, { pose: 'bath' });
  }

  // ---- walk-in shower (forward corner beside the door)
  {
    const ax = sx0, bx = x1 - t, az = z0 + t, bz = 1.7, mx = (ax + bx) / 2, mz = (az + bz) / 2, w = bx - ax, d = bz - az;
    box(w, 0.035, d, X.white, mx, Y + 0.03, mz); box(w - 0.07, 0.006, d - 0.07, std({ color: 0xe3e8e6, roughness: 0.55 }), mx, Y + 0.05, mz);
    box(0.34, 0.006, 0.05, chrome, mx, Y + 0.056, mz); for (let i = 0; i < 9; i++) box(0.022, 0.003, 0.034, M.darkMetal, mx - 0.14 + i * 0.035, Y + 0.0605, mz);
    const gh = 1.88, gy = Y + 0.05 + gh / 2; // clear glass in slim polished rails
    box(w, gh, 0.01, M.glassPane, mx, gy, bz); box(w, 0.018, 0.022, chrome, mx, Y + 0.056, bz); box(w, 0.018, 0.022, chrome, mx, Y + 0.05 + gh, bz); box(0.018, gh, 0.022, chrome, ax, gy, bz); box(0.018, gh, 0.022, chrome, bx - 0.009, gy, bz);
    solid(ax, x1, Y, Y + 1.95, bz - 0.02, bz + 0.02); I._registerFurniture('wetroom_shower_screen', ax, x1, Y, Y + 1.95, az, bz + 0.015);
    // Exposed riser, rain head, hand shower on its hose, thermostat bar
    const rx = mx, rz = az + 0.04; cyl(0.011, 0.011, 1.12, brass, rx, Y + 1.5, rz); cyl(0.011, 0.011, 0.34, brass, rx, Y + 2.0, rz + 0.17, Math.PI / 2); sph(0.016, brass, rx, Y + 2.0, rz + 0.005); cyl(0.011, 0.011, 0.05, brass, rx, Y + 1.975, rz + 0.335); cyl(0.125, 0.125, 0.012, brass, rx, Y + 1.945, rz + 0.335, 0, 0, 28); cyl(0.112, 0.112, 0.004, M.darkMetal, rx, Y + 1.937, rz + 0.335, 0, 0, 28);
    for (const y of [1.12, 1.86]) cyl(0.012, 0.012, 0.05, brass, rx, Y + y, rz - 0.02, Math.PI / 2);
    cyl(0.021, 0.021, 0.26, brass, rx, Y + 0.94, rz, 0, Math.PI / 2); for (const s of [-1, 1]) cyl(0.026, 0.026, 0.045, brass, rx + s * 0.15, Y + 0.94, rz, 0, Math.PI / 2, 18);
    { const c = new THREE.CatmullRomCurve3([[0.03, 0.92, 0.01], [0.1, 0.62, 0.05], [0.19, 0.66, 0.06], [0.17, 1.1, 0.05], [0.1, 1.36, 0.06]].map((p) => new THREE.Vector3(...p))); add(new THREE.Mesh(new THREE.TubeGeometry(c, 26, 0.007, 7), chrome), rx, Y, rz); cyl(0.034, 0.022, 0.03, brass, rx + 0.09, Y + 1.42, rz + 0.085, 1.0); cyl(0.011, 0.011, 0.14, brass, rx + 0.09, Y + 1.35, rz + 0.055, 0.35); }
    // Recessed shelf with bottles
    box(0.28, 0.2, 0.012, M.darkMetal, bx - 0.2, Y + 1.2, az + 0.002); box(0.3, 0.016, 0.075, X.marble, bx - 0.2, Y + 1.1, az + 0.036); [[0x2c6373, 0.15], [0xe6b8a2, 0.12], [0xf3ead6, 0.14]].forEach(([c, bh], i) => { cyl(0.021, 0.022, bh, std({ color: c, roughness: 0.3 }), bx - 0.29 + i * 0.075, Y + 1.108 + bh / 2, az + 0.036); cyl(0.008, 0.008, 0.024, M.darkMetal, bx - 0.29 + i * 0.075, Y + 1.12 + bh, az + 0.036); });
    I._addInteractable('marine_shower', 'shower', 'E: Take Warm Freshwater Shower', ax + 0.12, Y + 1.0, mz + 0.1, 1.6);
    const spray = makeSpray(150, 0.2, 1.85, 0.2); add(spray, rx, Y + 0.06, rz + 0.335); I.showerSpray = spray;
    for (let i = 0; i < 8; i++) { const sp = makePuffSprite(0xffffff, 0.44, 0); sp.position.set(mx + Math.sin(i * 2.4) * 0.22, Y + 0.6 + i * 0.11, mz + Math.cos(i * 2.4) * 0.16); sp.visible = false; sp.userData.noMerge = true; I.group.add(sp); I.showerSteam.push(sp); }
    // Slatted teak mat outside
    for (let i = 0; i < 7; i++) box(0.05, 0.018, 0.5, M.teakFloor, ax - 0.44 + i * 0.062, Y + 0.036, 1.34); for (const z of [1.16, 1.52]) box(0.42, 0.012, 0.035, M.darkTeak, ax - 0.254, Y + 0.028, z);
  }

  // ---- toilet (forward wall)
  {
    const x = -2.92, z = z0 + t;
    const pan = new THREE.Mesh(loft([[0.12, 0.2, 0.1, 0], [0.125, 0.205, 0.11, 0.05], [0.135, 0.215, 0.125, 0.2], [0.17, 0.245, 0.165, 0.33], [0.182, 0.258, 0.18, 0.385], [0.18, 0.256, 0.178, 0.4], [0.135, 0.205, 0.134, 0.4], [0.12, 0.185, 0.12, 0.36], [0.07, 0.1, 0.07, 0.24]], 9), enamel); pan.castShadow = true; add(pan, x, Y + 0.022, z + 0.38);
    const seat = loft([[0.176, 0.252, 0.174, 0], [0.18, 0.256, 0.178, 0.01], [0.176, 0.252, 0.174, 0.022], [0.12, 0.185, 0.118, 0.022], [0.115, 0.18, 0.113, 0]], 9, false); add(new THREE.Mesh(seat, X.oak), x, Y + 0.424, z + 0.38);
    { const lid = new THREE.Mesh(loft([[0.004, 0.006, 0.004, 0], [0.172, 0.246, 0.17, 0], [0.178, 0.253, 0.176, 0.008], [0.172, 0.246, 0.17, 0.02], [0.004, 0.006, 0.004, 0.022]], 9), X.oak); add(lid, x, Y + 0.69, z + 0.2, Math.PI / 2 - 0.1); }
    H.cushion(0.38, 0.4, 0.16, enamel, x, Y + 0.6, z + 0.085); H.cushion(0.4, 0.04, 0.18, enamel, x, Y + 0.815, z + 0.085); cyl(0.024, 0.024, 0.012, chrome, x, Y + 0.838, z + 0.085, 0, 0, 20);
    furn('marine_toilet', x - 0.2, x + 0.2, Y, Y + 0.82, z0, z + 0.64);
    // Paper on a wooden holder, brush, small shelf
    cyl(0.05, 0.05, 0.1, M.creamFabric, x + 0.36, Y + 0.68, z + 0.07, 0, Math.PI / 2, 20); cyl(0.009, 0.009, 0.16, brass, x + 0.36, Y + 0.68, z + 0.07, 0, Math.PI / 2); box(0.012, 0.03, 0.07, brass, x + 0.44, Y + 0.68, z + 0.035);
    cyl(0.045, 0.05, 0.2, X.white, x + 0.34, Y + 0.12, z + 0.1); cyl(0.006, 0.006, 0.2, chrome, x + 0.34, Y + 0.31, z + 0.1);
    box(0.62, 0.024, 0.13, X.oak, x, Y + 1.36, z0 + 0.065); plant(x - 0.2, Y + 1.372, z0 + 0.07, 0.36); cyl(0.03, 0.03, 0.09, X.paper, x + 0.05, Y + 1.417, z0 + 0.065); cyl(0.022, 0.026, 0.11, X.leafLight, x + 0.18, Y + 1.427, z0 + 0.065); for (const s of [-0.24, 0.24]) box(0.02, 0.08, 0.1, brass, x + s, Y + 1.31, z0 + 0.055);
    I._addInteractable('marine_toilet', 'toilet', 'E: Use Marine Head (Toilet)', x, Y + 0.6, z + 0.5, 1.6);
    I._addFramedArt(x, Y + 1.72, z0 + 0.02, 0.44, 0.3, 0, H.art[1]);
  }

  // ---- wide basin with drawers and a lit mirror (aft wall)
  {
    const x = -2.68, w = 1.3, d = 0.44, z = z1 - d / 2 - t, y = Y + 0.34;
    box(w, 0.44, d, X.walnut, x, y + 0.22, z); for (const s of [-1, 1]) for (const k of [0, 1]) { box(w / 2 - 0.02, 0.2, 0.018, X.oak, x + s * w / 4, y + 0.115 + k * 0.214, z - d / 2 - 0.007); cyl(0.007, 0.007, 0.22, brass, x + s * w / 4, y + 0.165 + k * 0.214, z - d / 2 - 0.034, 0, Math.PI / 2); }
    box(w + 0.04, 0.035, d + 0.03, X.marble, x, y + 0.458, z - 0.008); box(w + 0.04, 0.09, 0.02, X.marble, x, y + 0.52, z1 - t - 0.01); box(w - 0.06, 0.012, 0.03, X.glow, x, y - 0.004, z - 0.1); // night light under it
    const bowl = new THREE.Mesh(loft([[0.2, 0.12, 0.09, 0], [0.235, 0.145, 0.11, 0.03], [0.255, 0.16, 0.125, 0.1], [0.252, 0.157, 0.122, 0.106], [0.24, 0.146, 0.112, 0.1], [0.2, 0.115, 0.09, 0.035], [0.1, 0.06, 0.05, 0.022]], 9), enamel); bowl.castShadow = true; const ty = y + 0.476; add(bowl, x, ty, z - 0.03);
    cyl(0.018, 0.018, 0.004, chrome, x, ty + 0.026, z - 0.03);
    cyl(0.016, 0.02, 0.2, brass, x, ty + 0.1, z + 0.155); { const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0.19, 0), new THREE.Vector3(0, 0.27, -0.05), new THREE.Vector3(0, 0.17, -0.14)); add(new THREE.Mesh(new THREE.TubeGeometry(c, 12, 0.011, 9), brass), x, ty, z + 0.155); } box(0.012, 0.012, 0.07, brass, x + 0.03, ty + 0.17, z + 0.155);
    furn('wetroom_vanity', x - w / 2 - 0.02, x + w / 2 + 0.02, Y, Y + 0.9, z - d / 2 - 0.03, z1);
    // Soap, toothbrushes, folded towels, plant
    cyl(0.028, 0.03, 0.12, M.copper || brass, x + 0.36, ty + 0.06, z + 0.06); cyl(0.005, 0.005, 0.05, brass, x + 0.36, ty + 0.14, z + 0.06); box(0.012, 0.01, 0.05, brass, x + 0.36, ty + 0.165, z + 0.045);
    cyl(0.03, 0.026, 0.08, M.glassPane, x + 0.47, ty + 0.04, z + 0.08); for (const [dx, m, r] of [[-0.01, X.glowBlue, 0.12], [0.012, X.blush, -0.14]]) cyl(0.004, 0.004, 0.16, m, x + 0.47 + dx, ty + 0.09, z + 0.08, 0, r);
    for (let i = 0; i < 3; i++) H.cushion(0.24, 0.045, 0.16, [X.white, X.blush, X.white][i], x - 0.46, ty + 0.024 + i * 0.044, z + 0.02); plant(x + 0.57, ty, z + 0.02, 0.34);
    // Mirror with light behind it
    const mw = 1.16, mh = 0.74, my = Y + 1.62; box(mw + 0.06, mh + 0.06, 0.012, X.glow, x, my, z1 - 0.008); box(mw + 0.024, mh + 0.024, 0.02, brass, x, my, z1 - 0.022);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(mw, mh), X.mirror); m.rotation.y = Math.PI; m.position.set(x, my, z1 - 0.034); I.group.add(m); I.mirrors.add(m, 'wetroom');
  }

  // ---- heated towel rail, robe, stool, bath mat, laundry basket
  {
    const x = -1.5, z = z1 - 0.07; for (const s of [-0.21, 0.21]) cyl(0.014, 0.014, 0.96, chrome, x + s, Y + 1.0, z); for (const y of [0.58, 0.68, 0.78, 0.95, 1.05, 1.15, 1.32, 1.42]) cyl(0.009, 0.009, 0.42, chrome, x, Y + y, z, 0, Math.PI / 2); for (const s of [-0.21, 0.21]) for (const y of [0.6, 1.4]) cyl(0.008, 0.008, 0.06, chrome, x + s, Y + y, z + 0.035, Math.PI / 2);
    H.cushion(0.34, 0.36, 0.035, X.blush, x - 0.01, Y + 0.98, z - 0.022); H.cushion(0.32, 0.24, 0.035, X.white, x + 0.02, Y + 0.6, z - 0.022);
    H.cushion(0.9, 0.025, 0.5, X.white, -3.2, Y + 0.034, 1.98); box(0.78, 0.008, 0.38, X.blush, -3.2, Y + 0.046, 1.98);
    cyl(0.15, 0.13, 0.34, M.teakFloor, -1.62, Y + 0.19, 2.62, 0, 0, 20); cyl(0.155, 0.155, 0.02, X.oak, -1.62, Y + 0.37, 2.62, 0, 0, 20); solid(-1.77, -1.47, Y, Y + 0.4, 2.48, 2.8);
    cyl(0.01, 0.01, 0.06, brass, x1 - 0.03, Y + 1.62, 2.66, 0, Math.PI / 2); H.cushion(0.06, 0.86, 0.24, X.white, x1 - 0.05, Y + 1.18, 2.66); H.cushion(0.068, 0.03, 0.245, X.navyFabric, x1 - 0.05, Y + 1.2, 2.66);
  }
}
