import * as THREE from 'three';
import { createTextureLibrary } from './textures.js';
import { GraphicsPipeline } from './graphics/pipeline.js';
import { SoundEngine } from './audio/sound.js';
import { Route } from './world/route.js';
import { WorldSystem } from './world/world.js';
import { WeatherSystem, pickDynamicWeatherForTerrain } from './world/weather.js';
import { POIManager } from './world/poi.js';
import { HouseTank } from './tank/tank.js';
import { TankInterior, LOWER_FLOOR_Y, UPPER_FLOOR_Y } from './tank/interior.js';
import { PlayerController, DEFAULT_SPAWN_LOCAL } from './player/player.js';
import { BODY_SCALE_X } from './tank/dims.js';
import { DogCompanion } from './dog/dog.js';
import { createInitialGameState, SurvivalSystem } from './systems/needs.js';
import { EventSystem } from './systems/events.js';
import { ZombieSystem } from './zombies/zombies.js';
import { GameHUD } from './ui/hud.js';
import { hasSavedGame, saveGame, loadSavedGame } from './save/save.js';
import { WorldMap, Journey } from './world/worldmap.js';
import { MapUI } from './ui/mapui.js';

const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 340);
const pipeline = new GraphicsPipeline(renderer, scene, camera);

const isSmallScreen = window.innerWidth <= 820 || /Mobi|Android|iPhone/i.test(navigator.userAgent || '');
const initialQuality = isSmallScreen ? 'low' : 'medium';
const textures = createTextureLibrary(initialQuality);
const sound = new SoundEngine();
const route = new Route(42);

// Core game instances
let state = createInitialGameState({});
let world = new WorldSystem(scene, route, textures, state.config);
// r9: world map + road journey (terrain follows the map; distance & speed are real)
const worldMap = new WorldMap();
const journey = new Journey(worldMap);
world.journey = journey;
let mapOpen = false;
let mapUI = null;
function saveExtras() {
  return { journey: state.config.terrain === 'world' ? journey.serialize() : null };
}
let weather = new WeatherSystem(scene, textures, state.config);
let poiManager = new POIManager(scene, route);
let tank = new HouseTank(scene, route, textures);
let interior = new TankInterior(tank.group, textures);
let player = new PlayerController(camera, canvas, tank, interior, scene, route, sound);
let dog = new DogCompanion(tank.group, scene, route, sound, textures);
let zombies = new ZombieSystem(scene, route, sound);

// Runtime flags
let phase = 'setup'; // 'setup' | 'playing' | 'paused' | 'gameover'
let statusOpen = false;
let helpOpen = false;
let gameSpeed = 1;
let autoSaveAccum = 0;
let hudAccum = 0;
let audioAccum = 0;
let currentInteract = null;
let fpsFrames = 0;
let fpsAccum = 0;
let currentFps = 60;
let fpsVisible = false;
let audioDebugVisible = false;
let lastInsideFlag = null;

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
  if (worldMode) {
    const restored = !!(savedPayload && savedPayload.journey && journey.restore(savedPayload.journey));
    if (!restored) journey.start(savedPayload ? savedPayload.tank.s : 0);
    route.themeAt = (s) => journey.themeAtS(Math.max(0, s));
  } else {
    route.themeAt = null;
  }
  if (mapUI) mapUI.setEnabled(worldMode);
  world.clearChunks();
  const initTheme = world.getThemeAtS(savedPayload ? savedPayload.tank.s : 0);
  world.activeTheme = initTheme;
  state.activeTerrain = initTheme;
  weather.config = state.config;
  weather.mode = state.config.weather || 'blizzard';
  weather.setExtremeConfig(state.config.extremeEvents, state.config.hurricaneCategory);
  weather.setWeather(
    savedPayload && savedPayload.weatherCurrent
      ? savedPayload.weatherCurrent
      : weather.mode === 'dynamic'
      ? pickDynamicWeatherForTerrain(initTheme)
      : weather.mode
  );
  weather.syncSnowForTheme(initTheme);

  // Reset tank & entities
  tank.s = savedPayload ? savedPayload.tank.s : 0;
  tank.targetMoving = savedPayload ? savedPayload.tank.targetMoving : true;
  tank.speed = tank.targetMoving ? 1.1176 : 0;

  // Restore shutters (vehicle & windows are indestructible)
  interior.shuttersClosed = !!(savedPayload && savedPayload.shuttersClosed);
  interior.shutterProgress = interior.shuttersClosed ? 1 : 0;
  for (const w of interior.windows) {
    w.hp = 100;
    interior._syncWindowVisual(w);
  }
  // Close all doors
  for (const d of Object.values(interior.doors)) {
    d.open = false;
    d.collider.active = true;
  }

  poiManager.reset(tank.s);
  zombies.reset();

  // Reset player
  player.mode = 'inside';
  player.pistolMesh.visible = false;
  tank.group.add(player.rig);
  if (savedPayload && savedPayload.player) {
    player.floorLevel = savedPayload.player.floorLevel || 0;
    player.localPos.fromArray(savedPayload.player.localPos || DEFAULT_SPAWN_LOCAL);
    player.yaw = savedPayload.player.yaw || 0;
    player.pitch = savedPayload.player.pitch || -0.04;
    player.ensureUnstuck();
  } else {
    player.floorLevel = 0;
    player.localPos.set(...DEFAULT_SPAWN_LOCAL);
    player.yaw = 0;
    player.pitch = -0.04;
    player.ensureUnstuck();
  }

  dog.isOutside = false;
  tank.group.add(dog.group);
  dog.localPos.set(1.14, LOWER_FLOOR_Y, -0.75);

  if (!savedPayload) {
    if (worldMode) {
      const here = journey.posAt(0, {});
      const start = worldMap.nearestPlace(here.x, here.y).place;
      addLog(`IRONHEARTH rolling out of ${start.name} at 2.5 mph. Press M for the world map and to pick a destination.`, 'info');
    } else {
      addLog(`IRONHEARTH rolling at 2.5 mph across ${state.config.terrain} terrain.`, 'info');
    }
    addLog(`${state.config.dogName} is resting by the heater. Reactor ∞ nominal.`, 'info');
  } else {
    addLog('Resumed saved journey.', 'info');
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
    addLog(tank.targetMoving ? 'Engaged drive — accelerating to 2.5 mph.' : 'Pulled STOP lever — braking to a halt.', 'info');
    return;
  }
  if (it.type === 'ladder') {
    player.climbLadder(it.data.dir);
    return;
  }
  if (it.type === 'door') {
    const ok = interior.toggleDoor(it.data.name, tank.isStopped());
    if (ok) sound.playDoor();
    else addLog('Stop the tank before opening the rear hatch!', 'warn');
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
    // E while resting: in bed toggles sit <-> lie; on the sofa stands up
    if (player.rest && player.rest.kind === 'bedSit') player.startRest('bedLie');
    else if (player.rest && player.rest.kind === 'bedLie') player.startRest('bedSit');
    else player.standUp();
    sound.playUI();
    return;
  }
  if (it.type === 'bed') {
    player.startRest('bedSit');
    sound.playUI();
    addLog('Climbed into bed and pulled the blanket over you. E: lie down / sit up, Z: sleep, W A S D: get up.', 'info');
    return;
  }
  if (it.type === 'lounge') {
    player.startRest((it.data && it.data.pose) || 'lounge');
    sound.playUI();
    addLog('Settled into the upper-deck window seat. Press E or W A S D to stand up.', 'info');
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
  if (it.type === 'read_book') {
    survival.readBook();
    sound.playUI();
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

const hud = new GameHUD({
  onStartNew: (cfg) => applyNewConfig(cfg, null),
  onContinue: () => {
    const saved = loadSavedGame();
    if (saved) applyNewConfig(saved.state.config, saved);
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
    addLog(tank.targetMoving ? 'Tank driving at 2.5 mph.' : 'Tank STOPPED.', 'info');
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
    addLog('Game saved to localStorage.', 'info');
    sound.playUI();
  },
  onQuitToSetup: () => {
    saveGame(state, tank, interior, player, weather, saveExtras());
    phase = 'setup';
    statusOpen = false;
    player.exitPointerLock();
    hudReady = true;
hud.showSetup(hasSavedGame());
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
mapUI = new MapUI({
  map: worldMap,
  journey,
  getTankS: () => tank.s,
  getSpeedMps: () => tank.speed,
  getGameSpeed: () => gameSpeed,
  onSetDestination: (id) => {
    const changed = journey.setDestination(id, tank.s);
    if (changed === null) {
      addLog('No road route to that place.', 'warn');
      return;
    }
    world.invalidateChunksFrom(changed);
    const p = worldMap.places[id];
    const km = (journey.remainingToDest(tank.s) / 1000).toFixed(1);
    if (!tank.targetMoving) tank.toggleDrive();
    sound.playLever();
    addLog(`Destination set: ${p.name} (${p.typeLabel}), ${km} km by road. IRONHEARTH is driving there now.`, 'info');
  },
  onClearDestination: () => {
    const changed = journey.clearDestination(tank.s);
    if (changed !== null) world.invalidateChunksFrom(changed);
    addLog('Trip cancelled — following the road again.', 'info');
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
hud.syncGraphicsControls(pipeline.quality, pipeline.postFxEnabled, pipeline.shadowsEnabled, pipeline.renderScale);

// Global keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;

  if (e.code === 'Escape' && mapOpen) {
    mapUI.closeMap();
    return;
  }
  if (e.code === 'KeyM' && !e.shiftKey && phase === 'playing' && !helpOpen && !statusOpen) {
    if (mapUI.enabled) {
      sound.playUI();
      mapUI.toggle();
    } else {
      addLog('World map is available in "World Map Journey" terrain (choose it on the start screen).', 'info');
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
      const r = interior.toggleNearestLight(player.floorLevel, player.localPos.z);
      if (r) addLog(`${r.name} light switched ${r.on ? 'ON' : 'OFF'}. (N = this room, Shift+N = all lights)`, 'info');
    }
  } else if (e.code === 'KeyF') {
    sound.init();
    tank.toggleDrive();
    sound.playLever();
    addLog(tank.targetMoving ? 'Tank driving at 2.5 mph.' : 'Tank STOPPED.', 'info');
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
    2.6 + Math.sin(player.chasePitch) * player.chaseDist,
    Math.cos(player.chaseYaw) * cp * player.chaseDist
  );
  tank.group.localToWorld(_chaseCamLocal);
  const gy = route.getHeight(_chaseCamLocal.x, _chaseCamLocal.z, world.activeTheme);
  if (_chaseCamLocal.y < gy + 0.8) _chaseCamLocal.y = gy + 0.8;
  camera.position.copy(_chaseCamLocal);
  _chaseLook.set(0, 2.6, 0.4);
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
  player.chaseDist = THREE.MathUtils.clamp(player.chaseDist + Math.sign(e.deltaY) * 1.2, 7, 32);
}, { passive: true });

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  pipeline.onResize();
});

window.addEventListener('pagehide', () => {
  if (phase === 'playing' || phase === 'paused') {
    saveGame(state, tank, interior, player, weather, saveExtras());
  }
});

// Expose inspection / QA helper for automated browser verification
window.__IRONHEARTH__ = {
  _debugRefs: () => ({ scene, camera, THREE }),
  _player: () => player,
  _pipeline: () => pipeline,
  _zombies: () => zombies,
  _journey: () => journey,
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
    player.localPos.set(x, y === null ? (floorLevel === 1 ? UPPER_FLOOR_Y : LOWER_FLOOR_Y) : y, z);
    player.yaw = yaw;
    player.pitch = pitch;
  },
  setDoorOpen: (name, open) => {
    const mapped = name === 'toilet' || name === 'shower' ? 'wet_room' : name;
    const d = interior.doors[mapped];
    if (!d) return;
    d.open = open;
    d.angle = open ? Math.PI * 0.56 : 0;
    d.pivot.rotation.y = d.baseRotY + d.angle;
    d.collider.active = !open;
  },
  placeDog: (x, y, z, yaw = 0, behavior = 'sit') => {
    dog.placeForShot(x, y === null ? LOWER_FLOOR_Y : y, z, yaw, behavior);
  },
  clearZombies: () => zombies.reset(),
  setDayTime: (dayFraction, weatherType = null) => {
    state.dayFraction = dayFraction;
    if (weatherType) weather.setWeather(weatherType);
  },
  setTerrainAndWeather: (terrainType, weatherType = 'clear') => {
    state.config.terrain = terrainType;
    route.themeAt = terrainType === 'world' ? (s) => journey.themeAtS(Math.max(0, s)) : null;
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
    }
    // Live scenic polar blizzard driving preview behind the setup modal!
    tank.update(rawDt, world.activeTheme, weather, state.dayFraction);
    world.update(rawDt, tank.group.position, tank.s, state.dayFraction, weather, false);
    weather.update(rawDt, tank.group.position, world.activeTheme);
    // Scenic external chase camera orbiting slowly around the red snow-cruiser
    const t = now * 0.00018;
    _setupCamLocal.set(Math.sin(t) * 10 + 4, 5.2, -11.5);
    tank.group.localToWorld(_setupCamLocal);
    scene.add(player.rig);
    player.rig.position.copy(_setupCamLocal);
    _setupLookTarget.copy(tank.group.position);
    _setupLookTarget.y += 2.8;
    player.rig.lookAt(_setupLookTarget);
    camera.position.set(0, 0, 0);
    camera.rotation.set(0, 0, 0);
    pipeline.update(rawDt, world.activeTheme, false, state.dayFraction, weather.lightningFlash || 0, 0, weather);
    pipeline.render();
    return;
  }

  // Sync interior/exterior culling whenever player moves inside/outside
  const isInsideNow = player.mode === 'inside' && !player.chaseView;
  if (lastInsideFlag !== isInsideNow) {
    lastInsideFlag = isInsideNow;
    world.setInsideMode(isInsideNow);
    weather.setInsideMode(isInsideNow);
    tank.setInsideMode(isInsideNow);
    interior.setInsideMode(isInsideNow);
  }

  if (!paused) {
    const tempC = weather.getTemperatureC(world.activeTheme, state.dayFraction);
    const dayLenSec = (state.config.dayLengthMin || 20) * 60;

    const t0 = performance.now();
    tank.update(simDt, world.activeTheme, weather, state.dayFraction);
    world.update(simDt, tank.group.position, tank.s, state.dayFraction, weather, false);
    state.activeTerrain = world.activeTheme;
    const t1 = performance.now();
    tank.group.updateMatrixWorld();
    weather.setHull(tank.group.matrixWorld, 1.95 * BODY_SCALE_X + 0.2);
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
    poiManager.update(tank.s, world.activeTheme, now * 0.001);
    if (state.config.terrain === 'world') {
      const destBefore = journey.destId;
      const destSBefore = journey.destS;
      const jr = journey.update(tank.s);
      if (jr.arrived && destBefore !== null) {
        if (tank.targetMoving) tank.toggleDrive();
        sound.playLever();
        addLog(`Arrived at ${worldMap.places[destBefore].name}. IRONHEARTH has stopped. (F = drive on, M = new destination)`, 'info');
        world.invalidateChunksFrom(destSBefore);
      }
    }

    const nextPOI = poiManager.getNextPOI(tank.s);
    interior.update(rawDt, tank, state, nextPOI, weather, tempC, state.dayFraction, player);
    const t3 = performance.now();

    player.update(rawDt, world.activeTheme, statusOpen || helpOpen, weather);
    dog.update(simDt, player, tank, zombies.zombies, state, world.activeTheme, addLog, weather);
    zombies.update(simDt, tank, interior, player, state, world.activeTheme, weather, state.dayFraction, addLog);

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
    player.mode === 'inside' && !player.chaseView,
    state.dayFraction,
    weather.lightningFlash || 0,
    tank.muzzleLight ? tank.muzzleLight.intensity : 0,
    weather
  );
  if (player.chaseView) renderChaseView();
  else pipeline.render();
  _perfTimings.renderMs = Number((performance.now() - tr0).toFixed(2));
}

requestAnimationFrame(animate);
