// Real-audio SoundEngine with lazy fetch+decodeAudioData, 2s crossfade looping beds,
// location-aware multi-bus mixing, HRTF positional one-shots, interior metal convolution reverb,
// and WebAudio procedural fallback.

const AUDIO_BASE = './assets/audio/';

class CrossfadeBed {
  constructor(engine, name, targetNode) {
    this.engine = engine;
    this.name = name;
    this.targetNode = targetNode;
    this.gainNode = engine.ctx.createGain();
    this.gainNode.gain.value = 0;
    this.gainNode.connect(targetNode);

    this.targetGain = 0;
    this.buffer = null;
    this.loading = false;
    this.failed = false;
    this.playing = false;
    this.activeSources = [];
    this.nextSwapTime = 0;
    this.crossfadeSec = 2.0;
    this.playbackRate = 1.0;
  }

  setTarget(vol, rate = 1.0, timeConstant = 0.1) {
    this.targetGain = Math.max(0, Math.min(2.0, vol));
    this.playbackRate = Math.max(0.5, Math.min(2.0, rate));
    const ctx = this.engine.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.gainNode.gain.setTargetAtTime(this.targetGain, t, timeConstant);

    if (this.targetGain > 0.005) {
      if (!this.buffer && !this.loading && !this.failed) {
        this.loading = true;
        this.engine.loadBuffer(this.name).then((buf) => {
          this.loading = false;
          if (buf) {
            this.buffer = buf;
            if (this.targetGain > 0.005 && !this.playing) {
              this._startLoop(true);
            }
          } else {
            this.failed = true;
          }
        });
      } else if (this.buffer && !this.playing) {
        this._startLoop(true);
      }
    }
  }

  _startLoop(randomOffset = true) {
    const ctx = this.engine.ctx;
    if (!ctx || !this.buffer) return;
    const dur = this.buffer.duration;
    if (dur <= 0.2) return;
    const xf = Math.min(this.crossfadeSec, dur * 0.35);
    const offset = randomOffset ? Math.random() * Math.max(0.1, dur - xf - 0.2) : 0;
    this.playing = true;
    this._spawnSource(ctx.currentTime, offset, xf, false);
  }

  _spawnSource(startTime, offset, xf, fadeIn) {
    const ctx = this.engine.ctx;
    if (!ctx || !this.buffer) return;
    const dur = this.buffer.duration;
    const remain = Math.max(0.3, dur - offset);

    const src = ctx.createBufferSource();
    src.buffer = this.buffer;
    src.playbackRate.value = this.playbackRate;

    const env = ctx.createGain();
    if (fadeIn) {
      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(1.0, startTime + xf);
    } else {
      env.gain.setValueAtTime(1.0, startTime);
    }

    const fadeOutStart = startTime + Math.max(0.1, remain - xf);
    env.gain.setValueAtTime(1.0, fadeOutStart);
    env.gain.linearRampToValueAtTime(0.0001, startTime + remain);

    src.connect(env);
    env.connect(this.gainNode);
    src.start(startTime, offset, remain + 0.05);
    src.stop(startTime + remain + 0.06);

    const entry = { src, env };
    this.activeSources.push(entry);
    src.onended = () => {
      const idx = this.activeSources.indexOf(entry);
      if (idx >= 0) this.activeSources.splice(idx, 1);
      try {
        src.disconnect();
        env.disconnect();
      } catch {
        // ignore
      }
    };

    this.nextSwapTime = fadeOutStart;
  }

  tick() {
    const ctx = this.engine.ctx;
    if (!ctx || !this.playing || !this.buffer) return;
    const now = ctx.currentTime;
    // Update playback rate smoothly on active sources
    for (const a of this.activeSources) {
      if (a.src.playbackRate) {
        a.src.playbackRate.setTargetAtTime(this.playbackRate, now, 0.15);
      }
    }
    if (this.targetGain <= 0.003 && this.gainNode.gain.value < 0.005) {
      this.stop();
      return;
    }
    if (now >= this.nextSwapTime - 0.15) {
      const dur = this.buffer.duration;
      const xf = Math.min(this.crossfadeSec, dur * 0.35);
      const startAt = Math.max(now + 0.02, this.nextSwapTime);
      this._spawnSource(startAt, 0, xf, true);
    }
  }

  stop() {
    this.playing = false;
    for (const a of this.activeSources) {
      try {
        a.src.stop();
        a.src.disconnect();
        a.env.disconnect();
      } catch {
        // ignore
      }
    }
    this.activeSources = [];
  }
}

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.initialized = false;

    // User volume controls
    this.volumes = {
      master: 0.65,
      weather: 0.85,
      vehicle: 0.78,
      effects: 0.85,
    };
    this.muffleIntensity = 1.0; // 0.0 (none) .. 1.5 (heavy)

    // Buses
    this.master = null;
    this.weatherGain = null;
    this.vehicleGain = null;
    this.sfxGain = null;
    this.outsideBus = null;
    this.outsideFilter = null;
    this.interiorBus = null;
    this.interiorDry = null;
    this.interiorWet = null;
    this.interiorReverb = null;
    this.vehicleBus = null;
    this.sfxBus = null;

    // Dedicated panner for outside tank engine
    this.engineOutsidePanner = null;

    // Cached decoded buffers & crossfade beds
    this.buffers = new Map();
    this.bufferPromises = new Map();
    this.beds = new Map();

    // Fallback WebAudio synth nodes
    this.noiseBuffer = null;
    this.fbEngineOsc = null;
    this.fbEngineGain = null;
    this.fbWindGain = null;
    this.fbWindFilter = null;

    // Debug / telemetry state for M-key overlay & Playwright verification
    this.debugState = {
      zone: 'driving_room',
      outsideGain: 0.25,
      outsideCutoffHz: 750,
      interiorGain: 1.0,
      vehicleGain: 0.78,
      sfxGain: 0.85,
      roofRainGain: 0.5,
      windowRainGain: 1.0,
      engineOutsideGain: 0,
      engineInsideGain: 0.45,
      reactorGain: 0.05,
      nearWindowDist: 1.2,
      brokenOrHatchOpen: false,
      shuttersClosed: false,
      activeBeds: [],
      muffleIntensity: 1.0,
    };
  }

  init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();

      // Master & category buses
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volumes.master;
      this.master.connect(this.ctx.destination);

      this.weatherGain = this.ctx.createGain();
      this.weatherGain.gain.value = this.volumes.weather;
      this.weatherGain.connect(this.master);

      this.vehicleGain = this.ctx.createGain();
      this.vehicleGain.gain.value = this.volumes.vehicle;
      this.vehicleGain.connect(this.master);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.volumes.effects;
      this.sfxGain.connect(this.master);

      // Outside bus -> lowpass filter -> weatherGain
      this.outsideBus = this.ctx.createGain();
      this.outsideBus.gain.value = 0.25;
      this.outsideFilter = this.ctx.createBiquadFilter();
      this.outsideFilter.type = 'lowpass';
      this.outsideFilter.frequency.value = 780;
      this.outsideFilter.Q.value = 0.7;
      this.outsideBus.connect(this.outsideFilter);
      this.outsideFilter.connect(this.weatherGain);

      // Interior bus -> dry + short metallic room ConvolverNode -> weatherGain
      this.interiorBus = this.ctx.createGain();
      this.interiorBus.gain.value = 1.0;

      this.interiorDry = this.ctx.createGain();
      this.interiorDry.gain.value = 0.76;
      this.interiorBus.connect(this.interiorDry);
      this.interiorDry.connect(this.weatherGain);

      this.interiorReverb = this.ctx.createConvolver();
      this.interiorReverb.buffer = this._createMetalRoomImpulse(0.42, 3.8);
      this.interiorWet = this.ctx.createGain();
      this.interiorWet.gain.value = 0.26;
      this.interiorBus.connect(this.interiorReverb);
      this.interiorReverb.connect(this.interiorWet);
      this.interiorWet.connect(this.weatherGain);

      // Vehicle bus & SFX bus
      this.vehicleBus = this.ctx.createGain();
      this.vehicleBus.gain.value = 1.0;
      this.vehicleBus.connect(this.vehicleGain);

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 1.0;
      this.sfxBus.connect(this.sfxGain);

      // HRTF Panner for outside tank engine
      this.engineOutsidePanner = this._createPanner(4, 55, 1.2);
      this.engineOutsidePanner.connect(this.vehicleBus);

      // Shared white noise buffer for procedural fallbacks
      const sr = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, sr * 2, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;

      // Quiet fallback synth (automatically muted once real MP3 beds are loaded)
      this.fbEngineGain = this.ctx.createGain();
      this.fbEngineGain.gain.value = 0.0;
      const fbFilt = this.ctx.createBiquadFilter();
      fbFilt.type = 'lowpass';
      fbFilt.frequency.value = 140;
      this.fbEngineOsc = this.ctx.createOscillator();
      this.fbEngineOsc.type = 'sawtooth';
      this.fbEngineOsc.frequency.value = 34;
      this.fbEngineOsc.connect(fbFilt);
      fbFilt.connect(this.fbEngineGain);
      this.fbEngineGain.connect(this.vehicleBus);
      this.fbEngineOsc.start();

      const fbWindSrc = this.ctx.createBufferSource();
      fbWindSrc.buffer = this.noiseBuffer;
      fbWindSrc.loop = true;
      this.fbWindFilter = this.ctx.createBiquadFilter();
      this.fbWindFilter.type = 'bandpass';
      this.fbWindFilter.frequency.value = 360;
      this.fbWindGain = this.ctx.createGain();
      this.fbWindGain.gain.value = 0.0;
      fbWindSrc.connect(this.fbWindFilter);
      this.fbWindFilter.connect(this.fbWindGain);
      this.fbWindGain.connect(this.outsideBus);
      fbWindSrc.start();

      // Register crossfade beds routed to their proper buses
      const outsideBeds = [
        'wind_breeze',
        'wind_gale',
        'wind_hurricane',
        'wind_blizzard',
        'rain_light',
        'rain_heavy',
        'hail_outside',
        'sandstorm',
        'tornado',
        'firestorm',
        'lava_vents',
        'swamp',
        'jungle',
        'city_ruins',
        'ocean_waves',
      ];
      for (const n of outsideBeds) {
        this.beds.set(n, new CrossfadeBed(this, n, this.outsideBus));
      }

      const interiorBeds = [
        'rain_on_roof_inside',
        'hail_on_roof_inside',
        'rain_on_window_inside',
        'wind_on_hull_inside',
      ];
      for (const n of interiorBeds) {
        this.beds.set(n, new CrossfadeBed(this, n, this.interiorBus));
      }

      // Vehicle & special beds
      this.beds.set('tracks_engine_outside', new CrossfadeBed(this, 'tracks_engine_outside', this.engineOutsidePanner));
      this.beds.set('engine_cabin_inside', new CrossfadeBed(this, 'engine_cabin_inside', this.vehicleBus));
      this.beds.set('reactor_hum', new CrossfadeBed(this, 'reactor_hum', this.vehicleBus));
      this.beds.set('geiger', new CrossfadeBed(this, 'geiger', this.sfxBus));

      this.initialized = true;
    } catch {
      // Ignore WebAudio restrictions until user gesture
    }
  }

  _createMetalRoomImpulse(duration = 0.42, decay = 3.8) {
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * duration);
    const impulse = this.ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, decay);
        // Subtle metallic early reflections
        const ring = 0.72 + 0.28 * Math.sin(i * 0.085 + ch * 1.4);
        data[i] = (Math.random() * 2 - 1) * env * ring;
      }
    }
    return impulse;
  }

  _createPanner(refDist = 3, maxDist = 80, rolloff = 1.0) {
    const p = this.ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = refDist;
    p.maxDistance = maxDist;
    p.rolloffFactor = rolloff;
    return p;
  }

  loadBuffer(name) {
    if (!this.ctx) return Promise.resolve(null);
    if (this.buffers.has(name)) return Promise.resolve(this.buffers.get(name));
    if (this.bufferPromises.has(name)) return this.bufferPromises.get(name);

    const url = `${AUDIO_BASE}${name}.mp3`;
    const p = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((ab) => this.ctx.decodeAudioData(ab))
      .then((decoded) => {
        this.buffers.set(name, decoded);
        return decoded;
      })
      .catch(() => null);

    this.bufferPromises.set(name, p);
    return p;
  }

  // Volume & Muffle setters
  setVolume(v) {
    this.setCategoryVolume('master', v);
  }

  setCategoryVolume(cat, v) {
    const clamped = Math.max(0, Math.min(1, Number(v) || 0));
    this.volumes[cat] = clamped;
    if (!this.initialized || !this.ctx) return;
    const t = this.ctx.currentTime;
    if (cat === 'master' && this.master) this.master.gain.setTargetAtTime(clamped, t, 0.05);
    else if (cat === 'weather' && this.weatherGain) this.weatherGain.gain.setTargetAtTime(clamped, t, 0.05);
    else if (cat === 'vehicle' && this.vehicleGain) this.vehicleGain.gain.setTargetAtTime(clamped, t, 0.05);
    else if (cat === 'effects' && this.sfxGain) this.sfxGain.gain.setTargetAtTime(clamped, t, 0.05);
  }

  setMuffleIntensity(v) {
    this.muffleIntensity = Math.max(0, Math.min(1.5, Number(v)));
    this.debugState.muffleIntensity = this.muffleIntensity;
  }

  // Pure calculation of location-aware mix parameters (also used for QA telemetry)
  computeLocationMix(loc) {
    const {
      zone = 'driving_room',
      nearWindowDist = 5.0,
      brokenWindowInRoom = false,
      rearHatchOpen = false,
      shuttersClosed = false,
    } = loc;

    let outsideGain = 0.25; // ~ -12 dB
    let outsideCutoffHz = 750;
    let interiorGain = 1.0;
    let roofRainMult = 0.8;
    let windowRainMult = 0.45;
    let windHullMult = 0.85;
    let engineOutsideMult = 0.0;
    let engineInsideMult = 0.85;

    switch (zone) {
      case 'outside':
        outsideGain = 1.0;
        outsideCutoffHz = 20000;
        interiorGain = 0.0;
        roofRainMult = 0.0;
        windowRainMult = 0.0;
        windHullMult = 0.0;
        engineOutsideMult = 1.0;
        engineInsideMult = 0.0;
        break;
      case 'turret':
        // Hatch open: nearly outdoor (-3 dB, ~3 kHz)
        outsideGain = 0.71;
        outsideCutoffHz = 3000;
        interiorGain = 0.28;
        roofRainMult = 0.35;
        windowRainMult = 0.1;
        windHullMult = 0.4;
        engineOutsideMult = 0.45;
        engineInsideMult = 0.45;
        break;
      case 'greenhouse_pod':
        // Glass pod: wider, brighter rain (~2.5 kHz) + rain_on_window_inside + loud roof rain
        outsideGain = 0.52;
        outsideCutoffHz = 2500;
        interiorGain = 1.08;
        roofRainMult = 1.15;
        windowRainMult = 0.92;
        windHullMult = 1.05;
        engineInsideMult = 0.62;
        break;
      case 'driving_room':
        // Big windscreen -> rain_on_window_inside at full, lower floor engine rumble
        outsideGain = 0.28;
        outsideCutoffHz = 820;
        interiorGain = 1.0;
        roofRainMult = 0.52;
        windowRainMult = 1.0;
        windHullMult = 0.88;
        engineInsideMult = 1.15;
        break;
      case 'bump_space':
        // Owner: weatherproof store, sealed like the rest of the cabin
        outsideGain = 0.24;
        outsideCutoffHz = 760;
        interiorGain = 1.0;
        roofRainMult = 0.45;
        windowRainMult = 0.0;
        windHullMult = 0.85;
        engineInsideMult = 1.38;
        break;
      case 'bedroom':
        // Quietest room
        outsideGain = 0.16;
        outsideCutoffHz = 600;
        interiorGain = 0.58;
        roofRainMult = 0.38;
        windowRainMult = 0.28;
        windHullMult = 0.52;
        engineInsideMult = 0.78;
        break;
      case 'wet_room':
        // Compact tiled wet room: enclosed, muffled exterior, subtle rumble
        outsideGain = 0.14;
        outsideCutoffHz = 560;
        interiorGain = 0.68;
        roofRainMult = 0.34;
        windowRainMult = 0.12;
        windHullMult = 0.48;
        engineInsideMult = 1.05;
        break;
      case 'lower_floor':
        // Quieter roof rain (-6 dB), louder engine/track rumble
        outsideGain = 0.22;
        outsideCutoffHz = 700;
        interiorGain = 0.82;
        roofRainMult = 0.50;
        windowRainMult = 0.22;
        windHullMult = 0.72;
        engineInsideMult = 1.25;
        break;
      case 'gun_control':
      case 'upper_floor':
      default:
        // Under the roof: louder roof rain & hail, more wind
        outsideGain = 0.27;
        outsideCutoffHz = 860;
        interiorGain = 1.05;
        roofRainMult = 1.08;
        windowRainMult = zone === 'gun_control' ? 0.65 : 0.32;
        windHullMult = 1.05;
        engineInsideMult = 0.68;
        break;
    }

    // Apply interior modifiers (not when outside)
    if (zone !== 'outside') {
      // Window proximity bleed (< 2.2m)
      if (nearWindowDist < 2.2) {
        const prox = 1.0 - nearWindowDist / 2.2;
        outsideGain = Math.min(0.85, outsideGain + prox * 0.18);
        outsideCutoffHz = Math.min(4500, outsideCutoffHz + prox * 750);
        windowRainMult = Math.min(1.15, windowRainMult + prox * 0.25);
      }

      // Open rear hatch -> jump in outside bleed (windows are indestructible)
      const openBleed = rearHatchOpen && (zone === 'bump_space' || zone === 'lower_floor');
      if (openBleed) {
        outsideGain = Math.min(0.92, outsideGain + 0.38);
        outsideCutoffHz = Math.min(9500, outsideCutoffHz + 2800);
      }

      // Blast shutters down -> extra muffling (-6 dB, lower cutoff) & rain_on_window_inside quiet
      if (shuttersClosed && zone !== 'turret') {
        outsideGain *= 0.50;
        outsideCutoffHz *= 0.60;
        windowRainMult *= 0.18;
      }

      // Scale muffling by user's Muffle Intensity setting
      const m = this.muffleIntensity;
      outsideGain = 1.0 - (1.0 - outsideGain) * Math.min(1.35, m);
      outsideGain = Math.max(0.05, Math.min(1.0, outsideGain));
      const baseCut = outsideCutoffHz;
      outsideCutoffHz = m <= 0.05 ? 18000 : Math.max(280, Math.min(20000, baseCut / Math.max(0.25, m)));
    }

    return {
      zone,
      outsideGain,
      outsideCutoffHz,
      interiorGain,
      roofRainMult,
      windowRainMult,
      windHullMult,
      engineOutsideMult,
      engineInsideMult,
    };
  }

  updateSpatialListener(cameraPos, cameraForward, cameraUp, tankPos) {
    if (!this.initialized || !this.ctx) return;
    const listener = this.ctx.listener;
    const t = this.ctx.currentTime;
    if (listener.positionX) {
      listener.positionX.setTargetAtTime(cameraPos.x, t, 0.03);
      listener.positionY.setTargetAtTime(cameraPos.y, t, 0.03);
      listener.positionZ.setTargetAtTime(cameraPos.z, t, 0.03);
      listener.forwardX.setTargetAtTime(cameraForward.x, t, 0.03);
      listener.forwardY.setTargetAtTime(cameraForward.y, t, 0.03);
      listener.forwardZ.setTargetAtTime(cameraForward.z, t, 0.03);
      listener.upX.setTargetAtTime(cameraUp.x, t, 0.03);
      listener.upY.setTargetAtTime(cameraUp.y, t, 0.03);
      listener.upZ.setTargetAtTime(cameraUp.z, t, 0.03);
    }
    if (this.engineOutsidePanner && tankPos) {
      this.engineOutsidePanner.positionX.setTargetAtTime(tankPos.x, t, 0.05);
      this.engineOutsidePanner.positionY.setTargetAtTime(tankPos.y + 1.5, t, 0.05);
      this.engineOutsidePanner.positionZ.setTargetAtTime(tankPos.z, t, 0.05);
    }
  }

  _computeWeatherBedVolumes(weatherType, windStrength, mph, phase, cat, theme, m, isOutside) {
    const isEye = weatherType === 'hurricane' && phase === 'eye';
    const isAftermath = phase === 'aftermath';

    let windBreeze = 0;
    let windGale = 0;
    let windHurricane = 0;
    let windBlizzard = 0;
    if (!isEye && !isAftermath) {
      if (weatherType === 'blizzard' || weatherType === 'ice_storm') {
        windBlizzard = Math.min(1.0, 0.35 + windStrength * 0.45);
        if (weatherType === 'ice_storm') windGale = 0.45;
      } else if (weatherType === 'hurricane') {
        if (cat >= 4) {
          // Stack wind_gale + wind_hurricane at Cat 4–5!
          windGale = 0.72;
          windHurricane = Math.min(1.15, 0.75 + (cat - 3) * 0.2);
        } else {
          windGale = 0.45 + cat * 0.12;
          windHurricane = 0.25 + cat * 0.16;
        }
      } else if (mph >= 75) {
        windHurricane = Math.min(0.95, (mph - 65) / 80);
        windGale = 0.65;
      } else if (mph >= 30) {
        windGale = Math.min(0.85, (mph - 20) / 55);
      } else {
        windBreeze = Math.min(0.45, 0.12 + mph / 50);
      }
    } else {
      windBreeze = 0.16;
    }

    const isHeavyRain =
      !isEye &&
      !isAftermath &&
      (weatherType === 'thunderstorm' || weatherType === 'hurricane' || weatherType === 'monsoon_flood' || weatherType === 'derecho');
    const isLightRain = !isEye && !isAftermath && (weatherType === 'rain' || weatherType === 'acid_rain');
    const isHail = !isEye && !isAftermath && (weatherType === 'hail' || weatherType === 'ice_storm');

    const rainHeavy = isHeavyRain ? (weatherType === 'hurricane' ? 0.95 : 0.8) : 0;
    const rainLight = isLightRain ? 0.65 : isAftermath ? 0.12 : 0;
    const hailOut = isHail ? 0.78 : 0;
    const sandBed = !isAftermath && (weatherType === 'sandstorm' || weatherType === 'haboob') ? 0.85 : 0;
    const tornadoBed = !isAftermath && (weatherType === 'tornado' || weatherType === 'tornado_outbreak') ? 0.88 : 0;
    const fireBed = !isAftermath && weatherType === 'firestorm' ? 0.9 : 0;

    const lavaAmb = theme === 'volcanic' || weatherType === 'eruption' ? 0.48 : 0;
    const oceanAmb = theme === 'flooded' || weatherType === 'monsoon_flood' ? 0.52 : 0;

    const rainPower = rainHeavy * 1.0 + rainLight * 0.6;
    const roofRainIn = rainPower * m.roofRainMult;
    const hailRoofIn = hailOut * m.roofRainMult;
    const winRainIn = (rainPower + hailOut * 0.5) * m.windowRainMult;
    const windHullIn = Math.min(1.0, (windGale * 0.55 + windHurricane * 0.9 + windBlizzard * 0.7) * m.windHullMult);
    const geigerRad = weatherType === 'radioactive' ? (isOutside ? 0.7 : 0.22) : 0;

    return {
      windBreeze,
      windGale,
      windHurricane,
      windBlizzard,
      rainHeavy,
      rainLight,
      hailOut,
      sandBed,
      tornadoBed,
      fireBed,
      lavaAmb,
      oceanAmb,
      roofRainIn,
      hailRoofIn,
      winRainIn,
      windHullIn,
      geigerRad,
    };
  }

  updateAmbient(speedFraction, weatherType, windStrength, isOutside, mixInfo = null) {
    if (!this.initialized || !this.ctx) return;
    const t = this.ctx.currentTime;
    const smoothTc = 0.1; // ~0.3s to 95% settled

    const loc = mixInfo || {
      zone: isOutside ? 'outside' : 'driving_room',
      nearWindowDist: 2.0,
      brokenWindowInRoom: false,
      rearHatchOpen: false,
      shuttersClosed: false,
      theme: 'polar',
      hurricaneCat: 0,
      phase: 'normal',
      windMph: windStrength * 45,
      reactorDist: 6.0,
      radiationLevel: weatherType === 'radioactive' ? 1.0 : 0.0,
    };

    const m = this.computeLocationMix(loc);

    // Smooth bus gains & lowpass filter
    this.outsideBus.gain.setTargetAtTime(m.outsideGain, t, smoothTc);
    this.outsideFilter.frequency.setTargetAtTime(m.outsideCutoffHz, t, smoothTc);
    this.interiorBus.gain.setTargetAtTime(m.interiorGain, t, smoothTc);

    // Determine weather bed target volumes (crossfading smoothly when weather is transitioning)
    const mph = loc.windMph ?? windStrength * 45;
    const cat = loc.hurricaneCat || 0;
    const theme = loc.theme || 'polar';
    const outFlag = loc.zone === 'outside';

    let beds = this._computeWeatherBedVolumes(weatherType, windStrength, mph, loc.phase, cat, theme, m, outFlag);
    const wb = loc.weatherBlend;
    if (wb && wb.active && wb.t < 0.999) {
      const fromBeds = this._computeWeatherBedVolumes(
        wb.fromType,
        windStrength,
        mph,
        wb.fromPhase,
        wb.fromCat || 0,
        theme,
        m,
        outFlag
      );
      const bt = wb.t;
      const inv = 1 - bt;
      for (const k of Object.keys(beds)) {
        beds[k] = fromBeds[k] * inv + beds[k] * bt;
      }
    }

    const {
      windBreeze,
      windGale,
      windHurricane,
      windBlizzard,
      rainHeavy,
      rainLight,
      hailOut,
      sandBed,
      tornadoBed,
      fireBed,
      lavaAmb,
      oceanAmb,
      roofRainIn,
      hailRoofIn,
      winRainIn,
      windHullIn,
      geigerRad,
    } = beds;

    // Terrain ambience beds
    const swampAmb = theme === 'swamp' ? 0.42 : 0;
    const jungleAmb = theme === 'jungle' ? 0.42 : 0;
    const cityAmb = theme === 'city' ? 0.34 : 0;

    // Vehicle beds
    const engOut = m.engineOutsideMult * (0.28 + speedFraction * 0.72);
    const engIn = m.engineInsideMult * (0.24 + speedFraction * 0.56);
    const engRate = 0.82 + speedFraction * 0.36;

    // Reactor hum louder near reactor shielding panel
    const rDist = loc.reactorDist ?? 6.0;
    const reactorVol = loc.zone === 'outside' ? 0.0 : Math.max(0.06, Math.min(0.75, 0.75 * Math.exp(-rDist * 0.42)));

    // Geiger counter bed near reactor shielding when radiation high, or outside in radioactive dust
    const rad = loc.radiationLevel || 0;
    const geigerNearReactor = loc.zone !== 'outside' && rDist < 3.2 ? (1 - rDist / 3.2) * (0.25 + rad * 0.55) : 0;
    const geigerVol = Math.max(geigerNearReactor, geigerRad);

    const targets = {
      wind_breeze: [windBreeze, 1.0],
      wind_gale: [windGale, 1.0],
      wind_hurricane: [windHurricane, 1.0],
      wind_blizzard: [windBlizzard, 1.0],
      rain_light: [rainLight, 1.0],
      rain_heavy: [rainHeavy, 1.0],
      hail_outside: [hailOut, 1.0],
      sandstorm: [sandBed, 1.0],
      tornado: [tornadoBed, 1.0],
      firestorm: [fireBed, 1.0],
      lava_vents: [lavaAmb, 1.0],
      swamp: [swampAmb, 1.0],
      jungle: [jungleAmb, 1.0],
      city_ruins: [cityAmb, 1.0],
      ocean_waves: [oceanAmb, 1.0],
      rain_on_roof_inside: [roofRainIn, 1.0],
      hail_on_roof_inside: [hailRoofIn, 1.0],
      rain_on_window_inside: [winRainIn, 1.0],
      wind_on_hull_inside: [windHullIn, 1.0],
      tracks_engine_outside: [engOut, engRate],
      engine_cabin_inside: [engIn, engRate],
      reactor_hum: [reactorVol, 1.0],
      geiger: [geigerVol, 1.0],
    };

    const activeBeds = [];
    for (const [name, [vol, rate]] of Object.entries(targets)) {
      const bed = this.beds.get(name);
      if (bed) {
        bed.setTarget(vol, rate, smoothTc);
        bed.tick();
        if (vol > 0.03) activeBeds.push(`${name}:${vol.toFixed(2)}`);
      }
    }

    // Fallback WebAudio synth only if real engine/wind MP3s aren't decoded yet
    const hasEngineReal = this.buffers.has('engine_cabin_inside') || this.buffers.has('tracks_engine_outside');
    const hasWindReal =
      this.buffers.has('wind_gale') ||
      this.buffers.has('wind_hurricane') ||
      this.buffers.has('wind_blizzard') ||
      this.buffers.has('wind_breeze');

    this.fbEngineGain.gain.setTargetAtTime(hasEngineReal ? 0 : 0.03 + speedFraction * 0.06, t, 0.15);
    this.fbEngineOsc.frequency.setTargetAtTime(28 + speedFraction * 28, t, 0.12);
    this.fbWindGain.gain.setTargetAtTime(hasWindReal ? 0 : Math.min(0.18, 0.02 + windStrength * 0.08), t, 0.2);

    // Update debug telemetry
    this.debugState = {
      zone: m.zone,
      outsideGain: Number(m.outsideGain.toFixed(3)),
      outsideCutoffHz: Math.round(m.outsideCutoffHz),
      interiorGain: Number(m.interiorGain.toFixed(3)),
      vehicleGain: Number(this.volumes.vehicle.toFixed(2)),
      sfxGain: Number(this.volumes.effects.toFixed(2)),
      roofRainGain: Number(roofRainIn.toFixed(3)),
      windowRainGain: Number(winRainIn.toFixed(3)),
      engineOutsideGain: Number(engOut.toFixed(3)),
      engineInsideGain: Number(engIn.toFixed(3)),
      reactorGain: Number(reactorVol.toFixed(3)),
      nearWindowDist: Number((loc.nearWindowDist ?? 5).toFixed(2)),
      brokenOrHatchOpen: !!(loc.brokenWindowInRoom || loc.rearHatchOpen),
      shuttersClosed: !!loc.shuttersClosed,
      activeBeds,
      muffleIntensity: Number(this.muffleIntensity.toFixed(2)),
    };
  }

  getDebugState() {
    return { ...this.debugState, volumes: { ...this.volumes } };
  }

  // ===== REAL ONE-SHOT PLAYBACK (with optional 3D HRTF PannerNode & synth fallback) =====
  _playSample(name, { gain = 0.75, rate = 1.0, offset = 0, duration = null, worldPos = null, bus = null } = {}) {
    if (!this.initialized || !this.ctx) return false;
    const buf = this.buffers.get(name);
    if (!buf) {
      // Trigger lazy load for next time
      this.loadBuffer(name);
      return false;
    }
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = Math.max(0.5, Math.min(2.0, rate));

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);

    const dest = bus || this.sfxBus;
    if (worldPos) {
      const panner = this._createPanner(4, 95, 1.0);
      panner.positionX.value = worldPos.x;
      panner.positionY.value = worldPos.y;
      panner.positionZ.value = worldPos.z;
      src.connect(g);
      g.connect(panner);
      panner.connect(dest);
    } else {
      src.connect(g);
      g.connect(dest);
    }

    if (duration !== null) {
      const safeOff = Math.min(Math.max(0, offset), Math.max(0, buf.duration - duration - 0.02));
      g.gain.setValueAtTime(gain, t + Math.max(0.02, duration - 0.04));
      g.gain.linearRampToValueAtTime(0.001, t + duration);
      src.start(t, safeOff, duration);
    } else {
      src.start(t, offset);
    }
    return true;
  }

  // ===== FALLBACK PROCEDURAL SYNTH HELPERS =====
  playTone(freq, dur = 0.1, type = 'sine', gainVal = 0.12, slideTo = null) {
    if (!this.initialized || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(gainVal, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  playNoiseBurst(dur = 0.12, filterType = 'bandpass', freq = 800, gainVal = 0.15, pan = 0) {
    if (!this.initialized || !this.ctx || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = filterType;
    filt.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainVal, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filt);
    filt.connect(g);
    if (this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p);
      p.connect(this.sfxBus);
    } else {
      g.connect(this.sfxBus);
    }
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  // ===== GAMEPLAY ONE-SHOTS (Real MP3 first, synth fallback) =====
  playFootstep(isOutside) {
    if (!isOutside) {
      const buf = this.buffers.get('footsteps_metal');
      if (buf && buf.duration > 0.4) {
        const sliceDur = 0.22;
        const off = Math.random() * (buf.duration - sliceDur - 0.05);
        this._playSample('footsteps_metal', {
          gain: 0.42,
          rate: 0.88 + Math.random() * 0.24,
          offset: off,
          duration: sliceDur,
        });
        return;
      }
      this.loadBuffer('footsteps_metal');
      this.playTone(95 + Math.random() * 25, 0.06, 'triangle', 0.07, 45);
      this.playNoiseBurst(0.04, 'highpass', 900, 0.03);
    } else {
      this.playNoiseBurst(0.09, 'bandpass', 1800 + Math.random() * 600, 0.08);
    }
  }

  playDebrisImpact(worldPos = null, intensity = 1.0) {
    const ok = this._playSample('debris_impact', {
      gain: Math.min(1.0, 0.65 * intensity),
      rate: 0.85 + Math.random() * 0.3,
      worldPos,
    });
    if (!ok) {
      this.playNoiseBurst(0.24, 'lowpass', 620, 0.28);
      this.playTone(88, 0.22, 'sawtooth', 0.2, 34);
    }
  }

  playHullCreak() {
    const ok = this._playSample('hull_creak', {
      gain: 0.48,
      rate: 0.9 + Math.random() * 0.2,
      bus: this.interiorBus,
    });
    if (!ok) {
      this.playTone(115, 0.45, 'sawtooth', 0.05, 72);
    }
  }

  playShutterSlam() {
    const ok = this._playSample('shutter_slam', {
      gain: 0.82,
      rate: 0.95 + Math.random() * 0.1,
    });
    if (!ok) {
      this.playNoiseBurst(0.28, 'lowpass', 480, 0.26);
      this.playTone(95, 0.24, 'square', 0.18, 38);
    }
  }

  playThunder(worldPos = null, close = null) {
    const isClose = close !== null ? close : Math.random() < 0.45;
    const sample = isClose ? 'thunder_close' : 'thunder_distant';
    const ok = this._playSample(sample, {
      gain: isClose ? 0.92 : 0.68,
      rate: 0.86 + Math.random() * 0.26,
      worldPos,
      bus: this.outsideBus,
    });
    if (!ok) {
      this.playNoiseBurst(1.4, 'lowpass', 160, 0.34);
      this.playTone(58, 1.1, 'sawtooth', 0.16, 28);
    }
  }

  playTurretShot() {
    const ok = this._playSample('turret_burst', {
      gain: 0.72,
      rate: 0.94 + Math.random() * 0.12,
      duration: 0.22,
    });
    if (!ok) {
      this.playNoiseBurst(0.16, 'lowpass', 950, 0.28);
      this.playTone(160, 0.13, 'sawtooth', 0.22, 42);
    }
  }

  playPistolShot() {
    this.playNoiseBurst(0.1, 'bandpass', 1400, 0.22);
    this.playTone(280, 0.08, 'triangle', 0.16, 70);
  }

  playDogBark(pan = 0, distanceFactor = 1, worldPos = null) {
    // Owner: Rusty barks less (max one bark every 10 s) and barking can be switched off (J key)
    if (this.barkEnabled === undefined) {
      try { this.barkEnabled = localStorage.getItem('ironhearth_bark') !== 'off'; } catch { this.barkEnabled = true; }
    }
    if (!this.barkEnabled) return;
    const nowMs = performance.now();
    if (this._lastBarkMs && nowMs - this._lastBarkMs < 10000) return;
    this._lastBarkMs = nowMs;
    const ok = this._playSample('dog_bark', {
      gain: Math.max(0.18, Math.min(0.85, 0.68 * distanceFactor)),
      rate: 0.92 + Math.random() * 0.16,
      worldPos,
      duration: 0.55,
    });
    if (ok) return;

    const vol = Math.max(0.02, Math.min(0.22, 0.18 * distanceFactor));
    if (!this.initialized || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, t);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.04);
    osc.frequency.exponentialRampToValueAtTime(190, t + 0.14);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 650;
    osc.connect(filt);
    filt.connect(g);
    g.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  playDogWhimper(worldPos = null) {
    this.playTone(460, 0.28, 'sine', 0.06, 310);
    if (worldPos && this.buffers.has('dog_bark')) {
      this._playSample('dog_bark', { gain: 0.16, rate: 1.32, worldPos, duration: 0.25 });
    }
  }

  playDogGrowl(pan = 0, distanceFactor = 1) {
    const vol = Math.max(0.02, Math.min(0.14, 0.1 * distanceFactor));
    this.playNoiseBurst(0.32, 'lowpass', 240, vol, pan);
    this.playTone(92, 0.28, 'sawtooth', vol * 0.6, 78);
  }

  toggleBark() {
    if (this.barkEnabled === undefined) {
      try { this.barkEnabled = localStorage.getItem('ironhearth_bark') !== 'off'; } catch { this.barkEnabled = true; }
    }
    this.barkEnabled = !(this.barkEnabled !== false);
    try { localStorage.setItem('ironhearth_bark', this.barkEnabled ? 'on' : 'off'); } catch { /* ignore */ }
    return this.barkEnabled;
  }

  playZombieGroan(worldPos = null) {
    // Owner: zombie voices quieter, and quieter still with blast shutters (B) down
    const muffle = this.shutterMuffle ? 0.4 : 1.0;
    const ok = this._playSample('zombie_groan', {
      gain: 0.26 * muffle,
      rate: 0.85 + Math.random() * 0.28,
      worldPos,
      duration: 1.4,
    });
    if (!ok) {
      this.playTone(110, 0.5, 'sawtooth', 0.025 * muffle, 75);
    }
  }

  playLadderClank() {
    this.playTone(260 + Math.random() * 40, 0.07, 'square', 0.06, 150);
  }

  playLever() {
    this.playTone(140, 0.12, 'sawtooth', 0.14, 70);
    setTimeout(() => this.playTone(210, 0.08, 'triangle', 0.1, 120), 90);
  }

  playDoor() {
    this.playNoiseBurst(0.18, 'bandpass', 420, 0.09);
    this.playTone(130, 0.18, 'sawtooth', 0.05, 190);
  }

  playRadioStatic() {
    this.playNoiseBurst(0.35, 'bandpass', 2200, 0.08);
    this.playTone(880, 0.08, 'sine', 0.05);
  }

  playShowerSteam() {
    this.playNoiseBurst(0.6, 'bandpass', 1600, 0.09);
  }

  playDrink() {
    this.playTone(420, 0.08, 'sine', 0.07, 620);
    setTimeout(() => this.playTone(480, 0.08, 'sine', 0.07, 680), 110);
  }

  playUI() {
    this.playTone(620, 0.05, 'sine', 0.06, 780);
  }

  playWindowHit(worldPos = null) {
    if (worldPos) {
      this.playDebrisImpact(worldPos, 0.75);
      return;
    }
    this.playNoiseBurst(0.18, 'highpass', 1900, 0.18);
    this.playTone(110, 0.14, 'triangle', 0.14, 55);
  }

  playGeigerClick() {
    this.playNoiseBurst(0.015, 'highpass', 3200, 0.09);
  }

  playSmokeLaunch() {
    this.playTone(150, 0.12, 'triangle', 0.2, 55);
    this.playNoiseBurst(0.7, 'bandpass', 720, 0.18);
  }

  playGuitarChord() {
    const notes = [196, 247, 294, 392];
    notes.forEach((n, i) => {
      setTimeout(() => this.playTone(n, 0.55, 'triangle', 0.07, n * 0.99), i * 55);
    });
  }
}
