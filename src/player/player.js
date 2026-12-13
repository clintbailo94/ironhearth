import { BODY_SCALE_X } from '../tank/dims.js?v=20261213230418';
import * as THREE from 'three';
import { LOWER_FLOOR_Y, UPPER_FLOOR_Y, ROOF_Y } from '../tank/interior.js?v=20261213230418';
const floorY_ = (f) => (f === 2 ? ROOF_Y : f === 1 ? UPPER_FLOOR_Y : LOWER_FLOOR_Y);

export const INSIDE_PLAYER_RADIUS = 0.24;
export const DEFAULT_SPAWN_LOCAL = [1.14 * BODY_SCALE_X, LOWER_FLOOR_Y, -2.2];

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
    this.floorLevel = 0; // 0 = lower deck (y=1.00), 1 = upper deck (y=3.15)
    this.localPos = new THREE.Vector3(...DEFAULT_SPAWN_LOCAL); // free walkway behind cab sofa facing windshield
    this.worldPos = new THREE.Vector3();

    this.yaw = 0; // 0 = looking forward (-Z)
    // Outside (third-person) view of the tank, usable even while the survivor stays inside (owner request)
    this.chaseView = false;
    this.chaseYaw = 0.75;
    this.chasePitch = 0.32;
    this.chaseDist = 15;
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

    this.stepAccum = 0;
    this.bobPhase = 0;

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

  climbLadder(dir) {
    this.sound.playLadderClank();
    if (dir === 'roof') {
      // r12: up through the ceiling hatch onto the roof deck
      this.floorLevel = 2;
      this.localPos.set(-0.95 * BODY_SCALE_X, ROOF_Y, 0.55);
      this.yaw = Math.PI * 0.85;
      this.velY = 0;
      this.onGround = true;
      this.ensureUnstuck();
      return;
    }
    if (dir === 'fromRoof') {
      this.floorLevel = 1;
      this.localPos.set(-0.35 * BODY_SCALE_X, UPPER_FLOOR_Y, 0.95);
      this.velY = 0;
      this.onGround = true;
      this.ensureUnstuck();
      return;
    }
    if (dir === 'up') {
      this.floorLevel = 1;
      this.localPos.set(-0.25, UPPER_FLOOR_Y, 1.42);
      this.velY = 0;
      this.onGround = true;
    } else {
      this.floorLevel = 0;
      this.localPos.set(-0.45, LOWER_FLOOR_Y, 1.42);
      this.velY = 0;
      this.onGround = true;
    }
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
    this.floorLevel = 1;
    this.localPos.set(-0.47 * BODY_SCALE_X, UPPER_FLOOR_Y, -0.82);
    this.ensureUnstuck();
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
    this.sound.playUI();
  }

  exitToOutside(theme) {
    if (!this.tank.isStopped() || this.tank.floating) return false; // r11: no stepping out at sea
    this.mode = 'outside';
    // Place player just behind the rear boarding steps in world space
    const spawnLocal = new THREE.Vector3(0, 0, 7.1);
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
    this.floorLevel = 0;
    this.localPos.set(-0.35, LOWER_FLOOR_Y, 4.95); // Inside rear bump space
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
    this.localPos.set(1.2 * BODY_SCALE_X, ROOF_Y, 3.78);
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
    const p = new THREE.Vector3(2.6 * BODY_SCALE_X + 0.6, 0, 3.78);
    this.tank.group.localToWorld(p);
    this.worldPos.set(p.x, this.route.getHeight(p.x, p.z, theme), p.z);
    this.yaw = this.tank.headingRad - Math.PI / 2;
    this.sound.playLadderClank();
    return true;
  }

  isOnRoof() {
    return this.mode === 'inside' && this.floorLevel === 2;
  }

  getWorldPosition(target = new THREE.Vector3()) {
    if (this.mode === 'outside') {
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

  getRoomName() {
    if (this.mode === 'turret') return 'Roof Turret';
    if (this.mode === 'outside') return 'Outside';
    if (this.floorLevel === 2) return 'Roof Deck';
    const z = this.localPos.z;
    const lx = this.localPos.x / BODY_SCALE_X;
    if (this.floorLevel === 1) {
      if (z < -1.8) return lx < 0 ? 'Greenhouse Pod' : 'Radio & Map Room';
      if (z < 0.2) return lx < 0.15 ? 'Kitchen Corner' : 'Gun Control';
      if (z < 2.8) return lx < 0 ? 'Workbench' : 'Provisions & Medical';
      return 'Air-to-Water & Battery';
    }
    if (z > 4.32) return 'Rear Bump Space';
    if (z < -1.95) return 'Driving Room';
    if (z < 0.95) return 'Bedroom';
    if (lx > 0.25 && z >= 3.02) return 'Wet Room';
    if (lx > 0.25 && z >= 1.90) return 'Cozy Nook';
    return 'Lower Corridor';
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
    if (this.chaseView) return; // outside view: survivor stays put while you look around the tank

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
    const dx = (-sinY * moveForward + cosY * moveRight) * speed * dt;
    const dz = (-cosY * moveForward - sinY * moveRight) * speed * dt;

    if (movingNow) {
      this.bobPhase += dt * (sprinting ? 11.5 : 7.8);
      this.stepAccum += dt * (sprinting ? 2.4 : 1.7);
      if (this.stepAccum >= 1) {
        this.stepAccum = 0;
        this.sound.playFootstep(this.mode === 'outside');
      }
    }

    const eyeHeight = this.crouching ? 1.02 : 1.48;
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
        return;
      }
    }

    if (this.mode === 'inside') {
      const floorY = floorY_(this.floorLevel);
      // Gravity & small jump with landing dip
      this.velY -= 11.5 * dt;
      this.localPos.y += this.velY * dt;
      if (this.localPos.y <= floorY) {
        if (!prevGround && this.velY < -1.2) {
          this.landDip = Math.min(0.14, Math.abs(this.velY) * 0.032);
        }
        this.localPos.y = floorY;
        this.velY = 0;
        this.onGround = true;
      }

      // Move with AABB collision slide
      const radius = INSIDE_PLAYER_RADIUS;
      this._moveInsideWithCollisions(dx, 0, radius);
      this._moveInsideWithCollisions(0, dz, radius);

      // Engine vibration, head bob (figure-8), slight look lag/sway & landing dip
      const sb = this.tank._airSuspBlend ?? (this.tank.airSuspension ? 1 : 0);
      const vibScale = 1 - 0.9 * sb;    // 10% engine vibration & speed roll when air suspension ON
      const shakeScale = 1 - 0.75 * sb; // 25% storm/debris/hail cameraShake when inside tank with air suspension ON
      const tankSpeedFrac = this.tank.speed / 4.4704;
      const t = performance.now() * 0.001;
      const bobAmp = sprinting ? 0.044 : 0.028;
      const vibX = Math.sin(t * 21) * tankSpeedFrac * 0.0055 * vibScale + (movingNow ? Math.cos(this.bobPhase * 0.5) * 0.016 : 0);
      const vibY =
        Math.cos(t * 17) * tankSpeedFrac * 0.005 * vibScale +
        (movingNow ? Math.sin(this.bobPhase) * bobAmp : 0) -
        this.landDip;
      const swayRoll = -moveRight * 0.012 + this.lookSwayX * 0.25 + Math.sin(t * 6.5) * tankSpeedFrac * 0.003 * vibScale;

      const effShake = this.cameraShake * shakeScale;
      const shakeX = effShake > 0.002 ? (Math.random() - 0.5) * effShake : 0;
      const shakeY = effShake > 0.002 ? (Math.random() - 0.5) * effShake : 0;
      const shakeRoll = effShake > 0.002 ? (Math.random() - 0.5) * effShake * 0.45 : 0;
      this.rig.position.set(this.localPos.x + vibX + shakeX, this.localPos.y + eyeHeight + vibY + shakeY, this.localPos.z);
      this.rig.rotation.order = 'YXZ';
      this.rig.rotation.set(this.pitch - this.landDip * 0.25, this.yaw, swayRoll + shakeRoll);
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
        Math.abs(testLocal.x) < 2.25 && testLocal.z > -4.95 && testLocal.z < 5.75;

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
      const bobY = (movingNow ? Math.sin(this.bobPhase) * bobAmp : 0) - this.landDip;
      const swayRoll = -moveRight * 0.015 + this.lookSwayX * 0.28;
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
      const bob = movingNow ? Math.sin(this.bobPhase) * 0.012 : 0;
      const bobX = movingNow ? Math.cos(this.bobPhase * 0.5) * 0.010 : 0;
      arm.position.set(
        0.27 + this.lookSwayX * 0.45 + bobX,
        -0.27 + this.lookSwayY * 0.45 + bob + swingSin * 0.06,
        -0.38 - swingSin * 0.08 + this.turretRecoil * 0.5
      );
      arm.rotation.set(swingSin * 0.35 + this.turretRecoil * 1.4, this.lookSwayX * 0.8, -swingSin * 0.18);
    }
  }

  _getInsideOverlap(x, z, py, radius) {
    const pTop = py + 1.65;
    if (this.floorLevel === 2) {
      // Roof deck: inside the railings (x +-1.76, z -1.42..4.28 before body scale)
      let ov = 0;
      const rx = 1.7 * BODY_SCALE_X - radius * 0.6;
      if (x < -rx) ov += -rx - x;
      if (x > rx) ov += x - rx;
      if (z < -1.38 + radius) ov += -1.38 + radius - z;
      if (z > 4.24 - radius) ov += z - (4.24 - radius);
      for (const c of this.interior.colliders) {
        if (!c.active || c.maxY < ROOF_Y + 0.1) continue;
        if (pTop <= c.minY || py >= c.maxY - 0.1) continue;
        const ox = Math.min(x + radius - c.minX, c.maxX - (x - radius));
        const oz = Math.min(z + radius - c.minZ, c.maxZ - (z - radius));
        if (ox > 0 && oz > 0) ov += Math.min(ox, oz);
      }
      return ov;
    }
    const inBump = z > 4.25 && this.floorLevel === 0;
    const minX = (inBump ? -1.12 : -1.62) * BODY_SCALE_X + radius;
    const maxX = (inBump ? 1.12 : 1.62) * BODY_SCALE_X - radius;
    const minZ = -4.28 + radius;
    const maxZ = this.floorLevel === 0 ? 5.55 - radius : 4.18 - radius;

    let overlap = 0;
    if (x < minX) overlap += minX - x;
    if (x > maxX) overlap += x - maxX;
    if (z < minZ) overlap += minZ - z;
    if (z > maxZ) overlap += z - maxZ;

    // Prevent falling into ladder opening from upper floor except via ladder interact
    if (this.floorLevel === 1) {
      const holeMaxX = -0.72 * BODY_SCALE_X;
      if (x < holeMaxX && z > 0.9 && z < 1.92) {
        const penX = holeMaxX - x;
        const penZ = Math.min(z - 0.9, 1.92 - z);
        overlap += Math.min(penX, penZ);
      }
    }

    for (const c of this.interior.colliders) {
      if (!c.active) continue;
      if (pTop <= c.minY || py >= c.maxY - 0.1) continue;
      const ox = Math.min(x + radius - c.minX, c.maxX - (x - radius));
      const oz = Math.min(z + radius - c.minZ, c.maxZ - (z - radius));
      if (ox > 0 && oz > 0) {
        overlap += Math.min(ox, oz);
      }
    }
    return overlap;
  }

  ensureUnstuck() {
    if (this.mode !== 'inside') return;
    const floorY = floorY_(this.floorLevel);
    if (!Number.isFinite(this.localPos.x) || !Number.isFinite(this.localPos.z)) {
      this.localPos.set(...DEFAULT_SPAWN_LOCAL);
      this.floorLevel = 0;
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
    for (let dist = 0.08; dist <= 2.6; dist += 0.08) {
      const steps = Math.max(12, Math.round(dist * 24));
      for (let i = 0; i < steps; i++) {
        const ang = (i / steps) * Math.PI * 2;
        const tx = ox + Math.cos(ang) * dist;
        const tz = oz + Math.sin(ang) * dist;
        if (this._getInsideOverlap(tx, tz, floorY, radius) <= 0.0001) {
          this.localPos.set(tx, floorY, tz);
          return;
        }
      }
    }

    // Fallback to guaranteed free walkway spot on current floor
    if (this.floorLevel === 2) {
      this.localPos.set(-1.0 * BODY_SCALE_X, ROOF_Y, 0.6);
    } else if (this.floorLevel === 1) {
      this.localPos.set(-0.45 * BODY_SCALE_X, UPPER_FLOOR_Y, 0.5);
    } else {
      this.localPos.set(...DEFAULT_SPAWN_LOCAL);
    }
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

  // --- Rest poses (owner request: just sit in the driver's seat, or sit / lie in bed under a blanket) ---
  startRest(kind) {
    if (this.mode !== 'inside') return false;
    const S = BODY_SCALE_X;
    const poses = {
      seat:   { x: -0.34 * S, z: -2.67, eyeY: LOWER_FLOOR_Y + 1.12, yaw: 0, pitch: -0.05, standX: 1.14 * S, standZ: -1.75 },
      bedSit: { x: -0.86 * S, z: -1.20, eyeY: LOWER_FLOOR_Y + 1.30, yaw: Math.PI, pitch: -0.18, standX: 0.28, standZ: -0.55 },
      bedLie: { x: -0.86 * S, z: -1.28, eyeY: LOWER_FLOOR_Y + 0.74, yaw: Math.PI, pitch: 0.95, standX: 0.28, standZ: -0.55 },
      lounge: { x: 1.22 * S, z: -3.30, eyeY: UPPER_FLOOR_Y + 1.10, yaw: -2.25, pitch: -0.05, standX: 0.30 * S, standZ: -2.75, floor: 1 },
      lounge2: { x: 1.22 * S, z: -2.20, eyeY: UPPER_FLOOR_Y + 1.10, yaw: -0.90, pitch: -0.05, standX: 0.30 * S, standZ: -2.75, floor: 1 },
      roofChair: { x: 0.05 * S, z: 3.56, eyeY: ROOF_Y + 0.95, yaw: Math.PI, pitch: -0.08, standX: -0.62 * S, standZ: 3.3, floor: 2 },
      roofLounger: { x: 1.04 * S, z: 1.05, eyeY: ROOF_Y + 0.86, yaw: Math.PI, pitch: 0.12, standX: 0.35 * S, standZ: 1.45, floor: 2 },
    };
    const p = poses[kind];
    if (!p) return false;
    this.rest = { kind, ...p };
    this.yaw = p.yaw;
    this.pitch = p.pitch;
    this.velY = 0;
    this.floorLevel = p.floor || 0;
    this.localPos.set(p.x, floorY_(p.floor || 0), p.z);
    if (this.interior.setRestBlanket) this.interior.setRestBlanket(kind === 'bedSit' || kind === 'bedLie');
    return true;
  }

  standUp() {
    if (!this.rest) return;
    const r = this.rest;
    this.rest = null;
    this.floorLevel = r.floor || 0;
    this.localPos.set(r.standX, floorY_(r.floor || 0), r.standZ);
    this.pitch = 0;
    if (this.interior.setRestBlanket) this.interior.setRestBlanket(false);
    this.ensureUnstuck();
  }

  getNearestInteractable(state, poiManager) {
    if (this.mode === 'turret') {
      return { type: 'leave_turret', prompt: 'E: Leave Turret  |  LMB: Fire  |  RMB: Zoom  |  R: Reload' };
    }

    if (this.mode === 'outside') {
      // Check re-boarding tank at rear steps
      const rearDoorWorld = this._tmpVec1.set(0, 1.2, 6.2);
      this.tank.group.localToWorld(rearDoorWorld);
      if (rearDoorWorld.distanceTo(this.worldPos) < 3.6) {
        return { type: 'board_tank', prompt: 'E: Board IRONHEARTH Tank' };
      }
      const sideLadderWorld = this._tmpVec1.set(1.97 * BODY_SCALE_X, 1.2, 3.78);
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
      if (this.rest.kind === 'seat') {
        const eyeLocal = this._tmpVec1.set(this.localPos.x, this.rest.eyeY, this.localPos.z);
        this._tmpEuler.set(this.pitch, this.yaw, 0, 'YXZ');
        const lookLocal = this._tmpVec2.set(0, 0, -1).applyEuler(this._tmpEuler);
        const toItem = this._tmpVec3;
        for (const item of this.interior.interactables) {
          if (item.type !== 'cab_radio') continue;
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
        seat: 'Sitting on the driver\'s sofa  |  E or W A S D: Stand up',
        lounge: 'Relaxing at the window seat  |  E or W A S D: Stand up',
        lounge2: 'Relaxing at the window seat  |  E or W A S D: Stand up',
        roofChair: 'Relaxing in the deck chair on the roof  |  E or W A S D: Stand up',
        roofLounger: 'Relaxing on the sun lounger  |  E or W A S D: Stand up',
        bedSit: 'Sitting up in bed under the blanket  |  E: Lie down  |  Z: Sleep 4h  |  W A S D: Get up',
        bedLie: 'Lying in bed under the blanket  |  E: Sit up  |  Z: Sleep 4h  |  W A S D: Get up',
      };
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
      // Match storey
      const itemFloor = item.pos.y > ROOF_Y - 0.2 ? 2 : item.pos.y > 3.05 ? 1 : 0;
      if (itemFloor !== this.floorLevel) continue;

      const dist = eyeLocal.distanceTo(item.pos);
      if (dist > item.radius) continue;

      const label = item.labelFn(state);
      if (!label) continue;

      toItem.subVectors(item.pos, eyeLocal).normalize();
      const dot = lookLocal.dot(toItem);
      if (dot < 0.25 && dist > 1.15) continue;

      const score = dist - dot * 0.9;
      if (score < bestScore) {
        bestScore = score;
        best = { ...item, prompt: label };
      }
    }
    return best;
  }
}
