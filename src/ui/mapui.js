// World map UI: always-on minimap (top-right) + full-screen map (M) with World / Around-me views,
// place picking and "Drive here" destinations. Renders the WorldMap regions as detailed tiles
// (city blocks, farm fields, forest canopy, dunes, lava cracks…) so the map shows what the land looks like.

import { MAP_W, MAP_H, REGION_COLOURS, REGION_LABELS } from '../world/worldmap.js?v=20261222120933';
import { fbm2D, noise2D, hash2 } from '../world/noise.js?v=20261222120933';

const TILE = 128;
const LEVELS = [2.5, 5, 10, 20, 40];
const CRUISE = 1.1176;

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

export function compassWord(rad) {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const i = Math.round((((rad * 180) / Math.PI + 360) % 360) / 45) % 8;
  return dirs[i];
}

export function fmtDist(m) {
  const mi = m / 1609.344;
  return mi >= 0.1 ? `${mi.toFixed(mi < 10 ? 1 : 0)} mi (${(m / 1000).toFixed(1)} km)` : `${Math.round(m)} m`;
}

export function fmtDuration(sec) {
  if (!isFinite(sec)) return '—';
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  return h > 0 ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min`;
}

// ---------------------------------------------------------------- per-pixel land colour
export function landColour(map, x, y, region, detail, out) {
  const base = REGION_COLOURS[region] || REGION_COLOURS.grassland;
  let r = base[0];
  let g = base[1];
  let b = base[2];
  const relief = fbm2D(x * 0.0009, y * 0.0009, 3, 991) * 0.22 + fbm2D(x * 0.006, y * 0.006, 2, 992) * (detail ? 0.08 : 0.03);
  let k = 1 + relief;

  if (detail) {
    switch (region) {
      case 'city': {
        const bx = ((x % 96) + 96) % 96;
        const by = ((y % 84) + 84) % 84;
        const cx = Math.floor(x / 96);
        const cy = Math.floor(y / 84);
        if (bx < 13 || by < 13) {
          r = 58; g = 58; b = 60; k = 1; // streets
        } else {
          const h = hash2(cx * 3 + Math.floor(bx / 42), cy * 3 + Math.floor(by / 40), 501);
          if (h < 0.1) { r = 74; g = 96; b = 60; } // overgrown lot
          else if (h < 0.18) { r = 86; g = 80; b = 74; k = 0.8; } // rubble / burnt
          else { const v = 108 + h * 70; r = v; g = v * 0.97; b = v * 0.94; }
          // roof edge shading
          const ex = Math.min(bx - 13, 96 - bx, by - 13, 84 - by);
          if (ex < 3) k *= 0.82;
        }
        break;
      }
      case 'grassland':
      case 'highway': {
        const a = 0.35;
        const u = x * Math.cos(a) - y * Math.sin(a);
        const v = x * Math.sin(a) + y * Math.cos(a);
        const fu = Math.floor(u / 170);
        const fv = Math.floor(v / 115);
        const mu = ((u % 170) + 170) % 170;
        const mv = ((v % 115) + 115) % 115;
        const h = hash2(fu, fv, 777);
        const crops = [[170, 152, 92], [104, 136, 68], [118, 94, 64], [142, 154, 104], [126, 146, 80]];
        [r, g, b] = crops[Math.floor(h * crops.length)];
        if (h > 0.5) k *= 1 + Math.sin(u * 0.9) * 0.05; // plough rows
        if (mu < 5 || mv < 5) { r = 58; g = 84; b = 46; k = 1; } // hedgerows
        if (hash2(fu, fv, 778) > 0.94 && mu > 60 && mu < 74 && mv > 50 && mv < 62) { r = 120; g = 80; b = 64; } // farmhouse
        break;
      }
      case 'forest':
      case 'jungle': {
        const c = noise2D(x / 7, y / 7, 31) * 0.6 + noise2D(x / 23, y / 23, 32) * 0.4;
        k *= 0.72 + c * 0.55;
        if (region === 'forest' && noise2D(x / 140, y / 140, 33) > 0.82) { r = 92; g = 112; b = 70; } // clearings
        break;
      }
      case 'desert': {
        const d = Math.sin((x * 0.55 + y * 0.83) / 32 + fbm2D(x * 0.004, y * 0.004, 2, 41) * 6);
        k *= 0.92 + d * 0.09;
        break;
      }
      case 'polar': {
        const s = Math.sin((x * 0.9 - y * 0.4) / 9 + noise2D(x / 60, y / 60, 51) * 5);
        k *= 0.97 + s * 0.025;
        if (noise2D(x / 90, y / 90, 52) > 0.84) { r = 150; g = 186; b = 210; } // blue ice
        break;
      }
      case 'swamp': {
        if (fbm2D(x / 70, y / 70, 3, 61) > 0.18) { r = 46; g = 64; b = 56; k = 1; }
        break;
      }
      case 'flooded': {
        if (fbm2D(x / 90, y / 90, 3, 62) > 0.05) { r = 52; g = 92; b = 112; k = 1; }
        break;
      }
      case 'volcanic': {
        const c = Math.abs(fbm2D(x / 55, y / 55, 3, 71));
        if (c < 0.025) { r = 210; g = 86; b = 24; k = 1; }
        break;
      }
      case 'canyon': {
        const e = fbm2D(x * 0.0012, y * 0.0012, 3, 81) * 14;
        k *= 0.85 + (Math.floor(e) % 2 === 0 ? 0.12 : 0) + (e - Math.floor(e)) * 0.08;
        break;
      }
      case 'ash': {
        if (noise2D(x / 40, y / 40, 91) > 0.75) k *= 0.7;
        break;
      }
      default:
        break;
    }
  }
  if (region === 'sea') {
    k = 1 + noise2D(x / 300, y / 300, 7) * 0.08;
  }
  out[0] = clamp(r * k, 0, 255);
  out[1] = clamp(g * k, 0, 255);
  out[2] = clamp(b * k, 0, 255);
}

export class MapUI {
  constructor(opts) {
    this.o = opts;
    this.map = opts.map;
    this.journey = opts.journey;
    this.enabled = false;
    this.open_ = false;
    this.tiles = new Map();
    this.tileQueue = [];
    this._col = [0, 0, 0];
    this.view = { cx: MAP_W / 2, cy: MAP_H / 2, mpp: 60 };
    this.tab = 'world';
    this.follow = false;
    this.selected = null;
    this._miniTimer = 0;
    this._buildDom();
  }

  // ------------------------------------------------------------ DOM
  _buildDom() {
    const mini = document.createElement('div');
    mini.id = 'minimap';
    mini.className = 'glass hidden';
    mini.innerHTML = `
      <canvas id="minimap-canvas" width="200" height="200"></canvas>
      <div class="mm-line" id="mm-place"></div>
      <div class="mm-line mm-dim" id="mm-dest"></div>
      <div class="mm-hint">M — World map</div>`;
    (document.getElementById('hud') || document.body).appendChild(mini);
    this.miniEl = mini;
    this.miniCanvas = mini.querySelector('canvas');
    this.miniPlace = mini.querySelector('#mm-place');
    this.miniDest = mini.querySelector('#mm-dest');
    mini.addEventListener('click', () => this.openMap());

    const ov = document.createElement('div');
    ov.id = 'map-overlay';
    ov.className = 'hidden';
    ov.innerHTML = `
      <div class="map-top">
        <div class="map-title">WORLD MAP</div>
        <div class="map-tabs">
          <button data-tab="world" class="active">World</button>
          <button data-tab="local">Around me</button>
        </div>
        <button class="map-close" title="Close (M or Esc)">✕</button>
      </div>
      <div class="map-body">
        <canvas id="map-canvas"></canvas>
        <aside class="map-side glass">
          <div class="map-sec-title">YOU ARE HERE</div>
          <div id="map-here"></div>
          <div class="map-sec-title">DESTINATION</div>
          <div id="map-dest"></div>
          <div class="map-sec-title">SELECTED PLACE</div>
          <div id="map-sel">Click a town or city on the map.</div>
          <div class="map-btns">
            <button id="map-go" disabled>Drive here</button>
            <button id="map-cancel" disabled>Cancel trip</button>
          </div>
          <div class="map-legend" id="map-legend"></div>
          <div class="map-help">Wheel = zoom · drag = move · click a place to select it</div>
        </aside>
      </div>`;
    document.body.appendChild(ov);
    this.ov = ov;
    this.canvas = ov.querySelector('#map-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.hereEl = ov.querySelector('#map-here');
    this.destEl = ov.querySelector('#map-dest');
    this.selEl = ov.querySelector('#map-sel');
    this.goBtn = ov.querySelector('#map-go');
    this.cancelBtn = ov.querySelector('#map-cancel');

    const legend = ov.querySelector('#map-legend');
    const shown = ['city', 'grassland', 'forest', 'jungle', 'polar', 'desert', 'canyon', 'swamp', 'flooded', 'ash', 'volcanic', 'sea'];
    legend.innerHTML = shown
      .map((k) => `<span><i style="background:rgb(${REGION_COLOURS[k].join(',')})"></i>${REGION_LABELS[k]}</span>`)
      .join('');

    ov.querySelector('.map-close').addEventListener('click', () => this.closeMap());
    ov.querySelectorAll('.map-tabs button').forEach((b) =>
      b.addEventListener('click', () => this.setTab(b.dataset.tab))
    );
    this.goBtn.addEventListener('click', () => {
      if (this.selected) this.o.onSetDestination(this.selected.id);
      this._refreshPanel(true);
    });
    this.cancelBtn.addEventListener('click', () => {
      this.o.onClearDestination();
      this._refreshPanel(true);
    });

    // Pan / zoom / pick
    // Pointer events: mouse drag + one-finger pan, two-finger pinch zoom, tap to pick
    let drag = null;
    const pts = new Map();
    let pinch = null;
    this.canvas.style.touchAction = 'none';
    const zoomAt = (clientX, clientY, newMpp) => {
      const rect = this.canvas.getBoundingClientRect();
      const px = clientX - rect.left - rect.width / 2;
      const py = clientY - rect.top - rect.height / 2;
      const wx = this.view.cx + px * this.view.mpp;
      const wy = this.view.cy + py * this.view.mpp;
      this.view.mpp = clamp(newMpp, 1.5, 90);
      if (!this.follow) {
        this.view.cx = wx - px * this.view.mpp;
        this.view.cy = wy - py * this.view.mpp;
      }
    };
    this.canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try { this.canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 1) {
        drag = { x: e.clientX, y: e.clientY, cx: this.view.cx, cy: this.view.cy, moved: false };
        pinch = null;
      } else if (pts.size === 2) {
        const [p1, p2] = [...pts.values()];
        pinch = { d: Math.hypot(p1.x - p2.x, p1.y - p2.y) || 1, mpp: this.view.mpp };
        if (drag) drag.moved = true;
      }
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pts.size >= 2) {
        const [p1, p2] = [...pts.values()];
        const d = Math.hypot(p1.x - p2.x, p1.y - p2.y) || 1;
        zoomAt((p1.x + p2.x) / 2, (p1.y + p2.y) / 2, pinch.mpp * (pinch.d / d));
        return;
      }
      if (!drag) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > (e.pointerType === 'touch' ? 10 : 4)) drag.moved = true;
      if (drag.moved) {
        this.follow = false;
        this.view.cx = drag.cx - dx * this.view.mpp;
        this.view.cy = drag.cy - dy * this.view.mpp;
      }
    });
    const endPtr = (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (pts.size === 0) {
        if (drag && !drag.moved && e.type === 'pointerup') this._pick(e);
        drag = null;
        pinch = null;
      } else if (pts.size === 1) {
        pinch = null;
        const [p1] = [...pts.values()];
        drag = { x: p1.x, y: p1.y, cx: this.view.cx, cy: this.view.cy, moved: true };
      }
    };
    this.canvas.addEventListener('pointerup', endPtr);
    this.canvas.addEventListener('pointercancel', endPtr);
    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const rect = this.canvas.getBoundingClientRect();
        const px = e.clientX - rect.left - rect.width / 2;
        const py = e.clientY - rect.top - rect.height / 2;
        const wx = this.view.cx + px * this.view.mpp;
        const wy = this.view.cy + py * this.view.mpp;
        const f = e.deltaY > 0 ? 1.25 : 0.8;
        this.view.mpp = clamp(this.view.mpp * f, 1.5, 90);
        if (!this.follow) {
          this.view.cx = wx - px * this.view.mpp;
          this.view.cy = wy - py * this.view.mpp;
        }
      },
      { passive: false }
    );
  }

  setEnabled(on) {
    this.enabled = !!on;
    this.miniEl.classList.toggle('hidden', !this.enabled);
    if (!this.enabled) this.closeMap();
  }

  isOpen() {
    return this.open_;
  }

  openMap() {
    if (!this.enabled) return;
    this.open_ = true;
    this.ov.classList.remove('hidden');
    if (!this.overview) this._buildOverview();
    this.setTab(this.tab);
    this._refreshPanel(true);
    if (this.o.onOpen) this.o.onOpen();
  }

  closeMap() {
    if (!this.open_) return;
    this.open_ = false;
    this.ov.classList.add('hidden');
    if (this.o.onClose) this.o.onClose();
  }

  toggle() {
    if (this.open_) this.closeMap();
    else this.openMap();
  }

  setTab(tab) {
    this.tab = tab;
    this.ov.querySelectorAll('.map-tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    const rect = this.canvas.getBoundingClientRect();
    if (tab === 'world') {
      this.follow = false;
      this.view.cx = MAP_W / 2;
      this.view.cy = MAP_H / 2;
      this.view.mpp = Math.max(MAP_W / Math.max(200, rect.width - 20), MAP_H / Math.max(200, rect.height - 20));
    } else {
      this.follow = true;
      this.view.mpp = 5;
    }
  }

  // ------------------------------------------------------------ rendering helpers
  _buildOverview() {
    const mpp = 100;
    const w = MAP_W / mpp;
    const h = MAP_H / mpp;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(w, h);
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const x = (px + 0.5) * mpp;
        const y = (py + 0.5) * mpp;
        const reg = this.map.regionAt(x, y);
        landColour(this.map, x, y, reg, false, this._col);
        const i = (py * w + px) * 4;
        img.data[i] = this._col[0];
        img.data[i + 1] = this._col[1];
        img.data[i + 2] = this._col[2];
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    this.overview = c;
  }

  _tileKey(level, tx, ty) {
    return `${level}:${tx}:${ty}`;
  }

  _renderTile(level, tx, ty) {
    const mpp = LEVELS[level];
    const c = document.createElement('canvas');
    c.width = c.height = TILE;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(TILE, TILE);
    const x0 = tx * TILE * mpp;
    const y0 = ty * TILE * mpp;
    const detail = mpp <= 12;
    for (let py = 0; py < TILE; py++) {
      for (let px = 0; px < TILE; px++) {
        const x = x0 + (px + 0.5) * mpp;
        const y = y0 + (py + 0.5) * mpp;
        const reg = x < 0 || y < 0 || x > MAP_W || y > MAP_H ? 'sea' : this.map.regionAt(x, y);
        landColour(this.map, x, y, reg, detail, this._col);
        const i = (py * TILE + px) * 4;
        img.data[i] = this._col[0];
        img.data[i + 1] = this._col[1];
        img.data[i + 2] = this._col[2];
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  _getTile(level, tx, ty) {
    const key = this._tileKey(level, tx, ty);
    const t = this.tiles.get(key);
    if (t) {
      t.used = performance.now();
      return t.canvas;
    }
    if (!this.tileQueue.some((q) => q.key === key)) this.tileQueue.push({ key, level, tx, ty });
    return null;
  }

  _pumpTiles(budgetMs = 10) {
    const t0 = performance.now();
    // newest requests first: they are what's on screen now
    while (this.tileQueue.length && performance.now() - t0 < budgetMs) {
      const q = this.tileQueue.pop();
      if (this.tiles.has(q.key)) continue;
      this.tiles.set(q.key, { canvas: this._renderTile(q.level, q.tx, q.ty), used: performance.now() });
    }
    if (this.tileQueue.length > 200) this.tileQueue.splice(0, this.tileQueue.length - 200);
    if (this.tiles.size > 260) {
      const arr = [...this.tiles.entries()].sort((a, b) => a[1].used - b[1].used);
      for (let i = 0; i < 60; i++) this.tiles.delete(arr[i][0]);
    }
  }

  // Draw the map into ctx of size (w,h) css px, centred at view
  _draw(ctx, w, h, view, opts = {}) {
    const { cx, cy, mpp } = view;
    const toX = (x) => (x - cx) / mpp + w / 2;
    const toY = (y) => (y - cy) / mpp + h / 2;
    ctx.save();
    ctx.fillStyle = `rgb(${REGION_COLOURS.sea.join(',')})`;
    ctx.fillRect(0, 0, w, h);

    // Overview underlay
    if (this.overview) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this.overview, toX(0), toY(0), MAP_W / mpp, MAP_H / mpp);
    }
    // Detailed tiles
    if (mpp <= 30) {
      let level = 0;
      while (level < LEVELS.length - 1 && LEVELS[level + 1] <= mpp * 1.05) level++;
      const tmpp = LEVELS[level];
      const span = TILE * tmpp;
      const x0 = cx - (w / 2) * mpp;
      const y0 = cy - (h / 2) * mpp;
      const tx0 = Math.floor(x0 / span);
      const ty0 = Math.floor(y0 / span);
      const tx1 = Math.floor((x0 + w * mpp) / span);
      const ty1 = Math.floor((y0 + h * mpp) / span);
      ctx.imageSmoothingEnabled = mpp > tmpp;
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          if (tx * span > MAP_W || ty * span > MAP_H || (tx + 1) * span < 0 || (ty + 1) * span < 0) continue;
          const tile = this._getTile(level, tx, ty);
          if (tile) ctx.drawImage(tile, Math.floor(toX(tx * span)), Math.floor(toY(ty * span)), Math.ceil(span / mpp) + 1, Math.ceil(span / mpp) + 1);
        }
      }
    }

    // Roads
    const roadScale = clamp(8 / mpp, 0.6, 3.2);
    for (const pass of [0, 1]) {
      for (const e of this.map.edges) {
        ctx.beginPath();
        for (let i = 0; i < e.pts.length; i++) {
          const X = toX(e.pts[i][0]);
          const Y = toY(e.pts[i][1]);
          if (i === 0) ctx.moveTo(X, Y);
          else ctx.lineTo(X, Y);
        }
        if (pass === 0) {
          ctx.strokeStyle = 'rgba(20,18,16,0.75)';
          ctx.lineWidth = (e.major ? 3.2 : 2.2) * roadScale + 1.2;
        } else {
          ctx.strokeStyle = e.major ? '#d9d2c3' : '#b9a27a';
          ctx.lineWidth = (e.major ? 3.2 : 2.2) * roadScale;
        }
        ctx.stroke();
      }
    }

    // Travelled trail
    const tr = this.journey.trail;
    if (tr.length > 1) {
      ctx.beginPath();
      ctx.moveTo(toX(tr[0][0]), toY(tr[0][1]));
      for (let i = 1; i < tr.length; i++) ctx.lineTo(toX(tr[i][0]), toY(tr[i][1]));
      ctx.strokeStyle = 'rgba(94,234,212,0.55)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    // Planned route ahead
    const tankS = this.o.getTankS();
    const J = this.journey;
    const here = J.posAt(tankS, {});
    if (J.destId !== null) {
      const u = tankS - J.s0;
      ctx.beginPath();
      ctx.moveTo(toX(here.x), toY(here.y));
      for (let i = 0; i < J.xs.length; i++) if (J.cum[i] > u) ctx.lineTo(toX(J.xs[i]), toY(J.ys[i]));
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Places
    const labelMin = { city: 90, town: 40, village: 14, outpost: 14 };
    for (const p of this.map.places) {
      const X = toX(p.x);
      const Y = toY(p.y);
      if (X < -60 || Y < -30 || X > w + 60 || Y > h + 30) continue;
      const big = p.type === 'city' ? 6 : p.type === 'town' ? 4.5 : 3;
      ctx.beginPath();
      ctx.arc(X, Y, big, 0, Math.PI * 2);
      ctx.fillStyle = p.type === 'city' ? '#f5f5f4' : p.type === 'outpost' ? '#93c5fd' : '#e7e5e4';
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 1.5;
      ctx.fill();
      ctx.stroke();
      if (this.selected && this.selected.id === p.id) {
        ctx.beginPath();
        ctx.arc(X, Y, big + 5, 0, Math.PI * 2);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      if (opts.labels !== false && labelMin[p.type] >= mpp) {
        ctx.font = `${p.type === 'city' ? '600 13px' : p.type === 'town' ? '600 11px' : '10px'} system-ui, sans-serif`;
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(0,0,0,0.75)';
        ctx.strokeText(p.name, X + big + 3, Y + 4);
        ctx.fillStyle = p.type === 'city' ? '#fff' : '#e5e7eb';
        ctx.fillText(p.name, X + big + 3, Y + 4);
      }
    }

    // Destination pin
    if (J.destId !== null) {
      const d = this.map.places[J.destId];
      const X = toX(d.x);
      const Y = toY(d.y);
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(X, Y - 2);
      ctx.lineTo(X - 7, Y - 16);
      ctx.arc(X, Y - 17, 7, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Tank marker
    const TX = toX(here.x);
    const TY = toY(here.y);
    ctx.translate(TX, TY);
    ctx.rotate(here.heading);
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(7, 8);
    ctx.lineTo(0, 4);
    ctx.lineTo(-7, 8);
    ctx.closePath();
    ctx.fillStyle = '#f97316';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Scale bar
    if (opts.scale !== false) {
      const targetPx = 120;
      const metres = [50, 100, 250, 500, 1000, 2000, 5000, 10000].find((m) => m / mpp >= targetPx * 0.5) || 10000;
      const px = metres / mpp;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(10, h - 30, px + 20, 22);
      ctx.fillStyle = '#fff';
      ctx.fillRect(20, h - 16, px, 3);
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillText(metres >= 1000 ? `${metres / 1000} km` : `${metres} m`, 20, h - 20);
      ctx.restore();
    }
  }

  _pick(e) {
    const rect = this.canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const { cx, cy, mpp } = this.view;
    let best = null;
    let bd = e.pointerType === 'touch' ? 30 : 16;
    for (const p of this.map.places) {
      const X = (p.x - cx) / mpp + rect.width / 2;
      const Y = (p.y - cy) / mpp + rect.height / 2;
      const d = Math.hypot(X - px, Y - py);
      if (d < bd) { bd = d; best = p; }
    }
    this.selected = best;
    this._refreshPanel(true);
  }

  _roadDistanceTo(placeId) {
    const J = this.journey;
    const tankS = this.o.getTankS();
    const u = tankS - J.s0;
    let ni = -1;
    for (let i = 0; i < J.nodes.length; i++) if (J.cum[J.nodes[i].k] > u + 25) { ni = i; break; }
    if (ni < 0) return null;
    const toNext = J.cum[J.nodes[ni].k] - u;
    const from = J.nodes[ni].id;
    if (from === placeId) return toNext;
    const path = this.map.shortestPath(from, placeId);
    if (!path) return null;
    return toNext + path.reduce((a, [e]) => a + this.map.edges[e].length, 0);
  }

  describeHere() {
    const tankS = this.o.getTankS();
    const p = this.journey.posAt(tankS, {});
    const region = this.journey.themeAtS(tankS);
    const { place, dist } = this.map.nearestPlace(p.x, p.y);
    const bearing = Math.atan2(p.x - place.x, -(p.y - place.y));
    const where = dist < place.radius ? `in ${place.name}` : `${fmtDist(dist)} ${compassWord(bearing)} of ${place.name}`;
    return { p, region, place, where, heading: compassWord(p.heading) };
  }

  _refreshPanel(force = false) {
    if (!this.open_ && !force) return;
    const h = this.describeHere();
    this.hereEl.innerHTML = `<b>${h.where}</b><br>${REGION_LABELS[h.region] || h.region}<br>Heading ${h.heading} · ${(this.o.getSpeedMps() / 0.44704).toFixed(1)} mph`;
    const J = this.journey;
    const tankS = this.o.getTankS();
    if (J.destId !== null) {
      const d = this.map.places[J.destId];
      const rem = J.remainingToDest(tankS);
      const gs = Math.max(1, this.o.getGameSpeed());
      this.destEl.innerHTML = `<b>${d.name}</b> (${d.typeLabel})<br>${fmtDist(rem)} to go by road<br>Arrive in ${fmtDuration(rem / (CRUISE * gs))}${gs > 1 ? ` at ${gs}× time` : ''}`;
    } else {
      this.destEl.textContent = 'None — following the road.';
    }
    this.cancelBtn.disabled = J.destId === null;
    if (this.selected) {
      const s = this.selected;
      const reg = this.map.regionAt(s.x, s.y);
      const rd = this._roadDistanceTo(s.id);
      const gs = Math.max(1, this.o.getGameSpeed());
      this.selEl.innerHTML = `<b>${s.name}</b> — ${s.typeLabel}<br>${REGION_LABELS[reg === 'city' ? this.map.baseRegion(s.x, s.y) : reg] || ''}<br>${
        rd !== null ? `${fmtDist(rd)} by road · ${fmtDuration(rd / (CRUISE * gs))} at 2.5 mph` : 'No road route'
      }`;
      this.goBtn.disabled = rd === null || J.destId === s.id;
    } else {
      this.selEl.textContent = 'Click a town or city on the map.';
      this.goBtn.disabled = true;
    }
  }

  // ------------------------------------------------------------ per frame
  update(dt) {
    if (!this.enabled) return;
    this._pumpTiles(this.open_ ? 14 : 6);
    this._miniTimer -= dt;
    if (this._miniTimer <= 0) {
      this._miniTimer = 0.25;
      this._drawMini();
    }
    if (this.open_) {
      const rect = this.canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = Math.max(100, Math.floor(rect.width));
      const H = Math.max(100, Math.floor(rect.height));
      if (this.canvas.width !== W * dpr || this.canvas.height !== H * dpr) {
        this.canvas.width = W * dpr;
        this.canvas.height = H * dpr;
      }
      if (this.follow) {
        const p = this.journey.posAt(this.o.getTankS(), {});
        this.view.cx = p.x;
        this.view.cy = p.y;
      }
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this._draw(this.ctx, W, H, this.view);
      this._panelTimer = (this._panelTimer || 0) - dt;
      if (this._panelTimer <= 0) {
        this._panelTimer = 0.5;
        this._refreshPanel();
      }
    }
  }

  _drawMini() {
    if (!this.overview) this._buildOverview();
    const c = this.miniCanvas;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = 200;
    if (c.width !== size * dpr) {
      c.width = c.height = size * dpr;
    }
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const p = this.journey.posAt(this.o.getTankS(), {});
    this._draw(ctx, size, size, { cx: p.x, cy: p.y, mpp: 10 }, { scale: false });
    // N marker
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(size - 22, 4, 18, 18);
    ctx.fillStyle = '#fff';
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillText('N', size - 17, 18);

    const h = this.describeHere();
    this.miniPlace.textContent = `${REGION_LABELS[h.region] || h.region} · ${h.where}`;
    const J = this.journey;
    if (J.destId !== null) {
      const rem = J.remainingToDest(this.o.getTankS());
      const gs = Math.max(1, this.o.getGameSpeed());
      this.miniDest.textContent = `→ ${this.map.places[J.destId].name}: ${fmtDist(rem)} · ${fmtDuration(rem / (CRUISE * gs))}`;
    } else {
      this.miniDest.textContent = 'No destination — press M to pick one';
    }
  }
}
