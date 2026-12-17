import { BODY_SCALE_X } from './dims.js?v=20261217133650';
import * as THREE from 'three';
import { mergeStaticMeshes } from '../graphics/mergeStatic.js?v=20261217133650';
import { makePuffSprite } from './tank.js?v=20261217133650';

const CROP_NAMES = ['Fresh Herbs & Greens', 'Cherry Tomatoes & Basil'];
export const LOWER_FLOOR_Y = 0.65; // Level 0: Below Deck (Master Bedroom, Storage & Provisions, En-Suite Wet Room)
export const UPPER_FLOOR_Y = 2.55; // Level 1: Main Deck (Carpeted Saloon Lounge, Galley & Covered Aft Cockpit)
export const ROOF_Y = 4.65;        // Level 2: Roofless Open-Air Bridge & Flybridge Deck
export const HALL_HALF_X = 0.50;   // Narrowed below-deck hallway (0.94m clear between 0.06m walls at +-0.50)

// Single source of truth for walkable staircases & floor/ceiling openings (r27c: +20% wider marine companionways!)
export const STAIRCASES = [
  {
    id: 'hullToMain',
    fromFloor: 0,
    toFloor: 1,
    axis: 'x',
    minZ: -1.62,
    maxZ: -1.07,
    xBottom: 0.52,
    xTop: -0.18,
    yBottom: LOWER_FLOOR_Y,
    yTop: UPPER_FLOOR_Y,
  },
  {
    id: 'mainToBridge',
    fromFloor: 1,
    toFloor: 2,
    axis: 'z',
    minX: -1.58,
    maxX: -1.05,
    zBottom: 0.80,
    zTop: 1.66,
    yBottom: UPPER_FLOOR_Y,
    yTop: ROOF_Y,
  },
];

// Rich procedural patterned canvas textures for cosy homey interiors
function makeHerringboneCarpetTex(baseHex, accentHex, repeatX = 5, repeatY = 5) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 2;
  for (let y = 0; y < 128; y += 16) {
    for (let x = 0; x < 128; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, y + 8);
      ctx.lineTo(x + 16, y);
      ctx.lineTo(x + 32, y + 8);
      ctx.stroke();
    }
  }
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let i = 0; i < 180; i++) {
    ctx.fillRect((i * 37) % 128, (i * 53) % 128, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStripedWallTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f5efe6';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#ece3d5';
  for (let x = 0; x < 128; x += 16) ctx.fillRect(x, 0, 6, 128);
  ctx.fillStyle = 'rgba(138, 93, 54, 0.14)';
  ctx.fillRect(0, 118, 128, 10);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeQuiltTex(baseHex, stitchHex) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = stitchHex;
  ctx.lineWidth = 2;
  for (let i = -128; i < 256; i += 22) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 128, 128); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(i, 128); ctx.lineTo(i + 128, 0); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePaintingTex(skyTop, skyBot, seaCol, sunCol) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 96;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 60);
  g.addColorStop(0, skyTop); g.addColorStop(1, skyBot);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 60);
  ctx.fillStyle = sunCol; ctx.beginPath(); ctx.arc(82, 42, 12, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = seaCol; ctx.fillRect(0, 56, 128, 40);
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  for (let i = 0; i < 6; i++) ctx.fillRect(14 + i * 18, 64 + (i % 3) * 8, 18, 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCrateLabelTex(title, bgHex = '#d6c29f', fgHex = '#2c1f14', sub = 'PROVISIONS') {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 128, 64);
  ctx.strokeStyle = fgHex;
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 120, 56);
  ctx.fillStyle = fgHex;
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 64, 34);
  ctx.font = 'bold 10px monospace';
  ctx.fillText(sub, 64, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class TankInterior {
  constructor(tankGroup, textures) {
    this.group = new THREE.Group();
    tankGroup.add(this.group);
    this.lowerDeckGroup = new THREE.Group();
    this.lowerDeckGroup.userData.noMerge = true;
    this.group.add(this.lowerDeckGroup);
    this.shellGroup = new THREE.Group();
    tankGroup.add(this.shellGroup);
    this.textures = textures;

    this.colliders = [];
    this.interactables = [];
    this.furnitureBoxes = [];

    this.leverPivot = null;
    this.leverKnobMat = null;
    this.wheelMesh = null;
    this.doors = {};
    this.curtains = {};
    this.windows = [];
    this.shuttersClosed = false;
    this.shutterProgress = 0;
    this.planters = [];
    this.waterCylinder = null;
    this.showerSteam = [];
    this.showerSteamTimer = 0;
    this.bbqLit = false;
    this.bbqGlowMesh = null;
    this.bbqSmoke = [];
    this.parasolCanopy = null;
    this._parasolOpen = 1;
    this.practicalLights = [];
    this._softGlowMats = [];
    this.cabRadioOn = false;
    this.cabRadioDialMat = null;
    this.tvOn = false;
    this.tvMat = null;
    this.tvLedMat = null;
    this.tvSceneIndex = 0;
    this.tvTrackTitle = '';
    this._tvAnimAccum = 0;
    this.deckRadioOn = false;
    this.deckRadioDialMat = null;
    this.portholeShutters = [];
    this.restBlanketMesh = null;
    this.isInside = true;
    this.quality = 'medium';

    const overlayMat = (opts) => new THREE.MeshStandardMaterial({
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      ...opts,
    });

    const warmCarpetTex = makeHerringboneCarpetTex('#d6c6ae', '#c2ae92', 6, 5);
    const navyCarpetTex = makeHerringboneCarpetTex('#29455e', '#385c7a', 4, 4);
    const stripedWallTex = makeStripedWallTex();
    const sageQuiltTex = makeQuiltTex('#678c75', '#537560');
    const cushionPatternTex = makeQuiltTex('#c96b4b', '#e2987d');

    this._mats = {
      // Patterned warm carpet for all indoor & downstairs living spaces!
      indoorCarpet: new THREE.MeshStandardMaterial({
        map: warmCarpetTex,
        normalMap: this.textures.carpetNormal,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughness: 0.94,
        metalness: 0.0,
      }),
      navyRug: overlayMat({
        map: navyCarpetTex,
        normalMap: this.textures.carpetNormal,
        normalScale: new THREE.Vector2(0.7, 0.7),
        roughness: 0.95,
      }),
      teakFloor: new THREE.MeshStandardMaterial({
        map: this.textures.wood,
        normalMap: this.textures.woodNormal,
        normalScale: new THREE.Vector2(0.75, 0.75),
        color: 0xd4a977,
        roughness: 0.64,
        metalness: 0.04,
      }),
      darkTeak: new THREE.MeshStandardMaterial({
        map: this.textures.wood,
        normalMap: this.textures.woodNormal,
        normalScale: new THREE.Vector2(0.7, 0.7),
        color: 0x8a5d36,
        roughness: 0.58,
        metalness: 0.05,
      }),
      creamWall: new THREE.MeshStandardMaterial({
        map: stripedWallTex,
        roughness: 0.86,
        metalness: 0.02,
      }),
      warmCeiling: new THREE.MeshStandardMaterial({ color: 0xe6dfd3, roughness: 0.94, metalness: 0.0 }),
      tile: overlayMat({
        map: this.textures.tile,
        normalMap: this.textures.tileNormal,
        normalScale: new THREE.Vector2(0.75, 0.75),
        color: 0xe2eaed,
        roughness: 0.40,
      }),
      sofaFabric: new THREE.MeshStandardMaterial({
        normalMap: this.textures.sofaFabricNormal,
        normalScale: new THREE.Vector2(0.8, 0.8),
        color: 0x2c6373,
        roughness: 0.92,
      }),
      creamFabric: new THREE.MeshStandardMaterial({
        normalMap: this.textures.fabricNormal,
        normalScale: new THREE.Vector2(0.55, 0.55),
        color: 0xf6f0e5,
        roughness: 0.92,
      }),
      terracottaFabric: new THREE.MeshStandardMaterial({
        map: cushionPatternTex,
        normalMap: this.textures.fabricNormal,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughness: 0.93,
      }),
      sageQuilt: new THREE.MeshStandardMaterial({
        map: sageQuiltTex,
        normalMap: this.textures.fabricNormal,
        normalScale: new THREE.Vector2(0.6, 0.6),
        roughness: 0.93,
      }),
      plaidThrow: new THREE.MeshStandardMaterial({
        map: this.textures.plaidThrow,
        normalMap: this.textures.fabricNormal,
        normalScale: new THREE.Vector2(0.6, 0.6),
        roughness: 0.94,
        side: THREE.DoubleSide,
      }),
      curtain: new THREE.MeshStandardMaterial({
        color: 0xe8dfd0,
        normalMap: this.textures.fabricNormal,
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughness: 0.94,
        side: THREE.DoubleSide,
      }),
      porcelain: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2 }),
      brass: new THREE.MeshStandardMaterial({ color: 0xd4a44a, roughness: 0.28, metalness: 0.85 }),
      copper: new THREE.MeshStandardMaterial({ color: 0xc2703a, roughness: 0.30, metalness: 0.82 }),
      chrome: new THREE.MeshStandardMaterial({ color: 0xd6dfe8, roughness: 0.22, metalness: 0.88 }),
      darkMetal: new THREE.MeshStandardMaterial({ color: 0x26303c, roughness: 0.48, metalness: 0.62 }),
      counterStone: new THREE.MeshStandardMaterial({ color: 0xeee9e0, roughness: 0.34, metalness: 0.04 }),
      // r28 (owner #4): clearly visible slightly-opaque glass on every pane/window - subtle blue-white
      // sheen with clearcoat reflection, visible from both inside and outside.
      glassPane: new THREE.MeshPhysicalMaterial({
        color: 0xd6ecf8, transparent: true, opacity: 0.30, roughness: 0.05, metalness: 0.0,
        clearcoat: 1.0, clearcoatRoughness: 0.04, reflectivity: 0.9, envMapIntensity: 1.6,
        side: THREE.DoubleSide, depthWrite: false,
      }),
      blackVoid: new THREE.MeshBasicMaterial({ color: 0x05070a, side: THREE.DoubleSide }),
      windowTint: new THREE.MeshPhysicalMaterial({
        color: 0xa6d2e8, transparent: true, opacity: 0.30, roughness: 0.05, metalness: 0.06,
        clearcoat: 1.0, clearcoatRoughness: 0.03, reflectivity: 1.0, envMapIntensity: 2.0,
        specularIntensity: 1.0, side: THREE.DoubleSide, depthWrite: false,
      }),
      warmBulb: new THREE.MeshStandardMaterial({ color: 0xffd796, emissive: 0xffb347, emissiveIntensity: 0.65, roughness: 0.45 }),
    };

    // Animated TV canvas (4 moving scenes: Sunset, Stars, Waves, City Lights)
    this.tvCanvas = document.createElement('canvas');
    this.tvCanvas.width = 256; this.tvCanvas.height = 144;
    this.tvCtx = this.tvCanvas.getContext('2d');
    this.tvTex = new THREE.CanvasTexture(this.tvCanvas);
    this.tvTex.colorSpace = THREE.SRGBColorSpace;
    this._drawTvFrame(0);

    this.mapCanvas = document.createElement('canvas');
    this.mapCanvas.width = 256; this.mapCanvas.height = 192;
    this.mapCtx = this.mapCanvas.getContext('2d');
    this.mapTex = new THREE.CanvasTexture(this.mapCanvas);
    this.mapTex.colorSpace = THREE.SRGBColorSpace;
    this._drawSeaChart(0, 0);

    this._buildStructureWithRealStairwells();
    this._withLowerDeck(() => this._buildBelowDeckRooms());
    this._buildMainDeckGalleyAndSaloon();
    this._buildAftCockpit();
    this._buildRooflessOpenBridge();
    this._buildLighting();

    if (BODY_SCALE_X !== 1) {
      this.group.scale.x = BODY_SCALE_X;
      this.shellGroup.scale.x = BODY_SCALE_X;
      for (const c of this.colliders) { c.minX *= BODY_SCALE_X; c.maxX *= BODY_SCALE_X; }
      for (const it of this.interactables) { it.pos.x *= BODY_SCALE_X; }
    }

    this._mergeStaticInterior();
  }

  _withLowerDeck(fn) {
    const prev = this.group;
    this.group = this.lowerDeckGroup;
    try { fn(); } finally { this.group = prev; }
  }

  _registerFurniture(name, minX, maxX, minY, maxY, minZ, maxZ) {
    this.furnitureBoxes.push({ name, minX, maxX, minY, maxY, minZ, maxZ });
  }

  // Automated overlap check: tests every door's open pose & swept swing arc against all furniture boxes
  checkDoorFurnitureOverlaps() {
    const overlaps = [];
    const eps = 0.005;
    for (const [doorName, d] of Object.entries(this.doors)) {
      if (d.kind === 'hinged') {
        const steps = 12;
        const hitSet = new Set();
        for (let s = 1; s <= steps; s++) {
          const f = s / steps;
          const ang = d.rotClosed + (d.rotOpen - d.rotClosed) * f;
          const cosA = Math.cos(ang);
          const sinA = Math.sin(ang);
          const x0 = d.hingeX;
          const z0 = d.hingeZ;
          const x1 = x0 + cosA * d.width;
          const z1 = z0 - sinA * d.width;
          const pad = 0.03;
          const dMinX = Math.min(x0, x1) - pad;
          const dMaxX = Math.max(x0, x1) + pad;
          const dMinZ = Math.min(z0, z1) - pad;
          const dMaxZ = Math.max(z0, z1) + pad;
          const dMinY = d.yBase + 0.02;
          const dMaxY = d.yBase + d.height - 0.02;
          for (const fb of this.furnitureBoxes) {
            if (hitSet.has(fb.name)) continue;
            if (
              dMaxX > fb.minX + eps && dMinX < fb.maxX - eps &&
              dMaxY > fb.minY + eps && dMinY < fb.maxY - eps &&
              dMaxZ > fb.minZ + eps && dMinZ < fb.maxZ - eps
            ) {
              hitSet.add(fb.name);
              overlaps.push({ door: doorName, furniture: fb.name, step: s });
            }
          }
        }
      } else if (d.kind === 'slide') {
        const dMinX = d.xOpen - d.width * 0.5;
        const dMaxX = d.xOpen + d.width * 0.5;
        const dMinZ = d.zPos - 0.04;
        const dMaxZ = d.zPos + 0.04;
        const dMinY = d.yBase + 0.02;
        const dMaxY = d.yBase + d.height - 0.02;
        for (const fb of this.furnitureBoxes) {
          if (
            dMaxX > fb.minX + eps && dMinX < fb.maxX - eps &&
            dMaxY > fb.minY + eps && dMinY < fb.maxY - eps &&
            dMaxZ > fb.minZ + eps && dMinZ < fb.maxZ - eps
          ) {
            overlaps.push({ door: doorName, furniture: fb.name, step: 'open' });
          }
        }
      }
    }
    return overlaps;
  }

  _addBox(w, h, d, mat, x, y, z, collide = false, targetGroup = this.group) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    targetGroup.add(m);
    if (collide) {
      this.colliders.push({
        minX: x - w / 2, maxX: x + w / 2,
        minY: y - h / 2, maxY: y + h / 2,
        minZ: z - d / 2, maxZ: z + d / 2,
        active: true,
      });
    }
    return m;
  }

  _addFloorWithHole(x0, x1, z0, z1, hx0, hx1, hz0, hz1, yCenter, thickness, mat) {
    const addRect = (ax0, ax1, az0, az1) => {
      const w = ax1 - ax0;
      const d = az1 - az0;
      if (w > 0.02 && d > 0.02) this._addBox(w, thickness, d, mat, (ax0 + ax1) * 0.5, yCenter, (az0 + az1) * 0.5, false);
    };
    addRect(x0, x1, z0, hz0);
    addRect(x0, x1, hz1, z1);
    addRect(x0, hx0, hz0, hz1);
    addRect(hx1, x1, hz0, hz1);
  }

  _addInteractable(id, type, label, x, y, z, radius = 1.75, data = {}) {
    this.interactables.push({
      id, type, label,
      labelFn: typeof label === 'function' ? label : () => label,
      pos: new THREE.Vector3(x, y, z),
      radius, data,
    });
  }

  // Real animated swinging wooden door (for below-deck rooms)
  _addHingedDoor(name, label, hingeX, yBase, hingeZ, width, height, rotYClosed, swingDir = 1) {
    const pivot = new THREE.Group();
    pivot.position.set(hingeX, yBase, hingeZ);
    pivot.rotation.y = rotYClosed;
    pivot.userData.noMerge = true;

    const leaf = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.055), this._mats.darkTeak);
    leaf.position.set(width * 0.5, height * 0.5, 0);
    pivot.add(leaf);
    // Decorative recessed panel & brass handle
    const panel = new THREE.Mesh(new THREE.BoxGeometry(width * 0.72, height * 0.74, 0.068), this._mats.creamWall);
    panel.position.set(width * 0.5, height * 0.52, 0);
    pivot.add(panel);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), this._mats.brass);
    knob.position.set(width * 0.85, height * 0.48, 0.045);
    pivot.add(knob);
    const knob2 = knob.clone();
    knob2.position.z = -0.045;
    pivot.add(knob2);
    this.group.add(pivot);

    // Collider when door is closed
    const cx = hingeX + Math.cos(rotYClosed) * (width * 0.5);
    const cz = hingeZ - Math.sin(rotYClosed) * (width * 0.5);
    const isAlongZ = Math.abs(Math.sin(rotYClosed)) > 0.5;
    const col = {
      minX: cx - (isAlongZ ? 0.08 : width * 0.5),
      maxX: cx + (isAlongZ ? 0.08 : width * 0.5),
      minY: yBase,
      maxY: yBase + height,
      minZ: cz - (isAlongZ ? width * 0.5 : 0.08),
      maxZ: cz + (isAlongZ ? width * 0.5 : 0.08),
      active: false, // starts open so rooms are inviting, press E to close!
    };
    this.colliders.push(col);

    this.doors[name] = {
      kind: 'hinged',
      pivot,
      collider: col,
      open: true,
      hingeX,
      hingeZ,
      yBase,
      width,
      height,
      rotClosed: rotYClosed,
      rotOpen: rotYClosed + swingDir * 1.48,
      curRot: rotYClosed + swingDir * 1.48,
    };
    pivot.rotation.y = this.doors[name].curRot;

    this._addInteractable(
      `int_${name}`,
      'door',
      () => (this.doors[name].open ? `E: Close ${label}` : `E: Open ${label}`),
      cx,
      yBase + 1.0,
      cz,
      1.75,
      { name }
    );
  }

  // Real animated sliding glass weather door (seals Saloon from outside Aft Cockpit in storms!)
  _addSlidingWeatherDoor(name, label, xCenter, yBase, zPos, width, height) {
    const grp = new THREE.Group();
    grp.position.set(xCenter, yBase, zPos);
    grp.userData.noMerge = true;

    const pane = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.04), this._mats.glassPane);
    pane.position.set(0, height * 0.5, 0);
    grp.add(pane);
    // Dark frame around sliding glass door + brass handle
    const topF = new THREE.Mesh(new THREE.BoxGeometry(width, 0.06, 0.06), this._mats.darkMetal);
    topF.position.set(0, height - 0.03, 0);
    grp.add(topF);
    const botF = new THREE.Mesh(new THREE.BoxGeometry(width, 0.06, 0.06), this._mats.darkMetal);
    botF.position.set(0, 0.03, 0);
    grp.add(botF);
    for (const sx of [-width * 0.48, width * 0.48]) {
      const sf = new THREE.Mesh(new THREE.BoxGeometry(0.06, height, 0.06), this._mats.darkMetal);
      sf.position.set(sx, height * 0.5, 0);
      grp.add(sf);
    }
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.28, 0.10), this._mats.brass);
    handle.position.set(width * 0.36, height * 0.48, 0);
    grp.add(handle);
    this.group.add(grp);

    const col = {
      minX: xCenter - width * 0.5,
      maxX: xCenter + width * 0.5,
      minY: yBase,
      maxY: yBase + height,
      minZ: zPos - 0.08,
      maxZ: zPos + 0.08,
      active: false,
    };
    this.colliders.push(col);

    this.doors[name] = {
      kind: 'slide',
      mesh: grp,
      collider: col,
      open: true,
      width,
      height,
      yBase,
      zPos,
      xClosed: xCenter,
      xOpen: xCenter + width * 0.84,
      curX: xCenter + width * 0.84,
    };
    grp.position.x = this.doors[name].curX;

    this._addInteractable(
      `int_${name}`,
      'door',
      () => (this.doors[name].open ? `E: Close ${label} (Seal Cabin)` : `E: Open ${label}`),
      xCenter,
      yBase + 1.05,
      zPos,
      1.9,
      { name }
    );
  }

  // Interactive closable window curtains (lets you watch the live sea or draw them shut!)
  _addClosableCurtain(name, label, x, y, z, width, height, rotY) {
    const root = new THREE.Group();
    root.position.set(x, y, z);
    root.rotation.y = rotY;
    root.userData.noMerge = true;

    // Brass curtain rod
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, width + 0.18, 8), this._mats.brass);
    rod.rotation.z = Math.PI / 2;
    rod.position.y = height * 0.5 + 0.05;
    root.add(rod);

    const leftPanel = new THREE.Mesh(new THREE.BoxGeometry(width * 0.52, height + 0.08, 0.032), this._mats.curtain);
    const rightPanel = new THREE.Mesh(new THREE.BoxGeometry(width * 0.52, height + 0.08, 0.032), this._mats.curtain);
    leftPanel.position.set(-width * 0.42, 0, 0);
    rightPanel.position.set(width * 0.42, 0, 0.008); // 8mm offset prevents center-seam z-fighting when closed
    leftPanel.scale.x = 0.28;
    rightPanel.scale.x = 0.28;
    root.add(leftPanel, rightPanel);
    this.group.add(root);

    this.curtains[name] = {
      closed: false,
      progress: 0,
      leftPanel,
      rightPanel,
      width,
    };

    const ix = x + (Math.sin(rotY) * 0.22);
    const iz = z + (Math.cos(rotY) * 0.22);
    this._addInteractable(
      `int_curtain_${name}`,
      'curtain',
      () => (this.curtains[name].closed ? `E: Open ${label} (View Sea)` : `E: Close ${label}`),
      ix,
      y,
      iz,
      1.85,
      { name, label }
    );
  }

  _addFramedArt(x, y, z, w, h, rotY, tex) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    g.add(new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, h + 0.05, 0.024), this._mats.darkTeak));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.038), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
    this.group.add(g);
  }

  _addMug(x, y, z, colorHex = 0xc2410c) {
    const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.28, metalness: 0.12 });
    const grp = new THREE.Group();
    grp.position.set(x, y, z);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 0.082, 14), mat);
    body.position.y = 0.041;
    grp.add(body);
    const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.032, 12), new THREE.MeshStandardMaterial({ color: 0x2b1709, roughness: 0.18 }));
    coffee.rotation.x = -Math.PI / 2;
    coffee.position.y = 0.078;
    grp.add(coffee);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 6, 12, Math.PI), mat);
    handle.rotation.z = -Math.PI / 2;
    handle.position.set(0.038, 0.042, 0);
    grp.add(handle);
    this.group.add(grp);
  }

  _addPottedPlant(x, y, z, scale = 1.0) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.095 * scale, 0.07 * scale, 0.14 * scale, 10), this._mats.terracottaFabric);
    pot.position.set(x, y + 0.07 * scale, z);
    this.group.add(pot);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4b8749, roughness: 0.78 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.07 * scale, 0.19 * scale, 6), leafMat);
      leaf.position.set(x + Math.cos(a) * 0.045 * scale, y + 0.19 * scale, z + Math.sin(a) * 0.045 * scale);
      leaf.rotation.z = Math.cos(a) * 0.28;
      leaf.rotation.x = Math.sin(a) * 0.28;
      this.group.add(leaf);
    }
  }

  _addInteriorRailing(x1, z1, x2, z2, yBase, height = 0.92, posts = 3) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 0.05) return;
    const mx = (x1 + x2) * 0.5;
    const mz = (z1 + z2) * 0.5;
    const ang = Math.atan2(x2 - x1, z2 - z1);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, len + 0.04), this._mats.darkTeak);
    cap.position.set(mx, yBase + height, mz);
    cap.rotation.y = ang;
    this.group.add(cap);
    for (const frac of [0.35, 0.68]) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, len, 6), this._mats.chrome);
      bar.position.set(mx, yBase + height * frac, mz);
      bar.rotation.set(Math.PI / 2, 0, -ang);
      this.group.add(bar);
    }
    for (let i = 0; i <= posts; i++) {
      const f = i / posts;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, height, 6), this._mats.chrome);
      post.position.set(x1 + (x2 - x1) * f, yBase + height * 0.5, z1 + (z2 - z1) * f);
      this.group.add(post);
    }
  }

  _addWindow(name, x, y, z, w, h, rotY = 0, outNormalDir = 1, mullions = 0) {
    const frameGrp = new THREE.Group();
    frameGrp.position.set(x, y, z);
    frameGrp.rotation.y = rotY;
    this.shellGroup.add(frameGrp);

    const tint = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this._mats.windowTint);
    tint.position.z = 0.045 * outNormalDir;
    if (outNormalDir < 0) tint.rotation.y = Math.PI;
    frameGrp.add(tint);

    const ft = 0.05;
    for (const sy of [h / 2, -h / 2]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w + ft, ft, 0.09), this._mats.darkMetal);
      b.position.y = sy;
      frameGrp.add(b);
    }
    for (const sx of [-w / 2, w / 2]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(ft, h + ft, 0.09), this._mats.darkMetal);
      b.position.x = sx;
      frameGrp.add(b);
    }

    // r26 (owner #12): vertical mullions + interior lower sill safety rail so main-deck windows look safe & enclosed
    if (mullions > 0) {
      for (let m = 1; m <= mullions; m++) {
        const mx = -w / 2 + (w * m) / (mullions + 1);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.044, h, 0.075), this._mats.darkMetal);
        bar.position.set(mx, 0, 0);
        frameGrp.add(bar);
        // Inner teak trim cap on each mullion for warm marine joinery detail
        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.032, h - 0.04, 0.022), this._mats.darkTeak);
        trim.position.set(mx, 0, -0.042 * outNormalDir);
        frameGrp.add(trim);
      }
      // Solid interior sill lip + horizontal brass safety rail across lower pane
      const sillRail = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.038, 0.08), this._mats.darkTeak);
      sillRail.position.set(0, -h / 2 + 0.012, -0.046 * outNormalDir);
      frameGrp.add(sillRail);
      const guardBar = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, w - 0.04, 8), this._mats.brass);
      guardBar.rotation.z = Math.PI / 2;
      guardBar.position.set(0, -h / 2 + 0.17, -0.048 * outNormalDir);
      frameGrp.add(guardBar);
      for (const gx of [-w * 0.44, w * 0.44]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.16, 6), this._mats.brass);
        post.position.set(gx, -h / 2 + 0.09, -0.048 * outNormalDir);
        frameGrp.add(post);
      }
    }

    const shutter = new THREE.Mesh(
      new THREE.BoxGeometry(w - 0.02, h - 0.02, 0.025),
      new THREE.MeshStandardMaterial({ color: 0x384656, roughness: 0.55, metalness: 0.45 })
    );
    shutter.position.set(0, h / 2, 0.015 * outNormalDir);
    shutter.scale.y = 0.001;
    shutter.visible = false;
    shutter.userData.noMerge = true;
    frameGrp.add(shutter);

    const iceOverlay = new THREE.Mesh(
      new THREE.PlaneGeometry(w - 0.04, h - 0.04),
      new THREE.MeshBasicMaterial({ color: 0xdbeafe, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
    );
    iceOverlay.position.z = -0.02 * outNormalDir;
    iceOverlay.userData.noMerge = true;
    frameGrp.add(iceOverlay);

    const win = { name, hp: 100, iceLevel: 0, shutter, iceOverlay, h, frameGrp };
    this.windows.push(win);
    return win;
  }

  // Extruded wall along X=wx spanning Z:[z0..z1], Y:[y0..y1] with real circular porthole cutouts
  _addPortholeWall(wx, z0, z1, y0, y1, holeZs, holeY, radius = 0.20, thickness = 0.09) {
    const shape = new THREE.Shape();
    shape.moveTo(z0, y0);
    shape.lineTo(z1, y0);
    shape.lineTo(z1, y1);
    shape.lineTo(z0, y1);
    shape.closePath();
    for (const hz of holeZs) {
      const hole = new THREE.Path();
      hole.absarc(hz, holeY, radius, 0, Math.PI * 2, true);
      shape.holes.push(hole);
    }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 24 });
    // Shape is in (Z, Y) extruded along +localZ -> rotateY(-PI/2) maps localX(z) -> +worldZ? Wait:
    // rotateY(-PI/2): (x, y, z) -> (-z, y, x). So localX -> +worldZ, localY -> +worldY, localZ -> -worldX.
    geo.translate(0, 0, -thickness * 0.5);
    geo.rotateY(-Math.PI / 2);
    // Recompute clean UVs so striped wallpaper maps vertically
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (pos.getZ(i) - z0) / (z1 - z0), (pos.getY(i) - y0) / (y1 - y0));
    }
    uv.needsUpdate = true;
    const mesh = new THREE.Mesh(geo, this._mats.creamWall);
    mesh.position.set(wx, 0, 0);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    // Solid wall collider
    this.colliders.push({
      minX: wx - thickness * 0.5, maxX: wx + thickness * 0.5,
      minY: y0, maxY: y1,
      minZ: z0, maxZ: z1,
      active: true,
    });
  }

  // Detailed circular marine brass porthole (0.40m diameter, brass ring, sleeve, rivets, dog-latch, glass)
  _addPorthole(name, x, y, z, radius = 0.20, outNormalDir = 1) {
    const grp = new THREE.Group();
    grp.position.set(x, y, z);
    grp.rotation.y = Math.PI / 2; // local +Z points to +X
    this.shellGroup.add(grp);

    // Inner cylindrical brass liner sleeve through the wall thickness
    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(radius - 0.004, radius - 0.004, 0.10, 24, 1, true),
      this._mats.brass
    );
    sleeve.rotation.x = Math.PI / 2;
    grp.add(sleeve);

    // Interior & exterior moulded brass flange rings
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.014, 0.024, 12, 28), this._mats.brass);
    innerRing.position.z = -0.048 * outNormalDir;
    grp.add(innerRing);

    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.014, 0.022, 10, 24), this._mats.brass);
    outerRing.position.z = 0.048 * outNormalDir;
    grp.add(outerRing);

    // 6 brass bolts/rivets around the interior flange
    for (let b = 0; b < 6; b++) {
      const a = (b / 6) * Math.PI * 2;
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.014, 8), this._mats.darkMetal);
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(Math.cos(a) * (radius + 0.014), Math.sin(a) * (radius + 0.014), -0.068 * outNormalDir);
      grp.add(bolt);
    }

    // Brass hinge on left and dog-latch handle on right
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.055, 8), this._mats.brass);
    hinge.position.set(-(radius + 0.032), 0, -0.058 * outNormalDir);
    grp.add(hinge);
    const latch = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.06, 8), this._mats.brass);
    latch.rotation.z = Math.PI / 2;
    latch.position.set(radius + 0.028, 0, -0.065 * outNormalDir);
    grp.add(latch);

    // Circular glass pane (r28 owner #4: clearly visible slightly opaque glass from both sides)
    const innerGlass = new THREE.Mesh(
      new THREE.CircleGeometry(radius - 0.008, 24),
      new THREE.MeshPhysicalMaterial({
        color: 0xcfe8f6, transparent: true, opacity: 0.30, roughness: 0.05, metalness: 0.04,
        clearcoat: 1.0, clearcoatRoughness: 0.03, reflectivity: 0.95, envMapIntensity: 1.6,
        side: THREE.DoubleSide, depthWrite: false,
      })
    );
    innerGlass.position.z = -0.01 * outNormalDir;
    grp.add(innerGlass);

    const tint = new THREE.Mesh(new THREE.CircleGeometry(radius - 0.006, 24), this._mats.windowTint);
    tint.position.z = 0.042 * outNormalDir;
    if (outNormalDir < 0) tint.rotation.y = Math.PI;
    grp.add(tint);

    // r27 (owner #4): Circular hinged steel/brass deadlight shutter cover that closes with B (shutters)
    const shutterPivot = new THREE.Group();
    shutterPivot.position.set(-(radius + 0.015), 0, -0.062 * outNormalDir);
    shutterPivot.userData.noMerge = true;
    const deadlightMat = new THREE.MeshStandardMaterial({ color: 0x384656, roughness: 0.50, metalness: 0.55 });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.004, radius + 0.004, 0.020, 24), deadlightMat);
    disc.rotation.x = Math.PI / 2;
    disc.position.set(radius + 0.015, 0, 0);
    shutterPivot.add(disc);
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(radius * 1.45, 0.024, 0.028), this._mats.brass);
    crossBar.position.set(radius + 0.015, 0, -0.006 * outNormalDir);
    shutterPivot.add(crossBar);
    shutterPivot.visible = false;
    grp.add(shutterPivot);

    const portholeShutter = { pivot: shutterPivot, outNormalDir };
    this.portholeShutters.push(portholeShutter);
    this.windows.push({ name, hp: 100, iceLevel: 0, shutter: null, portholeShutter, iceOverlay: null, h: radius * 2, frameGrp: grp });
  }

  _addDetailedWaterContainer(cx, yBase, cz) {
    const g = new THREE.Group();
    g.position.set(cx, yBase, cz);
    this.group.add(g);

    // Sturdy teak & brushed steel stand/cradle
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.195, 0.035, 18), this._mats.darkTeak);
    base.position.y = 0.018;
    g.add(base);
    const dripTray = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.018, 0.09), this._mats.chrome);
    dripTray.position.set(-0.18, 0.012, 0);
    g.add(dripTray);

    // Translucent ribbed polycarbonate outer water tank
    const tankShellMat = new THREE.MeshPhysicalMaterial({
      color: 0xdbeeff, transparent: true, opacity: 0.34, roughness: 0.14, metalness: 0.05, clearcoat: 0.8, side: THREE.DoubleSide,
    });
    const shellBody = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.44, 20), tankShellMat);
    shellBody.position.y = 0.255;
    g.add(shellBody);
    // Domed upper shoulder + threaded neck + blue cap with carry handle
    const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.155, 0.095, 20), tankShellMat);
    shoulder.position.y = 0.52;
    g.add(shoulder);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.04, 16), tankShellMat);
    neck.position.y = 0.585;
    g.add(neck);
    const capMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.38, metalness: 0.08 });
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.036, 16), capMat);
    cap.position.y = 0.618;
    g.add(cap);
    // Structural grip ribs around the bottle
    for (const ry of [0.14, 0.26, 0.38]) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.156, 0.008, 8, 24), tankShellMat);
      rib.rotation.x = Math.PI / 2;
      rib.position.y = ry;
      g.add(rib);
    }
    // Steel retention strap around container (marine securing strap)
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.162, 0.009, 8, 24), this._mats.chrome);
    strap.rotation.x = Math.PI / 2;
    strap.position.y = 0.32;
    g.add(strap);

    // Printed graduation gauge label on the front (-X facing saloon)
    const lc = document.createElement('canvas');
    lc.width = 96; lc.height = 128;
    const lctx = lc.getContext('2d');
    lctx.fillStyle = '#f8fafc';
    lctx.fillRect(0, 0, 96, 128);
    lctx.fillStyle = '#1d4ed8';
    lctx.fillRect(0, 0, 96, 26);
    lctx.fillStyle = '#ffffff';
    lctx.font = 'bold 12px sans-serif';
    lctx.fillText('FRESH H2O', 10, 17);
    lctx.fillStyle = '#334155';
    lctx.font = '10px monospace';
    for (let i = 0; i < 4; i++) {
      const yy = 40 + i * 22;
      lctx.fillRect(10, yy, 24, 2);
      lctx.fillText(`${20 - i * 5}L`, 40, yy + 4);
    }
    const labelTex = new THREE.CanvasTexture(lc);
    labelTex.colorSpace = THREE.SRGBColorSpace;
    const labelMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.159, 0.159, 0.20, 12, 1, true, -Math.PI * 0.68, Math.PI * 0.36),
      new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.55 })
    );
    labelMesh.position.y = 0.27;
    g.add(labelMesh);

    // Brass & chrome spigot tap with lever handle at lower front (-X)
    const tapCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 10), this._mats.brass);
    tapCollar.rotation.z = Math.PI / 2;
    tapCollar.position.set(-0.155, 0.10, 0);
    g.add(tapCollar);
    const tapSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.065, 10), this._mats.chrome);
    tapSpout.rotation.z = Math.PI / 2;
    tapSpout.position.set(-0.185, 0.10, 0);
    g.add(tapSpout);
    const tapNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.008, 0.038, 10), this._mats.chrome);
    tapNozzle.position.set(-0.212, 0.082, 0);
    g.add(tapNozzle);
    const tapLever = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.010, 0.014), capMat);
    tapLever.position.set(-0.19, 0.125, 0);
    g.add(tapLever);

    // Animated inner water column (anchored at bottom so scale.y lowers level smoothly!)
    const waterGeo = new THREE.CylinderGeometry(0.140, 0.140, 0.42, 18);
    waterGeo.translate(0, 0.21, 0);
    this.waterCylinder = new THREE.Mesh(
      waterGeo,
      new THREE.MeshPhysicalMaterial({ color: 0x2589e8, transparent: true, opacity: 0.78, roughness: 0.12, metalness: 0.05 })
    );
    this.waterCylinder.position.set(cx, yBase + 0.04, cz);
    this.waterCylinder.userData.noMerge = true;
    this.group.add(this.waterCylinder);
  }

  _addRailingCollider(x0, x1, z0, z1, yBase, height = 0.92) {
    this.colliders.push({
      minX: Math.min(x0, x1),
      maxX: Math.max(x0, x1),
      minY: yBase,
      maxY: yBase + height,
      minZ: Math.min(z0, z1),
      maxZ: Math.max(z0, z1),
      active: true,
    });
  }

  _addWarmPendant(x, y, z, intensity = 1.65, distance = 5.4, roomId = 'saloon', label = 'Cabin') {
    const grp = new THREE.Group();
    grp.position.set(x, y, z);
    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.02, 12), this._mats.brass);
    canopy.position.y = -0.01;
    grp.add(canopy);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.13, 6), this._mats.darkMetal);
    cord.position.y = -0.075;
    grp.add(cord);
    const shadeMat = new THREE.MeshStandardMaterial({ color: 0xb8863b, roughness: 0.34, metalness: 0.78, side: THREE.DoubleSide });
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.125, 0.095, 14, 1, true), shadeMat);
    shade.position.y = -0.15;
    grp.add(shade);
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0xffd796, emissive: 0xffb347, emissiveIntensity: 0.65, roughness: 0.42 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), bulbMat);
    bulb.position.y = -0.185;
    bulb.userData.noMerge = true;
    grp.add(bulb);
    this.group.add(grp);

    // Lowered below shade with decay=2.0 for natural warm cabin falloff & darker corners (no blown-out ceiling blob!)
    const light = new THREE.PointLight(0xffbd6b, intensity, distance, 2.0);
    light.position.set(x, y - 0.32, z);
    this.group.add(light);
    this.practicalLights.push({ light, bulbMat, baseIntensity: intensity, on: true, roomId, label, pos: light.position.clone() });
    return light;
  }

  _addWallSconce(x, y, z, intensity = 1.35, distance = 4.6, roomId = 'bedroom', label = 'Cabin') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.028, 10), this._mats.brass);
    base.rotation.z = Math.PI / 2;
    base.position.set(x, y, z);
    this.group.add(base);
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0xffd796, emissive: 0xffb347, emissiveIntensity: 0.6, roughness: 0.45 });
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.062, 0.11, 10), bulbMat);
    shade.position.set(x, y + 0.055, z);
    shade.userData.noMerge = true;
    this.group.add(shade);
    const light = new THREE.PointLight(0xffbd6b, intensity, distance, 2.0);
    light.position.set(x + (x < 0 ? 0.22 : -0.22), y + 0.055, z);
    this.group.add(light);
    this.practicalLights.push({ light, bulbMat, baseIntensity: intensity, on: true, roomId, label, pos: light.position.clone() });
    return light;
  }

  _buildStructureWithRealStairwells() {
    const Y0 = LOWER_FLOOR_Y; // 0.65 (Below Deck, 1.80m headroom)
    const Y1 = UPPER_FLOOR_Y; // 2.55 (Main Deck, 2.00m headroom)
    const Y2 = ROOF_Y;        // 4.65 (Roofless Open-Air Bridge!)
    const HX = HALL_HALF_X;   // 0.50 -> clear hallway width 0.94m between 0.06m walls

    // =========================================================================
    // LEVEL 0: BELOW-DECK CARPETED QUARTERS + ROUND BRASS PORTHOLES + NARROW HALLWAY
    // =========================================================================
    this._withLowerDeck(() => {
    const h0 = Y1 - 0.10 - Y0; // 1.80m
    const mid0 = Y0 + h0 * 0.5;
    // Patterned plush CARPET floor across the entire below-deck living space
    this._addBox(4.46, 0.08, 3.54, this._mats.indoorCarpet, 0, Y0 - 0.04, 0.10, false);
    // Lower ceiling WITH REAL OPEN STAIRWELL HOLE #1 against forward wall (r27c: +20% wider: X:-0.20..+0.80, Z:-1.62..-1.07)
    this._addFloorWithHole(-2.23, 2.23, -1.67, 1.87, -0.20, 0.80, -1.62, -1.07, 2.43, 0.03, this._mats.warmCeiling);

    // Fore & Aft solid bulkheads
    this._addBox(4.46, h0, 0.09, this._mats.creamWall, 0, mid0, -1.66, true);
    this._addBox(4.46, h0, 0.09, this._mats.creamWall, 0, mid0, 1.86, true);

    // Port & Starboard hull walls WITH REAL CIRCULAR PORTHOLES (0.40m diameter, 3 per side)
    const portPortholes = [-1.05, -0.15, 1.30];
    const stbdPortholes = [-1.05, 0.05, 1.15];
    this._addPortholeWall(-2.23, -1.67, 1.87, Y0, Y0 + h0, portPortholes, 1.72, 0.20, 0.09);
    this._addPortholeWall(2.23, -1.67, 1.87, Y0, Y0 + h0, stbdPortholes, 1.72, 0.20, 0.09);
    for (let i = 0; i < portPortholes.length; i++) {
      this._addPorthole(`Port Porthole ${i + 1}`, -2.23, 1.72, portPortholes[i], 0.20, -1);
    }
    for (let i = 0; i < stbdPortholes.length; i++) {
      this._addPorthole(`Starboard Porthole ${i + 1}`, 2.23, 1.72, stbdPortholes[i], 0.20, 1);
    }

    // Narrowed below-deck hallway partitions at X = -0.50 and X = +0.50 (0.06m thick -> 0.94m clear, 100% free of stairs!)
    // r27c: Master Bedroom (Z: -1.62..+0.60) fits ~2.0m double bed + walkable side aisle; Bedroom doorway Z: 0.00..+0.54 (0.54m clear)
    // Port Wet Room (Z: +0.63..+1.86); Wet Room doorway Z: +0.68..+1.24 (0.56m clear)
    this._addBox(0.06, h0, 1.66, this._mats.creamWall, -HX, mid0, -0.83, true); // Z: -1.66..0.00
    this._addBox(0.06, h0, 0.14, this._mats.creamWall, -HX, mid0, 0.61, true);  // Z: +0.54..+0.68
    this._addBox(0.06, h0, 0.62, this._mats.creamWall, -HX, mid0, 1.55, true);  // Z: +1.24..+1.86
    // Dividing wall between Master Bedroom (Z < 0.60) and Wet Room (Z > 0.60)
    this._addBox(1.70, h0, 0.06, this._mats.creamWall, -1.36, mid0, 0.60, true);

    // Starboard Storage & Provisions Room (Z: -0.60..+1.86); forward Z: -1.66..-0.60 is open stair vestibule!
    // Storage doorway: Z: +0.10..+0.78 (0.68m clear)
    this._addBox(0.06, h0, 0.70, this._mats.creamWall, HX, mid0, -0.25, true);  // Z: -0.60..+0.10
    this._addBox(0.06, h0, 1.08, this._mats.creamWall, HX, mid0, 1.32, true);   // Z: +0.78..+1.86
    // Dividing bulkhead between Forward Stair Vestibule (Z < -0.60) and Storage & Provisions Room (Z > -0.60)
    this._addBox(1.73, h0, 0.06, this._mats.creamWall, 1.365, mid0, -0.60, true);

    // Teak door frames (height h0-0.012 & width 0.096 so zero coplanar z-fighting with walls/ceiling/floor!)
    for (const dz of [0.00, 0.54, 0.68, 1.24]) this._addBox(0.096, h0 - 0.012, 0.04, this._mats.darkTeak, -HX, mid0, dz, false);
    for (const dz of [0.10, 0.78]) this._addBox(0.096, h0 - 0.012, 0.04, this._mats.darkTeak, HX, mid0, dz, false);

    // 3 Closable Below-Deck Hinged Doors (verified 0 overlap across full swing arc!)
    this._addHingedDoor('door_bedroom', 'Master Bedroom Door', -HX, Y0, 0.53, 0.52, h0 - 0.08, Math.PI / 2, 1);
    this._addHingedDoor('door_wetroom', 'Wet Room Door', -HX, Y0, 0.69, 0.54, h0 - 0.08, -Math.PI / 2, -1);
    this._addHingedDoor('door_storage', 'Storage & Provisions Door', HX, Y0, 0.77, 0.66, h0 - 0.08, Math.PI / 2, -1);

    // REAL WALKABLE TEAK STAIRCASE #1: Below Deck (0.65) -> Main Deck (2.55)
    // r27c: +20% wider (Z: -1.62..-1.07, X: +0.52 -> -0.18), flush to forward bulkhead, wall grab handle!
    const steps1 = 8;
    for (let i = 0; i < steps1; i++) {
      const f = (i + 0.5) / steps1;
      const sy = THREE.MathUtils.lerp(Y0, Y1, f);
      const sx = THREE.MathUtils.lerp(0.52, -0.18, f);
      this._addBox(0.125, 0.036, 0.44, this._mats.darkTeak, sx, sy, -1.345, false);
      this._addBox(0.018, 0.010, 0.42, this._mats.brass, sx + 0.056, sy + 0.024, -1.345, false);
    }
    for (const sz of [-1.58, -1.11]) {
      const str = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.10, 0.032), this._mats.darkTeak);
      str.position.set(0.17, (Y0 + Y1) * 0.5, sz);
      str.rotation.z = -Math.atan2(Y1 - Y0, 0.70);
      this.group.add(str);
    }
    // Small brass wall grab handle mounted on forward bulkhead beside Staircase #1 (owner #8)
    const grab1 = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.35, 8), this._mats.brass);
    grab1.position.set(0.18, (Y0 + Y1) * 0.5 + 0.78, -1.585);
    grab1.rotation.z = Math.PI / 2 - Math.atan2(Y1 - Y0, 0.70);
    this.group.add(grab1);
    this._addInteractable('hull_stairs_up', 'ladder', 'E: Walk / Climb Up to Main Saloon', 0.68, Y0 + 0.95, -1.345, 1.5, { dir: 'fromHull' });
    });

    // =========================================================================
    // LEVEL 1: MAIN DECK (CARPETED SALOON + GALLEY + MULLIONED WINDOWS + AFT COCKPIT)
    // =========================================================================
    const h1 = Y2 - 0.10 - Y1; // 2.00m
    const mid1 = Y1 + h1 * 0.5;
    // Patterned CARPET floor for Main Saloon & Galley WITH REAL OPEN STAIRWELL HOLE #1 (r27c: +20% wider: X:-0.20..+0.80, Z:-1.62..-1.07)
    this._addFloorWithHole(-2.23, 2.23, -1.67, 1.87, -0.20, 0.80, -1.62, -1.07, 2.525, 0.05, this._mats.indoorCarpet);
    // Warm slatted TEAK floor strictly outdoors on the Aft Cockpit (Z: +1.87..+3.84)
    this._addBox(4.46, 0.07, 1.98, this._mats.teakFloor, 0, Y1 - 0.035, 2.86, false);

    // Main Deck ceiling WITH REAL OPEN STAIRWELL HOLE #2 up to Bridge (r27c: +20% wider: X: -1.60..-1.03, Z: +0.62..+1.68)
    this._addFloorWithHole(-2.23, 2.23, -1.67, 1.87, -1.60, -1.03, 0.62, 1.68, 4.46, 0.03, this._mats.warmCeiling);

    // Oak ceiling beams (positioned strictly outside Stairwell #2 Z: 0.62..1.68!)
    for (const bz of [-1.10, -0.30, 0.48]) this._addBox(4.36, 0.055, 0.08, this._mats.darkTeak, 0, 4.415, bz, false);

    // Smaller, realistic framed marine saloon windows WITH vertical mullions & lower sill rail
    // Forward wall inner lining at Z=-1.635 (d=0.044 -> strictly clear of exterior cabin wall at Z=-1.66, zero z-fighting!)
    this._addBox(4.40, 0.88, 0.044, this._mats.creamWall, 0, Y1 + 0.44, -1.635, false);
    this._addBox(4.40, 0.36, 0.044, this._mats.creamWall, 0, Y1 + 1.78, -1.635, false);
    this._addBox(0.39, 0.72, 0.044, this._mats.creamWall, 0, Y1 + 1.24, -1.635, false);
    this._addBox(0.58, 0.72, 0.044, this._mats.creamWall, -1.93, Y1 + 1.24, -1.635, false);
    this._addBox(0.58, 0.72, 0.044, this._mats.creamWall, 1.93, Y1 + 1.24, -1.635, false);
    this._addBox(4.40, 0.045, 0.14, this._mats.darkTeak, 0, Y1 + 0.88, -1.605, false);
    this._addWindow('Forward Port Saloon Window', -0.92, Y1 + 1.24, -1.69, 1.45, 0.72, 0, -1, 2);
    this._addWindow('Forward Starboard Saloon Window', 0.92, Y1 + 1.24, -1.69, 1.45, 0.72, 0, -1, 2);
    this._addClosableCurtain('curtain_saloon_l', 'Forward Port Curtains', -0.92, Y1 + 1.24, -1.55, 1.45, 0.74, 0);
    this._addClosableCurtain('curtain_saloon_r', 'Forward Starboard Curtains', 0.92, Y1 + 1.24, -1.55, 1.45, 0.74, 0);

    // Port & Starboard inner walls at X=+-2.195 (w=0.044 -> strictly clear of exterior cabin walls at X=+-2.22, zero z-fighting!)
    for (const side of [-1, 1]) {
      const ix = side * 2.195;
      const wx = side * 2.25;
      this._addBox(0.044, 0.88, 3.50, this._mats.creamWall, ix, Y1 + 0.44, 0.10, false);
      this._addBox(0.044, 0.36, 3.50, this._mats.creamWall, ix, Y1 + 1.78, 0.10, false);
      this._addBox(0.044, 0.72, 0.40, this._mats.creamWall, ix, Y1 + 1.24, -1.47, false);
      this._addBox(0.044, 0.72, 0.36, this._mats.creamWall, ix, Y1 + 1.24, 0.09, false);
      this._addBox(0.044, 0.72, 0.42, this._mats.creamWall, ix, Y1 + 1.24, 1.66, false);
      this._addBox(0.14, 0.045, 3.50, this._mats.darkTeak, side * 2.165, Y1 + 0.88, 0.10, false);
      const label = side < 0 ? 'Port' : 'Starboard';
      this._addWindow(`${label} Forward Saloon Window`, wx, Y1 + 1.24, -0.68, 1.18, 0.72, Math.PI / 2, side, 1);
      this._addWindow(`${label} Aft Saloon Window`, wx, Y1 + 1.24, 0.86, 1.18, 0.72, Math.PI / 2, side, 1);
    }

    // Aft Saloon Bulkhead + CLOSABLE SLIDING GLASS WEATHER DOOR (seals saloon from storms)
    this._addBox(1.44, h1, 0.09, this._mats.creamWall, -1.52, mid1, 1.88, true);
    this._addBox(1.44, h1, 0.09, this._mats.creamWall, 1.52, mid1, 1.88, true);
    this._addBox(1.64, 0.28, 0.11, this._mats.darkTeak, 0, Y1 + h1 - 0.14, 1.88, false);
    this._addBox(0.07, h1 - 0.01, 0.11, this._mats.darkMetal, -0.78, mid1, 1.88, false);
    this._addBox(0.07, h1 - 0.01, 0.11, this._mats.darkMetal, 0.78, mid1, 1.88, false);
    this._addSlidingWeatherDoor('door_cockpit', 'Aft Weather Door', 0, Y1, 1.88, 1.48, h1 - 0.28);

    // r27 (owner #8) + r27c (+20% wider): Low visual teak toe-coaming lip only + non-trap step-onto-stair rule in player.js
    this._addBox(1.02, 0.032, 0.032, this._mats.darkTeak, 0.30, Y1 + 0.016, -1.07, false);
    this._addBox(0.032, 0.032, 0.55, this._mats.darkTeak, 0.80, Y1 + 0.016, -1.345, false);
    this._addInteractable('saloon_stairs_down', 'ladder', 'E: Walk / Go Downstairs to Below Deck', -0.32, Y1 + 0.85, -1.345, 1.5, { dir: 'toHull' });

    // Built-in Port-Aft Pantry/Storage Locker anchoring Staircase #2 flush against port hull wall (X: -2.18..-1.60, Z: +0.62..+1.80)
    this._addBox(0.56, 1.42, 1.18, this._mats.darkTeak, -1.89, Y1 + 0.71, 1.21, true);
    this._registerFurniture('port_aft_pantry', -2.18, -1.60, Y1, Y1 + 1.46, 0.62, 1.80);
    this._addBox(0.58, 0.04, 1.20, this._mats.teakFloor, -1.89, Y1 + 1.44, 1.21, false);

    // REAL WALKABLE TEAK STAIRCASE #2: Main Deck (2.55) -> Open-Air Bridge (4.65)
    // r27c: +20% wider (X: -1.58..-1.05, Z: +0.80 -> +1.66), flush to port pantry wall, wall grab handle!
    const steps2 = 8;
    for (let i = 0; i < steps2; i++) {
      const f = (i + 0.5) / steps2;
      const sy = THREE.MathUtils.lerp(Y1, Y2, f);
      const sz = THREE.MathUtils.lerp(0.80, 1.66, f);
      this._addBox(0.44, 0.036, 0.125, this._mats.darkTeak, -1.315, sy, sz, false);
      this._addBox(0.42, 0.010, 0.018, this._mats.brass, -1.315, sy + 0.024, sz - 0.056, false);
    }
    for (const sx of [-1.55, -1.08]) {
      const str = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.10, 2.26), this._mats.darkTeak);
      str.position.set(sx, (Y1 + Y2) * 0.5, 1.23);
      str.rotation.x = -Math.atan2(Y2 - Y1, 0.86);
      this.group.add(str);
    }
    // Small brass wall grab handle mounted on port pantry wall beside Staircase #2 (owner #8)
    const grab2 = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.35, 8), this._mats.brass);
    grab2.position.set(-1.585, (Y1 + Y2) * 0.5 + 0.65, 1.23);
    grab2.rotation.x = Math.PI / 2 - Math.atan2(Y2 - Y1, 0.86);
    this.group.add(grab2);
    this._addInteractable('ladder_up', 'ladder', 'E: Walk / Climb Up to Open-Air Bridge', -1.315, Y1 + 0.95, 0.66, 1.5, { dir: 'up' });

    // =========================================================================
    // LEVEL 2: ROOFLESS OPEN-AIR BRIDGE & FLYBRIDGE (Y2 = 4.65 — NO ROOF SLAB!)
    // =========================================================================
    // Continuous slatted teak open-air deck WITH +20% WIDER STAIRWELL HOLE #2 (X: -1.60..-1.03, Z: +0.62..+1.68)
    this._addFloorWithHole(-1.62, 1.62, -1.50, 3.00, -1.60, -1.03, 0.62, 1.68, 4.625, 0.05, this._mats.teakFloor);

    // r27 (owner #1) + r27c: WEATHERPROOF HINGED BRIDGE STAIR HATCH / DOOR (scaled to +20% wider stairwell!)
    // Hinged along port edge X=-1.59 so when OPEN it swings UP 93° against the port bulwark — never blocks stair walk!
    const hatchPivot = new THREE.Group();
    hatchPivot.position.set(-1.59, Y2 + 0.025, 1.15);
    hatchPivot.userData.noMerge = true;
    const hatchPanelMat = new THREE.MeshStandardMaterial({ color: 0xf0ece3, roughness: 0.38, metalness: 0.12 });
    const hatchLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.59, 0.055, 1.08), hatchPanelMat);
    hatchLeaf.position.set(0.295, 0.028, 0);
    hatchPivot.add(hatchLeaf);
    const hatchGasket = new THREE.Mesh(new THREE.BoxGeometry(0.61, 0.016, 1.10), this._mats.darkMetal);
    hatchGasket.position.set(0.295, 0.004, 0);
    hatchPivot.add(hatchGasket);
    const hatchWindow = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.062, 0.42), this._mats.darkTeak);
    hatchWindow.position.set(0.295, 0.032, 0);
    hatchPivot.add(hatchWindow);
    const hatchHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.16, 8), this._mats.brass);
    hatchHandle.rotation.x = Math.PI / 2;
    hatchHandle.position.set(0.51, 0.072, 0);
    hatchPivot.add(hatchHandle);
    const hatchHandleIn = hatchHandle.clone();
    hatchHandleIn.position.y = -0.022;
    hatchPivot.add(hatchHandleIn);
    this.group.add(hatchPivot);

    const hatchCol = {
      minX: -1.60, maxX: -1.01,
      minY: Y2 - 0.15, maxY: Y2 + 0.35,
      minZ: 0.60, maxZ: 1.70,
      active: false, // starts open when exploring; press E to seal weatherproof!
    };
    this.colliders.push(hatchCol);
    this.doors.door_bridge_hatch = {
      kind: 'hatch',
      pivot: hatchPivot,
      collider: hatchCol,
      open: true,
      rotClosed: 0,
      rotOpen: 1.62, // ~93 degrees straight up against port railing — 100% clear of stairs!
      curRot: 1.62,
    };
    hatchPivot.rotation.z = 1.62;
    // Interactable from BOTH Bridge deck (floor 2) AND Main Saloon top of stairs (floor 1)!
    this._addInteractable(
      'int_bridge_hatch_top', 'door',
      () => (this.doors.door_bridge_hatch.open ? 'E: Close Weatherproof Bridge Hatch' : 'E: Open Weatherproof Bridge Hatch'),
      -1.20, Y2 + 0.62, 1.15, 2.0, { name: 'door_bridge_hatch' }
    );
    this._addInteractable(
      'int_bridge_hatch_bot', 'door',
      () => (this.doors.door_bridge_hatch.open ? 'E: Close Weatherproof Bridge Hatch' : 'E: Open Weatherproof Bridge Hatch'),
      -1.315, Y1 + 1.55, 1.15, 2.1, { name: 'door_bridge_hatch' }
    );
    this._addInteractable('ladder_down', 'ladder', 'E: Walk / Go Downstairs to Main Saloon', -1.315, Y2 + 0.85, 1.80, 1.5, { dir: 'down' });

    // FULL 0.96m Perimeter Safety Railings + Tinted Wind-Dodgers (glass offset 18mm inward so zero z-fighting with posts!)
    this._addInteriorRailing(-1.60, -0.15, -1.60, 2.98, Y2, 0.96, 4);
    this._addInteriorRailing(1.60, -0.15, 1.60, 2.98, Y2, 0.96, 4);
    this._addInteriorRailing(-1.60, 2.98, 1.60, 2.98, Y2, 0.96, 3);
    this._addBox(0.024, 0.74, 3.06, this._mats.glassPane, -1.58, Y2 + 0.42, 1.42, false);
    this._addBox(0.024, 0.74, 3.06, this._mats.glassPane, 1.58, Y2 + 0.42, 1.42, false);
    this._addBox(3.12, 0.74, 0.024, this._mats.glassPane, 0, Y2 + 0.42, 2.96, false);
  }

  _buildBelowDeckRooms() {
    const Y = LOWER_FLOOR_Y;
    const artOcean = makePaintingTex('#1d4b6e', '#f0a66c', '#14384f', '#fff3c4');
    const artCoast = makePaintingTex('#3a6b8c', '#c8dce8', '#22526b', '#fff8d6');

    // =========================================================================
    // 1. PORT MASTER BEDROOM (X: -2.18..-0.53, Z: -1.62..+0.57)
    // r27c: Proper ~2.0m long double berth flush against port hull wall (X: -2.18..-1.08, Z: -1.60..+0.38)
    // with 0.55m clear walkway on starboard side (X: -1.08..-0.53); door opens cleanly at Z:0.00..+0.54 (0 overlap!)
    // =========================================================================
    this._addBox(0.44, 0.016, 1.48, this._mats.navyRug, -0.80, Y + 0.014, -0.35, false);

    // Built-in ~2.0m long double berth: X = -2.18 .. -1.08 (w=1.10m), Z = -1.60 .. +0.38 (d=1.98m)
    const bx = -1.63, bz = -0.61, bw = 1.10, bd = 1.98;
    this._addBox(bw, 0.30, bd, this._mats.darkTeak, bx, Y + 0.16, bz, true);
    this._registerFurniture('master_bed', bx - bw * 0.5, bx + bw * 0.5, Y, Y + 0.85, bz - bd * 0.5, bz + bd * 0.5);
    // Recessed plinth base & 2 under-bed storage drawers facing the starboard walkway (+X)
    this._addBox(bw - 0.04, 0.05, bd - 0.04, this._mats.darkMetal, bx, Y + 0.025, bz, false);
    for (const dz of [-0.46, 0.46]) {
      this._addBox(0.022, 0.18, 0.72, this._mats.teakFloor, bx + bw * 0.5 + 0.012, Y + 0.16, bz + dz, false);
      const pull = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 8), this._mats.brass);
      pull.rotation.x = Math.PI / 2;
      pull.position.set(bx + bw * 0.5 + 0.032, Y + 0.17, bz + dz);
      this.group.add(pull);
    }
    // Slatted timber headboard against forward bulkhead (Z = -1.58)
    this._addBox(bw - 0.02, 0.05, 0.06, this._mats.darkTeak, bx, Y + 0.96, -1.58, false);
    this._addBox(bw - 0.02, 0.05, 0.06, this._mats.darkTeak, bx, Y + 0.52, -1.58, false);
    for (let s = 0; s < 6; s++) {
      this._addBox(0.055, 0.43, 0.036, this._mats.teakFloor, bx - 0.45 + s * 0.18, Y + 0.74, -1.58, false);
    }
    // Plush 2.0m mattress + rounded foot bolster + quilted sage duvet + folded sheet + plaid throw
    this._addBox(bw - 0.01, 0.16, bd - 0.04, this._mats.creamFabric, bx, Y + 0.39, bz, false);
    const matEdge = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, bw - 0.14, 6, 10), this._mats.creamFabric);
    matEdge.rotation.z = Math.PI / 2;
    matEdge.position.set(bx, Y + 0.39, bz + bd * 0.5 - 0.02);
    this.group.add(matEdge);
    this._addBox(bw - 0.02, 0.11, 1.44, this._mats.sageQuilt, bx, Y + 0.535, bz + 0.27, false);
    this._addBox(bw - 0.01, 0.036, 0.20, this._mats.creamFabric, bx, Y + 0.568, bz - 0.42, false);
    this._addBox(bw - 0.01, 0.032, 0.48, this._mats.plaidThrow, bx, Y + 0.614, bz + 0.73, false);
    // 2 plump rounded double pillows + accent cushion against the headboard
    for (const px of [bx - 0.27, bx + 0.27]) {
      const pil = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 8), this._mats.creamFabric);
      pil.scale.set(1.12, 0.42, 0.78);
      pil.position.set(px, Y + 0.54, -1.40);
      this.group.add(pil);
    }
    const accentPil = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), this._mats.terracottaFabric);
    accentPil.scale.set(1.15, 0.45, 0.62);
    accentPil.position.set(bx, Y + 0.57, -1.20);
    this.group.add(accentPil);

    // r27c (owner #2): Rusty's round dog bed (plush cushion + bolstered rim) at the foot of the master bed on top of the duvet!
    const dogBedX = bx;
    const dogBedZ = 0.08;
    const dogBedBaseY = Y + 0.630;
    const dogBedCushion = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.25, 0.055, 20), this._mats.creamFabric);
    dogBedCushion.position.set(dogBedX, dogBedBaseY + 0.0275, dogBedZ);
    this.group.add(dogBedCushion);
    const dogBedRim = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.058, 12, 24), this._mats.terracottaFabric);
    dogBedRim.rotation.x = Math.PI / 2;
    dogBedRim.scale.set(1.0, 1.0, 0.85);
    dogBedRim.position.set(dogBedX, dogBedBaseY + 0.058, dogBedZ);
    this.group.add(dogBedRim);
    // Single source of truth for Rusty's lying position on top of his cushion
    this.rustyBedPos = { x: dogBedX, y: dogBedBaseY + 0.055, z: dogBedZ };

    this._addInteractable('bed_master', 'bed', 'E: Rest / Sleep in Master Bedroom', -1.08, Y + 0.68, -0.25, 2.0, { bed: 'master' });

    this.restBlanketMesh = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.07, 0.90), this._mats.sageQuilt);
    this.restBlanketMesh.position.set(bx, Y + 0.63, -0.68);
    this.restBlanketMesh.visible = false;
    this.restBlanketMesh.userData.noMerge = true;
    this.group.add(this.restBlanketMesh);

    // Compact Marine Bedside Locker Wardrobe in forward-starboard corner (X: -0.93..-0.55, Z: -1.60..-1.26 — clear of walkway & door!)
    const wx = -0.74, wz = -1.43;
    this._addBox(0.38, 1.42, 0.34, this._mats.darkTeak, wx, Y + 0.75, wz, true);
    this._registerFurniture('bedroom_wardrobe', wx - 0.19, wx + 0.19, Y, Y + 1.50, wz - 0.17, wz + 0.17);
    this._addBox(0.36, 0.05, 0.32, this._mats.darkMetal, wx, Y + 0.025, wz, false);
    this._addBox(0.42, 0.045, 0.38, this._mats.teakFloor, wx, Y + 1.48, wz, false);
    for (const dx of [-0.08, 0.08]) {
      this._addBox(0.14, 1.24, 0.022, this._mats.teakFloor, wx + dx, Y + 0.75, wz + 0.18, false);
      const hdl = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 8), this._mats.brass);
      hdl.position.set(wx + dx * 0.35, Y + 0.80, wz + 0.20);
      this.group.add(hdl);
    }
    this._addBox(0.014, 1.26, 0.012, this._mats.darkMetal, wx, Y + 0.75, wz + 0.19, false);
    this._addMug(wx, Y + 1.50, wz + 0.02, 0x2c6373);
    this._addFramedArt(-0.54, Y + 1.18, -0.62, 0.56, 0.38, Math.PI / 2, artOcean);
    this._addFramedArt(-0.46, Y + 1.22, -0.92, 0.50, 0.36, -Math.PI / 2, artCoast); // hallway nautical art
    this._addInteractable('suit_rack', 'suit_rack', 'E: Change Weather Gear / Marine Suit', -0.74, Y + 0.95, -1.10, 1.7);

    // =========================================================================
    // 2. PORT AFT EN-SUITE WET ROOM (X: -2.18..-0.53, Z: +0.63..+1.82 — door opens cleanly at Z:+0.69..+1.23)
    // =========================================================================
    this._addBox(1.62, 0.020, 1.18, this._mats.tile, -1.36, Y + 0.020, 1.22, false);

    // Detailed Sculpted Marine Toilet (X: -2.14..-1.66, Z: +0.76..+1.16)
    const tx = -1.90, tz = 0.96;
    this._registerFurniture('marine_toilet', -2.16, -1.64, Y, Y + 0.78, 0.76, 1.16);
    const tBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.24, 14), this._mats.porcelain);
    tBase.position.set(tx + 0.04, Y + 0.13, tz);
    this.group.add(tBase);
    const tBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.12, 0.18, 16), this._mats.porcelain);
    tBowl.position.set(tx + 0.06, Y + 0.32, tz);
    this.group.add(tBowl);
    const tRim = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.026, 10, 20), this._mats.darkTeak);
    tRim.rotation.x = Math.PI / 2;
    tRim.position.set(tx + 0.06, Y + 0.42, tz);
    this.group.add(tRim);
    // Rear cistern with bevelled lid & chrome flush button
    this._addBox(0.16, 0.38, 0.34, this._mats.porcelain, -2.09, Y + 0.56, tz, true);
    this._addBox(0.18, 0.035, 0.36, this._mats.porcelain, -2.09, Y + 0.76, tz, false);
    const flushBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.018, 12), this._mats.chrome);
    flushBtn.position.set(-2.09, Y + 0.785, tz);
    this.group.add(flushBtn);
    // Toilet roll holder on forward wall
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.10, 12), this._mats.creamFabric);
    roll.rotation.z = Math.PI / 2;
    roll.position.set(-1.72, Y + 0.56, 0.78);
    this.group.add(roll);
    this._addInteractable('marine_toilet', 'toilet', 'E: Use Marine Head (Toilet)', -1.56, Y + 0.58, 0.96, 1.7);

    // Detailed Rainfall Shower (X: -2.16..-1.56, Z: +1.22..+1.80)
    this._addBox(0.60, 0.055, 0.58, this._mats.darkTeak, -1.86, Y + 0.048, 1.51, false);
    const drain = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.01, 12), this._mats.chrome);
    drain.position.set(-1.86, Y + 0.078, 1.51);
    this.group.add(drain);
    // Framed glass shower partition + chrome vertical bar + hinges
    this._addBox(0.60, 1.52, 0.025, this._mats.glassPane, -1.86, Y + 0.84, 1.22, false);
    this._addBox(0.62, 0.035, 0.04, this._mats.chrome, -1.86, Y + 1.60, 1.22, false);
    this._addBox(0.035, 1.56, 0.04, this._mats.chrome, -1.56, Y + 0.84, 1.22, false);
    this._registerFurniture('wetroom_shower_screen', -2.16, -1.54, Y, Y + 1.62, 1.20, 1.80);
    // Brass riser rail, thermostatic mixer bar with dual knobs, rainfall head, corner soap caddy
    const sPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.48, 10), this._mats.brass);
    sPipe.position.set(-2.12, Y + 0.86, 1.52);
    this.group.add(sPipe);
    const mixer = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 10), this._mats.brass);
    mixer.rotation.x = Math.PI / 2;
    mixer.position.set(-2.10, Y + 0.92, 1.52);
    this.group.add(mixer);
    const sArm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 8), this._mats.brass);
    sArm.rotation.z = Math.PI / 2;
    sArm.position.set(-2.00, Y + 1.58, 1.52);
    this.group.add(sArm);
    const sHead = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.04, 0.04, 16), this._mats.brass);
    sHead.position.set(-1.88, Y + 1.55, 1.52);
    this.group.add(sHead);
    // Soap shelf & bottles
    this._addBox(0.12, 0.018, 0.24, this._mats.chrome, -2.09, Y + 1.08, 1.68, false);
    const soap1 = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.11, 10), new THREE.MeshStandardMaterial({ color: 0x2c6373, roughness: 0.35 }));
    soap1.position.set(-2.09, Y + 1.14, 1.64);
    this.group.add(soap1);

    // Detailed Vanity Cabinet + Basin + Faucet + Framed Mirror (aft wall X: -1.46..-0.96, Z: +1.50..+1.80 — clear of open door!)
    const vx = -1.21, vz = 1.65;
    this._addBox(0.50, 0.68, 0.30, this._mats.darkTeak, vx, Y + 0.36, vz, true);
    this._registerFurniture('wetroom_vanity', vx - 0.25, vx + 0.25, Y, Y + 0.85, vz - 0.15, vz + 0.15);
    this._addBox(0.54, 0.04, 0.34, this._mats.counterStone, vx, Y + 0.72, vz, false);
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.11, 0.08, 16), this._mats.porcelain);
    basin.position.set(vx, Y + 0.77, vz);
    this.group.add(basin);
    const vFaucet = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.009, 8, 14, Math.PI), this._mats.brass);
    vFaucet.rotation.y = Math.PI / 2;
    vFaucet.position.set(vx, Y + 0.84, vz + 0.10);
    this.group.add(vFaucet);
    // Framed mirror on aft wall (8mm offset from frame to avoid z-fighting)
    this._addBox(0.46, 0.56, 0.028, this._mats.darkTeak, vx, Y + 1.24, 1.79, false);
    this._addBox(0.40, 0.50, 0.014, this._mats.chrome, vx, Y + 1.24, 1.768, false);
    this._addPottedPlant(vx + 0.18, Y + 0.74, vz, 0.55);
    this._addInteractable('marine_shower', 'shower', 'E: Take Warm Freshwater Shower', -1.42, Y + 0.95, 1.38, 1.7);
    for (let i = 0; i < 8; i++) {
      const sp = makePuffSprite(0xffffff, 0.44, 0);
      sp.position.set(-1.86 + (Math.random() - 0.5) * 0.3, Y + 0.6 + Math.random() * 0.8, 1.51 + (Math.random() - 0.5) * 0.3);
      sp.visible = false;
      sp.userData.noMerge = true;
      this.group.add(sp);
      this.showerSteam.push(sp);
    }

    // =========================================================================
    // 3. STARBOARD STORAGE & PROVISIONS ROOM (X: +0.53..+2.18, Z: -0.57..+1.82)
    // Door opens to X: +0.50..+1.16, Z: +0.11..+0.77 -> clear walkway 1.20m (>= 0.8m)!
    // Months-long voyage provisions: shelving + fiddle rails, labelled crates/sacks,
    // chest freezer, fresh-water reserve tank + jerry cans, fuel/oil cans, spare parts bins,
    // rope coils, toolboxes, first-aid cabinet, cargo straps.
    // =========================================================================
    const deckMatTex = makeHerringboneCarpetTex('#39414a', '#2c333b', 5, 5);
    const storageMat = new THREE.MeshStandardMaterial({
      map: deckMatTex, roughness: 0.88, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    this._addBox(1.56, 0.014, 2.28, storageMat, 1.36, Y + 0.014, 0.62, false);

    // A. FLOOR-TO-CEILING TEAK PROVISION SHELVING WITH BRASS FIDDLE RAILS (Starboard wall X: +1.82..+2.16, Z: -0.46..+1.18)
    const shX = 1.99, shZ0 = -0.46, shZ1 = 1.18, shLen = shZ1 - shZ0, shMidZ = (shZ0 + shZ1) * 0.5;
    this._registerFurniture('storage_shelving', 1.80, 2.18, Y, Y + 1.78, shZ0, shZ1);
    // Thin back panel strictly behind shelves (X=+2.165) + invisible solid collider (zero z-fighting with uprights/shelves!)
    this._addBox(0.024, 1.74, shLen, this._mats.darkTeak, shX + 0.17, Y + 0.87, shMidZ, false);
    this.colliders.push({ minX: 1.80, maxX: 2.18, minY: Y, maxY: Y + 1.78, minZ: shZ0, maxZ: shZ1, active: true });
    // Vertical uprights
    for (const uz of [shZ0 + 0.02, shMidZ, shZ1 - 0.02]) {
      this._addBox(0.30, 1.74, 0.04, this._mats.darkTeak, shX - 0.01, Y + 0.87, uz, false);
    }
    // 4 horizontal shelves + brass sea-fiddle retention rails
    const shelfYs = [0.08, 0.54, 1.00, 1.44];
    for (const sy of shelfYs) {
      this._addBox(0.30, 0.032, shLen - 0.04, this._mats.teakFloor, shX - 0.01, Y + sy, shMidZ, false);
      const fiddle = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, shLen - 0.04, 8), this._mats.brass);
      fiddle.rotation.x = Math.PI / 2;
      fiddle.position.set(shX - 0.155, Y + sy + 0.055, shMidZ);
      this.group.add(fiddle);
    }

    // Labelled wooden provision crates & burlap sacks (RICE, FLOUR, TINS)
    const crateMat = new THREE.MeshStandardMaterial({ color: 0xb68952, roughness: 0.84 });
    const sackMat = new THREE.MeshStandardMaterial({ color: 0xcbb799, roughness: 0.94 });
    const riceLabel = new THREE.MeshStandardMaterial({ map: makeCrateLabelTex('RICE', '#e7d9bf', '#3b2818', '25 KG'), roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 });
    const flourLabel = new THREE.MeshStandardMaterial({ map: makeCrateLabelTex('FLOUR', '#efe6d5', '#3b2818', '20 KG'), roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 });
    const tinsLabel = new THREE.MeshStandardMaterial({ map: makeCrateLabelTex('TINS', '#d4a359', '#2b1d12', 'RATIONS'), roughness: 0.68, polygonOffset: true, polygonOffsetFactor: -2 });
    const partsLabel = new THREE.MeshStandardMaterial({ map: makeCrateLabelTex('PARTS', '#1e3a5f', '#e2e8f0', 'SPARES'), roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 });

    // Tier 0 (floor shelf Y+0.10): Burlap sacks (RICE & FLOUR) + Fuel/Oil cans
    for (let i = 0; i < 2; i++) {
      const sz = -0.24 + i * 0.34;
      const sack = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.16, 6, 10), sackMat);
      sack.position.set(shX - 0.01, Y + 0.25, sz);
      this.group.add(sack);
      const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.09), i === 0 ? riceLabel : flourLabel);
      tag.rotation.y = -Math.PI / 2;
      tag.position.set(shX - 0.125, Y + 0.26, sz);
      this.group.add(tag);
    }
    // Red & yellow marine fuel/oil jerry cans on lower shelf
    const fuelRedMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.42, metalness: 0.22 });
    const oilYelMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.42, metalness: 0.18 });
    for (let i = 0; i < 3; i++) {
      const jz = 0.48 + i * 0.24;
      const jm = i === 2 ? oilYelMat : fuelRedMat;
      this._addBox(0.22, 0.30, 0.14, jm, shX - 0.01, Y + 0.25, jz, false);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.035, 8), this._mats.darkMetal);
      cap.position.set(shX - 0.05, Y + 0.42, jz - 0.03);
      this.group.add(cap);
      const hdl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.022, 0.03), jm);
      hdl.position.set(shX + 0.02, Y + 0.415, jz + 0.02);
      this.group.add(hdl);
    }

    // Tier 1 (Y+0.56): Labelled Provision Crates (TINS / RATIONS) + Spare Parts Bins
    for (let i = 0; i < 2; i++) {
      const cz = -0.22 + i * 0.42;
      this._addBox(0.26, 0.28, 0.34, crateMat, shX - 0.01, Y + 0.70, cz, false);
      const lbl = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.12), tinsLabel);
      lbl.rotation.y = -Math.PI / 2;
      lbl.position.set(shX - 0.145, Y + 0.71, cz);
      this.group.add(lbl);
    }
    const binMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.45, metalness: 0.12 });
    for (let i = 0; i < 2; i++) {
      const bz = 0.62 + i * 0.34;
      this._addBox(0.26, 0.24, 0.28, binMat, shX - 0.01, Y + 0.68, bz, false);
      const lbl = new THREE.Mesh(new THREE.PlaneGeometry(0.20, 0.10), partsLabel);
      lbl.rotation.y = -Math.PI / 2;
      lbl.position.set(shX - 0.145, Y + 0.69, bz);
      this.group.add(lbl);
    }

    // Tier 2 (Y+1.02): Tinned goods stack + Coiled Marine Rope + Cargo Securing Straps
    const tinMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.32, metalness: 0.78 });
    for (let t = 0; t < 4; t++) {
      const tin = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.11, 10), tinMat);
      tin.position.set(shX - 0.02, Y + 1.075, -0.32 + t * 0.12);
      this.group.add(tin);
    }
    this._addBox(0.24, 0.26, 0.36, crateMat, shX - 0.01, Y + 1.15, 0.36, false);
    const ropeMat = new THREE.MeshStandardMaterial({ color: 0xd6c29f, roughness: 0.92 });
    for (let r = 0; r < 3; r++) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.024, 8, 16), ropeMat);
      coil.rotation.x = Math.PI / 2;
      coil.position.set(shX - 0.02, Y + 1.045 + r * 0.046, 0.90);
      this.group.add(coil);
    }
    // Criss-cross dark webbing cargo straps securing shelves in heavy seas
    const strapMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
    for (const ang of [0.35, -0.35]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.028, shLen * 0.92), strapMat);
      strap.position.set(shX - 0.172, Y + 1.24, shMidZ);
      strap.rotation.x = ang;
      this.group.add(strap);
    }

    // Tier 3 (top shelf Y+1.46): Extra dry-store crates
    for (const cz of [-0.18, 0.35, 0.88]) {
      this._addBox(0.24, 0.24, 0.34, crateMat, shX - 0.01, Y + 1.58, cz, false);
    }

    // B. CHEST FREEZER against Aft Bulkhead (X: +0.62..+1.40, Z: +1.34..+1.80)
    const fx = 1.01, fz = 1.57;
    const freezerMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.28, metalness: 0.25 });
    this._addBox(0.78, 0.72, 0.46, freezerMat, fx, Y + 0.38, fz, true);
    this._registerFurniture('storage_freezer', fx - 0.40, fx + 0.40, Y, Y + 0.80, fz - 0.24, fz + 0.24);
    this._addBox(0.80, 0.06, 0.48, freezerMat, fx, Y + 0.76, fz, false); // insulated hinged lid
    this._addBox(0.79, 0.012, 0.47, this._mats.darkMetal, fx, Y + 0.725, fz, false); // rubber gasket seam
    const frHdl = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.24, 8), this._mats.chrome);
    frHdl.rotation.z = Math.PI / 2;
    frHdl.position.set(fx, Y + 0.76, fz - 0.255);
    this.group.add(frHdl);
    const frLed = new THREE.Mesh(new THREE.SphereGeometry(0.010, 6, 6), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    frLed.position.set(fx + 0.30, Y + 0.64, fz - 0.236);
    this.group.add(frLed);
    this._addInteractable('provisions_freezer', 'provisions_food', 'E: Restock Food from Chest Freezer (+Food)', fx, Y + 0.82, fz - 0.34, 1.8);

    // C. BIG FRESH-WATER RESERVE TANK + BLUE WATER JERRY CANS (Aft-Starboard corner X: +1.52..+2.14, Z: +1.28..+1.80)
    const wtx = 1.84, wtz = 1.54;
    this._registerFurniture('storage_water_tank', 1.50, 2.16, Y, Y + 1.25, 1.26, 1.82);
    const wtCradle = this._addBox(0.56, 0.14, 0.50, this._mats.darkMetal, wtx, Y + 0.07, wtz, true);
    void wtCradle;
    const wtShellMat = new THREE.MeshPhysicalMaterial({ color: 0xdbeeff, transparent: true, opacity: 0.42, roughness: 0.16, metalness: 0.08, clearcoat: 0.6 });
    const wtTank = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.92, 20), wtShellMat);
    wtTank.position.set(wtx, Y + 0.60, wtz);
    this.group.add(wtTank);
    const wtFill = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.80, 18), new THREE.MeshPhysicalMaterial({ color: 0x1d82e0, transparent: true, opacity: 0.76, roughness: 0.14 }));
    wtFill.position.set(wtx, Y + 0.56, wtz);
    this.group.add(wtFill);
    for (const ry of [0.34, 0.62, 0.88]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.011, 8, 22), this._mats.chrome);
      band.rotation.x = Math.PI / 2;
      band.position.set(wtx, Y + ry, wtz);
      this.group.add(band);
    }
    const wtCap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 12), new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.4 }));
    wtCap.position.set(wtx, Y + 1.09, wtz);
    this.group.add(wtCap);
    // Brass outlet valve facing walkway
    const wtValve = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.10, 8), this._mats.brass);
    wtValve.rotation.x = Math.PI / 2;
    wtValve.position.set(wtx, Y + 0.28, wtz - 0.27);
    this.group.add(wtValve);
    // 2 Blue Water Jerry Cans tucked next to tank
    const jerryBlueMat = new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.42, metalness: 0.1 });
    for (const jx of [1.56, 1.72]) {
      this._addBox(0.13, 0.30, 0.22, jerryBlueMat, jx, Y + 0.16, 1.32, false);
      const jCap = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.03, 8), this._mats.porcelain);
      jCap.position.set(jx, Y + 0.325, 1.26);
      this.group.add(jCap);
    }
    this._addInteractable('provisions_water', 'provisions_water', 'E: Refill Fresh Water from Reserve Tank (+Water)', wtx - 0.20, Y + 0.72, 1.14, 1.8);

    // D. FORWARD BULKHEAD: TOOLBOXES + SPARE PARTS BENCH + WALL FIRST-AID CABINET (Z: -0.56..-0.22)
    const tbx = 1.26, tbz = -0.39;
    this._addBox(0.76, 0.42, 0.32, this._mats.darkTeak, tbx, Y + 0.21, tbz, true);
    this._registerFurniture('storage_tool_bench', tbx - 0.39, tbx + 0.39, Y, Y + 0.72, tbz - 0.17, tbz + 0.17);
    // Red steel toolbox + green spare parts chest on top
    this._addBox(0.32, 0.16, 0.20, new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.38, metalness: 0.35 }), tbx - 0.18, Y + 0.50, tbz, false);
    this._addBox(0.30, 0.16, 0.22, new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.55, metalness: 0.2 }), tbx + 0.18, Y + 0.50, tbz, false);
    this._addInteractable('provisions_parts', 'provisions_parts', 'E: Grab Spare Parts & Tools (+Parts)', tbx, Y + 0.60, tbz + 0.28, 1.8);

    // Wall-mounted First-Aid Cabinet on forward bulkhead (Z = -0.55, facing +Z; cross bars offset 4mm to prevent z-fighting!)
    this._addBox(0.36, 0.38, 0.12, this._mats.porcelain, tbx, Y + 1.22, -0.52, false);
    const crossMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
    this._addBox(0.048, 0.16, 0.012, crossMat, tbx, Y + 1.22, -0.454, false);
    this._addBox(0.16, 0.048, 0.012, crossMat, tbx, Y + 1.22, -0.449, false);
    this._addInteractable('provisions_meds', 'provisions_meds', 'E: Take Medical Supplies from First-Aid Cabinet (+Meds)', tbx, Y + 1.15, -0.25, 1.8);
  }

  _buildMainDeckGalleyAndSaloon() {
    const Y = UPPER_FLOOR_Y;

    // Accent navy woven rug in the open central saloon walkway (5mm clear of carpet, polygonOffset)
    this._addBox(1.48, 0.014, 1.58, this._mats.navyRug, 0.12, Y + 0.014, 0.35, false);

    // =========================================================================
    // PORT STRAIGHT MARINE GALLEY (X: -2.18..-1.56, Z: -1.56..+0.34)
    // Leaves 1.10m clear walkway beside Staircase #1 and clean access to Staircase #2!
    // =========================================================================
    this._addBox(0.60, 0.82, 1.88, this._mats.darkTeak, -1.88, Y + 0.43, -0.61, true);
    this._registerFurniture('galley_cabinet', -2.18, -1.56, Y, Y + 0.90, -1.56, 0.34);
    this._addBox(0.56, 0.05, 1.84, this._mats.darkMetal, -1.88, Y + 0.025, -0.61, false); // toe-kick plinth
    this._addBox(0.66, 0.05, 1.94, this._mats.counterStone, -1.86, Y + 0.865, -0.61, false);
    // Raised timber marine fiddle-rail along counter edge
    this._addBox(0.025, 0.025, 1.92, this._mats.darkTeak, -1.54, Y + 0.90, -0.61, false);

    // Detailed 2-Burner Marine Stove + Oven Door + Knobs + Kettle & Copper Saucepan (Z = -1.20)
    const stX = -1.84, stZ = -1.20;
    this._addBox(0.46, 0.035, 0.50, this._mats.chrome, stX, Y + 0.905, stZ, false); // recessed stainless hob tray
    for (const bz of [stZ - 0.13, stZ + 0.13]) {
      const grate = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.010, 8, 16), this._mats.darkMetal);
      grate.rotation.x = Math.PI / 2;
      grate.position.set(stX, Y + 0.935, bz);
      this.group.add(grate);
      const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.018, 12), this._mats.brass);
      burner.position.set(stX, Y + 0.93, bz);
      this.group.add(burner);
    }
    // Stove front control panel + 3 rotary knobs + oven door with glass window & chrome handle
    this._addBox(0.025, 0.10, 0.50, this._mats.darkMetal, -1.57, Y + 0.78, stZ, false);
    for (let k = -1; k <= 1; k++) {
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.020, 0.022, 10), this._mats.chrome);
      knob.rotation.z = Math.PI / 2;
      knob.position.set(-1.55, Y + 0.78, stZ + k * 0.12);
      this.group.add(knob);
    }
    this._addBox(0.024, 0.50, 0.46, this._mats.chrome, -1.568, Y + 0.44, stZ, false);
    this._addBox(0.016, 0.28, 0.34, this._mats.darkMetal, -1.548, Y + 0.46, stZ, false); // oven glass window (+8mm proud, zero z-fighting)
    const ovenHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.36, 8), this._mats.brass);
    ovenHandle.rotation.x = Math.PI / 2;
    ovenHandle.position.set(-1.53, Y + 0.65, stZ);
    this.group.add(ovenHandle);
    // Detailed brass kettle (body + lid knob + spout + curved handle)
    const kettle = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.084, 0.115, 14), this._mats.brass);
    kettle.position.set(stX, Y + 1.00, stZ - 0.13);
    this.group.add(kettle);
    const kLid = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), this._mats.darkTeak);
    kLid.position.set(stX, Y + 1.068, stZ - 0.13);
    this.group.add(kLid);
    const kHandle = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.008, 6, 12, Math.PI), this._mats.darkMetal);
    kHandle.position.set(stX, Y + 1.05, stZ - 0.13);
    this.group.add(kHandle);
    // Detailed copper saucepan with long handle
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.080, 0.095, 14), this._mats.copper);
    pot.position.set(stX, Y + 0.99, stZ + 0.13);
    this.group.add(pot);
    const pHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.15, 8), this._mats.brass);
    pHandle.rotation.z = Math.PI / 2;
    pHandle.position.set(stX + 0.14, Y + 1.01, stZ + 0.13);
    this.group.add(pHandle);
    this._addInteractable('galley_stove', 'cook', 'E: Cook Hot Meal on Galley Stove', -1.35, Y + 0.98, stZ, 1.8);

    // Stainless Recessed Sink + Gooseneck Brass Faucet + Side Lever (Z = -0.58)
    this._addBox(0.38, 0.026, 0.42, this._mats.chrome, -1.84, Y + 0.903, -0.58, false);
    this._addBox(0.32, 0.016, 0.36, this._mats.darkMetal, -1.84, Y + 0.916, -0.58, false);
    const faucetBase = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.12, 10), this._mats.brass);
    faucetBase.position.set(-2.06, Y + 0.96, -0.58);
    this.group.add(faucetBase);
    const faucet = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.011, 8, 14, Math.PI), this._mats.brass);
    faucet.position.set(-1.99, Y + 1.02, -0.58);
    this.group.add(faucet);
    this._addInteractable('galley_water', 'water', 'E: Drink Fresh Water (Watermaker)', -1.35, Y + 0.98, -0.58, 1.8);

    // Detailed Marine Fridge (upper freezer + lower door, bevelled trim, gasket seam, brushed chrome handles, bottom grille, LED)
    const frZ = 0.04;
    const fridgeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.24, metalness: 0.72 });
    this._addBox(0.50, 0.76, 0.50, fridgeMat, -1.82, Y + 0.43, frZ, false);
    // Upper freezer door & lower fridge door with visible gasket seam (+12mm offset to prevent z-fighting)
    this._addBox(0.026, 0.20, 0.47, fridgeMat, -1.550, Y + 0.69, frZ, false);
    this._addBox(0.026, 0.44, 0.47, fridgeMat, -1.550, Y + 0.34, frZ, false);
    this._addBox(0.020, 0.016, 0.48, this._mats.darkMetal, -1.546, Y + 0.575, frZ, false); // door gap seam
    // Brushed chrome tubular door handles
    const fHdl1 = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.12, 8), this._mats.chrome);
    fHdl1.position.set(-1.535, Y + 0.69, frZ + 0.17);
    this.group.add(fHdl1);
    const fHdl2 = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.24, 8), this._mats.chrome);
    fHdl2.position.set(-1.535, Y + 0.40, frZ + 0.17);
    this.group.add(fHdl2);
    // Bottom ventilation grille + green power LED
    this._addBox(0.025, 0.06, 0.42, this._mats.darkMetal, -1.565, Y + 0.08, frZ, false);
    const fLed = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 6), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    fLed.position.set(-1.548, Y + 0.77, frZ - 0.16);
    this.group.add(fLed);
    this._addPottedPlant(-1.78, Y + 0.89, 0.16, 0.68);
    this._addMug(-1.68, Y + 0.89, -0.06, 0xc96b4b);
    this._addInteractable('galley_fridge', 'eat', 'E: Grab Food from Galley Fridge', -1.35, Y + 0.88, frZ, 1.8);

    // Sunlit Aft-Cockpit Herb Planters (keeps indoor saloon & stair landings 100% open!)
    this.planters = [];
    const planterXs = [-1.82, 1.82];
    for (let i = 0; i < 2; i++) {
      const px = planterXs[i];
      const pz = 2.20;
      this._addBox(0.56, 0.32, 0.30, this._mats.darkTeak, px, Y + 0.48, pz, true);
      for (const lx of [-0.22, 0.22]) {
        this._addBox(0.05, 0.32, 0.24, this._mats.darkTeak, px + lx, Y + 0.16, pz, false);
      }
      this._registerFurniture(`planter_${i}`, px - 0.29, px + 0.29, Y, Y + 0.85, pz - 0.16, pz + 0.16);
      this._addBox(0.48, 0.07, 0.22, new THREE.MeshStandardMaterial({ color: 0x3f2d20, roughness: 0.95 }), px, Y + 0.648, pz, false);
      const sprouts = new THREE.Group();
      sprouts.position.set(px, Y + 0.685, pz);
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x4d8b46, roughness: 0.78 });
      for (let s = 0; s < 5; s++) {
        const stem = new THREE.Mesh(new THREE.ConeGeometry(0.054, 0.19, 7), leafMat);
        stem.position.set(-0.18 + s * 0.09, 0.10, (s % 2 === 0 ? 1 : -1) * 0.032);
        sprouts.add(stem);
      }
      sprouts.userData.noMerge = true;
      this.group.add(sprouts);
      this.planters.push({ mesh: sprouts, index: i });
      this._addInteractable(`planter_${i}`, 'planter', `E: Tend ${CROP_NAMES[i]}`, px + (px < 0 ? 0.28 : -0.28), Y + 0.80, pz, 1.8, { index: i });
    }

    // =========================================================================
    // STARBOARD-FORWARD WORKBENCH + TOOLBOX + DETAILED WATER CONTAINER (X: +1.64..+2.18, Z: -1.54..-0.74)
    // =========================================================================
    const wbx = 1.91, wbz = -1.14;
    this._addBox(0.54, 0.80, 0.80, this._mats.darkTeak, wbx, Y + 0.42, wbz, true);
    this._registerFurniture('marine_workbench', wbx - 0.27, wbx + 0.27, Y, Y + 1.50, wbz - 0.40, wbz + 0.40);
    this._addBox(0.58, 0.045, 0.84, this._mats.teakFloor, wbx, Y + 0.84, wbz, false);
    for (const dy of [0.24, 0.56]) {
      this._addBox(0.02, 0.24, 0.70, this._mats.teakFloor, wbx - 0.282, Y + dy, wbz, false);
      const wp = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 8), this._mats.brass);
      wp.rotation.x = Math.PI / 2;
      wp.position.set(wbx - 0.302, Y + dy, wbz);
      this.group.add(wp);
    }
    // Red steel toolbox with lid & chrome latch
    this._addBox(0.28, 0.14, 0.18, new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.38, metalness: 0.35 }), wbx - 0.04, Y + 0.935, wbz + 0.22, false);
    this._addBox(0.29, 0.03, 0.19, new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.35, metalness: 0.4 }), wbx - 0.04, Y + 1.02, wbz + 0.22, false);
    const tbHdl = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.007, 6, 10, Math.PI), this._mats.chrome);
    tbHdl.position.set(wbx - 0.04, Y + 1.04, wbz + 0.22);
    this.group.add(tbHdl);
    this._addInteractable('marine_workbench', 'workbench', 'E: Craft & Repair at Marine Workbench', 1.48, Y + 0.88, wbz, 1.8);
    // UPGRADED DETAILED FRESH WATER CONTAINER on workbench
    this._addDetailedWaterContainer(wbx - 0.02, Y + 0.868, wbz - 0.16);

    // =========================================================================
    // STARBOARD-MID OPEN-FRAME TEAK BOOKSHELF (X: +1.86..+2.16, Z: -0.66..-0.04)
    // =========================================================================
    const bsx = 2.01, bsz = -0.35;
    this._registerFurniture('saloon_bookshelf', bsx - 0.16, bsx + 0.16, Y, Y + 0.86, bsz - 0.32, bsz + 0.32);
    this._addBox(0.024, 0.82, 0.62, this._mats.darkTeak, bsx + 0.145, Y + 0.41, bsz, true); // back (strictly behind sides)
    this._addBox(0.26, 0.82, 0.032, this._mats.darkTeak, bsx - 0.01, Y + 0.41, bsz - 0.295, true); // fore side
    this._addBox(0.26, 0.82, 0.032, this._mats.darkTeak, bsx - 0.01, Y + 0.41, bsz + 0.295, true); // aft side
    this._addBox(0.31, 0.038, 0.66, this._mats.teakFloor, bsx, Y + 0.84, bsz, false); // top below window sill
    for (const sy of [0.06, 0.44]) {
      this._addBox(0.25, 0.028, 0.55, this._mats.teakFloor, bsx - 0.01, Y + sy, bsz, false);
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.54, 8), this._mats.brass);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(bsx - 0.115, Y + sy + 0.055, bsz);
      this.group.add(rail);
    }
    // Brass Ship's Clock & Barometer on forward saloon center mullion (cosy marine detail!)
    for (const [cy, col] of [[Y + 1.42, 0xf8f4e8], [Y + 1.12, 0xe8eff5]]) {
      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.032, 18), this._mats.brass);
      bezel.rotation.x = Math.PI / 2;
      bezel.position.set(0, cy, -1.60);
      this.group.add(bezel);
      const face = new THREE.Mesh(new THREE.CircleGeometry(0.078, 16), new THREE.MeshStandardMaterial({ color: col, roughness: 0.45 }));
      face.position.set(0, cy, -1.582);
      this.group.add(face);
    }
    const bCols = [0x9e3d2b, 0x2c5674, 0x4b7458, 0xc7923a, 0x6b4c7a, 0xb85c3c];
    for (let b = 0; b < 6; b++) {
      const bh = 0.18 + (b % 3) * 0.03;
      this._addBox(0.16, bh, 0.058, new THREE.MeshStandardMaterial({ color: bCols[b], roughness: 0.82 }), bsx - 0.01, Y + 0.46 + bh * 0.5, bsz - 0.22 + b * 0.088, false);
    }
    for (let b = 0; b < 5; b++) {
      const bh = 0.17 + ((b + 1) % 3) * 0.03;
      this._addBox(0.16, bh, 0.062, new THREE.MeshStandardMaterial({ color: bCols[(b + 2) % bCols.length], roughness: 0.84 }), bsx - 0.01, Y + 0.08 + bh * 0.5, bsz - 0.18 + b * 0.09, false);
    }
    this._addMug(bsx, Y + 0.865, bsz + 0.12, 0x2c6373);
    this._addInteractable('den_books', 'read_book', 'E: Read a Cosy Book (+Morale)', 1.55, Y + 0.72, bsz, 1.8);

    // =========================================================================
    // STARBOARD-AFT SALOON LOUNGE CORNER: PLUSH SOFA + WALL TV (OFF BY DEFAULT) + SOUNDBAR + GUITAR
    // Leaves >= 2.2m clear central saloon walkway & clear of aft sliding weather door!
    // =========================================================================
    const sx = 1.86, sz = 0.66; // X: +1.54..+2.18, Z: +0.06..+1.26
    this._addBox(0.62, 0.14, 1.20, this._mats.darkTeak, sx, Y + 0.15, sz, true);
    this._registerFurniture('saloon_lounge_sofa', sx - 0.32, sx + 0.32, Y, Y + 0.88, sz - 0.62, sz + 0.62);
    for (const lx of [-0.24, 0.24]) {
      for (const lz of [-0.52, 0.52]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.016, 0.10, 8), this._mats.darkTeak);
        leg.position.set(sx + lx, Y + 0.05, sz + lz);
        this.group.add(leg);
      }
    }
    for (let c = -1; c <= 1; c++) {
      const cz = sz + c * 0.36;
      this._addBox(0.56, 0.135, 0.33, this._mats.sofaFabric, sx - 0.02, Y + 0.295, cz, false);
      const bolster = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.24, 6, 10), this._mats.sofaFabric);
      bolster.rotation.x = Math.PI / 2;
      bolster.position.set(sx - 0.29, Y + 0.295, cz);
      this.group.add(bolster);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.44, 0.33), this._mats.sofaFabric);
      back.position.set(sx + 0.23, Y + 0.56, cz);
      back.rotation.z = -0.10;
      this.group.add(back);
    }
    for (const az of [sz - 0.56, sz + 0.56]) {
      this._addBox(0.60, 0.28, 0.10, this._mats.sofaFabric, sx, Y + 0.37, az, false);
      const cap = new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.48, 6, 10), this._mats.sofaFabric);
      cap.rotation.z = Math.PI / 2;
      cap.position.set(sx, Y + 0.515, az);
      this.group.add(cap);
    }
    this._addBox(0.46, 0.028, 0.38, this._mats.plaidThrow, sx - 0.06, Y + 0.382, sz - 0.30, false);
    const p1 = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 8), this._mats.terracottaFabric);
    p1.scale.set(0.55, 0.95, 1.15);
    p1.position.set(sx + 0.07, Y + 0.48, sz - 0.40);
    this.group.add(p1);
    const p2 = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 8), this._mats.creamFabric);
    p2.scale.set(0.55, 0.95, 1.15);
    p2.position.set(sx + 0.07, Y + 0.48, sz + 0.38);
    this.group.add(p2);
    this._addInteractable('tv_sofa', 'lounge', 'E: Relax on Sofa & Watch TV', 1.42, Y + 0.60, sz, 1.9, { pose: 'tvSofa' });

    // Wall-Mounted Flat-Screen TV (OFF by default — near-black glass until player sits & watches!) + Credenza + Soundbar (Aft Starboard bulkhead Z: +1.46..+1.78)
    const cx = 1.48, cz = 1.62;
    this._addBox(1.06, 0.34, 0.28, this._mats.darkTeak, cx, Y + 0.27, cz, true);
    this._registerFurniture('saloon_tv_credenza', cx - 0.54, cx + 0.54, Y, Y + 0.52, cz - 0.16, cz + 0.16);
    this._addBox(1.10, 0.032, 0.31, this._mats.teakFloor, cx, Y + 0.456, cz, false);
    for (const lx of [-0.46, 0.46]) {
      for (const lz of [-0.10, 0.10]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.012, 0.10, 8), this._mats.darkMetal);
        leg.position.set(cx + lx, Y + 0.05, cz + lz);
        this.group.add(leg);
      }
    }
    for (const dx of [-0.32, 0.32]) {
      this._addBox(0.32, 0.26, 0.02, this._mats.teakFloor, cx + dx, Y + 0.27, cz - 0.152, false);
      const kn = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), this._mats.brass);
      kn.position.set(cx + dx * 0.72, Y + 0.27, cz - 0.172);
      this.group.add(kn);
    }
    // Flat-Screen TV mounted on aft starboard bulkhead facing forward (-Z)
    this._addBox(0.30, 0.20, 0.04, this._mats.darkMetal, cx, Y + 1.08, 1.80, false);
    this._addBox(1.08, 0.64, 0.042, this._mats.darkMetal, cx, Y + 1.08, 1.755, false);
    this.tvMat = new THREE.MeshStandardMaterial({
      color: 0x090c10, roughness: 0.14, metalness: 0.14, emissive: 0x000000, emissiveIntensity: 0,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const tvScr = new THREE.Mesh(new THREE.PlaneGeometry(1.00, 0.56), this.tvMat);
    tvScr.rotation.y = Math.PI; // faces -Z toward saloon
    tvScr.position.set(cx, Y + 1.08, 1.728);
    tvScr.userData.noMerge = true;
    this.group.add(tvScr);
    this.tvLedMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, emissive: 0x7f1d1d, emissiveIntensity: 0.35, roughness: 0.4 });
    const tvLed = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 6), this.tvLedMat);
    tvLed.position.set(cx - 0.48, Y + 0.78, 1.728);
    tvLed.userData.noMerge = true;
    this.group.add(tvLed);
    // Soundbar on credenza facing -Z
    this._addBox(0.62, 0.06, 0.075, this._mats.darkMetal, cx, Y + 0.505, cz - 0.02, false);
    this._addBox(0.58, 0.038, 0.012, this._mats.chrome, cx, Y + 0.505, cz - 0.064, false);
    this._addPottedPlant(cx + 0.42, Y + 0.475, cz, 0.62);
    // r27 (owner #13): Direct TV player interactable (Play / Next Track / Stop with moving graphics!)
    this._addInteractable(
      'saloon_tv',
      'saloon_tv',
      () => (this.tvOn ? 'E: Turn OFF Saloon TV' : 'E: Turn On Saloon TV (Music & Film)'),
      cx, Y + 1.04, cz - 0.35, 2.2
    );

    // Acoustic Guitar on wooden stand tucked beside TV credenza (X: +0.86, Z: +1.62 — clear of sliding door!)
    const gBody = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.165, 0.075, 14), this._mats.darkTeak);
    gBody.rotation.z = Math.PI / 2;
    gBody.position.set(0.86, Y + 0.32, 1.62);
    this.group.add(gBody);
    const gHole = new THREE.Mesh(new THREE.CircleGeometry(0.045, 12), this._mats.darkMetal);
    gHole.rotation.y = Math.PI;
    gHole.position.set(0.86, Y + 0.34, 1.578);
    this.group.add(gHole);
    this._addBox(0.042, 0.50, 0.028, this._mats.teakFloor, 0.86, Y + 0.73, 1.62, false);
    this._addInteractable('den_guitar', 'morale_hobby', 'E: Play Acoustic Guitar (+Morale)', 0.90, Y + 0.70, 1.38, 1.8);

    // Rusty's Plush Dog Bed & Bowls (tucked cleanly beside Staircase #2 railing, clear of walkways & aft door)
    const dogRim = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.065, 10, 18), this._mats.terracottaFabric);
    dogRim.rotation.x = Math.PI / 2;
    dogRim.position.set(-0.46, Y + 0.07, 1.26);
    this.group.add(dogRim);
    const dogPad = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 14), this._mats.creamFabric);
    dogPad.position.set(-0.46, Y + 0.044, 1.26);
    this.group.add(dogPad);
    for (const bx of [-0.62, -0.40]) {
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.086, 0.046, 12), this._mats.chrome);
      bowl.position.set(bx, Y + 0.026, 1.64);
      this.group.add(bowl);
    }
    this._addInteractable('dog_bowl', 'dog_bowl', 'E: Fill Dog Food & Water Bowls', -0.50, Y + 0.35, 1.52, 1.7);
  }

  _buildAftCockpit() {
    const Y = UPPER_FLOOR_Y;
    // Detailed Aft Cockpit Sofa (teak base + segmented cushions + bolsters + backrest + throw)
    this._addBox(2.04, 0.24, 0.58, this._mats.darkTeak, -0.78, Y + 0.12, 3.40, true);
    this._registerFurniture('cockpit_sofa', -1.80, 0.24, Y, Y + 0.80, 3.10, 3.72);
    for (let c = -1; c <= 1; c++) {
      const cx = -0.78 + c * 0.65;
      this._addBox(0.62, 0.13, 0.54, this._mats.creamFabric, cx, Y + 0.31, 3.38, false);
      const bol = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.50, 6, 10), this._mats.creamFabric);
      bol.rotation.z = Math.PI / 2;
      bol.position.set(cx, Y + 0.31, 3.11);
      this.group.add(bol);
      this._addBox(0.62, 0.38, 0.14, this._mats.creamFabric, cx, Y + 0.54, 3.64, false);
    }
    this._addBox(0.52, 0.035, 0.48, this._mats.plaidThrow, -1.32, Y + 0.40, 3.36, false);
    const cp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), this._mats.terracottaFabric);
    cp.scale.set(1.1, 0.95, 0.55);
    cp.position.set(-0.18, Y + 0.48, 3.50);
    this.group.add(cp);
    this._addInteractable('cockpit_bench', 'lounge', 'E: Sit on Aft Cockpit Sofa', -0.78, Y + 0.56, 3.02, 1.9, { pose: 'aftBench' });

    // (r27d: aft cockpit table removed to open up the rear deck on both boats)

    // Detailed Marine Stainless BBQ Grill (cabinet + side shelf + barrel firebox + grill grates + hinged hood + handle + knobs)
    const qx = 1.62, qz = 3.42;
    this._addBox(0.56, 0.78, 0.42, this._mats.darkMetal, qx, Y + 0.40, qz, true);
    this._registerFurniture('cockpit_bbq', qx - 0.34, qx + 0.34, Y, Y + 1.25, qz - 0.24, qz + 0.24);
    this._addBox(0.50, 0.54, 0.02, this._mats.chrome, qx, Y + 0.36, qz - 0.215, false); // cabinet door
    // Side folding teak prep shelf
    this._addBox(0.24, 0.028, 0.36, this._mats.darkTeak, qx - 0.40, Y + 0.78, qz, false);
    // Stainless firebox & front control knobs
    this._addBox(0.54, 0.16, 0.40, this._mats.chrome, qx, Y + 0.87, qz, false);
    for (const kx of [-0.14, 0, 0.14]) {
      const kn = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.022, 10), this._mats.darkMetal);
      kn.rotation.x = Math.PI / 2;
      kn.position.set(qx + kx, Y + 0.84, qz - 0.21);
      this.group.add(kn);
    }
    // Cast-iron grill grate bars
    for (let g = -3; g <= 3; g++) {
      this._addBox(0.012, 0.014, 0.34, this._mats.darkMetal, qx + g * 0.068, Y + 0.96, qz, false);
    }
    // Propped rounded barrel hood at rear with chrome handle
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.52, 14, 1, false, 0, Math.PI), this._mats.chrome);
    hood.rotation.z = Math.PI / 2;
    hood.rotation.y = Math.PI;
    hood.position.set(qx, Y + 1.06, qz + 0.14);
    this.group.add(hood);
    const hoodHdl = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.34, 8), this._mats.darkTeak);
    hoodHdl.rotation.z = Math.PI / 2;
    hoodHdl.position.set(qx, Y + 1.24, qz + 0.06);
    this.group.add(hoodHdl);

    this.bbqGlowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.44, 0.28),
      new THREE.MeshBasicMaterial({ color: 0xff5a1f, transparent: true, opacity: 0.85 })
    );
    this.bbqGlowMesh.rotation.x = -Math.PI / 2;
    this.bbqGlowMesh.position.set(qx, Y + 0.955, qz);
    this.bbqGlowMesh.visible = false;
    this.bbqGlowMesh.userData.noMerge = true;
    this.group.add(this.bbqGlowMesh);
    this._addInteractable('cockpit_bbq', 'roof_bbq', 'E: Light / Put Out Marine BBQ', 1.42, Y + 0.96, 3.16, 1.8);

    for (let i = 0; i < 6; i++) {
      const sp = makePuffSprite(0xe2e8f0, 0.36, 0);
      sp.position.set(qx, Y + 1.12, qz);
      sp.visible = false;
      sp.userData.noMerge = true;
      sp.userData.phase = i * 1.1;
      this.group.add(sp);
      this.bbqSmoke.push(sp);
    }

    // =========================================================================
    // r27 (owner #12 & #13): DECK RADIO, FISHING ROD & STERN SWIM DOOR + LADDER
    // =========================================================================
    // 1. Portable Marine Deck Radio on a wall-mounted teak shelf on the aft saloon bulkhead (X=-1.32, Z=2.02)
    const rx = -1.32, rz = 2.02;
    this._addBox(0.38, 0.032, 0.19, this._mats.darkTeak, rx, Y + 0.96, rz, false); // wall-mounted teak shelf
    this._addBox(0.03, 0.12, 0.14, this._mats.brass, rx - 0.14, Y + 0.89, rz - 0.02, false); // left bracket
    this._addBox(0.03, 0.12, 0.14, this._mats.brass, rx + 0.14, Y + 0.89, rz - 0.02, false); // right bracket
    this._addBox(0.28, 0.16, 0.13, this._mats.darkTeak, rx, Y + 1.055, rz, false);
    this._addBox(0.08, 0.10, 0.014, this._mats.darkMetal, rx - 0.08, Y + 1.055, rz + 0.072, false); // speaker grille facing aft
    this.deckRadioDialMat = new THREE.MeshBasicMaterial({ color: 0x332b1c, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const drDial = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.065), this.deckRadioDialMat);
    drDial.position.set(rx + 0.05, Y + 1.065, rz + 0.072);
    drDial.userData.noMerge = true;
    this.group.add(drDial);
    const drAnt = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.34, 6), this._mats.chrome);
    drAnt.position.set(rx + 0.11, Y + 1.29, rz - 0.03);
    drAnt.rotation.z = -0.14;
    this.group.add(drAnt);
    this._addInteractable(
      'deck_radio', 'deck_radio',
      () => (this.deckRadioOn ? 'E: Turn OFF Deck Radio' : 'E: Play Deck Radio Music'),
      rx, Y + 1.08, rz + 0.20, 1.9
    );

    // 2. Marine Fishing Rod mounted in brass rod holder on port-stern rail (X=-1.92, Z=3.78)
    const rodHolder = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.24, 10), this._mats.brass);
    rodHolder.position.set(-1.92, Y + 0.86, 3.78);
    rodHolder.rotation.x = 0.52;
    this.group.add(rodHolder);
    const rodShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.015, 2.25, 8), this._mats.darkMetal);
    rodShaft.position.set(-1.92, Y + 1.72, 4.32);
    rodShaft.rotation.x = 0.56;
    this.group.add(rodShaft);
    const rodReel = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.055, 10), this._mats.brass);
    rodReel.rotation.z = Math.PI / 2;
    rodReel.position.set(-1.92, Y + 1.12, 3.92);
    this.group.add(rodReel);
    const rodLine = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 2.5, 4), this._mats.chrome);
    rodLine.position.set(-1.92, Y + 1.40, 4.94);
    this.group.add(rodLine);
    this._addInteractable('fishing_rod', 'fishing_rod', 'E: Cast Fishing Rod (Fish for Food)', -1.72, Y + 0.96, 3.55, 2.0);

    // 3. Hinged Stern Swim Door / Gate (X: +0.34..+1.16, Z: 3.86) — ONLY opens when boat is STOPPED!
    const sgPivot = new THREE.Group();
    sgPivot.position.set(0.34, Y, 3.86);
    sgPivot.userData.noMerge = true;
    const sgPanel = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.88, 0.055), this._mats.darkTeak);
    sgPanel.position.set(0.40, 0.48, 0);
    sgPivot.add(sgPanel);
    const sgRail = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.04, 0.075), this._mats.chrome);
    sgRail.position.set(0.40, 0.94, 0);
    sgPivot.add(sgRail);
    const sgLatch = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), this._mats.brass);
    sgLatch.position.set(0.72, 0.62, -0.045);
    sgPivot.add(sgLatch);
    this.group.add(sgPivot);

    const sgCol = {
      minX: 0.34, maxX: 1.16,
      minY: Y, maxY: Y + 1.0,
      minZ: 3.78, maxZ: 3.96,
      active: true, // starts CLOSED for safety while underway!
    };
    this.colliders.push(sgCol);
    this.doors.door_swim_gate = {
      kind: 'hinged',
      pivot: sgPivot,
      collider: sgCol,
      open: false,
      hingeX: 0.34,
      hingeZ: 3.86,
      yBase: Y,
      width: 0.80,
      height: 0.94,
      rotClosed: 0,
      rotOpen: -1.45, // swings outward onto swim step cleanly!
      curRot: 0,
      requireStopped: true,
    };
    this._addInteractable(
      'int_swim_gate', 'swim_gate',
      (st) => {
        if (!this.doors.door_swim_gate.open) {
          return st && st.stopped ? 'E: Open Stern Swim Gate' : 'Stern Swim Gate (Stop boat [F] to open)';
        }
        return 'E: Jump In & Swim (with Rusty)  |  Close gate when underway';
      },
      0.75, Y + 0.72, 3.62, 1.95, { name: 'door_swim_gate' }
    );
  }

  _buildRooflessOpenBridge() {
    const Y = ROOF_Y;

    // Detailed Open-Air Helm Console
    this._addBox(2.26, 0.88, 0.56, this._mats.darkTeak, 0, Y + 0.44, -1.16, true);
    this._registerFurniture('bridge_helm_console', -1.14, 1.14, Y, Y + 0.96, -1.46, -0.86);
    this._addBox(2.34, 0.055, 0.62, this._mats.teakFloor, 0, Y + 0.90, -1.16, false);

    // Wooden & Brass Ship's Helm Wheel
    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(0, Y + 1.00, -0.82);
    wheelGroup.rotation.x = -0.35;
    wheelGroup.userData.noMerge = true;
    wheelGroup.add(new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.022, 10, 22), this._mats.darkTeak));
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.055, 12), this._mats.brass);
    hub.rotation.x = Math.PI / 2;
    wheelGroup.add(hub);
    for (let s = 0; s < 6; s++) {
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.58, 6), this._mats.brass);
      spoke.rotation.z = (s * Math.PI) / 3;
      wheelGroup.add(spoke);
    }
    this.wheelMesh = wheelGroup;
    this.group.add(wheelGroup);

    // START / STOP Marine Throttle Lever
    this.leverPivot = new THREE.Group();
    this.leverPivot.position.set(0.46, Y + 0.93, -1.04);
    this.leverPivot.userData.noMerge = true;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.26, 8), this._mats.chrome);
    shaft.position.y = 0.13;
    this.leverPivot.add(shaft);
    this.leverKnobMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.3, metalness: 0.2 });
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 10), this.leverKnobMat);
    knob.position.y = 0.28;
    this.leverPivot.add(knob);
    this.group.add(this.leverPivot);
    this._addInteractable('helm_lever', 'lever', 'E: Push/Pull Throttle Lever (START / STOP)', 0.46, Y + 1.08, -0.88, 1.9);

    // Compass Binnacle + Dual Chartplotters + Coffee Mug + Vintage Bridge Radio
    const compass = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), this._mats.brass);
    compass.position.set(0, Y + 1.00, -1.22);
    this.group.add(compass);
    const navMat = new THREE.MeshBasicMaterial({ color: 0x0f3b52, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this._softGlowMats.push(navMat);
    for (const nx of [-0.76, -0.34]) {
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.20), navMat);
      scr.position.set(nx, Y + 1.022, -0.98);
      scr.rotation.x = -0.5;
      this.group.add(scr);
    }
    this._addMug(-1.02, Y + 0.93, -1.06, 0xc2410c);

    this._addBox(0.28, 0.16, 0.14, this._mats.darkTeak, 0.88, Y + 1.02, -1.12, false);
    this.cabRadioDialMat = new THREE.MeshBasicMaterial({ color: 0x3a2e1a, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this._softGlowMats.push(this.cabRadioDialMat);
    const dial = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.07), this.cabRadioDialMat);
    dial.position.set(0.88, Y + 1.03, -1.044);
    this.group.add(dial);
    this._addInteractable('cab_radio', 'cab_radio', 'E: Toggle Vintage Bridge Radio', 0.88, Y + 1.04, -0.92, 1.7);
    // Brass Ship's Bell on forward helm post (cosy nautical detail)
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.068, 0.095, 14), this._mats.brass);
    bell.position.set(-1.04, Y + 1.04, -1.36);
    this.group.add(bell);

    // 1. DETAILED CAPTAIN'S SWIVEL CHAIR (hydraulic pedestal + footrest ring + contoured seat + armrests)
    const chPed = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.40, 12), this._mats.chrome);
    chPed.position.set(0, Y + 0.20, -0.32);
    this.group.add(chPed);
    const chBase = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.22, 0.03, 16), this._mats.chrome);
    chBase.position.set(0, Y + 0.015, -0.32);
    this.group.add(chBase);
    const chRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.012, 8, 18), this._mats.chrome);
    chRing.rotation.x = Math.PI / 2;
    chRing.position.set(0, Y + 0.16, -0.32);
    this.group.add(chRing);
    this._addBox(0.58, 0.12, 0.50, this._mats.sofaFabric, 0, Y + 0.44, -0.32, true);
    this._registerFurniture('captain_chair', -0.36, 0.36, Y, Y + 0.96, -0.58, -0.04);
    const chBol = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.46, 6, 10), this._mats.sofaFabric);
    chBol.rotation.z = Math.PI / 2;
    chBol.position.set(0, Y + 0.44, -0.56);
    this.group.add(chBol);
    this._addBox(0.56, 0.46, 0.12, this._mats.sofaFabric, 0, Y + 0.72, -0.09, false);
    for (const ax of [-0.31, 0.31]) {
      this._addBox(0.065, 0.05, 0.44, this._mats.darkTeak, ax, Y + 0.62, -0.30, false);
      this._addBox(0.04, 0.18, 0.04, this._mats.chrome, ax, Y + 0.53, -0.44, false);
    }
    this._addInteractable('captain_seat', 'seat', "E: Sit in Captain's Bridge Chair", 0, Y + 0.68, -0.32, 1.8);

    // 2. COSY OPEN-AIR BRIDGE LOUNGING BENCH (Starboard side, segmented cushions + bolsters + plaid throw)
    this._addBox(0.64, 0.24, 1.66, this._mats.darkTeak, 1.18, Y + 0.12, 0.42, true);
    this._registerFurniture('bridge_bench', 0.85, 1.52, Y, Y + 0.82, -0.42, 1.26);
    for (let c = -1; c <= 1; c++) {
      const cz = 0.42 + c * 0.53;
      this._addBox(0.58, 0.12, 0.50, this._mats.creamFabric, 1.16, Y + 0.30, cz, false);
      this._addBox(0.14, 0.40, 0.50, this._mats.creamFabric, 1.44, Y + 0.54, cz, false);
    }
    this._addBox(0.54, 0.035, 0.52, this._mats.plaidThrow, 1.12, Y + 0.38, 0.05, false);
    const brp1 = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), this._mats.terracottaFabric);
    brp1.scale.set(0.55, 0.95, 1.1);
    brp1.position.set(1.28, Y + 0.48, -0.18);
    this.group.add(brp1);
    const brp2 = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), this._mats.sofaFabric);
    brp2.scale.set(0.55, 0.95, 1.1);
    brp2.position.set(1.28, Y + 0.48, 1.00);
    this.group.add(brp2);
    this._addInteractable('bridge_bench', 'lounge', 'E: Relax on Bridge Lounging Bench', 0.85, Y + 0.58, 0.42, 1.9, { pose: 'bridgeBench' });

    // Compact Sea Chart & VHF Radio Stand (forward of Staircase #2; chart plane +6mm proud with polygonOffset)
    this._addBox(0.46, 0.80, 0.58, this._mats.darkTeak, -1.24, Y + 0.40, -0.22, true);
    this._registerFurniture('bridge_chart_stand', -1.48, -1.00, Y, Y + 0.86, -0.52, 0.08);
    const chartPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.40, 0.50),
      new THREE.MeshBasicMaterial({ map: this.mapTex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    );
    chartPlane.rotation.x = -Math.PI / 2;
    chartPlane.position.set(-1.24, Y + 0.808, -0.22);
    this.group.add(chartPlane);
    this._addInteractable('vhf_radio', 'radio_tune', 'E: Tune Marine VHF Radio', -0.95, Y + 0.90, -0.22, 1.8);

    // Aft Flybridge Sun Lounger (slatted teak frame on 4 legs + reclined backrest + tufted cushion)
    const slx = 0.96, slz = 2.16;
    this._addBox(0.62, 0.06, 1.28, this._mats.darkTeak, slx, Y + 0.22, slz, true);
    this._registerFurniture('fly_lounger', slx - 0.32, slx + 0.32, Y, Y + 0.55, slz - 0.66, slz + 0.66);
    for (const lx of [-0.26, 0.26]) {
      for (const lz of [-0.56, 0.56]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.016, 0.22, 8), this._mats.darkTeak);
        leg.position.set(slx + lx, Y + 0.11, slz + lz);
        this.group.add(leg);
      }
    }
    this._addBox(0.56, 0.08, 0.82, this._mats.creamFabric, slx, Y + 0.29, slz - 0.16, false);
    const lBack = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.44), this._mats.creamFabric);
    lBack.position.set(slx, Y + 0.42, slz + 0.42);
    lBack.rotation.x = -0.55;
    this.group.add(lBack);
    this._addInteractable('fly_lounger', 'lounge', 'E: Stretch Out on Sun Lounger', 0.78, Y + 0.50, slz, 1.8, { pose: 'roofLounger' });

    // Detailed Teak Deck Chair (placed at center-aft X=-0.18, Z=2.52 so Staircase #2 top landing X=-1.58..-0.92, Z=1.68..2.85 is 100% open!)
    const dcx = -0.18, dcz = 2.52;
    this._addBox(0.56, 0.05, 0.52, this._mats.darkTeak, dcx, Y + 0.32, dcz, true);
    this._registerFurniture('fly_chair', dcx - 0.30, dcx + 0.30, Y, Y + 0.78, dcz - 0.28, dcz + 0.28);
    for (const lx of [-0.24, 0.24]) {
      for (const lz of [-0.22, 0.22]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.32, 8), this._mats.darkTeak);
        leg.position.set(dcx + lx, Y + 0.16, dcz + lz);
        this.group.add(leg);
      }
    }
    this._addBox(0.50, 0.08, 0.46, this._mats.terracottaFabric, dcx, Y + 0.388, dcz, false);
    const dcBack = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.40, 0.07), this._mats.terracottaFabric);
    dcBack.position.set(dcx, Y + 0.56, dcz + 0.24);
    dcBack.rotation.x = -0.18;
    this.group.add(dcBack);
    this._addInteractable('fly_chair', 'lounge', 'E: Sit in Deck Chair', dcx, Y + 0.50, dcz - 0.34, 1.8, { pose: 'roofChair' });

    this._addBox(0.84, 0.03, 0.68, new THREE.MeshStandardMaterial({ color: 0x4c8c42, roughness: 0.94, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), -0.12, Y + 0.025, 2.40, false);
    this._addPottedPlant(1.36, Y, 2.74, 0.85);
    this._addPottedPlant(-1.36, Y, 2.74, 0.85);

    const fairyMat = new THREE.MeshBasicMaterial({ color: 0xffe29c });
    for (let i = 0; i < 7; i++) {
      const fx = -1.35 + i * 0.45;
      const fy = Y + 1.86 - Math.sin((i / 6) * Math.PI) * 0.16;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), fairyMat);
      bulb.position.set(fx, fy, 2.86);
      this.group.add(bulb);
    }
  }

  _buildLighting() {
    const Y0 = LOWER_FLOOR_Y;
    const Y1 = UPPER_FLOOR_Y;
    // r27 (owner #3): Every lamp tagged with roomId so closed doors isolate room lighting (ZERO light leaks!)
    this._withLowerDeck(() => {
      this._addWallSconce(-2.12, Y0 + 1.28, -0.70, 1.45, 4.8, 'bedroom', 'Master Bedroom');
      this._addWarmPendant(1.36, 2.41, 0.55, 1.65, 5.2, 'storage', 'Storage & Provisions');
      this._addWallSconce(-1.21, Y0 + 1.56, 1.72, 1.25, 4.2, 'wetroom', 'Wet Room');
      this._addWarmPendant(0.0, 2.41, 0.65, 1.45, 4.8, 'hallway', 'Below-Deck Hallway');
    });
    this._addWarmPendant(0.55, 4.44, 0.35, 1.85, 6.2, 'saloon', 'Main Saloon');
    this._addWarmPendant(-1.45, 4.44, -0.65, 1.55, 5.2, 'saloon', 'Galley');
    this._addWarmPendant(0.0, 4.44, 2.75, 1.50, 5.6, 'cockpit', 'Aft Cockpit');
  }

  getRoomIdForPlayer(player) {
    if (!player) return 'saloon';
    if (player.mode === 'outside' || player.mode === 'swimming') return 'outside';
    const fl = player.floorLevel;
    const z = player.localPos.z;
    const lx = player.localPos.x / BODY_SCALE_X;
    if (fl === 2) return 'bridge';
    if (fl === 1) return z > 1.88 ? 'cockpit' : 'saloon';
    if (lx < -HALL_HALF_X) return z > 0.60 ? 'wetroom' : 'bedroom';
    if (lx > HALL_HALF_X && z > -0.60) return 'storage';
    return 'hallway';
  }

  _updateRoomLightIsolation(player) {
    const curRoom = this.getRoomIdForPlayer(player);
    // BFS over room graph connected by currently OPEN doors
    const adj = {
      bedroom: this.doors.door_bedroom?.open ? ['hallway'] : [],
      wetroom: this.doors.door_wetroom?.open ? ['hallway'] : [],
      storage: this.doors.door_storage?.open ? ['hallway'] : [],
      hallway: [
        ...(this.doors.door_bedroom?.open ? ['bedroom'] : []),
        ...(this.doors.door_wetroom?.open ? ['wetroom'] : []),
        ...(this.doors.door_storage?.open ? ['storage'] : []),
        'saloon',
      ],
      saloon: [
        'hallway',
        ...(this.doors.door_cockpit?.open ? ['cockpit'] : []),
        ...(this.doors.door_bridge_hatch?.open ? ['bridge'] : []),
      ],
      cockpit: [...(this.doors.door_cockpit?.open ? ['saloon'] : []), 'outside'],
      bridge: [...(this.doors.door_bridge_hatch?.open ? ['saloon'] : []), 'outside'],
      outside: ['cockpit', 'bridge'],
    };
    const dist = { [curRoom]: 0 };
    const q = [curRoom];
    while (q.length) {
      const r = q.shift();
      for (const n of adj[r] || []) {
        if (dist[n] === undefined) {
          dist[n] = dist[r] + 1;
          q.push(n);
        }
      }
    }
    for (const p of this.practicalLights) {
      if (!p.on) {
        p.light.intensity = 0;
        continue;
      }
      const d = dist[p.roomId];
      if (d === undefined) {
        // Isolated behind a closed door -> ZERO light leak!
        p.light.intensity = 0;
      } else if (d === 0) {
        p.light.intensity = p.baseIntensity;
      } else if (d === 1) {
        p.light.intensity = p.baseIntensity * 0.55;
      } else {
        p.light.intensity = p.baseIntensity * 0.22;
      }
    }
  }

  _drawTvFrame(t) {
    const ctx = this.tvCtx;
    if (!ctx) return;
    const W = 256, H = 144;
    const mode = this.tvSceneIndex % 4;
    if (mode === 0) {
      // Scene 0: Animated Ocean Sunset
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#172a4a');
      g.addColorStop(0.52, '#d46a3a');
      g.addColorStop(0.70, '#f4b96a');
      g.addColorStop(0.71, '#102d44');
      g.addColorStop(1, '#081b2a');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      const sunY = 82 + Math.sin(t * 0.35) * 6;
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath(); ctx.arc(128, sunY, 20, 0, Math.PI * 2); ctx.fill();
      // Drifting clouds
      ctx.fillStyle = 'rgba(255, 224, 185, 0.22)';
      for (let i = 0; i < 4; i++) {
        const cx = ((i * 74 + t * (8 + i * 2)) % (W + 60)) - 30;
        ctx.fillRect(cx, 24 + i * 11, 44, 6);
      }
      // Shimmering sea reflections
      for (let r = 0; r < 6; r++) {
        const w = 68 - r * 8 + Math.sin(t * 3.5 + r) * 8;
        ctx.fillStyle = `rgba(255, 220, 150, ${0.42 - r * 0.05})`;
        ctx.fillRect(128 - w * 0.5 + Math.sin(t * 2 + r) * 4, 102 + r * 6, w, 2.5);
      }
    } else if (mode === 1) {
      // Scene 1: Starry Night & Aurora
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#050b18');
      g.addColorStop(1, '#10223b');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      // Drifting aurora ribbon
      for (let x = 0; x < W; x += 4) {
        const ay = 42 + Math.sin(x * 0.04 + t * 0.9) * 14;
        ctx.fillStyle = 'rgba(56, 232, 176, 0.16)';
        ctx.fillRect(x, ay, 4, 28 + Math.cos(x * 0.05 - t) * 8);
      }
      // Twinkling stars
      for (let i = 0; i < 42; i++) {
        const sx = (i * 61 + 17) % W;
        const sy = (i * 37 + 11) % (H - 26);
        const a = 0.35 + 0.65 * Math.abs(Math.sin(t * 2.2 + i));
        ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
        ctx.fillRect(sx, sy, 2, 2);
      }
    } else if (mode === 2) {
      // Scene 2: Rolling Ocean Waves
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#6bb6d6');
      g.addColorStop(0.45, '#b8e0f0');
      g.addColorStop(1, '#0c3b52');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      for (let layer = 0; layer < 4; layer++) {
        ctx.fillStyle = ['#1a6d85', '#13556b', '#0d4154', '#082c3b'][layer];
        ctx.beginPath();
        ctx.moveTo(0, H);
        for (let x = 0; x <= W; x += 8) {
          const y = 66 + layer * 18 + Math.sin(x * 0.045 + t * (1.8 + layer * 0.4) + layer) * (7 + layer * 2);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(W, H);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      // Scene 3: Harbour City Lights at Night
      ctx.fillStyle = '#091224';
      ctx.fillRect(0, 0, W, H);
      const bHeights = [46, 72, 54, 88, 62, 95, 50, 78, 60, 84, 48, 66];
      for (let i = 0; i < bHeights.length; i++) {
        const bx = i * 22;
        const bh = bHeights[i];
        ctx.fillStyle = '#121e33';
        ctx.fillRect(bx, 106 - bh, 20, bh);
        for (let wy = 100 - bh + 6; wy < 100; wy += 9) {
          for (let wx = bx + 3; wx < bx + 16; wx += 6) {
            const on = Math.sin(i * 13 + wx * 7 + wy * 5 + Math.floor(t * 0.5)) > -0.2;
            if (on) {
              ctx.fillStyle = (wx + wy) % 3 === 0 ? '#ffd27d' : '#bae6fd';
              ctx.fillRect(wx, wy, 3, 4);
            }
          }
        }
      }
      ctx.fillStyle = '#071526';
      ctx.fillRect(0, 106, W, 38);
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = 'rgba(255, 210, 125, 0.28)';
        ctx.fillRect(8 + i * 16 + Math.sin(t * 2.5 + i) * 3, 112 + (i % 3) * 8, 8, 2);
      }
    }
    if (this.tvTrackTitle) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(0, H - 18, W, 18);
      ctx.fillStyle = '#fef3c7';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText(`♪ ${this.tvTrackTitle}`, 8, H - 5);
    }
    this.tvTex.needsUpdate = true;
  }

  _drawSeaChart(miles, headingRad) {
    const ctx = this.mapCtx;
    ctx.fillStyle = '#0e283b';
    ctx.fillRect(0, 0, 256, 192);
    ctx.strokeStyle = 'rgba(120, 190, 225, 0.22)';
    ctx.lineWidth = 1;
    for (let x = 0; x < 256; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 192); ctx.stroke(); }
    for (let y = 0; y < 192; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke(); }
    ctx.save();
    ctx.translate(128, 96);
    ctx.rotate(headingRad || 0);
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(9, 10); ctx.lineTo(-9, 10); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#bae6fd';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(`IRONHEARTH · ${miles.toFixed(1)} nm`, 12, 18);
    this.mapTex.needsUpdate = true;
  }

  _mergeStaticInterior() {
    try { mergeStaticMeshes(this.group, (obj) => !!obj.userData?.noMerge || obj.isLight); } catch {}
    try { mergeStaticMeshes(this.lowerDeckGroup, (obj) => !!obj.userData?.noMerge || obj.isLight); } catch {}
  }

  setLowerDeckVisible(visible) {
    if (this.lowerDeckGroup) this.lowerDeckGroup.visible = !!visible;
  }

  setInsideMode(inside) { this.isInside = !!inside; this.group.visible = this.isInside || this.quality !== 'low'; }
  setQuality(q) { this.quality = q; this.group.visible = this.isInside || this.quality !== 'low'; }
  setInteriorShadows() {}
  getLampLevel() {
    let on = 0;
    for (const p of this.practicalLights) if (p.on) on++;
    return this.practicalLights.length ? on / this.practicalLights.length : 1;
  }
  setTvOn(on) {
    this.tvOn = !!on;
    if (this.tvMat) {
      if (this.tvOn) {
        this.tvMat.map = this.tvTex;
        this.tvMat.color.setHex(0xffffff);
        this.tvMat.emissive.setHex(0xffffff);
        this.tvMat.emissiveMap = this.tvTex;
        this.tvMat.emissiveIntensity = 0.65;
      } else {
        this.tvMat.map = null;
        this.tvMat.color.setHex(0x090c10);
        this.tvMat.emissive.setHex(0x000000);
        this.tvMat.emissiveMap = null;
        this.tvMat.emissiveIntensity = 0;
      }
      this.tvMat.needsUpdate = true;
    }
    if (this.tvLedMat) {
      this.tvLedMat.color.setHex(this.tvOn ? 0x22c55e : 0x7f1d1d);
      this.tvLedMat.emissive.setHex(this.tvOn ? 0x22c55e : 0x7f1d1d);
    }
    return this.tvOn;
  }
  toggleNearestLight(floorOrPos, zVal = 0, xVal = 0) {
    if (!this.practicalLights.length) return null;
    let targetPos;
    if (floorOrPos && typeof floorOrPos === 'object' && floorOrPos.x !== undefined) {
      targetPos = floorOrPos;
    } else {
      const fy = floorOrPos === 2 ? ROOF_Y + 1.2 : floorOrPos === 1 ? UPPER_FLOOR_Y + 1.2 : LOWER_FLOOR_Y + 1.0;
      targetPos = new THREE.Vector3(xVal, fy, zVal);
    }
    let best = this.practicalLights[0], bestD = Infinity;
    for (const p of this.practicalLights) {
      const d = p.pos.distanceTo(targetPos);
      if (d < bestD) { bestD = d; best = p; }
    }
    best.on = !best.on;
    best.light.intensity = best.on ? best.baseIntensity : 0;
    best.bulbMat.color.setHex(best.on ? 0xffd796 : 0x2b2622);
    if (best.bulbMat.emissive) best.bulbMat.emissiveIntensity = best.on ? 0.65 : 0;
    return { name: best.label || best.roomId || 'Cabin', on: best.on, roomId: best.roomId };
  }
  setRoomLight(roomId, on) {
    const next = !!on;
    for (const p of this.practicalLights) {
      if (p.roomId === roomId) {
        p.on = next;
        p.light.intensity = next ? p.baseIntensity : 0;
        p.bulbMat.color.setHex(next ? 0xffd796 : 0x24201c);
        if (p.bulbMat.emissive) p.bulbMat.emissiveIntensity = next ? 0.65 : 0;
      }
    }
  }
  toggleAllLights() {
    const next = !this.practicalLights.some((p) => p.on);
    return this.setAllLights(next);
  }
  setAllLights(on) {
    const next = !!on;
    for (const p of this.practicalLights) {
      p.on = next;
      p.light.intensity = next ? p.baseIntensity : 0;
      p.bulbMat.color.setHex(next ? 0xffd796 : 0x24201c);
      if (p.bulbMat.emissive) p.bulbMat.emissiveIntensity = next ? 0.65 : 0;
    }
    return next;
  }
  toggleShutters() { this.shuttersClosed = !this.shuttersClosed; return this.shuttersClosed; }
  toggleDoor(name) {
    const d = this.doors[name];
    if (!d) return false;
    d.open = !d.open;
    d.collider.active = !d.open;
    return true;
  }
  toggleCurtain(name) {
    const c = this.curtains[name];
    if (!c) return false;
    c.closed = !c.closed;
    return c.closed;
  }
  toggleBBQ() { this.bbqLit = !this.bbqLit; if (this.bbqGlowMesh) this.bbqGlowMesh.visible = this.bbqLit; return this.bbqLit; }
  toggleCabRadio() {
    return this.setCabRadioOn(!this.cabRadioOn);
  }
  setCabRadioOn(on) {
    this.cabRadioOn = !!on;
    if (this.cabRadioDialMat) this.cabRadioDialMat.color.setHex(this.cabRadioOn ? 0xffc86b : 0x3a2e1a);
    return this.cabRadioOn;
  }
  triggerShowerSteam() { this.showerSteamTimer = 7.0; }
  setRestBlanket(show) { if (this.restBlanketMesh) this.restBlanketMesh.visible = !!show; }
  setRoofHatchOpen() {}
  scrapeWindowIce(win) { if (win) { win.iceLevel = 0; this._syncWindowVisual(win); } }
  setAllWindowsIce(level) { for (const w of this.windows) { w.iceLevel = THREE.MathUtils.clamp(level, 0, 1); this._syncWindowVisual(w); } }
  _syncWindowVisual(w) { if (w && w.iceOverlay) w.iceOverlay.material.opacity = w.iceLevel * 0.42; }
  getBrokenWindowCount() { return 0; }
  setDeckRadioOn(on) {
    this.deckRadioOn = !!on;
    if (this.deckRadioDialMat) this.deckRadioDialMat.color.setHex(this.deckRadioOn ? 0xffc86b : 0x332b1c);
    return this.deckRadioOn;
  }
  getAudioLocationInfo(player) {
    const lp = player && player.localPos ? player.localPos : { x: 0, z: 0 };
    const fl = player ? player.floorLevel : 1;
    const isSwimming = player && player.mode === 'swimming';
    const isOpen = isSwimming || fl === 2 || (fl === 1 && lp.z > 1.90);
    const hatchOpen = !!this.doors.door_bridge_hatch?.open;
    const cockpitOpen = !!this.doors.door_cockpit?.open;
    return {
      zone: isOpen ? 'outside' : fl === 0 ? 'lower_floor' : 'cabin',
      indoorFactor: isOpen ? 0.15 : (hatchOpen || cockpitOpen) ? 0.78 : 0.97,
      onRoof: fl === 2,
      rearHatchOpen: !isOpen && (hatchOpen || cockpitOpen),
      bridgeHatchOpen: hatchOpen,
      room: player?.getRoomName?.() || 'Saloon',
    };
  }

  update(dt, tank, state, nextPOI, weather, tempC, dayFraction, player) {
    const t = performance.now() * 0.001;
    if (this.leverPivot) {
      const targetAngle = tank.targetMoving ? -0.45 : 0.45;
      this.leverPivot.rotation.x += (targetAngle - this.leverPivot.rotation.x) * Math.min(1, dt * 8);
    }
    if (this.leverKnobMat) this.leverKnobMat.color.setHex(tank.targetMoving ? 0x22c55e : 0xef4444);
    if (this.wheelMesh && tank.speed > 0.1) this.wheelMesh.rotation.z = Math.sin(t * 0.7) * 0.14;

    // Auto-close stern swim gate if the boat starts moving!
    const sg = this.doors.door_swim_gate;
    if (sg && sg.open && tank && !tank.isStopped()) {
      sg.open = false;
      sg.collider.active = true;
    }

    // Animate hinged, sliding & bridge hatch doors
    for (const d of Object.values(this.doors)) {
      if (d.kind === 'hinged') {
        const tgt = d.open ? d.rotOpen : d.rotClosed;
        d.curRot += (tgt - d.curRot) * Math.min(1, dt * 7);
        d.pivot.rotation.y = d.curRot;
      } else if (d.kind === 'hatch') {
        const tgt = d.open ? d.rotOpen : d.rotClosed;
        d.curRot += (tgt - d.curRot) * Math.min(1, dt * 7);
        d.pivot.rotation.z = d.curRot;
      } else if (d.kind === 'slide') {
        const tgt = d.open ? d.xOpen : d.xClosed;
        d.curX += (tgt - d.curX) * Math.min(1, dt * 6);
        d.mesh.position.x = d.curX;
      }
    }

    // r27 (owner #3): Enforce per-room light isolation (no light leaks through closed doors!)
    this._updateRoomLightIsolation(player);

    // r27 (owner #13): Animate Saloon TV moving scenes while ON
    if (this.tvOn) {
      this._tvAnimAccum += dt;
      if (this._tvAnimAccum >= 0.10) {
        this._tvAnimAccum = 0;
        this._drawTvFrame(t);
      }
    }

    // Animate closable curtains
    for (const c of Object.values(this.curtains)) {
      const tgt = c.closed ? 1 : 0;
      c.progress += (tgt - c.progress) * Math.min(1, dt * 5);
      const sx = 0.24 + c.progress * 0.76;
      c.leftPanel.scale.x = sx;
      c.rightPanel.scale.x = sx;
      const offset = c.width * (0.42 - c.progress * 0.17);
      c.leftPanel.position.x = -offset;
      c.rightPanel.position.x = offset;
    }

    const shTarget = this.shuttersClosed ? 1 : 0;
    this.shutterProgress += (shTarget - this.shutterProgress) * Math.min(1, dt * 4.5);
    for (const w of this.windows) {
      if (w.shutter) {
        w.shutter.visible = this.shutterProgress > 0.01;
        w.shutter.scale.y = Math.max(0.001, this.shutterProgress);
        w.shutter.position.y = (w.h / 2) * (1 - this.shutterProgress);
      }
      if (w.portholeShutter) {
        const ps = w.portholeShutter;
        ps.pivot.visible = this.shutterProgress > 0.01;
        // Swings from open (105 deg) to flush shut (0 deg) over the porthole glass
        ps.pivot.rotation.y = (1 - this.shutterProgress) * 1.85 * ps.outNormalDir;
      }
    }

    for (const sp of this.bbqSmoke) {
      if (!this.bbqLit) { sp.visible = false; continue; }
      sp.visible = true;
      sp.userData.phase = (sp.userData.phase + dt * 0.65) % 1;
      const p = sp.userData.phase;
      sp.position.set(1.62 + Math.sin(t * 1.4 + p * 6) * 0.10, UPPER_FLOOR_Y + 1.06 + p * 1.1, 3.42);
      sp.material.opacity = Math.sin(p * Math.PI) * 0.35;
      sp.scale.setScalar(0.32 + p * 0.40);
    }

    if (this.showerSteamTimer > 0) {
      this.showerSteamTimer = Math.max(0, this.showerSteamTimer - dt);
      for (const sp of this.showerSteam) {
        sp.visible = this.showerSteamTimer > 0.05;
        sp.material.opacity = Math.min(0.32, this.showerSteamTimer * 0.08);
        sp.position.y += dt * 0.10;
        if (sp.position.y > LOWER_FLOOR_Y + 1.65) sp.position.y = LOWER_FLOOR_Y + 0.55;
      }
    }

    if (state && state.planters) {
      for (let i = 0; i < this.planters.length; i++) {
        const pl = state.planters[i];
        if (pl && this.planters[i]) this.planters[i].mesh.scale.set(1, 0.35 + (pl.growth || 0) * 0.008, 1);
      }
    }
    if (this.waterCylinder && state && state.inventory) {
      this.waterCylinder.scale.y = THREE.MathUtils.clamp((state.inventory.water || 0) / 100, 0.08, 1);
    }
    this._chartAccum = (this._chartAccum || 0) + dt;
    if (this._chartAccum > 1.5) {
      this._chartAccum = 0;
      this._drawSeaChart(tank.getMiles ? tank.getMiles() : 0, tank.headingRad || 0);
    }
  }
}
