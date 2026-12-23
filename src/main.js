import * as THREE from 'three';
import { createTextureLibrary } from './textures.js?v=20261223223119';
import { GraphicsPipeline } from './graphics/pipeline.js?v=20261223223119';
import { SoundEngine } from './audio/sound.js?v=20261223223119';
import { MusicPlayer } from './audio/music.js?v=20261223223119';
import { Route } from './world/route.js?v=20261223223119';
import { WorldSystem } from './world/world.js?v=20261223223119';
import { WeatherSystem, pickDynamicWeatherForTerrain } from './world/weather.js?v=20261223223119';
import { POIManager } from './world/poi.js?v=20261223223119';
import { HouseTank } from './tank/tank.js?v=20261223223119';
import { TankInterior, LOWER_FLOOR_Y, UPPER_FLOOR_Y, ROOF_Y } from './tank/interior.js?v=20261223223119';
import { PlayerController, DEFAULT_SPAWN_LOCAL } from './player/player.js?v=20261223223119';
import { BODY_SCALE_X, CABIN, HULL, isIndoorSpot, isSloop, isKetch, layoutTag, floorYAt, homeSpot, SL } from './tank/dims.js?v=20261223223119';
import { isPleasantWeather } from './player/player.js?v=20261223223119';
import { DogCompanion } from './dog/dog.js?v=20261223223119';
import { createInitialGameState, SurvivalSystem } from './systems/needs.js?v=20261223223119';
import { EventSystem } from './systems/events.js?v=20261223223119';
import { ZombieSystem } from './zombies/zombies.js?v=20261223223119';
import { GameHUD } from './ui/hud.js?v=20261223223119';
import { hasSavedGame, saveGame, loadSavedGame, getRawSave, setRawSave } from './save/save.js?v=20261223223119';
import { CloudSave } from './save/cloud.js?v=20261223223119';
import { EarthData, EarthJourney, GEAR_MPH, SEA_MPS } from './world/earth.js?v=20261223223119';
import { EarthMapUI, fmtKm, fmtTime } from './ui/earthui.js?v=20261223223119';
import { Ocean, SEA_STATES } from './world/ocean.js?v=20261223223119';
import { SeaLifeSystem } from './world/sealife.js?v=20261223223119';
import { DistantIslands } from './world/islands.js?v=20261223223119';
import { WorldPanel } from './ui/worldpanel.js?v=20261223223119';

const canvas = document.getElementById('game-canvas');
// r30: phones draw straight to the screen, so they get the browser's own edge smoothing; computers do it in the pipeline
const _directDraw = window.innerWidth <= 820 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || '') || !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(pointer: fine)').matches);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: _directDraw, powerPreference: 'high-performance' });
// r13: fewer chunks are pre-built now, so a chunk can bring the first use of a
// shader variant mid-drive (~200 ms stall). Compile in the background as soon
// as a chunk is created (it is built ahead of the tank, before it is seen).
let _prewarmGen = -1;
let _prewarmBusy = false;
function prewarmNewChunks() {
  if (_prewarmBusy || typeof world === 'undefined' || !world) return;
  const g = world.chunkGen || 0;
  if (g === _prewarmGen) return;
  _prewarmGen = g;
  _prewarmBusy = true;
  const done = () => { _prewarmBusy = false; };
  try { renderer.compileAsync(scene, camera).then(done, done); } catch (e) { done(); }
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 280); // r27 (owner #5): 0.08 near plane (< 0.22 player radius) eliminates lower-deck wall clipping!
const pipeline = new GraphicsPipeline(renderer, scene, camera);

const _ua = navigator.userAgent || '';
const isTouchTablet = (/iPad|Tablet|Android/i.test(_ua)) || (/Macintosh/.test(_ua) && (navigator.maxTouchPoints || 0) > 1)
  || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(pointer: fine)').matches);
const isSmallScreen = window.innerWidth <= 820 || /Mobi|Android|iPhone/i.test(_ua) || isTouchTablet;
const initialQuality = isSmallScreen ? 'low' : 'medium';
const textures = createTextureLibrary(initialQuality);
const sound = new SoundEngine();
const music = new MusicPlayer();
const route = new Route(42);

// Core game instances
let state = createInitialGameState({});
let world = new WorldSystem(scene, route, textures, state.config);
// r10: real-Earth journey (Natural Earth + Koppen-Geiger terrain, real cities, real distances)
const earth = new EarthData();
const earthReady = earth.load().catch((err) => {
  console.error('Earth data failed to load', err);
  return null;
});
const journey = new EarthJourney(earth);
world.journey = journey;
let mapOpen = false;
let mapUI = null;
function saveExtras() {
  if (state.config.terrain !== 'world' || !earth.ready) return { journey: null };
  journey.gear = tank.gear;
  return { journey: journey.serialize(tank.s) };
}
function gearWord() {
  return `${GEAR_MPH[tank.gear]} mph (gear ${tank.gear + 1})`;
}
function setGear(g, quiet = false) {
  tank.gear = Math.max(0, Math.min(2, g));
  journey.gear = tank.gear;
  if (!quiet) {
    sound.playLever();
    const sea = state.config.terrain === 'world' && journey.isSeaAtS(tank.s);
    addLog(`Gear ${tank.gear + 1}: ${GEAR_MPH[tank.gear]} mph${sea && tank.gear === 2 ? ' (8 mph max while afloat)' : ''}.`, 'info');
  }
  if (hudReady) hud.setGear(tank.gear);
}
// Food & water used while the tank kept travelling with the game closed (never fatal)
function applyOfflineUpkeep(seconds) {
  const hrs = seconds / 3600;
  const inv = state.inventory;
  const meals = Math.floor(hrs / 5);
  const drinks = Math.floor(hrs / 3);
  const ate = Math.min(inv.food, meals);
  const drank = Math.min(Math.floor(inv.water), drinks * 2);
  const dogAte = Math.min(inv.dogFood, Math.floor(hrs / 8));
  inv.food -= ate;
  inv.water -= drank;
  inv.dogFood -= dogAte;
  const n = state.needs;
  const fed = meals === 0 || ate >= meals;
  const watered = drinks === 0 || drank >= drinks * 2;
  n.hunger = fed ? Math.max(n.hunger, 55) : Math.max(20, Math.min(n.hunger, 40));
  n.thirst = watered ? Math.max(n.thirst, 55) : Math.max(20, Math.min(n.thirst, 40));
  n.energy = Math.max(n.energy, 70);
  n.health = Math.max(n.health, 50);
  if (state.dogNeeds) {
    state.dogNeeds.hunger = dogAte >= Math.floor(hrs / 8) ? Math.max(state.dogNeeds.hunger, 55) : Math.max(20, state.dogNeeds.hunger - 20);
    state.dogNeeds.thirst = Math.max(state.dogNeeds.thirst, 50);
  }
  return { ate, drank, dogAte };
}
let weather = new WeatherSystem(scene, textures, state.config);
let poiManager = new POIManager(scene, route);
let tank = new HouseTank(scene, route, textures);
// r11: shared storm ocean for Earth journeys (tank floats on its swell)
const ocean = new Ocean(scene, world.skyGroup, initialQuality);
tank.ocean = ocean;
const _ocLampA = new THREE.Vector3();
const _ocLampB = new THREE.Vector3();
const _ocFwd = new THREE.Vector3();
const _ocSun = new THREE.Vector3();
const _invTankMat = new THREE.Matrix4();
const OCEAN_STORM = { summer: 0.14, clear: 0.34, sunrise: 0.22, sunset: 0.26, heatwave: 0.24, hurricane: 2.4, tornado: 1.9, tornado_outbreak: 1.9, derecho: 1.8, thunderstorm: 1.35, monsoon_flood: 1.45, blizzard: 1.15, ice_storm: 1.1, rain: 0.85, acid_rain: 0.85, snow: 0.75, fog: 0.55 };
function updateOcean(dt, instant = false) {
  ocean.setVisible(true); // 100% sea-based catamaran engine: ocean is always active!
  const tp = tank.group.position;
  const sunElev = Math.sin((state.dayFraction - 0.25) * Math.PI * 2);
  const day = THREE.MathUtils.clamp((sunElev + 0.18) / 0.55, 0, 1);
  _ocFwd.set(0, 0, -1).applyQuaternion(tank.group.quaternion);
  tank.group.updateMatrixWorld();
  _invTankMat.copy(tank.group.matrixWorld).invert();
  _ocLampA.set(0, 6.2, HULL.bowZ - 1);
  tank.group.localToWorld(_ocLampA);
  _ocLampB.set(0, 4.8, HULL.sternZ + 1);
  tank.group.localToWorld(_ocLampB);
  _ocSun.copy(day > 0.3 ? world.sunMesh.position : world.moonMesh.position).normalize();
  if (_ocSun.y < 0.05) _ocSun.y = 0.05;
  const ssKey = state.config.seaState || 'auto';
  const ssPreset = SEA_STATES[ssKey];
  const baseStorm = ssPreset && ssPreset.amp !== null ? ssPreset.amp : (OCEAN_STORM[weather.current] ?? 0.55);
  const isSummer = weather.current === 'summer';
  const isClear = weather.current === 'clear';
  const isGolden = weather.current === 'sunrise' || weather.current === 'sunset';
  const isBrightClear = isSummer || isClear;
  const isBrightOpen = isBrightClear || isGolden;
  const clearSkyTarget = isBrightOpen ? 1.0 : 0.0;
  ocean.update(dt, {
    storm: baseStorm + (ssKey === 'auto' ? (weather.gustStrength || 0) * 0.15 : 0),
    instant,
    gain: isBrightOpen
      ? THREE.MathUtils.lerp(0.62 / Math.max(0.3, renderer.toneMappingExposure), 1.08, day)
      : 0.62 / Math.max(0.3, renderer.toneMappingExposure),
    night: 1 - day,
    skyBright: (baseStorm < 0.7 ? 1.25 : 1.0) * (0.05 + 0.95 * Math.pow(day, 0.85)),
    clearSky: clearSkyTarget,
    summerMix: isSummer ? 1.0 : 0.0,
    skyZenith: world.skyUniforms ? world.skyUniforms.uZenithColor.value : null,
    skyHoriz: world.skyUniforms ? world.skyUniforms.uHorizonColor.value : null,
    sunCol: world.skyUniforms ? world.skyUniforms.uSunColor.value : null,
    sunDir: _ocSun,
    sunStrength: day > 0.15 ? (isBrightOpen ? (isSummer ? 1.45 : isClear ? 1.25 : 1.15) : baseStorm < 0.7 ? 0.9 : 0.35) : 0.22,
    flash: weather.lightningFlash || 0,
    fogColor: world.fog.color,
    fogDensity: world.fog.density,
    tankPos: tp,
    tankFwd: _ocFwd,
    tankSpeed: tank.speed,
    camPos: player && player.mode === 'swimming' ? player.worldPos : tp,
    lampA: _ocLampA,
    lampB: _ocLampB,
    lamp: 0, // r13/r14 owner: no outside lights, so no lamp glints on the water
    hullCut: isSloop() || (!player.chaseView && player.mode === 'inside') ? 1 : 0, // r31: the sloop's cabin floor is under the sea, its cut-out is the exact hull shape so it can always stay on
    // r27c: cutout ONLY when camera is inside the boat (invisible from outside, still zero water inside in storms!)
    invTankMat: _invTankMat,
  });
  // over open water the storm sky replaces the procedural sky's sun disc and cloud decks;
  // in Summer / Clear, keep the procedural blue sky, visible warm sun & glare, and hide murky clouds!
  if (ocean.visible > 0.5) {
    if (!isBrightClear) {
      world.sunMesh.visible = false;
      if (world.sunGlare) world.sunGlare.visible = false;
    }
    if (world.cloudLayers) for (const cl of world.cloudLayers) cl.mesh.visible = false;
    world._oceanHidClouds = true;
  } else if (world._oceanHidClouds) {
    world._oceanHidClouds = false;
    if (world.cloudLayers) for (const cl of world.cloudLayers) cl.mesh.visible = world.quality !== 'low';
  }
}
let interior = new TankInterior(tank.group, textures);
let player = new PlayerController(camera, canvas, tank, interior, scene, route, sound);
let dog = new DogCompanion(tank.group, scene, route, sound, textures);
dog.interior = interior;
player.wander.onNewTarget = (spot) => {
  if (!dog.isOutside && dog.behavior !== 'sleep' && Math.random() < 0.42) {
    dog.behavior = 'follow';
    dog.behaviorTimer = 10 + Math.random() * 8;
  }
};
let zombies = new ZombieSystem(scene, route, sound);
let seaLife = new SeaLifeSystem(scene, ocean, addLog);
// r29 (owner #8): wind-driven rain and waves breaking on the boat
const RAINY = { rain: 0.6, acid_rain: 0.6, thunderstorm: 0.85, monsoon_flood: 1, hurricane: 1, tornado: 0.7, tornado_outbreak: 0.75, derecho: 0.9, ice_storm: 0.35 };
for (const m of [tank.splash.dropMat, ...tank.splash.mist.map((q) => q.material)]) weather.clipSpray(m); // no spray inside
tank.splash.onHit = (strength, side) => {
  if (state && !state.gameOver) sound.playNoiseBurst(0.55 + strength * 0.6, 'lowpass', 420 + strength * 420, (player.mode === 'inside' && player.floorLevel === 0 ? 0.03 : 0.05) * (0.4 + strength), side === 2 ? 0 : side ? 0.5 : -0.5);
};
function updateSplash(dt) {
  const eye = weather.phase === 'eye' || weather.phase === 'aftermath';
  const ss = SEA_STATES[state.config.seaState || 'auto'];
  const amp = ss && ss.amp !== null ? ss.amp : (OCEAN_STORM[weather.current] ?? 0.55);
  const sunElev = Math.sin((state.dayFraction - 0.25) * Math.PI * 2);
  tank.splash.update(dt, {
    rain: eye ? 0 : RAINY[weather.current] || 0,
    sea: Math.min(1, amp / 1.9),
    speed: tank.speed,
    day: THREE.MathUtils.clamp((sunElev + 0.18) / 0.55, 0.06, 1) * (amp > 1 ? 0.75 : 1),
    shuttered: interior.shutterProgress > 0.85,
    windSide: Math.sin(performance.now() * 0.00004) >= 0 ? 1 : -1,
  });
}
// r29 (owner #1): lamps are off while it is bright outside (summer or clear skies by day) and come on when it gets dark or the
// weather closes in. It only acts when that changes, so switching a lamp by hand always sticks.
let _autoLights = null;
function updateAutoLights(force = false) {
  const sunElev = Math.sin((state.dayFraction - 0.25) * Math.PI * 2);
  const bright = ['summer', 'clear', 'heatwave', 'sunrise', 'sunset'].includes(weather.current) && sunElev > (_autoLights === false ? 0.08 : 0.16);
  const want = !bright;
  if (force || want !== _autoLights) { _autoLights = want; interior.setAllLights(want); }
}
const islands = new DistantIslands(scene, ocean, addLog);
window.__seaLife = seaLife;
window.__islands = islands;

// r28 (owner #7): 3D local positions of the audio media sources (attached to tank.group)
const _mediaAt = (id, fallback) => { const it = interior.interactables.find((o) => o.id === id); return it ? it.pos.clone() : fallback; };
const MEDIA_LOCAL_POS = {};
const _placeMedia = () => Object.assign(MEDIA_LOCAL_POS, {
  tv: _mediaAt('saloon_tv', new THREE.Vector3(2, UPPER_FLOOR_Y + 1.08, 2.9)),
  radio: _mediaAt('deck_radio', new THREE.Vector3(-2, UPPER_FLOOR_Y + 1.08, 4)),
  bridge: _mediaAt('cab_radio', new THREE.Vector3(0.88, ROOF_Y + 1.04, -2.3)),
});
_placeMedia();

/** r31: put the chosen boat in the water. The two big boats share one layout; the sloop has its own cabin, deck and sizes. */
function applyBoat(type) {
  const boat = type === 'trawler' || type === 'sloop' || type === 'ketch' ? type : 'catamaran', was = layoutTag();
  tank.setBoatType(boat);
  if (layoutTag() !== was) {
    player.rest = null;
    interior.rebuild();
    tank.splash.setBoat();
    _placeMedia();
    player.goHome();
    dog.goHome();
    player.chaseDist = isSloop() ? SL.chase : 23;
    pipeline._reflectFor = null;
    lastInsideFlag = null;
    _autoLights = null;
  }
  return boat;
}
const _musicListenerPos = new THREE.Vector3();
const _musicSourcePos = new THREE.Vector3();
let mediaBarEl = null;
let mediaBarLabel = null;
function updateMediaBar() {
  if (!mediaBarEl) {
    mediaBarEl = document.getElementById('media-bar');
    mediaBarLabel = document.getElementById('media-bar-label');
  }
  if (!mediaBarEl) return;
  const dbg = music.getDebugState();
  const active = dbg.mediaPlaying || (dbg.bgmEnabled && !dbg.bgmPaused);
  mediaBarEl.classList.toggle('hidden', !active);
  if (!active) return;
  if (mediaBarLabel) {
    if (dbg.mediaPlaying) {
      const label = dbg.mediaSource === 'tv' ? 'TV' : dbg.mediaSource === 'bridge' ? 'Bridge Radio' : 'Deck Radio';
      const volPct = Math.round(dbg.mediaVolume * 100);
      mediaBarLabel.textContent = `♪ ${label}: ${dbg.trackTitle} · ${volPct}%`;
    } else {
      mediaBarLabel.textContent = `♪ Background: ${dbg.trackTitle}`;
    }
  }
}
function syncInteriorMediaVisuals(res) {
  if (!res) return;
  if (res.source === 'tv') {
    if (res.playing && res.action === 'next') interior.tvSceneIndex = (interior.tvSceneIndex + 1) % 4;
    if (res.playing) interior.tvTrackTitle = res.title;
    interior.setTvOn(!!res.playing);
    if (res.playing) {
      // Switching TV on turns the deck/bridge radios off
      interior.setDeckRadioOn(false);
      interior.setCabRadioOn(false);
    }
  } else if (res.source === 'radio') {
    interior.setDeckRadioOn(!!res.playing);
    if (res.playing) {
      interior.setTvOn(false);
      interior.setCabRadioOn(false);
    }
  } else if (res.source === 'bridge') {
    interior.setCabRadioOn(!!res.playing);
    if (res.playing) {
      interior.setTvOn(false);
      interior.setDeckRadioOn(false);
    }
  }
}
function clearAllMediaVisuals() {
  interior.setTvOn(false);
  interior.setDeckRadioOn(false);
  interior.setCabRadioOn(false);
}

// Runtime flags
let phase = 'setup'; // 'setup' | 'playing' | 'paused' | 'gameover'
let statusOpen = false;
let helpOpen = false;
let gameSpeed = 1;
let autoSaveAccum = 0;
let lastAfloat = null;
let earthTempTimer = 0;
let hudAccum = 0;
let audioAccum = 0;
let currentInteract = null;
let fpsFrames = 0;
let fpsAccum = 0;
let currentFps = 60;
let fpsVisible = false;
let audioDebugVisible = false;
let lastInsideFlag = null;
// r29: the aft deck, side decks and foredeck are open air, so they get outdoor light, wind and rain, not cabin light
const underCover = () => player.mode === 'inside' && !player.chaseView && isIndoorSpot(player.localPos.x, player.localPos.z, player.floorLevel);
const onOpenDeck = () => player.mode === 'inside' && !player.chaseView && !isIndoorSpot(player.localPos.x, player.localPos.z, player.floorLevel);

// Reusable scratch objects (zero per-frame GC allocations)
const _camPos = new THREE.Vector3();
const _camFwd = new THREE.Vector3();
const _camUp = new THREE.Vector3();
const _camQuat = new THREE.Quaternion();
const _setupCamLocal = new THREE.Vector3();
const _setupLookTarget = new THREE.Vector3();
const _perfTimings = { worldMs: 0, weatherMs: 0, interiorMs: 0, entitiesMs: 0, renderMs: 0 };

function formatClock(dayFraction) {
  const totalMin = Math.floor(dayFraction * 24 * 60);
  const hh = String(Math.floor(totalMin / 60) % 24).padStart(2, '0');
  const mm = String(totalMin % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function addLog(text, level = 'info') {
  if (!state.eventsLog) state.eventsLog = [];
  state.eventsLog.push({ time: formatClock(state.dayFraction), text, level });
  if (state.eventsLog.length > 30) state.eventsLog.shift();
}

let survival = new SurvivalSystem(state, addLog);
let events = new EventSystem(addLog, sound);

function applyGraphicsQuality(quality) {
  const preset = pipeline.applyQuality(quality);
  if (textures.setAnisotropy) textures.setAnisotropy(preset.anisotropy || 4);
  world.setQuality(quality);
  world.setShadows(preset.shadows);
  weather.setQuality(quality);
  interior.setQuality(quality);
  // At most 1 interior shadow lamp on High and above; 0 on Low/Medium
  interior.setInteriorShadows(preset.shadows && (quality === 'high' || quality === 'ultra'));
  if (hudReady) {
    hud.syncGraphicsControls(quality, pipeline.postFxEnabled, pipeline.shadowsEnabled, pipeline.renderScale, pipeline.adaptiveResEnabled);
  }
}

let hudReady = false;
applyGraphicsQuality(initialQuality);

function applyNewConfig(cfg, savedPayload = null) {
  state = savedPayload ? savedPayload.state : createInitialGameState(cfg);
  survival = new SurvivalSystem(state, addLog);
  events = new EventSystem(addLog, sound);

  // Reconfigure world & weather
  world.config = state.config;
  const worldMode = state.config.terrain === 'world';
  let offlineReport = null;
  let journeyRestored = false;
  if (worldMode) {
    journeyRestored = !!(savedPayload && savedPayload.journey && journey.restore(savedPayload.journey, 0));
    if (!journeyRestored) {
      const startCity = earth.findCity(state.config.startCity || 'Southampton') || earth.findCity('Southampton') || earth.findCity('London') || earth.cities[0];
      journey.start(startCity ? startCity.id : 0, 0);
    }
    route.themeAt = (s) => journey.routeThemeAtS(Math.max(0, s));
    if (journeyRestored && savedPayload.savedAt) {
      const away = (Date.now() - savedPayload.savedAt) / 1000;
      const destBefore = journey.destId;
      const res = journey.advanceOffline(away, journey.gear, !!savedPayload.tank.targetMoving, 0);
      if (res.dist > 50) offlineReport = { away, res, destBefore };
    }
  } else {
    route.themeAt = null;
  }
  if (mapUI) mapUI.setEnabled(worldMode);
  world.clearChunks();
  const initTheme = world.getThemeAtS(savedPayload && !worldMode ? savedPayload.tank.s : 0);
  lastAfloat = null;
  world.activeTheme = initTheme;
  earthTempTimer = 0;
  state.activeTerrain = initTheme;
  weather.config = state.config;
  weather.mode = state.config.weather || 'blizzard';
  weather.setExtremeConfig(state.config.extremeEvents, state.config.hurricaneCategory);
  weather.setWeather(
    savedPayload && savedPayload.weatherCurrent
      ? savedPayload.weatherCurrent
      : weather.mode === 'dynamic'
      ? pickDynamicWeatherForTerrain(initTheme)
      : weather.mode,
    null,
    { instant: true }
  );
  weather.syncSnowForTheme(initTheme);

  // Apply chosen boat type (legacy saves default to catamaran)
  state.config.boatType = applyBoat(state.config.boatType);
  // Reset tank & entities
  // Earth journeys restart the 3D route at s = 0 each session (the journey keeps the real distance)
  tank.s = savedPayload && !worldMode ? savedPayload.tank.s : 0;
  tank.sOffset = worldMode ? journey.offset : 0;
  tank.targetMoving = savedPayload ? savedPayload.tank.targetMoving : true;
  if (offlineReport && offlineReport.res.arrived) tank.targetMoving = false;
  setGear(worldMode && journeyRestored ? journey.gear : 0, true);
  tank.speed = tank.targetMoving ? Math.min(1.1176 * [1, 4, 10][tank.gear], worldMode && journey.isSeaAtS(0) ? SEA_MPS : 99) : 0;

  // Restore shutters (vehicle & windows are indestructible)
  interior.shuttersClosed = !!(savedPayload && savedPayload.shuttersClosed);
  interior.shutterProgress = interior.shuttersClosed ? 1 : 0;
  for (const w of interior.windows) {
    w.hp = 100;
    interior._syncWindowVisual(w);
  }
  // r29 (owner #9): everything starts shut, the bridge hatch included. Only the player opens it.
  for (const [dName, d] of Object.entries(interior.doors)) {
    const startOpen = false;
    d.open = startOpen;
    if (d.collider) d.collider.active = !startOpen;
    if (d.stop) d.stop.active = !startOpen;
  }

  poiManager.reset(tank.s);
  zombies.reset();
  seaLife.reset();
  islands.reset();

  // Reset player
  player.mode = 'inside';
  player.pistolMesh.visible = false;
  tank.group.add(player.rig);
  updateAutoLights(true);
  if (savedPayload && savedPayload.player && savedPayload.layout === layoutTag()) {
    player.floorLevel = savedPayload.player.floorLevel != null ? savedPayload.player.floorLevel : 1;
    player.localPos.fromArray(savedPayload.player.localPos || DEFAULT_SPAWN_LOCAL);
    player.yaw = savedPayload.player.yaw || 0;
    player.pitch = savedPayload.player.pitch || -0.04;
    player.ensureUnstuck();
  } else {
    player.goHome();
    player.ensureUnstuck();
  }

  dog.isOutside = false;
  tank.group.add(dog.group);
  dog.goHome();

  if (!savedPayload) {
    if (worldMode) {
      const start = earth.cities[journey.startId];
      addLog(`IRONHEARTH ${isKetch() ? '32ft sailing ketch' : isSloop() ? '59ft sailing sloop' : '65ft yacht'} setting sail from ${start.name}, ${start.country}. Press M for the ocean chart; 1 / 2 / 3 = throttle gears (4 / 10 / 18 mph).`, 'info');
    } else {
      addLog(`IRONHEARTH ${isKetch() ? '32ft sailing ketch' : isSloop() ? '59ft sailing sloop' : '65ft yacht'} underway across open seas.`, 'info');
    }
    addLog(`${state.config.dogName} is curled up in the saloon. Power core ∞ nominal.`, 'info');
  } else {
    addLog('Resumed saved journey.', 'info');
    if (offlineReport) {
      const { away, res, destBefore } = offlineReport;
      const up = applyOfflineUpkeep(res.seconds);
      const h = mapUI ? mapUI.describeHere() : null;
      addLog(
        `While you were away (${fmtTime(away)}), IRONHEARTH drove ${fmtKm(res.dist)}${h ? ` and is now ${h.where} (${h.area})` : ''}. Used ${up.ate} food, ${up.drank} L water, ${up.dogAte} dog food.`,
        'info'
      );
      if (res.arrived && destBefore !== null) addLog(`Arrived at ${earth.cities[destBefore].name} while you were away. IRONHEARTH has stopped.`, 'info');
    }
  }

  phase = 'playing';
  statusOpen = false;
  helpOpen = !savedPayload;
  hud.showGameplay(helpOpen);
  sound.init();
}

function handleInteract() {
  if (phase !== 'playing' || statusOpen || helpOpen || mapOpen) return;
  sound.init();
  if (!currentInteract) return;

  const it = currentInteract;
  if (it.type === 'leave_turret') {
    player.leaveTurret();
    return;
  }
  if (it.type === 'board_tank') {
    player.boardTank();
    addLog('Boarded IRONHEARTH through the rear bump hatch.', 'info');
    return;
  }
  if (it.type === 'pet_dog') {
    survival.petDog();
    sound.playDogBark(0, 1);
    return;
  }
  if (it.type === 'lever') {
    tank.toggleDrive();
    player.triggerInteractHand('tool');
    sound.playLever();
    addLog(tank.targetMoving ? `Engaged drive — accelerating to ${gearWord()}.` : 'Pulled STOP lever — braking to a halt.', 'info');
    return;
  }
  if (it.type === 'door') {
    const ok = interior.toggleDoor(it.data.name, true);
    if (ok) {
      sound.playDoor();
      if (it.data.name === 'door_bridge_hatch') {
        const isOpen = interior.doors.door_bridge_hatch.open;
        addLog(isOpen ? 'Weatherproof bridge hatch OPENED.' : 'Weatherproof bridge hatch CLOSED — rain & wind sealed out.', 'info');
      }
    }
    return;
  }
  if (it.type === 'swim_gate') {
    const sg = interior.doors.door_swim_gate;
    if (!sg) return;
    if (!sg.open) {
      if (!tank.isStopped()) {
        addLog('Stop the boat (F) before opening the stern swim gate!', 'warn');
        sound.playUI();
        return;
      }
      interior.toggleDoor('door_swim_gate');
      sound.playDoor();
      addLog('Stern swim gate OPENED. Press E again to jump in and swim with Rusty!', 'info');
      return;
    }
    if (player.enterSwimming()) {
      addLog(`Jumped off the stern into the sea! ${state.config.dogName} is swimming with you — watch for sharks!`, 'info');
    } else {
      addLog('Cannot swim while the boat is moving! Stop the boat (F) first.', 'warn');
    }
    return;
  }
  if (it.type === 'climb_swim_ladder') {
    if (player.exitSwimming()) {
      addLog('Climbed the stern boarding ladder back onto the deck.', 'info');
    }
    return;
  }
  if (it.type === 'fishing_rod') {
    const nowSec = performance.now() * 0.001;
    if (window.__lastFishCast && nowSec - window.__lastFishCast < 3.5) {
      addLog('Reeling in the line… wait a moment before casting again.', 'info');
      return;
    }
    window.__lastFishCast = nowSec;
    player.triggerInteractHand('tool');
    sound.playUI();
    const roll = Math.random();
    if (roll < 0.65) {
      const qty = roll < 0.20 ? 2 : 1;
      const fishNames = ['Sea Bass', 'Mackerel', 'Atlantic Cod', 'Red Snapper', 'Mahi-Mahi'];
      const fish = fishNames[Math.floor(Math.random() * fishNames.length)];
      state.inventory.food = (state.inventory.food || 0) + qty;
      state.needs.morale = Math.min(100, (state.needs.morale || 80) + 6);
      addLog(`Caught a fresh ${fish}! (+${qty} Food, +6% Morale)`, 'info');
    } else {
      addLog('Cast the fishing line — a nibble, but the fish slipped away!', 'info');
    }
    return;
  }
  if (it.type === 'deck_radio') {
    music.onUserGesture();
    const res = music.toggleMedia('radio');
    syncInteriorMediaVisuals(res);
    sound.playUI();
    addLog(res.playing ? `Deck Radio playing: ${res.title}` : 'Deck Radio switched OFF.', 'info');
    updateMediaBar();
    return;
  }
  if (it.type === 'saloon_tv') {
    music.onUserGesture();
    const res = music.toggleMedia('tv');
    syncInteriorMediaVisuals(res);
    sound.playUI();
    addLog(res.playing ? `Saloon TV ON — ${res.title}` : 'Saloon TV switched OFF.', 'info');
    updateMediaBar();
    return;
  }
  if (it.type === 'curtain') {
    const closed = interior.toggleCurtain(it.data.name);
    sound.playUI();
    addLog(closed ? `Closed ${it.data.label || 'curtains'}.` : `Opened ${it.data.label || 'curtains'} to view the sea.`, 'info');
    return;
  }
  if (it.type === 'exit_outside') {
    if (player.exitToOutside(world.activeTheme)) {
      addLog('Stepped outside. Watch your warmth and zombies — pistol ready (LMB).', 'warn');
    } else {
      addLog('Tank must be STOPPED to step outside.', 'warn');
    }
    return;
  }
  if (it.type === 'rest') {
    // E while resting: in bed toggles sit <-> lie; on a sofa stands up
    if (player.rest && player.rest.kind === 'bedSit') player.startRest('bedLie');
    else if (player.rest && player.rest.kind === 'bedLie') player.startRest('bedSit');
    else if (player.rest && player.rest.kind === 'bedSit2') player.startRest('bedLie2');
    else if (player.rest && player.rest.kind === 'bedLie2') player.startRest('bedSit2');
    else player.standUp();
    sound.playUI();
    return;
  }
  if (it.type === 'bed') {
    const isGuest = it.data && it.data.bed === 'guest';
    player.startRest(isGuest ? 'bedSit2' : 'bedSit');
    sound.playUI();
    addLog(`Climbed into the ${isGuest ? 'Grand Suite king' : 'Master Bedroom'} bed. E: lie down / sit up, Z: sleep, W A S D: get up.`, 'info');
    return;
  }
  if (it.type === 'lounge') {
    const pose = (it.data && it.data.pose) || 'lounge';
    player.startRest(pose);
    sound.playUI();
    addLog(
      ({
        roofChair: 'Settled into the deck chair on the bridge deck.', roofLounger: 'Stretched out on the sun lounger.', roofLounger2: 'Stretched out on the sun lounger.',
        bridgeSofa: 'Settled into the bridge sofa.', bridgeBench: 'Settled onto the bridge bench.', hotTub: 'Slid into the hot tub. Lovely and warm.', dinette: 'Sat down at the dinette by the window.',
        helmSeat: 'Took the indoor helm. Close the shutters here if the weather gets rough.', aftBench: 'Settled into the aft deck sofa.', patioLounge: 'Settled into the aft deck lounge.',
        foreSofaP: 'Settled into the foredeck lounge.', foreSofaS: 'Settled into the foredeck lounge.', sunPad: 'Stretched out on the bow sun pad.', suiteSofa: 'Settled into the grand suite lounge.',
        cinemaSofa: 'Settled in for a film.', nookBench: 'Curled up in the reading nook.',
      }[pose] || 'Settled into the saloon sofa.') + ' Press E or W A S D to get up.',
      'info'
    );
    return;
  }
  if (it.type === 'roof_bbq') {
    const lit = interior.toggleBBQ();
    sound.playUI();
    addLog(lit ? 'Lit the roof BBQ — warm coals glowing.' : 'Put out the roof BBQ.', 'info');
    return;
  }
  if (it.type === 'roof_side_up') {
    player.climbToRoofFromOutside();
    addLog('Climbed the side ladder up to the roof deck.', 'info');
    return;
  }
  if (it.type === 'roof_side_down') {
    if (player.climbDownSideLadder(world.activeTheme)) addLog('Climbed down the side ladder.', 'info');
    else addLog(tank.floating ? 'Not at sea! Wait until you are back on land.' : 'Stop the tank before climbing down.', 'warn');
    return;
  }
  if (it.type === 'seat') {
    player.startRest('seat');
    sound.playUI();
    addLog("Sat down on the driver's sofa. Press E or W A S D to stand up.", 'info');
    return;
  }
  if (it.type === 'dog_bowl') {
    if (survival.feedDog()) sound.playDogBark(0, 1);
    return;
  }
  if (it.type === 'toilet') {
    survival.useToilet();
    sound.playUI();
    return;
  }
  if (it.type === 'shower') {
    if (survival.takeShower()) {
      interior.triggerShowerSteam();
      sound.playShowerSteam();
    }
    return;
  }
  if (it.type === 'bath') {
    if (survival.takeBath()) {
      player.startRest('bath');
      sound.playShowerSteam();
    }
    return;
  }
  if (it.type === 'planter') {
    if (survival.interactPlanter(it.data.index)) sound.playUI();
    return;
  }
  if (it.type === 'turret') {
    player.enterTurret();
    return;
  }
  if (it.type === 'eat') {
    if (survival.eat()) sound.playUI();
    return;
  }
  if (it.type === 'provisions_food') {
    const inv = state.inventory;
    if (inv.food < 32) {
      inv.food = Math.min(32, inv.food + 4);
      sound.playUI();
      addLog(`Restocked +4 Food Tins from the ${isSloop() ? 'stores' : 'chest freezer'} (${inv.food} tins).`, 'info');
    } else if (survival.eat()) {
      sound.playUI();
    }
    return;
  }
  if (it.type === 'provisions_water') {
    const inv = state.inventory;
    if (inv.water < 95) {
      inv.water = Math.min(100, inv.water + 25);
      player.triggerInteractHand('mug');
      sound.playDrink();
      addLog(`Drew +25 L fresh water from the reserve tank (${Math.round(inv.water)} L).`, 'info');
    } else if (survival.drink()) {
      player.triggerInteractHand('mug');
      sound.playDrink();
    }
    return;
  }
  if (it.type === 'provisions_parts') {
    const inv = state.inventory;
    if (inv.parts < 20) {
      inv.parts = Math.min(20, inv.parts + 2);
      player.triggerInteractHand('tool');
      sound.playLadderClank();
      addLog(`Took +2 Spare Parts from the provisions store (${inv.parts} parts).`, 'info');
    } else {
      addLog('Spare parts stores are already full (20).', 'info');
    }
    return;
  }
  if (it.type === 'provisions_meds') {
    const inv = state.inventory;
    if (inv.meds < 10) {
      inv.meds = Math.min(10, inv.meds + 1);
      sound.playUI();
      addLog(`Restocked +1 Medkit from the first-aid cabinet (${inv.meds} meds).`, 'info');
    } else if (survival.useMedkit()) {
      sound.playUI();
    }
    return;
  }
  if (it.type === 'medkit') {
    if (survival.useMedkit()) sound.playUI();
    return;
  }
  if (it.type === 'water') {
    if (survival.drink()) {
      player.triggerInteractHand('mug');
      sound.playDrink();
    }
    return;
  }
  if (it.type === 'cook') {
    if (survival.cookMeal()) {
      player.triggerInteractHand('mug');
      sound.playUI();
    }
    return;
  }
  if (it.type === 'workbench') {
    if (survival.craftAtWorkbench()) {
      player.triggerInteractHand('tool');
      sound.playLadderClank();
    }
    return;
  }
  if (it.type === 'suit_rack') {
    survival.toggleSuit();
    sound.playUI();
    return;
  }
  if (it.type === 'radio_tune') {
    events.tuneRadio(state, poiManager.getNextPOI(tank.s));
    return;
  }
  if (it.type === 'cab_radio') {
    music.onUserGesture();
    const res = music.toggleMedia('bridge');
    syncInteriorMediaVisuals(res);
    sound.playUI();
    addLog(res.playing ? `Vintage bridge radio playing: ${res.title}` : 'Vintage bridge radio switched OFF.', 'info');
    updateMediaBar();
    return;
  }
  if (it.type === 'read_book') {
    survival.readBook();
    sound.playUI();
    return;
  }
  if (it.type === 'engine_check') {
    player.triggerInteractHand('tool');
    sound.playLever();
    addLog(`Engine room: twin electric drives ${tank.targetMoving ? 'running smoothly' : 'idling'}, ${(tank.speed * 2.237).toFixed(0)} mph. Power core stable, bilge dry, oil and coolant normal.`, 'info');
    return;
  }
  if (it.type === 'morale_hobby') {
    survival.playHobby();
    sound.playGuitarChord();
    return;
  }
  if (it.type === 'window') {
    const win = it.data;
    if (win.iceLevel > 0.22) {
      interior.scrapeWindowIce(win);
      player.triggerInteractHand('tool');
      sound.playLadderClank();
      addLog(`Scraped freezing rain ice off ${win.name}.`, 'info');
    }
    return;
  }
  if (it.kind === 'loot') {
    it.item.collected = true;
    it.item.mesh.visible = false;
    state.inventory[it.item.key] = (state.inventory[it.item.key] || 0) + it.item.qty;
    state.stats.poisLooted += 1;
    sound.playUI();
    addLog(`Scavenged ${it.item.label} (+${it.item.qty}) from ${it.poi.name}!`, 'info');
    return;
  }
  if (it.kind === 'trader') {
    // Simple friendly barter: trade 1 Spare Part for +3 Food & +12 Ammo, or free gift if low
    if (state.inventory.parts >= 1) {
      state.inventory.parts -= 1;
      state.inventory.food += 3;
      state.inventory.ammo += 12;
      sound.playUI();
      addLog('Bartered with Trader Caravan: -1 Part → +3 Food Tins, +12 Ammo!', 'info');
    } else if (!it.poi.traded) {
      it.poi.traded = true;
      state.inventory.food += 2;
      state.inventory.meds += 1;
      sound.playUI();
      addLog('Trader took pity and shared +2 Food Tins & +1 Medkit.', 'info');
    } else {
      addLog('Trader needs Spare Parts to barter further.', 'warn');
    }
  }
}

function handleFire() {
  if (phase !== 'playing' || statusOpen || helpOpen || mapOpen) return;
  if (player.fireCooldown > 0 || player.reloadTimer > 0) return;

  if (player.mode === 'turret') {
    if (player.turretMag <= 0) {
      handleReload();
      return;
    }
    player.turretMag -= 1;
    player.fireCooldown = 0.16;
    player.triggerRecoil(0.032);
    tank.triggerMuzzleFlash();
    sound.playTurretShot();
    const origin = tank.getTurretEyeWorld(new THREE.Vector3());
    const dir = player.getLookDirectionWorld(new THREE.Vector3());
    const hit = zombies.fireWeapon(origin, dir, 35, 110, state, true);
    if (hit) addLog('Turret hit!', 'info');
  } else if (player.mode === 'outside') {
    if (player.pistolMag <= 0) {
      handleReload();
      return;
    }
    player.pistolMag -= 1;
    player.fireCooldown = 0.34;
    player.triggerRecoil(0.045);
    sound.playPistolShot();
    const origin = player.getEyeWorldPosition(new THREE.Vector3());
    const dir = player.getLookDirectionWorld(new THREE.Vector3());
    zombies.fireWeapon(origin, dir, 30, 55, state, false);
  }
}

function handleReload() {
  if (player.reloadTimer > 0) return;
  if (player.mode === 'turret') {
    const need = player.turretMaxMag - player.turretMag;
    if (need <= 0 || state.inventory.ammo <= 0) return;
    const take = Math.min(need, state.inventory.ammo);
    state.inventory.ammo -= take;
    player.turretMag += take;
    player.reloadTimer = 1.2;
    sound.playLadderClank();
    addLog(`Reloaded roof turret (+${take} rounds).`, 'info');
  } else if (player.mode === 'outside') {
    const need = player.pistolMaxMag - player.pistolMag;
    if (need <= 0 || state.inventory.ammo <= 0) return;
    const take = Math.min(need, state.inventory.ammo);
    state.inventory.ammo -= take;
    player.pistolMag += take;
    player.reloadTimer = 0.9;
    sound.playLadderClank();
    addLog(`Reloaded pistol (+${take} rounds).`, 'info');
  }
}

// Earth journeys need the map data (≈0.4 MB) before the game can start
function whenEarthReady(needed, fn) {
  if (!needed || earth.ready) {
    fn();
    return;
  }
  hud.setLoadingNote && hud.setLoadingNote('Loading the world map…');
  earthReady.then(() => {
    hud.setLoadingNote && hud.setLoadingNote('');
    if (!earth.ready) {
      alert('The world map could not be loaded. Check your connection and reload the page.');
      return;
    }
    fn();
  });
}

const hud = new GameHUD({
  onStartNew: (cfg) => whenEarthReady(cfg.terrain === 'world', () => applyNewConfig(cfg, null)),
  onBoatPreview: (boatType) => applyBoat(boatType),
  onContinue: () => {
    const saved = loadSavedGame();
    if (saved) whenEarthReady(saved.state.config.terrain === 'world', () => applyNewConfig(saved.state.config, saved));
  },
  onGear: () => {
    if (phase !== 'playing') return;
    sound.init();
    setGear((tank.gear + 1) % 3);
  },
  onDismissHelp: () => {
    helpOpen = false;
    sound.init();
    player.requestPointerLock();
  },
  onToggleDrive: () => {
    if (phase !== 'playing') return;
    sound.init();
    tank.toggleDrive();
    sound.playLever();
    addLog(tank.targetMoving ? `Tank driving at ${gearWord()}.` : 'Tank STOPPED.', 'info');
  },
  onCycleSpeed: () => {
    gameSpeed = gameSpeed === 1 ? 2 : gameSpeed === 2 ? 4 : 1;
    hud.setSpeedBadge(gameSpeed);
    sound.playUI();
  },
  onTogglePause: () => {
    if (phase === 'playing') {
      phase = 'paused';
      player.exitPointerLock();
      hud.setPauseVisible(true);
    } else if (phase === 'paused') {
      phase = 'playing';
      hud.setPauseVisible(false);
    }
  },
  onToggleStatus: () => {
    if (phase !== 'playing') return;
    statusOpen = !statusOpen;
    if (statusOpen) player.exitPointerLock();
    hud.setStatusVisible(statusOpen, state, interior);
  },
  onSaveNow: () => {
    saveGame(state, tank, interior, player, weather, saveExtras());
    if (cloud.connected) {
      cloud.push().then((ok) => addLog(ok ? 'Game saved on this device and to Google.' : 'Saved on this device. Google save failed, will retry.', 'info'));
    } else addLog('Game saved on this device.', 'info');
    sound.playUI();
  },
  onQuitToSetup: () => {
    saveGame(state, tank, interior, player, weather, saveExtras());
    cloud.push();
    phase = 'setup';
    statusOpen = false;
    player.exitPointerLock();
    hudReady = true;
    hud.showSetup(hasSavedGame());
    showMainMenu();
    hud.syncGraphicsControls(pipeline.quality, pipeline.postFxEnabled, pipeline.shadowsEnabled, pipeline.renderScale);
  },
  onQuickEat: () => {
    if (survival.eat()) {
      sound.playUI();
      hud.setStatusVisible(true, state, interior);
    }
  },
  onQuickMed: () => {
    if (survival.useMedkit()) {
      sound.playUI();
      hud.setStatusVisible(true, state, interior);
    }
  },
  onCallDog: () => {
    dog.callToPlayer(player);
    addLog(`Called ${state.config.dogName}.`, 'info');
  },
  onSettingChange: (key, val) => {
    if (key === 'sensitivity') player.sensitivity = 0.0022 * val;
    else if (key === 'fov') {
      player.baseFov = val;
      if (player.mode !== 'turret') {
        camera.fov = val;
        camera.updateProjectionMatrix();
      }
    } else if (key === 'graphics') {
      applyGraphicsQuality(val);
    } else if (key === 'filter') {
      pipeline.setFilter(val);
    } else if (key === 'postFx') {
      pipeline.setPostFx(val);
    } else if (key === 'shadows') {
      pipeline.setShadows(val);
      world.setShadows(val);
      interior.setInteriorShadows(val && (pipeline.quality === 'high' || pipeline.quality === 'ultra'));
    } else if (key === 'renderScale') {
      pipeline.setRenderScale(val);
    } else if (key === 'adaptiveRes') {
      pipeline.setAdaptiveResolution(val);
    } else if (key === 'volume') {
      sound.setVolume(val);
    } else if (key === 'volWeather') {
      sound.setCategoryVolume('weather', val);
    } else if (key === 'volVehicle') {
      sound.setCategoryVolume('vehicle', val);
    } else if (key === 'volEffects') {
      sound.setCategoryVolume('effects', val);
    } else if (key === 'musicOn') {
      music.setBgmEnabled(val);
      updateMediaBar();
    } else if (key === 'volMusic') {
      music.setBgmVolume(val);
    } else if (key === 'volTv') {
      music.setTvVolume(val);
    } else if (key === 'volRadio') {
      music.setRadioVolume(val);
    } else if (key === 'muffle') {
      sound.setMuffleIntensity(val);
    } else if (key === 'speed') {
      gameSpeed = val;
      hud.setSpeedBadge(gameSpeed);
    }
  },
  onTouchMove: (x, y) => {
    player.touchMoveX = x;
    player.touchMoveY = y;
  },
  onTouchLook: (dx, dy) => player.applyTouchLook(dx, dy),
  onInteract: () => handleInteract(),
  onJump: () => player.jump(),
  onFire: () => handleFire(),
});

hudReady = true;
earthReady.then(() => {
  if (earth.ready) hud.setCityList(earth.cities);
});
mapUI = new EarthMapUI({
  earth,
  journey,
  getTankS: () => tank.s,
  getSpeedMps: () => tank.speed,
  getGameSpeed: () => gameSpeed,
  getGear: () => tank.gear,
  onSetDestination: (id) => {
    const changed = journey.setDestination(id, tank.s);
    if (changed === null) {
      addLog('No route to that place.', 'warn');
      return;
    }
    world.invalidateChunksFrom(changed);
    const p = earth.cities[id];
    const split = journey.remainingSplit(tank.s);
    if (!tank.targetMoving) tank.toggleDrive();
    sound.playLever();
    addLog(
      `Destination set: ${p.name}, ${p.country} — ${fmtKm(split.land + split.sea)}${split.sea > 1000 ? ` (${fmtKm(split.sea)} afloat)` : ''}. About ${fmtTime(journey.etaSeconds(split, [1.1176, 4.4704, 11.176][tank.gear]))} non-stop at ${gearWord()}.`,
      'info'
    );
  },
  onClearDestination: () => {
    const changed = journey.clearDestination(tank.s);
    if (changed !== null) world.invalidateChunksFrom(changed);
    addLog('Trip cancelled — roaming on the current heading.', 'info');
  },
  onOpen: () => {
    mapOpen = true;
    player.exitPointerLock();
  },
  onClose: () => {
    mapOpen = false;
  },
});
hud.showSetup(hasSavedGame());
hud.syncGraphicsControls(pipeline.quality, pipeline.postFxEnabled, pipeline.shadowsEnabled, pipeline.renderScale, pipeline.adaptiveResEnabled, pipeline.filterName, music.bgmEnabled, music.bgmVolume);
hud.syncAudioVolumes(music.tvVolume, music.radioVolume);
// r28 (owner #6): on-screen media bar buttons - Next track & Stop all audio
document.getElementById('media-next')?.addEventListener('click', () => {
  music.onUserGesture();
  const res = music.nextMedia();
  if (res.playing) syncInteriorMediaVisuals(res);
  updateMediaBar();
});
document.getElementById('media-stop')?.addEventListener('click', () => {
  music.stopAllAudio();
  clearAllMediaVisuals();
  hud.syncGraphicsControls(pipeline.quality, pipeline.postFxEnabled, pipeline.shadowsEnabled, pipeline.renderScale, pipeline.adaptiveResEnabled, pipeline.filterName, music.bgmEnabled, music.bgmVolume);
  updateMediaBar();
});
setInterval(updateMediaBar, 400);

// ---- r12: Google sign-in + cloud save ----
let cloudPushAccum = 0;
const cloud = new CloudSave({
  getLocalRaw: () => getRawSave(),
  setLocalRaw: (raw) => setRawSave(raw),
  preferLocal: () => phase === 'playing' || phase === 'paused',
  onCloudLoaded: () => {
    if (phase === 'setup') document.getElementById('btn-continue-save').classList.toggle('hidden', !hasSavedGame());
  },
  onMessage: (t) => {
    if (phase === 'playing' || phase === 'paused') addLog(t, 'info');
  },
  onSignedIn: () => closeLoginScreen(),
});

// ---- r22: Screen 1 (Login/Sign-Up) -> Screen 2 (Continue Current Journey / Start a New Journey) -> Screen 3 (Setup) ----
const loginScreen = document.getElementById('login-screen');
const menuScreen = document.getElementById('menu-screen');
const btnMenuContinue = document.getElementById('btn-menu-continue');
const menuContinueNote = document.getElementById('menu-continue-note');
const btnMenuNew = document.getElementById('btn-menu-new');
const btnMenuBack = document.getElementById('btn-menu-back');
const btnSetupBack = document.getElementById('btn-setup-back');

function syncMenuContinueState() {
  const canCont = hasSavedGame();
  if (btnMenuContinue) btnMenuContinue.disabled = !canCont;
  if (menuContinueNote) menuContinueNote.textContent = canCont ? 'Resume where you left off' : 'No saved journey yet — start a new voyage below';
  const legacyBtn = document.getElementById('btn-continue-save');
  if (legacyBtn) legacyBtn.classList.toggle('hidden', !canCont);
}

function showMainMenu() {
  if (loginScreen) loginScreen.classList.add('hidden');
  hud.setupScreen.classList.add('hidden');
  syncMenuContinueState();
  if (menuScreen) menuScreen.classList.remove('hidden');
}

function closeLoginScreen() {
  if (loginScreen) loginScreen.classList.add('hidden');
  if (phase === 'setup') showMainMenu();
}

if (btnMenuContinue) {
  btnMenuContinue.addEventListener('click', () => {
    if (!hasSavedGame()) return;
    hud.enterFullscreen();
    const saved = loadSavedGame();
    if (saved) whenEarthReady(saved.state.config.terrain === 'world', () => applyNewConfig(saved.state.config, saved));
  });
}
if (btnMenuNew) {
  btnMenuNew.addEventListener('click', () => {
    if (menuScreen) menuScreen.classList.add('hidden');
    hud.showSetup(hasSavedGame());
  });
}
if (btnMenuBack) {
  btnMenuBack.addEventListener('click', () => {
    if (menuScreen) menuScreen.classList.add('hidden');
    if (loginScreen) loginScreen.classList.remove('hidden');
  });
}
if (btnSetupBack) {
  btnSetupBack.addEventListener('click', () => {
    showMainMenu();
  });
}

if (loginScreen) {
  document.getElementById('btn-login-skip').addEventListener('click', closeLoginScreen);
  if (cloud.connected) {
    showMainMenu();
  } else {
    hud.setupScreen.classList.add('hidden');
    if (menuScreen) menuScreen.classList.add('hidden');
    loginScreen.classList.remove('hidden');
  }
}

// ---- r12: World panel (MORE → Weather · Time · Place) ----
function relocateTo(cityId) {
  if (state.config.terrain !== 'world' || !earth.ready) return 'Moving to a city needs the Real Earth Journey.';
  if (player.mode !== 'inside') return 'Get back inside IRONHEARTH first.';
  journey.start(cityId, tank.s);
  tank.sOffset = journey.offset;
  const theme = journey.themeAtS(tank.s);
  world.activeTheme = theme;
  state.activeTerrain = theme;
  world.clearChunks();
  poiManager.reset(tank.s);
  zombies.reset();
  seaLife.reset();
  islands.reset();
  lastAfloat = null;
  earthTempTimer = 0;
  weather.syncSnowForTheme(theme);
  if (weather.mode === 'dynamic') weather.setWeather(pickDynamicWeatherForTerrain(theme));
  const c = earth.cities[cityId];
  addLog(`IRONHEARTH is now in ${c.name}, ${c.country}. Press M to pick a destination.`, 'info');
  saveGame(state, tank, interior, player, weather, saveExtras());
  return true;
}
const worldPanel = new WorldPanel({
  getInfo: () => {
    const h = mapUI && state.config.terrain === 'world' ? mapUI.describeHere() : null;
    return {
      worldMode: state.config.terrain === 'world',
      weatherMode: weather.mode,
      weather: weather.current,
      seaState: state.config.seaState || 'auto',
      dayFraction: state.dayFraction,
      terrain: state.config.terrain,
      where: h ? h.where : '',
    };
  },
  setWeather: (type) => {
    weather.mode = type;
    state.config.weather = type;
    if (weather._nextExtremeDelay) {
      weather.extremeScheduleTimer = weather._nextExtremeDelay();
      weather.warningSent = false;
      weather.pendingExtreme = null;
    }
    weather.setWeather(
      type === 'dynamic' ? pickDynamicWeatherForTerrain(world.activeTheme, weather.current) : type,
      type === 'dynamic' ? null : 'peak',
      { duration: 5 }
    );
    if (type === 'hurricane') weather.setExtremePhase?.('peak', weather.configuredHurricaneCat, { duration: 5 });
    addLog(`Weather changed: ${type === 'dynamic' ? 'dynamic (follows the land)' : type.replace(/_/g, ' ')}.`, 'info');
  },
  setSeaState: (ss) => {
    state.config.seaState = SEA_STATES[ss] ? ss : 'auto';
    updateOcean(0.016, true);
    addLog(`Sea state set to ${SEA_STATES[state.config.seaState].label}.`, 'info');
  },
  setTime: (frac) => {
    state.dayFraction = Math.max(0, Math.min(0.999, frac));
  },
  searchCities: (q) => (earth.ready ? earth.searchCities(q, 8) : []),
  relocate: (id) => relocateTo(id),
  setTerrain: (t) => {
    if (player.mode !== 'inside') return 'Get back inside IRONHEARTH first.';
    state.config.terrain = t;
    route.themeAt = null;
    const theme = t === 'mixed' ? world.getThemeAtS(tank.s) : t;
    state.activeTerrain = theme;
    world.config.terrain = t;
    world.activeTheme = theme;
    world.clearChunks();
    poiManager.reset(tank.s);
    weather.syncSnowForTheme(theme);
    if (weather.mode === 'dynamic') weather.setWeather(pickDynamicWeatherForTerrain(theme));
    return null;
  },
  onOpen: () => player.exitPointerLock(),
});
function toggleWorldPanel() {
  if (phase !== 'playing') return;
  sound.playUI();
  worldPanel.toggle();
}
document.getElementById('btn-world')?.addEventListener('click', toggleWorldPanel);
document.getElementById('touch-world')?.addEventListener('click', () => {
  document.getElementById('touch-tray')?.classList.add('hidden');
  document.body.classList.remove('tray-open');
  toggleWorldPanel();
});

// Global keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;

  if (e.code === 'Escape' && mapOpen) {
    mapUI.closeMap();
    return;
  }
  if (worldPanel.open && (e.code === 'Escape' || e.code === 'KeyO')) {
    worldPanel.hide();
    return;
  }
  if (e.code === 'KeyO' && phase === 'playing' && !helpOpen && !statusOpen && !mapOpen) {
    toggleWorldPanel();
    return;
  }
  if (e.code === 'KeyM' && !e.shiftKey && phase === 'playing' && !helpOpen && !statusOpen) {
    if (mapUI.enabled) {
      sound.playUI();
      mapUI.toggle();
    } else {
      addLog('The world map is available in "Real Earth Journey" terrain (choose it on the start screen).', 'info');
    }
    return;
  }
  if (e.code === 'Escape') {
    if (helpOpen) {
      helpOpen = false;
      hud.helpOverlay.classList.add('hidden');
      return;
    }
    if (statusOpen) {
      statusOpen = false;
      hud.setStatusVisible(false);
      return;
    }
    if (phase === 'playing') {
      phase = 'paused';
      player.exitPointerLock();
      hud.setPauseVisible(true);
    } else if (phase === 'paused') {
      phase = 'playing';
      hud.setPauseVisible(false);
    }
    return;
  }

  if (phase !== 'playing') return;

  if (e.code === 'Tab') {
    e.preventDefault();
    statusOpen = !statusOpen;
    if (statusOpen) player.exitPointerLock();
    hud.setStatusVisible(statusOpen, state, interior);
    return;
  }

  if (helpOpen || statusOpen || mapOpen) return;

  if (e.code === 'KeyP') {
    fpsVisible = !fpsVisible;
    hud.setFpsCounter(fpsVisible, currentFps, pipeline.quality);
    return;
  }

  if (e.code === 'KeyM' && e.shiftKey) {
    audioDebugVisible = !audioDebugVisible;
    hud.setAudioDebug(audioDebugVisible, sound.getDebugState());
    return;
  }

  if (e.code === 'KeyK') {
    sound.init();
    const on = tank.toggleAirSuspension();
    sound.playUI();
    addLog(
      on
        ? 'Air suspension ON — smooth ride (K to turn off).'
        : 'Air suspension OFF — you will feel every bump (K to turn on).',
      'info'
    );
    return;
  }

  if (e.code === 'KeyU') {
    sound.init();
    const folded = tank.toggleSolarFold();
    sound.playLadderClank();
    addLog(folded ? 'Roof Solar Panels FOLDED for storm protection.' : 'Roof Solar Panels set to auto-deploy when stopped.', 'info');
    return;
  }

  if (e.code === 'KeyE') {
    handleInteract();
  } else if (e.code === 'KeyV' && phase === 'playing') {
    player.chaseView = !player.chaseView;
    sound.playUI();
    addLog(player.chaseView ? 'Outside view of IRONHEARTH (mouse = orbit, wheel = zoom, V = back to first person).' : 'Back to first-person view.', 'info');
  } else if (e.code === 'KeyZ' && player.rest && player.rest.kind.startsWith('bed')) {
    survival.sleep();
    sound.playUI();
  } else if (e.code === 'KeyJ') {
    const on = sound.toggleBark();
    addLog(on ? `${state.config.dogName}'s barking ON (J to mute).` : `${state.config.dogName}'s barking OFF (J to turn back on).`, 'info');
  } else if (e.code === 'KeyN' && player.mode === 'inside') {
    sound.init();
    sound.playUI();
    if (e.shiftKey) {
      const on = interior.toggleAllLights();
      addLog(on ? 'All cabin lights switched ON.' : 'All cabin lights switched OFF.', 'info');
    } else {
      const r = interior.toggleNearestLight(player.floorLevel, player.localPos.z, player.localPos.x);
      if (r) addLog(`${r.name} light switched ${r.on ? 'ON' : 'OFF'}. (N = this room, Shift+N = all lights)`, 'info');
    }
  } else if ((e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') && phase === 'playing') {
    sound.init();
    setGear(Number(e.code.slice(5)) - 1);
  } else if (e.code === 'KeyF') {
    sound.init();
    tank.toggleDrive();
    sound.playLever();
    addLog(tank.targetMoving ? `Tank driving at ${gearWord()}.` : 'Tank STOPPED.', 'info');
  } else if (e.code === 'KeyQ') {
    dog.callToPlayer(player);
    addLog(`Called ${state.config.dogName}.`, 'info');
  } else if (e.code === 'KeyR') {
    handleReload();
  } else if (e.code === 'KeyL') {
    sound.init();
    const on = tank.toggleSearchlight();
    sound.playUI();
    addLog(on ? 'Roof Searchlight ON.' : 'Roof Searchlight OFF.', 'info');
  } else if (e.code === 'KeyB') {
    sound.init();
    const closed = interior.toggleShutters();
    sound.playShutterSlam();
    addLog(closed ? 'Steel Blast Shutters SLAMMED DOWN (Windows protected).' : 'Blast Shutters raised.', closed ? 'warn' : 'info');
  } else if (e.code === 'KeyG') {
    sound.init();
    if ((state.inventory.smokeGrenades || 0) > 0) {
      state.inventory.smokeGrenades -= 1;
      tank.triggerSmokeScreen();
      sound.playSmokeLaunch();
      addLog(`Fired Smoke Grenade! Zombies scattering (${state.inventory.smokeGrenades} left).`, 'info');
    } else {
      addLog('No Smoke Grenades left! Scavenge POIs for more.', 'warn');
    }
  }
});

// Canvas click: lock mouse or fire weapon
canvas.addEventListener('mousedown', (e) => {
  if (phase !== 'playing' || statusOpen || helpOpen || mapOpen) return;
  sound.init();
  if (e.button === 0) {
    if (player.mode === 'turret' || player.mode === 'outside') {
      handleFire();
    }
    if (!player.pointerLocked && !isSmallScreen) {
      player.requestPointerLock();
    }
  }
});

// ---- Third-person outside view of the tank (V), works while the survivor stays inside ----
const _chaseSavedPos = new THREE.Vector3();
const _chaseSavedQuat = new THREE.Quaternion();
const _chaseCamLocal = new THREE.Vector3();
const _chaseLook = new THREE.Vector3();
function renderChaseView() {
  const parent = camera.parent;
  _chaseSavedPos.copy(camera.position);
  _chaseSavedQuat.copy(camera.quaternion);
  const savedFov = camera.fov;
  scene.add(camera);
  tank.group.updateMatrixWorld();
  const cp = Math.cos(player.chasePitch);
  _chaseCamLocal.set(
    Math.sin(player.chaseYaw) * cp * player.chaseDist,
    (isSloop() ? 2.4 : 3.2) + Math.sin(player.chasePitch) * player.chaseDist,
    Math.cos(player.chaseYaw) * cp * player.chaseDist
  );
  tank.group.localToWorld(_chaseCamLocal);
  let gy = route.getHeight(_chaseCamLocal.x, _chaseCamLocal.z, world.activeTheme);
  if (ocean.visible > 0.05) gy = Math.max(gy, ocean.sample(_chaseCamLocal.x, _chaseCamLocal.z).y + 1.2);
  if (_chaseCamLocal.y < gy + 0.8) _chaseCamLocal.y = gy + 0.8;
  camera.position.copy(_chaseCamLocal);
  _chaseLook.set(0, isKetch() ? 1.4 + player.chaseDist * 0.19 : isSloop() ? 1.6 + player.chaseDist * 0.2 : 3.2, -0.4); // the sloop's mast is 24 m tall, so look higher the further away you are
  tank.group.localToWorld(_chaseLook);
  camera.lookAt(_chaseLook);
  camera.fov = 60;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  pipeline.render();
  if (parent) parent.add(camera);
  camera.position.copy(_chaseSavedPos);
  camera.quaternion.copy(_chaseSavedQuat);
  camera.fov = savedFov;
  camera.updateProjectionMatrix();
}
window.addEventListener('wheel', (e) => {
  if (!player.chaseView) return;
  player.chaseDist = THREE.MathUtils.clamp(player.chaseDist + Math.sign(e.deltaY) * 1.8, isKetch() ? 5 : isSloop() ? 7 : 12, 52);
}, { passive: true });

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  pipeline.onResize();
});

window.addEventListener('pagehide', () => {
  if (phase === 'playing' || phase === 'paused') {
    saveGame(state, tank, interior, player, weather, saveExtras());
    cloud.push(true);
  }
});
// Phones rarely fire pagehide: save whenever the tab is hidden so the trip carries on correctly
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && (phase === 'playing' || phase === 'paused')) {
    saveGame(state, tank, interior, player, weather, saveExtras());
    cloud.push(true);
  }
});

// Expose inspection / QA helper for automated browser verification
window.__IRONHEARTH__ = {
  _debugRefs: () => ({ scene, camera, THREE }),
  _ocean: () => ocean,
  _interior: () => interior,
  _player: () => player,
  _pipeline: () => pipeline,
  _music: () => music,
  _seaLife: () => seaLife,
  _islands: () => islands,
  _world: () => world,
  _isPleasantWeather: () => isPleasantWeather(weather),
  _mediaLocalPos: () => MEDIA_LOCAL_POS,
  updateMediaBar: () => updateMediaBar(),
  setFilter: (name) => {
    const f = pipeline.setFilter(name);
    hud.syncGraphicsControls(pipeline.quality, pipeline.postFxEnabled, pipeline.shadowsEnabled, pipeline.renderScale, pipeline.adaptiveResEnabled, f, music.bgmEnabled, music.bgmVolume);
    return f;
  },
  setSeaState: (ss) => {
    state.config.seaState = SEA_STATES[ss] ? ss : 'auto';
    updateOcean(0.016, true);
    return state.config.seaState;
  },
  spawnMonster: (kind) => seaLife.spawnMonster(kind, tank.group.position, _ocFwd),
  enterSwimming: () => player.enterSwimming(),
  exitSwimming: () => player.exitSwimming(),
  setRoomLight: (roomId, on) => interior.setRoomLight(roomId, on),
  _zombies: () => zombies,
  _journey: () => journey,
  _earth: () => earth,
  setGear: (g) => setGear(g, true),
  _mapUI: () => mapUI,
  _tankObj: () => tank,
  _tank: () => tank,
  getState: () => ({
    phase,
    speedMph: tank.getSpeedMph(),
    moving: tank.targetMoving,
    miles: tank.getMiles(),
    day: state.day,
    dayFraction: state.dayFraction,
    room: player.getRoomName(),
    mode: player.mode,
    floorLevel: player.floorLevel,
    localPos: player.localPos.toArray(),
    needs: { ...state.needs },
    inventory: { ...state.inventory },
    zombiesAlive: zombies.zombies.filter((z) => z.alive).length,
    fps: Math.round(currentFps),
    gameSpeed,
  }),
  setGameSpeed: (s) => {
    gameSpeed = s;
    hud.setSpeedBadge(s);
  },
  dismissHelp: () => {
    helpOpen = false;
    hud.helpOverlay.classList.add('hidden');
  },
  teleportInterior: (x, y, z, floorLevel, yaw = 0, pitch = -0.05) => {
    player.mode = 'inside';
    player.pistolMesh.visible = false;
    tank.group.add(player.rig);
    player.floorLevel = floorLevel;
    player.localPos.set(x, y === null ? floorYAt(x, z, floorLevel) : y, z);
    player.yaw = yaw;
    player.pitch = pitch;
  },
  setDoorOpen: (name, open) => {
    const aliases = { toilet: 'door_wetroom', shower: 'door_wetroom', wet_room: 'door_wetroom', bedroom: 'door_bedroom', suite: 'door_suite', engine: 'door_engine', cinema: 'door_cinema', foredeck: 'door_foredeck', storage: 'door_storage', cockpit: 'door_cockpit', bridge_hatch: 'door_bridge_hatch', hatch: 'door_bridge_hatch', swim_gate: 'door_swim_gate' };
    const mapped = aliases[name] || name;
    const d = interior.doors[mapped];
    if (!d) return false;
    if (d.requireStopped && open && !tank.isStopped()) return false;
    d.open = !!open;
    if (d.kind === 'hinged') {
      d.k = d.open ? 1 : 0;
      d.curRot = d.open ? d.rotOpen : d.rotClosed;
      d.pivot.rotation.y = d.curRot;
    } else if (d.kind === 'hatch') {
      d.k = d.open ? 1 : 0;
      d.curRot = d.open ? d.rotOpen : d.rotClosed;
      d.pivot.rotation.z = d.curRot;
    } else if (d.kind === 'slide') {
      d.k = d.open ? 1 : 0;
      d.curX = d.open ? d.xOpen : d.xClosed;
      d.mesh.position.x = d.curX;
    }
    else if (d.kind === 'companion') d.k = d.open ? 1 : 0;
    if (d.collider) d.collider.active = !d.open;
    if (d.stop) d.stop.active = !d.open;
    return true;
  },
  setAllLights: (on) => interior.setAllLights(on),
  placeDog: (x, y, z, yaw = 0, behavior = 'sit') => {
    dog.placeForShot(x, y === null ? LOWER_FLOOR_Y : y, z, yaw, behavior);
  },
  clearZombies: () => zombies.reset(),
  _worldPanel: () => worldPanel,
  _weather: () => weather,
  _cloud: () => cloud,
  _earth: () => earth,
  _mapUI: () => mapUI,
  _dog: () => dog,
  _hud: () => hud,
  relocateTo: (name) => { const c = earth.findCity(name); return c ? relocateTo(c.id) : 'no city'; },
  setDayTime: (dayFraction, weatherType = null) => {
    state.dayFraction = dayFraction;
    if (weatherType) weather.setWeather(weatherType);
    world.update(0.016, tank.group.position, tank.s, state.dayFraction, weather, false);
    updateOcean(0.016, true);
  },
  setTerrainAndWeather: (terrainType, weatherType = 'clear') => {
    state.config.terrain = terrainType;
    route.themeAt = terrainType === 'world' ? (s) => journey.routeThemeAtS(Math.max(0, s)) : null;
    if (mapUI) mapUI.setEnabled(terrainType === 'world');
    if (terrainType === 'world') terrainType = journey.themeAtS(tank.s);
    state.activeTerrain = terrainType;
    world.config.terrain = state.config.terrain;
    world.activeTheme = terrainType;
    world.clearChunks();
    weather.mode = weatherType;
    weather.setWeather(weatherType);
    weather.syncSnowForTheme(terrainType);
  },
  setShutters: (closed) => {
    interior.shuttersClosed = !!closed;
    interior.shutterProgress = closed ? 1 : 0;
  },
  toggleSearchlight: () => tank.toggleSearchlight(),
  triggerSmoke: () => tank.triggerSmokeScreen(),
  setExteriorCamera: (lx, ly, lz, lookY = 2.6, keepMoving = false) => {
    if (!keepMoving) {
      tank.setMoving(false);
      tank.speed = 0;
    } else {
      tank.setMoving(true);
      tank.speed = 1.1176;
    }
    player.mode = 'outside';
    player.pistolMesh.visible = false;
    scene.add(player.rig);
    tank.group.updateMatrixWorld(true);
    const viewWorld = new THREE.Vector3(lx, ly, lz);
    tank.group.localToWorld(viewWorld);
    const gy = route.getHeight(viewWorld.x, viewWorld.z, world.activeTheme);
    viewWorld.y = Math.max(gy, viewWorld.y);
    player.worldPos.copy(viewWorld);
    const targetWorld = new THREE.Vector3(0, lookY, 0.2);
    tank.group.localToWorld(targetWorld);
    const dx = targetWorld.x - viewWorld.x;
    const dy = targetWorld.y - (viewWorld.y + 1.48);
    const dz = targetWorld.z - viewWorld.z;
    const horiz = Math.hypot(dx, dz) || 1;
    player.yaw = Math.atan2(-dx, -dz);
    player.pitch = Math.atan2(dy, horiz);
  },
  enterTurret: () => player.enterTurret(),
  leaveTurret: () => player.leaveTurret(),
  spawnZombiesAhead: (n = 6) => zombies.spawnWaveForView(tank, world.activeTheme, n),
  fireTurret: () => handleFire(),
  goOutsideLookingAtTank: () => {
    tank.setMoving(false);
    tank.speed = 0;
    player.exitToOutside(world.activeTheme);
    // Position player at a scenic front-three-quarter angle looking back at the giant polar tank!
    const viewLocal = new THREE.Vector3(7.5, 0, -9.5);
    const viewWorld = viewLocal.clone();
    tank.group.localToWorld(viewWorld);
    viewWorld.y = route.getHeight(viewWorld.x, viewWorld.z, world.activeTheme);
    player.worldPos.copy(viewWorld);
    const tankCenter = tank.group.position.clone().add(new THREE.Vector3(0, 3.0, 0));
    const dx = tankCenter.x - viewWorld.x;
    const dz = tankCenter.z - viewWorld.z;
    player.yaw = Math.atan2(-dx, -dz);
    player.pitch = 0.08;
    player.pistolMesh.visible = false;
  },
  setNightAurora: () => {
    state.dayFraction = 0.02; // midnight
    weather.setWeather('clear');
  },
  setBlizzard: () => {
    weather.setWeather('blizzard');
  },
  toggleDrive: () => tank.toggleDrive(),
  setGraphicsQuality: (q) => applyGraphicsQuality(q),
  setPostFx: (v) => pipeline.setPostFx(v),
  setShadows: (v) => {
    pipeline.setShadows(v);
    world.setShadows(v);
    interior.setInteriorShadows(v && pipeline.quality !== 'low');
  },
  setRenderScale: (s) => pipeline.setRenderScale(s),
  setAdaptiveResolution: (v) => pipeline.setAdaptiveResolution(v),
  setPauseVisible: (v) => {
    phase = v ? 'paused' : 'playing';
    hud.setPauseVisible(!!v);
  },
  setFpsVisible: (v) => {
    fpsVisible = !!v;
    hud.setFpsCounter(fpsVisible, currentFps, pipeline.quality);
  },
  setAudioDebugVisible: (v) => {
    audioDebugVisible = !!v;
    hud.setAudioDebug(audioDebugVisible, sound.getDebugState());
  },
  setExtremeWeather: (type, phaseName = 'peak', cat = 5) => {
    weather.mode = type;
    weather.configuredHurricaneCat = cat;
    weather.setWeather(type, phaseName);
    if (type === 'hurricane') {
      weather.setExtremePhase(phaseName, cat);
    }
  },
  setWindowIce: (level = 0.9) => {
    interior.setAllWindowsIce(level);
  },
  getAudioDebug: () => sound.getDebugState(),
  getPerfInfo: () => {
    let activePointSpotLights = 0;
    scene.traverse((o) => {
      if (o.visible && (o.isPointLight || o.isSpotLight) && o.intensity > 0.01) {
        activePointSpotLights++;
      }
    });
    return {
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      points: renderer.info.render.points,
      lines: renderer.info.render.lines,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      programs: renderer.info.programs ? renderer.info.programs.length : 0,
      activePointSpotLights,
      fps: Math.round(currentFps),
      quality: pipeline.quality,
      renderScale: pipeline.renderScale,
      adaptiveRes: pipeline.adaptiveResEnabled,
      pixelRatio: renderer.getPixelRatio(),
      timingsMs: { ..._perfTimings },
    };
  },
  measureAudioZones: () => {
    sound.init();
    const scenarios = [
      { label: 'Outside', zone: 'outside', nearWindowDist: 10, brokenWindowInRoom: false, rearHatchOpen: false, shuttersClosed: false },
      { label: 'Driving Room', zone: 'driving_room', nearWindowDist: 1.0, brokenWindowInRoom: false, rearHatchOpen: false, shuttersClosed: false },
      { label: 'Driving Room (Shutters)', zone: 'driving_room', nearWindowDist: 1.0, brokenWindowInRoom: false, rearHatchOpen: false, shuttersClosed: true },
      { label: 'Bedroom', zone: 'bedroom', nearWindowDist: 1.8, brokenWindowInRoom: false, rearHatchOpen: false, shuttersClosed: false },
      { label: 'Lower Floor', zone: 'lower_floor', nearWindowDist: 3.5, brokenWindowInRoom: false, rearHatchOpen: false, shuttersClosed: false },
      { label: 'Bump Space', zone: 'bump_space', nearWindowDist: 4.0, brokenWindowInRoom: false, rearHatchOpen: false, shuttersClosed: false },
      { label: 'Bump Space (Hatch Open)', zone: 'bump_space', nearWindowDist: 4.0, brokenWindowInRoom: false, rearHatchOpen: true, shuttersClosed: false },
      { label: 'Upper Floor', zone: 'upper_floor', nearWindowDist: 2.8, brokenWindowInRoom: false, rearHatchOpen: false, shuttersClosed: false },
      { label: 'Greenhouse Pod', zone: 'greenhouse_pod', nearWindowDist: 0.7, brokenWindowInRoom: false, rearHatchOpen: false, shuttersClosed: false },
      { label: 'Gun Control', zone: 'gun_control', nearWindowDist: 1.2, brokenWindowInRoom: false, rearHatchOpen: false, shuttersClosed: false },
      { label: 'Turret Seat', zone: 'turret', nearWindowDist: 2.0, brokenWindowInRoom: false, rearHatchOpen: false, shuttersClosed: false },
    ];
    const rows = scenarios.map((sc) => {
      const m = sound.computeLocationMix(sc);
      return {
        zone: sc.label,
        outsideBus: Number(m.outsideGain.toFixed(2)),
        cutoffHz: Math.round(m.outsideCutoffHz),
        interiorBus: Number(m.interiorGain.toFixed(2)),
        roofRain: Number(m.roofRainMult.toFixed(2)),
        windowRain: Number(m.windowRainMult.toFixed(2)),
        engineOut: Number(m.engineOutsideMult.toFixed(2)),
        engineIn: Number(m.engineInsideMult.toFixed(2)),
      };
    });
    console.log('[IRONHEARTH AUDIO GAINS]', JSON.stringify(rows));
    return rows;
  },
};

// Main 60fps loop
let lastTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const rawDt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  fpsFrames++;
  fpsAccum += rawDt;
  if (fpsAccum >= 0.5) {
    currentFps = fpsFrames / fpsAccum;
    fpsFrames = 0;
    fpsAccum = 0;
  }

  const paused = phase === 'paused' || phase === 'gameover';
  const simDt = paused ? 0 : rawDt * (phase === 'playing' ? gameSpeed : 1);

  if (phase === 'setup') {
    if (lastInsideFlag !== false) {
      lastInsideFlag = false;
      world.setInsideMode(false);
      weather.setInsideMode(false);
      tank.setInsideMode(false);
      interior.setInsideMode(false);
      world.isOnBridge = false;
      if (interior.setLowerDeckVisible) interior.setLowerDeckVisible(false);
      if (tank.setExteriorSeal) tank.setExteriorSeal(true);
    }
    // Live scenic ocean sailing preview behind the setup modal!
    tank.update(rawDt, world.activeTheme, weather, state.dayFraction);
    world.update(rawDt, tank.group.position, tank.s, state.dayFraction, weather, false);
    updateOcean(rawDt);
    updateSplash(rawDt);
    weather.update(rawDt, tank.group.position, world.activeTheme);
    // Scenic external chase camera orbiting slowly around the compact boat
    const t = now * 0.00018;
    if (isKetch()) _setupCamLocal.set(Math.sin(t) * 7 + 9, 3.6, -13); else if (isSloop()) _setupCamLocal.set(Math.sin(t) * 12 + 13, 5.2, -20); else _setupCamLocal.set(Math.sin(t) * 14 + 7, 7.4, -19);
    tank.group.localToWorld(_setupCamLocal);
    scene.add(player.rig);
    player.rig.position.copy(_setupCamLocal);
    _setupLookTarget.copy(tank.group.position);
    _setupLookTarget.y += isKetch() ? 4.2 : isSloop() ? 6.5 : 2.8;
    player.rig.lookAt(_setupLookTarget);
    camera.position.set(0, 0, 0);
    camera.rotation.set(0, 0, 0);
    pipeline.update(rawDt, world.activeTheme, false, state.dayFraction, weather.lightningFlash || 0, 0, weather);
    pipeline.render();
    return;
  }

  // Sync interior/exterior culling whenever player moves inside/outside
  const isInsideNow = underCover();
  if (lastInsideFlag !== isInsideNow) {
    lastInsideFlag = isInsideNow;
    world.setInsideMode(isInsideNow);
    weather.setInsideMode(isInsideNow);
    tank.setInsideMode(isInsideNow);
    interior.setInsideMode(isInsideNow);
  }
  world.interiorLampLevel = interior.getLampLevel(); // r14: cabin lamps decide indoor brightness
  world.roomLampLevel = interior.roomLampLevel;
  pipeline.interiorLampLevel = world.interiorLampLevel;
  if (pipeline._reflectFor !== interior) { pipeline._reflectFor = interior; pipeline.collectReflective([tank.group]); }

  if (!paused) {
    const tempC = weather.getTemperatureC(world.activeTheme, state.dayFraction);
    const dayLenSec = (state.config.dayLengthMin || 20) * 60;

    const t0 = performance.now();
    if (state.config.terrain === 'world' && earth.ready) {
      tank.floating = true;
      tank.speedCap = SEA_MPS;
      tank.sOffset = journey.offset;
      zombies.noSpawn = true;
      earthTempTimer -= rawDt;
      if (earthTempTimer <= 0) {
        earthTempTimer = 2;
        const hp = journey.posAt(tank.s, {});
        const cl = journey.classAtS(tank.s);
        let t = 27 - 0.0056 * hp.lat * hp.lat;
        t += [-1, -1, -22, -6, 5, -3, 3, 0, 0, 1, 0, -2, -8, 1, 0][cl] || 0;
        weather.earthBaseC = t;
      }
    } else {
      weather.earthBaseC = null;
      tank.floating = true;
      tank.speedCap = SEA_MPS;
      zombies.noSpawn = true;
      lastAfloat = true;
    }
    tank.update(simDt, world.activeTheme, weather, state.dayFraction);
    world.isOnBridge = onOpenDeck();
    world.update(simDt, tank.group.position, tank.s, state.dayFraction, weather, false);
    updateOcean(simDt);
    seaLife.update(simDt, tank.group.position, _ocFwd, player, state, weather);
    islands.update(simDt, tank.group.position, _ocFwd, weather, state.dayFraction);
    state.activeTerrain = world.activeTheme;
    const t1 = performance.now();
    tank.group.updateMatrixWorld();
    updateAutoLights();
    updateSplash(simDt);
    weather.setHull(tank.group.matrixWorld, CABIN.halfX + 0.05, isSloop() && SL);
    weather.update(rawDt, tank.group.position, world.activeTheme, {
      onLightning: (pos) => {
        sound.playThunder(pos);
        if (weather.isExtremeActive && weather.isExtremeActive()) {
          player.triggerCameraShake(0.06);
        }
      },
      onGeiger: () => sound.playGeigerClick(),
      onHullCreak: () => sound.playHullCreak(),
      onStormWarning: (label) => {
        const msg = `${label} ahead in 2 hours — secure solar panels & blast shutters!`;
        state.lastRadio = msg;
        sound.playRadioStatic();
        addLog(`RADIO ALERT: ${msg}`, 'alert');
      },
      onPhaseChange: (newPhase, wType, cat) => {
        if (newPhase === 'eye') {
          addLog(`Eerie calm... entered the EYE of Category ${cat} Hurricane! Blue sky overhead.`, 'info');
        } else if (newPhase === 'backwall') {
          addLog(`WARNING: Hurricane Cat ${cat} BACK WALL hitting harder!`, 'alert');
          if (!interior.shuttersClosed) {
            interior.shuttersClosed = true;
            sound.playShutterSlam();
            addLog('Blast shutters auto-closed against hurricane back wall!', 'warn');
          }
        } else if (newPhase === 'aftermath') {
          addLog('Storm passing — entering calm aftermath. Armoured hull held firm.', 'info');
        } else if (newPhase === 'peak' && wType === 'tornado_outbreak') {
          sound.playDebrisImpact(tank.group.position, 1.0);
          player.triggerCameraShake(0.22);
          addLog('Tornado funnel grazed IRONHEARTH! Armoured hull and glass held firm!', 'alert');
        }
      },
      onDebrisImpact: (hitPos, cat) => {
        sound.playDebrisImpact(hitPos, 0.65 + cat * 0.1);
        player.triggerCameraShake(0.09 + cat * 0.035);
        if (interior.shuttersClosed) {
          addLog('Flying storm debris hammered the blast shutters.', 'info');
        } else {
          addLog('Flying storm debris slammed the armoured hull and glass!', 'warn');
        }
      },
      onHailImpact: () => {
        sound.playWindowHit();
        player.triggerCameraShake(0.025);
      },
    });
    const t2 = performance.now();
    // Sea-based engine: roadside land POIs disabled at sea
    if (state.config.terrain === 'world') {
      const destBefore = journey.destId;
      const destSBefore = journey.destS;
      const jr = journey.update(tank.s);
      if (jr.arrived && destBefore !== null) {
        if (tank.targetMoving) tank.toggleDrive();
        sound.playLever();
        addLog(`Arrived at ${earth.cities[destBefore].name}, ${earth.cities[destBefore].country}. IRONHEARTH has stopped. (F = drive on, M = new destination)`, 'info');
        world.invalidateChunksFrom(destSBefore - journey.offset);
      }
    }

    const nextPOI = poiManager.getNextPOI(tank.s);
    interior.update(rawDt, tank, state, nextPOI, weather, tempC, state.dayFraction, player);
    const t3 = performance.now();

    player.update(rawDt, world.activeTheme, statusOpen || helpOpen, weather);
    // r28 (owner #7): 3D proximity volume - player eye position vs the active TV/radio source position
    player.rig.updateWorldMatrix(true, false);
    camera.getWorldPosition(_musicListenerPos);
    if (music.mediaPlaying && MEDIA_LOCAL_POS[music.mediaSource]) {
      _musicSourcePos.copy(MEDIA_LOCAL_POS[music.mediaSource]);
      tank.group.localToWorld(_musicSourcePos);
      music.update(rawDt, _musicListenerPos, _musicSourcePos);
    } else {
      music.update(rawDt);
    }
    interior.setRoofHatchOpen(player.isOnRoof());
    dog.update(simDt, player, tank, [], state, world.activeTheme, addLog, weather);
    // Zombies disabled: peaceful ocean voyage with rare sea wildlife only

    survival.update(simDt, tempC, weather, player.mode === 'outside', interior.getBrokenWindowCount(), dayLenSec, tank.solarDeploy > 0.7);
    events.update(simDt, state, world, interior, weather, tank, state.dayFraction);
    const t4 = performance.now();

    // Continuous turret fire while holding LMB
    if (player.mouseDown && player.mode === 'turret' && !statusOpen && !helpOpen) {
      handleFire();
    }

    // Location-aware spatial audio update throttled to 20 Hz (zero per-frame Vector3 allocations)
    audioAccum += rawDt;
    if (audioAccum >= 0.05) {
      audioAccum = 0;
      camera.getWorldPosition(_camPos);
      camera.getWorldDirection(_camFwd);
      camera.getWorldQuaternion(_camQuat);
      _camUp.set(0, 1, 0).applyQuaternion(_camQuat);
      sound.updateSpatialListener(_camPos, _camFwd, _camUp, tank.group.position);
      const audioLoc = interior.getAudioLocationInfo(player, weather, world.activeTheme);
      audioLoc.weatherBlend = weather.getTransitionState ? weather.getTransitionState() : null;
      sound.shutterMuffle = !!interior.shuttersClosed;
      sound.updateAmbient(tank.speed / 4.4704, weather.current, weather.gustStrength, player.mode === 'outside', audioLoc);
    }

    // Compute nearest interactable (check dog first if close)
    const dogInt = player.mode !== 'turret' ? dog.getInteractable(player, state.config.dogName) : null;
    currentInteract =
      player.getNearestInteractable(
        {
          moving: tank.targetMoving,
          stopped: tank.isStopped(),
          dogName: state.config.dogName,
          inventory: state.inventory,
          crops: state.crops,
          equippedSuit: state.equippedSuit,
        },
        poiManager
      ) || dogInt;

    if (mapUI) mapUI.update(rawDt);

    // Update HUD at ~8 Hz (within 5-10 Hz budget) to keep DOM super light
    hudAccum += rawDt;
    if (hudAccum >= 0.125) {
      hudAccum = 0;
      hud.update(state, tank, player, weather, tempC, currentInteract ? currentInteract.prompt : null);
      if (fpsVisible) hud.setFpsCounter(true, currentFps, pipeline.quality);
      if (audioDebugVisible) hud.setAudioDebug(true, sound.getDebugState());
    }

    // Adaptive resolution controller (drops renderScale if FPS < 50 for 2s)
    pipeline.updateAdaptiveResolution(rawDt, currentFps, (newScale) => {
      hud.syncGraphicsControls(pipeline.quality, pipeline.postFxEnabled, pipeline.shadowsEnabled, newScale, pipeline.adaptiveResEnabled);
    });

    // Auto-save every 30s
    autoSaveAccum += rawDt;
    if (autoSaveAccum >= 30) {
      autoSaveAccum = 0;
      saveGame(state, tank, interior, player, weather, saveExtras());
      // Google copy every ~2 minutes
      cloudPushAccum += 30;
      if (cloudPushAccum >= 120) {
        cloudPushAccum = 0;
        cloud.push();
      }
    }

    if (!state.alive) {
      phase = 'gameover';
      player.exitPointerLock();
      hud.showGameOver(state, tank.getMiles());
    }

    _perfTimings.worldMs = Number((t1 - t0).toFixed(2));
    _perfTimings.weatherMs = Number((t2 - t1).toFixed(2));
    _perfTimings.interiorMs = Number((t3 - t2).toFixed(2));
    _perfTimings.entitiesMs = Number((t4 - t3).toFixed(2));
  }

  const tr0 = performance.now();
  pipeline.update(
    rawDt,
    world.activeTheme,
    underCover(),
    state.dayFraction,
    weather.lightningFlash || 0,
    tank.muzzleLight ? tank.muzzleLight.intensity : 0,
    weather,
    onOpenDeck()
  );
  // Hide solid exterior hull fill while player is inside below-deck bedrooms/wet-room (floorLevel === 0)
  // Hide below-deck interior box whenever viewing from outside (swimming, chase view, bridge) so it never shows between catamaran hulls or through lower hull!
  const isBelowDeckNow = player.mode === 'inside' && player.floorLevel === 0 && !player.chaseView;
  const showLowerDeck = player.mode === 'inside' && !player.chaseView && player.floorLevel <= 1;
  world.isBelowDeck = isBelowDeckNow;
  if (tank.setBelowDeckMode) {
    tank.setBelowDeckMode(isBelowDeckNow);
  }
  if (tank.setExteriorSeal) {
    tank.setExteriorSeal(!showLowerDeck);
  }
  if (interior.setLowerDeckVisible) {
    interior.setLowerDeckVisible(showLowerDeck);
  }
  if (player.chaseView) renderChaseView();
  else {
    // Mirrors in the cabin (one at a time, only while you can see it; not on the lowest setting)
    interior.mirrors.enabled = pipeline.quality !== 'low';
    const mirrorRoom = isBelowDeckNow && phase === 'playing' ? player.getRoomId() : null;
    if (mirrorRoom || interior.mirrors.active) { camera.updateMatrixWorld(); interior.mirrors.render(renderer, scene, camera, mirrorRoom, () => player.showInMirror(true), () => player.showInMirror(false)); }
    pipeline.render();
  }
  _perfTimings.renderMs = Number((performance.now() - tr0).toFixed(2));
}

requestAnimationFrame(animate);
