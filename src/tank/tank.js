import { isSloop, isKetch, SL, setVessel, BODY_SCALE_X, HULL, CABIN, DECK, FLY, ROOF_Y, UPPER_FLOOR_Y, STAIR1, STAIR2 } from './dims.js?v=20261223223119';
import { SIDE_WINDOWS, FRONT_WINDOWS, FRONT_DOOR, SUITE_WINDOWS, PORTHOLES, PORTHOLE_Y, WIN_Y, WIN_H } from './interior-layout.js?v=20261223223119';
import { makePlankTexture } from './interior-layout.js?v=20261223223119';
import { buildKetch } from './ketch.js?v=20261223223119';
import { buildSloop, animateSloop, sloopMats } from './sloop.js?v=20261223223119';
import { SplashFX } from './splash.js?v=20261223223119';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import * as THREE from 'three';
import { mergeStaticMeshes } from '../graphics/mergeStatic.js?v=20261223223119';
import { separateCoplanar } from '../graphics/separate.js?v=20261223223119';
import { SEA_LEVEL } from '../world/ocean.js?v=20261223223119';

export const BOAT_TYPES = ['catamaran', 'trawler', 'sloop', 'ketch'];
export const BOAT_LABELS = {
  catamaran: '65ft Cruising Catamaran',
  trawler: '65ft Expedition Trawler Yacht',
  sloop: '10-Metre Classic Sailing Sloop',
  ketch: '32ft Teak Ocean Ketch',
};

let _puffTex = null;
function getPuffTexture() {
  if (_puffTex) return _puffTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  for (let i = 0; i < 6; i++) {
    const x = 32 + (Math.random() - 0.5) * 14;
    const y = 32 + (Math.random() - 0.5) * 14;
    const r = 14 + Math.random() * 14;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.48)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  _puffTex = new THREE.CanvasTexture(c);
  _puffTex.colorSpace = THREE.SRGBColorSpace;
  return _puffTex;
}

export function makePuffSprite(color, baseSize, opacity = 0) {
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: getPuffTexture(), color, transparent: true, opacity, depthWrite: false })
  );
  sp.userData.base = baseSize;
  sp.scale.setScalar(baseSize);
  return sp;
}

let _trampTex = null;
function getTrampolineTexture() {
  if (_trampTex) return _trampTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(20, 28, 38, 0.72)';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(220, 228, 236, 0.88)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 128; i += 16) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 128); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(128, i); ctx.stroke();
  }
  _trampTex = new THREE.CanvasTexture(c);
  _trampTex.wrapS = _trampTex.wrapT = THREE.RepeatWrapping;
  _trampTex.repeat.set(5, 8);
  _trampTex.colorSpace = THREE.SRGBColorSpace;
  return _trampTex;
}

const CRUISE_SPEED_MPS = 1.8;
export const GEAR_SPEEDS_MPS = [1.8, 4.4704, 8.0];
export const GEAR_MPH = [4, 10, 18];

// Below-deck floor 0.35, waterline 0.88, main deck 2.55, bridge 4.95 (see dims.js).
const PROP = { y: -1.0, z: 7.5, tilt: 0.19 }; // propellers hang below the hull bottom (y -0.45)
const FLOAT_DRAFT = 0.88; // r30 (owner): the boat rides higher, with the waterline stripe and portholes well clear of the sea
const SALOON_WINDOW_BOTTOM_Y = 3.22;

// Hull skin lofted through rows of heights. `half` is the starboard outline from bow to stern as [x, z]; every row can be
// narrower and have its bow pulled back (rake), which gives a real stem and chine instead of a straight-sided block.
function loftHull(half, rows, { cx = 0, shoulderZ, bowZ, sheer = 0, capTop = false, capBottom = false } = {}) {
  const port = half.filter(([x]) => x > 0.001).map(([x, z]) => [-x, z]).reverse();
  const ring = [...half, ...port], n = ring.length, pos = [], idx = [], uv = [];
  const place = (x, z, row) => {
    const f = THREE.MathUtils.clamp((shoulderZ - z) / (shoulderZ - bowZ), 0, 1);
    return [cx + x * row.w * (1 - (row.pinch || 0) * f), row.y + sheer * f * f * (row.lift || 0), z + (row.rake || 0) * f];
  };
  rows.forEach((row) => { for (let i = 0; i <= n; i++) { const [x, z] = ring[i % n]; pos.push(...place(x, z, row)); uv.push(i / n, row.y); } });
  const w = n + 1;
  for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < n; i++) { const a = k * w + i, b = a + 1, c = a + w, d = c + 1; idx.push(a, c, b, b, c, d); }
  const cap = (row, up) => {
    const base = pos.length / 3; ring.forEach(([x, z]) => { const p = place(x, z, row); pos.push(...p); uv.push(p[0] / 4, p[2] / 4); });
    for (const t of THREE.ShapeUtils.triangulateShape(ring.map(([x, z]) => new THREE.Vector2(x, z)), [])) idx.push(...(up ? [base + t[0], base + t[1], base + t[2]] : [base + t[0], base + t[2], base + t[1]]));
  };
  if (capTop) cap(rows[rows.length - 1], true); if (capBottom) cap(rows[0], false);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return toCreasedNormals(g, 0.7);
}
// Smooth bow curve from the stem to full beam, then straight sides to the transom
function hullOutline(hw, bowZ, shoulderZ, sternZ, fullness = 0.62) {
  const c = new THREE.CubicBezierCurve(new THREE.Vector2(0, bowZ), new THREE.Vector2(hw * fullness * 0.72, bowZ + (shoulderZ - bowZ) * 0.16), new THREE.Vector2(hw * 0.995, bowZ + (shoulderZ - bowZ) * 0.55), new THREE.Vector2(hw, shoulderZ));
  return [...c.getPoints(18).map((p) => [Math.max(0, p.x), p.y]), [hw, sternZ - 0.5], [hw - 0.14, sternZ - 0.12], [hw - 0.42, sternZ]];
}

export class HouseTank {
  constructor(scene, route, textures, boatType = 'catamaran') {
    this.scene = scene;
    this.route = route;
    this.textures = textures;
    this.boatType = BOAT_TYPES.includes(boatType) ? boatType : 'catamaran';

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.s = 0;
    this.speed = CRUISE_SPEED_MPS;
    this.gear = 0;
    this.speedCap = Infinity;
    this.floating = true;
    this.sOffset = 0;
    this._floatBlend = 1;
    this.targetMoving = true;
    this.brakeImpulse = 0;
    this.headingRad = 0;
    this.currentPos = new THREE.Vector3();
    this.currentNormal = new THREE.Vector3(0, 1, 0);

    this.propellers = [];
    this.snowMeshes = [];
    this.headlights = [];
    this.beaconMesh = null;
    // Inert dummy turret groups (zombies/combat removed for peaceful ocean voyage)
    this.turretYawGroup = new THREE.Group();
    this.turretPitchGroup = new THREE.Group();
    this.muzzleLight = null;
    this.solarWingL = null;
    this.solarWingR = null;
    this.solarDeploy = 0;
    this.solarManualFold = false;
    this.lateralPush = 0;
    this.searchlightOn = false;
    this.searchlightSpot = null;
    this.searchlightBeam = null;
    this.searchlightLens = null;
    this.smokeTimer = 0;
    this.smokeClouds = [];
    this.wakeParticles = [];

    this._tmpTan = new THREE.Vector3();
    this._tmpFwd = new THREE.Vector3();
    this._tmpRight = new THREE.Vector3();
    this._tmpUp = new THREE.Vector3();
    this._tmpNegFwd = new THREE.Vector3();
    this._tmpBasis = new THREE.Matrix4();
    this._tmpQuat = new THREE.Quaternion();
    this._tmpSwayQuat = new THREE.Quaternion();
    this._tmpSwayEuler = new THREE.Euler();
    this.isInside = false;

    try {
      this.airSuspension = localStorage.getItem('ironhearth_airsusp') !== 'off';
    } catch {
      this.airSuspension = true;
    }
    this._airSuspBlend = this.airSuspension ? 1 : 0;

    this.body = new THREE.Group();
    this.body.scale.x = BODY_SCALE_X;
    this.group.add(this.body);

    this._initParticles();
    this._rebuildVessel(this.boatType);
    this.splash = new SplashFX(this.group);
  }

  _initParticles() {
    for (let i = 0; i < 12; i++) {
      const sp = makePuffSprite(0xd8e2ec, 1.6 + Math.random() * 1.1, 0);
      sp.visible = false;
      sp.userData.life = 0;
      sp.userData.vel = new THREE.Vector3();
      this.scene.add(sp);
      this.smokeClouds.push(sp);
    }
    for (let i = 0; i < 30; i++) {
      const sp = makePuffSprite(0xeef6ff, 0.7 + Math.random() * 0.45, 0);
      sp.visible = false;
      sp.userData.life = 0;
      sp.userData.maxLife = 1;
      sp.userData.vel = new THREE.Vector3();
      this.scene.add(sp);
      this.wakeParticles.push(sp);
    }
  }

  setBoatType(type) {
    const next = BOAT_TYPES.includes(type) ? type : 'catamaran';
    if (next === this.boatType && this.body.children.length > 0) return;
    this.boatType = next;
    this._rebuildVessel(next);
  }

  _rebuildVessel(type) {
    while (this.body.children.length > 0) {
      this.body.children[0].traverse((o) => o.geometry?.dispose?.()); // r31: free the old boat's shapes when swapping
      this.body.remove(this.body.children[0]);
    }
    this.propellers = [];
    setVessel(type); // r31: every size in dims.js now belongs to this boat
    this.sloopRig = this.sloopFlag = this.sloopProp = null;

    const vesselRoot = new THREE.Group();
    this.body.add(vesselRoot);
    this.lowerHullGroup = new THREE.Group();
    this.lowerHullGroup.userData.noMerge = true;
    vesselRoot.add(this.lowerHullGroup);

    if (isSloop()) { this._buildSloop(vesselRoot); return; }

    const palettes = {
      catamaran: { hull: 0xf2f5f8, stripe: 0x16324f, anti: 0x1a2634, cabin: 0xf4f6f9, trim: 0x1f2833, wood: 0xc99c6b, rail: 0xdbe3ec },
      trawler:   { hull: 0x163252, stripe: 0xd4a44a, anti: 0x6b2019, cabin: 0xf4efe6, trim: 0x6b4423, wood: 0x9b683c, rail: 0xdbe3ec },
    };
    const P = palettes[type] || palettes.catamaran;

    const gelcoat = new THREE.MeshStandardMaterial({ color: P.hull, roughness: 0.28, metalness: 0.08 });
    this.hullMat = gelcoat;
    const cabinMat = new THREE.MeshStandardMaterial({ color: P.cabin, roughness: 0.32, metalness: 0.06 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: P.stripe, roughness: 0.34, metalness: 0.14 });
    const antifoul = new THREE.MeshStandardMaterial({ color: P.anti, roughness: 0.65, metalness: 0.08 });
    const teak = new THREE.MeshStandardMaterial({
      map: (this._plankTex ||= makePlankTexture(['#e6cfae', '#efdcc0', '#dcc29c', '#e9d3b4'], '#2b2622', 18, 6)),
      color: P.wood,
      roughness: 0.68,
      metalness: 0.04,
    });
    const darkTrim = new THREE.MeshStandardMaterial({ color: P.trim, roughness: 0.42, metalness: 0.38 });
    // Glossy posts between the windows: they mirror the sky like tinted glass instead of reading as a black wall
    const pillarMat = new THREE.MeshPhysicalMaterial({ color: type === 'catamaran' ? 0x71879b : P.trim, roughness: 0.24, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 });
    const railMat = new THREE.MeshStandardMaterial({ color: P.rail, roughness: 0.24, metalness: 0.86 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xd4a44a, roughness: 0.28, metalness: 0.86 });
    const cushion = new THREE.MeshStandardMaterial({ color: 0xf3ece0, roughness: 0.9 });
    const liferingMat = new THREE.MeshStandardMaterial({ color: 0xe64a19, roughness: 0.48 });
    const whiteBandMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
    const fenderMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: 0xd6c7a9, roughness: 0.92 });
    const dinghyMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ec, roughness: 0.52 });
    const dinghyTrim = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.48 });
    const trampMat = new THREE.MeshStandardMaterial({ map: getTrampolineTexture(), transparent: true, roughness: 0.9, side: THREE.DoubleSide });

    const addCleat = (cx, cy, cz, ry = 0) => {
      add(new THREE.BoxGeometry(0.06, 0.025, 0.12), railMat, cx, cy + 0.014, cz, 0, ry, 0, false);
      add(new THREE.BoxGeometry(0.04, 0.04, 0.06), railMat, cx, cy + 0.036, cz, 0, ry, 0, false);
      add(new THREE.BoxGeometry(0.045, 0.024, 0.24), railMat, cx, cy + 0.058, cz, 0, ry, 0, false);
    };
    const addWinch = (wx, wy, wz) => {
      add(new THREE.CylinderGeometry(0.095, 0.105, 0.03, 12), darkTrim, wx, wy + 0.015, wz, 0, 0, 0, false);
      add(new THREE.CylinderGeometry(0.065, 0.082, 0.14, 12), railMat, wx, wy + 0.095, wz, 0, 0, 0, false);
      add(new THREE.CylinderGeometry(0.088, 0.088, 0.025, 12), brass, wx, wy + 0.17, wz, 0, 0, 0, false);
    };
    const addLifeRing = (lx, ly, lz, rx = 0, ry = 0) => {
      add(new THREE.TorusGeometry(0.26, 0.068, 10, 20), liferingMat, lx, ly, lz, rx, ry, 0, false);
      for (let b = 0; b < 4; b++) {
        const a = (b * Math.PI) / 2;
        add(new THREE.BoxGeometry(0.08, 0.145, 0.145), whiteBandMat, lx + Math.cos(a) * 0.26 * Math.cos(ry), ly + Math.sin(a) * 0.26, lz - Math.cos(a) * 0.26 * Math.sin(ry), rx, ry, a, false);
      }
    };
    const addDeckHatch = (hx, hy, hz, w = 0.56, d = 0.52) => {
      add(new THREE.BoxGeometry(w, 0.045, d), darkTrim, hx, hy + 0.024, hz, 0, 0, 0, false);
      add(new THREE.BoxGeometry(w - 0.08, 0.02, d - 0.08), new THREE.MeshPhysicalMaterial({ color: 0x162b3d, roughness: 0.12, metalness: 0.2, clearcoat: 1.0 }), hx, hy + 0.042, hz, 0, 0, 0, false);
    };

    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, cast = true, parent = vesselRoot) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.castShadow = cast;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };

    const addRailingSegment = (x1, z1, x2, z2, yBase, height = 0.94, posts = 4) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 0.05) return;
      const mx = (x1 + x2) * 0.5;
      const mz = (z1 + z2) * 0.5;
      const ang = Math.atan2(x2 - x1, z2 - z1);
      add(new THREE.BoxGeometry(0.048, 0.038, len + 0.04), teak, mx, yBase + height, mz, 0, ang, 0, false);
      add(new THREE.CylinderGeometry(0.014, 0.014, len, 6), railMat, mx, yBase + height * 0.66, mz, Math.PI / 2, 0, -ang, false);
      add(new THREE.CylinderGeometry(0.012, 0.012, len, 6), railMat, mx, yBase + height * 0.34, mz, Math.PI / 2, 0, -ang, false);
      for (let i = 0; i <= posts; i++) {
        const f = i / posts;
        add(new THREE.CylinderGeometry(0.018, 0.02, height, 6), railMat, x1 + (x2 - x1) * f, yBase + height * 0.5, z1 + (z2 - z1) * f, 0, 0, 0, false);
      }
    };

    // --- 1. HULL. Full beam from the grand suite to the transom; the bow is what changes between the two boats. ---
    const LG = this.lowerHullGroup, hw = HULL.halfX, sternZ = 8.62, bodyShoulder = -6.95;
    const isCat = type === 'catamaran';
    const hullGlass = new THREE.MeshPhysicalMaterial({ color: 0x0c1a26, roughness: 0.06, metalness: 0.35, clearcoat: 1, envMapIntensity: 1.6 });
    // Each piece of hull is three bands: dark underbody, waterline stripe and gelcoat topsides
    const bands = (half, o, top = 2.48) => {
      const A = [{ y: -0.45, w: 0.7, rake: 1.7, pinch: 0.4 }, { y: 0.0, w: 0.93, rake: 1.15, pinch: 0.28 }, { y: 0.28, w: 0.985, rake: 0.9, pinch: 0.22 }, { y: 0.98, w: 0.9915, rake: 0.59, pinch: 0.142 }], S = { y: 1.18, w: 0.9933, rake: 0.5, pinch: 0.12 };
      add(loftHull(half, A, { ...o, capBottom: true }), antifoul, 0, 0, 0, 0, 0, 0, true, LG);
      add(loftHull(half, [A[3], S], o), stripeMat, 0, 0, 0, 0, 0, 0, true, LG);
      add(loftHull(half, [S, { y: 1.6, w: 0.998, rake: 0.33, pinch: 0.08 }, { y: 2.1, w: 1, rake: 0.14, pinch: 0.03, lift: 0.5 }, { y: top, w: 1, rake: 0, lift: 1 }], o), gelcoat, 0, 0, 0, 0, 0, 0, true, LG);
      add(loftHull(half, [{ y: top - 0.05, w: 1.012, lift: 1 }, { y: top + 0.02, w: 1.012, lift: 1 }], o), darkTrim, 0, 0, 0, 0, 0, 0, false, LG);
    };
    const deckCap = (pts) => {
      const sh = new THREE.Shape(); pts.forEach(([x, z], i) => (i ? sh.lineTo(x, -z) : sh.moveTo(x, -z)));
      const h = new THREE.Path(); [[STAIR1.x0, STAIR1.zTop], [STAIR1.x1, STAIR1.zTop], [STAIR1.x1, STAIR1.zBottom], [STAIR1.x0, STAIR1.zBottom]].forEach(([x, z], i) => (i ? h.lineTo(x, -z) : h.moveTo(x, -z))); sh.holes.push(h);
      const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2); const uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 4.4, p.getZ(i) / 2);
      add(g, isCat ? cabinMat : teak, 0, 2.47, 0, 0, 0, 0, false, LG);
    };
    const mirror = (half) => [...half, ...half.filter(([x]) => x > 0.001).map(([x, z]) => [-x, z]).reverse()];
    let bowTip;
    if (isCat) {
      bowTip = -10.9;
      // Main body, then two slim wave-piercing bows and a raised centre pod that carries the foredeck
      const body = [[0, bodyShoulder - 0.05], [hw, bodyShoulder - 0.05], [hw, sternZ - 0.5], [hw - 0.14, sternZ - 0.12], [hw - 0.42, sternZ]];
      bands(body, { shoulderZ: -6, bowZ: -7 }); deckCap(mirror(body));
      for (const s of [-1, 1]) {
        const half = hullOutline(1.28, bowTip, -7.2, -6.4, 0.55), o = { cx: s * (hw - 1.28), shoulderZ: -7.2, bowZ: bowTip, sheer: 0.2 };
        bands(half, o);
        add(loftHull(half, [{ y: 2.47, w: 0.98, lift: 1 }, { y: 2.5, w: 0.98, lift: 1 }], { ...o, capTop: true }), teak, 0, 0, 0, 0, 0, 0, false, LG);
        addDeckHatch(s * 3.35, 2.52, -7.55, 0.6, 0.6); addCleat(s * 3.35, 2.6, -9.3);
      }
      const pod = hullOutline(DECK.bowHalfX + 0.16, -9.75, -7.6, -6.6, 1.1);
      add(loftHull(pod, [{ y: 1.86, w: 0.72, rake: 0.8 }, { y: 2.2, w: 0.96, rake: 0.2 }, { y: 2.47, w: 1 }], { shoulderZ: -7.6, bowZ: -9.75, capTop: true, capBottom: true }), gelcoat, 0, 0, 0, 0, 0, 0, true, LG);
      // Crossbeam and nets between the pod and the bows
      add(new THREE.CylinderGeometry(0.09, 0.09, 6.9, 12), railMat, 0, 2.52, -9.62, 0, 0, Math.PI / 2);
      for (const s of [-1, 1]) {
        const sh = new THREE.Shape(); [[1.95, 9.55], [3.0, 9.55], [2.75, 7.0], [2.2, 7.0]].forEach(([x, z], i) => (i ? sh.lineTo(s * x, z) : sh.moveTo(s * x, z)));
        const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2); add(g, trampMat, 0, 2.5, 0, 0, 0, 0, false);
      }
      add(new THREE.BoxGeometry(0.3, 0.1, 1.0), railMat, 0, 2.54, -9.75, 0, 0, 0, false); add(new THREE.ConeGeometry(0.15, 0.42, 4), railMat, 0, 2.34, -10.2, 0.6, 0, 0, false);
    } else {
      bowTip = -11.4;
      const half = hullOutline(hw, bowTip, bodyShoulder, sternZ, 0.95), o = { shoulderZ: bodyShoulder, bowZ: bowTip, sheer: 0.55 };
      bands(half, o); deckCap(mirror(half.map(([x, z]) => [x * 0.99, z])));
      // Raised bulwark round the bow, bowsprit platform and anchor
      add(loftHull(half.filter(([, z]) => z < -6.9), [{ y: 2.46, w: 1.0, lift: 1 }, { y: 2.8, w: 1.02, rake: -0.12, lift: 1 }], o), gelcoat, 0, 0, 0, 0, 0, 0, true, LG);
      add(new THREE.BoxGeometry(0.62, 0.08, 1.7), teak, 0, 3.03, -11.55, 0, 0, 0, false); add(new THREE.ConeGeometry(0.2, 0.52, 4), railMat, 0, 2.6, -11.95, 0.5, 0, 0, false);
      addRailingSegment(-0.3, -12.3, 0.3, -12.3, 3.05, 0.8, 1); for (const s of [-1, 1]) addRailingSegment(s * 0.3, -12.3, s * 0.3, -10.9, 3.05, 0.8, 2);
    }
    // Running gear under the stern: shafts, brackets and rudders (the propellers themselves are added at the end)
    for (const sd of [-1, 1]) {
      const px = sd * 2.2, L = 3.1;
      add(new THREE.CylinderGeometry(0.04, 0.04, L, 12), railMat, px, PROP.y + Math.sin(PROP.tilt) * (L / 2 + 0.1), PROP.z - Math.cos(PROP.tilt) * (L / 2 + 0.1), Math.PI / 2 + PROP.tilt, 0, 0, false, LG);
      add(new THREE.BoxGeometry(0.045, 0.62, 0.2), antifoul, px, PROP.y + 0.35, PROP.z - 0.32, 0, 0, 0, false, LG);
      add(new THREE.BoxGeometry(0.07, 0.98, 0.5), antifoul, px, PROP.y + 0.08, PROP.z + 0.56, 0, 0, 0, false, LG); add(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 10), railMat, px, PROP.y + 0.42, PROP.z + 0.44, 0, 0, 0, false, LG);
    }
    // Dark glass in the hull: a long window for the suite and ringed portholes, exactly where they are inside
    for (const s of [-1, 1]) {
      const hx = s * (hw + 0.012);
      const span = SUITE_WINDOWS.map(([z, w]) => [z - w / 2, z + w / 2]), z0 = Math.min(...span.map((a) => a[0])), z1 = Math.max(...span.map((a) => a[1]));
      add(new THREE.BoxGeometry(0.03, 0.54, z1 - z0 + 0.16), darkTrim, hx, 1.99, (z0 + z1) / 2, 0, 0, 0, false, LG); for (const [z, w] of SUITE_WINDOWS) add(new THREE.BoxGeometry(0.03, 0.44, w), hullGlass, hx + s * 0.012, 1.99, z, 0, 0, 0, false, LG);
      for (const pz of [...(s < 0 ? PORTHOLES.port : PORTHOLES.stbd), ...PORTHOLES.engine]) {
        add(new THREE.CylinderGeometry(0.21, 0.21, 0.03, 26), hullGlass, hx, PORTHOLE_Y, pz, 0, 0, Math.PI / 2, false, LG); add(new THREE.TorusGeometry(0.22, 0.03, 10, 26), brass, hx + s * 0.01, PORTHOLE_Y, pz, 0, Math.PI / 2, 0, false, LG);
      }
      // Rubbing strake, fenders, engine-room louvres and cleats
      add(new THREE.BoxGeometry(0.09, 0.09, 15.2), darkTrim, s * (hw + 0.03), 2.4, 0.75, 0, 0, 0, false, LG);
      for (const fz of [-2.6, 1.0, 2.6, 7.2]) { add(new THREE.CapsuleGeometry(0.13, 0.5, 6, 12), fenderMat, s * (hw + 0.17), 1.95, fz, 0, 0, 0, false, LG); add(new THREE.CylinderGeometry(0.01, 0.01, 0.5, 6), ropeMat, s * (hw + 0.13), 2.42, fz, 0, 0, 0, false, LG); }
      for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(0.03, 0.035, 0.7), darkTrim, hx, 1.82 + i * 0.08, 6.6, 0, 0, 0, false, LG);
      for (const cz of [-6.4, 0.2, 8.2]) addCleat(s * (hw - 0.1), 2.5, cz);
      add(new THREE.TorusGeometry(0.17, 0.04, 8, 16), ropeMat, s * 3.9, 2.6, 8.15, Math.PI / 2, 0, 0, false);
    }

    // --- 2. STERN: wide teak swim platform, steps from the gate, ladder, davits with a tender ---
    add(new THREE.BoxGeometry(hw * 2 - 0.5, 0.12, 1.5), gelcoat, 0, 1.18, sternZ + 0.72, 0, 0, 0, true, LG); add(new THREE.BoxGeometry(hw * 2 - 0.66, 0.03, 1.4), teak, 0, 1.255, sternZ + 0.72, 0, 0, 0, false, LG);
    [2.29, 2.03, 1.77, 1.51].forEach((top, k) => { const d = 0.25 * (k + 1), h = 0.26; add(new THREE.BoxGeometry(1.3 - k * 0.002, h, d), gelcoat, 0.75, top - 0.03 - h / 2, sternZ + d / 2, 0, 0, 0, false, LG); add(new THREE.BoxGeometry(1.24, 0.03, 0.235), teak, 0.75, top - 0.015, sternZ + d - 0.122, 0, 0, 0, false, LG); }); // four steps from the gate down to the platform
    for (const lx of [0.55, 0.95]) add(new THREE.CylinderGeometry(0.018, 0.018, 1.5, 8), railMat, lx, 0.78, sternZ + 1.52, 0, 0, 0, false, LG);
    for (let k = 0; k < 5; k++) add(new THREE.CylinderGeometry(0.015, 0.015, 0.4, 8), railMat, 0.75, 0.18 + k * 0.25, sternZ + 1.52, 0, 0, Math.PI / 2, false, LG);
    add(new THREE.BoxGeometry(3.4, 0.36, 0.03), stripeMat, -2.2, 2.05, sternZ + 0.01, 0, 0, 0, false, LG);
    addLifeRing(2.6, UPPER_FLOOR_Y + 0.52, DECK.aftZ + 0.08); addLifeRing(-hw + 0.2, UPPER_FLOOR_Y + 0.52, 4.6, 0, Math.PI / 2);
    for (const dx of [-3.3, -1.3]) { add(new THREE.CylinderGeometry(0.035, 0.045, 1.5, 8), railMat, dx, 3.0, sternZ + 0.25, 0.45, 0, 0, false); add(new THREE.CylinderGeometry(0.01, 0.01, 0.75, 6), ropeMat, dx, 3.2, sternZ + 0.62, 0, 0, 0, false); }
    for (const dz of [-0.4, 0.4]) add(new THREE.CapsuleGeometry(0.21, 2.5, 8, 14), dinghyMat, -2.3, 2.72, sternZ + 0.78 + dz, 0, 0, Math.PI / 2);
    add(new THREE.BoxGeometry(2.5, 0.1, 0.8), dinghyTrim, -2.3, 2.6, sternZ + 0.78, 0, 0, 0, false); for (const tx of [-2.9, -1.9]) add(new THREE.BoxGeometry(0.26, 0.04, 0.85), teak, tx, 2.84, sternZ + 0.78, 0, 0, 0, false); add(new THREE.BoxGeometry(0.28, 0.5, 0.26), darkTrim, -0.95, 2.86, sternZ + 0.78, 0, 0, 0, false);

    // --- 3. CABIN SHELL: openings line up with the windows and doors inside ---
    const Y1 = UPPER_FLOOR_Y, wTop = WIN_Y + WIN_H / 2, wBot = WIN_Y - WIN_H / 2, yT = ROOF_Y - 0.17, cx = CABIN.halfX + 0.05, cz0 = CABIN.z0 - 0.05, zf = CABIN.z0 - 0.08, zb = CABIN.z1 + 0.055;
    const wallBox = (w, h, d, x, y, z, m = cabinMat) => { if (w > 0.02 && h > 0.02 && d > 0.02) add(new THREE.BoxGeometry(w, h, d), m, x, y, z); };
    for (const s of [-1, 1]) {
      wallBox(0.06, wBot - Y1 + 0.06, zb - zf, s * cx, (Y1 - 0.06 + wBot) / 2, (zf + zb) / 2); wallBox(0.06, yT - wTop, zb - zf, s * cx, (yT + wTop) / 2, (zf + zb) / 2);
      let p = zf; for (const [z, w] of [...SIDE_WINDOWS, [zb, 0]]) { wallBox(0.06, WIN_H, z - w / 2 - p, s * cx, WIN_Y, (p + z - w / 2) / 2, pillarMat); p = z + w / 2; }
      add(new THREE.BoxGeometry(0.03, 0.05, zb - zf), stripeMat, s * (cx + 0.045), wBot - 0.13, (zf + zb) / 2, 0, 0, 0, false);
      add(new THREE.BoxGeometry(0.05, 0.03, zb - zf - 0.4), railMat, s * (cx + 0.09), wBot - 0.28, (zf + zb) / 2, 0, 0, 0, false); // hand rail for walking forward
    }
    {
      const d0 = FRONT_DOOR.x - FRONT_DOOR.w / 2, d1 = FRONT_DOOR.x + FRONT_DOOR.w / 2, dTop = Y1 + 2.0;
      for (const [a, b] of [[-cx, d0], [d1, cx]]) { wallBox(b - a, wBot - Y1 + 0.06, 0.06, (a + b) / 2, (Y1 - 0.06 + wBot) / 2, cz0); wallBox(b - a, yT - wTop, 0.06, (a + b) / 2, (yT + wTop) / 2, cz0); }
      let p = -cx; for (const [x, w] of [FRONT_WINDOWS[0], [FRONT_DOOR.x, FRONT_DOOR.w], FRONT_WINDOWS[1], [cx, 0]]) { wallBox(x - w / 2 - p, WIN_H, 0.06, (p + x - w / 2) / 2, WIN_Y, cz0, pillarMat); p = x + w / 2; }
      wallBox(FRONT_DOOR.w, yT - dTop, 0.06, FRONT_DOOR.x, (yT + dTop) / 2, cz0);
    }
    // Roof slab with a slim shadow line, opened for the bridge stairs
    const slab = (y, t, m, grow) => { const x0 = -3.6 - grow, x1 = 3.6 + grow, z0 = -4.95 - grow, z1 = 5.85 + grow, a0 = STAIR2.x0 - 0.02, a1 = STAIR2.x1 + 0.02, b0 = STAIR2.zBottom - 0.2, b1 = STAIR2.zTop + 0.08; const f = (p0, p1, q0, q1) => wallBox(p1 - p0, t, q1 - q0, (p0 + p1) / 2, y, (q0 + q1) / 2, m); f(x0, x1, z0, b0); f(x0, x1, b1, z1); f(x0, a0, b0, b1); f(a1, x1, b0, b1); };
    slab(ROOF_Y - 0.115, 0.12, cabinMat, 0); slab(ROOF_Y - 0.13, 0.035, stripeMat, 0.02);
    // Solar panels on the roof ahead of the bridge
    const pv = new THREE.MeshPhysicalMaterial({ color: 0x10233d, roughness: 0.16, metalness: 0.4, clearcoat: 1 });
    for (let i = 0; i < 4; i++) { add(new THREE.BoxGeometry(1.56, 0.03, 1.5), railMat, -2.46 + i * 1.64, ROOF_Y - 0.03, -4.0, 0, 0, 0, false); add(new THREE.BoxGeometry(1.5, 0.03, 1.44), pv, -2.46 + i * 1.64, ROOF_Y - 0.022, -4.0, 0, 0, 0, false); for (let k = 1; k < 4; k++) add(new THREE.BoxGeometry(1.5, 0.004, 0.012), railMat, -2.46 + i * 1.64, ROOF_Y - 0.005, -4.72 + k * 0.36, 0, 0, 0, false); }

    // --- 4. OPEN-AIR BRIDGE: low coaming and tinted windscreen, open sky above ---
    const fz = FLY.z0 - 0.03, fx = FLY.halfX - 0.01;
    wallBox(fx * 2 + 0.12, 0.62, 0.12, 0, ROOF_Y + 0.31, fz); for (const s of [-1, 1]) wallBox(0.12, 0.62, 1.44, s * fx, ROOF_Y + 0.31, fz + 0.72);
    wallBox(fx * 2 + 0.2, 0.05, 0.18, 0, ROOF_Y + 0.645, fz, stripeMat);
    const flyGlass = new THREE.MeshPhysicalMaterial({ color: 0xa8d0e6, transparent: true, opacity: 0.32, roughness: 0.05, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03, reflectivity: 0.92, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false });
    add(new THREE.BoxGeometry(fx * 2, 0.6, 0.04), flyGlass, 0, ROOF_Y + 0.94, fz + 0.1, 0.34, 0, 0, false); for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.04, 0.5, 1.2), flyGlass, s * fx, ROOF_Y + 0.9, fz + 0.76, 0, 0, 0, false);
    add(new THREE.CylinderGeometry(0.018, 0.018, fx * 2, 8), railMat, 0, ROOF_Y + 1.23, fz + 0.21, 0, 0, Math.PI / 2, false);

    // --- 5. RADAR ARCH (both boats) and signal mast (trawler) ---
    const ax = FLY.halfX + 0.08, az = 4.55, aTop = ROOF_Y + 2.5;
    for (const s of [-1, 1]) { add(new THREE.BoxGeometry(0.16, 2.6, 0.5), isCat ? cabinMat : darkTrim, s * ax, ROOF_Y + 1.2, az, 0.2, 0, 0); }
    add(new THREE.BoxGeometry(ax * 2 + 0.16, 0.16, 0.56), cabinMat, 0, aTop, az + 0.24); add(new THREE.BoxGeometry(ax * 2 + 0.2, 0.04, 0.6), stripeMat, 0, aTop - 0.05, az + 0.24, 0, 0, 0, false);
    add(new THREE.CylinderGeometry(0.42, 0.46, 0.24, 20), cabinMat, 0, aTop + 0.2, az + 0.24); add(new THREE.SphereGeometry(0.2, 16, 12), cabinMat, -1.0, aTop + 0.24, az + 0.24); add(new THREE.SphereGeometry(0.13, 12, 10), cabinMat, 1.0, aTop + 0.19, az + 0.24);
    if (!isCat) {
      add(new THREE.CylinderGeometry(0.07, 0.12, 2.4, 12), cabinMat, 0, aTop + 1.4, az + 0.24); add(new THREE.BoxGeometry(1.9, 0.06, 0.1), cabinMat, 0, aTop + 1.9, az + 0.24); add(new THREE.CylinderGeometry(0.24, 0.27, 0.16, 16), cabinMat, 0, aTop + 2.62, az + 0.24);
      add(new THREE.CapsuleGeometry(0.3, 1.2, 6, 12), whiteBandMat, 2.2, ROOF_Y + 0.33, -3.3, 0, 0, Math.PI / 2);
    }

    // Antennas, Navigation Lights & Blinking Masthead Beacon
    add(new THREE.CylinderGeometry(0.01, 0.018, 1.65, 6), railMat, -2.6, aTop + 0.85, az + 0.24, 0, 0, -0.06, false);
    add(new THREE.CylinderGeometry(0.01, 0.018, 1.50, 6), railMat, 2.6, aTop + 0.8, az + 0.24, 0, 0, 0.06, false);
    add(new THREE.SphereGeometry(0.055, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff2b2b }), -fx - 0.1, ROOF_Y + 0.5, fz + 0.2, 0, 0, 0, false);
    add(new THREE.SphereGeometry(0.055, 8, 8), new THREE.MeshBasicMaterial({ color: 0x22e568 }), fx + 0.1, ROOF_Y + 0.5, fz + 0.2, 0, 0, 0, false);

    const beaconMat = new THREE.MeshStandardMaterial({ color: 0xff3b2f, emissive: 0xff2211, emissiveIntensity: 1.4, roughness: 0.2 });
    this.beaconMesh = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), beaconMat);
    this.beaconMesh.position.set(0, aTop + (isCat ? 0.4 : 2.8), az + 0.24);
    this.beaconMesh.userData.noMerge = true;
    vesselRoot.add(this.beaconMesh);

    // Deployable Solar Panel Wings mounted on the aft arch crossbar (keeps top bridge 100% open sky!)
    const panelFrame = new THREE.MeshStandardMaterial({ color: 0x2c3642, roughness: 0.45, metalness: 0.65 });
    const panelCell = new THREE.MeshStandardMaterial({ color: 0x162944, roughness: 0.2, metalness: 0.5 });
    const buildWing = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 1.15, aTop + 0.12, az + 0.24);
      pivot.userData.noMerge = true;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.045, 0.72), panelFrame);
      frame.position.set(side * 0.48, 0, 0);
      pivot.add(frame);
      const cell = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.05, 0.64), panelCell);
      cell.position.set(side * 0.48, 0.004, 0);
      pivot.add(cell);
      vesselRoot.add(pivot);
      return pivot;
    };
    this.solarWingL = buildWing(-1);
    this.solarWingR = buildWing(1);

    // Marine Searchlight on forward bridge coaming (L key)
    const slHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.20, 12), darkTrim);
    slHousing.rotation.x = Math.PI / 2;
    slHousing.position.set(1.5, ROOF_Y + 0.76, fz - 0.08);
    slHousing.userData.noMerge = true;
    vesselRoot.add(slHousing);
    this.searchlightLens = new THREE.Mesh(new THREE.CircleGeometry(0.09, 12), new THREE.MeshBasicMaterial({ color: 0x222933 }));
    this.searchlightLens.position.set(1.5, ROOF_Y + 0.76, fz - 0.19);
    this.searchlightLens.rotation.y = Math.PI;
    this.searchlightLens.userData.noMerge = true;
    vesselRoot.add(this.searchlightLens);
    this.searchlightSpot = new THREE.SpotLight(0xfff4d6, 0, 85, Math.PI / 6.5, 0.45, 1.2);
    this.searchlightSpot.position.set(1.5, ROOF_Y + 0.76, fz - 0.24);
    const slTarget = new THREE.Object3D();
    slTarget.position.set(1.5, 2.0, -34);
    vesselRoot.add(slTarget);
    this.searchlightSpot.target = slTarget;
    vesselRoot.add(this.searchlightSpot);
    const beamGeo = new THREE.ConeGeometry(3.6, 30, 16, 1, true);
    beamGeo.translate(0, -15, 0);
    beamGeo.rotateX(Math.PI / 2);
    this.searchlightBeam = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({ color: 0xfff0cc, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
    );
    this.searchlightBeam.position.set(1.5, ROOF_Y + 0.76, fz - 0.24);
    this.searchlightBeam.visible = false;
    this.searchlightBeam.userData.noMerge = true;
    vesselRoot.add(this.searchlightBeam);

    try {
      separateCoplanar(vesselRoot);
      // r30: the hull always gives way to the cabin parts that touch it (no flicker where they meet)
      vesselRoot.traverse((o) => { const m = o.material; if (m && !Array.isArray(m) && !m.polygonOffset) { m.polygonOffset = true; m.polygonOffsetFactor = 0.6; m.polygonOffsetUnits = 8; } });
      mergeStaticMeshes(vesselRoot); mergeStaticMeshes(this.lowerHullGroup);
    } catch (e) { console.warn('hull merge skipped', e); }

    // Twin brass propellers, turning under the hull just ahead of the rudders
    for (const sd of [-1, 1]) this._addPropeller(vesselRoot, brass, sd, sd * 2.2, PROP.y, PROP.z, PROP.tilt);
  }

  /** r31: the sailing sloop has its own builder; none of the big-boat gear (solar wings, searchlight) is fitted. */
  _buildSloop(root) {
    this.solarWingL = this.solarWingR = this.beaconMesh = this.bridgedeckHoleCap = null;
    this.searchlightSpot = this.searchlightBeam = this.searchlightLens = null; this.searchlightOn = false;
    this.hullMat = (isKetch() ? buildKetch : buildSloop)(this, root);
    try {
      separateCoplanar(root);
      root.traverse((o) => { const m = o.material; if (m && !m.polygonOffset) { m.polygonOffset = true; m.polygonOffsetFactor = 0.6; m.polygonOffsetUnits = 8; } });
      mergeStaticMeshes(root);
    } catch (e) { console.warn('hull merge skipped', e); }
    const p = this.sloopProp; this._addPropeller(root, sloopMats().bronze, 1, p.x, p.y, p.z, 0, p.r / 0.47);
  }

  _addPropeller(root, brass, sd, x, y, z, tilt, scale = 1) {
      const mount = new THREE.Group(); mount.position.set(x, y, z); mount.rotation.x = tilt; mount.scale.setScalar(scale);
      const hub = new THREE.Group(); hub.userData.noMerge = true;
      const boss = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.2, 6, 14), brass); boss.rotation.x = Math.PI / 2; hub.add(boss);
      for (let k = 0; k < 4; k++) {
        const arm = new THREE.Group(); arm.rotation.z = k * Math.PI / 2;
        const g = new THREE.SphereGeometry(1, 14, 10); g.scale(0.15, 0.215, 0.016);
        const q = g.attributes.position; for (let i = 0; i < q.count; i++) { const an = sd * (0.95 - (q.getY(i) + 0.215) * 1.1), x = q.getX(i), z = q.getZ(i); q.setXYZ(i, x * Math.cos(an) + z * Math.sin(an), q.getY(i) + 0.25, -x * Math.sin(an) + z * Math.cos(an)); }
        g.computeVertexNormals(); arm.add(new THREE.Mesh(g, brass)); hub.add(arm);
      }
      mount.add(hub); root.add(mount); this.propellers.push(hub);
  }

  toggleDrive() { this.targetMoving = !this.targetMoving; if (!this.targetMoving) this.brakeImpulse = 1.0; }
  setMoving(moving) { if (this.targetMoving && !moving) this.brakeImpulse = 1.0; this.targetMoving = !!moving; }
  isStopped() { return this.speed < 0.08 && !this.targetMoving; }
  getSpeedMph() { return this.speed * 2.23694; }
  getMiles() { return (this.s + this.sOffset) / 1609.344; }
  toggleSearchlight() { this.searchlightOn = !this.searchlightOn; return this.searchlightOn; }
  toggleSolarFold() { this.solarManualFold = !this.solarManualFold; return !this.solarManualFold; }
  toggleAirSuspension() {
    this.airSuspension = !this.airSuspension;
    try { localStorage.setItem('ironhearth_airsusp', this.airSuspension ? 'on' : 'off'); } catch {}
    return this.airSuspension;
  }
  triggerSmokeScreen() {
    if (this.smokeTimer > 0) return false;
    this.smokeTimer = 9.0;
    const base = new THREE.Vector3(0, 2.8, 8.2);
    if (isSloop()) base.set(0, 2.2, SL.stern + 0.3);
    this.group.localToWorld(base);
    for (const sp of this.smokeClouds) {
      sp.position.copy(base).add(new THREE.Vector3((Math.random() - 0.5) * 3.0, Math.random() * 1.1, (Math.random() - 0.5) * 2.2));
      sp.userData.vel.set((Math.random() - 0.5) * 0.8, 0.45 + Math.random() * 0.35, (Math.random() - 0.5) * 0.8);
      sp.userData.life = 5.0 + Math.random() * 3.0;
      sp.visible = true;
      sp.material.opacity = 0.52;
    }
    return true;
  }
  triggerMuzzleFlash() {}
  getTurretEyeWorld(target = new THREE.Vector3()) { return target.copy(this.group.position); }
  setInsideMode(inside) { this.isInside = !!inside; }
  setBelowDeckMode(below) { if (this.lowerHullGroup) this.lowerHullGroup.visible = !below; }
  setExteriorSeal(sealed) { if (this.bridgedeckHoleCap) this.bridgedeckHoleCap.visible = !!sealed; }

  update(dt, theme = 'ocean', weather = null) {
    const windMph = weather ? weather.windMph || 0 : 0;
    const sl = isSloop(); // r31: the sails are for show, so wind never changes the sloop's speed
    const headwindFactor = windMph > 65 && !sl ? Math.max(0.55, 1 - (windMph - 65) * 0.004) : 1.0;

    const gearSpeed = GEAR_SPEEDS_MPS[this.gear] || CRUISE_SPEED_MPS;
    const targetSpeed = this.targetMoving ? Math.min(gearSpeed * headwindFactor, this.speedCap) : 0;
    const accel = this.targetMoving ? (this.speed > targetSpeed ? 0.9 : 1.1) : 1.5;
    if (this.speed < targetSpeed) this.speed = Math.min(targetSpeed, this.speed + accel * dt);
    else if (this.speed > targetSpeed) this.speed = Math.max(targetSpeed, this.speed - accel * dt);

    this.brakeImpulse = Math.max(0, this.brakeImpulse - dt * 1.4);
    this.s += this.speed * dt;
    this.floating = true;
    this._floatBlend = 1;

    const suspTarget = this.airSuspension ? 1 : 0;
    this._airSuspBlend += (suspTarget - this._airSuspBlend) * Math.min(1, dt * 3.0);
    if (Math.abs(suspTarget - this._airSuspBlend) < 0.0005) this._airSuspBlend = suspTarget;
    const sb = this._airSuspBlend;

    const pos = this.route.getPoint(this.s, this.currentPos, theme);
    const tangent = this.route.getTangent(this.s, this._tmpTan, theme);
    pos.y = SEA_LEVEL;

    const forward = this._tmpFwd.set(tangent.x, 0, tangent.z).normalize();
    const up = this._tmpUp.set(0, 1, 0);
    const right = this._tmpRight.crossVectors(forward, up).normalize();

    const t = performance.now() * 0.001;
    const oc = this.ocean;
    const seaRotScale = 1 - 0.85 * sb;

    if (oc) {
      const S = this._oceanS || (this._oceanS = [{}, {}, {}, {}, {}]);
      const c0 = oc.sample(pos.x, pos.z, S[0]).y;
      const fo = sl ? SL.fo : 7.4, af = sl ? SL.fo : 7.2, si = sl ? SL.si : 3.3; // where the hull feels the waves
      const pb = oc.sample(pos.x + forward.x * fo - right.x * si, pos.z + forward.z * fo - right.z * si, S[1]).y;
      const sbw = oc.sample(pos.x + forward.x * fo + right.x * si, pos.z + forward.z * fo + right.z * si, S[2]).y;
      const ps = oc.sample(pos.x - forward.x * af - right.x * si, pos.z - forward.z * af - right.z * si, S[3]).y;
      const ss = oc.sample(pos.x - forward.x * af + right.x * si, pos.z - forward.z * af + right.z * si, S[4]).y;

      const avgWaveY = (c0 * 2 + pb + sbw + ps + ss) / 6;
      const peakWaveY = Math.max(c0, pb, sbw, ps, ss);
      const surfY = avgWaveY - FLOAT_DRAFT;
      const minCrestY = peakWaveY - (sl ? 1.5 : SALOON_WINDOW_BOTTOM_Y - 0.45);
      const targetSeaY = Math.max(surfY, minCrestY);

      const rollMult = this.boatType === 'catamaran' ? 0.58 : sl ? 0.5 : 0.88; // a heavy lead keel holds the sloop steady
      const tgtPitch = THREE.MathUtils.clamp(Math.atan2((pb + sbw) * 0.5 - (ps + ss) * 0.5, fo + af), -0.34, 0.34);
      const tgtRoll = THREE.MathUtils.clamp(Math.atan2((sbw + ss) * 0.5 - (pb + ps) * 0.5, si * 2) * rollMult, -0.28, 0.28);
      this._seaPitch = (this._seaPitch || 0) + (tgtPitch - (this._seaPitch || 0)) * Math.min(1, dt * 2.8);
      this._seaRoll = (this._seaRoll || 0) + (tgtRoll - (this._seaRoll || 0)) * Math.min(1, dt * 2.8);

      const yRate = 4.0 - 2.2 * sb;
      this._seaY = this._seaY === undefined ? targetSeaY : this._seaY + (targetSeaY - this._seaY) * Math.min(1, dt * yRate);
      pos.y = this._seaY;

      this._tmpNegFwd.copy(forward).negate();
      this._tmpBasis.makeBasis(right, up, this._tmpNegFwd);
      this._tmpQuat.setFromRotationMatrix(this._tmpBasis);
      this._tmpSwayEuler.set(this._seaPitch * seaRotScale, 0, this._seaRoll * seaRotScale);
      this._tmpSwayQuat.setFromEuler(this._tmpSwayEuler);
      this._tmpQuat.multiply(this._tmpSwayQuat);
    }

    this.group.position.copy(pos);
    this.group.quaternion.slerp(this._tmpQuat, Math.min(1, dt * 7));
    this.group.updateMatrixWorld(false);
    this.headingRad = Math.atan2(forward.x, -forward.z);

    if (this.hullMat && weather) this.hullMat.roughness = 0.28 - (weather.wetness || 0) * 0.14;
    if (this.speed > 0.03) {
      const spin = this.speed * dt * 7.0;
      for (const p of this.propellers) p.rotation.z += spin;
    }

    if (sl) animateSloop(this, dt, windMph * 0.447);

    this._wakeEmit = (this._wakeEmit || 0) - dt;
    if (this.speed > 0.35 && this._wakeEmit <= 0) {
      this._wakeEmit = 0.12;
      const wakeXs = sl ? [0] : [-3.3, 0, 3.3];
      for (const wx of wakeXs) {
        const sp = this.wakeParticles.find((w) => w.userData.life <= 0);
        if (!sp) break;
        const p = new THREE.Vector3(wx + (Math.random() - 0.5) * (sl ? 0.9 : 1.6), FLOAT_DRAFT + 0.04, isKetch() ? 4.7 : sl ? 6.4 : HULL.sternZ + 0.3);
        this.group.localToWorld(p);
        sp.position.copy(p);
        sp.userData.life = 1.3 + Math.random() * 0.7;
        sp.userData.maxLife = sp.userData.life;
        sp.userData.vel.set((Math.random() - 0.5) * 0.35, 0.2 + Math.random() * 0.18, (Math.random() - 0.5) * 0.35);
        sp.visible = true;
      }
    }
    for (const sp of this.wakeParticles) {
      if (sp.userData.life <= 0) continue;
      sp.userData.life -= dt;
      if (sp.userData.life <= 0) { sp.visible = false; continue; }
      sp.position.addScaledVector(sp.userData.vel, dt);
      const f = sp.userData.life / sp.userData.maxLife;
      sp.material.opacity = f * 0.34;
      sp.scale.setScalar(sp.userData.base * (1.7 - f * 0.7));
    }

    const solarGoal = !this.solarManualFold && this.isStopped() ? 1 : 0;
    this.solarDeploy += (solarGoal - this.solarDeploy) * Math.min(1, dt * 2.4);
    if (this.solarWingL && this.solarWingR) {
      this.solarWingL.rotation.z = (1 - this.solarDeploy) * 0.18;
      this.solarWingR.rotation.z = -(1 - this.solarDeploy) * 0.18;
      this.solarWingL.position.x = -1.7 - this.solarDeploy * 0.25;
      this.solarWingR.position.x = 1.7 + this.solarDeploy * 0.25;
    }

    if (this.searchlightSpot) this.searchlightSpot.intensity = this.searchlightOn ? 18 : 0;
    if (this.searchlightBeam) {
      this.searchlightBeam.visible = this.searchlightOn;
      this.searchlightBeam.material.opacity = this.searchlightOn ? 0.11 : 0;
    }
    if (this.searchlightLens) this.searchlightLens.material.color.setHex(this.searchlightOn ? 0xfff5d6 : 0x222933);
    if (this.beaconMesh) this.beaconMesh.material.emissiveIntensity = Math.sin(t * 3.2) > 0.65 ? 2.2 : 0.25;

    if (this.smokeTimer > 0) this.smokeTimer = Math.max(0, this.smokeTimer - dt);
    for (const sp of this.smokeClouds) {
      if (sp.userData.life <= 0) continue;
      sp.userData.life -= dt;
      if (sp.userData.life <= 0) { sp.visible = false; continue; }
      sp.position.addScaledVector(sp.userData.vel, dt);
      sp.material.opacity = Math.min(0.52, sp.userData.life * 0.12);
      sp.scale.addScalar(dt * 0.40);
    }
  }
}
