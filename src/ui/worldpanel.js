// r12: "World" panel under MORE — change the weather, the time of day and the location.
const pad = (n) => String(n).padStart(2, '0');
const hhmm = (h) => {
  const m = Math.round(h * 60) % (24 * 60);
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
};

export class WorldPanel {
  constructor(cb) {
    this.cb = cb;
    this.el = document.getElementById('world-modal');
    this.weatherSel = document.getElementById('wp-weather');
    this.seaStateSel = document.getElementById('wp-sea-state');
    this.timeRange = document.getElementById('wp-time');
    this.timeVal = document.getElementById('wp-time-val');
    this.cityWrap = document.getElementById('wp-city-wrap');
    this.cityInput = document.getElementById('wp-city');
    this.cityList = document.getElementById('wp-city-results');
    this.terrainWrap = document.getElementById('wp-terrain-wrap');
    this.terrainSel = document.getElementById('wp-terrain');
    this.msg = document.getElementById('wp-msg');
    this.open = false;

    // Re-use the start screen's weather + terrain lists so the options always match
    const srcW = document.getElementById('opt-weather');
    if (srcW && this.weatherSel) this.weatherSel.innerHTML = srcW.innerHTML;
    const srcS = document.getElementById('opt-sea-state');
    if (srcS && this.seaStateSel) this.seaStateSel.innerHTML = srcS.innerHTML;
    const srcT = document.getElementById('opt-terrain');
    if (srcT && this.terrainSel) {
      this.terrainSel.innerHTML = srcT.innerHTML;
      const w = this.terrainSel.querySelector('option[value="world"]');
      if (w) w.remove();
    }

    this.weatherSel?.addEventListener('change', () => {
      this.cb.setWeather(this.weatherSel.value);
      this._say(`Weather set to ${this.weatherSel.selectedOptions[0]?.textContent.split(' (')[0].split(' —')[0]}.`);
    });
    this.seaStateSel?.addEventListener('change', () => {
      if (this.cb.setSeaState) this.cb.setSeaState(this.seaStateSel.value);
      this._say(`Sea state set to ${this.seaStateSel.selectedOptions[0]?.textContent}.`);
    });
    this.timeRange?.addEventListener('input', () => {
      const h = parseFloat(this.timeRange.value);
      this.timeVal.textContent = hhmm(h);
      this.cb.setTime(h / 24);
    });
    this.el?.querySelectorAll('[data-hour]').forEach((b) => {
      b.addEventListener('click', () => {
        const h = parseFloat(b.dataset.hour);
        this.timeRange.value = String(h);
        this.timeVal.textContent = hhmm(h);
        this.cb.setTime(h / 24);
      });
    });
    let searchT = null;
    this.cityInput?.addEventListener('input', () => {
      clearTimeout(searchT);
      searchT = setTimeout(() => this._renderCities(), 120);
    });
    this.cityInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const first = this.cityList.querySelector('button');
        if (first) first.click();
      }
      if (e.key === 'Escape') this.hide();
      e.stopPropagation();
    });
    this.terrainSel?.addEventListener('change', () => {
      const r = this.cb.setTerrain(this.terrainSel.value);
      this._say(r || `Terrain changed to ${this.terrainSel.selectedOptions[0]?.textContent}.`);
    });
    document.getElementById('wp-close')?.addEventListener('click', () => this.hide());
    this.el?.addEventListener('click', (e) => { if (e.target === this.el) this.hide(); });
  }

  _say(t) {
    if (this.msg) this.msg.textContent = t;
  }

  _renderCities() {
    const q = this.cityInput.value;
    const list = this.cb.searchCities(q);
    this.cityList.innerHTML = '';
    for (const c of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'wp-city-btn';
      b.textContent = `${c.name}, ${c.country}`;
      b.addEventListener('click', () => {
        const r = this.cb.relocate(c.id);
        this._say(r === true ? `IRONHEARTH is now in ${c.name}, ${c.country}.` : r);
        if (r === true) {
          this.cityList.innerHTML = '';
          this.cityInput.value = '';
        }
      });
      this.cityList.appendChild(b);
    }
  }

  toggle() {
    if (this.open) this.hide();
    else this.show();
  }

  show() {
    if (!this.el) return;
    const info = this.cb.getInfo();
    this.weatherSel.value = info.weatherMode === 'dynamic' ? 'dynamic' : info.weather;
    if (!this.weatherSel.value) this.weatherSel.value = 'dynamic';
    if (this.seaStateSel) this.seaStateSel.value = info.seaState || 'auto';
    const h = (info.dayFraction % 1) * 24;
    this.timeRange.value = String(Math.round(h * 4) / 4);
    this.timeVal.textContent = hhmm(h);
    this.cityWrap.classList.toggle('hidden', !info.worldMode);
    this.terrainWrap.classList.toggle('hidden', info.worldMode);
    if (!info.worldMode) this.terrainSel.value = info.terrain;
    this._say(info.worldMode ? `Now near ${info.where || 'the road'}.` : '');
    this.el.classList.remove('hidden');
    this.open = true;
    this.cb.onOpen?.();
  }

  hide() {
    if (!this.el) return;
    this.el.classList.add('hidden');
    this.open = false;
    this.cb.onClose?.();
  }
}
