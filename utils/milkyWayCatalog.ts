import { PlanetPresetKey, StarPresetKey } from '../constants';

export interface MappedExoplanet {
  id: string;
  name: string;
  presetKey: PlanetPresetKey;
  semiMajorAxisAu: number; // Real semi-major axis in AU
  visualOrbitR: number;    // Compressed logarithmic visual orbit radius (world units at planetary scale)
  orbitalPeriodDays: number;
  radiusEarth: number;
  visualRadius: number;    // Visual radius in local planetary-system world units
  planetClass: string;
  habitableZone: boolean;
  discoveryYear: number;
  discoveryMission: string;
  color: string;
  initialPhase: number;
}

export interface MappedStarSystem {
  id: string;
  name: string;
  catalogId: string;
  spectralType: string;
  starPresetKey: StarPresetKey;
  starColor: string;
  massSolar: number;
  distanceEarthLy: number;
  galacticLongitudeDeg: number; // l (0° = toward Sgr A*, 90° = direction of galactic rotation)
  galacticRadiusLy: number;     // Distance from Galactic Center (Sgr A*)
  arm: string;
  /** World-space position inside Milky Way (centered at Sgr A* = 0,0; galaxy radius = 1800) */
  pos: { x: number; y: number };
  hasConfirmedPlanets: boolean;
  surveySource: string;
  summary: string;
  habitableZoneVisualRange?: [number, number]; // [innerR, outerR] in local system world units
  planets: MappedExoplanet[];
}

export const MILKY_WAY_RADIUS = 1800; // 1800 world units = 52,850 ly (~105,700 ly diameter)
export const MILKY_WAY_LY_PER_UNIT = 52850 / MILKY_WAY_RADIUS; // ~29.36 ly per world unit
export const SOL_WORLD_POS = { x: 0, y: 908 }; // ~26,670 ly from Sgr A* along the Orion–Cygnus Spur

/**
 * Helper to place a real Solar-Neighborhood or Orion-Spur system using its true
 * galactic longitude (l) and a compressed logarithmic offset from Sol so nearby
 * mapped systems remain clearly distinguishable while preserving real direction
 * relative to the Galactic Center (l = 0° points toward -y = Sgr A*).
 */
const fromSolGalactic = (
  distanceLy: number,
  longitudeDeg: number
): { x: number; y: number } => {
  if (distanceLy <= 0) return { ...SOL_WORLD_POS };
  // Logarithmic radial mapping near Sol so 4 ly..150 ly systems don't overlap on top of Sol,
  // while distant systems (>1000 ly) smoothly converge toward true galactocentric scale.
  const visualDist =
    distanceLy < 300
      ? 16 + Math.log10(distanceLy + 1) * 34
      : Math.min(720, distanceLy / MILKY_WAY_LY_PER_UNIT);
  const rad = (longitudeDeg * Math.PI) / 180;
  // l = 0° -> toward Galactic Center (0, -1); l = 90° -> clockwise/direction of rotation (+1, 0)
  return {
    x: SOL_WORLD_POS.x + Math.sin(rad) * visualDist,
    y: SOL_WORLD_POS.y - Math.cos(rad) * visualDist,
  };
};

export const MILKY_WAY_SPIRAL_ARMS = [
  {
    name: 'Perseus Arm',
    labelPos: { x: -820, y: 820 },
    angleOffset: 0.45,
    pitch: 0.215,
    weight: 1.0,
  },
  {
    name: 'Scutum–Centaurus Arm',
    labelPos: { x: 760, y: -740 },
    angleOffset: Math.PI + 0.45,
    pitch: 0.215,
    weight: 1.0,
  },
  {
    name: 'Sagittarius–Carina Arm',
    labelPos: { x: 640, y: 520 },
    angleOffset: 1.98,
    pitch: 0.215,
    weight: 0.72,
  },
  {
    name: 'Norma–Outer Arm',
    labelPos: { x: -780, y: -560 },
    angleOffset: Math.PI + 1.98,
    pitch: 0.215,
    weight: 0.68,
  },
  {
    name: 'Orion–Cygnus Spur',
    labelPos: { x: 240, y: 970 },
    angleOffset: 1.22,
    pitch: 0.215,
    weight: 0.55,
  },
] as const;

/**
 * Curated Milky Way catalog grounded in Gaia DR3, NASA Exoplanet Archive, and IAU data.
 * Only systems with `hasConfirmedPlanets: true` unlock deep planetary-orbit zoom.
 */
export const MAPPED_MILKY_WAY_SYSTEMS: MappedStarSystem[] = [
  {
    id: 'mw-sol',
    name: 'Solar System (Sol)',
    catalogId: 'Sol · G2V',
    spectralType: 'G2V',
    starPresetKey: 'SUN',
    starColor: '#fbbf24',
    massSolar: 1.0,
    distanceEarthLy: 0,
    galacticLongitudeDeg: 0,
    galacticRadiusLy: 26670,
    arm: 'Orion–Cygnus Spur',
    pos: { ...SOL_WORLD_POS },
    hasConfirmedPlanets: true,
    surveySource: 'IAU / NASA JPL Ephemeris',
    summary: 'Our home planetary system orbiting Sagittarius A* every ~230 million years along the inner edge of the Orion–Cygnus Spur.',
    habitableZoneVisualRange: [0.36, 0.54],
    planets: [
      { id: 'sol-mercury', name: 'Mercury', presetKey: 'MERCURY', semiMajorAxisAu: 0.39, visualOrbitR: 0.20, orbitalPeriodDays: 88, radiusEarth: 0.38, visualRadius: 0.018, planetClass: 'Terrestrial', habitableZone: false, discoveryYear: -3000, discoveryMission: 'Ancient / MESSENGER', color: '#a8a29e', initialPhase: 0.4 },
      { id: 'sol-venus', name: 'Venus', presetKey: 'VENUS', semiMajorAxisAu: 0.72, visualOrbitR: 0.30, orbitalPeriodDays: 225, radiusEarth: 0.95, visualRadius: 0.025, planetClass: 'Terrestrial', habitableZone: false, discoveryYear: -3000, discoveryMission: 'Ancient / Magellan', color: '#e5c17b', initialPhase: 1.8 },
      { id: 'sol-earth', name: 'Earth', presetKey: 'EARTH', semiMajorAxisAu: 1.00, visualOrbitR: 0.42, orbitalPeriodDays: 365.25, radiusEarth: 1.0, visualRadius: 0.027, planetClass: 'Ocean Terrestrial', habitableZone: true, discoveryYear: 0, discoveryMission: 'Home World', color: '#38bdf8', initialPhase: 3.1 },
      { id: 'sol-mars', name: 'Mars', presetKey: 'MARS', semiMajorAxisAu: 1.52, visualOrbitR: 0.54, orbitalPeriodDays: 687, radiusEarth: 0.53, visualRadius: 0.021, planetClass: 'Terrestrial', habitableZone: false, discoveryYear: -3000, discoveryMission: 'Ancient / Mars Rovers', color: '#d96b43', initialPhase: 4.5 },
      { id: 'sol-jupiter', name: 'Jupiter', presetKey: 'JUPITER', semiMajorAxisAu: 5.20, visualOrbitR: 0.76, orbitalPeriodDays: 4333, radiusEarth: 11.2, visualRadius: 0.050, planetClass: 'Gas Giant', habitableZone: false, discoveryYear: -3000, discoveryMission: 'Ancient / Juno', color: '#d99b66', initialPhase: 0.9 },
      { id: 'sol-saturn', name: 'Saturn', presetKey: 'SATURN', semiMajorAxisAu: 9.58, visualOrbitR: 1.00, orbitalPeriodDays: 10759, radiusEarth: 9.45, visualRadius: 0.044, planetClass: 'Ringed Gas Giant', habitableZone: false, discoveryYear: -3000, discoveryMission: 'Ancient / Cassini', color: '#e2c58a', initialPhase: 2.6 },
      { id: 'sol-uranus', name: 'Uranus', presetKey: 'URANUS', semiMajorAxisAu: 19.2, visualOrbitR: 1.24, orbitalPeriodDays: 30687, radiusEarth: 4.01, visualRadius: 0.034, planetClass: 'Ice Giant', habitableZone: false, discoveryYear: 1781, discoveryMission: 'Herschel / Voyager 2', color: '#7dd3fc', initialPhase: 4.9 },
      { id: 'sol-neptune', name: 'Neptune', presetKey: 'NEPTUNE', semiMajorAxisAu: 30.1, visualOrbitR: 1.46, orbitalPeriodDays: 60190, radiusEarth: 3.88, visualRadius: 0.033, planetClass: 'Ice Giant', habitableZone: false, discoveryYear: 1846, discoveryMission: 'Le Verrier / Voyager 2', color: '#3b82f6', initialPhase: 5.8 },
    ],
  },
  {
    id: 'mw-proxima',
    name: 'Proxima Centauri',
    catalogId: 'Alpha Cen C · M5.5Ve',
    spectralType: 'M5.5Ve',
    starPresetKey: 'BETELGEUSE',
    starColor: '#f87171',
    massSolar: 0.122,
    distanceEarthLy: 4.246,
    galacticLongitudeDeg: 313.9,
    galacticRadiusLy: 26667,
    arm: 'Orion–Cygnus Spur',
    pos: fromSolGalactic(4.246, 313.9),
    hasConfirmedPlanets: true,
    surveySource: 'ESO HARPS / ESPRESSO / Gaia DR3',
    summary: 'Closest known star to the Sun, hosting temperate rocky exoplanet Proxima b inside its compact habitable zone.',
    habitableZoneVisualRange: [0.42, 0.66],
    planets: [
      { id: 'prox-d', name: 'Proxima d', presetKey: 'MERCURY', semiMajorAxisAu: 0.029, visualOrbitR: 0.28, orbitalPeriodDays: 5.12, radiusEarth: 0.81, visualRadius: 0.022, planetClass: 'Sub-Earth', habitableZone: false, discoveryYear: 2022, discoveryMission: 'VLT ESPRESSO', color: '#a8a29e', initialPhase: 0.7 },
      { id: 'prox-b', name: 'Proxima b', presetKey: 'EARTH', semiMajorAxisAu: 0.049, visualOrbitR: 0.52, orbitalPeriodDays: 11.19, radiusEarth: 1.07, visualRadius: 0.028, planetClass: 'Temperate Terrestrial', habitableZone: true, discoveryYear: 2016, discoveryMission: 'ESO HARPS', color: '#38bdf8', initialPhase: 2.9 },
    ],
  },
  {
    id: 'mw-tau-ceti',
    name: 'Tau Ceti',
    catalogId: 'HD 10700 · G8V',
    spectralType: 'G8V',
    starPresetKey: 'SUN',
    starColor: '#fcd34d',
    massSolar: 0.783,
    distanceEarthLy: 11.91,
    galacticLongitudeDeg: 173.1,
    galacticRadiusLy: 26681,
    arm: 'Orion–Cygnus Spur',
    pos: fromSolGalactic(11.91, 173.1),
    hasConfirmedPlanets: true,
    surveySource: 'Keck HIRES / HARPS / Gaia DR3',
    summary: 'Nearby metal-poor Sun-like star surrounded by a dense debris disk and four mapped super-Earth candidates.',
    habitableZoneVisualRange: [0.58, 0.92],
    planets: [
      { id: 'tc-g', name: 'Tau Ceti g', presetKey: 'MERCURY', semiMajorAxisAu: 0.133, visualOrbitR: 0.26, orbitalPeriodDays: 20.0, radiusEarth: 1.18, visualRadius: 0.023, planetClass: 'Hot Super-Earth', habitableZone: false, discoveryYear: 2017, discoveryMission: 'HARPS / HIRES', color: '#a8a29e', initialPhase: 0.5 },
      { id: 'tc-h', name: 'Tau Ceti h', presetKey: 'VENUS', semiMajorAxisAu: 0.243, visualOrbitR: 0.42, orbitalPeriodDays: 49.4, radiusEarth: 1.19, visualRadius: 0.024, planetClass: 'Warm Super-Earth', habitableZone: false, discoveryYear: 2017, discoveryMission: 'HARPS / HIRES', color: '#e5c17b', initialPhase: 2.1 },
      { id: 'tc-e', name: 'Tau Ceti e', presetKey: 'EARTH', semiMajorAxisAu: 0.538, visualOrbitR: 0.68, orbitalPeriodDays: 162.9, radiusEarth: 1.81, visualRadius: 0.030, planetClass: 'Super-Earth', habitableZone: true, discoveryYear: 2012, discoveryMission: 'HARPS / HIRES', color: '#38bdf8', initialPhase: 3.8 },
      { id: 'tc-f', name: 'Tau Ceti f', presetKey: 'MARS', semiMajorAxisAu: 1.334, visualOrbitR: 1.02, orbitalPeriodDays: 636.1, radiusEarth: 1.81, visualRadius: 0.030, planetClass: 'Outer Super-Earth', habitableZone: false, discoveryYear: 2012, discoveryMission: 'HARPS / HIRES', color: '#d96b43', initialPhase: 5.2 },
    ],
  },
  {
    id: 'mw-gj667c',
    name: 'Gliese 667C',
    catalogId: 'GJ 667C · M1.5V',
    spectralType: 'M1.5V',
    starPresetKey: 'BETELGEUSE',
    starColor: '#fb923c',
    massSolar: 0.33,
    distanceEarthLy: 23.62,
    galacticLongitudeDeg: 351.8,
    galacticRadiusLy: 26646,
    arm: 'Orion–Cygnus Spur',
    pos: fromSolGalactic(23.62, 351.8),
    hasConfirmedPlanets: true,
    surveySource: 'ESO HARPS / Gaia DR3',
    summary: 'Red dwarf member of a triple star system in Scorpius with super-Earth GJ 667Cc receiving ~90% of Earth insolation.',
    habitableZoneVisualRange: [0.44, 0.80],
    planets: [
      { id: 'gj667-b', name: 'GJ 667C b', presetKey: 'VENUS', semiMajorAxisAu: 0.050, visualOrbitR: 0.28, orbitalPeriodDays: 7.2, radiusEarth: 1.9, visualRadius: 0.028, planetClass: 'Hot Super-Earth', habitableZone: false, discoveryYear: 2009, discoveryMission: 'ESO HARPS', color: '#e5c17b', initialPhase: 1.0 },
      { id: 'gj667-c', name: 'GJ 667C c', presetKey: 'EARTH', semiMajorAxisAu: 0.125, visualOrbitR: 0.56, orbitalPeriodDays: 28.1, radiusEarth: 1.54, visualRadius: 0.029, planetClass: 'Temperate Super-Earth', habitableZone: true, discoveryYear: 2011, discoveryMission: 'ESO HARPS', color: '#38bdf8', initialPhase: 3.4 },
      { id: 'gj667-f', name: 'GJ 667C f', presetKey: 'URANUS', semiMajorAxisAu: 0.156, visualOrbitR: 0.74, orbitalPeriodDays: 39.0, radiusEarth: 1.4, visualRadius: 0.027, planetClass: 'Temperate Super-Earth', habitableZone: true, discoveryYear: 2013, discoveryMission: 'ESO HARPS', color: '#7dd3fc', initialPhase: 5.1 },
    ],
  },
  {
    id: 'mw-trappist1',
    name: 'TRAPPIST-1',
    catalogId: '2MASS J2306-0502 · M8V',
    spectralType: 'M8V',
    starPresetKey: 'BETELGEUSE',
    starColor: '#ef4444',
    massSolar: 0.0898,
    distanceEarthLy: 40.66,
    galacticLongitudeDeg: 69.7,
    galacticRadiusLy: 26656,
    arm: 'Orion–Cygnus Spur',
    pos: fromSolGalactic(40.66, 69.7),
    hasConfirmedPlanets: true,
    surveySource: 'TRAPPIST / Spitzer / JWST / Gaia DR3',
    summary: 'Ultra-cool red dwarf hosting seven resonant Earth-sized terrestrial worlds, three within the conservative habitable zone.',
    habitableZoneVisualRange: [0.54, 0.92],
    planets: [
      { id: 't1-b', name: 'TRAPPIST-1b', presetKey: 'VENUS', semiMajorAxisAu: 0.0115, visualOrbitR: 0.22, orbitalPeriodDays: 1.51, radiusEarth: 1.12, visualRadius: 0.022, planetClass: 'Rocky', habitableZone: false, discoveryYear: 2016, discoveryMission: 'TRAPPIST / JWST', color: '#e5c17b', initialPhase: 0.2 },
      { id: 't1-c', name: 'TRAPPIST-1c', presetKey: 'MARS', semiMajorAxisAu: 0.0158, visualOrbitR: 0.32, orbitalPeriodDays: 2.42, radiusEarth: 1.10, visualRadius: 0.022, planetClass: 'Rocky', habitableZone: false, discoveryYear: 2016, discoveryMission: 'TRAPPIST / JWST', color: '#d96b43', initialPhase: 1.4 },
      { id: 't1-d', name: 'TRAPPIST-1d', presetKey: 'MERCURY', semiMajorAxisAu: 0.0223, visualOrbitR: 0.44, orbitalPeriodDays: 4.05, radiusEarth: 0.79, visualRadius: 0.019, planetClass: 'Sub-Earth', habitableZone: false, discoveryYear: 2017, discoveryMission: 'Spitzer', color: '#a8a29e', initialPhase: 2.6 },
      { id: 't1-e', name: 'TRAPPIST-1e', presetKey: 'EARTH', semiMajorAxisAu: 0.0293, visualOrbitR: 0.58, orbitalPeriodDays: 6.10, radiusEarth: 0.92, visualRadius: 0.024, planetClass: 'Temperate Rocky', habitableZone: true, discoveryYear: 2017, discoveryMission: 'Spitzer', color: '#38bdf8', initialPhase: 3.8 },
      { id: 't1-f', name: 'TRAPPIST-1f', presetKey: 'EARTH', semiMajorAxisAu: 0.0385, visualOrbitR: 0.72, orbitalPeriodDays: 9.21, radiusEarth: 1.04, visualRadius: 0.025, planetClass: 'Temperate Rocky', habitableZone: true, discoveryYear: 2017, discoveryMission: 'Spitzer', color: '#60a5fa', initialPhase: 4.9 },
      { id: 't1-g', name: 'TRAPPIST-1g', presetKey: 'NEPTUNE', semiMajorAxisAu: 0.0468, visualOrbitR: 0.88, orbitalPeriodDays: 12.35, radiusEarth: 1.13, visualRadius: 0.026, planetClass: 'Temperate Rocky', habitableZone: true, discoveryYear: 2017, discoveryMission: 'Spitzer', color: '#3b82f6', initialPhase: 0.9 },
      { id: 't1-h', name: 'TRAPPIST-1h', presetKey: 'URANUS', semiMajorAxisAu: 0.0619, visualOrbitR: 1.06, orbitalPeriodDays: 18.77, radiusEarth: 0.76, visualRadius: 0.019, planetClass: 'Cryo-Terrestrial', habitableZone: false, discoveryYear: 2017, discoveryMission: 'K2 / Spitzer', color: '#7dd3fc', initialPhase: 2.4 },
    ],
  },
  {
    id: 'mw-55cnc',
    name: '55 Cancri (Copernicus)',
    catalogId: '55 Cnc A · G8V',
    spectralType: 'G8V',
    starPresetKey: 'SUN',
    starColor: '#fbbf24',
    massSolar: 0.905,
    distanceEarthLy: 41.06,
    galacticLongitudeDeg: 196.8,
    galacticRadiusLy: 26709,
    arm: 'Orion–Cygnus Spur',
    pos: fromSolGalactic(41.06, 196.8),
    hasConfirmedPlanets: true,
    surveySource: 'Lick / Keck / JWST / Gaia DR3',
    summary: 'Five-planet system anchored by ultra-short-period lava super-Earth 55 Cancri e (Janssen) and four outer giants.',
    habitableZoneVisualRange: [0.76, 1.06],
    planets: [
      { id: '55cnc-e', name: '55 Cnc e (Janssen)', presetKey: 'MARS', semiMajorAxisAu: 0.0154, visualOrbitR: 0.22, orbitalPeriodDays: 0.74, radiusEarth: 1.88, visualRadius: 0.026, planetClass: 'Lava Super-Earth', habitableZone: false, discoveryYear: 2004, discoveryMission: 'McDonald / JWST', color: '#ef4444', initialPhase: 0.4 },
      { id: '55cnc-b', name: '55 Cnc b (Galileo)', presetKey: 'JUPITER', semiMajorAxisAu: 0.115, visualOrbitR: 0.42, orbitalPeriodDays: 14.65, radiusEarth: 11.0, visualRadius: 0.044, planetClass: 'Hot Jupiter', habitableZone: false, discoveryYear: 1996, discoveryMission: 'Lick Observatory', color: '#d99b66', initialPhase: 1.9 },
      { id: '55cnc-c', name: '55 Cnc c (Brahe)', presetKey: 'SATURN', semiMajorAxisAu: 0.241, visualOrbitR: 0.62, orbitalPeriodDays: 44.36, radiusEarth: 8.5, visualRadius: 0.038, planetClass: 'Warm Giant', habitableZone: false, discoveryYear: 2002, discoveryMission: 'Lick Observatory', color: '#e2c58a', initialPhase: 3.5 },
      { id: '55cnc-f', name: '55 Cnc f (Harriot)', presetKey: 'NEPTUNE', semiMajorAxisAu: 0.781, visualOrbitR: 0.88, orbitalPeriodDays: 260.9, radiusEarth: 7.6, visualRadius: 0.036, planetClass: 'Temperate Giant', habitableZone: true, discoveryYear: 2007, discoveryMission: 'Lick / Keck', color: '#3b82f6', initialPhase: 4.8 },
      { id: '55cnc-d', name: '55 Cnc d (Lipperhey)', presetKey: 'JUPITER', semiMajorAxisAu: 5.50, visualOrbitR: 1.24, orbitalPeriodDays: 4825, radiusEarth: 12.1, visualRadius: 0.048, planetClass: 'Cold Super-Jupiter', habitableZone: false, discoveryYear: 2002, discoveryMission: 'Lick Observatory', color: '#d99b66', initialPhase: 0.9 },
    ],
  },
  {
    id: 'mw-51peg',
    name: '51 Pegasi (Helvetios)',
    catalogId: 'HD 217014 · G2IV',
    spectralType: 'G2IV',
    starPresetKey: 'SUN',
    starColor: '#fde68a',
    massSolar: 1.11,
    distanceEarthLy: 50.6,
    galacticLongitudeDeg: 90.1,
    galacticRadiusLy: 26670,
    arm: 'Orion–Cygnus Spur',
    pos: fromSolGalactic(50.6, 90.1),
    hasConfirmedPlanets: true,
    surveySource: 'OHP ELODIE (Nobel 2019) / Gaia DR3',
    summary: 'Host of 51 Pegasi b (Dimidium), the first exoplanet ever discovered orbiting a main-sequence Sun-like star (1995).',
    planets: [
      { id: '51peg-b', name: '51 Peg b (Dimidium)', presetKey: 'JUPITER', semiMajorAxisAu: 0.0527, visualOrbitR: 0.36, orbitalPeriodDays: 4.23, radiusEarth: 13.5, visualRadius: 0.046, planetClass: 'Hot Jupiter', habitableZone: false, discoveryYear: 1995, discoveryMission: 'Mayor & Queloz (ELODIE)', color: '#d99b66', initialPhase: 1.3 },
    ],
  },
  {
    id: 'mw-hd189733',
    name: 'HD 189733',
    catalogId: 'V452 Vul · K2V',
    spectralType: 'K2V',
    starPresetKey: 'SUN',
    starColor: '#fb923c',
    massSolar: 0.82,
    distanceEarthLy: 64.5,
    galacticLongitudeDeg: 60.9,
    galacticRadiusLy: 26638,
    arm: 'Orion–Cygnus Spur',
    pos: fromSolGalactic(64.5, 60.9),
    hasConfirmedPlanets: true,
    surveySource: 'Hubble / Spitzer / JWST / Gaia DR3',
    summary: 'Active K-dwarf orbited by cobalt-blue Hot Jupiter HD 189733b, famed for 8,700 km/h silicate-glass winds.',
    planets: [
      { id: 'hd189-b', name: 'HD 189733 b', presetKey: 'NEPTUNE', semiMajorAxisAu: 0.031, visualOrbitR: 0.32, orbitalPeriodDays: 2.22, radiusEarth: 12.7, visualRadius: 0.045, planetClass: 'Cobalt Hot Jupiter', habitableZone: false, discoveryYear: 2005, discoveryMission: 'OHP / Hubble / JWST', color: '#3b82f6', initialPhase: 2.5 },
    ],
  },
  {
    id: 'mw-hr8799',
    name: 'HR 8799',
    catalogId: 'HD 218396 · F0V',
    spectralType: 'F0V',
    starPresetKey: 'SIRIUS',
    starColor: '#e0f2fe',
    massSolar: 1.47,
    distanceEarthLy: 133.3,
    galacticLongitudeDeg: 92.6,
    galacticRadiusLy: 26676,
    arm: 'Orion–Cygnus Spur',
    pos: fromSolGalactic(133.3, 92.6),
    hasConfirmedPlanets: true,
    surveySource: 'Keck / Gemini Direct Imaging / JWST',
    summary: 'Young A/F-type star with four massive super-Jupiters directly imaged orbiting in real time over 15+ years.',
    planets: [
      { id: 'hr8799-e', name: 'HR 8799 e', presetKey: 'JUPITER', semiMajorAxisAu: 16.4, visualOrbitR: 0.42, orbitalPeriodDays: 16425, radiusEarth: 13.1, visualRadius: 0.044, planetClass: 'Young Super-Jupiter', habitableZone: false, discoveryYear: 2010, discoveryMission: 'Keck Direct Imaging', color: '#d99b66', initialPhase: 0.6 },
      { id: 'hr8799-d', name: 'HR 8799 d', presetKey: 'SATURN', semiMajorAxisAu: 27.0, visualOrbitR: 0.68, orbitalPeriodDays: 36500, radiusEarth: 13.4, visualRadius: 0.046, planetClass: 'Young Super-Jupiter', habitableZone: false, discoveryYear: 2008, discoveryMission: 'Keck / Gemini', color: '#e2c58a', initialPhase: 2.2 },
      { id: 'hr8799-c', name: 'HR 8799 c', presetKey: 'JUPITER', semiMajorAxisAu: 42.9, visualOrbitR: 0.96, orbitalPeriodDays: 69350, radiusEarth: 13.4, visualRadius: 0.046, planetClass: 'Young Super-Jupiter', habitableZone: false, discoveryYear: 2008, discoveryMission: 'Keck / Gemini', color: '#d99b66', initialPhase: 3.9 },
      { id: 'hr8799-b', name: 'HR 8799 b', presetKey: 'NEPTUNE', semiMajorAxisAu: 68.0, visualOrbitR: 1.28, orbitalPeriodDays: 167900, radiusEarth: 12.3, visualRadius: 0.042, planetClass: 'Young Gas Giant', habitableZone: false, discoveryYear: 2008, discoveryMission: 'Keck / Gemini', color: '#60a5fa', initialPhase: 5.4 },
    ],
  },
  {
    id: 'mw-kepler90',
    name: 'Kepler-90',
    catalogId: 'KOI-351 · G0V',
    spectralType: 'G0V',
    starPresetKey: 'SUN',
    starColor: '#fde68a',
    massSolar: 1.20,
    distanceEarthLy: 2790,
    galacticLongitudeDeg: 76.4,
    galacticRadiusLy: 26150,
    arm: 'Orion–Cygnus Spur',
    pos: fromSolGalactic(2790, 76.4),
    hasConfirmedPlanets: true,
    surveySource: 'NASA Kepler Mission / Gaia DR3',
    summary: 'Compact eight-planet exoplanet architecture in Draco — all eight confirmed worlds orbit within ~1 AU.',
    habitableZoneVisualRange: [1.05, 1.38],
    planets: [
      { id: 'k90-b', name: 'Kepler-90b', presetKey: 'MERCURY', semiMajorAxisAu: 0.074, visualOrbitR: 0.20, orbitalPeriodDays: 7.01, radiusEarth: 1.31, visualRadius: 0.020, planetClass: 'Super-Earth', habitableZone: false, discoveryYear: 2013, discoveryMission: 'Kepler', color: '#a8a29e', initialPhase: 0.3 },
      { id: 'k90-c', name: 'Kepler-90c', presetKey: 'MARS', semiMajorAxisAu: 0.089, visualOrbitR: 0.30, orbitalPeriodDays: 8.72, radiusEarth: 1.19, visualRadius: 0.020, planetClass: 'Super-Earth', habitableZone: false, discoveryYear: 2013, discoveryMission: 'Kepler', color: '#d96b43', initialPhase: 1.4 },
      { id: 'k90-i', name: 'Kepler-90i', presetKey: 'VENUS', semiMajorAxisAu: 0.123, visualOrbitR: 0.42, orbitalPeriodDays: 14.45, radiusEarth: 1.32, visualRadius: 0.022, planetClass: 'Hot Super-Earth', habitableZone: false, discoveryYear: 2017, discoveryMission: 'Kepler / ML Discovery', color: '#e5c17b', initialPhase: 2.5 },
      { id: 'k90-d', name: 'Kepler-90d', presetKey: 'EARTH', semiMajorAxisAu: 0.32, visualOrbitR: 0.56, orbitalPeriodDays: 59.74, radiusEarth: 2.88, visualRadius: 0.029, planetClass: 'Mini-Neptune', habitableZone: false, discoveryYear: 2013, discoveryMission: 'Kepler', color: '#38bdf8', initialPhase: 3.7 },
      { id: 'k90-e', name: 'Kepler-90e', presetKey: 'URANUS', semiMajorAxisAu: 0.42, visualOrbitR: 0.72, orbitalPeriodDays: 91.94, radiusEarth: 2.67, visualRadius: 0.028, planetClass: 'Mini-Neptune', habitableZone: false, discoveryYear: 2013, discoveryMission: 'Kepler', color: '#7dd3fc', initialPhase: 4.9 },
      { id: 'k90-f', name: 'Kepler-90f', presetKey: 'NEPTUNE', semiMajorAxisAu: 0.48, visualOrbitR: 0.88, orbitalPeriodDays: 124.9, radiusEarth: 2.89, visualRadius: 0.030, planetClass: 'Mini-Neptune', habitableZone: false, discoveryYear: 2013, discoveryMission: 'Kepler', color: '#3b82f6', initialPhase: 0.8 },
      { id: 'k90-g', name: 'Kepler-90g', presetKey: 'SATURN', semiMajorAxisAu: 0.71, visualOrbitR: 1.08, orbitalPeriodDays: 210.6, radiusEarth: 8.13, visualRadius: 0.042, planetClass: 'Gas Giant', habitableZone: false, discoveryYear: 2013, discoveryMission: 'Kepler', color: '#e2c58a', initialPhase: 2.9 },
      { id: 'k90-h', name: 'Kepler-90h', presetKey: 'JUPITER', semiMajorAxisAu: 1.01, visualOrbitR: 1.32, orbitalPeriodDays: 331.6, radiusEarth: 11.3, visualRadius: 0.048, planetClass: 'Temperate Gas Giant', habitableZone: true, discoveryYear: 2013, discoveryMission: 'Kepler', color: '#d99b66', initialPhase: 5.1 },
    ],
  },
  // Mapped Landmark Stars (Star-only — no confirmed planets)
  {
    id: 'mw-sirius',
    name: 'Sirius A/B',
    catalogId: 'Alpha CMa · A1V + DA2',
    spectralType: 'A1V',
    starPresetKey: 'SIRIUS',
    starColor: '#e0f2fe',
    massSolar: 2.06,
    distanceEarthLy: 8.60,
    galacticLongitudeDeg: 227.2,
    galacticRadiusLy: 26676,
    arm: 'Orion–Cygnus Spur',
    pos: fromSolGalactic(8.6, 227.2),
    hasConfirmedPlanets: false,
    surveySource: 'Hubble / Hipparcos / Gaia DR3',
    summary: 'Brightest star in Earth’s night sky — a binary pair of an A1V main-sequence star and white dwarf Sirius B. No confirmed planets.',
    planets: [],
  },
  {
    id: 'mw-betelgeuse',
    name: 'Betelgeuse',
    catalogId: 'Alpha Ori · M1-2 Ia-ab',
    spectralType: 'M1-2 Ia',
    starPresetKey: 'BETELGEUSE',
    starColor: '#ef4444',
    massSolar: 16.5,
    distanceEarthLy: 548,
    galacticLongitudeDeg: 199.8,
    galacticRadiusLy: 27180,
    arm: 'Orion–Cygnus Spur',
    pos: fromSolGalactic(548, 199.8),
    hasConfirmedPlanets: false,
    surveySource: 'VLTI / ALMA / Hipparcos',
    summary: 'Evolved red supergiant in Orion approaching core-collapse supernova within ~100,000 years. No confirmed planetary system.',
    planets: [],
  },
  {
    id: 'mw-rigel',
    name: 'Rigel',
    catalogId: 'Beta Ori · B8Ia',
    spectralType: 'B8Ia',
    starPresetKey: 'RIGEL',
    starColor: '#60a5fa',
    massSolar: 21.0,
    distanceEarthLy: 863,
    galacticLongitudeDeg: 209.2,
    galacticRadiusLy: 27420,
    arm: 'Orion–Cygnus Spur',
    pos: fromSolGalactic(863, 209.2),
    hasConfirmedPlanets: false,
    surveySource: 'Hipparcos / CHARA',
    summary: 'Luminous blue supergiant (~120,000 L☉) illuminating the Witch Head Nebula. No confirmed planets.',
    planets: [],
  },
  {
    id: 'mw-sgra',
    name: 'Sagittarius A* (Galactic Core)',
    catalogId: 'Sgr A* · 4.3×10⁶ M☉ SMBH',
    spectralType: 'SMBH + S-Star Cluster',
    starPresetKey: 'SIRIUS',
    starColor: '#fb923c',
    massSolar: 4300000,
    distanceEarthLy: 26670,
    galacticLongitudeDeg: 0,
    galacticRadiusLy: 0,
    arm: 'Galactic Center',
    pos: { x: 0, y: 0 },
    hasConfirmedPlanets: false,
    surveySource: 'Event Horizon Telescope / VLTI GRAVITY',
    summary: 'Supermassive black hole anchoring the Milky Way, orbited at ~2.5% c by relativistic S-stars (including S2). Planetary orbits are tidally disrupted.',
    planets: [],
  },
];

/**
 * Checks whether a world coordinate lies inside the dust-obscured Zone of Avoidance
 * (far side of the Milky Way behind the Galactic Bulge as viewed from Sol).
 */
export const isInZoneOfAvoidance = (x: number, y: number): boolean => {
  // Behind Galactic Center (y < -120) within ±24° of the Sol -> Sgr A* sightline
  if (y > -120) return false;
  const dx = x - SOL_WORLD_POS.x;
  const dy = y - SOL_WORLD_POS.y;
  const angleFromCoreSightline = Math.abs(Math.atan2(dx, -dy));
  return angleFromCoreSightline < 0.40 && Math.hypot(x, y) < MILKY_WAY_RADIUS * 0.98;
};
