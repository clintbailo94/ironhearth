// Real-Earth map UI: minimap (top-right) + full-screen map (M). World view from the climate/terrain
// raster, detailed procedural tiles when zoomed in, 3,000+ real cities, search, route + ETA by gear.

import { landColour, compassWord } from './mapui.js?v=20261223204323';
import { K, CLASS_COLOURS, CLASS_PATTERN, GEAR_MPH, GEAR_MPS, SEA_MPS, wrapLon, warpLatLon, haversine } from '../world/earth.js?v=20261223204323';
import { noise2D } from '../world/noise.js?v=20261223204323';

const TILE = 128;
const LEVELS = [8, 16, 32, 64, 128, 256, 512, 1024];
const WORLD_W = 360 * K;
const D2R = Math.PI / 180;

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function fmtKm(m) {
  const km = m / 1000;
  const mi = m / 1609.344;
  if (km < 1) return `${Math.round(m)} m`;
  return `${km < 100 ? km.toFixed(1) : Math.round(km).toLocaleString()} km (${mi < 100 ? mi.toFixed(1) : Math.round(mi).toLocaleString()} mi)`;
}

export function fmtTime(sec) {
  if (!isFinite(sec)) return '—';
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.round((sec % 3600) / 60);
  if (d > 0) return `${d} day${d === 1 ? '' : 's'} ${h} h`;
  if (h > 0) return `${h} h ${String(m).padStart(2, '0')} min`;
  return `${m} min`;
}

function fmtPop(p) {
  return p >= 1e6 ? `${(p / 1e6).toFixed(1)} million` : `${Math.round(p / 1000)}k`;
}

export class EarthMapUI {
  constructor(opts) {
    this.o = opts;
    this.earth = opts.earth;
    this.journey = opts.journey;
    this.enabled = false;
    this.open_ = false;
    this.tiles = new Map();
    this.tileQueue = [];
    this._col = [0, 0, 0];
    this.view = { cx: 0, cy: 0, mpp: 40000 };
    this.tab = 'world';
    this.follow = false;
    this.selected = null;
    this._preview = null;
    this._miniTimer = 0;
    this._buildDom();
  }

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
          <div class="map-search">
            <input id="map-search" type="search" placeholder="Search a city or country…" autocomplete="off" />
            <div id="map-results"></div>
          </div>
          <div class="map-sec-title">YOU ARE HERE</div>
          <div id="map-here"></div>
          <div class="map-sec-title">DESTINATION</div>
          <div id="map-dest"></div>
          <div class="map-sec-title">SELECTED PLACE</div>
          <div id="map-sel">Tap a city on the map, or search for one.</div>
          <div class="map-btns">
            <button id="map-go" disabled>Sail here</button>
            <button id="map-cancel" disabled>Cancel trip</button>
          </div>
          <div class="map-legend" id="map-legend"></div>
          <div class="map-help">Wheel / pinch = zoom · drag = move · tap a city to select it</div>
          <div class="map-credit">Map data: Natural Earth (public domain). Climate zones: Beck, H.E. et al. (2018) Köppen-Geiger maps at 1-km resolution, <i>Scientific Data</i>, CC BY 4.0. Sea skies: Poly Haven (CC0). Water normals: three.js (MIT).</div>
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
    this.searchEl = ov.querySelector('#map-search');
    this.resultsEl = ov.querySelector('#map-results');

    const legend = ov.querySelector('#map-legend');
    const shown = [0, 13, 10, 11, 8, 9, 7, 4, 5, 6, 12, 3, 2, 14];
    this._legendShown = shown;

    ov.querySelector('.map-close').addEventListener('click', () => this.closeMap());
    ov.querySelectorAll('.map-tabs button').forEach((b) => b.addEventListener('click', () => this.setTab(b.dataset.tab)));
    this.goBtn.addEventListener('click', () => {
      if (this.selected) this.o.onSetDestination(this.selected.id);
      this._refreshPanel(true);
    });
    this.cancelBtn.addEventListener('click', () => {
      this.o.onClearDestination();
      this._refreshPanel(true);
    });
    this.searchEl.addEventListener('input', () => this._search());
    this.searchEl.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        const first = this.resultsEl.querySelector('button');
        if (first) first.click();
      } else if (e.key === 'Escape') {
        this.searchEl.blur();
      }
    });
    this.searchEl.addEventListener('keyup', (e) => e.stopPropagation());
    this.resultsEl.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-id]');
      if (!b) return;
      const c = this.earth.cities[Number(b.dataset.id)];
      this._select(c);
      this.follow = false;
      this.view.cx = this._nearCopy(c.lon * K);
      this.view.cy = -c.lat * K;
      this.view.mpp = Math.min(this.view.mpp, 2500);
      this.resultsEl.innerHTML = '';
      this.searchEl.value = '';
      this.searchEl.blur();
    });
    legend.innerHTML = shown
      .map((i) => `<span><i style="background:rgb(${CLASS_COLOURS[i].join(',')})"></i>${this._className(i)}</span>`)
      .join('');

    // pan / zoom / pinch / pick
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
      this.view.mpp = clamp(newMpp, 6, 90000);
      if (!this.follow) {
        this.view.cx = wx - px * this.view.mpp;
        this.view.cy = wy - py * this.view.mpp;
      }
    };
    this.canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch (_) {
        /* ignore */
      }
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
        this.view.cy = clamp(drag.cy - dy * this.view.mpp, -90 * K, 90 * K);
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
        zoomAt(e.clientX, e.clientY, this.view.mpp * (e.deltaY > 0 ? 1.25 : 0.8));
      },
      { passive: false }
    );
  }

  _className(i) {
    return (this.earth.classNames && this.earth.classNames[i]) || ['Open sea', 'Lake', 'Ice sheet', 'Tundra', 'Hot desert', 'Cold desert', 'Dry scrubland', 'Steppe', 'Rainforest', 'Savanna', 'Farmland', 'Forest', 'Mountains', 'City', 'Wetland'][i];
  }

  setEnabled(on) {
    this.enabled = !!on && this.earth.ready;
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
    const here = this.journey.posAt(this.o.getTankS(), {});
    if (tab === 'world') {
      this.follow = false;
      this.view.cx = here.x;
      this.view.cy = clamp(here.y, -60 * K, 60 * K);
      this.view.mpp = clamp(Math.max(WORLD_W / Math.max(200, rect.width - 10), (150 * K) / Math.max(200, rect.height - 10)), 2000, 90000);
    } else {
      this.follow = true;
      this.view.mpp = 14;
    }
  }

  // ------------------------------------------------------------ rendering
  _buildOverview() {
    const E = this.earth;
    const w = E.W;
    const h = E.H;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(w, h);
    const d = img.data;
    const ax = E.AW / w;
    const ay = E.AH / h;
    for (let y = 0; y < h; y++) {
      const ary = Math.min(E.AH - 1, Math.floor(y * ay));
      for (let x = 0; x < w; x++) {
        const k = y * w + x;
        const cl = E.cls[k];
        const col = CLASS_COLOURS[cl];
        let f = 1;
        if (cl === 0) {
          // shelf seas a little lighter near the coast
          const near = (x > 1 && E.cls[k - 2] !== 0) || (x < w - 2 && E.cls[k + 2] !== 0) || (y > 1 && E.cls[k - 2 * w] !== 0) || (y < h - 2 && E.cls[k + 2 * w] !== 0);
          f = near ? 1.18 : 1;
        } else {
          f = 0.94 + noise2D(x / 9, y / 9, 3) * 0.08;
          // country borders
          const arx = Math.min(E.AW - 1, Math.floor(x * ax));
          const ci = E.country[ary * E.AW + arx];
          const cr = E.country[ary * E.AW + Math.min(E.AW - 1, arx + 1)];
          const cd = E.country[Math.min(E.AH - 1, ary + 1) * E.AW + arx];
          if (ci && ((cr && cr !== ci && (x * ax) % 1 > 0.6) || (cd && cd !== ci && (y * ay) % 1 > 0.6))) f *= 0.72;
        }
        d[k * 4] = clamp(col[0] * f, 0, 255);
        d[k * 4 + 1] = clamp(col[1] * f, 0, 255);
        d[k * 4 + 2] = clamp(col[2] * f, 0, 255);
        d[k * 4 + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    this.overview = c;
  }

  _classAtXY(x, y, warp) {
    let lat = -y / K;
    let lon = x / K;
    if (warp) [lat, lon] = warpLatLon(lat, lon);
    return this.earth.classAt(clamp(lat, -89.99, 89.99), lon);
  }

  _renderTile(level, tx, ty) {
    const mpp = LEVELS[level];
    const c = document.createElement('canvas');
    c.width = c.height = TILE;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(TILE, TILE);
    const x0 = tx * TILE * mpp;
    const y0 = ty * TILE * mpp;
    const detail = mpp <= 40;
    const coslat = Math.max(0.15, Math.cos(((-(y0 + (TILE * mpp) / 2)) / K) * D2R));
    for (let py = 0; py < TILE; py++) {
      for (let px = 0; px < TILE; px++) {
        const x = x0 + (px + 0.5) * mpp;
        const y = y0 + (py + 0.5) * mpp;
        const cl = this._classAtXY(x, y, true);
        const pat = CLASS_PATTERN[cl];
        // ground metres for the patterns (fields, blocks) — east-west shrinks with latitude
        landColour(null, x * coslat, y, pat, detail, this._col);
        const base = CLASS_COLOURS[cl];
        const i = (py * TILE + px) * 4;
        if (pat === 'sea' || !detail) {
          const f = pat === 'sea' ? 1 : 0.9 + noise2D(x / 2600, y / 2600, 21) * 0.08 + noise2D(x / 700, y / 700, 22) * 0.04;
          img.data[i] = clamp(base[0] * f, 0, 255);
          img.data[i + 1] = clamp(base[1] * f, 0, 255);
          img.data[i + 2] = clamp(base[2] * f, 0, 255);
        } else if (cl === 13) {
          // towns: soft blend of the street-block texture into the city grey
          const f = 0.92 + noise2D(x / 900, y / 900, 23) * 0.06;
          img.data[i] = clamp((base[0] * 0.65 + this._col[0] * 0.35) * f, 0, 255);
          img.data[i + 1] = clamp((base[1] * 0.65 + this._col[1] * 0.35) * f, 0, 255);
          img.data[i + 2] = clamp((base[2] * 0.65 + this._col[2] * 0.35) * f, 0, 255);
        } else if (cl === 10 || cl === 7 || cl === 9 || cl === 11 || cl === 8 || cl === 2) {
          img.data[i] = this._col[0];
          img.data[i + 1] = this._col[1];
          img.data[i + 2] = this._col[2];
        } else {
          // keep the climate colour, borrow the pattern's light/dark texture
          const k = (this._col[0] + this._col[1] + this._col[2]) / 3 / 120;
          img.data[i] = clamp(base[0] * (0.75 + k * 0.25), 0, 255);
          img.data[i + 1] = clamp(base[1] * (0.75 + k * 0.25), 0, 255);
          img.data[i + 2] = clamp(base[2] * (0.75 + k * 0.25), 0, 255);
        }
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  _getTile(level, tx, ty) {
    const key = `${level}:${tx}:${ty}`;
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

  // x position of a longitude copy nearest the view centre
  _nearCopy(x, cx = this.view.cx) {
    return x + Math.round((cx - x) / WORLD_W) * WORLD_W;
  }

  _popMin(mpp) {
    return mpp > 20000 ? 8e6 : mpp > 9000 ? 3e6 : mpp > 4000 ? 1e6 : mpp > 1500 ? 4e5 : mpp > 600 ? 2e5 : 0;
  }

  _draw(ctx, w, h, view, opts = {}) {
    const { cx, cy, mpp } = view;
    const toX = (x) => (x - cx) / mpp + w / 2;
    const toY = (y) => (y - cy) / mpp + h / 2;
    ctx.save();
    ctx.fillStyle = `rgb(${CLASS_COLOURS[0].join(',')})`;
    ctx.fillRect(0, 0, w, h);

    // overview (three copies for the date line)
    if (this.overview) {
      ctx.imageSmoothingEnabled = mpp > 3000;
      const base = Math.round(cx / WORLD_W) * WORLD_W;
      for (const k of [-1, 0, 1]) {
        const ox = base + k * WORLD_W - 180 * K;
        const X = toX(ox);
        const ww = WORLD_W / mpp;
        if (X > w || X + ww < 0) continue;
        // crop to the visible part so huge zooms do not blow up drawImage
        const sx0 = clamp(((0 - X) / ww) * this.overview.width, 0, this.overview.width);
        const sx1 = clamp(((w - X) / ww) * this.overview.width, 0, this.overview.width);
        const Y = toY(-90 * K);
        const hh = (180 * K) / mpp;
        const sy0 = clamp(((0 - Y) / hh) * this.overview.height, 0, this.overview.height);
        const sy1 = clamp(((h - Y) / hh) * this.overview.height, 0, this.overview.height);
        if (sx1 - sx0 < 0.01 || sy1 - sy0 < 0.01) continue;
        const fx0 = Math.floor(sx0);
        const fy0 = Math.floor(sy0);
        const fx1 = Math.min(this.overview.width, Math.ceil(sx1));
        const fy1 = Math.min(this.overview.height, Math.ceil(sy1));
        ctx.drawImage(this.overview, fx0, fy0, fx1 - fx0, fy1 - fy0, X + (fx0 / this.overview.width) * ww, Y + (fy0 / this.overview.height) * hh, ((fx1 - fx0) / this.overview.width) * ww, ((fy1 - fy0) / this.overview.height) * hh);
      }
    }
    // detailed tiles
    if (mpp <= 1100) {
      let level = 0;
      while (level < LEVELS.length - 1 && LEVELS[level + 1] <= mpp * 1.05) level++;
      const span = TILE * LEVELS[level];
      const x0 = cx - (w / 2) * mpp;
      const y0 = cy - (h / 2) * mpp;
      const tx0 = Math.floor(x0 / span);
      const ty0 = Math.floor(y0 / span);
      const tx1 = Math.floor((x0 + w * mpp) / span);
      const ty1 = Math.floor((y0 + h * mpp) / span);
      ctx.imageSmoothingEnabled = mpp > LEVELS[level];
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          const tile = this._getTile(level, tx, ty);
          if (tile) ctx.drawImage(tile, Math.floor(toX(tx * span)), Math.floor(toY(ty * span)), Math.ceil(span / mpp) + 1, Math.ceil(span / mpp) + 1);
        }
      }
    }

    const J = this.journey;
    const tankS = this.o.getTankS();
    const here = J.posAt(tankS, {});
    const hx = this._nearCopy(here.x, cx);
    const shift = hx - here.x; // journey coords are unwrapped: draw them next to the tank's copy

    // travelled trail
    const tr = J.trail;
    if (tr.length > 1) {
      ctx.beginPath();
      let prevLon = tr[0][1];
      let lonAcc = prevLon;
      ctx.moveTo(toX(lonAcc * K + shift), toY(-tr[0][0] * K));
      for (let i = 1; i < tr.length; i++) {
        let d = tr[i][1] - prevLon;
        if (d > 180) d -= 360;
        else if (d < -180) d += 360;
        prevLon = tr[i][1];
        lonAcc += d;
        ctx.lineTo(toX(lonAcc * K + shift), toY(-tr[i][0] * K));
      }
      // keep the trail joined to the tank whatever its unwrapping
      ctx.strokeStyle = 'rgba(94,234,212,0.6)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    // planned route
    if (J.destId !== null) {
      const D = J.D(tankS);
      ctx.beginPath();
      ctx.moveTo(toX(hx), toY(here.y));
      for (let i = 0; i < J.lat.length; i++) if (J.cum[i] > D) ctx.lineTo(toX(J.lon[i] * K + shift), toY(-J.lat[i] * K));
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // preview of the selected place's route
    if (this._preview && this._preview.route && this.selected && J.destId !== this.selected.id) {
      const r = this._preview.route;
      ctx.beginPath();
      let lonAcc = r[0][1];
      const off = hx - lonAcc * K;
      ctx.moveTo(toX(lonAcc * K + off), toY(-r[0][0] * K));
      for (let i = 1; i < r.length; i++) ctx.lineTo(toX(r[i][1] * K + off), toY(-r[i][0] * K));
      ctx.setLineDash([3, 5]);
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // cities
    const popMin = this._popMin(mpp);
    const labels = [];
    const small = opts.small;
    for (const c of this.earth.cities) {
      const sel = this.selected && this.selected.id === c.id;
      const dst = J.destId === c.id;
      if (c.pop < popMin && !(c.cap && mpp < 9000) && !sel && !dst) continue;
      const X = toX(this._nearCopy(c.lon * K, cx));
      const Y = toY(-c.lat * K);
      if (X < -60 || Y < -30 || X > w + 60 || Y > h + 30) continue;
      const r = c.pop >= 5e6 ? 4.5 : c.pop >= 1e6 ? 3.6 : 2.8;
      ctx.beginPath();
      ctx.arc(X, Y, small ? r * 0.8 : r, 0, Math.PI * 2);
      ctx.fillStyle = c.cap ? '#fde68a' : '#f5f5f4';
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 1.2;
      ctx.fill();
      ctx.stroke();
      if (sel) {
        ctx.beginPath();
        ctx.arc(X, Y, r + 5, 0, Math.PI * 2);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      if (opts.labels !== false) labels.push({ c, X, Y, r, pri: (sel || dst ? 1e12 : 0) + c.pop * (c.cap ? 3 : 1) });
    }
    labels.sort((a, b) => b.pri - a.pri);
    const boxes = [];
    const maxLabels = small ? 4 : 70;
    for (const L of labels) {
      if (boxes.length >= maxLabels) break;
      const big = L.c.pop >= 5e6 || L.c.cap;
      ctx.font = `${big ? '600 12px' : '11px'} system-ui, sans-serif`;
      const tw = ctx.measureText(L.c.name).width;
      const bx = { x: L.X + L.r + 3, y: L.Y - 9, w: tw, h: 13 };
      if (boxes.some((b) => bx.x < b.x + b.w + 4 && bx.x + bx.w + 4 > b.x && bx.y < b.y + b.h && bx.y + bx.h > b.y)) continue;
      boxes.push(bx);
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      ctx.strokeText(L.c.name, bx.x, L.Y + 4);
      ctx.fillStyle = big ? '#fff' : '#e5e7eb';
      ctx.fillText(L.c.name, bx.x, L.Y + 4);
    }

    // destination pin
    if (J.destId !== null) {
      const d = this.earth.cities[J.destId];
      const X = toX(this._nearCopy(d.lon * K, cx));
      const Y = toY(-d.lat * K);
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

    // tank marker
    ctx.translate(toX(hx), toY(here.y));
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

    if (opts.scale !== false) {
      // scale bar in true ground distance (north-south is undistorted)
      const metres = [100, 250, 500, 1000, 2000, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1000000, 2000000].find((m) => m / mpp >= 60) || 2000000;
      const px = metres / mpp;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(10, h - 30, px + 20, 22);
      ctx.fillStyle = '#fff';
      ctx.fillRect(20, h - 16, px, 3);
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillText(metres >= 1000 ? `${(metres / 1000).toLocaleString()} km` : `${metres} m`, 20, h - 20);
      ctx.restore();
    }
  }

  _pick(e) {
    const rect = this.canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const { cx, cy, mpp } = this.view;
    const popMin = this._popMin(mpp);
    let best = null;
    let bd = e.pointerType === 'touch' ? 30 : 16;
    for (const c of this.earth.cities) {
      if (c.pop < popMin && !(c.cap && mpp < 9000)) continue;
      const X = (this._nearCopy(c.lon * K, cx) - cx) / mpp + rect.width / 2;
      const Y = (-c.lat * K - cy) / mpp + rect.height / 2;
      const d = Math.hypot(X - px, Y - py);
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    if (best) {
      this._inlandNotice = null;
      this._select(best);
    } else {
      // Check if user clicked inland / landlocked area — show clear "no sea route" message instead of starting a land route
      const wx = cx + (px - rect.width / 2) * mpp;
      const wy = cy + (py - rect.height / 2) * mpp;
      const clickLat = Math.max(-85, Math.min(85, -wy / K));
      const clickLon = wrapLon(wx / K);
      const cl = this.earth.classAt(clickLat, clickLon);
      const isSea = cl === 0 || cl === 1;
      this.selected = null;
      this._preview = null;
      if (!isSea) {
        const country = this.earth.countryAt(clickLat, clickLon);
        this._inlandNotice = { lat: clickLat, lon: clickLon, country };
      } else {
        this._inlandNotice = null;
      }
      this._refreshPanel(true);
    }
  }

  _select(c) {
    this.selected = c || null;
    this._preview = null;
    if (c) {
      // plotting a long route takes a moment: show the panel first, then work it out
      this.selEl.innerHTML = `<b>${esc(c.name)}</b>, ${esc(c.country)}<br>Working out the route…`;
      this.goBtn.disabled = true;
      setTimeout(() => {
        if (this.selected !== c) return;
        const t0 = performance.now();
        this._preview = this.journey.previewTo(c.id, this.o.getTankS());
        this._previewMs = performance.now() - t0;
        this._refreshPanel(true);
      }, 30);
    } else {
      this._refreshPanel(true);
    }
  }

  _search() {
    const res = this.earth.searchCities(this.searchEl.value, 8);
    this.resultsEl.innerHTML = res
      .map((c) => `<button data-id="${c.id}">${esc(c.name)} <span>${esc(c.country)}</span></button>`)
      .join('');
  }

  describeHere() {
    const tankS = this.o.getTankS();
    const p = this.journey.posAt(tankS, {});
    const lon = wrapLon(p.lon);
    const cl = this.journey.classAtS(tankS);
    const n = this.earth.nearestCity(p.lat, lon, 0);
    const country = this.earth.countryAt(p.lat, lon);
    const region = this.earth.regionAt(p.lat, lon);
    let where = '';
    if (n) {
      const brg = Math.atan2(Math.sin((lon - n.city.lon) * D2R) * Math.cos(p.lat * D2R), (p.lat - n.city.lat) * D2R);
      where = n.dist < 6000 ? `in ${n.city.name}` : `${fmtKm(n.dist)} ${compassWord(brg)} of ${n.city.name}`;
    }
    const sea = cl === 0 || cl === 1;
    const area = sea ? (cl === 1 ? 'On a lake' : country ? `Off the coast of ${country}` : 'At sea') : [region, country].filter(Boolean).join(', ') || 'Unknown land';
    return { p, cl, where, area, sea, heading: compassWord(p.heading), lat: p.lat, lon };
  }

  _gearMps() {
    const g = this.o.getGear();
    return GEAR_MPS[g] || GEAR_MPS[0];
  }

  _refreshPanel(force = false) {
    if (!this.open_ && !force) return;
    const h = this.describeHere();
    const g = this.o.getGear();
    const latS = `${Math.abs(h.lat).toFixed(2)}°${h.lat >= 0 ? 'N' : 'S'}, ${Math.abs(h.lon).toFixed(2)}°${h.lon >= 0 ? 'E' : 'W'}`;
    this.hereEl.innerHTML = `<b>${esc(h.where)}</b><br>${esc(h.area)}<br>${this._className(h.cl)} · ${latS}<br>Heading ${h.heading} · ${(this.o.getSpeedMps() / 0.44704).toFixed(1)} mph · gear ${g + 1} (${GEAR_MPH[g]} mph)`;
    const J = this.journey;
    const tankS = this.o.getTankS();
    const mps = this._gearMps();
    if (J.destId !== null) {
      const d = this.earth.cities[J.destId];
      const split = J.remainingSplit(tankS);
      const rem = split.land + split.sea;
      this.destEl.innerHTML = `<b>${esc(d.name)}</b>, ${esc(d.country)}<br>${fmtKm(rem)} to go${split.sea > 1000 ? ` (${fmtKm(split.sea)} by sea)` : ''}<br>Arrive in about ${fmtTime(J.etaSeconds(split, mps))} at gear ${g + 1}, non-stop`;
    } else {
      this.destEl.textContent = 'None — roaming. Pick a city to drive to.';
    }
    this.cancelBtn.disabled = J.destId === null;
    if (this.selected) {
      const s = this.selected;
      const pv = this._preview;
      const straight = haversine(h.lat, h.lon, s.lat, s.lon);
      let line;
      if (pv) {
        const times = GEAR_MPS.map((v) => fmtTime(pv.land / v + pv.sea / Math.min(v, SEA_MPS)));
        line = `${fmtKm(pv.dist)} by sea route<br>Non-stop: ${times[2]} at 18 mph · ${times[1]} at 10 mph · ${times[0]} at 4 mph`;
      } else if (this.selEl.textContent.includes('Working')) {
        return;
      } else {
        line = `${fmtKm(straight)} straight line<br><span class="map-no-route">No sea route available — cannot reach this location by ocean-only voyage.</span>`;
      }
      this.selEl.innerHTML = `<b>${esc(s.name)}</b>, ${esc(s.country)}${s.cap ? ' (capital)' : ''}<br>Population ${fmtPop(s.pop)}<br>${line}`;
      this.goBtn.disabled = !pv || J.destId === s.id;
    } else if (this._inlandNotice) {
      const n = this._inlandNotice;
      const where = n.country ? `Inland (${esc(n.country)})` : 'Inland location';
      this.selEl.innerHTML = `<b>${where}</b><br><span class="map-no-route">No sea route — vessels can only sail to coastal ports with an open-ocean sea link.</span>`;
      this.goBtn.disabled = true;
    } else {
      this.selEl.textContent = 'Tap a coastal port on the map, or search for one.';
      this.goBtn.disabled = true;
    }
  }

  // ------------------------------------------------------------ per frame
  update(dt) {
    if (!this.enabled) return;
    this._pumpTiles(this.open_ ? 14 : 5);
    this._miniTimer -= dt;
    if (this._miniTimer <= 0) {
      this._miniTimer = 0.3;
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
    if (c.width !== size * dpr) c.width = c.height = size * dpr;
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const p = this.journey.posAt(this.o.getTankS(), {});
    this._draw(ctx, size, size, { cx: p.x, cy: p.y, mpp: 250 }, { scale: false, small: true });
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(size - 22, 4, 18, 18);
    ctx.fillStyle = '#fff';
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillText('N', size - 17, 18);

    const h = this.describeHere();
    this.miniPlace.textContent = `${this._className(h.cl)} · ${h.where}`;
    const J = this.journey;
    if (J.destId !== null) {
      const split = J.remainingSplit(this.o.getTankS());
      this.miniDest.textContent = `→ ${this.earth.cities[J.destId].name}: ${fmtKm(split.land + split.sea)} · ${fmtTime(J.etaSeconds(split, this._gearMps()))}`;
    } else {
      this.miniDest.textContent = 'No destination — press M to pick one';
    }
  }
}
