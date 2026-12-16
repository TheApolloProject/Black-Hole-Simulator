import { BlackHolePresetKey, CelestialType, CelestialObject, PlanetarySystemKey, ScenarioDefinition, ScenarioId } from './types';

export const G = 1000; // Gravitational constant for simulation scale
export const C = 200; // Speed of light for simulation scale (reduced for visible relativistic effects)
export const RS_FACTOR = 2.4; // Visual scaling for Schwarzschild radius (Rs = M * RS_FACTOR)

// UI Colors
export const COLORS = {
  primary: '#0ea5e9', // Sky blue
  accent: '#f59e0b',  // Amber
  background: '#03050a',
  grid: 'rgba(56, 189, 248, 0.14)',
  text: '#f3f4f6',
  eventHorizon: 'rgba(248, 113, 113, 0.7)',
  photonSphere: 'rgba(56, 189, 248, 0.65)',
  isco: 'rgba(251, 191, 36, 0.55)',
};

// Physics & Visual Limits
export const MAX_TRAIL_LENGTH = 160;
export const MIN_ZOOM = 0.12;
export const MAX_ZOOM = 32.0;

export const MIN_SCREEN_RADIUS: Record<CelestialType, number> = {
  [CelestialType.STAR]: 9,
  [CelestialType.PLANET]: 6.5,
  [CelestialType.COMET]: 5,
  [CelestialType.GAS_CLOUD]: 3,
  [CelestialType.BLACK_HOLE]: 12,
  [CelestialType.QUASAR]: 14,
  [CelestialType.PULSAR]: 8.5,
  [CelestialType.WHITE_DWARF]: 7,
  [CelestialType.PROTOSTAR_JET]: 10,
};

export const PLANET_PRESETS = {
  MERCURY: {
    mass: 0.4,
    radius: 6,
    label: 'Mercury',
    color: '#a8a29e',
    atmosphereColor: null as string | null,
    rings: null as null | { inner: number; outer: number; tilt: number; color: string; opacity: number },
  },
  VENUS: {
    mass: 1.8,
    radius: 8.5,
    label: 'Venus',
    color: '#e5c17b',
    atmosphereColor: 'rgba(253, 224, 155, 0.45)' as string | null,
    rings: null as null | { inner: number; outer: number; tilt: number; color: string; opacity: number },
  },
  EARTH: {
    mass: 2.0,
    radius: 9,
    label: 'Earth',
    color: '#38bdf8',
    atmosphereColor: 'rgba(96, 165, 250, 0.55)' as string | null,
    rings: null as null | { inner: number; outer: number; tilt: number; color: string; opacity: number },
  },
  MARS: {
    mass: 0.9,
    radius: 7,
    label: 'Mars',
    color: '#d96b43',
    atmosphereColor: 'rgba(251, 146, 100, 0.3)' as string | null,
    rings: null as null | { inner: number; outer: number; tilt: number; color: string; opacity: number },
  },
  JUPITER: {
    mass: 11.0,
    radius: 17,
    label: 'Jupiter',
    color: '#d99b66',
    atmosphereColor: 'rgba(245, 208, 169, 0.3)' as string | null,
    rings: null as null | { inner: number; outer: number; tilt: number; color: string; opacity: number },
  },
  SATURN: {
    mass: 8.5,
    radius: 15,
    label: 'Saturn',
    color: '#e2c58a',
    atmosphereColor: 'rgba(245, 224, 175, 0.28)' as string | null,
    rings: { inner: 1.32, outer: 2.38, tilt: -0.34, color: '#dcc79c', opacity: 0.85 } as null | { inner: number; outer: number; tilt: number; color: string; opacity: number },
  },
  URANUS: {
    mass: 4.2,
    radius: 12,
    label: 'Uranus',
    color: '#7dd3fc',
    atmosphereColor: 'rgba(165, 243, 252, 0.42)' as string | null,
    rings: { inner: 1.48, outer: 1.88, tilt: 1.25, color: '#bae6fd', opacity: 0.38 } as null | { inner: number; outer: number; tilt: number; color: string; opacity: number },
  },
  NEPTUNE: {
    mass: 4.5,
    radius: 11.8,
    label: 'Neptune',
    color: '#3b82f6',
    atmosphereColor: 'rgba(96, 165, 250, 0.5)' as string | null,
    rings: null as null | { inner: number; outer: number; tilt: number; color: string; opacity: number },
  },
} as const;

export type PlanetPresetKey = keyof typeof PLANET_PRESETS;

export const STAR_PRESETS = {
  SUN: { mass: 10, radius: 16, label: 'Sun-like', color: '#fbbf24' },
  SIRIUS: { mass: 20, radius: 20, label: 'Sirius (White)', color: '#e0f2fe' },
  RIGEL: { mass: 40, radius: 28, label: 'Rigel (Blue Supergiant)', color: '#60a5fa' },
  BETELGEUSE: { mass: 30, radius: 38, label: 'Betelgeuse (Red Giant)', color: '#ef4444' },
  UY_SCUTI: { mass: 60, radius: 48, label: 'UY Scuti (Hypergiant)', color: '#dc2626' },
  STEPHENSON: { mass: 70, radius: 54, label: 'Stephenson 2-18', color: '#b91c1c' }
} as const;

export type StarPresetKey = keyof typeof STAR_PRESETS;

export interface BlackHolePreset {
  key: BlackHolePresetKey;
  label: string;
  category: 'Stellar-Mass' | 'Binary Merger' | 'Supermassive' | 'Ultramassive';
  realMassLabel: string;
  realRsLabel: string;
  spin: string;
  distance: string;
  host: string;
  summary: string;
  simMass: number; // Simulation-scaled mass (6..45) for balanced visual & orbital dynamics
  diskColor: string;
}

export const BLACK_HOLE_PRESETS: Record<BlackHolePresetKey, BlackHolePreset> = {
  GAIA_BH1: {
    key: 'GAIA_BH1',
    label: 'Gaia BH1',
    category: 'Stellar-Mass',
    realMassLabel: '9.6 M☉',
    realRsLabel: '28.4 km',
    spin: 'a* ≈ 0.0',
    distance: '1,560 ly',
    host: 'Ophiuchus (Milky Way)',
    summary: 'Closest known dormant stellar-mass black hole to Earth, orbiting a Sun-like star.',
    simMass: 6.5,
    diskColor: '#60a5fa',
  },
  CYGNUS_X1: {
    key: 'CYGNUS_X1',
    label: 'Cygnus X-1',
    category: 'Stellar-Mass',
    realMassLabel: '21.2 M☉',
    realRsLabel: '62.6 km',
    spin: 'a* > 0.99',
    distance: '7,200 ly',
    host: 'Cygnus X-ray Binary',
    summary: 'Rapidly spinning X-ray binary black hole accreting stellar wind from blue supergiant HDE 226868.',
    simMass: 9.5,
    diskColor: '#38bdf8',
  },
  GW150914: {
    key: 'GW150914',
    label: 'GW150914 Primary',
    category: 'Binary Merger',
    realMassLabel: '36 M☉',
    realRsLabel: '106 km',
    spin: 'a* ≈ 0.32',
    distance: '1.3 Gly',
    host: 'LIGO First Detection',
    summary: 'Primary component of the first binary black hole merger ever detected via gravitational waves.',
    simMass: 12.0,
    diskColor: '#a78bfa',
  },
  SGR_A_STAR: {
    key: 'SGR_A_STAR',
    label: 'Sagittarius A*',
    category: 'Supermassive',
    realMassLabel: '4.3 × 10⁶ M☉',
    realRsLabel: '12.7M km',
    spin: 'a* ≈ 0.90',
    distance: '26,670 ly',
    host: 'Milky Way Galactic Center',
    summary: 'Supermassive black hole anchoring our galaxy, imaged by the Event Horizon Telescope in 2022.',
    simMass: 18.0,
    diskColor: '#fb923c',
  },
  M87_STAR: {
    key: 'M87_STAR',
    label: 'M87*',
    category: 'Supermassive',
    realMassLabel: '6.5 × 10⁹ M☉',
    realRsLabel: '130 AU',
    spin: 'a* ≈ 0.90',
    distance: '53.5 Mly',
    host: 'Messier 87 (Virgo Cluster)',
    summary: 'First black hole shadow ever directly imaged (EHT, 2019), powering a 5,000-light-year relativistic jet.',
    simMass: 26.0,
    diskColor: '#f97316',
  },
  TON_618: {
    key: 'TON_618',
    label: 'TON 618',
    category: 'Ultramassive',
    realMassLabel: '6.6 × 10¹⁰ M☉',
    realRsLabel: '1,300 AU',
    spin: 'a* ≈ 0.99',
    distance: '10.4 Gly',
    host: 'Canes Venatici Quasar',
    summary: 'Hyperluminous quasar powered by an ultramassive singularity whose horizon spans ~40 Solar Systems.',
    simMass: 36.0,
    diskColor: '#fbbf24',
  },
  PHOENIX_A: {
    key: 'PHOENIX_A',
    label: 'Phoenix A*',
    category: 'Ultramassive',
    realMassLabel: '1.0 × 10¹¹ M☉',
    realRsLabel: '2,000 AU',
    spin: 'a* ≈ 0.95',
    distance: '5.8 Gly',
    host: 'Phoenix Cluster BCG',
    summary: 'One of the most massive black holes ever inferred, sitting at the heart of the Phoenix galaxy cluster.',
    simMass: 44.0,
    diskColor: '#f59e0b',
  },
};

export interface PlanetarySystemPlanetSpec {
  name: string;
  presetKey: PlanetPresetKey;
  orbitRadius: number; // Distance from host star
  mass: number;
  radius: number;
  color: string;
  phaseAngle: number; // Initial angle around host star (rad)
}

export interface PlanetarySystemPreset {
  key: PlanetarySystemKey;
  label: string;
  subtitle: string;
  systemDistance: number; // Distance of host star from central black hole
  recommendedZoom: number;
  hostStar: {
    name: string;
    presetKey: StarPresetKey;
    mass: number;
    radius: number;
    color: string;
  };
  planets: PlanetarySystemPlanetSpec[];
}

export const PLANETARY_SYSTEM_PRESETS: Record<PlanetarySystemKey, PlanetarySystemPreset> = {
  SOLAR_SYSTEM: {
    key: 'SOLAR_SYSTEM',
    label: 'Solar System',
    subtitle: 'Sun + 8 Planets (Mercury → Neptune)',
    systemDistance: 860,
    recommendedZoom: 0.55,
    hostStar: {
      name: 'Sun',
      presetKey: 'SUN',
      mass: 68, // Strong local Hill sphere & lively visible planetary orbits (equivalence principle preserves star trajectory)
      radius: 19,
      color: '#fbbf24',
    },
    planets: [
      { name: 'Mercury', presetKey: 'MERCURY', orbitRadius: 34, mass: 0.4, radius: 5.5, color: '#a8a29e', phaseAngle: 0.4 },
      { name: 'Venus', presetKey: 'VENUS', orbitRadius: 48, mass: 1.8, radius: 7.5, color: '#e5c17b', phaseAngle: 1.7 },
      { name: 'Earth', presetKey: 'EARTH', orbitRadius: 64, mass: 2.0, radius: 8.2, color: '#38bdf8', phaseAngle: 3.0 },
      { name: 'Mars', presetKey: 'MARS', orbitRadius: 80, mass: 0.9, radius: 6.5, color: '#d96b43', phaseAngle: 4.3 },
      { name: 'Jupiter', presetKey: 'JUPITER', orbitRadius: 108, mass: 8.5, radius: 14.5, color: '#d99b66', phaseAngle: 0.9 },
      { name: 'Saturn', presetKey: 'SATURN', orbitRadius: 138, mass: 6.8, radius: 13.0, color: '#e2c58a', phaseAngle: 2.6 },
      { name: 'Uranus', presetKey: 'URANUS', orbitRadius: 166, mass: 3.8, radius: 10.5, color: '#7dd3fc', phaseAngle: 4.8 },
      { name: 'Neptune', presetKey: 'NEPTUNE', orbitRadius: 192, mass: 4.0, radius: 10.2, color: '#3b82f6', phaseAngle: 5.7 },
    ],
  },
  KEPLER_90: {
    key: 'KEPLER_90',
    label: 'Kepler-90 System',
    subtitle: 'G0V Host Star + 8 Compact Exoplanets',
    systemDistance: 800,
    recommendedZoom: 0.62,
    hostStar: {
      name: 'Kepler-90',
      presetKey: 'SUN',
      mass: 72,
      radius: 20,
      color: '#fde68a',
    },
    planets: [
      { name: 'Kepler-90b', presetKey: 'MERCURY', orbitRadius: 32, mass: 0.9, radius: 5.8, color: '#a8a29e', phaseAngle: 0.2 },
      { name: 'Kepler-90c', presetKey: 'MARS', orbitRadius: 44, mass: 1.0, radius: 6.0, color: '#d96b43', phaseAngle: 1.3 },
      { name: 'Kepler-90i', presetKey: 'VENUS', orbitRadius: 56, mass: 1.3, radius: 6.4, color: '#e5c17b', phaseAngle: 2.5 },
      { name: 'Kepler-90d', presetKey: 'EARTH', orbitRadius: 70, mass: 2.4, radius: 8.2, color: '#38bdf8', phaseAngle: 3.7 },
      { name: 'Kepler-90e', presetKey: 'URANUS', orbitRadius: 86, mass: 2.6, radius: 8.4, color: '#7dd3fc', phaseAngle: 4.9 },
      { name: 'Kepler-90f', presetKey: 'NEPTUNE', orbitRadius: 104, mass: 3.1, radius: 9.0, color: '#3b82f6', phaseAngle: 0.8 },
      { name: 'Kepler-90g', presetKey: 'SATURN', orbitRadius: 126, mass: 6.2, radius: 12.2, color: '#e2c58a', phaseAngle: 2.9 },
      { name: 'Kepler-90h', presetKey: 'JUPITER', orbitRadius: 152, mass: 9.0, radius: 14.2, color: '#d99b66', phaseAngle: 5.1 },
    ],
  },
  TRAPPIST_1: {
    key: 'TRAPPIST_1',
    label: 'TRAPPIST-1 System',
    subtitle: 'M8V Red Dwarf + 7 Resonant Worlds',
    systemDistance: 700,
    recommendedZoom: 0.72,
    hostStar: {
      name: 'TRAPPIST-1',
      presetKey: 'BETELGEUSE',
      mass: 48,
      radius: 14,
      color: '#ef4444',
    },
    planets: [
      { name: 'TRAPPIST-1b', presetKey: 'VENUS', orbitRadius: 28, mass: 1.1, radius: 6.2, color: '#e5c17b', phaseAngle: 0.5 },
      { name: 'TRAPPIST-1c', presetKey: 'MARS', orbitRadius: 38, mass: 1.2, radius: 6.4, color: '#d96b43', phaseAngle: 1.6 },
      { name: 'TRAPPIST-1d', presetKey: 'MERCURY', orbitRadius: 50, mass: 0.6, radius: 5.5, color: '#a8a29e', phaseAngle: 2.7 },
      { name: 'TRAPPIST-1e', presetKey: 'EARTH', orbitRadius: 62, mass: 1.5, radius: 7.4, color: '#38bdf8', phaseAngle: 3.9 },
      { name: 'TRAPPIST-1f', presetKey: 'EARTH', orbitRadius: 76, mass: 1.6, radius: 7.6, color: '#60a5fa', phaseAngle: 5.0 },
      { name: 'TRAPPIST-1g', presetKey: 'NEPTUNE', orbitRadius: 92, mass: 1.9, radius: 8.0, color: '#3b82f6', phaseAngle: 0.9 },
      { name: 'TRAPPIST-1h', presetKey: 'URANUS', orbitRadius: 108, mass: 0.8, radius: 6.0, color: '#7dd3fc', phaseAngle: 2.3 },
    ],
  },
};

export const SCENARIOS: Record<ScenarioId, ScenarioDefinition> = {
  binary_orbit: {
    id: 'binary_orbit',
    title: 'Stable Binary Orbit',
    shortLabel: 'Binary Orbit',
    objective: 'Observe two contrasting bodies orbiting outside the ISCO (3.0 Rs) with clear scale hierarchy and gravitational lensing.',
    blackHoleMass: 12,
    timeScale: 1.0,
    zoom: 1.0,
    objects: [
      {
        id: 'star-s2',
        name: 'S2 Companion',
        presetKey: 'SUN',
        type: CelestialType.STAR,
        pos: { x: 240, y: 0 },
        vel: { x: 0, y: 7.07 }, // sqrt(1000*12 / 240)
        mass: 12,
        radius: 16,
        color: '#fbbf24',
        trail: []
      },
      {
        id: 'planet-kepler',
        name: 'Earth',
        presetKey: 'EARTH',
        type: CelestialType.PLANET,
        pos: { x: -340, y: 40 },
        vel: { x: -0.7, y: -5.9 },
        mass: 2,
        radius: 11,
        color: '#38bdf8',
        trail: []
      },
      {
        id: 'comet-outer',
        name: 'Outer Comet',
        type: CelestialType.COMET,
        pos: { x: 0, y: -420 },
        vel: { x: 5.1, y: 0.4 },
        mass: 0.6,
        radius: 6,
        color: '#a5f3fc',
        trail: []
      }
    ]
  },
  oberth_slingshot: {
    id: 'oberth_slingshot',
    title: 'Oberth Slingshot Assist',
    shortLabel: 'Oberth Slingshot',
    objective: 'Watch the probe whip past periapsis near 3.5 Rs — trigger Gravity Assist at closest approach to maximize escape velocity.',
    blackHoleMass: 14,
    timeScale: 1.1,
    zoom: 0.9,
    objects: [
      {
        id: 'probe-oberth',
        name: 'Voyager Probe',
        type: CelestialType.COMET,
        pos: { x: -460, y: 155 },
        vel: { x: 8.6, y: -1.1 },
        mass: 0.8,
        radius: 7,
        color: '#4ade80',
        trail: []
      },
      {
        id: 'ref-planet',
        name: 'Relay Beacon',
        type: CelestialType.PLANET,
        pos: { x: 290, y: -120 },
        vel: { x: 2.5, y: 6.1 },
        mass: 3,
        radius: 10,
        color: '#818cf8',
        trail: []
      }
    ]
  },
  tidal_disruption: {
    id: 'tidal_disruption',
    title: 'Tidal Disruption Event (TDE)',
    shortLabel: 'Tidal Disruption',
    objective: 'Follow a red giant star on a grazing inspiral crossing the tidal threshold — watch spaghettification and redshift intensify near Rs.',
    blackHoleMass: 16,
    timeScale: 0.9,
    zoom: 1.15,
    objects: [
      {
        id: 'star-tde',
        name: 'Betelgeuse Giant',
        presetKey: 'BETELGEUSE',
        type: CelestialType.STAR,
        pos: { x: -310, y: -115 },
        vel: { x: 4.9, y: 3.1 },
        mass: 28,
        radius: 26,
        color: '#f97316',
        trail: []
      },
      {
        id: 'planet-tde',
        name: 'Neptune',
        presetKey: 'NEPTUNE',
        type: CelestialType.PLANET,
        pos: { x: 210, y: 140 },
        vel: { x: -4.2, y: 4.5 },
        mass: 4.5,
        radius: 11.8,
        color: '#3b82f6',
        trail: []
      }
    ]
  },
  time_dilation_probe: {
    id: 'time_dilation_probe',
    title: 'Time Dilation Probe',
    shortLabel: 'Time Dilation',
    objective: 'Compare the inner probe skimming near the Photon Sphere (1.5 Rs) against the distant reference star to observe gravitational time dilation (dτ/dt).',
    blackHoleMass: 15,
    timeScale: 1.0,
    zoom: 1.1,
    objects: [
      {
        id: 'probe-inner',
        name: 'Horizon Probe',
        type: CelestialType.PLANET,
        pos: { x: 135, y: 0 },
        vel: { x: 0, y: 10.4 },
        mass: 1.5,
        radius: 9,
        color: '#c084fc',
        trail: []
      },
      {
        id: 'star-clock',
        name: 'Sirius Reference',
        presetKey: 'SIRIUS',
        type: CelestialType.STAR,
        pos: { x: 380, y: 0 },
        vel: { x: 0, y: 6.28 },
        mass: 20,
        radius: 18,
        color: '#e0f2fe',
        trail: []
      }
    ]
  },
  stellar_collision: {
    id: 'stellar_collision',
    title: 'Binary Star Inspiral & Supernova',
    shortLabel: 'Stellar Merger',
    objective: 'Watch two massive stars undergo Roche-lobe mass transfer, tidal distortion, and core-collapse supernova into a remnant black hole.',
    blackHoleMass: 12,
    timeScale: 0.85,
    zoom: 1.05,
    objects: [
      {
        id: 'binary-rigel',
        name: 'Rigel Primary',
        presetKey: 'RIGEL',
        type: CelestialType.STAR,
        pos: { x: 274, y: -14 },
        vel: { x: 1.1, y: -3.0 },
        mass: 38,
        radius: 23,
        color: '#60a5fa',
        trail: []
      },
      {
        id: 'binary-betelgeuse',
        name: 'Betelgeuse Companion',
        presetKey: 'BETELGEUSE',
        type: CelestialType.STAR,
        pos: { x: 368, y: 14 },
        vel: { x: -1.1, y: 14.3 },
        mass: 42,
        radius: 27,
        color: '#ef4444',
        trail: []
      }
    ]
  }
};

export const INITIAL_SCENARIO_ID: ScenarioId = 'binary_orbit';
export const INITIAL_OBJECTS: CelestialObject[] = SCENARIOS[INITIAL_SCENARIO_ID].objects.map(obj => ({
  ...obj,
  pos: { ...obj.pos },
  vel: { ...obj.vel },
  trail: []
}));
