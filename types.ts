export interface Vector2 {
  x: number;
  y: number;
  z?: number;
}

export type ViewDimension = '2d' | '3d';
export type Camera3DPreset = 'equatorial' | 'inclined' | 'polar' | 'grazing';

export enum CelestialType {
  STAR = 'STAR',
  PLANET = 'PLANET',
  COMET = 'COMET',
  GAS_CLOUD = 'GAS_CLOUD',
  BLACK_HOLE = 'BLACK_HOLE',
  QUASAR = 'QUASAR',
  PULSAR = 'PULSAR',
  WHITE_DWARF = 'WHITE_DWARF',
  PROTOSTAR_JET = 'PROTOSTAR_JET',
}

export type ScaleMode = 'visual' | 'logarithmic';
export type InteractionMode = 'pan' | 'launch';
export type QualityTier = 'auto' | 'high' | 'balanced' | 'performance';
export type ScientificGalaxyId =
  | 'milky_way'
  | 'andromeda'
  | 'lmc'
  | 'triangulum'
  | 'whirlpool'
  | 'sombrero';
export type PlanetarySystemKey = 'SOLAR_SYSTEM' | 'KEPLER_90' | 'TRAPPIST_1';
export type BlackHolePresetKey =
  | 'GAIA_BH1'
  | 'CYGNUS_X1'
  | 'GW150914'
  | 'SGR_A_STAR'
  | 'M87_STAR'
  | 'TON_618'
  | 'PHOENIX_A';
export type CosmicPhenomenonKey =
  | 'QUASAR_3C273'
  | 'QUASAR_J0313'
  | 'CRAB_PULSAR'
  | 'PSR_J1748'
  | 'MAGNETAR_SGR1806'
  | 'SIRIUS_B_WD'
  | 'HH_211_JET';
export type LaunchBodyType =
  | 'COMET'
  | 'PLANET'
  | 'STAR'
  | 'BLACK_HOLE'
  | 'PHENOMENON'
  | PlanetarySystemKey;
export type ScenarioId =
  | 'binary_orbit'
  | 'oberth_slingshot'
  | 'tidal_disruption'
  | 'time_dilation_probe'
  | 'stellar_collision';

export type StellarCollisionOutcome =
  | 'BLUE_STRAGGLER'
  | 'SUPERNOVA_BH'
  | 'HYPERVELOCITY_DISRUPTION'
  | 'KILONOVA'
  | 'TYPE_IA_SUPERNOVA';

export interface StellarCollisionEventInfo {
  outcome: StellarCollisionOutcome;
  title: string;
  detail: string;
  accentColor: string;
}

export interface CelestialObject {
  id: string;
  name?: string;
  presetKey?: string; // Maps to PLANET_PRESETS or STAR_PRESETS for realistic procedural textures
  type: CelestialType;
  pos: Vector2; // Position relative to Black Hole center (0,0)
  vel: Vector2;
  mass: number;
  radius: number;
  color: string;
  trail: Vector2[];
}

export interface ScenarioDefinition {
  id: ScenarioId;
  title: string;
  shortLabel: string;
  objective: string;
  blackHoleMass: number;
  timeScale: number;
  zoom: number;
  objects: CelestialObject[];
}

export interface SimulationConfig {
  blackHoleMass: number; // In solar mass units (M☉)
  timeScale: number;
  gridDensity: number;
  showGrid: boolean;
  showLensing: boolean;
  showReferenceRings: boolean;
  showLabels: boolean;
  showDopplerDisk: boolean;
  showVelocityVectors: boolean;
  enableTimeDilation: boolean;
  deepSkyExposure: number; // 0.4 to 2.0 luminance calibration for background stars & galaxies
  scaleMode: ScaleMode;
  interactionMode: InteractionMode;
  launchBodyType: LaunchBodyType;
  launchBlackHoleKey: BlackHolePresetKey;
  launchPhenomenonKey: CosmicPhenomenonKey;
  qualityTier: QualityTier;
  galaxyRotationSpeed: number;
  renderMode: 'full' | 'wireframe' | 'simple';
  isPaused: boolean;
  activeGalaxyId: ScientificGalaxyId | null;
  showMilkyWayOverlays: boolean;
}

export type OrbitalState = 'BOUND' | 'HYPERBOLIC' | 'INSPIRAL';

export interface ViewportState {
  offset: Vector2; // Camera panning
  zoom: number;    // Camera zoom
  rotation: number; // Camera rotation angle (rad)
}
