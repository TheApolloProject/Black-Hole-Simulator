export type TelescopeInstrumentId =
  | 'apo_80'
  | 'dob_200'
  | 'sct_355'
  | 'obs_2500';

export type EyepieceId = 'ep_40' | 'ep_25' | 'ep_12' | 'ep_6' | 'ep_3_5';

export type TelescopeVisualMode = 'scotopic' | 'color_sensor';

export interface TelescopeInstrumentSpec {
  id: TelescopeInstrumentId;
  name: string;
  shortName: string;
  opticalDesign: string;
  apertureMm: number;
  focalLengthMm: number;
  focalRatio: string;
  /** 4-vane spider diffraction spikes (Newtonian / Ritchey-Chrétien reflectors) */
  hasSpiderSpikes: boolean;
  /** Central obstruction ratio (0 for refractor, ~0.25-0.35 for reflectors/SCT) */
  obstructionRatio: number;
  description: string;
}

export interface EyepieceSpec {
  id: EyepieceId;
  label: string;
  focalLengthMm: number;
  apparentFovDeg: number;
  role: string;
}

export interface ComputedTelescopeOptics {
  magnification: number;
  /** True field of view in degrees */
  tfovDeg: number;
  /** Exit pupil diameter in mm (human dark-adapted pupil ~7mm) */
  exitPupilMm: number;
  /** Theoretical Dawes resolution limit in arcseconds (116 / D_mm) */
  dawesLimitArcsec: number;
  /** Local atmospheric seeing FWHM in arcseconds (0 on airless moons/Mercury) */
  seeingArcsec: number;
  /** Effective angular resolution in arcseconds = max(dawes, seeing) */
  effectiveResArcsec: number;
  /** Optical airmass X (~1 at zenith, rises sharply near horizon; 0 on airless worlds) */
  airmass: number;
  /** Atmospheric extinction dimming in magnitudes */
  extinctionMag: number;
  /** Visual limiting stellar magnitude under current aperture + sky + airmass */
  limitingMag: number;
  /** Light-gathering power relative to 7mm dark-adapted human eye */
  lightGatheringFactor: number;
  /** Qualitative seeing rating for HUD */
  seeingRating: string;
  /** Whether telescope magnification exceeds useful diffraction/seeing limit */
  isEmptyMagnification: boolean;
}

export const TELESCOPE_INSTRUMENTS: TelescopeInstrumentSpec[] = [
  {
    id: 'apo_80',
    name: '80mm APO Refractor',
    shortName: '80mm APO',
    opticalDesign: 'Apochromatic Triplet Refractor',
    apertureMm: 80,
    focalLengthMm: 480,
    focalRatio: 'f/6',
    hasSpiderSpikes: false,
    obstructionRatio: 0,
    description:
      'Ultra-clean unobstructed refractor optics with zero diffraction spikes — ideal for wide-field nebulae, Andromeda, and razor-sharp clusters.',
  },
  {
    id: 'dob_200',
    name: '200mm (8") Dobsonian',
    shortName: '8" Dob',
    opticalDesign: 'Newtonian Parabolic Reflector',
    apertureMm: 203,
    focalLengthMm: 1200,
    focalRatio: 'f/5.9',
    hasSpiderSpikes: true,
    obstructionRatio: 0.23,
    description:
      'Classic amateur visual workhorse gathering 840× more light than the naked eye, resolving Saturn’s Cassini Division, Jupiter’s cloud belts, and bright Messier galaxies.',
  },
  {
    id: 'sct_355',
    name: '355mm (14") Cassegrain',
    shortName: '14" SCT',
    opticalDesign: 'Schmidt-Cassegrain',
    apertureMm: 355,
    focalLengthMm: 3910,
    focalRatio: 'f/11',
    hasSpiderSpikes: false,
    obstructionRatio: 0.32,
    description:
      'Long-focal-length planetary & deep-sky instrument delivering high magnification on planetary disks, lunar craters, and compact planetary nebulae.',
  },
  {
    id: 'obs_2500',
    name: '2.5m Observatory Reflector',
    shortName: '2.5m Obs',
    opticalDesign: 'Ritchey-Chrétien Observatory',
    apertureMm: 2500,
    focalLengthMm: 16000,
    focalRatio: 'f/6.4',
    hasSpiderSpikes: true,
    obstructionRatio: 0.28,
    description:
      'Research-class ground observatory gathering 127,000× more light than the eye — seeing-limited through planetary atmospheres, diffraction-limited on airless moons.',
  },
];

export const TELESCOPE_EYEPIECES: EyepieceSpec[] = [
  {
    id: 'ep_40',
    label: '40mm',
    focalLengthMm: 40,
    apparentFovDeg: 52,
    role: 'Wide Finder',
  },
  {
    id: 'ep_25',
    label: '25mm',
    focalLengthMm: 25,
    apparentFovDeg: 68,
    role: 'Deep-Sky',
  },
  {
    id: 'ep_12',
    label: '12mm',
    focalLengthMm: 12,
    apparentFovDeg: 82,
    role: 'Mid-Power',
  },
  {
    id: 'ep_6',
    label: '6mm',
    focalLengthMm: 6,
    apparentFovDeg: 60,
    role: 'Planetary',
  },
  {
    id: 'ep_3_5',
    label: '3.5mm',
    focalLengthMm: 3.5,
    apparentFovDeg: 60,
    role: 'Ultra-High',
  },
];

export const getInstrumentById = (id: TelescopeInstrumentId): TelescopeInstrumentSpec =>
  TELESCOPE_INSTRUMENTS.find(t => t.id === id) ?? TELESCOPE_INSTRUMENTS[1];

export const getEyepieceById = (id: EyepieceId): EyepieceSpec =>
  TELESCOPE_EYEPIECES.find(e => e.id === id) ?? TELESCOPE_EYEPIECES[1];

/**
 * Computes scientifically grounded ground-based optical performance from any planet or moon,
 * accounting for aperture diffraction, eyepiece magnification, local atmospheric density,
 * altitude airmass (sec z), atmospheric seeing turbulence, and daylight sky brightness.
 */
export const computeTelescopeOptics = (
  instrument: TelescopeInstrumentSpec,
  eyepiece: EyepieceSpec,
  atmosphereDensity: number,
  altitudeDeg: number,
  showAtmosphere: boolean,
  skyBrightnessFactor = 0 // 0 = dark night, 1 = bright daytime sky
): ComputedTelescopeOptics => {
  const magnification = instrument.focalLengthMm / eyepiece.focalLengthMm;
  // Clamp rendered TFOV gently for ultra-long 2.5m observatory so framing remains controllable
  const rawTfovDeg = eyepiece.apparentFovDeg / magnification;
  const tfovDeg = Math.max(0.035, Math.min(8.0, rawTfovDeg));
  const exitPupilMm = instrument.apertureMm / magnification;
  const dawesLimitArcsec = 116 / instrument.apertureMm;

  // Effective atmosphere (0 on airless worlds like Luna, Mercury, Europa, Enceladus, or when Atmosphere is toggled off)
  const effAtmo = showAtmosphere ? Math.max(0, atmosphereDensity) : 0;

  let airmass = 0;
  let seeingArcsec = 0;
  let extinctionMag = 0;

  if (effAtmo > 0.01) {
    const safeAltDeg = Math.max(3, Math.min(90, altitudeDeg));
    const altRad = (safeAltDeg * Math.PI) / 180;
    // Rozenberg / Kasten-Young airmass approximation
    airmass = Math.min(
      12,
      1 / (Math.sin(altRad) + 0.025 * Math.exp(-11 * Math.sin(altRad)))
    );
    // Base zenith seeing scales with atmospheric density & turbulence:
    // Earth (1.0) ~ 0.95", Mars (0.78) ~ 0.65", Jupiter/Saturn (~0.7) ~ 1.4", Venus/Titan (>0.9) ~ 3.2"+
    const zenithSeeing =
      effAtmo >= 1.1
        ? 4.2
        : effAtmo >= 0.9
          ? 1.15
          : 0.45 + effAtmo * 0.75;
    // Kolmogorov turbulence scaling: seeing ~ X^0.6
    seeingArcsec = zenithSeeing * Math.pow(airmass, 0.6);
    extinctionMag = 0.16 * effAtmo * airmass;
  }

  const effectiveResArcsec = Math.max(dawesLimitArcsec, seeingArcsec);

  // Theoretical visual limiting magnitude: m_lim ≈ 2.0 + 5 * log10(D_mm) + magnification gain - extinction - daylight washout
  const baseLimMag = 2.1 + 5 * Math.log10(instrument.apertureMm);
  const magContrastBonus = Math.min(1.4, Math.log10(Math.max(10, magnification) / 10) * 0.95);
  const daylightPenalty = effAtmo > 0.02 ? skyBrightnessFactor * (5.5 + effAtmo * 2.5) : 0;
  const limitingMag = Math.max(
    -2,
    baseLimMag + magContrastBonus - extinctionMag - daylightPenalty
  );

  const lightGatheringFactor = Math.pow(instrument.apertureMm / 7, 2);

  let seeingRating = 'Vacuum · Diffraction-Limited';
  if (effAtmo > 0.01) {
    if (seeingArcsec < 0.9) seeingRating = 'Antoniadi I · Exceptional';
    else if (seeingArcsec < 1.5) seeingRating = 'Antoniadi II · Good';
    else if (seeingArcsec < 2.5) seeingRating = 'Antoniadi III · Moderate';
    else if (seeingArcsec < 4.0) seeingRating = 'Antoniadi IV · Turbulent';
    else seeingRating = 'Antoniadi V · Heavy Haze';
  }

  // Useful maximum magnification rule of thumb: ~2x per mm of aperture (or limited by heavy seeing)
  const isEmptyMagnification =
    magnification > instrument.apertureMm * 2.1 ||
    (seeingArcsec > 2.8 && magnification > 280);

  return {
    magnification,
    tfovDeg,
    exitPupilMm,
    dawesLimitArcsec,
    seeingArcsec,
    effectiveResArcsec,
    airmass,
    extinctionMag,
    limitingMag,
    lightGatheringFactor,
    seeingRating,
    isEmptyMagnification,
  };
};

/**
 * Formats an angular span in degrees into human-readable degrees, arcminutes (′), or arcseconds (″).
 */
export const formatAngularSize = (deg: number): string => {
  if (deg >= 1.0) return `${deg.toFixed(2)}°`;
  const arcmin = deg * 60;
  if (arcmin >= 1.0) return `${arcmin.toFixed(1)}′`;
  const arcsec = arcmin * 60;
  return `${arcsec.toFixed(1)}″`;
};
