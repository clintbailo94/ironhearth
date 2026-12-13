import { BODY_SCALE_X } from './dims.js?v=20261213230418';
import * as THREE from 'three';
import { mergeStaticMeshes } from '../graphics/mergeStatic.js?v=20261213230418';
import { SEA_LEVEL } from '../world/ocean.js?v=20261213230418';

// Soft round puff texture for steam / smoke / spray sprites (no hard-edged floating blobs)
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
    g.addColorStop(0, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  _puffTex = new THREE.CanvasTexture(c);
  _puffTex.colorSpace = THREE.SRGBColorSpace;
  return _puffTex;
}
export function makePuffSprite(color, baseSize, opacity = 0) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: getPuffTexture(), color, transparent: true, opacity, depthWrite: false,
  }));
  sp.userData.base = baseSize;
  sp.scale.setScalar(baseSize);
  return sp;
}

const CRUISE_SPEED_MPS = 1.1176; // 2.5 mph in m/s (owner 12 Dec: halved twice from 10 mph)
// r10 gears (owner 12 Dec): 2.5 / 10 / 25 mph; afloat at sea the hull tops out at 8 mph
export const GEAR_SPEEDS_MPS = [1.1176, 4.4704, 11.176];
export const GEAR_MPH = [2.5, 10, 25];

// r19: hull draft when afloat (m below calm water surface in tank-local Y).
// Inflatable tubes sit centered at y = 0.95 (R = 0.43 -> 0.52..1.38);
// lowest front window (front windshield) bottom is at y = 1.86 -> 0.91 m above calm waterline.
const FLOAT_DRAFT = 0.95;
const FRONT_WINDOW_BOTTOM_Y = 1.86; // front windshield bottom in tank-local Y (interior.js: y 2.40, h 1.08)

// Helper: bevelled rectangular armour plate via ExtrudeGeometry, centered at origin
function makeBevelBox(w, h, d, bevel = 0.04) {
  const bw = Math.max(0.02, w - bevel * 2);
  const bh = Math.max(0.02, h - bevel * 2);
  const bd = Math.max(0.02, d - bevel * 2);
  const shape = new THREE.Shape();
  const hw = bw / 2;
  const hh = bh / 2;
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: bd,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });
  geo.center();
  // Box-projected UVs in metres (owner: hull looked like brickwork because the panel texture repeated every 25 cm)
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ax >= ay && ax >= az) { u = p.getZ(i); v = p.getY(i); }
    else if (az >= ay) { u = p.getX(i); v = p.getY(i); }
    else { u = p.getX(i); v = p.getZ(i); }
    uv.setXY(i, u * 0.24 + 0.37, v * 0.46 + 0.29);
  }
  uv.needsUpdate = true;
  return geo;
}

export class HouseTank {
  constructor(scene, route, textures) {
    this.scene = scene;
    this.route = route;
    this.textures = textures;

    this.group = new THREE.Group();
    this.scene.add(this.group);

    // Driving state
    this.s = 0; // distance along route in metres
    this.speed = CRUISE_SPEED_MPS;
    this.gear = 0;
    this.speedCap = Infinity; // e.g. 8 mph when afloat
    this.floating = false; // open water: ride on the surface
    this.sOffset = 0; // real journey distance before this session's s = 0
    this._floatBlend = 0;
    this.targetMoving = true;
    this.brakeImpulse = 0;
    this.treadOffset = 0;
    this.headingRad = 0;
    this.currentPos = new THREE.Vector3();
    this.currentNormal = new THREE.Vector3(0, 1, 0);

    // Exterior references
    this.wheels = [];
    this.trackLinksMesh = null;
    this.trackLinkCountPerSide = 52;
    this.trackLoopLength = 0;
    this.trackDummy = new THREE.Object3D();
    this.snowMeshes = [];
    this.headlights = [];
    this.beaconLight = null;
    this.beaconMesh = null;
    this.turretYawGroup = null;
    this.turretPitchGroup = null;
    this.muzzleLight = null;
    this.muzzleFlashMesh = null;
    this.exhaustParticles = [];

    // Round 3 survival kit state
    this.solarWingL = null;
    this.solarWingR = null;
    this.solarDeploy = 0; // 0 = folded, 1 = deployed
    this.solarManualFold = false;
    this.lateralPush = 0;
    this.searchlightOn = false;
    this.searchlightSpot = null;
    this.searchlightBeam = null;
    this.searchlightLens = null;
    this.smokeTimer = 0;
    this.smokeClouds = [];
    this.wakeParticles = [];

    // World-space snow track marks behind the tank
    this.trackMarkMax = 180;
    this.trackMarkCursor = 0;
    this.lastTrackMarkS = -999;
    this.trackMarkMesh = null;
    this.trackMarkDummy = new THREE.Object3D();

    // Scratch math objects (zero per-frame allocations)
    this._tmpTan = new THREE.Vector3();
    this._tmpFwd = new THREE.Vector3();
    this._tmpRight = new THREE.Vector3();
    this._tmpUp = new THREE.Vector3();
    this._tmpNegFwd = new THREE.Vector3();
    this._tmpBasis = new THREE.Matrix4();
    this._tmpQuat = new THREE.Quaternion();
    this._tmpSwayQuat = new THREE.Quaternion();
    this._tmpSwayEuler = new THREE.Euler();
    this._tmpTargetUp = new THREE.Vector3(0, 1, 0);
    this._tmpAdjFwd = new THREE.Vector3();
    this.isInside = false;

    // r16: Air suspension (ON by default; persisted in localStorage)
    try {
      this.airSuspension = localStorage.getItem('ironhearth_airsusp') !== 'off';
    } catch {
      this.airSuspension = true;
    }
    this._airSuspBlend = this.airSuspension ? 1 : 0;
    this._smoothUp = null;
    this._smoothPosY = undefined;
    this._fallbackBob = undefined;

    this._buildExterior();
    this._mergeStaticExterior();
    // Slimmer tank (owner request): wrap the built body in an X-scaled group.
    this.body = new THREE.Group();
    this.body.scale.x = BODY_SCALE_X;
    for (const child of [...this.group.children]) this.body.add(child);
    this.group.add(this.body);
    this._buildTrackMarks();
    this._buildFloatTubes();
    this._buildSeaPropeller();
  }

  // r12/r19: inflatable buoyancy tubes (rubber-boat style) that blow up around the hull when afloat
  _buildFloatTubes() {
    const g = new THREE.Group();
    g.position.set(0, FLOAT_DRAFT, 0);
    g.visible = false;
    const X = 2.12, R = 0.43;
    const pts = [
      [X, 0, 5.35], [X, 0, 2.0], [X, 0, -1.5], [X, 0.02, -3.6], [1.55, 0.06, -4.95], [0, 0.1, -5.45],
      [-1.55, 0.06, -4.95], [-X, 0.02, -3.6], [-X, 0, -1.5], [-X, 0, 2.0], [-X, 0, 5.35],
    ].map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const rubber = new THREE.MeshStandardMaterial({ color: 0x69717b, roughness: 0.5, metalness: 0.05 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x17191c, roughness: 0.8, metalness: 0.05 });
    const orange = new THREE.MeshStandardMaterial({ color: 0xe0601c, roughness: 0.55, metalness: 0.05 });
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 140, R, 16, false), rubber);
    tube.castShadow = true;
    g.add(tube);
    // Rubbing strake along the lower outside of the tube
    const strakeCurve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p.x * 1.07, p.y - 0.2, p.z * 1.02)), false, 'centripetal');
    g.add(new THREE.Mesh(new THREE.TubeGeometry(strakeCurve, 120, 0.075, 8, false), dark));
    // Orange safety stripe high on the tube
    const stripeCurve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p.x * 1.1, p.y + 0.2, p.z * 1.025)), false, 'centripetal');
    g.add(new THREE.Mesh(new THREE.TubeGeometry(stripeCurve, 120, 0.075, 8, false), orange));
    // Grab lifeline on top, held by small patches
    const ropeCurve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p.x * 1.0, p.y + 0.46, p.z)), false, 'centripetal');
    g.add(new THREE.Mesh(new THREE.TubeGeometry(ropeCurve, 120, 0.022, 6, false), dark));
    for (let i = 1; i < 14; i++) {
      const pt = ropeCurve.getPointAt(i / 14);
      const patch = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.08, 8), dark);
      patch.position.copy(pt);
      patch.position.y -= 0.04;
      g.add(patch);
    }
    // Rounded end caps at the stern and dark seam bands between the air chambers
    for (const sx of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(R, 16, 10), rubber);
      cap.position.set(sx * X, 0, 5.35);
      g.add(cap);
      for (const z of [3.2, 0.4, -2.4]) {
        const band = new THREE.Mesh(new THREE.TorusGeometry(R + 0.008, 0.02, 6, 20), dark);
        band.position.set(sx * X, 0, z);
        g.add(band);
      }
    }
    this.group.add(g);
    this.floatTubes = g;
    this._tubeInflate = 0;
  }

  // r20: small retractable marine propeller at the rear lower hull (centred);
  // slides out from an armoured housing only when afloat and spins with tank speed.
  _buildSeaPropeller() {
    const root = new THREE.Group();
    root.position.set(0, 0.56, 5.38);

    const housingMat = new THREE.MeshStandardMaterial({ color: 0x222831, roughness: 0.62, metalness: 0.66 });
    const shaftMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.88 });
    const bronzeMat = new THREE.MeshStandardMaterial({ color: 0xb8863b, roughness: 0.32, metalness: 0.82 });
    const recessMat = new THREE.MeshStandardMaterial({ color: 0x0b0e12, roughness: 0.9, metalness: 0.1 });

    // Small armoured housing tucked under the rear bump box
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.34, 0.56), housingMat);
    housing.castShadow = true;
    root.add(housing);

    // Dark recess face at the rear of the housing
    const recess = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.26), recessMat);
    recess.position.set(0, 0, 0.281);
    root.add(recess);

    // Hinged rear hatch flap (closed on land, swings upward when afloat)
    const hatchPivot = new THREE.Group();
    hatchPivot.position.set(0, 0.15, 0.285);
    const hatchDoor = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.30, 0.03), housingMat);
    hatchDoor.position.set(0, -0.15, 0.015);
    hatchPivot.add(hatchDoor);
    root.add(hatchPivot);

    // Sliding propeller assembly (hidden completely inside housing when retracted on land)
    const slide = new THREE.Group();
    slide.visible = false;
    root.add(slide);

    // Short horizontal drive shaft extending rearward (+Z)
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.52, 10), shaftMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.set(0, 0, 0.08);
    slide.add(shaft);

    // Support bracket / skeg strut tying shaft to housing
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.20, 0.18), housingMat);
    bracket.position.set(0, 0.09, 0.18);
    slide.add(bracket);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.12, 10), housingMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0, 0.22);
    slide.add(collar);

    // Rotating hub + 3 pitched marine blades
    const spinner = new THREE.Group();
    spinner.position.set(0, 0, 0.34);
    slide.add(spinner);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.044, 0.14, 12), bronzeMat);
    hub.rotation.x = Math.PI / 2;
    spinner.add(hub);
    const noseCone = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.08, 12), bronzeMat);
    noseCone.rotation.x = Math.PI / 2;
    noseCone.position.z = 0.10;
    spinner.add(noseCone);

    // 3 pitched teardrop-shaped blades spaced 120° apart (radius ~0.22 m)
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, 0.03);
    bladeShape.quadraticCurveTo(0.085, 0.09, 0.072, 0.19);
    bladeShape.quadraticCurveTo(0.02, 0.24, -0.025, 0.20);
    bladeShape.quadraticCurveTo(-0.06, 0.12, 0, 0.03);
    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.014,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 1,
    });
    bladeGeo.translate(0, 0, -0.007);
    for (let i = 0; i < 3; i++) {
      const arm = new THREE.Group();
      arm.rotation.z = (i * Math.PI * 2) / 3;
      const blade = new THREE.Mesh(bladeGeo, bronzeMat);
      blade.rotation.y = 0.52; // marine blade pitch
      arm.add(blade);
      spinner.add(arm);
    }

    this.group.add(root);
    this.seaPropeller = { root, hatchPivot, slide, spinner };
    this._propDeploy = 0;
  }

  _updateRetractables(dt) {
    // Rear stair: folds up + slides in when moving or afloat
    const st = this.rearStair;
    if (st) {
      const want = this.targetMoving || this.speed > 0.3 || this.floating ? 1 : 0;
      st.r += Math.sign(want - st.r) * Math.min(Math.abs(want - st.r), dt * 0.8);
      const fold = Math.min(1, st.r / 0.55);
      const slide = Math.max(0, (st.r - 0.55) / 0.45);
      const ef = fold * fold * (3 - 2 * fold);
      const es = slide * slide * (3 - 2 * slide);
      st.pivot.rotation.x = -st.ang * ef;
      st.pivot.position.y = st.topY - 0.24 * es;
      st.pivot.position.z = st.topZ - 1.38 * es;
      st.rails.scale.y = Math.max(0.02, 1 - fold * 1.6);
      st.rails.visible = fold < 0.6;
    }
    // Float tubes inflate when afloat
    const ft = this.floatTubes;
    if (ft) {
      const want = this.floating ? 1 : 0;
      this._tubeInflate += Math.sign(want - this._tubeInflate) * Math.min(Math.abs(want - this._tubeInflate), dt * 0.45);
      const k = this._tubeInflate;
      ft.visible = k > 0.01;
      if (ft.visible) {
        const e = k * k * (3 - 2 * k);
        ft.scale.set(0.8 + 0.2 * e, 0.12 + 0.88 * e, 0.97 + 0.03 * e);
      }
    }
    // r20: sea propeller slides out smoothly (~1 s) when afloat and spins with tank speed
    const sp = this.seaPropeller;
    if (sp) {
      const want = this.floating ? 1 : 0;
      this._propDeploy += Math.sign(want - this._propDeploy) * Math.min(Math.abs(want - this._propDeploy), dt * 1.0);
      const k = this._propDeploy;
      const e = k * k * (3 - 2 * k);
      sp.hatchPivot.rotation.x = -e * 1.48;
      sp.slide.visible = k > 0.01;
      if (sp.slide.visible) {
        sp.slide.position.set(0, -0.10 * e, 0.50 * e);
        if (this.speed > 0.02) {
          sp.spinner.rotation.z += this.speed * dt * 11.5 * e;
        }
      }
    }
  }

  _mergeStaticExterior() {
    const exclude = new Set();
    for (const w of this.wheels) exclude.add(w);
    for (const sm of this.snowMeshes) exclude.add(sm);
    for (const ep of this.exhaustParticles) exclude.add(ep.mesh || ep);
    for (const sc of this.smokeClouds) exclude.add(sc.mesh || sc);
    for (const wp of this.wakeParticles) exclude.add(wp.mesh || wp);
    if (this.trackLinksMesh) exclude.add(this.trackLinksMesh);
    if (this.turretYawGroup) exclude.add(this.turretYawGroup);
    if (this.turretPitchGroup) exclude.add(this.turretPitchGroup);
    if (this.solarWingL) exclude.add(this.solarWingL);
    if (this.solarWingR) exclude.add(this.solarWingR);
    if (this.beaconMesh) exclude.add(this.beaconMesh);
    if (this.searchlightBeam) exclude.add(this.searchlightBeam);
    if (this.searchlightLens) exclude.add(this.searchlightLens);
    if (this.muzzleFlashMesh) exclude.add(this.muzzleFlashMesh);
    mergeStaticMeshes(this.group, exclude);
  }

  setInsideMode(isInside) {
    this.isInside = !!isInside;
    if (this.trackMarkMesh) this.trackMarkMesh.visible = !this.isInside;
    // Turn off exterior headlights/beacon spot/point lights when deep inside (saves active lights!)
    if (this.beaconLight) this.beaconLight.visible = false;
    // Owner fix: wheels/tracks must never be seen moving from inside the cabin.
    for (const w of this.wheels) w.visible = !this.isInside;
    if (this.trackLinksMesh) this.trackLinksMesh.visible = !this.isInside;
  }

  _buildTrackMarks() {
    const geo = new THREE.PlaneGeometry(0.96, 0.82);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      map: this.textures.trackTread,
      color: 0x7c97b0,
      roughness: 0.92,
      metalness: 0.05,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.trackMarkMesh = new THREE.InstancedMesh(geo, mat, this.trackMarkMax);
    this.trackMarkMesh.frustumCulled = false;
    this.trackMarkMesh.receiveShadow = true;

    // Hide all initially
    this.trackMarkDummy.scale.set(0, 0, 0);
    this.trackMarkDummy.updateMatrix();
    for (let i = 0; i < this.trackMarkMax; i++) {
      this.trackMarkMesh.setMatrixAt(i, this.trackMarkDummy.matrix);
    }
    this.trackMarkMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.trackMarkMesh);
  }

  _stampTrackMarks(theme) {
    // Stamp left & right tread impressions on the terrain just behind the rear sprocket
    for (const side of [-1, 1]) {
      const localPt = new THREE.Vector3(side * 1.68 * BODY_SCALE_X, 0, 3.6);
      const worldPt = localPt.clone();
      this.group.localToWorld(worldPt);
      worldPt.y = this.route.getHeight(worldPt.x, worldPt.z, theme) + 0.045;

      this.trackMarkDummy.position.copy(worldPt);
      this.trackMarkDummy.rotation.set(0, -this.headingRad, 0);
      this.trackMarkDummy.scale.set(1, 1, 1);
      this.trackMarkDummy.updateMatrix();

      this.trackMarkMesh.setMatrixAt(this.trackMarkCursor, this.trackMarkDummy.matrix);
      this.trackMarkCursor = (this.trackMarkCursor + 1) % this.trackMarkMax;
    }
    this.trackMarkMesh.instanceMatrix.needsUpdate = true;
  }

  _buildExterior() {
    const hullMat = new THREE.MeshStandardMaterial({
      map: this.textures.hullOuter,
      normalMap: this.textures.hullNormal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: this.textures.hullRough,
      roughness: 0.78,
      metalness: 0.36,
    });
    this.hullMat = hullMat;
    const signMat = new THREE.MeshStandardMaterial({
      map: this.textures.hullSideSign,
      normalMap: this.textures.hullNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.60,
      metalness: 0.32,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x222831,
      roughness: 0.62,
      metalness: 0.64,
    });
    const darkMetal = new THREE.MeshStandardMaterial({
      color: 0x171b21,
      roughness: 0.58,
      metalness: 0.72,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xd4dde8,
      roughness: 0.18,
      metalness: 0.92,
    });
    const whiteStripeMat = new THREE.MeshStandardMaterial({
      color: 0xeaf0f6,
      roughness: 0.58,
      metalness: 0.18,
    });
    const rustAccentMat = new THREE.MeshStandardMaterial({
      color: 0x6b2e1a,
      roughness: 0.88,
      metalness: 0.32,
    });
    const snowMat = new THREE.MeshStandardMaterial({
      color: 0xeef6fd,
      normalMap: this.textures.groundSnowNormal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.88,
      metalness: 0.04,
      transparent: true,
      opacity: 0.9,
    });

    // Grounded soft contact shadow directly underneath the tank chassis
    {
      const csGeo = new THREE.PlaneGeometry(6.4, 11.4);
      csGeo.rotateX(-Math.PI / 2);
      const csMat = new THREE.MeshBasicMaterial({
        map: this.textures.contactShadow,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
      });
      const contactShadow = new THREE.Mesh(csGeo, csMat);
      contactShadow.position.set(0, 0.055, -0.05);
      this.group.add(contactShadow);
    }

    // =========================================================================
    // 1. VERY WIDE FULL-LENGTH TANK TRACKS + ROAD WHEELS + SPROCKET + IDLER
    // =========================================================================
    const trackX = 1.68;
    const trackZFront = -4.08; // front idler center
    const trackZRear = 3.96;   // rear drive sprocket center
    const trackTopY = 0.94;
    const trackBotY = 0.07;
    const endRadius = 0.435;
    const flatLen = trackZRear - trackZFront; // 8.04 m
    this.trackLoopLength = flatLen * 2 + Math.PI * endRadius * 2;
    this._trackParams = { trackX, trackZFront, trackZRear, trackTopY, trackBotY, endRadius, flatLen };

    // Instanced individual track grouser links WITH raised grip teeth (104 total, 1 draw call!)
    const grouserShape = new THREE.Shape();
    grouserShape.moveTo(-0.12, -0.03);
    grouserShape.lineTo(0.12, -0.03);
    grouserShape.lineTo(0.12, 0.03);
    grouserShape.lineTo(0.06, 0.03);
    grouserShape.lineTo(0.04, 0.075);
    grouserShape.lineTo(-0.04, 0.075);
    grouserShape.lineTo(-0.06, 0.03);
    grouserShape.lineTo(-0.12, 0.03);
    grouserShape.closePath();
    const linkGeo = new THREE.ExtrudeGeometry(grouserShape, {
      depth: 0.94,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 1,
    });
    linkGeo.center();
    linkGeo.rotateY(Math.PI / 2);
    const linkMat = new THREE.MeshStandardMaterial({
      color: 0x262b32,
      roughness: 0.80,
      metalness: 0.62,
    });
    this.trackLinksMesh = new THREE.InstancedMesh(linkGeo, linkMat, this.trackLinkCountPerSide * 2);
    this.trackLinksMesh.castShadow = true;
    this.trackLinksMesh.receiveShadow = true;
    this.group.add(this.trackLinksMesh);

    const rubberMat = new THREE.MeshStandardMaterial({ color: 0x181b1f, roughness: 0.92, metalness: 0.12 });

    for (const side of [-1, 1]) {
      const tx = side * trackX;

      // Inner structural suspension beam behind wheels
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.56, 7.6), darkMetal);
      beam.position.set(tx - side * 0.14, 0.52, -0.06);
      beam.castShadow = true;
      this.group.add(beam);

      // 8 heavy road wheels per side
      for (let i = 0; i < 8; i++) {
        const wz = -3.32 + i * 0.95;
        const wheelGroup = new THREE.Group();
        wheelGroup.position.set(tx + side * 0.06, 0.41, wz);

        // Outer rubber tire
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.78, 16), rubberMat);
        tire.rotation.z = Math.PI / 2;
        wheelGroup.add(tire);

        // Steel wheel rim
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.81, 14), trimMat);
        rim.rotation.z = Math.PI / 2;
        wheelGroup.add(rim);

        // Red/orange polar hubcap
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.85, 8), hullMat);
        hub.rotation.z = Math.PI / 2;
        wheelGroup.add(hub);

        // Spokes / bolt indicator so rotation is clearly visible!
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.06, 0.42), darkMetal);
        wheelGroup.add(spoke);

        this.group.add(wheelGroup);
        this.wheels.push(wheelGroup);
      }

      // Front IDLER wheel (larger, raised slightly)
      const idler = new THREE.Group();
      idler.position.set(tx + side * 0.04, 0.54, trackZFront);
      const idlerDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.41, 0.82, 16), trimMat);
      idlerDrum.rotation.z = Math.PI / 2;
      idler.add(idlerDrum);
      const idlerHub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.88, 10), hullMat);
      idlerHub.rotation.z = Math.PI / 2;
      idler.add(idlerHub);
      const idlerBar = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.07, 0.6), darkMetal);
      idler.add(idlerBar);
      this.group.add(idler);
      this.wheels.push(idler);

      // Rear DRIVE SPROCKET (toothed gear wheel)
      const sprocket = new THREE.Group();
      sprocket.position.set(tx + side * 0.04, 0.56, trackZRear);
      const spDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.40, 0.82, 14), trimMat);
      spDrum.rotation.z = Math.PI / 2;
      sprocket.add(spDrum);
      for (let t = 0; t < 10; t++) {
        const ang = (t / 10) * Math.PI * 2;
        const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 0.12), darkMetal);
        tooth.position.set(0, Math.sin(ang) * 0.41, Math.cos(ang) * 0.41);
        tooth.rotation.x = -ang;
        sprocket.add(tooth);
      }
      const spHub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.9, 10), hullMat);
      spHub.rotation.z = Math.PI / 2;
      sprocket.add(spHub);
      this.group.add(sprocket);
      this.wheels.push(sprocket);

      // 4 top return rollers
      for (let r = 0; r < 4; r++) {
        const rz = -2.6 + r * 1.75;
        const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.72, 10), trimMat);
        roller.rotation.z = Math.PI / 2;
        roller.position.set(tx, 0.82, rz);
        this.group.add(roller);
        this.wheels.push(roller);
      }

      // Heavy bevelled armoured track guard / fender over outer protruding track
      const fender = new THREE.Mesh(makeBevelBox(0.56, 0.16, 9.05, 0.03), trimMat);
      fender.position.set(side * 1.98, 1.07, -0.05);
      fender.castShadow = true;
      fender.receiveShadow = true;
      this.group.add(fender);

      // Sloped armoured side skirts shielding upper half of the tracks
      const skirtPlate = new THREE.Mesh(makeBevelBox(0.08, 0.44, 8.35, 0.02), hullMat);
      skirtPlate.position.set(side * 2.22, 0.84, -0.05);
      skirtPlate.rotation.z = side * 0.14;
      skirtPlate.castShadow = true;
      this.group.add(skirtPlate);

      // Angled front & rear mudflaps
      const frontFlap = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.48, 0.08), darkMetal);
      frontFlap.position.set(tx + side * 0.04, 0.88, -4.64);
      frontFlap.rotation.x = 0.45;
      this.group.add(frontFlap);

      const rearFlap = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.48, 0.08), darkMetal);
      rearFlap.position.set(tx + side * 0.04, 0.88, 4.54);
      rearFlap.rotation.x = -0.35;
      this.group.add(rearFlap);

      // Snow build-up strip on outer protruding edge of track guards (stays outside hull walls!)
      const fenderSnow = new THREE.Mesh(makeBevelBox(0.42, 0.11, 8.2, 0.04), snowMat);
      fenderSnow.position.set(side * 2.04, 1.19, -0.05);
      this.group.add(fenderSnow);
      this.snowMeshes.push(fenderSnow);
    }

    // Low undercarriage belly pan sitting between the wide tracks
    const belly = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.36, 8.6), darkMetal);
    belly.position.set(0, 0.78, -0.05);
    belly.castShadow = true;
    this.group.add(belly);

    // =========================================================================
    // 2. SLAB-SIDED POLAR SNOW-CRUISER HULL (low-slung, ~8.8m long, ~4.1m tall)
    // =========================================================================
    // Sloped lower front glacis / prow
    const frontGlacis = new THREE.Mesh(makeBevelBox(3.66, 0.96, 0.36, 0.05), hullMat);
    frontGlacis.position.set(0, 1.48, -4.58);
    frontGlacis.rotation.x = -0.22;
    frontGlacis.castShadow = true;
    this.group.add(frontGlacis);

    // White & black polar stripe across front nose
    const noseStripe = new THREE.Mesh(new THREE.BoxGeometry(3.68, 0.18, 0.06), whiteStripeMat);
    noseStripe.position.set(0, 1.62, -4.74);
    noseStripe.rotation.x = -0.22;
    this.group.add(noseStripe);

    // Heavy front steel bumper + WINCH & TOW CABLE + DOZER / PLOUGH BLADE
    const bumper = new THREE.Mesh(makeBevelBox(4.15, 0.32, 0.44, 0.04), trimMat);
    bumper.position.set(0, 1.06, -4.82);
    bumper.castShadow = true;
    this.group.add(bumper);
    for (const tx of [-1.2, 1.2]) {
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.032, 8, 12), chromeMat);
      hook.position.set(tx, 1.04, -5.06);
      hook.rotation.y = Math.PI / 2;
      this.group.add(hook);
    }

    // Electric Winch drum + steel tow cable + hook mounted on front glacis/bumper
    {
      const winchFrame = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.32, 0.36), darkMetal);
      winchFrame.position.set(0, 1.32, -4.92);
      this.group.add(winchFrame);
      const winchDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.72, 14), chromeMat);
      winchDrum.rotation.z = Math.PI / 2;
      winchDrum.position.set(0, 1.32, -4.96);
      this.group.add(winchDrum);
      // Wound cable coils
      for (let c = -3; c <= 3; c++) {
        const coil = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.016, 6, 14), trimMat);
        coil.rotation.y = Math.PI / 2;
        coil.position.set(c * 0.085, 1.32, -4.96);
        this.group.add(coil);
      }
      const towHook = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.024, 6, 12, Math.PI * 1.4), new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.6, roughness: 0.4 }));
      towHook.position.set(0, 1.18, -5.12);
      this.group.add(towHook);
    }

    // Heavy V-Shaped Front Dozer / Plough Blade with hydraulic push arms (pushes zombies/debris aside!)
    {
      const bladeMat = new THREE.MeshStandardMaterial({ color: 0x2a313b, roughness: 0.65, metalness: 0.68 });
      const hazardMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.55 });
      for (const side of [-1, 1]) {
        const halfBlade = new THREE.Mesh(makeBevelBox(2.22, 0.92, 0.14, 0.03), bladeMat);
        halfBlade.position.set(side * 1.02, 0.62, -5.42);
        halfBlade.rotation.y = side * -0.24;
        halfBlade.rotation.x = 0.22;
        halfBlade.castShadow = true;
        this.group.add(halfBlade);

        const edgeStrip = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.12, 0.16), hazardMat);
        edgeStrip.position.set(side * 1.02, 1.04, -5.32);
        edgeStrip.rotation.y = side * -0.24;
        this.group.add(edgeStrip);

        // Hydraulic push arm connecting bumper to blade
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.85, 10), chromeMat);
        arm.rotation.x = Math.PI / 2;
        arm.position.set(side * 1.15, 0.86, -5.05);
        this.group.add(arm);
      }
    }

    // Slightly sloped cab front window frame with a ROW OF 4 SMALL SQUARE CAB WINDOWS
    // Top brow beam above cab windows (y = 2.95..3.32)
    const frontMid = new THREE.Mesh(makeBevelBox(3.68, 0.44, 0.28, 0.04), hullMat);
    frontMid.position.set(0, 3.12, -4.46);
    frontMid.rotation.x = -0.14;
    frontMid.castShadow = true;
    this.group.add(frontMid);

    // Front UPPER armour wall (now solid above cab because greenhouse pod is compact on roof!)
    const frontUpperWall = new THREE.Mesh(makeBevelBox(3.68, 1.85, 0.22, 0.04), hullMat);
    frontUpperWall.position.set(0, 4.18, -4.38);
    frontUpperWall.castShadow = true;
    this.group.add(frontUpperWall);

    // Outer front corner pillars + 3 interior mullions creating 4 square polar cab windows!
    for (const px of [-1.72, -0.82, 0.0, 0.82, 1.72]) {
      const isOuter = Math.abs(px) > 1.5;
      const mullion = new THREE.Mesh(
        new THREE.BoxGeometry(isOuter ? 0.24 : 0.11, 1.12, 0.22),
        isOuter ? hullMat : trimMat
      );
      mullion.position.set(px, 2.40, -4.50);
      mullion.rotation.x = -0.14;
      this.group.add(mullion);
    }
    // Lower sill under cab windows
    const frontSill = new THREE.Mesh(new THREE.BoxGeometry(3.56, 0.14, 0.24), trimMat);
    frontSill.position.set(0, 1.88, -4.56);
    this.group.add(frontSill);

    // Side hull armour panels (with crisp IRONHEARTH 04 signage, stripes, and window cutouts)
    for (const sx of [-1, 1]) {
      const xPos = sx * 1.83;

      // Lower side skirt (y = 1.08..1.85)
      const lowerSkirt = new THREE.Mesh(makeBevelBox(0.14, 0.82, 8.95, 0.03), hullMat);
      lowerSkirt.position.set(xPos, 1.48, -0.05);
      lowerSkirt.castShadow = true;
      this.group.add(lowerSkirt);

      // Mid waist belt between lower & upper storey (y = 2.88..3.36)
      const midBelt = new THREE.Mesh(makeBevelBox(0.16, 0.48, 8.95, 0.03), hullMat);
      midBelt.position.set(xPos, 3.12, -0.05);
      midBelt.castShadow = true;
      this.group.add(midBelt);

      // Continuous crisp white-and-black horizontal trim stripe along the waist belt
      const beltStripeW = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 8.96), whiteStripeMat);
      beltStripeW.position.set(xPos + sx * 0.07, 3.12, -0.05);
      this.group.add(beltStripeW);

      // Full-length upper roof fascia strip (z = -4.42..4.42)
      const topBelt = new THREE.Mesh(makeBevelBox(0.16, 0.36, 8.92, 0.03), hullMat);
      topBelt.position.set(xPos, 4.95, 0.0);
      topBelt.castShadow = true;
      this.group.add(topBelt);

      // Solid front upper side armour (z = -4.42..-1.65)
      if (sx < 0) {
        const frontUpperSide = new THREE.Mesh(makeBevelBox(0.14, 1.62, 2.82, 0.03), hullMat);
        frontUpperSide.position.set(xPos, 4.12, -3.02);
        frontUpperSide.castShadow = true;
        this.group.add(frontUpperSide);
      } else {
        // Right side: opening for the upper-deck Lounge Window (z=-3.35..-2.15, y=3.80..4.60)
        // r9: bigger Lounge (z=-3.65..-1.95) and Gun (z=-1.50..0.20) windows, y=3.645..4.795; top edge hides under the top belt
        for (const [d, h, z, y] of [[0.77, 1.62, -4.035, 4.12], [0.45, 1.62, -1.725, 4.12], [1.70, 0.335, -2.80, 3.4775], [1.70, 0.335, -0.65, 3.4775]]) {
          const p = new THREE.Mesh(makeBevelBox(0.14, h, d, 0.02), hullMat);
          p.position.set(xPos, y, z);
          p.castShadow = true;
          this.group.add(p);
        }
      }

      // Solid lower side armour rear half (z = 0.35..4.42) + front-mid pillar
      const rearLower = new THREE.Mesh(makeBevelBox(0.14, 1.15, 4.15, 0.03), hullMat);
      rearLower.position.set(xPos, 2.38, 2.35);
      rearLower.castShadow = true;
      this.group.add(rearLower);

      const midLowerPillar = new THREE.Mesh(makeBevelBox(0.14, 1.15, 1.08, 0.03), hullMat);
      midLowerPillar.position.set(xPos, 2.38, -1.85);
      this.group.add(midLowerPillar);

      // Front cab corner side armour pillar (closes gap between front windshield pillar and cab side window)
      const frontLowerPillar = new THREE.Mesh(makeBevelBox(0.14, 1.18, 0.62, 0.03), hullMat);
      frontLowerPillar.position.set(xPos, 2.38, -4.20);
      frontLowerPillar.castShadow = true;
      this.group.add(frontLowerPillar);

      // Smaller side windows (owner request): fill the hull around cab window z=-3.65..-2.65 and bed window z=-0.95..-0.05 (y=2.05..2.71)
      const winFills = [
        [0.28, 1.08, -3.77], [0.30, 1.08, -2.51],          // cab: front / rear strips (full height y=1.84..2.92)
        [1.04, 0.22, -3.15, 1.95], [1.04, 0.22, -3.15, 2.81], // cab: below / above
      ];
      if (sx < 0) winFills.push([0.40, 1.08, -1.13], [0.38, 1.08, 0.12], [0.94, 0.22, -0.50, 1.95], [0.94, 0.22, -0.50, 2.81]);
      for (const [d, h, z, y = 2.38] of winFills) {
        const f = new THREE.Mesh(makeBevelBox(0.14, h, d, 0.02), hullMat);
        f.position.set(xPos, y, z);
        this.group.add(f);
      }

      // Solid upper side armour rear half (z = 0.2..4.42) — carries the stencilled IRONHEARTH 04 plate!
      const rearUpper = new THREE.Mesh(makeBevelBox(0.14, 1.62, 4.25, 0.03), hullMat);
      rearUpper.position.set(xPos, 4.12, 2.30);
      rearUpper.castShadow = true;
      this.group.add(rearUpper);

      // Opposite side upper-mid fill (left side has no gun window, so fill z = -1.65..0.25)
      if (sx < 0) {
        const leftGunFill = new THREE.Mesh(makeBevelBox(0.14, 1.62, 1.95, 0.03), hullMat);
        leftGunFill.position.set(xPos, 4.12, -0.70);
        this.group.add(leftGunFill);
      } else {
        // Right side has no bedroom window, so fill lower bedroom area (z = -1.35..0.35)
        const rightBedFill = new THREE.Mesh(makeBevelBox(0.14, 1.15, 1.75, 0.03), hullMat);
        rightBedFill.position.set(xPos, 2.38, -0.50);
        this.group.add(rightBedFill);
      }

      // Dedicated stencilled "IRONHEARTH 04" riveted side billboard plate on both sides!
      const signPlate = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 1.54), signMat);
      signPlate.position.set(xPos + sx * 0.085, 4.12, 2.25);
      signPlate.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      this.group.add(signPlate);

      // Vertical heavy armour ribs along the slab sides
      for (const rz of [-4.38, sx > 0 ? -1.725 : -2.25, 0.25, 4.35]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.02, 0.14), trimMat);
        rib.position.set(xPos + sx * 0.02, 3.08, rz);
        this.group.add(rib);
      }

      // Exterior steel grab rails near cab & rear boarding area
      for (const gz of [-4.22, -2.35, 4.15]) {
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.05, 8), chromeMat);
        rail.position.set(xPos + sx * 0.14, 2.15, gz);
        this.group.add(rail);
        for (const gy of [1.68, 2.62]) {
          const br = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.03), trimMat);
          br.position.set(xPos + sx * 0.08, gy, gz);
          this.group.add(br);
        }
      }

      // External bolted steel STORAGE LOCKERS with hinges & latches along lower side hull
      const locker = new THREE.Mesh(makeBevelBox(0.28, 0.62, 1.35, 0.02), trimMat);
      locker.position.set(xPos + sx * 0.18, 1.52, 1.25);
      locker.castShadow = true;
      this.group.add(locker);
      const latch = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.08), chromeMat);
      latch.position.set(xPos + sx * 0.33, 1.52, 1.25);
      this.group.add(latch);
      for (const hz of [0.82, 1.68]) {
        const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.12, 8), chromeMat);
        hinge.position.set(xPos + sx * 0.31, 1.78, hz);
        this.group.add(hinge);
      }

      // Reactor intake radiator louvre vents along rear lower side hull
      const ventFrame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.56, 1.05), darkMetal);
      ventFrame.position.set(xPos + sx * 0.08, 2.38, 3.65);
      this.group.add(ventFrame);
      for (let v = 0; v < 5; v++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.94), trimMat);
        slat.position.set(xPos + sx * 0.10, 2.18 + v * 0.10, 3.65);
        slat.rotation.z = sx * 0.35;
        this.group.add(slat);
      }

      // Hydraulic conduit cable running along waist belt
      const cableCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(xPos + sx * 0.11, 2.95, -4.1),
        new THREE.Vector3(xPos + sx * 0.13, 2.88, -1.6),
        new THREE.Vector3(xPos + sx * 0.13, 2.94, 1.2),
        new THREE.Vector3(xPos + sx * 0.11, 2.86, 3.9),
      ]);
      const cableMesh = new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 16, 0.022, 6, false), darkMetal);
      this.group.add(cableMesh);
    }

    // SPARE ROAD WHEEL + SPARE TRACK LINKS bolted to left side hull
    {
      const spareWheel = new THREE.Group();
      spareWheel.position.set(-1.98, 2.38, 2.85);
      const swTire = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 16), rubberMat);
      swTire.rotation.z = Math.PI / 2;
      spareWheel.add(swTire);
      const swRim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.25, 14), trimMat);
      swRim.rotation.z = Math.PI / 2;
      spareWheel.add(swRim);
      const swHub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.28, 8), hullMat);
      swHub.rotation.z = Math.PI / 2;
      spareWheel.add(swHub);
      this.group.add(spareWheel);

      // 4 spare track links bolted beside the spare wheel
      for (let k = 0; k < 4; k++) {
        const spLink = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.22, 0.72), rustAccentMat);
        spLink.position.set(-1.94, 1.98 + k * 0.26, 1.75);
        this.group.add(spLink);
      }
    }

    // JERRYCANS strapped in steel rack on right lower/mid hull
    {
      const jerryRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.48, metalness: 0.35 });
      const jerryOlive = new THREE.MeshStandardMaterial({ color: 0x3f4f2f, roughness: 0.55, metalness: 0.3 });
      for (let j = 0; j < 3; j++) {
        const jz = 2.25 + j * 0.38;
        const jCan = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.48, 0.30), j === 1 ? jerryOlive : jerryRed);
        jCan.position.set(1.98, 2.25, jz);
        this.group.add(jCan);
      }
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 1.18), darkMetal);
      strap.position.set(1.98, 2.26, 2.63);
      this.group.add(strap);
    }

    // SMOKE GRENADE LAUNCHER (6-tube angled pod on front-right brow; G = launch smoke!)
    {
      const smokePod = new THREE.Group();
      smokePod.position.set(1.52, 3.44, -4.54);
      const podBase = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.22), darkMetal);
      smokePod.add(podBase);
      for (let t = 0; t < 6; t++) {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 0.34, 8), trimMat);
        tube.rotation.x = Math.PI * 0.38;
        tube.rotation.z = (t - 2.5) * 0.14;
        tube.position.set((t % 3 - 1) * 0.13, Math.floor(t / 3) * 0.11 + 0.04, -0.14);
        smokePod.add(tube);
      }
      this.group.add(smokePod);

      // Billowing 3D smoke cloud meshes (shown when G is pressed)
      for (let i = 0; i < 14; i++) {
        const sm = makePuffSprite(0xc9d0d8, (1.1 + (i % 3) * 0.5) * 2.6);
        sm.visible = false;
        this.group.add(sm);
        this.smokeClouds.push({ mesh: sm, phase: i * 0.45, offsetX: ((i % 5) - 2) * 1.4, offsetZ: -6.2 - (i % 4) * 1.6 });
      }
    }

    // Exterior SIDE LADDER (mounted on right rear hull, climbing to roof deck)
    {
      const lx = 1.97;
      for (const lz of [3.52, 4.04]) {
        const stile = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 3.95, 8), trimMat);
        stile.position.set(lx, 3.12, lz);
        this.group.add(stile);
      }
      for (let r = 0; r < 11; r++) {
        const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.54, 8), chromeMat);
        rung.rotation.x = Math.PI / 2;
        rung.position.set(lx, 1.35 + r * 0.34, 3.78);
        this.group.add(rung);
      }
    }

    // Rear upper hull wall
    const rearUpperWall = new THREE.Mesh(makeBevelBox(3.68, 2.1, 0.22, 0.04), hullMat);
    rearUpperWall.position.set(0, 4.12, 4.38);
    rearUpperWall.castShadow = true;
    this.group.add(rearUpperWall);

    // Main flat bevelled roof (full length z = -4.40..4.42, split around compact greenhouse pod hatch!)
    // Rear roof deck (z = -1.85..4.42)
    const mainRoofRear = new THREE.Mesh(makeBevelBox(3.74, 0.22, 6.28, 0.04), hullMat);
    mainRoofRear.position.set(0, 5.14, 1.28);
    mainRoofRear.castShadow = true;
    mainRoofRear.receiveShadow = true;
    this.group.add(mainRoofRear);
    // Front-right roof deck beside greenhouse pod (x = 0.08..1.87, z = -4.42..-1.85)
    const mainRoofFrontR = new THREE.Mesh(makeBevelBox(1.80, 0.22, 2.58, 0.04), hullMat);
    mainRoofFrontR.position.set(0.97, 5.14, -3.14);
    mainRoofFrontR.castShadow = true;
    this.group.add(mainRoofFrontR);
    // Front-left narrow nose strip ahead of greenhouse pod (z = -4.42..-3.85)
    const mainRoofFrontL = new THREE.Mesh(makeBevelBox(1.94, 0.22, 0.58, 0.04), hullMat);
    mainRoofFrontL.position.set(-0.90, 5.14, -4.14);
    mainRoofFrontL.castShadow = true;
    this.group.add(mainRoofFrontL);

    // =========================================================================
    // 3b. ROOF SURVIVAL / UTILITY KIT (Solar Array, Searchlight, Periscope,
    //     Rain-Catcher Funnel, Extra Whip Antennas, Roof Storage Locker)
    // =========================================================================
    // ROOF SEARCHLIGHT (front-right roof; toggle with L at night!)
    {
      const slBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.24, 10), trimMat);
      slBase.position.set(1.18, 5.36, -3.92);
      this.group.add(slBase);

      const slHead = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.34, 14), darkMetal);
      slHead.rotation.x = Math.PI / 2;
      slHead.position.set(1.18, 5.56, -3.96);
      this.group.add(slHead);

      this.searchlightLens = new THREE.Mesh(
        new THREE.CircleGeometry(0.19, 14),
        new THREE.MeshBasicMaterial({ color: 0x334155 })
      );
      this.searchlightLens.position.set(1.18, 5.56, -4.14);
      this.searchlightLens.rotation.y = Math.PI;
      this.group.add(this.searchlightLens);

      this.searchlightSpot = new THREE.SpotLight(0xfff6d6, 0, 120, Math.PI * 0.20, 0.45, 0.9);
      this.searchlightSpot.position.set(1.18, 5.56, -4.18);
      const slTarget = new THREE.Object3D();
      slTarget.position.set(0.4, 0.3, -46);
      this.group.add(slTarget);
      this.searchlightSpot.target = slTarget;
      this.group.add(this.searchlightSpot);

      // Subtle volumetric light cone when active
      const beamGeo = new THREE.ConeGeometry(4.2, 26, 14, 1, true);
      beamGeo.translate(0, -13, 0);
      beamGeo.rotateX(Math.PI / 2 + 0.1);
      this.searchlightBeam = new THREE.Mesh(
        beamGeo,
        new THREE.MeshBasicMaterial({
          color: 0xfff5cc,
          transparent: true,
          opacity: 0.0,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      this.searchlightBeam.position.set(1.18, 5.56, -4.18);
      this.searchlightBeam.visible = false;
      this.group.add(this.searchlightBeam);
    }

    // PERISCOPE (armoured hood sticking up from front-right roof above cab)
    {
      const pTube = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.56, 10), trimMat);
      pTube.position.set(0.55, 5.50, -3.55);
      this.group.add(pTube);
      const pHead = new THREE.Mesh(makeBevelBox(0.24, 0.20, 0.28, 0.02), hullMat);
      pHead.position.set(0.55, 5.82, -3.58);
      this.group.add(pHead);
      const pLens = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.10), new THREE.MeshStandardMaterial({ color: 0x2a6f8f, roughness: 0.2 }));
      pLens.position.set(0.55, 5.82, -3.73);
      pLens.rotation.y = Math.PI;
      this.group.add(pLens);
    }

    // FOLD-OUT SOLAR PANEL ARRAY (r20b: mounted on rear bump-box roof; folds out sideways when stopped!)
    {
      const solarMat = new THREE.MeshStandardMaterial({
        map: this.textures.solarPanel,
        roughness: 0.28,
        metalness: 0.55,
      });
      // Bump roof top is y = 3.25, x = -1.34..1.34, exposed behind rearUpperWall (z = 4.49..5.81)
      const solarY = 3.29;
      const solarZ = 5.16;
      const solarFrame = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.08, 1.12), trimMat);
      solarFrame.position.set(0, solarY, solarZ);
      solarFrame.castShadow = true;
      this.group.add(solarFrame);
      const centerPanel = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.05, 1.02), solarMat);
      centerPanel.position.set(0, solarY + 0.06, solarZ);
      this.group.add(centerPanel);

      // Left hinged solar wing (hinged on frame left edge x = -1.18)
      this.solarWingL = new THREE.Group();
      this.solarWingL.position.set(-1.18, solarY + 0.06, solarZ);
      const wingLMesh = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.05, 0.98), solarMat);
      wingLMesh.position.set(-0.55, 0, 0);
      this.solarWingL.add(wingLMesh);
      this.group.add(this.solarWingL);

      // Right hinged solar wing (hinged on frame right edge x = +1.18)
      this.solarWingR = new THREE.Group();
      this.solarWingR.position.set(1.18, solarY + 0.06, solarZ);
      const wingRMesh = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.05, 0.98), solarMat);
      wingRMesh.position.set(0.55, 0, 0);
      this.solarWingR.add(wingRMesh);
      this.group.add(this.solarWingR);
    }

    // RAIN-CATCHER FUNNEL (feeds Air-to-Water unit below, rear-right roof)
    {
      const funnelCone = new THREE.Mesh(
        new THREE.ConeGeometry(0.46, 0.42, 14, 1, true),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.38, metalness: 0.72, side: THREE.DoubleSide })
      );
      funnelCone.rotation.x = Math.PI;
      funnelCone.position.set(1.15, 5.66, 2.95);
      this.group.add(funnelCone);
      const funnelPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.34, 8), chromeMat);
      funnelPipe.position.set(1.15, 5.34, 2.95);
      this.group.add(funnelPipe);
    }

    // EXTRA WHIP ANTENNAS (antenna arrays across roof)
    for (const [ax, az, ah] of [[-1.55, 3.85, 2.8], [-1.6, -1.62, 2.2]]) {
      const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.022, ah, 6), chromeMat);
      whip.position.set(ax, 5.24 + ah / 2, az);
      this.group.add(whip);
    }

    // Roof external stowage locker (front-right roof behind periscope)
    const roofLocker = new THREE.Mesh(makeBevelBox(1.18, 0.42, 0.92, 0.03), trimMat);
    roofLocker.position.set(1.05, 5.44, -2.08);
    roofLocker.castShadow = true;
    this.group.add(roofLocker);

    // Flooded coastline WAKE SPRAY particles around tracks
    for (let i = 0; i < 16; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const spray = makePuffSprite(0xcfe0ee, 0.8);
      spray.visible = false;
      this.group.add(spray);
      this.wakeParticles.push({ mesh: spray, side, phase: (i / 16) });
    }

    // Roof safety railings (tubular stanchions + top & mid rails around rear roof deck)
    {
      const railYTop = 5.82;
      const railYMid = 5.52;
      // Left & right longitudinal rails (z = -1.45 to 4.3)
      for (const sx of [-1.76, 1.76]) {
        for (const ry of [railYTop, railYMid]) {
          const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 5.75, 8), trimMat);
          bar.rotation.x = Math.PI / 2;
          bar.position.set(sx, ry, 1.42);
          this.group.add(bar);
        }
        for (const sz of [-1.42, 0.0, 1.42, 2.85, 4.28]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.65, 8), trimMat);
          post.position.set(sx, 5.52, sz);
          this.group.add(post);
        }
      }
      // r12: front rail segments either side of the turret (roof deck is walkable)
      for (const sx of [-1, 1]) {
        for (const ry of [railYTop, railYMid]) {
          const fb = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.76, 8), trimMat);
          fb.rotation.z = Math.PI / 2;
          fb.position.set(sx * 1.38, ry, -1.42);
          this.group.add(fb);
        }
        const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.65, 8), trimMat);
        fp.position.set(sx * 1.0, 5.52, -1.42);
        this.group.add(fp);
      }
      // r13: turret moved forward, so the front rail is now continuous
      for (const ry of [railYTop, railYMid]) {
        const mid = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.0, 8), trimMat);
        mid.rotation.z = Math.PI / 2;
        mid.position.set(0, ry, -1.42);
        this.group.add(mid);
      }
      // Rear transverse rail
      for (const ry of [railYTop, railYMid]) {
        const backBar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 3.54, 8), trimMat);
        backBar.rotation.z = Math.PI / 2;
        backBar.position.set(0, ry, 4.28);
        this.group.add(backBar);
      }
    }

    // Rear armoured BUMP SPACE outer box (z = 4.30 to 5.76, y = 0.96 to 3.16 — tightly overlaps rear hull wall)
    const bumpRoof = new THREE.Mesh(makeBevelBox(2.68, 0.18, 1.54, 0.04), hullMat);
    bumpRoof.position.set(0, 3.16, 5.04);
    bumpRoof.castShadow = true;
    this.group.add(bumpRoof);
    for (const bx of [-1.26, 1.26]) {
      const bw = new THREE.Mesh(makeBevelBox(0.16, 2.22, 1.52, 0.03), hullMat);
      bw.position.set(bx, 2.08, 5.04);
      bw.castShadow = true;
      this.group.add(bw);
    }
    const bumpFloor = new THREE.Mesh(new THREE.BoxGeometry(2.64, 0.18, 1.46), trimMat);
    bumpFloor.position.set(0, 0.96, 5.04);
    this.group.add(bumpFloor);

    // Closed outer rear door on the bump box (owner: bump space is now reachable from inside while driving)
    const bumpBack = new THREE.Mesh(makeBevelBox(2.64, 2.24, 0.12, 0.03), hullMat);
    bumpBack.position.set(0, 2.06, 5.74);
    bumpBack.castShadow = true;
    this.group.add(bumpBack);
    // r14 (owner): close the open gaps either side of the bump box. The rear hull wall only covered the
    // upper storey, so beside the box (x = 1.34..1.90) you could see straight into the hull.
    for (const sx of [-1, 1]) {
      const flank = new THREE.Mesh(makeBevelBox(0.60, 2.16, 0.22, 0.03), hullMat);
      flank.position.set(sx * 1.60, 2.03, 4.38);
      flank.castShadow = true;
      this.group.add(flank);
      // Corner trim strip where the flank meets the bump box side wall
      const cTrim = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.16, 0.08), trimMat);
      cTrim.position.set(sx * 1.32, 2.03, 4.50);
      this.group.add(cTrim);
    }
    // r14 (owner): the inside face of the outer door, so it can be seen from inside the bump space
    {
      const doorX = -0.35, zi = 5.655;
      const inDoorMat = new THREE.MeshStandardMaterial({ color: 0x7a828c, roughness: 0.55, metalness: 0.25 });
      const inFrameMat = new THREE.MeshStandardMaterial({ color: 0x3a3f46, roughness: 0.5, metalness: 0.35 });
      for (const [w, h, x, y] of [[0.12, 2.02, doorX - 0.56, 2.04], [0.12, 2.02, doorX + 0.56, 2.04], [1.24, 0.12, doorX, 3.0]]) {
        const fr = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.07), inFrameMat);
        fr.position.set(x, y, zi - 0.01);
        this.group.add(fr);
      }
      const inLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.84, 0.05), inDoorMat);
      inLeaf.position.set(doorX, 2.04, zi);
      this.group.add(inLeaf);
      for (const py of [1.55, 2.25]) {
        const pnl = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.5, 0.025), inDoorMat);
        pnl.position.set(doorX, py, zi - 0.035);
        this.group.add(pnl);
      }
      // Porthole ring + dark glass
      const inRing = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 8, 20), inFrameMat);
      inRing.position.set(doorX, 2.72, zi - 0.03);
      this.group.add(inRing);
      const inGlass = new THREE.Mesh(new THREE.CircleGeometry(0.13, 20), new THREE.MeshStandardMaterial({ color: 0x1d2a33, roughness: 0.05, metalness: 0.6 }));
      inGlass.position.set(doorX, 2.72, zi - 0.026);
      inGlass.rotation.y = Math.PI;
      this.group.add(inGlass);
      // Hinges (left), lever handle + yellow latch bar (right)
      for (const hy of [1.35, 2.7]) {
        const h = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.22, 10), inFrameMat);
        h.position.set(doorX - 0.5, hy, zi - 0.04);
        this.group.add(h);
      }
      const hb = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.14, 0.05), inFrameMat);
      hb.position.set(doorX + 0.38, 2.0, zi - 0.045);
      this.group.add(hb);
      const lv = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.035, 0.035), new THREE.MeshStandardMaterial({ color: 0xb58a1c, roughness: 0.5, metalness: 0.4 }));
      lv.position.set(doorX + 0.31, 2.0, zi - 0.085);
      this.group.add(lv);
    }
    // r9: proper rear hatch door that actually stands proud of the back plate (was buried inside it)
    {
      const doorX = -0.35;
      const doorMat = new THREE.MeshStandardMaterial({ color: 0x3a3f45, roughness: 0.55, metalness: 0.7 });
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x23272c, roughness: 0.5, metalness: 0.8 });
      // Heavy frame (jambs + header + sill)
      for (const [w, h, x, y] of [[0.12, 2.02, doorX - 0.56, 2.04], [0.12, 2.02, doorX + 0.56, 2.04], [1.24, 0.12, doorX, 3.0], [1.24, 0.10, doorX, 1.08]]) {
        const fr = new THREE.Mesh(makeBevelBox(w, h, 0.12, 0.02), frameMat);
        fr.position.set(x, y, 5.84);
        fr.castShadow = true;
        this.group.add(fr);
      }
      // Door leaf with raised pressed panels
      const leaf = new THREE.Mesh(makeBevelBox(1.0, 1.84, 0.08, 0.025), doorMat);
      leaf.position.set(doorX, 2.04, 5.84);
      leaf.castShadow = true;
      this.group.add(leaf);
      for (const py of [1.55, 2.25]) {
        const panel = new THREE.Mesh(makeBevelBox(0.76, 0.5, 0.03, 0.012), doorMat);
        panel.position.set(doorX, py, 5.895);
        this.group.add(panel);
      }
      // Small armoured porthole near the top
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 8, 20), chromeMat);
      ring.position.set(doorX, 2.72, 5.9);
      this.group.add(ring);
      const port = new THREE.Mesh(
        new THREE.CircleGeometry(0.13, 20),
        new THREE.MeshPhysicalMaterial({
          color: 0x070d14,
          roughness: 0.06,
          metalness: 0.12,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04,
          reflectivity: 1.0,
          envMapIntensity: 2.2,
        }) // r20: glossy dark smoked privacy glass matching all other exterior windows
      );
      port.position.set(doorX, 2.72, 5.895);
      this.group.add(port);
      // Hinges on the left, lever handle + latch on the right
      for (const hy of [1.35, 2.7]) {
        const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.22, 10), frameMat);
        hinge.position.set(doorX - 0.5, hy, 5.9);
        this.group.add(hinge);
      }
      const handleBase = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.14, 0.05), frameMat);
      handleBase.position.set(doorX + 0.38, 2.0, 5.9);
      this.group.add(handleBase);
      const lever = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.035, 0.035), chromeMat);
      lever.position.set(doorX + 0.31, 2.0, 5.94);
      this.group.add(lever);
      // Amber door lamp above the frame
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 0.09), new THREE.MeshStandardMaterial({ color: 0x8a5a24, roughness: 0.5 })); // r14: unlit
      lamp.position.set(doorX, 3.12, 5.9);
      this.group.add(lamp);
    }

    // Spare track links bolted to left side of bump box
    for (let k = 0; k < 3; k++) {
      const spare = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.68), rustAccentMat);
      spare.position.set(-1.38, 1.72 + k * 0.28, 5.04);
      this.group.add(spare);
    }

    // r9: rear boarding stair — welded steel stringers, grated treads with yellow nosing and hand rails,
    // lined up under the rear door (replaces the three floating planks)
    {
      const doorX = -0.35;
      const stairMat = new THREE.MeshStandardMaterial({ color: 0x2b3036, roughness: 0.6, metalness: 0.75 });
      const noseMat = new THREE.MeshStandardMaterial({ color: 0xb58a1c, roughness: 0.6, metalness: 0.3 });
      const topY = 1.02, topZ = 5.9, botY = 0.05, botZ = 6.78;
      // r12: the stair folds up and slides in under the bump box while driving / afloat
      const stairPivot = new THREE.Group();
      stairPivot.position.set(doorX, topY, topZ);
      stairPivot.userData.noMerge = true;
      const stairC = new THREE.Group();
      stairC.position.set(-doorX, -topY, -topZ);
      stairPivot.add(stairC);
      const stairRails = new THREE.Group();
      stairC.add(stairRails);
      this.group.add(stairPivot);
      const run = Math.hypot(botZ - topZ, topY - botY);
      const ang = Math.atan2(topY - botY, botZ - topZ);
      for (const sx of [-0.5, 0.5]) {
        const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, run + 0.1), stairMat);
        stringer.position.set(doorX + sx, (topY + botY) / 2, (topZ + botZ) / 2);
        stringer.rotation.x = ang;
        stringer.castShadow = true;
        stairC.add(stringer);
      }
      for (let st = 0; st < 3; st++) {
        const f = (st + 1) / 4;
        const ty = topY - (topY - botY) * f + 0.02;
        const tz = topZ + (botZ - topZ) * f;
        const tread = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.045, 0.26), stairMat);
        tread.position.set(doorX, ty, tz);
        tread.castShadow = true;
        tread.receiveShadow = true;
        stairC.add(tread);
        const nose = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.05, 0.035), noseMat);
        nose.position.set(doorX, ty + 0.002, tz + 0.12);
        stairC.add(nose);
        for (let k = -2; k <= 2; k++) {
          const slot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.16), new THREE.MeshBasicMaterial({ color: 0x0d0f11 }));
          slot.position.set(doorX + k * 0.18, ty + 0.001, tz - 0.01);
          slot.scale.y = 1.02;
          stairC.add(slot);
        }
      }
      // Hand rails: posts at top and bottom, sloped rail between
      for (const sx of [-0.52, 0.52]) {
        for (const [py, pz] of [[topY, topZ + 0.06], [botY + 0.25, botZ - 0.12]]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.9, 8), chromeMat);
          post.position.set(doorX + sx, py + 0.45, pz);
          stairRails.add(post);
        }
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, run - 0.05, 8), chromeMat);
        rail.position.set(doorX + sx, (topY + botY + 0.25) / 2 + 0.9, (topZ + botZ - 0.06) / 2);
        rail.rotation.x = Math.PI / 2 - ang;
        rail.rotation.x = -(Math.PI / 2 - ang);
        stairRails.add(rail);
      }
      // Landing platform under the door
      const landing = new THREE.Mesh(makeBevelBox(1.1, 0.06, 0.22, 0.015), stairMat);
      landing.position.set(doorX, topY + 0.02, 5.86);
      this.group.add(landing);
      this.rearStair = { pivot: stairPivot, rails: stairRails, ang, topY, topZ, r: 0 };
    }

    // =========================================================================
    // 3. TWIN ROUND POLAR HEADLIGHTS + VOLUMETRIC BEAMS + CLEARANCE LIGHTS
    // =========================================================================
    this.headlightBeams = [];
    const hlBeamGeo = new THREE.ConeGeometry(2.1, 14.0, 14, 1, true);
    hlBeamGeo.translate(0, -7.0, 0);
    hlBeamGeo.rotateX(Math.PI / 2 + 0.08);
    for (const hx of [-1.22, 1.22]) {
      // Housing & chrome bezel
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.22, 0.22, 14), trimMat);
      housing.rotation.x = Math.PI / 2;
      housing.position.set(hx, 1.48, -4.74);
      this.group.add(housing);

      const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.028, 8, 16), chromeMat);
      bezel.position.set(hx, 1.48, -4.85);
      this.group.add(bezel);

      const lens = new THREE.Mesh(
        new THREE.CircleGeometry(0.165, 14),
        new THREE.MeshStandardMaterial({ color: 0xd8d4c4, roughness: 0.2, metalness: 0.3 }) /* r14: unlit lens */
      );
      lens.position.set(hx, 1.48, -4.86);
      lens.rotation.y = Math.PI;
      this.group.add(lens);

      // Volumetric headlight light-shaft cone
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xffebb8,
        transparent: true,
        opacity: 0.08,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const beamMesh = new THREE.Mesh(hlBeamGeo, beamMat);
      beamMesh.position.set(hx, 1.48, -4.88);
      this.group.add(beamMesh);
      beamMesh.visible = false;
      this.headlightBeams.push(beamMesh);

      const spot = new THREE.SpotLight(0xffe9b5, 6.0, 72, Math.PI * 0.28, 0.5, 1.15);
      spot.position.set(hx, 1.52, -4.88);
      const target = new THREE.Object3D();
      target.position.set(hx * 0.5, 0.15, -28);
      this.group.add(target);
      spot.target = target;
      this.group.add(spot);
      spot.visible = false; // r13: headlights are permanently off (owner: no external light sources)
      this.headlights.push(spot);
    }

    // Amber polar clearance marker lamps along front brow
    const amberMat = new THREE.MeshStandardMaterial({ color: 0xb87a18, roughness: 0.4 }); // r14: no glow
    for (const ax of [-1.45, -0.5, 0.5, 1.45]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.08), amberMat);
      m.position.set(ax, 3.28, -4.58);
      this.group.add(m);
    }

    // =========================================================================
    // 4. ROOF TURRET (bevelled cupola + twin autocannon + muzzle brakes)
    // =========================================================================
    // r13 (owner): gun moved to the front-right of the roof on a raised mount so nothing blocks its view
    const TUR_X = 0.95, TUR_Z = -3.0, TUR_Y = 6.36;
    const turretPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, TUR_Y - 5.25 - 0.2, 14), trimMat);
    turretPedestal.position.set(TUR_X, (5.25 + TUR_Y - 0.2) / 2, TUR_Z);
    turretPedestal.castShadow = true;
    this.group.add(turretPedestal);
    const turretRing = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.66, 0.2, 16), trimMat);
    turretRing.position.set(TUR_X, TUR_Y - 0.22, TUR_Z);
    this.group.add(turretRing);

    this.turretYawGroup = new THREE.Group();
    this.turretYawGroup.position.set(TUR_X, TUR_Y, TUR_Z);
    this.group.add(this.turretYawGroup);

    const turretHead = new THREE.Mesh(makeBevelBox(1.22, 0.62, 1.38, 0.08), hullMat);
    turretHead.castShadow = true;
    this.turretYawGroup.add(turretHead);

    // Turret optics pod & side ammo drum
    const optics = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.34), darkMetal);
    optics.position.set(0.42, 0.38, -0.25);
    this.turretYawGroup.add(optics);
    const opticsLens = new THREE.Mesh(new THREE.CircleGeometry(0.08, 10), new THREE.MeshStandardMaterial({ color: 0x2a6f8f, roughness: 0.2 }));
    opticsLens.position.set(0.42, 0.38, -0.43);
    opticsLens.rotation.y = Math.PI;
    this.turretYawGroup.add(opticsLens);

    this.turretPitchGroup = new THREE.Group();
    this.turretPitchGroup.position.set(0, 0.04, -0.60);
    this.turretYawGroup.add(this.turretPitchGroup);

    // Mantlet shield
    const mantlet = new THREE.Mesh(makeBevelBox(0.64, 0.32, 0.28, 0.04), trimMat);
    this.turretPitchGroup.add(mantlet);

    const barrelGeo = new THREE.CylinderGeometry(0.058, 0.072, 2.05, 10);
    barrelGeo.rotateX(Math.PI / 2);
    const brakeGeo = new THREE.CylinderGeometry(0.082, 0.072, 0.24, 10);
    brakeGeo.rotateX(Math.PI / 2);
    for (const bx of [-0.18, 0.18]) {
      const barrel = new THREE.Mesh(barrelGeo, darkMetal);
      barrel.position.set(bx, 0, -0.98);
      this.turretPitchGroup.add(barrel);
      const brake = new THREE.Mesh(brakeGeo, trimMat);
      brake.position.set(bx, 0, -2.02);
      this.turretPitchGroup.add(brake);
    }

    this.muzzleFlashMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.30, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffc857, transparent: true, opacity: 0 })
    );
    this.muzzleFlashMesh.position.set(0, 0, -2.18);
    this.turretPitchGroup.add(this.muzzleFlashMesh);

    this.muzzleLight = new THREE.PointLight(0xffaa33, 0, 18);
    this.muzzleLight.position.set(0, 0.1, -2.18);
    this.turretPitchGroup.add(this.muzzleLight);

    // =========================================================================
    // 5. RADIO MAST WITH DISH & BEACON + TWIN EXHAUST STACKS WITH STEAM
    // =========================================================================
    const mastBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.20, 0.32, 8), trimMat);
    mastBase.position.set(1.38, 5.38, 3.65);
    this.group.add(mastBase);

    const antPole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.055, 3.4, 8), trimMat);
    antPole.position.set(1.38, 7.05, 3.65);
    this.group.add(antPole);

    // Crossbar & dish on mast
    const crossBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.85, 6), chromeMat);
    crossBar.rotation.z = Math.PI / 2;
    crossBar.position.set(1.38, 7.8, 3.65);
    this.group.add(crossBar);

    const dish = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.16, 12, 1, true), chromeMat);
    dish.position.set(1.38, 6.75, 3.48);
    dish.rotation.x = Math.PI * 0.42;
    this.group.add(dish);

    this.beaconMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xff3b30 })
    );
    this.beaconMesh.position.set(1.38, 8.82, 3.65);
    this.group.add(this.beaconMesh);

    this.beaconLight = new THREE.PointLight(0xff3b30, 1.6, 14);
    this.beaconLight.position.copy(this.beaconMesh.position);
    this.group.add(this.beaconLight);

    // Twin reactor exhaust stacks with heat shields
    const exhaustBox = new THREE.Mesh(makeBevelBox(0.62, 0.44, 1.45, 0.04), trimMat); // r12: slimmer, leaves a walkway
    exhaustBox.position.set(-1.28, 5.42, 2.95);
    this.group.add(exhaustBox);

    for (const ez of [2.58, 3.28]) {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 1.35, 12), darkMetal);
      stack.position.set(-1.28, 6.18, ez);
      this.group.add(stack);

      const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.78, 12, 1, true), rustAccentMat);
      shield.position.set(-1.28, 6.02, ez);
      this.group.add(shield);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 10), trimMat);
      cap.position.set(-1.28, 6.90, ez + 0.04);
      cap.rotation.x = 0.25;
      this.group.add(cap);
    }

    // Rising exhaust steam / heat-shimmer puffs from both stacks
    for (let i = 0; i < 10; i++) {
      const ez = i % 2 === 0 ? 2.58 : 3.28;
      const puff = makePuffSprite(0xb9c2ca, 0.7, 0.12);
      puff.position.set(-1.28, 6.95, ez);
      this.group.add(puff);
      this.exhaustParticles.push({ mesh: puff, phase: i / 10, baseZ: ez });
    }

    // =========================================================================
    // 6. SCULPTED SNOW & FROST BUILD-UP ON ROOF & BUMP BOX
    // =========================================================================
    const snowRoof = new THREE.Mesh(makeBevelBox(3.48, 0.18, 5.75, 0.07), snowMat);
    snowRoof.position.set(0, 5.29, 1.38);
    this.group.add(snowRoof);
    this.snowMeshes.push(snowRoof);

    const snowBump = new THREE.Mesh(makeBevelBox(2.44, 0.14, 1.28, 0.05), snowMat);
    snowBump.position.set(0, 3.29, 5.04);
    this.group.add(snowBump);
    this.snowMeshes.push(snowBump);

    const snowBrow = new THREE.Mesh(makeBevelBox(3.4, 0.11, 0.26, 0.04), snowMat);
    snowBrow.position.set(0, 3.36, -4.48);
    this.group.add(snowBrow);
    this.snowMeshes.push(snowBrow);

    // Initialize track link matrices once immediately
    this._updateTrackLinks(0);
  }

  _updateTrackLinks(offsetMeters) {
    const { trackX, trackZFront, trackZRear, trackTopY, trackBotY, endRadius, flatLen } = this._trackParams;
    const total = this.trackLoopLength;
    const arcLen = Math.PI * endRadius;
    const midY = (trackTopY + trackBotY) * 0.5;
    const count = this.trackLinkCountPerSide;
    const dummy = this.trackDummy;

    let idx = 0;
    for (const side of [-1, 1]) {
      const tx = side * trackX;
      for (let i = 0; i < count; i++) {
        let d = ((i / count) * total + offsetMeters) % total;
        if (d < 0) d += total;

        let y = 0;
        let z = 0;
        let rotX = 0;

        if (d < flatLen) {
          // Top run (front -> rear)
          z = trackZFront + d;
          y = trackTopY;
          rotX = 0;
        } else if (d < flatLen + arcLen) {
          // Rear sprocket arc (top -> bottom)
          const u = (d - flatLen) / arcLen; // 0..1
          const ang = Math.PI / 2 - u * Math.PI;
          z = trackZRear + Math.cos(ang) * endRadius;
          y = midY + Math.sin(ang) * endRadius;
          rotX = u * Math.PI;
        } else if (d < flatLen * 2 + arcLen) {
          // Bottom ground run (rear -> front)
          z = trackZRear - (d - flatLen - arcLen);
          y = trackBotY;
          rotX = Math.PI;
        } else {
          // Front idler arc (bottom -> top)
          const u = (d - flatLen * 2 - arcLen) / arcLen;
          const ang = -Math.PI / 2 - u * Math.PI;
          z = trackZFront + Math.cos(ang) * endRadius;
          y = midY + Math.sin(ang) * endRadius;
          rotX = Math.PI + u * Math.PI;
        }

        dummy.position.set(tx, y, z);
        dummy.rotation.set(rotX, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        this.trackLinksMesh.setMatrixAt(idx++, dummy.matrix);
      }
    }
    this.trackLinksMesh.instanceMatrix.needsUpdate = true;
  }

  toggleDrive() {
    this.setMoving(!this.targetMoving);
  }

  setMoving(moving) {
    if (this.targetMoving && !moving && this.speed > 0.5) {
      this.brakeImpulse = 1.0;
    }
    this.targetMoving = moving;
  }

  getSpeedMph() {
    return this.speed / 0.44704;
  }

  getMiles() {
    return (this.s + this.sOffset) / 1609.344;
  }

  isStopped() {
    return this.speed < 0.15;
  }

  getTurretEyeWorld(target = new THREE.Vector3()) {
    target.set(0, 0.45, -0.35);
    this.turretPitchGroup.localToWorld(target);
    return target;
  }

  getTurretForwardWorld(target = new THREE.Vector3()) {
    const p0 = new THREE.Vector3(0, 0, -0.5);
    const p1 = new THREE.Vector3(0, 0, -3.5);
    this.turretPitchGroup.localToWorld(p0);
    this.turretPitchGroup.localToWorld(p1);
    return target.subVectors(p1, p0).normalize();
  }

  triggerMuzzleFlash() {
    this.muzzleFlashMesh.material.opacity = 1.0;
    this.muzzleLight.intensity = 6.0;
  }

  toggleSearchlight() {
    this.searchlightOn = !this.searchlightOn;
    this.searchlightSpot.intensity = this.searchlightOn ? 16.0 : 0;
    this.searchlightBeam.visible = this.searchlightOn;
    this.searchlightBeam.material.opacity = this.searchlightOn ? 0.14 : 0;
    this.searchlightLens.material.color.setHex(this.searchlightOn ? 0xfff9d6 : 0x334155);
    return this.searchlightOn;
  }

  triggerSmokeScreen() {
    this.smokeTimer = 14.0;
  }

  toggleSolarFold() {
    this.solarManualFold = !this.solarManualFold;
    return this.solarManualFold;
  }

  toggleAirSuspension() {
    this.airSuspension = !this.airSuspension;
    try {
      localStorage.setItem('ironhearth_airsusp', this.airSuspension ? 'on' : 'off');
    } catch {
      /* ignore */
    }
    return this.airSuspension;
  }

  update(dt, theme, weather, dayFraction) {
    // Smooth acceleration / braking (Cat 4-5 hurricane headwinds slow the tank to 6-8 mph!)
    let headwindFactor = 1.0;
    if (
      weather &&
      weather.current === 'hurricane' &&
      weather.hurricaneCat >= 4 &&
      weather.phase !== 'eye' &&
      weather.phase !== 'aftermath'
    ) {
      headwindFactor = weather.hurricaneCat === 5 ? 0.64 : 0.78; // 6.4 - 7.8 mph against Cat 4-5 headwind
    } else if (weather && weather.floodLevel > 0.7) {
      headwindFactor = 0.82; // deep floodwater drag
    }
    const gearSpeed = GEAR_SPEEDS_MPS[this.gear] || CRUISE_SPEED_MPS;
    const targetSpeed = this.targetMoving ? Math.min(gearSpeed * headwindFactor, this.speedCap) : 0;
    const accel = this.targetMoving ? (this.speed > targetSpeed ? 1.2 : 1.45) : 2.8;
    if (this.speed < targetSpeed) {
      this.speed = Math.min(targetSpeed, this.speed + accel * dt);
    } else if (this.speed > targetSpeed) {
      this.speed = Math.max(targetSpeed, this.speed - accel * dt);
    }

    this.brakeImpulse = Math.max(0, this.brakeImpulse - dt * 1.8);

    // Advance along route
    this.s += this.speed * dt;

    // r16: Smoothly blend air suspension ON/OFF over ~1 second
    const suspTarget = this.airSuspension ? 1 : 0;
    this._airSuspBlend += (suspTarget - this._airSuspBlend) * Math.min(1, dt * 3.2);
    if (Math.abs(suspTarget - this._airSuspBlend) < 0.0005) this._airSuspBlend = suspTarget;
    const sb = this._airSuspBlend;

    // Position & orientation on terrain heightfield (theme-aware!)
    const pos = this.route.getPoint(this.s, this.currentPos, theme);
    const tangent = this.route.getTangent(this.s, this._tmpTan, theme);
    const normal = this.route.getNormal(pos.x, pos.z, theme, this.currentNormal);

    // Low-pass ride height on land (clamped within 0.12 m of true height so hull never sinks or floats)
    const rawY = pos.y;
    if (this._smoothPosY === undefined) {
      this._smoothPosY = rawY;
    } else {
      const yRate = 12 - 10.2 * sb; // 12/s OFF, 1.8/s ON
      this._smoothPosY += (rawY - this._smoothPosY) * Math.min(1, dt * yRate);
      if (this._smoothPosY > rawY + 0.12) this._smoothPosY = rawY + 0.12;
      else if (this._smoothPosY < rawY - 0.12) this._smoothPosY = rawY - 0.12;
    }
    pos.y = rawY + (this._smoothPosY - rawY) * sb;

    // Terrain slope following: 35% of slope pitch/roll + heavy up-vector low-pass when air suspension is ON
    const slopeFollow = 1 - 0.3 * sb; // Jarvis r16: keep 70% of real hills so the tracks never dig in; small bumps are removed by the low-pass below
    const rawForward = this._tmpFwd.copy(tangent).normalize();
    this._tmpTargetUp.set(0, 1, 0).lerp(normal, slopeFollow).normalize();
    if (!this._smoothUp) {
      this._smoothUp = this._tmpTargetUp.clone();
    } else {
      const upRate = 10 - 7.6 * sb; // 10/s OFF, 2.4/s ON
      this._smoothUp.lerp(this._tmpTargetUp, Math.min(1, dt * upRate)).normalize();
    }
    this._tmpAdjFwd.set(rawForward.x, rawForward.y * slopeFollow, rawForward.z).normalize();
    const right = this._tmpRight.crossVectors(this._tmpAdjFwd, this._smoothUp).normalize();
    const up = this._tmpUp.copy(this._smoothUp);
    const forward = this._tmpFwd.crossVectors(up, right).normalize();

    const t = performance.now() * 0.001;
    const speedFrac = Math.min(1.8, this.speed / CRUISE_SPEED_MPS);
    const isCat45 =
      weather &&
      weather.current === 'hurricane' &&
      weather.hurricaneCat >= 4 &&
      weather.phase !== 'eye' &&
      weather.phase !== 'aftermath';
    const stormBoost =
      weather.current === 'tornado' || weather.current === 'tornado_outbreak'
        ? 2.5
        : weather.current === 'hurricane'
        ? 1.5 + weather.hurricaneCat * 0.32
        : weather.current === 'derecho'
        ? 2.0
        : 1.0;
    const rockScale = 1 - 0.95 * sb; // 100% OFF, 5% ON
    const gustRock =
      (Math.sin(t * 1.9) * 0.7 + Math.sin(t * 4.3) * 0.3) * weather.gustStrength * 0.022 * stormBoost * rockScale;
    const gustLean = (isCat45 ? 0.045 * (weather.phase === 'backwall' ? 1.25 : 1.0) : 0) * rockScale;
    const bumpRock = Math.sin(t * 5.2) * speedFrac * 0.007 * rockScale;
    const brakePitch = this.brakeImpulse * 0.022 * rockScale;

    // Slight sideways lateral push at Cat 4-5 hurricane gusts (10% when air suspension ON)
    const pushScale = 1 - 0.9 * sb;
    const targetPush = (isCat45 ? Math.sin(t * 0.85) * 0.65 + 0.45 : 0) * pushScale;
    this.lateralPush += (targetPush - this.lateralPush) * Math.min(1, dt * 1.8);

    this._tmpNegFwd.copy(forward).negate();
    this._tmpBasis.makeBasis(right, up, this._tmpNegFwd);
    this._tmpQuat.setFromRotationMatrix(this._tmpBasis);
    this._tmpSwayEuler.set(brakePitch + bumpRock * 0.5 + gustRock * 0.25, 0, gustRock + gustLean + bumpRock);
    this._tmpSwayQuat.setFromEuler(this._tmpSwayEuler);
    this._tmpQuat.multiply(this._tmpSwayQuat);

    // Afloat: bob and roll on the swell (blended in/out at the shore)
    this._floatBlend += ((this.floating ? 1 : 0) - this._floatBlend) * Math.min(1, dt * 0.8);
    if (this._floatBlend > 0.001) {
      const fb = this._floatBlend;
      const oc = this.ocean;
      const seaRotScale = 1 - 0.9 * sb; // 10% of sea pitch & roll when ON
      if (oc && oc.visible > 0.01) {
        // r11/r19: ride the drawn storm swell (sampled under the hull's ends and sides)
        const S = this._oceanS || (this._oceanS = [{}, {}, {}, {}, {}]);
        const c0 = oc.sample(pos.x, pos.z, S[0]).y;
        const fy = oc.sample(pos.x + forward.x * 7, pos.z + forward.z * 7, S[1]).y;
        const by = oc.sample(pos.x - forward.x * 7, pos.z - forward.z * 7, S[2]).y;
        const ry = oc.sample(pos.x + right.x * 3.2, pos.z + right.z * 3.2, S[3]).y;
        const ly = oc.sample(pos.x - right.x * 3.2, pos.z - right.z * 3.2, S[4]).y;
        const avgWaveY = (c0 * 2 + fy + by + ry + ly) / 6;
        const peakWaveY = Math.max(c0, fy, by, ry, ly);
        const surfY = avgWaveY - FLOAT_DRAFT;
        // Keep the lowest front window well above local wave crests while preserving bobbing in troughs
        const minCrestY = peakWaveY - (FRONT_WINDOW_BOTTOM_Y - 0.36);
        const targetSeaY = Math.max(surfY, minCrestY);
        const tgtPitch = Math.atan2(fy - by, 14);
        const tgtRoll = Math.atan2(ry - ly, 6.4);
        this._seaPitch = (this._seaPitch || 0) + (tgtPitch - (this._seaPitch || 0)) * Math.min(1, dt * 3);
        this._seaRoll = (this._seaRoll || 0) + (tgtRoll - (this._seaRoll || 0)) * Math.min(1, dt * 3);
        const seaYRate = 4 - 2.4 * sb; // responsive vertical follow on waves (1.6/s ON, 4/s OFF)
        const yTrackRate = this._seaY !== undefined && targetSeaY > this._seaY ? Math.max(seaYRate, 5.0) : seaYRate;
        this._seaY = this._seaY === undefined ? targetSeaY : this._seaY + (targetSeaY - this._seaY) * Math.min(1, dt * yTrackRate);
        const hardFloorY = peakWaveY - (FRONT_WINDOW_BOTTOM_Y - 0.22);
        if (this._seaY < hardFloorY) this._seaY = hardFloorY;
        pos.y += (this._seaY - pos.y) * fb;
        this._tmpSwayEuler.set(this._seaPitch * fb * seaRotScale, 0, this._seaRoll * fb * seaRotScale);
      } else {
        const rawBob = Math.sin(t * 0.9) * 0.09 + Math.sin(t * 1.7 + 1.1) * 0.04;
        const bobRate = 8 - 7.3 * sb;
        this._fallbackBob = this._fallbackBob === undefined
          ? rawBob
          : this._fallbackBob + (rawBob - this._fallbackBob) * Math.min(1, dt * bobRate);
        const bobScale = 1 - 0.85 * sb;
        const fallbackY = SEA_LEVEL - FLOAT_DRAFT + this._fallbackBob * bobScale;
        pos.y += (fallbackY - pos.y) * fb;
        this._tmpSwayEuler.set(
          Math.sin(t * 0.7 + 0.4) * 0.018 * fb * seaRotScale,
          0,
          Math.sin(t * 0.55) * 0.03 * fb * seaRotScale
        );
      }
      this._tmpSwayQuat.setFromEuler(this._tmpSwayEuler);
      this._tmpQuat.multiply(this._tmpSwayQuat);
    } else {
      this._seaY = undefined;
      this._seaPitch = 0;
      this._seaRoll = 0;
    }

    this._updateRetractables(dt);
    this.group.position.copy(pos).addScaledVector(right, this.lateralPush);
    this.group.quaternion.slerp(this._tmpQuat, Math.min(1, dt * 8));
    this.group.updateMatrixWorld(false);

    // Wet exterior armor sheen when raining/stormy
    if (this.hullMat && weather) {
      const wet = weather.wetness || 0;
      this.hullMat.roughness = 0.78 - wet * 0.48;
      this.hullMat.metalness = 0.36 + wet * 0.16;
    }

    // Compass heading in degrees (0 = North = -Z)
    this.headingRad = Math.atan2(forward.x, -forward.z);

    // Scroll instanced track links & rotate road wheels, sprocket, idler
    if (this.speed > 0.02) {
      this.treadOffset = (this.treadOffset - this.speed * dt) % this.trackLoopLength;
      this._updateTrackLinks(this.treadOffset);
      const wheelRot = (this.speed * dt) / 0.36;
      for (const w of this.wheels) {
        w.rotation.x -= wheelRot;
      }
    }

    // Stamp track marks in the snow behind the tank
    if (Math.abs(this.s - this.lastTrackMarkS) >= 0.72 && !this.floating) {
      this.lastTrackMarkS = this.s;
      this._stampTrackMarks(theme);
    }

    // Snow accumulation visibility
    const snowAmt = weather.snowAccumulation;
    for (const sm of this.snowMeshes) {
      sm.visible = snowAmt > 0.05;
      sm.scale.y = Math.max(0.15, snowAmt);
      sm.material.opacity = Math.min(0.92, snowAmt * 1.15);
    }

    // Headlights & volumetric beams stronger at dusk/night or heavy fog/blizzard/storm
    const sunElev = Math.sin((dayFraction - 0.25) * Math.PI * 2);
    const lowVis = weather.current === 'blizzard' || weather.current === 'fog' || weather.current === 'sandstorm' || weather.current === 'thunderstorm';
    const hlActive = false && (sunElev < 0.15 || lowVis); // r13 owner: no external light sources (headlights off)
    const hlIntensity = hlActive ? 3.5 : 0;
    for (const hl of this.headlights) {
      hl.visible = hlActive;
      hl.intensity = hlIntensity;
    }
    if (this.headlightBeams) {
      const beamOp = 0; // r13 owner: no headlight beams
      for (const bm of this.headlightBeams) {
        bm.material.opacity = beamOp;
        bm.visible = false;
      }
    }

    // Antenna red beacon blink
    const blink = Math.sin(t * 4.2) > 0.2 ? 1 : 0.15;
    this.beaconLight.intensity = 0; // owner: fewer outside light sources (beacon lamp only glows, no light cast)
    this.beaconMesh.material.color.setHex(blink > 0.5 ? 0xff3b30 : 0x551111);

    // Muzzle flash decay
    if (this.muzzleFlashMesh.material.opacity > 0) {
      this.muzzleFlashMesh.material.opacity = Math.max(0, this.muzzleFlashMesh.material.opacity - dt * 14);
      this.muzzleLight.intensity = Math.max(0, this.muzzleLight.intensity - dt * 75);
    }

    // Twin exhaust stack steam puffs
    for (const p of this.exhaustParticles) {
      p.phase = (p.phase + dt * (0.38 + speedFrac * 0.55)) % 1;
      p.mesh.position.set(
        -1.28 + Math.sin(p.phase * 6.5 + p.baseZ) * 0.12,
        6.92 + p.phase * 2.1,
        p.baseZ + p.phase * (0.55 + speedFrac * 1.45)
      );
      const s = (0.45 + p.phase * 1.8) * p.mesh.userData.base;
      p.mesh.scale.set(s, s, 1);
      p.mesh.material.opacity = Math.sin(p.phase * Math.PI) * 0.13;
    }

    // Fold-out Solar Panel Array (folds out horizontally when stopped unless manually folded)
    const targetDeploy = this.isStopped() && !this.solarManualFold ? 1.0 : 0.0;
    this.solarDeploy += (targetDeploy - this.solarDeploy) * Math.min(1, dt * 2.5);
    if (this.solarWingL && this.solarWingR) {
      // Folded = tilted inward over center panel (~Math.PI * 0.92), Deployed = flat (0.05)
      const foldAng = (1 - this.solarDeploy) * Math.PI * 0.92;
      this.solarWingL.rotation.z = -foldAng;
      this.solarWingR.rotation.z = foldAng;
    }

    // Smoke grenade cloud animation
    if (this.smokeTimer > 0) {
      this.smokeTimer = Math.max(0, this.smokeTimer - dt);
      const fade = Math.min(1, this.smokeTimer / 3.0);
      for (const sc of this.smokeClouds) {
        sc.mesh.visible = true;
        const p = (t * 0.45 + sc.phase) % 1;
        sc.mesh.position.set(
          sc.offsetX + Math.sin(t * 1.2 + sc.phase) * 0.6,
          0.9 + p * 2.8,
          sc.offsetZ + p * 1.8
        );
        const s = (0.8 + p * 1.8) * sc.mesh.userData.base;
        sc.mesh.scale.set(s, s * 0.85, 1);
        sc.mesh.material.opacity = fade * (1 - p * 0.6) * 0.62;
      }
    } else {
      for (const sc of this.smokeClouds) sc.mesh.visible = false;
    }

    // Flooded coastline & storm-surge / monsoon flood wading wake spray
    const showWake = (theme === 'flooded' || this.floating || (weather && weather.floodLevel > 0.22)) && this.speed > 0.4;
    for (const wp of this.wakeParticles) {
      wp.mesh.visible = showWake;
      if (showWake) {
        wp.phase = (wp.phase + dt * (0.9 + speedFrac * 1.4)) % 1;
        wp.mesh.position.set(
          wp.side * (2.15 + wp.phase * 1.45),
          0.35 + Math.sin(wp.phase * Math.PI) * 0.72,
          -3.6 + wp.phase * 8.4
        );
        const s = (0.5 + wp.phase * 1.6) * wp.mesh.userData.base;
        wp.mesh.scale.set(s, s * 0.7, 1);
        wp.mesh.material.opacity = Math.sin(wp.phase * Math.PI) * 0.4;
      }
    }
  }
}
