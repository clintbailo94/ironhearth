const PLAYER_BARS = [
  { key: 'hunger', label: 'Hunger', color: '#f59e42' },
  { key: 'thirst', label: 'Thirst', color: '#38bdf8' },
  { key: 'energy', label: 'Energy', color: '#a78bfa' },
  { key: 'hygiene', label: 'Hygiene', color: '#2dd4bf' },
  { key: 'bladder', label: 'Bladder', color: '#67e8f9' },
  { key: 'warmth', label: 'Warmth', color: '#fb7185' },
  { key: 'morale', label: 'Morale', color: '#facc15' },
  { key: 'health', label: 'Health', color: '#4ade80' },
];

const DOG_BARS = [
  { key: 'hunger', label: 'Hunger', color: '#f59e42' },
  { key: 'thirst', label: 'Thirst', color: '#38bdf8' },
  { key: 'happiness', label: 'Happiness', color: '#f472b6' },
];

export class GameHUD {
  constructor(callbacks) {
    this.cb = callbacks;

    this.hud = document.getElementById('hud');
    this.crosshair = document.getElementById('crosshair');
    this.fpsCounter = document.getElementById('fps-counter');
    this.audioDebugOverlay = document.getElementById('audio-debug-overlay');
    this.weatherOverlay = document.getElementById('weather-overlay');
    this.turretOverlay = document.getElementById('turret-overlay');
    this.turretAmmo = document.getElementById('turret-ammo');
    this.turretZoomBadge = document.getElementById('turret-zoom-badge');

    this.telemetry = document.getElementById('hud-telemetry');
    this.survivorTitle = document.getElementById('hud-survivor-title');
    this.dogTitle = document.getElementById('hud-dog-title');
    this.playerBarsEl = document.getElementById('hud-player-bars');
    this.dogBarsEl = document.getElementById('hud-dog-bars');
    this.roomBadge = document.getElementById('hud-room-badge');
    this.logEl = document.getElementById('hud-log');

    this.interactPrompt = document.getElementById('interact-prompt');
    this.drivePill = document.getElementById('drive-pill');
    this.driveSpeed = document.getElementById('drive-speed');
    this.driveArrows = document.getElementById('drive-arrows');

    this.invEls = {
      food: document.getElementById('inv-food'),
      water: document.getElementById('inv-water'),
      ammo: document.getElementById('inv-ammo'),
      parts: document.getElementById('inv-parts'),
      meds: document.getElementById('inv-meds'),
    };

    // Modals
    this.setupScreen = document.getElementById('setup-screen');
    this.helpOverlay = document.getElementById('help-overlay');
    this.statusModal = document.getElementById('status-modal');
    this.pauseModal = document.getElementById('pause-modal');
    this.gameoverModal = document.getElementById('gameover-modal');

    this.barFills = {};
    this.barTexts = {};
    this._buildNeedBars();
    this._bindUI();
    this._bindTouch();
  }

  _buildNeedBars() {
    const build = (container, defs, prefix) => {
      container.innerHTML = '';
      for (const def of defs) {
        const row = document.createElement('div');
        row.className = 'need-row';
        row.innerHTML = `
          <div class="need-head"><span>${def.label}</span><span id="val-${prefix}-${def.key}">100%</span></div>
          <div class="need-track"><div class="need-fill" id="fill-${prefix}-${def.key}" style="width:100%;background:${def.color}"></div></div>
        `;
        container.appendChild(row);
        this.barFills[`${prefix}_${def.key}`] = row.querySelector(`#fill-${prefix}-${def.key}`);
        this.barTexts[`${prefix}_${def.key}`] = row.querySelector(`#val-${prefix}-${def.key}`);
      }
    };
    build(this.playerBarsEl, PLAYER_BARS, 'p');
    build(this.dogBarsEl, DOG_BARS, 'd');
  }

  _bindUI() {
    const hurrSlider = document.getElementById('opt-hurricane-cat');
    const hurrLabel = document.getElementById('opt-hurricane-cat-val');
    if (hurrSlider && hurrLabel) {
      hurrSlider.addEventListener('input', (e) => {
        const v = Number(e.target.value);
        hurrLabel.textContent = v === 0 ? 'Random (Cat 1–5)' : `Category ${v}`;
      });
    }

    document.getElementById('btn-start-game').addEventListener('click', () => {
      const catVal = Number(document.getElementById('opt-hurricane-cat')?.value || 0);
      const cfg = {
        survivorName: document.getElementById('opt-survivor').value.trim() || 'Survivor',
        dogName: document.getElementById('opt-dog').value.trim() || 'Rusty',
        boatType: document.getElementById('opt-boat')?.value || 'catamaran',
        terrain: document.getElementById('opt-terrain').value,
        startCity: (document.getElementById('opt-start-city')?.value || 'Southampton').trim() || 'Southampton',
        weather: document.getElementById('opt-weather').value,
        seaState: document.getElementById('opt-sea-state')?.value || 'auto',
        extremeEvents: document.getElementById('opt-extreme-events')?.value || 'occasional',
        hurricaneCategory: catVal === 0 ? 'random' : catVal,
        zombies: 'off',
        temperature: document.getElementById('opt-temperature').value,
        dayLengthMin: Number(document.getElementById('opt-daylen').value),
        difficulty: document.getElementById('opt-difficulty').value,
      };
      this.enterFullscreen();
      this.cb.onStartNew(cfg);
    });

    document.getElementById('btn-continue-save').addEventListener('click', () => {
      this.enterFullscreen();
      this.cb.onContinue();
    });

    document.getElementById('btn-dismiss-help').addEventListener('click', () => {
      this.helpOverlay.classList.add('hidden');
      this.cb.onDismissHelp();
    });

    this.drivePill.addEventListener('click', () => this.cb.onToggleDrive());
    this.gearPill = document.getElementById('gear-pill');
    this.gearVal = document.getElementById('gear-val');
    if (this.gearPill) this.gearPill.addEventListener('click', () => this.cb.onGear && this.cb.onGear());
    const boatSel = document.getElementById('opt-boat');
    if (boatSel) {
      boatSel.addEventListener('change', () => {
        if (this.cb.onBoatPreview) this.cb.onBoatPreview(boatSel.value);
      });
    }
    const terrSel = document.getElementById('opt-terrain');
    const cityWrap = document.getElementById('start-city-wrap');
    if (terrSel && cityWrap) {
      const sync = () => cityWrap.classList.toggle('hidden', terrSel.value !== 'world');
      terrSel.addEventListener('change', () => {
        sync();
        // a real-Earth trip reads best with weather & temperature that follow the real climate
        if (terrSel.value === 'world') {
          const w = document.getElementById('opt-weather');
          const t = document.getElementById('opt-temperature');
          if (w) w.value = 'dynamic';
          if (t) t.value = 'mild';
        }
      });
      sync();
    }
    document.getElementById('btn-speed').addEventListener('click', () => this.cb.onCycleSpeed());
    document.getElementById('btn-pause').addEventListener('click', () => this.cb.onTogglePause());
    document.getElementById('btn-resume').addEventListener('click', () => this.cb.onTogglePause());
    document.getElementById('btn-save-now').addEventListener('click', () => this.cb.onSaveNow());
    document.getElementById('btn-quit-setup').addEventListener('click', () => this.cb.onQuitToSetup());
    document.getElementById('btn-close-status').addEventListener('click', () => this.cb.onToggleStatus());
    document.getElementById('btn-restart').addEventListener('click', () => this.cb.onQuitToSetup());

    // Quick actions in Tab modal
    document.getElementById('qa-eat').addEventListener('click', () => this.cb.onQuickEat());
    document.getElementById('qa-med').addEventListener('click', () => this.cb.onQuickMed());
    document.getElementById('qa-dog').addEventListener('click', () => this.cb.onCallDog());

    // Settings sliders
    document.getElementById('set-sens').addEventListener('input', (e) => {
      this.cb.onSettingChange('sensitivity', Number(e.target.value));
    });
    document.getElementById('set-fov').addEventListener('input', (e) => {
      this.cb.onSettingChange('fov', Number(e.target.value));
    });
    document.getElementById('set-graphics').addEventListener('change', (e) => {
      this.cb.onSettingChange('graphics', e.target.value);
    });
    const filterEl = document.getElementById('set-filter');
    if (filterEl) {
      filterEl.addEventListener('change', (e) => {
        this.cb.onSettingChange('filter', e.target.value);
      });
    }
    const postFxEl = document.getElementById('set-postfx');
    if (postFxEl) {
      postFxEl.addEventListener('change', (e) => {
        this.cb.onSettingChange('postFx', e.target.checked);
      });
    }
    const shadowsEl = document.getElementById('set-shadows');
    if (shadowsEl) {
      shadowsEl.addEventListener('change', (e) => {
        this.cb.onSettingChange('shadows', e.target.checked);
      });
    }
    const scaleEl = document.getElementById('set-renderscale');
    const scaleValEl = document.getElementById('set-renderscale-val');
    if (scaleEl) {
      scaleEl.addEventListener('input', (e) => {
        const v = Number(e.target.value);
        if (scaleValEl) scaleValEl.textContent = `${Math.round(v * 100)}%`;
        this.cb.onSettingChange('renderScale', v);
      });
    }
    const adaptiveEl = document.getElementById('set-adaptiveres');
    if (adaptiveEl) {
      adaptiveEl.addEventListener('change', (e) => {
        this.cb.onSettingChange('adaptiveRes', e.target.checked);
      });
    }
    document.getElementById('set-volume').addEventListener('input', (e) => {
      this.cb.onSettingChange('volume', Number(e.target.value));
    });
    const volW = document.getElementById('set-vol-weather');
    if (volW) volW.addEventListener('input', (e) => this.cb.onSettingChange('volWeather', Number(e.target.value)));
    const volV = document.getElementById('set-vol-vehicle');
    if (volV) volV.addEventListener('input', (e) => this.cb.onSettingChange('volVehicle', Number(e.target.value)));
    const volE = document.getElementById('set-vol-effects');
    if (volE) volE.addEventListener('input', (e) => this.cb.onSettingChange('volEffects', Number(e.target.value)));
    const musicOnEl = document.getElementById('set-music-on');
    if (musicOnEl) musicOnEl.addEventListener('change', (e) => this.cb.onSettingChange('musicOn', e.target.checked));
    const volM = document.getElementById('set-vol-music');
    if (volM) volM.addEventListener('input', (e) => this.cb.onSettingChange('volMusic', Number(e.target.value)));
    const volTv = document.getElementById('set-vol-tv');
    if (volTv) volTv.addEventListener('input', (e) => this.cb.onSettingChange('volTv', Number(e.target.value)));
    const volRadio = document.getElementById('set-vol-radio');
    if (volRadio) volRadio.addEventListener('input', (e) => this.cb.onSettingChange('volRadio', Number(e.target.value)));
    const mufEl = document.getElementById('set-muffle');
    const mufVal = document.getElementById('set-muffle-val');
    if (mufEl) {
      mufEl.addEventListener('input', (e) => {
        const v = Number(e.target.value);
        if (mufVal) mufVal.textContent = `${Math.round(v * 100)}%`;
        this.cb.onSettingChange('muffle', v);
      });
    }
    document.getElementById('set-speed').addEventListener('change', (e) => {
      this.cb.onSettingChange('speed', Number(e.target.value));
    });
  }

  _bindTouch() {
    const touchRoot = document.getElementById('touch-controls');
    // Phone / tablet = coarse primary pointer (a touchscreen laptop keeps the desktop UI)
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const isTouch = coarse || /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent || '');
    this.isTouch = isTouch;
    if (isTouch) {
      touchRoot.classList.remove('hidden');
      document.body.classList.add('touch-ui');
    }

    // Buttons that act like keyboard keys (VIEW, MAP, tray items)
    const sendKey = (code) => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code, bubbles: true, cancelable: true }));
    };
    const tray = document.getElementById('touch-tray');
    document.querySelectorAll('[data-key]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        sendKey(btn.dataset.key);
        if (tray && tray.contains(btn)) { tray.classList.add('hidden'); document.body.classList.remove('tray-open'); }
      });
    });
    document.getElementById('touch-more')?.addEventListener('click', () => {
      tray?.classList.toggle('hidden');
      document.body.classList.toggle('tray-open', !!tray && !tray.classList.contains('hidden'));
    });
    document.getElementById('touch-fullscreen')?.addEventListener('click', () => {
      tray?.classList.add('hidden');
      document.body.classList.remove('tray-open');
      if (document.fullscreenElement) document.exitFullscreen?.();
      else this.enterFullscreen();
    });
    this.statsBtn = document.getElementById('btn-stats');
    this.statsBtn?.addEventListener('click', () => document.body.classList.toggle('show-needs'));

    // Virtual joystick
    const base = document.getElementById('touch-joystick-base');
    const knob = document.getElementById('touch-joystick-knob');
    let joyId = null;
    const maxR = 38;

    const updateJoy = (clientX, clientY) => {
      const rect = base.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > maxR) {
        dx = (dx / d) * maxR;
        dy = (dy / d) * maxR;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.cb.onTouchMove(dx / maxR, dy / maxR);
    };

    base.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      joyId = t.identifier;
      updateJoy(t.clientX, t.clientY);
    }, { passive: false });

    base.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier === joyId) updateJoy(t.clientX, t.clientY);
      }
    }, { passive: false });

    const endJoy = () => {
      joyId = null;
      knob.style.transform = 'translate(0px, 0px)';
      this.cb.onTouchMove(0, 0);
    };
    base.addEventListener('touchend', endJoy);
    base.addEventListener('touchcancel', endJoy);

    // Right half look pad
    const lookPad = document.getElementById('touch-look-pad');
    let lookId = null;
    let lastX = 0, lastY = 0;

    lookPad.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0];
      lookId = t.identifier;
      lastX = t.clientX;
      lastY = t.clientY;
    }, { passive: true });

    lookPad.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === lookId) {
          this.cb.onTouchLook(t.clientX - lastX, t.clientY - lastY);
          lastX = t.clientX;
          lastY = t.clientY;
        }
      }
    }, { passive: true });

    lookPad.addEventListener('touchend', () => { lookId = null; });

    document.getElementById('touch-interact').addEventListener('click', () => this.cb.onInteract());
    document.getElementById('touch-jump').addEventListener('click', () => this.cb.onJump());
    document.getElementById('touch-fire').addEventListener('click', () => this.cb.onFire());
  }

  // Phones: go full screen and try to lock landscape (Android; iOS ignores it)
  enterFullscreen() {
    if (!this.isTouch) return;
    const el = document.documentElement;
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!req || document.fullscreenElement) return;
    try {
      const pr = req.call(el, { navigationUI: 'hide' });
      if (pr && pr.then) {
        pr.then(() => {
          if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
        }).catch(() => {});
      }
    } catch (_) { /* not supported */ }
  }

  showSetup(canContinue) {
    this.setupScreen.classList.remove('hidden');
    this.hud.classList.add('hidden');
    this.crosshair.classList.add('hidden');
    this.pauseModal.classList.add('hidden');
    this.statusModal.classList.add('hidden');
    this.gameoverModal.classList.add('hidden');
    document.getElementById('btn-continue-save').classList.toggle('hidden', !canContinue);
  }

  showGameplay(showHelp) {
    this.setupScreen.classList.add('hidden');
    const menuEl = document.getElementById('menu-screen');
    if (menuEl) menuEl.classList.add('hidden');
    const loginEl = document.getElementById('login-screen');
    if (loginEl) loginEl.classList.add('hidden');
    this.hud.classList.remove('hidden');
    this.crosshair.classList.remove('hidden');
    if (showHelp) this.helpOverlay.classList.remove('hidden');
  }

  setPauseVisible(v) {
    this.pauseModal.classList.toggle('hidden', !v);
  }

  setStatusVisible(v, state, interior) {
    this.statusModal.classList.toggle('hidden', !v);
    if (v && state) {
      const needsHtml = [
        ...PLAYER_BARS.map((b) => `<div class="detail-row"><span>${b.label}</span><strong>${Math.round(state.needs[b.key])}%</strong></div>`),
        `<div class="detail-row"><span>${state.config.dogName} Hunger / Thirst / Happy</span><strong>${Math.round(state.dogNeeds.hunger)}% / ${Math.round(state.dogNeeds.thirst)}% / ${Math.round(state.dogNeeds.happiness)}%</strong></div>`,
      ].join('');
      document.getElementById('status-needs-detail').innerHTML = needsHtml;

      const winEl = document.getElementById('status-windows-detail');
      if (winEl) winEl.innerHTML = '';

      const inv = state.inventory;
      document.getElementById('status-inv-detail').innerHTML = `
        <div class="detail-row"><span>Food Tins / Fresh Crops</span><strong>${inv.food} / ${inv.crops || 0}</strong></div>
        <div class="detail-row"><span>Dog Food</span><strong>${inv.dogFood}</strong></div>
        <div class="detail-row"><span>Condensed Water</span><strong>${Math.round(inv.water)} L (+${state.waterRatePerHr.toFixed(1)} L/h)</strong></div>
        <div class="detail-row"><span>Ammo / Smoke Grenades</span><strong>${inv.ammo} / ${inv.smokeGrenades || 0}</strong></div>
        <div class="detail-row"><span>Spare Parts / Scrap Metal</span><strong>${inv.parts} / ${inv.scrap || 0}</strong></div>
        <div class="detail-row"><span>Medkits</span><strong>${inv.meds}</strong></div>
        <div class="detail-row"><span>Crop Seeds / Cloth</span><strong>${inv.seeds} / ${inv.cloth || 0}</strong></div>
        <div class="detail-row"><span>Water Filters</span><strong>${inv.filters}</strong></div>
        <div class="detail-row"><span>Equipped Suit</span><strong>${(state.equippedSuit || 'none').toUpperCase()}</strong></div>
      `;
    }
  }

  showGameOver(state, miles) {
    this.gameoverModal.classList.remove('hidden');
    document.getElementById('gameover-reason').textContent = state.deathReason;
    document.getElementById('gameover-stats').innerHTML = `
      <div><strong>Days Survived:</strong> ${state.day}</div>
      <div><strong>Distance Travelled:</strong> ${miles.toFixed(1)} mi</div>
      <div><strong>Zombies Defeated:</strong> ${state.stats.zombiesKilled}</div>
      <div><strong>POIs Looted:</strong> ${state.stats.poisLooted}</div>
      <div><strong>Crops Harvested:</strong> ${state.stats.cropsHarvested}</div>
    `;
  }

  setGear(g) {
    if (this.gearVal) this.gearVal.textContent = `${g + 1} · ${[4, 10, 18][g]} mph`;
    if (this.gearPill) this.gearPill.dataset.gear = String(g + 1);
  }

  // Fill the searchable, country-grouped A-Z coastal start-port dropdown once Earth data is in
  setCityList(cities) {
    this._coastalPorts = Array.isArray(cities) ? cities : [];
    const hidden = document.getElementById('opt-start-city');
    const trigger = document.getElementById('btn-start-port-trigger');
    const labelEl = document.getElementById('start-port-label');
    const panel = document.getElementById('start-port-panel');
    const searchEl = document.getElementById('start-port-search');
    const listEl = document.getElementById('start-port-list');
    if (!hidden || !trigger || !panel || !searchEl || !listEl) return;

    // Group ports by country A-Z, ports sorted A-Z inside each country
    const byCountry = new Map();
    for (const c of this._coastalPorts) {
      const country = c.country || 'Other';
      if (!byCountry.has(country)) byCountry.set(country, []);
      byCountry.get(country).push(c);
    }
    const sortedCountries = [...byCountry.keys()].sort((a, b) => a.localeCompare(b));
    this._groupedPorts = sortedCountries.map((country) => ({
      country,
      ports: byCountry.get(country).sort((a, b) => a.name.localeCompare(b.name)),
    }));

    const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

    const renderList = (query = '') => {
      const q = String(query || '').trim().toLowerCase();
      const curVal = hidden.value;
      const html = [];
      let totalShown = 0;
      for (const grp of this._groupedPorts) {
        const countryMatch = q && grp.country.toLowerCase().includes(q);
        const matches = q
          ? grp.ports.filter((p) => countryMatch || p.name.toLowerCase().includes(q))
          : grp.ports;
        if (!matches.length) continue;
        html.push(`<div class="port-group-hdr">${esc(grp.country)}</div>`);
        for (const p of matches) {
          const sel = p.name === curVal ? ' selected' : '';
          html.push(`<button type="button" class="port-option${sel}" role="option" data-port="${esc(p.name)}" data-country="${esc(grp.country)}">${esc(p.name)}</button>`);
          totalShown++;
        }
      }
      if (!totalShown) {
        html.push('<div class="port-empty">No matching coastal port with a sea route.</div>');
      }
      listEl.innerHTML = html.join('');
    };

    const selectPort = (name, country) => {
      hidden.value = name;
      if (labelEl) labelEl.textContent = country ? `${name} — ${country}` : name;
      panel.classList.add('hidden');
      trigger.setAttribute('aria-expanded', 'false');
    };

    // Default selection: Southampton if present, else first port
    const def = this._coastalPorts.find((c) => c.name === hidden.value) || this._coastalPorts.find((c) => c.name === 'Southampton') || this._coastalPorts[0];
    if (def) selectPort(def.name, def.country);
    renderList('');

    if (!this._portPickerBound) {
      this._portPickerBound = true;
      trigger.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const willOpen = panel.classList.contains('hidden');
        panel.classList.toggle('hidden', !willOpen);
        trigger.setAttribute('aria-expanded', String(willOpen));
        if (willOpen) {
          searchEl.value = '';
          renderList('');
          searchEl.focus();
        }
      });
      searchEl.addEventListener('input', () => renderList(searchEl.value));
      searchEl.addEventListener('click', (e) => e.stopPropagation());
      listEl.addEventListener('click', (e) => {
        const btn = e.target.closest('button.port-option');
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();
        selectPort(btn.dataset.port, btn.dataset.country);
      });
      document.addEventListener('click', (e) => {
        if (!panel.classList.contains('hidden') && !panel.contains(e.target) && !trigger.contains(e.target)) {
          panel.classList.add('hidden');
          trigger.setAttribute('aria-expanded', 'false');
        }
      });
    }
  }

  setLoadingNote(text) {
    const el = document.getElementById('setup-hint');
    if (!el) return;
    if (!this._hintDefault) this._hintDefault = el.textContent;
    el.textContent = text || this._hintDefault;
  }

  setSpeedBadge(speedMult) {
    document.getElementById('btn-speed').textContent = `${speedMult}×`;
    document.getElementById('set-speed').value = String(speedMult);
  }

  syncAudioVolumes(tvVol, radioVol) {
    const tvEl = document.getElementById('set-vol-tv');
    const rdEl = document.getElementById('set-vol-radio');
    if (tvEl && tvVol != null) tvEl.value = String(tvVol);
    if (rdEl && radioVol != null) rdEl.value = String(radioVol);
  }

  syncGraphicsControls(quality, postFx, shadows, renderScale, adaptiveRes = true, filterName = null, musicOn = null, musicVol = null) {
    const gEl = document.getElementById('set-graphics');
    const fEl = document.getElementById('set-filter');
    const pEl = document.getElementById('set-postfx');
    const sEl = document.getElementById('set-shadows');
    const rEl = document.getElementById('set-renderscale');
    const rvEl = document.getElementById('set-renderscale-val');
    const aEl = document.getElementById('set-adaptiveres');
    const mOnEl = document.getElementById('set-music-on');
    const mVolEl = document.getElementById('set-vol-music');
    if (gEl) gEl.value = quality;
    if (fEl && filterName) fEl.value = filterName;
    if (pEl) pEl.checked = !!postFx;
    if (sEl) sEl.checked = !!shadows;
    if (rEl) rEl.value = String(renderScale);
    if (rvEl) rvEl.textContent = `${Math.round(renderScale * 100)}%`;
    if (aEl) aEl.checked = !!adaptiveRes;
    if (mOnEl && musicOn !== null) mOnEl.checked = !!musicOn;
    if (mVolEl && musicVol !== null) mVolEl.value = String(musicVol);
  }

  setFpsCounter(visible, fps = 60, quality = 'medium') {
    if (!this.fpsCounter) return;
    this.fpsCounter.classList.toggle('hidden', !visible);
    if (visible) {
      const rounded = Math.round(fps);
      this.fpsCounter.textContent = `${rounded} FPS · ${quality.toUpperCase()}`;
      this.fpsCounter.style.color = rounded >= 50 ? '#4ade80' : rounded >= 30 ? '#facc15' : '#f87171';
    }
  }

  setAudioDebug(visible, dbg) {
    if (!this.audioDebugOverlay) return;
    this.audioDebugOverlay.classList.toggle('hidden', !visible);
    if (!visible || !dbg) return;
    const bar = (val) => `<div class="adb-bar-track"><div class="adb-bar-fill" style="width:${Math.min(100, Math.round(val * 100))}%"></div></div>`;
    this.audioDebugOverlay.innerHTML = `
      <div class="adb-title">AUDIO MIXER [M] · ZONE: ${String(dbg.zone).toUpperCase()}</div>
      <div class="adb-row"><span>outsideBus</span>${bar(dbg.outsideGain)}<span>${dbg.outsideGain.toFixed(2)} (${dbg.outsideCutoffHz}Hz)</span></div>
      <div class="adb-row"><span>interiorBus</span>${bar(dbg.interiorGain)}<span>${dbg.interiorGain.toFixed(2)}</span></div>
      <div class="adb-row"><span>vehicleBus</span>${bar(dbg.vehicleGain)}<span>${dbg.vehicleGain.toFixed(2)}</span></div>
      <div class="adb-row"><span>sfxBus</span>${bar(dbg.sfxGain)}<span>${dbg.sfxGain.toFixed(2)}</span></div>
      <div class="adb-row"><span>roofRain / winRain</span><span>${dbg.roofRainGain.toFixed(2)} / ${dbg.windowRainGain.toFixed(2)}</span></div>
      <div class="adb-row"><span>engOut / engIn</span><span>${dbg.engineOutsideGain.toFixed(2)} / ${dbg.engineInsideGain.toFixed(2)}</span></div>
      <div class="adb-row"><span>reactor / winDist</span><span>${dbg.reactorGain.toFixed(2)} / ${dbg.nearWindowDist}m</span></div>
      <div class="adb-row"><span>shutters / openBleed</span><span>${dbg.shuttersClosed ? 'DOWN' : 'OPEN'} / ${dbg.brokenOrHatchOpen ? 'YES' : 'NO'}</span></div>
      <div class="adb-beds">Beds: ${(dbg.activeBeds || []).slice(0, 6).join(', ') || 'none'}</div>
    `;
  }

  update(state, tank, player, weather, tempC, interactPromptText) {
    // Clock HH:MM
    const totalMin = Math.floor(state.dayFraction * 24 * 60);
    const hh = String(Math.floor(totalMin / 60) % 24).padStart(2, '0');
    const mm = String(totalMin % 60).padStart(2, '0');
    const miles = tank.getMiles().toFixed(1);
    const wLabel = weather.getDisplayLabel ? weather.getDisplayLabel() : weather.getProfile().label;
    const windStr = weather.windMph > 38 ? ` · ${Math.round(weather.windMph)} mph · ${Math.round(weather.barometerHpa || 1012)} hPa` : '';

    this.telemetry.textContent = `Day ${state.day} · ${hh}:${mm} · ${miles} mi · ${wLabel}${windStr} · ${tempC}°C · Reactor ∞`;
    this.survivorTitle.textContent = state.config.survivorName.toUpperCase();
    this.dogTitle.textContent = `DOG · ${state.config.dogName.toUpperCase()}`;
    this.roomBadge.textContent = player.getRoomName();

    for (const b of PLAYER_BARS) {
      const val = Math.round(state.needs[b.key]);
      this.barFills[`p_${b.key}`].style.width = `${val}%`;
      this.barTexts[`p_${b.key}`].textContent = `${val}%`;
    }
    for (const b of DOG_BARS) {
      const val = Math.round(state.dogNeeds[b.key]);
      this.barFills[`d_${b.key}`].style.width = `${val}%`;
      this.barTexts[`d_${b.key}`].textContent = `${val}%`;
    }

    // Inventory strip
    this.invEls.food.textContent = state.inventory.food;
    this.invEls.water.textContent = `${Math.round(state.inventory.water)} L`;
    this.invEls.ammo.textContent = state.inventory.ammo;
    this.invEls.parts.textContent = state.inventory.parts;
    this.invEls.meds.textContent = state.inventory.meds;

    // START/STOP pill
    const stopped = tank.isStopped();
    this.drivePill.classList.toggle('moving', !stopped);
    this.drivePill.classList.toggle('stopped', stopped);
    this.driveSpeed.textContent = stopped ? 'STOPPED' : `${tank.getSpeedMph().toFixed(1)} mph`;
    this.driveArrows.textContent = stopped ? '■ ■ ■' : '▶ ▶ ▶';

    // Interact prompt
    if (interactPromptText) {
      this.interactPrompt.textContent = this.isTouch ? interactPromptText.replace(/^E: /, 'USE: ') : interactPromptText;
      this.interactPrompt.classList.remove('hidden');
    } else {
      this.interactPrompt.classList.add('hidden');
    }

    // Phone: red dot on the stats button when a need is low
    if (this.statsBtn && this.isTouch) {
      const low = PLAYER_BARS.some((b) => (state.needs[b.key] ?? 100) < 25);
      this.statsBtn.classList.toggle('alert', low);
    }

    // Event log (last 3 lines)
    const lines = (state.eventsLog || []).slice(-3);
    this.logEl.innerHTML = lines
      .map((l) => `<div class="log-line ${l.level}">${l.time} · ${l.text}</div>`)
      .join('');

    // Windscreen frost / wetness / heatwave shimmer / radioactive haze overlay
    const wp = weather.getProfile();
    if (weather.current === 'heatwave') {
      this.weatherOverlay.style.boxShadow = 'inset 0 0 110px rgba(255, 188, 72, 0.30)';
    } else if (weather.current === 'radioactive') {
      this.weatherOverlay.style.boxShadow = 'inset 0 0 115px rgba(178, 232, 48, 0.32)';
    } else if (weather.current === 'ashfall') {
      this.weatherOverlay.style.boxShadow = 'inset 0 0 100px rgba(180, 72, 24, 0.25)';
    } else if (player.mode === 'inside') {
      if (wp.frostRate > 0.3 && tempC < -5) {
        const a = Math.min(0.42, wp.frostRate * 0.42);
        this.weatherOverlay.style.boxShadow = `inset 0 0 90px rgba(195, 228, 255, ${a})`;
      } else if (wp.wetness > 0.4) {
        const tint = weather.current === 'acid_rain' ? '120, 255, 110' : '150, 200, 240';
        this.weatherOverlay.style.boxShadow = `inset 0 0 85px rgba(${tint}, 0.25)`;
      } else {
        this.weatherOverlay.style.boxShadow = 'none';
      }
    } else {
      this.weatherOverlay.style.boxShadow = 'none';
    }

    // Turret reticle & mobile fire button
    const inTurret = player.mode === 'turret';
    this.turretOverlay.classList.toggle('hidden', !inTurret);
    this.crosshair.classList.toggle('hidden', inTurret || !this.pauseModal.classList.contains('hidden'));
    if (inTurret) {
      this.turretAmmo.textContent =
        player.reloadTimer > 0
          ? 'RELOADING...'
          : `BELT ${player.turretMag} / ${player.turretMaxMag}  ·  RESERVE ${state.inventory.ammo}`;
      this.turretZoomBadge.textContent = player.turretZoomed ? 'ZOOM 2.5× [RMB]' : 'ZOOM 1× [RMB]';
    }
    const fireBtn = document.getElementById('touch-fire');
    if (fireBtn) {
      fireBtn.classList.toggle('hidden', !(inTurret || player.mode === 'outside'));
    }
  }
}
