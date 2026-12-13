import { BODY_SCALE_X } from '../tank/dims.js?v=20261213230418';
import * as THREE from 'three';
import { LOWER_FLOOR_Y, UPPER_FLOOR_Y, ROOF_Y } from '../tank/interior.js?v=20261213230418';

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
    this.localPos = new THREE.Vector3(1.14, LOWER_FLOOR_Y, -0.75); // starts on/near dog bed
    this.worldPos = new THREE.Vector3();
    this.targetLocal = new THREE.Vector3(1.14, LOWER_FLOOR_Y, -0.75);

    // States: 'follow' | 'sleep' | 'sit' | 'window' | 'alert' | 'wander'
    this.behavior = 'sit';
    this.behaviorTimer = 10;
    this.stumbleTimer = 0;
    this.barkCooldown = 0;
    this.whimperCooldown = 0;
    this.scavengeCooldown = 14;
    this.walkPhase = 0;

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
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.145, 6), darkFur);
      ear.position.set(side * 0.105, 0.125, -0.015);
      ear.rotation.z = side * -0.35;
      ear.rotation.x = -0.15;
      this.headGroup.add(ear);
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

      const upperLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.18, 6, 8), furMat);
      upperLeg.position.y = -0.12;
      legPivot.add(upperLeg);

      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), creamFur);
      paw.scale.set(1.0, 0.65, 1.25);
      paw.position.set(0, -0.255, -0.02);
      legPivot.add(paw);

      this.bodyGroup.add(legPivot);
      this.legs.push(legPivot);
    }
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

  update(dt, player, tank, zombies, state, theme, addLog, weather = null) {
    if (this.barkCooldown > 0) this.barkCooldown = Math.max(0, this.barkCooldown - dt);
    if (this.whimperCooldown > 0) this.whimperCooldown = Math.max(0, this.whimperCooldown - dt);
    if (this.stumbleTimer > 0) this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);

    if (tank.brakeImpulse > 0.75 && !this.isOutside && this.stumbleTimer <= 0) {
      this.stumbleTimer = 0.8;
    }

    if (player.mode === 'outside' && !this.isOutside) {
      this.isOutside = true;
      this.scene.add(this.group);
      this.worldPos.copy(player.worldPos).add(new THREE.Vector3(1.2, 0, 1.2));
      this.scavengeCooldown = 12;
    } else if (player.mode !== 'outside' && this.isOutside) {
      this.isOutside = false;
      this.tankGroup.add(this.group);
      this.localPos.set(0.35, LOWER_FLOOR_Y, 3.8);
      this.behavior = 'follow';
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

    // Severe storm fear: dog hides under the bed and whimpers!
    const scaredByStorm =
      !this.isOutside &&
      weather &&
      weather.stormIntensity > 0.68 &&
      weather.phase !== 'eye' &&
      weather.phase !== 'aftermath';
    if (scaredByStorm) {
      if (this.behavior !== 'hide_storm') {
        this.behavior = 'hide_storm';
        this.targetLocal.set(-1.02, LOWER_FLOOR_Y, -0.55); // under the bedroom bunk
        this.behaviorTimer = 15;
        if (addLog) addLog(`${state.config.dogName} is scared of the storm and crawled under the bed.`, 'warn');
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
      const goal = player.worldPos.clone().add(new THREE.Vector3(1.3, 0, 1.1));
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
      this.group.position.copy(this.worldPos);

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
    } else {
      this.behaviorTimer -= dt;
      if (this.behaviorTimer <= 0) {
        const roll = Math.random();
        const roofChance = player.mode === 'inside' && player.floorLevel === 2 ? 0.36 : 0.18;
        if (roll < roofChance) {
          // r20b: go up to Rusty's roof-deck play patch
          this.behavior = 'roof_play';
          this.targetLocal.set(
            -0.94 + (Math.random() - 0.5) * 0.70,
            ROOF_Y,
            -0.72 + (Math.random() - 0.5) * 0.56
          );
          this.behaviorTimer = 14 + Math.random() * 12;
          this._roofHopTimer = 3.2;
        } else if (roll < roofChance + 0.30) {
          this.behavior = 'sleep';
          // r20: pick either dog bed (lower bedroom bed or upper-floor bed) — prefer player's floor, else nearest
          const lowerBed = { x: 1.14, y: LOWER_FLOOR_Y, z: -0.75 };
          const upperBed = { x: 0.04, y: UPPER_FLOOR_Y, z: -3.88 };
          let chosenBed = lowerBed;
          if (player.mode === 'inside' && player.floorLevel === 1) {
            chosenBed = upperBed;
          } else if (player.mode === 'inside' && player.floorLevel === 0) {
            chosenBed = lowerBed;
          } else {
            const dLow = Math.hypot(this.localPos.x - lowerBed.x, this.localPos.y - lowerBed.y, this.localPos.z - lowerBed.z);
            const dUp = Math.hypot(this.localPos.x - upperBed.x, this.localPos.y - upperBed.y, this.localPos.z - upperBed.z);
            chosenBed = dUp < dLow ? upperBed : lowerBed;
          }
          this.targetLocal.set(chosenBed.x, chosenBed.y, chosenBed.z);
          this.behaviorTimer = 14 + Math.random() * 10;
        } else if (roll < roofChance + 0.50) {
          this.behavior = 'window';
          this.targetLocal.set(0.25, LOWER_FLOOR_Y, -3.15);
          this.behaviorTimer = 10 + Math.random() * 8;
        } else if (roll < roofChance + 0.68) {
          this.behavior = 'conservatory';
          this.targetLocal.set(0.0, UPPER_FLOOR_Y, -2.95);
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
          this.targetLocal.set(
            -0.94 + (Math.random() - 0.5) * 0.72,
            ROOF_Y,
            -0.72 + (Math.random() - 0.5) * 0.56
          );
        }
      }

      if (this.behavior === 'follow' && player.mode === 'inside') {
        const fy = player.floorLevel === 2 ? ROOF_Y : player.floorLevel === 1 ? UPPER_FLOOR_Y : LOWER_FLOOR_Y;
        const pxUnscaled = player.localPos.x / BODY_SCALE_X;
        this.targetLocal.set(
          THREE.MathUtils.clamp(pxUnscaled + 0.45, -1.1, player.floorLevel === 2 ? 0.55 : 1.1),
          fy,
          THREE.MathUtils.clamp(player.localPos.z + 0.55, player.floorLevel === 2 ? -1.0 : -3.3, player.floorLevel === 2 ? 2.9 : 3.5)
        );
      }

      if (Math.abs(this.targetLocal.y - this.localPos.y) > 0.5) {
        const toOrFromRoof = this.targetLocal.y > UPPER_FLOOR_Y + 0.5 || this.localPos.y > UPPER_FLOOR_Y + 0.5;
        this.localPos.y = this.targetLocal.y;
        if (toOrFromRoof) {
          this.localPos.x = this.targetLocal.y > UPPER_FLOOR_Y + 0.5 ? -0.95 : -0.35;
          this.localPos.z = this.targetLocal.y > UPPER_FLOOR_Y + 0.5 ? 0.55 : 0.95;
        } else {
          this.localPos.x = -0.3;
          this.localPos.z = 1.4;
        }
      }

      const dx = this.targetLocal.x - this.localPos.x;
      const dz = this.targetLocal.z - this.localPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.22) {
        const spd = 1.65;
        this.localPos.x += (dx / dist) * spd * dt;
        this.localPos.z += (dz / dist) * spd * dt;
        this.group.rotation.y = Math.atan2(-dx, -dz);
        isMoving = true;
      } else if (this.behavior === 'window') {
        this.group.rotation.y = 0;
      }

      this.group.position.copy(this.localPos); this.group.position.x *= BODY_SCALE_X;
    }

    // Animations + gentle breathing
    const happyWag = (state.dogNeeds.happiness / 100) * 0.55 + (this.behavior === 'alert' || this.behavior === 'roof_play' ? 0.4 : 0.12);
    this.tailPivot.rotation.y = Math.sin(t * (6 + happyWag * 8)) * happyWag;
    if (this.torsoMesh) {
      const breath = 1.0 + Math.sin(t * 2.4) * 0.028;
      this.torsoMesh.scale.set(breath, 1.0, breath);
    }

    if (this.stumbleTimer > 0) {
      this.bodyGroup.rotation.z = Math.sin(this.stumbleTimer * 24) * 0.30;
      this.bodyGroup.position.y = 0;
    } else if (!isMoving && this.behavior === 'hide_storm') {
      // Crouched flat & shivering under the bed
      this.bodyGroup.position.y = -0.24;
      this.bodyGroup.rotation.z = Math.sin(t * 28) * 0.04;
      this.bodyGroup.rotation.x = 0.08;
      this.headGroup.rotation.x = 0.28;
    } else if (!isMoving && this.behavior === 'sleep') {
      this.bodyGroup.position.y = -0.20;
      this.bodyGroup.rotation.z = 0.22;
      this.bodyGroup.rotation.x = 0;
      this.headGroup.rotation.x = 0.22;
    } else if (!isMoving && (this.behavior === 'conservatory' || this.behavior === 'sit')) {
      this.bodyGroup.position.y = -0.04;
      this.bodyGroup.rotation.x = -0.18;
      this.bodyGroup.rotation.z = 0;
      this.headGroup.rotation.x = 0.12 + Math.sin(t * 2.2) * 0.05;
    } else {
      this.bodyGroup.position.y = 0;
      this.bodyGroup.rotation.x = 0;
      this.bodyGroup.rotation.z = 0;
      this.headGroup.rotation.x = Math.sin(t * 2.5) * 0.07;
    }

    if (isMoving) {
      this.walkPhase += dt * 11;
      this.legs[0].rotation.x = Math.sin(this.walkPhase) * 0.55;
      this.legs[1].rotation.x = -Math.sin(this.walkPhase) * 0.55;
      this.legs[2].rotation.x = -Math.sin(this.walkPhase) * 0.55;
      this.legs[3].rotation.x = Math.sin(this.walkPhase) * 0.55;
    } else {
      for (const l of this.legs) l.rotation.x *= 0.85;
    }
  }
}
