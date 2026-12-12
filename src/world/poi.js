import * as THREE from 'three';

const POI_TYPES = [
  { id: 'polar_station', name: 'Abandoned Polar Station', color: 0xd97706 },
  { id: 'fuel_depot', name: 'Frozen Supply Depot', color: 0x64748b },
  { id: 'crashed_plane', name: 'Crashed Cargo Plane', color: 0x94a3b8 },
  { id: 'supply_crate', name: 'Airdrop Supply Cache', color: 0x22c55e },
  { id: 'abandoned_vehicle', name: 'Abandoned Snow-Cat', color: 0xb45309 },
  { id: 'trader_caravan', name: 'Wandering Trader Caravan', color: 0x38bdf8 },
];

const LOOT_TYPES = [
  { key: 'food', label: 'Food Tins', min: 2, max: 5, color: 0xf59e0b },
  { key: 'dogFood', label: 'Dog Food', min: 1, max: 3, color: 0xd97706 },
  { key: 'ammo', label: 'Ammo Box', min: 8, max: 20, color: 0xef4444 },
  { key: 'parts', label: 'Spare Parts', min: 2, max: 4, color: 0x94a3b8 },
  { key: 'scrap', label: 'Scrap Metal', min: 2, max: 5, color: 0x71717a },
  { key: 'meds', label: 'Medicine / Medkit', min: 1, max: 2, color: 0x22c55e },
  { key: 'seeds', label: 'Seed Pack', min: 1, max: 3, color: 0x84cc16 },
  { key: 'filters', label: 'Water Filter', min: 1, max: 2, color: 0x38bdf8 },
  { key: 'cloth', label: 'Cloth Bundle', min: 1, max: 3, color: 0xe2e8f0 },
  { key: 'smokeGrenades', label: 'Smoke Grenade', min: 1, max: 2, color: 0x9ca3af },
];

export class POIManager {
  constructor(scene, route) {
    this.scene = scene;
    this.route = route;
    this.pois = [];
    this.nextSpawnS = 95; // First POI fairly close so player sees it on map soon
    this.idCounter = 1;
  }

  reset(startS = 0) {
    for (const p of this.pois) {
      this.scene.remove(p.group);
    }
    this.pois = [];
    this.nextSpawnS = Math.max(95, startS + 140);
  }

  update(tankS, theme, time) {
    // Spawn POIs ahead up to tankS + 420m
    while (this.nextSpawnS < tankS + 420) {
      this.spawnPOI(this.nextSpawnS, theme);
      this.nextSpawnS += 210 + Math.random() * 140;
    }

    // Remove POIs far behind
    for (let i = this.pois.length - 1; i >= 0; i--) {
      if (this.pois[i].s < tankS - 180) {
        this.scene.remove(this.pois[i].group);
        this.pois.splice(i, 1);
      }
    }

    // Pulse glowing loot items & beacon lights
    for (const p of this.pois) {
      for (const item of p.loot) {
        if (!item.collected && item.mesh) {
          item.mesh.rotation.y = time * 1.4 + item.phase;
          item.mesh.position.y = item.baseY + Math.sin(time * 2.5 + item.phase) * 0.08;
        }
      }
      if (p.beacon) {
        p.beacon.intensity = 1.2 + Math.sin(time * 4.5 + p.s) * 0.7;
      }
    }
  }

  spawnPOI(s, theme) {
    const isTrader = Math.random() < 0.14;
    const typeInfo = isTrader
      ? POI_TYPES[5]
      : POI_TYPES[Math.floor(Math.random() * 5)];

    const side = Math.random() < 0.5 ? -1 : 1;
    const offset = side * (14 + Math.random() * 12);
    const cx = this.route.getCenterX(s);
    const x = cx + offset;
    const z = -s;
    const y = this.route.getHeight(x, z, theme);

    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;

    const loot = [];
    const addLoot = (lx, ly, lz) => {
      const def = LOOT_TYPES[Math.floor(Math.random() * LOOT_TYPES.length)];
      const qty = def.min + Math.floor(Math.random() * (def.max - def.min + 1));
      const mat = new THREE.MeshStandardMaterial({
        color: def.color,
        emissive: def.color,
        emissiveIntensity: 0.65,
        roughness: 0.35,
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.42), mat);
      mesh.position.set(lx, ly, lz);
      mesh.castShadow = true;
      group.add(mesh);

      loot.push({
        id: `loot_${this.idCounter++}`,
        key: def.key,
        label: def.label,
        qty,
        mesh,
        baseY: ly,
        phase: Math.random() * 6.28,
        collected: false,
      });
    };

    const wallMat = new THREE.MeshStandardMaterial({ color: typeInfo.color, roughness: 0.85, metalness: 0.25 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.9, metalness: 0.4 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xe6f0fa, roughness: 0.9 });

    if (typeInfo.id === 'polar_station' || typeInfo.id === 'fuel_depot') {
      // Walkable 3-walled shelter with roof & doorway facing the road
      const floor = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.2, 5.2), darkMat);
      floor.position.y = 0.1;
      group.add(floor);

      const backWall = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3.0, 0.25), wallMat);
      backWall.position.set(0, 1.6, -2.5);
      backWall.castShadow = true;
      group.add(backWall);

      const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.25, 3.0, 5.2), wallMat);
      leftWall.position.set(-3.0, 1.6, 0);
      group.add(leftWall);

      const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.25, 3.0, 5.2), wallMat);
      rightWall.position.set(3.0, 1.6, 0);
      group.add(rightWall);

      const roof = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.25, 5.6), darkMat);
      roof.position.set(0, 3.2, 0);
      group.add(roof);

      if (theme === 'polar') {
        const snowCap = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.22, 5.4), snowMat);
        snowCap.position.set(0, 3.4, 0);
        group.add(snowCap);
      }

      // Radio mast on roof
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.5, 6), darkMat);
      mast.position.set(2.2, 5.4, -1.8);
      group.add(mast);

      addLoot(-1.5, 0.5, -1.2);
      addLoot(0.2, 0.5, -1.5);
      addLoot(1.6, 0.5, -0.6);
    } else if (typeInfo.id === 'crashed_plane') {
      // Tilted fuselage + broken wing
      const body = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.1, 10, 10), wallMat);
      body.rotation.z = Math.PI * 0.45;
      body.position.set(0, 1.1, 0);
      body.castShadow = true;
      group.add(body);

      const wing = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.25, 2.2), darkMat);
      wing.position.set(0.5, 1.2, 0.6);
      wing.rotation.z = 0.22;
      group.add(wing);

      addLoot(-2.2, 0.45, 1.8);
      addLoot(1.4, 0.45, 2.1);
      addLoot(3.2, 0.45, 0.8);
    } else if (typeInfo.id === 'trader_caravan') {
      // Warm-lit caravan wagon with lantern
      const wagon = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.6, 2.8), wallMat);
      wagon.position.set(0, 1.6, 0);
      wagon.castShadow = true;
      group.add(wagon);

      const awning = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.12, 2.2), new THREE.MeshStandardMaterial({ color: 0xea580c }));
      awning.position.set(0, 2.6, 2.1);
      awning.rotation.x = 0.22;
      group.add(awning);

      // Trader NPC figure
      const trader = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 1.65, 8), new THREE.MeshStandardMaterial({ color: 0x0f766e }));
      trader.position.set(0, 0.85, 2.2);
      group.add(trader);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), new THREE.MeshStandardMaterial({ color: 0xf1c27d }));
      head.position.set(0, 1.85, 2.2);
      group.add(head);

      addLoot(-1.5, 0.45, 2.0);
    } else {
      // Supply crate cluster or abandoned snow-cat
      const hull = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.7, 2.2), wallMat);
      hull.position.set(0, 1.0, 0);
      hull.castShadow = true;
      group.add(hull);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.1, 2.0), darkMat);
      cab.position.set(0.9, 2.1, 0);
      group.add(cab);

      addLoot(-1.2, 0.45, 1.7);
      addLoot(0.8, 0.45, 1.9);
    }

    // Glowing flare/beacon pole so POIs are visible in blizzards
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 4.2, 6), darkMat);
    pole.position.set(0, 2.1, 2.8);
    group.add(pole);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 8, 8),
      new THREE.MeshBasicMaterial({ color: isTrader ? 0x38bdf8 : 0xff7b29 })
    );
    bulb.position.set(0, 4.2, 2.8);
    group.add(bulb);

    const beacon = null; // owner: fewer outside light sources (bulb mesh still glows, no light cast)

    this.scene.add(group);
    this.pois.push({
      id: `poi_${this.idCounter++}`,
      type: typeInfo.id,
      name: typeInfo.name,
      isTrader,
      s,
      pos: new THREE.Vector3(x, y, z),
      group,
      loot,
      beacon,
      traded: false,
    });
  }

  getNextPOI(tankS) {
    let best = null;
    let bestDist = Infinity;
    for (const p of this.pois) {
      const ds = p.s - tankS;
      if (ds > -45 && ds < bestDist) {
        bestDist = ds;
        best = p;
      }
    }
    return best ? { poi: best, deltaS: bestDist } : null;
  }

  getNearbyInteractable(worldPos) {
    let closest = null;
    let bestD = 3.2;

    for (const p of this.pois) {
      if (p.pos.distanceTo(worldPos) > 18) continue;

      if (p.isTrader) {
        const traderWorld = new THREE.Vector3(0, 1.2, 2.2).applyMatrix4(p.group.matrixWorld);
        const d = traderWorld.distanceTo(worldPos);
        if (d < 3.6 && d < bestD) {
          bestD = d;
          closest = { kind: 'trader', poi: p, prompt: `E: Barter with ${p.name}` };
        }
      }

      for (const item of p.loot) {
        if (item.collected) continue;
        const itemWorld = new THREE.Vector3();
        item.mesh.getWorldPosition(itemWorld);
        const d = itemWorld.distanceTo(worldPos);
        if (d < bestD) {
          bestD = d;
          closest = {
            kind: 'loot',
            poi: p,
            item,
            prompt: `E: Loot ${item.label} (+${item.qty})`,
          };
        }
      }
    }
    return closest;
  }
}
