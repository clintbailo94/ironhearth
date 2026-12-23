// r29: one source of truth for the size of the boat. Everything (interior, exterior, player, dog, ocean cut-out,
// weather clipping) reads these numbers. The boat is ~19.2m long x 9.2m wide: double the r28 length and beam.
// Local axes: -Z = bow, +X = starboard, Y up.
// r31: a third, much smaller boat (the sloop) has its own numbers. setVessel() swaps them in place, so every file that
// imports them keeps working (floor heights are live bindings, the objects are changed in place).
export const BODY_SCALE_X = 1.0;
export const LAYOUT_VERSION = 29;

export let LOWER_FLOOR_Y = 0.35;  // below deck (2.08m headroom)
export let UPPER_FLOOR_Y = 2.55;  // main deck
export let ROOF_Y = 4.95;         // open-air bridge

export const HULL = { halfX: 4.62, bowZ: -10.9, sternZ: 10.1 };

// Below deck
export const LOW = {
  halfX: 4.46, z0: -6.9, z1: 7.1,
  corrX0: -1.05, corrX1: 0.15,        // corridor
  lobbyX1: 1.20,                      // lobby (aft of the stairs) widens to here
  suiteZ: -2.6,                       // grand suite is forward of this
  bedZ: 0.9, wetZ: 2.9,               // port: bedroom | wet room | reading nook
  cineZ: 2.1,                         // starboard: cinema | storage
  engZ: 4.4,                          // engine room is aft of this
};
// Main deck cabin (inside face of the walls) and outside decks
export const CABIN = { halfX: 3.45, z0: -4.4, z1: 3.6 };
export const DECK = { halfX: 4.36, aftZ: 8.42, foreZ: -9.0, taperZ: -6.8, bowHalfX: 1.95 };
// Bridge
export const FLY = { halfX: 3.45, z0: -2.95, z1: 5.7 };

export const STAIR1 = { x0: 0.25, x1: 1.15, zBottom: 1.20, zTop: -1.20 }; // below deck -> main deck
export const STAIR2 = { x0: -3.38, x1: -2.48, zBottom: 0.90, zTop: 3.10 }; // main deck -> bridge

export const STAIRCASES = [
  { id: 'hullToMain', fromFloor: 0, toFloor: 1, axis: 'z', minX: STAIR1.x0, maxX: STAIR1.x1, zBottom: STAIR1.zBottom, zTop: STAIR1.zTop, yBottom: LOWER_FLOOR_Y, yTop: UPPER_FLOOR_Y },
  { id: 'mainToBridge', fromFloor: 1, toFloor: 2, axis: 'z', minX: STAIR2.x0, maxX: STAIR2.x1, zBottom: STAIR2.zBottom, zTop: STAIR2.zTop, yBottom: UPPER_FLOOR_Y, yTop: ROOF_Y },
];

// ---------------------------------------------------------------- the sloop (r31)
// Drawn after the Burgess Ten Metre one-design of 1927 at full size: 17.9 m over all, 11.3 m on the waterline, 3.24 m beam.
export let VESSEL = 'catamaran';
const small_ = (t) => t === 'sloop' || t === 'ketch';
/** True on the two small sailing boats (the sloop and, since r32, the ketch): one cabin below, a cockpit and a deck with sheer. */
export const isSloop = () => small_(VESSEL);
export const isKetch = () => VESSEL === 'ketch';

// Smooth curve through control points that never overshoots between them (monotone cubic)
function curve(zs, vs) {
  const n = zs.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((vs[i + 1] - vs[i]) / (zs[i + 1] - zs[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  return (z) => {
    if (z <= zs[0]) return vs[0];
    if (z >= zs[n - 1]) return vs[n - 1];
    let i = 0; while (z > zs[i + 1]) i++;
    const h = zs[i + 1] - zs[i], t = (z - zs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * vs[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * vs[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}
const slBeam = curve([-9, -8, -6.5, -5, -3, -1, 0.8, 3, 5, 7, 8.9], [0.02, 0.36, 0.76, 1.08, 1.4, 1.57, 1.62, 1.57, 1.4, 1.08, 0.55]);
const slSheer = curve([-9, -5, -1, 2.5, 6, 8.9], [2.3, 2.08, 1.92, 1.86, 1.9, 1.98]);
const slBottom = curve([-9, -8.2, -7, -5.6, -4, -2.6, -1, 0.8, 3, 4.8, 5.9, 7.4, 8.9], [2.27, 1.78, 1.34, 0.88, 0.2, -0.1, -0.24, -0.28, -0.05, 0.5, 0.88, 1.3, 1.62]);
const SLOOP_SL = {
  bow: -9, stern: 8.9, beam: slBeam, deckY: slSheer, bottom: slBottom,
  roof: { z0: -3.5, z1: 2.2, top: 2.42 },              // coachroof (low cabin top)
  well: { z0: 2.2, z1: 5.5, hx: 0.42, bench: 0.8, coam: 0.87, rampZ: 2.82, floorY: 1.28 }, // cockpit
  portY: 2.15, ports: [[-2.6, 0.13], [-1.3, 0.2], [0.1, 0.2], [1.25, 0.2]], sky: { hx: 0.24, z0: -0.95, z1: -0.25 }, // portlights, skylight
  hatch: { hx: 0.36, z0: 1.05 },                       // companionway opening in the coachroof
  bulk: -2.1,                                          // main bulkhead at the mast
  foreStep: -2.22, foreY: 0.3,                         // the forepeak floor is one step up, the hull rises there
  helm: { z: 4.62 },
  masts: [-2.05], headsZ: -1.15, spawn: [0.05, 0.08, 0.72], board: [0, 7.95], wellSpot: [0, 3.2],
  spray: 3.2, fo: 5.4, si: 1.25, chase: 27, clip: { top: [1.7, 2.44], topZ: [-3.5, 2.2], low: [1.45, 0.05, 1.86], lowZ: [-6, 2.15] },
};

// The ketch (r32), drawn after Suhaili: 9.88 m hull, 8.53 m on the waterline, 3.37 m beam, 1.67 m draught, pointed at both ends.
const kBeam = curve([-4.95, -4.75, -4.4, -3.8, -3, -2, -1, 0.2, 1.4, 2.6, 3.6, 4.2, 4.65, 4.95], [0.03, 0.2, 0.47, 0.85, 1.2, 1.48, 1.63, 1.685, 1.66, 1.52, 1.22, 0.88, 0.45, 0.04]);
const kSheer = curve([-4.95, -3, -1, 1, 2.8, 4.95], [2.42, 2.16, 1.97, 1.89, 1.93, 2.14]);
const kBottom = curve([-4.95, -4.8, -4.5, -4.2, -3.6, -2.7, -1.4, 0, 1.5, 2.4, 3, 3.7, 4.1, 4.42, 4.7, 4.95], [2.34, 1.75, 1.22, 0.86, 0.36, -0.03, -0.29, -0.38, -0.34, -0.22, -0.03, 0.28, 0.52, 0.9, 1.52, 2.06]);
const KETCH_SL = {
  bow: -4.95, stern: 4.95, beam: kBeam, deckY: kSheer, bottom: kBottom,
  roof: { z0: -2.5, z1: 1.95, top: 2.42 },
  well: { z0: 1.95, z1: 3.55, hx: 0.42, bench: 0.8, coam: 0.87, rampZ: 2.6, floorY: 1.28 },
  portY: 2.17, ports: [[-0.95, 0.115, 0.115], [0.75, 0.115, 0.115]], sky: { hx: 0.24, z0: -0.62, z1: -0.02 },
  hatch: { hx: 0.36, z0: 0.8 },
  bulk: -1.55, foreStep: -1.67, foreY: 0.3,
  helm: { z: 3.0 },
  masts: [-1.5, 3.74], headsZ: -99, spawn: [0.05, 0.08, 0.45], board: [0.45, 4.05], wellSpot: [0, 2.9],
  spray: 1.1, fo: 3.4, si: 1.3, chase: 17, clip: { top: [1.7, 2.44], topZ: [-2.5, 1.95], low: [1.5, 0.05, 1.84], lowZ: [-3.9, 1.9] },
};
/** The small boat you are on. Changed in place by setVessel(). */
export const SL = { ...SLOOP_SL };
SL.coTop = (z) => SL.deckY(z) + 0.24 - 0.02 * (z - SL.well.z0); // top of the boards round the cockpit
SL.roofHalf = (z) => Math.min(0.92, SL.beam(z) - 0.6);
/** Outside half width of the sloop's hull at a height. */
SL.half = (z, y) => {
  const b = SL.bottom(z), t = Math.min(1, Math.max(0, (y - b) / (SL.deckY(z) - b)));
  return SL.beam(z) * Math.pow(t * (2 - t), 0.45);
};

const SLOOP = {
  floors: [0.08, 1.28, 12],
  HULL: { halfX: 1.62, bowZ: -9, sternZ: 8.9 },
  LOW: { halfX: 1.4, z0: -3.45, z1: 2.1 },
  CABIN: { halfX: 0.92, z0: -3.5, z1: 2.2 },
  DECK: { halfX: 1.62, aftZ: 8.3, foreZ: -8.1, taperZ: -8.1, bowHalfX: 0.4 },
  FLY: { halfX: 0.9, z0: -3, z1: 2 },
  stairs: [{ id: 'hullToMain', fromFloor: 0, toFloor: 1, axis: 'z', minX: -0.34, maxX: 0.34, zBottom: 1.1, zTop: 2.22, yBottom: 0.08, yTop: 1.28 }],
};
const KETCH = {
  floors: [0.08, 1.28, 12],
  HULL: { halfX: 1.685, bowZ: -4.95, sternZ: 4.95 },
  LOW: { halfX: 1.45, z0: -2.34, z1: 1.85 },
  CABIN: { halfX: 0.92, z0: -2.5, z1: 1.95 },
  DECK: { halfX: 1.685, aftZ: 4.5, foreZ: -4.3, taperZ: -4.3, bowHalfX: 0.4 },
  FLY: { halfX: 0.9, z0: -2, z1: 1.8 },
  stairs: [{ id: 'hullToMain', fromFloor: 0, toFloor: 1, axis: 'z', minX: -0.34, maxX: 0.34, zBottom: 0.85, zTop: 1.97, yBottom: 0.08, yTop: 1.28 }],
};
const BIG = {
  floors: [LOWER_FLOOR_Y, UPPER_FLOOR_Y, ROOF_Y], HULL: { ...HULL }, LOW: { ...LOW }, CABIN: { ...CABIN }, DECK: { ...DECK }, FLY: { ...FLY },
  stairs: [...STAIRCASES],
};
/** Swap to the numbers of the chosen boat. Returns true when the layout really changed (big boats share one). */
export function setVessel(type) {
  const was = layoutTag();
  VESSEL = type;
  if (was === layoutTag()) return false;
  if (isSloop()) Object.assign(SL, isKetch() ? KETCH_SL : SLOOP_SL);
  const d = isKetch() ? KETCH : isSloop() ? SLOOP : BIG;
  [LOWER_FLOOR_Y, UPPER_FLOOR_Y, ROOF_Y] = d.floors;
  for (const [o, k] of [[HULL, 'HULL'], [LOW, 'LOW'], [CABIN, 'CABIN'], [DECK, 'DECK'], [FLY, 'FLY']]) Object.assign(o, d[k]);
  STAIRCASES.splice(0, STAIRCASES.length, ...d.stairs);
  return true;
}
/** Saved positions only fit the boat they were saved on. */
export const layoutTag = (type = VESSEL) => (type === 'sloop' ? 'sloop-31' : type === 'ketch' ? 'ketch-32' : LAYOUT_VERSION);

/** Floor height at a spot. Flat decks on the big boats; on the sloop the deck has sheer and the cockpit is sunk into it. */
export function floorYAt(x, z, floor) {
  if (!isSloop()) return floor === 2 ? ROOF_Y : floor === 1 ? UPPER_FLOOR_Y : LOWER_FLOOR_Y;
  if (floor === 0) return z < SL.foreStep ? SL.foreY : LOWER_FLOOR_Y;
  const w = SL.well, ax = Math.abs(x);
  if (z < w.z0 || z > w.z1 || ax > w.coam + 0.1) return SL.deckY(z);
  if (ax <= w.hx + 0.05) return UPPER_FLOOR_Y;
  // two steps up to the side deck at the front of the cockpit
  return UPPER_FLOOR_Y + (SL.deckY(z) - UPPER_FLOOR_Y) * Math.min(1, (ax - w.hx - 0.05) / (w.coam + 0.05 - w.hx));
}
/** Lowest thing above a spot on the floor below deck. */
export function ceilingAt(x, z, floor) {
  if (!isSloop()) return floor === 0 ? UPPER_FLOOR_Y - 0.24 : floor === 1 ? ROOF_Y - 0.24 : Infinity;
  if (floor !== 0) return Infinity;
  if (z > SL.roof.z0 + 0.1 && Math.abs(x) < SL.roofHalf(z) - 0.06) return SL.roof.top - 0.14;
  return SL.deckY(z) - 0.12;
}

const BIG_HOME = { floor: 1, pos: [-0.35, 2.55, 2.35] };
/** Safe spot: where you start, and where people go when the weather is bad. */
export const homeSpot = () => (isSloop() ? { floor: 0, pos: SL.spawn } : BIG_HOME);
/** Where you come back on board from the water. */
export const boardSpot = () => (isSloop() ? [SL.board[0], SL.deckY(SL.board[1]), SL.board[1]] : [0.75, UPPER_FLOOR_Y, DECK.aftZ - 0.5]);

/** Half width of the walkable main deck at a given Z (tapers toward the bow). */
export function deckHalfX(z) {
  if (isSloop()) return SL.beam(z);
  if (z > DECK.taperZ) return DECK.halfX;
  const t = Math.min(1, (DECK.taperZ - z) / (DECK.taperZ - DECK.foreZ));
  return DECK.halfX + (DECK.bowHalfX - DECK.halfX) * t;
}

/** Distance a circle of radius r pokes past the outer limits of a floor (0 = fully on the deck). */
export function boundsOverlap(x, z, floor, r) {
  let hx, z0, z1;
  if (isSloop()) {
    if (floor === 0) { hx = Math.min(SL.half(z, floorYAt(x, z, 0) + 0.35), SL.half(z, 1.5)) - 0.04; z0 = LOW.z0; z1 = LOW.z1; }
    else { hx = Math.min(SL.beam(z - r), SL.beam(z + r)) + 0.1; z0 = DECK.foreZ; z1 = DECK.aftZ; } // feet stay inside the toe rail
  } else
  if (floor === 2) { hx = FLY.halfX - 0.05; z0 = FLY.z0 + 0.05; z1 = FLY.z1 - 0.05; }
  else if (floor === 1) { hx = deckHalfX(z - r) - 0.04; z0 = DECK.foreZ; z1 = DECK.aftZ; }
  else { hx = LOW.halfX - 0.05; z0 = LOW.z0 + 0.05; z1 = LOW.z1 - 0.05; }
  let o = 0;
  if (x < -hx + r) o += -hx + r - x;
  if (x > hx - r) o += x - hx + r;
  if (z < z0 + r) o += z0 + r - z;
  if (z > z1 - r) o += z - z1 + r;
  return o;
}

/** True when a spot is under cover (cabin or below deck). */
export function isIndoorSpot(x, z, floor) {
  if (floor === 0) return true;
  if (floor === 2 || isSloop()) return false;
  return Math.abs(x) < CABIN.halfX + 0.08 && z > CABIN.z0 - 0.08 && z < CABIN.z1 + 0.08;
}

/** Which room a spot belongs to (used for lights, sound and room names). */
export function roomAt(x, z, floor) {
  if (isSloop()) {
    if (floor === 0) return z < SL.bulk ? 'forepeak' : x < -0.3 && z < SL.headsZ ? 'heads' : 'cabin';
    if (z < SL.roof.z0) return 'foredeck';
    return z > SL.well.z0 && Math.abs(x) < SL.well.coam ? 'cockpit' : z > SL.well.z1 ? 'cockpit' : 'sidedeck';
  }
  if (floor === 2) return 'bridge';
  if (floor === 1) {
    if (isIndoorSpot(x, z, 1)) return 'saloon';
    if (z < CABIN.z0) return 'foredeck';
    return z > CABIN.z1 ? 'cockpit' : 'sidedeck';
  }
  if (z < LOW.suiteZ) return 'suite';
  if (z > LOW.engZ) return 'engine';
  if (x < LOW.corrX0) return z < LOW.bedZ ? 'bedroom' : z < LOW.wetZ ? 'wetroom' : 'hallway';
  if (x > LOW.lobbyX1) return z < LOW.cineZ ? 'cinema' : 'storage';
  return 'hallway';
}
export const ROOM_NAMES = {
  bridge: 'Bridge', saloon: 'Saloon', foredeck: 'Foredeck Lounge', cockpit: 'Aft Deck', sidedeck: 'Side Deck',
  suite: 'Grand Suite (Below Deck)', engine: 'Engine Room (Below Deck)', bedroom: 'Master Bedroom (Below Deck)',
  wetroom: 'Wet Room (Below Deck)', cinema: 'Entertainment Room (Below Deck)', storage: 'Storage & Provisions (Below Deck)',
  hallway: 'Below-Deck Hallway',
  cabin: 'Main Cabin', forepeak: 'Forward Cabin', heads: 'Washroom',
};
const SLOOP_NAMES = { cockpit: 'Cockpit', foredeck: 'Foredeck', sidedeck: 'Side Deck' };
export const roomName = (id) => (isSloop() && SLOOP_NAMES[id]) || ROOM_NAMES[id];
