export interface HistoricalEpochPreset {
  id: string;
  year: number; // Negative = BC (e.g. -10000 = 10,000 BC), Positive = AD (no year 0)
  label: string;
  eraTitle: string;
  description: string;
}

export interface PlanetPrecessionSpec {
  /** Axial precession period in Earth years (positive = retrograde/westward like Earth) */
  precessionPeriodYears: number;
  /** Base obliquity at J2000 in degrees */
  baseObliquityDeg: number;
  /** Optional Milankovitch obliquity oscillation amplitude in degrees */
  obliquityAmplitudeDeg: number;
  /** Optional Milankovitch obliquity cycle period in years */
  obliquityCycleYears: number;
  /** Phase offset in radians for obliquity oscillation at J2000 */
  obliquityPhaseRad: number;
}

export interface PoleStarInfo {
  northStarName: string;
  northSeparationDeg: number;
  southStarName: string;
  southSeparationDeg: number;
}

export const MIN_EPOCH_YEAR = -100000;
export const MAX_EPOCH_YEAR = 100000;
export const DEFAULT_EPOCH_YEAR = 2026;

export const HISTORICAL_EPOCH_PRESETS: HistoricalEpochPreset[] = [
  {
    id: 'deep-ice-age',
    year: -100000,
    label: '100,000 BC',
    eraTitle: 'Deep Ice Age',
    description: 'Big Dipper visibly stretched; Alpha Centauri and Arcturus far from modern positions.',
  },
  {
    id: 'paleolithic',
    year: -50000,
    label: '50,000 BC',
    eraTitle: 'Paleolithic Sky',
    description: 'Significant stellar proper motion warps nearby constellations across the sky.',
  },
  {
    id: 'vega-pole-past',
    year: -12000,
    label: '12,000 BC',
    eraTitle: 'Vega Pole Star Era',
    description: 'Brilliant Vega shines within ~5° of Earth’s North Celestial Pole.',
  },
  {
    id: 'ice-age-end',
    year: -10000,
    label: '10,000 BC',
    eraTitle: 'End of Ice Age · Göbekli Tepe',
    description: 'Vega & Hercules anchor the northern sky; Orion rides low and Crux rises over northern mid-latitudes.',
  },
  {
    id: 'pyramids',
    year: -3000,
    label: '3,000 BC',
    eraTitle: 'Ancient Egypt · Giza Era',
    description: 'Thuban (α Draconis) serves as the North Star while Polaris sits ~26° from the pole.',
  },
  {
    id: 'classical',
    year: 1,
    label: '1 AD',
    eraTitle: 'Classical Antiquity',
    description: 'Kochab and Polaris straddle the North Celestial Pole with no single bright pole star.',
  },
  {
    id: 'galileo',
    year: 1609,
    label: '1609 AD',
    eraTitle: 'Galileo’s Telescope',
    description: 'Galileo turns the telescope toward the Moon, Jupiter’s Galilean moons, and the Milky Way.',
  },
  {
    id: 'apollo-11',
    year: 1969,
    label: '1969 AD',
    eraTitle: 'Apollo 11 Era',
    description: 'First human footprints on the Sea of Tranquility beneath a black lunar noon sky.',
  },
  {
    id: 'present',
    year: 2026,
    label: '2026 AD',
    eraTitle: 'Present Day',
    description: 'Polaris aligns within ~0.6° of Earth’s North Celestial Pole.',
  },
  {
    id: 'alderamin-pole',
    year: 7500,
    label: '7,500 AD',
    eraTitle: 'Alderamin Pole Era',
    description: 'Earth’s precessing axis swings toward Alderamin in Cepheus.',
  },
  {
    id: 'vega-pole-future',
    year: 14000,
    label: '14,000 AD',
    eraTitle: 'Vega Returns as North Star',
    description: 'Half a precession cycle ahead: Vega becomes the brilliant northern pole star once more.',
  },
  {
    id: 'future-50k',
    year: 50000,
    label: '50,000 AD',
    eraTitle: 'Far Future Constellations',
    description: 'Sirius, Arcturus, Alpha Centauri, and Ursa Major drift dramatically across the celestial sphere.',
  },
  {
    id: 'future-100k',
    year: 100000,
    label: '100,000 AD',
    eraTitle: 'Deep Future Sky',
    description: 'A hundred millennia of 3D space velocity reshapes familiar constellations.',
  },
];

export const SEASON_PRESETS = [
  { label: 'Mar 20', shortLabel: 'Vernal', dayOfYear: 79 },
  { label: 'Jun 21', shortLabel: 'Summer', dayOfYear: 172 },
  { label: 'Sep 22', shortLabel: 'Autumn', dayOfYear: 265 },
  { label: 'Dec 21', shortLabel: 'Winter', dayOfYear: 355 },
] as const;

/**
 * Clamp and normalize an epoch year (skips astronomical year 0 so -1 = 1 BC and +1 = 1 AD).
 */
export const normalizeEpochYear = (year: number): number => {
  const rounded = Math.round(year);
  const clamped = Math.max(MIN_EPOCH_YEAR, Math.min(MAX_EPOCH_YEAR, rounded));
  return clamped === 0 ? 1 : clamped;
};

/**
 * Convert historical year (no year 0: -1 = 1 BC, +1 = 1 AD) to continuous years since J2000.0.
 */
export const yearsFromJ2000 = (year: number): number => {
  const norm = normalizeEpochYear(year);
  const astronomicalYear = norm < 0 ? norm + 1 : norm;
  return astronomicalYear - 2000;
};

/**
 * Format an epoch year as "10,000 BC", "3,000 BC", "1 AD", "2026 AD", "14,000 AD", etc.
 * Avoids awkward commas in 4-digit AD calendar years like 1969 AD or 2026 AD.
 */
export const formatHistoricalYear = (year: number): string => {
  const norm = normalizeEpochYear(year);
  if (norm < 0) {
    return `${Math.abs(norm).toLocaleString('en-US')} BC`;
  }
  if (norm < 10000) {
    return `${norm} AD`;
  }
  return `${norm.toLocaleString('en-US')} AD`;
};

/**
 * Parse user-typed year strings like "10 000 BC", "10,000 BCE", "-10000", "3000 bc", "2026", "14k AD".
 */
export const parseHistoricalYearInput = (raw: string): number | null => {
  const cleaned = raw.trim().toUpperCase();
  if (!cleaned) return null;

  const isBC = /\b(BC|BCE)\b/.test(cleaned) || cleaned.startsWith('-');
  const isK = /\d\s*K\b/.test(cleaned);
  const numericOnly = cleaned
    .replace(/\b(BC|BCE|AD|CE)\b/g, '')
    .replace(/K\b/g, '')
    .replace(/[,\s_]+/g, '')
    .replace(/^\+/, '');

  const parsed = Number(numericOnly);
  if (!Number.isFinite(parsed)) return null;

  const magnitude = Math.abs(parsed) * (isK ? 1000 : 1);
  if (magnitude === 0) return 1;
  return normalizeEpochYear(isBC ? -magnitude : magnitude);
};

/**
 * Non-linear symmetric slider mapping (-1000 .. +1000) <-> (-100,000 BC .. +100,000 AD)
 * centered around J2000 so historical millennia (10,000 BC .. 14,000 AD) have silky precision
 * while still allowing full exploration to ±100,000 years.
 */
export const epochYearToSlider = (year: number): number => {
  const dt = yearsFromJ2000(year);
  const sign = dt < 0 ? -1 : 1;
  const absDt = Math.abs(dt);
  const maxSpan = 102000;
  const norm = Math.pow(Math.min(1, absDt / maxSpan), 1 / 2.35);
  return Math.round(sign * norm * 1000);
};

export const sliderToEpochYear = (sliderVal: number): number => {
  const clamped = Math.max(-1000, Math.min(1000, sliderVal));
  const sign = clamped < 0 ? -1 : 1;
  const norm = Math.abs(clamped) / 1000;
  const maxSpan = 102000;
  const dt = sign * Math.pow(norm, 2.35) * maxSpan;
  const astroYear = Math.round(2000 + dt);
  if (astroYear <= 0) {
    return normalizeEpochYear(astroYear - 1);
  }
  return normalizeEpochYear(astroYear);
};

/**
 * Format day-of-year (1..365) into a concise calendar date label like "Jun 21".
 */
export const formatDayOfYear = (dayOfYear: number): string => {
  const months = [
    { name: 'Jan', days: 31 },
    { name: 'Feb', days: 28 },
    { name: 'Mar', days: 31 },
    { name: 'Apr', days: 30 },
    { name: 'May', days: 31 },
    { name: 'Jun', days: 30 },
    { name: 'Jul', days: 31 },
    { name: 'Aug', days: 31 },
    { name: 'Sep', days: 30 },
    { name: 'Oct', days: 31 },
    { name: 'Nov', days: 30 },
    { name: 'Dec', days: 31 },
  ];
  let rem = ((Math.round(dayOfYear) - 1) % 365 + 365) % 365 + 1;
  for (const m of months) {
    if (rem <= m.days) return `${m.name} ${rem}`;
    rem -= m.days;
  }
  return 'Dec 31';
};

/**
 * Planet-specific axial precession & obliquity physics.
 * Earth includes its 25,772-yr axial precession and 41,000-yr Milankovitch obliquity cycle (22.1°..24.5°).
 */
export const getPlanetPrecessionSpec = (
  planetIdOrPreset?: string,
  fallbackObliquityDeg = 23.439,
  tidallyLocked = false
): PlanetPrecessionSpec => {
  const key = (planetIdOrPreset || '').toLowerCase();
  if (key === 'sol-earth' || key === 'earth' || key === 'luna') {
    return {
      precessionPeriodYears: 25772,
      baseObliquityDeg: 23.439,
      obliquityAmplitudeDeg: 1.1,
      obliquityCycleYears: 41000,
      // Cosine phase calibrated to Earth's Milankovitch curve: ~24.3° in 10,000 BC, ~24.1° in 3,000 BC, 23.44° at J2000, range ~22.2°..24.4°
      obliquityPhaseRad: 1.465,
    };
  }
  if (key === 'sol-mars' || key === 'mars' || key === 'phobos' || key === 'deimos') {
    return {
      precessionPeriodYears: 171000,
      baseObliquityDeg: 25.19,
      obliquityAmplitudeDeg: 4.0,
      obliquityCycleYears: 120000,
      obliquityPhaseRad: 0.4,
    };
  }
  if (key === 'sol-mercury' || key === 'mercury') {
    return {
      precessionPeriodYears: 1200000,
      baseObliquityDeg: 0.03,
      obliquityAmplitudeDeg: 0,
      obliquityCycleYears: 100000,
      obliquityPhaseRad: 0,
    };
  }
  if (key === 'sol-venus' || key === 'venus') {
    return {
      precessionPeriodYears: -29000, // Retrograde spin
      baseObliquityDeg: 177.36,
      obliquityAmplitudeDeg: 0.4,
      obliquityCycleYears: 100000,
      obliquityPhaseRad: 0,
    };
  }
  if (
    key === 'sol-jupiter' ||
    key === 'jupiter' ||
    key === 'io' ||
    key === 'europa' ||
    key === 'ganymede' ||
    key === 'callisto'
  ) {
    return {
      precessionPeriodYears: 450000,
      baseObliquityDeg: 3.13,
      obliquityAmplitudeDeg: 0.15,
      obliquityCycleYears: 200000,
      obliquityPhaseRad: 0,
    };
  }
  if (
    key === 'sol-saturn' ||
    key === 'saturn' ||
    key === 'titan' ||
    key === 'enceladus' ||
    key === 'rhea'
  ) {
    return {
      precessionPeriodYears: 1750000,
      baseObliquityDeg: 26.73,
      obliquityAmplitudeDeg: 0.3,
      obliquityCycleYears: 500000,
      obliquityPhaseRad: 0,
    };
  }
  if (key === 'sol-uranus' || key === 'uranus' || key === 'titania') {
    return {
      precessionPeriodYears: 3800000,
      baseObliquityDeg: 97.77,
      obliquityAmplitudeDeg: 0.2,
      obliquityCycleYears: 500000,
      obliquityPhaseRad: 0,
    };
  }
  if (key === 'sol-neptune' || key === 'neptune' || key === 'triton') {
    return {
      precessionPeriodYears: 1500000,
      baseObliquityDeg: 28.32,
      obliquityAmplitudeDeg: 0.25,
      obliquityCycleYears: 500000,
      obliquityPhaseRad: 0,
    };
  }

  return {
    precessionPeriodYears: tidallyLocked ? 500000 : 38000,
    baseObliquityDeg: fallbackObliquityDeg,
    obliquityAmplitudeDeg: tidallyLocked ? 0.1 : 0.8,
    obliquityCycleYears: 55000,
    obliquityPhaseRad: 0.5,
  };
};

/**
 * Compute axial tilt (obliquity) in degrees at the chosen epoch year.
 */
export const getEpochObliquityDeg = (
  spec: PlanetPrecessionSpec,
  epochYear: number
): number => {
  if (spec.obliquityAmplitudeDeg <= 0 || spec.obliquityCycleYears <= 0) {
    return spec.baseObliquityDeg;
  }
  const dt = yearsFromJ2000(epochYear);
  const wave = Math.cos((2 * Math.PI * dt) / spec.obliquityCycleYears + spec.obliquityPhaseRad);
  const zeroWave = Math.cos(spec.obliquityPhaseRad);
  return spec.baseObliquityDeg + (wave - zeroWave) * spec.obliquityAmplitudeDeg;
};

const J2000_OBLIQUITY_RAD = (23.439291 * Math.PI) / 180;

/**
 * Precess a J2000 equatorial coordinate (raRad, decRad) to the epoch of date using
 * ecliptic-pole precession:
 *   1. J2000 Equatorial -> J2000 Ecliptic (lambda, beta)
 *   2. Shift ecliptic longitude by deltaLambda = (2*pi / precessionPeriodYears) * dt
 *   3. Epoch Ecliptic -> Epoch Equatorial using epoch obliquity
 *
 * Verified against historical pole stars:
 *   - 2000 AD: Polaris Dec +89.26°
 *   - 2825 BC: Thuban  Dec +89.8°
 *   - 12000 BC & 13800 AD: Vega Dec +85.2°
 */
export const precessEquatorialToEpoch = (
  raRad: number,
  decRad: number,
  epochYear: number,
  precessionPeriodYears: number,
  epochObliquityDeg = 23.439291
): { raRad: number; decRad: number } => {
  const dt = yearsFromJ2000(epochYear);
  if (Math.abs(dt) < 1e-3 || !Number.isFinite(precessionPeriodYears) || Math.abs(precessionPeriodYears) < 1) {
    return { raRad, decRad };
  }

  // Clamp obliquity away from exact 90/180 singularities for clean equatorial projection
  const clampedObl = Math.max(0.05, Math.min(89.5, epochObliquityDeg > 90 ? 180 - epochObliquityDeg : epochObliquityDeg));
  const eps0 = J2000_OBLIQUITY_RAD;
  const epsT = (clampedObl * Math.PI) / 180;

  const cosDec = Math.cos(decRad);
  const sinDec = Math.sin(decRad);
  const cosRa = Math.cos(raRad);
  const sinRa = Math.sin(raRad);

  // Equatorial J2000 unit vector
  const xEq = cosDec * cosRa;
  const yEq = cosDec * sinRa;
  const zEq = sinDec;

  // Rotate around X by +eps0 -> Ecliptic J2000 vector
  const cosE0 = Math.cos(eps0);
  const sinE0 = Math.sin(eps0);
  const xEc = xEq;
  const yEc = yEq * cosE0 + zEq * sinE0;
  const zEc = -yEq * sinE0 + zEq * cosE0;

  // Rotate around Z (North Ecliptic Pole) by +dLambda (vernal equinox precesses westward)
  const dLambda = ((2 * Math.PI) / precessionPeriodYears) * dt;
  const cosDL = Math.cos(dLambda);
  const sinDL = Math.sin(dLambda);
  const xEcT = xEc * cosDL - yEc * sinDL;
  const yEcT = xEc * sinDL + yEc * cosDL;
  const zEcT = zEc;

  // Rotate around X by -epsT -> Epoch Equatorial vector
  const cosET = Math.cos(epsT);
  const sinET = Math.sin(epsT);
  const xOut = xEcT;
  const yOut = yEcT * cosET - zEcT * sinET;
  const zOut = yEcT * sinET + zEcT * cosET;

  const outDec = Math.asin(Math.max(-1, Math.min(1, zOut)));
  const outRa = (Math.atan2(yOut, xOut) + Math.PI * 2) % (Math.PI * 2);
  return { raRad: outRa, decRad: outDec };
};

/**
 * Generates sample points along the planet's axial precession circle (the cone traced by the
 * North Celestial Pole around the North Ecliptic Pole) in the current epoch's equatorial frame.
 */
export const getPrecessionCirclePoints = (
  epochYear: number,
  precessionPeriodYears: number,
  epochObliquityDeg = 23.439291,
  samples = 72
): Array<{ raRad: number; decRad: number }> => {
  const pts: Array<{ raRad: number; decRad: number }> = [];
  const clampedObl = Math.max(0.5, Math.min(89.0, epochObliquityDeg > 90 ? 180 - epochObliquityDeg : epochObliquityDeg));
  const oblRad = (clampedObl * Math.PI) / 180;
  const beta = Math.PI / 2 - oblRad; // Ecliptic latitude of the celestial pole

  for (let i = 0; i < samples; i++) {
    const lambda = (i / samples) * Math.PI * 2;
    // Convert (lambda, beta) in J2000 ecliptic -> J2000 equatorial -> precessed epoch equatorial
    const cosB = Math.cos(beta);
    const sinB = Math.sin(beta);
    const xEc = cosB * Math.cos(lambda);
    const yEc = cosB * Math.sin(lambda);
    const zEc = sinB;

    const cosE0 = Math.cos(J2000_OBLIQUITY_RAD);
    const sinE0 = Math.sin(J2000_OBLIQUITY_RAD);
    const yEq = yEc * cosE0 - zEc * sinE0;
    const zEq = yEc * sinE0 + zEc * cosE0;
    const ra0 = (Math.atan2(yEq, xEc) + Math.PI * 2) % (Math.PI * 2);
    const dec0 = Math.asin(Math.max(-1, Math.min(1, zEq)));

    pts.push(
      precessEquatorialToEpoch(ra0, dec0, epochYear, precessionPeriodYears, epochObliquityDeg)
    );
  }
  return pts;
};

/**
 * Real J2000 heliocentric mean longitudes (in radians) for Solar System planets
 * so historical epochs produce authentic relative planetary alignments.
 */
const SOLAR_J2000_MEAN_LON_DEG: Record<string, number> = {
  'sol-mercury': 252.25,
  'sol-venus': 181.98,
  'sol-earth': 100.46,
  'sol-mars': 355.45,
  'sol-jupiter': 34.40,
  'sol-saturn': 49.94,
  'sol-uranus': 313.23,
  'sol-neptune': 304.88,
};

/**
 * Compute deterministic heliocentric orbital longitude (radians) at a given historical year + dayOfYear + live animation offset.
 */
export const getEpochPlanetOrbitalAngle = (
  planetId: string,
  orbitalPeriodDays: number,
  initialPhaseRad: number,
  epochYear: number,
  dayOfYear: number,
  liveSimDays = 0
): number => {
  const daysSinceJ2000 = yearsFromJ2000(epochYear) * 365.25 + (dayOfYear - 1) + liveSimDays;
  const baseLonRad =
    planetId in SOLAR_J2000_MEAN_LON_DEG
      ? (SOLAR_J2000_MEAN_LON_DEG[planetId] * Math.PI) / 180
      : initialPhaseRad;
  const period = Math.max(0.5, orbitalPeriodDays);
  const rev = daysSinceJ2000 / period;
  // Keep fractional revolutions numerically stable even over ±100,000 years
  const fracRev = rev - Math.floor(rev);
  return ((baseLonRad + fracRev * Math.PI * 2) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
};

/**
 * Compute deterministic moon orbital longitude (radians) at the chosen historical epoch + live sim hours.
 */
export const getEpochMoonOrbitalAngle = (
  initialPhaseRad: number,
  orbitPeriodHours: number,
  epochYear: number,
  dayOfYear: number,
  liveSimHours = 0
): number => {
  const hoursSinceJ2000 =
    (yearsFromJ2000(epochYear) * 365.25 + (dayOfYear - 1)) * 24 + liveSimHours;
  const period = Math.max(1, orbitPeriodHours);
  const rev = hoursSinceJ2000 / period;
  const fracRev = rev - Math.floor(rev);
  return ((initialPhaseRad + fracRev * Math.PI * 2) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
};

/**
 * Find the brightest / closest pole star to the North and South Celestial Poles at the active epoch.
 */
export const findEpochPoleStars = (
  stars: Array<{ name: string; decRad: number; mag: number }>
): PoleStarInfo => {
  let northBest = { name: 'None', score: Infinity, sepDeg: 90 };
  let southBest = { name: 'None', score: Infinity, sepDeg: 90 };

  for (const s of stars) {
    if (!s.name || s.mag > 4.2) continue;
    const decDeg = (s.decRad * 180) / Math.PI;
    const northSep = 90 - decDeg;
    const southSep = 90 + decDeg;
    // Prefer close pole stars while modestly weighting brighter stars
    const nScore = northSep + Math.max(0, s.mag) * 0.65;
    const sScore = southSep + Math.max(0, s.mag) * 0.65;
    if (nScore < northBest.score) {
      northBest = { name: s.name, score: nScore, sepDeg: northSep };
    }
    if (sScore < southBest.score) {
      southBest = { name: s.name, score: sScore, sepDeg: southSep };
    }
  }

  return {
    northStarName: northBest.name,
    northSeparationDeg: northBest.sepDeg,
    southStarName: southBest.name,
    southSeparationDeg: southBest.sepDeg,
  };
};

/**
 * Find the closest historical epoch preset within tolerance (avoids earlier nearby presets shadowing exact matches).
 */
export const findClosestEpochPreset = (
  epochYear: number,
  maxDeltaYears = 120
): HistoricalEpochPreset | null => {
  let best: HistoricalEpochPreset | null = null;
  let bestDist = Infinity;
  for (const p of HISTORICAL_EPOCH_PRESETS) {
    const d = Math.abs(p.year - epochYear);
    if (d <= maxDeltaYears && d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
};

/**
 * Concise astronomical epoch summary for the HUD banner.
 */
export const getEpochSkySummary = (
  epochYear: number,
  bodyName: string,
  poleInfo: PoleStarInfo,
  obliquityDeg: number
): string => {
  const matchingPreset = findClosestEpochPreset(epochYear, 120);
  const poleNote =
    poleInfo.northSeparationDeg <= 14
      ? `North Pole near ${poleInfo.northStarName} (${poleInfo.northSeparationDeg.toFixed(1)}°)`
      : `No bright North Star (closest: ${poleInfo.northStarName}, ${poleInfo.northSeparationDeg.toFixed(1)}°)`;

  if (matchingPreset) {
    return `${matchingPreset.eraTitle} · ${poleNote} · Tilt ${obliquityDeg.toFixed(1)}°`;
  }

  const dt = yearsFromJ2000(epochYear);
  const driftNote =
    Math.abs(dt) >= 20000
      ? 'Noticeable 3D stellar proper motion reshaping constellations'
      : `Precessed sky as seen from ${bodyName}`;

  return `${driftNote} · ${poleNote} · Tilt ${obliquityDeg.toFixed(1)}°`;
};
