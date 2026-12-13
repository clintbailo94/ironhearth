import { BODY_SCALE_X } from './dims.js?v=20261213230418';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeStaticMeshes } from '../graphics/mergeStatic.js?v=20261213230418';
import { makePuffSprite } from './tank.js?v=20261213230418';

const CROP_NAMES = ['Potatoes & Greens', 'Beans & Herbs'];
export const LOWER_FLOOR_Y = 1.00;
export const UPPER_FLOOR_Y = 3.15;
export const ROOF_Y = 5.25; // r12: walkable roof deck

export class TankInterior {
  constructor(tankGroup, textures) {
    this.group = new THREE.Group();
    tankGroup.add(this.group);
    // r12: window frames + steel guard bars live on an always-visible shell group (seen from outside too)
    this.shellGroup = new THREE.Group();
    tankGroup.add(this.shellGroup);
    this.textures = textures;

    // AABB collision boxes in tank-local coordinates
    this.colliders = [];
    // Interactable hotspots
    this.interactables = [];

    // Animated interior parts
    this.leverPivot = null;
    this.leverKnobMat = null;
    this.doors = {};
    this.windows = [];
    this.shuttersClosed = false;
    this.shutterProgress = 0; // 0 = open, 1 = slammed down
    this.podShutters = [];
    this.planters = [];
    this.provisionStacks = {};
    this.waterCylinder = null;
    this.waterGaugeCanvas = null;
    this.waterGaugeCtx = null;
    this.waterGaugeTex = null;
    this.showerSteam = [];
    this.showerSteamTimer = 0;
    this.bbqLit = false;
    this.bbqGlowMesh = null;
    this.bbqSmoke = [];
    this.parasolCanopy = null;
    this._parasolOpen = 1;
    this.growLampLight = null;
    this.growLampBarMat = null;
    this.heaterLight = null;
    this.looseProps = [];
    this.suitMeshes = { cold: null, hazmat: null };
    this.practicalLights = [];
    this.shadowInteriorLights = [];
    this.godRays = [];
    this.windowSpills = [];
    this.dustMotes = null;
    this.interiorPropsGroup = new THREE.Group();
    this.group.add(this.interiorPropsGroup);
    this.isInside = true;
    this.quality = 'medium';
    this._interiorShadowsEnabled = false;
    this._tmpEyeLocal = new THREE.Vector3();
    this._tmpReactorPos = new THREE.Vector3(-1.55, UPPER_FLOOR_Y + 1.1, 0.25);
    this.reactorFlickerTimer = 14;
    this.reactorFlickerActive = 0;
    // r20: soft-glow screens allowed to keep subtle emissive (TV, computer monitor, vintage cab radio dial)
    this._softGlowMats = [];
    this.cabRadioOn = false;
    this.cabRadioDialMat = null;

    // Shared materials (reused everywhere to minimize shader programs & draw calls)
    this._mats = {
      metalFloor: new THREE.MeshStandardMaterial({
        map: this.textures.metalFloor,
        normalMap: this.textures.metalFloorNormal,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughnessMap: this.textures.metalFloorRough,
        roughness: 0.78,
        metalness: 0.45,
      }),
      carpet: new THREE.MeshStandardMaterial({
        map: this.textures.carpet,
        normalMap: this.textures.carpetNormal,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.95,
        metalness: 0.0,
      }),
      wall: new THREE.MeshStandardMaterial({
        map: this.textures.interiorWall,
        normalMap: this.textures.interiorWallNormal,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughness: 0.72,
        metalness: 0.24,
      }),
      quiltedWall: new THREE.MeshStandardMaterial({
        map: this.textures.quiltedWall,
        normalMap: this.textures.quiltedWallNormal,
        normalScale: new THREE.Vector2(0.9, 0.9),
        roughness: 0.92,
        metalness: 0.0,
      }),
      wood: new THREE.MeshStandardMaterial({
        map: this.textures.wood,
        normalMap: this.textures.woodNormal,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.74,
        metalness: 0.04,
      }),
      darkWood: new THREE.MeshStandardMaterial({
        map: this.textures.wood,
        normalMap: this.textures.woodNormal,
        normalScale: new THREE.Vector2(0.8, 0.8),
        color: 0xb89674,
        roughness: 0.78,
        metalness: 0.04,
      }),
      ceiling: new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.82, metalness: 0.22 }),
      trim: new THREE.MeshStandardMaterial({ color: 0x303844, roughness: 0.65, metalness: 0.5 }),
      metal: new THREE.MeshStandardMaterial({ color: 0x526070, roughness: 0.55, metalness: 0.65 }),
      chrome: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.88 }),
      copper: new THREE.MeshStandardMaterial({ color: 0xb87333, roughness: 0.35, metalness: 0.82 }),
      brass: new THREE.MeshStandardMaterial({ color: 0xd4a348, roughness: 0.34, metalness: 0.82 }),
      fabric: new THREE.MeshStandardMaterial({
        map: this.textures.fabric,
        normalMap: this.textures.fabricNormal,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughness: 0.92,
      }),
      sofaFabric: new THREE.MeshStandardMaterial({
        map: this.textures.sofaFabric,
        normalMap: this.textures.sofaFabricNormal,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughness: 0.93,
        metalness: 0.0,
      }),
      plaidThrow: new THREE.MeshStandardMaterial({
        map: this.textures.plaidThrow,
        normalMap: this.textures.fabricNormal,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughness: 0.94,
        metalness: 0.0,
        side: THREE.DoubleSide,
      }),
      curtain: new THREE.MeshStandardMaterial({
        color: 0x8c3b28,
        normalMap: this.textures.fabricNormal,
        normalScale: new THREE.Vector2(0.6, 0.6),
        roughness: 0.94,
      }),
      tile: new THREE.MeshStandardMaterial({
        map: this.textures.tile,
        normalMap: this.textures.tileNormal,
        normalScale: new THREE.Vector2(0.9, 0.9),
        roughnessMap: this.textures.tileRough,
        roughness: 0.52,
      }),
      porcelain: new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.22 }),
      frame: new THREE.MeshStandardMaterial({ color: 0x262e38, roughness: 0.62, metalness: 0.58 }),
      bar: new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 0.48, metalness: 0.82 }),
      // r20: outward-only opaque dark smoked privacy glass (FrontSide oriented outward on shellGroup,
      // so it stays dark & glossy from outside in all views/quality presets and is 100% invisible from inside)
      windowTint: new THREE.MeshPhysicalMaterial({
        color: 0x070d14,
        transparent: false,
        opacity: 1.0,
        roughness: 0.06,
        metalness: 0.12,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        reflectivity: 1.0,
        envMapIntensity: 2.2,
        side: THREE.FrontSide,
        depthWrite: true,
      }),
      // r20: matching glossy dark privacy glass for the front windscreen (FrontSide outward on shellGroup)
      windshieldTint: new THREE.MeshPhysicalMaterial({
        color: 0x070d14,
        transparent: false,
        opacity: 1.0,
        roughness: 0.06,
        metalness: 0.12,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        reflectivity: 1.0,
        envMapIntensity: 2.2,
        side: THREE.FrontSide,
        depthWrite: true,
      }),
      aoBlob: new THREE.MeshBasicMaterial({
        map: this.textures.aoBlob,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      }),
      warmLed: new THREE.MeshBasicMaterial({ color: 0xffe2a8 }),
    };

    // Live map table canvas
    this.mapCanvas = document.createElement('canvas');
    this.mapCanvas.width = 256;
    this.mapCanvas.height = 192;
    this.mapCtx = this.mapCanvas.getContext('2d');
    this.mapTex = new THREE.CanvasTexture(this.mapCanvas);
    this.mapTex.colorSpace = THREE.SRGBColorSpace;

    // Live dashboard canvas
    this.dashCanvas = document.createElement('canvas');
    this.dashCanvas.width = 512;
    this.dashCanvas.height = 192;
    this.dashCtx = this.dashCanvas.getContext('2d');
    this.dashTex = new THREE.CanvasTexture(this.dashCanvas);
    this.dashTex.colorSpace = THREE.SRGBColorSpace;
    this.dashUpdateAccum = 0;

    // Gun control radar canvas (static/subtle tactical texture)
    this.gunScreenTex = this._makeGunScreenTexture();
    this.gunStatusTex = this._makeGunStatusTexture();
    this.gaugeDialTex = this._makeGaugeDialTexture();

    this._buildStructure();
    this._buildLowerStorey();
    this._buildUpperStorey();
    this._buildRearBumpSpace();
    this._buildCozyDetailsAndDecals();
    this._buildRoofDeck();
    this._buildCozyExtras();
    this._buildR20FurnitureAndDecor();
    this._buildLighting();
    this._removeSelfGlow();
    this._mergeStaticInterior();
    this._applyBodyScale();
  }

  // r12: roof hatch ladder (upper deck) + a cosy roof deck: decking, deck chair, side table, lantern, plants, fairy lights.
  // Everything on the roof is on shellGroup so it is visible from outside (and merged into few draw calls).
  _buildRoofDeck() {
    const R = ROOF_Y;
    const sh = this.shellGroup;
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = sh) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };
    const steel = new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.55, metalness: 0.75 });
    const yellow = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.5, metalness: 0.4 });
    const hx = -0.35, hz = 0.42; // hatch centre

    // --- Inside: ladder from the upper deck up to a ceiling hatch ---
    for (const lx of [hx - 0.24, hx + 0.24]) {
      add(new THREE.CylinderGeometry(0.026, 0.026, 1.9, 8), steel, lx, UPPER_FLOOR_Y + 0.95, hz, 0, 0, 0, this.group);
    }
    for (let r = 0; r < 6; r++) {
      add(new THREE.CylinderGeometry(0.02, 0.02, 0.48, 8), yellow, hx, UPPER_FLOOR_Y + 0.3 + r * 0.3, hz, 0, 0, Math.PI / 2, this.group);
    }
    // ceiling hatch frame (seen from inside) + daylight square
    for (const [w, d, ox, oz] of [[0.74, 0.08, 0, -0.33], [0.74, 0.08, 0, 0.33], [0.08, 0.74, -0.33, 0], [0.08, 0.74, 0.33, 0]]) {
      add(new THREE.BoxGeometry(w, 0.1, d), steel, hx + ox, 4.98, hz + oz, 0, 0, 0, this.group);
    }
    this._addCollider(hx - 0.28, hx + 0.28, UPPER_FLOOR_Y, 5.0, hz - 0.05, hz + 0.05, 'roof_ladder');
    this.interactables.push({
      id: 'roof_ladder_up', type: 'ladder', pos: new THREE.Vector3(hx, UPPER_FLOOR_Y + 1.5, hz), radius: 1.6,
      data: { dir: 'roof' }, labelFn: () => 'E: Climb up to the Roof Deck',
    });

    // --- Roof: open hatch with coaming + propped lid ---
    for (const [w, d, ox, oz] of [[0.78, 0.1, 0, -0.34], [0.78, 0.1, 0, 0.34], [0.1, 0.78, -0.34, 0], [0.1, 0.78, 0.34, 0]]) {
      add(new THREE.BoxGeometry(w, 0.16, d), steel, hx + ox, R + 0.08, hz + oz);
    }
    // r13: the lid is shut while the player is inside / outside; it only props open while they are up on the roof
    const hatchOpen = new THREE.Group();
    hatchOpen.userData.noMerge = true;
    hatchOpen.visible = false;
    sh.add(hatchOpen);
    add(new THREE.PlaneGeometry(0.6, 0.6), new THREE.MeshBasicMaterial({ color: 0x0c0d0f }), hx, R + 0.02, hz, -Math.PI / 2, 0, 0, hatchOpen);
    add(new THREE.BoxGeometry(0.74, 0.05, 0.74), steel, hx, R + 0.5, hz + 0.39 + 0.02, -1.45, 0, 0, hatchOpen);
    const hatchClosed = new THREE.Group();
    hatchClosed.userData.noMerge = true;
    sh.add(hatchClosed);
    add(new THREE.BoxGeometry(0.76, 0.05, 0.76), steel, hx, R + 0.185, hz, 0, 0, 0, hatchClosed);
    add(new THREE.BoxGeometry(0.26, 0.035, 0.05), yellow, hx, R + 0.23, hz - 0.2, 0, 0, 0, hatchClosed);
    for (const ox of [-0.25, 0.25]) add(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 8), steel, hx + ox, R + 0.19, hz + 0.39, 0, 0, Math.PI / 2, hatchClosed);
    this.roofHatchOpen = hatchOpen;
    this.roofHatchClosed = hatchClosed;
    this.interactables.push({
      id: 'roof_hatch_down', type: 'ladder', pos: new THREE.Vector3(hx, R + 0.6, hz), radius: 1.5,
      data: { dir: 'fromRoof' }, labelFn: () => 'E: Climb down the hatch',
    });

    // --- Roof: rear wooden deck (cosy corner) ---
    const deckCanvas = document.createElement('canvas');
    deckCanvas.width = 256; deckCanvas.height = 128;
    const dc = deckCanvas.getContext('2d');
    for (let i = 0; i < 8; i++) {
      const v = 120 + ((i * 37) % 30);
      dc.fillStyle = `rgb(${v},${Math.round(v * 0.66)},${Math.round(v * 0.4)})`;
      dc.fillRect(0, i * 16, 256, 15);
      dc.fillStyle = 'rgba(40,22,10,0.9)';
      dc.fillRect(0, i * 16 + 15, 256, 1);
      for (let k = 0; k < 6; k++) { dc.fillStyle = 'rgba(70,40,18,0.25)'; dc.fillRect((k * 53 + i * 29) % 256, i * 16 + 3, 40, 1); }
    }
    const deckTex = new THREE.CanvasTexture(deckCanvas);
    deckTex.colorSpace = THREE.SRGBColorSpace;
    const deckMat = new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.85 });
    add(new THREE.BoxGeometry(3.3, 0.04, 1.2), deckMat, 0, R + 0.02, 3.66);

    // Outdoor rug under the chair
    const rugCanvas = document.createElement('canvas');
    rugCanvas.width = 128; rugCanvas.height = 96;
    const rc = rugCanvas.getContext('2d');
    rc.fillStyle = '#8c3b2a'; rc.fillRect(0, 0, 128, 96);
    rc.strokeStyle = '#e8c58a'; rc.lineWidth = 5; rc.strokeRect(8, 8, 112, 80);
    rc.strokeStyle = '#2f5d62'; rc.lineWidth = 3; rc.strokeRect(18, 18, 92, 60);
    for (let i = 0; i < 5; i++) { rc.fillStyle = i % 2 ? '#e8c58a' : '#2f5d62'; rc.beginPath(); rc.arc(30 + i * 17, 48, 5, 0, 7); rc.fill(); }
    const rugTex = new THREE.CanvasTexture(rugCanvas);
    rugTex.colorSpace = THREE.SRGBColorSpace;
    add(new THREE.PlaneGeometry(1.3, 0.95), new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.95 }), 0.1, R + 0.045, 3.66, -Math.PI / 2);

    // Deck chair (wooden frame + striped canvas sling + knitted blanket), facing the rear view
    const cx = 0.05, cz = 3.62;
    const wood = new THREE.MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.7 });
    const stripeCanvas = document.createElement('canvas');
    stripeCanvas.width = 64; stripeCanvas.height = 8;
    const sc = stripeCanvas.getContext('2d');
    ['#e8673a', '#f5e9d3', '#2f6f73', '#f5e9d3'].forEach((c, i) => { sc.fillStyle = c; sc.fillRect(i * 16, 0, 16, 8); });
    const stripeTex = new THREE.CanvasTexture(stripeCanvas);
    stripeTex.colorSpace = THREE.SRGBColorSpace;
    const canvasMat = new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.9, side: THREE.DoubleSide });
    const chair = new THREE.Group();
    chair.position.set(cx, R + 0.04, cz);
    sh.add(chair);
    for (const sx of [-0.3, 0.3]) {
      add(new THREE.BoxGeometry(0.04, 0.05, 1.0), wood, sx, 0.28, 0.0, -0.45, 0, 0, chair);   // back leg / rail
      add(new THREE.BoxGeometry(0.04, 0.05, 0.62), wood, sx, 0.22, 0.12, 0.62, 0, 0, chair);  // front leg
      add(new THREE.BoxGeometry(0.05, 0.04, 0.5), wood, sx, 0.46, 0.16, 0, 0, 0, chair);      // armrest
    }
    add(new THREE.BoxGeometry(0.64, 0.04, 0.04), wood, 0, 0.06, 0.42, 0, 0, 0, chair);
    add(new THREE.BoxGeometry(0.64, 0.04, 0.04), wood, 0, 0.62, -0.42, 0, 0, 0, chair);
    // canvas sling: seat + back
    add(new THREE.PlaneGeometry(0.56, 0.6), canvasMat, 0, 0.26, 0.22, -Math.PI / 2 + 0.28, 0, Math.PI / 2, chair);
    add(new THREE.PlaneGeometry(0.56, 0.62), canvasMat, 0, 0.5, -0.24, -0.55, 0, Math.PI / 2, chair);
    // folded knitted blanket + cushion
    add(new THREE.BoxGeometry(0.5, 0.08, 0.34), new THREE.MeshStandardMaterial({ color: 0xb8433a, roughness: 0.95 }), 0.02, 0.33, 0.26, 0.28, 0, 0, chair);
    add(new THREE.BoxGeometry(0.42, 0.24, 0.1), new THREE.MeshStandardMaterial({ color: 0xe9dcc3, roughness: 0.95 }), 0, 0.56, -0.2, -0.55, 0, 0, chair);
    this._addCollider(cx - 0.34, cx + 0.34, R, R + 0.9, cz - 0.5, cz + 0.48, 'roof_chair');
    this.interactables.push({
      id: 'roof_chair', type: 'lounge', pos: new THREE.Vector3(cx, R + 0.5, cz), radius: 1.6,
      data: { pose: 'roofChair' }, labelFn: () => 'E: Sit in the deck chair',
    });

    // Little side table with a mug, a book and a lantern
    const tx = 0.74, tz = 3.5;
    add(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 16), wood, tx, R + 0.5, tz);
    add(new THREE.CylinderGeometry(0.025, 0.03, 0.48, 8), wood, tx, R + 0.26, tz);
    add(new THREE.CylinderGeometry(0.16, 0.18, 0.03, 12), wood, tx, R + 0.035, tz);
    add(new THREE.CylinderGeometry(0.04, 0.035, 0.09, 10), new THREE.MeshStandardMaterial({ color: 0x2f6f73, roughness: 0.5 }), tx - 0.1, R + 0.56, tz + 0.06);
    add(new THREE.BoxGeometry(0.16, 0.03, 0.22), new THREE.MeshStandardMaterial({ color: 0x7a2e2e, roughness: 0.8 }), tx + 0.08, R + 0.53, tz - 0.08, 0, 0.3, 0);
    const lanternGlow = new THREE.MeshStandardMaterial({ color: 0xffc77a, emissive: 0xffa33a, emissiveIntensity: 2.2, roughness: 0.4 });
    add(new THREE.CylinderGeometry(0.055, 0.055, 0.13, 10), lanternGlow, tx + 0.06, R + 0.6, tz + 0.1);
    add(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 10), steel, tx + 0.06, R + 0.68, tz + 0.1);
    add(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 10), steel, tx + 0.06, R + 0.525, tz + 0.1);
    add(new THREE.TorusGeometry(0.04, 0.006, 4, 10, Math.PI), steel, tx + 0.06, R + 0.69, tz + 0.1);
    this._addCollider(tx - 0.26, tx + 0.26, R, R + 0.6, tz - 0.26, tz + 0.26);

    // Potted plants in the rear corners
    const pot = new THREE.MeshStandardMaterial({ color: 0xa4552e, roughness: 0.85 });
    const leaf = new THREE.MeshStandardMaterial({ color: 0x3f7d3a, roughness: 0.8 });
    const leaf2 = new THREE.MeshStandardMaterial({ color: 0x5c9a45, roughness: 0.8 });
    for (const [px, pz] of [[-1.42, 4.02], [-0.62, 4.06], [0.86, 4.06]]) {
      add(new THREE.CylinderGeometry(0.17, 0.13, 0.3, 10), pot, px, R + 0.15, pz);
      for (let k = 0; k < 5; k++) {
        const a = k * 1.26;
        add(new THREE.IcosahedronGeometry(0.13 - k * 0.012, 0), k % 2 ? leaf : leaf2, px + Math.cos(a) * 0.08, R + 0.38 + k * 0.05, pz + Math.sin(a) * 0.08);
      }
      this._addCollider(px - 0.2, px + 0.2, R, R + 0.6, pz - 0.2, pz + 0.2);
    }

    // Warm fairy lights strung along the top rails (sagging between stanchions)
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0xffe0a8, emissive: 0xffb04a, emissiveIntensity: 2.6 });
    const wireMat = new THREE.MeshBasicMaterial({ color: 0x1a1a1a });
    const string = (x0, z0, x1, z1) => {
      const n = Math.max(4, Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.3));
      const pts = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const seg = (t * 4) % 1;
        pts.push(new THREE.Vector3(x0 + (x1 - x0) * t, 5.8 - Math.sin(seg * Math.PI) * 0.12, z0 + (z1 - z0) * t));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      add(new THREE.TubeGeometry(curve, n * 3, 0.006, 3, false), wireMat, 0, 0, 0);
      for (let i = 1; i < n; i++) add(new THREE.SphereGeometry(0.028, 6, 4), bulbMat, pts[i].x, pts[i].y - 0.03, pts[i].z);
    };
    string(-1.76, 2.85, -1.76, 4.28);
    string(-1.76, 4.28, 1.76, 4.28);
    string(1.76, 4.28, 1.76, 2.85);

    // =========================================================================
    // r20b: FREED ROOF SPACE — Dog play spot, sun lounger, BBQ spot & extras
    // =========================================================================
    const darkSteel = new THREE.MeshStandardMaterial({ color: 0x1b2026, roughness: 0.48, metalness: 0.72 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.88 });
    const cream = new THREE.MeshStandardMaterial({ color: 0xefe6d5, roughness: 0.88 });
    const terra = new THREE.MeshStandardMaterial({ color: 0xb84a32, roughness: 0.82 });
    const teal = new THREE.MeshStandardMaterial({ color: 0x2b6e78, roughness: 0.62, metalness: 0.12 });

    // --- 1. Dog play spot for Rusty (front-left: x = -1.56..-0.32, z = -1.24..-0.20) ---
    {
      const gx = -0.94, gz = -0.72;
      const grassCanvas = document.createElement('canvas');
      grassCanvas.width = 128; grassCanvas.height = 128;
      const gc = grassCanvas.getContext('2d');
      gc.fillStyle = '#3b7a38';
      gc.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 600; i++) {
        const px = (i * 37) % 128;
        const py = (i * 73 + (i >> 3) * 19) % 128;
        gc.fillStyle = i % 3 === 0 ? '#4f9646' : i % 3 === 1 ? '#2e632c' : '#61a854';
        gc.fillRect(px, py, 2, 3);
      }
      const grassTex = new THREE.CanvasTexture(grassCanvas);
      grassTex.colorSpace = THREE.SRGBColorSpace;
      const grassMat = new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.95 });
      add(new THREE.BoxGeometry(1.24, 0.025, 1.04), grassMat, gx, R + 0.013, gz);

      // Low wooden edging & corner posts (open on the south side for Rusty & player)
      const edgeWood = new THREE.MeshStandardMaterial({ color: 0x7c5130, roughness: 0.78 });
      // Front edging (z = -1.24)
      add(new THREE.BoxGeometry(1.28, 0.14, 0.05), edgeWood, gx, R + 0.08, gz - 0.52);
      // Left edging (x = -1.56)
      add(new THREE.BoxGeometry(0.05, 0.14, 1.06), edgeWood, gx - 0.62, R + 0.08, gz);
      // Partial right edging (x = -0.32, z = -1.24..-0.45)
      add(new THREE.BoxGeometry(0.05, 0.14, 0.80), edgeWood, gx + 0.62, R + 0.08, gz - 0.12);
      for (const [px, pz] of [[-1.56, -1.24], [-0.32, -1.24], [-1.56, -0.20], [-0.32, -0.45]]) {
        add(new THREE.BoxGeometry(0.075, 0.24, 0.075), edgeWood, px, R + 0.12, pz);
      }

      // Bright play ball
      const ballMat = new THREE.MeshStandardMaterial({ color: 0xc4e538, roughness: 0.72 });
      add(new THREE.SphereGeometry(0.055, 10, 8), ballMat, -0.68, R + 0.08, -0.58);

      // Twisted rope toy (two coloured knotted segments)
      const ropeA = new THREE.MeshStandardMaterial({ color: 0xd96b27, roughness: 0.92 });
      const ropeB = new THREE.MeshStandardMaterial({ color: 0xe8dec8, roughness: 0.92 });
      add(new THREE.CapsuleGeometry(0.022, 0.18, 4, 6), ropeA, -1.08, R + 0.048, -0.92, 0.2, 0.6, Math.PI / 2);
      add(new THREE.CapsuleGeometry(0.022, 0.16, 4, 6), ropeB, -1.06, R + 0.052, -0.90, -0.2, 0.8, Math.PI / 2);
      add(new THREE.SphereGeometry(0.034, 8, 6), ropeA, -1.18, R + 0.052, -0.86);
      add(new THREE.SphereGeometry(0.034, 8, 6), ropeB, -0.96, R + 0.052, -0.97);

      // Chew bone (shaft + 4 knobs)
      const boneMat = new THREE.MeshStandardMaterial({ color: 0xf0e4c8, roughness: 0.75 });
      add(new THREE.CylinderGeometry(0.022, 0.022, 0.18, 8), boneMat, -0.76, R + 0.048, -0.98, Math.PI / 2, 0, 0.45);
      for (const [bx, bz] of [[-0.84, -1.03], [-0.82, -0.97], [-0.70, -0.99], [-0.68, -0.93]]) {
        add(new THREE.SphereGeometry(0.028, 8, 6), boneMat, bx, R + 0.048, bz);
      }

      // Stainless water bowl + water surface
      const bx = -1.38, bz = -0.38;
      add(new THREE.CylinderGeometry(0.115, 0.135, 0.08, 14), chrome, bx, R + 0.065, bz);
      add(new THREE.CircleGeometry(0.102, 14), new THREE.MeshStandardMaterial({ color: 0x3b82a6, roughness: 0.12, metalness: 0.2 }), bx, R + 0.098, bz, -Math.PI / 2);

      this._addCollider(-0.37, -0.27, R, R + 0.35, -1.24, -0.45, 'roof_dog_fence');
      this._addCollider(-1.52, -1.24, R, R + 0.25, -0.52, -0.24, 'roof_dog_bowl');
    }

    // --- 2. Sun lounger / lying bench + small outdoor rug + parasol + cool box (mid-right) ---
    {
      const lx = 1.04, lz = 1.48;
      // Small woven outdoor rug under the lounger
      const lRugCanvas = document.createElement('canvas');
      lRugCanvas.width = 96; lRugCanvas.height = 128;
      const lrc = lRugCanvas.getContext('2d');
      lrc.fillStyle = '#d8c3a5'; lrc.fillRect(0, 0, 96, 128);
      for (let y = 8; y < 120; y += 16) {
        lrc.fillStyle = (y / 16) % 2 === 0 ? '#2f5d62' : '#b84a32';
        lrc.fillRect(6, y, 84, 6);
      }
      lrc.strokeStyle = '#6b4c35'; lrc.lineWidth = 4; lrc.strokeRect(3, 3, 90, 122);
      const lRugTex = new THREE.CanvasTexture(lRugCanvas);
      lRugTex.colorSpace = THREE.SRGBColorSpace;
      add(new THREE.PlaneGeometry(1.16, 1.88), new THREE.MeshStandardMaterial({ map: lRugTex, roughness: 0.95 }), lx - 0.02, R + 0.008, lz, -Math.PI / 2);

      // Sun lounger wooden frame
      const lounger = new THREE.Group();
      lounger.position.set(lx, R, lz);
      sh.add(lounger);
      for (const sx of [-0.30, 0.30]) {
        add(new THREE.BoxGeometry(0.05, 0.06, 1.62), wood, sx, 0.30, 0, 0, 0, 0, lounger);
        add(new THREE.BoxGeometry(0.05, 0.28, 0.05), wood, sx, 0.14, -0.72, 0, 0, 0, lounger);
        add(new THREE.BoxGeometry(0.05, 0.28, 0.05), wood, sx, 0.14, 0.72, 0, 0, 0, lounger);
        // Backrest side struts
        add(new THREE.BoxGeometry(0.04, 0.04, 0.68), wood, sx, 0.50, -0.50, 0.56, 0, 0, lounger);
        // Support prop behind backrest
        add(new THREE.BoxGeometry(0.035, 0.38, 0.035), wood, sx, 0.44, -0.68, -0.35, 0, 0, lounger);
      }
      add(new THREE.BoxGeometry(0.64, 0.04, 0.05), wood, 0, 0.28, 0.76, 0, 0, 0, lounger);
      add(new THREE.BoxGeometry(0.64, 0.04, 0.05), wood, 0, 0.28, -0.76, 0, 0, 0, lounger);

      // Padded cushion (flat seat/leg section + reclining backrest)
      const padMat = new THREE.MeshStandardMaterial({ color: 0xe6dcc8, roughness: 0.92 });
      add(new THREE.BoxGeometry(0.58, 0.09, 1.02), padMat, 0, 0.36, 0.28, 0, 0, 0, lounger);
      add(new THREE.BoxGeometry(0.58, 0.09, 0.64), padMat, 0, 0.53, -0.48, 0.56, 0, 0, lounger);
      // Rolled headrest cushion + folded terracotta towel at the foot
      add(new THREE.CylinderGeometry(0.075, 0.075, 0.48, 10), teal, 0, 0.70, -0.68, 0, 0, Math.PI / 2, lounger);
      add(new THREE.BoxGeometry(0.46, 0.06, 0.28), terra, 0.02, 0.43, 0.60, 0, 0.08, 0, lounger);

      this._addCollider(lx - 0.36, lx + 0.36, R, R + 0.80, lz - 0.84, lz + 0.84, 'roof_lounger');
      this.interactables.push({
        id: 'roof_lounger', type: 'lounge', pos: new THREE.Vector3(lx, R + 0.5, lz), radius: 1.6,
        data: { pose: 'roofLounger' }, labelFn: () => 'E: Lie on the sun lounger',
      });

      // Parasol beside the lounger (folds smoothly when driving)
      const px = 1.52, pz = 2.02;
      add(new THREE.CylinderGeometry(0.18, 0.20, 0.07, 14), darkSteel, px, R + 0.035, pz);
      add(new THREE.CylinderGeometry(0.024, 0.028, 2.08, 8), wood, px, R + 1.07, pz);
      const canopy = new THREE.Group();
      canopy.position.set(px, R + 2.06, pz);
      canopy.userData.noMerge = true;
      sh.add(canopy);
      const paraCanvas = document.createElement('canvas');
      paraCanvas.width = 64; paraCanvas.height = 8;
      const pc = paraCanvas.getContext('2d');
      for (let i = 0; i < 8; i++) {
        pc.fillStyle = i % 2 === 0 ? '#c45136' : '#f2e8d5';
        pc.fillRect(i * 8, 0, 8, 8);
      }
      const paraTex = new THREE.CanvasTexture(paraCanvas);
      paraTex.colorSpace = THREE.SRGBColorSpace;
      const paraMat = new THREE.MeshStandardMaterial({ map: paraTex, roughness: 0.85, side: THREE.DoubleSide });
      const dome = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.34, 8, 1, true), paraMat);
      dome.position.set(0, -0.14, 0);
      dome.castShadow = true;
      canopy.add(dome);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), wood);
      finial.position.set(0, 0.05, 0);
      canopy.add(finial);
      this.parasolCanopy = canopy;
      this._addCollider(px - 0.12, px + 0.12, R, R + 2.2, pz - 0.12, pz + 0.12, 'roof_parasol');

      // Cool box beside the lounger head
      const cbx = 1.44, cbz = 0.48;
      add(new THREE.BoxGeometry(0.36, 0.26, 0.44), teal, cbx, R + 0.13, cbz);
      add(new THREE.BoxGeometry(0.38, 0.06, 0.46), cream, cbx, R + 0.29, cbz);
      add(new THREE.BoxGeometry(0.03, 0.05, 0.08), darkSteel, cbx - 0.19, R + 0.25, cbz);
      for (const hz of [-0.23, 0.23]) {
        add(new THREE.BoxGeometry(0.14, 0.025, 0.025), cream, cbx, R + 0.22, cbz + hz);
      }
      this._addCollider(cbx - 0.20, cbx + 0.20, R, R + 0.45, cbz - 0.24, cbz + 0.24, 'roof_coolbox');
    }

    // --- 3. Barbecue spot (front-right, away from hatch: kettle BBQ, side table, gas bottle & charcoal bag) ---
    {
      const qx = 1.24, qz = -0.82;
      // Kettle BBQ tripod legs + ash tray + wheels
      for (const [ox, oz, rx, rz] of [[-0.14, -0.14, -0.14, 0.14], [0.14, -0.14, -0.14, -0.14], [0, 0.16, 0.16, 0]]) {
        add(new THREE.CylinderGeometry(0.014, 0.014, 0.66, 6), chrome, qx + ox, R + 0.32, qz + oz, rx, 0, rz);
      }
      add(new THREE.CylinderGeometry(0.16, 0.14, 0.02, 12), chrome, qx, R + 0.22, qz);
      for (const wx of [-0.18, 0.18]) {
        add(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 10), darkSteel, qx + wx, R + 0.055, qz - 0.17, 0, 0, Math.PI / 2);
      }
      // Enamelled black kettle bowl
      const bowlMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.34, metalness: 0.62, side: THREE.DoubleSide });
      add(new THREE.SphereGeometry(0.28, 14, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), bowlMat, qx, R + 0.78, qz);
      // Dark charcoal bed inside
      add(new THREE.CylinderGeometry(0.22, 0.18, 0.04, 12), new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.96 }), qx, R + 0.68, qz);
      // Glowing coals when lit (ONLY new emissive on roof!)
      const glowMat = new THREE.MeshStandardMaterial({
        color: 0xff5a1f,
        emissive: 0xff4500,
        emissiveIntensity: 1.9,
        roughness: 0.7,
      });
      const bbqGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.18, 0.03, 12), glowMat);
      bbqGlow.position.set(qx, R + 0.70, qz);
      bbqGlow.visible = false;
      bbqGlow.userData.noMerge = true;
      sh.add(bbqGlow);
      this.bbqGlowMesh = bbqGlow;

      // Chrome grill grate
      add(new THREE.TorusGeometry(0.26, 0.008, 6, 18), chrome, qx, R + 0.77, qz, Math.PI / 2);
      for (let g = -3; g <= 3; g++) {
        const halfLen = Math.sqrt(Math.max(0.01, 0.25 * 0.25 - (g * 0.065) * (g * 0.065))) * 2;
        add(new THREE.CylinderGeometry(0.005, 0.005, halfLen, 4), chrome, qx + g * 0.065, R + 0.77, qz, Math.PI / 2);
      }
      // Propped kettle lid resting on back rim
      const lid = new THREE.Group();
      lid.position.set(qx + 0.22, R + 0.86, qz - 0.14);
      lid.rotation.set(-0.35, -0.45, -1.05);
      sh.add(lid);
      add(new THREE.SphereGeometry(0.275, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), bowlMat, 0, -0.06, 0, 0, 0, 0, lid);
      add(new THREE.BoxGeometry(0.14, 0.025, 0.03), wood, 0, 0.24, 0, 0, 0, 0, lid);

      // Cheap soft puff smoke sprites for BBQ when lit (reuses tank.js soft puff sprite)
      const smokeGrp = new THREE.Group();
      smokeGrp.userData.noMerge = true;
      sh.add(smokeGrp);
      for (let i = 0; i < 4; i++) {
        const sp = makePuffSprite(0xd6dde4, 0.34, 0);
        sp.position.set(qx, R + 0.88, qz);
        sp.visible = false;
        smokeGrp.add(sp);
        this.bbqSmoke.push({ mesh: sp, phase: i / 4, baseX: qx, baseY: R + 0.86, baseZ: qz });
      }

      this._addCollider(qx - 0.30, qx + 0.30, R, R + 1.05, qz - 0.30, qz + 0.30, 'roof_bbq');
      this.interactables.push({
        id: 'roof_bbq', type: 'roof_bbq', pos: new THREE.Vector3(qx, R + 0.8, qz), radius: 1.6,
        labelFn: () => (this.bbqLit ? 'E: BBQ: put out' : 'E: BBQ: light'),
      });

      // Little BBQ side prep table with plates & tongs
      const btx = 0.48, btz = -0.96;
      add(new THREE.BoxGeometry(0.60, 0.04, 0.40), wood, btx, R + 0.74, btz);
      add(new THREE.BoxGeometry(0.54, 0.03, 0.34), wood, btx, R + 0.24, btz);
      for (const [lx2, lz2] of [[-0.27, -0.17], [0.27, -0.17], [-0.27, 0.17], [0.27, 0.17]]) {
        add(new THREE.CylinderGeometry(0.015, 0.015, 0.74, 6), darkSteel, btx + lx2, R + 0.37, btz + lz2);
      }
      // Stack of 3 ceramic plates
      for (let p = 0; p < 3; p++) {
        add(new THREE.CylinderGeometry(0.11, 0.085, 0.016, 12), cream, btx - 0.14, R + 0.77 + p * 0.017, btz - 0.02);
      }
      // Metal tongs resting on table
      add(new THREE.BoxGeometry(0.015, 0.01, 0.24), chrome, btx + 0.08, R + 0.768, btz + 0.02, 0, 0.22, 0);
      add(new THREE.BoxGeometry(0.015, 0.01, 0.24), chrome, btx + 0.11, R + 0.768, btz + 0.02, 0, 0.04, 0);
      // Sauce bottle
      add(new THREE.CylinderGeometry(0.024, 0.026, 0.13, 8), terra, btx + 0.21, R + 0.825, btz - 0.08);
      this._addCollider(btx - 0.32, btx + 0.32, R, R + 0.85, btz - 0.23, btz + 0.23, 'roof_bbq_table');

      // Gas bottle + charcoal bag beside the BBQ
      const gbx = 1.46, gbz = -0.34;
      const gasMat = new THREE.MeshStandardMaterial({ color: 0xb93829, roughness: 0.45, metalness: 0.35 });
      add(new THREE.CylinderGeometry(0.125, 0.125, 0.40, 12), gasMat, gbx, R + 0.20, gbz);
      add(new THREE.SphereGeometry(0.125, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), gasMat, gbx, R + 0.40, gbz);
      add(new THREE.TorusGeometry(0.07, 0.014, 6, 12), gasMat, gbx, R + 0.51, gbz, Math.PI / 2);
      add(new THREE.CylinderGeometry(0.018, 0.018, 0.07, 8), new THREE.MeshStandardMaterial({ color: 0xc9a227, roughness: 0.35, metalness: 0.75 }), gbx, R + 0.52, gbz);
      // Kraft paper charcoal bag
      const bagMat = new THREE.MeshStandardMaterial({ color: 0x8b6b4a, roughness: 0.94 });
      add(new THREE.BoxGeometry(0.18, 0.36, 0.12), bagMat, 1.44, R + 0.18, -0.12, 0.10, -0.18, 0.05);
      add(new THREE.BoxGeometry(0.185, 0.08, 0.125), darkSteel, 1.44, R + 0.22, -0.12, 0.10, -0.18, 0.05);
      this._addCollider(1.26, 1.66, R, R + 0.65, -0.48, -0.02, 'roof_bbq_fuel');
    }

    // --- 4. Extra roof touches: herb planter trough (left rail) & front potted plant ---
    {
      const hbx = -1.46, hbz = 1.50;
      const soilMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.96 });
      add(new THREE.BoxGeometry(0.34, 0.30, 0.90), wood, hbx, R + 0.15, hbz);
      add(new THREE.BoxGeometry(0.28, 0.04, 0.84), soilMat, hbx, R + 0.29, hbz);
      for (let i = 0; i < 6; i++) {
        const hz2 = hbz - 0.32 + i * 0.13;
        add(new THREE.IcosahedronGeometry(0.10 + (i % 2) * 0.025, 0), i % 2 ? leaf : leaf2, hbx + ((i % 3) - 1) * 0.04, R + 0.38 + (i % 2) * 0.03, hz2);
      }
      this._addCollider(hbx - 0.19, hbx + 0.19, R, R + 0.60, hbz - 0.47, hbz + 0.47, 'roof_herbbox');

      // Potted plant tucked by front rail between dog spot and BBQ table
      const fpx = -0.04, fpz = -1.18;
      add(new THREE.CylinderGeometry(0.16, 0.12, 0.28, 10), pot, fpx, R + 0.14, fpz);
      for (let k = 0; k < 5; k++) {
        const a = k * 1.26;
        add(new THREE.IcosahedronGeometry(0.12 - k * 0.01, 0), k % 2 ? leaf : leaf2, fpx + Math.cos(a) * 0.07, R + 0.35 + k * 0.045, fpz + Math.sin(a) * 0.07);
      }
      this._addCollider(fpx - 0.18, fpx + 0.18, R, R + 0.60, fpz - 0.18, fpz + 0.18, 'roof_plant_front');
    }

    // Roof colliders for exhaust, mast and rain funnel (r20b: solar array moved to bump-box roof)
    this._addCollider(-1.59, -0.97, R, R + 1.6, 2.22, 3.68, 'roof_exhaust');
    this._addCollider(1.2, 1.58, R, R + 1.0, 3.45, 3.85, 'roof_mast');
    this._addCollider(0.85, 1.45, R, R + 1.0, 2.65, 3.25, 'roof_funnel');
    // Side ladder top (right rear) - climb down to the ground when stopped
    this.interactables.push({
      id: 'roof_side_ladder', type: 'roof_side_down', pos: new THREE.Vector3(1.6, R + 0.6, 3.78), radius: 1.3,
      labelFn: () => 'E: Climb down the side ladder',
    });
  }

  // r12: extra home comforts — pictures, plants, kettle, mugs, teddy, candles, runner rug, clock, blanket basket.
  _buildCozyExtras() {
    const U = UPPER_FLOOR_Y, L = LOWER_FLOOR_Y;
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.receiveShadow = true;
      this.group.add(m);
      return m;
    };
    const std = (color, rough = 0.7, metal = 0.05) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    const canvasMat = (w, h, draw) => {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      draw(c.getContext('2d'), w, h);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 });
    };
    const wood = this._mats.wood, darkWood = this._mats.darkWood;
    const glow = this._mats.warmLed;
    const leafA = std(0x3f7d3a, 0.8), leafB = std(0x5a9a3c, 0.8), terracotta = std(0xb5562f, 0.85);

    // --- Painted pictures in wooden frames (canvas art, no external images) ---
    const paintings = [
      (g, w, h) => { // sunset over hills
        const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#f6a35c'); sky.addColorStop(0.6, '#f9d08b'); sky.addColorStop(1, '#e9b77a');
        g.fillStyle = sky; g.fillRect(0, 0, w, h);
        g.fillStyle = '#fff1c1'; g.beginPath(); g.arc(w * 0.62, h * 0.52, h * 0.14, 0, 7); g.fill();
        g.fillStyle = '#7a5a8c'; g.beginPath(); g.moveTo(0, h * 0.7); g.quadraticCurveTo(w * 0.3, h * 0.45, w * 0.6, h * 0.68); g.quadraticCurveTo(w * 0.8, h * 0.55, w, h * 0.66); g.lineTo(w, h); g.lineTo(0, h); g.fill();
        g.fillStyle = '#4b3a5e'; g.beginPath(); g.moveTo(0, h * 0.85); g.quadraticCurveTo(w * 0.5, h * 0.7, w, h * 0.88); g.lineTo(w, h); g.lineTo(0, h); g.fill();
      },
      (g, w, h) => { // sea and sailing boat
        g.fillStyle = '#9fd3e6'; g.fillRect(0, 0, w, h * 0.55);
        g.fillStyle = '#2f6f8f'; g.fillRect(0, h * 0.55, w, h * 0.45);
        g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 2;
        for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(10 + i * 18, h * 0.7 + (i % 3) * 9); g.lineTo(26 + i * 18, h * 0.7 + (i % 3) * 9); g.stroke(); }
        g.fillStyle = '#5b3a22'; g.fillRect(w * 0.38, h * 0.52, w * 0.26, h * 0.06);
        g.fillStyle = '#fafafa'; g.beginPath(); g.moveTo(w * 0.5, h * 0.18); g.lineTo(w * 0.5, h * 0.5); g.lineTo(w * 0.66, h * 0.5); g.fill();
        g.fillStyle = '#e8613c'; g.beginPath(); g.moveTo(w * 0.48, h * 0.24); g.lineTo(w * 0.48, h * 0.5); g.lineTo(w * 0.38, h * 0.5); g.fill();
      },
      (g, w, h) => { // family photo: two people + dog on a beach (warm sepia)
        g.fillStyle = '#d9c3a0'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#c4a57a'; g.fillRect(0, h * 0.62, w, h * 0.38);
        const person = (x, s, col) => { g.fillStyle = col; g.beginPath(); g.arc(x, h * 0.32, 9 * s, 0, 7); g.fill(); g.fillRect(x - 9 * s, h * 0.38, 18 * s, 34 * s); };
        person(w * 0.36, 1.05, '#5d4632'); person(w * 0.56, 0.95, '#7b5236');
        g.fillStyle = '#6b4a2e'; g.fillRect(w * 0.7, h * 0.68, 22, 10); g.beginPath(); g.arc(w * 0.7 + 24, h * 0.66, 6, 0, 7); g.fill();
        g.strokeStyle = 'rgba(80,50,20,0.25)'; g.lineWidth = 10; g.strokeRect(0, 0, w, h);
      },
      (g, w, h) => { // botanical print
        g.fillStyle = '#f3ead6'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#3d6b35'; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, h * 0.9); g.quadraticCurveTo(w * 0.45, h * 0.5, w / 2, h * 0.12); g.stroke();
        g.fillStyle = '#5c8f4a';
        for (let i = 0; i < 6; i++) { const y = h * (0.25 + i * 0.1); const s = i % 2 ? 1 : -1; g.beginPath(); g.ellipse(w / 2 + s * 16, y, 16, 7, s * 0.5, 0, 7); g.fill(); }
        g.fillStyle = '#7a6a50'; g.font = '10px serif'; g.fillText('Fern', w / 2 - 10, h * 0.97);
      },
    ];
    const frameMat = darkWood;
    const picture = (art, x, y, z, ry, pw, ph) => {
      const grp = new THREE.Group();
      grp.position.set(x, y, z); grp.rotation.y = ry;
      const f = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.06, ph + 0.06, 0.03), frameMat); grp.add(f);
      const art3 = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), canvasMat(128, Math.round(128 * ph / pw), paintings[art]));
      art3.position.z = 0.017; grp.add(art3);
      this.group.add(grp);
    };
    const LW = -1.62, RW = 1.62; // wall faces (unscaled)
    picture(0, LW, U + 1.05, 1.35, Math.PI / 2, 0.52, 0.38);      // upper left, between kitchen and workbench
    picture(2, LW, U + 1.5, 1.35, Math.PI / 2, 0.26, 0.2);        // small family photo above it
    picture(1, 0.0, U + 1.35, 4.2, Math.PI, 0.5, 0.36);           // upper rear wall, above the hatch
    picture(3, LW, L + 1.6, 0.98, Math.PI / 2, 0.28, 0.38);      // lower corridor, left wall
    picture(2, -1.0, L + 1.7, -1.98, 0, 0.3, 0.22);               // bedroom: family photo over the headboard

    // --- Wooden wall clock (upper left) ---
    {
      const grp = new THREE.Group();
      grp.position.set(LW, U + 1.5, 1.0); grp.rotation.y = Math.PI / 2;
      grp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.03, 20).rotateX(Math.PI / 2), wood));
      const face = new THREE.Mesh(new THREE.CircleGeometry(0.11, 20), canvasMat(64, 64, (g) => {
        g.fillStyle = '#f5ecd9'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#3b2a1a';
        for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; g.fillRect(32 + Math.sin(a) * 26 - 1.5, 32 - Math.cos(a) * 26 - 1.5, 3, 3); }
        g.strokeStyle = '#2b1d10'; g.lineWidth = 3; g.beginPath(); g.moveTo(32, 32); g.lineTo(32, 14); g.stroke();
        g.lineWidth = 2; g.beginPath(); g.moveTo(32, 32); g.lineTo(46, 38); g.stroke();
      }));
      face.position.z = 0.017; grp.add(face);
      this.group.add(grp);
    }

    // --- Kitchen: whistling kettle on the back burner, mug rail, herb pots on a little shelf ---
    {
      const kettleMat = std(0xc0392b, 0.35, 0.3);
      add(new THREE.SphereGeometry(0.085, 14, 10, 0, 6.283, 0, 1.9), kettleMat, -1.28, U + 0.95, -1.2);
      add(new THREE.CylinderGeometry(0.012, 0.018, 0.12, 6), kettleMat, -1.2, U + 0.98, -1.2, 0, 0, -0.9);
      add(new THREE.TorusGeometry(0.06, 0.01, 6, 12, Math.PI), std(0x1f1f1f, 0.6), -1.28, U + 1.03, -1.2, 0, Math.PI / 2, 0);
      // mug rail with hanging mugs above the counter
      add(new THREE.CylinderGeometry(0.01, 0.01, 0.7, 6), this._mats.brass, -1.6, U + 1.42, -0.95, Math.PI / 2, 0, 0);
      const mugCols = [0xe9c46a, 0x2a9d8f, 0xe76f51, 0xf4f1de];
      mugCols.forEach((c, i) => {
        const z = -1.24 + i * 0.19;
        add(new THREE.CylinderGeometry(0.04, 0.036, 0.085, 10), std(c, 0.35), -1.57, U + 1.33, z);
      });
      // small shelf with herb pots
      add(new THREE.BoxGeometry(0.16, 0.025, 0.62), wood, -1.56, U + 1.62, -0.95);
      for (let i = 0; i < 3; i++) {
        const z = -1.17 + i * 0.22;
        add(new THREE.CylinderGeometry(0.045, 0.035, 0.08, 8), terracotta, -1.56, U + 1.675, z);
        add(new THREE.IcosahedronGeometry(0.06, 0), i % 2 ? leafA : leafB, -1.56, U + 1.75, z);
      }
      // fruit bowl on the counter end
      add(new THREE.SphereGeometry(0.1, 12, 6, 0, 6.283, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.7, side: THREE.DoubleSide }), -1.32, U + 0.97, -0.2);
      for (const [dx, dz, c] of [[0.03, 0.02, 0xf28c28], [-0.04, -0.02, 0xc0392b], [0.0, -0.05, 0xf28c28], [-0.02, 0.05, 0x8bc34a]]) {
        add(new THREE.SphereGeometry(0.038, 8, 6), std(c, 0.5), -1.32 + dx, U + 0.95, -0.2 + dz);
      }
    }

    // --- Hanging macramé plants ---
    const hanging = (x, y, z) => {
      add(new THREE.CylinderGeometry(0.004, 0.004, 0.36, 4), std(0xd8c7a3, 0.9), x, y + 0.18, z);
      add(new THREE.CylinderGeometry(0.09, 0.065, 0.12, 10), terracotta, x, y - 0.06, z);
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * 6.283;
        add(new THREE.ConeGeometry(0.03, 0.3 + (i % 3) * 0.08, 4), i % 2 ? leafA : leafB, x + Math.cos(a) * 0.08, y - 0.2 - (i % 3) * 0.04, z + Math.sin(a) * 0.08, Math.PI, 0, 0);
      }
      add(new THREE.IcosahedronGeometry(0.1, 0), leafB, x, y + 0.02, z);
    };
    hanging(-1.42, U + 1.4, 1.75);   // upper, near the workbench
    hanging(-1.45, L + 1.62, 0.42);  // bedroom corner
    hanging(-1.42, L + 1.6, 1.9);    // lower corridor

    // --- Tall floor plant in a woven pot (lower corridor, left, against the wall) ---
    {
      const px = -1.42, pz = 1.05;
      add(new THREE.CylinderGeometry(0.16, 0.12, 0.32, 12), std(0xa47c4b, 0.95), px, L + 0.16, pz);
      add(new THREE.CylinderGeometry(0.012, 0.016, 0.7, 5), darkWood, px, L + 0.6, pz);
      for (let i = 0; i < 7; i++) {
        const a = i * 2.4;
        add(new THREE.SphereGeometry(0.09, 7, 5), i % 2 ? leafA : leafB, px + Math.cos(a) * 0.12, L + 0.75 + i * 0.07, pz + Math.sin(a) * 0.12).scale.set(1, 0.45, 1.6);
      }
      this._addCollider(px - 0.2, px + 0.2, L, L + 1.2, pz - 0.2, pz + 0.2);
    }

    // --- Blanket basket with rolled throws (upper left, under the pictures) ---
    {
      const bx = -1.4, bz = 1.4;
      add(new THREE.CylinderGeometry(0.2, 0.17, 0.34, 14, 1, true), std(0xb08a55, 0.95), bx, U + 0.17, bz);
      add(new THREE.CircleGeometry(0.17, 14), std(0x7d5d36, 0.95), bx, U + 0.01, bz, -Math.PI / 2);
      add(new THREE.CylinderGeometry(0.075, 0.075, 0.3, 10), this._mats.plaidThrow, bx - 0.06, U + 0.36, bz, 0.2, 0, Math.PI / 2 - 0.3);
      add(new THREE.CylinderGeometry(0.07, 0.07, 0.28, 10), std(0xe9dcc3, 0.95), bx + 0.06, U + 0.38, bz + 0.05, -0.3, 0, Math.PI / 2 + 0.4);
      this._addCollider(bx - 0.22, bx + 0.22, U, U + 0.45, bz - 0.22, bz + 0.22);
    }

    // --- Striped runner rug down the upper corridor ---
    {
      const rug = canvasMat(64, 256, (g, w, h) => {
        g.fillStyle = '#7c2d12'; g.fillRect(0, 0, w, h);
        const cols = ['#e9c46a', '#2a9d8f', '#f4f1de', '#264653'];
        for (let y = 8; y < h - 8; y += 22) { g.fillStyle = cols[(y / 22 | 0) % 4]; g.fillRect(6, y, w - 12, 6); }
        g.strokeStyle = '#f4f1de'; g.lineWidth = 3; g.strokeRect(3, 3, w - 6, h - 6);
      });
      add(new THREE.PlaneGeometry(0.7, 1.4), rug, 0.05, U + 0.014, 1.25, -Math.PI / 2);
    }

    // --- Bedroom: teddy bear on the bed + a book; candles & flowers on the lower table ---
    {
      const fur = std(0x9c6b3f, 0.95);
      const tx = -0.45, ty = 1.38, tz = -1.15;
      add(new THREE.SphereGeometry(0.09, 10, 8), fur, tx, ty + 0.09, tz).scale.set(1, 1.1, 0.85);
      add(new THREE.SphereGeometry(0.065, 10, 8), fur, tx, ty + 0.24, tz);
      for (const s of [-1, 1]) {
        add(new THREE.SphereGeometry(0.025, 6, 5), fur, tx + s * 0.05, ty + 0.3, tz);
        add(new THREE.SphereGeometry(0.035, 6, 5), fur, tx + s * 0.08, ty + 0.03, tz + 0.06);
        add(new THREE.SphereGeometry(0.03, 6, 5), fur, tx + s * 0.1, ty + 0.13, tz + 0.02);
      }
      add(new THREE.SphereGeometry(0.025, 6, 5), std(0xd9b38c, 0.9), tx, ty + 0.23, tz + 0.055);
      add(new THREE.BoxGeometry(0.16, 0.03, 0.22), std(0x2a6f97, 0.7), -0.75, ty + 0.03, -0.6, 0, 0.4, 0);
      // fold-down table: candle jar + jam-jar flowers
      const tbY = 1.745;
      add(new THREE.CylinderGeometry(0.035, 0.035, 0.08, 10), std(0xf2e6cf, 0.6), 1.48, tbY + 0.04, 1.0);
      add(new THREE.SphereGeometry(0.012, 6, 5), glow, 1.48, tbY + 0.095, 1.0).scale.set(1, 1.8, 1);
      add(new THREE.CylinderGeometry(0.03, 0.028, 0.1, 10), new THREE.MeshStandardMaterial({ color: 0xbfe3ea, roughness: 0.1, transparent: true, opacity: 0.6 }), 1.5, tbY + 0.05, 1.62);
      for (const [dx, dz, c] of [[0, 0, 0xf4a261], [0.03, 0.02, 0xe76f51], [-0.025, 0.02, 0xf9e79f], [0.01, -0.03, 0xc39bd3]]) {
        add(new THREE.CylinderGeometry(0.003, 0.003, 0.12, 3), leafA, 1.5 + dx * 0.5, tbY + 0.14, 1.62 + dz * 0.5);
        add(new THREE.SphereGeometry(0.022, 6, 5), std(c, 0.7), 1.5 + dx, tbY + 0.21, 1.62 + dz);
      }
    }

    // --- Dog toys by Rusty's bed ---
    add(new THREE.SphereGeometry(0.045, 10, 8), std(0xd4e157, 0.8), 0.72, L + 0.045, -0.2);
    {
      const bone = std(0xf1e7d0, 0.8);
      add(new THREE.CylinderGeometry(0.018, 0.018, 0.14, 6), bone, 0.9, L + 0.02, 0.15, 0, 0, Math.PI / 2);
      for (const s of [-1, 1]) for (const k of [-1, 1]) add(new THREE.SphereGeometry(0.022, 6, 5), bone, 0.9 + s * 0.075, L + 0.022, 0.15 + k * 0.018);
    }
  }

  // r13: roof hatch shut unless the player is up on the roof deck
  setRoofHatchOpen(open) {
    if (!this.roofHatchOpen || this.roofHatchOpen.visible === !!open) return;
    this.roofHatchOpen.visible = !!open;
    this.roofHatchClosed.visible = !open;
  }

  // r20: toggle the driver-side vintage cab radio dial light on/off
  toggleCabRadio() {
    this.cabRadioOn = !this.cabRadioOn;
    if (this.cabRadioDialMat) {
      if (this.cabRadioOn) {
        this.cabRadioDialMat.color.setHex(0xffd27d);
        this.cabRadioDialMat.emissive.setHex(0xff9f2e);
        this.cabRadioDialMat.emissiveIntensity = 1.25;
      } else {
        this.cabRadioDialMat.color.setHex(0x3a2a18);
        this.cabRadioDialMat.emissive.setHex(0x000000);
        this.cabRadioDialMat.emissiveIntensity = 0;
      }
    }
    return this.cabRadioOn;
  }

  // r20: new furniture & homey decor (merged into interiorPropsGroup except live radio dial)
  _buildR20FurnitureAndDecor() {
    const L = LOWER_FLOOR_Y;
    const U = UPPER_FLOOR_Y;
    const wood = this._mats.wood;
    const darkWood = this._mats.darkWood;
    const trim = this._mats.trim;
    const metal = this._mats.metal;
    const chrome = this._mats.chrome;
    const brass = this._mats.brass;
    const fabric = this._mats.fabric;
    const plaid = this._mats.plaidThrow;
    const porcelain = this._mats.porcelain;

    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = this.group) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };
    const std = (color, roughness = 0.8, metalness = 0.05) =>
      new THREE.MeshStandardMaterial({ color, roughness, metalness });
    const makeCanvasTex = (w, h, draw) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      draw(c.getContext('2d'), w, h);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };

    const bezelMat = std(0x16191f, 0.35, 0.45);
    const leafA = std(0x3f7d3a, 0.82);
    const leafB = std(0x5a9a3c, 0.82);
    const terracotta = std(0xb5562f, 0.85);
    const ceramicPot = std(0xd6cfc2, 0.55);

    // =========================================================================
    // 1. LOWER DECK — WALL-MOUNTED FLAT TV (facing the driver's lounge sofa)
    //    Mounted on right cab/lounge wall at (1.65, 2.28, -2.32), angled slightly forward
    // =========================================================================
    {
      const tvGroup = new THREE.Group();
      tvGroup.position.set(1.64, 2.28, -2.32);
      tvGroup.rotation.y = -Math.PI / 2 + 0.16;
      this.group.add(tvGroup);

      // Wall bracket arm
      add(new THREE.BoxGeometry(0.14, 0.14, 0.05), trim, 0, 0, -0.04, 0, 0, 0, tvGroup);
      // Thin dark bezel
      add(new THREE.BoxGeometry(0.84, 0.48, 0.032), bezelMat, 0, 0, 0, 0, 0, 0, tvGroup);
      // Dark screen with faint soft-lit post-apocalyptic cabin-broadcast picture
      const tvTex = makeCanvasTex(256, 144, (g, w, h) => {
        const sky = g.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, '#101b29');
        sky.addColorStop(0.55, '#25394f');
        sky.addColorStop(1, '#3d2c24');
        g.fillStyle = sky;
        g.fillRect(0, 0, w, h);
        // Warm sunset glow on horizon
        const sun = g.createRadialGradient(w * 0.52, h * 0.62, 4, w * 0.52, h * 0.62, 54);
        sun.addColorStop(0, 'rgba(255, 200, 120, 0.85)');
        sun.addColorStop(1, 'rgba(255, 140, 60, 0)');
        g.fillStyle = sun;
        g.fillRect(0, 0, w, h);
        // Silhouette hills
        g.fillStyle = '#0e131a';
        g.beginPath();
        g.moveTo(0, h * 0.72);
        g.quadraticCurveTo(w * 0.25, h * 0.56, w * 0.5, h * 0.68);
        g.quadraticCurveTo(w * 0.78, h * 0.54, w, h * 0.70);
        g.lineTo(w, h);
        g.lineTo(0, h);
        g.fill();
        // Subtle scanlines + channel tag
        g.fillStyle = 'rgba(255,255,255,0.04)';
        for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1);
        g.fillStyle = 'rgba(210,235,255,0.55)';
        g.font = '10px monospace';
        g.fillText('CH 04  ARCHIVE TAPE', 10, 16);
      });
      const tvScreenMat = new THREE.MeshStandardMaterial({
        map: tvTex,
        emissiveMap: tvTex,
        emissive: new THREE.Color(0xc8dcf0),
        emissiveIntensity: 0.52,
        roughness: 0.14,
        metalness: 0.1,
      });
      this._softGlowMats.push(tvScreenMat);
      add(new THREE.PlaneGeometry(0.78, 0.42), tvScreenMat, 0, 0, 0.018, 0, 0, 0, tvGroup);
    }

    // =========================================================================
    // 2. LOWER DECK — SMALL VINTAGE RADIO ON DASHBOARD (DRIVER SIDE, INTERACTABLE)
    //    Placed at (-1.06, 1.88, -3.66), reachable from the driver's seat!
    // =========================================================================
    {
      const rx = -1.06, ry = 1.88, rz = -3.66;
      const radioGroup = new THREE.Group();
      radioGroup.position.set(rx, ry, rz);
      radioGroup.rotation.y = 0.22; // angled slightly toward driver
      this.group.add(radioGroup);

      // Warm walnut-wood vintage cabinet
      add(new RoundedBoxGeometry(0.26, 0.15, 0.14, 2, 0.014), darkWood, 0, 0, 0, 0, 0, 0, radioGroup);
      // Woven cloth speaker grille (left side)
      const grilleMat = std(0x8c7758, 0.94);
      add(new THREE.BoxGeometry(0.11, 0.10, 0.01), grilleMat, -0.055, 0.005, 0.072, 0, 0, 0, radioGroup);
      for (let s = -1; s <= 1; s++) {
        add(new THREE.BoxGeometry(0.105, 0.006, 0.012), brass, -0.055, 0.005 + s * 0.028, 0.074, 0, 0, 0, radioGroup);
      }
      // Illuminated tuning dial scale (right side, toggles ON/OFF)
      this.cabRadioDialMat = new THREE.MeshStandardMaterial({
        color: 0x3a2a18,
        emissive: new THREE.Color(0x000000),
        emissiveIntensity: 0,
        roughness: 0.25,
      });
      this._softGlowMats.push(this.cabRadioDialMat);
      const dialFace = add(new THREE.PlaneGeometry(0.088, 0.044), this.cabRadioDialMat, 0.058, 0.026, 0.073, 0, 0, 0, radioGroup);
      dialFace.userData.noMerge = true;
      // Twin brass tuning / volume knobs
      for (const kx of [0.032, 0.084]) {
        add(new THREE.CylinderGeometry(0.015, 0.016, 0.018, 10), brass, kx, -0.032, 0.076, Math.PI / 2, 0, 0, radioGroup);
      }
      // Short chrome telescopic whip antenna
      add(new THREE.CylinderGeometry(0.003, 0.005, 0.22, 6), chrome, -0.10, 0.18, -0.04, 0, 0, 0.12, radioGroup);

      this.interactables.push({
        id: 'cab_radio',
        type: 'cab_radio',
        pos: new THREE.Vector3(rx, ry, rz),
        radius: 2.2,
        labelFn: () => (this.cabRadioOn ? 'E: Radio: ON (turn off)' : 'E: Radio: OFF (turn on)'),
      });
    }

    // =========================================================================
    // 3. LOWER DECK — COMPUTER DESK + MONITOR + KEYBOARD + MOUSE + LAMP + CHAIR
    //    Placed at (-0.58, LOWER_FLOOR_Y, 0.92) flush against rear of bed partition
    // =========================================================================
    {
      const dx = -0.58, dz = 0.92;
      // Desk tabletop + legs + under-desk drawer
      add(new THREE.BoxGeometry(0.76, 0.04, 0.44), wood, dx, L + 0.74, dz);
      for (const [lx, lz] of [[-0.34, -0.18], [0.34, -0.18], [-0.34, 0.18], [0.34, 0.18]]) {
        add(new THREE.BoxGeometry(0.04, 0.72, 0.04), darkWood, dx + lx, L + 0.36, dz + lz);
      }
      add(new THREE.BoxGeometry(0.24, 0.24, 0.38), darkWood, dx + 0.22, L + 0.58, dz);
      add(new THREE.SphereGeometry(0.014, 8, 6), brass, dx + 0.22, L + 0.60, dz + 0.20);

      // Monitor stand + thin bezel + soft-lit terminal/map screen
      add(new THREE.BoxGeometry(0.16, 0.015, 0.12), bezelMat, dx, L + 0.768, dz - 0.10);
      add(new THREE.BoxGeometry(0.04, 0.14, 0.03), bezelMat, dx, L + 0.84, dz - 0.12);
      add(new THREE.BoxGeometry(0.42, 0.27, 0.025), bezelMat, dx, L + 0.98, dz - 0.11);
      const pcTex = makeCanvasTex(192, 128, (g, w, h) => {
        g.fillStyle = '#0c1821';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#1b3a4b';
        g.fillRect(6, 6, w - 12, 16);
        g.fillStyle = '#7dd3fc';
        g.font = '10px monospace';
        g.fillText('IRONHEARTH LOG // v2.0', 12, 18);
        g.fillStyle = '#4ade80';
        const lines = [
          '> SYS: REACTOR NOMINAL',
          '> HULL: SEALED / AFLOAT OK',
          '> WEATHER: TRACKING...',
          '> NOTES: STAY WARM',
          '> _',
        ];
        lines.forEach((ln, i) => g.fillText(ln, 12, 38 + i * 16));
      });
      const pcScreenMat = new THREE.MeshStandardMaterial({
        map: pcTex,
        emissiveMap: pcTex,
        emissive: new THREE.Color(0x9be7ff),
        emissiveIntensity: 0.48,
        roughness: 0.16,
      });
      this._softGlowMats.push(pcScreenMat);
      add(new THREE.PlaneGeometry(0.38, 0.23), pcScreenMat, dx, L + 0.98, dz - 0.095);

      // Keyboard + mouse pad + mouse
      add(new THREE.BoxGeometry(0.28, 0.014, 0.10), bezelMat, dx - 0.04, L + 0.768, dz + 0.07);
      add(new THREE.BoxGeometry(0.13, 0.004, 0.12), std(0x28303b, 0.9), dx + 0.19, L + 0.762, dz + 0.07);
      add(new RoundedBoxGeometry(0.045, 0.02, 0.072, 2, 0.008), bezelMat, dx + 0.19, L + 0.774, dz + 0.07);

      // Small desk lamp (no emissive)
      add(new THREE.CylinderGeometry(0.048, 0.056, 0.02, 10), trim, dx - 0.27, L + 0.77, dz - 0.10);
      add(new THREE.CylinderGeometry(0.009, 0.009, 0.26, 6), brass, dx - 0.27, L + 0.90, dz - 0.10, 0.15, 0, -0.18);
      add(new THREE.ConeGeometry(0.065, 0.09, 10, 1, true), std(0x2b4d3e, 0.55, 0.25), dx - 0.23, L + 1.00, dz - 0.05, 0.35, 0, -0.35);

      // Ceramic mug + tiny succulent on desk
      add(new THREE.CylinderGeometry(0.032, 0.029, 0.075, 10), std(0xc9643b, 0.38), dx + 0.28, L + 0.798, dz - 0.05);
      add(new THREE.CylinderGeometry(0.036, 0.028, 0.055, 8), terracotta, dx - 0.28, L + 0.788, dz + 0.10);
      add(new THREE.IcosahedronGeometry(0.04, 0), leafA, dx - 0.28, L + 0.84, dz + 0.10);

      // Compact desk chair tucked neatly in front
      const chZ = dz + 0.36;
      add(new THREE.CylinderGeometry(0.18, 0.20, 0.03, 10), trim, dx, L + 0.02, chZ);
      add(new THREE.CylinderGeometry(0.024, 0.028, 0.40, 8), trim, dx, L + 0.22, chZ);
      add(new RoundedBoxGeometry(0.40, 0.06, 0.38, 2, 0.02), std(0x475569, 0.85), dx, L + 0.44, chZ);
      add(new RoundedBoxGeometry(0.38, 0.36, 0.05, 2, 0.02), std(0x475569, 0.85), dx, L + 0.65, chZ + 0.17, 0.08, 0, 0);

      // Collider for desk footprint
      this._addCollider(dx - 0.38, dx + 0.38, L, L + 1.35, dz - 0.22, dz + 0.24, 'computer_desk');
    }

    // =========================================================================
    // 4. TOP FLOOR — PROPER BED FOR THE SURVIVOR + BEDSIDE TABLE & LAMP
    //    Placed in front-left nook at (-1.08, UPPER_FLOOR_Y, -3.34)
    // =========================================================================
    {
      const bx = -1.08, bz = -3.34;
      // Solid wooden bed frame + legs
      add(new THREE.BoxGeometry(1.08, 0.24, 1.76), darkWood, bx, U + 0.18, bz);
      for (const [lx, lz] of [[-0.48, -0.82], [0.48, -0.82], [-0.48, 0.82], [0.48, 0.82]]) {
        add(new THREE.BoxGeometry(0.06, 0.10, 0.06), darkWood, bx + lx, U + 0.05, bz + lz);
      }
      // Panelled wooden headboard against front wall
      add(new THREE.BoxGeometry(1.10, 0.74, 0.07), wood, bx, U + 0.52, bz - 0.86);
      add(new THREE.BoxGeometry(0.96, 0.52, 0.02), darkWood, bx, U + 0.56, bz - 0.815);
      // Thick plush mattress
      add(new RoundedBoxGeometry(1.02, 0.16, 1.68, 2, 0.03), porcelain, bx, U + 0.38, bz);
      // Warm quilted duvet/blanket covering lower 70% of bed
      const duvetMat = std(0x3a5a6e, 0.92);
      add(new RoundedBoxGeometry(1.05, 0.11, 1.18, 3, 0.04), duvetMat, bx, U + 0.47, bz + 0.24);
      // Folded plaid throw across foot of bed
      add(new RoundedBoxGeometry(1.06, 0.05, 0.34, 2, 0.02), plaid, bx, U + 0.53, bz + 0.64);
      // Two soft pillows
      const pilMat = std(0xf5ecd8, 0.92);
      for (const px of [bx - 0.24, bx + 0.24]) {
        add(new RoundedBoxGeometry(0.40, 0.12, 0.28, 3, 0.04), pilMat, px, U + 0.52, bz - 0.60, 0.18, 0, 0);
      }
      // Accent terracotta cushion
      add(new RoundedBoxGeometry(0.28, 0.20, 0.10, 3, 0.035), std(0xa84324, 0.92), bx, U + 0.55, bz - 0.42, 0.32, 0, 0);

      // Small bedside nightstand + table lamp + mug beside the headboard
      const nx = -0.40, nz = -4.02;
      add(new THREE.BoxGeometry(0.32, 0.48, 0.32), darkWood, nx, U + 0.24, nz);
      add(new THREE.BoxGeometry(0.34, 0.03, 0.34), wood, nx, U + 0.495, nz);
      // Small table lamp (unlit warm fabric shade, no emissive)
      add(new THREE.CylinderGeometry(0.042, 0.055, 0.13, 10), brass, nx - 0.05, U + 0.575, nz - 0.04);
      add(new THREE.CylinderGeometry(0.065, 0.10, 0.13, 12, 1, true), std(0xe8d9b8, 0.92), nx - 0.05, U + 0.68, nz - 0.04);
      // Ceramic bedside mug
      add(new THREE.CylinderGeometry(0.032, 0.028, 0.075, 10), std(0x2a6f73, 0.38), nx + 0.08, U + 0.55, nz + 0.05);

      this._addCollider(bx - 0.55, bx + 0.55, U, U + 0.92, bz - 0.90, bz + 0.88, 'upper_bed');
      this._addCollider(nx - 0.17, nx + 0.17, U, U + 0.60, nz - 0.17, nz + 0.17, 'upper_nightstand');
    }

    // =========================================================================
    // 5. TOP FLOOR — SECOND, MORE COMFORTABLE DEEP SOFA
    //    Backed against upper ladder railing at (-0.30, UPPER_FLOOR_Y, 1.82), facing +X
    // =========================================================================
    {
      const sfGroup = new THREE.Group();
      sfGroup.position.set(-0.30, U, 1.82);
      sfGroup.rotation.y = Math.PI / 2; // faces +X into the upper deck
      this.group.add(sfGroup);

      const velvetMat = new THREE.MeshStandardMaterial({
        color: 0x2f5a5c,
        normalMap: this.textures.fabricNormal,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughness: 0.93,
      });
      const cushionOchre = std(0xd98a2b, 0.92);
      const cushionRust = std(0xa84324, 0.92);

      // Low dark-wood block feet & sturdy frame base
      for (const [fx, fz] of [[-0.50, -0.26], [0.50, -0.26], [-0.50, 0.26], [0.50, 0.26]]) {
        add(new THREE.BoxGeometry(0.07, 0.08, 0.07), darkWood, fx, 0.04, fz, 0, 0, 0, sfGroup);
      }
      add(new RoundedBoxGeometry(1.16, 0.16, 0.64, 2, 0.03), velvetMat, 0, 0.15, 0, 0, 0, 0, sfGroup);
      // Deep plush dual seat cushions
      for (const cx of [-0.26, 0.26]) {
        add(new RoundedBoxGeometry(0.50, 0.18, 0.56, 3, 0.06), velvetMat, cx, 0.31, 0.03, 0, 0, 0, sfGroup);
      }
      // Tall plush reclined backrest + cushions
      add(new RoundedBoxGeometry(1.16, 0.56, 0.14, 3, 0.04), velvetMat, 0, 0.50, -0.26, -0.10, 0, 0, sfGroup);
      for (const cx of [-0.26, 0.26]) {
        add(new RoundedBoxGeometry(0.49, 0.44, 0.16, 3, 0.06), velvetMat, cx, 0.56, -0.15, -0.16, 0, 0, sfGroup);
      }
      // Wide rolled cushioned armrests at both ends
      for (const ax of [-0.54, 0.54]) {
        add(new RoundedBoxGeometry(0.14, 0.44, 0.66, 3, 0.055), velvetMat, ax, 0.36, 0, 0, 0, 0, sfGroup);
        add(new THREE.CylinderGeometry(0.085, 0.085, 0.66, 10), velvetMat, ax, 0.56, 0, Math.PI / 2, 0, 0, sfGroup);
      }
      // Draped plaid throw over one armrest
      add(new RoundedBoxGeometry(0.20, 0.36, 0.34, 2, 0.02), plaid, -0.53, 0.44, 0.12, 0, 0.06, 0.08, sfGroup);
      // Two cosy accent cushions
      add(new RoundedBoxGeometry(0.26, 0.24, 0.10, 3, 0.045), cushionOchre, -0.34, 0.49, -0.02, -0.22, 0.32, 0.08, sfGroup);
      add(new RoundedBoxGeometry(0.26, 0.24, 0.10, 3, 0.045), cushionRust, 0.34, 0.49, -0.02, -0.22, -0.28, -0.06, sfGroup);

      this._addCollider(-0.64, 0.04, U, U + 0.95, 1.22, 2.42, 'upper_sofa');
    }

    // =========================================================================
    // 6. TOP FLOOR — SECOND DOG BED FOR RUSTY (round cushioned bed + blanket + toy)
    //    Placed at (0.04, UPPER_FLOOR_Y, -3.88) beside the survivor's upper bed
    // =========================================================================
    {
      const rx = 0.04, rz = -3.88;
      // Round bolster rim + soft inner cushion pad
      add(new THREE.TorusGeometry(0.32, 0.085, 10, 20), std(0x5c4033, 0.94), rx, U + 0.085, rz, Math.PI / 2, 0, 0);
      add(new THREE.CylinderGeometry(0.29, 0.30, 0.08, 16), std(0xc98a4b, 0.92), rx, U + 0.04, rz);
      // Soft folded blanket tucked inside
      add(new RoundedBoxGeometry(0.34, 0.038, 0.28, 2, 0.015), plaid, rx - 0.03, U + 0.095, rz + 0.04, 0, 0.42, 0);
      // Squeaky rubber ball + chew bone toy
      add(new THREE.SphereGeometry(0.042, 10, 8), std(0xe65100, 0.65), rx + 0.18, U + 0.11, rz + 0.12);
      const boneMat = std(0xf1e7d0, 0.8);
      add(new THREE.CylinderGeometry(0.015, 0.015, 0.11, 6), boneMat, rx - 0.16, U + 0.10, rz + 0.14, 0, 0.5, Math.PI / 2);

      this._addCollider(rx - 0.32, rx + 0.32, U, U + 0.22, rz - 0.32, rz + 0.32, 'upper_dog_bed');
    }

    // =========================================================================
    // 7. HOMEY DECORATIONS (both floors, tasteful, not cluttered, NO self-glow)
    // =========================================================================
    // 7a. Framed wall pictures (upper bed wall + above lower computer desk)
    const addFramedArt = (x, y, z, ry, pw, ph, drawFn) => {
      const grp = new THREE.Group();
      grp.position.set(x, y, z);
      grp.rotation.y = ry;
      add(new THREE.BoxGeometry(pw + 0.05, ph + 0.05, 0.028), darkWood, 0, 0, 0, 0, 0, 0, grp);
      const artTex = makeCanvasTex(128, Math.round((128 * ph) / pw), drawFn);
      add(new THREE.PlaneGeometry(pw, ph), new THREE.MeshStandardMaterial({ map: artTex, roughness: 0.78 }), 0, 0, 0.016, 0, 0, 0, grp);
      this.group.add(grp);
    };
    addFramedArt(-1.08, U + 1.24, -4.24, 0, 0.48, 0.34, (g, w, h) => {
      const sky = g.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#3a5f7d'); sky.addColorStop(1, '#e8b87d');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      g.fillStyle = '#334d3d';
      g.beginPath(); g.moveTo(0, h); g.lineTo(w * 0.28, h * 0.42); g.lineTo(w * 0.58, h * 0.75); g.lineTo(w * 0.82, h * 0.38); g.lineTo(w, h); g.fill();
    });
    addFramedArt(-0.58, L + 1.48, 0.715, 0, 0.36, 0.26, (g, w, h) => {
      g.fillStyle = '#e8dcc4'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#5c7a52'; g.fillRect(0, h * 0.62, w, h * 0.38);
      g.fillStyle = '#8b4a2b'; g.fillRect(w * 0.36, h * 0.42, w * 0.28, h * 0.22);
      g.fillStyle = '#5c2c18'; g.beginPath(); g.moveTo(w * 0.32, h * 0.42); g.lineTo(w * 0.5, h * 0.24); g.lineTo(w * 0.68, h * 0.42); g.fill();
    });

    // 7b. Woven rugs (upper bedroom area + lower computer desk area)
    const rugTex = makeCanvasTex(128, 96, (g, w, h) => {
      g.fillStyle = '#6f3222'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#d9b882'; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
      g.strokeStyle = '#2d595e'; g.lineWidth = 3; g.strokeRect(18, 18, w - 36, h - 36);
    });
    const rugMat = new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.95 });
    add(new THREE.PlaneGeometry(0.68, 1.10), rugMat, -0.14, U + 0.013, -2.92, -Math.PI / 2);
    add(new THREE.PlaneGeometry(0.74, 0.62), rugMat, -0.58, L + 0.013, 1.32, -Math.PI / 2);

    // 7c. Upper-deck wall bookshelf with books (above/beside upper bed on left wall)
    {
      const sx = -1.58, sy = U + 1.18, sz = -3.30;
      add(new THREE.BoxGeometry(0.20, 0.035, 0.96), wood, sx, sy, sz);
      add(new THREE.BoxGeometry(0.20, 0.035, 0.96), wood, sx, sy + 0.34, sz);
      const bCols = [0x991b1b, 0x1e40af, 0x166534, 0xb45309, 0x6b21a8, 0x0f766e, 0x854d0e];
      const bMats = bCols.map((c) => std(c, 0.86));
      for (let i = 0; i < 9; i++) {
        const bh = 0.19 + (i % 3) * 0.03;
        add(new THREE.BoxGeometry(0.14, bh, 0.055), bMats[i % bMats.length], sx + 0.01, sy + 0.02 + bh / 2, sz - 0.36 + i * 0.088);
      }
    }

    // 7d. Potted plant & blanket basket beside the upper sofa
    {
      const px = -0.34, pz = 2.66;
      add(new THREE.CylinderGeometry(0.12, 0.095, 0.22, 10), ceramicPot, px, U + 0.11, pz);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        add(new THREE.IcosahedronGeometry(0.085, 0), i % 2 ? leafA : leafB, px + Math.cos(a) * 0.07, U + 0.28 + (i % 2) * 0.05, pz + Math.sin(a) * 0.07);
      }
      this._addCollider(px - 0.15, px + 0.15, U, U + 0.45, pz - 0.15, pz + 0.15);

      const bx = -0.02, bz = 2.66;
      add(new THREE.CylinderGeometry(0.16, 0.13, 0.26, 12, 1, true), std(0xb08a55, 0.95), bx, U + 0.13, bz);
      add(new THREE.CylinderGeometry(0.055, 0.055, 0.24, 8), plaid, bx - 0.04, U + 0.28, bz, 0.25, 0, Math.PI / 2 - 0.3);
      add(new THREE.CylinderGeometry(0.055, 0.055, 0.22, 8), std(0xe9dcc3, 0.95), bx + 0.05, U + 0.29, bz + 0.03, -0.25, 0, Math.PI / 2 + 0.35);
      this._addCollider(bx - 0.18, bx + 0.18, U, U + 0.38, bz - 0.18, bz + 0.18);
    }

    // 7e. Vintage wall clock on the lower deck (right wall near TV/lounge)
    {
      const clk = new THREE.Group();
      clk.position.set(1.66, L + 1.58, -1.78);
      clk.rotation.y = -Math.PI / 2;
      add(new THREE.CylinderGeometry(0.12, 0.12, 0.028, 18).rotateX(Math.PI / 2), darkWood, 0, 0, 0, 0, 0, 0, clk);
      const clkTex = makeCanvasTex(64, 64, (g) => {
        g.fillStyle = '#f5ecd9'; g.fillRect(0, 0, 64, 64);
        g.fillStyle = '#2b1d10';
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          g.fillRect(32 + Math.sin(a) * 24 - 1.5, 32 - Math.cos(a) * 24 - 1.5, 3, 3);
        }
        g.strokeStyle = '#1f140a'; g.lineWidth = 3;
        g.beginPath(); g.moveTo(32, 32); g.lineTo(32, 16); g.stroke();
        g.lineWidth = 2;
        g.beginPath(); g.moveTo(32, 32); g.lineTo(44, 36); g.stroke();
      });
      add(new THREE.CircleGeometry(0.10, 18), new THREE.MeshStandardMaterial({ map: clkTex, roughness: 0.7 }), 0, 0, 0.016, 0, 0, 0, clk);
      this.group.add(clk);
    }

    // 7f. Decorative indoor string/fairy lights (warm amber glass bulbs, NO emissive!)
    {
      const wireMat = std(0x1f2428, 0.85, 0.2);
      const warmBulbMat = std(0xf5c869, 0.22, 0.12);
      const addString = (x0, y0, z0, x1, y1, z1, count = 8) => {
        const pts = [];
        for (let i = 0; i <= count; i++) {
          const t = i / count;
          const sag = Math.sin(t * Math.PI) * 0.12;
          pts.push(new THREE.Vector3(
            x0 + (x1 - x0) * t,
            y0 + (y1 - y0) * t - sag,
            z0 + (z1 - z0) * t
          ));
        }
        const curve = new THREE.CatmullRomCurve3(pts);
        add(new THREE.TubeGeometry(curve, count * 3, 0.005, 4, false), wireMat, 0, 0, 0);
        for (let i = 1; i < count; i++) {
          add(new THREE.SphereGeometry(0.018, 6, 5), warmBulbMat, pts[i].x, pts[i].y - 0.022, pts[i].z);
        }
      };
      // Lower deck: along top of wooden partition above computer desk
      addString(-1.62, L + 1.96, 0.72, -0.05, L + 1.96, 0.72, 7);
      // Upper deck: along front wall above upper bed & dog bed
      addString(-1.62, U + 1.72, -4.22, 0.30, U + 1.72, -4.22, 8);
    }
  }

  // Slimmer tank (owner request): scale the interior on X and keep collisions/interactions in step.
  _applyBodyScale() {
    const S = BODY_SCALE_X;
    this.group.scale.x = S;
    this.shellGroup.scale.x = S;
    mergeStaticMeshes(this.shellGroup, new Set());
    for (const c of this.colliders) {
      c.minX *= S;
      c.maxX *= S;
    }
    for (const it of this.interactables) {
      if (it.pos) it.pos.x *= S;
    }
  }

  _makeGaugeDialTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(64, 64, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f1f5f9';
    ctx.beginPath();
    ctx.arc(64, 64, 54, 0, Math.PI * 2);
    ctx.fill();
    // Tick marks
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI * 0.75 + (i / 8) * Math.PI * 1.5;
      ctx.beginPath();
      ctx.moveTo(64 + Math.cos(a) * 38, 64 + Math.sin(a) * 38);
      ctx.lineTo(64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50);
      ctx.stroke();
    }
    // Red danger arc
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(64, 64, 44, -0.35, 0.75);
    ctx.stroke();
    // Needle
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(64, 64);
    ctx.lineTo(94, 40);
    ctx.stroke();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(64, 64, 7, 0, Math.PI * 2);
    ctx.fill();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _makeGunScreenTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#071c16';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 2;
    ctx.strokeRect(6, 6, 244, 244);
    // Concentric radar rings
    for (const r of [35, 70, 102]) {
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.45)';
      ctx.beginPath();
      ctx.arc(128, 128, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Crosshair
    ctx.strokeStyle = '#34d399';
    ctx.beginPath();
    ctx.moveTo(18, 128); ctx.lineTo(238, 128);
    ctx.moveTo(128, 18); ctx.lineTo(128, 238);
    ctx.stroke();
    // Sweep wedge
    ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
    ctx.beginPath();
    ctx.moveTo(128, 128);
    ctx.arc(128, 128, 102, -0.9, -0.2);
    ctx.closePath();
    ctx.fill();
    // Blips
    ctx.fillStyle = '#f97316';
    for (const [bx, by] of [[168, 86], [92, 74], [182, 148]]) {
      ctx.beginPath(); ctx.arc(bx, by, 5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#6ee7b7';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('TURRET OPTICS • READY', 26, 26);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _makeGunStatusTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 192;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0b1420';
    ctx.fillRect(0, 0, 256, 192);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.strokeRect(6, 6, 244, 180);
    ctx.fillStyle = '#f97316';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('TWIN 20MM AUTOCANNON', 18, 36);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 15px monospace';
    ctx.fillText('ELEVATION: -28° / +30°', 18, 72);
    ctx.fillText('TRAVERSE:  360° FULL', 18, 98);
    ctx.fillStyle = '#4ade80';
    ctx.fillText('FEED:      ONLINE', 18, 132);
    ctx.fillStyle = '#facc15';
    ctx.fillText('PRESS [E] TO OPERATE', 18, 166);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _addCollider(minX, maxX, minY, maxY, minZ, maxZ, id = null) {
    const col = { minX, maxX, minY, maxY, minZ, maxZ, active: true, id };
    this.colliders.push(col);
    return col;
  }

  _applyBoxWorldUVs(geo, w, h, d, mat) {
    if (!mat || !mat.map || mat.map.wrapS !== THREE.RepeatWrapping) return;
    const uvAttr = geo.attributes.uv;
    if (!uvAttr || uvAttr.count !== 24) return;
    const repX = Math.max(0.01, mat.map.repeat ? mat.map.repeat.x : 1);
    const repY = Math.max(0.01, mat.map.repeat ? mat.map.repeat.y : 1);
    const sx = w * BODY_SCALE_X;
    const sy = h;
    const sz = d;
    // Choose natural meters-per-tile by texture type so texel density is uniform across all panels
    let tileM = 1.5;
    if (mat.map === this.textures.interiorWall) tileM = 2.4;
    else if (mat.map === this.textures.quiltedWall) tileM = 1.5;
    else if (mat.map === this.textures.wood) tileM = 1.4;
    else if (mat.map === this.textures.tile) tileM = 1.2;
    else if (mat.map === this.textures.carpet) tileM = 2.2;
    else if (mat.map === this.textures.metalFloor) tileM = 2.0;

    // BoxGeometry face order: +X (d,h), -X (d,h), +Y (w,d), -Y (w,d), +Z (w,h), -Z (w,h)
    const faceDims = [
      [sz, sy],
      [sz, sy],
      [sx, sz],
      [sx, sz],
      [sx, sy],
      [sx, sy],
    ];
    for (let f = 0; f < 6; f++) {
      const uScale = faceDims[f][0] / (tileM * repX);
      const vScale = faceDims[f][1] / (tileM * repY);
      const base = f * 4;
      for (let v = 0; v < 4; v++) {
        uvAttr.setXY(base + v, uvAttr.getX(base + v) * uScale, uvAttr.getY(base + v) * vScale);
      }
    }
    uvAttr.needsUpdate = true;
  }

  _addBox(w, h, d, x, y, z, mat, collide = false) {
    const geo = new THREE.BoxGeometry(w, h, d);
    this._applyBoxWorldUVs(geo, w, h, d, mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    if (collide) {
      this._addCollider(x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - d / 2, z + d / 2);
    }
    return mesh;
  }

  _addCeilingLamp(x, y, z, colorHex = 0xffd699, intensity = 2.0, distance = 7.5, castShadow = false, zone = null) {
    const housing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.16, 0.06, 10),
      this._mats.trim
    );
    housing.position.set(x, y, z);
    this.interiorPropsGroup.add(housing);

    const bulbMat = new THREE.MeshBasicMaterial({ color: colorHex });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.10, 8, 6), bulbMat);
    bulb.scale.y = 0.55;
    bulb.position.set(x, y - 0.04, z);
    bulb.userData.noMerge = true; // keeps its own material so it can go dark when switched off
    this.interiorPropsGroup.add(bulb);

    const light = new THREE.PointLight(colorHex, intensity, distance, 1.65);
    light.position.set(x, y - 0.16, z);
    if (castShadow) {
      light.castShadow = false; // enabled only on High/Ultra (max 1 active!)
      light.shadow.mapSize.set(512, 512);
      light.shadow.bias = -0.002;
      light.shadow.radius = 2.5;
      this.shadowInteriorLights.push(light);
    }
    this.group.add(light);
    this.practicalLights.push({
      light,
      baseIntensity: intensity,
      bulbMat,
      floor: zone ? zone.floor : (y > 3.2 ? 1 : 0),
      zCenter: z,
      activeRange: zone ? zone.range : 4.2,
    });
    return light;
  }

  setRestBlanket(visible) {
    if (this.restBlanket) this.restBlanket.visible = !!visible;
  }

  // Owner request: switch interior lights on/off. N = light in the room you're in, Shift+N = all lights.
  _ensureLampNames() {
    const names = ["Driving Room", "Bedroom", "Corridor", "Wet Room", "Rear Bump Space", "Radio Room / Lounge", "Gun Control / Kitchen", "Workbench", "Medical Bay"];
    this.practicalLights.forEach((pl, i) => {
      if (!pl.name) pl.name = names[i] || `Lamp ${i + 1}`;
      if (pl.on === undefined) pl.on = true;
      if (pl.bulbOnColor === undefined) pl.bulbOnColor = pl.bulbMat.color.getHex();
    });
  }

  _applyLampOn(pl, on) {
    pl.on = on;
    pl.bulbMat.color.setHex(on ? pl.bulbOnColor : 0x2a2622);
    if (!on) pl.light.visible = false;
  }

  toggleNearestLight(floor, z) {
    this._ensureLampNames();
    let best = null;
    for (const pl of this.practicalLights) {
      if (pl.floor !== floor) continue;
      if (!best || Math.abs(pl.zCenter - z) < Math.abs(best.zCenter - z)) best = pl;
    }
    if (!best) return null;
    this._applyLampOn(best, !best.on);
    return { name: best.name, on: best.on };
  }

  toggleAllLights() {
    this._ensureLampNames();
    const anyOn = this.practicalLights.some((pl) => pl.on);
    for (const pl of this.practicalLights) this._applyLampOn(pl, !anyOn);
    return !anyOn;
  }

  setInteriorShadows(enabled) {
    this._interiorShadowsEnabled = !!enabled;
    // At most 1 interior shadow lamp on High and above; 0 on Low/Medium
    for (let i = 0; i < this.shadowInteriorLights.length; i++) {
      this.shadowInteriorLights[i].castShadow = !!enabled && i === 0;
    }
  }

  setQuality(quality) {
    this.quality = quality;
    if (this.dustMotes) {
      this.dustMotes.visible = this.isInside && (quality === 'high' || quality === 'ultra');
    }
  }

  setInsideMode(isInside) {
    this.isInside = !!isInside;
    if (this.interiorPropsGroup) {
      this.interiorPropsGroup.visible = this.isInside;
    }
    if (this.dustMotes) {
      this.dustMotes.visible = this.isInside && (this.quality === 'high' || this.quality === 'ultra');
    }
    if (!this.isInside) {
      for (const pl of this.practicalLights) {
        pl.light.visible = false;
      }
      if (this.heaterLight) this.heaterLight.visible = false;
      if (this.growLampLight) this.growLampLight.visible = false;
      for (const ray of this.godRays) ray.visible = false;
      for (const sp of this.windowSpills) sp.visible = false;
    }
  }

  _addWindow(id, name, w, h, x, y, z, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;

    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xb6dcf4,
      transparent: true,
      opacity: 0.24,
      roughness: 0.08,
      metalness: 0.18,
      envMapIntensity: 1.4,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const glassMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat);
    g.add(glassMesh);

    // Weather-reactive frost border overlay
    const frostMat = new THREE.MeshBasicMaterial({
      map: this.textures.windowFrost,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const frostMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), frostMat);
    frostMesh.position.z = 0.008;
    g.add(frostMesh);

    // Weather-reactive raindrop streaks overlay
    const rainMat = new THREE.MeshBasicMaterial({
      map: this.textures.windowRain,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const rainMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), rainMat);
    rainMesh.position.z = 0.012;
    g.add(rainMesh);

    const crackMat = new THREE.MeshBasicMaterial({
      map: this.textures.crack1,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const crackMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), crackMat);
    crackMesh.position.z = 0.016;
    g.add(crackMesh);

    const frameMat = this._mats.frame;
    const barMat = this._mats.bar;
    const gs = new THREE.Group();
    gs.position.copy(g.position);
    gs.rotation.y = rotY;
    this.shellGroup.add(gs);

    // r20: outward-only dark smoked privacy glass lives on shellGroup so it stays visible in ALL
    // outside views (chase/orbit + on-foot) and ALL quality presets including 'low'.
    // Local +Z rotates to (sin(rotY), 0, cos(rotY)); FrontSide (+Z) is oriented outward so it is
    // 100% back-face culled (clear) from inside and glossy/opaque from outside.
    const tintMat = id === 'windshield' ? this._mats.windshieldTint : this._mats.windowTint;
    const tintW = w + (id === 'windshield' ? 0.14 : 0.04);
    const tintH = h + 0.04;
    const tintMesh = new THREE.Mesh(new THREE.PlaneGeometry(tintW, tintH), tintMat);
    const localPlusZOutward = Math.sin(rotY) * x + Math.cos(rotY) * z > 0;
    if (localPlusZOutward) {
      tintMesh.position.z = 0.024;
    } else {
      tintMesh.rotation.y = Math.PI;
      tintMesh.position.z = -0.024;
    }
    gs.add(tintMesh);

    const topBar = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.08, 0.10), frameMat);
    topBar.position.y = h / 2;
    gs.add(topBar);
    const botBar = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.08, 0.10), frameMat);
    botBar.position.y = -h / 2;
    gs.add(botBar);
    // Side frame posts so every window edge is visibly sealed (no open-looking gap at corners)
    for (const sxp of [-1, 1]) {
      const sideBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, h + 0.08, 0.10), frameMat);
      sideBar.position.x = sxp * (w / 2);
      gs.add(sideBar);
    }

    // REINFORCED EXTERIOR STEEL BARS / MESH GRILLE (bolted on outside face z = -0.055)
    const vCount = Math.max(3, Math.round(w / 0.28));
    for (let i = 1; i < vCount; i++) {
      const bx = -w / 2 + (i / vCount) * w;
      const vBar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, h, 6), barMat);
      vBar.position.set(bx, 0, -0.055);
      gs.add(vBar);
    }
    for (const fy of [-h * 0.22, h * 0.22]) {
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.028, 0.028), barMat);
      hBar.position.set(0, fy, -0.06);
      gs.add(hBar);
    }

    // STEEL BLAST SHUTTER (slams down from top frame on B key or when HP < 35%)
    const shutterMat = new THREE.MeshStandardMaterial({
      map: this.textures.shutterSteel,
      roughness: 0.56,
      metalness: 0.72,
    });
    const shutterMesh = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, h, 0.04), shutterMat);
    shutterMesh.position.set(0, h / 2, -0.038);
    shutterMesh.scale.y = 0.04;
    shutterMesh.visible = false;
    shutterMesh.userData.noMerge = true;
    gs.add(shutterMesh);

    this.group.add(g);

    const win = {
      id,
      name,
      hp: 100,
      maxHp: 100,
      iceLevel: 0,
      height: h,
      glassMesh,
      tintMesh,
      frostMesh,
      rainMesh,
      crackMesh,
      shutterMesh,
      pos: new THREE.Vector3(x, y, z),
    };
    this.windows.push(win);

    this.interactables.push({
      id: `win_${id}`,
      type: 'window',
      pos: new THREE.Vector3(x, y, z),
      radius: 2.3,
      data: win,
      labelFn: () => {
        if (win.iceLevel > 0.22) {
          return `E: Scrape Ice off ${win.name} (${Math.round(win.iceLevel * 100)}% glazed)`;
        }
        return null;
      },
    });
    return win;
  }

  _buildStructure() {
    const floorMat = this._mats.metalFloor;
    const carpetMat = this._mats.carpet;
    const wallMat = this._mats.wall;
    const quiltedMat = this._mats.quiltedWall;
    const woodMat = this._mats.wood;
    const ceilingMat = this._mats.ceiling;

    // Lower storey subfloor (metal chequer-plate underneath; visible in Rear Bump Space z > 4.32)
    this._addBox(3.56, 0.14, 8.85, 0, 0.93, -0.05, floorMat, false);

    // CARPET flooring in lower living areas: Driving Room, Bedroom, Lower Corridor & Cozy Nook
    // (Leaves Wet Room x:0.28..1.68, z:3.04..4.28 for ceramic tiles, and Bump Space z>4.32 for metal!)
    this._addBox(3.48, 0.014, 7.46, 0, LOWER_FLOOR_Y + 0.005, -0.71, carpetMat, false); // z = -4.44 .. +3.02
    this._addBox(2.00, 0.014, 1.30, -0.72, LOWER_FLOOR_Y + 0.005, 3.67, carpetMat, false); // corridor beside wet room (x:-1.72..0.28, z:3.02..4.32)

    // Upper storey subfloor (top at y = 3.15) — split around ladder shaft (x: -1.65..-0.70, z: 0.85..1.95)
    // Metal chequer-plate stays in rear air-to-water / reactor utility area (z > 2.65)
    this._addBox(3.56, 0.14, 5.3, 0, 3.08, -1.8, floorMat, false);
    this._addBox(3.56, 0.14, 2.4, 0, 3.08, 3.15, floorMat, false);
    this._addBox(2.48, 0.14, 1.1, 0.54, 3.08, 1.4, floorMat, false);

    // CARPET flooring in upper living areas (Greenhouse/Radio, Kitchen Corner, Gun Control, Provisions & Workbench)
    this._addBox(3.46, 0.014, 5.20, 0, UPPER_FLOOR_Y + 0.005, -1.78, carpetMat, false); // z = -4.38 .. +0.82
    this._addBox(2.38, 0.014, 1.85, 0.52, UPPER_FLOOR_Y + 0.005, 1.75, carpetMat, false); // z = 0.82 .. 2.68 (right of ladder)
    this._addBox(1.10, 0.014, 0.72, -1.18, UPPER_FLOOR_Y + 0.005, 2.32, carpetMat, false); // z = 1.96 .. 2.68 (behind ladder)

    // Upper ceiling (full length, split around compact greenhouse pod hatch x:-1.68..0.08, z:-3.85..-1.85)
    this._addBox(3.56, 0.12, 6.22, 0, 5.04, 1.26, ceilingMat, false);
    this._addBox(1.74, 0.12, 2.55, 0.91, 5.04, -3.12, ceilingMat, false);
    this._addBox(1.86, 0.12, 0.56, -0.84, 5.04, -4.12, ceilingMat, false);

    // Interior cab side walls (wood wainscot + solid corner pillars + upper header around cab_left/cab_right windows)
    // Cab side windows span z = -3.925..-2.375, y = 1.90..2.86
    for (const sx of [-1, 1]) {
      const wx = sx * 1.72;
      this._addBox(0.06, 0.90, 2.50, wx, 1.45, -3.20, woodMat, false);     // lower wainscot y=1.00..1.90
      this._addBox(0.06, 0.20, 2.50, wx, 2.96, -3.20, woodMat, false);     // upper header y=2.86..3.06
      this._addBox(0.06, 0.96, 0.80, wx, 2.38, -4.05, wallMat, false);     // front cab corner pillar z=-4.45..-3.65
      this._addBox(0.06, 0.96, 0.70, wx, 2.38, -2.30, wallMat, false);     // rear cab corner pillar z=-2.65..-1.95
      this._addBox(0.06, 0.15, 1.00, wx, 1.975, -3.15, wallMat, false);    // below smaller cab window y=1.90..2.05
      this._addBox(0.06, 0.15, 1.00, wx, 2.785, -3.15, wallMat, false);    // above smaller cab window y=2.71..2.86
    }
    // Front windshield corner & header trim fills (windshield spans x = -1.55..+1.55, y = 1.86..2.94 at z = -4.44)
    this._addBox(0.24, 1.24, 0.10, -1.64, 2.44, -4.40, wallMat, false);
    this._addBox(0.24, 1.24, 0.10, 1.64, 2.44, -4.40, wallMat, false);
    this._addBox(3.52, 0.16, 0.10, 0, 2.99, -4.40, wallMat, false);

    // Interior bedroom padded QUILTED INSULATION wall panels + warm wood lower wainscot (z = -1.95..0.95)
    // Non-overlapping Y/Z bounds so there is ZERO z-fighting and ZERO gaps around bed_left window (z=-1.175..0.175, y=1.92..2.80)
    // Left bedroom wall (x = -1.72)
    this._addBox(0.06, 0.90, 2.90, -1.72, 1.45, -0.50, woodMat, false);    // lower wainscot y=1.00..1.90
    this._addBox(0.06, 0.26, 2.90, -1.72, 2.93, -0.50, woodMat, false);    // upper header y=2.80..3.06
    this._addBox(0.06, 0.90, 1.00, -1.72, 2.35, -1.45, quiltedMat, false);  // front quilted panel z=-1.95..-0.95, y=1.90..2.80
    this._addBox(0.06, 0.90, 1.00, -1.72, 2.35, 0.45, quiltedMat, false);   // rear quilted panel z=-0.05..0.95, y=1.90..2.80
    this._addBox(0.06, 0.15, 0.90, -1.72, 1.975, -0.50, quiltedMat, false); // below smaller bed window y=1.90..2.05
    this._addBox(0.06, 0.13, 0.90, -1.72, 2.735, -0.50, quiltedMat, false); // above smaller bed window y=2.67..2.80
    // Right bedroom wall (x = +1.72): warm wood lower dado + soft padded quilted upper panel!
    this._addBox(0.06, 0.90, 2.90, 1.72, 1.45, -0.50, woodMat, false);     // lower wainscot y=1.00..1.90
    this._addBox(0.06, 1.16, 2.90, 1.72, 2.48, -0.50, quiltedMat, false);  // upper quilted panel y=1.90..3.06
    // Horizontal wood dado trim rail cleanly proud of the wall face (no coplanar overlap!)
    this._addBox(0.035, 0.07, 2.90, 1.672, 1.90, -0.50, woodMat, false);
    this._addBox(0.035, 0.07, 2.90, -1.672, 1.90, -0.50, woodMat, false);

    // Interior lower rear walls (z = 0.95..4.35)
    this._addBox(0.08, 2.08, 3.40, -1.72, 2.03, 2.65, wallMat, false);
    this._addBox(0.08, 2.08, 3.40, 1.72, 2.03, 2.65, wallMat, false);

    // Interior upper walls (full length z = -4.32..4.35, non-overlapping around gun_right window z=-1.325..0.025, y=3.84..4.72)
    this._addBox(0.08, 1.92, 8.68, -1.72, 4.10, 0.0, wallMat, false);
    this._addBox(0.08, 1.92, 4.15, 1.72, 4.10, 2.275, wallMat, false);
    // Owner r9: bigger upstairs windows. Lounge z=-3.65..-1.95, Gun z=-1.50..0.20, both y=3.645..4.795
    this._addBox(0.08, 1.92, 0.67, 1.72, 4.10, -3.985, wallMat, false);   // front of lounge window
    this._addBox(0.08, 1.92, 0.45, 1.72, 4.10, -1.725, wallMat, false);   // pillar between the two windows
    this._addBox(0.08, 0.505, 1.70, 1.72, 3.3925, -2.80, wallMat, false); // below lounge window
    this._addBox(0.08, 0.265, 1.70, 1.72, 4.9275, -2.80, wallMat, false); // above lounge window
    this._addBox(0.08, 0.505, 1.70, 1.72, 3.3925, -0.65, wallMat, false); // below gun window
    this._addBox(0.08, 0.265, 1.70, 1.72, 4.9275, -0.65, wallMat, false); // above gun window
    this._addBox(3.52, 1.92, 0.12, 0, 4.10, 4.32, wallMat, false);
    this._addBox(3.52, 1.92, 0.12, 0, 4.10, -4.32, wallMat, false);

    // Rear lower wall with hatch doorway (doorway at x = -1.15..-0.15) + header lintel above doorway
    this._addBox(0.62, 2.08, 0.14, -1.46, 2.03, 4.32, wallMat, true);
    this._addBox(1.94, 2.08, 0.14, 0.82, 2.03, 4.32, wallMat, true);
    this._addBox(1.04, 0.16, 0.14, -0.65, 2.99, 4.32, wallMat, false);

    // Reinforced windows (aligned with new lower-slung hull!)
    this._addWindow('windshield', 'Front Windshield', 3.1, 1.08, 0, 2.40, -4.44, 0);
    this._addWindow('cab_left', 'Left Cab Window', 1.0, 0.66, -1.75, 2.38, -3.15, Math.PI / 2);
    this._addWindow('cab_right', 'Right Cab Window', 1.0, 0.66, 1.75, 2.38, -3.15, -Math.PI / 2);
    this._addWindow('bed_left', 'Bedroom Window', 0.9, 0.62, -1.75, 2.36, -0.5, Math.PI / 2);
    this._addWindow('gun_right', 'Gun Control Window', 1.70, 1.15, 1.75, 4.22, -0.65, -Math.PI / 2);
    this._addWindow('lounge_right', 'Lounge Window', 1.70, 1.15, 1.75, 4.22, -2.80, -Math.PI / 2);
  }

  _buildChair(x, y, z, rotY = 0, cushionColor = 0x334155, collide = true) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    const metal = new THREE.MeshStandardMaterial({ color: 0x2a323d, roughness: 0.6, metalness: 0.7 });
    const leather = new THREE.MeshStandardMaterial({ color: cushionColor, roughness: 0.82 });

    // Pedestal base & post
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.06, 12), metal);
    base.position.y = 0.03;
    g.add(base);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.36, 10), metal);
    post.position.y = 0.22;
    g.add(post);

    // Seat cushion
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.11, 0.50), leather);
    seat.position.set(0, 0.44, 0);
    g.add(seat);

    // Backrest + headrest
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.58, 0.11), leather);
    back.position.set(0, 0.76, 0.21);
    back.rotation.x = 0.12;
    g.add(back);

    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.18, 0.10), leather);
    headrest.position.set(0, 1.12, 0.24);
    g.add(headrest);

    // Armrests
    for (const ax of [-0.28, 0.28]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.38), metal);
      arm.position.set(ax, 0.62, 0.02);
      g.add(arm);
      const sup = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.04), metal);
      sup.position.set(ax, 0.52, 0.16);
      g.add(sup);
    }

    this.group.add(g);
    if (collide) {
      this._addCollider(x - 0.3, x + 0.3, y, y + 1.2, z - 0.28, z + 0.28);
    }
    return g;
  }

  _buildLowerStorey() {
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x303844, roughness: 0.65, metalness: 0.5 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x526070, roughness: 0.55, metalness: 0.65 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.88 });
    const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.wood, normalMap: this.textures.woodNormal, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.76 });
    const fabricMat = new THREE.MeshStandardMaterial({ map: this.textures.fabric, normalMap: this.textures.fabricNormal, normalScale: new THREE.Vector2(0.75, 0.75), roughness: 0.9 });
    const tileMat = new THREE.MeshStandardMaterial({ color: 0x4f7c78, map: this.textures.tile, normalMap: this.textures.tileNormal, normalScale: new THREE.Vector2(0.9, 0.9), roughnessMap: this.textures.tileRough, roughness: 0.55 });
    const porcelainMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.22 });
    const dialMat = new THREE.MeshBasicMaterial({ map: this.gaugeDialTex });

    // =========================================================================
    // 1. DRIVING ROOM (z = -4.45..-1.95) — TIDIED & DETAILED!
    // =========================================================================
    // Main console desk (y = 1.00..1.80)
    this._addBox(3.32, 0.80, 0.78, 0, 1.40, -4.05, trimMat, true);
    // Sloped upper instrument hood (cleanly above the monitor!)


    // Live dashboard monitor — cleanly centered & 100% unobstructed!
    // (Owner request: big dashboard display screen removed for a clear windscreen view)

    // Analogue dial gauges (left & right of main monitor)
    for (const [gx, gy] of [[-0.96, 1.96], [-0.96, 2.16], [0.92, 2.15]]) {
      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.05, 16), chromeMat);
      bezel.rotation.x = Math.PI / 2 - 0.34;
      bezel.position.set(gx, gy, -4.02);
      this.group.add(bezel);
      const face = new THREE.Mesh(new THREE.CircleGeometry(0.072, 16), dialMat);
      face.position.set(gx, gy + 0.01, -3.99);
      face.rotation.x = -0.34;
      this.group.add(face);
    }

    // Row of toggle switches & tiny indicator lamps along lower console lip
    const switchColors = [0x22c55e, 0x38bdf8, 0xf59e0b, 0xef4444, 0x22c55e, 0xf59e0b];
    for (let i = 0; i < 6; i++) {
      const sx = -0.55 + i * 0.18;
      const tog = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.045, 6), chromeMat);
      tog.position.set(sx, 1.82, -3.72);
      tog.rotation.x = i % 2 === 0 ? 0.3 : -0.3;
      this.group.add(tog);
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.014, 8, 8),
        new THREE.MeshBasicMaterial({ color: switchColors[i] })
      );
      led.position.set(sx, 1.81, -3.76);
      this.group.add(led);
    }

    // Tidy polar VHF Radio Unit on far left (no floating green cube!)
    const radio = this._addBox(0.42, 0.20, 0.28, -1.32, 1.90, -3.94, metalMat, false);
    const radioFace = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.14, 0.02),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 })
    );
    radioFace.position.set(0, 0, 0.145);
    radio.add(radioFace);
    // Dial & tiny amber power indicator
    const dialKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.03, 10), chromeMat);
    dialKnob.rotation.x = Math.PI / 2;
    dialKnob.position.set(-0.10, 0, 0.16);
    radio.add(dialKnob);
    const freqBar = new THREE.Mesh(
      new THREE.PlaneGeometry(0.14, 0.035),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b })
    );
    freqBar.position.set(0.06, 0.02, 0.16);
    radio.add(freqBar);

    // Proper ceramic coffee mug with handle & coffee inside (placed far right, clear of screen!)
    const mugGroup = new THREE.Group();
    mugGroup.position.set(1.40, 1.80, -3.80);
    const mugMat = new THREE.MeshStandardMaterial({ color: 0xd95b26, roughness: 0.32, metalness: 0.08 });
    const mugBody = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.044, 0.10, 14), mugMat);
    mugBody.position.y = 0.05;
    mugGroup.add(mugBody);
    const mugCoffee = new THREE.Mesh(
      new THREE.CircleGeometry(0.041, 12),
      new THREE.MeshStandardMaterial({ color: 0x2c1608, roughness: 0.2 })
    );
    mugCoffee.rotation.x = -Math.PI / 2;
    mugCoffee.position.y = 0.095;
    mugGroup.add(mugCoffee);
    const mugHandle = new THREE.Mesh(new THREE.TorusGeometry(0.030, 0.009, 8, 12, Math.PI), mugMat);
    mugHandle.position.set(0.046, 0.052, 0);
    mugHandle.rotation.z = -Math.PI / 2;
    mugGroup.add(mugHandle);
    this.group.add(mugGroup);
    this.looseProps.push({ mesh: mugGroup, basePos: mugGroup.position.clone(), phase: 0.4 });

    // Decorative steering column & tracked-cruiser wheel (left-front driver position)
    {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.44, 10), trimMat);
      col.position.set(-0.62, 1.66, -3.62);
      col.rotation.x = 0.72;
      this.group.add(col);
      const wheelGroup = new THREE.Group();
      wheelGroup.position.set(-0.62, 1.82, -3.46);
      wheelGroup.rotation.x = -0.82;
      const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.022, 8, 20), trimMat);
      wheelGroup.add(wheelRim);
      const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 12), metalMat);
      wheelHub.rotation.x = Math.PI / 2;
      wheelGroup.add(wheelHub);
      for (const ang of [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3]) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.19, 0.018), chromeMat);
        spoke.position.set(Math.sin(ang) * 0.095, Math.cos(ang) * 0.095, 0);
        spoke.rotation.z = -ang;
        wheelGroup.add(spoke);
      }
      this.group.add(wheelGroup);
    }

    // START / STOP LEVER (big mechanical lever on right side of console)
    this._addBox(0.26, 0.14, 0.42, 0.98, 1.86, -3.82, metalMat, false);
    this.leverPivot = new THREE.Group();
    this.leverPivot.position.set(0.98, 1.92, -3.82);
    this.group.add(this.leverPivot);

    const leverStick = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.38, 8), chromeMat);
    leverStick.position.y = 0.19;
    this.leverPivot.add(leverStick);

    this.leverKnobMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.75,
      roughness: 0.3,
    });
    const leverKnob = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 12), this.leverKnobMat);
    leverKnob.position.y = 0.40;
    this.leverPivot.add(leverKnob);

    this.interactables.push({
      id: 'drive_lever',
      type: 'lever',
      pos: new THREE.Vector3(0.98, 2.15, -3.82),
      radius: 2.5,
      labelFn: (state) => (state.moving ? 'E: Pull Lever (STOP Tank)' : 'E: Pull Lever (START — 2.5 mph)'),
    });

    // Wide cozy sofa-style driver's bench seat with rounded cushions, armrests & knitted plaid throw blanket
    {
      const sofaGroup = new THREE.Group();
    // Centered slightly left (x = -0.34, width 2.08 -> x: -1.38..+0.70) so right walkway (x: 0.70..1.62)
    // and front walkway (z: -3.66..-3.14) stay wide open & driving controls are easily reachable!
    const sx = -0.34;
    const sz = -2.55;
    sofaGroup.position.set(sx, LOWER_FLOOR_Y, sz);

    const sofaMat = this._mats.sofaFabric;
    const woodMat = this._mats.darkWood;
    const throwMat = this._mats.plaidThrow;
    const pillowA = new THREE.MeshStandardMaterial({ color: 0xd97706, normalMap: this.textures.fabricNormal, roughness: 0.92 });
    const pillowB = new THREE.MeshStandardMaterial({ color: 0xe7dcc6, normalMap: this.textures.fabricNormal, roughness: 0.93 });

    // Wooden plinth base + 4 tapered legs
    const plinth = new THREE.Mesh(new RoundedBoxGeometry(2.04, 0.14, 0.58, 2, 0.02), woodMat);
    plinth.position.set(0, 0.17, 0.02);
    plinth.receiveShadow = true;
    sofaGroup.add(plinth);
    for (const [lx, lz] of [[-0.92, -0.22], [0.92, -0.22], [-0.92, 0.24], [0.92, 0.24]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.022, 0.12, 8), woodMat);
      leg.position.set(lx, 0.06, lz);
      sofaGroup.add(leg);
    }

    // Back wooden support panel
    const backFrame = new THREE.Mesh(new RoundedBoxGeometry(2.06, 0.62, 0.08, 2, 0.02), woodMat);
    backFrame.position.set(0, 0.54, 0.27);
    backFrame.rotation.x = 0.08;
    sofaGroup.add(backFrame);

    // Three plush rounded seat cushions (facing -Z toward windshield!)
    for (let i = -1; i <= 1; i++) {
      const seatCush = new THREE.Mesh(new RoundedBoxGeometry(0.60, 0.16, 0.52, 3, 0.055), sofaMat);
      seatCush.position.set(i * 0.61, 0.31, -0.02);
      seatCush.receiveShadow = true;
      sofaGroup.add(seatCush);
    }

    // Three plush rounded backrest cushions (slightly reclined)
    for (let i = -1; i <= 1; i++) {
      const backCush = new THREE.Mesh(new RoundedBoxGeometry(0.59, 0.48, 0.16, 3, 0.055), sofaMat);
      backCush.position.set(i * 0.61, 0.61, 0.17);
      backCush.rotation.x = 0.14;
      backCush.receiveShadow = true;
      sofaGroup.add(backCush);
    }

    // Soft rounded armrests at both ends
    for (const ax of [-0.97, 0.97]) {
      const armBase = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.40, 0.58, 3, 0.045), sofaMat);
      armBase.position.set(ax, 0.42, 0.02);
      sofaGroup.add(armBase);
      const armTop = new THREE.Mesh(new RoundedBoxGeometry(0.17, 0.12, 0.60, 3, 0.05), sofaMat);
      armTop.position.set(ax, 0.62, 0.02);
      sofaGroup.add(armTop);
    }

    // Knitted / Plaid THROW BLANKET draped softly over the left side of the sofa!
    // 1. Over top of left backrest
    const throwTop = new THREE.Mesh(new RoundedBoxGeometry(0.54, 0.045, 0.22, 2, 0.018), throwMat);
    throwTop.position.set(-0.56, 0.86, 0.19);
    throwTop.rotation.set(0.12, 0.04, 0.03);
    sofaGroup.add(throwTop);
    // 2. Hanging down behind the backrest
    const throwRear = new THREE.Mesh(new RoundedBoxGeometry(0.52, 0.42, 0.035, 2, 0.014), throwMat);
    throwRear.position.set(-0.56, 0.66, 0.30);
    throwRear.rotation.set(0.08, 0.04, 0.02);
    sofaGroup.add(throwRear);
    // 3. Cascading down front of backrest cushion
    const throwBack = new THREE.Mesh(new RoundedBoxGeometry(0.54, 0.46, 0.038, 2, 0.015), throwMat);
    throwBack.position.set(-0.55, 0.62, 0.085);
    throwBack.rotation.set(0.16, 0.05, -0.02);
    sofaGroup.add(throwBack);
    // 4. Folded softly across the seat cushion
    const throwSeat = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.038, 0.46, 2, 0.015), throwMat);
    throwSeat.position.set(-0.52, 0.405, -0.05);
    throwSeat.rotation.set(0.02, 0.08, 0);
    sofaGroup.add(throwSeat);
    // 5. Draping down over front edge of seat cushion
    const throwFront = new THREE.Mesh(new RoundedBoxGeometry(0.54, 0.28, 0.034, 2, 0.014), throwMat);
    throwFront.position.set(-0.51, 0.26, -0.285);
    throwFront.rotation.set(-0.08, 0.08, 0.02);
    sofaGroup.add(throwFront);

    // Two cozy throw pillows tucked at both ends
    const pilL = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.26, 0.11, 3, 0.045), pillowB);
    pilL.position.set(-0.76, 0.50, 0.03);
    pilL.rotation.set(0.18, 0.36, -0.10);
    sofaGroup.add(pilL);

    const pilR = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.26, 0.11, 3, 0.045), pillowA);
    pilR.position.set(0.74, 0.50, 0.03);
    pilR.rotation.set(0.18, -0.32, 0.08);
    sofaGroup.add(pilR);

    this.group.add(sofaGroup);
    // Collider matching sofa footprint (leaves x > 0.70 and z < -3.14 completely clear!)
    this._addCollider(sx - 1.04, sx + 1.04, LOWER_FLOOR_Y, LOWER_FLOOR_Y + 1.05, sz - 0.30, sz + 0.32);
  }

    // =========================================================================
    // 2. BEDROOM (z = -1.95..0.95) — COZY LIVED-IN HOME!
    // =========================================================================
    // Woven cabin rug on the floor
    const rug = new THREE.Mesh(
      new THREE.PlaneGeometry(0.85, 1.75),
      new THREE.MeshStandardMaterial({ map: this.textures.rug, roughness: 0.95 })
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0.40, LOWER_FLOOR_Y + 0.008, -0.55);
    this.group.add(rug);

    // Small wood partition wall between the driver's sofa and the bed (owner request)
    this._addBox(1.72, 2.10, 0.08, -0.86, LOWER_FLOOR_Y + 1.05, -2.00, woodMat, true); // floor to ceiling (y=1.00..3.10)
    // Second floor-to-ceiling partition at the foot of the bed, between the bed and the ladder (owner request)
    this._addBox(1.72, 2.10, 0.08, -0.86, LOWER_FLOOR_Y + 1.05, 0.66, woodMat, true);

    // Bed frame, headboard, mattress, tartan blanket & TWO plush pillows
    this._addBox(1.60, 0.38, 2.10, -0.86, 1.19, -0.53, woodMat, true);
    this._addBox(1.60, 0.72, 0.08, -0.86, 1.56, -1.56, woodMat, false); // headboard
    this._addBox(1.52, 0.16, 2.00, -0.86, 1.46, -0.53, porcelainMat, false); // sheet/mattress
    // Folded tartan duvet/blanket covering lower 70% of bed
    this._addBox(1.54, 0.10, 1.44, -0.86, 1.56, -0.22, fabricMat, false);
    // Two soft pillows
    const pillowMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.92 });
    for (const px of [-1.16, -0.56]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.32), pillowMat);
      pil.position.set(px, 1.60, -1.28);
      pil.rotation.x = 0.14;
      this.group.add(pil);
    }

    // Small bedside shelf & cozy fabric-shaded reading lamp near headboard
    this._addBox(0.32, 0.05, 0.32, -1.52, 1.72, -1.72, woodMat, false);
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.11, 10), this._mats.brass);
    lampBase.position.set(-1.52, 1.80, -1.72);
    this.group.add(lampBase);
    const lampShade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.115, 0.15, 12, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        emissive: 0xffb347,
        emissiveIntensity: 0.75,
        roughness: 0.9,
        side: THREE.DoubleSide,
      })
    );
    lampShade.position.set(-1.52, 1.92, -1.72);
    this.group.add(lampShade);

    // Extra decorative cushion on the bed
    const accentCushion = new THREE.Mesh(
      new RoundedBoxGeometry(0.32, 0.20, 0.12, 3, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x9a3412, normalMap: this.textures.fabricNormal, roughness: 0.92 })
    );
    accentCushion.position.set(-0.86, 1.62, -1.04);
    accentCushion.rotation.x = 0.32;
    this.group.add(accentCushion);

    this.interactables.push({
      id: 'bed',
      type: 'bed',
      pos: new THREE.Vector3(-0.9, 1.65, -0.55),
      radius: 2.2,
      labelFn: () => 'E: Get into Bed (sit or lie under a blanket, Z to sleep)',
    });

    // Blanket pulled over the player while sitting / lying in bed (hidden otherwise)
    this.restBlanket = new THREE.Mesh(new RoundedBoxGeometry(1.46, 0.14, 1.55, 3, 0.05), this._mats.plaidThrow);
    this.restBlanket.position.set(-0.86, 1.64, -0.28);
    this.restBlanket.visible = false;
    this.restBlanket.userData.noMerge = true;
    this.group.add(this.restBlanket);

    // Just sit on the driver's sofa (owner request)
    this.interactables.push({
      id: 'driver_seat',
      type: 'seat',
      pos: new THREE.Vector3(-0.34 * BODY_SCALE_X, 1.55, -2.49),
      radius: 1.5,
      labelFn: () => "E: Sit on Driver's Sofa",
    });

    // Cozy Dog Bed (cushioned rim + plush inner pad) & double bowl on right side
    const dogBedOuter = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.10, 10, 20),
      new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.95 })
    );
    dogBedOuter.rotation.x = Math.PI / 2;
    dogBedOuter.position.set(1.16, LOWER_FLOOR_Y + 0.10, -0.75);
    this.group.add(dogBedOuter);

    const dogBedPad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.40, 0.09, 16),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.92 })
    );
    dogBedPad.position.set(1.16, LOWER_FLOOR_Y + 0.05, -0.75);
    this.group.add(dogBedPad);

    // Soft folded plaid blanket tucked into Rusty's dog bed!
    const dogBlanket = new THREE.Mesh(
      new RoundedBoxGeometry(0.46, 0.04, 0.38, 2, 0.015),
      this._mats.plaidThrow
    );
    dogBlanket.position.set(1.12, LOWER_FLOOR_Y + 0.11, -0.68);
    dogBlanket.rotation.y = 0.35;
    this.group.add(dogBlanket);

    // Double dog bowl + Automatic Pet Food Dispenser Tower on right side
    const bowlMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.55, roughness: 0.3 });
    for (const [bx, fillCol] of [[1.05, 0x78350f], [1.34, 0x38bdf8]]) {
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.08, 12), bowlMat);
      bowl.position.set(bx, LOWER_FLOOR_Y + 0.04, -1.45);
      this.group.add(bowl);
      const fill = new THREE.Mesh(
        new THREE.CircleGeometry(0.105, 12),
        new THREE.MeshStandardMaterial({ color: fillCol, roughness: 0.5 })
      );
      fill.rotation.x = -Math.PI / 2;
      fill.position.set(bx, LOWER_FLOOR_Y + 0.075, -1.45);
      this.group.add(fill);
    }
    // Automatic kibble hopper dispenser behind left bowl
    const hopperMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, metalness: 0.2 });
    this._addBox(0.22, 0.46, 0.18, 1.05, LOWER_FLOOR_Y + 0.25, -1.62, hopperMat, false);
    const kibbleWindow = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, 0.02), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 }));
    kibbleWindow.position.set(1.05, LOWER_FLOOR_Y + 0.28, -1.52);
    this.group.add(kibbleWindow);

    this.interactables.push({
      id: 'dog_bowl',
      type: 'dog_bowl',
      pos: new THREE.Vector3(1.20, 1.25, -1.45),
      radius: 2.0,
      labelFn: (state) => `E: Feed & Water ${state.dogName} (-1 Dog Food, -2L Water)`,
    });

    // Bunk reading light sconce above bed + folded window curtains
    {
      const sconceBase = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.12), chromeMat);
      sconceBase.position.set(-1.66, 2.08, -1.18);
      this.group.add(sconceBase);
      const sconceBulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
      sconceBulb.position.set(-1.58, 2.08, -1.18);
      this.group.add(sconceBulb);

      // Fabric curtains framing bedroom window & cab side windows
      const curtainMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.94 });
      for (const cz of [-1.04, 0.04]) {
        const curt = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.80, 0.18), curtainMat);
        curt.position.set(-1.66, 2.36, cz);
        this.group.add(curt);
      }
      for (const sx of [-1.66, 1.66]) {
        const cabCurt = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.80, 0.16), curtainMat);
        cabCurt.position.set(sx, 2.38, -2.55);
        this.group.add(cabCurt);
      }
    }

    // Acoustic Guitar leaning near bed + Fold-Down Table + Bench + Chess Board (Morale!)
    {
      const gtrMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.45 });
      const guitar = new THREE.Group();
      guitar.position.set(-1.42, LOWER_FLOOR_Y + 0.44, 0.68);
      guitar.rotation.set(0.14, 0.55, -0.18);
      const gBodyL = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 12), gtrMat);
      gBodyL.rotation.x = Math.PI / 2;
      gBodyL.position.y = -0.14;
      guitar.add(gBodyL);
      const gBodyU = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 12), gtrMat);
      gBodyU.rotation.x = Math.PI / 2;
      gBodyU.position.y = 0.08;
      guitar.add(gBodyU);
      const gHole = new THREE.Mesh(new THREE.CircleGeometry(0.055, 10), new THREE.MeshBasicMaterial({ color: 0x1a120b }));
      gHole.position.set(0, 0.02, 0.045);
      guitar.add(gHole);
      const gNeck = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.48, 0.03), trimMat);
      gNeck.position.y = 0.40;
      guitar.add(gNeck);
      this.group.add(guitar);

      // Fold-down table & bench on right bedroom wall (z = 0.92..1.72)
      this._addBox(0.58, 0.05, 0.88, 1.38, LOWER_FLOOR_Y + 0.72, 1.32, woodMat, true);
      this._addBox(0.36, 0.05, 0.82, 0.78, LOWER_FLOOR_Y + 0.44, 1.32, woodMat, false);
      // Chess board + pieces on the fold-down table
      this._addBox(0.36, 0.02, 0.36, 1.36, LOWER_FLOOR_Y + 0.76, 1.32, porcelainMat, false);
      const darkSq = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          if ((r + c) % 2 === 0) {
            const sq = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.008, 0.08), darkSq);
            sq.position.set(1.24 + r * 0.08, LOWER_FLOOR_Y + 0.772, 1.20 + c * 0.08);
            this.group.add(sq);
          }
        }
      }
      for (let p = 0; p < 6; p++) {
        const pc = new THREE.Mesh(
          new THREE.CylinderGeometry(0.012, 0.018, 0.055, 6),
          p < 3 ? porcelainMat : darkSq
        );
        pc.position.set(1.25 + (p % 3) * 0.10, LOWER_FLOOR_Y + 0.80, p < 3 ? 1.22 : 1.42);
        this.group.add(pc);
      }

      this.interactables.push({
        id: 'morale_hobby',
        type: 'morale_hobby',
        pos: new THREE.Vector3(1.25, LOWER_FLOOR_Y + 0.85, 1.32),
        radius: 1.9,
        labelFn: () => 'E: Play Chess / Guitar (+14 Morale)',
      });
    }

    // (Owner request: overhead laundry line / banners above the bed removed)

    // Wall-mounted Bookshelf with colourful books on right bedroom wall
    {
      const shelfX = 1.56;
      const shelfZ = -0.65;
      this._addBox(0.24, 0.05, 1.15, shelfX, 1.88, shelfZ, woodMat, false);
      this._addBox(0.24, 0.05, 1.15, shelfX, 2.28, shelfZ, woodMat, false);
      this._addBox(0.24, 0.45, 0.05, shelfX, 2.08, shelfZ - 0.55, woodMat, false);
      this._addBox(0.24, 0.45, 0.05, shelfX, 2.08, shelfZ + 0.55, woodMat, false);

      const bookColors = [0xdc2626, 0x2563eb, 0x16a34a, 0xd97706, 0x7c3aed, 0x0891b2, 0x991b1b, 0xca8a04];
      for (let b = 0; b < 11; b++) {
        const bh = 0.22 + (b % 3) * 0.04;
        const book = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, bh, 0.065),
          new THREE.MeshStandardMaterial({ color: bookColors[b % bookColors.length], roughness: 0.85 })
        );
        book.position.set(shelfX - 0.01, 1.91 + bh / 2, shelfZ - 0.44 + b * 0.082);
        this.group.add(book);
      }
      // Upper shelf books + small tin lantern
      for (let b = 0; b < 6; b++) {
        const bh = 0.20 + (b % 2) * 0.05;
        const book = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, bh, 0.07),
          new THREE.MeshStandardMaterial({ color: bookColors[(b + 3) % bookColors.length], roughness: 0.85 })
        );
        book.position.set(shelfX - 0.01, 2.31 + bh / 2, shelfZ - 0.42 + b * 0.09);
        this.group.add(book);
      }
      this.interactables.push({
        id: 'bookshelf',
        type: 'read_book',
        pos: new THREE.Vector3(1.38, 2.05, -0.65),
        radius: 1.9,
        labelFn: () => 'E: Read Book from Shelf (+12 Morale)',
      });
    }

    // Framed Posters on bedroom walls
    {
      const p1 = new THREE.Mesh(
        new THREE.PlaneGeometry(0.62, 0.78),
        new THREE.MeshStandardMaterial({ map: this.textures.poster1, roughness: 0.7 })
      );
      p1.position.set(1.68, 2.26, 0.35);
      p1.rotation.y = -Math.PI / 2;
      this.group.add(p1);

      const p2 = new THREE.Mesh(
        new THREE.PlaneGeometry(0.54, 0.68),
        new THREE.MeshStandardMaterial({ map: this.textures.poster2, roughness: 0.7 })
      );
      p2.position.set(-1.68, 2.26, -1.55);
      p2.rotation.y = Math.PI / 2;
      this.group.add(p2);
    }

    // Bedroom glowing polar radiator / heater
    this._addBox(0.24, 0.62, 0.62, 1.54, 1.32, 0.35, trimMat, true);
    for (let f = 0; f < 5; f++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.48, 0.04), metalMat);
      fin.position.set(1.40, 1.32, 0.14 + f * 0.105);
      this.group.add(fin);
    }
    const heaterCoil = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.34, 0.44),
      new THREE.MeshBasicMaterial({ color: 0xff7828 })
    );
    heaterCoil.position.set(1.41, 1.32, 0.35);
    this.group.add(heaterCoil);
    this.heaterLight = new THREE.PointLight(0xff8438, 0.92, 4.8, 1.65);
    this.heaterLight.position.set(1.12, 1.55, 0.35);
    this.group.add(this.heaterLight);

    // =========================================================================
    // 3. INTERNAL LADDER (left side, z = 1.42)
    // =========================================================================
    const ladderYellow = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.5, metalness: 0.4 });
    for (const lz of [1.16, 1.68]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 2.38, 8), metalMat);
      rail.position.set(-1.58, 2.18, lz);
      this.group.add(rail);
    }
    for (let r = 0; r < 7; r++) {
      const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.52, 8), ladderYellow);
      rung.rotation.x = Math.PI / 2;
      rung.position.set(-1.56, 1.24 + r * 0.30, 1.42);
      this.group.add(rung);
    }

    this.interactables.push({
      id: 'ladder_up',
      type: 'ladder',
      pos: new THREE.Vector3(-1.32, 1.95, 1.42),
      radius: 1.65,
      data: { dir: 'up' },
      labelFn: () => 'E: Climb Ladder to Upper Deck',
    });
    this.interactables.push({
      id: 'ladder_down',
      type: 'ladder',
      pos: new THREE.Vector3(-1.15, 3.85, 1.42),
      radius: 1.85,
      data: { dir: 'down' },
      labelFn: () => 'E: Climb Down to Lower Deck',
    });

    // =========================================================================
    // 4. COZY NOOK (freed space: x = 0.28..1.68, z = 1.92..3.00)
    //    Wood-effect storage cupboard, bookshelf + reading light, coat hooks + jacket,
    //    framed polar route map & reading stool!
    // =========================================================================
    {
      // Small wood-effect storage cupboard / cabinet against right wall (z = 2.62)
      this._addBox(0.44, 0.84, 0.62, 1.44, LOWER_FLOOR_Y + 0.42, 2.64, this._mats.darkWood, true);
      // Cabinet door trim + brass knobs
      this._addBox(0.02, 0.68, 0.26, 1.21, LOWER_FLOOR_Y + 0.42, 2.50, woodMat, false);
      this._addBox(0.02, 0.68, 0.26, 1.21, LOWER_FLOOR_Y + 0.42, 2.78, woodMat, false);
      for (const kz of [2.58, 2.70]) {
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), this._mats.brass);
        knob.position.set(1.19, LOWER_FLOOR_Y + 0.46, kz);
        this.group.add(knob);
      }
      // Enamel mug & small potted herb on top of the cupboard
      const nookMug = new THREE.Mesh(
        new THREE.CylinderGeometry(0.042, 0.038, 0.09, 10),
        new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.35 })
      );
      nookMug.position.set(1.38, LOWER_FLOOR_Y + 0.885, 2.50);
      this.group.add(nookMug);
      const nookPot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.065, 0.05, 0.10, 10),
        new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.85 })
      );
      nookPot.position.set(1.42, LOWER_FLOOR_Y + 0.89, 2.78);
      this.group.add(nookPot);
      const nookLeafMat = new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.8 });
      for (let lf = 0; lf < 4; lf++) {
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.048, 7, 6), nookLeafMat);
        const a = (lf / 4) * Math.PI * 2;
        leaf.position.set(1.42 + Math.cos(a) * 0.038, LOWER_FLOOR_Y + 0.97 + (lf % 2) * 0.02, 2.78 + Math.sin(a) * 0.038);
        this.group.add(leaf);
      }

      // Cozy Nook Bookshelf above cupboard + warm brass reading sconce
      this._addBox(0.24, 0.045, 0.96, 1.54, LOWER_FLOOR_Y + 1.24, 2.42, woodMat, false);
      this._addBox(0.24, 0.045, 0.96, 1.54, LOWER_FLOOR_Y + 1.60, 2.42, woodMat, false);
      const nookBookCols = [0x991b1b, 0x1e40af, 0x166534, 0xb45309, 0x6b21a8, 0x0f766e];
      const nookBookMats = nookBookCols.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.86 }));
      for (let b = 0; b < 9; b++) {
        const bh = 0.21 + (b % 3) * 0.035;
        const bk = new THREE.Mesh(new THREE.BoxGeometry(0.16, bh, 0.065), nookBookMats[b % nookBookMats.length]);
        bk.position.set(1.52, LOWER_FLOOR_Y + 1.265 + bh / 2, 2.04 + b * 0.088);
        this.group.add(bk);
      }
      // Warm brass reading light sconce in the Cozy Nook
      const sconceArm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6), this._mats.brass);
      sconceArm.rotation.z = Math.PI / 2;
      sconceArm.position.set(1.58, LOWER_FLOOR_Y + 1.84, 2.42);
      this.group.add(sconceArm);
      const sconceShade = new THREE.Mesh(
        new THREE.ConeGeometry(0.085, 0.11, 10, 1, true),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xffb347, emissiveIntensity: 0.8, side: THREE.DoubleSide })
      );
      sconceShade.position.set(1.48, LOWER_FLOOR_Y + 1.80, 2.42);
      this.group.add(sconceShade);

      // Framed Expedition Map on the nook wall
      const mapFrame = this._addBox(0.04, 0.44, 0.56, 1.66, LOWER_FLOOR_Y + 1.05, 2.08, this._mats.darkWood, false);
      const mapArt = new THREE.Mesh(
        new THREE.PlaneGeometry(0.50, 0.38),
        new THREE.MeshStandardMaterial({ map: this.textures.framedMap, roughness: 0.72 })
      );
      mapArt.position.set(1.635, LOWER_FLOOR_Y + 1.05, 2.08);
      mapArt.rotation.y = -Math.PI / 2;
      this.group.add(mapArt);

      // Coat hooks + Hanging Warm Expedition Jacket on the outer Wet Room partition wall (z = 2.98)
      this._addBox(0.76, 0.10, 0.05, 0.86, LOWER_FLOOR_Y + 1.64, 2.98, woodMat, false);
      for (const hx of [0.62, 0.86, 1.10]) {
        const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.06, 6), this._mats.brass);
        hook.rotation.x = Math.PI / 2;
        hook.position.set(hx, LOWER_FLOOR_Y + 1.63, 2.94);
        this.group.add(hook);
      }
      // Hanging warm forest-green canvas jacket with collar & sleeves
      const jacketMat = new THREE.MeshStandardMaterial({ color: 0x365314, normalMap: this.textures.fabricNormal, roughness: 0.92 });
      const jacketTorso = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.64, 0.10, 2, 0.03), jacketMat);
      jacketTorso.position.set(0.86, LOWER_FLOOR_Y + 1.24, 2.91);
      this.group.add(jacketTorso);
      for (const side of [-1, 1]) {
        const sleeve = new THREE.Mesh(new RoundedBoxGeometry(0.10, 0.50, 0.09, 2, 0.025), jacketMat);
        sleeve.position.set(0.86 + side * 0.19, LOWER_FLOOR_Y + 1.26, 2.91);
        sleeve.rotation.z = side * 0.09;
        this.group.add(sleeve);
      }
      const scarf = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.42, 0.05, 2, 0.015), this._mats.curtain);
      scarf.position.set(0.62, LOWER_FLOOR_Y + 1.38, 2.92);
      this.group.add(scarf);

      // Small cushioned reading stool / ottoman in the Cozy Nook
      const stoolTop = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.14, 0.42, 3, 0.05), this._mats.sofaFabric);
      stoolTop.position.set(0.84, LOWER_FLOOR_Y + 0.36, 2.38);
      this.group.add(stoolTop);
      const stoolBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 0.28, 10), this._mats.darkWood);
      stoolBase.position.set(0.84, LOWER_FLOOR_Y + 0.15, 2.38);
      this.group.add(stoolBase);
    }

    // =========================================================================
    // 5. COMBINED WET ROOM (RV-style Bathroom: 1.4m × 1.2m at x = 0.28..1.68, z = 3.04..4.28)
    //    ONE door, tiled walls & floor, toilet, corner shower + curtain on rail,
    //    tiny sink + mirror + vanity light!
    // =========================================================================
    {
      // Wet Room tiled partition walls (front z=3.04, right x=1.66, rear z=4.24)
      this._addBox(1.42, 2.05, 0.08, 0.99, 2.02, 3.04, tileMat, true);
      this._addBox(0.06, 2.05, 1.22, 1.66, 2.02, 3.66, tileMat, false);
      this._addBox(1.42, 2.05, 0.06, 0.99, 2.02, 4.24, tileMat, false);
      // Small doorframe cheek segments + header lintel on left side (x = 0.28) around doorway z = 3.16..4.04
      this._addBox(0.08, 2.08, 0.14, 0.28, 2.03, 3.10, trimMat, true);
      this._addBox(0.08, 2.08, 0.24, 0.28, 2.03, 4.16, trimMat, true);
      this._addBox(0.08, 0.14, 0.92, 0.28, 3.00, 3.60, trimMat, false);
      // Tiled Wet Room floor (slightly raised over subfloor)
      this._addBox(1.38, 0.018, 1.20, 0.98, LOWER_FLOOR_Y + 0.008, 3.65, tileMat, false);

      // ONE hinged door into the combined Wet Room
      this._addHingedDoor('wet_room', 0.28, 2.00, 3.18, 0.86, 1.95, -Math.PI / 2, trimMat);
      this.doors.wet_room.openAngle = Math.PI * 0.42; // swings inward toward the shower, stops before the tiles

      // 1) Compact Sculpted Toilet in rear-right corner (x = 1.26, z = 3.92)
      const toiletPed = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.34, 12), porcelainMat);
      toiletPed.position.set(1.24, 1.17, 3.92);
      this.group.add(toiletPed);
      const toiletBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.15, 0.13, 12), porcelainMat);
      toiletBowl.position.set(1.24, 1.38, 3.92);
      this.group.add(toiletBowl);
      this._addBox(0.18, 0.42, 0.36, 1.52, 1.62, 3.92, porcelainMat, true); // cistern
      const flushHandle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.09), chromeMat);
      flushHandle.position.set(1.44, 1.78, 3.72);
      this.group.add(flushHandle);
      const tpRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.10, 10), porcelainMat);
      tpRoll.rotation.x = Math.PI / 2;
      tpRoll.position.set(1.56, 1.54, 3.62);
      this.group.add(tpRoll);

      // 2) Corner Shower (front-right: x = 1.26, z = 3.36) with curved rail & shower curtain!
      const drain = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.01, 10), chromeMat);
      drain.position.set(1.26, LOWER_FLOOR_Y + 0.02, 3.36);
      this.group.add(drain);
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 1.42, 8), chromeMat);
      pipe.position.set(1.56, 2.12, 3.36);
      this.group.add(pipe);
      const mixer = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.11, 0.20), chromeMat);
      mixer.position.set(1.56, 1.82, 3.36);
      this.group.add(mixer);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.22, 8), chromeMat);
      arm.rotation.z = Math.PI / 2;
      arm.position.set(1.46, 2.78, 3.36);
      this.group.add(arm);
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.11, 10), chromeMat);
      head.position.set(1.36, 2.72, 3.36);
      head.rotation.z = 0.35;
      this.group.add(head);

      // Curved chrome shower curtain rail + pleated translucent curtain (pushed partly open)
      const curtainRail = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.014, 6, 16, Math.PI * 0.5), chromeMat);
      curtainRail.rotation.x = Math.PI / 2;
      curtainRail.rotation.z = Math.PI * 0.5;
      curtainRail.position.set(1.58, 2.74, 3.12);
      this.group.add(curtainRail);

      const showerCurtainMat = new THREE.MeshStandardMaterial({
        color: 0xe6f0f5,
        roughness: 0.78,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
      });
      // Pleated curtain panels gathered neatly along the corner edge
      for (let p = 0; p < 3; p++) {
        const ang = 0.18 + p * 0.22;
        const cx = 1.58 - Math.sin(ang) * 0.52;
        const cz = 3.12 + Math.cos(ang) * 0.52;
        const pleat = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.62, 6, 1, true), showerCurtainMat);
        pleat.position.set(cx, 1.92, cz);
        this.group.add(pleat);
      }

      // 3) Tiny Corner Sink + Faucet + Framed Mirror + Vanity Light on front wall (x = 0.68, z = 3.18)
      this._addBox(0.40, 0.12, 0.28, 0.68, 1.76, 3.20, porcelainMat, false);
      const basinInner = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.10, 0.035, 10),
        new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3 })
      );
      basinInner.position.set(0.68, 1.825, 3.20);
      this.group.add(basinInner);
      const drainPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.70, 8), chromeMat);
      drainPipe.position.set(0.68, 1.36, 3.20);
      this.group.add(drainPipe);
      const faucet = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.12, 6), chromeMat);
      faucet.position.set(0.68, 1.89, 3.10);
      this.group.add(faucet);
      const spout = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.022, 0.09), chromeMat);
      spout.position.set(0.68, 1.94, 3.14);
      this.group.add(spout);

      // Mirror & warm vanity light above tiny sink
      this._addBox(0.44, 0.56, 0.03, 0.68, 2.34, 3.09, chromeMat, false);
      const mirrorGlass = new THREE.Mesh(
        new THREE.PlaneGeometry(0.38, 0.50),
        new THREE.MeshStandardMaterial({ color: 0xcbe4f5, roughness: 0.06, metalness: 0.92 })
      );
      mirrorGlass.position.set(0.68, 2.34, 3.11);
      this.group.add(mirrorGlass);
      const vanityBar = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.035, 0.045), this._mats.warmLed);
      vanityBar.position.set(0.68, 2.68, 3.12);
      this.group.add(vanityBar);

      // Hanging folded towel on rear wet-room wall
      const towelRail = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.44, 8), chromeMat);
      towelRail.rotation.z = Math.PI / 2;
      towelRail.position.set(0.72, 2.02, 4.18);
      this.group.add(towelRail);
      const towel = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.50, 0.05),
        new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.95 })
      );
      towel.position.set(0.72, 1.78, 4.17);
      this.group.add(towel);

      // Shower steam particles (positioned in the Wet Room corner shower!)
      const steamGeo = new THREE.SphereGeometry(0.16, 6, 6);
      for (let i = 0; i < 8; i++) {
        const sp = new THREE.Mesh(
          steamGeo,
          new THREE.MeshBasicMaterial({ color: 0xe2f4ff, transparent: true, opacity: 0 })
        );
        sp.position.set(1.05 + Math.random() * 0.42, 1.45 + Math.random() * 1.0, 3.18 + Math.random() * 0.45);
        this.group.add(sp);
        this.showerSteam.push({ mesh: sp, baseY: sp.position.y, phase: Math.random() * 6.28 });
      }

      // BOTH interactions inside the combined Wet Room!
      this.interactables.push({
        id: 'toilet',
        type: 'toilet',
        pos: new THREE.Vector3(1.20, 1.55, 3.88),
        radius: 1.9,
        labelFn: () => 'E: Use Toilet (Restores Bladder)',
      });
      this.interactables.push({
        id: 'shower',
        type: 'shower',
        pos: new THREE.Vector3(1.22, 1.85, 3.36),
        radius: 1.9,
        labelFn: (state) =>
          state.inventory.water >= 8
            ? 'E: Take Shower (-8L Water, +Hygiene +Warmth)'
            : 'Shower (Needs 8L Water)',
      });
    }

    // =========================================================================
    // 5b. COAT RACK (Cold-Weather Suit + Hazmat Suit) + WEAPONS RACK + FIRE EXTINGUISHERS
    // =========================================================================
    {
      // Coat rack frame on lower-left corridor wall (z = 2.15..3.15)
      this._addBox(0.08, 0.14, 1.15, -1.62, 2.52, 2.65, woodMat, false);
      const coatRail = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.05, 8), chromeMat);
      coatRail.rotation.x = Math.PI / 2;
      coatRail.position.set(-1.50, 2.46, 2.65);
      this.group.add(coatRail);

      // Cold-Weather Suit (bulky insulated orange/navy polar parka)
      const coldSuit = new THREE.Group();
      coldSuit.position.set(-1.48, 1.96, 2.38);
      const parkaMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.85 });
      const furTrim = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.95 });
      coldSuit.add(new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.78, 0.38), parkaMat));
      const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.22, 10), furTrim);
      hood.position.set(0, 0.46, 0);
      coldSuit.add(hood);
      this.group.add(coldSuit);
      this.suitMeshes.cold = coldSuit;

      // Hazmat Suit (bright yellow NBC suit + dark visor helmet)
      const hazmatSuit = new THREE.Group();
      hazmatSuit.position.set(-1.48, 1.96, 2.90);
      const hazMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.52, metalness: 0.12 });
      const visorMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.8 });
      hazmatSuit.add(new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.84, 0.36), hazMat));
      const hazHood = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), hazMat);
      hazHood.position.set(0, 0.50, 0);
      hazmatSuit.add(hazHood);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.11, 0.18), visorMat);
      visor.position.set(0.12, 0.50, 0);
      hazmatSuit.add(visor);
      this.group.add(hazmatSuit);
      this.suitMeshes.hazmat = hazmatSuit;

      this.interactables.push({
        id: 'suit_rack',
        type: 'suit_rack',
        pos: new THREE.Vector3(-1.32, 1.95, 2.65),
        radius: 2.0,
        labelFn: (state) => {
          const cur = state.equippedSuit || 'none';
          const next = cur === 'none' ? 'Cold-Weather Suit' : cur === 'cold' ? 'Hazmat Suit' : 'Standard Clothes';
          return `E: Suit Rack [Wearing: ${cur.toUpperCase()}] → Wear ${next}`;
        },
      });

      // WEAPONS RACK on lower-left rear wall (z = 3.35..4.15): Rifle, Pistol, Fire Axe
      this._addBox(0.08, 0.95, 0.88, -1.64, 1.95, 3.72, woodMat, false);
      const gunMetal = new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.45, metalness: 0.78 });
      const axeRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 });
      // Rifle
      const rifleBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.72, 8), gunMetal);
      rifleBarrel.rotation.x = Math.PI / 2;
      rifleBarrel.position.set(-1.55, 2.22, 3.72);
      this.group.add(rifleBarrel);
      const rifleStock = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.11, 0.34), woodMat);
      rifleStock.position.set(-1.55, 2.18, 3.92);
      this.group.add(rifleStock);
      // Pistol
      const rackPistol = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.05, 0.22), gunMetal);
      rackPistol.position.set(-1.55, 1.95, 3.65);
      this.group.add(rackPistol);
      const rackGrip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.11, 0.05), woodMat);
      rackGrip.position.set(-1.55, 1.88, 3.72);
      this.group.add(rackGrip);
      // Fire Axe
      const axeHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.020, 0.68, 8), woodMat);
      axeHandle.rotation.x = Math.PI / 2;
      axeHandle.position.set(-1.55, 1.66, 3.72);
      this.group.add(axeHandle);
      const axeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.14), axeRed);
      axeBlade.position.set(-1.55, 1.66, 3.44);
      this.group.add(axeBlade);

      // FIRE EXTINGUISHERS (driving cab + lower corridor)
      const extMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.38, metalness: 0.35 });
      for (const [ex, ey, ez] of [[-1.56, 1.56, 1.98]]) { // cab extinguisher removed (owner request)
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.42, 12), extMat);
        cyl.position.set(ex, ey, ez);
        this.group.add(cyl);
        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.045, 0.09, 8), trimMat);
        top.position.set(ex, ey + 0.25, ez);
        this.group.add(top);
      }
    }

    // =========================================================================
    // 6. REAR HATCH DOOR (to Rear Bump Space)
    // =========================================================================
    this._addHingedDoor('rear_hatch', -1.12, 2.00, 4.32, 0.96, 1.95, 0, this._mats.wood || trimMat, false);
  }

  _addHingedDoor(name, hingeX, y, hingeZ, width, height, baseRotY, mat, requiresStopped = false) {
    const pivot = new THREE.Group();
    pivot.position.set(hingeX, y, hingeZ);
    pivot.rotation.y = baseRotY;

    const panel = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.08), mat);
    panel.position.x = width / 2;
    pivot.add(panel);

    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.05, 0.14),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.7, roughness: 0.3 })
    );
    handle.position.set(width - 0.14, -0.05, 0.04);
    panel.add(handle);

    this.group.add(pivot);

    const cos = Math.cos(baseRotY);
    const sin = Math.sin(baseRotY);
    const cx = hingeX + (width / 2) * cos;
    const cz = hingeZ - (width / 2) * sin;
    const hx = Math.abs(cos) * (width / 2) + 0.08;
    const hz = Math.abs(sin) * (width / 2) + 0.08;
    const col = this._addCollider(cx - hx, cx + hx, y - height / 2, y + height / 2, cz - hz, cz + hz, `door_${name}`);

    const door = { name, pivot, baseRotY, open: false, angle: 0, collider: col, requiresStopped };
    this.doors[name] = door;

    this.interactables.push({
      id: `door_${name}`,
      type: 'door',
      pos: new THREE.Vector3(cx, y, cz),
      radius: 1.9,
      data: door,
      labelFn: (state) => {
        if (requiresStopped && !door.open && !state.stopped) {
          return 'Rear Hatch (STOP tank first to open!)';
        }
        const pretty = name === 'rear_hatch' ? 'Storage Door (Rear Bump Space)' : name === 'wet_room' ? 'Wet Room Door' : 'Door';
        return door.open ? `E: Close ${pretty}` : `E: Open ${pretty}`;
      },
    });
  }

  _buildUpperStorey() {
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x303844, roughness: 0.65, metalness: 0.55 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x526070, roughness: 0.55, metalness: 0.65 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.88 });
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xb87333, roughness: 0.35, metalness: 0.82 });
    const dialMat = new THREE.MeshBasicMaterial({ map: this.gaugeDialTex });
    const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.wood, roughness: 0.82 });
    const soilMat = new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.95 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xc2e6ff,
      transparent: true,
      opacity: 0.22,
      roughness: 0.12,
      metalness: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    // r20: conservatory outer privacy tint glass lives on shellGroup (always visible on all quality
    // presets including 'low' in chase view). FrontSide (+Z) faces outward so inside stays clear.
    const outerGlassMat = this._mats.windowTint;
    const addOuterSkin = (geo, x, y, z, rx, ry, rz) => {
      const skin = new THREE.Mesh(geo, outerGlassMat);
      skin.position.set(x, y, z);
      skin.rotation.set(rx, ry, rz);
      skin.translateZ(0.02); // 2 cm outward along FrontSide normal to prevent z-fighting with inner glassMat
      this.shellGroup.add(skin);
      if (!this.podOuterGlass) this.podOuterGlass = [];
      this.podOuterGlass.push(skin);
      return skin;
    };
    const addShellBox = (w, h, d, x, y, z, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      this.shellGroup.add(m);
      return m;
    };

    // =========================================================================
    // 1. COMPACT ARMOURED GREENHOUSE POD (front-left 1/4 of roof: 2.0m × 1.8m × 1.2m)
    //    Low sloped armoured-glass roof, 2 planters, barred glass + blast shutters,
    //    hatch / crawl access from upper floor!
    // =========================================================================
    {
      const podCX = -0.82;
      const podCZ = -2.85;
      const podW = 1.80; // X: -1.72..+0.08
      const podL = 2.00; // Z: -3.85..-1.85
      const podBaseY = 5.14;
      const podTopY = 6.26; // ~1.12m..1.2m tall
      const barMat = new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 0.55, metalness: 0.78 });
      const shutterMat = new THREE.MeshStandardMaterial({ map: this.textures.shutterSteel, roughness: 0.6, metalness: 0.7 });
      const _podStart = this.group.children.length;

      // Armoured steel base coaming around roof pod (on shellGroup so always visible from outside)
      addShellBox(podW + 0.08, 0.24, 0.08, podCX, podBaseY + 0.12, podCZ - podL / 2, trimMat);
      addShellBox(podW + 0.08, 0.24, 0.08, podCX, podBaseY + 0.12, podCZ + podL / 2, trimMat);
      addShellBox(0.08, 0.24, podL, podCX - podW / 2, podBaseY + 0.12, podCZ, trimMat);
      addShellBox(0.08, 0.24, podL, podCX + podW / 2, podBaseY + 0.12, podCZ, trimMat);

      // Rear solid armoured wall of pod (z = -1.85, height 1.12m)
      addShellBox(podW, 1.12, 0.08, podCX, podBaseY + 0.56, podCZ + podL / 2, trimMat);

      // Sloped armoured glass roof (low-profile aerodynamic slope toward front!)
      const slopeLen = 2.06;
      const slopeAngle = 0.24; // slopes down toward -Z
      const podRoofGlass = new THREE.Mesh(new THREE.PlaneGeometry(podW, slopeLen), glassMat);
      podRoofGlass.position.set(podCX, podBaseY + 0.96, podCZ);
      podRoofGlass.rotation.x = Math.PI / 2 - slopeAngle;
      this.group.add(podRoofGlass);
      addOuterSkin(new THREE.PlaneGeometry(podW + 0.04, slopeLen + 0.04), podCX, podBaseY + 0.96, podCZ, -Math.PI / 2 - slopeAngle, 0, 0);

      // Exterior reinforced steel bars on sloped roof glass (on shellGroup)
      for (let i = -2; i <= 2; i++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, slopeLen), barMat);
        bar.position.set(podCX + i * 0.36, podBaseY + 1.00, podCZ);
        bar.rotation.x = -slopeAngle;
        this.shellGroup.add(bar);
      }
      for (const bz of [-0.62, 0.0, 0.62]) {
        const cross = new THREE.Mesh(new THREE.BoxGeometry(podW + 0.06, 0.032, 0.032), barMat);
        cross.position.set(podCX, podBaseY + 1.00 + bz * Math.sin(slopeAngle), podCZ + bz * Math.cos(slopeAngle));
        this.shellGroup.add(cross);
      }

      // Roof pod blast shutter (covers sloped roof glass when shuttersClosed)
      const podRoofShutter = new THREE.Mesh(new THREE.BoxGeometry(podW + 0.04, 0.04, slopeLen), shutterMat);
      podRoofShutter.position.set(podCX, podBaseY + 0.99, podCZ);
      podRoofShutter.rotation.x = -slopeAngle;
      podRoofShutter.visible = false;
      podRoofShutter.userData.noMerge = true;
      this.shellGroup.add(podRoofShutter);
      this.podShutters.push(podRoofShutter);

      // Front sloped glass + bars + shutter
      const podFrontGlass = new THREE.Mesh(new THREE.PlaneGeometry(podW, 0.72), glassMat);
      podFrontGlass.position.set(podCX, podBaseY + 0.46, podCZ - podL / 2);
      this.group.add(podFrontGlass);
      addOuterSkin(new THREE.PlaneGeometry(podW + 0.04, 0.76), podCX, podBaseY + 0.46, podCZ - podL / 2, 0, Math.PI, 0);
      for (let i = -2; i <= 2; i++) {
        const fb = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.74, 6), barMat);
        fb.position.set(podCX + i * 0.35, podBaseY + 0.46, podCZ - podL / 2 - 0.04);
        this.shellGroup.add(fb);
      }
      const podFrontShutter = new THREE.Mesh(new THREE.BoxGeometry(podW + 0.04, 0.74, 0.04), shutterMat);
      podFrontShutter.position.set(podCX, podBaseY + 0.46, podCZ - podL / 2 - 0.025);
      podFrontShutter.visible = false;
      podFrontShutter.userData.noMerge = true;
      this.shellGroup.add(podFrontShutter);
      this.podShutters.push(podFrontShutter);

      // Side glass panels (left & right of pod) + reinforced bars + shutters
      for (const sx of [-1, 1]) {
        const gx = podCX + sx * (podW / 2);
        const sideG = new THREE.Mesh(new THREE.PlaneGeometry(podL, 0.88), glassMat);
        sideG.position.set(gx, podBaseY + 0.56, podCZ);
        sideG.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2;
        this.group.add(sideG);
        addOuterSkin(new THREE.PlaneGeometry(podL + 0.04, 0.92), gx, podBaseY + 0.56, podCZ, 0, sx < 0 ? -Math.PI / 2 : Math.PI / 2, 0);
        for (let k = -2; k <= 2; k++) {
          const sb = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.90, 6), barMat);
          sb.position.set(gx + sx * 0.04, podBaseY + 0.56, podCZ + k * 0.42);
          this.shellGroup.add(sb);
        }
        const sideCross = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, podL), barMat);
        sideCross.position.set(gx + sx * 0.04, podBaseY + 0.56, podCZ);
        this.shellGroup.add(sideCross);

        const sShut = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.90, podL), shutterMat);
        sShut.position.set(gx + sx * 0.025, podBaseY + 0.56, podCZ);
        sShut.visible = false;
        sShut.userData.noMerge = true;
        this.shellGroup.add(sShut);
        this.podShutters.push(sShut);
      }

      // Corner structural steel ribs of the compact greenhouse pod
      for (const cx of [podCX - podW / 2, podCX + podW / 2]) {
        addShellBox(0.07, 0.80, 0.07, cx, podBaseY + 0.40, podCZ - podL / 2, trimMat);
        addShellBox(0.07, 1.16, 0.07, cx, podBaseY + 0.58, podCZ + podL / 2, trimMat);
      }

      // Pod inner glass stays unmerged inside group (outer shell & tint live on shellGroup)
      this.podExterior = this.group.children.slice(_podStart);

      // Overhead grow lamp inside compact pod (backed up by solar array + reactor)
      this.growLampBarMat = new THREE.MeshBasicMaterial({ color: 0xf3e8ff });
      const lampBar = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.06, 0.16), this.growLampBarMat);
      lampBar.position.set(podCX, podTopY - 0.24, podCZ + 0.25);
      this.group.add(lampBar);

      this.growLampLight = new THREE.PointLight(0xe9d5ff, 1.15, 5.2, 1.65);
      this.growLampLight.position.set(podCX, podTopY - 0.35, podCZ);
      this.group.add(this.growLampLight);

      // Hatch / Crawl Access frame & short yellow access ladder from upper floor into greenhouse pod
      const hatchYellow = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.5, metalness: 0.4 });
      this._addBox(1.76, 0.08, 0.08, podCX, 5.02, -3.82, hatchYellow, false);
      this._addBox(1.76, 0.08, 0.08, podCX, 5.02, -1.88, hatchYellow, false);
      // Short step-ladder up to the 2 raised pod planters (left wall under hatch)
      for (const lz of [-2.45, -2.10]) {
        const stile = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.85, 8), metalMat);
        stile.position.set(-1.58, UPPER_FLOOR_Y + 0.92, lz);
        this.group.add(stile);
      }
      for (let r = 0; r < 5; r++) {
        const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.36, 8), hatchYellow);
        rung.rotation.x = Math.PI / 2;
        rung.position.set(-1.56, UPPER_FLOOR_Y + 0.32 + r * 0.34, -2.28);
        this.group.add(rung);
      }

      // 2 Compact Planters mounted on raised shelf right in the greenhouse pod hatchway
      // (visible from both outside through the sloped glass AND inside from the upper deck!)
      const planterCoords = [
        [-1.18, -3.32, 0],
        [-0.44, -3.32, 1],
      ];
      for (const [px, pz, idx] of planterCoords) {
        // Raised steel support cradle lifting planter right into the greenhouse pod hatch
        this._addBox(0.68, 0.08, 0.88, px, UPPER_FLOOR_Y + 1.00, pz, trimMat, false);
        this._addBox(0.64, 0.34, 0.84, px, UPPER_FLOOR_Y + 1.22, pz, woodMat, false);
        const soil = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.06, 0.78), soilMat);
        soil.position.set(px, UPPER_FLOOR_Y + 1.40, pz);
        this.group.add(soil);

        const cropGroup = new THREE.Group();
        cropGroup.position.set(px, UPPER_FLOOR_Y + 1.42, pz);
        this.group.add(cropGroup);

        const stems = [];
        const leafColor = idx === 0 ? 0x4ade80 : 0x22c55e;
        const leafMat = new THREE.MeshStandardMaterial({ color: leafColor, roughness: 0.68 });
        const fruitMat = new THREE.MeshStandardMaterial({ color: idx === 0 ? 0xfacc15 : 0xef4444, roughness: 0.45 });

        for (let s = 0; s < 5; s++) {
          const plant = new THREE.Group();
          plant.position.set(((s % 2) - 0.5) * 0.24, 0, (Math.floor(s / 2) - 1) * 0.24);
          const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 0.38, 6), leafMat);
          stem.position.y = 0.19;
          plant.add(stem);
          for (let l = 0; l < 3; l++) {
            const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(0.088, 0), leafMat);
            const ang = (l / 3) * Math.PI * 2 + s;
            leaf.scale.set(1.2, 0.55, 0.85);
            leaf.position.set(Math.cos(ang) * 0.065, 0.26 + l * 0.045, Math.sin(ang) * 0.065);
            plant.add(leaf);
          }
          const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), fruitMat);
          fruit.position.set(0.055, 0.30, 0.04);
          plant.add(fruit);
          cropGroup.add(plant);
          stems.push({ plant, fruit });
        }

        this.planters.push({ index: idx, name: CROP_NAMES[idx], stems });

        this.interactables.push({
          id: `planter_${idx}`,
          type: 'planter',
          pos: new THREE.Vector3(px, UPPER_FLOOR_Y + 1.45, pz + 0.55),
          radius: 2.3,
          data: { index: idx },
          labelFn: (state) => {
            const c = state.crops[idx];
            if (!c) return null;
            if (!c.planted) {
              return state.inventory.seeds > 0 ? `E: Plant ${CROP_NAMES[idx]} (-1 Seed)` : `Empty Planter (Need Seeds)`;
            }
            if (c.growth >= 100) return `E: Harvest ${CROP_NAMES[idx]} (+2 Fresh Crops)`;
            if (c.water < 75) return `E: Water ${CROP_NAMES[idx]} (${Math.round(c.growth)}% grown, -2L Water)`;
            return `${CROP_NAMES[idx]} Growing (${Math.round(c.growth)}% — Watered)`;
          },
        });
      }

      // Watering Can sitting under the greenhouse hatch
      const can = new THREE.Group();
      can.position.set(-0.22, UPPER_FLOOR_Y, -3.55);
      can.rotation.y = 0.55;
      const canMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.42, metalness: 0.45 });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.24, 14), canMat);
      body.position.y = 0.12;
      can.add(body);
      const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 0.28, 8), canMat);
      spout.position.set(0.17, 0.18, 0);
      spout.rotation.z = -0.82;
      can.add(spout);
      const rose = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.05, 10), copperMat);
      rose.position.set(0.28, 0.28, 0);
      rose.rotation.z = -0.82;
      can.add(rose);
      this.group.add(can);
    }

    // =========================================================================
    // 1b. RADIO STATION + MAP TABLE (front-right upper deck, x = 0.45..1.65, z = -4.15..-1.95)
    // =========================================================================
    {
      // Radio Station Desk (z = -3.88)
      this._addBox(1.18, 0.78, 0.62, 1.02, UPPER_FLOOR_Y + 0.39, -3.92, trimMat, true);
      // Transceiver console + glowing frequency display + oscilloscope + mic
      this._addBox(0.68, 0.34, 0.36, 1.02, UPPER_FLOOR_Y + 0.95, -4.02, metalMat, false);
      const freqDisp = new THREE.Mesh(
        new THREE.PlaneGeometry(0.36, 0.12),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      freqDisp.position.set(0.92, UPPER_FLOOR_Y + 0.98, -3.83);
      this.group.add(freqDisp);
      const oscDisp = new THREE.Mesh(
        new THREE.PlaneGeometry(0.16, 0.16),
        new THREE.MeshBasicMaterial({ color: 0x4ade80 })
      );
      oscDisp.position.set(1.22, UPPER_FLOOR_Y + 0.98, -3.83);
      this.group.add(oscDisp);
      // Microphone & headphones
      const micStand = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.025, 0.24, 8), chromeMat);
      micStand.position.set(0.60, UPPER_FLOOR_Y + 0.90, -3.82);
      this.group.add(micStand);
      const micHead = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), trimMat);
      micHead.position.set(0.60, UPPER_FLOOR_Y + 1.03, -3.82);
      this.group.add(micHead);

      this.interactables.push({
        id: 'radio_station',
        type: 'radio_tune',
        pos: new THREE.Vector3(1.02, UPPER_FLOOR_Y + 0.95, -3.72),
        radius: 2.0,
        labelFn: () => 'E: Tune Radio Station (Scan for Traders / Signals)',
      });

      // UPPER-DECK WINDOW LOUNGE (owner request): two cushioned facing benches + small map table under a big window
      const cushionMat = new THREE.MeshStandardMaterial({ map: this.textures.fabric, color: 0x5b6f8a, roughness: 0.92 });
      const benchFrameMat = woodMat;
      for (const [bz, backZ] of [[-3.33, -3.56], [-2.17, -1.94]]) {
        this._addBox(0.80, 0.40, 0.44, 1.26, UPPER_FLOOR_Y + 0.20, bz, benchFrameMat, true);       // bench base
        this._addBox(0.78, 0.10, 0.42, 1.26, UPPER_FLOOR_Y + 0.45, bz, cushionMat, false);        // seat cushion
        this._addBox(0.80, 0.44, 0.08, 1.26, UPPER_FLOOR_Y + 0.62, backZ, benchFrameMat, false);  // low backrest frame (keeps the window view clear)
        this._addBox(0.76, 0.34, 0.07, 1.26, UPPER_FLOOR_Y + 0.66, backZ + Math.sign(bz - backZ) * 0.07, cushionMat, false); // back cushion
      }
      // Throw cushion on the front bench
      const loungePillow = new THREE.Mesh(new RoundedBoxGeometry(0.30, 0.26, 0.12, 3, 0.04), this._mats.plaidThrow);
      loungePillow.position.set(1.50, UPPER_FLOOR_Y + 0.66, -3.42);
      loungePillow.rotation.x = -0.25;
      this.group.add(loungePillow);
      // Small table with the live route map on top (between the benches, under the window)
      this._addBox(0.60, 0.05, 0.64, 1.30, UPPER_FLOOR_Y + 0.72, -2.75, woodMat, false);
      this._addBox(0.08, 0.70, 0.08, 1.30, UPPER_FLOOR_Y + 0.35, -2.75, trimMat, true);
      const mapScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.50, 0.54),
        new THREE.MeshBasicMaterial({ map: this.mapTex })
      );
      mapScreen.rotation.x = -Math.PI / 2;
      mapScreen.position.set(1.30, UPPER_FLOOR_Y + 0.748, -2.75);
      this.group.add(mapScreen);
      const compass = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 12), copperMat);
      compass.position.set(1.08, UPPER_FLOOR_Y + 0.755, -2.52);
      this.group.add(compass);
      // Warm mug on the table
      const loungeMug = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.09, 10), new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.5 }));
      loungeMug.position.set(1.48, UPPER_FLOOR_Y + 0.79, -2.98);
      this.group.add(loungeMug);
      // Two window seats facing each other across the table (owner r9: sit on either side)
      this.interactables.push({
        id: 'lounge_seat',
        type: 'lounge',
        pos: new THREE.Vector3(1.10 * BODY_SCALE_X, UPPER_FLOOR_Y + 0.9, -3.12),
        radius: 0.95,
        data: { pose: 'lounge' },
        labelFn: () => 'E: Sit at the Window Seat (front bench)',
      });
      this.interactables.push({
        id: 'lounge_seat_b',
        type: 'lounge',
        pos: new THREE.Vector3(1.10 * BODY_SCALE_X, UPPER_FLOOR_Y + 0.9, -2.38),
        radius: 0.95,
        data: { pose: 'lounge2' },
        labelFn: () => 'E: Sit at the Window Seat (rear bench)',
      });
    }

    // =========================================================================
    // 1c. KITCHEN CORNER (upper deck mid-left, x = -1.65..-0.95, z = -1.75..-0.20)
    //     Hob / Stove + Cooking Pot + Sink + Tap + Fire Extinguisher
    // =========================================================================
    {
      this._addBox(0.68, 0.82, 1.56, -1.32, UPPER_FLOOR_Y + 0.41, -0.96, trimMat, true);
      // Countertop
      this._addBox(0.72, 0.05, 1.60, -1.30, UPPER_FLOOR_Y + 0.84, -0.96, chromeMat, false);
      // 2-burner hob/stove (front half z = -1.35)
      this._addBox(0.54, 0.04, 0.62, -1.30, UPPER_FLOOR_Y + 0.88, -1.34, new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.5 }), false);
      for (const bz of [-1.48, -1.20]) {
        const burner = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.015, 6, 14), new THREE.MeshBasicMaterial({ color: 0xff5a1f }));
        burner.rotation.x = Math.PI / 2;
        burner.position.set(-1.28, UPPER_FLOOR_Y + 0.91, bz);
        this.group.add(burner);
      }
      // Stainless stew pot on front burner
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.10, 0.16, 12), chromeMat);
      pot.position.set(-1.28, UPPER_FLOOR_Y + 0.99, -1.48);
      this.group.add(pot);
      // Stainless sink basin + tap (rear half z = -0.55)
      const sinkBasin = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.52), new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.8 }));
      sinkBasin.position.set(-1.28, UPPER_FLOOR_Y + 0.86, -0.55);
      this.group.add(sinkBasin);
      const tapStem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.22, 8), chromeMat);
      tapStem.position.set(-1.54, UPPER_FLOOR_Y + 0.98, -0.55);
      this.group.add(tapStem);
      const tapSpout = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.022, 0.022), chromeMat);
      tapSpout.position.set(-1.46, UPPER_FLOOR_Y + 1.08, -0.55);
      this.group.add(tapSpout);
      // Overhead spice & utensil shelf
      this._addBox(0.28, 0.04, 1.35, -1.52, UPPER_FLOOR_Y + 1.48, -0.96, woodMat, false);

      this.interactables.push({
        id: 'kitchen_cook',
        type: 'cook',
        pos: new THREE.Vector3(-1.12, UPPER_FLOOR_Y + 0.95, -1.05),
        radius: 2.0,
        labelFn: (state) => {
          const hasFood = state.inventory.food > 0 || state.inventory.crops > 0;
          return hasFood
            ? `E: Cook Hot Meal (Tins:${state.inventory.food} Crops:${state.inventory.crops || 0} → +62 Hunger, +18 Morale)`
            : 'Kitchen Hob (Need Food Tin or Harvested Crop)';
        },
      });
    }

    // =========================================================================
    // 1d. REACTOR SHIELDING PANEL WITH DOSIMETER (upper left wall, z = 0.25)
    // =========================================================================
    {
      const hazardYellow = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.55, metalness: 0.35 });
      this._addBox(0.16, 1.32, 0.92, -1.60, UPPER_FLOOR_Y + 0.85, 0.35, trimMat, true);
      this._addBox(0.04, 0.16, 0.88, -1.51, UPPER_FLOOR_Y + 1.40, 0.35, hazardYellow, false);
      this._addBox(0.04, 0.16, 0.88, -1.51, UPPER_FLOOR_Y + 0.30, 0.35, hazardYellow, false);
      // Dosimeter dial + glowing green status lamp
      const dosiFace = new THREE.Mesh(new THREE.CircleGeometry(0.12, 16), dialMat);
      dosiFace.rotation.y = Math.PI / 2;
      dosiFace.position.set(-1.50, UPPER_FLOOR_Y + 1.02, 0.35);
      this.group.add(dosiFace);
      const dosiLed = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), new THREE.MeshBasicMaterial({ color: 0x4ade80 }));
      dosiLed.position.set(-1.50, UPPER_FLOOR_Y + 0.72, 0.35);
      this.group.add(dosiLed);
    }

    // =========================================================================
    // 1e. WORKBENCH WITH TOOLS (upper rear-left, x = -1.65..-0.95, z = 2.15..3.25)
    // =========================================================================
    {
      this._addBox(0.68, 0.84, 1.12, -1.32, UPPER_FLOOR_Y + 0.42, 2.68, woodMat, true);
      // Heavy steel vise on corner
      this._addBox(0.16, 0.16, 0.22, -1.08, UPPER_FLOOR_Y + 0.92, 2.32, metalMat, false);
      // Tool pegboard on wall with wrench, hammer & screwdriver
      this._addBox(0.04, 0.68, 1.04, -1.64, UPPER_FLOOR_Y + 1.32, 2.68, trimMat, false);
      const hammerHandle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.28, 0.03), woodMat);
      hammerHandle.position.set(-1.60, UPPER_FLOOR_Y + 1.32, 2.45);
      this.group.add(hammerHandle);
      const hammerHead = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.14), chromeMat);
      hammerHead.position.set(-1.60, UPPER_FLOOR_Y + 1.46, 2.45);
      this.group.add(hammerHead);
      const wrench = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.30, 0.04), chromeMat);
      wrench.position.set(-1.60, UPPER_FLOOR_Y + 1.32, 2.75);
      wrench.rotation.x = 0.22;
      this.group.add(wrench);
      // Spare scrap box on bench
      this._addBox(0.28, 0.14, 0.34, -1.30, UPPER_FLOOR_Y + 0.91, 2.95, metalMat, false);

      this.interactables.push({
        id: 'workbench',
        type: 'workbench',
        pos: new THREE.Vector3(-1.12, UPPER_FLOOR_Y + 0.95, 2.68),
        radius: 2.0,
        labelFn: (state) => {
          const scrap = state.inventory.scrap || 0;
          if (scrap >= 2) {
            return `E: Workbench — Reload +12 Ammo (-2 Scrap)`;
          }
          return 'Workbench (Need 2 Scrap Metal for +12 Ammo)';
        },
      });
    }

    // =========================================================================
    // 2. GUN CONTROL (z = -1.65..0.35) — CHAIR + DUAL SCREENS + AMMO BOXES
    // =========================================================================
    this._addBox(0.86, 0.78, 1.05, 1.16, UPPER_FLOOR_Y + 0.39, -0.78, trimMat, true);

    // Dual tactical CRT screens (radar optics + turret status telemetry)
    const screen1 = new THREE.Mesh(
      new THREE.PlaneGeometry(0.50, 0.44),
      new THREE.MeshBasicMaterial({ map: this.gunScreenTex })
    );
    screen1.position.set(0.72, UPPER_FLOOR_Y + 1.02, -0.98);
    screen1.rotation.y = -Math.PI / 2;
    this.group.add(screen1);

    const screen2 = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, 0.36),
      new THREE.MeshBasicMaterial({ map: this.gunStatusTex })
    );
    screen2.position.set(0.72, UPPER_FLOOR_Y + 1.00, -0.46);
    screen2.rotation.y = -Math.PI / 2;
    this.group.add(screen2);

    // Twin turret joystick handles on console
    for (const jz of [-0.90, -0.66]) {
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.22, 8), trimMat);
      stick.position.set(0.82, UPPER_FLOOR_Y + 0.88, jz);
      stick.rotation.z = 0.2;
      this.group.add(stick);
    }

    // Proper Gunner's Swivel Chair facing the screens (+X)
    this._buildChair(0.18, UPPER_FLOOR_Y, -0.78, -Math.PI / 2, 0x475569, true);

    // Remove old stacked ammo boxes that overlapped kitchen corner (moved next to gun console)
    const ammoBoxMat = new THREE.MeshStandardMaterial({ color: 0x3f4f2f, roughness: 0.72, metalness: 0.35 });
    const ammoBandMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.6 });
    const ammoPositions = [
      [1.15, UPPER_FLOOR_Y + 0.14, -1.55],
      [1.15, UPPER_FLOOR_Y + 0.42, -1.55],
    ];
    for (const [ax, ay, az] of ammoPositions) {
      this._addBox(0.36, 0.28, 0.48, ax, ay, az, ammoBoxMat, false);
      this._addBox(0.37, 0.05, 0.49, ax, ay + 0.04, az, ammoBandMat, false);
    }

    this.interactables.push({
      id: 'gun_control',
      type: 'turret',
      pos: new THREE.Vector3(0.55, UPPER_FLOOR_Y + 0.85, -0.78),
      radius: 2.1,
      labelFn: (state) => `E: Operate Roof Turret (Ammo: ${state.inventory.ammo})`,
    });

    // Safety railing around upper ladder shaft
    this._addBox(0.05, 0.78, 1.1, -0.68, UPPER_FLOOR_Y + 0.39, 1.4, metalMat, false);
    this._addBox(1.0, 0.78, 0.05, -1.18, UPPER_FLOOR_Y + 0.39, 1.96, metalMat, true);

    // =========================================================================
    // 3. PROVISIONS ROOM (right side, z = 0.35..2.75) — LABELLED TINS & BOXES
    // =========================================================================
    // Open steel shelving rack (4 corner posts + 3 shelves so items are clearly visible!)
    for (const px of [1.02, 1.62]) {
      for (const pz of [0.46, 2.64]) {
        this._addBox(0.06, 1.78, 0.06, px, UPPER_FLOOR_Y + 0.89, pz, metalMat, false);
      }
    }
    this._addCollider(0.98, 1.66, UPPER_FLOOR_Y, UPPER_FLOOR_Y + 1.8, 0.44, 2.66);
    for (const sy of [UPPER_FLOOR_Y + 0.42, UPPER_FLOOR_Y + 0.96, UPPER_FLOOR_Y + 1.48]) {
      this._addBox(0.64, 0.05, 2.22, 1.32, sy, 1.55, trimMat, false);
    }

    // Labelled cylindrical food tins on top shelf
    {
      const tinMat = new THREE.MeshStandardMaterial({ map: this.textures.tinFood, roughness: 0.42, metalness: 0.55 });
      const list = [];
      for (let i = 0; i < 8; i++) {
        const tin = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.18, 14), tinMat);
        tin.position.set(1.24, UPPER_FLOOR_Y + 1.60, 0.65 + i * 0.24);
        this.group.add(tin);
        list.push(tin);
      }
      this.provisionStacks.food = list;
    }

    const makeBoxStack = (key, count, color, y, zStart, zStep, size, stripeColor = null) => {
      const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.65 });
      const stripeMat = stripeColor ? new THREE.MeshStandardMaterial({ color: stripeColor, roughness: 0.5 }) : null;
      const list = [];
      for (let i = 0; i < count; i++) {
        const g = new THREE.Group();
        g.position.set(1.24, y + size[1] / 2, zStart + i * zStep);
        g.add(new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), mat));
        if (stripeMat) {
          const st = new THREE.Mesh(new THREE.BoxGeometry(size[0] + 0.01, size[1] * 0.22, size[2] + 0.01), stripeMat);
          g.add(st);
        }
        this.group.add(g);
        list.push(g);
      }
      this.provisionStacks[key] = list;
    };

    makeBoxStack('dogFood', 5, 0xb45309, UPPER_FLOOR_Y + 0.99, 0.62, 0.30, [0.24, 0.22, 0.22], 0xfef3c7);
    makeBoxStack('ammo', 6, 0x3f4f2f, UPPER_FLOOR_Y + 0.45, 0.62, 0.24, [0.26, 0.18, 0.18], 0xeab308);
    makeBoxStack('meds', 4, 0xf8fafc, UPPER_FLOOR_Y + 0.99, 1.98, 0.20, [0.22, 0.18, 0.16], 0xdc2626);
    makeBoxStack('parts', 6, 0x64748b, UPPER_FLOOR_Y + 0.45, 1.88, 0.16, [0.24, 0.16, 0.14], 0xf59e0b);

    this.interactables.push({
      id: 'provisions_food',
      type: 'eat',
      pos: new THREE.Vector3(1.15, UPPER_FLOOR_Y + 1.0, 1.1),
      radius: 2.0,
      labelFn: (state) =>
        state.inventory.food > 0
          ? `E: Eat Food Tin (${state.inventory.food} left, +38 Hunger)`
          : 'Provisions Shelf (Out of Food!)',
    });
    this.interactables.push({
      id: 'provisions_meds',
      type: 'medkit',
      pos: new THREE.Vector3(1.15, UPPER_FLOOR_Y + 1.0, 2.2),
      radius: 1.8,
      labelFn: (state) =>
        state.inventory.meds > 0
          ? `E: Use Medkit (${state.inventory.meds} left, +45 Health)`
          : 'First Aid Shelf (No Medkits)',
    });

    // =========================================================================
    // 3b. MEDICAL CABINET / FIRST-AID STATION (right wall, z = 2.98)
    //     + GENERATOR / BATTERY BANK CABINET (rear-right, z = 3.85)
    // =========================================================================
    {
      const whiteMed = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.2 });
      const redCross = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });
      // Wall-mounted first-aid cabinet
      this._addBox(0.28, 0.72, 0.56, 1.54, UPPER_FLOOR_Y + 1.22, 2.98, whiteMed, false);
      // Red cross emblem facing -X
      this._addBox(0.02, 0.28, 0.09, 1.39, UPPER_FLOOR_Y + 1.26, 2.98, redCross, false);
      this._addBox(0.02, 0.09, 0.28, 1.39, UPPER_FLOOR_Y + 1.26, 2.98, redCross, false);
      // Counter below with medicine bottles & bandage box
      this._addBox(0.42, 0.68, 0.58, 1.44, UPPER_FLOOR_Y + 0.34, 2.98, trimMat, true);
      const medBottle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.14, 10), new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.3 }));
      medBottle.position.set(1.36, UPPER_FLOOR_Y + 0.75, 2.86);
      this.group.add(medBottle);

      this.interactables.push({
        id: 'medical_station',
        type: 'medkit',
        pos: new THREE.Vector3(1.24, UPPER_FLOOR_Y + 1.05, 2.98),
        radius: 2.0,
        labelFn: (state) =>
          state.inventory.meds > 0
            ? `E: Medical Station — Heal with Medkit (${state.inventory.meds} left, +48 Health)`
            : 'Medical Cabinet (No Medkits — Scavenge Medicine)',
      });

      // Generator / Battery Bank Cabinet (rear-right corner z = 3.85)
      this._addBox(0.68, 1.38, 0.76, 1.26, UPPER_FLOOR_Y + 0.69, 3.85, trimMat, true);
      this._addBox(0.04, 0.12, 0.68, 0.91, UPPER_FLOOR_Y + 1.22, 3.85, new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.5 }), false);
      for (let b = 0; b < 4; b++) {
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.10), new THREE.MeshBasicMaterial({ color: 0x4ade80 }));
        led.position.set(0.91, UPPER_FLOOR_Y + 0.96 - b * 0.14, 3.68);
        this.group.add(led);
      }
    }

    // =========================================================================
    // 4. AIR-TO-WATER UNIT + WATER FILTER / PURIFIER (rear upper, z = 2.95..4.25)
    // =========================================================================
    this._addBox(1.48, 1.70, 0.78, -0.62, UPPER_FLOOR_Y + 0.85, 3.84, trimMat, true);

    // Water Filter / Purifier canister mounted right beside Air-to-Water unit
    {
      const filterMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, metalness: 0.45 });
      const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.56, 12), filterMat);
      canister.position.set(-1.46, UPPER_FLOOR_Y + 1.05, 3.68);
      this.group.add(canister);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 12), chromeMat);
      cap.position.set(-1.46, UPPER_FLOOR_Y + 1.35, 3.68);
      this.group.add(cap);
      const pipeToTank = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.52, 8), chromeMat);
      pipeToTank.rotation.z = Math.PI / 2;
      pipeToTank.position.set(-1.22, UPPER_FLOOR_Y + 1.35, 3.56);
      this.group.add(pipeToTank);
    }

    // Copper & steel condenser pipes + red handwheel valves
    for (const px of [-1.25, -0.18, 0.04]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.55, 10), px < 0 ? copperMat : chromeMat);
      p.position.set(px, UPPER_FLOOR_Y + 0.92, 3.42);
      this.group.add(p);
    }
    const headerPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 1.38, 10), copperMat);
    headerPipe.rotation.z = Math.PI / 2;
    headerPipe.position.set(-0.62, UPPER_FLOOR_Y + 1.58, 3.42);
    this.group.add(headerPipe);

    const valveWheel = new THREE.Mesh(
      new THREE.TorusGeometry(0.075, 0.016, 8, 14),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45, metalness: 0.35 })
    );
    valveWheel.position.set(-0.18, UPPER_FLOOR_Y + 0.96, 3.36);
    this.group.add(valveWheel);

    // Analogue pressure gauge on pipes
    const pGaugeBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 16), chromeMat);
    pGaugeBezel.rotation.x = Math.PI / 2;
    pGaugeBezel.position.set(-0.18, UPPER_FLOOR_Y + 1.38, 3.40);
    this.group.add(pGaugeBezel);
    const pGaugeFace = new THREE.Mesh(new THREE.CircleGeometry(0.095, 16), dialMat);
    pGaugeFace.position.set(-0.18, UPPER_FLOOR_Y + 1.38, 3.37);
    pGaugeFace.rotation.y = Math.PI;
    this.group.add(pGaugeFace);

    // Glass condenser tank cylinder
    const tankShell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.34, 1.18, 16),
      new THREE.MeshPhysicalMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.28, roughness: 0.1 })
    );
    tankShell.position.set(-0.82, UPPER_FLOOR_Y + 0.92, 3.38);
    this.group.add(tankShell);

    // Animated glowing water level inside
    this.waterCylinder = new THREE.Mesh(
      new THREE.CylinderGeometry(0.29, 0.29, 1.08, 16),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.72,
        transparent: true,
        opacity: 0.88,
      })
    );
    this.waterCylinder.position.set(-0.82, UPPER_FLOOR_Y + 0.92, 3.38);
    this.group.add(this.waterCylinder);

    // Digital water gauge screen (facing -Z toward player!)
    this.waterGaugeCanvas = document.createElement('canvas');
    this.waterGaugeCanvas.width = 128;
    this.waterGaugeCanvas.height = 128;
    this.waterGaugeCtx = this.waterGaugeCanvas.getContext('2d');
    this.waterGaugeTex = new THREE.CanvasTexture(this.waterGaugeCanvas);
    const gaugeScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, 0.42),
      new THREE.MeshBasicMaterial({ map: this.waterGaugeTex })
    );
    gaugeScreen.position.set(0.38, UPPER_FLOOR_Y + 1.15, 3.44);
    gaugeScreen.rotation.y = Math.PI;
    this.group.add(gaugeScreen);

    // Blue water jug sitting on the floor beside the unit
    const jug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.15, 0.34, 12),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35 })
    );
    jug.position.set(0.32, UPPER_FLOOR_Y + 0.17, 3.36);
    this.group.add(jug);

    this.interactables.push({
      id: 'water_unit',
      type: 'water',
      pos: new THREE.Vector3(-0.62, UPPER_FLOOR_Y + 0.95, 3.35),
      radius: 2.2,
      labelFn: (state) => `E: Drink Water (${Math.round(state.inventory.water)}L stored, -2L, +45 Thirst)`,
    });
  }

  _buildRearBumpSpace() {
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65, metalness: 0.55 });
    const crateMat = new THREE.MeshStandardMaterial({ map: this.textures.wood, roughness: 0.85 });
    const jerryMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.48, metalness: 0.35 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });

    // Heavy provision shelf + strapped wooden crates on right side (z = 4.45..5.65)
    this._addBox(0.50, 1.36, 1.05, 0.90, LOWER_FLOOR_Y + 0.68, 5.02, metalMat, true);
    this._addBox(0.42, 0.36, 0.46, 0.84, LOWER_FLOOR_Y + 1.06, 4.82, crateMat, false);
    this._addBox(0.42, 0.36, 0.46, 0.84, LOWER_FLOOR_Y + 0.56, 5.18, crateMat, false);

    // Extra floor crate on left rear corner
    this._addBox(0.46, 0.38, 0.48, -0.88, LOWER_FLOOR_Y + 0.19, 5.25, crateMat, false);

    // Red Jerrycan sitting cleanly on the floor beside the crate!
    const jerry = new THREE.Group();
    jerry.position.set(-0.88, LOWER_FLOOR_Y, 4.72);
    jerry.rotation.y = 0.25;
    const jBody = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.44, 0.32), jerryMat);
    jBody.position.y = 0.22;
    jerry.add(jBody);
    const jHandle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.22), jerryMat);
    jHandle.position.set(0, 0.47, -0.02);
    jerry.add(jHandle);
    const jSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.10, 8), trimMat);
    jSpout.position.set(0, 0.47, 0.11);
    jSpout.rotation.x = 0.35;
    jerry.add(jSpout);
    this.group.add(jerry);

    // ---- Owner request: more provisions (food + medicine) in the weatherproof rear store ----
    const tinMat = new THREE.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.35, metalness: 0.7 });
    const labelMats = [0xb91c1c, 0x15803d, 0xca8a04, 0x1d4ed8].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }));
    const medBoxMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
    const redCrossMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 });
    const sackMat = new THREE.MeshStandardMaterial({ color: 0xc8a97e, roughness: 0.95 });
    const tinGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.11, 10);
    const labelGeo = new THREE.CylinderGeometry(0.047, 0.047, 0.06, 10);
    const addTin = (x, y, z, k) => {
      const t = new THREE.Mesh(tinGeo, tinMat); t.position.set(x, y + 0.055, z); this.group.add(t);
      const l = new THREE.Mesh(labelGeo, labelMats[k % labelMats.length]); l.position.set(x, y + 0.055, z); this.group.add(l);
    };
    let k = 0;
    // Tins on the shelf top and bottom tier (right side)
    for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) addTin(0.80 + j * 0.13, LOWER_FLOOR_Y + 1.36, 4.58 + i * 0.16, k++);
    for (let i = 0; i < 3; i++) addTin(0.98, LOWER_FLOOR_Y + 0.24, 4.62 + i * 0.12, k++);
    // Tins + a rice sack on top of the left floor crate
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) addTin(-0.98 + j * 0.12, LOWER_FLOOR_Y + 0.38, 5.08 + i * 0.11, k++);
    const sack = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), sackMat);
    sack.scale.set(1.0, 0.75, 1.25);
    sack.position.set(-0.86, LOWER_FLOOR_Y + 0.98, 5.40);
    this.group.add(sack);
    // Second crate stacked on the left crate (rear half)
    this._addBox(0.40, 0.30, 0.30, -0.88, LOWER_FLOOR_Y + 0.53, 5.36, crateMat, false);
    // Wall-mounted first-aid cabinet (left wall, above the jerrycan) with medkits on a small shelf
    this._addBox(0.16, 0.62, 0.70, -1.02, LOWER_FLOOR_Y + 1.60, 4.86, medBoxMat, false);
    this._addBox(0.02, 0.16, 0.05, -0.935, LOWER_FLOOR_Y + 1.66, 4.86, redCrossMat, false);
    this._addBox(0.02, 0.05, 0.16, -0.935, LOWER_FLOOR_Y + 1.66, 4.86, redCrossMat, false);
    this._addBox(0.24, 0.03, 0.70, -0.98, LOWER_FLOOR_Y + 1.045, 4.86, metalMat, false);
    for (let i = 0; i < 3; i++) {
      this._addBox(0.18, 0.12, 0.16, -0.98, LOWER_FLOOR_Y + 1.12, 4.64 + i * 0.22, medBoxMat, false);
      this._addBox(0.185, 0.03, 0.165, -0.98, LOWER_FLOOR_Y + 1.12, 4.64 + i * 0.22, redCrossMat, false);
    }
    // Working provisions points in the rear store
    this.interactables.push({
      id: 'bump_food',
      type: 'eat',
      pos: new THREE.Vector3(0.62 * BODY_SCALE_X, LOWER_FLOOR_Y + 0.95, 4.95),
      radius: 1.1,
      labelFn: (state) =>
        state.inventory.food > 0
          ? `E: Eat from Rear Pantry (${state.inventory.food} tins, +38 Hunger)`
          : 'Rear Pantry (restocking...)',
    });
    this.interactables.push({
      id: 'bump_meds',
      type: 'medkit',
      pos: new THREE.Vector3(-0.70 * BODY_SCALE_X, LOWER_FLOOR_Y + 1.20, 4.80),
      radius: 0.9,
      labelFn: (state) =>
        state.inventory.meds > 0
          ? `E: Use Medkit from First-Aid Cabinet (${state.inventory.meds} left)`
          : 'First-Aid Cabinet (restocking...)',
    });

    // Outer exit trigger at back of bump space
    this.interactables.push({
      id: 'exit_outside',
      type: 'exit_outside',
      pos: new THREE.Vector3(-0.35, LOWER_FLOOR_Y + 0.95, 5.55),
      radius: 1.9,
      labelFn: (state) =>
        state.stopped ? 'E: Step Outside (Scavenge / Explore)' : 'Outer Door (STOP tank to go outside)',
    });
  }

  _buildCozyDetailsAndDecals() {
    const woodMat = this._mats.wood;
    const darkWoodMat = this._mats.darkWood;
    const ledMat = this._mats.warmLed;
    const curtainMat = this._mats.curtain;
    const aoMat = this._mats.aoBlob;

    // 1. Warm wood ceiling timber battens across lower deck (y=2.99) & upper deck (y=4.96)
    for (const bz of [-3.6, -2.6, -1.5, -0.5, 0.5, 1.6, 2.6, 3.6]) {
      const battenL = new THREE.Mesh(new THREE.BoxGeometry(3.36, 0.055, 0.09), darkWoodMat);
      battenL.position.set(0, 2.98, bz);
      this.interiorPropsGroup.add(battenL);
    }
    for (const bz of [-1.2, -0.2, 0.8, 1.8, 2.8, 3.8]) {
      const battenU = new THREE.Mesh(new THREE.BoxGeometry(3.36, 0.055, 0.09), darkWoodMat);
      battenU.position.set(0, 4.96, bz);
      this.interiorPropsGroup.add(battenU);
    }

    // 2. Warm wooden skirting baseboards & upper dado trim along corridors and upper deck
    for (const sx of [-1.66, 1.66]) {
      const skirtLower = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.11, 8.4), darkWoodMat);
      skirtLower.position.set(sx, LOWER_FLOOR_Y + 0.06, -0.1);
      this.interiorPropsGroup.add(skirtLower);

      const upperRail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 8.4), woodMat);
      upperRail.position.set(sx, UPPER_FLOOR_Y + 0.92, -0.1);
      this.interiorPropsGroup.add(upperRail);
    }

    // 3. Cozy warm LED strip & fairy-light bulbs along ceiling edges (lower & upper decks!)
    for (const sx of [-1.64, 1.64]) {
      const stripL = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 7.6), ledMat);
      stripL.position.set(sx, 2.93, -0.45);
      this.interiorPropsGroup.add(stripL);

      const stripU = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 6.4), ledMat);
      stripU.position.set(sx, 4.91, 0.7);
      this.interiorPropsGroup.add(stripU);

      // Tiny warm fairy-light bulbs along lower living area & upper living area
      for (let z = -3.8; z <= 2.8; z += 0.48) {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), ledMat);
        bulb.position.set(sx * 0.985, 2.89 - Math.abs(Math.sin(z * 1.4)) * 0.04, z);
        this.interiorPropsGroup.add(bulb);
      }
      for (let z = -1.6; z <= 2.6; z += 0.52) {
        const bulbU = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), ledMat);
        bulbU.position.set(sx * 0.985, 4.87 - Math.abs(Math.sin(z * 1.3)) * 0.04, z);
        this.interiorPropsGroup.add(bulbU);
      }
    }

    // 4. Open fabric curtains + wooden curtain rods on interior windows (cab, bedroom, gun control)
    // Bedroom window rod + tie-backs
    const bedRod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.20, 6), darkWoodMat);
    bedRod.rotation.x = Math.PI / 2;
    bedRod.position.set(-1.66, 2.76, -0.50);
    this.interiorPropsGroup.add(bedRod);

    // Gun control window curtains (open on both sides) + rod
    const gunRod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.62, 6), darkWoodMat);
    gunRod.rotation.x = Math.PI / 2;
    gunRod.position.set(1.66, 4.78, -0.65);
    this.interiorPropsGroup.add(gunRod);
    for (const cz of [-1.36, 0.06]) {
      const gCurt = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.00, 0.16), curtainMat);
      gCurt.position.set(1.65, 4.28, cz);
      this.interiorPropsGroup.add(gCurt);
    }

    // Cab side window curtain rods
    for (const sx of [-1.66, 1.66]) {
      const cRod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.30, 6), darkWoodMat);
      cRod.rotation.x = Math.PI / 2;
      cRod.position.set(sx, 2.80, -3.15);
      this.interiorPropsGroup.add(cRod);
    }

    // 5. Baked AO-style dark contact shadow blob decals under furniture (replaces costly SAO on Medium!)
    const aoSpots = [
      // Lower deck
      [-0.34, LOWER_FLOOR_Y + 0.013, -2.55, 2.30, 0.85],  // Cab sofa bench
      [0.00, LOWER_FLOOR_Y + 0.013, -4.00, 3.30, 0.90],   // Cab console
      [-0.86, LOWER_FLOOR_Y + 0.013, -0.53, 1.80, 2.28],  // Bed
      [1.16, LOWER_FLOOR_Y + 0.013, -0.75, 1.05, 1.05],   // Dog bed
      [1.38, LOWER_FLOOR_Y + 0.013, 1.32, 0.85, 1.05],    // Fold-down table
      [1.42, LOWER_FLOOR_Y + 0.013, 2.64, 0.68, 0.85],    // Cozy Nook cupboard
      [0.84, LOWER_FLOOR_Y + 0.013, 2.38, 0.62, 0.62],    // Cozy Nook stool
      [0.90, LOWER_FLOOR_Y + 0.013, 5.02, 0.72, 1.22],    // Bump space shelf
      [-0.88, LOWER_FLOOR_Y + 0.013, 5.25, 0.68, 0.68],   // Bump space crate
      // Upper deck
      [-1.24, UPPER_FLOOR_Y + 0.013, -0.72, 0.88, 1.75],  // Kitchen counter
      [1.12, UPPER_FLOOR_Y + 0.013, -0.68, 0.98, 1.48],   // Gun control desk
      [-1.25, UPPER_FLOOR_Y + 0.013, 2.22, 0.82, 1.25],   // Workbench
      [1.22, UPPER_FLOOR_Y + 0.013, 1.75, 0.82, 1.75],    // Provisions rack
    ];
    for (const [ax, ay, az, aw, ad] of aoSpots) {
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(aw, ad), aoMat);
      decal.rotation.x = -Math.PI / 2;
      decal.position.set(ax, ay, az);
      this.interiorPropsGroup.add(decal);
    }

    // 6. Soft window light spill decals on floor/dash near windows
    const spillMat = new THREE.MeshBasicMaterial({
      map: this.textures.particle,
      color: 0xffe8c2,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const spillDefs = [
      [0.0, LOWER_FLOOR_Y + 0.015, -3.45, 2.6, 1.2],   // Windshield floor spill
      [-1.05, LOWER_FLOOR_Y + 0.015, -0.50, 1.2, 1.4], // Bedroom window spill
      [1.05, UPPER_FLOOR_Y + 0.015, -0.65, 1.2, 1.4],  // Gun control window spill
    ];
    for (const [sx, sy, sz, sw, sd] of spillDefs) {
      const sp = new THREE.Mesh(new THREE.PlaneGeometry(sw, sd), spillMat);
      sp.rotation.x = -Math.PI / 2;
      sp.position.set(sx, sy, sz);
      sp.userData.noMerge = true;
      this.group.add(sp);
      this.windowSpills.push(sp);
    }

    // 7. Subtle warm floating dust motes in lamp light (High and Ultra only — GPU animated!)
    const moteCount = 110;
    const motePos = new Float32Array(moteCount * 3);
    const motePhase = new Float32Array(moteCount);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (Math.random() - 0.5) * 3.1;
      motePos[i * 3 + 1] = i < 65 ? (LOWER_FLOOR_Y + 0.35 + Math.random() * 1.55) : (UPPER_FLOOR_Y + 0.35 + Math.random() * 1.45);
      motePos[i * 3 + 2] = -3.8 + Math.random() * 7.6;
      motePhase[i] = Math.random() * 6.283;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    moteGeo.setAttribute('aPhase', new THREE.BufferAttribute(motePhase, 1));
    this._moteUniforms = {
      uTime: { value: 0 },
      uMap: { value: this.textures.particle },
    };
    const moteMat = new THREE.ShaderMaterial({
      uniforms: this._moteUniforms,
      vertexShader: /* glsl */ `
        attribute float aPhase;
        uniform float uTime;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          p.x += sin(uTime * 0.45 + aPhase) * 0.14;
          p.y += sin(uTime * 0.32 + aPhase * 1.7) * 0.10;
          p.z += cos(uTime * 0.38 + aPhase * 1.3) * 0.14;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(24.0 / max(0.6, -mv.z), 1.5, 6.0);
          vAlpha = 0.22 + 0.18 * sin(uTime * 0.9 + aPhase * 2.1);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        varying float vAlpha;
        void main() {
          vec4 t = texture2D(uMap, gl_PointCoord);
          if (t.a < 0.05) discard;
          gl_FragColor = vec4(1.0, 0.88, 0.65, t.a * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dustMotes = new THREE.Points(moteGeo, moteMat);
    this.dustMotes.visible = false; // enabled only on High/Ultra when inside
    this.group.add(this.dustMotes);
  }

  // r14 (owner): no item gives off its own light. Unlit (self-glowing) materials become ordinary lit
  // materials and emissive glow is switched off, so with the lamps off the cabin goes dark.
  // Kept as-is: the ceiling lamp bulbs (they follow the light switches), the grow-lamp bar and the
  // see-through window effects (frost, rain, light spill, shadow decals, steam).
  _removeSelfGlow() {
    const keep = new Set(this.practicalLights.map((pl) => pl.bulbMat));
    if (this.growLampBarMat) keep.add(this.growLampBarMat);
    for (const m of this._softGlowMats || []) keep.add(m);
    const swap = new Map();
    const fix = (m) => {
      if (!m || keep.has(m)) return m;
      if (m.isMeshBasicMaterial && !m.transparent) {
        let n = swap.get(m);
        if (!n) {
          n = new THREE.MeshStandardMaterial({ color: m.color.clone(), map: m.map || null, side: m.side, roughness: 0.6, metalness: 0.1 });
          swap.set(m, n);
        }
        return n;
      }
      if (m.emissive && m.emissiveIntensity > 0) { m.emissive.setHex(0x000000); m.emissiveIntensity = 0; }
      return m;
    };
    this.group.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      o.material = Array.isArray(o.material) ? o.material.map(fix) : fix(o.material);
    });
    if (this.leverKnobMat) this.leverKnobMat.emissiveIntensity = 0;
  }

  // r14: how lit the room around the player is by its ceiling lamps (0 = all off, 1 = all on)
  getLampLevel() { return this._lampLevel == null ? 1 : this._lampLevel; }

  _buildLighting() {
    // Dim, moody warm 2700K cabin bounce light (~45% dimmer for cozy dusk feel)
    const interiorBounce = new THREE.HemisphereLight(0xffd094, 0x261c16, 0.22);
    this.interiorBounce = interiorBounce;
    interiorBounce.position.set(0, 3.2, 0);
    this.group.add(interiorBounce);

    // Warm 2700K amber practical bulkhead ceiling lights (localized cozy pools, < 8 active at once)
    this._addCeilingLamp(0, 2.96, -3.15, 0xffc67c, 1.32, 6.2, false, { floor: 0, range: 3.4 });      // Driving room
    this._addCeilingLamp(0, 2.96, -0.50, 0xffb86b, 1.52, 6.5, true,  { floor: 0, range: 3.4 });      // Bedroom (sole shadow lamp on High+)
    this._addCeilingLamp(-0.55, 2.96, 2.15, 0xffc982, 1.15, 5.6, false, { floor: 0, range: 3.2 });   // Corridor / Cozy Nook
    this._addCeilingLamp(0.98, 2.96, 3.64, 0xffe8c8, 1.15, 4.2, false, { floor: 0, range: 2.6 });    // Combined Wet Room
    this._addCeilingLamp(0.0, 2.94, 5.04, 0xffc278, 1.10, 4.6, false, { floor: 0, range: 2.6 });     // Rear Bump Space

    // Upper storey warm 2700K lights
    this._addCeilingLamp(0.75, 4.94, -2.95, 0xffc994, 1.45, 6.2, false, { floor: 1, range: 3.2 });   // Radio / Window Lounge / Pod Hatch
    this._addCeilingLamp(0.0, 4.94, -0.65, 0xffc482, 1.30, 6.0, false, { floor: 1, range: 3.2 });    // Gun control / Kitchen
    this._addCeilingLamp(0.1, 4.94, 1.75, 0xffce94, 1.20, 5.8, false, { floor: 1, range: 3.2 });     // Provisions / Workbench
    this._addCeilingLamp(-0.2, 4.94, 3.45, 0xd4e6fa, 1.12, 5.2, false, { floor: 1, range: 3.0 });    // Air-to-water / Medical / Battery

    // Subtle volumetric-looking light shafts (god rays) streaming through cab windshield & greenhouse pod
    const rayMat = new THREE.MeshBasicMaterial({
      color: 0xffecd0,
      transparent: true,
      opacity: 0.055,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    for (const [rx, ry, rz, rw, rh, rotX] of [
      [-0.75, 2.08, -3.55, 1.15, 2.2, -0.58],
      [0.75, 2.08, -3.55, 1.15, 2.2, -0.58],
      [-0.85, 4.75, -2.85, 1.35, 2.4, -0.32],
    ]) {
      const ray = new THREE.Mesh(new THREE.PlaneGeometry(rw, rh), rayMat);
      ray.position.set(rx, ry, rz);
      ray.rotation.x = rotX;
      ray.userData.noMerge = true;
      this.group.add(ray);
      this.godRays.push(ray);
    }
  }

  _mergeStaticInterior() {
    const exclude = new Set();
    if (this.leverPivot) exclude.add(this.leverPivot);
    if (this.waterCylinder) exclude.add(this.waterCylinder);
    if (this.dustMotes) exclude.add(this.dustMotes);
    if (this.suitMeshes.cold) exclude.add(this.suitMeshes.cold);
    if (this.suitMeshes.hazmat) exclude.add(this.suitMeshes.hazmat);
    for (const d of Object.values(this.doors)) exclude.add(d.pivot);
    for (const w of this.windows) {
      if (w.glassMesh) exclude.add(w.glassMesh);
      if (w.tintMesh) exclude.add(w.tintMesh);
      if (w.frostMesh) exclude.add(w.frostMesh);
      if (w.rainMesh) exclude.add(w.rainMesh);
      if (w.crackMesh) exclude.add(w.crackMesh);
      if (w.shutterMesh) exclude.add(w.shutterMesh);
    }
    for (const ps of this.podShutters) exclude.add(ps);
    // Conservatory glass stays in the always-visible hull group so it shows from outside
    for (const g of this.podOuterGlass || []) exclude.add(g);
    for (const g of this.podExterior || []) exclude.add(g);
    for (const p of this.planters) {
      for (const s of p.stems) {
        exclude.add(s.plant);
        exclude.add(s.fruit);
      }
    }
    for (const list of Object.values(this.provisionStacks)) {
      for (const item of list) exclude.add(item);
    }
    for (const sp of this.showerSteam) exclude.add(sp.mesh);
    for (const lp of this.looseProps) exclude.add(lp.mesh);
    for (const ray of this.godRays) exclude.add(ray);
    for (const sp of this.windowSpills) exclude.add(sp);
    // Keep dynamic canvas screens separate so textures update live cleanly
    this.group.traverse((obj) => {
      if (
        obj.isMesh &&
        obj.material &&
        (obj.material.map === this.dashTex ||
          obj.material.map === this.mapTex ||
          obj.material.map === this.waterGaugeTex)
      ) {
        exclude.add(obj);
      }
    });

    // Merge static interior props into interiorPropsGroup (hidden when outside!)
    mergeStaticMeshes(this.interiorPropsGroup, exclude, this.interiorPropsGroup);
    // Merge all remaining static interior structure/furniture under this.group into interiorPropsGroup
    // (window glass/shutters/bars stay excluded or visible!)
    mergeStaticMeshes(this.group, new Set([...exclude, this.interiorPropsGroup]), this.interiorPropsGroup);

    // Owner: weather (fog / blizzard / sandstorm haze) must not fill the cabin. Interior surfaces ignore scene fog,
    // so the outside still looks foggy through the glass but the room itself stays clear.
    const glassish = new Set();
    for (const w of this.windows) [w.glassMesh, w.tintMesh, w.frostMesh, w.rainMesh, w.crackMesh].forEach((m) => m && glassish.add(m));
    for (const g of this.podOuterGlass || []) glassish.add(g);
    for (const g of this.podExterior || []) glassish.add(g);
    this.group.traverse((o) => {
      if (!o.material || glassish.has(o)) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (m.fog !== false) { m.fog = false; m.needsUpdate = true; }
      }
    });
  }

  toggleShutters(forceState = null) {
    this.shuttersClosed = forceState !== null ? !!forceState : !this.shuttersClosed;
    return this.shuttersClosed;
  }

  toggleDoor(doorName, isStopped) {
    const d = this.doors[doorName];
    if (!d) return false;
    if (d.requiresStopped && !d.open && !isStopped) return false;
    d.open = !d.open;
    d.collider.active = !d.open;
    return true;
  }

  damageRandomWindow() {
    // Vehicle hull and windows are indestructible (owner rule)
    return null;
  }

  repairWindow(win) {
    if (!win) return;
    win.hp = 100;
    this._syncWindowVisual(win);
  }

  _syncWindowVisual(win) {
    win.hp = 100;
    win.glassMesh.visible = true;
    if (win.crackMesh) {
      win.crackMesh.visible = false;
      win.crackMesh.material.opacity = 0;
    }
  }

  getBrokenWindowCount() {
    return 0;
  }

  triggerShowerSteam() {
    this.showerSteamTimer = 5.0;
  }

  toggleBBQ() {
    this.bbqLit = !this.bbqLit;
    if (this.bbqGlowMesh) this.bbqGlowMesh.visible = this.bbqLit;
    return this.bbqLit;
  }

  update(dt, tank, state, nextPOI, weather, tempC, dayFraction, player = null) {
    // Animate START/STOP lever
    const targetLeverRot = tank.targetMoving ? -0.45 : 0.45;
    this.leverPivot.rotation.x += (targetLeverRot - this.leverPivot.rotation.x) * Math.min(1, dt * 10);
    this.leverKnobMat.color.setHex(tank.targetMoving ? 0x22c55e : 0xef4444);
    // r14: knob colour only, no glow

    // Animate doors
    for (const d of Object.values(this.doors)) {
      const targetAngle = d.open ? (d.openAngle ?? Math.PI * 0.56) : 0;
      d.angle += (targetAngle - d.angle) * Math.min(1, dt * 8);
      d.pivot.rotation.y = d.baseRotY + d.angle;
    }

    // Rattle loose objects while driving (only when inside)
    const speedFrac = tank.speed / 4.4704;
    const t = performance.now() * 0.001;
    if (this.isInside) {
      for (const lp of this.looseProps) {
        const jitter = speedFrac * 0.003 + tank.brakeImpulse * 0.012;
        lp.mesh.position.x = lp.basePos.x + Math.sin(t * 28 + lp.phase) * jitter;
        lp.mesh.position.z = lp.basePos.z + Math.cos(t * 23 + lp.phase) * jitter;
      }
    }

    // Conservatory grow lamp at night (only on when player is on upper deck & inside)
    const sunElev = Math.sin((dayFraction - 0.25) * Math.PI * 2);
    const isNight = sunElev < 0.1;
    const pFloor = player ? player.floorLevel : 0;
    const pZ = player ? player.localPos.z : -2.5;
    if (this.growLampLight) {
      this.growLampLight.visible = this.isInside && pFloor === 1 && pZ < 0.8;
      this.growLampLight.intensity = isNight ? 1.45 : 0.65;
    }
    if (this.growLampBarMat) {
      this.growLampBarMat.color.setHex(isNight ? 0xf3e8ff : 0xe2e8f0);
    }
    if (this.heaterLight) {
      this.heaterLight.visible = false; // r14 owner: the heater no longer lights the room
    }

    // Reactor hiccup light flicker & room-based light culling (< 8 active point/spot lights!)
    this.reactorFlickerTimer -= dt;
    if (this.reactorFlickerTimer <= 0) {
      this.reactorFlickerTimer = 18 + Math.random() * 24;
      this.reactorFlickerActive = 0.65;
    }
    let flickMult = 1.0;
    if (this.reactorFlickerActive > 0) {
      this.reactorFlickerActive = Math.max(0, this.reactorFlickerActive - dt);
      flickMult = 0.72 + Math.abs(Math.sin(t * 42)) * 0.30;
    } else {
      flickMult = 0.97 + Math.sin(t * 3.1) * 0.03;
    }
    if (this.isInside) {
      let near = 0, nearOn = 0;
      for (const pl of this.practicalLights) {
        const sameFloor = pl.floor === pFloor;
        const nearRoom = Math.abs(pl.zCenter - pZ) <= pl.activeRange;
        if (sameFloor && nearRoom) { near++; if (pl.on !== false) nearOn++; }
        pl.light.visible = sameFloor && nearRoom && pl.on !== false;
        if (pl.light.visible) {
          pl.light.intensity = pl.baseIntensity * flickMult;
        }
      }
      const lvl = near ? nearOn / near : 0;
      this._lampLevel = this._lampLevel == null ? lvl : this._lampLevel + (lvl - this._lampLevel) * Math.min(1, dt * 6);
      if (this.interiorBounce) this.interiorBounce.intensity = 0.22 * (0.6 + 0.4 * this._lampLevel);
      if (this._moteUniforms && this.dustMotes && this.dustMotes.visible) {
        this._moteUniforms.uTime.value = t;
      }
    }

    // Volumetric window light shafts & soft floor window light spills (when inside & shutters open)
    const dayRayFactor = THREE.MathUtils.clamp((sunElev + 0.05) * 1.4, 0, 1) * (1 - this.shutterProgress);
    const wProf = weather ? weather.getProfile() : { frostRate: 0, wetness: 0, sunMult: 1 };
    const rayOpacity = this.isInside ? dayRayFactor * (wProf.sunMult || 1.0) * 0.058 : 0;
    for (const ray of this.godRays) {
      ray.visible = rayOpacity > 0.005;
      ray.material.opacity = rayOpacity;
    }
    const spillOp = this.isInside ? dayRayFactor * (wProf.sunMult || 1.0) * 0.16 : 0;
    for (const sp of this.windowSpills) {
      sp.visible = spillOp > 0.01;
      sp.material.opacity = spillOp;
    }

    // Weather-reactive window frost, ice-storm glaze & animated raindrop overlays
    const baseFrostOp = tempC < -4 && wProf.frostRate > 0.1 ? Math.min(0.68, wProf.frostRate * 0.65) : 0;
    const isIceStorm = weather && weather.current === 'ice_storm' && weather.phase !== 'aftermath';
    const rainOp = wProf.wetness > 0.35 && (!weather || weather.phase !== 'eye') ? Math.min(0.78, wProf.wetness * 0.75) : 0;
    if (rainOp > 0 && this.textures.windowRain) {
      this.textures.windowRain.offset.y = (this.textures.windowRain.offset.y + dt * (0.48 + (weather ? weather.gustStrength * 0.35 : 0))) % 1;
    }
    for (const w of this.windows) {
      if (isIceStorm && !this.shuttersClosed && w.hp > 0) {
        w.iceLevel = Math.min(1.0, (w.iceLevel || 0) + dt * 0.045);
      } else if (!isIceStorm && w.iceLevel > 0) {
        w.iceLevel = Math.max(0, w.iceLevel - dt * 0.06);
      }
      const intact = w.hp > 0;
      const frostOp = Math.max(baseFrostOp, (w.iceLevel || 0) * 0.94);
      if (w.frostMesh) {
        w.frostMesh.visible = intact && frostOp > 0.02 && this.shutterProgress < 0.35;
        w.frostMesh.material.opacity = frostOp;
      }
      if (w.rainMesh) {
        w.rainMesh.visible = intact && rainOp > 0.02 && this.shutterProgress < 0.35; // no raindrops behind closed shutters (B)
        w.rainMesh.material.opacity = rainOp;
      }
    }

    // Animate steel blast shutters (smooth slam down / raise up)
    const targetShut = this.shuttersClosed ? 1 : 0;
    this.shutterProgress += (targetShut - this.shutterProgress) * Math.min(1, dt * 11);
    for (const w of this.windows) {
      if (!w.shutterMesh) continue;
      const p = this.shutterProgress;
      w.shutterMesh.visible = p > 0.02;
      w.shutterMesh.scale.y = Math.max(0.02, p);
      w.shutterMesh.position.y = (w.height / 2) * (1 - p);
    }
    for (const ps of this.podShutters) {
      ps.visible = this.shutterProgress > 0.25;
    }

    // Sync suit rack meshes (hide whichever suit player is currently wearing!)
    if (this.suitMeshes.cold) this.suitMeshes.cold.visible = state.equippedSuit !== 'cold';
    if (this.suitMeshes.hazmat) this.suitMeshes.hazmat.visible = state.equippedSuit !== 'hazmat';

    // Sync crop meshes
    for (let i = 0; i < this.planters.length; i++) {
      const crop = state.crops[i];
      if (!crop) continue;
      const p = this.planters[i];
      const scale = crop.planted ? Math.max(0.28, crop.growth / 100) : 0.001;
      for (const s of p.stems) {
        s.plant.visible = crop.planted;
        s.plant.scale.set(scale, scale, scale);
        s.fruit.visible = crop.planted && crop.growth >= 75;
      }
    }

    // Sync visibly shrinking provision stacks
    const ratios = {
      food: Math.min(8, Math.ceil(state.inventory.food / 2)),
      dogFood: Math.min(5, Math.ceil(state.inventory.dogFood / 2)),
      ammo: Math.min(6, Math.ceil(state.inventory.ammo / 10)),
      meds: Math.min(4, state.inventory.meds),
      parts: Math.min(6, Math.ceil(state.inventory.parts / 2)),
    };
    for (const [key, list] of Object.entries(this.provisionStacks)) {
      const visibleCount = ratios[key] || 0;
      for (let i = 0; i < list.length; i++) {
        list[i].visible = i < visibleCount;
      }
    }

    // Air-to-water tank level cylinder
    const waterFrac = Math.max(0.06, Math.min(1, state.inventory.water / 100));
    this.waterCylinder.scale.y = waterFrac;
    this.waterCylinder.position.y = UPPER_FLOOR_Y + 0.36 + waterFrac * 0.54;

    // Shower steam animation
    if (this.showerSteamTimer > 0) {
      this.showerSteamTimer = Math.max(0, this.showerSteamTimer - dt);
      const a = Math.min(1, this.showerSteamTimer / 1.5);
      for (const sp of this.showerSteam) {
        sp.mesh.position.y = sp.baseY + ((t * 0.6 + sp.phase) % 1.0);
        sp.mesh.material.opacity = a * 0.36;
      }
    } else {
      for (const sp of this.showerSteam) sp.mesh.material.opacity = 0;
    }

    // r20b: Roof BBQ gentle smoke & coal glow pulse
    if (this.bbqLit) {
      if (this.bbqGlowMesh) {
        this.bbqGlowMesh.visible = true;
        this.bbqGlowMesh.material.emissiveIntensity = 1.65 + Math.sin(t * 4.5) * 0.35;
      }
      for (const p of this.bbqSmoke) {
        p.phase = (p.phase + dt * 0.32) % 1;
        p.mesh.visible = true;
        p.mesh.position.set(
          p.baseX + Math.sin(t * 1.6 + p.phase * 5.0) * 0.08,
          p.baseY + p.phase * 1.15,
          p.baseZ + p.phase * (0.18 + speedFrac * 0.75)
        );
        const sc = (0.55 + p.phase * 1.45) * p.mesh.userData.base;
        p.mesh.scale.set(sc, sc, 1);
        p.mesh.material.opacity = Math.sin(p.phase * Math.PI) * 0.24;
      }
    } else if (this.bbqSmoke.length) {
      if (this.bbqGlowMesh) this.bbqGlowMesh.visible = false;
      for (const p of this.bbqSmoke) p.mesh.visible = false;
    }

    // r20b: Roof parasol folds when driving, opens when stopped
    if (this.parasolCanopy) {
      const wantOpen = tank.isStopped() ? 1 : 0;
      this._parasolOpen += (wantOpen - this._parasolOpen) * Math.min(1, dt * 3.0);
      const o = this._parasolOpen;
      this.parasolCanopy.scale.set(0.16 + 0.84 * o, 1.55 - 0.55 * o, 0.16 + 0.84 * o);
    }

    // Update dashboard, water gauge & map table canvas ~4 times/sec
    this.dashUpdateAccum += dt;
    if (this.dashUpdateAccum >= 0.25) {
      this.dashUpdateAccum = 0;
      // dashboard display removed (owner request) - skip canvas drawing
      this._drawWaterGauge(state.inventory.water, state.waterRatePerHr);
      this._drawMapTable(tank, state, nextPOI);
    }
  }

  _drawMapTable(tank, state, nextPOI) {
    const ctx = this.mapCtx;
    ctx.fillStyle = '#182430';
    ctx.fillRect(0, 0, 256, 192);
    // Subtle topo grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= 256; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 192); ctx.stroke();
    }
    for (let y = 0; y <= 192; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
    }
    // Winding route path
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(128, 175);
    ctx.bezierCurveTo(96, 130, 164, 92, 122, 24);
    ctx.stroke();
    // Tank marker
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(121, 146, 14, 18);
    // Next POI dot
    if (nextPOI) {
      const frac = Math.max(0, Math.min(1, nextPOI.deltaS / 280));
      ctx.fillStyle = nextPOI.poi.isTrader ? '#38bdf8' : '#4ade80';
      ctx.beginPath();
      ctx.arc(134, 148 - frac * 105, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Header & distance travelled
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('EXPEDITION ROUTE CHART', 14, 20);
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(`DIST: ${tank.getMiles().toFixed(2)} MI`, 14, 182);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(`ZONE: ${(state.activeTerrain || state.config.terrain || 'polar').toUpperCase()}`, 132, 182);
    this.mapTex.needsUpdate = true;
  }

  _drawDashboard(tank, state, nextPOI, weather, tempC) {
    const ctx = this.dashCtx;
    ctx.fillStyle = '#0b121b';
    ctx.fillRect(0, 0, 512, 192);

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.strokeRect(5, 5, 502, 182);

    const padX = 24;
    ctx.fillStyle = '#f97316';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText('REACTOR  ∞  NOMINAL', padX, 32);

    ctx.fillStyle = tank.targetMoving ? '#4ade80' : '#f87171';
    ctx.font = 'bold 34px monospace';
    ctx.fillText(tank.isStopped() ? 'STOPPED' : `${tank.getSpeedMph().toFixed(1)} MPH`, padX, 76);

    const deg = ((Math.round((tank.headingRad * 180) / Math.PI) % 360) + 360) % 360;
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const card = dirs[Math.round(deg / 45) % 8];
    const baro = Math.round(weather.barometerHpa || 1012);
    const baroArrow = weather.barometerTrend === 'falling' ? '↓' : weather.barometerTrend === 'rising' ? '↑' : '→';
    const windMph = Math.round(weather.windMph || 12);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(`HDG ${String(deg).padStart(3, '0')}° ${card}  EXT ${tempC}°C`, padX, 102);

    ctx.fillStyle = baro < 975 ? '#f87171' : '#38bdf8';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(`BARO ${baro} hPa ${baroArrow}  WIND ${windMph} MPH`, padX, 124);

    ctx.fillStyle = weather.isExtremeActive && weather.isExtremeActive() ? '#fb923c' : '#38bdf8';
    ctx.font = 'bold 14px sans-serif';
    const wDisp = weather.getDisplayLabel ? weather.getDisplayLabel() : weather.getProfile().label;
    ctx.fillText(`WEATHER: ${wDisp.toUpperCase().slice(0, 26)}`, padX, 147);

    ctx.fillStyle = '#facc15';
    ctx.font = '12px monospace';
    ctx.fillText(`RADIO: ${(state.lastRadio || 'Scanning frequencies...').slice(0, 34)}`, padX, 172);

    // Right: Route map strip
    ctx.fillStyle = '#111c2b';
    ctx.fillRect(326, 16, 170, 140);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2;
    ctx.strokeRect(326, 16, 170, 140);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('ROUTE RADAR', 336, 34);

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(410, 144);
    ctx.bezierCurveTo(398, 108, 424, 78, 408, 42);
    ctx.stroke();

    ctx.fillStyle = '#f97316';
    ctx.fillRect(404, 132, 12, 16);

    if (nextPOI) {
      const dist = Math.round(nextPOI.deltaS);
      const frac = Math.max(0, Math.min(1, dist / 260));
      const py = 134 - frac * 88;
      ctx.fillStyle = nextPOI.poi.isTrader ? '#38bdf8' : '#4ade80';
      ctx.beginPath();
      ctx.arc(416, py, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#e2e8f0';
      ctx.font = '11px monospace';
      const distText = dist >= 0 ? `NEXT: ${dist}m` : `BEHIND: ${Math.abs(dist)}m`;
      ctx.fillText(distText, 336, 172);
    }

    this.dashTex.needsUpdate = true;
  }

  _drawWaterGauge(waterL, ratePerHr) {
    const ctx = this.waterGaugeCtx;
    ctx.fillStyle = '#0c1520';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 120, 120);

    ctx.fillStyle = '#bae6fd';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('AIR-WATER', 20, 28);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 34px monospace';
    ctx.fillText(`${Math.round(waterL)}L`, 22, 74);

    ctx.fillStyle = '#4ade80';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(`+${ratePerHr.toFixed(1)} L/h`, 20, 108);

    this.waterGaugeTex.needsUpdate = true;
  }

  scrapeWindowIce(win) {
    if (!win) return;
    win.iceLevel = 0;
  }

  setAllWindowsIce(level) {
    for (const w of this.windows) {
      w.iceLevel = Math.max(0, Math.min(1, level));
    }
  }

  getAudioLocationInfo(player, weather, theme) {
    let zone = 'driving_room';
    if (player.mode === 'outside') {
      zone = 'outside';
    } else if (player.mode === 'turret') {
      zone = 'turret';
    } else {
      const z = player.localPos.z;
      const x = player.localPos.x / BODY_SCALE_X;
      if (player.floorLevel === 1) {
        if (z < -1.8 && x < 0.05) zone = 'greenhouse_pod';
        else if (z < 0.2 && x >= 0) zone = 'gun_control';
        else zone = 'upper_floor';
      } else {
        if (z > 4.32) zone = 'bump_space';
        else if (z < -1.95) zone = 'driving_room';
        else if (z < 0.95) zone = 'bedroom';
        else if (x > 0.25 && z >= 3.02) zone = 'wet_room';
        else zone = 'lower_floor';
      }
    }

    const eyeLocal = this._tmpEyeLocal.set(
      player.localPos.x / BODY_SCALE_X,
      player.localPos.y + 1.45,
      player.localPos.z
    );
    let nearWindowDist = 10;
    for (const w of this.windows) {
      const d = eyeLocal.distanceTo(w.pos);
      if (d < nearWindowDist) nearWindowDist = d;
    }

    const reactorDist = player.mode === 'inside' ? eyeLocal.distanceTo(this._tmpReactorPos) : 12;
    const rearHatchOpen = !!(this.doors.rear_hatch && this.doors.rear_hatch.open);

    return {
      zone,
      nearWindowDist,
      brokenWindowInRoom: false,
      rearHatchOpen,
      shuttersClosed: this.shuttersClosed,
      reactorDist,
      theme: theme || 'polar',
      hurricaneCat: weather ? weather.hurricaneCat : 0,
      phase: weather ? weather.phase : 'normal',
      windMph: weather ? weather.windMph : 15,
      radiationLevel: weather && weather.current === 'radioactive' ? 1.0 : 0.15,
    };
  }
}
