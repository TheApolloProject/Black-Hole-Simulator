import { MappedStarSystem } from './milkyWayCatalog';
import {
  DEFAULT_EPOCH_YEAR,
  precessEquatorialToEpoch,
  yearsFromJ2000,
} from './historicalSkyEpoch';

export interface CatalogStar {
  id: string;
  name: string;
  constellation: string;
  raHours: number;  // J2000 Right Ascension (0..24 h)
  decDeg: number;   // J2000 Declination (-90..+90 deg)
  mag: number;      // Visual apparent magnitude from Sol at J2000
  distLy: number;   // Distance from Sol in light-years at J2000
  rgb: [number, number, number];
  /** Hipparcos / Gaia DR3 proper motion in RA * cos(Dec), milliarcseconds/year */
  pmRaMasYr?: number;
  /** Hipparcos / Gaia DR3 proper motion in Dec, milliarcseconds/year */
  pmDecMasYr?: number;
  /** Heliocentric radial velocity in km/s (negative = approaching Sol) */
  rvKmS?: number;
  /** Optional historical significance note (e.g. ancient/future pole star) */
  historicalNote?: string;
}

export interface ConstellationDef {
  id: string;
  name: string;
  latin: string;
  edges: Array<[string, string]>; // Pairs of CatalogStar IDs
}

export interface ProjectedSkyStar {
  id: string;
  name: string;
  constellation: string;
  raRad: number;
  decRad: number;
  mag: number;
  rgb: [number, number, number];
  distFromObserverLy: number;
  historicalNote?: string;
  /** Total angular displacement from J2000 position due to proper motion (degrees) */
  properMotionShiftDeg?: number;
}

const MAS_TO_RAD = Math.PI / (180 * 3600 * 1000);
const C_KM_PER_S = 299792.458;

/**
 * Curated Hipparcos / Gaia DR3 J2000 bright-star catalog (~86 stars) anchoring
 * 13 iconic Northern & Southern Hemisphere IAU constellations — including
 * historical & future North Pole stars (Thuban, Kochab, Polaris, Alderamin, Vega)
 * and real 3D proper motion + radial velocity for deep-time sky accuracy.
 */
export const BRIGHT_STARS: CatalogStar[] = [
  // Orion
  { id: 'betelgeuse', name: 'Betelgeuse', constellation: 'Orion', raHours: 5.919, decDeg: 7.407, mag: 0.42, distLy: 548, rgb: [255, 184, 132], pmRaMasYr: 27.5, pmDecMasYr: 11.3, rvKmS: 21.9 },
  { id: 'rigel', name: 'Rigel', constellation: 'Orion', raHours: 5.242, decDeg: -8.202, mag: 0.13, distLy: 863, rgb: [182, 212, 255], pmRaMasYr: 1.3, pmDecMasYr: 0.5, rvKmS: 17.8 },
  { id: 'bellatrix', name: 'Bellatrix', constellation: 'Orion', raHours: 5.419, decDeg: 6.350, mag: 1.64, distLy: 250, rgb: [192, 218, 255], pmRaMasYr: -8.1, pmDecMasYr: -12.9, rvKmS: 18.2 },
  { id: 'saiph', name: 'Saiph', constellation: 'Orion', raHours: 5.796, decDeg: -9.670, mag: 2.09, distLy: 650, rgb: [188, 216, 255], pmRaMasYr: 1.5, pmDecMasYr: -1.3, rvKmS: 20.7 },
  { id: 'alnitak', name: 'Alnitak', constellation: 'Orion', raHours: 5.679, decDeg: -1.943, mag: 1.77, distLy: 1260, rgb: [176, 208, 255], pmRaMasYr: 3.2, pmDecMasYr: 2.0, rvKmS: 18.5 },
  { id: 'alnilam', name: 'Alnilam', constellation: 'Orion', raHours: 5.604, decDeg: -1.202, mag: 1.69, distLy: 2000, rgb: [182, 212, 255], pmRaMasYr: 1.4, pmDecMasYr: -0.8, rvKmS: 27.3 },
  { id: 'mintaka', name: 'Mintaka', constellation: 'Orion', raHours: 5.533, decDeg: -0.299, mag: 2.23, distLy: 1200, rgb: [178, 210, 255], pmRaMasYr: 0.6, pmDecMasYr: -0.7, rvKmS: 18.5 },
  { id: 'meissa', name: 'Meissa', constellation: 'Orion', raHours: 5.586, decDeg: 9.934, mag: 3.39, distLy: 1100, rgb: [180, 210, 255], pmRaMasYr: -2.1, pmDecMasYr: -2.9, rvKmS: 30.1 },

  // Canis Major
  { id: 'sirius', name: 'Sirius', constellation: 'Canis Major', raHours: 6.752, decDeg: -16.716, mag: -1.46, distLy: 8.6, rgb: [228, 240, 255], pmRaMasYr: -546.0, pmDecMasYr: -1223.1, rvKmS: -5.5, historicalNote: 'Fast nearby binary star (1.34"/yr) — shifts ~4.5° between 10,000 BC and today.' },
  { id: 'adhara', name: 'Adhara', constellation: 'Canis Major', raHours: 6.977, decDeg: -28.972, mag: 1.50, distLy: 430, rgb: [190, 218, 255], pmRaMasYr: 3.2, pmDecMasYr: 1.3, rvKmS: 27.3 },
  { id: 'wezen', name: 'Wezen', constellation: 'Canis Major', raHours: 7.140, decDeg: -26.393, mag: 1.83, distLy: 1600, rgb: [255, 246, 218], pmRaMasYr: -3.1, pmDecMasYr: 3.3, rvKmS: 34.3 },
  { id: 'mirzam', name: 'Mirzam', constellation: 'Canis Major', raHours: 6.378, decDeg: -17.956, mag: 1.98, distLy: 500, rgb: [188, 216, 255], pmRaMasYr: -3.2, pmDecMasYr: -0.8, rvKmS: 33.7 },
  { id: 'aludra', name: 'Aludra', constellation: 'Canis Major', raHours: 7.402, decDeg: -29.303, mag: 2.45, distLy: 2000, rgb: [186, 214, 255], pmRaMasYr: -2.8, pmDecMasYr: 6.2, rvKmS: 41.0 },

  // Ursa Major (Big Dipper — Dubhe & Alkaid move opposite the 5 UMa Moving Group stars!)
  { id: 'dubhe', name: 'Dubhe', constellation: 'Ursa Major', raHours: 11.062, decDeg: 61.751, mag: 1.79, distLy: 123, rgb: [255, 218, 168], pmRaMasYr: -134.1, pmDecMasYr: -34.7, rvKmS: -9.4 },
  { id: 'merak', name: 'Merak', constellation: 'Ursa Major', raHours: 11.031, decDeg: 56.382, mag: 2.37, distLy: 79.7, rgb: [232, 242, 255], pmRaMasYr: 81.7, pmDecMasYr: 33.7, rvKmS: -13.1 },
  { id: 'phecda', name: 'Phecda', constellation: 'Ursa Major', raHours: 11.897, decDeg: 53.695, mag: 2.44, distLy: 83.2, rgb: [232, 242, 255], pmRaMasYr: 107.8, pmDecMasYr: 11.2, rvKmS: -12.6 },
  { id: 'megrez', name: 'Megrez', constellation: 'Ursa Major', raHours: 12.257, decDeg: 57.033, mag: 3.31, distLy: 80.5, rgb: [236, 244, 255], pmRaMasYr: 103.5, pmDecMasYr: 7.6, rvKmS: -13.4 },
  { id: 'alioth', name: 'Alioth', constellation: 'Ursa Major', raHours: 12.900, decDeg: 55.960, mag: 1.77, distLy: 82.6, rgb: [232, 242, 255], pmRaMasYr: 111.9, pmDecMasYr: -8.2, rvKmS: -12.7 },
  { id: 'mizar', name: 'Mizar', constellation: 'Ursa Major', raHours: 13.399, decDeg: 54.925, mag: 2.23, distLy: 82.9, rgb: [234, 242, 255], pmRaMasYr: 119.0, pmDecMasYr: -26.0, rvKmS: -5.6 },
  { id: 'alkaid', name: 'Alkaid', constellation: 'Ursa Major', raHours: 13.792, decDeg: 49.313, mag: 1.86, distLy: 104, rgb: [198, 222, 255], pmRaMasYr: -121.2, pmDecMasYr: -14.9, rvKmS: -13.4 },

  // Ursa Minor (Polaris & Classical Antiquity Pole Guardians)
  { id: 'polaris', name: 'Polaris', constellation: 'Ursa Minor', raHours: 2.530, decDeg: 89.264, mag: 1.98, distLy: 433, rgb: [255, 246, 218], pmRaMasYr: 44.5, pmDecMasYr: -11.8, rvKmS: -17.0, historicalNote: 'Modern North Star (~2100 AD closest approach); far from the pole in 10,000 BC.' },
  { id: 'kochab', name: 'Kochab', constellation: 'Ursa Minor', raHours: 14.845, decDeg: 74.156, mag: 2.08, distLy: 130.9, rgb: [255, 210, 158], pmRaMasYr: -32.6, pmDecMasYr: 11.9, rvKmS: 16.9, historicalNote: 'Twin "Guardian of the Pole" with Pherkad from ~1500 BC to 500 AD.' },
  { id: 'pherkad', name: 'Pherkad', constellation: 'Ursa Minor', raHours: 15.345, decDeg: 71.834, mag: 3.05, distLy: 487, rgb: [234, 244, 255], pmRaMasYr: -19.5, pmDecMasYr: 16.9, rvKmS: -3.9 },
  { id: 'yildun', name: 'Yildun', constellation: 'Ursa Minor', raHours: 17.537, decDeg: 86.586, mag: 4.35, distLy: 172, rgb: [232, 242, 255], pmRaMasYr: 18.6, pmDecMasYr: 52.3, rvKmS: -7.6 },

  // Draco (Thuban — Ancient Egyptian Pyramid Age North Star!)
  { id: 'thuban', name: 'Thuban', constellation: 'Draco', raHours: 14.073, decDeg: 64.376, mag: 3.65, distLy: 303, rgb: [232, 242, 255], pmRaMasYr: -56.3, pmDecMasYr: 17.2, rvKmS: -13.0, historicalNote: 'Earth’s North Star around 2800–3000 BC when the Great Pyramids of Giza were built!' },
  { id: 'eltanin', name: 'Eltanin', constellation: 'Draco', raHours: 17.943, decDeg: 51.489, mag: 2.24, distLy: 154.3, rgb: [255, 200, 146], pmRaMasYr: -8.5, pmDecMasYr: -22.8, rvKmS: -27.9 },
  { id: 'rastaban', name: 'Rastaban', constellation: 'Draco', raHours: 17.507, decDeg: 52.301, mag: 2.79, distLy: 380, rgb: [255, 232, 186], pmRaMasYr: -16.7, pmDecMasYr: 11.4, rvKmS: -20.1 },
  { id: 'edasich', name: 'Edasich', constellation: 'Draco', raHours: 15.415, decDeg: 58.966, mag: 3.29, distLy: 101.2, rgb: [255, 214, 162], pmRaMasYr: -8.5, pmDecMasYr: 17.1, rvKmS: -11.1 },

  // Cepheus (Alderamin — Future North Star ~7500 AD!)
  { id: 'alderamin', name: 'Alderamin', constellation: 'Cepheus', raHours: 21.310, decDeg: 62.586, mag: 2.45, distLy: 49.0, rgb: [236, 244, 255], pmRaMasYr: 150.6, pmDecMasYr: 49.2, rvKmS: -10.0, historicalNote: 'Future North Star around 7,500 AD as Earth’s axis precesses through Cepheus.' },

  // Cassiopeia
  { id: 'schedar', name: 'Schedar', constellation: 'Cassiopeia', raHours: 0.675, decDeg: 56.537, mag: 2.24, distLy: 228, rgb: [255, 214, 162], pmRaMasYr: 50.9, pmDecMasYr: -32.1, rvKmS: -4.3 },
  { id: 'caph', name: 'Caph', constellation: 'Cassiopeia', raHours: 0.153, decDeg: 59.150, mag: 2.28, distLy: 54.7, rgb: [255, 248, 228], pmRaMasYr: 523.4, pmDecMasYr: -180.4, rvKmS: 11.3 },
  { id: 'gamma_cas', name: 'Gamma Cas', constellation: 'Cassiopeia', raHours: 0.945, decDeg: 60.717, mag: 2.47, distLy: 550, rgb: [190, 218, 255], pmRaMasYr: 25.2, pmDecMasYr: -3.9, rvKmS: -6.8 },
  { id: 'ruchbah', name: 'Ruchbah', constellation: 'Cassiopeia', raHours: 1.430, decDeg: 60.235, mag: 2.68, distLy: 99.4, rgb: [236, 244, 255], pmRaMasYr: 296.6, pmDecMasYr: -49.5, rvKmS: 6.7 },
  { id: 'segin', name: 'Segin', constellation: 'Cassiopeia', raHours: 1.907, decDeg: 63.670, mag: 3.37, distLy: 410, rgb: [194, 220, 255], pmRaMasYr: 32.1, pmDecMasYr: -19.2, rvKmS: -8.1 },

  // Cygnus (Northern Cross)
  { id: 'deneb', name: 'Deneb', constellation: 'Cygnus', raHours: 20.691, decDeg: 45.280, mag: 1.25, distLy: 2615, rgb: [232, 242, 255], pmRaMasYr: 2.0, pmDecMasYr: 1.9, rvKmS: -4.9, historicalNote: 'Luminous supergiant near the North Celestial Pole around 9,800 AD & 16,000 BC.' },
  { id: 'sadr', name: 'Sadr', constellation: 'Cygnus', raHours: 20.370, decDeg: 40.257, mag: 2.23, distLy: 1800, rgb: [255, 245, 218], pmRaMasYr: 3.1, pmDecMasYr: 0.7, rvKmS: -7.5 },
  { id: 'gienah_cyg', name: 'Gienah', constellation: 'Cygnus', raHours: 20.770, decDeg: 33.970, mag: 2.48, distLy: 72.7, rgb: [255, 220, 174], pmRaMasYr: 355.5, pmDecMasYr: 330.6, rvKmS: -10.3 },
  { id: 'delta_cyg', name: 'Fawaris', constellation: 'Cygnus', raHours: 19.750, decDeg: 45.131, mag: 2.87, distLy: 165, rgb: [224, 238, 255], pmRaMasYr: 44.1, pmDecMasYr: 48.2, rvKmS: -20.0 },
  { id: 'albireo', name: 'Albireo', constellation: 'Cygnus', raHours: 19.512, decDeg: 27.960, mag: 3.08, distLy: 430, rgb: [255, 216, 162], pmRaMasYr: -7.2, pmDecMasYr: -6.2, rvKmS: -24.1 },

  // Lyra (Vega — Brilliant Ice-Age & Future North Star!)
  { id: 'vega', name: 'Vega', constellation: 'Lyra', raHours: 18.616, decDeg: 38.784, mag: 0.03, distLy: 25.04, rgb: [224, 238, 255], pmRaMasYr: 200.9, pmDecMasYr: 286.2, rvKmS: -13.9, historicalNote: 'Brilliant North Star around 12,000 BC (Ice Age) and again in ~14,000 AD!' },
  { id: 'sheliak', name: 'Sheliak', constellation: 'Lyra', raHours: 18.835, decDeg: 33.363, mag: 3.52, distLy: 960, rgb: [204, 226, 255], pmRaMasYr: 1.1, pmDecMasYr: -4.5, rvKmS: -19.0 },
  { id: 'sulafat', name: 'Sulafat', constellation: 'Lyra', raHours: 18.982, decDeg: 32.690, mag: 3.25, distLy: 620, rgb: [212, 230, 255], pmRaMasYr: -2.8, pmDecMasYr: 1.5, rvKmS: -21.5 },
  { id: 'delta_lyr', name: 'Delta Lyr', constellation: 'Lyra', raHours: 18.908, decDeg: 36.899, mag: 4.22, distLy: 900, rgb: [255, 196, 152], pmRaMasYr: -1.4, pmDecMasYr: -2.2, rvKmS: -26.6 },
  { id: 'zeta_lyr', name: 'Zeta Lyr', constellation: 'Lyra', raHours: 18.746, decDeg: 37.605, mag: 4.34, distLy: 152, rgb: [242, 246, 255], pmRaMasYr: 17.4, pmDecMasYr: 23.8, rvKmS: -26.0 },

  // Scorpius
  { id: 'antares', name: 'Antares', constellation: 'Scorpius', raHours: 16.490, decDeg: -26.432, mag: 0.96, distLy: 550, rgb: [255, 174, 124], pmRaMasYr: -12.1, pmDecMasYr: -23.3, rvKmS: -3.4 },
  { id: 'shaula', name: 'Shaula', constellation: 'Scorpius', raHours: 17.560, decDeg: -37.104, mag: 1.62, distLy: 570, rgb: [188, 216, 255], pmRaMasYr: -8.5, pmDecMasYr: -30.8, rvKmS: -3.0 },
  { id: 'sargas', name: 'Sargas', constellation: 'Scorpius', raHours: 17.622, decDeg: -42.998, mag: 1.86, distLy: 300, rgb: [255, 246, 220], pmRaMasYr: 9.7, pmDecMasYr: -1.2, rvKmS: 1.4 },
  { id: 'dschubba', name: 'Dschubba', constellation: 'Scorpius', raHours: 16.006, decDeg: -22.622, mag: 2.29, distLy: 490, rgb: [186, 214, 255], pmRaMasYr: -10.2, pmDecMasYr: -35.4, rvKmS: -7.0 },
  { id: 'acrab', name: 'Acrab', constellation: 'Scorpius', raHours: 16.091, decDeg: -19.805, mag: 2.56, distLy: 400, rgb: [188, 216, 255], pmRaMasYr: -5.2, pmDecMasYr: -24.0, rvKmS: -1.0 },
  { id: 'larawag', name: 'Larawag', constellation: 'Scorpius', raHours: 16.836, decDeg: -34.293, mag: 2.29, distLy: 63.7, rgb: [255, 216, 164], pmRaMasYr: -611.5, pmDecMasYr: -255.9, rvKmS: -2.5 },
  { id: 'girtab', name: 'Kappa Sco', constellation: 'Scorpius', raHours: 17.708, decDeg: -39.030, mag: 2.39, distLy: 480, rgb: [190, 218, 255], pmRaMasYr: -6.1, pmDecMasYr: -25.5, rvKmS: -14.0 },

  // Crux (Southern Cross — visible from Mediterranean & northern mid-latitudes in 10,000 BC!)
  { id: 'acrux', name: 'Acrux', constellation: 'Crux', raHours: 12.443, decDeg: -63.099, mag: 0.77, distLy: 320, rgb: [184, 214, 255], pmRaMasYr: -35.8, pmDecMasYr: -14.9, rvKmS: -11.2, historicalNote: 'Precession lifted Crux above the horizon of Egypt & Greece in ancient times.' },
  { id: 'mimosa', name: 'Mimosa', constellation: 'Crux', raHours: 12.795, decDeg: -59.689, mag: 1.25, distLy: 280, rgb: [186, 216, 255], pmRaMasYr: -43.0, pmDecMasYr: -16.2, rvKmS: 15.6 },
  { id: 'gacrux', name: 'Gacrux', constellation: 'Crux', raHours: 12.519, decDeg: -57.113, mag: 1.64, distLy: 88.6, rgb: [255, 184, 134], pmRaMasYr: 28.2, pmDecMasYr: -265.1, rvKmS: 20.6 },
  { id: 'imai', name: 'Imai', constellation: 'Crux', raHours: 12.252, decDeg: -58.749, mag: 2.79, distLy: 345, rgb: [190, 218, 255], pmRaMasYr: -35.9, pmDecMasYr: -10.9, rvKmS: 22.2 },

  // Centaurus (Alpha Centauri races at 3.7"/yr and approaches to ~3.0 ly around +27,700 AD!)
  { id: 'alpha_cen', name: 'Alpha Centauri', constellation: 'Centaurus', raHours: 14.660, decDeg: -60.834, mag: -0.27, distLy: 4.37, rgb: [255, 240, 204], pmRaMasYr: -3679.3, pmDecMasYr: 473.7, rvKmS: -21.4, historicalNote: 'Huge proper motion (~1° per millennium): ~12° away in 10,000 BC and brightening as it approaches Sol!' },
  { id: 'hadar', name: 'Hadar', constellation: 'Centaurus', raHours: 14.064, decDeg: -60.373, mag: 0.61, distLy: 390, rgb: [186, 216, 255], pmRaMasYr: -33.3, pmDecMasYr: -23.2, rvKmS: 5.9 },
  { id: 'menkent', name: 'Menkent', constellation: 'Centaurus', raHours: 14.111, decDeg: -36.370, mag: 2.06, distLy: 58.8, rgb: [255, 216, 166], pmRaMasYr: -519.3, pmDecMasYr: -518.1, rvKmS: 1.3 },

  // Leo
  { id: 'regulus', name: 'Regulus', constellation: 'Leo', raHours: 10.140, decDeg: 11.967, mag: 1.36, distLy: 79.3, rgb: [204, 226, 255], pmRaMasYr: -248.7, pmDecMasYr: 5.6, rvKmS: 5.9 },
  { id: 'denebola', name: 'Denebola', constellation: 'Leo', raHours: 11.818, decDeg: 14.572, mag: 2.14, distLy: 35.9, rgb: [236, 244, 255], pmRaMasYr: -497.7, pmDecMasYr: -114.7, rvKmS: -0.2 },
  { id: 'algieba', name: 'Algieba', constellation: 'Leo', raHours: 10.333, decDeg: 19.841, mag: 2.01, distLy: 130, rgb: [255, 216, 164], pmRaMasYr: 310.8, pmDecMasYr: -152.9, rvKmS: -36.6 },
  { id: 'zosma', name: 'Zosma', constellation: 'Leo', raHours: 11.235, decDeg: 20.524, mag: 2.56, distLy: 58.4, rgb: [242, 246, 255], pmRaMasYr: 143.4, pmDecMasYr: -129.9, rvKmS: -20.2 },
  { id: 'chertan', name: 'Chertan', constellation: 'Leo', raHours: 11.237, decDeg: 15.430, mag: 3.33, distLy: 165, rgb: [238, 244, 255], pmRaMasYr: -59.7, pmDecMasYr: -79.2, rvKmS: 7.6 },
  { id: 'eta_leo', name: 'Eta Leo', constellation: 'Leo', raHours: 10.122, decDeg: 16.763, mag: 3.48, distLy: 1270, rgb: [232, 242, 255], pmRaMasYr: -2.0, pmDecMasYr: -0.6, rvKmS: 3.1 },

  // Taurus
  { id: 'aldebaran', name: 'Aldebaran', constellation: 'Taurus', raHours: 4.599, decDeg: 16.509, mag: 0.86, distLy: 65.3, rgb: [255, 198, 146], pmRaMasYr: 63.5, pmDecMasYr: -188.9, rvKmS: 54.3 },
  { id: 'elnath', name: 'Elnath', constellation: 'Taurus', raHours: 5.438, decDeg: 28.607, mag: 1.65, distLy: 134, rgb: [202, 226, 255], pmRaMasYr: 22.8, pmDecMasYr: -173.6, rvKmS: 9.2 },
  { id: 'tianguan', name: 'Tianguan', constellation: 'Taurus', raHours: 5.627, decDeg: 21.143, mag: 3.00, distLy: 440, rgb: [194, 220, 255], pmRaMasYr: 1.0, pmDecMasYr: -18.5, rvKmS: 21.8 },
  { id: 'alcyone', name: 'Pleiades (M45)', constellation: 'Taurus', raHours: 3.791, decDeg: 24.105, mag: 2.87, distLy: 444, rgb: [198, 224, 255], pmRaMasYr: 19.3, pmDecMasYr: -43.7, rvKmS: 5.4 },
  { id: 'hyadum', name: 'Prima Hyadum', constellation: 'Taurus', raHours: 4.330, decDeg: 15.628, mag: 3.65, distLy: 154, rgb: [255, 222, 174], pmRaMasYr: 115.3, pmDecMasYr: -23.9, rvKmS: 39.2 },

  // Notable bright & high-proper-motion navigation stars across the sky
  { id: 'canopus', name: 'Canopus', constellation: 'Carina', raHours: 6.399, decDeg: -52.696, mag: -0.74, distLy: 310, rgb: [248, 250, 255], pmRaMasYr: 19.9, pmDecMasYr: 23.2, rvKmS: 20.5 },
  { id: 'arcturus', name: 'Arcturus', constellation: 'Boötes', raHours: 14.261, decDeg: 19.182, mag: -0.05, distLy: 36.7, rgb: [255, 206, 152], pmRaMasYr: -1093.4, pmDecMasYr: -1999.4, rvKmS: -5.2, historicalNote: 'Fast halo giant (2.28"/yr): stood ~7.6° farther north-east in 10,000 BC!' },
  { id: 'capella', name: 'Capella', constellation: 'Auriga', raHours: 5.278, decDeg: 45.998, mag: 0.08, distLy: 42.9, rgb: [255, 240, 202], pmRaMasYr: 75.5, pmDecMasYr: -427.1, rvKmS: 29.2 },
  { id: 'procyon', name: 'Procyon', constellation: 'Canis Minor', raHours: 7.655, decDeg: 5.225, mag: 0.34, distLy: 11.46, rgb: [255, 248, 232], pmRaMasYr: -714.6, pmDecMasYr: -1036.8, rvKmS: -3.2 },
  { id: 'achernar', name: 'Achernar', constellation: 'Eridanus', raHours: 1.629, decDeg: -57.237, mag: 0.46, distLy: 139, rgb: [194, 220, 255], pmRaMasYr: 87.0, pmDecMasYr: -38.2, rvKmS: 18.6 },
  { id: 'altair', name: 'Altair', constellation: 'Aquila', raHours: 19.846, decDeg: 8.868, mag: 0.76, distLy: 16.73, rgb: [238, 246, 255], pmRaMasYr: 536.2, pmDecMasYr: 385.3, rvKmS: -26.1 },
  { id: 'spica', name: 'Spica', constellation: 'Virgo', raHours: 13.420, decDeg: -11.161, mag: 0.97, distLy: 250, rgb: [186, 216, 255], pmRaMasYr: -42.4, pmDecMasYr: -30.7, rvKmS: 1.0 },
  { id: 'pollux', name: 'Pollux', constellation: 'Gemini', raHours: 7.755, decDeg: 28.026, mag: 1.14, distLy: 33.78, rgb: [255, 220, 174], pmRaMasYr: -626.6, pmDecMasYr: -45.8, rvKmS: 3.3 },
  { id: 'castor', name: 'Castor', constellation: 'Gemini', raHours: 7.577, decDeg: 31.888, mag: 1.58, distLy: 51.0, rgb: [230, 242, 255], pmRaMasYr: -191.5, pmDecMasYr: -145.2, rvKmS: 6.0 },
  { id: 'fomalhaut', name: 'Fomalhaut', constellation: 'Piscis Austrinus', raHours: 22.961, decDeg: -29.622, mag: 1.16, distLy: 25.13, rgb: [234, 244, 255], pmRaMasYr: 329.0, pmDecMasYr: -164.2, rvKmS: 6.5 },
  { id: 'barnards_star', name: 'Barnard’s Star', constellation: 'Ophiuchus', raHours: 17.963, decDeg: 4.693, mag: 3.6, distLy: 5.96, rgb: [255, 160, 122], pmRaMasYr: -798.6, pmDecMasYr: 10328.1, rvKmS: -110.5, historicalNote: 'Fastest proper-motion star in the sky (10.3"/yr) — streaks ~34° across the sky between 10,000 BC and today!' },
];

export const IAU_CONSTELLATIONS: ConstellationDef[] = [
  {
    id: 'ori',
    name: 'Orion',
    latin: 'Orion',
    edges: [
      ['meissa', 'betelgeuse'],
      ['meissa', 'bellatrix'],
      ['betelgeuse', 'bellatrix'],
      ['betelgeuse', 'alnitak'],
      ['bellatrix', 'mintaka'],
      ['mintaka', 'alnilam'],
      ['alnilam', 'alnitak'],
      ['alnitak', 'saiph'],
      ['mintaka', 'rigel'],
      ['rigel', 'saiph'],
    ],
  },
  {
    id: 'cma',
    name: 'Canis Major',
    latin: 'Canis Major',
    edges: [
      ['mirzam', 'sirius'],
      ['sirius', 'wezen'],
      ['wezen', 'adhara'],
      ['wezen', 'aludra'],
    ],
  },
  {
    id: 'uma',
    name: 'Ursa Major',
    latin: 'Ursa Major',
    edges: [
      ['dubhe', 'merak'],
      ['merak', 'phecda'],
      ['phecda', 'megrez'],
      ['megrez', 'dubhe'],
      ['megrez', 'alioth'],
      ['alioth', 'mizar'],
      ['mizar', 'alkaid'],
    ],
  },
  {
    id: 'umi',
    name: 'Ursa Minor',
    latin: 'Ursa Minor',
    edges: [
      ['polaris', 'yildun'],
      ['yildun', 'kochab'],
      ['kochab', 'pherkad'],
      ['pherkad', 'yildun'],
    ],
  },
  {
    id: 'dra',
    name: 'Draco',
    latin: 'Draco',
    edges: [
      ['thuban', 'edasich'],
      ['edasich', 'rastaban'],
      ['rastaban', 'eltanin'],
    ],
  },
  {
    id: 'cas',
    name: 'Cassiopeia',
    latin: 'Cassiopeia',
    edges: [
      ['caph', 'schedar'],
      ['schedar', 'gamma_cas'],
      ['gamma_cas', 'ruchbah'],
      ['ruchbah', 'segin'],
    ],
  },
  {
    id: 'cyg',
    name: 'Cygnus',
    latin: 'Cygnus',
    edges: [
      ['deneb', 'sadr'],
      ['sadr', 'albireo'],
      ['delta_cyg', 'sadr'],
      ['sadr', 'gienah_cyg'],
    ],
  },
  {
    id: 'lyr',
    name: 'Lyra',
    latin: 'Lyra',
    edges: [
      ['vega', 'zeta_lyr'],
      ['zeta_lyr', 'delta_lyr'],
      ['zeta_lyr', 'sheliak'],
      ['sheliak', 'sulafat'],
      ['sulafat', 'delta_lyr'],
    ],
  },
  {
    id: 'sco',
    name: 'Scorpius',
    latin: 'Scorpius',
    edges: [
      ['acrab', 'dschubba'],
      ['dschubba', 'antares'],
      ['antares', 'larawag'],
      ['larawag', 'sargas'],
      ['sargas', 'girtab'],
      ['girtab', 'shaula'],
    ],
  },
  {
    id: 'cru',
    name: 'Crux',
    latin: 'Crux',
    edges: [
      ['gacrux', 'acrux'],
      ['imai', 'mimosa'],
    ],
  },
  {
    id: 'cen',
    name: 'Centaurus',
    latin: 'Centaurus',
    edges: [
      ['alpha_cen', 'hadar'],
      ['hadar', 'menkent'],
    ],
  },
  {
    id: 'leo',
    name: 'Leo',
    latin: 'Leo',
    edges: [
      ['regulus', 'eta_leo'],
      ['eta_leo', 'algieba'],
      ['algieba', 'zosma'],
      ['zosma', 'denebola'],
      ['denebola', 'chertan'],
      ['chertan', 'regulus'],
    ],
  },
  {
    id: 'tau',
    name: 'Taurus',
    latin: 'Taurus',
    edges: [
      ['elnath', 'aldebaran'],
      ['tianguan', 'aldebaran'],
      ['aldebaran', 'hyadum'],
      ['hyadum', 'alcyone'],
    ],
  },
];

let cachedBaseBgStars: ProjectedSkyStar[] | null = null;
let cachedBaseMilkyWay: Array<{ raRad: number; decRad: number }> | null = null;

/**
 * Generates deterministic background field stars (~320 fainter stars mag 3.5..6.0)
 * in J2000 equatorial coordinates.
 */
export const generateBackgroundSkyStars = (): ProjectedSkyStar[] => {
  if (cachedBaseBgStars) return cachedBaseBgStars;
  const out: ProjectedSkyStar[] = [];
  let s = 19951006;
  const rand = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const palette: Array<[number, number, number]> = [
    [186, 214, 255],
    [224, 238, 255],
    [255, 250, 240],
    [255, 232, 198],
    [255, 206, 166],
  ];

  for (let i = 0; i < 320; i++) {
    const raRad = rand() * Math.PI * 2;
    const decRad = Math.asin(2 * rand() - 1);
    const mag = 3.6 + Math.pow(rand(), 0.7) * 2.4;
    out.push({
      id: `bg-${i}`,
      name: '',
      constellation: '',
      raRad,
      decRad,
      mag,
      rgb: palette[i % palette.length],
      distFromObserverLy: 350,
    });
  }
  cachedBaseBgStars = out;
  return out;
};

/**
 * Returns background field stars precessed to the selected historical epoch.
 */
export const getEpochBackgroundSkyStars = (
  epochYear = DEFAULT_EPOCH_YEAR,
  precessionPeriodYears = 25772,
  epochObliquityDeg = 23.439
): ProjectedSkyStar[] => {
  const base = generateBackgroundSkyStars();
  if (Math.abs(yearsFromJ2000(epochYear)) < 1) return base;
  return base.map(st => {
    const p = precessEquatorialToEpoch(
      st.raRad,
      st.decRad,
      epochYear,
      precessionPeriodYears,
      epochObliquityDeg
    );
    return { ...st, raRad: p.raRad, decRad: p.decRad };
  });
};

/**
 * Computes real 3D vector parallax, 3D stellar proper motion + radial velocity across
 * millennia (±100,000 years), inverse-square magnitude shifts, and axial precession
 * for all catalog stars when observing from any Milky Way star system at any epoch!
 */
export const getParallaxAdjustedStars = (
  system: MappedStarSystem | null,
  epochYear = DEFAULT_EPOCH_YEAR,
  precessionPeriodYears = 25772,
  epochObliquityDeg = 23.439
): ProjectedSkyStar[] => {
  // Observer offset vector from Sol in Equatorial J2000 Cartesian (light-years)
  let obsX = 0;
  let obsY = 0;
  let obsZ = 0;

  if (system && system.distanceEarthLy > 0.01) {
    const lonRad = (system.galacticLongitudeDeg * Math.PI) / 180;
    const approxRa = (lonRad + 4.64) % (Math.PI * 2);
    const approxDec = Math.sin(lonRad) * 0.45;
    obsX = system.distanceEarthLy * Math.cos(approxDec) * Math.cos(approxRa);
    obsY = system.distanceEarthLy * Math.cos(approxDec) * Math.sin(approxRa);
    obsZ = system.distanceEarthLy * Math.sin(approxDec);
  }

  const dtYears = yearsFromJ2000(epochYear);
  const result: ProjectedSkyStar[] = [];

  for (const st of BRIGHT_STARS) {
    const ra = (st.raHours / 24) * Math.PI * 2;
    const dec = (st.decDeg * Math.PI) / 180;
    const cosDec = Math.cos(dec);
    const sinDec = Math.sin(dec);
    const cosRa = Math.cos(ra);
    const sinRa = Math.sin(ra);

    // J2000 3D position relative to Sol (light-years)
    const rx = cosDec * cosRa;
    const ry = cosDec * sinRa;
    const rz = sinDec;

    let sx = st.distLy * rx;
    let sy = st.distLy * ry;
    let sz = st.distLy * rz;

    // Apply real 3D space motion (proper motion + radial velocity) over dtYears
    let properMotionShiftDeg = 0;
    if (Math.abs(dtYears) > 1 && (st.pmRaMasYr || st.pmDecMasYr || st.rvKmS)) {
      const vRaLyYr = st.distLy * (st.pmRaMasYr ?? 0) * MAS_TO_RAD;
      const vDecLyYr = st.distLy * (st.pmDecMasYr ?? 0) * MAS_TO_RAD;
      const vRadLyYr = (st.rvKmS ?? 0) / C_KM_PER_S;

      // Local orthonormal basis: e_ra = (-sinRa, cosRa, 0), e_dec = (-sinDec*cosRa, -sinDec*sinRa, cosDec)
      const vx = vRadLyYr * rx + vRaLyYr * (-sinRa) + vDecLyYr * (-sinDec * cosRa);
      const vy = vRadLyYr * ry + vRaLyYr * cosRa + vDecLyYr * (-sinDec * sinRa);
      const vz = vRadLyYr * rz + vDecLyYr * cosDec;

      sx += vx * dtYears;
      sy += vy * dtYears;
      sz += vz * dtYears;

      const movedDist = Math.hypot(sx, sy, sz);
      if (movedDist > 0.05) {
        const dot = Math.max(-1, Math.min(1, (sx * rx + sy * ry + sz * rz) / movedDist));
        properMotionShiftDeg = (Math.acos(dot) * 180) / Math.PI;
      }
    }

    // Subtract observer system offset for 3D interstellar parallax
    const ox = sx - obsX;
    const oy = sy - obsY;
    const oz = sz - obsZ;
    const newDist = Math.hypot(ox, oy, oz);
    if (newDist < 0.2) continue;

    const j2000Ra = (Math.atan2(oy, ox) + Math.PI * 2) % (Math.PI * 2);
    const j2000Dec = Math.asin(Math.max(-1, Math.min(1, oz / newDist)));

    // Precess from J2000 equatorial frame to the planet's equatorial frame at epochYear
    const precessed = precessEquatorialToEpoch(
      j2000Ra,
      j2000Dec,
      epochYear,
      precessionPeriodYears,
      epochObliquityDeg
    );

    // Inverse-square apparent magnitude shift: m' = m + 5 * log10(d' / d)
    const newMag = st.mag + 5 * Math.log10(newDist / Math.max(0.1, st.distLy));

    result.push({
      id: st.id,
      name: st.name,
      constellation: st.constellation,
      raRad: precessed.raRad,
      decRad: precessed.decRad,
      mag: newMag,
      rgb: st.rgb,
      distFromObserverLy: newDist,
      historicalNote: st.historicalNote,
      properMotionShiftDeg,
    });
  }

  // When visiting an exoplanet outside the Solar System, Sol itself shines in the sky!
  if (system && system.distanceEarthLy > 0.5) {
    const dSol = Math.hypot(obsX, obsY, obsZ);
    const solRa0 = (Math.atan2(-obsY, -obsX) + Math.PI * 2) % (Math.PI * 2);
    const solDec0 = Math.asin(Math.max(-1, Math.min(1, -obsZ / dSol)));
    const precessedSol = precessEquatorialToEpoch(
      solRa0,
      solDec0,
      epochYear,
      precessionPeriodYears,
      epochObliquityDeg
    );
    const dPc = dSol / 3.26156;
    const solMag = 4.83 + 5 * Math.log10(dPc / 10);
    if (solMag < 6.2) {
      result.push({
        id: 'sol-star',
        name: 'Sol (Our Sun)',
        constellation: 'Home Star',
        raRad: precessedSol.raRad,
        decRad: precessedSol.decRad,
        mag: solMag,
        rgb: [255, 240, 195],
        distFromObserverLy: dSol,
      });
    }
  }

  return result;
};

/**
 * Samples the real Milky Way Galactic Plane (b = 0°) in J2000 equatorial coordinates
 * (North Galactic Pole: RA = 192.86°, Dec = +27.13°).
 */
export const getMilkyWayPlanePoints = (): Array<{ raRad: number; decRad: number }> => {
  if (cachedBaseMilkyWay) return cachedBaseMilkyWay;
  const pts: Array<{ raRad: number; decRad: number }> = [];
  const ngpRa = (192.8595 * Math.PI) / 180;
  const ngpDec = (27.1283 * Math.PI) / 180;
  const lNcp = (122.932 * Math.PI) / 180;

  for (let i = 0; i < 96; i++) {
    const l = (i / 96) * Math.PI * 2;
    const sinDec = Math.cos(ngpDec) * Math.cos(lNcp - l);
    const decRad = Math.asin(Math.max(-1, Math.min(1, sinDec)));
    const y = Math.sin(lNcp - l);
    const x = -Math.sin(ngpDec) * Math.cos(lNcp - l);
    const raRad = (ngpRa + Math.atan2(y, x) + Math.PI * 2) % (Math.PI * 2);
    pts.push({ raRad, decRad });
  }
  cachedBaseMilkyWay = pts;
  return pts;
};

/**
 * Returns the Milky Way galactic plane precessed to the selected historical epoch.
 */
export const getEpochMilkyWayPlanePoints = (
  epochYear = DEFAULT_EPOCH_YEAR,
  precessionPeriodYears = 25772,
  epochObliquityDeg = 23.439
): Array<{ raRad: number; decRad: number }> => {
  const base = getMilkyWayPlanePoints();
  if (Math.abs(yearsFromJ2000(epochYear)) < 1) return base;
  return base.map(pt =>
    precessEquatorialToEpoch(
      pt.raRad,
      pt.decRad,
      epochYear,
      precessionPeriodYears,
      epochObliquityDeg
    )
  );
};
