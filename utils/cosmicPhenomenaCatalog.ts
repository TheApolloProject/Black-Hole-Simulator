import { CelestialType, CosmicPhenomenonKey } from '../types';

export interface CosmicPhenomenonPreset {
  key: CosmicPhenomenonKey;
  label: string;
  category: 'Quasar' | 'Pulsar' | 'Magnetar' | 'White Dwarf' | 'Protostellar Jet';
  celestialType: CelestialType;
  realMassLabel: string;
  distance: string;
  luminosity: string;
  spinOrPeriod: string;
  magneticField: string;
  jetSpeed: string;
  discoverySurvey: string;
  summary: string;
  simMass: number;
  simRadius: number;
  color: string;
  accentColor: string;
  spinVisualRadPerSec: number;
  hasMagnetarFlares?: boolean;
}

export const COSMIC_PHENOMENA_PRESETS: Record<CosmicPhenomenonKey, CosmicPhenomenonPreset> = {
  QUASAR_3C273: {
    key: 'QUASAR_3C273',
    label: '3C 273 Quasar',
    category: 'Quasar',
    celestialType: CelestialType.QUASAR,
    realMassLabel: '8.86 × 10⁸ M☉',
    distance: '2.4 Gly (z = 0.158)',
    luminosity: '4.0 × 10¹² L☉',
    spinOrPeriod: 'Kerr a* ≈ 0.90',
    magneticField: '~10⁴ G (Inner Torus)',
    jetSpeed: '0.99 c (Γ ≈ 10)',
    discoverySurvey: 'Palomar (1963) / HST / Chandra',
    summary:
      'First quasar ever identified (Maarten Schmidt, 1963) — an optically luminous active galactic nucleus firing a 200,000-light-year relativistic synchrotron jet.',
    simMass: 24,
    simRadius: 20,
    color: '#38bdf8',
    accentColor: '#e0f2fe',
    spinVisualRadPerSec: 1.4,
  },
  QUASAR_J0313: {
    key: 'QUASAR_J0313',
    label: 'J0313-1806 Ancient Quasar',
    category: 'Quasar',
    celestialType: CelestialType.QUASAR,
    realMassLabel: '1.6 × 10⁹ M☉',
    distance: '13.03 Gly (z = 7.64)',
    luminosity: '3.6 × 10¹³ L☉',
    spinOrPeriod: 'Eddington Accretor',
    magneticField: '~10⁴ G (Jet Base)',
    jetSpeed: '0.20 c (Quasar Wind)',
    discoverySurvey: 'ALMA / Keck / Gemini (2021)',
    summary:
      'One of the earliest known supermassive quasars, already 1.6 billion solar masses just 670 million years after the Big Bang, driving fierce relativistic outflows.',
    simMass: 30,
    simRadius: 23,
    color: '#f59e0b',
    accentColor: '#fef08a',
    spinVisualRadPerSec: 1.8,
  },
  CRAB_PULSAR: {
    key: 'CRAB_PULSAR',
    label: 'Crab Pulsar (PSR B0531+21)',
    category: 'Pulsar',
    celestialType: CelestialType.PULSAR,
    realMassLabel: '1.4 M☉ (20 km wide)',
    distance: '6,500 ly (Taurus)',
    luminosity: '75,000 L☉ (Spin-Down)',
    spinOrPeriod: '30.2 Hz (33 ms)',
    magneticField: '3.8 × 10¹² G',
    jetSpeed: 'Relativistic Wind',
    discoverySurvey: 'Green Bank / Chandra / HST',
    summary:
      'Rapidly spinning neutron star forged in the 1054 AD supernova, sweeping twin lighthouse beams of radio, optical, and gamma rays across the Crab Nebula.',
    simMass: 14,
    simRadius: 11,
    color: '#22d3ee',
    accentColor: '#a5f3fc',
    spinVisualRadPerSec: 7.5,
  },
  PSR_J1748: {
    key: 'PSR_J1748',
    label: 'PSR J1748-2446ad (716 Hz)',
    category: 'Pulsar',
    celestialType: CelestialType.PULSAR,
    realMassLabel: '1.8 M☉ (Millisecond)',
    distance: '18,000 ly (Terzan 5)',
    luminosity: 'Recycled X-Ray / Radio',
    spinOrPeriod: '716 Hz (1.39 ms)',
    magneticField: '~10⁸ G (Recycled)',
    jetSpeed: '0.24 c (Equator)',
    discoverySurvey: 'Green Bank Telescope (2006)',
    summary:
      'Fastest-spinning neutron star ever discovered — rotating 716 times per second with its equator moving at nearly a quarter the speed of light.',
    simMass: 15,
    simRadius: 10.5,
    color: '#818cf8',
    accentColor: '#e0e7ff',
    spinVisualRadPerSec: 14.5,
  },
  MAGNETAR_SGR1806: {
    key: 'MAGNETAR_SGR1806',
    label: 'SGR 1806-20 Magnetar',
    category: 'Magnetar',
    celestialType: CelestialType.PULSAR,
    realMassLabel: '1.5 M☉ (Neutron Star)',
    distance: '28,000 ly (Sagittarius)',
    luminosity: '10¹⁵ L☉ (2004 Giant Flare)',
    spinOrPeriod: '0.13 Hz (7.56 s)',
    magneticField: '2.0 × 10¹⁵ G',
    jetSpeed: 'Starquake Gamma Burst',
    discoverySurvey: 'Swift / Integral / Chandra',
    summary:
      'Ultra-magnetized neutron star whose 2004 crust starquake unleashed more gamma-ray energy in 0.1 seconds than the Sun emits in 150,000 years.',
    simMass: 16,
    simRadius: 11.5,
    color: '#e879f9',
    accentColor: '#fae8ff',
    spinVisualRadPerSec: 3.4,
    hasMagnetarFlares: true,
  },
  SIRIUS_B_WD: {
    key: 'SIRIUS_B_WD',
    label: 'Sirius B (White Dwarf)',
    category: 'White Dwarf',
    celestialType: CelestialType.WHITE_DWARF,
    realMassLabel: '1.02 M☉ (Earth-Sized)',
    distance: '8.6 ly (Canis Major)',
    luminosity: '0.056 L☉ (25,200 K)',
    spinOrPeriod: '50.1 yr Binary Orbit',
    magneticField: '< 10⁵ G',
    jetSpeed: 'None (Degenerate)',
    discoverySurvey: 'Alvan Clark (1862) / HST',
    summary:
      'Nearest white dwarf to Earth — a solar mass of carbon-oxygen matter crushed by electron degeneracy pressure into a sphere the size of Earth.',
    simMass: 11,
    simRadius: 9,
    color: '#e0f2fe',
    accentColor: '#ffffff',
    spinVisualRadPerSec: 0.8,
  },
  HH_211_JET: {
    key: 'HH_211_JET',
    label: 'HH 211 Protostellar Jet',
    category: 'Protostellar Jet',
    celestialType: CelestialType.PROTOSTAR_JET,
    realMassLabel: '0.08 M☉ Protostar',
    distance: '1,000 ly (Perseus Cloud)',
    luminosity: '3.6 L☉ (Infrared)',
    spinOrPeriod: 'Class 0 Accretion Disk',
    magneticField: 'Helical Disk Wind',
    jetSpeed: '~100 km/s (Supersonic)',
    discoverySurvey: 'JWST NIRCam (2023) / ALMA',
    summary:
      'Infant Sun-like protostar (only a few tens of thousands of years old) launching symmetric supersonic bipolar molecular shockwaves imaged in crisp detail by JWST.',
    simMass: 9,
    simRadius: 13,
    color: '#fb7185',
    accentColor: '#38bdf8',
    spinVisualRadPerSec: 1.0,
  },
};

export const COSMIC_PHENOMENA_LIST: CosmicPhenomenonPreset[] = Object.values(
  COSMIC_PHENOMENA_PRESETS
);
