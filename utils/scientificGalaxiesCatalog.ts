import { Vector2 } from '../types';

export type ScientificGalaxyId =
  | 'milky_way'
  | 'andromeda'
  | 'lmc'
  | 'triangulum'
  | 'whirlpool'
  | 'sombrero';

export type LandmarkCategory =
  | 'SMBH_CORE'
  | 'HII_NEBULA'
  | 'GLOBULAR_CLUSTER'
  | 'SUPERGIANT'
  | 'SUPERNOVA_REMNANT'
  | 'XRAY_BINARY'
  | 'EXOPLANET_CANDIDATE'
  | 'COMPANION_CORE';

export interface ExtragalacticLandmark {
  id: string;
  name: string;
  catalogId: string;
  category: LandmarkCategory;
  categoryLabel: string;
  pos: Vector2; // World coordinates inside galaxy observatory (radius = 1800)
  color: string;
  visualRadius: number; // Base local visual radius when zoomed into landmark (world units)
  distanceFromCoreKly: number;
  surveySource: string;
  keyMetricLabel: string;
  keyMetricValue: string;
  summary: string;
  isCandidateNote?: string;
}

export interface ScientificGalaxyMeta {
  id: ScientificGalaxyId;
  name: string;
  shortName: string;
  catalogId: string;
  hubbleType: string;
  distanceLabel: string;
  diameterKly: number;
  stellarMassLabel: string;
  centralBhLabel: string;
  surveySource: string;
  summary: string;
  deepSkyId: string;
  deepSkyPos: Vector2;
  deepSkyRadius: number;
  deepSkyTilt: number;
  deepSkyInclination: number;
  /** Morphology parameters for procedural offscreen texture */
  morphology: {
    seed: number;
    armCount: number;
    pitch: number;
    barStrength: number;
    barAngleRad: number;
    bulgeScale: number;
    dustRingStrength: number;
    h2Richness: number;
    inclinationY: number; // Visual disk flattening in Observatory view (1 = face-on)
    coreRgb: [number, number, number];
    armRgb: [number, number, number];
    companionPos?: Vector2; // Optional interacting companion (e.g. NGC 5195 in M51)
  };
  /** Maximum scientifically honest zoom ceiling for this galaxy */
  maxObservationalZoom: number;
  resolutionLimitNotice: string;
  landmarks: ExtragalacticLandmark[];
}

export const GALAXY_OBS_RADIUS = 1800;

export const SCIENTIFIC_GALAXIES: Record<ScientificGalaxyId, ScientificGalaxyMeta> = {
  milky_way: {
    id: 'milky_way',
    name: 'Milky Way Galaxy',
    shortName: 'Milky Way',
    catalogId: 'Local Group · SBbc',
    hubbleType: 'SBbc',
    distanceLabel: '0 ly (Home Galaxy)',
    diameterKly: 105.7,
    stellarMassLabel: '~100–400 Billion Stars',
    centralBhLabel: 'Sgr A* (4.3×10⁶ M☉)',
    surveySource: 'Gaia DR3 / NASA Exoplanet Archive / EHT',
    summary:
      'Our barred spiral home galaxy. Supports continuous zoom down to 10 mapped star systems with confirmed orbiting exoplanets.',
    deepSkyId: 'gal-milky-way',
    deepSkyPos: { x: -820, y: 620 },
    deepSkyRadius: 155,
    deepSkyTilt: 0.0,
    deepSkyInclination: 0.96,
    morphology: {
      seed: 1001,
      armCount: 4,
      pitch: 0.215,
      barStrength: 0.95,
      barAngleRad: (27 * Math.PI) / 180,
      bulgeScale: 6.2,
      dustRingStrength: 0.4,
      h2Richness: 1.0,
      inclinationY: 1.0,
      coreRgb: [255, 218, 165],
      armRgb: [155, 198, 255],
    },
    maxObservationalZoom: 1600,
    resolutionLimitNotice:
      'Unmapped Galactic Sector — Planetary zoom is restricted to mapped systems with confirmed survey data.',
    landmarks: [], // Milky Way uses its dedicated MAPPED_MILKY_WAY_SYSTEMS catalog with live exoplanets
  },

  andromeda: {
    id: 'andromeda',
    name: 'Andromeda Galaxy (M31)',
    shortName: 'Andromeda (M31)',
    catalogId: 'M31 / NGC 224 · SA(s)b',
    hubbleType: 'SA(s)b',
    distanceLabel: '2.54 Million ly',
    diameterKly: 152,
    stellarMassLabel: '~1 Trillion Stars',
    centralBhLabel: 'M31* Double Nucleus (1.4×10⁸ M☉)',
    surveySource: 'HST PHAT / JWST / Chandra / Spitzer',
    summary:
      'Largest galaxy of the Local Group, approaching the Milky Way at ~110 km/s. Mapped at star-cluster and supergiant resolution by the Hubble PHAT survey.',
    deepSkyId: 'gal-m31',
    deepSkyPos: { x: 440, y: -290 },
    deepSkyRadius: 162,
    deepSkyTilt: -0.58,
    deepSkyInclination: 0.42,
    morphology: {
      seed: 2031,
      armCount: 2,
      pitch: 0.165,
      barStrength: 0.22,
      barAngleRad: 0.3,
      bulgeScale: 4.5,
      dustRingStrength: 0.85,
      h2Richness: 0.72,
      inclinationY: 0.52,
      coreRgb: [255, 224, 178],
      armRgb: [165, 202, 255],
    },
    maxObservationalZoom: 75,
    resolutionLimitNotice:
      'Andromeda (2.54 Mly) — Individual exoplanets are beyond direct telescope resolution; zoomable to HST-mapped clusters, supergiants & double nucleus.',
    landmarks: [
      {
        id: 'm31-core',
        name: 'M31 Double Nucleus (P1/P2)',
        catalogId: 'M31* · 1.4×10⁸ M☉ SMBH',
        category: 'SMBH_CORE',
        categoryLabel: 'Double Galactic Nucleus',
        pos: { x: 0, y: 0 },
        color: '#fbbf24',
        visualRadius: 14,
        distanceFromCoreKly: 0,
        surveySource: 'HST WFPC2 / STIS',
        keyMetricLabel: 'Central SMBH',
        keyMetricValue: '1.4 × 10⁸ M☉',
        summary:
          'Eccentric nuclear stellar disk creating two apparent brightness peaks (P1 & P2) separated by ~5 ly around a 140-million-solar-mass black hole.',
      },
      {
        id: 'm31-ngc206',
        name: 'NGC 206 Star Cloud',
        catalogId: 'NGC 206 · OB Association',
        category: 'HII_NEBULA',
        categoryLabel: 'Giant OB Star Cloud',
        pos: { x: -640, y: 185 },
        color: '#60a5fa',
        visualRadius: 18,
        distanceFromCoreKly: 28,
        surveySource: 'HST PHAT / GALEX',
        keyMetricLabel: 'Span / Population',
        keyMetricValue: '~4,000 ly · >300 O/B Stars',
        summary:
          'Brightest star cloud in Andromeda, hosting over 300 massive young blue O and B stars embedded in a dark dust-bounded spiral arm.',
      },
      {
        id: 'm31-v1',
        name: 'Hubble Variable V1 (M31-V1)',
        catalogId: 'M31-V1 · Classical Cepheid',
        category: 'SUPERGIANT',
        categoryLabel: 'Historic Cepheid Variable',
        pos: { x: 540, y: -155 },
        color: '#fef08a',
        visualRadius: 10,
        distanceFromCoreKly: 24,
        surveySource: 'Mt. Wilson (1923) / HST WFC3',
        keyMetricLabel: 'Pulsation Period',
        keyMetricValue: '31.4 days',
        summary:
          'The single Cepheid variable star Edwin Hubble discovered in 1923 that proved Andromeda lies far outside the Milky Way.',
      },
      {
        id: 'm31-g1',
        name: 'Mayall II (M31-G1)',
        catalogId: 'G1 · Giant Globular Cluster',
        category: 'GLOBULAR_CLUSTER',
        categoryLabel: 'Massive Globular Cluster',
        pos: { x: -1120, y: -420 },
        color: '#fde68a',
        visualRadius: 14,
        distanceFromCoreKly: 130,
        surveySource: 'HST / Keck / Chandra',
        keyMetricLabel: 'Cluster Mass',
        keyMetricValue: '~1.0 × 10⁷ M☉',
        summary:
          'Most massive globular cluster in the Local Group (~2× Omega Centauri), suspected to be the stripped core of a dwarf galaxy absorbed by M31.',
      },
      {
        id: 'm31-rv',
        name: 'M31-RV (Luminous Red Nova)',
        catalogId: 'M31-RV · Stellar Merger',
        category: 'SUPERNOVA_REMNANT',
        categoryLabel: 'Luminous Red Nova',
        pos: { x: 210, y: 95 },
        color: '#fb7185',
        visualRadius: 11,
        distanceFromCoreKly: 9.5,
        surveySource: 'HST / Spitzer',
        keyMetricLabel: 'Outburst Year',
        keyMetricValue: '1988 (M_V ≈ −9.95)',
        summary:
          'Famous 1988 red transient outburst in Andromeda’s bulge caused by a binary star merger, surrounded by a cool expanding dust shell.',
      },
      {
        id: 'm31-pa99n2',
        name: 'PA-99-N2 Microlensing Event',
        catalogId: 'PA-99-N2 · Pixel Lensing',
        category: 'EXOPLANET_CANDIDATE',
        categoryLabel: 'Microlensing Candidate',
        pos: { x: -310, y: -140 },
        color: '#38bdf8',
        visualRadius: 10,
        distanceFromCoreKly: 14.5,
        surveySource: 'POINT-AGAPE Survey (1999)',
        keyMetricLabel: 'Inferred Companion',
        keyMetricValue: '~6.3 M_Jup (Unconfirmed)',
        summary:
          'Gravitational microlensing anomaly detected in Andromeda in 1999, consistent with a ~6-Jupiter-mass planet orbiting an M31 red giant.',
        isCandidateNote:
          'Unconfirmed extragalactic microlensing candidate — direct planetary orbit imaging is not possible at 2.54 Mly.',
      },
    ],
  },

  lmc: {
    id: 'lmc',
    name: 'Large Magellanic Cloud (LMC)',
    shortName: 'Large Magellanic Cloud',
    catalogId: 'LMC / PGC 17223 · SB(s)m',
    hubbleType: 'SB(s)m',
    distanceLabel: '163,000 ly',
    diameterKly: 32.2,
    stellarMassLabel: '~30 Billion Stars',
    centralBhLabel: 'Off-Center Bar (No Confirmed SMBH)',
    surveySource: 'Gaia DR3 / HST / JWST / VLT',
    summary:
      'Nearest major satellite galaxy to the Milky Way, hosting the Local Group’s most furious starburst complex (Tarantula Nebula) and the famous SN 1987A remnant.',
    deepSkyId: 'gal-lmc',
    deepSkyPos: { x: -1350, y: 120 },
    deepSkyRadius: 118,
    deepSkyTilt: 0.25,
    deepSkyInclination: 0.84,
    morphology: {
      seed: 3087,
      armCount: 1,
      pitch: 0.34,
      barStrength: 1.05,
      barAngleRad: -0.35,
      bulgeScale: 3.4,
      dustRingStrength: 0.35,
      h2Richness: 1.65,
      inclinationY: 0.86,
      coreRgb: [228, 224, 255],
      armRgb: [148, 198, 255],
    },
    maxObservationalZoom: 85,
    resolutionLimitNotice:
      'Large Magellanic Cloud (163 kly) — Individual stars & nebulae are resolved by HST/JWST, but planetary orbits remain below direct imaging resolution.',
    landmarks: [
      {
        id: 'lmc-30dor',
        name: 'Tarantula Nebula (30 Doradus)',
        catalogId: 'NGC 2070 · Giant H II Region',
        category: 'HII_NEBULA',
        categoryLabel: 'Starburst Nebula',
        pos: { x: 460, y: -220 },
        color: '#f472b6',
        visualRadius: 24,
        distanceFromCoreKly: 4.8,
        surveySource: 'JWST NIRCam / HST / VLT',
        keyMetricLabel: 'Nebula Span',
        keyMetricValue: '~1,000 ly across',
        summary:
          'Most active starburst region in the entire Local Group — if placed at Orion’s distance, it would cast shadows on Earth.',
      },
      {
        id: 'lmc-r136a1',
        name: 'R136a1 Hypergiant Cluster',
        catalogId: 'RMC 136a1 · WN5h',
        category: 'SUPERGIANT',
        categoryLabel: 'Most Massive Known Star',
        pos: { x: 495, y: -205 },
        color: '#93c5fd',
        visualRadius: 12,
        distanceFromCoreKly: 5.0,
        surveySource: 'Gemini Zorro / HST / VLT',
        keyMetricLabel: 'Stellar Mass',
        keyMetricValue: '~170–230 M☉ (~4.7M L☉)',
        summary:
          'One of the most massive and luminous stars ever observed, blazing at the heart of the R136 super star cluster inside 30 Doradus.',
      },
      {
        id: 'lmc-sn1987a',
        name: 'SN 1987A Remnant Ring',
        catalogId: 'SN 1987A · Type II-P SNR',
        category: 'SUPERNOVA_REMNANT',
        categoryLabel: 'Supernova Remnant',
        pos: { x: 340, y: -110 },
        color: '#fb923c',
        visualRadius: 14,
        distanceFromCoreKly: 3.4,
        surveySource: 'JWST NIRSpec / HST / ALMA',
        keyMetricLabel: 'Detonation',
        keyMetricValue: 'Feb 23, 1987 (Neutrino Burst)',
        summary:
          'Closest observed supernova since the invention of the telescope; JWST confirmed a nascent neutron star illuminating its pearl-like equatorial ring.',
      },
      {
        id: 'lmc-sdor',
        name: 'S Doradus (LBV Prototype)',
        catalogId: 'HD 35343 · Luminous Blue Variable',
        category: 'SUPERGIANT',
        categoryLabel: 'Hypergiant Variable',
        pos: { x: -240, y: 180 },
        color: '#bae6fd',
        visualRadius: 11,
        distanceFromCoreKly: 2.8,
        surveySource: 'Gaia DR3 / ESO VLT',
        keyMetricLabel: 'Luminosity',
        keyMetricValue: '~910,000 L☉',
        summary:
          'Archetypal Luminous Blue Variable hypergiant undergoing dramatic multi-year mass-loss eruptions near the Eddington limit.',
      },
      {
        id: 'lmc-x1',
        name: 'LMC X-1 Black Hole Binary',
        catalogId: 'LMC X-1 · High-Mass XRB',
        category: 'XRAY_BINARY',
        categoryLabel: 'Stellar-Mass Black Hole',
        pos: { x: 390, y: -275 },
        color: '#a78bfa',
        visualRadius: 12,
        distanceFromCoreKly: 4.5,
        surveySource: 'Chandra / RXTE / NuSTAR',
        keyMetricLabel: 'Black Hole Mass / Spin',
        keyMetricValue: '10.9 M☉ · a* ≈ 0.92',
        summary:
          'Rapidly spinning stellar-mass black hole accreting fierce winds from an O7 III companion star every 3.9 days.',
      },
    ],
  },

  triangulum: {
    id: 'triangulum',
    name: 'Triangulum Galaxy (M33)',
    shortName: 'Triangulum (M33)',
    catalogId: 'M33 / NGC 598 · SA(s)cd',
    hubbleType: 'SA(s)cd',
    distanceLabel: '2.73 Million ly',
    diameterKly: 61.1,
    stellarMassLabel: '~40 Billion Stars',
    centralBhLabel: 'Nuclear Star Cluster (<1,500 M☉ BH)',
    surveySource: 'HST / Chandra / Spitzer / VLBA',
    summary:
      'Third-largest galaxy in the Local Group — a face-on, gas-rich pure disk spiral lacking a central supermassive black hole.',
    deepSkyId: 'gal-m33',
    deepSkyPos: { x: 1180, y: -640 },
    deepSkyRadius: 132,
    deepSkyTilt: 0.42,
    deepSkyInclination: 0.82,
    morphology: {
      seed: 4033,
      armCount: 3,
      pitch: 0.27,
      barStrength: 0.05,
      barAngleRad: 0,
      bulgeScale: 8.5,
      dustRingStrength: 0.32,
      h2Richness: 1.45,
      inclinationY: 0.85,
      coreRgb: [248, 232, 200],
      armRgb: [148, 196, 255],
    },
    maxObservationalZoom: 75,
    resolutionLimitNotice:
      'Triangulum M33 (2.73 Mly) — Zoomable to mapped giant H II nebulae, X-ray binaries & supergiants; individual planets are beyond current telescope resolution.',
    landmarks: [
      {
        id: 'm33-nsc',
        name: 'M33 Nuclear Star Cluster',
        catalogId: 'M33 Core · Pure Disk Nucleus',
        category: 'GLOBULAR_CLUSTER',
        categoryLabel: 'Compact Nuclear Cluster',
        pos: { x: 0, y: 0 },
        color: '#fef08a',
        visualRadius: 13,
        distanceFromCoreKly: 0,
        surveySource: 'HST STIS / Chandra',
        keyMetricLabel: 'SMBH Upper Limit',
        keyMetricValue: '< 1,500 M☉ (None Detected)',
        summary:
          'Dense blue nuclear star cluster remarkable for hosting no detectable supermassive black hole despite M33’s 40 billion stars.',
      },
      {
        id: 'm33-ngc604',
        name: 'NGC 604 Giant H II Region',
        catalogId: 'NGC 604 · Starburst Complex',
        category: 'HII_NEBULA',
        categoryLabel: 'Giant Star-Forming Nebula',
        pos: { x: 520, y: -440 },
        color: '#f472b6',
        visualRadius: 22,
        distanceFromCoreKly: 11.4,
        surveySource: 'JWST NIRCam / MIRI / HST',
        keyMetricLabel: 'Diameter',
        keyMetricValue: '~1,500 ly (~40× Orion Nebula)',
        summary:
          'One of the largest known H II star-forming nebulae in the Local Group, sculpted by winds from >200 hot O-type and Wolf-Rayet stars.',
      },
      {
        id: 'm33-x7',
        name: 'M33 X-7 Eclipsing Black Hole',
        catalogId: 'M33 X-7 · Eclipsing XRB',
        category: 'XRAY_BINARY',
        categoryLabel: 'Eclipsing Black Hole Binary',
        pos: { x: -340, y: 290 },
        color: '#a78bfa',
        visualRadius: 12,
        distanceFromCoreKly: 7.5,
        surveySource: 'Chandra / Gemini North',
        keyMetricLabel: 'BH + Companion',
        keyMetricValue: '15.65 M☉ BH + 70 M☉ Star',
        summary:
          'First eclipsing stellar-mass black hole ever discovered, orbiting a colossal 70-solar-mass companion every 3.45 days.',
      },
      {
        id: 'm33-v1',
        name: 'M33-V1 Cepheid Benchmark',
        catalogId: 'M33-V1 · Distance Anchor',
        category: 'SUPERGIANT',
        categoryLabel: 'Classical Cepheid',
        pos: { x: -580, y: -210 },
        color: '#fde68a',
        visualRadius: 10,
        distanceFromCoreKly: 10.5,
        surveySource: 'HST / VLBA Water Masers',
        keyMetricLabel: 'Distance Calibration',
        keyMetricValue: '2.73 ± 0.08 Mly',
        summary:
          'Key extragalactic distance-ladder variable star cross-calibrated with VLBA water-maser geometric parallaxes in M33.',
      },
    ],
  },

  whirlpool: {
    id: 'whirlpool',
    name: 'Whirlpool Galaxy (M51)',
    shortName: 'Whirlpool (M51)',
    catalogId: 'M51 / NGC 5194 · SA(s)bc pec',
    hubbleType: 'SA(s)bc pec',
    distanceLabel: '23.5 Million ly',
    diameterKly: 76.9,
    stellarMassLabel: '~160 Billion Stars',
    centralBhLabel: 'Seyfert 2 Core (~10⁶ M☉ SMBH)',
    surveySource: 'JWST / HST / Chandra / ALMA',
    summary:
      'Archetypal grand-design spiral galaxy whose dramatic two-arm structure is tidally sculpted by its ongoing encounter with companion NGC 5195.',
    deepSkyId: 'gal-m51',
    deepSkyPos: { x: -460, y: -245 },
    deepSkyRadius: 124,
    deepSkyTilt: -0.42,
    deepSkyInclination: 0.82,
    morphology: {
      seed: 5194,
      armCount: 2,
      pitch: 0.22,
      barStrength: 0.12,
      barAngleRad: 0.2,
      bulgeScale: 6.4,
      dustRingStrength: 0.65,
      h2Richness: 1.5,
      inclinationY: 0.94,
      coreRgb: [255, 224, 184],
      armRgb: [152, 198, 255],
      companionPos: { x: 1050, y: -620 },
    },
    maxObservationalZoom: 65,
    resolutionLimitNotice:
      'Whirlpool M51 (23.5 Mly) — Zoomable to grand-design spiral starbursts, tidal bridge & Chandra X-ray sources; direct planetary imaging is far beyond telescope limits.',
    landmarks: [
      {
        id: 'm51-core',
        name: 'M51 Seyfert 2 Active Core',
        catalogId: 'NGC 5194 Core · AGN',
        category: 'SMBH_CORE',
        categoryLabel: 'Active Galactic Nucleus',
        pos: { x: 0, y: 0 },
        color: '#fbbf24',
        visualRadius: 14,
        distanceFromCoreKly: 0,
        surveySource: 'HST / Chandra / ALMA',
        keyMetricLabel: 'Nuclear Ring',
        keyMetricValue: '~10⁶ M☉ SMBH + Dust Torus',
        summary:
          'Active Seyfert 2 nucleus veiled by a dense edge-on molecular dust torus, driving ionized bipolar gas cones.',
      },
      {
        id: 'm51-ngc5195',
        name: 'NGC 5195 Companion Galaxy',
        catalogId: 'NGC 5195 (M51b) · SB0 pec',
        category: 'COMPANION_CORE',
        categoryLabel: 'Interacting Companion',
        pos: { x: 1050, y: -620 },
        color: '#fde68a',
        visualRadius: 20,
        distanceFromCoreKly: 26,
        surveySource: 'Chandra / HST / JWST',
        keyMetricLabel: 'Interaction',
        keyMetricValue: 'Tidal Flyby (~100 Myr ago)',
        summary:
          'Dwarf lenticular companion linked by a luminous tidal bridge; Chandra detected giant X-ray shock arcs burped from its core.',
      },
      {
        id: 'm51-uls1',
        name: 'M51-ULS-1b X-Ray Transit Candidate',
        catalogId: 'M51-ULS-1 · Chandra XRB',
        category: 'EXOPLANET_CANDIDATE',
        categoryLabel: 'Extragalactic Transit Candidate',
        pos: { x: -420, y: 310 },
        color: '#38bdf8',
        visualRadius: 11,
        distanceFromCoreKly: 11.2,
        surveySource: 'Chandra X-ray Observatory (2021)',
        keyMetricLabel: 'Transit Dip',
        keyMetricValue: '~3 hr Eclipse (~Saturn-sized)',
        summary:
          'First extragalactic planet candidate ever identified via an X-ray eclipse of an ultraluminous X-ray binary in M51.',
        isCandidateNote:
          'Unconfirmed X-ray transit candidate — next predicted transit occurs in ~70 years.',
      },
      {
        id: 'm51-bridge',
        name: 'Tidal Arm Starburst Knots',
        catalogId: 'M51 NE Arm · H II Chain',
        category: 'HII_NEBULA',
        categoryLabel: 'Tidal Starburst Ridge',
        pos: { x: 580, y: -390 },
        color: '#f472b6',
        visualRadius: 18,
        distanceFromCoreKly: 15,
        surveySource: 'JWST MIRI / HST',
        keyMetricLabel: 'Star Formation',
        keyMetricValue: 'Beads-on-a-String H II Complexes',
        summary:
          'Shock-compressed molecular gas along the tidal bridge igniting chains of massive star-forming nebulae imaged by JWST.',
      },
    ],
  },

  sombrero: {
    id: 'sombrero',
    name: 'Sombrero Galaxy (M104)',
    shortName: 'Sombrero (M104)',
    catalogId: 'M104 / NGC 4594 · SA(s)a',
    hubbleType: 'SA(s)a',
    distanceLabel: '31.1 Million ly',
    diameterKly: 49,
    stellarMassLabel: '~100 Billion Stars',
    centralBhLabel: 'M104* Ultramassive Core (1.0×10⁹ M☉)',
    surveySource: 'JWST MIRI / HST / Spitzer',
    summary:
      'Nearly edge-on unbarred spiral renowned for its blazing luminous bulge, symmetric dark molecular dust ring, and rich swarm of ~2,000 globular clusters.',
    deepSkyId: 'gal-m104',
    deepSkyPos: { x: 150, y: -2250 },
    deepSkyRadius: 205,
    deepSkyTilt: 0.14,
    deepSkyInclination: 0.28,
    morphology: {
      seed: 1040,
      armCount: 2,
      pitch: 0.12,
      barStrength: 0.0,
      barAngleRad: 0,
      bulgeScale: 3.1,
      dustRingStrength: 1.35,
      h2Richness: 0.45,
      inclinationY: 0.34,
      coreRgb: [255, 232, 190],
      armRgb: [208, 218, 240],
    },
    maxObservationalZoom: 60,
    resolutionLimitNotice:
      'Sombrero M104 (31.1 Mly) — Zoomable to its 1-billion-M☉ core, JWST dust ring & globular cluster halo; individual stars/planets are unresolved at 31 Mly.',
    landmarks: [
      {
        id: 'm104-core',
        name: 'M104* Billion-Solar-Mass Core',
        catalogId: 'M104 LINER · 1.0×10⁹ M☉ SMBH',
        category: 'SMBH_CORE',
        categoryLabel: 'Ultramassive Black Hole',
        pos: { x: 0, y: 0 },
        color: '#fbbf24',
        visualRadius: 16,
        distanceFromCoreKly: 0,
        surveySource: 'HST / Chandra / VLA',
        keyMetricLabel: 'SMBH Mass',
        keyMetricValue: '~1.0 × 10⁹ M☉',
        summary:
          'One of the most massive black holes in the nearby universe, powering a low-luminosity LINER active nucleus.',
      },
      {
        id: 'm104-dustring',
        name: 'Equatorial Molecular Dust Ring',
        catalogId: 'M104 Outer Ring · PAH/CO',
        category: 'HII_NEBULA',
        categoryLabel: 'Symmetric Dust Ring',
        pos: { x: -820, y: 85 },
        color: '#fb923c',
        visualRadius: 20,
        distanceFromCoreKly: 18,
        surveySource: 'JWST MIRI / Spitzer',
        keyMetricLabel: 'Composition',
        keyMetricValue: 'Cold PAH Dust + Molecular Gas',
        summary:
          'Clumpy outer ring of cold molecular gas and polycyclic aromatic hydrocarbons (PAHs) resolved in crisp infrared detail by JWST MIRI.',
      },
      {
        id: 'm104-halo',
        name: 'Globular Cluster Halo (~2,000 GCs)',
        catalogId: 'M104 GC System · Halo',
        category: 'GLOBULAR_CLUSTER',
        categoryLabel: 'Rich Globular Cluster Swarm',
        pos: { x: 420, y: -380 },
        color: '#fde68a',
        visualRadius: 15,
        distanceFromCoreKly: 22,
        surveySource: 'HST ACS Heritage Survey',
        keyMetricLabel: 'Population',
        keyMetricValue: '~2,000 Clusters (~10× Milky Way)',
        summary:
          'Remarkably rich halo of ancient globular clusters orbiting the luminous elliptical bulge — ten times as many as the Milky Way.',
      },
    ],
  },
};

export const SCIENTIFIC_GALAXY_LIST: ScientificGalaxyMeta[] = [
  SCIENTIFIC_GALAXIES.milky_way,
  SCIENTIFIC_GALAXIES.andromeda,
  SCIENTIFIC_GALAXIES.lmc,
  SCIENTIFIC_GALAXIES.triangulum,
  SCIENTIFIC_GALAXIES.whirlpool,
  SCIENTIFIC_GALAXIES.sombrero,
];

export const getScientificGalaxyByDeepSkyId = (
  deepSkyId: string
): ScientificGalaxyMeta | null => {
  return SCIENTIFIC_GALAXY_LIST.find(g => g.deepSkyId === deepSkyId) ?? null;
};
