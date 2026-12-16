import { MappedStarSystem } from './milkyWayCatalog';

export interface CatalogStar {
  id: string;
  name: string;
  constellation: string;
  raHours: number;  // J2000 Right Ascension (0..24 h)
  decDeg: number;   // J2000 Declination (-90..+90 deg)
  mag: number;      // Visual apparent magnitude from Sol
  distLy: number;   // Distance from Sol in light-years
  rgb: [number, number, number];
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
}

/**
 * Curated Hipparcos / Gaia DR3 J2000 bright-star catalog (~78 stars) anchoring
 * 11 iconic Northern & Southern Hemisphere IAU constellations.
 */
export const BRIGHT_STARS: CatalogStar[] = [
  // Orion
  { id: 'betelgeuse', name: 'Betelgeuse', constellation: 'Orion', raHours: 5.919, decDeg: 7.407, mag: 0.42, distLy: 548, rgb: [255, 184, 132] },
  { id: 'rigel', name: 'Rigel', constellation: 'Orion', raHours: 5.242, decDeg: -8.202, mag: 0.13, distLy: 863, rgb: [182, 212, 255] },
  { id: 'bellatrix', name: 'Bellatrix', constellation: 'Orion', raHours: 5.419, decDeg: 6.350, mag: 1.64, distLy: 250, rgb: [192, 218, 255] },
  { id: 'saiph', name: 'Saiph', constellation: 'Orion', raHours: 5.796, decDeg: -9.670, mag: 2.09, distLy: 650, rgb: [188, 216, 255] },
  { id: 'alnitak', name: 'Alnitak', constellation: 'Orion', raHours: 5.679, decDeg: -1.943, mag: 1.77, distLy: 1260, rgb: [176, 208, 255] },
  { id: 'alnilam', name: 'Alnilam', constellation: 'Orion', raHours: 5.604, decDeg: -1.202, mag: 1.69, distLy: 2000, rgb: [182, 212, 255] },
  { id: 'mintaka', name: 'Mintaka', constellation: 'Orion', raHours: 5.533, decDeg: -0.299, mag: 2.23, distLy: 1200, rgb: [178, 210, 255] },
  { id: 'meissa', name: 'Meissa', constellation: 'Orion', raHours: 5.586, decDeg: 9.934, mag: 3.39, distLy: 1100, rgb: [180, 210, 255] },

  // Canis Major
  { id: 'sirius', name: 'Sirius', constellation: 'Canis Major', raHours: 6.752, decDeg: -16.716, mag: -1.46, distLy: 8.6, rgb: [228, 240, 255] },
  { id: 'adhara', name: 'Adhara', constellation: 'Canis Major', raHours: 6.977, decDeg: -28.972, mag: 1.50, distLy: 430, rgb: [190, 218, 255] },
  { id: 'wezen', name: 'Wezen', constellation: 'Canis Major', raHours: 7.140, decDeg: -26.393, mag: 1.83, distLy: 1600, rgb: [255, 246, 218] },
  { id: 'mirzam', name: 'Mirzam', constellation: 'Canis Major', raHours: 6.378, decDeg: -17.956, mag: 1.98, distLy: 500, rgb: [188, 216, 255] },
  { id: 'aludra', name: 'Aludra', constellation: 'Canis Major', raHours: 7.402, decDeg: -29.303, mag: 2.45, distLy: 2000, rgb: [186, 214, 255] },

  // Ursa Major (Big Dipper)
  { id: 'dubhe', name: 'Dubhe', constellation: 'Ursa Major', raHours: 11.062, decDeg: 61.751, mag: 1.79, distLy: 123, rgb: [255, 218, 168] },
  { id: 'merak', name: 'Merak', constellation: 'Ursa Major', raHours: 11.031, decDeg: 56.382, mag: 2.37, distLy: 79.7, rgb: [232, 242, 255] },
  { id: 'phecda', name: 'Phecda', constellation: 'Ursa Major', raHours: 11.897, decDeg: 53.695, mag: 2.44, distLy: 83.2, rgb: [232, 242, 255] },
  { id: 'megrez', name: 'Megrez', constellation: 'Ursa Major', raHours: 12.257, decDeg: 57.033, mag: 3.31, distLy: 80.5, rgb: [236, 244, 255] },
  { id: 'alioth', name: 'Alioth', constellation: 'Ursa Major', raHours: 12.900, decDeg: 55.960, mag: 1.77, distLy: 82.6, rgb: [232, 242, 255] },
  { id: 'mizar', name: 'Mizar', constellation: 'Ursa Major', raHours: 13.399, decDeg: 54.925, mag: 2.23, distLy: 82.9, rgb: [234, 242, 255] },
  { id: 'alkaid', name: 'Alkaid', constellation: 'Ursa Major', raHours: 13.792, decDeg: 49.313, mag: 1.86, distLy: 104, rgb: [198, 222, 255] },

  // Ursa Minor (Polaris)
  { id: 'polaris', name: 'Polaris', constellation: 'Ursa Minor', raHours: 2.530, decDeg: 89.264, mag: 1.98, distLy: 433, rgb: [255, 246, 218] },

  // Cassiopeia
  { id: 'schedar', name: 'Schedar', constellation: 'Cassiopeia', raHours: 0.675, decDeg: 56.537, mag: 2.24, distLy: 228, rgb: [255, 214, 162] },
  { id: 'caph', name: 'Caph', constellation: 'Cassiopeia', raHours: 0.153, decDeg: 59.150, mag: 2.28, distLy: 54.7, rgb: [255, 248, 228] },
  { id: 'gamma_cas', name: 'Gamma Cas', constellation: 'Cassiopeia', raHours: 0.945, decDeg: 60.717, mag: 2.47, distLy: 550, rgb: [190, 218, 255] },
  { id: 'ruchbah', name: 'Ruchbah', constellation: 'Cassiopeia', raHours: 1.430, decDeg: 60.235, mag: 2.68, distLy: 99.4, rgb: [236, 244, 255] },
  { id: 'segin', name: 'Segin', constellation: 'Cassiopeia', raHours: 1.907, decDeg: 63.670, mag: 3.37, distLy: 410, rgb: [194, 220, 255] },

  // Cygnus (Northern Cross)
  { id: 'deneb', name: 'Deneb', constellation: 'Cygnus', raHours: 20.691, decDeg: 45.280, mag: 1.25, distLy: 2615, rgb: [232, 242, 255] },
  { id: 'sadr', name: 'Sadr', constellation: 'Cygnus', raHours: 20.370, decDeg: 40.257, mag: 2.23, distLy: 1800, rgb: [255, 245, 218] },
  { id: 'gienah_cyg', name: 'Gienah', constellation: 'Cygnus', raHours: 20.770, decDeg: 33.970, mag: 2.48, distLy: 72.7, rgb: [255, 220, 174] },
  { id: 'delta_cyg', name: 'Fawaris', constellation: 'Cygnus', raHours: 19.750, decDeg: 45.131, mag: 2.87, distLy: 165, rgb: [224, 238, 255] },
  { id: 'albireo', name: 'Albireo', constellation: 'Cygnus', raHours: 19.512, decDeg: 27.960, mag: 3.08, distLy: 430, rgb: [255, 216, 162] },

  // Lyra
  { id: 'vega', name: 'Vega', constellation: 'Lyra', raHours: 18.616, decDeg: 38.784, mag: 0.03, distLy: 25.04, rgb: [224, 238, 255] },
  { id: 'sheliak', name: 'Sheliak', constellation: 'Lyra', raHours: 18.835, decDeg: 33.363, mag: 3.52, distLy: 960, rgb: [204, 226, 255] },
  { id: 'sulafat', name: 'Sulafat', constellation: 'Lyra', raHours: 18.982, decDeg: 32.690, mag: 3.25, distLy: 620, rgb: [212, 230, 255] },
  { id: 'delta_lyr', name: 'Delta Lyr', constellation: 'Lyra', raHours: 18.908, decDeg: 36.899, mag: 4.22, distLy: 900, rgb: [255, 196, 152] },
  { id: 'zeta_lyr', name: 'Zeta Lyr', constellation: 'Lyra', raHours: 18.746, decDeg: 37.605, mag: 4.34, distLy: 152, rgb: [242, 246, 255] },

  // Scorpius
  { id: 'antares', name: 'Antares', constellation: 'Scorpius', raHours: 16.490, decDeg: -26.432, mag: 0.96, distLy: 550, rgb: [255, 174, 124] },
  { id: 'shaula', name: 'Shaula', constellation: 'Scorpius', raHours: 17.560, decDeg: -37.104, mag: 1.62, distLy: 570, rgb: [188, 216, 255] },
  { id: 'sargas', name: 'Sargas', constellation: 'Scorpius', raHours: 17.622, decDeg: -42.998, mag: 1.86, distLy: 300, rgb: [255, 246, 220] },
  { id: 'dschubba', name: 'Dschubba', constellation: 'Scorpius', raHours: 16.006, decDeg: -22.622, mag: 2.29, distLy: 490, rgb: [186, 214, 255] },
  { id: 'acrab', name: 'Acrab', constellation: 'Scorpius', raHours: 16.091, decDeg: -19.805, mag: 2.56, distLy: 400, rgb: [188, 216, 255] },
  { id: 'larawag', name: 'Larawag', constellation: 'Scorpius', raHours: 16.836, decDeg: -34.293, mag: 2.29, distLy: 63.7, rgb: [255, 216, 164] },
  { id: 'girtab', name: 'Kappa Sco', constellation: 'Scorpius', raHours: 17.708, decDeg: -39.030, mag: 2.39, distLy: 480, rgb: [190, 218, 255] },

  // Crux (Southern Cross)
  { id: 'acrux', name: 'Acrux', constellation: 'Crux', raHours: 12.443, decDeg: -63.099, mag: 0.77, distLy: 320, rgb: [184, 214, 255] },
  { id: 'mimosa', name: 'Mimosa', constellation: 'Crux', raHours: 12.795, decDeg: -59.689, mag: 1.25, distLy: 280, rgb: [186, 216, 255] },
  { id: 'gacrux', name: 'Gacrux', constellation: 'Crux', raHours: 12.519, decDeg: -57.113, mag: 1.64, distLy: 88.6, rgb: [255, 184, 134] },
  { id: 'imai', name: 'Imai', constellation: 'Crux', raHours: 12.252, decDeg: -58.749, mag: 2.79, distLy: 345, rgb: [190, 218, 255] },

  // Centaurus
  { id: 'alpha_cen', name: 'Alpha Centauri', constellation: 'Centaurus', raHours: 14.660, decDeg: -60.834, mag: -0.27, distLy: 4.37, rgb: [255, 240, 204] },
  { id: 'hadar', name: 'Hadar', constellation: 'Centaurus', raHours: 14.064, decDeg: -60.373, mag: 0.61, distLy: 390, rgb: [186, 216, 255] },
  { id: 'menkent', name: 'Menkent', constellation: 'Centaurus', raHours: 14.111, decDeg: -36.370, mag: 2.06, distLy: 58.8, rgb: [255, 216, 166] },

  // Leo
  { id: 'regulus', name: 'Regulus', constellation: 'Leo', raHours: 10.140, decDeg: 11.967, mag: 1.36, distLy: 79.3, rgb: [204, 226, 255] },
  { id: 'denebola', name: 'Denebola', constellation: 'Leo', raHours: 11.818, decDeg: 14.572, mag: 2.14, distLy: 35.9, rgb: [236, 244, 255] },
  { id: 'algieba', name: 'Algieba', constellation: 'Leo', raHours: 10.333, decDeg: 19.841, mag: 2.01, distLy: 130, rgb: [255, 216, 164] },
  { id: 'zosma', name: 'Zosma', constellation: 'Leo', raHours: 11.235, decDeg: 20.524, mag: 2.56, distLy: 58.4, rgb: [242, 246, 255] },
  { id: 'chertan', name: 'Chertan', constellation: 'Leo', raHours: 11.237, decDeg: 15.430, mag: 3.33, distLy: 165, rgb: [238, 244, 255] },
  { id: 'eta_leo', name: 'Eta Leo', constellation: 'Leo', raHours: 10.122, decDeg: 16.763, mag: 3.48, distLy: 1270, rgb: [232, 242, 255] },

  // Taurus
  { id: 'aldebaran', name: 'Aldebaran', constellation: 'Taurus', raHours: 4.599, decDeg: 16.509, mag: 0.86, distLy: 65.3, rgb: [255, 198, 146] },
  { id: 'elnath', name: 'Elnath', constellation: 'Taurus', raHours: 5.438, decDeg: 28.607, mag: 1.65, distLy: 134, rgb: [202, 226, 255] },
  { id: 'tianguan', name: 'Tianguan', constellation: 'Taurus', raHours: 5.627, decDeg: 21.143, mag: 3.00, distLy: 440, rgb: [194, 220, 255] },
  { id: 'alcyone', name: 'Pleiades (M45)', constellation: 'Taurus', raHours: 3.791, decDeg: 24.105, mag: 2.87, distLy: 444, rgb: [198, 224, 255] },
  { id: 'hyadum', name: 'Prima Hyadum', constellation: 'Taurus', raHours: 4.330, decDeg: 15.628, mag: 3.65, distLy: 154, rgb: [255, 222, 174] },

  // Notable bright navigation stars across the sky
  { id: 'canopus', name: 'Canopus', constellation: 'Carina', raHours: 6.399, decDeg: -52.696, mag: -0.74, distLy: 310, rgb: [248, 250, 255] },
  { id: 'arcturus', name: 'Arcturus', constellation: 'Boötes', raHours: 14.261, decDeg: 19.182, mag: -0.05, distLy: 36.7, rgb: [255, 206, 152] },
  { id: 'capella', name: 'Capella', constellation: 'Auriga', raHours: 5.278, decDeg: 45.998, mag: 0.08, distLy: 42.9, rgb: [255, 240, 202] },
  { id: 'procyon', name: 'Procyon', constellation: 'Canis Minor', raHours: 7.655, decDeg: 5.225, mag: 0.34, distLy: 11.46, rgb: [255, 248, 232] },
  { id: 'achernar', name: 'Achernar', constellation: 'Eridanus', raHours: 1.629, decDeg: -57.237, mag: 0.46, distLy: 139, rgb: [194, 220, 255] },
  { id: 'altair', name: 'Altair', constellation: 'Aquila', raHours: 19.846, decDeg: 8.868, mag: 0.76, distLy: 16.73, rgb: [238, 246, 255] },
  { id: 'spica', name: 'Spica', constellation: 'Virgo', raHours: 13.420, decDeg: -11.161, mag: 0.97, distLy: 250, rgb: [186, 216, 255] },
  { id: 'pollux', name: 'Pollux', constellation: 'Gemini', raHours: 7.755, decDeg: 28.026, mag: 1.14, distLy: 33.78, rgb: [255, 220, 174] },
  { id: 'castor', name: 'Castor', constellation: 'Gemini', raHours: 7.577, decDeg: 31.888, mag: 1.58, distLy: 51.0, rgb: [230, 242, 255] },
  { id: 'fomalhaut', name: 'Fomalhaut', constellation: 'Piscis Austrinus', raHours: 22.961, decDeg: -29.622, mag: 1.16, distLy: 25.13, rgb: [234, 244, 255] },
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

/**
 * Generates deterministic background field stars (~320 fainter stars mag 3.5..6.0)
 * so every planet's night sky feels rich and photographic.
 */
export const generateBackgroundSkyStars = (): ProjectedSkyStar[] => {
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
  return out;
};

/**
 * Computes real 3D vector parallax for all catalog stars when observing from any
 * Milky Way star system! When visiting exoplanets (e.g. Proxima b at 4.24 ly or
 * TRAPPIST-1e at 40.66 ly), nearby stars genuinely shift position and Sol itself
 * appears as a visible star in the sky!
 */
export const getParallaxAdjustedStars = (
  system: MappedStarSystem
): ProjectedSkyStar[] => {
  // Observer offset vector from Sol in Equatorial J2000 Cartesian (light-years)
  let obsX = 0;
  let obsY = 0;
  let obsZ = 0;

  if (system.distanceEarthLy > 0.01) {
    // Approximate J2000 RA/Dec direction of the visited system from its galactic longitude
    const lonRad = (system.galacticLongitudeDeg * Math.PI) / 180;
    const approxRa = (lonRad + 4.64) % (Math.PI * 2);
    const approxDec = Math.sin(lonRad) * 0.45;
    obsX = system.distanceEarthLy * Math.cos(approxDec) * Math.cos(approxRa);
    obsY = system.distanceEarthLy * Math.cos(approxDec) * Math.sin(approxRa);
    obsZ = system.distanceEarthLy * Math.sin(approxDec);
  }

  const result: ProjectedSkyStar[] = [];

  for (const st of BRIGHT_STARS) {
    const ra = (st.raHours / 24) * Math.PI * 2;
    const dec = (st.decDeg * Math.PI) / 180;
    const sx = st.distLy * Math.cos(dec) * Math.cos(ra) - obsX;
    const sy = st.distLy * Math.cos(dec) * Math.sin(ra) - obsY;
    const sz = st.distLy * Math.sin(dec) - obsZ;
    const newDist = Math.hypot(sx, sy, sz);
    if (newDist < 0.2) continue; // Skip if we ARE orbiting this star

    const newRa = (Math.atan2(sy, sx) + Math.PI * 2) % (Math.PI * 2);
    const newDec = Math.asin(Math.max(-1, Math.min(1, sz / newDist)));
    // Inverse-square apparent magnitude shift: m' = m + 5 * log10(d' / d)
    const newMag = st.mag + 5 * Math.log10(newDist / Math.max(0.1, st.distLy));

    result.push({
      id: st.id,
      name: st.name,
      constellation: st.constellation,
      raRad: newRa,
      decRad: newDec,
      mag: newMag,
      rgb: st.rgb,
      distFromObserverLy: newDist,
    });
  }

  // When visiting an exoplanet outside the Solar System, Sol itself shines in the sky!
  if (system.distanceEarthLy > 0.5) {
    const dSol = Math.hypot(obsX, obsY, obsZ);
    const solRa = (Math.atan2(-obsY, -obsX) + Math.PI * 2) % (Math.PI * 2);
    const solDec = Math.asin(Math.max(-1, Math.min(1, -obsZ / dSol)));
    // Sol absolute magnitude M_V = +4.83 -> m = 4.83 + 5 * log10(d_pc / 10)
    const dPc = dSol / 3.26156;
    const solMag = 4.83 + 5 * Math.log10(dPc / 10);
    if (solMag < 6.2) {
      result.push({
        id: 'sol-star',
        name: 'Sol (Our Sun)',
        constellation: 'Home Star',
        raRad: solRa,
        decRad: solDec,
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
 * (North Galactic Pole: RA = 192.86°, Dec = +27.13°) for rendering the glowing band.
 */
export const getMilkyWayPlanePoints = (): Array<{ raRad: number; decRad: number }> => {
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
  return pts;
};
