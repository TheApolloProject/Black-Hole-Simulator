import { ScientificGalaxyId } from './scientificGalaxiesCatalog';
import {
  DEFAULT_EPOCH_YEAR,
  precessEquatorialToEpoch,
  yearsFromJ2000,
} from './historicalSkyEpoch';

export type DeepSkyObjectKind =
  | 'galaxy'
  | 'emission_nebula'
  | 'planetary_nebula'
  | 'snr'
  | 'globular_cluster'
  | 'open_cluster'
  | 'double_star';

export interface DeepSkyCatalogObject {
  id: string;
  catalogId: string;
  name: string;
  kind: DeepSkyObjectKind;
  kindLabel: string;
  constellation: string;
  /** J2000 Right Ascension (hours, 0..24) */
  raHours: number;
  /** J2000 Declination (degrees, -90..+90) */
  decDeg: number;
  /** Integrated visual magnitude */
  mag: number;
  /** Real apparent angular major axis in arcminutes */
  majorArcmin: number;
  /** Real apparent angular minor axis in arcminutes */
  minorArcmin: number;
  /** Position angle on the sky in degrees */
  paDeg: number;
  distanceLabel: string;
  summary: string;
  visualNote: string;
  /** Link to procedural galaxy asset in scientificGalaxyRenderer */
  galaxyAssetId?: ScientificGalaxyId;
  /** Link to procedural nebula asset in nebulaCatalog / nebulaRenderer */
  nebulaAssetId?: string;
  /** Optional historical birth year (e.g. 1054 AD for Crab Nebula M1 supernova!) */
  historicalStartYear?: number;
  preBirthNote?: string;
  /** Primary tint for color-sensor / subtle scotopic emission */
  colorRgb: [number, number, number];
  /** Secondary tint for double stars / planetary nebula core */
  secondaryRgb?: [number, number, number];
  /** Double-star angular separation in arcseconds (e.g. Albireo = 34.3") */
  binarySepArcsec?: number;
}

export interface ProjectedDeepSkyObject extends DeepSkyCatalogObject {
  raRad: number;
  decRad: number;
  /** True if the active epoch predates a historical supernova remnant (e.g., M1 before 1054 AD) */
  isPreEventProgenitor: boolean;
}

/**
 * Curated scientifically grounded Deep-Sky Catalog (Messier / NGC) at real J2000
 * coordinates and real angular sizes for ground-based visual telescope observation.
 */
export const DEEP_SKY_TELESCOPE_CATALOG: DeepSkyCatalogObject[] = [
  {
    id: 'dso-m31',
    catalogId: 'M31 · NGC 224',
    name: 'Andromeda Galaxy',
    kind: 'galaxy',
    kindLabel: 'Spiral Galaxy (SA(s)b)',
    constellation: 'Andromeda',
    raHours: 0.712,
    decDeg: 41.269,
    mag: 3.44,
    majorArcmin: 178,
    minorArcmin: 63,
    paDeg: 35,
    distanceLabel: '2.54 Mly',
    summary:
      'Nearest major spiral galaxy to the Milky Way (~1 trillion stars), accompanied by satellite ellipticals M32 and M110.',
    visualNote:
      'In small scopes appears as a bright misty oval core; 8"–14" apertures reveal dark dust lanes and M32/M110.',
    galaxyAssetId: 'andromeda',
    colorRgb: [226, 234, 250],
  },
  {
    id: 'dso-m42',
    catalogId: 'M42 · NGC 1976',
    name: 'Orion Nebula',
    kind: 'emission_nebula',
    kindLabel: 'Diffuse H II Nebula',
    constellation: 'Orion',
    raHours: 5.588,
    decDeg: -5.391,
    mag: 4.0,
    majorArcmin: 85,
    minorArcmin: 60,
    paDeg: 15,
    distanceLabel: '1,344 ly',
    summary:
      'Nearest massive stellar nursery to Earth, sculpted by UV winds from the four hot O/B stars of the Trapezium Cluster.',
    visualNote:
      'Visually shows delicate green-gray [O III] wings and the crisp 4-star Trapezium core; color sensor unlocks crimson Hα filaments.',
    nebulaAssetId: 'neb-orion',
    colorRgb: [152, 235, 218],
    secondaryRgb: [244, 114, 182],
  },
  {
    id: 'dso-m45',
    catalogId: 'M45',
    name: 'Pleiades (Seven Sisters)',
    kind: 'open_cluster',
    kindLabel: 'Open Star Cluster + Reflection Nebula',
    constellation: 'Taurus',
    raHours: 3.791,
    decDeg: 24.105,
    mag: 1.6,
    majorArcmin: 110,
    minorArcmin: 95,
    paDeg: 0,
    distanceLabel: '444 ly',
    summary:
      'Brilliant young cluster of hot blue-white B-type stars passing through a dusty interstellar reflection cloud.',
    visualNote:
      'Spectacular in wide-field eyepieces (40mm–25mm); large apertures reveal faint sapphire Merope nebulosity.',
    colorRgb: [168, 212, 255],
  },
  {
    id: 'dso-m51',
    catalogId: 'M51 · NGC 5194',
    name: 'Whirlpool Galaxy',
    kind: 'galaxy',
    kindLabel: 'Grand-Design Spiral (Sc)',
    constellation: 'Canes Venatici',
    raHours: 13.498,
    decDeg: 47.195,
    mag: 8.4,
    majorArcmin: 11.2,
    minorArcmin: 6.9,
    paDeg: 17,
    distanceLabel: '31 Mly',
    summary:
      'Face-on grand-design spiral interacting gravitationally with dwarf companion NGC 5195 at the tip of one spiral arm.',
    visualNote:
      'Requires 8"+ aperture under dark skies to trace the spiral arms and tidal bridge to NGC 5195.',
    galaxyAssetId: 'whirlpool',
    colorRgb: [204, 222, 252],
  },
  {
    id: 'dso-m104',
    catalogId: 'M104 · NGC 4594',
    name: 'Sombrero Galaxy',
    kind: 'galaxy',
    kindLabel: 'Edge-On Spiral (SA(s)a)',
    constellation: 'Virgo',
    raHours: 12.667,
    decDeg: -11.623,
    mag: 8.0,
    majorArcmin: 8.7,
    minorArcmin: 3.5,
    paDeg: 89,
    distanceLabel: '31.1 Mly',
    summary:
      'Luminous edge-on spiral bisected by a razor-sharp equatorial dust lane and surrounded by ~2,000 globular clusters.',
    visualNote:
      'The dark equatorial dust lane slices cleanly across the glowing central bulge at medium-to-high power.',
    galaxyAssetId: 'sombrero',
    colorRgb: [248, 232, 198],
  },
  {
    id: 'dso-m33',
    catalogId: 'M33 · NGC 598',
    name: 'Triangulum Galaxy',
    kind: 'galaxy',
    kindLabel: 'Spiral Galaxy (SA(s)cd)',
    constellation: 'Triangulum',
    raHours: 1.564,
    decDeg: 30.660,
    mag: 5.72,
    majorArcmin: 70.8,
    minorArcmin: 41.7,
    paDeg: 23,
    distanceLabel: '2.73 Mly',
    summary:
      'Third-largest member of the Local Group, packed with giant H II star-forming knots including NGC 604.',
    visualNote:
      'Low surface brightness — best viewed at wide field (40mm/25mm) under dark skies or from airless moons.',
    galaxyAssetId: 'triangulum',
    colorRgb: [192, 214, 248],
  },
  {
    id: 'dso-lmc',
    catalogId: 'ESO 56-115 · LMC',
    name: 'Large Magellanic Cloud',
    kind: 'galaxy',
    kindLabel: 'Dwarf Barred Spiral (SB(s)m)',
    constellation: 'Dorado',
    raHours: 5.393,
    decDeg: -69.756,
    mag: 0.9,
    majorArcmin: 320,
    minorArcmin: 260,
    paDeg: 10,
    distanceLabel: '163,000 ly',
    summary:
      'Largest satellite galaxy of the Milky Way, home to the colossal Tarantula Nebula starburst region.',
    visualNote:
      'Dominating the southern sky — wide eyepieces sweep across its central stellar bar and Tarantula Nebula knot.',
    galaxyAssetId: 'lmc',
    colorRgb: [204, 224, 255],
  },
  {
    id: 'dso-m13',
    catalogId: 'M13 · NGC 6205',
    name: 'Hercules Globular Cluster',
    kind: 'globular_cluster',
    kindLabel: 'Globular Star Cluster',
    constellation: 'Hercules',
    raHours: 16.695,
    decDeg: 36.461,
    mag: 5.8,
    majorArcmin: 20,
    minorArcmin: 20,
    paDeg: 0,
    distanceLabel: '22,200 ly',
    summary:
      'Ancient sphere of ~300,000 densely packed Population II stars orbiting the Milky Way halo.',
    visualNote:
      'Small apertures show a glowing fuzzy ball; 8"+ scopes shatter the core into hundreds of sparkling pinpoint stars.',
    colorRgb: [255, 242, 214],
  },
  {
    id: 'dso-omega-cen',
    catalogId: 'NGC 5139',
    name: 'Omega Centauri',
    kind: 'globular_cluster',
    kindLabel: 'Massive Globular Cluster',
    constellation: 'Centaurus',
    raHours: 13.447,
    decDeg: -47.479,
    mag: 3.7,
    majorArcmin: 36,
    minorArcmin: 36,
    paDeg: 0,
    distanceLabel: '17,090 ly',
    summary:
      'Largest globular cluster in the Milky Way (~10 million stars), suspected stripped core of an absorbed dwarf galaxy.',
    visualNote:
      'Spanning wider than the Full Moon — fills the eyepiece with a breathtaking blizzard of resolved stars.',
    colorRgb: [255, 244, 218],
  },
  {
    id: 'dso-m57',
    catalogId: 'M57 · NGC 6720',
    name: 'Ring Nebula',
    kind: 'planetary_nebula',
    kindLabel: 'Planetary Nebula',
    constellation: 'Lyra',
    raHours: 18.893,
    decDeg: 33.029,
    mag: 8.8,
    majorArcmin: 1.5,
    minorArcmin: 1.1,
    paDeg: 60,
    distanceLabel: '2,567 ly',
    summary:
      'Glowing ionized barrel of gas expelled by an aging Sun-like star now collapsed into a 125,000 K central white dwarf.',
    visualNote:
      'A crisp miniature smoke ring at 12mm–6mm eyepieces; the 2.5m observatory reveals its faint central white dwarf.',
    nebulaAssetId: 'neb-ring',
    colorRgb: [103, 232, 249],
    secondaryRgb: [248, 113, 113],
  },
  {
    id: 'dso-helix',
    catalogId: 'NGC 7293',
    name: 'Helix Nebula',
    kind: 'planetary_nebula',
    kindLabel: 'Planetary Nebula',
    constellation: 'Aquarius',
    raHours: 22.494,
    decDeg: -20.837,
    mag: 7.6,
    majorArcmin: 16,
    minorArcmin: 12,
    paDeg: 30,
    distanceLabel: '655 ly',
    summary:
      'One of the closest planetary nebulae to Earth, featuring an iconic double-ring eye and thousands of molecular cometary knots.',
    visualNote:
      'Wide and ghostly — best observed with 40mm–25mm wide-field eyepieces under dark skies.',
    nebulaAssetId: 'neb-helix',
    colorRgb: [56, 218, 224],
    secondaryRgb: [249, 115, 22],
  },
  {
    id: 'dso-m16',
    catalogId: 'M16 · NGC 6611',
    name: 'Eagle Nebula (Pillars)',
    kind: 'emission_nebula',
    kindLabel: 'Star-Forming Molecular Pillars',
    constellation: 'Serpens',
    raHours: 18.313,
    decDeg: -13.817,
    mag: 6.0,
    majorArcmin: 35,
    minorArcmin: 28,
    paDeg: 0,
    distanceLabel: '6,500 ly',
    summary:
      'Young open cluster embedded in an ionized H II cloud containing the famous 5-light-year Pillars of Creation.',
    visualNote:
      'Visually reveals the embedded star cluster and misty silhouette; large aperture or color sensor brings out the iconic dust pillars.',
    nebulaAssetId: 'neb-pillars',
    colorRgb: [94, 234, 212],
    secondaryRgb: [251, 146, 60],
  },
  {
    id: 'dso-carina',
    catalogId: 'NGC 3372',
    name: 'Carina Nebula',
    kind: 'emission_nebula',
    kindLabel: 'Giant H II Region',
    constellation: 'Carina',
    raHours: 10.751,
    decDeg: -59.868,
    mag: 1.0,
    majorArcmin: 120,
    minorArcmin: 120,
    paDeg: 0,
    distanceLabel: '7,600 ly',
    summary:
      'Enormous southern star-forming nebula housing the luminous hypergiant Eta Carinae and the sculpted Cosmic Cliffs.',
    visualNote:
      'Four times larger than the Orion Nebula — rich dark dust rifts visible even in an 80mm refractor.',
    nebulaAssetId: 'neb-carina',
    colorRgb: [251, 146, 60],
    secondaryRgb: [56, 189, 248],
  },
  {
    id: 'dso-m1',
    catalogId: 'M1 · NGC 1952',
    name: 'Crab Nebula',
    kind: 'snr',
    kindLabel: 'Supernova Remnant (SN 1054)',
    constellation: 'Taurus',
    raHours: 5.575,
    decDeg: 22.015,
    mag: 8.4,
    majorArcmin: 6.0,
    minorArcmin: 4.0,
    paDeg: 130,
    distanceLabel: '6,500 ly',
    summary:
      'Expanding filamentary remnant of the 1054 AD "guest star" supernova recorded by Chinese astronomers, powered by a 30 Hz pulsar.',
    visualNote:
      'Appears as a pale oval synchrotron mist in 8"+ apertures; before 1054 AD (e.g. 10,000 BC), only its progenitor star existed!',
    nebulaAssetId: 'neb-crab',
    historicalStartYear: 1054,
    preBirthNote:
      'Pre-1054 AD Epoch: The Crab Supernova has not yet exploded! You are viewing the faint massive progenitor star before SN 1054.',
    colorRgb: [147, 197, 253],
    secondaryRgb: [248, 113, 113],
  },
  {
    id: 'dso-albireo',
    catalogId: 'β Cygni',
    name: 'Albireo Double Star',
    kind: 'double_star',
    kindLabel: 'Contrasting Visual Binary (34.3″)',
    constellation: 'Cygnus',
    raHours: 19.512,
    decDeg: 27.960,
    mag: 3.08,
    majorArcmin: 1.0,
    minorArcmin: 1.0,
    paDeg: 54,
    distanceLabel: '430 ly',
    summary:
      'One of the finest color-contrast double stars in the sky: a golden K3 giant (mag 3.1) paired with a sapphire B8 star (mag 5.1) separated by 34.3″.',
    visualNote:
      'Splits effortlessly even in an 80mm refractor at 40×, showcasing dazzling amber-gold and electric-blue starlight.',
    colorRgb: [255, 206, 128],
    secondaryRgb: [118, 192, 255],
    binarySepArcsec: 34.3,
  },
];

/**
 * Returns all deep-sky catalog objects precessed to the active historical epoch,
 * flagging historical events (such as Crab Nebula M1 prior to its 1054 AD supernova!).
 */
export const getEpochDeepSkyObjects = (
  epochYear = DEFAULT_EPOCH_YEAR,
  precessionPeriodYears = 25772,
  epochObliquityDeg = 23.439
): ProjectedDeepSkyObject[] => {
  const dt = yearsFromJ2000(epochYear);
  const needsPrecess = Math.abs(dt) >= 1;

  return DEEP_SKY_TELESCOPE_CATALOG.map(dso => {
    const ra0 = (dso.raHours / 24) * Math.PI * 2;
    const dec0 = (dso.decDeg * Math.PI) / 180;
    const pos = needsPrecess
      ? precessEquatorialToEpoch(ra0, dec0, epochYear, precessionPeriodYears, epochObliquityDeg)
      : { raRad: ra0, decRad: dec0 };
    const isPreEventProgenitor =
      dso.historicalStartYear !== undefined && epochYear < dso.historicalStartYear;

    return {
      ...dso,
      raRad: pos.raRad,
      decRad: pos.decRad,
      isPreEventProgenitor,
    };
  });
};
