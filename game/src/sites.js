// The Meridian Expanse: twelve sites worth reaching, hand-placed so the map
// is a route, not a scatter — the near sites teach the loop, the far ones pay
// for the fuel to reach them. Positions are fixed; only the decoration
// (stars, rocks, clouds) is seeded.
//
// kind: planet | station | derelict | anomaly | field | comet | ruin
// yield: what charting the site pays — data is the survey score, credits buy fuel.

export const SITES = [
  {
    id: 'port-meridian', name: 'PORT MERIDIAN', kind: 'station',
    x: 840, y: 4360, radius: 46,
    base: '#c8d2e0', accent: '#f2c94c',
    data: 0, credits: 0,
    blurb: 'Home station. Dock to refuel — 40 CR fills the tanks.',
  },
  {
    id: 'aureline', name: 'AURELINE', kind: 'planet',
    x: 1900, y: 3560, radius: 64,
    base: '#2f7fd0', accent: '#7fd4ff', rings: false,
    data: 120, credits: 25,
    blurb: 'Ocean world. Glass seas under a thin sky — the first chart of the run.',
  },
  {
    id: 'kestrels-rest', name: "KESTREL'S REST", kind: 'derelict',
    x: 2900, y: 4300, radius: 38,
    base: '#9aa7b8', accent: '#e5534b',
    data: 80, credits: 60,
    blurb: 'A dead survey hauler, holds still warm. Salvage crews pay well for its log.',
  },
  {
    id: 'cinder', name: 'CINDER', kind: 'planet',
    x: 3780, y: 3120, radius: 58,
    base: '#c33d21', accent: '#ffb347', rings: false,
    data: 140, credits: 30,
    blurb: 'Volcanic world. Rivers of light under a black crust.',
  },
  {
    id: 'tessel', name: 'TESSEL', kind: 'planet',
    x: 4700, y: 4100, radius: 88,
    base: '#d9a441', accent: '#f7e08a', rings: true,
    data: 100, credits: 20,
    blurb: 'Ringed gas giant. Skim helium-3 here — +40 fuel, free, once a visit.',
  },
  {
    id: 'shatter', name: 'THE SHATTER', kind: 'field',
    x: 5800, y: 3300, radius: 120,
    base: '#8a7a5c', accent: '#d8c690',
    data: 70, credits: 80,
    blurb: 'A broken moon, still falling. Rich ore — and rocks that do not move aside.',
  },
  {
    id: 'pale-signal', name: 'THE PALE SIGNAL', kind: 'anomaly',
    x: 6360, y: 1960, radius: 44,
    base: '#b9a7ff', accent: '#efe6ff',
    data: 200, credits: 40,
    blurb: 'Something out here is broadcasting primes. The biggest find in the sector.',
  },
  {
    id: 'long-winter', name: 'LONG WINTER', kind: 'comet',
    x: 5240, y: 1240, radius: 34,
    base: '#bfe9ff', accent: '#ffffff',
    data: 150, credits: 35,
    blurb: 'A comet with a tail like a road. Its ice remembers the old sun.',
  },
  {
    id: 'vhark', name: 'VHARK', kind: 'planet',
    x: 4100, y: 1640, radius: 60,
    base: '#9fd8e8', accent: '#ffffff', rings: false,
    data: 110, credits: 25,
    blurb: 'Ice world. Blue-white plains, and something moving under the floes.',
  },
  {
    id: 'mire', name: 'MIRE', kind: 'planet',
    x: 2840, y: 1960, radius: 56,
    base: '#4d8a4a', accent: '#a8e063', rings: false,
    data: 90, credits: 20,
    blurb: 'Swamp world. Green haze, slow rain, patient life.',
  },
  {
    id: 'first-lantern', name: 'FIRST LANTERN', kind: 'ruin',
    x: 1520, y: 1120, radius: 42,
    base: '#d8b25c', accent: '#fff3c4',
    data: 180, credits: 45,
    blurb: 'A ruin older than the sector charts. Someone lit a lamp here first.',
  },
  {
    id: 'obsidian', name: 'OBSIDIAN', kind: 'planet',
    x: 660, y: 2300, radius: 62,
    base: '#4a3d63', accent: '#a58fd0', rings: false,
    data: 130, credits: 30,
    blurb: 'Dark rock under a violet sky. Heavy, quiet, worth the detour.',
  },
];

/** Radiation clouds: inside one, fuel drains fast. Marked on the map. */
export const CLOUDS = [
  { x: 3400, y: 2500, radius: 340 },
  { x: 5800, y: 2500, radius: 320 },
];

/** Where the ship launches from: beside Port Meridian. */
export const LAUNCH = { x: 840, y: 4040 };

/** The far site, used to size the opening frame: the survey's long goal. */
export function totalData() {
  return SITES.reduce((sum, site) => sum + site.data, 0);
}
