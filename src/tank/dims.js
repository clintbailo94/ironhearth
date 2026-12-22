// r29: one source of truth for the size of the boat. Everything (interior, exterior, player, dog, ocean cut-out,
// weather clipping) reads these numbers. The boat is ~19.2m long x 9.2m wide: double the r28 length and beam.
// Local axes: -Z = bow, +X = starboard, Y up.
export const BODY_SCALE_X = 1.0;
export const LAYOUT_VERSION = 29;

export const LOWER_FLOOR_Y = 0.35;  // below deck (2.08m headroom)
export const UPPER_FLOOR_Y = 2.55;  // main deck
export const ROOF_Y = 4.95;         // open-air bridge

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

/** Half width of the walkable main deck at a given Z (tapers toward the bow). */
export function deckHalfX(z) {
  if (z > DECK.taperZ) return DECK.halfX;
  const t = Math.min(1, (DECK.taperZ - z) / (DECK.taperZ - DECK.foreZ));
  return DECK.halfX + (DECK.bowHalfX - DECK.halfX) * t;
}

/** Distance a circle of radius r pokes past the outer limits of a floor (0 = fully on the deck). */
export function boundsOverlap(x, z, floor, r) {
  let hx, z0, z1;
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
  if (floor === 2) return false;
  return Math.abs(x) < CABIN.halfX + 0.08 && z > CABIN.z0 - 0.08 && z < CABIN.z1 + 0.08;
}

/** Which room a spot belongs to (used for lights, sound and room names). */
export function roomAt(x, z, floor) {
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
};
