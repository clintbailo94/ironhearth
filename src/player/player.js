import { buildAvatar, animateAvatar, PHASE_PER_METRE } from './avatar.js?v=20261223223119';
import * as THREE from 'three';
import { BODY_SCALE_X, HULL, CABIN, DECK, FLY, LOW, LOWER_FLOOR_Y, UPPER_FLOOR_Y, ROOF_Y, STAIRCASES, ROOM_NAMES, boundsOverlap, deckHalfX, isIndoorSpot, roomAt, isSloop, isKetch, floorYAt, ceilingAt, homeSpot, boardSpot, roomName, SL } from '../tank/dims.js?v=20261223223119';
const floorY_ = (f) => (f === 2 ? ROOF_Y : f === 1 ? UPPER_FLOOR_Y : LOWER_FLOOR_Y);

export const INSIDE_PLAYER_RADIUS = 0.22; // >= 2.75x camera.near (0.08) -> zero wall clipping on lower deck!
export const DEFAULT_SPAWN_LOCAL = [-0.35, UPPER_FLOOR_Y, 2.35];

// r29 (owner #3, #10): the only weather the survivor will stroll outside in when watched from outside
const PLEASANT = new Set(['summer', 'clear', 'sunrise', 'sunset', 'heatwave']);
export function isPleasantWeather(w) {
  return !w || (PLEASANT.has(w.current) && !((w.stormIntensity || 0) > 0.35));
}

const PI = Math.PI;
const WANDER_SPOTS = [
  // Main deck, inside
  { id: 'saloon_center',   floor: 1, x: -0.40, z:  1.70, lookYaw: 0.25,     action: 'look' },
  { id: 'saloon_aft',      floor: 1, x:  0.20, z:  3.05, lookYaw: PI,       action: 'window' },
  { id: 'galley',          floor: 1, x: -1.55, z: -2.60, lookYaw: PI / 2,   action: 'look' },
  { id: 'indoor_helm',     floor: 1, x:  1.35, z: -3.00, lookYaw: 0,        action: 'window' },
  { id: 'window_stbd',     floor: 1, x:  2.30, z: -1.60, lookYaw: -PI / 2,  action: 'window' },
  { id: 'dinette',         floor: 1, x: -1.60, z: -0.60, lookYaw: PI / 2,   action: 'look' },
  // Outside decks
  { id: 'aft_deck_center', floor: 1, x:  0.20, z:  5.60, lookYaw: PI,       action: 'look' },
  { id: 'aft_deck_rail',   floor: 1, x:  2.40, z:  7.60, lookYaw: PI,       action: 'window' },
  { id: 'aft_lounge',      floor: 1, x: -2.10, z:  6.40, lookYaw: -PI / 2,  action: 'look' },
  { id: 'side_deck_port',  floor: 1, x: -3.92, z: -0.60, lookYaw: PI / 2,   action: 'window' },
  { id: 'side_deck_stbd',  floor: 1, x:  3.92, z:  0.80, lookYaw: -PI / 2,  action: 'window' },
  { id: 'foredeck',        floor: 1, x:  0.00, z: -5.80, lookYaw: 0,        action: 'look' },
  { id: 'bow_rail',        floor: 1, x: -1.65, z: -8.30, lookYaw: 0,        action: 'window' },
  // Bridge
  { id: 'helm',            floor: 2, x:  0.90, z: -1.60, lookYaw: 0,        action: 'look' },
  { id: 'flybridge_aft',   floor: 2, x:  1.40, z:  5.10, lookYaw: PI,       action: 'window' },
  { id: 'flybridge_port',  floor: 2, x: -1.70, z:  2.40, lookYaw: PI / 2,   action: 'window' },
  // Below deck
  { id: 'hallway',         floor: 0, x: -0.45, z:  1.70, lookYaw: PI,       action: 'look' },
  { id: 'nook',            floor: 0, x: -2.10, z:  3.60, lookYaw: PI / 2,   action: 'look' },
  { id: 'cinema',          floor: 0, x:  1.85, z: -1.10, lookYaw: 0,        action: 'look' },
  { id: 'suite',           floor: 0, x: -1.60, z: -4.30, lookYaw: PI / 2,   action: 'look' },
  { id: 'engine',          floor: 0, x: -0.20, z:  5.20, lookYaw: PI,       action: 'look' },
  { id: 'bedroom',         floor: 0, x: -2.20, z: -0.70, lookYaw: PI / 2,   action: 'look' },
].map((s) => ({ ...s, indoor: isIndoorSpot(s.x, s.z, s.floor) }));
// r31: the sloop
const SLOOP_SPOTS = [
  { id: 'cabin_mid',   floor: 0, x:  0.24, z: -0.60, lookYaw: PI / 2,  action: 'look' },
  { id: 'galley',      floor: 0, x:  0.20, z:  0.78, lookYaw: -PI / 2, action: 'look' },
  { id: 'chart_table', floor: 0, x: -0.16, z:  0.80, lookYaw: PI * 0.7, action: 'look' },
  { id: 'forepeak',    floor: 0, x:  0.10, z: -2.80, lookYaw: 0,       action: 'look' },
  { id: 'cockpit',     floor: 1, x:  0.00, z:  3.30, lookYaw: 0,       action: 'look' },
  { id: 'cockpit_aft', floor: 1, x:  0.00, z:  4.05, lookYaw: PI,      action: 'window' },
  { id: 'side_port',   floor: 1, x: -1.28, z:  0.20, lookYaw: PI / 2,  action: 'window' },
  { id: 'side_stbd',   floor: 1, x:  1.28, z: -1.20, lookYaw: -PI / 2, action: 'window' },
  { id: 'foredeck',    floor: 1, x:  0.10, z: -5.50, lookYaw: 0,       action: 'look' },
  { id: 'mast',        floor: 1, x:  0.10, z: -3.95, lookYaw: PI,      action: 'look' },
].map((s) => ({ ...s, indoor: s.floor === 0 }));
// r32: the ketch
const KETCH_SPOTS = [
  { id: 'cabin_mid',   floor: 0, x:  0.24, z: -0.55, lookYaw: PI / 2,  action: 'look' },
  { id: 'galley',      floor: 0, x:  0.18, z:  0.55, lookYaw: -PI / 2, action: 'look' },
  { id: 'chart_table', floor: 0, x: -0.14, z:  0.58, lookYaw: PI * 0.7, action: 'look' },
  { id: 'forepeak',    floor: 0, x:  0.10, z: -1.98, lookYaw: 0,       action: 'look' },
  { id: 'cockpit',     floor: 1, x:  0.00, z:  2.90, lookYaw: 0,       action: 'look' },
  { id: 'side_port',   floor: 1, x: -1.30, z:  0.20, lookYaw: PI / 2,  action: 'window' },
  { id: 'side_stbd',   floor: 1, x:  1.30, z: -0.60, lookYaw: -PI / 2, action: 'window' },
  { id: 'foredeck',    floor: 1, x:  0.45, z: -3.00, lookYaw: 0,       action: 'look' },
  { id: 'quarter',     floor: 1, x:  1.15, z:  2.50, lookYaw: PI,      action: 'window' },
].map((s) => ({ ...s, indoor: s.floor === 0 }));
const spots_ = () => (isKetch() ? KETCH_SPOTS : isSloop() ? SLOOP_SPOTS : WANDER_SPOTS);

export class PlayerController {
  constructor(camera, domElement, tank, interior, scene, route, sound) {
    this.camera = camera;
    this.domElement = domElement;
    this.tank = tank;
    this.interior = interior;
    this.scene = scene;
    this.route = route;
    this.sound = sound;

    // Modes: 'inside' | 'outside' | 'turret'
    this.rest = null; // { kind: 'seat' | 'bedSit' | 'bedLie', x, z, eyeY, yaw, pitch, standX, standZ }
    this.mode = 'inside';
    this.floorLevel = 1; // 0 = below-deck quarters (0.72), 1 = main deck saloon/cockpit (2.15), 2 = upper bridge/flybridge (4.45)
    this.localPos = new THREE.Vector3(...DEFAULT_SPAWN_LOCAL);
    this.worldPos = new THREE.Vector3();

    this.yaw = 0; // 0 = looking forward (-Z)
    // Outside (third-person) view of the tank, usable even while the survivor stays inside (owner request)
    this.chaseView = false;
    this.chaseYaw = 0.72;
    this.chasePitch = 0.28;
    this.chaseDist = 23;
    this.pitch = -0.04;
    this.velY = 0;
    this.onGround = true;
    this.crouching = false;

    // Turret state
    this.turretYaw = 0;
    this.turretPitch = -0.08;
    this.turretZoomed = false;
    this.turretMag = 24;
    this.turretMaxMag = 24;
    this.reloadTimer = 0;
    this.fireCooldown = 0;

    // Pistol & First-person hands/arms viewmodel (pistol, mug, wrench/tool)
    this.pistolMag = 10;
    this.pistolMaxMag = 10;
    this.heldItem = 'none'; // 'none' | 'pistol' | 'mug' | 'tool'
    this.interactSwing = 0;
    this.handGroup = this._buildFirstPersonHands();
    this.pistolMesh = this.handGroup.userData.pistol;
    this.mugMesh = this.handGroup.userData.mug;
    this.toolMesh = this.handGroup.userData.tool;

    // Settings
    this.sensitivity = 0.0022;
    this.baseFov = 72;

    // Input state
    this.keys = new Set();
    this.pointerLocked = false;
    this.mouseDown = false;
    this.dragLooking = false;
    this.lastDragX = 0;
    this.lastDragY = 0;

    // Touch joystick state
    this.touchMoveX = 0;
    this.touchMoveY = 0;

    // Camera feel state (bob, sway, landing dip, sprint FOV kick, recoil)
    this.lookSwayX = 0;
    this.lookSwayY = 0;
    this.landDip = 0;
    this.wasOnGround = true;
    this.turretRecoil = 0;
    this.cameraShake = 0;
    this.isSprinting = false;

    // Camera rig attached to tank when inside, or scene when outside
    this.rig = new THREE.Object3D();
    this.rig.add(this.camera);
    this.camera.add(this.handGroup);
    this.tank.group.add(this.rig);

    // r27d: Visible third-person survivor avatar + idle-wander AI when viewing boat from outside (chaseView)
    this.avatar = buildAvatar();
    this.avatarGroup = this.avatar.group;
    this.avatarGroup.visible = false;
    this.tank.group.add(this.avatarGroup);
    this._wasChaseView = false;
    this.wander = {
      state: 'idle', // 'idle' | 'walk' | 'pause' | 'sit'
      spot: null,
      queue: [],
      pauseTimer: 0.35,
      walkPhase: 0,
      stuckTimer: 0,
      lastPos: new THREE.Vector3(),
      totalDist: 0,
      visitedIds: [],
      onNewTarget: null,
    };

    this.stepAccum = 0;
    this.velF = 0; this.velR = 0; this.gait = 0; this.leanR = 0; this._eyeH = 1.48; this._camY = null; this._blend = null;
    this.bobPhase = 0;
    this._stuckInColliderTimer = 0;

    // Reusable scratch objects (zero per-frame GC allocations)
    this._tmpVec1 = new THREE.Vector3();
    this._tmpVec2 = new THREE.Vector3();
    this._tmpVec3 = new THREE.Vector3();
    this._tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');

    this._bindEvents();
  }

  _buildFirstPersonHands() {
    const root = new THREE.Group();
    const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x364152, roughness: 0.88 });
    const cuffMat = new THREE.MeshStandardMaterial({ color: 0x1e2530, roughness: 0.85 });
    const gloveMat = new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 0.78 });

    // Right arm & gloved hand holding contextual item
    const rightArm = new THREE.Group();
    rightArm.position.set(0.27, -0.27, -0.38);
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.24, 6, 10), sleeveMat);
    forearm.rotation.x = Math.PI * 0.44;
    forearm.position.set(0.03, -0.05, 0.16);
    rightArm.add(forearm);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.048, 0.04, 10), cuffMat);
    cuff.rotation.x = Math.PI * 0.44;
    cuff.position.set(0.015, -0.025, 0.05);
    rightArm.add(cuff);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 8), gloveMat);
    hand.scale.set(0.95, 0.82, 1.15);
    hand.position.set(0, -0.01, -0.02);
    rightArm.add(hand);

    // 1. Pistol
    const pistol = new THREE.Group();
    const dark = new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.38, metalness: 0.78 });
    const gripMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.82 });
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.062, 0.27), dark);
    slide.position.set(0, 0.035, -0.08);
    pistol.add(slide);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.13, 0.072), gripMat);
    grip.position.set(0, -0.04, 0.01);
    grip.rotation.x = 0.22;
    pistol.add(grip);
    pistol.visible = false;
    rightArm.add(pistol);

    // 2. Warm enamel mug (for drinking/kitchen)
    const mug = new THREE.Group();
    const mugMat = new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.32, metalness: 0.25 });
    const coffeeMat = new THREE.MeshStandardMaterial({ color: 0x2c1608, roughness: 0.18 });
    const mugBody = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.040, 0.095, 12), mugMat);
    mugBody.position.set(0, 0.03, -0.04);
    mug.add(mugBody);
    const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.038, 12), coffeeMat);
    coffee.rotation.x = -Math.PI / 2;
    coffee.position.set(0, 0.076, -0.04);
    mug.add(coffee);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.007, 6, 12, Math.PI), mugMat);
    handle.rotation.z = -Math.PI / 2;
    handle.position.set(0.044, 0.03, -0.04);
    mug.add(handle);
    mug.visible = false;
    rightArm.add(mug);

    // 3. Steel wrench / repair tool (for workbench / repairs / lever)
    const tool = new THREE.Group();
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.85 });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.014, 0.24), steelMat);
    shaft.position.set(0, 0.01, -0.10);
    tool.add(shaft);
    const jaw = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.010, 6, 10, Math.PI * 1.45), steelMat);
    jaw.rotation.x = Math.PI / 2;
    jaw.rotation.z = 0.5;
    jaw.position.set(0, 0.01, -0.23);
    tool.add(jaw);
    tool.visible = false;
    rightArm.add(tool);

    root.add(rightArm);
    root.userData = { rightArm, pistol, mug, tool };
    root.visible = false;
    return root;
  }

  triggerInteractHand(itemType = 'tool') {
    this.heldItem = itemType;
    this.interactSwing = 1.0;
    this.mugMesh.visible = itemType === 'mug';
    this.toolMesh.visible = itemType === 'tool';
    this.pistolMesh.visible = itemType === 'pistol';
    this.handGroup.visible = true;
  }

  triggerRecoil(amount = 0.035) {
    this.turretRecoil = Math.min(0.12, this.turretRecoil + amount);
  }

  triggerCameraShake(amount = 0.14) {
    this.cameraShake = Math.min(0.35, this.cameraShake + amount);
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      this.keys.add(e.code);
      if (e.code === 'Space' && this.mode !== 'turret' && this.onGround && !this.rest) {
        this.velY = 3.2; // small jump
        this.onGround = false;
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.domElement;
    });

    document.addEventListener('mousemove', (e) => {
      if (this.pointerLocked) {
        this._applyLookDelta(e.movementX, e.movementY);
      } else if (this.dragLooking) {
        const dx = e.clientX - this.lastDragX;
        const dy = e.clientY - this.lastDragY;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
        this._applyLookDelta(dx * 1.4, dy * 1.4);
      }
    });

    this.domElement.addEventListener('mousedown', (e) => {
      if (e.button === 0) {
        this.mouseDown = true;
        if (!this.pointerLocked) {
          this.dragLooking = true;
          this.lastDragX = e.clientX;
          this.lastDragY = e.clientY;
        }
      } else if (e.button === 2 && this.mode === 'turret') {
        this.turretZoomed = !this.turretZoomed;
      }
    });

    window.addEventListener('mouseup', () => {
      this.mouseDown = false;
      this.dragLooking = false;
    });

    this.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  requestPointerLock() {
    if (this.domElement && this.domElement.requestPointerLock) {
      try {
        const p = this.domElement.requestPointerLock();
        if (p && p.catch) p.catch(() => {});
      } catch {
        // Fallback drag look works automatically
      }
    }
  }

  exitPointerLock() {
    if (document.pointerLockElement && document.exitPointerLock) {
      try {
        document.exitPointerLock();
      } catch {
        // ignore
      }
    }
  }

  _applyLookDelta(dx, dy) {
    if (this.chaseView) {
      this.chaseYaw -= dx * this.sensitivity;
      this.chasePitch = THREE.MathUtils.clamp(this.chasePitch + dy * this.sensitivity, 0.04, 1.25);
      return;
    }
    this.lookSwayX = THREE.MathUtils.clamp(this.lookSwayX - dx * 0.00045, -0.055, 0.055);
    this.lookSwayY = THREE.MathUtils.clamp(this.lookSwayY + dy * 0.00035, -0.045, 0.045);
    if (this.mode === 'turret') {
      this.turretYaw -= dx * this.sensitivity * (this.turretZoomed ? 0.45 : 0.85);
      this.turretPitch = THREE.MathUtils.clamp(
        this.turretPitch - dy * this.sensitivity * (this.turretZoomed ? 0.45 : 0.85),
        -0.48,
        0.52
      );
    } else {
      this.yaw -= dx * this.sensitivity;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * this.sensitivity, -1.38, 1.38);
    }
  }

  applyTouchLook(dx, dy) {
    this._applyLookDelta(dx * 1.6, dy * 1.6);
  }

  jump() {
    if (this.mode !== 'turret' && this.onGround) {
      this.velY = 3.2;
      this.onGround = false;
    }
  }

  // r27 (owner #12): Enter ocean swimming mode from the stern swim gate (ONLY when boat is STOPPED!)
  enterSwimming() {
    if (!this.tank.isStopped()) return false;
    this.rest = null;
    this.mode = 'swimming';
    const spawnLocal = new THREE.Vector3(isSloop() ? 0 : 0.75, 1.0, HULL.sternZ + 1.3);
    this.tank.group.updateMatrixWorld(true);
    this.worldPos.copy(spawnLocal);
    this.tank.group.localToWorld(this.worldPos);
    const wy = this.tank.ocean ? this.tank.ocean.sample(this.worldPos.x, this.worldPos.z).y : 0.42;
    this.worldPos.y = wy;
    this.scene.add(this.rig);
    this.yaw = this.tank.headingRad + Math.PI; // facing out to sea
    this.pitch = -0.05;
    this.velY = 0;
    this.onGround = false;
    this.pistolMesh.visible = false;
    this.handGroup.visible = false;
    this.heldItem = 'none';
    this.sound.playDoor();
    return true;
  }

  /** Stand at the safe starting spot of whichever boat this is. */
  goHome() {
    const h = homeSpot();
    this.floorLevel = h.floor;
    this.localPos.set(...h.pos);
    this.yaw = 0;
    this.pitch = -0.04;
    this.velY = 0;
    this.onGround = true;
    this._camY = null;
    this.wander.queue = []; this.wander.spot = null; this.wander.state = 'pause'; this.wander.pauseTimer = 1;
  }

  exitSwimming() {
    if (this.mode !== 'swimming') return false;
    this.mode = 'inside';
    this.floorLevel = 1;
    this.localPos.set(...boardSpot());
    this.tank.group.add(this.rig);
    this.yaw = 0;
    this.pitch = 0;
    this.velY = 0;
    this.onGround = true;
    this.sound.playLadderClank();
    this.ensureUnstuck();
    return true;
  }

  enterTurret() {
    this.mode = 'turret';
    this.turretZoomed = false;
    this.pistolMesh.visible = false;
    this.handGroup.visible = false;
    this.sound.playUI();
  }

  leaveTurret() {
    this.mode = 'inside';
    this.floorLevel = 2;
    this.localPos.set(-1.4, ROOF_Y, 0.2);
    this.ensureUnstuck();
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
    this.sound.playUI();
  }

  exitToOutside(theme) {
    if (!this.tank.isStopped() || this.tank.floating) return false; // r11: no stepping out at sea
    this.mode = 'outside';
    // Place player just behind the rear boarding steps in world space
    const spawnLocal = new THREE.Vector3(0, 0, HULL.sternZ + 1.4);
    this.worldPos.copy(spawnLocal);
    this.tank.group.localToWorld(this.worldPos);
    this.worldPos.y = this.route.getHeight(this.worldPos.x, this.worldPos.z, theme);

    this.scene.add(this.rig);
    this.yaw = this.tank.headingRad + Math.PI; // facing away from back of tank
    this.pitch = 0;
    this.velY = 0;
    this.onGround = true;
    this.pistolMesh.visible = true;
    this.mugMesh.visible = false;
    this.toolMesh.visible = false;
    this.handGroup.visible = true;
    this.heldItem = 'pistol';
    this.sound.playDoor();
    return true;
  }

  boardTank() {
    this.mode = 'inside';
    this.floorLevel = 1;
    this.localPos.set(...boardSpot());
    this.tank.group.add(this.rig);
    this.yaw = 0; // looking forward into the tank
    this.pitch = 0;
    this.velY = 0;
    this.onGround = true;
    this.pistolMesh.visible = false;
    this.handGroup.visible = false;
    this.heldItem = 'none';
    this.sound.playDoor();
  }

  // r12: from the ground, climb the right-rear side ladder straight onto the roof deck
  climbToRoofFromOutside() {
    this.mode = 'inside';
    this.floorLevel = 2;
    this.localPos.set(1.4, ROOF_Y, 4.9);
    this.tank.group.add(this.rig);
    this.yaw = Math.PI / 2;
    this.pitch = 0;
    this.velY = 0;
    this.onGround = true;
    this.pistolMesh.visible = false;
    this.handGroup.visible = false;
    this.heldItem = 'none';
    this.sound.playLadderClank();
    this.ensureUnstuck();
  }

  // r12: from the roof deck, climb down the side ladder to the ground (tank stopped, on land)
  climbDownSideLadder(theme) {
    if (!this.tank.isStopped() || this.tank.floating) return false;
    const ok = this.exitToOutside(theme);
    if (!ok) return false;
    const p = new THREE.Vector3(HULL.halfX + 1.2, 0, 3.78);
    this.tank.group.localToWorld(p);
    this.worldPos.set(p.x, this.route.getHeight(p.x, p.z, theme), p.z);
    this.yaw = this.tank.headingRad - Math.PI / 2;
    this.sound.playLadderClank();
    return true;
  }

  isOnRoof() {
    return this.mode === 'inside' && this.floorLevel === 2 && this.localPos.z > 2.4;
  }

  getWorldPosition(target = new THREE.Vector3()) {
    if (this.mode === 'outside' || this.mode === 'swimming') {
      return target.copy(this.worldPos);
    }
    if (this.mode === 'turret') {
      return this.tank.getTurretEyeWorld(target);
    }
    target.copy(this.localPos);
    this.tank.group.localToWorld(target);
    return target;
  }

  getEyeWorldPosition(target = new THREE.Vector3()) {
    this.camera.getWorldPosition(target);
    return target;
  }

  getLookDirectionWorld(target = new THREE.Vector3()) {
    this.camera.getWorldDirection(target);
    return target;
  }

  getRoomId() { return this.mode === 'inside' ? roomAt(this.localPos.x, this.localPos.z, this.floorLevel) : null; }

  getRoomName() {
    if (this.mode === 'swimming') return 'Swimming (Open Sea)';
    const id = roomAt(this.localPos.x, this.localPos.z, this.floorLevel);
    if (id === 'bridge' && this.localPos.z > 2.2) return 'Flybridge Sun Deck';
    if (id === 'saloon' && this.localPos.z < -1.3) return this.localPos.x < 0.2 ? 'Galley' : 'Indoor Helm';
    if (id === 'hallway' && this.localPos.x < LOW.corrX0) return 'Reading Nook (Below Deck)';
    return roomName(id);
  }

  _getStairState(x, z, curFloor) {
    for (const s of STAIRCASES) {
      if (curFloor !== s.fromFloor && curFloor !== s.toFloor) continue;
      if (s.id === 'mainToBridge' && this.interior.doors.door_bridge_hatch && !this.interior.doors.door_bridge_hatch.open) {
        continue; // Closed weatherproof hatch blocks bridge stairs
      }
      if (s.axis === 'x') {
        if (z < s.minZ || z > s.maxZ) continue;
        const xMin = Math.min(s.xBottom, s.xTop);
        const xMax = Math.max(s.xBottom, s.xTop);
        if (x < xMin || x > xMax) continue;
        const t = THREE.MathUtils.clamp((x - s.xBottom) / (s.xTop - s.xBottom), 0, 1);
        return { stair: s, t, y: THREE.MathUtils.lerp(s.yBottom, s.yTop, t) };
      }
      if (x < s.minX || x > s.maxX) continue;
      const zMin = Math.min(s.zBottom, s.zTop);
      const zMax = Math.max(s.zBottom, s.zTop);
      if (z < zMin || z > zMax) continue;
      const t = THREE.MathUtils.clamp((z - s.zBottom) / (s.zTop - s.zBottom), 0, 1);
      return { stair: s, t, y: THREE.MathUtils.lerp(s.yBottom, s.yTop, t) };
    }
    return null;
  }

  update(dt, theme, isPaused, weather = null) {
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.reloadTimer > 0) this.reloadTimer = Math.max(0, this.reloadTimer - dt);
    this.lookSwayX *= Math.max(0, 1 - dt * 9);
    this.lookSwayY *= Math.max(0, 1 - dt * 9);
    this.landDip *= Math.max(0, 1 - dt * 10);
    this.turretRecoil *= Math.max(0, 1 - dt * 14);
    this.cameraShake *= Math.max(0, 1 - dt * 6.5);
    if (this.interactSwing > 0) {
      this.interactSwing = Math.max(0, this.interactSwing - dt * 1.4);
      if (this.interactSwing <= 0 && this.mode === 'inside') {
        this.handGroup.visible = false;
        this.mugMesh.visible = false;
        this.toolMesh.visible = false;
      }
    }

    // Smooth FOV update (turret zoom vs sprint FOV kick vs normal)
    const sprintBoost = this.isSprinting && this.mode !== 'turret' ? 6.0 : 0.0;
    const targetFov = this.mode === 'turret' ? (this.turretZoomed ? 26 : 54) : this.baseFov + sprintBoost;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 10);
      this.camera.updateProjectionMatrix();
    }

    if (isPaused) return;
    this.pleasant = isPleasantWeather(weather);

    // r27d: Handle transition into & out of outside/chaseView
    if (this.chaseView) {
      if (!this._wasChaseView) {
        this._wasChaseView = true;
        if (this.mode === 'inside' && this.rest) {
          this.standUp();
        }
        this.wander.queue = [];
        this.wander.state = 'idle';
        this.wander.pauseTimer = 0.25;
        this.wander.stuckTimer = 0;
        this.wander.lastPos.copy(this.localPos);
      }
      if (this.mode === 'inside') {
        this._updateOutsideWander(dt);
      } else {
        this.avatarGroup.visible = false;
      }
      return;
    } else if (this._wasChaseView) {
      // Returning to first-person control: instant control right from wherever the character is!
      this._wasChaseView = false;
      this.avatarGroup.visible = false;
      this.wander.queue = [];
      this.wander.state = 'idle';
      if (this.mode === 'inside') {
        this.ensureUnstuck();
      }
    }

    if (this.mode === 'turret') {
      this.tank.turretYawGroup.rotation.y = this.turretYaw;
      this.tank.turretPitchGroup.rotation.x = this.turretPitch + this.turretRecoil * 0.5;

      // Place rig at turret sight inside tank.group
      this.tank.group.add(this.rig);
      const worldEye = this._tmpVec1.set(0, 0.48, -0.35);
      // Transform from turretPitchGroup to tank.group
      this.tank.group.updateMatrixWorld(true);
      this.tank.turretPitchGroup.localToWorld(worldEye);
      this.tank.group.worldToLocal(worldEye);
      this.rig.position.copy(worldEye);
      this.rig.rotation.order = 'YXZ';
      this.rig.rotation.set(this.turretPitch + this.turretRecoil * 0.4, this.turretYaw, 0);
      this.camera.position.set(0, 0, this.turretRecoil * 0.45);
      this.camera.rotation.set(0, 0, 0);
      return;
    }

    // Gather movement input (keyboard + touch joystick)
    let moveForward = 0;
    let moveRight = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveForward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveForward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveRight -= 1;

    moveForward += -this.touchMoveY;
    moveRight += this.touchMoveX;

    const mag = Math.hypot(moveForward, moveRight);
    if (mag > 1) {
      moveForward /= mag;
      moveRight /= mag;
    }

    this.crouching = this.keys.has('ControlLeft') || this.keys.has('ControlRight') || this.keys.has('KeyC');
    const movingNow = mag > 0.08;
    const touchSprint = this.mode === 'outside' && Math.hypot(this.touchMoveX, this.touchMoveY) > 0.96;
    const sprinting = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || touchSprint) && !this.crouching && movingNow;
    this.isSprinting = sprinting;
    const baseSpeed = this.mode === 'outside' ? 3.8 : 2.65;
    const speed = baseSpeed * (sprinting ? 1.5 : this.crouching ? 0.55 : 1.0);

    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    // r30: ease in and out of a walk instead of starting and stopping dead
    const ease = 1 - Math.exp(-dt * (movingNow ? 11 : 14));
    this.velF += (moveForward * speed - this.velF) * ease;
    this.velR += (moveRight * speed - this.velR) * ease;
    if (!movingNow && Math.hypot(this.velF, this.velR) < 0.03) this.velF = this.velR = 0;
    const dx = (-sinY * this.velF + cosY * this.velR) * dt;
    const dz = (-cosY * this.velF - sinY * this.velR) * dt;
    this.gait += (Math.min(1.5, Math.hypot(this.velF, this.velR) / baseSpeed) - this.gait) * Math.min(1, dt * 10);
    this.bobPhase += Math.hypot(this.velF, this.velR) * dt * (this.mode === 'outside' ? 2.4 : 2.95);
    this.leanR += (this.velR / baseSpeed - this.leanR) * Math.min(1, dt * 8);

    if (movingNow) {
      this.stepAccum += dt * (sprinting ? 2.4 : 1.7);
      if (this.stepAccum >= 1) {
        this.stepAccum = 0;
        this.sound.playFootstep(this.mode === 'outside');
      }
    }

    this._eyeH += ((this.crouching ? 1.02 : 1.48) - this._eyeH) * Math.min(1, dt * 11);
    const eyeHeight = this._eyeH;
    const prevGround = this.onGround;

    // Resting (sitting on the driver's sofa, or sitting / lying in bed): stay put, free mouse-look, any move key stands up
    if (this.mode === 'inside' && this.rest) {
      if (movingNow || this.keys.has('Space')) {
        this.standUp();
      } else {
        const r = this.rest;
        const tsf = this.tank.speed / 4.4704;
        const sb = this.tank._airSuspBlend ?? (this.tank.airSuspension ? 1 : 0);
        const vibScale = 1 - 0.9 * sb;
        const tt = performance.now() * 0.001;
        const breathe = r.kind === 'bedLie' ? Math.sin(tt * 1.3) * 0.006 : Math.sin(tt * 1.6) * 0.004;
        this.rig.position.set(
          r.x + Math.sin(tt * 21) * tsf * 0.004 * vibScale,
          r.eyeY + breathe + Math.cos(tt * 17) * tsf * 0.004 * vibScale,
          r.z
        );
        this.rig.rotation.order = 'YXZ';
        this.rig.rotation.set(this.pitch, this.yaw, 0);
        this.camera.position.set(0, 0, 0);
        this.camera.rotation.set(0, 0, 0);
        this._applyCamBlend(dt);
        return;
      }
    }

    if (this.mode === 'inside') {
      // Move horizontally first with AABB collision slide, then compute walkable stair elevation
      const radius = INSIDE_PLAYER_RADIUS;
      this._moveInsideWithCollisions(dx, 0, radius);
      this._moveInsideWithCollisions(0, dz, radius);

      // r26 (owner #17): unstuck safety — if player remains inside a collider for > 1 s, push to nearest free floor point
      const stuckOverlap = this._getInsideOverlap(this.localPos.x, this.localPos.z, this.localPos.y, radius);
      if (stuckOverlap > 0.0001) {
        this._stuckInColliderTimer += dt;
        if (this._stuckInColliderTimer >= 1.0) {
          this.ensureUnstuck();
          this._stuckInColliderTimer = 0;
        }
      } else {
        this._stuckInColliderTimer = 0;
      }

      const stair = this._getStairState(this.localPos.x, this.localPos.z, this.floorLevel);
      if (stair) {
        this.floorLevel = stair.t >= 0.5 ? stair.stair.toFloor : stair.stair.fromFloor;
      }
      const sloop = isSloop(), floorY = stair ? stair.y : floorYAt(this.localPos.x, this.localPos.z, this.floorLevel);
      const deckEye = this.floorLevel === 0 && !stair ? Math.min(eyeHeight, 1.38) : eyeHeight;
      const hatchD = this.interior.doors.door_cockpit;
      const maxHeadY = sloop
        ? (stair ? (hatchD && !hatchD.open ? 2.3 : Infinity) : ceilingAt(this.localPos.x, this.localPos.z, this.floorLevel))
        : stair
        ? (stair.stair.toFloor === 2 ? Infinity : ROOF_Y - 0.24)
        : (this.floorLevel === 0 ? UPPER_FLOOR_Y - 0.24 : this.floorLevel === 1 ? ROOF_Y - 0.24 : Infinity);

      if ((stair || (sloop && this.onGround && Math.abs(this.localPos.y - floorY) < 0.5)) && (this.onGround || this.localPos.y <= floorY + 0.35)) {
        // Smooth stair walk up & down without floating or ceiling clipping
        this.localPos.y = floorY;
        this.velY = 0;
        this.onGround = true;
      } else {
        // Gravity & small jump with ceiling collision
        this.velY -= 11.5 * dt;
        this.localPos.y += this.velY * dt;
        const maxLocalY = maxHeadY - deckEye;
        if (this.localPos.y > maxLocalY) {
          this.localPos.y = maxLocalY;
          if (this.velY > 0) this.velY = 0;
        }
        if (this.localPos.y <= floorY) {
          if (!prevGround && this.velY < -1.2) {
            this.landDip = Math.min(0.14, Math.abs(this.velY) * 0.032);
          }
          this.localPos.y = floorY;
          this.velY = 0;
          this.onGround = true;
        }
      }

      // Engine vibration, head bob (figure-8), slight look lag/sway & landing dip
      const sb = this.tank._airSuspBlend ?? (this.tank.airSuspension ? 1 : 0);
      const vibScale = 1 - 0.9 * sb;    // 10% engine vibration & speed roll when air suspension ON
      const shakeScale = 1 - 0.75 * sb; // 25% storm/debris/hail cameraShake when inside tank with air suspension ON
      const tankSpeedFrac = this.tank.speed / 4.4704;
      const t = performance.now() * 0.001;
      const bobAmp = sprinting ? 0.044 : 0.028;
      const vibX = Math.sin(t * 21) * tankSpeedFrac * 0.0055 * vibScale + Math.cos(this.bobPhase) * 0.013 * Math.min(1, this.gait);
      const vibY =
        Math.cos(t * 17) * tankSpeedFrac * 0.005 * vibScale +
        Math.sin(this.bobPhase * 2) * bobAmp * 0.8 * Math.min(1, this.gait) -
        this.landDip;
      const swayRoll = -this.leanR * 0.012 + Math.cos(this.bobPhase) * 0.0022 * this.gait + this.lookSwayX * 0.25 + Math.sin(t * 6.5) * tankSpeedFrac * 0.003 * vibScale;

      const effShake = this.cameraShake * shakeScale;
      const shakeX = effShake > 0.002 ? (Math.random() - 0.5) * effShake : 0;
      const shakeY = effShake > 0.002 ? (Math.random() - 0.5) * effShake : 0;
      const shakeRoll = effShake > 0.002 ? (Math.random() - 0.5) * effShake * 0.45 : 0;
      // Height follows the feet softly, so stairs, steps and landings do not jolt the view
      const wantY = this.localPos.y + deckEye;
      if (this._camY == null || Math.abs(wantY - this._camY) > 0.6) this._camY = wantY; else this._camY += (wantY - this._camY) * (1 - Math.exp(-dt * 16));
      const eyeYClamped = Math.min(this._camY + vibY + shakeY, maxHeadY);
      // r27 (owner #5): Clamp camera X/Z strictly inside hull walls (>= 0.18m clearance) so camera NEVER clips through walls!
      const fl = this.floorLevel, hxCam = (fl === 0 ? LOW.halfX : fl === 1 ? deckHalfX(this.localPos.z) : FLY.halfX) - 0.18;
      const camX = THREE.MathUtils.clamp(this.localPos.x + vibX + shakeX, -hxCam, hxCam);
      const camZ = THREE.MathUtils.clamp(this.localPos.z, (fl === 0 ? LOW.z0 : fl === 1 ? DECK.foreZ : FLY.z0) + 0.18, (fl === 0 ? LOW.z1 : fl === 1 ? DECK.aftZ : FLY.z1) - 0.18);
      this.rig.position.set(camX, eyeYClamped, camZ);
      this.rig.rotation.order = 'YXZ';
      this.rig.rotation.set(this.pitch - this.landDip * 0.25, this.yaw, swayRoll + shakeRoll);
      this.camera.position.set(0, 0, 0);
      this.camera.rotation.set(0, 0, 0);
      this._applyCamBlend(dt);
    } else if (this.mode === 'swimming') {
      // r27 (owner #12): Swimming in the ocean around the stopped boat!
      const swimSpd = (sprinting ? 3.4 : 2.15) * dt;
      const sdx = (-sinY * moveForward + cosY * moveRight) * swimSpd;
      const sdz = (-cosY * moveForward - sinY * moveRight) * swimSpd;
      const nextX = this.worldPos.x + sdx;
      const nextZ = this.worldPos.z + sdz;

      // Prevent swimming inside the boat's hull footprint
      const testLocal = this._tmpVec1.set(nextX, 1.5, nextZ);
      this.tank.group.worldToLocal(testLocal);
      const hitsHull = Math.abs(testLocal.x) < (isSloop() ? SL.half(THREE.MathUtils.clamp(testLocal.z, isKetch() ? -4.2 : -7.5, isKetch() ? 4.2 : 7.6), 1.2) : HULL.halfX) + 0.4 && testLocal.z > HULL.bowZ - 0.6 && testLocal.z < HULL.sternZ + 0.35;
      if (!hitsHull) {
        this.worldPos.x = nextX;
        this.worldPos.z = nextZ;
      }

      // Keep swimmer within 48m of boat
      const dBoat = Math.hypot(this.worldPos.x - this.tank.group.position.x, this.worldPos.z - this.tank.group.position.z);
      if (dBoat > 48) {
        const pull = 48 / dBoat;
        this.worldPos.x = this.tank.group.position.x + (this.worldPos.x - this.tank.group.position.x) * pull;
        this.worldPos.z = this.tank.group.position.z + (this.worldPos.z - this.tank.group.position.z) * pull;
      }

      const t = performance.now() * 0.001;
      const waveY = this.tank.ocean ? this.tank.ocean.sample(this.worldPos.x, this.worldPos.z).y : 0.42;
      const strokeBob = Math.sin(t * (movingNow ? 4.8 : 2.1)) * (movingNow ? 0.09 : 0.045);
      this.worldPos.y = waveY;
      this.rig.position.set(this.worldPos.x, waveY + 0.34 + strokeBob, this.worldPos.z);
      this.rig.rotation.order = 'YXZ';
      this.rig.rotation.set(this.pitch, this.yaw, -moveRight * 0.04 + Math.sin(t * 2.4) * 0.015);
      this.camera.position.set(0, 0, 0);
      this.camera.rotation.set(0, 0, 0);
    } else if (this.mode === 'outside') {
      // World-space walking outside + Cat 3+ hurricane / extreme storm wind push!
      let windPushX = 0;
      let windPushZ = 0;
      if (weather && weather.windMph >= 95 && weather.phase !== 'eye' && weather.phase !== 'aftermath') {
        const pushScale = Math.min(3.8, (weather.windMph - 80) * 0.045);
        const wLen = Math.hypot(weather.windVec.x, weather.windVec.z) || 1;
        windPushX = (weather.windVec.x / wLen) * pushScale * dt;
        windPushZ = (weather.windVec.z / wLen) * pushScale * dt;
      }
      const nextX = this.worldPos.x + dx + windPushX;
      const nextZ = this.worldPos.z + dz + windPushZ;

      // Prevent walking inside tank exterior bounding box
      const testLocal = this._tmpVec1.set(nextX, this.worldPos.y + 1, nextZ);
      this.tank.group.worldToLocal(testLocal);
      const hitsTank =
        Math.abs(testLocal.x) < HULL.halfX + 0.3 && testLocal.z > HULL.bowZ && testLocal.z < HULL.sternZ;

      if (!hitsTank) {
        this.worldPos.x = nextX;
        this.worldPos.z = nextZ;
      }

      // Limit wander radius to 90m from tank so player doesn't get lost past chunks
      const distFromTank = Math.hypot(
        this.worldPos.x - this.tank.group.position.x,
        this.worldPos.z - this.tank.group.position.z
      );
      if (distFromTank > 88) {
        const pull = 88 / distFromTank;
        this.worldPos.x = this.tank.group.position.x + (this.worldPos.x - this.tank.group.position.x) * pull;
        this.worldPos.z = this.tank.group.position.z + (this.worldPos.z - this.tank.group.position.z) * pull;
      }

      const groundY = this.route.getHeight(this.worldPos.x, this.worldPos.z, theme);
      this.velY -= 12.0 * dt;
      this.worldPos.y += this.velY * dt;
      if (this.worldPos.y <= groundY) {
        if (!prevGround && this.velY < -1.2) {
          this.landDip = Math.min(0.16, Math.abs(this.velY) * 0.034);
        }
        this.worldPos.y = groundY;
        this.velY = 0;
        this.onGround = true;
      }

      const bobAmp = sprinting ? 0.062 : 0.042;
      const bobY = Math.sin(this.bobPhase * 2) * bobAmp * Math.min(1, this.gait) - this.landDip;
      const swayRoll = -this.leanR * 0.015 + this.lookSwayX * 0.28;
      const shakeX = this.cameraShake > 0.002 ? (Math.random() - 0.5) * this.cameraShake : 0;
      const shakeY = this.cameraShake > 0.002 ? (Math.random() - 0.5) * this.cameraShake : 0;
      this.rig.position.set(this.worldPos.x + shakeX, this.worldPos.y + eyeHeight + bobY + shakeY, this.worldPos.z);
      this.rig.rotation.order = 'YXZ';
      this.rig.rotation.set(this.pitch - this.landDip * 0.25, this.yaw, swayRoll);
      this.camera.position.set(0, 0, 0);
      this.camera.rotation.set(0, 0, 0);
    }

    // Animate first-person hand / held item sway & interact swing
    if (this.handGroup.visible) {
      const arm = this.handGroup.userData.rightArm;
      const swingSin = Math.sin(this.interactSwing * Math.PI);
      const bob = Math.sin(this.bobPhase * 2) * 0.012 * this.gait;
      const bobX = Math.cos(this.bobPhase) * 0.010 * this.gait;
      arm.position.set(
        0.27 + this.lookSwayX * 0.45 + bobX,
        -0.27 + this.lookSwayY * 0.45 + bob + swingSin * 0.06,
        -0.38 - swingSin * 0.08 + this.turretRecoil * 0.5
      );
      arm.rotation.set(swingSin * 0.35 + this.turretRecoil * 1.4, this.lookSwayX * 0.8, -swingSin * 0.18);
    }
  }

  _getInsideOverlap(x, z, py, radius) {
    return this._getInsideOverlapForFloor(x, z, py, this.floorLevel, radius);
  }

  _getInsideOverlapForFloor(x, z, py, floorLevel, radius) {
    const stair = this._getStairState(x, z, floorLevel);
    const effFloor = stair ? (stair.t >= 0.5 ? stair.stair.toFloor : stair.stair.fromFloor) : floorLevel;
    const effPy = stair ? stair.y : py;
    const pTop = effPy + (isSloop() ? 1.5 : 1.55);
    let overlap = boundsOverlap(x, z, effFloor, radius);

    for (const c of this.interior.colliders) {
      if (!c.active || (this._openDoors && this._openDoors.has(c))) continue;
      if (pTop <= c.minY || effPy >= c.maxY - 0.1) continue;
      const ox = Math.min(x + radius - c.minX, c.maxX - (x - radius));
      const oz = Math.min(z + radius - c.minZ, c.maxZ - (z - radius));
      if (ox > 0 && oz > 0) overlap += Math.min(ox, oz);
    }
    return overlap;
  }

  _planFloorPath(fromX, fromZ, toX, toZ, floor) {
    const step = 0.15;
    const hx = floor === 0 ? LOW.halfX : floor === 1 ? DECK.halfX : FLY.halfX;
    const minX = -hx, maxX = hx;
    const minZ = floor === 0 ? LOW.z0 : floor === 1 ? DECK.foreZ : FLY.z0;
    const maxZ = floor === 0 ? LOW.z1 : floor === 1 ? DECK.aftZ : FLY.z1;
    const nx = Math.round((maxX - minX) / step) + 1;
    const nz = Math.round((maxZ - minZ) / step) + 1;
    const toIdx = (x, z) => [
      THREE.MathUtils.clamp(Math.round((x - minX) / step), 0, nx - 1),
      THREE.MathUtils.clamp(Math.round((z - minZ) / step), 0, nz - 1),
    ];
    const fy = floorY_(floor), sloop = isSloop();
    const isFree = (i, j) => {
      const cx = minX + i * step;
      const cz = minZ + j * step;
      if (this._getStairState(cx, cz, floor) !== null) return false;
      return this._getInsideOverlapForFloor(cx, cz, sloop ? floorYAt(cx, cz, floor) : fy, floor, INSIDE_PLAYER_RADIUS) <= 0.0001;
    };

    const nearestFree = (x, z) => {
      const [si, sj] = toIdx(x, z);
      if (isFree(si, sj)) return [si, sj];
      let best = null, bestD = 1e9;
      for (let r = 1; r <= 5; r++) {
        for (let di = -r; di <= r; di++) {
          for (let dj = -r; dj <= r; dj++) {
            const ci = si + di, cj = sj + dj;
            if (ci < 0 || cj < 0 || ci >= nx || cj >= nz) continue;
            if (isFree(ci, cj)) {
              const d = di * di + dj * dj;
              if (d < bestD) { bestD = d; best = [ci, cj]; }
            }
          }
        }
        if (best) return best;
      }
      return null;
    };

    const start = nearestFree(fromX, fromZ);
    const goal = nearestFree(toX, toZ);
    if (!start || !goal) return null;

    const key = (i, j) => i * nz + j;
    const total = nx * nz;
    const visited = new Uint8Array(total);
    const parent = new Int32Array(total).fill(-1);
    const q = new Int32Array(total);
    let head = 0, tail = 0;
    const startK = key(start[0], start[1]);
    const goalK = key(goal[0], goal[1]);
    visited[startK] = 1;
    q[tail++] = startK;

    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    let found = false;
    while (head < tail) {
      const cur = q[head++];
      if (cur === goalK) { found = true; break; }
      const ci = Math.floor(cur / nz);
      const cj = cur % nz;
      for (const [di, dj] of dirs) {
        const ni = ci + di, nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= nx || nj >= nz) continue;
        const nk = key(ni, nj);
        if (visited[nk]) continue;
        if (!isFree(ni, nj)) continue;
        visited[nk] = 1;
        parent[nk] = cur;
        q[tail++] = nk;
      }
    }
    if (!found) return null;

    const raw = [];
    for (let k = goalK; k !== -1; k = parent[k]) {
      const ci = Math.floor(k / nz);
      const cj = k % nz;
      raw.push({ x: minX + ci * step, z: minZ + cj * step, floor });
    }
    raw.reverse();
    if (raw.length > 0) {
      const ti = toIdx(toX, toZ);
      if (isFree(ti[0], ti[1]) && this._getInsideOverlapForFloor(toX, toZ, sloop ? floorYAt(toX, toZ, floor) : fy, floor, INSIDE_PLAYER_RADIUS) <= 0.0001) {
        raw[raw.length - 1].x = toX;
        raw[raw.length - 1].z = toZ;
      }
    }
    // Simplify collinear intermediate points
    const pts = [];
    for (let i = 0; i < raw.length; i++) {
      if (i === 0 || i === raw.length - 1) {
        pts.push(raw[i]);
      } else {
        const a = raw[i - 1], b = raw[i], c = raw[i + 1];
        const dx1 = Math.sign(b.x - a.x), dz1 = Math.sign(b.z - a.z);
        const dx2 = Math.sign(c.x - b.x), dz2 = Math.sign(c.z - b.z);
        if (dx1 !== dx2 || dz1 !== dz2) pts.push(b);
      }
    }
    return pts;
  }

  // Doors the survivor may open on the way (never the swim gate or the bridge hatch)
  _walkableDoors() {
    return Object.entries(this.interior.doors).filter(([n]) => n !== 'door_swim_gate' && n !== 'door_bridge_hatch').map(([name, d]) => ({ name, d }));
  }

  _buildMultiFloorPath(targetSpot) {
    this._openDoors = new Set(this._walkableDoors().map((o) => o.d.collider));
    try { return this._buildPath(targetSpot); } finally { this._openDoors = null; }
  }

  _buildPath(targetSpot) {
    const hatch = this.interior.doors.door_bridge_hatch;
    const hatchOpen = !hatch || hatch.open;
    if (targetSpot.floor === 2 && !hatchOpen) return null;

    const segments = [];
    let curF = this.floorLevel;
    let curX = this.localPos.x;
    let curZ = this.localPos.z;

    const appendFloorWalk = (tx, tz, f) => {
      const seg = this._planFloorPath(curX, curZ, tx, tz, f);
      if (!seg) return false;
      for (const p of seg) segments.push(p);
      curX = tx;
      curZ = tz;
      return true;
    };

    // Navigate floor-by-floor via the real staircases
    while (curF !== targetSpot.floor) {
      const up = targetSpot.floor > curF, s = STAIRCASES[(up ? curF : curF - 1)];
      if (s.toFloor === 2 && !hatchOpen) return null;
      const sx = (s.minX + s.maxX) / 2, dir = Math.sign(s.zTop - s.zBottom);
      const bottom = { x: sx, z: s.zBottom - dir * 0.3 }, top = { x: sx, z: s.zTop + dir * 0.3 };
      const from = up ? bottom : top, to = up ? top : bottom;
      if (s) {
        if (!appendFloorWalk(from.x, from.z, curF)) return null;
        curF = up ? s.toFloor : s.fromFloor;
        segments.push({ x: to.x, z: to.z, floor: curF, isStair: true });
        curX = to.x; curZ = to.z;
      } else {
        return null;
      }
    }

    if (!appendFloorWalk(targetSpot.x, targetSpot.z, targetSpot.floor)) return null;
    return segments;
  }

  _pickWanderTarget() {
    const hatchOpen = !this.interior.doors.door_bridge_hatch || this.interior.doors.door_bridge_hatch.open;
    const recent = this.wander.visitedIds.slice(-3);
    const all = spots_(), candidates = all.filter((s) => {
      if (s.floor === 2 && !hatchOpen) return false;
      if (!this.pleasant && !s.indoor) return false;
      if (recent.includes(s.id)) return false;
      const d = Math.hypot(s.x - this.localPos.x, s.z - this.localPos.z) + Math.abs(s.floor - this.floorLevel) * 2.5;
      return d > 1.2;
    });
    const pool = candidates.length ? candidates : all.filter((s) => (s.floor !== 2 || hatchOpen) && (this.pleasant || s.indoor));
    // Shuffle candidates and pick the first one with a valid collision-free path
    const mix = (l) => [...l].sort(() => Math.random() - 0.5), shuffled = [...mix(pool), ...mix(all.filter((s) => !pool.includes(s) && s !== this.wander.spot && (s.floor !== 2 || hatchOpen) && (this.pleasant || s.indoor)))]; // nearer spots as a fallback, so nobody stands frozen
    for (const spot of shuffled) {
      const path = this._buildMultiFloorPath(spot);
      if (path && path.length > 0) {
        this.wander.spot = spot;
        this.wander.queue = path;
        this.wander.state = 'walk';
        this.wander.stuckTimer = 0;
        this.wander.lastPos.copy(this.localPos);
        this.wander.visitedIds.push(spot.id);
        if (this.wander.visitedIds.length > 12) this.wander.visitedIds.shift();
        if (this.wander.onNewTarget) this.wander.onNewTarget(spot);
        return true;
      }
    }
    this.wander.state = 'pause';
    this.wander.pauseTimer = 1.5;
    return false;
  }

  _updateOutsideWander(dt) {
    this.avatarGroup.visible = true;
    const w = this.wander;
    const radius = INSIDE_PLAYER_RADIUS;

    // r29 (owner #3, #10): in rain, storms and hurricanes the survivor is never out on deck. If the weather turns, they come in and shut up the cabin.
    if (!this.pleasant) {
      const walkingOut = w.spot && !w.spot.indoor && w.state === 'walk';
      if (!isIndoorSpot(this.localPos.x, this.localPos.z, this.floorLevel) || walkingOut) {
        if (!isIndoorSpot(this.localPos.x, this.localPos.z, this.floorLevel)) {
          const h = homeSpot();
          this.floorLevel = h.floor;
          this.localPos.set(...h.pos);
          this.ensureUnstuck();
        }
        w.queue = []; w.spot = null; w.state = 'pause'; w.pauseTimer = 0.8;
      }
      for (const n of ['door_cockpit', 'door_foredeck', 'door_bridge_hatch']) if (this.interior.doors[n]?.open) this.interior.toggleDoor(n);
    }
    // Open the next door on the way
    if (w.state === 'walk' && w.queue.length) {
      for (const { name, d } of this._walkableDoors()) {
        if (d.open) continue;
        const c = d.collider, cx = (c.minX + c.maxX) / 2, cz = (c.minZ + c.maxZ) / 2;
        if (Math.abs(c.minY - floorY_(this.floorLevel)) > 0.8 || Math.hypot(cx - this.localPos.x, cz - this.localPos.z) > 1.0) continue;
        let ax = this.localPos.x, az = this.localPos.z;
        for (const q of w.queue.slice(0, 4)) {
          const L = (q.x - ax) ** 2 + (q.z - az) ** 2 || 1, k = THREE.MathUtils.clamp(((cx - ax) * (q.x - ax) + (cz - az) * (q.z - az)) / L, 0, 1);
          if (Math.hypot(ax + (q.x - ax) * k - cx, az + (q.z - az) * k - cz) < 0.5) { this.interior.toggleDoor(name); this.sound.playDoor(); break; }
          ax = q.x; az = q.z;
        }
      }
    }

    if (w.state === 'idle' || w.state === 'pause' || w.state === 'sit') {
      w.pauseTimer -= dt;
      if (w.spot && w.spot.lookYaw != null) {
        let diff = w.spot.lookYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * Math.min(1, dt * 3.5);
      }
      if (w.pauseTimer <= 0) {
        this._pickWanderTarget();
      }
    } else if (w.state === 'walk') {
      if (!w.queue.length) {
        const isSit = w.spot && w.spot.action === 'sit';
        w.state = isSit ? 'sit' : 'pause';
        w.pauseTimer = isSit ? 3.5 + Math.random() * 2.5 : 2.0 + Math.random() * 2.2;
      } else {
        const wp = w.queue[0];
        const dx = wp.x - this.localPos.x;
        const dz = wp.z - this.localPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.035) {
          w.queue.shift();
          w.stuckTimer = 0;
        } else {
          const speed = wp.isStair ? 1.15 : 1.32;
          const step = Math.min(dist, speed * dt);
          const mx = (dx / dist) * step;
          const mz = (dz / dist) * step;
          const prevX = this.localPos.x;
          const prevZ = this.localPos.z;
          this._moveInsideWithCollisions(mx, 0, radius);
          this._moveInsideWithCollisions(0, mz, radius);
          const moved = Math.hypot(this.localPos.x - prevX, this.localPos.z - prevZ);
          w.totalDist += moved;

          // Update stair elevation & floor level with the exact same player stair logic
          const stair = this._getStairState(this.localPos.x, this.localPos.z, this.floorLevel);
          if (stair) {
            this.floorLevel = stair.t >= 0.5 ? stair.stair.toFloor : stair.stair.fromFloor;
            this.localPos.y = stair.y;
          } else {
            this.localPos.y = floorYAt(this.localPos.x, this.localPos.z, this.floorLevel);
          }

          // Smooth yaw facing travel direction
          const targetYaw = Math.atan2(-dx, -dz);
          let diff = targetYaw - this.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.yaw += diff * Math.min(1, dt * 7.5);
          w.walkPhase += moved * PHASE_PER_METRE;
          w.climb = stair ? Math.sign(this.localPos.y - (w._lastY ?? this.localPos.y)) || w.climb || 0 : 0; w._lastY = this.localPos.y;

          // Anti-stuck recovery
          if (moved < 0.002 * Math.max(dt * 60, 1)) {
            w.stuckTimer += dt;
            if (w.stuckTimer > 1.2) {
              this.ensureUnstuck();
              w.queue = [];
              w.state = 'pause';
              w.pauseTimer = 0.6;
              w.stuckTimer = 0;
            }
          } else {
            w.stuckTimer = 0;
          }
        }
      }
    }

    // Keep floor height synced
    const stairNow = this._getStairState(this.localPos.x, this.localPos.z, this.floorLevel);
    if (stairNow) {
      this.localPos.y = stairNow.y;
    } else {
      this.localPos.y = floorYAt(this.localPos.x, this.localPos.z, this.floorLevel);
    }

    // Sync avatar transform & pose
    this.avatarGroup.position.set(this.localPos.x, this.localPos.y, this.localPos.z);
    this.avatarGroup.rotation.set(0, this.yaw, 0);
    animateAvatar(this.avatar, dt, { pose: w.state === 'walk' ? 'walk' : w.state === 'sit' ? 'sit' : 'stand', phase: w.walkPhase, climb: w.state === 'walk' ? w.climb || 0 : 0 });
  }

  /** Is this thing in the room you are standing in? Doors count from both sides. */
  _sameRoom(item, floor) {
    if (floor === 2 || item.type === 'door' || item.type === 'swim_gate') return true;
    if (!item._rooms) {
      item._rooms = new Set();
      for (const ox of [-0.12, 0, 0.12]) for (const oz of [-0.12, 0, 0.12]) item._rooms.add(roomAt(item.pos.x + ox, item.pos.z + oz, floor));
      item._roomKey = item.pos.clone();
    }
    const here = roomAt(this.localPos.x, this.localPos.z, floor);
    if (floor === 1) return item._rooms.has('saloon') === (here === 'saloon') || item._rooms.size > 1;
    return item._rooms.has(here);
  }

  /** Show the survivor's body for a moment, so mirrors reflect it (true), then hide it again (false). */
  showInMirror(on) {
    if (this.chaseView || this.mode !== 'inside') return;
    if (!on) { this.avatarGroup.visible = false; return; }
    const r = this.rest, now = performance.now() * 0.001, dt = Math.min(0.1, now - (this._mirT || now)); this._mirT = now;
    if (r && r.kind === 'bath') return;
    this.avatarGroup.visible = true;
    this.avatarGroup.position.set(this.localPos.x, this.localPos.y, this.localPos.z); this.avatarGroup.rotation.set(0, this.yaw, 0);
    animateAvatar(this.avatar, dt, { pose: r ? 'sit' : this.gait > 0.05 ? 'walk' : 'stand', pace: Math.min(1, this.gait), phase: this.bobPhase, look: this.pitch * 0.7 });
    this.avatarGroup.updateMatrixWorld(true);
  }

  ensureUnstuck() {
    if (this.mode !== 'inside') return;
    const floorY = floorYAt(this.localPos.x, this.localPos.z, this.floorLevel);
    if (!Number.isFinite(this.localPos.x) || !Number.isFinite(this.localPos.z)) {
      this.goHome();
      return;
    }
    this.localPos.y = Math.max(floorY, this.localPos.y);
    const radius = INSIDE_PLAYER_RADIUS;
    if (this._getInsideOverlap(this.localPos.x, this.localPos.z, floorY, radius) <= 0.0001) {
      return;
    }

    // Search outward in concentric rings for the nearest completely free spot
    const ox = this.localPos.x;
    const oz = this.localPos.z;
    for (let dist = 0.08; dist <= 3.4; dist += 0.08) {
      const steps = Math.max(12, Math.round(dist * 24));
      for (let i = 0; i < steps; i++) {
        const ang = (i / steps) * Math.PI * 2;
        const tx = ox + Math.cos(ang) * dist;
        const tz = oz + Math.sin(ang) * dist;
        const ty = isSloop() ? floorYAt(tx, tz, this.floorLevel) : floorY;
        if (this._getInsideOverlap(tx, tz, ty, radius) <= 0.0001) {
          this.localPos.set(tx, ty, tz);
          return;
        }
      }
    }

    // Fallback to guaranteed free walkway spot on current floor
    if (isSloop()) { if (this.floorLevel === 1) this.localPos.set(SL.wellSpot[0], UPPER_FLOOR_Y, SL.wellSpot[1]); else this.localPos.set(...homeSpot().pos); }
    else if (this.floorLevel === 2) this.localPos.set(-1.4, ROOF_Y, 0.2);
    else if (this.floorLevel === 1) this.localPos.set(...DEFAULT_SPAWN_LOCAL);
    else this.localPos.set(-0.45, LOWER_FLOOR_Y, 1.7);
  }

  _moveInsideWithCollisions(dx, dz, radius) {
    const nx = this.localPos.x + dx;
    const nz = this.localPos.z + dz;
    const py = this.localPos.y;

    const nextOverlap = this._getInsideOverlap(nx, nz, py, radius);
    if (nextOverlap <= 0.0001) {
      this.localPos.x = nx;
      this.localPos.z = nz;
      return;
    }

    // If currently overlapping an active collider or bound, allow any move that reduces
    // or maintains overlap (never freeze the player) and gently resolve penetration.
    const curOverlap = this._getInsideOverlap(this.localPos.x, this.localPos.z, py, radius);
    if (curOverlap > 0.0001) {
      if (nextOverlap <= curOverlap + 0.0001) {
        this.localPos.x = nx;
        this.localPos.z = nz;
      } else {
        this.ensureUnstuck();
      }
    }
  }

  // --- Rest poses across all 3 compact decks ---
  /** Glide the view from where it was to where it should be (sitting down, getting up). */
  _startCamBlend(time = 0.75) {
    const r = this.rig.rotation; this._blend = { t: 0, time, x: this.rig.position.x, y: this.rig.position.y, z: this.rig.position.z, pitch: r.x, yaw: r.y };
  }
  _applyCamBlend(dt) {
    const b = this._blend; if (!b) return;
    b.t += dt / b.time; if (b.t >= 1) { this._blend = null; return; }
    const k = b.t * b.t * b.t * (b.t * (b.t * 6 - 15) + 10), p = this.rig.position, r = this.rig.rotation;
    if (Math.hypot(p.x - b.x, p.z - b.z) > 3) { this._blend = null; return; } // moved somewhere else meanwhile
    let dy = r.y - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    p.set(b.x + (p.x - b.x) * k, b.y + (p.y - b.y) * k, b.z + (p.z - b.z) * k);
    r.set(b.pitch + (r.x - b.pitch) * k, r.y - dy * (1 - k), r.z * k);
  }

  startRest(kind) {
    if (this.mode !== 'inside') return false;
    const Y0 = LOWER_FLOOR_Y, Y1 = UPPER_FLOOR_Y, Y2 = ROOF_Y;
    const P = (x, z, eyeY, yaw, pitch, standX, standZ, floor) => ({ x, z, eyeY, yaw, pitch, standX, standZ, floor });
    const poses = {
      // Bridge
      seat:         P(0, -1.67, Y2 + 1.18, 0, -0.05, 0, -0.85, 2),
      bridgeBench:  P(2.95, -0.7, Y2 + 1.05, PI / 2, -0.04, 2.2, -0.7, 2),
      bridgeSofa:   P(1.75, 1.1, Y2 + 1.05, 0, -0.04, 1.75, 0.2, 2),
      roofChair:    P(0.6, 5.0, Y2 + 1.06, PI, -0.06, 0.6, 4.3, 2),
      roofLounger:  P(2.85, 3.5, Y2 + 0.92, PI, 0.12, 2.4, 2.3, 2),
      roofLounger2: P(1.95, 3.5, Y2 + 0.92, PI, 0.12, 1.2, 3.4, 2),
      hotTub:       P(-1.35, 5.15, Y2 + 0.98, 0, -0.04, -0.15, 4.2, 2),
      // Main deck
      tvSofa:       P(3.0, 1.15, Y1 + 1.10, PI * 0.88, -0.02, 1.5, 2.0, 1),
      lounge:       P(3.0, 1.15, Y1 + 1.10, PI * 0.88, -0.02, 1.5, 2.0, 1),
      dinette:      P(-3.05, -0.62, Y1 + 1.10, -PI / 2, -0.06, -1.6, -0.6, 1),
      helmSeat:     P(2.2, -2.92, Y1 + 1.24, 0, -0.03, 2.2, -2.1, 1),
      aftBench:     P(-1.75, 7.75, Y1 + 1.12, 0, -0.04, -1.4, 6.9, 1),
      patioLounge:  P(-3.7, 6.35, Y1 + 1.10, -PI / 2, -0.04, -2.9, 6.35, 1),
      foreSofaP:    P(-2.4, -6.1, Y1 + 1.08, -PI / 2, -0.03, -1.5, -6.1, 1),
      foreSofaS:    P(2.4, -6.1, Y1 + 1.08, PI / 2, -0.03, 1.5, -6.1, 1),
      sunPad:       P(0.62, -7.6, Y1 + 0.78, 0, 0.1, 0, -6.6, 1),
      // Below deck
      bedSit:       P(-3.86, -1.99, Y0 + 1.18, PI, -0.18, -3.03, -0.7, 0),
      bedLie:       P(-3.86, -2.12, Y0 + 0.88, PI, -0.06, -3.03, -0.7, 0),
      bedSit2:      P(1.75, -6.3, Y0 + 1.22, PI, -0.16, 0.5, -5.2, 0),
      bedLie2:      P(1.75, -6.42, Y0 + 0.94, PI, -0.05, 0.5, -5.2, 0),
      bath:         P(-4.0, 1.24, Y0 + 0.93, PI, -0.2, -3.25, 1.95, 0),
      suiteSofa:    P(-3.9, -4.85, Y0 + 1.10, -PI / 2, -0.03, -2.9, -4.4, 0),
      cinemaSofa:   P(2.83, 0.05, Y0 + 1.10, 0, 0.0, 2.8, -0.95, 0),
      nookBench:    P(-3.55, 3.95, Y0 + 1.10, -PI / 2, -0.04, -2.5, 3.6, 0),
    };
    if (isSloop()) Object.assign(poses, {
      seat:         P(0, 5.17, Y1 + 1.12, 0, -0.04, 0, 4.0, 1),
      sloopCockpitP: P(-0.62, 3.75, Y1 + 1.08, -PI / 2, -0.03, 0, 3.6, 1),
      sloopCockpitS: P(0.62, 3.75, Y1 + 1.08, PI / 2, -0.03, 0, 3.6, 1),
      sloopFore:    P(0.1, -5.6, SL.deckY(-5.6) + 0.62, 0, 0.14, 0.1, -5.6, 1),
      sloopTable:   P(-0.86, -0.1, Y0 + 1.2, -PI / 2, -0.12, 0.25, -0.1, 0),
      sloopSettee:  P(0.9, -1.0, Y0 + 1.2, PI / 2, -0.1, 0.25, -1.0, 0),
      bedSit:       P(0.2, -4.85, 1.72, PI, -0.14, 0.15, -2.95, 0),
      bedLie:       P(0.22, -5.0, 1.24, PI, 0.12, 0.15, -2.95, 0),
    });
    if (isKetch()) Object.assign(poses, {
      seat:         P(-0.6, 3.22, Y1 + 1.16, 0, -0.04, 0, 2.85, 1),
      sloopCockpitP: P(-0.6, 2.85, Y1 + 1.08, -PI / 2, -0.03, 0, 2.85, 1),
      sloopCockpitS: P(0.6, 2.95, Y1 + 1.08, PI / 2, -0.03, 0, 2.85, 1),
      sloopFore:    P(0.42, -3.05, SL.deckY(-3.05) + 0.6, 0, 0.16, 0.45, -2.95, 1),
      sloopTable:   P(-0.88, -0.35, Y0 + 1.2, -PI / 2, -0.12, 0.25, -0.35, 0),
      sloopSettee:  P(0.9, -0.75, Y0 + 1.2, PI / 2, -0.1, 0.25, -0.75, 0),
      bedSit:       P(0.2, -3.3, 1.74, PI, -0.14, 0.15, -2.0, 0),
      bedLie:       P(0.22, -3.45, 1.26, PI, 0.12, 0.15, -2.0, 0),
    });
    const p = poses[kind];
    if (!p) return false;
    this._startCamBlend(0.9);
    this.rest = { kind, ...p };
    this.yaw = p.yaw;
    this.pitch = p.pitch;
    this.velY = 0;
    this.floorLevel = p.floor || 0;
    this.localPos.set(p.x, floorYAt(p.x, p.z, p.floor || 0), p.z);
    if (this.interior.setRestBlanket) this.interior.setRestBlanket(kind === 'bedSit' || kind === 'bedLie');
    if (this.interior.setTvOn) this.interior.setTvOn(kind === 'tvSofa' || kind === 'cinemaSofa');
    return true;
  }

  standUp() {
    if (!this.rest) return;
    const r = this.rest;
    this._startCamBlend(0.6); this._camY = null; this.velF = this.velR = 0;
    this.rest = null;
    this.floorLevel = r.floor || 0;
    this.localPos.set(r.standX, floorYAt(r.standX, r.standZ, r.floor || 0), r.standZ);
    this.pitch = 0;
    if (this.interior.setRestBlanket) this.interior.setRestBlanket(false);
    if (this.interior.setTvOn) this.interior.setTvOn(false);
    this.ensureUnstuck();
  }

  getNearestInteractable(state, poiManager) {
    if (this.mode === 'turret') {
      return { type: 'leave_turret', prompt: 'E: Leave Turret  |  LMB: Fire  |  RMB: Zoom  |  R: Reload' };
    }

    if (this.mode === 'swimming') {
      const ladderPts = isSloop() ? [new THREE.Vector3(0, 1.1, HULL.sternZ + 0.2)] : [
        new THREE.Vector3(0.75, 1.1, HULL.sternZ + 0.2),
        new THREE.Vector3(-2.6, 1.1, HULL.sternZ),
        new THREE.Vector3(3.2, 1.1, HULL.sternZ),
      ];
      for (const lp of ladderPts) {
        this.tank.group.localToWorld(lp);
        if (Math.hypot(lp.x - this.worldPos.x, lp.z - this.worldPos.z) < 3.6) {
          return { type: 'climb_swim_ladder', prompt: 'E: Climb Boarding Ladder back onto Boat' };
        }
      }
      return null;
    }

    if (this.mode === 'outside') {
      // Check re-boarding tank at rear steps
      const rearDoorWorld = this._tmpVec1.set(0, 1.2, HULL.sternZ + 0.5);
      this.tank.group.localToWorld(rearDoorWorld);
      if (rearDoorWorld.distanceTo(this.worldPos) < 3.6) {
        return { type: 'board_tank', prompt: 'E: Board IRONHEARTH Tank' };
      }
      const sideLadderWorld = this._tmpVec1.set(HULL.halfX, 1.2, 3.78);
      this.tank.group.localToWorld(sideLadderWorld);
      if (sideLadderWorld.distanceTo(this.worldPos) < 2.6) {
        return { type: 'roof_side_up', prompt: 'E: Climb the side ladder to the roof' };
      }
      // Check nearby POI loot or trader
      const poiInt = poiManager.getNearbyInteractable(this.worldPos);
      if (poiInt) return poiInt;
      return null;
    }

    if (this.rest) {
      // r20: allow reaching the driver-side vintage cab radio while sitting in the driver's seat
      if (this.rest.kind === 'seat' || this.rest.kind === 'helmSeat') {
        const eyeLocal = this._tmpVec1.set(this.localPos.x, this.rest.eyeY, this.localPos.z);
        this._tmpEuler.set(this.pitch, this.yaw, 0, 'YXZ');
        const lookLocal = this._tmpVec2.set(0, 0, -1).applyEuler(this._tmpEuler);
        const toItem = this._tmpVec3;
        for (const item of this.interior.interactables) {
          if (item.type !== (this.rest.kind === 'seat' && !isSloop() ? 'cab_radio' : 'lever')) continue;
          const dist = eyeLocal.distanceTo(item.pos);
          if (dist > item.radius) continue;
          toItem.subVectors(item.pos, eyeLocal).normalize();
          if (lookLocal.dot(toItem) > 0.62) {
            const label = item.labelFn(state);
            if (label) return { ...item, prompt: label };
          }
        }
      }
      const prompts = {
        seat: 'Sitting in the open-air Captain\'s chair  |  E or W A S D: Stand up',
        bridgeBench: 'Relaxing on the open-air bridge lounging bench  |  E or W A S D: Stand up',
        tvSofa: 'Relaxing on the saloon sofa & watching TV  |  E or W A S D: Stand up',
        lounge: 'Relaxing on the saloon sofa  |  E or W A S D: Stand up',
        aftBench: 'Relaxing on the aft cockpit sofa  |  E or W A S D: Stand up',
        roofChair: 'Relaxing in the flybridge deck chair  |  E or W A S D: Stand up',
        roofLounger: 'Relaxing on the flybridge sun lounger  |  E or W A S D: Stand up',
        bedSit: 'Sitting up in Master Bedroom  |  E: Lie down  |  Z: Sleep 4h  |  W A S D: Get up',
        bedLie: 'Lying in Master Bedroom  |  E: Sit up  |  Z: Sleep 4h  |  W A S D: Get up',
        bridgeSofa: 'Relaxing on the bridge sofa  |  E or W A S D: Stand up',
        roofLounger2: 'Relaxing on the flybridge sun lounger  |  E or W A S D: Stand up',
        hotTub: 'Soaking in the hot tub  |  E or W A S D: Get out',
        bath: 'Soaking in a warm bath  |  E or W A S D: Get out',
        dinette: 'Sitting at the dinette by the window  |  E or W A S D: Stand up',
        helmSeat: 'At the indoor helm, out of the weather  |  Look at the throttle + E: Start / Stop  |  W A S D: Stand up',
        patioLounge: 'Relaxing in the aft deck lounge  |  E or W A S D: Stand up',
        foreSofaP: 'Relaxing in the foredeck lounge  |  E or W A S D: Stand up',
        foreSofaS: 'Relaxing in the foredeck lounge  |  E or W A S D: Stand up',
        sunPad: 'Sunbathing on the bow  |  E or W A S D: Get up',
        suiteSofa: 'Relaxing in the grand suite lounge  |  E or W A S D: Stand up',
        cinemaSofa: 'Watching a film in the entertainment room  |  E or W A S D: Stand up',
        nookBench: 'Curled up in the reading nook  |  E or W A S D: Stand up',
        bedSit2: 'Sitting up in Grand Suite  |  E: Lie down  |  Z: Sleep 4h  |  W A S D: Get up',
        bedLie2: 'Lying in Grand Suite  |  E: Sit up  |  Z: Sleep 4h  |  W A S D: Get up',
      };
      if (isSloop()) Object.assign(prompts, {
        seat: (isKetch() ? 'At the tiller' : 'At the wheel') + '  |  Look at the throttle + E: Start / Stop  |  W A S D: Stand up',
        sloopCockpitP: 'Relaxing in the cockpit  |  E or W A S D: Stand up', sloopCockpitS: 'Relaxing in the cockpit  |  E or W A S D: Stand up',
        sloopFore: 'Lying back under the sails  |  E or W A S D: Get up',
        sloopTable: 'Sitting at the saloon table  |  E or W A S D: Stand up', sloopSettee: 'Stretched out on the settee  |  E or W A S D: Stand up',
        bedSit: 'Sitting up in the forward berth  |  E: Lie down  |  Z: Sleep 4h  |  W A S D: Get up',
        bedLie: 'Lying in the forward berth  |  E: Sit up  |  Z: Sleep 4h  |  W A S D: Get up',
      });
      return { type: 'rest', prompt: prompts[this.rest.kind] };
    }

    // Inside tank: find closest interactable on same storey within radius
    let best = null;
    let bestScore = Infinity;
    const eyeLocal = this._tmpVec1.set(this.localPos.x, this.localPos.y + 1.5, this.localPos.z);
    this._tmpEuler.set(this.pitch, this.yaw, 0, 'YXZ');
    const lookLocal = this._tmpVec2.set(0, 0, -1).applyEuler(this._tmpEuler);
    const toItem = this._tmpVec3;

    for (const item of this.interior.interactables) {
      // Match deck level (0 = Below-Deck Quarters, 1 = Main Deck Saloon/Cockpit, 2 = Upper Bridge/Flybridge)
      const itemFloor = item.floor != null ? item.floor : item.pos.y >= ROOF_Y - 0.3 ? 2 : item.pos.y >= UPPER_FLOOR_Y - 0.3 ? 1 : 0;
      if (itemFloor !== this.floorLevel) continue;

      const dist = eyeLocal.distanceTo(item.pos);
      if (dist > item.radius) continue;
      if (!this._sameRoom(item, itemFloor)) continue; // never reach through a wall

      const label = item.labelFn(state);
      if (!label) continue;

      toItem.subVectors(item.pos, eyeLocal).normalize();
      const dot = lookLocal.dot(toItem);
      if (dot < 0.25 && dist > 1.15) continue;
      if (dot < -0.35) continue; // it is behind you

      const score = dist - dot * 0.9;
      if (score < bestScore) {
        bestScore = score;
        best = { ...item, prompt: label };
      }
    }
    return best;
  }
}
