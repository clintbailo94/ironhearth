import * as THREE from 'three';

// Is this point (in the boat's own space) inside the boat? Used by everything that falls or blows, checked pixel by pixel.
const HULL_GLSL = /* glsl */ `
uniform vec4 uHull; uniform vec2 uHullZ; uniform vec3 uLowB; uniform vec2 uLowZ;
uniform vec3 uProf[24]; uniform vec4 uSmall; uniform vec3 uSmallTop; uniform vec4 uSmallWell;
bool inBoat(vec3 l) {
  if (uHull.w < 0.5) return false;
  float ax = abs(l.x);
  if (uSmall.x > 0.5) {
    if (l.z < uSmall.y || l.z > uSmall.z || l.y < 0.05 || l.y > uSmallTop.z) return false;
    float f = (l.z - uSmall.y) / (uSmall.z - uSmall.y) * 23.0; int i = int(min(floor(f), 22.0));
    vec3 q = mix(uProf[i], uProf[i + 1], f - float(i)); // half beam, deck height, half width of the cabin top
    if (l.z > uSmallTop.x && l.z < uSmallTop.y && ax < q.z && l.y > 1.0) return true;
    if (l.z > uSmallWell.x && l.z < uSmallWell.y && ax < uSmallWell.z && l.y > uSmallWell.w) return false; // the open cockpit
    return ax < q.x && l.y < q.y;
  }
  return (ax < uHull.x && l.y > uHull.y && l.y < uHull.z && l.z > uHullZ.x && l.z < uHullZ.y) || (ax < uLowB.x && l.y > uLowB.y && l.y < uLowB.z && l.z > uLowZ.x && l.z < uLowZ.y);
}
`;

export const WEATHER_PACE = 2; // Multiplier for dynamic cadence, warning lead, and extreme phase durations
export const DEFAULT_TRANSITION_DURATION = 52; // Seconds to crossfade between dynamic weather states (45–60 s)
export const MANUAL_TRANSITION_DURATION = 5; // Seconds to crossfade when picked manually in Weather panel

export const EXTREME_WEATHERS = [
  'hurricane',
  'derecho',
  'tornado_outbreak',
  'ice_storm',
  'firestorm',
  'haboob',
  'monsoon_flood',
  'eruption',
];

const WEATHER_PROFILES = {
  blizzard: {
    label: 'Blizzard',
    count: 2800,
    color: 0xeef6ff,
    size: 0.28,
    fallSpeed: 7.5,
    windX: 16.0,
    windZ: 9.0,
    fogDensity: 0.022,
    tempOffset: -18,
    humidity: 0.92,
    frostRate: 0.95,
    wetness: 0.25,
    windStrength: 0.95,
    baseWindMph: 48,
    baseBaro: 992,
    hasParticles: true,
    hasLightning: false,
    sunMult: 0.72,
  },
  snow: {
    label: 'Snow',
    count: 1800,
    color: 0xf4f9ff,
    size: 0.22,
    fallSpeed: 3.2,
    windX: 3.5,
    windZ: 2.0,
    fogDensity: 0.011,
    tempOffset: -10,
    humidity: 0.78,
    frostRate: 0.65,
    wetness: 0.15,
    windStrength: 0.42,
    baseWindMph: 16,
    baseBaro: 1006,
    hasParticles: true,
    hasLightning: false,
    sunMult: 0.85,
  },
  summer: {
    label: 'Summer (Calm Seas)',
    count: 0,
    color: 0xfff8e6,
    size: 0.14,
    fallSpeed: 1,
    windX: 0.35,
    windZ: 0.25,
    fogDensity: 0.0024,
    tempOffset: 16,
    humidity: 0.42,
    frostRate: 0.0,
    wetness: 0.0,
    windStrength: 0.08,
    baseWindMph: 5,
    baseBaro: 1024,
    hasParticles: false,
    hasLightning: false,
    skyTint: 0x7cc8f5,
    fogTint: 0xbce2f8,
    skyTintStrength: 0.32,
    sunMult: 1.28,
  },
  clear: {
    label: 'Clear',
    count: 0,
    color: 0xffffff,
    size: 0.15,
    fallSpeed: 1,
    windX: 0.8,
    windZ: 0.5,
    fogDensity: 0.0038,
    tempOffset: 2,
    humidity: 0.35,
    frostRate: 0.18,
    wetness: 0.0,
    windStrength: 0.15,
    baseWindMph: 7,
    baseBaro: 1018,
    hasParticles: false,
    hasLightning: false,
    sunMult: 1.15,
  },
  // r28 (owner #2): golden-hour themes - low warm sun, clear sky, no rain/frost, bright interiors
  sunrise: {
    label: 'Sunrise (Golden Morning)',
    count: 0,
    color: 0xffe8cf,
    size: 0.15,
    fallSpeed: 1,
    windX: 0.5,
    windZ: 0.3,
    fogDensity: 0.0020,
    tempOffset: 4,
    humidity: 0.5,
    frostRate: 0.0,
    wetness: 0.0,
    windStrength: 0.12,
    baseWindMph: 6,
    baseBaro: 1020,
    hasParticles: false,
    hasLightning: false,
    skyTint: 0xffc59a,
    fogTint: 0xffd3ad,
    skyTintStrength: 0.2,
    sunMult: 1.15,
  },
  sunset: {
    label: 'Sunset (Golden Evening)',
    count: 0,
    color: 0xffd9b8,
    size: 0.15,
    fallSpeed: 1,
    windX: 0.5,
    windZ: 0.3,
    fogDensity: 0.0020,
    tempOffset: 6,
    humidity: 0.46,
    frostRate: 0.0,
    wetness: 0.0,
    windStrength: 0.12,
    baseWindMph: 6,
    baseBaro: 1018,
    hasParticles: false,
    hasLightning: false,
    skyTint: 0xff9a66,
    fogTint: 0xffb084,
    skyTintStrength: 0.2,
    sunMult: 1.1,
  },
  rain: {
    label: 'Rain',
    count: 2400,
    color: 0xaad4f5,
    size: 0.16,
    fallSpeed: 22.0,
    windX: 4.0,
    windZ: 3.0,
    fogDensity: 0.012,
    tempOffset: -3,
    humidity: 0.96,
    frostRate: 0.05,
    wetness: 0.95,
    windStrength: 0.55,
    baseWindMph: 22,
    baseBaro: 1002,
    hasParticles: true,
    hasLightning: true,
    sunMult: 0.65,
    isRainy: true,
  },
  thunderstorm: {
    label: 'Thunderstorm',
    count: 3000,
    color: 0x8cc0e8,
    size: 0.20,
    fallSpeed: 29.0,
    windX: 11.5,
    windZ: 7.0,
    fogDensity: 0.019,
    tempOffset: -5,
    humidity: 1.0,
    frostRate: 0.0,
    wetness: 1.0,
    windStrength: 1.05,
    baseWindMph: 55,
    baseBaro: 988,
    hasParticles: true,
    hasLightning: true,
    lightningFreq: 4.5,
    skyTint: 0x1e293b,
    fogTint: 0x263548,
    skyTintStrength: 0.68,
    sunMult: 0.42,
    isRainy: true,
  },
  heatwave: {
    label: 'Heatwave',
    count: 400,
    color: 0xffe4a3,
    size: 0.32,
    fallSpeed: -0.6,
    windX: 1.5,
    windZ: 0.8,
    fogDensity: 0.0085,
    tempOffset: 24,
    humidity: 0.06,
    frostRate: 0.0,
    wetness: 0.0,
    windStrength: 0.22,
    baseWindMph: 10,
    baseBaro: 1020,
    hasParticles: true,
    hasLightning: false,
    skyTint: 0xffd280,
    fogTint: 0xf5be6c,
    skyTintStrength: 0.52,
    sunMult: 1.45,
  },
  hail: {
    label: 'Hailstorm',
    count: 2400,
    color: 0xe6f4ff,
    size: 0.26,
    fallSpeed: 24.0,
    windX: 7.5,
    windZ: 4.5,
    fogDensity: 0.014,
    tempOffset: -7,
    humidity: 0.82,
    frostRate: 0.45,
    wetness: 0.55,
    windStrength: 0.78,
    baseWindMph: 38,
    baseBaro: 994,
    hasParticles: true,
    hasLightning: false,
    bounces: true,
    skyTint: 0x5d728a,
    fogTint: 0x70849c,
    skyTintStrength: 0.45,
    sunMult: 0.65,
    isRainy: true,
  },
  acid_rain: {
    label: 'Acid Rain',
    count: 2200,
    color: 0x7dff6b,
    size: 0.18,
    fallSpeed: 20.0,
    windX: 4.5,
    windZ: 2.5,
    fogDensity: 0.015,
    tempOffset: -1,
    humidity: 0.9,
    frostRate: 0.0,
    wetness: 0.9,
    windStrength: 0.52,
    baseWindMph: 20,
    baseBaro: 1000,
    hasParticles: true,
    hasLightning: true,
    skyTint: 0x456b38,
    fogTint: 0x4d733e,
    skyTintStrength: 0.48,
    sunMult: 0.68,
    isRainy: true,
  },
  radioactive: {
    label: 'Radioactive Dust',
    count: 2200,
    color: 0xd4f742,
    size: 0.28,
    fallSpeed: 1.8,
    windX: 7.0,
    windZ: 4.2,
    fogDensity: 0.018,
    tempOffset: 3,
    humidity: 0.22,
    frostRate: 0.0,
    wetness: 0.0,
    windStrength: 0.62,
    baseWindMph: 26,
    baseBaro: 1004,
    hasParticles: true,
    hasLightning: false,
    radioactive: true,
    skyTint: 0x8b9c28,
    fogTint: 0x9aa832,
    skyTintStrength: 0.64,
    sunMult: 0.78,
  },
  ashfall: {
    label: 'Volcanic Ash Fall',
    count: 2500,
    color: 0x9ca3af,
    size: 0.26,
    fallSpeed: 2.4,
    windX: 5.5,
    windZ: 3.5,
    fogDensity: 0.019,
    tempOffset: 6,
    humidity: 0.18,
    frostRate: 0.0,
    wetness: 0.0,
    windStrength: 0.58,
    baseWindMph: 24,
    baseBaro: 1001,
    hasParticles: true,
    hasLightning: false,
    skyTint: 0x7c3416,
    fogTint: 0x5c2b18,
    skyTintStrength: 0.72,
    sunMult: 0.55,
  },
  sandstorm: {
    label: 'Sandstorm',
    count: 2600,
    color: 0xd9a86c,
    size: 0.34,
    fallSpeed: 2.8,
    windX: 20.0,
    windZ: 10.0,
    fogDensity: 0.024,
    tempOffset: 10,
    humidity: 0.12,
    frostRate: 0.0,
    wetness: 0.0,
    windStrength: 0.95,
    baseWindMph: 52,
    baseBaro: 995,
    hasParticles: true,
    hasLightning: false,
    skyTint: 0xc98a4a,
    fogTint: 0xc28342,
    skyTintStrength: 0.65,
    sunMult: 0.7,
  },
  fog: {
    label: 'Dense Fog',
    count: 300,
    color: 0xdbe6f0,
    size: 0.4,
    fallSpeed: 0.6,
    windX: 1.5,
    windZ: 1.0,
    fogDensity: 0.028,
    tempOffset: -5,
    humidity: 0.88,
    frostRate: 0.45,
    wetness: 0.45,
    windStrength: 0.22,
    baseWindMph: 8,
    baseBaro: 1012,
    hasParticles: true,
    hasLightning: false,
    sunMult: 0.72,
  },
  tornado: {
    label: 'Tornado Warning',
    count: 2600,
    color: 0x8b9485,
    size: 0.34,
    fallSpeed: 3.5,
    windX: 26.0,
    windZ: 14.0,
    fogDensity: 0.014,
    tempOffset: -2,
    humidity: 0.75,
    frostRate: 0.0,
    wetness: 0.35,
    windStrength: 1.85,
    baseWindMph: 115,
    baseBaro: 958,
    hasParticles: true,
    hasLightning: true,
    lightningFreq: 6.5,
    hasTornado: true,
    skyTint: 0x354238,
    fogTint: 0x3e4d42,
    skyTintStrength: 0.66,
    sunMult: 0.48,
    extreme: true,
  },

  // ========== ROUND 5 EXTREME WEATHER PROFILES ==========
  hurricane: {
    label: 'Hurricane',
    count: 3000,
    color: 0x9ec5e6,
    size: 0.22,
    fallSpeed: 32.0,
    windX: 34.0,
    windZ: 18.0,
    fogDensity: 0.026,
    tempOffset: -4,
    humidity: 1.0,
    frostRate: 0.0,
    wetness: 1.0,
    windStrength: 2.4,
    baseWindMph: 155,
    baseBaro: 922,
    hasParticles: true,
    hasLightning: true,
    lightningFreq: 3.4,
    skyTint: 0x131d2b,
    fogTint: 0x1c2c3d,
    skyTintStrength: 0.84,
    sunMult: 0.26,
    isRainy: true,
    extreme: true,
    hasDebris: false,
    hasRainSheets: true,
    hasFlood: true,
  },
  derecho: {
    label: 'Derecho Windstorm',
    count: 2800,
    color: 0xb8b29c,
    size: 0.30,
    fallSpeed: 10.0,
    windX: 32.0,
    windZ: 16.0,
    fogDensity: 0.022,
    tempOffset: -3,
    humidity: 0.72,
    frostRate: 0.0,
    wetness: 0.65,
    windStrength: 2.1,
    baseWindMph: 105,
    baseBaro: 968,
    hasParticles: true,
    hasLightning: true,
    lightningFreq: 3.8,
    skyTint: 0x1f2d2b,
    fogTint: 0x38423a,
    skyTintStrength: 0.76,
    sunMult: 0.35,
    isRainy: true,
    extreme: true,
    hasDebris: false,
    hasRainSheets: true,
  },
  tornado_outbreak: {
    label: 'Tornado Outbreak',
    count: 2800,
    color: 0x869484,
    size: 0.32,
    fallSpeed: 6.0,
    windX: 29.0,
    windZ: 15.0,
    fogDensity: 0.016,
    tempOffset: -2,
    humidity: 0.82,
    frostRate: 0.0,
    wetness: 0.60,
    windStrength: 2.25,
    baseWindMph: 140,
    baseBaro: 946,
    hasParticles: true,
    hasLightning: true,
    lightningFreq: 4.2,
    hasTornado: true,
    skyTint: 0x26382b,
    fogTint: 0x334538,
    skyTintStrength: 0.74,
    sunMult: 0.38,
    extreme: true,
    hasDebris: false,
  },
  ice_storm: {
    label: 'Whiteout Ice Storm',
    count: 3000,
    color: 0xdff2ff,
    size: 0.28,
    fallSpeed: 16.0,
    windX: 22.0,
    windZ: 12.0,
    fogDensity: 0.028,
    tempOffset: -28,
    humidity: 0.95,
    frostRate: 1.0,
    wetness: 0.75,
    windStrength: 1.65,
    baseWindMph: 78,
    baseBaro: 974,
    hasParticles: true,
    hasLightning: false,
    bounces: true,
    skyTint: 0x8da9c4,
    fogTint: 0xb7cde0,
    skyTintStrength: 0.78,
    sunMult: 0.45,
    isRainy: true,
    extreme: true,
  },
  firestorm: {
    label: 'Firestorm',
    count: 2600,
    color: 0xff6b2b,
    size: 0.32,
    fallSpeed: -2.2,
    windX: 22.0,
    windZ: 12.0,
    fogDensity: 0.021,
    tempOffset: 34,
    humidity: 0.04,
    frostRate: 0.0,
    wetness: 0.0,
    windStrength: 1.8,
    baseWindMph: 85,
    baseBaro: 978,
    hasParticles: true,
    hasLightning: true,
    lightningFreq: 6.5,
    skyTint: 0x8c1d0c,
    fogTint: 0x6b2210,
    skyTintStrength: 0.85,
    sunMult: 0.55,
    extreme: true,
    hasDebris: false,
  },
  haboob: {
    label: 'Haboob Dust Wall',
    count: 3000,
    color: 0xd48e46,
    size: 0.42,
    fallSpeed: 2.5,
    windX: 28.0,
    windZ: 14.0,
    fogDensity: 0.032,
    tempOffset: 14,
    humidity: 0.08,
    frostRate: 0.0,
    wetness: 0.0,
    windStrength: 1.9,
    baseWindMph: 82,
    baseBaro: 984,
    hasParticles: true,
    hasLightning: true,
    lightningFreq: 7.5,
    skyTint: 0x995824,
    fogTint: 0xb06a2c,
    skyTintStrength: 0.86,
    sunMult: 0.38,
    extreme: true,
    hasDebris: false,
  },
  monsoon_flood: {
    label: 'Monsoon Flood',
    count: 3000,
    color: 0x7cb9e8,
    size: 0.22,
    fallSpeed: 34.0,
    windX: 14.0,
    windZ: 9.0,
    fogDensity: 0.021,
    tempOffset: -2,
    humidity: 1.0,
    frostRate: 0.0,
    wetness: 1.0,
    windStrength: 1.35,
    baseWindMph: 62,
    baseBaro: 980,
    hasParticles: true,
    hasLightning: true,
    lightningFreq: 4.0,
    skyTint: 0x1b2c3b,
    fogTint: 0x263d4f,
    skyTintStrength: 0.74,
    sunMult: 0.36,
    isRainy: true,
    extreme: true,
    hasRainSheets: true,
    hasFlood: true,
  },
  eruption: {
    label: 'Volcanic Eruption',
    count: 2800,
    color: 0x8b8682,
    size: 0.34,
    fallSpeed: 4.5,
    windX: 12.0,
    windZ: 8.0,
    fogDensity: 0.024,
    tempOffset: 24,
    humidity: 0.14,
    frostRate: 0.0,
    wetness: 0.0,
    windStrength: 1.45,
    baseWindMph: 65,
    baseBaro: 976,
    hasParticles: true,
    hasLightning: true,
    lightningFreq: 3.2,
    skyTint: 0x3b1812,
    fogTint: 0x4a2018,
    skyTintStrength: 0.86,
    sunMult: 0.32,
    extreme: true,
    hasDebris: false,
  },
};

export const TERRAIN_WEATHER_POOLS = {
  polar: ['blizzard', 'snow', 'clear', 'fog', 'hail', 'sunrise', 'sunset'],
  ash: ['ashfall', 'fog', 'acid_rain', 'clear', 'radioactive', 'thunderstorm', 'sunrise', 'sunset'],
  city: ['fog', 'rain', 'thunderstorm', 'acid_rain', 'clear', 'radioactive', 'sunrise', 'sunset'],
  desert: ['clear', 'heatwave', 'sandstorm', 'tornado', 'sunrise', 'sunset'],
  forest: ['fog', 'acid_rain', 'radioactive', 'rain', 'clear', 'thunderstorm', 'sunrise', 'sunset'],
  jungle: ['rain', 'thunderstorm', 'fog', 'heatwave', 'clear', 'sunrise', 'sunset'],
  flooded: ['rain', 'thunderstorm', 'fog', 'clear', 'hail', 'sunrise', 'sunset'],
  volcanic: ['ashfall', 'heatwave', 'thunderstorm', 'clear', 'radioactive', 'sunrise', 'sunset'],
  canyon: ['clear', 'heatwave', 'sandstorm', 'thunderstorm', 'tornado', 'sunrise', 'sunset'],
  swamp: ['fog', 'acid_rain', 'rain', 'radioactive', 'thunderstorm', 'sunrise', 'sunset'],
  highway: ['clear', 'fog', 'rain', 'thunderstorm', 'sandstorm', 'hail', 'tornado', 'sunrise', 'sunset'],
  grassland: ['clear', 'rain', 'thunderstorm', 'fog', 'heatwave', 'hail', 'tornado', 'sunrise', 'sunset'],
};

export const TERRAIN_EXTREME_POOLS = {
  polar: ['ice_storm', 'hurricane'],
  ash: ['derecho', 'hurricane', 'firestorm'],
  city: ['hurricane', 'derecho', 'monsoon_flood', 'tornado_outbreak'],
  desert: ['haboob', 'derecho', 'tornado_outbreak'],
  forest: ['firestorm', 'derecho', 'hurricane'],
  jungle: ['monsoon_flood', 'hurricane'],
  flooded: ['hurricane', 'monsoon_flood'],
  volcanic: ['eruption', 'firestorm'],
  canyon: ['haboob', 'derecho', 'tornado_outbreak'],
  swamp: ['hurricane', 'monsoon_flood'],
  highway: ['tornado_outbreak', 'derecho', 'hurricane', 'haboob'],
  grassland: ['tornado_outbreak', 'derecho', 'firestorm', 'hurricane'],
};

const WEATHER_SEVERITY = {
  clear: 0,
  summer: 0,
  sunrise: 0,
  sunset: 0,
  fog: 1,
  heatwave: 1,
  snow: 2,
  rain: 2,
  acid_rain: 2.5,
  ashfall: 2.5,
  radioactive: 2.5,
  hail: 3,
  sandstorm: 3,
  blizzard: 3.5,
  thunderstorm: 3.5,
  tornado: 4.5,
  hurricane: 5,
  derecho: 4.5,
  tornado_outbreak: 5,
  ice_storm: 4.5,
  firestorm: 4.5,
  haboob: 4.5,
  monsoon_flood: 4.5,
  eruption: 5,
};

function getParticleKind(type) {
  const p = WEATHER_PROFILES[type];
  if (!p || !p.hasParticles || p.count <= 0) return 'none';
  if (p.isRainy && !p.bounces) return 'rain_streaks';
  if (p.isRainy && p.bounces) return 'rain_hail';
  if (type === 'snow' || type === 'blizzard') return 'snow';
  if (type === 'heatwave' || type === 'firestorm') return 'ember_heat';
  if (type === 'fog') return 'fog_mote';
  return 'dust_ash';
}

function smoothstep01(x) {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}

export function pickDynamicWeatherForTerrain(theme, currentWeather = null) {
  const pool = TERRAIN_WEATHER_POOLS[theme] || TERRAIN_WEATHER_POOLS.polar;
  const filtered = pool.filter((w) => w !== 'tornado');
  const candidates =
    currentWeather && filtered.length > 1 ? filtered.filter((w) => w !== currentWeather) : filtered;

  if (
    pool.includes('tornado') &&
    currentWeather !== 'tornado' &&
    currentWeather !== 'clear' &&
    Math.random() < 0.08
  ) {
    return 'tornado';
  }

  if (!candidates.length) return 'clear';
  if (!currentWeather || WEATHER_SEVERITY[currentWeather] === undefined) {
    return candidates[Math.floor(Math.random() * candidates.length)] || 'clear';
  }

  // Prefer gentle steps in severity (e.g. clear -> fog -> rain -> thunderstorm)
  const curSev = WEATHER_SEVERITY[currentWeather];
  let totalWeight = 0;
  const weights = candidates.map((w) => {
    const sev = WEATHER_SEVERITY[w] ?? 1.5;
    const dist = Math.max(0.75, Math.abs(sev - curSev));
    const weight = 1 / (0.25 + dist * dist * 1.6);
    totalWeight += weight;
    return weight;
  });
  let r = Math.random() * totalWeight;
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i];
    if (r <= 0) return candidates[i];
  }
  return candidates[candidates.length - 1] || 'clear';
}

export function pickExtremeWeatherForTerrain(theme) {
  const pool = TERRAIN_EXTREME_POOLS[theme] || ['hurricane', 'derecho'];
  return pool[Math.floor(Math.random() * pool.length)] || 'hurricane';
}

function makeRainSheetTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 160; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const len = 18 + Math.random() * 44;
    const alpha = 0.14 + Math.random() * 0.34;
    const grad = ctx.createLinearGradient(x, y, x, y + len);
    grad.addColorStop(0, `rgba(200,232,255,0)`);
    grad.addColorStop(0.5, `rgba(210,236,255,${alpha})`);
    grad.addColorStop(1, `rgba(200,232,255,0)`);
    ctx.strokeStyle = grad;
    ctx.lineWidth = 1.2 + Math.random() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 4, y + len);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

function makeRainbowTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0.0, 'rgba(255,60,60,0)');
  grad.addColorStop(0.15, 'rgba(255,80,60,0.45)');
  grad.addColorStop(0.30, 'rgba(255,175,50,0.45)');
  grad.addColorStop(0.45, 'rgba(250,240,80,0.42)');
  grad.addColorStop(0.60, 'rgba(80,220,130,0.42)');
  grad.addColorStop(0.75, 'rgba(70,150,255,0.45)');
  grad.addColorStop(0.88, 'rgba(150,90,255,0.38)');
  grad.addColorStop(1.0, 'rgba(150,90,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 64);
  return new THREE.CanvasTexture(c);
}

export class WeatherSystem {
  constructor(scene, textures, config) {
    this.scene = scene;
    this.config = config || {};
    this.mode = this.config.weather || 'blizzard';
    const initTheme = this.config.terrain === 'mixed' ? 'polar' : (this.config.terrain || 'polar');
    this.current = this.mode === 'dynamic' ? pickDynamicWeatherForTerrain(initTheme) : this.mode;
    this.dynamicTimer = 180 * WEATHER_PACE;

    // Extreme event configuration & lifecycle
    this.extremeEventsMode = this.config.extremeEvents || 'occasional'; // 'off' | 'occasional' | 'frequent'
    this.configuredHurricaneCat = this.config.hurricaneCategory || 'random'; // 'random' | 1..5
    this.hurricaneCat = this._resolveHurricaneCat(this.configuredHurricaneCat);
    this.phase = EXTREME_WEATHERS.includes(this.current) ? 'peak' : 'normal';
    this.phaseTimer = 0;
    this.phaseDuration = 55 * WEATHER_PACE;
    this.extremeScheduleTimer = this._nextExtremeDelay();
    this.pendingExtreme = null;
    this.warningSent = false;

    // Smooth crossfade transition state
    this._tmpColA = new THREE.Color();
    this._tmpColB = new THREE.Color();
    this.transition = {
      active: false,
      fromType: this.current,
      toType: this.current,
      fromPhase: this.phase,
      toPhase: this.phase,
      fromCat: this.hurricaneCat,
      toCat: this.hurricaneCat,
      elapsed: 0,
      duration: 0,
      rawT: 1,
      t: 1,
      fromSnapshot: null,
    };
    this._blendedState = null;

    // Live meteorological telemetry
    this.windVec = new THREE.Vector3(10, 0, 5);
    this.windMph = 20;
    this.barometerHpa = 1012;
    this.barometerTrend = 'steady';
    this.floodLevel = 0;
    this.wetness = 0;
    this.stormIntensity = 0;
    this.aftermathRainbow = 0;
    this.heatIntensity = 0;
    this.frostIntensity = 0;
    this.rainStreakIntensity = 0;

    this.maxCount = 3000;
    this.activeCount = 2800;
    this.qualityScale = 1.0;
    this.boxSize = 68;
    this.boxHeight = 30;

    // GPU Point cloud
    const positions = new Float32Array(this.maxCount * 3);
    for (let i = 0; i < this.maxCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * this.boxSize;
      positions[i * 3 + 1] = Math.random() * this.boxHeight;
      positions[i * 3 + 2] = (Math.random() - 0.5) * this.boxSize;
    }
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    // GPU-driven precipitation shader (moves & wraps particles in vertex shader — zero JS loop!)
    this._precipOffset = new THREE.Vector3();
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: textures.particle },
        uColor: { value: new THREE.Color(0xeef6ff) },
        uOpacity: { value: 0.82 },
        uSize: { value: 0.28 },
        uOffset: { value: this._precipOffset },
        uBox: { value: new THREE.Vector3(this.boxSize, this.boxHeight, this.boxSize) },
        uInside: { value: 0.0 },
        ...this._hullUniforms(),
      },
      vertexShader: /* glsl */ `
        uniform vec3 uOffset;
        uniform vec3 uBox;
        uniform float uSize;
        varying float vCamDist;
        uniform mat4 uHullInv;
        varying vec3 vHullL;
        void main() {
          vec3 halfB = vec3(uBox.x * 0.5, 0.0, uBox.z * 0.5);
          vec3 p = position + uOffset;
          p.x = mod(p.x + halfB.x, uBox.x) - halfB.x;
          p.y = mod(p.y, uBox.y);
          p.z = mod(p.z + halfB.z, uBox.z) - halfB.z;
          vec3 lpH = (uHullInv * (modelMatrix * vec4(p, 1.0))).xyz;
          vHullL = lpH;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vCamDist = length(mv.xyz);
          gl_PointSize = clamp(uSize * (320.0 / max(1.0, -mv.z)), 1.5, 22.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec3 uColor;
        uniform float uOpacity;
        uniform float uInside;
        varying float vCamDist;
        varying vec3 vHullL;
        ${HULL_GLSL}
        void main() {
          if (inBoat(vHullL)) discard;
          float nearFade = mix(1.0, smoothstep(1.6, 3.2, vCamDist), uInside);
          if (nearFade < 0.01) discard;
          vec4 tex = texture2D(uMap, gl_PointCoord);
          if (tex.a < 0.04) discard;
          gl_FragColor = vec4(uColor * tex.rgb, tex.a * uOpacity * nearFade);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.scene.add(this.points);

    // GPU-driven motion-blur rain / storm streaks (LineSegments — zero JS loop!)
    this.streakMax = 900;
    this.streakActive = 0;
    const streakPos = new Float32Array(this.streakMax * 6);
    const streakEnd = new Float32Array(this.streakMax * 2);
    for (let i = 0; i < this.streakMax; i++) {
      const rx = (Math.random() - 0.5) * 48;
      const ry = Math.random() * 24;
      const rz = (Math.random() - 0.5) * 48;
      streakPos[i * 6] = rx;
      streakPos[i * 6 + 1] = ry;
      streakPos[i * 6 + 2] = rz;
      streakPos[i * 6 + 3] = rx;
      streakPos[i * 6 + 4] = ry;
      streakPos[i * 6 + 5] = rz;
      streakEnd[i * 2] = 0.0;
      streakEnd[i * 2 + 1] = 1.0;
    }
    this.streakGeo = new THREE.BufferGeometry();
    this.streakGeo.setAttribute('position', new THREE.BufferAttribute(streakPos, 3));
    this.streakGeo.setAttribute('aEnd', new THREE.BufferAttribute(streakEnd, 1));
    this._streakOffset = new THREE.Vector3();
    this._streakTail = new THREE.Vector3(0, 0.9, 0);
    this.streakMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xaad4f5) },
        uOpacity: { value: 0.36 },
        uOffset: { value: this._streakOffset },
        uTail: { value: this._streakTail },
        uInside: { value: 0.0 },
        ...this._hullUniforms(),
      },
      vertexShader: /* glsl */ `
        attribute float aEnd;
        uniform vec3 uOffset;
        uniform vec3 uTail;
        varying float vEnd;
        varying float vCamDist;
        uniform mat4 uHullInv;
        varying vec3 vHullL;
        void main() {
          vec3 p = position + uOffset;
          p.x = mod(p.x + 24.0, 48.0) - 24.0;
          p.y = mod(p.y, 24.0);
          p.z = mod(p.z + 24.0, 48.0) - 24.0;
          p -= uTail * aEnd;
          vec3 lpH = (uHullInv * (modelMatrix * vec4(p, 1.0))).xyz;
          vHullL = lpH;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vEnd = aEnd;
          vCamDist = length(mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        uniform float uInside;
        varying float vEnd;
        varying float vCamDist;
        varying vec3 vHullL;
        ${HULL_GLSL}
        void main() {
          if (inBoat(vHullL)) discard;
          float nearFade = mix(1.0, smoothstep(1.7, 3.6, vCamDist), uInside);
          if (nearFade < 0.01) discard;
          float taper = 0.25 + 0.75 * sin(vEnd * 3.14159);
          gl_FragColor = vec4(uColor, uOpacity * taper * nearFade);
        }
      `,
      transparent: true,
      depthWrite: false,
    });
    this.streakLines = new THREE.LineSegments(this.streakGeo, this.streakMat);
    this.streakLines.frustumCulled = false;
    this.streakLines.visible = false;
    this.scene.add(this.streakLines);

    // Volumetric-looking horizontal rain sheets around tank
    this.rainSheetTex = makeRainSheetTexture();
    this.rainSheetsGroup = new THREE.Group();
    this.rainSheetMeshes = [];
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.rainSheetTex,
        color: 0xc2def2,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(36, 18), mat);
      const ang = (i / 6) * Math.PI * 2;
      const dist = 21 + (i % 2) * 9;
      plane.position.set(Math.cos(ang) * dist, 7.5, Math.sin(ang) * dist);
      plane.rotation.y = Math.PI * 0.5 - ang; // r29 (owner #4): flat side to the boat, never edge-on through the cabin
      this.rainSheetsGroup.add(plane);
      this.rainSheetMeshes.push({ mesh: plane, mat, baseAng: ang, dist });
    }
    this.rainSheetsGroup.visible = false;
    this.scene.add(this.rainSheetsGroup);

    // Ground raindrop splash ripples around the tank
    this.splashCount = 56;
    const splashGeo = new THREE.RingGeometry(0.08, 0.14, 10);
    splashGeo.rotateX(-Math.PI / 2);
    this.splashMat = new THREE.MeshBasicMaterial({
      color: 0xcbe8ff,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.splashMesh = new THREE.InstancedMesh(splashGeo, this.splashMat, this.splashCount);
    this.splashMesh.frustumCulled = false;
    this.splashMesh.visible = false;
    this.splashDummy = new THREE.Object3D();
    this.splashData = [];
    for (let i = 0; i < this.splashCount; i++) {
      this.splashData.push({
        ox: (Math.random() - 0.5) * 26,
        oz: (Math.random() - 0.5) * 26,
        phase: Math.random(),
      });
    }
    this.scene.add(this.splashMesh);

    // Reflective wet puddles on ground during rain/storms/aftermath
    this.puddleCount = 28;
    const puddleGeo = new THREE.CircleGeometry(1.0, 14);
    puddleGeo.rotateX(-Math.PI / 2);
    this.puddleMat = new THREE.MeshStandardMaterial({
      color: 0x3b4d5e,
      roughness: 0.06,
      metalness: 0.72,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this.puddleMesh = new THREE.InstancedMesh(puddleGeo, this.puddleMat, this.puddleCount);
    this.puddleMesh.frustumCulled = false;
    this.puddleMesh.visible = false;
    this.puddleData = [];
    for (let i = 0; i < this.puddleCount; i++) {
      this.puddleData.push({
        ox: (Math.random() - 0.5) * 44,
        oz: (Math.random() - 0.5) * 44,
        sx: 1.4 + Math.random() * 2.6,
        sz: 1.1 + Math.random() * 2.2,
        rot: Math.random() * Math.PI,
      });
    }
    this.scene.add(this.puddleMesh);

    // Directional sky lightning flash light
    this.lightningLight = new THREE.PointLight(0xd8ecff, 0, 220, 0.45);
    this.scene.add(this.lightningLight);

    // Low-altitude GPU-driven drifting ground snow (spindrift)
    this.driftCount = 700;
    const driftPos = new Float32Array(this.driftCount * 3);
    for (let i = 0; i < this.driftCount; i++) {
      driftPos[i * 3] = (Math.random() - 0.5) * 60;
      driftPos[i * 3 + 1] = 0.14 + Math.random() * 1.15;
      driftPos[i * 3 + 2] = (Math.random() - 0.5) * 60;
    }
    this.driftGeo = new THREE.BufferGeometry();
    this.driftGeo.setAttribute('position', new THREE.BufferAttribute(driftPos, 3));
    this._driftOffset = new THREE.Vector3();
    this.driftMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: textures.particle },
        uColor: { value: new THREE.Color(0xeaf4ff) },
        uOpacity: { value: 0.46 },
        uOffset: { value: this._driftOffset },
        uTime: { value: 0 },
        ...this._hullUniforms(),
      },
      vertexShader: /* glsl */ `
        uniform vec3 uOffset;
        uniform float uTime;
        uniform mat4 uHullInv;
        varying vec3 vHullL;
        void main() {
          vec3 p = position + uOffset;
          p.x = mod(p.x + 30.0, 60.0) - 30.0;
          p.z = mod(p.z + 30.0, 60.0) - 30.0;
          p.y = position.y + sin(uTime * 3.0 + position.x * 1.7 + position.z) * 0.08;
          vec3 lpH = (uHullInv * (modelMatrix * vec4(p, 1.0))).xyz;
          vHullL = lpH;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(0.42 * (300.0 / max(1.0, -mv.z)), 1.5, 18.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec3 vHullL;
        ${HULL_GLSL}
        void main() {
          if (inBoat(vHullL)) discard;
          vec4 tex = texture2D(uMap, gl_PointCoord);
          if (tex.a < 0.05) discard;
          gl_FragColor = vec4(uColor * tex.rgb, tex.a * uOpacity);
        }
      `,
      transparent: true,
      depthWrite: false,
    });
    this.driftPoints = new THREE.Points(this.driftGeo, this.driftMat);
    this.driftPoints.frustumCulled = false;
    this.scene.add(this.driftPoints);
    this.isInside = false;
    this._hitPos = new THREE.Vector3();

    // ===== EXTREME WEATHER 3D VISUALS =====
    this._buildHurricaneWall();
    this._buildTornadoOutbreak();
    this._buildDerechoShelf();
    this._buildHaboobWall();
    this._buildFirestormWall();
    this._buildEruptionVisuals();
    this._buildFlyingDebris();
    this._buildAftermathVisuals();

    // State timers
    this.gustTimer = 0;
    this.gustStrength = 0;
    this.lightningFlash = 0;
    this.lightningCooldown = 5;
    this.justStruckLightning = false;
    this.hailChipTimer = 6;
    this.debrisHitTimer = 5;
    this.geigerTimer = 0.5;
    this.hullCreakTimer = 7;
    this.snowAccumulation = this._isSnowy(initTheme, this.current) ? 0.65 : 0;

    this.applyProfile();
  }

  _resolveHurricaneCat(val) {
    if (val === 'random' || !val) return 1 + Math.floor(Math.random() * 5);
    return Math.max(1, Math.min(5, Number(val) || 4));
  }

  _nextExtremeDelay() {
    if (this.extremeEventsMode === 'off') return 999999;
    if (this.extremeEventsMode === 'frequent') return (75 + Math.random() * 60) * WEATHER_PACE;
    return (180 + Math.random() * 140) * WEATHER_PACE; // occasional
  }

  _buildHurricaneWall() {
    this.hurricaneWallGroup = new THREE.Group();
    this.hurricaneBands = [];
    const wallColors = [0x1c2836, 0x263547, 0x16202b];
    for (let i = 0; i < 3; i++) {
      const r = 68 + i * 24;
      const h = 72 + i * 16;
      const mat = new THREE.MeshBasicMaterial({
        color: wallColors[i],
        transparent: true,
        opacity: 0.72 - i * 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.15, r * 0.92, h, 24, 1, true), mat);
      cyl.position.y = h * 0.42;
      this.hurricaneWallGroup.add(cyl);
      this.hurricaneBands.push({ mesh: cyl, mat, speed: 0.42 - i * 0.1, baseOp: 0.72 - i * 0.14 });
    }
    // Overhead rotating cloud ceiling ring (leaves an open blue sky hole in the center during EYE phase!)
    const ringGeo = new THREE.RingGeometry(24, 130, 28);
    ringGeo.rotateX(Math.PI / 2);
    this.eyewallCeilingMat = new THREE.MeshBasicMaterial({
      color: 0x1a2634,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.eyewallCeiling = new THREE.Mesh(ringGeo, this.eyewallCeilingMat);
    this.eyewallCeiling.position.y = 58;
    this.hurricaneWallGroup.add(this.eyewallCeiling);

    this.hurricaneWallGroup.visible = false;
    this.scene.add(this.hurricaneWallGroup);
  }

  _buildTornadoOutbreak() {
    // 3 funnels (index 0 is primary, used for single 'tornado' too; 1 & 2 for 'tornado_outbreak')
    this.tornadoFunnels = [];
    const funnelMat = new THREE.MeshStandardMaterial({
      color: 0x3b423c,
      roughness: 0.92,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
    });
    const debrisMat = new THREE.MeshBasicMaterial({ color: 0x524c42, transparent: true, opacity: 0.62 });

    const configs = [
      { ox: 18, oz: -56, scale: 1.05, crossesRoute: true },
      { ox: -38, oz: -74, scale: 0.78, crossesRoute: false },
      { ox: 52, oz: -86, scale: 0.68, crossesRoute: false },
    ];
    for (const cfg of configs) {
      const grp = new THREE.Group();
      const rings = [];
      for (let i = 0; i < 12; i++) {
        const frac = i / 11;
        const rTop = (1.6 + Math.pow(frac, 1.55) * 14.5) * cfg.scale;
        const rBot = (1.1 + Math.pow(Math.max(0, frac - 0.08), 1.55) * 12.0) * cfg.scale;
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, 5.2, 12, 1, true), funnelMat);
        seg.position.y = i * 4.6 + 2.6;
        grp.add(seg);
        rings.push({ mesh: seg, frac });
      }
      const deb = new THREE.Mesh(new THREE.TorusGeometry(6.5 * cfg.scale, 2.2 * cfg.scale, 7, 16), debrisMat);
      deb.rotation.x = Math.PI / 2;
      deb.position.y = 2.2;
      deb.visible = false; // r27c: open ocean — no land debris collar
      grp.add(deb);
      grp.visible = false;
      this.scene.add(grp);
      this.tornadoFunnels.push({ group: grp, rings, debris: deb, cfg });
    }
    // Keep legacy reference for compatibility
    this.tornadoGroup = this.tornadoFunnels[0].group;
  }

  _buildDerechoShelf() {
    this.derechoGroup = new THREE.Group();
    const shelfMat = new THREE.MeshBasicMaterial({
      color: 0x20302e,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    // Wide curved arcus shelf cloud wall ahead of tank
    const arcGeo = new THREE.CylinderGeometry(85, 72, 26, 20, 1, true, -Math.PI * 0.45, Math.PI * 0.9);
    const shelf = new THREE.Mesh(arcGeo, shelfMat);
    shelf.position.set(0, 26, -10);
    shelf.rotation.y = Math.PI;
    this.derechoGroup.add(shelf);

    // Low rolling dust/outflow wall underneath
    const dustMat = new THREE.MeshBasicMaterial({
      color: 0x5c5749,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const dustCurtain = new THREE.Mesh(
      new THREE.CylinderGeometry(72, 68, 16, 18, 1, true, -Math.PI * 0.42, Math.PI * 0.84),
      dustMat
    );
    dustCurtain.position.set(0, 7, -10);
    dustCurtain.rotation.y = Math.PI;
    this.derechoGroup.add(dustCurtain);

    this.derechoGroup.visible = false;
    this.scene.add(this.derechoGroup);
  }

  _buildHaboobWall() {
    this.haboobGroup = new THREE.Group();
    const wallMat = new THREE.MeshBasicMaterial({
      color: 0xb56d2d,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const crestMat = new THREE.MeshBasicMaterial({
      color: 0xd48b44,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const mainWall = new THREE.Mesh(new THREE.PlaneGeometry(220, 56), wallMat);
    mainWall.position.set(0, 26, -62);
    this.haboobGroup.add(mainWall);

    this.haboobBillows = [];
    for (let i = 0; i < 10; i++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(14 + (i % 3) * 5, 10, 8), crestMat);
      puff.position.set(-90 + i * 20, 14 + (i % 2) * 14, -56 + (i % 3) * 4);
      this.haboobGroup.add(puff);
      this.haboobBillows.push({ mesh: puff, baseY: puff.position.y, phase: i * 0.7 });
    }
    this.haboobGroup.visible = false;
    this.scene.add(this.haboobGroup);
  }

  _buildFirestormWall() {
    this.firestormGroup = new THREE.Group();
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0xff5a1f,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffc83b,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const smokeMat = new THREE.MeshBasicMaterial({
      color: 0x261815,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });
    this.fireFlames = [];
    for (let i = 0; i < 14; i++) {
      const ang = -0.85 + (i / 13) * 1.7;
      const dist = 42 + (i % 3) * 8;
      const fx = Math.sin(ang) * dist;
      const fz = -Math.cos(ang) * dist;
      const h = 14 + (i % 4) * 5;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(5.5 + (i % 3) * 2, h, 7), i % 3 === 0 ? coreMat : flameMat);
      cone.position.set(fx, h * 0.45, fz);
      this.firestormGroup.add(cone);
      this.fireFlames.push({ mesh: cone, baseH: h, phase: i * 0.9 });

      const smoke = new THREE.Mesh(new THREE.SphereGeometry(9 + (i % 3) * 3, 8, 7), smokeMat);
      smoke.position.set(fx, h + 9, fz - 4);
      this.firestormGroup.add(smoke);
    }
    this.fireLight = new THREE.PointLight(0xff5a1f, 0, 120, 0.8);
    this.fireLight.position.set(0, 14, -36);
    this.firestormGroup.add(this.fireLight);

    this.firestormGroup.visible = false;
    this.scene.add(this.firestormGroup);
  }

  _buildEruptionVisuals() {
    this.eruptionGroup = new THREE.Group();
    // Distant erupting ash plume column
    const ashMat = new THREE.MeshBasicMaterial({
      color: 0x2b2422,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    });
    const plumeStem = new THREE.Mesh(new THREE.CylinderGeometry(22, 10, 75, 14, 1, true), ashMat);
    plumeStem.position.set(16, 36, -98);
    this.eruptionGroup.add(plumeStem);
    const plumeCap = new THREE.Mesh(new THREE.SphereGeometry(38, 12, 8), ashMat);
    plumeCap.scale.set(1.6, 0.55, 1.3);
    plumeCap.position.set(16, 76, -98);
    this.eruptionGroup.add(plumeCap);

    // Glowing crater glow
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xff4500, transparent: true, opacity: 0.85 });
    const glow = new THREE.Mesh(new THREE.SphereGeometry(12, 10, 8), glowMat);
    glow.position.set(16, 6, -98);
    this.eruptionGroup.add(glow);

    // Ballistic glowing lava bombs (InstancedMesh)
    this.lavaBombCount = 24;
    const bombMat = new THREE.MeshBasicMaterial({ color: 0xff6a1a });
    this.lavaBombMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.65, 0), bombMat, this.lavaBombCount);
    this.lavaBombMesh.frustumCulled = false;
    this.lavaBombs = [];
    for (let i = 0; i < this.lavaBombCount; i++) {
      this.lavaBombs.push({
        t: Math.random(),
        speed: 0.28 + Math.random() * 0.24,
        tx: (Math.random() - 0.5) * 90,
        tz: -10 - Math.random() * 80,
        peakY: 30 + Math.random() * 35,
      });
    }
    this.eruptionGroup.add(this.lavaBombMesh);
    this.eruptionGroup.visible = false;
    this.scene.add(this.eruptionGroup);
  }

  _buildFlyingDebris() {
    this.debrisDummy = new THREE.Object3D();
    // 1. Sheet metal & wood branches (InstancedMesh, max 70)
    this.sheetMax = 70;
    const sheetMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.45, metalness: 0.72, side: THREE.DoubleSide });
    this.sheetMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, 0.06, 0.75), sheetMat, this.sheetMax);
    this.sheetMesh.frustumCulled = false;
    this.sheetMesh.visible = false;
    this.scene.add(this.sheetMesh);

    // 2. Barrels / trunks (InstancedMesh, max 28)
    this.barrelMax = 28;
    const barrelMat = new THREE.MeshStandardMaterial({ color: 0x854d27, roughness: 0.72, metalness: 0.25 });
    this.barrelMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.32, 0.32, 1.05, 8), barrelMat, this.barrelMax);
    this.barrelMesh.frustumCulled = false;
    this.barrelMesh.visible = false;
    this.scene.add(this.barrelMesh);

    // 3. Tumbling cars at Cat 4–5 Hurricane or Tornado Outbreak (InstancedMesh, max 6)
    this.carMax = 6;
    const carMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.62, metalness: 0.52 });
    this.carMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.85, 1.25, 3.8), carMat, this.carMax);
    this.carMesh.frustumCulled = false;
    this.carMesh.visible = false;
    this.scene.add(this.carMesh);

    // Motion-blur trails behind flying debris
    this.debrisTrailCount = this.sheetMax;
    const trailPos = new Float32Array(this.debrisTrailCount * 6);
    this.debrisTrailGeo = new THREE.BufferGeometry();
    this.debrisTrailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
    this.debrisTrailMat = new THREE.LineBasicMaterial({
      color: 0xdbe6f0,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    this.debrisTrails = new THREE.LineSegments(this.debrisTrailGeo, this.debrisTrailMat);
    this.debrisTrails.frustumCulled = false;
    this.debrisTrails.visible = false;
    this.scene.add(this.debrisTrails);

    // r14 (owner): never draw storm debris or its gust trails inside the cabin, whatever the frame timing
    for (const m of [sheetMat, barrelMat, carMat, this.debrisTrailMat]) this._hullClipMaterial(m);

    // r14: start every debris piece hidden (an unset instance sits at the world origin = inside the tank at the start)
    {
      const zero = new THREE.Matrix4().makeScale(0, 0, 0);
      for (const [m, n] of [[this.sheetMesh, this.sheetMax], [this.barrelMesh, this.barrelMax], [this.carMesh, this.carMax]]) {
        for (let i = 0; i < n; i++) m.setMatrixAt(i, zero);
        m.instanceMatrix.needsUpdate = true;
      }
    }

    this.debrisItems = [];
    const total = this.sheetMax + this.barrelMax + this.carMax;
    for (let i = 0; i < total; i++) {
      this.debrisItems.push({
        x: (Math.random() - 0.5) * 68,
        y: 1.5 + Math.random() * 18,
        z: (Math.random() - 0.5) * 68,
        rx: Math.random() * 6,
        ry: Math.random() * 6,
        rz: Math.random() * 6,
        vrx: (Math.random() - 0.5) * 7,
        vry: (Math.random() - 0.5) * 7,
        vrz: (Math.random() - 0.5) * 7,
        speedMult: 0.75 + Math.random() * 0.65,
      });
    }
  }

  _buildAftermathVisuals() {
    this.aftermathGroup = new THREE.Group();
    // Rainbow arc in the sky
    const rbGeo = new THREE.TorusGeometry(95, 6.5, 8, 40, Math.PI);
    this.rainbowMat = new THREE.MeshBasicMaterial({
      map: makeRainbowTexture(),
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.rainbowMesh = new THREE.Mesh(rbGeo, this.rainbowMat);
    this.rainbowMesh.position.set(0, -10, -110);
    this.aftermathGroup.add(this.rainbowMesh);

    // Scattered ground debris (fallen branches & sheet metal)
    this.groundDebrisCount = 26;
    const gdMat = new THREE.MeshStandardMaterial({ color: 0x5c4a38, roughness: 0.9 });
    this.groundDebrisMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 0.14, 0.42), gdMat, this.groundDebrisCount);
    this.groundDebrisMesh.frustumCulled = false;
    this.groundDebrisMesh.visible = false; // r27c: open ocean — no ground debris
    this.groundDebrisData = [];
    for (let i = 0; i < this.groundDebrisCount; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      this.groundDebrisData.push({
        ox: side * (5.2 + Math.random() * 18),
        oz: (Math.random() - 0.5) * 52,
        rotY: Math.random() * Math.PI * 2,
        sx: 0.7 + Math.random() * 1.4,
      });
    }
    this.aftermathGroup.add(this.groundDebrisMesh);
    this.aftermathGroup.visible = false;
    this.scene.add(this.aftermathGroup);
  }

  _isSnowy(theme, weatherType) {
    return weatherType === 'blizzard' || weatherType === 'snow' || weatherType === 'ice_storm' || theme === 'polar';
  }

  syncSnowForTheme(theme) {
    this.snowAccumulation = this._isSnowy(theme, this.current) ? 0.65 : 0;
  }

  setQuality(quality) {
    if (quality === 'low') this.qualityScale = 0.30;
    else if (quality === 'medium') this.qualityScale = 0.55;
    else if (quality === 'ultra') this.qualityScale = 1.0;
    else this.qualityScale = 0.85;
    this.driftGeo.setDrawRange(0, Math.floor(this.driftCount * this.qualityScale));
    this.applyProfile();
  }

  // Shared uniforms so rain / snow / drift never draw inside the tank hull (owner: weather was entering the room)
  _hullUniforms() {
    if (!this._hullU) {
      this._hullU = {
        uHullInv: { value: new THREE.Matrix4() },
        uProf: { value: Array.from({ length: 24 }, () => new THREE.Vector3()) }, uSmall: { value: new THREE.Vector4() }, uSmallTop: { value: new THREE.Vector3() }, uSmallWell: { value: new THREE.Vector4() },
        uHull: { value: new THREE.Vector4(3.5, 2.4, 4.93, 0.0) }, // halfX, minY, maxY, enabled
        uHullZ: { value: new THREE.Vector2(-4.5, 5.7) },
        uLowB: { value: new THREE.Vector3(4.5, 0.1, 2.52) }, uLowZ: { value: new THREE.Vector2(-7.0, 7.2) }, // r31: below deck (half width, floor, ceiling)
      };
    }
    return this._hullU;
  }

  // r14: discard any fragment of a lit/line material that falls inside the tank hull box
  _hullClipMaterial(mat) {
    const hu = this._hullUniforms();
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, hu);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vHullW;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vec4 hullW = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            hullW = instanceMatrix * hullW;
          #endif
          vHullW = (modelMatrix * hullW).xyz;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vHullW;\nuniform mat4 uHullInv;\n${HULL_GLSL}`)
        .replace('void main() {', `void main() {
          if (inBoat((uHullInv * vec4(vHullW, 1.0)).xyz)) discard;`);
    };
    mat.customProgramCacheKey = () => 'hullclip-r32';
    mat.needsUpdate = true;
  }

  /** r32: spray puffs and drops are cut out of the cabin pixel by pixel too (sprites and points). */
  clipSpray(mat) {
    const hu = this._hullUniforms();
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, hu);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHullL;\nuniform mat4 uHullInv;')
        .replace('#include <fog_vertex>', '#include <fog_vertex>\nvHullL = (uHullInv * inverse(viewMatrix) * mvPosition).xyz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vHullL;\n${HULL_GLSL}`)
        .replace('void main() {', 'void main() {\n if (inBoat(vHullL)) discard;');
    };
    mat.customProgramCacheKey = () => 'sprayclip-r32'; mat.needsUpdate = true;
  }

  // r29 (owner #4): every storm wall, cloud and dust sheet is cut out where the boat is, so none can sweep through a room
  _clipStormWalls() {
    this._stormClipped = true;
    for (const g of [this.rainSheetsGroup, this.hurricaneWallGroup, this.derechoGroup, this.haboobGroup, ...(this.tornadoFunnels || []).map((f) => f.group)]) {
      if (g) g.traverse((o) => { if ((o.material?.isMeshBasicMaterial || o.material?.isMeshStandardMaterial) && o.material.customProgramCacheKey() !== 'hullclip-r32') this._hullClipMaterial(o.material); });
    }
  }

  setHull(tankMatrixWorld, halfX, small = false) {
    if (!this._stormClipped) this._clipStormWalls();
    const u = this._hullUniforms();
    u.uHullInv.value.copy(tankMatrixWorld).invert();
    u.uHull.value.x = halfX;
    if (this._smallHull !== small) {
      this._smallHull = small;
      u.uSmall.value.x = small ? 1 : 0;
      if (small) { // the real outline of the small boat, slice by slice
        const { bow, stern, roof, well } = small; u.uSmall.value.set(1, bow, stern, 0); u.uSmallTop.value.set(roof.z0 - 0.03, roof.z1 + 0.03, roof.top + 0.01); u.uSmallWell.value.set(well.z0 + 0.03, well.z1, well.coam, well.floorY);
        u.uProf.value.forEach((v, i) => { const z = bow + (stern - bow) * i / 23; v.set(small.beam(z), small.deckY(z), small.roofHalf(z)); });
      }
      else { u.uHull.value.y = 2.4; u.uHull.value.z = 4.93; u.uHullZ.value.set(-4.5, 5.7); u.uLowB.value.set(4.5, 0.1, 2.52); u.uLowZ.value.set(-7, 7.2); }
    }
    u.uHull.value.w = 1.0;
  }

  setInsideMode(isInside) {
    this.isInside = !!isInside;
    if (this.material && this.material.uniforms.uInside) {
      this.material.uniforms.uInside.value = this.isInside ? 1.0 : 0.0;
    }
    if (this.streakMat && this.streakMat.uniforms.uInside) {
      this.streakMat.uniforms.uInside.value = this.isInside ? 1.0 : 0.0;
    }
    if (this.isInside && this.splashMesh) {
      this.splashMesh.visible = false;
    }
  }

  getProfile() {
    return WEATHER_PROFILES[this.current] || WEATHER_PROFILES.blizzard;
  }

  isExtremeActive() {
    return EXTREME_WEATHERS.includes(this.current) || this.current === 'tornado';
  }

  getDisplayLabel() {
    const p = this.getProfile();
    if (this.current === 'hurricane') {
      const phaseTag =
        this.phase === 'eye'
          ? 'EYE (CALM)'
          : this.phase === 'buildup'
          ? 'APPROACHING'
          : this.phase === 'backwall'
          ? 'BACK WALL'
          : this.phase === 'aftermath'
          ? 'AFTERMATH'
          : 'PEAK';
      return `Hurricane Cat ${this.hurricaneCat} · ${phaseTag}`;
    }
    if (EXTREME_WEATHERS.includes(this.current)) {
      if (this.phase === 'buildup') return `${p.label} (Building)`;
      if (this.phase === 'aftermath') return `${p.label} (Aftermath)`;
    }
    return p.label;
  }

  setExtremeConfig(extremeEventsMode, hurricaneCategory) {
    this.extremeEventsMode = extremeEventsMode || 'occasional';
    this.configuredHurricaneCat = hurricaneCategory || 'random';
    this.hurricaneCat = this._resolveHurricaneCat(this.configuredHurricaneCat);
    this.extremeScheduleTimer = this._nextExtremeDelay();
  }

  setExtremePhase(phase, cat = null, options = null) {
    const prevPhase = this.phase;
    const prevCat = this.hurricaneCat;
    if (cat !== null && cat !== undefined) {
      this.hurricaneCat = Math.max(1, Math.min(5, Number(cat) || 5));
    }
    this.phase = phase;
    this.phaseTimer = 0;
    if (phase === 'aftermath') {
      this.aftermathRainbow = 1.0;
      this.wetness = Math.max(this.wetness, 0.85);
    } else {
      this.aftermathRainbow = 0;
    }

    // If we are already mid-transition into this exact phase (e.g. WorldPanel setWeather + setExtremePhase),
    // keep the active transition running and just update the target category.
    if (this.transition.active && this.transition.toType === this.current && this.transition.toPhase === phase) {
      this.transition.toCat = this.hurricaneCat;
      this._refreshBlendedState();
      this._applyBlendedVisuals();
      return;
    }

    const duration =
      options && options.instant
        ? 0
        : options && typeof options.duration === 'number'
        ? options.duration
        : prevPhase === phase && prevCat === this.hurricaneCat
        ? 0
        : Math.min(18, Math.max(6, this.phaseDuration * 0.3));
    this._beginTransition(this.current, this.phase, this.hurricaneCat, duration);
  }

  setWeather(type, phaseOverride = null, options = null) {
    if (!WEATHER_PROFILES[type]) return;
    const prevType = this.current;
    const prevPhase = this.phase;
    const prevCat = this.hurricaneCat;

    const nextCat =
      type === 'hurricane'
        ? this._resolveHurricaneCat(this.configuredHurricaneCat)
        : this.hurricaneCat;
    let nextPhase = 'normal';
    let nextPhaseDuration = this.phaseDuration;
    if (EXTREME_WEATHERS.includes(type)) {
      nextPhase = phaseOverride || 'peak';
      nextPhaseDuration =
        (nextPhase === 'buildup' ? 25 : nextPhase === 'eye' ? 18 : nextPhase === 'aftermath' ? 30 : 45) * WEATHER_PACE;
    }

    const isInstant = !!(options && (options.instant || options.duration === 0));
    let duration = DEFAULT_TRANSITION_DURATION;
    if (isInstant) {
      duration = 0;
    } else if (options && typeof options.duration === 'number') {
      duration = Math.max(0, options.duration);
    } else if (EXTREME_WEATHERS.includes(type) && nextPhase === 'buildup') {
      duration = nextPhaseDuration;
    } else if (prevType === type && prevPhase === nextPhase && prevCat === nextCat && !this.transition.active) {
      duration = 0;
    }

    // Snapshot current effective visual state BEFORE mutating this.current/this.phase
    const fromSnapshot = duration > 0 ? this._captureCurrentSnapshot() : null;

    this.current = type;
    this.hurricaneCat = nextCat;
    this.phase = nextPhase;
    if (EXTREME_WEATHERS.includes(type)) {
      this.phaseTimer = 0;
      this.phaseDuration = nextPhaseDuration;
      this.aftermathRainbow = this.phase === 'aftermath' ? 1.0 : 0.0;
    } else {
      this.aftermathRainbow = 0;
    }

    if (WEATHER_PROFILES[type].hasLightning) {
      this.lightningCooldown = duration > 0 ? Math.max(this.lightningCooldown, 2.2) : 1.6;
    }

    this._beginTransition(this.current, this.phase, this.hurricaneCat, duration, fromSnapshot, prevType, prevPhase, prevCat);
  }

  getTransitionState() {
    const tr = this.transition;
    return {
      active: tr.active,
      fromType: tr.fromType,
      toType: tr.toType,
      fromPhase: tr.fromPhase,
      toPhase: tr.toPhase,
      fromCat: tr.fromCat,
      toCat: tr.toCat,
      elapsed: tr.elapsed,
      duration: tr.duration,
      rawT: tr.rawT,
      t: tr.t,
    };
  }

  _lerpHex(hexA, hexB, t) {
    this._tmpColA.setHex(hexA);
    this._tmpColB.setHex(hexB);
    this._tmpColA.lerp(this._tmpColB, t);
    return this._tmpColA.getHex();
  }

  _computeRawState(type, phase, cat) {
    const p = WEATHER_PROFILES[type] || WEATHER_PROFILES.blizzard;
    const isRainy = !!p.isRainy;
    const isEye = type === 'hurricane' && phase === 'eye';
    const isAftermath = phase === 'aftermath';
    const particleMult = isEye ? 0.08 : isAftermath ? 0.12 : phase === 'buildup' ? 0.55 : 1.0;

    // Sky / fog / sun
    let skyTint = p.skyTint || 0;
    let fogTint = p.fogTint || p.skyTint || 0;
    let skyTintStrength = 0;
    let fogDensity = p.fogDensity;
    let sunMult = p.sunMult || 1.0;

    if (isEye) {
      skyTint = 0x3b82f6;
      fogTint = 0x6b8fb5;
      skyTintStrength = 0.45;
      fogDensity = 0.006;
      sunMult = 1.05;
    } else if (isAftermath) {
      skyTint = 0xf59e56;
      fogTint = 0xc28a6b;
      skyTintStrength = 0.35;
      fogDensity = 0.0065;
      sunMult = 1.08;
    } else if (phase === 'buildup') {
      skyTint = p.skyTint || 0;
      fogTint = p.fogTint || p.skyTint || 0;
      skyTintStrength = skyTint ? (p.skyTintStrength || 0.5) * 0.55 : 0;
      fogDensity = p.fogDensity * 0.6;
      sunMult = Math.min(1, (p.sunMult || 0.5) + 0.3);
    } else {
      const catScale = type === 'hurricane' ? 0.7 + cat * 0.08 : 1.0;
      const backMult = phase === 'backwall' ? 1.15 : 1.0;
      skyTintStrength = skyTint ? Math.min(0.94, (p.skyTintStrength || 0) * catScale * backMult) : 0;
      fogDensity = p.fogDensity * catScale * backMult;
      sunMult = (p.sunMult || 1.0) / backMult;
    }

    // Particles (unscaled by qualityScale so setQuality works cleanly mid-transition)
    const showPoints = p.hasParticles && !(isRainy && !p.bounces);
    const basePointCount = showPoints ? Math.floor(Math.min(this.maxCount, p.count) * particleMult) : 0;
    const pointOpacity = showPoints ? (!isEye && !isAftermath ? (isRainy ? 0.48 : 0.84) : 0.15) : 0;
    const showStreaks = isRainy && !isEye && !isAftermath;
    const baseStreakActive = showStreaks ? Math.floor(this.streakMax * (phase === 'buildup' ? 0.55 : 1.0)) : 0;
    const streakOpacity = showStreaks ? (type === 'hurricane' || type === 'monsoon_flood' ? 0.50 : 0.36) : 0;

    // Wind / weather intensity
    const catWindScale = type === 'hurricane' ? [0, 0.56, 0.72, 0.88, 1.04, 1.22][cat] || 1.0 : 1.0;
    const basePhaseMult =
      phase === 'buildup' ? 0.72 : phase === 'eye' ? 0.14 : phase === 'backwall' ? 1.24 : phase === 'aftermath' ? 0.18 : 1.0;
    const catBaroDrop = type === 'hurricane' ? (cat - 1) * 18 : 0;
    const targetBaro = isAftermath
      ? 1012
      : isEye
      ? Math.max(898, (p.baseBaro || 940) - catBaroDrop - 8)
      : (p.baseBaro || 1010) - catBaroDrop * basePhaseMult;

    let tempOffset = p.tempOffset;
    if (isAftermath) tempOffset *= 0.25;
    else if (phase === 'buildup') tempOffset *= 0.55;

    const stormIntensity = EXTREME_WEATHERS.includes(type)
      ? THREE.MathUtils.clamp(basePhaseMult * catWindScale, 0, 1.2)
      : type === 'thunderstorm' || type === 'blizzard' || type === 'tornado'
      ? 0.55
      : 0.0;

    const heatIntensity =
      type === 'heatwave'
        ? 0.6
        : type === 'firestorm' && !isAftermath
        ? 1.0
        : type === 'eruption' && !isAftermath
        ? 0.55
        : 0.0;
    const frostIntensity =
      type === 'ice_storm' && !isAftermath ? 1.0 : type === 'blizzard' ? 0.55 : 0.0;

    const driftOpacity =
      !isAftermath && (type === 'blizzard' || type === 'ice_storm')
        ? 0.56
        : !isAftermath && type === 'snow'
        ? 0.38
        : !isAftermath
        ? 0.24
        : 0.0;

    return {
      type,
      phase,
      cat,
      particleKind: isEye || isAftermath ? 'none' : getParticleKind(type),
      basePointCount,
      pointOpacity,
      pointSize: p.size,
      pointColor: p.color,
      fallSpeed: p.fallSpeed,
      baseStreakActive,
      streakOpacity,
      streakColor: p.color,
      streakDt: type === 'hurricane' ? 0.052 : 0.036,
      rainSheetsFactor: !!p.hasRainSheets && !isEye && !isAftermath ? 1.0 : 0.0,
      hasDebris: false, // r27c: open ocean — no flying storm debris in any weather or sea state
      hasCars: false,
      hasLightning: !!p.hasLightning && !isEye && !isAftermath,
      skyTint,
      fogTint,
      skyTintStrength,
      fogDensity,
      sunMult,
      windX: p.windX * catWindScale,
      windZ: p.windZ * catWindScale,
      windStrength: p.windStrength * catWindScale,
      baseWindMph: (p.baseWindMph || 18) * catWindScale,
      basePhaseMult,
      targetBaro,
      tempOffset,
      wetness: isAftermath ? 0.75 : p.wetness,
      stormIntensity,
      heatIntensity,
      frostIntensity,
      rainStreakFactor: showStreaks ? 1.0 : 0.0,
      driftOpacity,
      aftermathBlend: isAftermath ? 1.0 : 0.0,
    };
  }

  _captureCurrentSnapshot() {
    if (this._blendedState) return { ...this._blendedState };
    return this._computeRawState(this.current, this.phase, this.hurricaneCat);
  }

  _blendStates(from, to, rawT) {
    const t = smoothstep01(rawT);
    const lerp = THREE.MathUtils.lerp;

    // Sky / fog / sun
    const fogDensity = lerp(from.fogDensity, to.fogDensity, t);
    const sunMult = lerp(from.sunMult, to.sunMult, t);
    const skyTintStrength = lerp(from.skyTintStrength, to.skyTintStrength, t);
    let skyTint = 0;
    let fogTint = 0;
    if (from.skyTintStrength > 0.001 && to.skyTintStrength > 0.001) {
      skyTint = this._lerpHex(from.skyTint, to.skyTint, t);
      fogTint = this._lerpHex(from.fogTint, to.fogTint, t);
    } else if (to.skyTintStrength > 0.001) {
      skyTint = to.skyTint;
      fogTint = to.fogTint;
    } else if (from.skyTintStrength > 0.001) {
      skyTint = from.skyTint;
      fogTint = from.fogTint;
    }

    // Particles: if the particle type changes (e.g. rain -> snow, snow -> sandstorm),
    // fade the old type completely out in [0..0.5] before fading the new type in over [0.5..1.0].
    const differentType =
      from.particleKind !== 'none' &&
      to.particleKind !== 'none' &&
      from.particleKind !== to.particleKind;

    let basePointCount;
    let pointOpacity;
    let pointSize;
    let pointColor;
    let fallSpeed;
    let baseStreakActive;
    let streakOpacity;
    let streakColor;
    let streakDt;
    let particleKind;

    if (differentType) {
      if (rawT < 0.5) {
        const fadeOut = 1 - smoothstep01(rawT * 2);
        basePointCount = Math.round(from.basePointCount * fadeOut);
        pointOpacity = from.pointOpacity * fadeOut;
        pointSize = from.pointSize;
        pointColor = from.pointColor;
        fallSpeed = from.fallSpeed;
        baseStreakActive = Math.round(from.baseStreakActive * fadeOut);
        streakOpacity = from.streakOpacity * fadeOut;
        streakColor = from.streakColor;
        streakDt = from.streakDt;
        particleKind = from.particleKind;
      } else {
        const fadeIn = smoothstep01((rawT - 0.5) * 2);
        basePointCount = Math.round(to.basePointCount * fadeIn);
        pointOpacity = to.pointOpacity * fadeIn;
        pointSize = to.pointSize;
        pointColor = to.pointColor;
        fallSpeed = to.fallSpeed;
        baseStreakActive = Math.round(to.baseStreakActive * fadeIn);
        streakOpacity = to.streakOpacity * fadeIn;
        streakColor = to.streakColor;
        streakDt = to.streakDt;
        particleKind = to.particleKind;
      }
    } else {
      basePointCount = Math.round(lerp(from.basePointCount, to.basePointCount, t));
      pointOpacity = lerp(from.pointOpacity, to.pointOpacity, t);
      if (from.basePointCount === 0 && to.basePointCount > 0) {
        pointSize = to.pointSize;
        pointColor = to.pointColor;
        fallSpeed = to.fallSpeed;
      } else if (to.basePointCount === 0 && from.basePointCount > 0) {
        pointSize = from.pointSize;
        pointColor = from.pointColor;
        fallSpeed = from.fallSpeed;
      } else {
        pointSize = lerp(from.pointSize, to.pointSize, t);
        pointColor = this._lerpHex(from.pointColor, to.pointColor, t);
        fallSpeed = lerp(from.fallSpeed, to.fallSpeed, t);
      }

      baseStreakActive = Math.round(lerp(from.baseStreakActive, to.baseStreakActive, t));
      streakOpacity = lerp(from.streakOpacity, to.streakOpacity, t);
      if (from.baseStreakActive === 0 && to.baseStreakActive > 0) {
        streakColor = to.streakColor;
        streakDt = to.streakDt;
      } else if (to.baseStreakActive === 0 && from.baseStreakActive > 0) {
        streakColor = from.streakColor;
        streakDt = from.streakDt;
      } else {
        streakColor = this._lerpHex(from.streakColor, to.streakColor, t);
        streakDt = lerp(from.streakDt, to.streakDt, t);
      }
      particleKind = rawT < 0.5 ? from.particleKind : to.particleKind;
    }

    return {
      type: to.type,
      phase: to.phase,
      cat: to.cat,
      particleKind,
      basePointCount,
      pointOpacity,
      pointSize,
      pointColor,
      fallSpeed,
      baseStreakActive,
      streakOpacity,
      streakColor,
      streakDt,
      rainSheetsFactor: lerp(from.rainSheetsFactor, to.rainSheetsFactor, t),
      hasDebris: rawT >= 0.5 ? to.hasDebris : from.hasDebris,
      hasCars: rawT >= 0.5 ? to.hasCars : from.hasCars,
      hasLightning: to.hasLightning,
      skyTint,
      fogTint,
      skyTintStrength,
      fogDensity,
      sunMult,
      windX: lerp(from.windX, to.windX, t),
      windZ: lerp(from.windZ, to.windZ, t),
      windStrength: lerp(from.windStrength, to.windStrength, t),
      baseWindMph: lerp(from.baseWindMph, to.baseWindMph, t),
      basePhaseMult: lerp(from.basePhaseMult, to.basePhaseMult, t),
      targetBaro: lerp(from.targetBaro, to.targetBaro, t),
      tempOffset: lerp(from.tempOffset, to.tempOffset, t),
      wetness: lerp(from.wetness, to.wetness, t),
      stormIntensity: lerp(from.stormIntensity, to.stormIntensity, t),
      heatIntensity: lerp(from.heatIntensity, to.heatIntensity, t),
      frostIntensity: lerp(from.frostIntensity, to.frostIntensity, t),
      rainStreakFactor: lerp(from.rainStreakFactor, to.rainStreakFactor, t),
      driftOpacity: lerp(from.driftOpacity, to.driftOpacity, t),
      aftermathBlend: lerp(from.aftermathBlend, to.aftermathBlend, t),
    };
  }

  _beginTransition(toType, toPhase, toCat, duration, preCapturedFrom = null, prevType = null, prevPhase = null, prevCat = null) {
    const tr = this.transition;
    if (duration <= 0) {
      tr.active = false;
      tr.fromType = toType;
      tr.toType = toType;
      tr.fromPhase = toPhase;
      tr.toPhase = toPhase;
      tr.fromCat = toCat;
      tr.toCat = toCat;
      tr.elapsed = 0;
      tr.duration = 0;
      tr.rawT = 1;
      tr.t = 1;
      tr.fromSnapshot = null;
    } else {
      tr.fromSnapshot = preCapturedFrom || this._captureCurrentSnapshot();
      tr.active = true;
      tr.fromType = prevType || tr.toType || this.current;
      tr.toType = toType;
      tr.fromPhase = prevPhase || tr.toPhase || this.phase;
      tr.toPhase = toPhase;
      tr.fromCat = prevCat != null ? prevCat : tr.toCat || this.hurricaneCat;
      tr.toCat = toCat;
      tr.elapsed = 0;
      tr.duration = duration;
      tr.rawT = 0;
      tr.t = 0;
    }
    this._refreshBlendedState();
    this._applyBlendedVisuals();
  }

  _refreshBlendedState() {
    const toState = this._computeRawState(this.current, this.phase, this.hurricaneCat);
    if (this.transition.active && this.transition.fromSnapshot) {
      this._blendedState = this._blendStates(this.transition.fromSnapshot, toState, this.transition.rawT);
    } else {
      this._blendedState = toState;
    }
    return this._blendedState;
  }

  _applyBlendedVisuals() {
    const s = this._blendedState || this._refreshBlendedState();
    const tr = this.transition;
    const isAftermath = this.phase === 'aftermath';
    const showStructure = !tr.active || tr.t >= 0.15;

    this.activeCount = Math.floor(s.basePointCount * this.qualityScale);
    this.geometry.setDrawRange(0, this.activeCount);
    this.material.uniforms.uColor.value.setHex(s.pointColor);
    this.material.uniforms.uSize.value = s.pointSize;
    this.material.uniforms.uOpacity.value = s.pointOpacity;
    this.points.visible = this.activeCount > 0 && s.pointOpacity > 0.005;

    // Tornadoes
    const activeTornado =
      (this.current === 'tornado' || this.current === 'tornado_outbreak') && !isAftermath && showStructure;
    const activeOutbreak = this.current === 'tornado_outbreak' && !isAftermath && showStructure;
    this.tornadoFunnels[0].group.visible = activeTornado;
    this.tornadoFunnels[1].group.visible = activeOutbreak;
    this.tornadoFunnels[2].group.visible = activeOutbreak;

    // Extreme 3D structures
    this.hurricaneWallGroup.visible = this.current === 'hurricane' && !isAftermath && showStructure;
    this.derechoGroup.visible = this.current === 'derecho' && !isAftermath && showStructure;
    this.haboobGroup.visible = this.current === 'haboob' && !isAftermath && showStructure;
    this.firestormGroup.visible = this.current === 'firestorm' && !isAftermath && showStructure;
    this.eruptionGroup.visible = this.current === 'eruption' && !isAftermath && showStructure;
    this.aftermathGroup.visible = s.aftermathBlend > 0.02;

    // Motion-blur rain streaks & rain sheets
    this.streakActive = Math.floor(s.baseStreakActive * this.qualityScale);
    this.streakGeo.setDrawRange(0, this.streakActive * 2);
    this.streakMat.uniforms.uColor.value.setHex(s.streakColor);
    this.streakMat.uniforms.uOpacity.value = s.streakOpacity;
    this.streakLines.visible = this.streakActive > 0 && s.streakOpacity > 0.005;

    this.rainSheetsGroup.visible = s.rainSheetsFactor > 0.02 && this.qualityScale >= 0.4;
    this.splashMesh.visible = false; // r13 owner: no raindrop splash rings on the ground
    this.splashMat.color.setHex(this.current === 'acid_rain' ? 0x9dff85 : 0xd0ecff);

    // Flying debris disabled (r27c: open ocean — keep rain, spray/foam, lightning and waves only)
    this.sheetMesh.visible = false;
    this.barrelMesh.visible = false;
    this.carMesh.visible = false;
    this.debrisTrails.visible = false;
    if (this.groundDebrisMesh) this.groundDebrisMesh.visible = false;
  }

  applyProfile() {
    this._refreshBlendedState();
    this._applyBlendedVisuals();
  }

  getEffectiveSkyParams() {
    const s = this._blendedState || this._refreshBlendedState();
    // Keep skyTint null when strength is ~0 so world.js's `skyTintStrength || 0.55` fallback never snaps
    const hasTint = s.skyTint && s.skyTintStrength >= 0.001;
    return {
      skyTint: hasTint ? s.skyTint : null,
      fogTint: hasTint ? s.fogTint || s.skyTint : null,
      skyTintStrength: hasTint ? s.skyTintStrength : 0,
      fogDensity: s.fogDensity,
      sunMult: s.sunMult,
    };
  }

  getTemperatureC(theme, dayFraction) {
    const s = this._blendedState || this._refreshBlendedState();
    let base = 4;
    // Earth journeys: real climate for the latitude/terrain, the setting adds a "nuclear winter"
    if (this.earthBaseC !== null && this.earthBaseC !== undefined) {
      const mod = this.config.temperature === 'extreme' ? -25 : this.config.temperature === 'cold' ? -10 : 0;
      const diurnalE = Math.sin((dayFraction - 0.25) * Math.PI * 2) * 5;
      return Math.round(this.earthBaseC + mod + s.tempOffset * 0.5 + diurnalE);
    }
    if (this.config.temperature === 'extreme') base = -42;
    else if (this.config.temperature === 'cold') base = -14;
    else base = 10;

    if (theme === 'polar') base -= 10;
    else if (theme === 'desert' || theme === 'canyon') base += 20;
    else if (theme === 'volcanic') base += 28;
    else if (theme === 'jungle') base += 16;
    else if (theme === 'grassland' || theme === 'highway') base += 10;
    else if (theme === 'flooded' || theme === 'swamp') base += 8;
    else if (theme === 'ash') base -= 2;

    const diurnal = Math.sin((dayFraction - 0.25) * Math.PI * 2) * 6;
    return Math.round(base + s.tempOffset + diurnal);
  }

  update(dt, anchorPos, theme, callbacks = null) {
    // 1. Dynamic weather & scheduled extreme events
    if (this.mode === 'dynamic' && !EXTREME_WEATHERS.includes(this.current)) {
      this.dynamicTimer -= dt;
      if (this.dynamicTimer <= 0) {
        this.dynamicTimer = (140 + Math.random() * 140) * WEATHER_PACE;
        this.setWeather(pickDynamicWeatherForTerrain(theme, this.current));
      }
    }

    if (this.extremeEventsMode !== 'off' && !EXTREME_WEATHERS.includes(this.current)) {
      this.extremeScheduleTimer -= dt;
      if (this.extremeScheduleTimer <= 25 * WEATHER_PACE && !this.warningSent) {
        this.warningSent = true;
        this.pendingExtreme = pickExtremeWeatherForTerrain(theme);
        if (this.pendingExtreme === 'hurricane') {
          this.hurricaneCat = this._resolveHurricaneCat(this.configuredHurricaneCat);
        }
        if (callbacks && callbacks.onStormWarning) {
          const label =
            this.pendingExtreme === 'hurricane'
              ? `Cat ${this.hurricaneCat} Hurricane storm cell`
              : WEATHER_PROFILES[this.pendingExtreme].label;
          callbacks.onStormWarning(label, this.pendingExtreme, this.hurricaneCat);
        }
      }
      if (this.extremeScheduleTimer <= 0) {
        const nextExt = this.pendingExtreme || pickExtremeWeatherForTerrain(theme);
        this.pendingExtreme = null;
        this.warningSent = false;
        this.extremeScheduleTimer = this._nextExtremeDelay();
        this.setWeather(nextExt, 'buildup');
      }
    }

    // 2. Extreme event phase progression (buildup -> peak -> [eye -> backwall] -> aftermath)
    if (EXTREME_WEATHERS.includes(this.current)) {
      this.phaseTimer += dt;
      if (this.phaseTimer >= this.phaseDuration) {
        this.phaseTimer = 0;
        let phaseChanged = false;
        if (this.phase === 'buildup') {
          this.phase = 'peak';
          this.phaseDuration = 45 * WEATHER_PACE;
          phaseChanged = true;
          if (callbacks && callbacks.onPhaseChange) callbacks.onPhaseChange(this.phase, this.current, this.hurricaneCat);
        } else if (this.phase === 'peak') {
          if (this.current === 'hurricane') {
            this.phase = 'eye';
            this.phaseDuration = 18 * WEATHER_PACE;
          } else {
            this.phase = 'aftermath';
            this.phaseDuration = 28 * WEATHER_PACE;
          }
          phaseChanged = true;
          if (callbacks && callbacks.onPhaseChange) callbacks.onPhaseChange(this.phase, this.current, this.hurricaneCat);
        } else if (this.phase === 'eye') {
          this.phase = 'backwall';
          this.phaseDuration = 38 * WEATHER_PACE;
          phaseChanged = true;
          if (callbacks && callbacks.onPhaseChange) callbacks.onPhaseChange(this.phase, this.current, this.hurricaneCat);
        } else if (this.phase === 'backwall') {
          this.phase = 'aftermath';
          this.phaseDuration = 30 * WEATHER_PACE;
          phaseChanged = true;
          if (callbacks && callbacks.onPhaseChange) callbacks.onPhaseChange(this.phase, this.current, this.hurricaneCat);
        } else if (this.phase === 'aftermath') {
          if (this.mode === 'dynamic') {
            this.setWeather(pickDynamicWeatherForTerrain(theme, this.current));
          } else {
            // Loop back to buildup if explicitly selected in setup
            this.phase = 'buildup';
            this.phaseDuration = 24 * WEATHER_PACE;
            phaseChanged = true;
          }
        }
        if (phaseChanged) {
          const blendDur = Math.min(20, Math.max(8, this.phaseDuration * 0.3));
          this._beginTransition(this.current, this.phase, this.hurricaneCat, blendDur);
        }
      }
    }

    // 2b. Advance active weather crossfade
    if (this.transition.active) {
      this.transition.elapsed += dt;
      const rawT = this.transition.duration > 0 ? Math.min(1, this.transition.elapsed / this.transition.duration) : 1;
      this.transition.rawT = rawT;
      this.transition.t = smoothstep01(rawT);
      if (rawT >= 1) {
        this.transition.active = false;
        this.transition.fromSnapshot = null;
        this.transition.fromType = this.current;
        this.transition.fromPhase = this.phase;
        this.transition.fromCat = this.hurricaneCat;
      }
      this._refreshBlendedState();
      this._applyBlendedVisuals();
    } else if (!this._blendedState) {
      this._refreshBlendedState();
    }

    const s = this._blendedState;
    const p = this.getProfile();
    this.gustTimer += dt;
    const wave = Math.sin(this.gustTimer * 0.45) * 0.5 + Math.sin(this.gustTimer * 1.13) * 0.35 + 0.5;

    // Compute phase wind multiplier (smooth buildup ramp inside buildup phase, blended across transitions)
    let phaseMult = s.basePhaseMult;
    if (!this.transition.active && this.phase === 'buildup') {
      phaseMult = 0.45 + 0.55 * Math.min(1, this.phaseTimer / Math.max(1, this.phaseDuration));
    }

    const catWindScale = this.current === 'hurricane' ? [0, 0.56, 0.72, 0.88, 1.04, 1.22][this.hurricaneCat] : 1.0;
    this.gustStrength = s.windStrength * phaseMult * Math.max(0.3, Math.min(1.55, wave));

    // Wind mph & barometer telemetry
    const targetMph = s.baseWindMph * phaseMult * (0.82 + wave * 0.32);
    this.windMph += (targetMph - this.windMph) * Math.min(1, dt * 2.5);
    const targetBaro = s.targetBaro;
    const baroDelta = targetBaro - this.barometerHpa;
    this.barometerTrend = baroDelta < -0.8 ? 'falling' : baroDelta > 0.8 ? 'rising' : 'steady';
    this.barometerHpa += baroDelta * Math.min(1, dt * 0.6);

    // Directional wind vector (swirls slightly in hurricane/tornado)
    const swirl = this.current === 'hurricane' || this.current === 'tornado_outbreak' ? Math.sin(this.gustTimer * 0.25) * 0.45 : 0;
    const wx = (s.windX * Math.cos(swirl) - s.windZ * Math.sin(swirl)) * phaseMult;
    const wz = (s.windX * Math.sin(swirl) + s.windZ * Math.cos(swirl)) * phaseMult;
    this.windVec.set(wx, 0, wz);

    // Storm severity (0..1)
    this.stormIntensity = s.stormIntensity;

    // Wetness & Flood level
    const targetWet = s.wetness;
    this.wetness += (targetWet - this.wetness) * Math.min(1, dt * 0.45);
    let targetFlood = 0;
    if (this.current === 'monsoon_flood' && this.phase !== 'aftermath') {
      targetFlood = this.phase === 'buildup' ? 0.45 : 1.15;
    } else if (this.current === 'hurricane' && this.phase !== 'aftermath') {
      targetFlood = this.hurricaneCat >= 3 ? 0.35 + (this.hurricaneCat - 2) * 0.24 : 0.2;
    } else if (this.phase === 'aftermath' && p.hasFlood) {
      targetFlood = 0.28;
    }
    if (this.transition.active) targetFlood *= this.transition.t;
    this.floodLevel += (targetFlood - this.floodLevel) * Math.min(1, dt * 0.35);

    // Screen-effect intensities (smoothly interpolated during weather crossfades)
    this.heatIntensity = s.heatIntensity;
    this.frostIntensity = s.frostIntensity;
    this.rainStreakIntensity =
      s.rainStreakFactor > 0.005
        ? Math.min(1.0, (0.45 + this.gustStrength * 0.35) * s.rainStreakFactor)
        : 0.0;

    // Snow pile-up
    if (this._isSnowy(theme, this.current)) {
      if (this.current === 'blizzard' || this.current === 'snow' || this.current === 'ice_storm') {
        this.snowAccumulation = Math.min(1, this.snowAccumulation + dt * 0.014);
      } else {
        this.snowAccumulation = Math.max(0.35, this.snowAccumulation - dt * 0.005);
      }
    } else {
      this.snowAccumulation = Math.max(0, this.snowAccumulation - dt * 0.18);
    }

    // Lightning + thunder trigger (only starts once the blend is past 70%)
    this.justStruckLightning = false;
    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.5);
    }
    const fromHadLightning =
      this.transition.active && this.transition.fromSnapshot ? this.transition.fromSnapshot.hasLightning : false;
    const lightningAllowed =
      p.hasLightning &&
      this.phase !== 'eye' &&
      this.phase !== 'aftermath' &&
      (!this.transition.active || fromHadLightning || this.transition.t >= 0.7);
    if (lightningAllowed) {
      this.lightningCooldown -= dt;
      if (this.lightningCooldown <= 0) {
        const freq = (p.lightningFreq || 14) / Math.max(0.5, phaseMult);
        this.lightningCooldown = freq * (0.55 + Math.random() * 1.1);
        this.lightningFlash = 1.0;
        this.justStruckLightning = true;
        const lx = anchorPos.x + (Math.random() - 0.5) * 85;
        const lz = anchorPos.z - 28 + (Math.random() - 0.5) * 65;
        this.lightningLight.position.set(lx, anchorPos.y + 42, lz);
        this.lightningLight.color.setHex(this.current === 'eruption' || this.current === 'firestorm' ? 0xffb070 : 0xd8ecff);
        if (callbacks && callbacks.onLightning) callbacks.onLightning(this.lightningLight.position.clone());
      }
    }
    this.lightningLight.intensity = this.lightningFlash * 22.0;

    // Hailstone / Ice storm window chipping
    if ((this.current === 'hail' || this.current === 'ice_storm') && this.phase !== 'aftermath' && callbacks && callbacks.onHailImpact) {
      this.hailChipTimer -= dt;
      if (this.hailChipTimer <= 0) {
        this.hailChipTimer = 7 + Math.random() * 7;
        callbacks.onHailImpact();
      }
    }

    // Flying debris impact on tank hull/windows during extreme storms
    if (p.hasDebris && this.phase !== 'eye' && this.phase !== 'aftermath' && this.phase !== 'buildup' && callbacks && callbacks.onDebrisImpact) {
      this.debrisHitTimer -= dt;
      if (this.debrisHitTimer <= 0) {
        const interval = this.current === 'hurricane' ? Math.max(3.5, 11 - this.hurricaneCat * 1.4) : 7.5;
        this.debrisHitTimer = interval * (0.65 + Math.random() * 0.8);
        this._hitPos.set(
          anchorPos.x + (Math.random() - 0.5) * 5,
          anchorPos.y + 1.5 + Math.random() * 3,
          anchorPos.z + (Math.random() - 0.5) * 8
        );
        callbacks.onDebrisImpact(this._hitPos, this.current === 'hurricane' ? this.hurricaneCat : 3);
      }
    }

    // Hull creak callback in high wind
    if (this.windMph > 55 && callbacks && callbacks.onHullCreak) {
      this.hullCreakTimer -= dt;
      if (this.hullCreakTimer <= 0) {
        this.hullCreakTimer = 6 + Math.random() * 8;
        callbacks.onHullCreak();
      }
    }

    // Radioactive dust Geiger clicks
    if (p.radioactive && callbacks && callbacks.onGeiger) {
      this.geigerTimer -= dt;
      if (this.geigerTimer <= 0) {
        this.geigerTimer = 0.25 + Math.random() * 0.7;
        callbacks.onGeiger();
      }
    }

    // ===== ANIMATE 3D EXTREME WEATHER OBJECTS =====
    // Hurricane eyewall
    if (this.hurricaneWallGroup.visible) {
      this.hurricaneWallGroup.position.set(anchorPos.x, anchorPos.y - 2, anchorPos.z);
      const isEye = this.phase === 'eye';
      const targetScale = isEye ? 1.38 : 0.82;
      this.hurricaneWallGroup.scale.x += (targetScale - this.hurricaneWallGroup.scale.x) * Math.min(1, dt * 1.5);
      this.hurricaneWallGroup.scale.z = this.hurricaneWallGroup.scale.x;
      for (const b of this.hurricaneBands) {
        b.mesh.rotation.y += dt * b.speed * catWindScale;
        b.mat.opacity = b.baseOp * (isEye ? 0.65 : 0.95) + this.lightningFlash * 0.15;
      }
      this.eyewallCeiling.rotation.z += dt * 0.22;
      this.eyewallCeilingMat.opacity = isEye ? 0.72 : 0.9;
    }

    // Tornado funnels (1 or 3)
    for (let f = 0; f < this.tornadoFunnels.length; f++) {
      const tf = this.tornadoFunnels[f];
      if (!tf.group.visible) continue;
      const swayX = tf.cfg.crossesRoute
        ? Math.sin(this.gustTimer * 0.32) * 28
        : Math.sin(this.gustTimer * 0.18 + f * 2.1) * 14;
      tf.group.position.set(anchorPos.x + tf.cfg.ox + swayX, anchorPos.y - 1.5, anchorPos.z + tf.cfg.oz);
      for (const r of tf.rings) {
        r.mesh.rotation.y = this.gustTimer * (4.8 - r.frac * 2.2);
        r.mesh.position.x = Math.sin(this.gustTimer * 1.7 + r.frac * 4.5 + f) * (1.2 + r.frac * 3.8);
      }
      tf.debris.rotation.z = this.gustTimer * 6.5;
    }

    // Derecho shelf cloud
    if (this.derechoGroup.visible) {
      this.derechoGroup.position.set(anchorPos.x, anchorPos.y, anchorPos.z);
      this.derechoGroup.rotation.y = Math.sin(this.gustTimer * 0.1) * 0.08;
    }

    // Haboob rolling dust wall
    if (this.haboobGroup.visible) {
      this.haboobGroup.position.set(anchorPos.x, anchorPos.y, anchorPos.z);
      for (const b of this.haboobBillows) {
        b.mesh.position.y = b.baseY + Math.sin(this.gustTimer * 1.4 + b.phase) * 2.4;
        b.mesh.rotation.x += dt * 0.8;
      }
    }

    // Firestorm wall
    if (this.firestormGroup.visible) {
      this.firestormGroup.position.set(anchorPos.x, anchorPos.y, anchorPos.z);
      for (const fl of this.fireFlames) {
        const flick = 0.82 + Math.sin(this.gustTimer * 8.5 + fl.phase) * 0.22;
        fl.mesh.scale.set(1.0, flick, 1.0);
      }
      this.fireLight.intensity = 16 + Math.sin(this.gustTimer * 9.0) * 5;
    }

    // Volcanic eruption lava bombs
    if (this.eruptionGroup.visible) {
      this.eruptionGroup.position.set(anchorPos.x, anchorPos.y, anchorPos.z);
      const count = Math.max(8, Math.floor(this.lavaBombCount * this.qualityScale));
      for (let i = 0; i < this.lavaBombCount; i++) {
        const b = this.lavaBombs[i];
        if (i >= count) {
          this.debrisDummy.scale.set(0, 0, 0);
          this.debrisDummy.updateMatrix();
          this.lavaBombMesh.setMatrixAt(i, this.debrisDummy.matrix);
          continue;
        }
        b.t = (b.t + dt * b.speed) % 1;
        const px = 16 + (b.tx - 16) * b.t;
        const pz = -98 + (b.tz + 98) * b.t;
        const py = 6 + Math.sin(b.t * Math.PI) * b.peakY;
        this.debrisDummy.position.set(px, py, pz);
        this.debrisDummy.rotation.set(b.t * 8, b.t * 5, 0);
        this.debrisDummy.scale.set(1, 1, 1);
        this.debrisDummy.updateMatrix();
        this.lavaBombMesh.setMatrixAt(i, this.debrisDummy.matrix);
      }
      this.lavaBombMesh.instanceMatrix.needsUpdate = true;
    }

    // Rain sheets (volumetric-looking curtains blowing horizontally)
    if (this.rainSheetsGroup.visible) {
      this.rainSheetsGroup.position.set(anchorPos.x, anchorPos.y, anchorPos.z);
      this.rainSheetTex.offset.y = (this.rainSheetTex.offset.y + dt * 2.6) % 1;
      this.rainSheetTex.offset.x = (this.rainSheetTex.offset.x - dt * 1.4 * Math.min(2, this.gustStrength)) % 1;
      const sheetOp = THREE.MathUtils.clamp(0.18 + this.gustStrength * 0.16, 0.12, 0.48) * s.rainSheetsFactor;
      for (const rs of this.rainSheetMeshes) {
        rs.mat.opacity = sheetOp;
        rs.mesh.rotation.z = THREE.MathUtils.clamp(this.windMph / 180, 0.15, 0.72);
      }
    }

    // Flying debris with motion-blur trails (LOD-scaled for Medium FPS)
    if (this.sheetMesh.visible) {
      const sheetCount = Math.floor(this.sheetMax * this.qualityScale);
      const barrelCount = Math.floor(this.barrelMax * this.qualityScale);
      const carCount = this.carMesh.visible ? Math.max(2, Math.floor(this.carMax * this.qualityScale)) : 0;
      const trailArr = this.debrisTrailGeo.attributes.position.array;
      const baseVx = (this.windVec.x || 22) * 0.9;
      const baseVz = (this.windVec.z || 10) * 0.9;

      // r14 (owner): debris and its white gust trails flew through the cabin in a Cat 5 storm.
      // Test each piece against the real tank hull box (tank-local space), padded by the piece's size.
      const hullInv = this._hullUniforms().uHullInv.value;
      const hullOn = this._hullUniforms().uHull.value.w > 0.5;
      const hullHalfX = this._hullUniforms().uHull.value.x;
      const hv = this._hullTestVec || (this._hullTestVec = new THREE.Vector3());
      const nearHull = (x, y, z, pad) => {
        if (!hullOn) return Math.hypot(x - anchorPos.x, z - anchorPos.z) < 6.8 && y - anchorPos.y < 6.8;
        hv.set(x, y, z).applyMatrix4(hullInv);
        return Math.abs(hv.x) < (this._smallHull ? 2 : 4.7) + pad && hv.y > -1 && hv.y < (this._smallHull ? 4.4 : 7.2) + pad && hv.z > -11 - pad && hv.z < 10 + pad;
      };
      const updateBatch = (mesh, startIdx, maxCnt, activeCnt, isSheet, pad = 1.2) => {
        for (let i = 0; i < maxCnt; i++) {
          if (i >= activeCnt) {
            this.debrisDummy.scale.set(0, 0, 0);
            this.debrisDummy.updateMatrix();
            mesh.setMatrixAt(i, this.debrisDummy.matrix);
            if (isSheet) {
              trailArr[i * 6] = trailArr[i * 6 + 1] = trailArr[i * 6 + 2] = 0;
              trailArr[i * 6 + 3] = trailArr[i * 6 + 4] = trailArr[i * 6 + 5] = 0;
            }
            continue;
          }
          const d = this.debrisItems[startIdx + i];
          const vx = baseVx * d.speedMult;
          const vz = baseVz * d.speedMult;
          d.x += vx * dt;
          d.z += vz * dt;
          d.y += Math.sin(this.gustTimer * 2.5 + i) * 2.4 * dt;
          if (d.x > 34) d.x -= 68;
          else if (d.x < -34) d.x += 68;
          if (d.z > 34) d.z -= 68;
          else if (d.z < -34) d.z += 68;
          if (d.y < 0.8) d.y = 14 + Math.random() * 6;
          if (d.y > 22) d.y = 2 + Math.random() * 4;
          d.rx += d.vrx * dt;
          d.ry += d.vry * dt;
          d.rz += d.vrz * dt;

          const wxPos = anchorPos.x + d.x;
          const wyPos = anchorPos.y + d.y;
          const wzPos = anchorPos.z + d.z;
          const tvx = vx * 0.08, tvz = vz * 0.08;
          const inHull = nearHull(wxPos, wyPos, wzPos, pad) || (isSheet && nearHull(wxPos - tvx, wyPos, wzPos - tvz, 0.4)); // never fly through the tank
          this.debrisDummy.position.set(wxPos, wyPos, wzPos);
          this.debrisDummy.rotation.set(d.rx, d.ry, d.rz);
          this.debrisDummy.scale.setScalar(inHull ? 0 : 1);
          this.debrisDummy.updateMatrix();
          mesh.setMatrixAt(i, this.debrisDummy.matrix);

          if (isSheet && inHull) {
            const tidx = i * 6;
            trailArr[tidx] = trailArr[tidx + 1] = trailArr[tidx + 2] = 0;
            trailArr[tidx + 3] = trailArr[tidx + 4] = trailArr[tidx + 5] = 0;
          } else if (isSheet) {
            const tidx = i * 6;
            trailArr[tidx] = wxPos;
            trailArr[tidx + 1] = wyPos;
            trailArr[tidx + 2] = wzPos;
            trailArr[tidx + 3] = wxPos - vx * 0.08;
            trailArr[tidx + 4] = wyPos;
            trailArr[tidx + 5] = wzPos - vz * 0.08;
          }
        }
        mesh.instanceMatrix.needsUpdate = true;
      };

      updateBatch(this.sheetMesh, 0, this.sheetMax, sheetCount, true);
      updateBatch(this.barrelMesh, this.sheetMax, this.barrelMax, barrelCount, false);
      if (this.carMesh.visible) {
        updateBatch(this.carMesh, this.sheetMax + this.barrelMax, this.carMax, carCount, false, 3.0);
      }
      if (this.debrisTrails.visible) {
        this.debrisTrailGeo.attributes.position.needsUpdate = true;
      }
    }

    // Aftermath rainbow (no ground debris on open ocean)
    if (this.aftermathGroup.visible) {
      this.aftermathGroup.position.set(anchorPos.x, anchorPos.y, anchorPos.z);
      this.rainbowMat.opacity = 0.52 * s.aftermathBlend;
      if (this.groundDebrisMesh) this.groundDebrisMesh.visible = false;
    }

    // Reflective puddles on ground when wet (culled when player is inside!)
    const showPuddles = false && !this.isInside && this.wetness > 0.3 /* r13 owner: no puddles */ && this.qualityScale >= 0.5 && theme !== 'flooded';
    this.puddleMesh.visible = showPuddles;
    if (showPuddles) {
      this.puddleMat.opacity = Math.min(0.68, (this.wetness - 0.25) * 0.85);
      for (let i = 0; i < this.puddleCount; i++) {
        const pd = this.puddleData[i];
        this.splashDummy.position.set(anchorPos.x + pd.ox, anchorPos.y + 0.04, anchorPos.z + pd.oz);
        this.splashDummy.rotation.set(0, pd.rot, 0);
        this.splashDummy.scale.set(pd.sx, 1, pd.sz);
        this.splashDummy.updateMatrix();
        this.puddleMesh.setMatrixAt(i, this.splashDummy.matrix);
      }
      this.puddleMesh.instanceMatrix.needsUpdate = true;
    }

    // Update GPU-driven point cloud (only uniform update — zero JS array loops!)
    if (this.points.visible) {
      this.points.position.set(anchorPos.x, anchorPos.y - 1, anchorPos.z);
      const vx = this.windVec.x * (0.7 + this.gustStrength * 0.4) * dt;
      const vy = -s.fallSpeed * dt;
      const vz = this.windVec.z * (0.7 + this.gustStrength * 0.4) * dt;
      this._precipOffset.x = (this._precipOffset.x + vx) % this.boxSize;
      this._precipOffset.y = (this._precipOffset.y + vy + this.boxHeight * 10) % this.boxHeight;
      this._precipOffset.z = (this._precipOffset.z + vz) % this.boxSize;
    }

    // Update GPU-driven motion-blur rain streaks (only uniform update!)
    if (this.streakLines.visible) {
      this.streakLines.position.set(anchorPos.x, anchorPos.y - 1, anchorPos.z);
      const vx = this.windVec.x * (0.75 + this.gustStrength * 0.45);
      const vy = -s.fallSpeed;
      const vz = this.windVec.z * (0.75 + this.gustStrength * 0.45);
      const streakDt = s.streakDt;
      this._streakOffset.x = (this._streakOffset.x + vx * dt) % 48;
      this._streakOffset.y = (this._streakOffset.y + vy * dt + 240) % 24;
      this._streakOffset.z = (this._streakOffset.z + vz * dt) % 48;
      this._streakTail.set(vx * streakDt, vy * streakDt, vz * streakDt);
    }

    // Update ground splash ripples (culled when player is inside!)
    if (this.splashMesh.visible && !this.isInside) {
      for (let i = 0; i < this.splashCount; i++) {
        const sp = this.splashData[i];
        sp.phase = (sp.phase + dt * 2.8) % 1;
        const sc = 0.4 + sp.phase * 2.2;
        this.splashDummy.position.set(anchorPos.x + sp.ox, anchorPos.y + 0.06, anchorPos.z + sp.oz);
        this.splashDummy.rotation.set(0, 0, 0);
        this.splashDummy.scale.set(sc, sc, sc);
        this.splashDummy.updateMatrix();
        this.splashMesh.setMatrixAt(i, this.splashDummy.matrix);
      }
      this.splashMesh.instanceMatrix.needsUpdate = true;
      this.splashMat.opacity = 0.42;
    } else if (this.isInside) {
      this.splashMesh.visible = false;
    }

    // Update GPU-driven ground-hugging drifting snow (only uniform update!)
    const fromSnowy = this.transition.active && this._isSnowy(theme, this.transition.fromType);
    const toSnowy = this._isSnowy(theme, this.current);
    const driftFactor = !this.transition.active
      ? toSnowy ? 1 : 0
      : fromSnowy && toSnowy
      ? 1
      : toSnowy
      ? this.transition.t
      : fromSnowy
      ? 1 - this.transition.t
      : 0;
    const driftOp = s.driftOpacity * driftFactor;
    const showDrift = !this.isInside && driftOp > 0.005;
    this.driftPoints.visible = showDrift;
    if (showDrift) {
      this.driftPoints.position.set(anchorPos.x, anchorPos.y, anchorPos.z);
      this._driftOffset.x = (this._driftOffset.x + (this.windVec.x * 0.85 + 3.2) * dt) % 60;
      this._driftOffset.z = (this._driftOffset.z + (this.windVec.z * 0.65 + 1.5) * dt) % 60;
      this.driftMat.uniforms.uTime.value = this.gustTimer;
      this.driftMat.uniforms.uOpacity.value = driftOp;
    }
  }
}
