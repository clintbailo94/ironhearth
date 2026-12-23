import * as THREE from 'three';
import { BODY_SCALE_X, HULL, DECK, FLY, LOW, LOWER_FLOOR_Y, UPPER_FLOOR_Y, ROOF_Y, STAIRCASES, boundsOverlap, isIndoorSpot, isSloop, isKetch, SL, floorYAt } from '../tank/dims.js?v=20261223223119';
import { isPleasantWeather } from '../player/player.js?v=20261223223119';

// Rusty's favourite spots on each kind of boat: [x, z]; the sloop's cabin is one floor down
const BIG_SPOTS = { home: [-0.9, 1.9], sleep: [-0.9, 1.9], window: [1.9, -1.6], doorway: [-1.6, -0.2], bedSide: [-3.0, -0.7], gotUp: [-2.6, -0.6], hide: [-2.9, -1.2], aboard: [0.3, 7.2] };
const SLOOP_SPOTS = { home: [0.2, 0.2], sleep: [0.2, -0.75], window: [0.2, -1.4], doorway: [0.3, -1.6], bedSide: [0.2, -2.85], gotUp: [0.35, -2.75], hide: [0.35, -2.75], aboard: [0, 7.95] };
const KETCH_SPOTS = { home: [0.2, 0], sleep: [0.2, -0.45], window: [0.2, -1.0], doorway: [0.3, -1.15], bedSide: [0.2, -1.95], gotUp: [0.3, -1.95], hide: [0.3, -1.95], aboard: [0.45, 4.05] };
const spot_ = (k) => (isKetch() ? KETCH_SPOTS : isSloop() ? SLOOP_SPOTS : BIG_SPOTS)[k];
/** The floor Rusty's home is on. */
const homeY = () => (isSloop() ? LOWER_FLOOR_Y : UPPER_FLOOR_Y);

export class DogCompanion {
  constructor(tankGroup, scene, route, sound, textures = null) {
    this.tankGroup = tankGroup;
    this.scene = scene;
    this.route = route;
    this.sound = sound;
    this.textures = textures;

    this.group = new THREE.Group();
    this.tankGroup.add(this.group);

    this.isOutside = false;
    this.interior = null;
    this.localPos = new THREE.Vector3(-0.8, UPPER_FLOOR_Y, 1.9); // starts in open carpeted saloon
    this.worldPos = new THREE.Vector3();
    this.targetLocal = new THREE.Vector3(-0.8, UPPER_FLOOR_Y, 1.9);

    // States: 'follow' | 'sleep' | 'sit' | 'window' | 'alert' | 'wander'
    this.behavior = 'sit';
    this.behaviorTimer = 10;
    this.stumbleTimer = 0;
    this.barkCooldown = 0;
    this.whimperCooldown = 0;
    this.scavengeCooldown = 14;
    this.walkPhase = 0;
    this.knees = [];
    this.ears = [];
    this.eyes = [];
    this._pose = null;
    this._yaw = null;
    this._speed = 0;
    this._lastPos = new THREE.Vector3();
    this._earFlick = 0;
    this._nextFlick = 3;
    this.isWalking = false;
    this._stuckTimer = 0;
    this._stuckAnchor = new THREE.Vector3().copy(this.localPos);

    this.legs = [];
    this.tailPivot = null;
    this.headGroup = null;
    this.bodyGroup = null;

    this._buildModel();
  }

  _buildModel() {
    // Sculpted cute husky/shepherd-mix companion with soft fur sheen & normal detail
    const furNorm = this.textures ? this.textures.furNormal : null;
    const furMat = new THREE.MeshPhysicalMaterial({
      color: 0xc87a42,
      normalMap: furNorm,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.86,
      sheen: 0.72,
      sheenRoughness: 0.68,
      sheenColor: new THREE.Color(0xf6cfa6),
    });
    const creamFur = new THREE.MeshPhysicalMaterial({
      color: 0xf4e3c8,
      normalMap: furNorm,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.88,
      sheen: 0.65,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color(0xfff5e6),
    });
    const darkFur = new THREE.MeshPhysicalMaterial({
      color: 0x6e3d1e,
      normalMap: furNorm,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: 0.88,
      sheen: 0.5,
      sheenRoughness: 0.75,
      sheenColor: new THREE.Color(0xc48a5c),
    });
    const collarMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42, metalness: 0.1 });
    const tagMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.88 });
    const eyeMat = new THREE.MeshPhysicalMaterial({ color: 0x111111, roughness: 0.08, clearcoat: 1.0 });
    const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const noseMat = new THREE.MeshPhysicalMaterial({ color: 0x18181b, roughness: 0.22, clearcoat: 0.6 });

    this.bodyGroup = new THREE.Group();
    this.group.add(this.bodyGroup);

    // Rounded torso (higher-segment CapsuleGeometry oriented along Z)
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.165, 0.34, 12, 18), furMat);
    torso.rotation.x = Math.PI / 2;
    torso.position.set(0, 0.40, 0.02);
    torso.castShadow = true;
    this.bodyGroup.add(torso);
    this.torsoMesh = torso;

    // Fluffy cream chest & belly fluff
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), creamFur);
    chest.scale.set(0.95, 1.02, 1.05);
    chest.position.set(0, 0.41, -0.19);
    this.bodyGroup.add(chest);

    // Neck connecting torso to head
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.145, 0.22, 10), furMat);
    neck.position.set(0, 0.50, -0.24);
    neck.rotation.x = 0.42;
    this.bodyGroup.add(neck);

    // Red collar torus + golden ID tag
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.024, 8, 16), collarMat);
    collar.position.set(0, 0.49, -0.25);
    collar.rotation.x = Math.PI / 2 + 0.42;
    this.bodyGroup.add(collar);

    const idTag = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.008, 10), tagMat);
    idTag.rotation.x = Math.PI / 2;
    idTag.position.set(0, 0.41, -0.36);
    this.bodyGroup.add(idTag);

    // Sculpted cute head group
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.60, -0.32);
    this.bodyGroup.add(this.headGroup);

    // Rounded skull
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), furMat);
    skull.scale.set(0.96, 0.94, 1.05);
    this.headGroup.add(skull);

    // Cream cheek/muzzle fur
    const cheeks = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), creamFur);
    cheeks.scale.set(1.05, 0.72, 0.85);
    cheeks.position.set(0, -0.045, -0.075);
    this.headGroup.add(cheeks);

    // Tapered rounded snout
    const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.09, 6, 10), creamFur);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, -0.035, -0.155);
    this.headGroup.add(snout);

    // Shiny black button nose
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), noseMat);
    nose.scale.set(1.15, 0.85, 0.9);
    nose.position.set(0, -0.015, -0.235);
    this.headGroup.add(nose);

    // Cute dark eyes with bright white catchlights + little cream eyebrows
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), eyeMat);
      eye.position.set(side * 0.068, 0.038, -0.125);
      this.headGroup.add(eye);
      this.eyes.push(eye);

      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 6), catchlightMat);
      glint.position.set(side * 0.064, 0.046, -0.148);
      this.headGroup.add(glint);

      const brow = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), creamFur);
      brow.scale.set(1.3, 0.55, 0.7);
      brow.position.set(side * 0.066, 0.082, -0.115);
      this.headGroup.add(brow);
    }

    // Soft perked-floppy triangular ears (cones with slightly curved tilt)
    for (const side of [-1, 1]) {
      // The ear hangs on a pivot at its root so it can flick and bounce
      const root = new THREE.Group();
      root.position.set(side * 0.085, 0.07, -0.01);
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.145, 14), darkFur);
      ear.position.set(side * 0.020, 0.055, -0.005);
      ear.rotation.z = side * -0.35;
      ear.rotation.x = -0.15;
      ear.scale.z = 0.6;
      ear.castShadow = true;
      root.add(ear);
      this.headGroup.add(root);
      this.ears.push(root);
    }

    // Fluffy curved wagging tail
    this.tailPivot = new THREE.Group();
    this.tailPivot.position.set(0, 0.47, 0.30);
    this.bodyGroup.add(this.tailPivot);

    const tailBase = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.18, 6, 8), darkFur);
    tailBase.position.set(0, 0.09, 0.09);
    tailBase.rotation.x = 0.65;
    this.tailPivot.add(tailBase);

    const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), creamFur);
    tailTip.position.set(0, 0.18, 0.16);
    this.tailPivot.add(tailTip);

    // 4 tapered legs with cute cream paws
    const legCoords = [
      [-0.10, 0.28, -0.17],
      [0.10, 0.28, -0.17],
      [-0.10, 0.28, 0.19],
      [0.10, 0.28, 0.19],
    ];
    for (const [lx, ly, lz] of legCoords) {
      const legPivot = new THREE.Group();
      legPivot.position.set(lx, ly, lz);

      // Thigh, knee and shin, so the legs fold when Rusty walks, sits and lies down
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.09, 8, 12), furMat);
      thigh.position.y = -0.06;
      thigh.castShadow = true;
      legPivot.add(thigh);

      const knee = new THREE.Group();
      knee.position.y = -0.13;
      legPivot.add(knee);
      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.08, 8, 12), furMat);
      shin.position.y = -0.055;
      shin.castShadow = true;
      knee.add(shin);
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 10), creamFur);
      paw.scale.set(1.0, 0.65, 1.25);
      paw.position.set(0, -0.125, -0.02);
      knee.add(paw);
      this.knees.push(knee);

      this.bodyGroup.add(legPivot);
      this.legs.push(legPivot);
    }
  }

  /** r31: go to the safe starting spot of whichever boat this is. */
  goHome() {
    const [x, z] = spot_('home');
    this.localPos.set(x, homeY(), z); this.targetLocal.copy(this.localPos);
    this.behavior = 'sit'; this.behaviorTimer = 6; this._restYaw = null; this._gy = null;
  }

  /** Put him where he stands. localPos.y says which floor he is on; on the sloop the real height follows the deck and steps. */
  _ground(dt) {
    this.group.position.copy(this.localPos); this.group.position.x *= BODY_SCALE_X;
    if (!isSloop() || this.behavior === 'dog_bed') { this._gy = null; return; }
    const y = floorYAt(this.localPos.x, this.localPos.z, this.localPos.y >= UPPER_FLOOR_Y - 0.3 ? 1 : 0);
    this._gy = this._gy == null || Math.abs(y - this._gy) > 0.7 ? y : this._gy + (y - this._gy) * (1 - Math.exp(-dt * 14));
    this.group.position.y = this._gy;
  }

  callToPlayer(player) {
    this.behavior = 'follow';
    this.behaviorTimer = 14;
    this.sound.playDogBark(0, 1.0);
    if (!this.isOutside && player.mode === 'inside') {
      const fy = player.floorLevel === 2 ? ROOF_Y : player.floorLevel === 1 ? UPPER_FLOOR_Y : LOWER_FLOOR_Y;
      this.targetLocal.set(player.localPos.x / BODY_SCALE_X, fy, player.localPos.z + 0.5);
    }
  }

  placeForShot(x, y, z, yaw = 0, behavior = 'sit') {
    this.isOutside = false;
    this.tankGroup.add(this.group);
    this.localPos.set(x, y, z);
    this.targetLocal.set(x, y, z);
    this.group.position.copy(this.localPos); this.group.position.x *= BODY_SCALE_X;
    this.group.rotation.set(0, yaw, 0);
    this.behavior = behavior;
    this.behaviorTimer = 60;
  }

  getInteractable(player, dogName) {
    const pWorld = player.getWorldPosition(new THREE.Vector3());
    const dWorld = new THREE.Vector3();
    this.group.getWorldPosition(dWorld);
    if (pWorld.distanceTo(dWorld) < 2.2) {
      return {
        type: 'pet_dog',
        prompt: `E: Pet ${dogName}`,
      };
    }
    return null;
  }

  /** Is there room for Rusty's nose and tail when he faces this way? */
  _fits(yaw, noseOnly = false) {
    const { x, y, z } = this.localPos;
    const sx = Math.sin(yaw);
    const cz = Math.cos(yaw);
    return this._canStandAt(x - sx * 0.52, z - cz * 0.52, y, 0.07) && (noseOnly || this._canStandAt(x + sx * 0.42, z + cz * 0.42, y, 0.05));
  }

  _canStandAt(lx, lz, fy, r = 0.24) {
    const x = lx, fl = fy >= ROOF_Y - 0.3 ? 2 : fy >= UPPER_FLOOR_Y - 0.3 ? 1 : 0;
    if (boundsOverlap(x, lz, fl, r) > 0.0001) return false;
    if (this.stayIn && fl > 0 && !isIndoorSpot(x, lz, fl)) return false;
    // Keep clear of stair openings and the stairs themselves
    for (const s of STAIRCASES) {
      if (fl !== s.fromFloor && fl !== s.toFloor) continue;
      if (x > s.minX - r && x < s.maxX + r && lz > Math.min(s.zTop, s.zBottom) - r && lz < Math.max(s.zTop, s.zBottom) + r) return false;
    }
    if (this.interior && this.interior.colliders) {
      const topY = fy + 0.72;
      for (const c of this.interior.colliders) {
        if (!c.active) continue;
        if (topY <= c.minY || fy >= c.maxY - 0.08) continue;
        if (x + r > c.minX && x - r < c.maxX && lz + r > c.minZ && lz - r < c.maxZ) {
          return false;
        }
      }
    }
    return true;
  }

  _findFreeSpot(lx, lz, fy) {
    if (this._canStandAt(lx, lz, fy)) return [lx, lz];
    for (let dist = 0.16; dist <= 2.2; dist += 0.16) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const tx = lx + Math.cos(a) * dist;
        const tz = lz + Math.sin(a) * dist;
        if (this._canStandAt(tx, tz, fy)) return [tx, tz];
      }
    }
    if (isSloop()) return fy >= UPPER_FLOOR_Y - 0.3 ? [0, SL.wellSpot[1] + 0.1] : [0.2, SL.spawn[2] - 0.5];
    if (fy >= ROOF_Y - 0.3) return [-1.4, 0.2];
    if (fy >= UPPER_FLOOR_Y - 0.3) return [-0.8, 1.9];
    return [-0.45, 1.7];
  }

  update(dt, player, tank, zombies, state, theme, addLog, weather = null) {
    this.stayIn = !isPleasantWeather(weather) && player.chaseView; // seen from outside in bad weather: everyone is indoors
    if (this.stayIn && !this.isOutside && this.localPos.y > UPPER_FLOOR_Y - 0.4 && !isIndoorSpot(this.localPos.x, this.localPos.z, this.localPos.y > ROOF_Y - 0.4 ? 2 : 1)) {
      this.goHome(); this.behaviorTimer = 8;
    }
    if (this.barkCooldown > 0) this.barkCooldown = Math.max(0, this.barkCooldown - dt);
    if (this.whimperCooldown > 0) this.whimperCooldown = Math.max(0, this.whimperCooldown - dt);
    if (this.stumbleTimer > 0) this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);

    if (tank.brakeImpulse > 0.75 && !this.isOutside && this.stumbleTimer <= 0) {
      this.stumbleTimer = 0.8;
    }

    const playerInWater = player.mode === 'swimming';
    if ((player.mode === 'outside' || playerInWater) && !this.isOutside) {
      this.isOutside = true;
      this.isSwimming = playerInWater;
      this.scene.add(this.group);
      if (playerInWater) {
        // Splash into the water right beside/in front of the player near the stern (clear of both catamaran & trawler hulls)
        tank.group.updateMatrixWorld(true);
        const swimZ = HULL.sternZ + 0.5;
        const dogSwimLocal = new THREE.Vector3(0.20, 1.0, swimZ);
        this.worldPos.copy(dogSwimLocal);
        tank.group.localToWorld(this.worldPos);
        const waveY = tank.ocean ? tank.ocean.sample(this.worldPos.x, this.worldPos.z).y : 0.42;
        this.worldPos.y = waveY - 0.50;
        // Face toward the player immediately
        const toPx = player.worldPos.x - this.worldPos.x;
        const toPz = player.worldPos.z - this.worldPos.z;
        this.group.rotation.y = Math.atan2(-toPx, -toPz);
      } else {
        this.worldPos.copy(player.worldPos).add(new THREE.Vector3(1.5, 0, 1.3));
      }
      this.scavengeCooldown = 12;
      if (playerInWater && addLog) addLog(`${state.config.dogName} splashed in to swim alongside you!`, 'info');
    } else if (player.mode !== 'outside' && !playerInWater && this.isOutside) {
      const wasSwimming = this.isSwimming;
      this.isOutside = false;
      this.isSwimming = false;
      this.tankGroup.add(this.group);
      this.localPos.set(spot_('aboard')[0], UPPER_FLOOR_Y, spot_('aboard')[1]);
      this.behavior = 'follow';
      if (wasSwimming && addLog) addLog(`${state.config.dogName} climbed back aboard with you!`, 'info');
    } else if (this.isOutside) {
      this.isSwimming = playerInWater;
    }

    // Zombie early-warning bark / growl
    const dogWorld = new THREE.Vector3();
    this.group.getWorldPosition(dogWorld);
    let nearestZombie = null;
    let nearestZDist = 32;
    for (const z of zombies) {
      if (!z.alive) continue;
      const d = z.mesh.position.distanceTo(dogWorld);
      if (d < nearestZDist) {
        nearestZDist = d;
        nearestZombie = z;
      }
    }

    if (nearestZombie && this.barkCooldown <= 0) {
      this.barkCooldown = nearestZDist < 14 ? 15 : 28; // owner: bark less
      const toZ = nearestZombie.mesh.position.clone().sub(dogWorld).normalize();
      const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(player.camera.getWorldQuaternion(new THREE.Quaternion()));
      const pan = THREE.MathUtils.clamp(toZ.dot(camRight), -1, 1);
      const distFactor = Math.max(0.25, 1 - nearestZDist / 36);
      if (nearestZDist < 14) {
        this.sound.playDogBark(pan, distFactor, dogWorld);
        this.behavior = 'alert';
        this.behaviorTimer = 3.5;
      } else {
        this.sound.playDogGrowl(pan, distFactor);
      }
    }

    // r27c (owner #2): When player lies/sits in Master Bed, Rusty walks over and curls up in his dog bed at the foot of the bed!
    const playerInMasterBed =
      !this.isOutside &&
      player.mode === 'inside' &&
      player.rest &&
      (player.rest.kind === 'bedSit' || player.rest.kind === 'bedLie');

    if (playerInMasterBed) {
      if (this.behavior !== 'dog_bed' && this.behavior !== 'to_dog_bed') {
        this.behavior = 'to_dog_bed';
        this.behaviorTimer = 999;
        this._dogBedApproachTimer = 0;
        // If Rusty was on another deck, bring him into the bedroom doorway so he walks right over
        if (Math.abs(this.localPos.y - LOWER_FLOOR_Y) > 0.5) {
          this.localPos.set(spot_('doorway')[0], LOWER_FLOOR_Y, spot_('doorway')[1]);
        }
        this.targetLocal.set(spot_('bedSide')[0], LOWER_FLOOR_Y, spot_('bedSide')[1]);
      }
    } else if (this.behavior === 'dog_bed' || this.behavior === 'to_dog_bed') {
      // Player got up -> Rusty hops off the bed back onto the bedroom walkway
      this.localPos.set(spot_('gotUp')[0], LOWER_FLOOR_Y, spot_('gotUp')[1]);
      this.targetLocal.copy(this.localPos);
      this.behavior = 'follow';
      this.behaviorTimer = 8;
    }

    // Severe storm fear: dog hides under the bed and whimpers! (skipped while comforted in his bed with owner)
    const scaredByStorm =
      !this.isOutside &&
      !playerInMasterBed &&
      weather &&
      weather.stormIntensity > 0.68 &&
      weather.phase !== 'eye' &&
      weather.phase !== 'aftermath';
    if (scaredByStorm) {
      if (this.behavior !== 'hide_storm') {
        this.behavior = 'hide_storm';
        this.targetLocal.set(spot_('hide')[0], LOWER_FLOOR_Y, spot_('hide')[1]); // under the bedroom bunk
        this.behaviorTimer = 15;
        if (addLog) addLog(`${state.config.dogName} is scared of the storm and ${isSloop() ? 'curled up by the forward berth' : 'crawled under the bed'}.`, 'warn');
      }
      if (this.whimperCooldown <= 0) {
        this.whimperCooldown = 7 + Math.random() * 6;
        this.sound.playDogWhimper(dogWorld);
      }
    } else if (this.behavior === 'hide_storm') {
      this.behavior = 'sit';
      this.behaviorTimer = 6;
    }

    let isMoving = false;
    const t = performance.now() * 0.001;

    if (this.isOutside) {
      if (this.isSwimming) {
        // Swim cheerfully near the player, staying clear of the boat hull footprint
        const toPlayerX = player.worldPos.x - this.worldPos.x;
        const toPlayerZ = player.worldPos.z - this.worldPos.z;
        const distToPlayer = Math.hypot(toPlayerX, toPlayerZ);
        if (distToPlayer > 2.2) {
          // Aim for a spot ~1.2m beside/ahead-left of player
          const fwdX = -Math.sin(player.yaw);
          const fwdZ = -Math.cos(player.yaw);
          const rightX = Math.cos(player.yaw);
          const rightZ = -Math.sin(player.yaw);
          const goalX = player.worldPos.x + fwdX * 0.9 - rightX * 0.85;
          const goalZ = player.worldPos.z + fwdZ * 0.9 - rightZ * 0.85;
          const dx = goalX - this.worldPos.x;
          const dz = goalZ - this.worldPos.z;
          const d = Math.hypot(dx, dz) || 1;
          const spd = Math.min(3.4, 1.9 + d * 0.4);
          const nx = this.worldPos.x + (dx / d) * spd * dt;
          const nz = this.worldPos.z + (dz / d) * spd * dt;
          // Keep outside boat hull footprint
          const testLocal = new THREE.Vector3(nx, 1.5, nz);
          tank.group.worldToLocal(testLocal);
          const hitsHull = isSloop() ? Math.abs(testLocal.x) < 2.0 && testLocal.z > HULL.bowZ && testLocal.z < HULL.sternZ + 0.1 : Math.abs(testLocal.x) < 2.45 && testLocal.z > -5.15 && testLocal.z < 4.72;
          if (!hitsHull) {
            this.worldPos.x = nx;
            this.worldPos.z = nz;
          }
          this.group.rotation.y = Math.atan2(-dx, -dz);
        } else if (distToPlayer > 0.15) {
          // Tread water & face the player happily
          const targetRot = Math.atan2(-toPlayerX, -toPlayerZ);
          let diff = targetRot - this.group.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.group.rotation.y += diff * Math.min(1, dt * 4.5);
        }
        const waveY = tank.ocean ? tank.ocean.sample(this.worldPos.x, this.worldPos.z).y : 0.42;
        this.worldPos.y = waveY - 0.50 + Math.sin(t * 3.8) * 0.022;
        isMoving = true; // dog-paddling continuously in water!
      } else {
        const goal = player.worldPos.clone().add(new THREE.Vector3(1.6, 0, 1.4));
        const dx = goal.x - this.worldPos.x;
        const dz = goal.z - this.worldPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 1.8) {
          const spd = Math.min(4.6, 2.2 + dist * 0.45);
          this.worldPos.x += (dx / dist) * spd * dt;
          this.worldPos.z += (dz / dist) * spd * dt;
          this.group.rotation.y = Math.atan2(-dx, -dz);
          isMoving = true;
        }
        this.worldPos.y = this.route.getHeight(this.worldPos.x, this.worldPos.z, theme);
      }
      this.group.position.copy(this.worldPos);

      if (!this.isSwimming) {
        this.scavengeCooldown -= dt;
        if (this.scavengeCooldown <= 0) {
          this.scavengeCooldown = 26 + Math.random() * 18;
          const finds = [
            { key: 'food', label: 'a buried Food Tin', qty: 1 },
            { key: 'parts', label: 'Spare Parts in the snow', qty: 1 },
            { key: 'ammo', label: 'a box of Ammo (+6)', qty: 6 },
            { key: 'seeds', label: 'a packet of Seeds', qty: 1 },
          ];
          const f = finds[Math.floor(Math.random() * finds.length)];
          state.inventory[f.key] += f.qty;
          this.sound.playDogBark(0, 1);
          addLog(`${state.config.dogName} sniffed out ${f.label}!`, 'info');
        }
      }
    } else if (this.behavior === 'dog_bed') {
      // Snuggled neatly inside his round dog bed at the foot of the master bed!
      const bp = (this.interior && this.interior.rustyBedPos) || { x: -3.86, y: LOWER_FLOOR_Y + 0.685, z: -0.86 };
      this.localPos.set(bp.x / BODY_SCALE_X, bp.y, bp.z);
      this.targetLocal.copy(this.localPos);
      this.group.position.set(bp.x, bp.y, bp.z);
      // Face toward the owner's pillows (-Z, slightly angled for a cozy curled look)
      this.group.rotation.y = 0.25;
      isMoving = false;
    } else {
      if (this.behavior === 'to_dog_bed') {
        this._dogBedApproachTimer = (this._dogBedApproachTimer || 0) + dt;
        const [approachX, approachZ] = spot_('bedSide');
        this.targetLocal.set(approachX, LOWER_FLOOR_Y, approachZ);
        const distToBedSide = Math.hypot(this.localPos.x - approachX, this.localPos.z - approachZ);
        if (distToBedSide < 0.35 || this._dogBedApproachTimer > 2.2) {
          this.behavior = 'dog_bed';
          const bp = (this.interior && this.interior.rustyBedPos) || { x: -3.86, y: LOWER_FLOOR_Y + 0.685, z: -0.86 };
          this.localPos.set(bp.x / BODY_SCALE_X, bp.y, bp.z);
          this.targetLocal.copy(this.localPos);
          this.group.position.set(bp.x, bp.y, bp.z);
          this.group.rotation.y = 0.25;
          if (addLog) addLog(`${state.config.dogName} hopped up and curled into his bed at your feet.`, 'info');
        }
      }
      if (this.behavior !== 'dog_bed' && this.behavior !== 'to_dog_bed') {
        this.behaviorTimer -= dt;
      }
      if (this.behavior !== 'dog_bed' && this.behavior !== 'to_dog_bed' && this.behaviorTimer <= 0) {
        const roll = Math.random();
        const bridgeOk = isPleasantWeather(weather) && this.interior?.doors.door_bridge_hatch?.open;
        const roofChance = !bridgeOk ? 0 : player.mode === 'inside' && player.floorLevel === 2 ? 0.36 : 0.18;
        if (roll < roofChance) {
          this.behavior = 'roof_play';
          this.targetLocal.set(-1.2 + (Math.random() - 0.5) * 0.9, ROOF_Y, 1.6 + (Math.random() - 0.5) * 1.6);
          this.behaviorTimer = 14 + Math.random() * 12;
          this._roofHopTimer = 3.2;
        } else if (roll < roofChance + 0.30) {
          this.behavior = 'sleep';
          this.targetLocal.set(spot_('sleep')[0], homeY(), spot_('sleep')[1]);
          this.behaviorTimer = 14 + Math.random() * 10;
        } else if (roll < roofChance + 0.50) {
          this.behavior = 'window';
          this.targetLocal.set(spot_('window')[0], homeY(), spot_('window')[1]);
          this.behaviorTimer = 10 + Math.random() * 8;
        } else if (bridgeOk && roll < roofChance + 0.68) {
          this.behavior = 'conservatory';
          this.targetLocal.set(0.0, ROOF_Y, 0.4);
          this.behaviorTimer = 12 + Math.random() * 10;
        } else {
          this.behavior = 'follow';
          this.behaviorTimer = 10;
        }
      }

      if (this.behavior === 'roof_play') {
        this._roofHopTimer = (this._roofHopTimer || 3.0) - dt;
        if (this._roofHopTimer <= 0) {
          this._roofHopTimer = 2.8 + Math.random() * 2.4;
          this.targetLocal.set(-1.0 + (Math.random() - 0.5) * 1.6, ROOF_Y, 1.4 + (Math.random() - 0.5) * 2.2);
        }
      }

      if (this.behavior === 'follow' && player.mode === 'inside') {
        const fy = player.floorLevel === 2 ? ROOF_Y : player.floorLevel === 1 ? UPPER_FLOOR_Y : LOWER_FLOOR_Y;
        const pxUnscaled = player.localPos.x / BODY_SCALE_X;
        this.targetLocal.set(
          pxUnscaled + 0.5,
          fy,
          player.localPos.z + 0.55
        );
      }

      if (this.behavior !== 'dog_bed') {
      if (Math.abs(this.targetLocal.y - this.localPos.y) > 0.5) {
        const toOrFromRoof = this.targetLocal.y > UPPER_FLOOR_Y + 0.5 || this.localPos.y > UPPER_FLOOR_Y + 0.5;
        this.localPos.y = this.targetLocal.y;
        const [sx, sz] = isSloop() ? this._findFreeSpot(this.localPos.y > 0.7 ? 0 : 0.2, this.localPos.y > 0.7 ? SL.wellSpot[1] - 0.1 : SL.spawn[2] - 0.42, this.localPos.y) : this._findFreeSpot(
          this.localPos.y > ROOF_Y - 0.3 ? -1.6 : this.localPos.y < UPPER_FLOOR_Y - 0.3 ? -0.45 : toOrFromRoof ? -1.9 : -0.3,
          this.localPos.y > ROOF_Y - 0.3 ? 2.6 : this.localPos.y < UPPER_FLOOR_Y - 0.3 ? 1.8 : toOrFromRoof ? 0.8 : -1.6,
          this.localPos.y
        );
        this.localPos.x = sx;
        this.localPos.z = sz;
      }

      // Ensure dog never gets stuck inside a newly closed door or furniture collider
      if (!this._canStandAt(this.localPos.x, this.localPos.z, this.localPos.y)) {
        const [sx, sz] = this._findFreeSpot(this.localPos.x, this.localPos.z, this.localPos.y);
        this.localPos.x = sx;
        this.localPos.z = sz;
      }

      const dx = this.targetLocal.x - this.localPos.x;
      const dz = this.targetLocal.z - this.localPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.22 && !(dist < 0.75 && !this._fits(Math.atan2(-dx, -dz), true))) {
        const spd = 1.55;
        const stepX = (dx / dist) * spd * dt;
        const stepZ = (dz / dist) * spd * dt;
        const prevX = this.localPos.x;
        const prevZ = this.localPos.z;
        let moved = false;
        if (this._canStandAt(this.localPos.x + stepX, this.localPos.z, this.localPos.y)) {
          this.localPos.x += stepX;
          moved = true;
        }
        if (this._canStandAt(this.localPos.x, this.localPos.z + stepZ, this.localPos.y)) {
          this.localPos.z += stepZ;
          moved = true;
        }
        const stepDist = Math.hypot(this.localPos.x - prevX, this.localPos.z - prevZ);
        const anchorProg = Math.hypot(this.localPos.x - this._stuckAnchor.x, this.localPos.z - this._stuckAnchor.z);
        if (anchorProg >= 0.05) {
          this._stuckTimer = 0;
          this._stuckAnchor.copy(this.localPos);
        } else {
          this._stuckTimer += dt;
        }

        if (moved && stepDist > 0.002 && this._stuckTimer < 0.5) {
          this.group.rotation.y = Math.atan2(-dx, -dz);
          this._restYaw = null;
          isMoving = true;
        } else {
          // r26 (owner #16): blocked by wall or furniture -> stop walk animation & re-path or idle
          isMoving = false;
          if (!moved || this._stuckTimer >= 0.5) {
            this._stuckTimer = 0;
            this._stuckAnchor.copy(this.localPos);
            const fy = this.localPos.y;
            let picked = null;
            const baseAng = Math.atan2(dz, dx) + Math.PI; // prefer turning away from obstacle
            for (const tryDist of [0.75, 1.25, 0.45]) {
              for (let k = 0; k < 8; k++) {
                const a = baseAng + (k * Math.PI) / 4;
                const tx = this.localPos.x + Math.cos(a) * tryDist;
                const tz = this.localPos.z + Math.sin(a) * tryDist;
                const mx = this.localPos.x + Math.cos(a) * (tryDist * 0.5);
                const mz = this.localPos.z + Math.sin(a) * (tryDist * 0.5);
                if (this._canStandAt(mx, mz, fy) && this._canStandAt(tx, tz, fy)) {
                  picked = [tx, tz];
                  break;
                }
              }
              if (picked) break;
            }
            if (this.behavior !== 'to_dog_bed') {
              if (picked) {
                this.targetLocal.set(picked[0], fy, picked[1]);
                this.behavior = 'wander';
                this.behaviorTimer = 5;
              } else {
                this.targetLocal.copy(this.localPos);
                this.behavior = 'sit';
                this.behaviorTimer = 3;
              }
            }
          }
        }
      } else {
        this._stuckTimer = 0;
        this._stuckAnchor.copy(this.localPos);
        if (this.behavior === 'window') this.group.rotation.y = 0;
        // Settle facing a way that keeps nose and tail out of the furniture
        const face = this._restYaw ?? this.group.rotation.y;
        if (!this._fits(face)) {
          for (let k = 1; k <= 12; k++) {
            const a = face + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 6);
            if (this._fits(a)) { this._restYaw = a; break; }
          }
        }
        if (this._restYaw !== null && this._restYaw !== undefined) this.group.rotation.y = this._restYaw;
      }

      this._ground(dt);
      }
    }
    this.isWalking = isMoving;

    this._animate(dt, t, state, player, isMoving);
  }

  /** Every pose is a set of joint angles that Rusty eases into, so nothing snaps. */
  _animate(dt, t, state, player, isMoving) {
    // Speed over the floor drives the legs: paws no longer slide
    const pos = this.group.position;
    const moved = Math.hypot(pos.x - this._lastPos.x, pos.z - this._lastPos.z);
    const jumped = moved > 0.6 || Math.abs(pos.y - this._lastPos.y) > 0.6;
    this._lastPos.copy(pos);
    if (!jumped && dt > 0) this._speed += (moved / dt - this._speed) * Math.min(1, dt * 9);
    const speed = isMoving ? this._speed : 0;

    // Turn the short way round instead of flipping
    const want = this.group.rotation.y;
    if (this._yaw === null || jumped) this._yaw = want;
    else {
      const diff = Math.atan2(Math.sin(want - this._yaw), Math.cos(want - this._yaw));
      this._yaw += diff * (1 - Math.exp(-dt * (this.behavior === 'dog_bed' ? 20 : 8)));
    }
    this.group.rotation.y = this._yaw;

    // [bodyY, pitch, roll, headPitch, headDrop, front leg, front knee, back leg, back knee, tail lift]
    let p = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    let asleep = false;
    let resting = false;
    if (this.isSwimming) p = [0, 0.16, 0, -0.10, 0, 0.2, -0.4, -0.2, -0.3, -0.3];
    else if (isMoving) p = [0, 0, 0, 0.02, 0, 0, 0, 0, 0, 0.1];
    else if (this.behavior === 'dog_bed') { p = [-0.22, 0.04, 0.14, -0.22, 0.05, -1.35, 0.3, 1.35, 0, -0.5]; asleep = true; }
    else if (this.behavior === 'hide_storm') { p = [-0.19, 0, 0, -0.28, 0.08, 1.42, 0, 1.40, 0, -1.0]; resting = true; }
    else if (this.behavior === 'sleep') { p = [-0.19, 0, 0.05, -0.24, 0.10, 1.42, 0, 1.40, 0, -0.7]; asleep = true; }
    else if (this.behavior === 'conservatory' || this.behavior === 'sit' || this.behavior === 'window'
      || (this.behavior === 'follow' && (this._idleFor || 0) > 2.5)) {
      p = [-0.05, 0.45, 0, -0.36, 0, -0.45, 0, 1.05, -0.7, -0.9];
      resting = true;
    }
    this._idleFor = isMoving ? 0 : (this._idleFor || 0) + dt;
    if (!this._pose || jumped) this._pose = p.slice();
    const k = 1 - Math.exp(-dt * (isMoving ? 11 : 5));
    for (let i = 0; i < p.length; i++) this._pose[i] += (p[i] - this._pose[i]) * k;
    const q = this._pose;

    // Look at the owner when they are near and Rusty is awake
    let lookYaw = 0;
    let lookPitch = 0;
    if (!asleep && !isMoving && player?.mode === 'inside' && !this.isOutside && player.localPos) {
      const dx = player.localPos.x - pos.x;
      const dz = player.localPos.z - pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 3.6 && Math.abs(player.localPos.y - pos.y) < 1.2) {
        const rel = Math.atan2(-dx, -dz) - this._yaw;
        const a = Math.atan2(Math.sin(rel), Math.cos(rel));
        if (Math.abs(a) < 2.0) {
          lookYaw = THREE.MathUtils.clamp(a, -0.95, 0.95);
          lookPitch = THREE.MathUtils.clamp(0.55 - d * 0.14, 0.05, 0.45);
        }
      }
    }
    this._lookYaw = (this._lookYaw || 0) + (lookYaw - (this._lookYaw || 0)) * (1 - Math.exp(-dt * 4));
    this._lookPitch = (this._lookPitch || 0) + (lookPitch - (this._lookPitch || 0)) * (1 - Math.exp(-dt * 4));

    // Gait: a trot, opposite corners together, longer strides when he runs
    const amp = this.isSwimming ? 0.6 : THREE.MathUtils.clamp(0.22 + speed * 0.22, 0, 0.8);
    const gaitWant = isMoving ? 1 : 0;
    this._gait = (this._gait || 0) + (gaitWant - (this._gait || 0)) * (1 - Math.exp(-dt * 9));
    const g = this._gait;
    this.walkPhase += this.isSwimming ? dt * 11 : Math.min(24 * dt, (moved * Math.PI * 2) / (4 * 0.28 * Math.sin(Math.max(0.25, amp))));
    const ph = this.walkPhase;

    const breath = Math.sin(t * (asleep ? 1.3 : isMoving ? 5 : 2.4));
    if (this.torsoMesh) {
      const b = 1 + breath * (asleep ? 0.035 : 0.022);
      this.torsoMesh.scale.set(b, 1, b);
    }
    const bounce = g * (this.isSwimming ? 0.01 : 0.008 + speed * 0.006) * Math.abs(Math.sin(ph));
    const shiver = this.behavior === 'hide_storm' && !isMoving ? Math.sin(t * 28) * 0.012 : 0;
    this.bodyGroup.position.y = q[0] + bounce + (asleep ? breath * 0.003 : 0);
    this.bodyGroup.rotation.x = q[1] + g * Math.sin(ph * 2) * 0.018;
    this.bodyGroup.rotation.z = q[2] + g * Math.sin(ph) * 0.035 + shiver
      + (this.isSwimming ? Math.sin(t * 3.8) * 0.04 : 0)
      + (this.stumbleTimer > 0 ? Math.sin(this.stumbleTimer * 24) * 0.30 : 0);

    // Now and then: a head tilt while he is watching you
    const tilt = resting && !asleep ? Math.max(0, Math.sin(t * 0.43) - 0.72) * 1.1 : 0;
    this.headGroup.position.y = 0.60 - q[4];
    this.headGroup.rotation.x = q[3] + this._lookPitch + breath * 0.018 - g * Math.sin(ph * 2 + 0.6) * 0.045;
    this.headGroup.rotation.y = this._lookYaw + (asleep || isMoving ? 0 : Math.sin(t * 0.31) * Math.sin(t * 0.83) * 0.22 * (lookYaw ? 0.3 : 1));
    this.headGroup.rotation.z = tilt;

    for (let i = 0; i < 4; i++) {
      const front = i < 2;
      const s = i === 0 || i === 3 ? 1 : -1;
      const swing = Math.sin(ph) * s;
      const lift = Math.max(0, Math.cos(ph) * s); // the paw is off the floor while it swings forward
      this.legs[i].rotation.x = q[front ? 5 : 7] + g * (swing * amp + lift * (front ? 0.22 : 0.12));
      this.knees[i].rotation.x = q[front ? 6 : 8] - g * lift * (0.35 + amp * 0.9);
    }

    // Tail: wide happy sweep, quick when he is excited, still when asleep
    const mood = state.dogNeeds.happiness / 100;
    const excited = this.behavior === 'alert' || this.behavior === 'roof_play' || lookYaw !== 0;
    const wagWant = asleep ? 0.02 : mood * (excited ? 0.75 : 0.35) + (excited ? 0.15 : 0.06);
    this._wag = (this._wag || 0) + (wagWant - (this._wag || 0)) * (1 - Math.exp(-dt * 3));
    this._wagPhase = (this._wagPhase || 0) + dt * (5 + this._wag * 9);
    this.tailPivot.rotation.y = Math.sin(this._wagPhase) * this._wag;
    this.tailPivot.rotation.z = Math.sin(this._wagPhase - 0.7) * this._wag * 0.35;
    this.tailPivot.rotation.x = -q[9] * 0.5;

    // Ears flick now and then and bounce with each step; eyes blink and close in sleep
    this._nextFlick -= dt;
    if (this._nextFlick <= 0) {
      this._nextFlick = 2.5 + Math.random() * 5;
      this._earFlick = 1;
      this._flickEar = Math.random() < 0.5 ? 0 : 1;
    }
    this._earFlick = Math.max(0, this._earFlick - dt * 3.2);
    this.ears.forEach((ear, i) => {
      const flick = i === this._flickEar ? Math.sin(this._earFlick * Math.PI * 3) * this._earFlick * 0.4 : 0;
      ear.rotation.z = flick * (i ? -1 : 1);
      ear.rotation.x = g * Math.sin(ph * 2 + 1) * 0.10 + (asleep || this.behavior === 'hide_storm' ? 0.45 : 0);
    });
    const blink = asleep ? 0.08 : (t * 0.27) % 1 > 0.965 ? 0.1 : 1;
    for (const eye of this.eyes) eye.scale.y = blink;
  }
}
