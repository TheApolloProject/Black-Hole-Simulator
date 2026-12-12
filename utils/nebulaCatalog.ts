import { MILKY_WAY_LY_PER_UNIT, SOL_WORLD_POS } from './milkyWayCatalog';
import { Vector2 } from '../types';

export type NebulaArchetype =
  | 'pillars'
  | 'cliffs'
  | 'emission'
  | 'dark'
  | 'snr'
  | 'planetary';

export type NebulaSpectralMode = 'optical' | 'jwst_ir';

export interface MappedNebula {
  id: string;
  name: string;
  catalogId: string;
  archetype: NebulaArchetype;
  nebulaClass: string;
  arm: string;
  distanceEarthLy: number;
  galacticLongitudeDeg: number;
  spanLy: number;
  /** World coordinates inside the Milky Way Observatory */
  pos: Vector2;
  /** Local visual radius in Milky Way world units when zoomed into the nebula */
  visualRadius: number;
  color: string;
  dominantEmissions: string;
  surveySource: string;
  summary: string;
  protostarNote: string;
  seed: number;
}

const nebulaFromSol = (distanceLy: number, longitudeDeg: number): Vector2 => {
  // True galactic longitude l (0° = toward Sgr A*, 90° = direction of rotation)
  const visualDist = Math.min(820, Math.max(48, distanceLy / MILKY_WAY_LY_PER_UNIT));
  const rad = (longitudeDeg * Math.PI) / 180;
  return {
    x: SOL_WORLD_POS.x + Math.sin(rad) * visualDist,
    y: SOL_WORLD_POS.y - Math.cos(rad) * visualDist,
  };
};

export const MAPPED_MILKY_WAY_NEBULAE: MappedNebula[] = [
  {
    id: 'neb-pillars',
    name: 'Pillars of Creation (Eagle Nebula)',
    catalogId: 'M16 / NGC 6611 · Molecular Pillars',
    archetype: 'pillars',
    nebulaClass: 'Photoevaporating Molecular Pillars',
    arm: 'Sagittarius–Carina Arm',
    distanceEarthLy: 6500,
    galacticLongitudeDeg: 16.95,
    spanLy: 5.0,
    pos: nebulaFromSol(6500, 16.95),
    visualRadius: 1.55,
    color: '#2dd4bf',
    dominantEmissions: 'Hα (656 nm) · [O III] (501 nm) · [S II] (672 nm) · PAH/CO',
    surveySource: 'JWST NIRCam & MIRI / HST WFC3',
    summary:
      'Three towering columns of cool molecular hydrogen and interstellar dust sculpted by fierce UV radiation from newborn O-type stars in NGC 6611.',
    protostarNote:
      'Switch to JWST Infrared (NIRCam) to pierce the opaque dust trunks and reveal ruby-red newborn protostars erupting at the pillar tips.',
    seed: 1601,
  },
  {
    id: 'neb-orion',
    name: 'Orion Nebula (M42)',
    catalogId: 'M42 / NGC 1976 · Diffuse H II',
    archetype: 'emission',
    nebulaClass: 'Nearest Massive Star-Forming Region',
    arm: 'Orion–Cygnus Spur',
    distanceEarthLy: 1344,
    galacticLongitudeDeg: 209.0,
    spanLy: 24.0,
    pos: nebulaFromSol(1344, 209.0),
    visualRadius: 1.45,
    color: '#f472b6',
    dominantEmissions: 'Hα · [O III] · [N II] · Protoplanetary Disks (Proplyds)',
    surveySource: 'JWST NIRCam / HST ACS / ALMA',
    summary:
      'Closest region of massive star formation to Earth, illuminated from within by the four blazing OB stars of the Trapezium Cluster.',
    protostarNote:
      'JWST NIRCam revealed hundreds of protoplanetary disks ("proplyds") and free-floating Jupiter-mass binary objects (JuMBOs) inside M42.',
    seed: 4202,
  },
  {
    id: 'neb-carina',
    name: 'Carina Nebula (Cosmic Cliffs)',
    catalogId: 'NGC 3372 / NGC 3324 · Dust Wall',
    archetype: 'cliffs',
    nebulaClass: 'Sculpted Molecular Cavity Wall',
    arm: 'Sagittarius–Carina Arm',
    distanceEarthLy: 7600,
    galacticLongitudeDeg: 287.6,
    spanLy: 16.0,
    pos: nebulaFromSol(7600, 287.6),
    visualRadius: 1.65,
    color: '#fb923c',
    dominantEmissions: 'Hα · [O III] · Molecular H₂ · Warm PAH Dust',
    surveySource: 'JWST NIRCam & MIRI / HST / Chandra',
    summary:
      'Iconic "Cosmic Cliffs" edge of a giant gaseous cavity in NGC 3324 carved by blistering stellar winds from luminous young stars near Eta Carinae.',
    protostarNote:
      'JWST Infrared uncovers previously invisible protostellar jets and outflows bursting from the jagged 7-light-year-tall dust peaks.',
    seed: 3324,
  },
  {
    id: 'neb-crab',
    name: 'Crab Nebula (M1)',
    catalogId: 'M1 / NGC 1952 · Pulsar Wind SNR',
    archetype: 'snr',
    nebulaClass: 'Supernova Remnant & Pulsar Wind Nebula',
    arm: 'Perseus Arm',
    distanceEarthLy: 6500,
    galacticLongitudeDeg: 184.6,
    spanLy: 11.0,
    pos: nebulaFromSol(6500, 184.6),
    visualRadius: 1.35,
    color: '#38bdf8',
    dominantEmissions: 'Synchrotron Continuum · [O III] · [S II] · Fe II',
    surveySource: 'JWST NIRCam/MIRI / HST / Chandra',
    summary:
      'Expanding debris of the 1054 AD historical supernova, powered by a central neutron star spinning 30 times per second.',
    protostarNote:
      'In JWST Infrared, wispy white-blue synchrotron ribbons trace relativistic electrons whipped around the central Crab Pulsar magnetic field.',
    seed: 1054,
  },
  {
    id: 'neb-helix',
    name: 'Helix Nebula (Eye of God)',
    catalogId: 'NGC 7293 · Planetary Nebula',
    archetype: 'planetary',
    nebulaClass: 'Evolved Planetary Nebula',
    arm: 'Orion–Cygnus Spur',
    distanceEarthLy: 655,
    galacticLongitudeDeg: 36.16,
    spanLy: 5.7,
    pos: nebulaFromSol(655, 36.16),
    visualRadius: 1.25,
    color: '#22d3ee',
    dominantEmissions: '[O III] (Teal Core) · Hα / [N II] (Crimson Rim) · Cometary Knots',
    surveySource: 'HST / Spitzer / VISTA',
    summary:
      'One of the closest bright planetary nebulae to Earth — glowing shells shed by a dying Sun-like star now collapsed into a 120,000 K white dwarf.',
    protostarNote:
      'Infrared imaging highlights ~40,000 dense molecular "cometary knots" pointing radially away from the central white dwarf.',
    seed: 7293,
  },
  {
    id: 'neb-ring',
    name: 'Ring Nebula (M57)',
    catalogId: 'M57 / NGC 6720 · Planetary Nebula',
    archetype: 'planetary',
    nebulaClass: 'Ionized Planetary Shell',
    arm: 'Orion–Cygnus Spur',
    distanceEarthLy: 2567,
    galacticLongitudeDeg: 63.17,
    spanLy: 2.6,
    pos: nebulaFromSol(2567, 63.17),
    visualRadius: 1.2,
    color: '#34d399',
    dominantEmissions: 'He II · [O III] · Hα · PAH Molecular Concentric Arcs',
    surveySource: 'JWST NIRCam & MIRI / HST',
    summary:
      'Classic barrel-shaped planetary nebula viewed nearly pole-on; JWST revealed ~20,000 dense hydrogen globules and concentric outer dust arcs.',
    protostarNote:
      'JWST MIRI detects concentric halo ripples sculpted every ~280 years by a low-mass companion orbiting the central white dwarf.',
    seed: 6720,
  },
  {
    id: 'neb-horsehead',
    name: 'Horsehead Nebula (Barnard 33)',
    catalogId: 'B33 / IC 434 · Dark Absorption Pillar',
    archetype: 'dark',
    nebulaClass: 'Opaque Molecular Dark Nebula',
    arm: 'Orion–Cygnus Spur',
    distanceEarthLy: 1375,
    galacticLongitudeDeg: 206.9,
    spanLy: 3.5,
    pos: nebulaFromSol(1375, 206.9),
    visualRadius: 1.3,
    color: '#fb7185',
    dominantEmissions: 'Silhouetted Cold CO/Dust against IC 434 Hα Curtain',
    surveySource: 'JWST NIRCam / Euclid / HST',
    summary:
      'Dense, cold pillar of gas and dust silhouetted against the glowing crimson Hα curtain of IC 434, gradually eroding under UV light from Sigma Orionis.',
    protostarNote:
      'JWST’s 2024 NIRCam close-up revealed ethereal illuminated wisps streaming off the top of the Horsehead’s mane as UV photons evaporate its surface.',
    seed: 3307,
  },
  {
    id: 'neb-lagoon',
    name: 'Lagoon Nebula (M8)',
    catalogId: 'M8 / NGC 6523 · Giant H II Cloud',
    archetype: 'emission',
    nebulaClass: 'Giant Interstellar Emission Cloud',
    arm: 'Sagittarius–Carina Arm',
    distanceEarthLy: 4100,
    galacticLongitudeDeg: 6.0,
    spanLy: 110.0,
    pos: nebulaFromSol(4100, 6.0),
    visualRadius: 1.5,
    color: '#f97316',
    dominantEmissions: 'Hα · [O III] · [S II] · Hourglass Core',
    surveySource: 'HST / VLT / Spitzer',
    summary:
      'Immense glowing molecular cloud bisected by a dark dust lane and powered at its heart by the turbulent "Hourglass" star-forming region and star Herschel 36.',
    protostarNote:
      'Infrared imaging penetrates the central dust lane to reveal hundreds of embedded young stellar objects in open cluster NGC 6530.',
    seed: 6523,
  },
];
