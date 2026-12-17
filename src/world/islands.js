import * as THREE from 'three';
import { SEA_LEVEL } from './ocean.js?v=20261217133650';

// r28 (owner #3): rare to occasional distant island silhouettes on the side of the boat.
// They spawn far enough away (~150-235 m, inside the 280 m camera far plane) and use a flat,
// unlit hazy blue-grey material so only smooth hilly silhouettes read against the horizon.

function mergeGeos(geos) {
  const parts = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  let total = 0;
  for (const g of parts) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3);
  let offset = 0;
  for (const g of parts) {
    pos.set(g.attributes.position.array, offset);
    offset += g.attributes.position.count * 3;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.computeVertexNormals();
  for (const g of parts) g.dispose();
  return out;
}

export class DistantIslands {
  constructor(scene, ocean = null, addLog = null) {
    this.scene = scene;
    this.ocean = ocean;
    this.addLog = addLog;
    this.islands = [];
    this.timer = 18 + Math.random() * 16; // first sighting after ~18-34 s of sailing
    this.maxActive = 2;
    this.spawnCount = 0;
    this._fwd = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._toTank = new THREE.Vector3();
    this._dayColor = new THREE.Color(0x5d7a92);
    this._nightColor = new THREE.Color(0x070d16);
    this._goldenColor = new THREE.Color(0xb78d76);
    this._col = new THREE.Color();
  }

  _buildGeometry(big) {
    const peaks = [];
    if (big) {
      // Longer multi-peak ridge
      const n = 4 + Math.floor(Math.random() * 2);
      const span = 130 + Math.random() * 70;
      for (let i = 0; i < n; i++) {
        const f = n > 1 ? i / (n - 1) - 0.5 : 0;
        const x = f * span + (Math.random() - 0.5) * 10;
        const radius = 34 + Math.random() * 26 + (1 - Math.abs(f) * 1.4) * 26;
        const height = 26 + Math.random() * 20 + (1 - Math.abs(f) * 1.6) * 18;
        const cone = new THREE.ConeGeometry(radius, height, 7, 1);
        cone.translate(x, height * 0.5 - 0.6, (Math.random() - 0.5) * 10);
        peaks.push(cone);
      }
    } else {
      // Small single/twin-hill islet
      const n = Math.random() < 0.4 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * (18 + Math.random() * 10);
        const radius = 14 + Math.random() * 12;
        const height = 10 + Math.random() * 11;
        const cone = new THREE.ConeGeometry(radius, height, 6, 1);
        cone.translate(x, height * 0.5 - 0.5, 0);
        peaks.push(cone);
      }
    }
    return mergeGeos(peaks);
  }

  spawnIsland(opts = {}) {
    if (this.islands.length >= this.maxActive + 1) return null;
    const big = opts.big != null ? !!opts.big : Math.random() < 0.4;
    const side = opts.side != null ? (opts.side < 0 ? -1 : 1) : Math.random() < 0.5 ? -1 : 1;
    const dist = opts.dist != null ? opts.dist : big ? 180 + Math.random() * 55 : 145 + Math.random() * 65;
    const fwd = opts.fwd ? opts.fwd : this._fwd.set(0, 0, -1);
    const tankPos = opts.tankPos;
    if (!tankPos) return null;

    this._right.set(-fwd.z, 0, fwd.x).normalize();
    const ahead = (Math.random() - 0.3) * 70; // mostly to the beam, a little ahead
    const x = tankPos.x + this._right.x * side * dist + fwd.x * ahead;
    const z = tankPos.z + this._right.z * side * dist + fwd.z * ahead;

    const geo = this._buildGeometry(big);
    const mat = new THREE.MeshBasicMaterial({ color: this._dayColor.clone(), fog: true });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, SEA_LEVEL - 0.4, z);
    // Align the ridge long axis with the boat's forward direction so it reads as a wide silhouette
    mesh.rotation.y = Math.atan2(fwd.x, fwd.z) + Math.PI / 2;
    mesh.frustumCulled = true;
    this.scene.add(mesh);

    const island = {
      mesh,
      mat,
      big,
      side,
      age: 0,
      life: (big ? 260 : 220) + Math.random() * 120,
      dist,
      logged: false,
    };
    this.islands.push(island);
    this.spawnCount++;
    if (this.addLog) {
      this.addLog(`Distant ${big ? 'island' : 'islet'} silhouettes appear off the ${side < 0 ? 'port' : 'starboard'} beam.`, 'info');
    }
    return island;
  }

  reset() {
    for (const isl of this.islands) {
      this.scene.remove(isl.mesh);
      isl.mesh.geometry.dispose();
      isl.mat.dispose();
    }
    this.islands = [];
    this.timer = 18 + Math.random() * 16;
  }

  update(dt, tankPos, tankFwd, weather = null, dayFraction = 0.45) {
    const wCur = typeof weather === 'string' ? weather : (weather && weather.current) || 'clear';
    const isGolden = wCur === 'sunrise' || wCur === 'sunset';
    const isNight = wCur !== 'sunrise' && wCur !== 'sunset' && dayFraction < 0.25 || dayFraction > 0.78;
    const sunElev = Math.sin((dayFraction - 0.25) * Math.PI * 2);
    const dayF = THREE.MathUtils.clamp((sunElev + 0.18) / 0.55, 0, 1);
    const litF = isGolden ? 1 : dayF;

    // Rare to occasional spawning: one sighting every ~70-165 s, at most 2 at once
    if (this.islands.length < this.maxActive && tankFwd) {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.timer = 70 + Math.random() * 95;
        this._fwd.copy(tankFwd);
        this.spawnIsland({ tankPos, fwd: this._fwd });
      }
    }

    for (let i = this.islands.length - 1; i >= 0; i--) {
      const isl = this.islands[i];
      isl.age += dt;
      this._toTank.set(tankPos.x - isl.mesh.position.x, 0, tankPos.z - isl.mesh.position.z);
      const d = this._toTank.length();
      if (isl.age >= isl.life || d > 255 || d < 55) {
        this.scene.remove(isl.mesh);
        isl.mesh.geometry.dispose();
        isl.mat.dispose();
        this.islands.splice(i, 1);
        continue;
      }
      // Silhouette colour: hazy blue-grey by day, near-black at night, warm dusty haze at golden hour
      if (isGolden) this._col.copy(this._goldenColor).multiplyScalar(0.85 + 0.15 * litF);
      else this._col.copy(this._nightColor).lerp(this._dayColor, Math.pow(litF, 0.8));
      // Distance haze toward the scene fog colour (already warm/blue per weather)
      const haze = THREE.MathUtils.clamp(0.28 + (d - 120) / 320, 0.28, 0.72);
      isl.mat.color.copy(this._col).lerp(this.scene.fog ? this.scene.fog.color : this._dayColor, haze * 0.55);
      isl.mat.opacity = 1;
    }
  }
}
