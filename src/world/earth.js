// Real-Earth journeys: terrain classes from Natural Earth + Koppen-Geiger (Beck et al. 2018),
// cities from Natural Earth, A* routing on a 0.25 degree grid, real distances (haversine).
// The 3D route distance `s` is local to this play session; the journey keeps an `offset` so
// D = s + offset is the true distance travelled since the start city (keeps 3D coordinates small).

import { noise2D } from './noise.js?v=20261217133650';

export const K = 111320; // map units per degree (x = lon*K, y = -lat*K)
export const CLS = {
  SEA: 0, LAKE: 1, ICE: 2, TUNDRA: 3, HOTDESERT: 4, COLDDESERT: 5, DRYSTEPPE: 6, STEPPE: 7,
  RAINFOREST: 8, SAVANNA: 9, TEMPERATE: 10, FOREST: 11, MOUNTAIN: 12, CITY: 13, WETLAND: 14,
};
// 3D theme per class ('ocean' = open water: the tank floats)
export const CLASS_THEME = ['ocean', 'ocean', 'polar', 'polar', 'desert', 'ash', 'canyon', 'grassland', 'jungle', 'grassland', 'grassland', 'forest', 'canyon', 'city', 'swamp'];
// map pattern family per class (see landColour in mapui.js)
export const CLASS_PATTERN = ['sea', 'sea', 'polar', 'polar', 'desert', 'ash', 'canyon', 'grassland', 'jungle', 'grassland', 'grassland', 'forest', 'canyon', 'city', 'swamp'];
export const CLASS_COLOURS = [
  [30, 66, 99], [44, 96, 134], [232, 238, 244], [152, 160, 140], [218, 190, 128], [176, 168, 146], [190, 128, 82],
  [168, 170, 104], [38, 108, 48], [156, 158, 72], [116, 158, 84], [46, 96, 56], [128, 108, 96], [150, 146, 140], [72, 108, 92],
];
export const GEAR_MPH = [4, 10, 18];
export const GEAR_MPS = GEAR_MPH.map((m) => m * 0.44704);
export const SEA_MPS = 18 * 0.44704;

const R = 6371008.8;
const D2R = Math.PI / 180;
const GW = 1440;
const GH = 720;
const GSTEP = 0.25;

export function wrapLon(l) {
  return ((((l + 180) % 360) + 360) % 360) - 180;
}

export function warpLatLon(lat, lon) {
  const x = lon * K;
  const y = -lat * K;
  const lat2 = lat + noise2D(x / 4200, y / 4200, 11) * 0.045 + noise2D(x / 900, y / 900, 12) * 0.012;
  const lon2 = lon + noise2D(x / 4200, y / 4200, 13) * 0.045 + noise2D(x / 900, y / 900, 14) * 0.012;
  return [lat2, lon2];
}

export function haversine(lat1, lon1, lat2, lon2) {
  const p1 = lat1 * D2R;
  const p2 = lat2 * D2R;
  const dp = p2 - p1;
  const dl = (lon2 - lon1) * D2R;
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function bearing(lat1, lon1, lat2, lon2) {
  const p1 = lat1 * D2R;
  const p2 = lat2 * D2R;
  const dl = (lon2 - lon1) * D2R;
  return Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl));
}

// point `dist` metres from (lat, lon) along bearing `brg` (radians)
export function destPoint(lat, lon, brg, dist) {
  const d = dist / R;
  const p1 = lat * D2R;
  const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(brg));
  const l2 = lon * D2R + Math.atan2(Math.sin(brg) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
  return [p2 / D2R, l2 / D2R];
}

function isWater(c) {
  return c === CLS.SEA || c === CLS.LAKE;
}

async function imageData(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url}`);
  const blob = await res.blob();
  let bmp;
  try {
    bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  } catch (_) {
    bmp = await createImageBitmap(blob);
  }
  const c = document.createElement('canvas');
  c.width = bmp.width;
  c.height = bmp.height;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0);
  const d = ctx.getImageData(0, 0, bmp.width, bmp.height);
  if (bmp.close) bmp.close();
  return d;
}

// ------------------------------------------------------------------ binary heap (typed arrays)
class Heap {
  constructor(cap = 1 << 18) {
    this.ids = new Int32Array(cap);
    this.keys = new Float64Array(cap);
    this.n = 0;
  }
  clear() {
    this.n = 0;
  }
  push(id, key) {
    if (this.n >= this.ids.length) {
      const ni = new Int32Array(this.ids.length * 2);
      ni.set(this.ids);
      const nk = new Float64Array(this.keys.length * 2);
      nk.set(this.keys);
      this.ids = ni;
      this.keys = nk;
    }
    let i = this.n++;
    const ids = this.ids;
    const keys = this.keys;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (keys[p] <= key) break;
      ids[i] = ids[p];
      keys[i] = keys[p];
      i = p;
    }
    ids[i] = id;
    keys[i] = key;
  }
  pop() {
    const ids = this.ids;
    const keys = this.keys;
    const top = ids[0];
    const n = --this.n;
    if (n > 0) {
      const id = ids[n];
      const key = keys[n];
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && keys[c + 1] < keys[c]) c++;
        if (keys[c] >= key) break;
        ids[i] = ids[c];
        keys[i] = keys[c];
        i = c;
      }
      ids[i] = id;
      keys[i] = key;
    }
    return top;
  }
}

// ------------------------------------------------------------------ data
export class EarthData {
  constructor(base = 'assets/earth/') {
    this.base = base;
    this.ready = false;
    this._promise = null;
  }

  load() {
    if (!this._promise) this._promise = this._load();
    return this._promise;
  }

  async _load() {
    const [json, cls, areas] = await Promise.all([
      fetch(this.base + 'earth.json').then((r) => r.json()),
      imageData(this.base + 'classes.png'),
      imageData(this.base + 'areas.png'),
    ]);
    this.W = cls.width;
    this.H = cls.height;
    const n = this.W * this.H;
    this.cls = new Uint8Array(n);
    for (let i = 0; i < n; i++) this.cls[i] = cls.data[i * 4];
    this.AW = areas.width;
    this.AH = areas.height;
    const an = this.AW * this.AH;
    this.country = new Uint8Array(an);
    this.region = new Uint16Array(an);
    for (let i = 0; i < an; i++) {
      this.country[i] = areas.data[i * 4];
      this.region[i] = areas.data[i * 4 + 1] | (areas.data[i * 4 + 2] << 8);
    }
    this.classNames = json.classes;
    this.countryNames = json.countries;
    this.regionNames = json.regions;
    this.cities = json.cities.map((c, i) => ({ id: i, name: c[0], country: c[1], lat: c[2], lon: c[3], pop: c[4], cap: !!c[5] }));

    // routing grid: per-cell time factor relative to driving on open land in top gear
    this.gcost = new Float32Array(GW * GH);
    this.gwater = new Uint8Array(GW * GH);
    this.glat = new Float64Array(GH);
    for (let j = 0; j < GH; j++) this.glat[j] = 90 - (j + 0.5) * GSTEP;
    const seaFactor = GEAR_MPS[2] / SEA_MPS;
    for (let j = 0; j < GH; j++) {
      const lat = this.glat[j];
      for (let i = 0; i < GW; i++) {
        const lon = -180 + (i + 0.5) * GSTEP;
        // majority over a 3x3 sample so thin spits / straits do not flip the cell
        let water = 0;
        let worst = 1;
        for (let a = -1; a <= 1; a++) {
          for (let b = -1; b <= 1; b++) {
            const c = this.classAt(lat + a * 0.08, lon + b * 0.08);
            if (isWater(c)) water++;
            else if (c === CLS.MOUNTAIN) worst = Math.max(worst, 1.35);
            else if (c === CLS.ICE) worst = Math.max(worst, 1.6);
          }
        }
        const k = j * GW + i;
        const w = water >= 4;
        this.gwater[k] = w ? 1 : 0;
        // Sea-based catamaran engine: ocean is fast (1.0), land is heavily penalized so routes sail around continents
        let f = w ? 1.0 : water > 0 ? 3.5 : 14.0;
        if (Math.abs(lat) > 80) f *= 6; // polar pack ice: avoid
        this.gcost[k] = f;
      }
    }
    // r26b (Jarvis): the 0.25 deg grid closes narrow straits, which cut off the whole Mediterranean,
    // Black Sea and Baltic. Re-open real sea links (straits + the Suez/Panama ship canals) as water cells.
    const SEA_LINKS = [
      [[35.97, -6.2], [35.95, -5.6], [36.05, -5.0]],                 // Gibraltar
      [[39.95, 26.0], [40.05, 26.2], [40.2, 26.4], [40.4, 26.65], [40.55, 26.9], [40.65, 27.2]], // Dardanelles -> Marmara
      [[48.45, -124.9], [48.3, -124.0], [48.25, -123.3], [48.4, -122.9]], // Juan de Fuca (Vancouver/Seattle)
      [[-52.4, -68.3], [-52.55, -69.3], [-53.0, -70.4], [-53.15, -70.9]],  // Magellan (Punta Arenas)
      [[36.95, -76.0], [37.5, -76.2], [38.3, -76.35], [39.2, -76.45]], // Chesapeake (Baltimore)
      [[1.2, -49.6], [0.6, -50.3], [0.0, -51.0]],                      // Amazon north channel (Macapa)
      [[40.95, 28.95], [41.1, 29.05], [41.25, 29.12]],               // Bosporus
      [[45.25, 36.45], [45.35, 36.6], [45.45, 36.65]],               // Kerch
      [[56.1, 12.6], [55.7, 12.7], [55.3, 12.85]],                   // Oresund
      [[56.0, 10.9], [55.5, 10.95], [55.0, 11.0], [54.6, 10.9]],     // Great Belt
      [[38.3, 15.6], [38.1, 15.65]],                                 // Messina
      [[60.1, 28.0], [60.0, 29.0], [59.95, 30.2]],                   // Gulf of Finland (St Petersburg)
      [[31.3, 32.3], [30.6, 32.3], [30.0, 32.55], [29.9, 32.55]],    // Suez Canal
      [[9.4, -79.9], [9.1, -79.7], [8.9, -79.55]],                   // Panama Canal
      [[12.65, 43.3], [12.45, 43.4]],                                // Bab-el-Mandeb
    ];
    for (const line of SEA_LINKS) {
      for (let s = 0; s < line.length - 1; s++) {
        const [la0, lo0] = line[s], [la1, lo1] = line[s + 1];
        const n = Math.ceil(Math.hypot(la1 - la0, lo1 - lo0) / (GSTEP * 0.25)) + 1;
        for (let t = 0; t <= n; t++) {
          const la = la0 + (la1 - la0) * t / n, lo = lo0 + (lo1 - lo0) * t / n;
          const j = Math.floor((90 - la) / GSTEP), i = Math.floor((lo + 180) / GSTEP);
          if (j < 0 || j >= GH || i < 0 || i >= GW) continue;
          const k = j * GW + i;
          this.gwater[k] = 1;
          this.gcost[k] = 1.0;
        }
      }
    }
    this._g = new Float64Array(GW * GH);
    this._came = new Int32Array(GW * GH);
    this._closed = new Uint8Array(GW * GH);
    this._heap = new Heap();

    // r26 (owner #18): BFS flood-fill over gwater from Mid-Atlantic open ocean (30N, 40W)
    // Identifies the exact connected component reachable by the ocean-only A* (drops enclosed lakes / inland seas!)
    const oceanReachable = new Uint8Array(GW * GH);
    const seedCell = this._cell(30, -40);
    if (this.gwater[seedCell]) {
      const q = new Int32Array(GW * GH);
      let qh = 0, qt = 0;
      oceanReachable[seedCell] = 1;
      q[qt++] = seedCell;
      while (qh < qt) {
        const k = q[qh++];
        const j = (k / GW) | 0;
        const i = k - j * GW;
        for (let dj = -1; dj <= 1; dj++) {
          const nj = j + dj;
          if (nj < 0 || nj >= GH) continue;
          for (let di = -1; di <= 1; di++) {
            if (!di && !dj) continue;
            let ni = i + di;
            if (ni < 0) ni += GW;
            else if (ni >= GW) ni -= GW;
            const nk = nj * GW + ni;
            if (!oceanReachable[nk] && this.gwater[nk]) {
              oceanReachable[nk] = 1;
              q[qt++] = nk;
            }
          }
        }
      }
    }
    this.oceanReachable = oceanReachable;

    // Filter cities to COASTAL ONLY with verified open-ocean sea link (no inland seas / enclosed lakes!)
    const rawCities = this.cities;
    const coastal = [];
    let totalCoastal = 0;
    let droppedNoSeaRoute = 0;
    const droppedSamples = [];
    for (const c of rawCities) {
      let bestDist = Infinity;
      let seaLat = null;
      let seaLon = null;
      let hasAnyWater = false;
      const baseCell = this._cell(c.lat, c.lon);
      const cj = (baseCell / GW) | 0;
      const ci = baseCell - cj * GW;
      for (let dj = -3; dj <= 3; dj++) {
        const nj = cj + dj;
        if (nj < 0 || nj >= GH) continue;
        const nlat = this.glat[nj];
        for (let di = -3; di <= 3; di++) {
          let ni = ci + di;
          if (ni < 0) ni += GW;
          else if (ni >= GW) ni -= GW;
          const nk = nj * GW + ni;
          if (!this.gwater[nk]) continue;
          const nlon = -180 + (ni + 0.5) * GSTEP;
          const d2 = (nlat - c.lat) ** 2 + (nlon - c.lon) ** 2;
          if (d2 <= 0.56 && this.classAt(nlat, nlon) === CLS.SEA && isWater(this.classAtWarped(nlat, nlon))) {
            hasAnyWater = true;
            if (!oceanReachable[nk]) continue; // enclosed lake/inland sea — drop!
            if (d2 < bestDist) {
              bestDist = d2;
              seaLat = nlat;
              seaLon = nlon;
            }
          }
        }
      }
      if (hasAnyWater) {
        totalCoastal++;
        if (seaLat !== null && bestDist <= 0.56) {
          coastal.push({
            ...c,
            id: coastal.length,
            lat: seaLat,
            lon: seaLon,
            landLat: c.lat,
            landLon: c.lon,
            seaLat,
            seaLon,
            coastal: true,
          });
        } else {
          droppedNoSeaRoute++;
          if (droppedSamples.length < 15) droppedSamples.push(`${c.name} (${c.country})`);
        }
      }
    }
    this.cities = coastal;
    this.coastalCheckStats = { totalCoastal, kept: coastal.length, dropped: droppedNoSeaRoute, droppedSamples };
    this.ready = true;
    return this;
  }

  classAt(lat, lon) {
    let x = Math.floor(((wrapLon(lon) + 180) / 360) * this.W);
    let y = Math.floor(((90 - lat) / 180) * this.H);
    if (x >= this.W) x = this.W - 1;
    if (y < 0) y = 0;
    else if (y >= this.H) y = this.H - 1;
    return this.cls[y * this.W + x];
  }

  classAtWarped(lat, lon) {
    const [lat2, lon2] = warpLatLon(lat, lon);
    const clat = lat2 < -89.99 ? -89.99 : lat2 > 89.99 ? 89.99 : lat2;
    return this.classAt(clat, lon2);
  }

  _areaIdx(lat, lon) {
    let x = Math.floor(((wrapLon(lon) + 180) / 360) * this.AW);
    let y = Math.floor(((90 - lat) / 180) * this.AH);
    if (x >= this.AW) x = this.AW - 1;
    y = Math.max(0, Math.min(this.AH - 1, y));
    return y * this.AW + x;
  }

  countryAt(lat, lon) {
    return this.countryNames[this.country[this._areaIdx(lat, lon)]] || '';
  }

  regionAt(lat, lon) {
    return this.regionNames[this.region[this._areaIdx(lat, lon)]] || '';
  }

  nearestCity(lat, lon, minPop = 0) {
    let best = null;
    let bd = Infinity;
    const cl = Math.cos(lat * D2R);
    for (const c of this.cities) {
      if (c.pop < minPop && !c.cap) continue;
      let dl = Math.abs(c.lon - wrapLon(lon));
      if (dl > 180) dl = 360 - dl;
      const d = (c.lat - lat) ** 2 + (dl * cl) ** 2;
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    return best ? { city: best, dist: haversine(lat, lon, best.lat, best.lon) } : null;
  }

  findCity(name) {
    const q = String(name || '').trim().toLowerCase();
    if (!q) return null;
    return this.cities.find((c) => c.name.toLowerCase() === q) || this.cities.find((c) => c.name.toLowerCase().startsWith(q)) || null;
  }

  searchCities(q, limit = 8) {
    q = String(q || '').trim().toLowerCase();
    if (!q) return [];
    const out = [];
    for (const c of this.cities) {
      const n = c.name.toLowerCase();
      if (n.startsWith(q) || (q.length > 2 && (n.includes(q) || c.country.toLowerCase().startsWith(q)))) {
        out.push(c);
        if (out.length >= limit) break;
      }
    }
    return out;
  }

  _cell(lat, lon) {
    const i = Math.max(0, Math.min(GW - 1, Math.floor((wrapLon(lon) + 180) / GSTEP)));
    const j = Math.max(0, Math.min(GH - 1, Math.floor((90 - lat) / GSTEP)));
    return j * GW + i;
  }

  _nearestSeaCell(lat, lon) {
    const base = this._cell(lat, lon);
    const reach = this.oceanReachable;
    if (this.gwater[base] && (!reach || reach[base]) && isWater(this.classAtWarped(lat, lon))) return base;
    const cj = (base / GW) | 0;
    const ci = base - cj * GW;
    for (let r = 1; r <= 6; r++) {
      let best = -1;
      let bestD = Infinity;
      for (let dj = -r; dj <= r; dj++) {
        const nj = cj + dj;
        if (nj < 0 || nj >= GH) continue;
        const nlat = this.glat[nj];
        for (let di = -r; di <= r; di++) {
          if (Math.abs(dj) !== r && Math.abs(di) !== r) continue;
          let ni = ci + di;
          if (ni < 0) ni += GW;
          else if (ni >= GW) ni -= GW;
          const nk = nj * GW + ni;
          if (!this.gwater[nk]) continue;
          if (reach && !reach[nk]) continue;
          const nlon = -180 + (ni + 0.5) * GSTEP;
          if (!isWater(this.classAtWarped(nlat, nlon))) continue;
          const d = dj * dj + di * di;
          if (d < bestD) { bestD = d; best = nk; }
        }
      }
      if (best !== -1) return best;
    }
    return base;
  }

  nearestSeaLatLon(lat, lon) {
    if (isWater(this.classAtWarped(lat, lon))) return [lat, lon];
    const k = this._nearestSeaCell(lat, lon);
    const j = (k / GW) | 0;
    const i = k - j * GW;
    return [this.glat[j], -180 + (i + 0.5) * GSTEP];
  }

  // A* over the 0.25 degree grid (ocean-only: boats sail strictly over water between coastal ports)
  findRoute(lat0, lon0, lat1, lon1) {
    const N = GW * GH;
    const start = this._nearestSeaCell(lat0, lon0);
    const goal = this._nearestSeaCell(lat1, lon1);
    const g = this._g;
    const came = this._came;
    const closed = this._closed;
    g.fill(Infinity);
    closed.fill(0);
    const heap = this._heap;
    heap.clear();
    const cost = this.gcost;
    const gw = this.gwater;
    const SHORE = 40; // km-equivalent cost of every launch / landing: few, decisive sea crossings
    const glat = this.glat;
    const gj = Math.floor(goal / GW);
    const gi = goal % GW;
    const glatR = glat[gj] * D2R;
    const sinG = Math.sin(glatR);
    const cosG = Math.cos(glatR);
    const glonR = (-180 + (gi + 0.5) * GSTEP) * D2R;
    const W = 1.25; // mild greed: a little longer than optimal at most, much faster
    const cellKm = GSTEP * 111.195;
    const h = (k) => {
      const j = (k / GW) | 0;
      const i = k - j * GW;
      const la = glat[j] * D2R;
      const lo = (-180 + (i + 0.5) * GSTEP) * D2R;
      const c = Math.sin(la) * sinG + Math.cos(la) * cosG * Math.cos(lo - glonR);
      return Math.acos(Math.max(-1, Math.min(1, c))) * 6371.0088 * W;
    };
    g[start] = 0;
    came[start] = -1;
    heap.push(start, h(start));
    let found = false;
    let expanded = 0;
    const cosRow = new Float64Array(GH);
    for (let j = 0; j < GH; j++) cosRow[j] = Math.max(0.02, Math.cos(glat[j] * D2R));
    while (heap.n > 0) {
      const k = heap.pop();
      if (closed[k]) continue;
      closed[k] = 1;
      if (k === goal) {
        found = true;
        break;
      }
      if (++expanded > N) break;
      const j = (k / GW) | 0;
      const i = k - j * GW;
      const gk = g[k];
      const ck = cost[k];
      for (let dj = -1; dj <= 1; dj++) {
        const nj = j + dj;
        if (nj < 0 || nj >= GH) continue;
        for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          let ni = i + di;
          if (ni < 0) ni += GW;
          else if (ni >= GW) ni -= GW;
          const nk = nj * GW + ni;
          if (closed[nk]) continue;
          // Ocean-only routing: do not sail across inland continents
          if (!gw[nk] && nk !== goal) continue;
          const dx = di * cellKm * (cosRow[j] + cosRow[nj]) * 0.5;
          const dy = dj * cellKm;
          const step = Math.sqrt(dx * dx + dy * dy) * (ck + cost[nk]) * 0.5 + (gw[k] !== gw[nk] ? SHORE : 0);
          const ng = gk + step;
          if (ng < g[nk]) {
            g[nk] = ng;
            came[nk] = k;
            heap.push(nk, ng + h(nk));
          }
        }
      }
    }
    if (!found) return null;
    const cells = [];
    for (let k = goal; k !== -1; k = came[k]) cells.push(k);
    cells.reverse();
    // cell centres -> lat/lon, water-verified endpoints, then simplify per run
    const [sLat0, sLon0] = this.nearestSeaLatLon(lat0, lon0);
    const [sLat1, sLon1] = this.nearestSeaLatLon(lat1, lon1);
    const pts = [[sLat0, sLon0, 1]];
    for (let n = 1; n < cells.length - 1; n++) {
      const k = cells[n];
      const j = (k / GW) | 0;
      const i = k - j * GW;
      pts.push([glat[j], -180 + (i + 0.5) * GSTEP, this.gwater[k]]);
    }
    pts.push([sLat1, sLon1, 1]);
    // unwrap longitudes so the polyline is continuous across the date line
    for (let n = 1; n < pts.length; n++) {
      while (pts[n][1] - pts[n - 1][1] > 180) pts[n][1] -= 360;
      while (pts[n][1] - pts[n - 1][1] < -180) pts[n][1] += 360;
    }
    const out = [];
    let a = 0;
    for (let n = 1; n <= pts.length; n++) {
      if (n === pts.length || pts[n][2] !== pts[a][2]) {
        const end = Math.min(n, pts.length - 1);
        const seg = simplify(pts, a, end, pts[a][2] ? 0.15 : 0.05);
        for (const p of seg) {
          const last = out[out.length - 1];
          if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push([p[0], p[1]]);
        }
        a = end;
      }
    }
    return out;
  }
}

// Douglas-Peucker on pts[a..b] (inclusive) in local-scaled degrees
function simplify(pts, a, b, eps) {
  if (b - a < 2) return pts.slice(a, b + 1);
  const keep = new Uint8Array(b - a + 1);
  keep[0] = 1;
  keep[b - a] = 1;
  const stack = [[a, b]];
  while (stack.length) {
    const [s, e] = stack.pop();
    const cl = Math.cos(((pts[s][0] + pts[e][0]) / 2) * D2R);
    const ax = pts[s][1] * cl;
    const ay = pts[s][0];
    const bx = pts[e][1] * cl - ax;
    const by = pts[e][0] - ay;
    const L = Math.hypot(bx, by) || 1e-9;
    let md = 0;
    let mi = -1;
    for (let i = s + 1; i < e; i++) {
      const px = pts[i][1] * cl - ax;
      const py = pts[i][0] - ay;
      const d = Math.abs(px * by - py * bx) / L;
      if (d > md) {
        md = d;
        mi = i;
      }
    }
    if (md > eps && mi > 0) {
      keep[mi - a] = 1;
      stack.push([s, mi], [mi, e]);
    }
  }
  const out = [];
  for (let i = a; i <= b; i++) if (keep[i - a]) out.push(pts[i]);
  return out;
}

// ------------------------------------------------------------------ journey
const LOOKAHEAD = 40000;
const RUN_STEP = 1000;

export class EarthJourney {
  constructor(earth) {
    this.earth = earth;
    this.kind = 'earth';
    this.reset();
  }

  reset() {
    this.lat = [];
    this.lon = [];
    this.cum = [];
    this.runD = [];
    this.runC = [];
    this.offset = 0;
    this.destId = null;
    this.destS = null; // absolute D of the destination
    this.trail = [];
    this.heading = Math.PI / 2;
    this.startId = null;
    this.gear = 0;
    this._lastTrailD = -Infinity;
  }

  get endD() {
    return this.cum.length ? this.cum[this.cum.length - 1] : 0;
  }

  D(s) {
    return s + this.offset;
  }

  _push(lat, lon) {
    const n = this.lat.length;
    if (n) {
      const pl = this.lon[n - 1];
      while (lon - pl > 180) lon -= 360;
      while (lon - pl < -180) lon += 360;
      const d = haversine(this.lat[n - 1], pl, lat, lon);
      if (d < 1) return;
      this.cum.push(this.cum[n - 1] + d);
    } else {
      this.cum.push(0);
    }
    this.lat.push(lat);
    this.lon.push(lon);
  }

  start(cityId, tankS = 0) {
    this.reset();
    const c = this.earth.cities[cityId] || this.earth.cities[0];
    this.startId = c.id;
    this.offset = -tankS;
    const [sLat, sLon] = this.earth.nearestSeaLatLon(c.lat, c.lon);
    this._push(sLat, sLon);
    // first heading: the direction with the most open water ahead
    let best = 0;
    let bestScore = -1;
    for (let a = 0; a < 16; a++) {
      const brg = (a / 16) * Math.PI * 2;
      let score = 0;
      for (let d = 1; d <= 6; d++) {
        const [la, lo] = destPoint(sLat, sLon, brg, d * 12000);
        if (isWater(this.earth.classAtWarped(la, lo))) score++;
      }
      if (score > bestScore) {
        bestScore = score;
        best = brg;
      }
    }
    this.heading = best;
    this._extendD(0);
    this._recomputeRuns(0);
    this.trail.push([sLat, sLon]);
  }

  // ---- position
  _seg(D) {
    const n = this.cum.length;
    if (n < 2 || D <= this.cum[0]) return 0;
    if (D >= this.cum[n - 1]) return n - 2;
    let lo = 0;
    let hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.cum[mid] <= D) lo = mid;
      else hi = mid;
    }
    return lo;
  }

  posAtD(D, out = {}) {
    const n = this.cum.length;
    if (n < 2) {
      out.lat = this.lat[0] || 0;
      out.lon = this.lon[0] || 0;
      out.heading = this.heading;
    } else {
      const i = this._seg(D);
      const L = this.cum[i + 1] - this.cum[i] || 1;
      const f = Math.max(0, Math.min(1, (D - this.cum[i]) / L));
      out.lat = this.lat[i] + (this.lat[i + 1] - this.lat[i]) * f;
      out.lon = this.lon[i] + (this.lon[i + 1] - this.lon[i]) * f;
      out.heading = bearing(this.lat[i], this.lon[i], this.lat[i + 1], this.lon[i + 1]);
    }
    out.x = out.lon * K;
    out.y = -out.lat * K;
    return out;
  }

  posAt(s, out = {}) {
    return this.posAtD(this.D(s), out);
  }

  // ---- terrain runs along the route
  _recomputeRuns(fromD) {
    let k = this.runD.length;
    while (k > 0 && this.runD[k - 1] >= fromD) k--;
    this.runD.length = k;
    this.runC.length = k;
    const p = {};
    const end = this.endD;
    for (let D = Math.max(this.cum[0] || 0, fromD); D <= end + 1; D += RUN_STEP) {
      this.posAtD(Math.min(D, end), p);
      const c = this.earth.classAtWarped(p.lat, p.lon);
      const last = this.runC.length - 1;
      if (last >= 0 && this.runC[last] === c) continue;
      // swallow flickers shorter than 2 km (coastline skims, tiny islands)
      if (last >= 1 && D - this.runD[last] < 2000 && this.runC[last - 1] === c) {
        this.runD.length = last;
        this.runC.length = last;
        continue;
      }
      this.runD.push(D);
      this.runC.push(c);
    }
    if (!this.runC.length) {
      this.runD.push(fromD);
      this.runC.push(CLS.TEMPERATE);
    }
  }

  classAtD(D) {
    const r = this.runD;
    if (!r.length) return CLS.TEMPERATE;
    let lo = 0;
    let hi = r.length - 1;
    if (D < r[0]) return this.runC[0];
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (r[mid] <= D) lo = mid;
      else hi = mid - 1;
    }
    return this.runC[lo];
  }

  routeThemeAtS(s) {
    return CLASS_THEME[this.classAtD(this.D(s))];
  }

  themeAtS(s) {
    const t = CLASS_THEME[this.classAtD(this.D(s))];
    return t === 'ocean' ? 'flooded' : t;
  }

  isSeaAtS(_s) {
    return true; // Catamaran engine is 100% sea-based
  }

  classAtS(s) {
    return this.classAtD(this.D(s));
  }

  // ---- free roaming: keep heading, steer strictly over open water (never onto land!)
  _extendD(D) {
    let added = false;
    let guard = 0;
    while (this.endD - D < LOOKAHEAD && guard++ < 50) {
      const n = this.lat.length;
      const la = this.lat[n - 1];
      const lo = this.lon[n - 1];
      if (n > 1) this.heading = bearing(this.lat[n - 2], this.lon[n - 2], la, lo);
      let brg = this.heading;
      const offs = [0, 12, -12, 25, -25, 42, -42, 65, -65, 90, -90, 120, -120, 150, -150, 180];
      let picked = false;
      for (const o of offs) {
        const b = this.heading + o * D2R;
        const [a1, b1] = destPoint(la, lo, b, 5000);
        const [a2, b2] = destPoint(la, lo, b, 15000);
        if (isWater(this.earth.classAtWarped(a1, b1)) && isWater(this.earth.classAtWarped(a2, b2))) {
          brg = b;
          picked = true;
          break;
        }
      }
      if (!picked) {
        for (const o of offs) {
          const b = this.heading + o * D2R;
          const [a1, b1] = destPoint(la, lo, b, 5000);
          if (isWater(this.earth.classAtWarped(a1, b1))) {
            brg = b;
            picked = true;
            break;
          }
        }
      }
      // gentle wander when in open sea so the voyage feels natural
      const wanderBrg = brg + Math.sin(this.endD * 0.00013 + la) * 0.05;
      let [nl, nlo] = destPoint(la, lo, wanderBrg, 5000);
      if (!isWater(this.earth.classAtWarped(nl, nlo))) {
        [nl, nlo] = destPoint(la, lo, brg, 5000);
      }
      if (!isWater(this.earth.classAtWarped(nl, nlo))) {
        [nl, nlo] = this.earth.nearestSeaLatLon(nl, nlo);
      }
      this._push(Math.max(-85, Math.min(85, nl)), nlo);
      added = true;
    }
    return added;
  }

  extend(tankS) {
    if (this.destId !== null) return false;
    const from = this.endD;
    const added = this._extendD(this.D(tankS));
    if (added) this._recomputeRuns(from);
    return added;
  }

  _truncateAt(D) {
    if (this.endD <= D) return;
    const i = this._seg(D);
    const p = this.posAtD(D, {});
    this.lat.length = i + 1;
    this.lon.length = i + 1;
    this.cum.length = i + 1;
    this.lat.push(p.lat);
    this.lon.push(p.lon);
    this.cum.push(D);
  }

  // Plot the route from just ahead of the tank. Returns local s from which the route changed, or null.
  setDestination(cityId, tankS) {
    const c = this.earth.cities[cityId];
    if (!c) return null;
    const D0 = this.D(tankS) + 80;
    if (this.endD < D0) this._extendD(this.D(tankS));
    const p = this.posAtD(D0, {});
    const route = this.earth.findRoute(p.lat, p.lon, c.lat, c.lon);
    if (!route) return null;
    this._truncateAt(D0);
    for (let i = 1; i < route.length; i++) this._push(route[i][0], route[i][1]);
    this.destId = cityId;
    this.destS = this.endD;
    this._recomputeRuns(D0);
    return D0 - this.offset;
  }

  // Route length + sea share from the tank to a city (without changing the journey)
  previewTo(cityId, tankS) {
    const c = this.earth.cities[cityId];
    if (!c) return null;
    const p = this.posAt(tankS, {});
    const route = this.earth.findRoute(p.lat, p.lon, c.lat, c.lon);
    if (!route) return null;
    let dist = 0;
    let sea = 0;
    const q = {};
    for (let i = 1; i < route.length; i++) {
      const d = haversine(route[i - 1][0], route[i - 1][1], route[i][0], route[i][1]);
      dist += d;
      // sample the segment's water share
      const steps = Math.max(1, Math.round(d / 5000));
      let w = 0;
      for (let k = 0; k < steps; k++) {
        const f = (k + 0.5) / steps;
        q.lat = route[i - 1][0] + (route[i][0] - route[i - 1][0]) * f;
        q.lon = route[i - 1][1] + (route[i][1] - route[i - 1][1]) * f;
        if (isWater(this.earth.classAt(q.lat, q.lon))) w++;
      }
      sea += (d * w) / steps;
    }
    return { dist, sea, land: dist - sea, route };
  }

  clearDestination(tankS) {
    if (this.destId === null) return null;
    const D0 = this.D(tankS) + 80;
    this.destId = null;
    this.destS = null;
    this._truncateAt(D0);
    this._extendD(this.D(tankS));
    this._recomputeRuns(D0);
    return D0 - this.offset;
  }

  remainingToDest(tankS) {
    return this.destS === null ? null : Math.max(0, this.destS - this.D(tankS));
  }

  // remaining distance split into land / sea metres
  remainingSplit(tankS) {
    if (this.destS === null) return null;
    const D0 = this.D(tankS);
    let land = 0;
    let sea = 0;
    const r = this.runD;
    for (let i = 0; i < r.length; i++) {
      const a = Math.max(D0, r[i]);
      const b = Math.min(this.destS, i + 1 < r.length ? r[i + 1] : this.destS);
      if (b <= a) continue;
      if (isWater(this.runC[i])) sea += b - a;
      else land += b - a;
    }
    return { land, sea };
  }

  // seconds to arrive at a given top speed (m/s), sea capped at 8 mph
  etaSeconds(split, mps) {
    if (!split || mps <= 0) return Infinity;
    return split.land / mps + split.sea / Math.min(mps, SEA_MPS);
  }

  _trailAt(D) {
    if (D - this._lastTrailD < 15000) return;
    this._lastTrailD = D;
    const p = this.posAtD(D, {});
    this.trail.push([Math.round(p.lat * 1000) / 1000, Math.round(p.lon * 1000) / 1000]);
    if (this.trail.length > 4000) this.trail.splice(0, 1000);
  }

  // Per-frame upkeep. Returns { arrived }
  update(tankS) {
    const res = { arrived: false };
    const D = this.D(tankS);
    this._trailAt(D);
    if (this.destId !== null && D >= this.destS - 2) {
      res.arrived = true;
      this.destId = null;
      this.destS = null;
    }
    if (this.destId === null) this.extend(tankS);
    this._compact(D);
    return res;
  }

  _compact(D) {
    if (this.cum.length < 300) return;
    let i = 0;
    while (i < this.cum.length - 2 && this.cum[i + 1] < D - 30000) i++;
    if (i < 100) return;
    this.lat.splice(0, i);
    this.lon.splice(0, i);
    this.cum.splice(0, i);
    let k = 0;
    while (k < this.runD.length - 1 && this.runD[k + 1] < this.cum[0]) k++;
    if (k > 0) {
      this.runD.splice(0, k);
      this.runC.splice(0, k);
    }
  }

  // Advance the journey while the game was closed. Returns { dist, seconds, arrived }.
  advanceOffline(seconds, gear, moving, tankS) {
    const out = { dist: 0, seconds: 0, arrived: false };
    if (!moving || seconds <= 1) return out;
    const top = GEAR_MPS[gear] || GEAR_MPS[0];
    let D = this.D(tankS);
    let t = seconds;
    let guard = 0;
    while (t > 0.5 && guard++ < 200000) {
      if (this.destId === null && this.endD - D < LOOKAHEAD) {
        const from = this.endD;
        this._extendD(D);
        this._recomputeRuns(from);
      }
      const sea = isWater(this.classAtD(D));
      const v = sea ? Math.min(top, SEA_MPS) : top;
      // next change of terrain, destination or a 15 km step
      let next = D + 15000;
      const ri = this._runIndex(D);
      if (ri + 1 < this.runD.length) next = Math.min(next, this.runD[ri + 1] + 0.5);
      if (this.destS !== null) next = Math.min(next, this.destS);
      next = Math.min(next, this.endD);
      let step = next - D;
      if (step <= 0.01) {
        if (this.destS !== null && D >= this.destS - 2) break;
        step = 1;
      }
      const dt = Math.min(t, step / v);
      D += dt * v;
      t -= dt;
      out.dist += dt * v;
      this._trailAt(D);
      if (this.destS !== null && D >= this.destS - 2) {
        out.arrived = true;
        break;
      }
      this._compact(D);
    }
    out.seconds = seconds - t;
    // keep the tank's local s, move the journey under it
    this.offset = D - tankS;
    if (out.arrived) {
      this.destId = null;
      this.destS = null;
    }
    return out;
  }

  _runIndex(D) {
    const r = this.runD;
    let lo = 0;
    let hi = r.length - 1;
    if (hi < 0 || D < r[0]) return 0;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (r[mid] <= D) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  serialize(tankS) {
    return {
      v: 2,
      kind: 'earth',
      Dnow: this.D(tankS),
      lat: this.lat.map((v) => Math.round(v * 1e5) / 1e5),
      lon: this.lon.map((v) => Math.round(v * 1e5) / 1e5),
      cum0: this.cum[0] || 0,
      destId: this.destId,
      destS: this.destS,
      trail: this.trail.slice(-2000),
      heading: this.heading,
      startId: this.startId,
      gear: this.gear,
    };
  }

  // Rebuild from a save; the tank's local s becomes `tankS` (normally 0 on load)
  restore(d, tankS = 0) {
    if (!d || d.v !== 2 || d.kind !== 'earth' || !d.lat || !d.lat.length) return false;
    this.reset();
    this.cum.push(d.cum0 || 0);
    this.lat.push(d.lat[0]);
    this.lon.push(d.lon[0]);
    for (let i = 1; i < d.lat.length; i++) this._push(d.lat[i], d.lon[i]);
    this.destId = d.destId ?? null;
    this.destS = d.destS ?? null;
    if (this.destS !== null) this.destS = Math.min(this.destS, this.endD);
    this.trail = d.trail || [];
    this.heading = d.heading ?? this.heading;
    this.startId = d.startId ?? null;
    this.gear = d.gear || 0;
    this.offset = (d.Dnow || 0) - tankS;
    this._lastTrailD = d.Dnow || 0;
    // Migrate older land-based saves immediately onto nearest open water
    const cur = this.posAt(tankS, {});
    if (!isWater(this.earth.classAtWarped(cur.lat, cur.lon))) {
      const [sLat, sLon] = this.earth.nearestSeaLatLon(cur.lat, cur.lon);
      const prevDest = this.destId;
      this.reset();
      this.startId = d.startId ?? null;
      this.gear = d.gear || 0;
      this.offset = -tankS;
      this._push(sLat, sLon);
      this._extendD(0);
      if (prevDest !== null && this.earth.cities[prevDest]) {
        this.setDestination(prevDest, tankS);
      }
      this.trail = [[sLat, sLon]];
    }
    this._recomputeRuns(this.cum[0]);
    return true;
  }
}
