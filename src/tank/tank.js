import { BODY_SCALE_X } from './dims.js?v=20261217133650';
import * as THREE from 'three';
import { mergeStaticMeshes } from '../graphics/mergeStatic.js?v=20261217133650';
import { SEA_LEVEL } from '../world/ocean.js?v=20261217133650';

export const BOAT_TYPES = ['catamaran', 'trawler'];
export const BOAT_LABELS = {
  catamaran: '50ft Cruising Catamaran',
  trawler: 'Expedition Trawler Yacht',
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

// Compact 40% smaller boat (~9.6m long x 4.6m wide)
// Below-deck quarters sit at y=0.65..2.45; waterline at FLOAT_DRAFT=1.45; Main Deck at y=2.55; Bridge at y=4.65.
const FLOAT_DRAFT = 1.45;
const SALOON_WINDOW_BOTTOM_Y = 3.22;

function makeHullGeo(hw, bowZ, sternZ, yBottom, yTop, bowFlare = 0.20) {
  const shape = new THREE.Shape();
  shape.moveTo(0, bowZ);
  shape.bezierCurveTo(hw * 0.50, bowZ + 0.55, hw * 0.92, bowZ + 1.65, hw, bowZ + 3.0);
  shape.lineTo(hw, sternZ - 1.6);
  shape.bezierCurveTo(hw * 0.98, sternZ - 0.65, hw * 0.92, sternZ - 0.2, hw * 0.84, sternZ);
  shape.lineTo(-hw * 0.84, sternZ);
  shape.bezierCurveTo(-hw * 0.92, sternZ - 0.2, -hw * 0.98, sternZ - 0.65, -hw, sternZ - 1.6);
  shape.lineTo(-hw, bowZ + 3.0);
  shape.bezierCurveTo(-hw * 0.92, bowZ + 1.65, -hw * 0.50, bowZ + 0.55, 0, bowZ);

  const depth = Math.max(0.05, yTop - yBottom);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: Math.min(0.05, depth * 0.2),
    bevelSize: 0.035,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, yTop, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp((y - yBottom) / depth, 0, 1);
    const xTaper = yBottom < 1.2 ? 0.58 + 0.42 * t : 1.0;
    pos.setX(i, pos.getX(i) * xTaper);
    const bowLift = z < bowZ + 2.2 ? ((bowZ + 2.2 - z) / 2.2) * bowFlare * t : 0;
    pos.setY(i, y + bowLift);
  }
  geo.computeVertexNormals();
  return geo;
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
    for (let i = 0; i < 16; i++) {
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
      this.body.remove(this.body.children[0]);
    }
    this.propellers = [];

    const vesselRoot = new THREE.Group();
    this.body.add(vesselRoot);
    this.lowerHullGroup = new THREE.Group();
    this.lowerHullGroup.userData.noMerge = true;
    vesselRoot.add(this.lowerHullGroup);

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
      map: this.textures.wood,
      normalMap: this.textures.woodNormal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      color: P.wood,
      roughness: 0.68,
      metalness: 0.04,
    });
    const darkTrim = new THREE.MeshStandardMaterial({ color: P.trim, roughness: 0.42, metalness: 0.38 });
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

    // --- 1. COMPACT 40% SMALLER HULLS (Beam ~4.6m, Length ~9.6m, deck top y=2.48 strictly below interior MAIN_DECK=2.55!) ---
    if (type === 'catamaran') {
      const hLow = makeHullGeo(0.76, -4.95, 4.55, 0.0, 1.38, 0.18);
      const hMid = makeHullGeo(0.77, -4.95, 4.55, 1.38, 1.56, 0.18);
      const hTop = makeHullGeo(0.78, -4.95, 4.55, 1.56, 2.48, 0.18);
      for (const side of [-1, 1]) {
        const hx = side * 1.54;
        add(hLow, antifoul, hx, 0, 0, 0, 0, 0, true, this.lowerHullGroup);
        add(hMid, stripeMat, hx, 0, 0, 0, 0, 0, true, this.lowerHullGroup);
        add(hTop, gelcoat, hx, 0, 0, 0, 0, 0, true, this.lowerHullGroup);
        // Teak foredeck walking strip + foredeck hatch + cleats + winch
        add(new THREE.BoxGeometry(0.95, 0.04, 2.45), teak, hx, 2.50, -3.02, 0, 0, 0, false);
        addDeckHatch(hx, 2.52, -2.85, 0.50, 0.46);
        addCleat(hx + side * 0.44, 2.52, -4.05);
        addCleat(hx + side * 0.56, 2.52, 0.25);
        addWinch(hx + side * 0.48, 2.52, 2.55);
        // Aft teak swim steps + stainless boarding ladder (port side fixed, starboard side connects to swim gate!)
        add(new THREE.BoxGeometry(1.02, 0.06, 0.42), teak, hx, 2.08, 4.02, 0, 0, 0, false);
        add(new THREE.BoxGeometry(0.98, 0.06, 0.42), teak, hx, 1.72, 4.38, 0, 0, 0, false);
        for (const lx of [-0.18, 0.18]) {
          add(new THREE.CylinderGeometry(0.015, 0.015, 1.15, 6), railMat, hx + lx, 1.38, 4.62, 0, 0, 0, false);
        }
        for (let r = 0; r < 4; r++) {
          add(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 6), railMat, hx, 0.95 + r * 0.28, 4.62, 0, 0, Math.PI / 2, false);
        }
        // Rub-rail, side fenders (4 per side) & brass porthole rings for below-deck cabins
        add(new THREE.BoxGeometry(0.07, 0.07, 8.8), darkTrim, hx + side * 0.79, 2.44, -0.1, 0, 0, 0, false);
        for (const fz of [-2.4, -0.6, 1.2, 3.0]) {
          add(new THREE.CapsuleGeometry(0.09, 0.34, 6, 8), fenderMat, hx + side * 0.85, 1.98, fz, 0, 0, 0, false, this.lowerHullGroup);
          add(new THREE.CylinderGeometry(0.009, 0.009, 0.42, 6), ropeMat, hx + side * 0.83, 2.28, fz, 0, 0, 0, false, this.lowerHullGroup);
        }
        for (const pz of (side < 0 ? [-1.05, -0.15, 1.30] : [-1.05, 0.05, 1.15])) {
          add(new THREE.TorusGeometry(0.205, 0.03, 10, 20), brass, hx + side * 0.79, 1.72, pz, 0, Math.PI / 2, 0, false, this.lowerHullGroup);
        }
        // Bow pulpit & side safety railings
        addRailingSegment(hx + side * 0.68, -4.35, hx + side * 0.68, 3.85, 2.48, 0.94, 7);
        addRailingSegment(hx - side * 0.34, -4.35, hx + side * 0.68, -4.35, 2.48, 0.94, 2);
      }
      // Forward crossbeam, bowsprit, anchor windlass + anchor + chain & trampoline nets
      add(new THREE.BoxGeometry(3.35, 0.22, 0.28), cabinMat, 0, 2.42, -4.22);
      add(new THREE.BoxGeometry(0.20, 0.20, 3.25), cabinMat, 0, 2.42, -3.28);
      add(new THREE.BoxGeometry(0.28, 0.14, 0.48), railMat, 0, 2.50, -4.92, 0, 0, 0, false);
      add(new THREE.CylinderGeometry(0.11, 0.13, 0.20, 10), darkTrim, 0, 2.60, -4.32, 0, 0, 0, false); // windlass
      add(new THREE.BoxGeometry(0.08, 0.04, 0.52), railMat, 0, 2.54, -4.64, 0, 0, 0, false); // anchor chain
      add(new THREE.ConeGeometry(0.14, 0.36, 4), railMat, 0, 2.34, -5.08, 0.5, 0, 0, false); // anchor fluke
      add(new THREE.PlaneGeometry(0.96, 2.15), trampMat, -0.56, 2.44, -3.12, -Math.PI / 2, 0, 0, false);
      add(new THREE.PlaneGeometry(0.96, 2.15), trampMat, 0.56, 2.44, -3.12, -Math.PI / 2, 0, 0, false);
      // Bow sun-lounge cushion
      add(new THREE.BoxGeometry(2.2, 0.18, 0.68), cabinMat, 0, 2.36, -1.96);
      add(new THREE.BoxGeometry(2.0, 0.10, 0.56), cushion, 0, 2.50, -1.96, 0, 0, 0, false);
    } else {
      // Expedition Trawler Yacht — navy steel hull, Portuguese bridge, windlass, hatches, winches, cleats
      const bowZ = -5.15;
      const flare = 0.28;
      add(makeHullGeo(2.34, bowZ, 4.45, 0.0, 1.38, flare), antifoul, 0, 0, 0, 0, 0, 0, true, this.lowerHullGroup);
      add(makeHullGeo(2.36, bowZ, 4.45, 1.38, 1.60, flare), stripeMat, 0, 0, 0, 0, 0, 0, true, this.lowerHullGroup);
      add(makeHullGeo(2.38, bowZ, 4.45, 1.60, 2.48, flare), gelcoat, 0, 0, 0, 0, 0, 0, true, this.lowerHullGroup);
      add(new THREE.BoxGeometry(3.0, 0.04, 2.45), teak, 0, 2.50, -3.10, 0, 0, 0, false);
      addDeckHatch(-0.78, 2.52, -2.85, 0.56, 0.50);
      addDeckHatch(0.78, 2.52, -2.85, 0.56, 0.50);
      // Bow anchor windlass + chain + steel anchor
      add(new THREE.CylinderGeometry(0.14, 0.18, 0.26, 10), darkTrim, 0, 2.64, -4.15, 0, 0, 0, false);
      add(new THREE.BoxGeometry(0.10, 0.05, 0.72), railMat, 0, 2.55, -4.55, 0, 0, 0, false);
      add(new THREE.ConeGeometry(0.16, 0.42, 4), railMat, 0, 2.30, -5.06, 0.45, 0, 0, false);
      // Stern swim platform + boarding ladder for trawler
      add(new THREE.BoxGeometry(3.60, 0.08, 0.62), teak, 0, 1.78, 4.42, 0, 0, 0, false);
      for (const lx of [0.58, 0.94]) {
        add(new THREE.CylinderGeometry(0.015, 0.015, 1.15, 6), railMat, lx, 1.38, 4.74, 0, 0, 0, false);
      }
      for (let r = 0; r < 4; r++) {
        add(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 6), railMat, 0.76, 0.95 + r * 0.28, 4.74, 0, 0, Math.PI / 2, false);
      }
      for (const side of [-1, 1]) {
        add(new THREE.BoxGeometry(0.08, 0.08, 8.6), darkTrim, side * 2.40, 2.44, -0.1, 0, 0, 0, false);
        addCleat(side * 2.02, 2.52, -3.25);
        addCleat(side * 2.12, 2.52, 0.35);
        addWinch(side * 2.04, 2.52, 2.65);
        for (const fz of [-2.2, -0.4, 1.3, 3.0]) {
          add(new THREE.CapsuleGeometry(0.10, 0.36, 6, 8), fenderMat, side * 2.46, 1.98, fz, 0, 0, 0, false, this.lowerHullGroup);
          add(new THREE.CylinderGeometry(0.009, 0.009, 0.42, 6), ropeMat, side * 2.44, 2.28, fz, 0, 0, 0, false, this.lowerHullGroup);
        }
        for (const pz of (side < 0 ? [-1.05, -0.15, 1.30] : [-1.05, 0.05, 1.15])) {
          add(new THREE.TorusGeometry(0.205, 0.032, 10, 20), brass, side * 2.39, 1.72, pz, 0, Math.PI / 2, 0, false, this.lowerHullGroup);
        }
        addRailingSegment(side * 2.26, -2.85, side * 2.26, 3.85, 2.48, 0.96, 6);
        addRailingSegment(side * 0.36, bowZ + 0.55, side * 2.26, -2.85, 2.48, 0.96, 3);
      }
      addRailingSegment(-0.36, bowZ + 0.55, 0.36, bowZ + 0.55, 2.48, 0.96, 1);
    }

    const addSlabWithHole = (x0, x1, z0, z1, hx0, hx1, hz0, hz1, yCenter, thickness, mat, cast = true) => {
      const addRect = (ax0, ax1, az0, az1) => {
        const w = ax1 - ax0;
        const d = az1 - az0;
        if (w > 0.02 && d > 0.02) add(new THREE.BoxGeometry(w, thickness, d), mat, (ax0 + ax1) * 0.5, yCenter, (az0 + az1) * 0.5, 0, 0, 0, cast);
      };
      addRect(x0, x1, z0, hz0);
      addRect(x0, x1, hz1, z1);
      addRect(x0, hx0, hz0, hz1);
      addRect(hx1, x1, hz0, hz1);
    };

    // --- 2. COMMON BRIDGEDECK UNDERBODY (slimmer r27 Stairwell #1 hole: X:-0.20..+0.80, Z:-1.62..-1.18) ---
    addSlabWithHole(-2.26, 2.26, -1.775, 3.875, -0.20, 0.80, -1.62, -1.18, 2.475, 0.05, cabinMat, true);
    // Exterior underside seal for Stairwell #1 hole (visible when viewing from outside / swimming so bridgedeck underside is solid!)
    const holeCap = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.05, 0.46), cabinMat);
    holeCap.position.set(0.30, 2.475, -1.40);
    holeCap.receiveShadow = true;
    holeCap.userData.noMerge = true;
    holeCap.visible = false;
    vesselRoot.add(holeCap);
    this.bridgedeckHoleCap = holeCap;

    // Stern Safety Railings (with 0.82m gap at X:+0.34..+1.16 for Stern Swim Gate!), Cleats, Coiled Ropes, Lifebuoy & Stern Tender Dinghy on Davits
    addRailingSegment(-2.14, 3.86, 0.34, 3.86, 2.50, 0.96, 3);
    addRailingSegment(1.16, 3.86, 2.14, 3.86, 2.50, 0.96, 1);
    addRailingSegment(-2.14, 1.90, -2.14, 3.86, 2.50, 0.96, 2);
    addRailingSegment(2.14, 1.90, 2.14, 3.86, 2.50, 0.96, 2);
    addLifeRing(1.66, 3.04, 3.93, 0, 0);
    addLifeRing(-2.20, 3.04, 2.86, 0, Math.PI / 2);
    for (const side of [-1, 1]) {
      addCleat(side * 2.02, 2.50, 3.70, Math.PI / 2);
      add(new THREE.TorusGeometry(0.15, 0.036, 8, 14), ropeMat, side * 1.88, 2.56, 3.45, Math.PI / 2, 0, 0, false);
    }
    // Inflatable Tender Dinghy suspended on stainless stern davits (port stern X:-1.10..-0.02, Z:+4.42 — clear of swim gate!)
    for (const dx of [-1.42, -0.28]) {
      add(new THREE.CylinderGeometry(0.024, 0.028, 1.08, 8), railMat, dx, 2.95, 4.02, 0.35, 0, 0, false);
      add(new THREE.CylinderGeometry(0.012, 0.012, 0.45, 6), ropeMat, dx, 2.75, 4.35, 0, 0, 0, false);
    }
    const dgX = -0.85, dgZ = 4.42, dgY = 2.46;
    add(new THREE.CapsuleGeometry(0.17, 1.38, 6, 10), dinghyMat, dgX, dgY, dgZ - 0.24, 0, 0, Math.PI / 2, false);
    add(new THREE.CapsuleGeometry(0.17, 1.38, 6, 10), dinghyMat, dgX, dgY, dgZ + 0.24, 0, 0, Math.PI / 2, false);
    add(new THREE.BoxGeometry(1.42, 0.08, 0.46), dinghyTrim, dgX, dgY - 0.10, dgZ, 0, 0, 0, false);
    add(new THREE.BoxGeometry(0.24, 0.04, 0.56), teak, dgX, dgY + 0.02, dgZ, 0, 0, 0, false); // rowing thwart seat

    // --- 3. MAIN CABIN EXTERIOR SHELL (Y = 2.55 .. 4.58) with smaller realistic marine window cutouts ---
    // Forward bulkhead: lower wall (Y 2.55..3.43), upper header (Y 4.15..4.46), center & corner mullions around 2 windows (X=-0.92 & +0.92, w=1.45, h=0.72)
    add(new THREE.BoxGeometry(4.56, 0.88, 0.12), cabinMat, 0, 2.99, -1.72);
    add(new THREE.BoxGeometry(4.56, 0.34, 0.12), cabinMat, 0, 4.32, -1.72);
    add(new THREE.BoxGeometry(0.39, 0.72, 0.12), cabinMat, 0, 3.79, -1.72);
    add(new THREE.BoxGeometry(0.64, 0.72, 0.12), cabinMat, -1.96, 3.79, -1.72);
    add(new THREE.BoxGeometry(0.64, 0.72, 0.12), cabinMat, 1.96, 3.79, -1.72);
    // Port & Starboard cabin sides: lower wall (Y 2.55..3.43), upper header (Y 4.15..4.46), mullions around 2 windows (Z=-0.68 & +0.86, w=1.18, h=0.72)
    for (const side of [-1, 1]) {
      const sx = side * 2.28;
      add(new THREE.BoxGeometry(0.12, 0.88, 3.64), cabinMat, sx, 2.99, 0.10);
      add(new THREE.BoxGeometry(0.12, 0.34, 3.64), cabinMat, sx, 4.32, 0.10);
      add(new THREE.BoxGeometry(0.12, 0.72, 0.45), cabinMat, sx, 3.79, -1.495);
      add(new THREE.BoxGeometry(0.12, 0.72, 0.36), cabinMat, sx, 3.79, 0.09);
      add(new THREE.BoxGeometry(0.12, 0.72, 0.47), cabinMat, sx, 3.79, 1.685);
    }
    // Upper overhang cornice (top at y=4.60, strictly below BRIDGE_DECK=4.65, WITH SLIMMED r27 BRIDGE STAIRWELL HOLE #2: X:-1.60..-1.12, Z:+0.62..+1.68)
    addSlabWithHole(-2.36, 2.36, -1.855, 3.895, -1.60, -1.12, 0.62, 1.68, 4.54, 0.12, cabinMat, true);
    // Exterior accent fascia trim strictly outside cornice perimeter (zero z-fighting!)
    add(new THREE.BoxGeometry(4.78, 0.052, 0.03), stripeMat, 0, 4.54, -1.875, 0, 0, 0, false);
    add(new THREE.BoxGeometry(4.78, 0.052, 0.03), stripeMat, 0, 4.54, 3.915, 0, 0, 0, false);
    add(new THREE.BoxGeometry(0.03, 0.052, 5.80), stripeMat, -2.38, 4.54, 1.02, 0, 0, 0, false);
    add(new THREE.BoxGeometry(0.03, 0.052, 5.80), stripeMat, 2.38, 4.54, 1.02, 0, 0, 0, false);
    for (const side of [-1, 1]) {
      add(new THREE.BoxGeometry(0.18, 1.98, 0.26), cabinMat, side * 2.14, 3.52, 3.66, -0.10, 0, 0);
      add(new THREE.BoxGeometry(0.18, 1.90, 0.16), darkTrim, side * 2.24, 3.52, -1.68);
      add(new THREE.BoxGeometry(0.18, 1.90, 0.16), darkTrim, side * 2.24, 3.52, 1.88);
    }

    // --- 4. ROOFLESS OPEN-AIR UPPER BRIDGE COAMING & LOW YACHT WINDSCREEN (Y = 4.65 .. 5.75) ---
    // Low perimeter bulwark coaming around the forward open-air bridge (roofless under open sky!)
    add(new THREE.BoxGeometry(3.32, 0.56, 0.12), cabinMat, 0, 4.92, -1.52);
    add(new THREE.BoxGeometry(0.12, 0.56, 1.45), cabinMat, -1.64, 4.92, -0.82);
    add(new THREE.BoxGeometry(0.12, 0.56, 1.45), cabinMat, 1.64, 4.92, -0.82);
    add(new THREE.BoxGeometry(3.36, 0.05, 0.16), stripeMat, 0, 5.20, -1.52, 0, 0, 0, false);
    // Sleek low tinted yacht windscreen ahead of the helm (open sky above!)
    const flyGlass = new THREE.MeshPhysicalMaterial({
      color: 0xa8d0e6, transparent: true, opacity: 0.32, roughness: 0.05, metalness: 0.05,
      clearcoat: 1.0, clearcoatRoughness: 0.03, reflectivity: 0.92, envMapIntensity: 1.6,
      side: THREE.DoubleSide, depthWrite: false,
    });
    add(new THREE.BoxGeometry(3.20, 0.52, 0.04), flyGlass, 0, 5.46, -1.46, -0.32, 0, 0, false);
    add(new THREE.BoxGeometry(0.04, 0.48, 1.15), flyGlass, -1.60, 5.44, -0.92, 0, 0, 0, false);
    add(new THREE.BoxGeometry(0.04, 0.48, 1.15), flyGlass, 1.60, 5.44, -0.92, 0, 0, 0, false);
    // Stainless windscreen grab-rail along top edge
    add(new THREE.CylinderGeometry(0.016, 0.016, 3.24, 8), railMat, 0, 5.72, -1.36, 0, 0, Math.PI / 2, false);

    // --- 5. SIGNATURE VESSEL SUPERSTRUCTURE & RIGGING (Catamaran & Trawler only, rich exterior hardware!) ---
    if (type === 'trawler') {
      // Classic expedition trawler signal mast, radar dome, spreader arms, crow's nest & forward life-raft canister
      add(new THREE.CylinderGeometry(0.09, 0.14, 3.8, 10), cabinMat, 0, 6.6, 2.85);
      add(new THREE.CylinderGeometry(0.46, 0.40, 0.44, 14), cabinMat, 0, 7.6, 2.85);
      add(new THREE.BoxGeometry(2.1, 0.09, 0.14), cabinMat, 0, 7.9, 2.85);
      add(new THREE.CylinderGeometry(0.36, 0.40, 0.22, 16), cabinMat, 0, 8.14, 2.85); // Radar dome
      add(new THREE.SphereGeometry(0.14, 12, 10), cabinMat, -0.78, 8.02, 2.85); // Satcom dome
      add(new THREE.SphereGeometry(0.10, 10, 8), cabinMat, 0.78, 8.00, 2.85); // GPS mushroom
      add(new THREE.CapsuleGeometry(0.28, 1.15, 6, 10), whiteBandMat, 0, 4.92, -2.05, 0, 0, Math.PI / 2); // Life-raft canister
      add(new THREE.BoxGeometry(0.06, 0.58, 0.60), darkTrim, -0.35, 4.92, -2.05, 0, 0, 0, false);
      add(new THREE.BoxGeometry(0.06, 0.58, 0.60), darkTrim, 0.35, 4.92, -2.05, 0, 0, 0, false);
    } else {
      // Catamaran sleek open-air aft radar arch with radar dome, satcom dome, fixed solar array & antennas
      add(new THREE.BoxGeometry(0.20, 1.95, 0.26), cabinMat, -1.58, 5.62, 2.85, 0.14, 0, 0);
      add(new THREE.BoxGeometry(0.20, 1.95, 0.26), cabinMat, 1.58, 5.62, 2.85, 0.14, 0, 0);
      add(new THREE.BoxGeometry(3.38, 0.14, 0.30), cabinMat, 0, 6.62, 2.98);
      add(new THREE.CylinderGeometry(0.36, 0.40, 0.22, 16), cabinMat, 0, 6.80, 2.98); // Radar dome
      add(new THREE.SphereGeometry(0.13, 12, 10), cabinMat, -0.75, 6.76, 2.98); // Satcom dome
      add(new THREE.SphereGeometry(0.09, 10, 8), cabinMat, 0.75, 6.74, 2.98); // GPS receiver
    }

    // Antennas, Navigation Lights & Blinking Masthead Beacon
    add(new THREE.CylinderGeometry(0.01, 0.018, 1.65, 6), railMat, -1.48, 7.45, 2.98, 0, 0, -0.06, false);
    add(new THREE.CylinderGeometry(0.01, 0.018, 1.50, 6), railMat, 1.48, 7.38, 2.98, 0, 0, 0.06, false);
    add(new THREE.SphereGeometry(0.055, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff2b2b }), -1.72, 5.32, -1.45, 0, 0, 0, false);
    add(new THREE.SphereGeometry(0.055, 8, 8), new THREE.MeshBasicMaterial({ color: 0x22e568 }), 1.72, 5.32, -1.45, 0, 0, 0, false);

    const beaconMat = new THREE.MeshStandardMaterial({ color: 0xff3b2f, emissive: 0xff2211, emissiveIntensity: 1.4, roughness: 0.2 });
    this.beaconMesh = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), beaconMat);
    this.beaconMesh.position.set(0, 6.95, 2.98);
    this.beaconMesh.userData.noMerge = true;
    vesselRoot.add(this.beaconMesh);

    // Deployable Solar Panel Wings mounted on the aft arch crossbar (keeps top bridge 100% open sky!)
    const panelFrame = new THREE.MeshStandardMaterial({ color: 0x2c3642, roughness: 0.45, metalness: 0.65 });
    const panelCell = new THREE.MeshStandardMaterial({ color: 0x162944, roughness: 0.2, metalness: 0.5 });
    const buildWing = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 1.15, 6.70, 2.96);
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
    slHousing.position.set(0.95, 5.36, -1.56);
    slHousing.userData.noMerge = true;
    vesselRoot.add(slHousing);
    this.searchlightLens = new THREE.Mesh(new THREE.CircleGeometry(0.09, 12), new THREE.MeshBasicMaterial({ color: 0x222933 }));
    this.searchlightLens.position.set(0.95, 5.36, -1.67);
    this.searchlightLens.rotation.y = Math.PI;
    this.searchlightLens.userData.noMerge = true;
    vesselRoot.add(this.searchlightLens);
    this.searchlightSpot = new THREE.SpotLight(0xfff4d6, 0, 85, Math.PI / 6.5, 0.45, 1.2);
    this.searchlightSpot.position.set(0.95, 5.36, -1.72);
    const slTarget = new THREE.Object3D();
    slTarget.position.set(0.95, 2.0, -30);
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
    this.searchlightBeam.position.set(0.95, 5.36, -1.72);
    this.searchlightBeam.visible = false;
    this.searchlightBeam.userData.noMerge = true;
    vesselRoot.add(this.searchlightBeam);

    try {
      mergeStaticMeshes(vesselRoot, (obj) => !!obj.userData?.noMerge || obj.isLight);
    } catch {}

    // Twin Spinning Brass Propellers
    const propXs = type === 'catamaran' ? [-1.54, 1.54] : [-0.85, 0.85];
    for (const px of propXs) {
      const mount = new THREE.Group();
      mount.position.set(px, 0.65, 4.48);
      const hub = new THREE.Group();
      const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.05, 0.18, 10), brass);
      boss.rotation.x = Math.PI / 2;
      hub.add(boss);
      for (let b = 0; b < 3; b++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.28, 0.022), brass);
        const a = (b * Math.PI * 2) / 3;
        blade.position.set(Math.sin(a) * 0.16, Math.cos(a) * 0.16, 0);
        blade.rotation.z = -a;
        blade.rotation.y = 0.45;
        hub.add(blade);
      }
      mount.add(hub);
      vesselRoot.add(mount);
      this.propellers.push(hub);
    }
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
    const base = new THREE.Vector3(0, 2.8, 4.2);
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
    const headwindFactor = windMph > 65 ? Math.max(0.55, 1 - (windMph - 65) * 0.004) : 1.0;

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
      const pb = oc.sample(pos.x + forward.x * 3.8 - right.x * 1.55, pos.z + forward.z * 3.8 - right.z * 1.55, S[1]).y;
      const sbw = oc.sample(pos.x + forward.x * 3.8 + right.x * 1.55, pos.z + forward.z * 3.8 + right.z * 1.55, S[2]).y;
      const ps = oc.sample(pos.x - forward.x * 3.6 - right.x * 1.55, pos.z - forward.z * 3.6 - right.z * 1.55, S[3]).y;
      const ss = oc.sample(pos.x - forward.x * 3.6 + right.x * 1.55, pos.z - forward.z * 3.6 + right.z * 1.55, S[4]).y;

      const avgWaveY = (c0 * 2 + pb + sbw + ps + ss) / 6;
      const peakWaveY = Math.max(c0, pb, sbw, ps, ss);
      const surfY = avgWaveY - FLOAT_DRAFT;
      const minCrestY = peakWaveY - (SALOON_WINDOW_BOTTOM_Y - 0.45);
      const targetSeaY = Math.max(surfY, minCrestY);

      const rollMult = this.boatType === 'catamaran' ? 0.58 : 0.88;
      const tgtPitch = THREE.MathUtils.clamp(Math.atan2((pb + sbw) * 0.5 - (ps + ss) * 0.5, 7.4), -0.34, 0.34);
      const tgtRoll = THREE.MathUtils.clamp(Math.atan2((sbw + ss) * 0.5 - (pb + ps) * 0.5, 3.2) * rollMult, -0.28, 0.28);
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

    this._wakeEmit = (this._wakeEmit || 0) - dt;
    if (this.speed > 0.35 && this._wakeEmit <= 0) {
      this._wakeEmit = 0.12;
      const wakeXs = this.boatType === 'catamaran' ? [-1.54, 1.54] : [-0.85, 0.85];
      for (const wx of wakeXs) {
        const sp = this.wakeParticles.find((w) => w.userData.life <= 0);
        if (!sp) break;
        const p = new THREE.Vector3(wx + (Math.random() - 0.5) * 0.3, 1.45, 4.65);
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
      this.solarWingL.position.x = -0.82 - this.solarDeploy * 0.25;
      this.solarWingR.position.x = 0.82 + this.solarDeploy * 0.25;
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
