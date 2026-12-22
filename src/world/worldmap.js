// IRONHEARTH world map: a fixed, hand-sized continent (48 km x 36 km) with regions, settlements and roads.
// The tank's distance travelled (tank.s, metres) maps 1:1 onto a road path across this map, so the map
// position, the distance and the speed are all real: 2.5 mph on the dashboard is 2.5 mph across the map.
//
// Map coordinates: x = metres east, y = metres south (0,0 = north-west corner, like a canvas).

import { fbm2D, hash2 } from './noise.js?v=20261222120933';

export const MAP_W = 48000;
export const MAP_H = 36000;

export const REGION_LABELS = {
  sea: 'Open sea',
  polar: 'Frozen north (polar ice)',
  ash: 'Ash wasteland',
  city: 'Urban ruins',
  desert: 'Desert dunes',
  forest: 'Forest',
  jungle: 'Overgrown jungle',
  flooded: 'Flooded coast',
  volcanic: 'Volcanic badlands',
  canyon: 'Red canyon country',
  swamp: 'Toxic swamp',
  highway: 'Highway through farmland',
  grassland: 'Rural farmland',
};

// Base map colours per region (RGB)
export const REGION_COLOURS = {
  sea: [28, 52, 74],
  polar: [214, 226, 236],
  ash: [92, 92, 94],
  city: [112, 108, 104],
  desert: [205, 172, 116],
  forest: [44, 82, 48],
  jungle: [30, 92, 52],
  flooded: [78, 120, 128],
  volcanic: [48, 36, 34],
  canyon: [168, 88, 56],
  swamp: [78, 92, 54],
  highway: [132, 150, 92],
  grassland: [132, 150, 92],
};

const PREFIXES = [
  'Ash', 'Iron', 'Grey', 'Cold', 'Black', 'Red', 'Stone', 'Mill', 'Raven', 'Salt', 'Thorn', 'Wolf',
  'Frost', 'Dun', 'Elder', 'Copper', 'Marsh', 'Pine', 'Rust', 'Bram', 'Kettle', 'High', 'Low', 'Oak',
  'Hare', 'Crow', 'Flint', 'Mere', 'Wren', 'Bleak', 'Hollow', 'Glen', 'Ember', 'Sedge', 'Larch', 'Cinder',
];
const SUFFIXES = [
  'ford', 'field', 'haven', 'wick', 'ton', 'moor', 'gate', 'brook', 'ridge', 'cross', 'hold', 'well',
  'stead', 'bury', 'fall', 'vale', 'mouth', 'hurst', 'den', 'cliff', 'water', 'by', 'stow', 'march',
];

const TYPE_LABEL = { city: 'City (ruins)', town: 'Town', village: 'Village', outpost: 'Polar outpost' };

export class WorldMap {
  constructor(seed = 4242) {
    this.seed = seed;
    const r = (k) => hash2(k, 7, seed);
    this.volcanoes = [
      [MAP_W * (0.8 + r(1) * 0.08), MAP_H * (0.38 + r(2) * 0.08)],
      [MAP_W * (0.62 + r(3) * 0.08), MAP_H * (0.6 + r(4) * 0.06)],
    ];
    this._genPlaces();
    this._genRoads();
  }

  // ------------------------------------------------------------------ regions
  coastX(y) {
    return 2600 + fbm2D(y * 0.00018, 3.1, 3, this.seed + 5) * 2600;
  }

  baseRegion(x, y) {
    if (x < this.coastX(y)) return 'sea';
    if (x < this.coastX(y) + 650) return 'flooded';
    const t = y / MAP_H;
    const polarLine = 0.15 + fbm2D(x * 0.00008, 7.7, 3, this.seed + 31) * 0.07;
    if (t < polarLine) return 'polar';
    for (const [vx, vy] of this.volcanoes) {
      const d = Math.hypot(x - vx, y - vy);
      const wob = fbm2D(x * 0.0006, y * 0.0006, 2, this.seed + 41) * 700;
      if (d < 2300 + wob) return 'volcanic';
      if (d < 5200 + wob) return 'ash';
    }
    const moist = fbm2D(x * 0.00011, y * 0.00011, 4, this.seed + 11);
    const elev = fbm2D(x * 0.00009 + 40, y * 0.00009, 3, this.seed + 23);
    if (t > 0.7) {
      if (moist > 0.1) return 'jungle';
      if (elev > 0.12) return 'canyon';
      return 'desert';
    }
    if (moist > 0.16 && elev < -0.06) return 'swamp';
    if (moist > 0.0) return 'forest';
    if (t > 0.52 && elev > 0.2) return 'canyon';
    return 'grassland';
  }

  // Region at a point including settlements (cities/towns are urban, villages are farmland)
  regionAt(x, y) {
    const base = this.baseRegion(x, y);
    if (base === 'sea') return 'sea';
    for (const p of this.places) {
      const dx = x - p.x;
      const dy = y - p.y;
      const rr = p.radius * 1.25;
      if (dx > rr || dx < -rr || dy > rr || dy < -rr) continue;
      const d = Math.hypot(dx, dy);
      const edge = p.radius * (0.8 + 0.4 * (fbm2D(x * 0.002, y * 0.002, 2, this.seed + 77) + 0.5));
      if (d < edge) {
        if (p.type === 'city' || p.type === 'town') return 'city';
        if (p.type === 'village' && (base === 'forest' || base === 'grassland' || base === 'swamp')) return 'grassland';
      }
    }
    return base;
  }

  // ------------------------------------------------------------------ places
  _genPlaces() {
    const cell = 5200;
    const cand = [];
    for (let gy = 0; gy * cell < MAP_H; gy++) {
      for (let gx = 0; gx * cell < MAP_W; gx++) {
        const x = (gx + 0.15 + hash2(gx, gy, this.seed + 1) * 0.7) * cell;
        const y = (gy + 0.15 + hash2(gx, gy, this.seed + 2) * 0.7) * cell;
        if (x > MAP_W - 1500 || y > MAP_H - 1500 || y < 1200) continue;
        const b = this.baseRegion(x, y);
        if (b === 'sea' || b === 'volcanic') continue;
        if (b === 'polar' && hash2(gx, gy, this.seed + 3) > 0.9) continue;
        if (hash2(gx, gy, this.seed + 4) > 0.9) continue;
        cand.push({ x, y, base: b, score: hash2(gx, gy, this.seed + 5) + (b === 'grassland' || b === 'flooded' ? 0.25 : 0) });
      }
    }
    // Rank: cities first (far apart, never in polar ice), then towns, then villages
    const sorted = [...cand].sort((a, b) => b.score - a.score);
    let cities = 0;
    let towns = 0;
    for (const c of sorted) {
      if (c.base === 'polar') { c.type = 'outpost'; continue; }
      const farFromCities = sorted.every((o) => o === c || o.type !== 'city' || Math.hypot(o.x - c.x, o.y - c.y) > 13000);
      if (cities < 4 && farFromCities) { c.type = 'city'; cities++; }
      else if (towns < 12) { c.type = 'town'; towns++; }
      else c.type = 'village';
    }
    const used = new Set();
    this.places = cand.map((c, i) => {
      let name;
      for (let k = 0; k < 40; k++) {
        const a = PREFIXES[Math.floor(hash2(i, k, this.seed + 9) * PREFIXES.length)];
        const b = SUFFIXES[Math.floor(hash2(i, k, this.seed + 10) * SUFFIXES.length)];
        name = a + b;
        if (!used.has(name)) break;
      }
      used.add(name);
      if (c.base === 'flooded' && c.type !== 'village') name = 'Port ' + name;
      const radius = c.type === 'city' ? 1800 : c.type === 'town' ? 750 : c.type === 'outpost' ? 120 : 320;
      return { id: i, name, type: c.type, typeLabel: TYPE_LABEL[c.type], x: c.x, y: c.y, radius };
    });
  }

  // ------------------------------------------------------------------ roads (Gabriel graph = planar, connected)
  _genRoads() {
    const P = this.places;
    const edges = [];
    for (let a = 0; a < P.length; a++) {
      for (let b = a + 1; b < P.length; b++) {
        const mx = (P[a].x + P[b].x) / 2;
        const my = (P[a].y + P[b].y) / 2;
        const r2 = ((P[a].x - P[b].x) ** 2 + (P[a].y - P[b].y) ** 2) / 4;
        let ok = true;
        for (let c = 0; c < P.length && ok; c++) {
          if (c === a || c === b) continue;
          if ((P[c].x - mx) ** 2 + (P[c].y - my) ** 2 < r2) ok = false;
        }
        if (ok) edges.push([a, b]);
      }
    }
    this.edges = [];
    this.adj = P.map(() => []);
    for (const [a, b] of edges) {
      const pa = P[a];
      const pb = P[b];
      const len = Math.hypot(pb.x - pa.x, pb.y - pa.y);
      const n = Math.max(2, Math.ceil(len / 220));
      const nx = -(pb.y - pa.y) / len;
      const ny = (pb.x - pa.x) / len;
      const amp = Math.min(600, len * 0.07);
      const pts = [];
      for (let i = 0; i <= n; i++) {
        const f = i / n;
        const taper = Math.sin(f * Math.PI);
        const w = fbm2D(f * 3.2 + a * 1.7, b * 0.9, 3, this.seed + 61) * 2 * amp * taper;
        pts.push([pa.x + (pb.x - pa.x) * f + nx * w, pa.y + (pb.y - pa.y) * f + ny * w]);
      }
      let plen = 0;
      for (let i = 1; i < pts.length; i++) plen += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      const major = (pa.type === 'city' || pa.type === 'town') && (pb.type === 'city' || pb.type === 'town');
      const idx = this.edges.length;
      this.edges.push({ a, b, pts, length: plen, major });
      this.adj[a].push({ to: b, edge: idx });
      this.adj[b].push({ to: a, edge: idx });
    }
  }

  edgePoints(edgeIdx, fromNode) {
    const e = this.edges[edgeIdx];
    return e.a === fromNode ? e.pts : [...e.pts].reverse();
  }

  // Shortest road path (list of [edgeIdx, fromNode]) from node to node
  shortestPath(from, to) {
    const n = this.places.length;
    const dist = new Array(n).fill(Infinity);
    const prev = new Array(n).fill(null);
    const done = new Array(n).fill(false);
    dist[from] = 0;
    for (;;) {
      let u = -1;
      let best = Infinity;
      for (let i = 0; i < n; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
      if (u < 0 || u === to) break;
      done[u] = true;
      for (const { to: v, edge } of this.adj[u]) {
        const d = dist[u] + this.edges[edge].length;
        if (d < dist[v]) { dist[v] = d; prev[v] = { node: u, edge }; }
      }
    }
    if (dist[to] === Infinity) return null;
    const path = [];
    for (let v = to; v !== from; v = prev[v].node) path.unshift([prev[v].edge, prev[v].node]);
    return path;
  }

  nearestPlace(x, y) {
    let best = null;
    let bd = Infinity;
    for (const p of this.places) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bd) { bd = d; best = p; }
    }
    return { place: best, dist: bd };
  }
}

// ---------------------------------------------------------------------------------------------
// Journey: the road path the tank is following. s (metres travelled) <-> map position.
// ---------------------------------------------------------------------------------------------
const LOOKAHEAD = 2500;

export class Journey {
  constructor(map) {
    this.map = map;
    this.reset();
  }

  reset() {
    this.xs = [];
    this.ys = [];
    this.cum = [];
    this.major = []; // per point: is the segment starting here a major road
    this.nodes = []; // { k: point index, id: place id }
    this.s0 = 0;
    this.destId = null;
    this.destS = null;
    this.trail = [];
    this._themeCache = new Map();
    this._visits = new Map();
  }

  // Start somewhere sensible: the settlement nearest the given map fraction (default: north, near the ice)
  start(s = 0, fx = 0.42, fy = 0.17) {
    this.reset();
    const { place } = this.map.nearestPlace(MAP_W * fx, MAP_H * fy);
    this.s0 = s;
    this._pushPoint(place.x, place.y, false);
    this.nodes.push({ k: 0, id: place.id });
    this.extend(s);
  }

  _pushPoint(x, y, major) {
    const n = this.xs.length;
    const c = n === 0 ? 0 : this.cum[n - 1] + Math.hypot(x - this.xs[n - 1], y - this.ys[n - 1]);
    this.xs.push(x);
    this.ys.push(y);
    this.cum.push(c);
    this.major.push(major);
  }

  _appendEdge(edgeIdx, fromNode) {
    const e = this.map.edges[edgeIdx];
    const pts = this.map.edgePoints(edgeIdx, fromNode);
    this.major[this.major.length - 1] = e.major;
    for (let i = 1; i < pts.length; i++) this._pushPoint(pts[i][0], pts[i][1], e.major);
    const toNode = e.a === fromNode ? e.b : e.a;
    this.nodes.push({ k: this.xs.length - 1, id: toNode });
    this._visits.set(toNode, (this._visits.get(toNode) || 0) + 1);
  }

  get endS() {
    return this.s0 + this.cum[this.cum.length - 1];
  }

  // Free roaming: keep a road path laid out ahead of the tank, preferring the straightest way on
  extend(tankS) {
    if (this.destId !== null) return false;
    let added = false;
    let guard = 0;
    while (this.endS - tankS < LOOKAHEAD && guard++ < 20) {
      const last = this.nodes[this.nodes.length - 1].id;
      const prev = this.nodes.length > 1 ? this.nodes[this.nodes.length - 2].id : null;
      const n = this.xs.length;
      let hx = 0;
      let hy = 1;
      if (n > 1) {
        hx = this.xs[n - 1] - this.xs[Math.max(0, n - 4)];
        hy = this.ys[n - 1] - this.ys[Math.max(0, n - 4)];
      }
      const hl = Math.hypot(hx, hy) || 1;
      let best = null;
      let bestScore = Infinity;
      const options = this.map.adj[last].filter((o) => o.to !== prev);
      const list = options.length ? options : this.map.adj[last];
      for (const o of list) {
        const pts = this.map.edgePoints(o.edge, last);
        const k = Math.min(3, pts.length - 1);
        const dx = pts[k][0] - pts[0][0];
        const dy = pts[k][1] - pts[0][1];
        const dl = Math.hypot(dx, dy) || 1;
        const turn = Math.acos(Math.max(-1, Math.min(1, (dx * hx + dy * hy) / (dl * hl))));
        const visits = this._visits.get(o.to) || 0;
        const score = turn + visits * 0.9 + hash2(last, o.to, this.nodes.length) * 0.5;
        if (score < bestScore) { bestScore = score; best = o; }
      }
      if (!best) break;
      this._appendEdge(best.edge, last);
      added = true;
    }
    return added;
  }

  // Index of the first route node at least `margin` metres ahead of the tank
  _nextNodeIndex(tankS, margin = 25) {
    const u = tankS - this.s0;
    for (let i = 0; i < this.nodes.length; i++) {
      if (this.cum[this.nodes[i].k] > u + margin) return i;
    }
    return -1;
  }

  _truncateAfterNode(ni) {
    const k = this.nodes[ni].k;
    this.xs.length = k + 1;
    this.ys.length = k + 1;
    this.cum.length = k + 1;
    this.major.length = k + 1;
    this.nodes.length = ni + 1;
    this._themeCache.clear();
    return this.s0 + this.cum[k];
  }

  // Plot a road route to a place. Returns the s from which the route ahead changed (or null).
  setDestination(placeId, tankS) {
    let ni = this._nextNodeIndex(tankS);
    if (ni < 0) {
      this.extend(tankS);
      ni = this._nextNodeIndex(tankS);
      if (ni < 0) return null;
    }
    const changedS = this._truncateAfterNode(ni);
    const from = this.nodes[ni].id;
    if (from !== placeId) {
      const path = this.map.shortestPath(from, placeId);
      if (!path) return null;
      for (const [edge, node] of path) this._appendEdge(edge, node);
    }
    this.destId = placeId;
    this.destS = this.endS;
    return changedS;
  }

  clearDestination(tankS) {
    if (this.destId === null) return null;
    this.destId = null;
    this.destS = null;
    const ni = this._nextNodeIndex(tankS);
    const changedS = ni >= 0 ? this._truncateAfterNode(ni) : this.endS;
    this.extend(tankS);
    return changedS;
  }

  remainingToDest(tankS) {
    return this.destS === null ? null : Math.max(0, this.destS - tankS);
  }

  // Map position + heading (radians, 0 = north, clockwise) at distance s
  posAt(s, out = {}) {
    const n = this.xs.length;
    let u = s - this.s0;
    if (n < 2 || u <= 0) {
      out.x = this.xs[0];
      out.y = this.ys[0];
      out.heading = 0;
      out.major = false;
      return out;
    }
    const total = this.cum[n - 1];
    if (u >= total) u = total;
    let lo = 0;
    let hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.cum[mid] <= u) lo = mid;
      else hi = mid;
    }
    const segLen = this.cum[hi] - this.cum[lo] || 1;
    const f = (u - this.cum[lo]) / segLen;
    const dx = this.xs[hi] - this.xs[lo];
    const dy = this.ys[hi] - this.ys[lo];
    out.x = this.xs[lo] + dx * f;
    out.y = this.ys[lo] + dy * f;
    out.heading = Math.atan2(dx, -dy);
    out.major = this.major[lo];
    return out;
  }

  themeAtS(s) {
    const key = Math.floor(s / 8);
    let th = this._themeCache.get(key);
    if (th) return th;
    const p = this.posAt(key * 8 + 4, this._tmpPos || (this._tmpPos = {}));
    th = this.map.regionAt(p.x, p.y);
    if (th === 'sea') th = 'flooded';
    if (th === 'grassland' && p.major) th = 'highway';
    if (this._themeCache.size > 30000) this._themeCache.clear();
    this._themeCache.set(key, th);
    return th;
  }

  // Per-frame upkeep. Returns { arrived, changedS }
  update(tankS) {
    const res = { arrived: false, changedS: null };
    // breadcrumb trail of where we have actually been
    const p = this.posAt(tankS, this._upd || (this._upd = {}));
    const lt = this.trail[this.trail.length - 1];
    if (!lt || Math.hypot(p.x - lt[0], p.y - lt[1]) > 120) {
      this.trail.push([Math.round(p.x), Math.round(p.y)]);
      if (this.trail.length > 4000) this.trail.splice(0, 1000);
    }
    if (this.destId !== null && tankS >= this.destS - 1.5) {
      res.arrived = true;
      this.destId = null;
      this.destS = null;
    }
    if (this.destId === null) this.extend(tankS);
    this._compact(tankS);
    return res;
  }

  // Drop route points far behind the tank (keeps arrays small on long trips)
  _compact(tankS) {
    const u = tankS - this.s0;
    if (this.cum.length < 400 || u < 6000) return;
    let i = 0;
    while (i < this.cum.length - 2 && this.cum[i + 1] < u - 3000) i++;
    if (i < 50) return;
    const base = this.cum[i];
    this.xs.splice(0, i);
    this.ys.splice(0, i);
    this.major.splice(0, i);
    this.cum.splice(0, i);
    for (let k = 0; k < this.cum.length; k++) this.cum[k] -= base;
    this.s0 += base;
    this.nodes = this.nodes.map((nd) => ({ k: nd.k - i, id: nd.id })).filter((nd) => nd.k >= 0);
    if (!this.nodes.length) this.nodes.push({ k: 0, id: this.map.nearestPlace(this.xs[0], this.ys[0]).place.id });
    this._themeCache.clear();
  }

  serialize() {
    return {
      v: 1,
      s0: this.s0,
      xs: this.xs.map((v) => Math.round(v * 10) / 10),
      ys: this.ys.map((v) => Math.round(v * 10) / 10),
      major: this.major.map((m) => (m ? 1 : 0)),
      nodes: this.nodes,
      destId: this.destId,
      destS: this.destS,
      trail: this.trail.slice(-1500),
    };
  }

  restore(d) {
    if (!d || d.v !== 1 || !d.xs || d.xs.length < 1) return false;
    this.reset();
    this.s0 = d.s0;
    for (let i = 0; i < d.xs.length; i++) this._pushPoint(d.xs[i], d.ys[i], !!d.major[i]);
    this.nodes = d.nodes;
    this.destId = d.destId ?? null;
    this.destS = d.destS ?? null;
    this.trail = d.trail || [];
    return true;
  }
}
