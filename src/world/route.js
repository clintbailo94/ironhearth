import * as THREE from 'three';
import { fbm2D } from './noise.js?v=20261222121435';

// Endless gently curving route progressing toward -Z as distance `s` (in metres) increases.
// Tank drives along s += speed * dt.

export class Route {
  constructor(seed = 42) {
    this.seed = seed;
    // World-map journeys: when set, terrain shape follows the region under the route (blended
    // over ~120 m at region borders) and the `theme` argument of getHeight is ignored.
    this.themeAt = null;
  }

  // Centreline X for a given distance s (metres)
  getCenterX(s) {
    return (
      Math.sin(s * 0.0045) * 42 +
      Math.sin(s * 0.011 + 1.3) * 16 +
      Math.cos(s * 0.0019 + 0.6) * 65
    );
  }

  // Approximate dX/ds for heading
  getSlopeX(s) {
    return (
      Math.cos(s * 0.0045) * 42 * 0.0045 +
      Math.cos(s * 0.011 + 1.3) * 16 * 0.011 -
      Math.sin(s * 0.0019 + 0.6) * 65 * 0.0019
    );
  }

  // World position on the route centreline for distance s
  getPoint(s, target = new THREE.Vector3(), theme = 'polar') {
    const x = this.getCenterX(s);
    const z = -s;
    const y = this.getHeight(x, z, theme);
    return target.set(x, y, z);
  }

  // Forward unit tangent along the route
  getTangent(s, target = new THREE.Vector3(), theme = 'polar') {
    const eps = 1.5;
    const p0 = this.getPoint(s - eps, new THREE.Vector3(), theme);
    const p1 = this.getPoint(s + eps, new THREE.Vector3(), theme);
    return target.subVectors(p1, p0).normalize();
  }

  // Terrain heightfield y(x, z) — smooth gently rolling hills along the track,
  // rougher ridges & dunes further off the track.
  getHeight(x, z, theme = 'polar') {
    if (this.themeAt) {
      const s = -z;
      const ta = this.themeAt(s - 60);
      const tb = this.themeAt(s);
      const tc = this.themeAt(s + 60);
      if (ta === tb && tb === tc) return this._heightFor(x, z, tb);
      const w = new Map();
      const offs = [-60, -30, 0, 30, 60];
      const wts = [1, 2, 3, 2, 1];
      for (let i = 0; i < 5; i++) {
        const th = this.themeAt(s + offs[i]);
        w.set(th, (w.get(th) || 0) + wts[i]);
      }
      let h = 0;
      for (const [th, wt] of w) h += this._heightFor(x, z, th) * wt;
      return h / 9;
    }
    return this._heightFor(x, z, theme);
  }

  _heightFor(x, z, theme = 'polar') {
    const s = -z;
    const cx = this.getCenterX(s);
    const distFromTrack = Math.abs(x - cx);

    // Open sea (Earth journeys): flat sea floor just under the water plane (y 0.42) so the tank floats
    if (theme === 'ocean') {
      return -3.2 + fbm2D(x * 0.02, z * 0.02, 2, this.seed + 333) * 0.3; // r11: deep under the storm swell
    }
    // Flooded coastline & toxic swamp stay near water level y=0 along the route
    if (theme === 'flooded') {
      const bank = Math.max(0, (distFromTrack - 18) * 0.08);
      const ripples = fbm2D(x * 0.015, z * 0.015, 2, this.seed + 111) * 0.65;
      return Math.min(3.5, bank + ripples * 0.35);
    }
    if (theme === 'swamp') {
      const hummock = Math.max(0, (distFromTrack - 7) / 18);
      const bump = fbm2D(x * 0.025, z * 0.025, 2, this.seed + 222) * 1.4;
      return 0.06 + Math.max(0, bump) * Math.min(1, hummock);
    }

    // Broad gentle rolling elevation along route
    const broadScale = theme === 'highway' ? 0.35 : theme === 'canyon' ? 0.45 : theme === 'grassland' ? 0.65 : 1.0;
    const broad =
      (fbm2D(x * 0.0042, z * 0.0042, 3, this.seed) * 9.5 +
        Math.sin(s * 0.008) * 2.4) * broadScale;

    // Off-track detail (sastrugi / hills / dunes / canyon walls)
    const trackFlatten = Math.min(1, Math.max(0, (distFromTrack - 4.5) / 14));
    const smoothFlat = trackFlatten * trackFlatten * (3 - 2 * trackFlatten);

    let detailAmp = 4.2;
    let detailFreq = 0.022;
    if (theme === 'desert') {
      detailAmp = 6.8;
      detailFreq = 0.018;
    } else if (theme === 'city' || theme === 'highway') {
      detailAmp = 1.1;
      detailFreq = 0.03;
    } else if (theme === 'polar') {
      detailAmp = 4.8;
      detailFreq = 0.02;
    } else if (theme === 'volcanic') {
      detailAmp = 6.2;
      detailFreq = 0.026;
    } else if (theme === 'canyon') {
      // Stepped canyon mesa walls rising sharply away from the dry riverbed
      const wallStep = Math.max(0, (distFromTrack - 14) / 22);
      const mesa = Math.min(16, Math.pow(wallStep, 1.4) * 14);
      const detail = fbm2D(x * 0.025, z * 0.025, 2, this.seed + 500) * 2.4;
      return broad + mesa + detail * smoothFlat;
    } else if (theme === 'jungle') {
      detailAmp = 4.5;
      detailFreq = 0.024;
    } else if (theme === 'grassland') {
      detailAmp = 3.2;
      detailFreq = 0.016;
    }

    const detail = fbm2D(x * detailFreq, z * detailFreq, 3, this.seed + 500) * detailAmp;
    // Slight track rut depression where treads run
    const rut = distFromTrack < 3.4 ? -0.14 * Math.cos((distFromTrack / 3.4) * Math.PI * 0.5) : 0;

    return broad + detail * smoothFlat + rut;
  }

  // Surface normal at (x, z)
  getNormal(x, z, theme = 'polar', target = new THREE.Vector3()) {
    const e = 1.2;
    const hL = this.getHeight(x - e, z, theme);
    const hR = this.getHeight(x + e, z, theme);
    const hD = this.getHeight(x, z - e, theme);
    const hU = this.getHeight(x, z + e, theme);
    return target.set(hL - hR, 2 * e, hD - hU).normalize();
  }
}
