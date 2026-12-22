import * as THREE from 'three';
import { SEA_LEVEL } from './ocean.js?v=20261222142838';
import { makePuffSprite } from '../tank/tank.js?v=20261222142838';

// Rare animated marine wildlife for the sea-based Ironhearth catamaran.
// Species: shark, whale, dolphins, manta, turtle.
// Spawns rarely (every ~45–110s) so spotting a dorsal fin or breaching whale feels special.

const CALM_SAFE_WEATHERS = new Set(['summer', 'clear', 'sunrise', 'sunset']);
const HOSTILE_OR_MONSTER_KINDS = new Set(['shark', 'megalodon', 'giant_squid', 'sea_serpent']);

export class SeaLifeSystem {
  constructor(scene, ocean, addLog = null) {
    this.scene = scene;
    this.ocean = ocean;
    this.addLog = addLog;
    this.animals = [];
    this.spawnTimer = 38 + Math.random() * 42; // First sighting after ~38–80s
    this.monsterTimer = 1800 + Math.random() * 1800; // Rare sea monster ~1 per 2–4 in-game days
    this._sharkWarnCd = 0;
    this._swimWildlifeCd = 8;
    this._sampleOut = { y: SEA_LEVEL };

    this._mats = {
      sharkTop: new THREE.MeshStandardMaterial({ color: 0x3f4e5e, roughness: 0.35, metalness: 0.1 }),
      sharkBelly: new THREE.MeshStandardMaterial({ color: 0xdbe4ec, roughness: 0.45 }),
      whaleTop: new THREE.MeshStandardMaterial({ color: 0x1e2c3a, roughness: 0.38, metalness: 0.08 }),
      whaleBelly: new THREE.MeshStandardMaterial({ color: 0x7b8ea0, roughness: 0.5 }),
      dolphinTop: new THREE.MeshStandardMaterial({ color: 0x5c7288, roughness: 0.28, metalness: 0.12 }),
      dolphinBelly: new THREE.MeshStandardMaterial({ color: 0xe2eaf2, roughness: 0.35 }),
      mantaTop: new THREE.MeshStandardMaterial({ color: 0x1a2638, roughness: 0.35, metalness: 0.12, side: THREE.DoubleSide }),
      turtleShell: new THREE.MeshStandardMaterial({ color: 0x4b5c3b, roughness: 0.55 }),
      turtleSkin: new THREE.MeshStandardMaterial({ color: 0x6f7f54, roughness: 0.65 }),
      megaTop: new THREE.MeshStandardMaterial({ color: 0x2a3542, roughness: 0.42, metalness: 0.12 }),
      megaBelly: new THREE.MeshStandardMaterial({ color: 0xc2ccd6, roughness: 0.50 }),
      squidBody: new THREE.MeshStandardMaterial({ color: 0x8f2d24, roughness: 0.38, metalness: 0.06 }),
      squidAccent: new THREE.MeshStandardMaterial({ color: 0xd67c56, roughness: 0.45 }),
      serpentBody: new THREE.MeshStandardMaterial({ color: 0x1d4d4f, roughness: 0.34, metalness: 0.18 }),
      serpentCrest: new THREE.MeshStandardMaterial({ color: 0x38a3a5, roughness: 0.40 }),
    };
  }

  _buildShark() {
    const g = new THREE.Group();
    // Sleek torpedo body along -Z (head at -Z, tail at +Z)
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 2.2, 8, 12), this._mats.sharkTop);
    body.rotation.x = Math.PI / 2;
    body.scale.set(0.85, 1.0, 0.95);
    g.add(body);

    // Pointed snout
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.30, 0.95, 10), this._mats.sharkTop);
    snout.rotation.x = -Math.PI / 2;
    snout.position.set(0, 0.02, -1.52);
    g.add(snout);

    // Pale belly
    const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.9, 6, 10), this._mats.sharkBelly);
    belly.rotation.x = Math.PI / 2;
    belly.position.set(0, -0.14, -0.05);
    g.add(belly);

    // Iconic tall triangular dorsal fin (slices above the water surface!)
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(0.25, 0.88);
    finShape.lineTo(0.75, 0);
    finShape.closePath();
    const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.06, bevelEnabled: false });
    finGeo.center();
    const dorsal = new THREE.Mesh(finGeo, this._mats.sharkTop);
    dorsal.rotation.y = Math.PI / 2;
    dorsal.position.set(0, 0.62, -0.12);
    g.add(dorsal);

    // Pectoral fins
    for (const side of [-1, 1]) {
      const pec = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.05, 0.36), this._mats.sharkTop);
      pec.position.set(side * 0.56, -0.14, -0.45);
      pec.rotation.y = side * 0.42;
      pec.rotation.z = -side * 0.22;
      g.add(pec);
    }

    // Articulated sweeping tail fin
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0, 1.25);
    const tailStock = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.15, 8), this._mats.sharkTop);
    tailStock.rotation.x = Math.PI / 2;
    tailStock.position.z = 0.48;
    tailPivot.add(tailStock);
    const tailUpper = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.92, 0.34), this._mats.sharkTop);
    tailUpper.position.set(0, 0.32, 1.05);
    tailUpper.rotation.x = -0.35;
    tailPivot.add(tailUpper);
    const tailLower = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, 0.24), this._mats.sharkTop);
    tailLower.position.set(0, -0.22, 0.98);
    tailLower.rotation.x = 0.42;
    tailPivot.add(tailLower);
    g.add(tailPivot);

    g.userData.tailPivot = tailPivot;
    return g;
  }

  _buildWhale() {
    const g = new THREE.Group();
    // Broad arched humpback whale body (~12m)
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(1.45, 6.2, 10, 14), this._mats.whaleTop);
    body.rotation.x = Math.PI / 2;
    body.scale.set(1.05, 1.0, 0.85);
    g.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(1.42, 12, 10), this._mats.whaleTop);
    head.scale.set(1.02, 0.78, 1.45);
    head.position.set(0, -0.05, -3.4);
    g.add(head);

    // Small dorsal ridge
    const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.65, 6), this._mats.whaleTop);
    dorsal.position.set(0, 1.25, 1.35);
    dorsal.rotation.x = 0.35;
    g.add(dorsal);

    // Long pectoral flippers
    for (const side of [-1, 1]) {
      const flip = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 0.85), this._mats.whaleTop);
      flip.position.set(side * 2.1, -0.45, -1.2);
      flip.rotation.y = side * 0.35;
      flip.rotation.z = -side * 0.25;
      g.add(flip);
    }

    // Horizontal tail fluke
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0, 3.8);
    const peduncle = new THREE.Mesh(new THREE.ConeGeometry(0.92, 3.2, 10), this._mats.whaleTop);
    peduncle.rotation.x = Math.PI / 2;
    peduncle.position.z = 1.4;
    tailPivot.add(peduncle);
    const fluke = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 1.1), this._mats.whaleTop);
    fluke.position.set(0, 0, 2.95);
    tailPivot.add(fluke);
    g.add(tailPivot);

    // Misty blow spout sprites
    const spout = [];
    for (let i = 0; i < 4; i++) {
      const sp = makePuffSprite(0xeef7ff, 1.1 + i * 0.35, 0);
      sp.position.set(0, 1.35, -2.5);
      sp.visible = false;
      g.add(sp);
      spout.push(sp);
    }

    g.userData.tailPivot = tailPivot;
    g.userData.spout = spout;
    return g;
  }

  _buildDolphin() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 1.35, 8, 12), this._mats.dolphinTop);
    body.rotation.x = Math.PI / 2;
    g.add(body);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.48, 8), this._mats.dolphinTop);
    beak.rotation.x = -Math.PI / 2;
    beak.position.set(0, -0.04, -0.96);
    g.add(beak);
    const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 1.15, 6, 10), this._mats.dolphinBelly);
    belly.rotation.x = Math.PI / 2;
    belly.position.set(0, -0.09, -0.05);
    g.add(belly);
    const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 6), this._mats.dolphinTop);
    dorsal.position.set(0, 0.32, 0.05);
    dorsal.rotation.x = 0.45;
    g.add(dorsal);
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0, 0.85);
    const fluke = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.05, 0.24), this._mats.dolphinTop);
    fluke.position.z = 0.22;
    tailPivot.add(fluke);
    g.add(tailPivot);
    g.userData.tailPivot = tailPivot;
    return g;
  }

  _buildManta() {
    const g = new THREE.Group();
    const wings = [];
    for (const side of [-1, 1]) {
      const wingPivot = new THREE.Group();
      const s = new THREE.Shape();
      s.moveTo(0, -0.85);
      s.lineTo(side * 1.95, 0.08);
      s.lineTo(0, 0.85);
      s.closePath();
      const geo = new THREE.ShapeGeometry(s);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, this._mats.mantaTop);
      wingPivot.add(mesh);
      g.add(wingPivot);
      wings.push({ pivot: wingPivot, side });
    }
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.03, 1.9, 6), this._mats.mantaTop);
    tail.rotation.x = Math.PI / 2;
    tail.position.set(0, 0, 1.65);
    g.add(tail);
    g.userData.wings = wings;
    return g;
  }

  _buildTurtle() {
    const g = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.52, 12, 10), this._mats.turtleShell);
    shell.scale.set(0.92, 0.42, 1.15);
    g.add(shell);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), this._mats.turtleSkin);
    head.position.set(0, 0.02, -0.68);
    g.add(head);
    const flippers = [];
    for (const side of [-1, 1]) {
      const fp = new THREE.Group();
      fp.position.set(side * 0.42, -0.05, -0.25);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.05, 0.18), this._mats.turtleSkin);
      blade.position.x = side * 0.24;
      fp.add(blade);
      g.add(fp);
      flippers.push({ pivot: fp, side });
    }
    g.userData.flippers = flippers;
    return g;
  }

  // r27 (owner #11): Rare peaceful ocean leviathans (never attack the boat!)
  _buildMegalodon() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(1.45, 8.5, 10, 14), this._mats.megaTop);
    body.rotation.x = Math.PI / 2;
    body.scale.set(0.92, 1.0, 0.95);
    g.add(body);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(1.30, 3.6, 12), this._mats.megaTop);
    snout.rotation.x = -Math.PI / 2;
    snout.position.set(0, 0.08, -5.8);
    g.add(snout);
    const belly = new THREE.Mesh(new THREE.CapsuleGeometry(1.15, 7.2, 8, 12), this._mats.megaBelly);
    belly.rotation.x = Math.PI / 2;
    belly.position.set(0, -0.55, -0.2);
    g.add(belly);
    // Towering prehistoric dorsal fin (~2.6m tall!)
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(0.85, 2.65);
    finShape.lineTo(2.40, 0);
    finShape.closePath();
    const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.18, bevelEnabled: false });
    finGeo.center();
    const dorsal = new THREE.Mesh(finGeo, this._mats.megaTop);
    dorsal.rotation.y = Math.PI / 2;
    dorsal.position.set(0, 2.25, -0.4);
    g.add(dorsal);
    for (const side of [-1, 1]) {
      const pec = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 1.35), this._mats.megaTop);
      pec.position.set(side * 2.2, -0.45, -1.6);
      pec.rotation.y = side * 0.42;
      pec.rotation.z = -side * 0.22;
      g.add(pec);
    }
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0, 4.8);
    const tailStock = new THREE.Mesh(new THREE.ConeGeometry(0.95, 4.2, 10), this._mats.megaTop);
    tailStock.rotation.x = Math.PI / 2;
    tailStock.position.z = 1.8;
    tailPivot.add(tailStock);
    const tailUpper = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.4, 1.25), this._mats.megaTop);
    tailUpper.position.set(0, 1.15, 3.8);
    tailUpper.rotation.x = -0.32;
    tailPivot.add(tailUpper);
    const tailLower = new THREE.Mesh(new THREE.BoxGeometry(0.20, 2.1, 0.90), this._mats.megaTop);
    tailLower.position.set(0, -0.78, 3.55);
    tailLower.rotation.x = 0.40;
    tailPivot.add(tailLower);
    g.add(tailPivot);
    g.userData.tailPivot = tailPivot;
    return g;
  }

  _buildGiantSquid() {
    const g = new THREE.Group();
    // Massive torpedo mantle (~6m) + lateral fins + huge eye + 8 trailing tentacles
    const mantle = new THREE.Mesh(new THREE.ConeGeometry(1.15, 6.4, 14), this._mats.squidBody);
    mantle.rotation.x = -Math.PI / 2;
    mantle.position.set(0, 0.35, -2.6);
    g.add(mantle);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 1.9), this._mats.squidAccent);
    fin.position.set(0, 0.42, -4.6);
    fin.rotation.y = Math.PI / 4;
    g.add(fin);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.98, 12, 10), this._mats.squidBody);
    head.position.set(0, 0.25, 0.55);
    g.add(head);
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xca8a04, emissiveIntensity: 0.4, roughness: 0.15 });
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), eyeMat);
      eye.position.set(side * 0.84, 0.35, 0.55);
      g.add(eye);
    }
    const tentacles = [];
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const tp = new THREE.Group();
      tp.position.set(Math.cos(ang) * 0.55, 0.20 + Math.sin(ang) * 0.32, 1.25);
      const len = i % 2 === 0 ? 7.8 : 5.4;
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.18, len, 8), i % 2 === 0 ? this._mats.squidAccent : this._mats.squidBody);
      arm.rotation.x = Math.PI / 2;
      arm.position.z = len * 0.5;
      tp.add(arm);
      g.add(tp);
      tentacles.push({ pivot: tp, phase: i * 0.8 });
    }
    g.userData.tentacles = tentacles;
    return g;
  }

  _buildSeaSerpent() {
    const g = new THREE.Group();
    const segments = [];
    const numSegs = 9;
    for (let i = 0; i < numSegs; i++) {
      const r = i === 0 ? 0.85 : Math.max(0.28, 0.92 - i * 0.075);
      const seg = new THREE.Group();
      seg.position.set(0, 0, -6.5 + i * 2.1);
      const sphere = new THREE.Mesh(new THREE.CapsuleGeometry(r, 1.6, 8, 12), this._mats.serpentBody);
      sphere.rotation.x = Math.PI / 2;
      seg.add(sphere);
      const fin = new THREE.Mesh(new THREE.ConeGeometry(r * 0.35, r * 1.35, 5), this._mats.serpentCrest);
      fin.position.set(0, r * 1.15, 0);
      seg.add(fin);
      g.add(seg);
      segments.push(seg);
    }
    g.userData.segments = segments;
    return g;
  }

  spawnMonster(type, tankPos, tankFwd) {
    const monsters = ['megalodon', 'giant_squid', 'sea_serpent'];
    const kind = monsters.includes(type) ? type : monsters[Math.floor(Math.random() * monsters.length)];
    const fwd = tankFwd ? tankFwd.clone().setY(0).normalize() : new THREE.Vector3(0, 0, -1);
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const side = Math.random() < 0.5 ? -1 : 1;
    let mesh, dist, ahead, speed, life, depthOffset, msg;

    if (kind === 'megalodon') {
      mesh = this._buildMegalodon();
      dist = 30 + Math.random() * 18;
      ahead = 22 + Math.random() * 16;
      speed = 2.4;
      life = 48;
      depthOffset = -0.85;
      msg = `RARE SIGHTING: A colossal Megalodon glides past in the deep swell to ${side < 0 ? 'port' : 'starboard'} — peaceful, ancient, enormous!`;
    } else if (kind === 'giant_squid') {
      mesh = this._buildGiantSquid();
      dist = 26 + Math.random() * 16;
      ahead = 18 + Math.random() * 14;
      speed = 1.8;
      life = 46;
      depthOffset = -0.45;
      msg = `RARE SIGHTING: A Giant Squid rises near the surface to ${side < 0 ? 'port' : 'starboard'}, crimson tentacles trailing through the waves!`;
    } else {
      mesh = this._buildSeaSerpent();
      dist = 34 + Math.random() * 20;
      ahead = 24 + Math.random() * 16;
      speed = 2.7;
      life = 52;
      depthOffset = -0.35;
      msg = `RARE SIGHTING: A mythic Sea Serpent arches gracefully across the waves to ${side < 0 ? 'port' : 'starboard'}!`;
    }

    const pos = tankPos.clone().addScaledVector(right, side * dist).addScaledVector(fwd, ahead);
    pos.y = SEA_LEVEL + depthOffset;
    mesh.position.copy(pos);
    this.scene.add(mesh);

    const swimDir = fwd.clone().multiplyScalar(0.65).addScaledVector(right, -side * 0.28).normalize();
    this.animals.push({
      kind,
      isMonster: true,
      mesh,
      pos,
      vel: swimDir.multiplyScalar(speed),
      age: 0,
      life,
      phase: Math.random() * 6.28,
      depthOffset,
      orbitSide: side,
    });
    if (this.addLog) this.addLog(msg, 'info');
    return kind;
  }

  spawnAnimal(type, tankPos, tankFwd, weatherType = null) {
    const isCalmSafe = CALM_SAFE_WEATHERS.has(weatherType);
    const types = isCalmSafe
      ? ['dolphins', 'dolphins', 'whale', 'manta', 'turtle', 'turtle']
      : ['shark', 'shark', 'dolphins', 'whale', 'manta', 'turtle'];
    if (isCalmSafe && type === 'shark') return null;
    const kind = type || types[Math.floor(Math.random() * types.length)];
    const fwd = tankFwd ? tankFwd.clone().setY(0).normalize() : new THREE.Vector3(0, 0, -1);
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const side = Math.random() < 0.5 ? -1 : 1;

    if (kind === 'dolphins') {
      const count = 2 + (Math.random() < 0.5 ? 1 : 0);
      const baseDist = 19 + Math.random() * 14;
      const baseAhead = 10 + Math.random() * 12;
      for (let i = 0; i < count; i++) {
        const mesh = this._buildDolphin();
        const pos = tankPos.clone()
          .addScaledVector(right, side * (baseDist + i * 2.4))
          .addScaledVector(fwd, baseAhead - i * 2.8);
        pos.y = SEA_LEVEL;
        mesh.position.copy(pos);
        this.scene.add(mesh);
        this.animals.push({
          kind: 'dolphin',
          mesh,
          pos,
          vel: fwd.clone().multiplyScalar(5.8 + Math.random() * 0.8),
          age: 0,
          life: 24 + Math.random() * 8,
          phase: i * 1.4,
          depthOffset: -0.15,
        });
      }
      if (this.addLog) this.addLog(`A pod of dolphins surfaces off the ${side < 0 ? 'port' : 'starboard'} bow!`, 'info');
      return 'dolphins';
    }

    let mesh;
    let dist = 21 + Math.random() * 18;
    let ahead = 14 + Math.random() * 16;
    let speed = 2.6;
    let life = 34 + Math.random() * 12;
    let depthOffset = -0.25;
    let msg = '';

    if (kind === 'shark') {
      mesh = this._buildShark();
      dist = 19 + Math.random() * 16;
      ahead = 12 + Math.random() * 14;
      speed = 2.8;
      depthOffset = -0.34; // dorsal fin cuts cleanly above water!
      msg = `A shark's dorsal fin cuts through the swell off the ${side < 0 ? 'port' : 'starboard'} side.`;
    } else if (kind === 'whale') {
      mesh = this._buildWhale();
      dist = 32 + Math.random() * 24;
      ahead = 28 + Math.random() * 20;
      speed = 1.9;
      life = 42;
      depthOffset = -0.75;
      msg = `A humpback whale surfaces in the distance to ${side < 0 ? 'port' : 'starboard'}, sending up a plume of mist.`;
    } else if (kind === 'manta') {
      mesh = this._buildManta();
      dist = 17 + Math.random() * 12;
      ahead = 10 + Math.random() * 10;
      speed = 2.1;
      depthOffset = -0.28;
      msg = `A giant manta ray glides gracefully past the ${side < 0 ? 'port' : 'starboard'} hull.`;
    } else {
      mesh = this._buildTurtle();
      dist = 16 + Math.random() * 10;
      ahead = 10 + Math.random() * 10;
      speed = 1.3;
      depthOffset = -0.06;
      msg = `A sea turtle paddles calmly near the surface to ${side < 0 ? 'port' : 'starboard'}.`;
    }

    const pos = tankPos.clone()
      .addScaledVector(right, side * dist)
      .addScaledVector(fwd, ahead);
    pos.y = SEA_LEVEL + depthOffset;
    mesh.position.copy(pos);
    this.scene.add(mesh);

    // Swim gently across or alongside the vessel
    const swimDir = fwd.clone().multiplyScalar(0.55).addScaledVector(right, -side * 0.45).normalize();
    this.animals.push({
      kind,
      mesh,
      pos,
      vel: swimDir.multiplyScalar(speed),
      age: 0,
      life,
      phase: Math.random() * 6.28,
      depthOffset,
      orbitSide: side,
    });
    if (this.addLog && msg) this.addLog(msg, 'info');
    return kind;
  }

  reset() {
    for (const a of this.animals) this.scene.remove(a.mesh);
    this.animals = [];
    this.spawnTimer = 38 + Math.random() * 42;
    this.monsterTimer = 1800 + Math.random() * 1800;
  }

  update(dt, tankPos, tankFwd, player = null, state = null, weather = null) {
    const isSwimming = player && player.mode === 'swimming';
    const weatherType = typeof weather === 'string' ? weather : (weather && weather.current) || null;
    const isCalmSafe = CALM_SAFE_WEATHERS.has(weatherType);
    if (this._sharkWarnCd > 0) this._sharkWarnCd = Math.max(0, this._sharkWarnCd - dt);

    // r27d: In Summer or Clear, gently despawn any present sharks or sea monsters (smooth dive-out)
    if (isCalmSafe) {
      for (const a of this.animals) {
        if (a.isMonster || HOSTILE_OR_MONSTER_KINDS.has(a.kind)) {
          a.life = Math.min(a.life, a.age + 4.5);
        }
      }
    }

    // Rare periodic spawning
    if (this.animals.length < (isSwimming ? 4 : 2)) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = 50 + Math.random() * 65; // Rare: 50–115 seconds between sightings
        this.spawnAnimal(null, tankPos, tankFwd, weatherType);
      }
    }
    // While swimming, occasionally invite friendly dolphins/turtles nearby (no sharks in Summer/Clear)
    if (isSwimming && this.animals.length < 3) {
      this._swimWildlifeCd -= dt;
      if (this._swimWildlifeCd <= 0) {
        this._swimWildlifeCd = 24 + Math.random() * 20;
        const pick = isCalmSafe
          ? (Math.random() < 0.60 ? 'dolphins' : 'turtle')
          : (Math.random() < 0.55 ? 'dolphins' : Math.random() < 0.78 ? 'turtle' : 'shark');
        this.spawnAnimal(pick, tankPos, tankFwd, weatherType);
      }
    }
    // Rare peaceful sea monsters (~1 per 2–4 in-game days) — disabled in Summer / Clear!
    if (!isCalmSafe) {
      this.monsterTimer -= dt;
      if (this.monsterTimer <= 0) {
        this.monsterTimer = 1800 + Math.random() * 2000;
        this.spawnMonster(null, tankPos, tankFwd);
      }
    }

    const t = performance.now() * 0.001;
    for (let i = this.animals.length - 1; i >= 0; i--) {
      const a = this.animals[i];
      a.age += dt;
      if (a.age >= a.life) {
        this.scene.remove(a.mesh);
        this.animals.splice(i, 1);
        continue;
      }

      // Gently emerge at start and dive cleanly at end
      const fadeIn = Math.min(1, a.age / 3.5);
      const fadeOut = Math.min(1, (a.life - a.age) / 4.5);
      const diveDepth = (1 - Math.min(fadeIn, fadeOut)) * -3.2;

      a.pos.addScaledVector(a.vel, dt);
      const waveY = this.ocean ? this.ocean.sample(a.pos.x, a.pos.z, this._sampleOut).y : SEA_LEVEL;

      let yExtra = 0;
      let pitch = 0;
      if (a.kind === 'shark') {
        if (a.mesh.userData.tailPivot) {
          a.mesh.userData.tailPivot.rotation.y = Math.sin(t * 4.2 + a.phase) * 0.36;
        }
        // r27 (owner #12): If player is swimming, sharks circle closer and pose real danger!
        if (isSwimming && player.worldPos) {
          const toP = new THREE.Vector3(player.worldPos.x - a.pos.x, 0, player.worldPos.z - a.pos.z);
          const dP = toP.length();
          if (dP < 26 && dP > 0.5) {
            toP.divideScalar(dP);
            a.vel.lerp(toP.multiplyScalar(3.4), Math.min(1, dt * 0.9));
            if (dP < 18 && this._sharkWarnCd <= 0) {
              this._sharkWarnCd = 6.0;
              if (this.addLog) this.addLog('DANGER: A shark is circling near you! Swim back to the stern ladder!', 'alert');
            }
            if (dP < 4.5 && state && state.needs) {
              state.needs.health = Math.max(0, state.needs.health - 18 * dt);
              if (player.triggerCameraShake) player.triggerCameraShake(0.16);
              if (state.needs.health <= 0) {
                state.alive = false;
                state.deathReason = 'Attacked by a shark while swimming.';
              }
            }
          }
        } else {
          // Subtle patrol curve
          const turn = Math.sin(a.age * 0.22 + a.phase) * 0.25 * dt;
          a.vel.applyAxisAngle(THREE.Object3D.DEFAULT_UP, turn);
        }
      } else if (a.kind === 'megalodon') {
        if (a.mesh.userData.tailPivot) {
          a.mesh.userData.tailPivot.rotation.y = Math.sin(t * 2.1 + a.phase) * 0.28;
        }
      } else if (a.kind === 'giant_squid') {
        const tents = a.mesh.userData.tentacles;
        if (tents) {
          for (const tt of tents) {
            tt.pivot.rotation.y = Math.sin(t * 2.4 + tt.phase) * 0.22;
            tt.pivot.rotation.x = Math.cos(t * 1.9 + tt.phase) * 0.14;
          }
        }
        yExtra = Math.sin(t * 0.9 + a.phase) * 0.45;
      } else if (a.kind === 'sea_serpent') {
        const segs = a.mesh.userData.segments;
        if (segs) {
          for (let k = 0; k < segs.length; k++) {
            segs[k].position.y = Math.sin(t * 2.2 - k * 0.85 + a.phase) * 1.15;
            segs[k].position.x = Math.cos(t * 1.4 - k * 0.55 + a.phase) * 0.35;
          }
        }
      } else if (a.kind === 'dolphin') {
        // Friendly dolphins come playfully close when player is swimming!
        if (isSwimming && player.worldPos) {
          const toP = new THREE.Vector3(player.worldPos.x - a.pos.x, 0, player.worldPos.z - a.pos.z);
          const dP = toP.length();
          if (dP > 6.5 && dP < 36) {
            toP.divideScalar(dP);
            a.vel.lerp(toP.multiplyScalar(4.4), Math.min(1, dt * 0.8));
          } else if (dP <= 6.5) {
            // Orbit playfully around the swimmer
            const tang = new THREE.Vector3(-toP.z, 0, toP.x).normalize();
            a.vel.lerp(tang.multiplyScalar(4.2), Math.min(1, dt * 1.4));
          }
        }
        // Playful arching leaps out of the waves!
        const hop = Math.sin(t * 2.6 + a.phase);
        yExtra = Math.max(-0.55, hop * 1.15);
        pitch = Math.cos(t * 2.6 + a.phase) * 0.42;
        if (a.mesh.userData.tailPivot) {
          a.mesh.userData.tailPivot.rotation.x = Math.sin(t * 7.5 + a.phase) * 0.35;
        }
      } else if (a.kind === 'whale') {
        const breathCycle = Math.sin(a.age * 0.32 + a.phase);
        yExtra = breathCycle * 0.95;
        pitch = Math.cos(a.age * 0.32 + a.phase) * 0.16;
        if (a.mesh.userData.tailPivot) {
          a.mesh.userData.tailPivot.rotation.x = Math.sin(t * 1.4 + a.phase) * 0.22;
        }
        // Misty blow spout when cresting the surface
        const spout = a.mesh.userData.spout;
        if (spout) {
          const blowing = breathCycle > 0.55 && diveDepth > -0.5;
          for (let s = 0; s < spout.length; s++) {
            const sp = spout[s];
            sp.visible = blowing;
            if (blowing) {
              const p = ((t * 1.3 + s * 0.25) % 1);
              sp.position.set((Math.sin(t + s) * 0.25), 1.35 + p * 3.8, -2.5);
              sp.material.opacity = Math.sin(p * Math.PI) * 0.48;
            }
          }
        }
      } else if (a.kind === 'manta') {
        const wings = a.mesh.userData.wings;
        if (wings) {
          const flap = Math.sin(t * 2.1 + a.phase) * 0.32;
          for (const w of wings) w.pivot.rotation.z = w.side * flap;
        }
      } else if (a.kind === 'turtle') {
        // Friendly sea turtles swim calmly near a swimming player
        if (isSwimming && player.worldPos) {
          const toP = new THREE.Vector3(player.worldPos.x - a.pos.x, 0, player.worldPos.z - a.pos.z);
          const dP = toP.length();
          if (dP > 4.2 && dP < 28) {
            toP.divideScalar(dP);
            a.vel.lerp(toP.multiplyScalar(1.6), Math.min(1, dt * 0.7));
          }
        }
        const flippers = a.mesh.userData.flippers;
        if (flippers) {
          const stroke = Math.sin(t * 2.8 + a.phase) * 0.45;
          for (const f of flippers) f.pivot.rotation.y = f.side * stroke;
        }
      }

      a.mesh.position.set(a.pos.x, waveY + a.depthOffset + yExtra + diveDepth, a.pos.z);
      const yaw = Math.atan2(-a.vel.x, -a.vel.z);
      a.mesh.rotation.set(pitch + diveDepth * 0.12, yaw, 0);
    }
  }
}
