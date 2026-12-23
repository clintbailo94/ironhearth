import { layoutTag } from '../tank/dims.js?v=20261223223119';
const SAVE_KEY = 'ironhearth_3d_save_v1';

export function hasSavedGame() {
  try {
    return !!localStorage.getItem(SAVE_KEY);
  } catch {
    return false;
  }
}

export function saveGame(state, tank, interior, player, weather, extras = {}) {
  try {
    const payload = {
      version: 1,
      savedAt: Date.now(),
      state: {
        ...state,
        eventsLog: (state.eventsLog || []).slice(-18),
      },
      tank: {
        s: tank.s,
        targetMoving: tank.targetMoving,
      },
      windows: interior.windows.map((w) => ({ id: w.id, hp: w.hp })),
      shuttersClosed: !!interior.shuttersClosed,
      layout: layoutTag(), // r29: positions saved on the old, smaller boat are not reused
      player: {
        mode: player.mode === 'turret' ? 'inside' : player.mode,
        floorLevel: player.floorLevel,
        localPos: [player.localPos.x, player.localPos.y, player.localPos.z],
        yaw: player.yaw,
        pitch: player.pitch,
      },
      weatherCurrent: weather.current,
      journey: extras.journey || null,
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function loadSavedGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.state?.config) {
      const bt = parsed.state.config.boatType;
      if (bt !== 'catamaran' && bt !== 'trawler' && bt !== 'sloop' && bt !== 'ketch') {
        parsed.state.config.boatType = 'catamaran';
      }
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearSavedGame() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // ignore
  }
}

// r12: raw access for the Google cloud copy
export function getRawSave() {
  try {
    return localStorage.getItem(SAVE_KEY);
  } catch {
    return null;
  }
}

export function setRawSave(raw) {
  try {
    localStorage.setItem(SAVE_KEY, raw);
    return true;
  } catch {
    return false;
  }
}
