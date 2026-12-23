import * as THREE from 'three';
import { BODY_SCALE_X } from '../tank/dims.js?v=20261223223119';

const ZOMBIE_SPEED = 0.72; // ~1.6 mph — always slower than the tank's 2.5 mph cruise (owner request)
const HULL_HALF_X = 1.95 * BODY_SCALE_X + 0.38;
const HULL_MIN_Z = -4.95;
const HULL_MAX_Z = 6.05;
const CORPSE_LIFE = 22; // seconds a body stays on the ground before sinking away

const FREQUENCY_CAPS = {
  off: 0,
  rare: 4,
  common: 10,
  horde: 20,
};

// ---------------------------------------------------------------------------
// Procedural textures (grimy skin + stained cloth), generated once
// ---------------------------------------------------------------------------
function makeNoiseCanvas(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function speckle(ctx, size, count, rMin, rMax, colours) {
  for (let i = 0; i < count; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = rMin + Math.random() * (rMax - rMin);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const col = colours[Math.floor(Math.random() * colours.length)];
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

function makeSkinTexture() {
  return makeNoiseCanvas(128, (ctx, s) => {
    ctx.fillStyle = '#c8c8c8';
    ctx.fillRect(0, 0, s, s);
    speckle(ctx, s, 90, 4, 18, ['rgba(70,60,80,0.35)', 'rgba(90,100,70,0.3)', 'rgba(255,255,255,0.18)']);
    speckle(ctx, s, 14, 6, 14, ['rgba(60,20,25,0.45)']); // bruises / wounds
    // thin dark veins
    ctx.strokeStyle = 'rgba(40,45,70,0.35)';
    ctx.lineWidth = 0.8;
    for (let i = 0; i < 18; i++) {
      ctx.beginPath();
      let x = Math.random() * s, y = Math.random() * s;
      ctx.moveTo(x, y);
      for (let k = 0; k < 5; k++) {
        x += (Math.random() - 0.5) * 16;
        y += Math.random() * 10;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  });
}

function makeClothTexture() {
  return makeNoiseCanvas(128, (ctx, s) => {
    ctx.fillStyle = '#d0d0d0';
    ctx.fillRect(0, 0, s, s);
    // weave
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = '#000';
    for (let y = 0; y < s; y += 2) ctx.fillRect(0, y, s, 1);
    for (let x = 0; x < s; x += 3) ctx.fillRect(x, 0, 1, s);
    ctx.globalAlpha = 1;
    // dirt, old blood, tears
    speckle(ctx, s, 60, 6, 26, ['rgba(40,32,22,0.35)', 'rgba(20,20,20,0.3)', 'rgba(255,255,255,0.1)']);
    speckle(ctx, s, 10, 5, 16, ['rgba(70,15,12,0.5)']);
    ctx.fillStyle = 'rgba(10,10,10,0.55)';
    for (let i = 0; i < 8; i++) {
      const x = Math.random() * s, y = Math.random() * s;
      ctx.fillRect(x, y, 2 + Math.random() * 6, 1 + Math.random() * 2);
    }
  });
}

function makeStainTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  for (let i = 0; i < 9; i++) {
    const x = 64 + (Math.random() - 0.5) * 40;
    const y = 64 + (Math.random() - 0.5) * 40;
    const r = 18 + Math.random() * 30;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(38,10,8,0.85)');
    g.addColorStop(0.7, 'rgba(30,10,8,0.5)');
    g.addColorStop(1, 'rgba(30,10,8,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Head with a sunken face, brow ridge and hollow cheeks
function makeHeadGeometry() {
  const geo = new THREE.SphereGeometry(0.115, 14, 12);
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const front = -v.z / 0.115; // +1 at the face
    v.y *= 1.18;
    if (front > 0.35) v.z *= 0.86; // flatter face
    // brow ridge
    if (front > 0.5 && v.y > 0.02 && v.y < 0.06) v.z -= 0.012;
    // hollow cheeks
    if (front > 0.3 && v.y < -0.01 && v.y > -0.07 && Math.abs(v.x) > 0.05) v.x *= 0.88;
    // narrower jawline
    if (v.y < -0.06) { v.x *= 0.82; v.z *= 0.9; }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

// Ragged jacket hem: open cylinder with torn, uneven bottom edge
function makeHemGeometry() {
  const geo = new THREE.CylinderGeometry(0.2, 0.235, 0.26, 14, 3, true);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y < -0.1) {
      const a = Math.atan2(p.getZ(i), p.getX(i));
      p.setY(i, y - Math.abs(Math.sin(a * 5.3) * 0.07 + Math.sin(a * 11.7) * 0.03));
    }
  }
  geo.computeVertexNormals();
  return geo;
}

const CLOTH_COLOURS = [
  0x3b4250, // faded navy
  0x4a4234, // khaki
  0x2f3a2c, // olive drab
  0x5a2f2a, // oxblood
  0x56585c, // grey hoodie
  0x34465e, // denim
  0x6b5a3e, // tan work jacket
  0x2a2a2d, // black
  0x6e6f4a, // faded hi-vis (dirty)
];

export class ZombieSystem {
  constructor(scene, route, sound) {
    this.scene = scene;
    this.route = route;
    this.sound = sound;

    this.zombies = [];
    this.tracers = [];
    this.spawnCooldown = 3;
    this.attackCooldown = 0;

    // Shared anatomy geometries
    this.torsoGeo = new THREE.CapsuleGeometry(0.17, 0.3, 6, 12);
    this.pelvisGeo = new THREE.CapsuleGeometry(0.15, 0.08, 5, 10);
    this.hemGeo = makeHemGeometry();
    this.neckGeo = new THREE.CylinderGeometry(0.045, 0.055, 0.12, 8);
    this.headGeo = makeHeadGeometry();
    this.jawGeo = new THREE.BoxGeometry(0.11, 0.035, 0.09);
    this.hairGeo = new THREE.SphereGeometry(0.122, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.45);
    this.socketGeo = new THREE.SphereGeometry(0.022, 6, 5);
    this.pupilGeo = new THREE.SphereGeometry(0.009, 5, 4);
    this.upperArmGeo = new THREE.CapsuleGeometry(0.048, 0.22, 4, 8);
    this.upperArmGeo.translate(0, -0.15, 0);
    this.foreArmGeo = new THREE.CapsuleGeometry(0.04, 0.22, 4, 8);
    this.foreArmGeo.translate(0, -0.14, 0);
    this.handGeo = new THREE.BoxGeometry(0.06, 0.1, 0.035);
    this.handGeo.translate(0, -0.3, 0);
    this.thighGeo = new THREE.CapsuleGeometry(0.068, 0.32, 4, 8);
    this.thighGeo.translate(0, -0.22, 0);
    this.shinGeo = new THREE.CapsuleGeometry(0.055, 0.32, 4, 8);
    this.shinGeo.translate(0, -0.21, 0);
    this.footGeo = new THREE.BoxGeometry(0.09, 0.07, 0.24);
    this.footGeo.translate(0, -0.43, -0.05);
    this.stainGeo = new THREE.PlaneGeometry(1.6, 1.6);
    this.stainGeo.rotateX(-Math.PI / 2);

    this.skinTex = makeSkinTexture();
    this.clothTex = makeClothTexture();
    this.stainMat = new THREE.MeshBasicMaterial({
      map: makeStainTexture(),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.socketMat = new THREE.MeshBasicMaterial({ color: 0x050505 });
    this.bootMat = new THREE.MeshStandardMaterial({ color: 0x1d1a17, roughness: 0.8 });
    this.clothMats = CLOTH_COLOURS.map(
      (c) => new THREE.MeshStandardMaterial({ color: c, map: this.clothTex, roughness: 0.97 })
    );
    this.hairMats = [0x1a1714, 0x3b2c1e, 0x6d6a66, 0x2a221c].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1 })
    );

    this._themeMats = new Map();
    this._aiAccum = 0;
    this._tmpVec1 = new THREE.Vector3();
    this._tmpVec2 = new THREE.Vector3();
    this._tmpVec3 = new THREE.Vector3();
    this._tmpQuat = new THREE.Quaternion();
    this._tmpQuat2 = new THREE.Quaternion();
    this._yAxis = new THREE.Vector3(0, 1, 0);
  }

  _getThemeMaterials(theme) {
    // Pallid, sickly skin tones with a slight theme tint (cold blue, ashen grey, sun-dried, mossy…)
    let key = 'polar';
    let skinHex = 0x9aa7ad, eyeHex = 0x9fd8ff;
    if (theme === 'ash' || theme === 'city' || theme === 'highway') {
      key = 'ash'; skinHex = 0x8c8c84; eyeHex = 0xd9a441;
    } else if (theme === 'desert' || theme === 'canyon') {
      key = 'desert'; skinHex = 0xa08a72; eyeHex = 0xe0a440;
    } else if (theme === 'forest' || theme === 'jungle' || theme === 'swamp') {
      key = 'forest'; skinHex = 0x86917a; eyeHex = 0xb8d27a;
    } else if (theme === 'volcanic') {
      key = 'volcanic'; skinHex = 0x6e625c; eyeHex = 0xff8a3a;
    } else if (theme === 'flooded' || theme === 'grassland') {
      key = 'flooded'; skinHex = 0x8f9b96; eyeHex = 0xd8d48a;
    }
    if (!this._themeMats.has(key)) {
      this._themeMats.set(key, {
        skinMat: new THREE.MeshStandardMaterial({ color: skinHex, map: this.skinTex, roughness: 0.82 }),
        // dim, sickly glint rather than neon eyes
        eyeMat: new THREE.MeshBasicMaterial({ color: new THREE.Color(eyeHex).multiplyScalar(0.55) }),
      });
    }
    return this._themeMats.get(key);
  }

  _removeZombie(i) {
    const z = this.zombies[i];
    this.scene.remove(z.mesh);
    if (z.stain) this.scene.remove(z.stain);
    this.zombies.splice(i, 1);
  }

  reset() {
    for (const z of this.zombies) {
      this.scene.remove(z.mesh);
      if (z.stain) this.scene.remove(z.stain);
    }
    this.zombies = [];
    for (const tr of this.tracers) this.scene.remove(tr.line);
    this.tracers = [];
    this.spawnCooldown = 2;
  }

  _buildZombieMesh(theme) {
    const { skinMat, eyeMat } = this._getThemeMaterials(theme);
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const shirtMat = pick(this.clothMats);
    let pantsMat = pick(this.clothMats);
    if (pantsMat === shirtMat) pantsMat = this.clothMats[5];
    const sleeveless = Math.random() < 0.25; // torn-off sleeves show bare forearms
    const bald = Math.random() < 0.3;

    const g = new THREE.Group();
    const heightScale = 0.9 + Math.random() * 0.2;
    const widthScale = 0.9 + Math.random() * 0.22;
    g.scale.set(widthScale, heightScale, widthScale);

    const add = (parent, geo, mat, x = 0, y = 0, z = 0, shadow = false) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      if (shadow) m.castShadow = true;
      parent.add(m);
      return m;
    };

    const hips = new THREE.Group();
    hips.position.y = 0.9;
    g.add(hips);
    add(hips, this.pelvisGeo, pantsMat, 0, 0, 0).scale.set(1.15, 1, 0.8);

    // Legs: hip pivot -> thigh, knee pivot -> shin + boot
    const makeLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.095, -0.04, 0);
      hips.add(hip);
      add(hip, this.thighGeo, pantsMat, 0, 0, 0, true);
      const knee = new THREE.Group();
      knee.position.y = -0.44;
      hip.add(knee);
      add(knee, this.shinGeo, pantsMat);
      add(knee, this.footGeo, this.bootMat);
      return { hip, knee };
    };
    const legL = makeLeg(-1);
    const legR = makeLeg(1);

    // Spine: hunched torso, ragged jacket, neck, head
    const spine = new THREE.Group();
    spine.position.y = 0.06;
    hips.add(spine);
    add(spine, this.torsoGeo, shirtMat, 0, 0.3, 0, true).scale.set(1.12, 1, 0.72);
    add(spine, this.hemGeo, shirtMat, 0, 0.07, 0).scale.set(1.05, 1, 0.78);

    const neck = new THREE.Group();
    neck.position.set(0, 0.6, -0.01);
    spine.add(neck);
    add(neck, this.neckGeo, skinMat, 0, 0.05, 0);
    const head = new THREE.Group();
    head.position.set(0, 0.17, -0.02);
    neck.add(head);
    add(head, this.headGeo, skinMat, 0, 0, 0, true);
    const jaw = add(head, this.jawGeo, skinMat, 0, -0.105, -0.035);
    if (!bald) add(head, this.hairGeo, pick(this.hairMats), 0, 0.012, 0.008).rotation.x = -0.25;
    for (const ex of [-0.04, 0.04]) {
      add(head, this.socketGeo, this.socketMat, ex, 0.02, -0.088);
      add(head, this.pupilGeo, eyeMat, ex, 0.02, -0.105);
    }

    // Arms: shoulder pivot -> upper arm, elbow pivot -> forearm + hand
    const makeArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.215, 0.5, 0);
      spine.add(shoulder);
      add(shoulder, this.upperArmGeo, shirtMat, 0, 0, 0, true);
      const elbow = new THREE.Group();
      elbow.position.y = -0.3;
      shoulder.add(elbow);
      add(elbow, this.foreArmGeo, sleeveless ? skinMat : shirtMat);
      add(elbow, this.handGeo, skinMat);
      return { shoulder, elbow };
    };
    const armL = makeArm(-1);
    const armR = makeArm(1);

    return { group: g, hips, spine, neck, head, jaw, legL, legR, armL, armR };
  }

  spawnZombie(tank, theme, forceNearAhead = false) {
    const parts = this._buildZombieMesh(theme);
    const angle = forceNearAhead
      ? (Math.random() - 0.5) * 0.65 // directly ahead of the tank!
      : Math.random() * Math.PI * 2;
    const dist = forceNearAhead ? (18 + Math.random() * 24) : (26 + Math.random() * 34);

    // Compute world position around tank
    const worldPos = new THREE.Vector3(Math.sin(angle) * dist, 0, -Math.cos(angle) * dist);
    tank.group.localToWorld(worldPos);
    worldPos.y = this.route.getHeight(worldPos.x, worldPos.z, theme);

    parts.group.position.copy(worldPos);
    this.scene.add(parts.group);

    this.zombies.push({
      mesh: parts.group,
      ...parts,
      hp: 60,
      alive: true,
      phase: Math.random() * 6.28,
      strideRate: 4.2 + Math.random() * 1.2,
      limp: 0.25 + Math.random() * 0.6, // how badly one leg drags
      limpSide: Math.random() < 0.5 ? -1 : 1,
      hunch: 0.15 + Math.random() * 0.3,
      deadArm: Math.random() < 0.2 ? (Math.random() < 0.5 ? -1 : 1) : 0, // one arm hangs useless
      hitFlash: 0,
      vx: 0,
      vz: 0,
      targetY: worldPos.y,
      yaw: Math.atan2(-(tank.group.position.x - worldPos.x), -(tank.group.position.z - worldPos.z)),
      targetYaw: 0,
      reach: 0,
      clawing: false,
      fall: null,
    });
  }

  spawnWaveForView(tank, theme, count = 5) {
    for (let i = 0; i < count; i++) {
      this.spawnZombie(tank, theme, true);
    }
  }

  // Start a body fall: dir = horizontal world direction the body falls toward; slide = extra drift (world)
  _startFall(z, dir, slideVec, duration, theme) {
    z.alive = false;
    const d = this._tmpVec3.set(dir.x, 0, dir.z);
    if (d.lengthSq() < 1e-6) d.set(0, 0, 1);
    d.normalize();
    z.fall = {
      t: 0,
      dur: duration,
      dir: d.clone(),
      axis: new THREE.Vector3(d.z, 0, -d.x), // rotate around this so the head goes toward dir
      from: z.mesh.position.clone(),
      slide: slideVec.clone(),
      yawQ: new THREE.Quaternion().setFromAxisAngle(this._yAxis, z.yaw),
      armSpread: (Math.random() - 0.5) * 1.2,
      kneeBend: 0.2 + Math.random() * 0.5,
      corpseT: CORPSE_LIFE,
      theme,
    };
    // Dark stain spreads where the body comes to rest
    const stain = new THREE.Mesh(this.stainGeo, this.stainMat);
    stain.scale.setScalar(0.01);
    stain.rotation.y = Math.random() * Math.PI * 2;
    this.scene.add(stain);
    z.stain = stain;
  }

  fireWeapon(origin, dir, damage, maxRange, state, isTurret) {
    // Visual tracer beam
    const endPoint = origin.clone().addScaledVector(dir, maxRange);
    let hitZombie = null;
    let bestT = maxRange;

    // Ray-sphere intersection against living zombies
    const tmp = new THREE.Vector3();
    for (const z of this.zombies) {
      if (!z.alive) continue;
      const center = z.mesh.position.clone().add(new THREE.Vector3(0, 1.05, 0));
      tmp.subVectors(center, origin);
      const proj = tmp.dot(dir);
      if (proj < 0.5 || proj > bestT) continue;
      const closestPt = origin.clone().addScaledVector(dir, proj);
      const distSq = closestPt.distanceToSquared(center);
      const hitRad = isTurret ? 0.95 : 0.75;
      if (distSq <= hitRad * hitRad) {
        bestT = proj;
        hitZombie = z;
      }
    }

    if (hitZombie) {
      endPoint.copy(origin).addScaledVector(dir, bestT);
      hitZombie.hp -= damage;
      hitZombie.hitFlash = 0.25;
      if (hitZombie.hp <= 0) {
        // Crumple backwards away from the shot
        this._startFall(hitZombie, dir, dir.clone().setY(0).multiplyScalar(0.35), 0.75, hitZombie._theme);
        state.stats.zombiesKilled += 1;
      } else {
        hitZombie.stagger = 0.6; // flinch
      }
    }

    // Add tracer line
    const lineGeo = new THREE.BufferGeometry().setFromPoints([origin.clone(), endPoint]);
    const lineMat = new THREE.LineBasicMaterial({
      color: isTurret ? 0xffd166 : 0xffe8a3,
      transparent: true,
      opacity: 0.95,
    });
    const line = new THREE.Line(lineGeo, lineMat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.14 });

    return !!hitZombie;
  }

  _pushOutsideTankHull(pos, tank, pad = 0) {
    const localZ = this._tmpVec2.copy(pos);
    tank.group.worldToLocal(localZ);
    const halfX = HULL_HALF_X + pad;
    const minZ = HULL_MIN_Z - pad;
    const maxZ = HULL_MAX_Z + pad;

    if (Math.abs(localZ.x) < halfX && localZ.z > minZ && localZ.z < maxZ) {
      const penLeft = localZ.x + halfX;
      const penRight = halfX - localZ.x;
      const penFront = localZ.z - minZ;
      const penRear = maxZ - localZ.z;
      const minPen = Math.min(penLeft, penRight, penFront, penRear);
      if (minPen === penLeft) localZ.x = -halfX;
      else if (minPen === penRight) localZ.x = halfX;
      else if (minPen === penFront) localZ.z = minZ;
      else localZ.z = maxZ;

      tank.group.localToWorld(localZ);
      pos.x = localZ.x;
      pos.z = localZ.z;
      return true;
    }
    return false;
  }

  // Animate a falling / lying body. Returns false when it should be removed.
  _updateBody(z, dt, theme) {
    const f = z.fall;
    if (f.t < f.dur) {
      f.t = Math.min(f.dur, f.t + dt);
    } else {
      f.corpseT -= dt;
    }
    const p = f.t / f.dur;
    // Accelerating topple (gravity-like), tiny settle bounce at the end
    const topple = p < 1 ? p * p * (1.6 - 0.6 * p) : 1;
    const slideE = 1 - Math.pow(1 - p, 3);
    const pos = z.mesh.position;
    pos.x = f.from.x + f.slide.x * slideE;
    pos.z = f.from.z + f.slide.z * slideE;
    const gy = this.route.getHeight(pos.x, pos.z, theme);
    const sink = f.corpseT < 1.2 ? (1.2 - Math.max(0, f.corpseT)) * 0.35 : 0;
    pos.y = gy + topple * 0.13 - sink;

    const angle = topple * Math.PI * 0.48;
    this._tmpQuat.setFromAxisAngle(f.axis, angle);
    z.mesh.quaternion.copy(this._tmpQuat).multiply(f.yawQ);

    // Limbs go slack
    const k = Math.min(1, p * 1.4);
    z.spine.rotation.x = THREE.MathUtils.lerp(z.spine.rotation.x, 0.05, k);
    z.spine.rotation.z *= 1 - k;
    z.neck.rotation.x = THREE.MathUtils.lerp(z.neck.rotation.x, -0.25, k);
    z.armL.shoulder.rotation.set(THREE.MathUtils.lerp(z.armL.shoulder.rotation.x, 0.6, k), 0, -0.5 - f.armSpread * k);
    z.armR.shoulder.rotation.set(THREE.MathUtils.lerp(z.armR.shoulder.rotation.x, -0.3, k), 0, 0.6 + f.armSpread * k);
    z.armL.elbow.rotation.x = 0.5 * k;
    z.armR.elbow.rotation.x = 0.3 * k;
    z.legL.hip.rotation.set(0.15 * k, 0, -0.12 * k);
    z.legR.hip.rotation.set(f.kneeBend * k, 0, 0.1 * k);
    z.legL.knee.rotation.x = -0.15 * k;
    z.legR.knee.rotation.x = -f.kneeBend * 1.4 * k;
    z.jaw.rotation.x = 0.35 * k;

    // Stain spreads under the torso
    if (z.stain) {
      const tx = pos.x + f.dir.x * 0.75;
      const tz = pos.z + f.dir.z * 0.75;
      z.stain.position.set(tx, this.route.getHeight(tx, tz, theme) + 0.03, tz);
      const grow = Math.min(1, Math.max(0, (f.t - f.dur * 0.6) / 2.5 + (f.t >= f.dur ? (CORPSE_LIFE - f.corpseT) / 6 : 0)));
      z.stain.scale.setScalar(0.25 + grow * 0.85);
      z.stain.visible = sink < 0.3;
    }
    return f.corpseT > -0.2;
  }

  update(dt, tank, interior, player, state, theme, weather, dayFraction, addLog) {
    // Update tracer lines
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life -= dt;
      tr.line.material.opacity = Math.max(0, tr.life / 0.14);
      if (tr.life <= 0) {
        this.scene.remove(tr.line);
        tr.line.geometry.dispose();
        tr.line.material.dispose();
        this.tracers.splice(i, 1);
      }
    }

    const setting = state.config.zombies || 'common';
    const baseCap = FREQUENCY_CAPS[setting] ?? 10;
    if (baseCap === 0) return;

    // More zombies at night and in fog/blizzard
    const sunElev = Math.sin((dayFraction - 0.25) * Math.PI * 2);
    const isNight = sunElev < 0.05;
    const isFoggy = weather.current === 'fog' || weather.current === 'blizzard';
    const targetCap = Math.round(baseCap * (isNight ? 1.45 : 1.0) * (isFoggy ? 1.2 : 1.0));

    this.spawnCooldown -= dt;
    const livingCount = this.zombies.filter((z) => z.alive).length;
    if (this.spawnCooldown <= 0 && livingCount < targetCap && !this.noSpawn) {
      this.spawnZombie(tank, theme, Math.random() < 0.65);
      this.spawnCooldown = setting === 'horde' ? 2.2 : setting === 'common' ? 4.5 : 9.0;
    }

    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (!this.groanCooldown) this.groanCooldown = 4.0;
    this.groanCooldown = Math.max(0, this.groanCooldown - dt);

    const tankPos = tank.group.position;
    const playerWorld = player.getWorldPosition(this._tmpVec1);
    const t = performance.now() * 0.001;

    // Update zombie AI at 10 Hz, smoothly interpolating movement & limb animation in between
    this._aiAccum += dt;
    const runAI = this._aiAccum >= 0.1;
    if (runAI) this._aiAccum = 0;

    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      z._theme = theme;

      if (!z.alive) {
        const far = z.mesh.position.distanceTo(tankPos) > 110;
        if (far || !this._updateBody(z, dt, theme)) this._removeZombie(i);
        continue;
      }

      if (runAI) {
        // Despawn zombies left far behind (> 95m)
        const distToTank = z.mesh.position.distanceTo(tankPos);
        if (distToTank > 95) {
          this._removeZombie(i);
          continue;
        }

        // Cull far/out-of-sight zombies when player is inside
        if (player.mode === 'inside' && !player.chaseView) {
          z.mesh.visible = distToTank < 55;
        } else {
          z.mesh.visible = true;
        }

        // Positional zombie groan when nearby
        if (distToTank < 36 && this.groanCooldown <= 0) {
          this.groanCooldown = 4.5 + Math.random() * 5.0;
          this.sound.playZombieGroan(z.mesh.position);
        }

        // Target: flee if smoke screen is active, else player when outside or the tank
        const targetPos = player.mode === 'outside' ? playerWorld : tankPos;
        const dx = targetPos.x - z.mesh.position.x;
        const dz = targetPos.z - z.mesh.position.z;
        const d = Math.hypot(dx, dz) || 1;
        const fleeingSmoke = tank.smokeTimer > 0 && distToTank < 30;
        const dirSign = fleeingSmoke ? -1.4 : 1.0;

        const staggering = (z.stagger || 0) > 0;
        const spd = staggering ? -0.3 : ZOMBIE_SPEED;
        z.vx = (dx / d) * spd * dirSign;
        z.vz = (dz / d) * spd * dirSign;
        z.targetY = this.route.getHeight(z.mesh.position.x, z.mesh.position.z, theme);
        if (!staggering) z.targetYaw = Math.atan2(-dx * dirSign, -dz * dirSign);
        z.reachTarget = !fleeingSmoke && d < 7 ? 1 : 0;
        z.clawing = false;

        // Check collision with tank hull (including front dozer/plough blade!)
        const localZ = this._tmpVec2.copy(z.mesh.position);
        tank.group.worldToLocal(localZ);
        const hitPlough = Math.abs(localZ.x) < HULL_HALF_X + 0.25 && localZ.z > -5.7 && localZ.z <= -4.75;
        const nearHull =
          hitPlough ||
          (Math.abs(localZ.x) < HULL_HALF_X + 0.35 && localZ.z > HULL_MIN_Z - 0.35 && localZ.z < HULL_MAX_Z + 0.35);

        if (nearHull && !fleeingSmoke) {
          const moving = tank.speed > 0.35;
          const atFront = hitPlough || localZ.z < -3.4;
          const sideSign = localZ.x >= 0 ? 1 : -1;
          if (moving && !atFront) {
            // Tank rolling: zombies at the sides/back get shoved off and stagger behind (can't keep up)
            this._tmpVec3.set(sideSign * 1.2, 0, 0.6).applyQuaternion(tank.group.quaternion);
            z.mesh.position.add(this._tmpVec3);
            z.stagger = 2.5;
            continue;
          }
          if (moving && atFront) {
            // Struck by the V-plough: knocked down and shoved off to the side, out of the tank's path.
            // The body is slid clear of the hull so it lands beside the treads, not under them.
            const clearX = sideSign * (HULL_HALF_X + 1.0) - localZ.x;
            const slide = new THREE.Vector3(clearX, 0, -0.6).applyQuaternion(tank.group.quaternion);
            const fallDir = new THREE.Vector3(sideSign, 0, -0.4).applyQuaternion(tank.group.quaternion);
            this._startFall(z, fallDir, slide, 0.6, theme);
            state.stats.zombiesKilled += 1;
            this.sound.playWindowHit();
            continue;
          } else {
            z.clawing = true;
            if (this.attackCooldown <= 0) {
              this.attackCooldown = 3.2;
              if (interior.shuttersClosed) {
                // Owner: with the blast shutters closed you neither feel nor hear the clawing
              } else {
                player.triggerCameraShake(0.05);
                this.sound.playWindowHit();
                const win = interior.windows.length
                  ? interior.windows[Math.floor(Math.random() * interior.windows.length)]
                  : null;
                addLog(win ? `Zombie clawing at the ${win.name}.` : 'Zombie clawing at the armoured hull.', 'warn');
              }
            }
          }
        }

        // Melee attack if player is outside
        if (player.mode === 'outside' && d < 1.85 && this.attackCooldown <= 0) {
          this.attackCooldown = 1.6;
          state.needs.health = Math.max(0, state.needs.health - 12);
          this.sound.playWindowHit();
          addLog('A zombie clawed you outside! (-12 Health)', 'alert');
        }
      }

      // Smooth per-frame interpolation + strict hull collision push-out (zombies can never enter the tank)
      if (z.stagger > 0) z.stagger -= dt;
      const moveScale = z.clawing ? 0.15 : 1;
      z.mesh.position.x += z.vx * dt * moveScale;
      z.mesh.position.z += z.vz * dt * moveScale;
      this._pushOutsideTankHull(z.mesh.position, tank, 0);
      z.mesh.position.y += (z.targetY - z.mesh.position.y) * Math.min(1, dt * 10);
      // Turn smoothly instead of snapping
      let dy = z.targetYaw - z.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      z.yaw += dy * Math.min(1, dt * 3);
      z.mesh.rotation.set(0, z.yaw, 0);

      if (z.mesh.visible) this._animateWalker(z, t, dt);
    }
  }

  // Shambling, limping gait with reaching arms, head lolls and clawing
  _animateWalker(z, t, dt) {
    z.reach += ((z.reachTarget || z.clawing ? 1 : 0) - z.reach) * Math.min(1, dt * 2.5);
    const staggering = (z.stagger || 0) > 0;
    const rate = z.clawing ? 1.2 : z.strideRate * (staggering ? 1.3 : 1);
    const ph = t * rate + z.phase;
    const s = Math.sin(ph);
    const c = Math.cos(ph);
    const walkAmt = z.clawing ? 0.15 : 1;

    // Legs: the limping leg swings less and barely lifts (drags)
    const L = z.limpSide < 0 ? 1 - z.limp * 0.6 : 1;
    const R = z.limpSide > 0 ? 1 - z.limp * 0.6 : 1;
    z.legL.hip.rotation.set(s * 0.42 * L * walkAmt, 0, 0);
    z.legR.hip.rotation.set(-s * 0.42 * R * walkAmt, 0, 0);
    z.legL.knee.rotation.x = -Math.max(0, c) * 0.75 * L * walkAmt - 0.08;
    z.legR.knee.rotation.x = -Math.max(0, -c) * 0.75 * R * walkAmt - 0.08;

    // Hips: bob, roll and dip onto the bad leg
    z.hips.position.y = 0.9 - Math.abs(c) * 0.035 * walkAmt - z.limp * 0.02;
    z.hips.rotation.z = s * 0.06 * walkAmt + z.limpSide * z.limp * 0.07;
    z.hips.rotation.y = s * 0.08 * walkAmt;

    // Spine: hunched, swaying; lunges forward when reaching
    z.spine.rotation.x = z.hunch + z.reach * 0.12 + (staggering ? -0.25 : 0);
    z.spine.rotation.z = -s * 0.07 * walkAmt - z.limpSide * z.limp * 0.05;
    z.spine.rotation.y = -s * 0.1 * walkAmt;

    // Head lolls, jaw works
    z.neck.rotation.x = -z.hunch * 0.6 + Math.sin(t * 1.3 + z.phase) * 0.08;
    z.neck.rotation.z = Math.sin(t * 0.9 + z.phase * 2) * 0.22;
    z.jaw.rotation.x = 0.12 + Math.max(0, Math.sin(t * 3.1 + z.phase)) * 0.22;

    // Arms: dangle and swing; rise to reach toward prey; claw at the hull when stopped beside it
    const armFor = (side, arm) => {
      const dead = z.deadArm === side;
      const swing = (side < 0 ? -s : s) * 0.25 * walkAmt;
      let rx = 0.1 + swing;
      let elbow = 0.25;
      if (!dead) {
        const reachX = 1.25 + Math.sin(t * 2.2 + z.phase + side) * 0.12;
        rx = THREE.MathUtils.lerp(rx, reachX, z.reach);
        elbow = THREE.MathUtils.lerp(elbow, 0.35, z.reach);
        if (z.clawing) {
          const claw = Math.sin(t * 7 + z.phase + (side > 0 ? 1.6 : 0));
          rx = 1.9 + claw * 0.35;
          elbow = 0.6 + Math.max(0, claw) * 0.5;
        }
      } else {
        rx = 0.05 + swing * 0.4;
        elbow = 0.05;
      }
      if (staggering && !dead) {
        rx = 0.6 + Math.sin(t * 9 + side) * 0.5;
      }
      arm.shoulder.rotation.set(rx, 0, side * (0.12 + (dead ? 0.02 : 0.06)));
      arm.elbow.rotation.x = elbow;
    };
    armFor(-1, z.armL);
    armFor(1, z.armR);
  }
}
