import React, { useState, useEffect, useCallback, Suspense, lazy } from 'react';
import BlackHoleCanvas from './components/BlackHoleCanvas';
const BlackHoleCanvas3D = lazy(() => import('./components/BlackHoleCanvas3D'));
import ControlPanel from './components/ControlPanel';
import TopTelemetryBar from './components/TopTelemetryBar';
import BodyInspector from './components/BodyInspector';
import PlaybackDock from './components/PlaybackDock';
import MilkyWayInspector from './components/MilkyWayInspector';
import PlanetarySkyView from './components/PlanetarySkyView';
import SandboxPlanetSkyView from './components/SandboxPlanetSkyView';
import { MappedExoplanet, MappedStarSystem } from './utils/milkyWayCatalog';
import { MilkyWayHitResult } from './utils/milkyWayRenderer';
import {
  ExtragalacticLandmark,
  SCIENTIFIC_GALAXIES,
  ScientificGalaxyId,
} from './utils/scientificGalaxiesCatalog';
import { MappedNebula, NebulaSpectralMode } from './utils/nebulaCatalog';
import {
  BlackHolePresetKey,
  Camera3DPreset,
  CosmicPhenomenonKey,
  PlanetarySystemKey,
  SimulationConfig,
  CelestialObject,
  ViewportState,
  ViewDimension,
  CelestialType,
  ScenarioId,
  StellarCollisionEventInfo,
  Vector2,
} from './types';
import { COSMIC_PHENOMENA_PRESETS } from './utils/cosmicPhenomenaCatalog';
import {
  SCENARIOS,
  INITIAL_SCENARIO_ID,
  PLANET_PRESETS,
  PlanetPresetKey,
  STAR_PRESETS,
  StarPresetKey,
  PLANETARY_SYSTEM_PRESETS,
  BLACK_HOLE_PRESETS,
  G,
  RS_FACTOR,
} from './constants';
import {
  loadUserPreferences,
  saveUserPreferences,
  saveCustomScenario,
  listCustomScenarios,
  deleteCustomScenario,
  SavedCustomScenario,
} from './utils/storage';

const SCENARIO_ORDER: ScenarioId[] = [
  'binary_orbit',
  'oberth_slingshot',
  'tidal_disruption',
  'time_dilation_probe',
  'stellar_collision',
];

const cloneScenarioObjects = (scenarioId: ScenarioId): CelestialObject[] =>
  SCENARIOS[scenarioId].objects.map(obj => ({
    ...obj,
    pos: { ...obj.pos },
    vel: { ...obj.vel },
    trail: [],
  }));

const createPlanetarySystemBodies = (
  key: PlanetarySystemKey,
  starPos: Vector2,
  starVel: Vector2
): { hostStar: CelestialObject; bodies: CelestialObject[] } => {
  const system = PLANETARY_SYSTEM_PRESETS[key];
  const stamp = Date.now();

  const hostStar: CelestialObject = {
    id: `sys-${key.toLowerCase()}-star-${stamp}`,
    name: system.hostStar.name,
    presetKey: system.hostStar.presetKey,
    type: CelestialType.STAR,
    pos: { ...starPos },
    vel: { ...starVel },
    mass: system.hostStar.mass,
    radius: system.hostStar.radius,
    color: system.hostStar.color,
    trail: [],
  };

  const systemPlanets: CelestialObject[] = system.planets.map((p, idx) => {
    const lx = Math.cos(p.phaseAngle) * p.orbitRadius;
    const ly = Math.sin(p.phaseAngle) * p.orbitRadius;
    const vLocal = Math.sqrt((G * system.hostStar.mass) / p.orbitRadius);
    const lvx = -Math.sin(p.phaseAngle) * vLocal;
    const lvy = Math.cos(p.phaseAngle) * vLocal;

    const pz = starPos.z ?? 0;
    const vz = starVel.z ?? 0;
    return {
      id: `sys-${key.toLowerCase()}-p${idx}-${stamp}`,
      name: p.name,
      presetKey: p.presetKey,
      type: CelestialType.PLANET,
      pos: pz === 0 ? { x: starPos.x + lx, y: starPos.y + ly } : { x: starPos.x + lx, y: starPos.y + ly, z: pz },
      vel: vz === 0 ? { x: starVel.x + lvx, y: starVel.y + lvy } : { x: starVel.x + lvx, y: starVel.y + lvy, z: vz },
      mass: p.mass,
      radius: p.radius,
      color: p.color,
      trail: [],
    };
  });

  return { hostStar, bodies: [hostStar, ...systemPlanets] };
};

const getResponsiveZoom = (baseZoom: number): number => {
  if (typeof window === 'undefined') return baseZoom;
  const minDim = Math.min(window.innerWidth, window.innerHeight);
  if (minDim >= 768) return baseZoom;
  const scale = Math.max(0.46, Math.min(0.95, minDim / 760));
  return Number((baseZoom * scale).toFixed(2));
};

const App: React.FC = () => {
  const initialScenario = SCENARIOS[INITIAL_SCENARIO_ID];
  const [activeScenario, setActiveScenario] = useState<ScenarioId>(INITIAL_SCENARIO_ID);

  const [config, setConfig] = useState<SimulationConfig>(() => ({
    blackHoleMass: initialScenario.blackHoleMass,
    timeScale: initialScenario.timeScale,
    gridDensity: 60,
    showGrid: true,
    showLensing: true,
    showReferenceRings: true,
    showLabels: true,
    showDopplerDisk: true,
    showVelocityVectors: false,
    enableTimeDilation: true,
    deepSkyExposure: 1.15,
    scaleMode: 'visual',
    interactionMode: 'pan',
    launchBodyType: 'PLANET',
    launchBlackHoleKey: 'GW150914',
    launchPhenomenonKey: 'QUASAR_3C273',
    qualityTier: 'auto',
    galaxyRotationSpeed: 0.2,
    renderMode: 'full',
    isPaused: false,
    activeGalaxyId: null,
    showMilkyWayOverlays: true,
    ...loadUserPreferences(),
  }));

  // Persist user preferences to versioned localStorage automatically
  useEffect(() => {
    saveUserPreferences(config);
  }, [config]);

  const [objects, setObjects] = useState<CelestialObject[]>(() =>
    cloneScenarioObjects(INITIAL_SCENARIO_ID)
  );
  // Incremented only on user-initiated mutations so BlackHoleCanvas syncs them immediately into simObjectsRef
  const [objectsVersion, setObjectsVersion] = useState(0);

  const mutateObjects = useCallback(
    (updater: CelestialObject[] | ((prev: CelestialObject[]) => CelestialObject[])) => {
      setObjects(updater);
      setObjectsVersion(v => v + 1);
    },
    []
  );

  const [viewport, setViewport] = useState<ViewportState>(() => ({
    offset: { x: 0, y: 0 },
    zoom: getResponsiveZoom(initialScenario.zoom),
    rotation: 0,
  }));

  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);
  const [isTrackingSelected, setIsTrackingSelected] = useState(false);
  const [fps, setFps] = useState(60);
  const [resolvedQuality, setResolvedQuality] = useState<'high' | 'balanced' | 'performance'>('high');
  const [centralBlackHoleName, setCentralBlackHoleName] = useState('Event Horizon');
  const [mergerBanner, setMergerBanner] = useState<string | null>(null);
  const [stellarBanner, setStellarBanner] = useState<StellarCollisionEventInfo | null>(null);
  const [spawnBanner, setSpawnBanner] = useState<string | null>(null);
  const [selectedMwSystem, setSelectedMwSystem] = useState<MappedStarSystem | null>(null);
  const [selectedMwPlanet, setSelectedMwPlanet] = useState<MappedExoplanet | null>(null);
  const [selectedNebula, setSelectedNebula] = useState<MappedNebula | null>(null);
  const [nebulaSpectralMode, setNebulaSpectralMode] = useState<NebulaSpectralMode>('optical');
  const [selectedLandmark, setSelectedLandmark] = useState<ExtragalacticLandmark | null>(null);
  const [visitedPlanetSky, setVisitedPlanetSky] = useState<{
    system: MappedStarSystem;
    planet: MappedExoplanet;
    moonId?: string | null;
  } | null>(null);
  const [sandboxSkyPlanetId, setSandboxSkyPlanetId] = useState<string | null>(null);
  const [mwBoundaryNotice, setMwBoundaryNotice] = useState<string | null>(null);
  const [savedScenarios, setSavedScenarios] = useState<SavedCustomScenario[]>([]);
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false);
  const [viewDimension, setViewDimension] = useState<ViewDimension>('2d');
  const [camera3DPreset, setCamera3DPreset] = useState<Camera3DPreset>('inclined');
  const [camera3DResetSignal, setCamera3DResetSignal] = useState(0);

  const handleChangeViewDimension = useCallback((dim: ViewDimension) => {
    setViewDimension(dim);
    setObjectsVersion(v => v + 1);
  }, []);

  // Load persisted custom scenarios from IndexedDB on startup
  useEffect(() => {
    listCustomScenarios().then(setSavedScenarios);
  }, []);

  const handleSaveCustomScenario = async (name: string) => {
    const saved = await saveCustomScenario(name, config.blackHoleMass, centralBlackHoleName, objects);
    if (saved) {
      setSavedScenarios(prev => [saved, ...prev]);
    }
  };

  const handleLoadCustomScenario = (scenario: SavedCustomScenario) => {
    setCentralBlackHoleName(scenario.centralBlackHoleName);
    setConfig(prev => ({ ...prev, blackHoleMass: scenario.blackHoleMass, isPaused: false }));
    mutateObjects(
      scenario.objects.map(o => ({
        ...o,
        pos: { ...o.pos },
        vel: { ...o.vel },
        trail: [],
      }))
    );
    setSelectedObjectId(null);
    setIsTrackingSelected(false);
  };

  const handleDeleteCustomScenario = async (id: string) => {
    await deleteCustomScenario(id);
    setSavedScenarios(prev => prev.filter(s => s.id !== id));
  };

  const handleSelectScenario = useCallback((scenarioId: ScenarioId) => {
    const scenario = SCENARIOS[scenarioId];
    setActiveScenario(scenarioId);
    mutateObjects(cloneScenarioObjects(scenarioId));
    setSelectedObjectId(null);
    setSelectedMwSystem(null);
    setSelectedMwPlanet(null);
    setSelectedNebula(null);
    setSelectedLandmark(null);
    setIsTrackingSelected(false);
    setViewport({ offset: { x: 0, y: 0 }, zoom: scenario.zoom, rotation: 0 });
    setConfig(prev => ({
      ...prev,
      blackHoleMass: scenario.blackHoleMass,
      timeScale: scenario.timeScale,
      isPaused: false,
      activeGalaxyId: null,
    }));
  }, [mutateObjects]);

  const handleReset = useCallback(() => {
    handleSelectScenario(activeScenario);
  }, [activeScenario, handleSelectScenario]);

  const notifyAndFrameSpawn = useCallback((label: string, pos?: Vector2) => {
    setSpawnBanner(`Added ${label}`);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setIsSidebarExpanded(false);
      if (pos) {
        const dist = Math.hypot(pos.x, pos.y);
        const minHalfSpan = Math.min(window.innerWidth, window.innerHeight) * 0.42;
        if (dist > 0) {
          const fitZoom = Math.max(0.32, Math.min(0.9, minHalfSpan / (dist * 1.18)));
          setViewport(prev => ({
            ...prev,
            offset: { x: 0, y: 0 },
            zoom: Math.min(prev.zoom, Number(fitZoom.toFixed(2))),
          }));
        }
      }
    }
  }, []);

  useEffect(() => {
    if (!spawnBanner) return;
    const timer = window.setTimeout(() => setSpawnBanner(null), 2800);
    return () => window.clearTimeout(timer);
  }, [spawnBanner]);

  const handleResetCamera = useCallback(() => {
    setIsTrackingSelected(false);
    setCamera3DResetSignal(s => s + 1);
    setViewport({
      offset: { x: 0, y: 0 },
      zoom:
        config.activeGalaxyId !== null
          ? getResponsiveZoom(0.23)
          : getResponsiveZoom(SCENARIOS[activeScenario].zoom),
      rotation: 0,
    });
  }, [activeScenario, config.activeGalaxyId]);

  const handleSelectObject = useCallback((id: string | null) => {
    setSelectedObjectId(id);
    if (!id) {
      setIsTrackingSelected(false);
    }
  }, []);

  const handleBurnBody = useCallback((bodyId: string, factor: number) => {
    mutateObjects(prev =>
      prev.map(obj =>
        obj.id === bodyId
          ? { ...obj, vel: { x: obj.vel.x * factor, y: obj.vel.y * factor } }
          : obj
      )
    );
  }, [mutateObjects]);

  const handleRemoveBody = useCallback((bodyId: string) => {
    mutateObjects(prev => prev.filter(obj => obj.id !== bodyId));
    setSelectedObjectId(prev => (prev === bodyId ? null : prev));
    setIsTrackingSelected(false);
  }, [mutateObjects]);

  // Keyboard shortcuts: Space (play/pause), R (reset camera), G (grid), 1-4 (scenarios), Esc (deselect)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        setConfig(prev => ({ ...prev, isPaused: !prev.isPaused }));
      } else if (e.key === 'r' || e.key === 'R') {
        handleResetCamera();
      } else if (e.key === 'g' || e.key === 'G') {
        setConfig(prev => ({ ...prev, showGrid: !prev.showGrid }));
      } else if (e.key === 'Escape') {
        setSelectedObjectId(null);
        setIsTrackingSelected(false);
      } else if (e.key >= '1' && e.key <= '5') {
        const idx = parseInt(e.key, 10) - 1;
        const scenarioId = SCENARIO_ORDER[idx];
        if (scenarioId) handleSelectScenario(scenarioId);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleResetCamera, handleSelectScenario]);

  const handleLaunchBody = (pos: Vector2, vel: Vector2) => {
    const type = config.launchBodyType;

    // Launch a complete planetary system in the user's aimed direction!
    if (type in PLANETARY_SYSTEM_PRESETS) {
      const { hostStar, bodies } = createPlanetarySystemBodies(
        type as PlanetarySystemKey,
        pos,
        vel
      );
      mutateObjects(prev => [...prev, ...bodies]);
      setSelectedObjectId(hostStar.id);
      return;
    }

    // Launch a real cataloged black hole in the user's aimed direction!
    if (type === 'BLACK_HOLE') {
      const preset = BLACK_HOLE_PRESETS[config.launchBlackHoleKey];
      const newBh: CelestialObject = {
        id: `bh-${preset.key.toLowerCase()}-${Date.now()}`,
        name: preset.label,
        presetKey: preset.key,
        type: CelestialType.BLACK_HOLE,
        pos,
        vel,
        mass: preset.simMass,
        radius: preset.simMass * RS_FACTOR,
        color: preset.diskColor,
        trail: [],
      };
      mutateObjects(prev => [...prev, newBh]);
      setSelectedObjectId(newBh.id);
      return;
    }

    // Launch an exotic cosmic phenomenon (Quasar, Pulsar, Magnetar, White Dwarf, HH Jet)
    if (type === 'PHENOMENON') {
      const preset = COSMIC_PHENOMENA_PRESETS[config.launchPhenomenonKey];
      const newExotic: CelestialObject = {
        id: `exotic-${preset.key.toLowerCase()}-${Date.now()}`,
        name: preset.label,
        presetKey: preset.key,
        type: preset.celestialType,
        pos,
        vel,
        mass: preset.simMass,
        radius: preset.simRadius,
        color: preset.color,
        trail: [],
      };
      mutateObjects(prev => [...prev, newExotic]);
      setSelectedObjectId(newExotic.id);
      return;
    }

    const id = `${type.toLowerCase()}-${Date.now()}`;
    let newObj: CelestialObject;

    if (type === 'STAR') {
      newObj = {
        id,
        name: 'Launched Star',
        presetKey: 'SUN',
        type: CelestialType.STAR,
        pos,
        vel,
        mass: STAR_PRESETS.SUN.mass,
        radius: STAR_PRESETS.SUN.radius,
        color: STAR_PRESETS.SUN.color,
        trail: [],
      };
    } else if (type === 'COMET') {
      newObj = {
        id,
        name: 'Launched Probe',
        type: CelestialType.COMET,
        pos,
        vel,
        mass: 0.8,
        radius: 6,
        color: '#67e8f9',
        trail: [],
      };
    } else {
      newObj = {
        id,
        name: 'Earth',
        presetKey: 'EARTH',
        type: CelestialType.PLANET,
        pos,
        vel,
        mass: PLANET_PRESETS.EARTH.mass,
        radius: PLANET_PRESETS.EARTH.radius,
        color: PLANET_PRESETS.EARTH.color,
        trail: [],
      };
    }

    mutateObjects(prev => [...prev, newObj]);
    setSelectedObjectId(id);
  };

  const handleAddObject = () => {
    const randomAngle = Math.random() * Math.PI * 2;
    const distance = 260 + Math.random() * 180;
    const vMag = Math.sqrt((G * config.blackHoleMass) / distance) * (0.85 + Math.random() * 0.35);

    const newObj: CelestialObject = {
      id: `comet-${Date.now()}`,
      name: 'Comet',
      type: CelestialType.COMET,
      pos: { x: Math.cos(randomAngle) * distance, y: Math.sin(randomAngle) * distance },
      vel: { x: -Math.sin(randomAngle) * vMag, y: Math.cos(randomAngle) * vMag },
      mass: 0.6,
      radius: 6,
      color: '#a5f3fc',
      trail: [],
    };

    mutateObjects(prev => [...prev, newObj]);
    setSelectedObjectId(newObj.id);
    notifyAndFrameSpawn('Comet', newObj.pos);
  };

  const handleLaunchSlingshot = () => {
    const startX = -480;
    const startY = 145;
    const vx = 9.0;
    const vy = -1.0;

    const newObj: CelestialObject = {
      id: `slingshot-${Date.now()}`,
      name: 'Slingshot Probe',
      type: CelestialType.COMET,
      pos: { x: startX, y: startY },
      vel: { x: vx, y: vy },
      mass: 0.6,
      radius: 7,
      color: '#4ade80',
      trail: [],
    };

    mutateObjects(prev => [...prev, newObj]);
    setSelectedObjectId(newObj.id);
    notifyAndFrameSpawn('Slingshot Probe', newObj.pos);
    if (viewport.zoom > 1.4) {
      setViewport(prev => ({ ...prev, zoom: getResponsiveZoom(1.0), offset: { x: 0, y: 0 } }));
    }
  };

  const handleBoost = () => {
    mutateObjects(prev =>
      prev.map(obj => {
        if (obj.type === CelestialType.GAS_CLOUD) return obj;
        const boostFactor = 1.2;
        return {
          ...obj,
          vel: {
            x: obj.vel.x * boostFactor,
            y: obj.vel.y * boostFactor,
          },
        };
      })
    );
  };

  const handleAddPlanet = (key: PlanetPresetKey) => {
    const preset = PLANET_PRESETS[key];
    const randomAngle = Math.random() * Math.PI * 2;
    const distance = 220 + Math.random() * 200;
    const vMag = Math.sqrt((G * config.blackHoleMass) / distance);

    const newPlanet: CelestialObject = {
      id: `planet-${Date.now()}`,
      name: preset.label,
      presetKey: key,
      type: CelestialType.PLANET,
      pos: { x: Math.cos(randomAngle) * distance, y: Math.sin(randomAngle) * distance },
      vel: { x: -Math.sin(randomAngle) * vMag, y: Math.cos(randomAngle) * vMag },
      mass: preset.mass,
      radius: preset.radius,
      color: preset.color,
      trail: [],
    };

    mutateObjects(prev => [...prev, newPlanet]);
    setSelectedObjectId(newPlanet.id);
    notifyAndFrameSpawn(preset.label, newPlanet.pos);
  };

  const handleAddStar = (key: StarPresetKey) => {
    const preset = STAR_PRESETS[key];
    const randomAngle = Math.random() * Math.PI * 2;
    const distance = 320 + Math.random() * 260;
    const vMag = Math.sqrt((G * config.blackHoleMass) / distance);

    const newStar: CelestialObject = {
      id: `star-${Date.now()}`,
      name: preset.label,
      presetKey: key,
      type: CelestialType.STAR,
      pos: { x: Math.cos(randomAngle) * distance, y: Math.sin(randomAngle) * distance },
      vel: { x: -Math.sin(randomAngle) * vMag, y: Math.cos(randomAngle) * vMag },
      mass: preset.mass,
      radius: preset.radius,
      color: preset.color,
      trail: [],
    };

    mutateObjects(prev => [...prev, newStar]);
    setSelectedObjectId(newStar.id);
    notifyAndFrameSpawn(preset.label, newStar.pos);
  };

  const handleStellarCollision = useCallback((event: StellarCollisionEventInfo) => {
    setStellarBanner(event);
  }, []);

  useEffect(() => {
    if (!stellarBanner) return;
    const timer = window.setTimeout(() => setStellarBanner(null), 5500);
    return () => window.clearTimeout(timer);
  }, [stellarBanner]);

  useEffect(() => {
    if (!mwBoundaryNotice) return;
    const timer = window.setTimeout(() => setMwBoundaryNotice(null), 4200);
    return () => window.clearTimeout(timer);
  }, [mwBoundaryNotice]);

  const handleEnterGalaxy = useCallback((galaxyId: ScientificGalaxyId) => {
    setSelectedObjectId(null);
    setIsTrackingSelected(false);
    setSelectedMwSystem(null);
    setSelectedMwPlanet(null);
    setSelectedNebula(null);
    setSelectedLandmark(null);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setIsSidebarExpanded(false);
    }
    setViewport({ offset: { x: 0, y: 0 }, zoom: 0.23, rotation: 0 });
    setConfig(prev => ({ ...prev, activeGalaxyId: galaxyId, isPaused: false }));
  }, []);

  const handleExitGalaxyToBackground = useCallback((galaxyId: ScientificGalaxyId) => {
    const meta = SCIENTIFIC_GALAXIES[galaxyId];
    setSelectedMwSystem(null);
    setSelectedMwPlanet(null);
    setSelectedNebula(null);
    setSelectedLandmark(null);
    setViewport({
      offset: { x: -meta.deepSkyPos.x, y: -meta.deepSkyPos.y },
      zoom: 1.55,
      rotation: 0,
    });
    setConfig(prev => ({ ...prev, activeGalaxyId: null }));
  }, []);

  const handleJumpToLandmark = useCallback((landmark: ExtragalacticLandmark) => {
    setSelectedLandmark(landmark);
    setViewport({
      offset: { x: -landmark.pos.x, y: -landmark.pos.y },
      zoom: 18,
      rotation: 0,
    });
  }, []);

  const handleJumpToMilkyWaySystem = useCallback(
    (system: MappedStarSystem, planetaryScale: boolean) => {
      setSelectedMwSystem(system);
      setSelectedMwPlanet(null);
      setSelectedNebula(null);
      setViewport({
        offset: { x: -system.pos.x, y: -system.pos.y },
        zoom: planetaryScale && system.hasConfirmedPlanets ? 225 : 42,
        rotation: 0,
      });
    },
    []
  );

  const handleJumpToNebula = useCallback((nebula: MappedNebula) => {
    setSelectedMwSystem(null);
    setSelectedMwPlanet(null);
    setSelectedNebula(nebula);
    setViewport({
      offset: { x: -nebula.pos.x, y: -nebula.pos.y },
      zoom: 175,
      rotation: 0,
    });
  }, []);

  const handleResetGalacticView = useCallback(() => {
    setViewport({ offset: { x: 0, y: 0 }, zoom: 0.23, rotation: 0 });
  }, []);

  const handleSelectMilkyWayTarget = useCallback((hit: MilkyWayHitResult | null) => {
    if (!hit) {
      setSelectedMwSystem(null);
      setSelectedMwPlanet(null);
      setSelectedNebula(null);
      return;
    }
    if (hit.kind === 'nebula') {
      setSelectedMwSystem(null);
      setSelectedMwPlanet(null);
      setSelectedNebula(hit.nebula);
      return;
    }
    setSelectedNebula(null);
    setSelectedMwSystem(hit.system);
    setSelectedMwPlanet(hit.kind === 'planet' ? hit.planet : null);
  }, []);

  const handleMilkyWayZoomBoundary = useCallback((message: string) => {
    setMwBoundaryNotice(message);
  }, []);

  const handleBlackHoleMerger = useCallback((addedMass: number, mergedName: string) => {
    setConfig(prev => ({
      ...prev,
      blackHoleMass: Math.min(50, +(prev.blackHoleMass + addedMass).toFixed(1)),
    }));
    setMergerBanner(`Gravitational-Wave Ringdown: ${mergedName} merged into central singularity`);
  }, []);

  useEffect(() => {
    if (!mergerBanner) return;
    const timer = window.setTimeout(() => setMergerBanner(null), 4500);
    return () => window.clearTimeout(timer);
  }, [mergerBanner]);

  const handleSpawnBlackHole = (key: BlackHolePresetKey) => {
    const preset = BLACK_HOLE_PRESETS[key];
    const angle = Math.random() * Math.PI * 2;
    const distance = 420 + Math.random() * 240;
    const vMag = Math.sqrt((G * config.blackHoleMass) / distance) * 0.92;

    const newBh: CelestialObject = {
      id: `bh-${key.toLowerCase()}-${Date.now()}`,
      name: preset.label,
      presetKey: key,
      type: CelestialType.BLACK_HOLE,
      pos: { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance },
      vel: { x: -Math.sin(angle) * vMag, y: Math.cos(angle) * vMag },
      mass: preset.simMass,
      radius: preset.simMass * RS_FACTOR,
      color: preset.diskColor,
      trail: [],
    };

    mutateObjects(prev => [...prev, newBh]);
    setSelectedObjectId(newBh.id);
    notifyAndFrameSpawn(preset.label, newBh.pos);
    if (viewport.zoom > 0.95) {
      setViewport(prev => ({ ...prev, zoom: getResponsiveZoom(0.78) }));
    }
  };

  const handleSetCentralBlackHole = (key: BlackHolePresetKey) => {
    const preset = BLACK_HOLE_PRESETS[key];
    setCentralBlackHoleName(`${preset.label} (${preset.realMassLabel})`);
    setConfig(prev => ({ ...prev, blackHoleMass: preset.simMass }));
  };

  const handleSpawnPhenomenon = (key: CosmicPhenomenonKey) => {
    const preset = COSMIC_PHENOMENA_PRESETS[key];
    const angle = Math.random() * Math.PI * 2;
    const distance = 300 + Math.random() * 190;
    const vMag = Math.sqrt((G * config.blackHoleMass) / distance) * 0.96;

    const newObj: CelestialObject = {
      id: `exotic-${key.toLowerCase()}-${Date.now()}`,
      name: preset.label,
      presetKey: key,
      type: preset.celestialType,
      pos: { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance },
      vel: { x: -Math.sin(angle) * vMag, y: Math.cos(angle) * vMag },
      mass: preset.simMass,
      radius: preset.simRadius,
      color: preset.color,
      trail: [],
    };
    setConfig(prev => ({ ...prev, activeGalaxyId: null, isPaused: false }));
    mutateObjects(prev => [...prev, newObj]);
    setSelectedObjectId(newObj.id);
    notifyAndFrameSpawn(preset.label, newObj.pos);
  };

  const handleSpawnKilonovaBinary = () => {
    const stamp = Date.now();
    const p1 = COSMIC_PHENOMENA_PRESETS.CRAB_PULSAR;
    const p2 = COSMIC_PHENOMENA_PRESETS.MAGNETAR_SGR1806;
    const vOrbit = Math.sqrt((G * config.blackHoleMass) / 300);

    const ns1: CelestialObject = {
      id: `kilonova-ns1-${stamp}`,
      name: 'GW170817 Primary NS',
      presetKey: p1.key,
      type: CelestialType.PULSAR,
      pos: { x: 268, y: -12 },
      vel: { x: 0.8, y: vOrbit - 7.8 },
      mass: 18,
      radius: 11,
      color: p1.color,
      trail: [],
    };
    const ns2: CelestialObject = {
      id: `kilonova-ns2-${stamp}`,
      name: 'GW170817 Companion NS',
      presetKey: p2.key,
      type: CelestialType.PULSAR,
      pos: { x: 332, y: 12 },
      vel: { x: -0.8, y: vOrbit + 7.8 },
      mass: 18,
      radius: 11,
      color: p2.color,
      trail: [],
    };

    setConfig(prev => ({ ...prev, activeGalaxyId: null, isPaused: false }));
    mutateObjects(prev => [...prev, ns1, ns2]);
    setSelectedObjectId(ns1.id);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setIsSidebarExpanded(false);
    }
    setSpawnBanner('Spawned GW170817 Kilonova Binary');
    setViewport({ offset: { x: -180, y: 0 }, zoom: getResponsiveZoom(1.15), rotation: 0 });
  };

  const handleSpawnSystem = (key: PlanetarySystemKey, replaceExisting: boolean) => {
    const system = PLANETARY_SYSTEM_PRESETS[key];
    // Place system on a grand circular orbit around the black hole
    const sysAngle = replaceExisting ? 0 : Math.random() * Math.PI * 2;
    const sysDist = system.systemDistance;
    const starPos: Vector2 = {
      x: Math.cos(sysAngle) * sysDist,
      y: Math.sin(sysAngle) * sysDist,
    };
    const vSys = Math.sqrt((G * config.blackHoleMass) / sysDist);
    const starVel: Vector2 = {
      x: -Math.sin(sysAngle) * vSys,
      y: Math.cos(sysAngle) * vSys,
    };

    const { hostStar, bodies: spawnedBodies } = createPlanetarySystemBodies(key, starPos, starVel);
    if (replaceExisting) {
      mutateObjects(spawnedBodies);
    } else {
      mutateObjects(prev => [...prev, ...spawnedBodies]);
    }

    // Select host star and frame camera smoothly so the full system is visible immediately
    setSelectedObjectId(hostStar.id);
    setIsTrackingSelected(false);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setIsSidebarExpanded(false);
    }
    setSpawnBanner(`Spawned ${system.label}`);
    setViewport(prev => ({
      ...prev,
      offset: { x: -starPos.x * 0.55, y: -starPos.y * 0.55 },
      zoom: getResponsiveZoom(system.recommendedZoom),
    }));
  };

  const selectedBody = selectedObjectId
    ? objects.find(o => o.id === selectedObjectId) ?? null
    : null;

  return (
    <div className="w-screen h-screen bg-[#03050a] overflow-hidden flex relative">
      {/* Main Simulation Canvas (2D Canvas or Lazy-Loaded 3D WebGL2 Observatory) */}
      <div className="flex-1 h-full relative">
        {viewDimension === '3d' ? (
          <Suspense
            fallback={
              <div className="w-full h-full flex items-center justify-center bg-[#03050a] text-cyan-300 font-mono text-xs tracking-wider">
                INITIALIZING 3D WEBGL2 OBSERVATORY...
              </div>
            }
          >
            <BlackHoleCanvas3D
              config={config}
              objects={objects}
              objectsVersion={objectsVersion}
              setObjects={setObjects}
              viewport={viewport}
              setViewport={setViewport}
              onLaunchBody={handleLaunchBody}
              selectedObjectId={selectedObjectId}
              onSelectObject={handleSelectObject}
              isTrackingSelected={isTrackingSelected}
              onStopTracking={() => setIsTrackingSelected(false)}
              cameraPreset={camera3DPreset}
              cameraResetSignal={camera3DResetSignal}
              onChangeCameraPreset={setCamera3DPreset}
              onFallbackTo2D={() => handleChangeViewDimension('2d')}
              onFpsUpdate={setFps}
              onQualityUpdate={setResolvedQuality}
              onBlackHoleMerger={handleBlackHoleMerger}
              onStellarCollision={handleStellarCollision}
              selectedMilkyWaySystemId={selectedMwSystem?.id ?? null}
              selectedNebulaId={selectedNebula?.id ?? null}
              nebulaSpectralMode={nebulaSpectralMode}
              selectedLandmarkId={selectedLandmark?.id ?? null}
              onSelectMilkyWayTarget={handleSelectMilkyWayTarget}
              onSelectExtragalacticLandmark={setSelectedLandmark}
              onEnterGalaxy={handleEnterGalaxy}
            />
          </Suspense>
        ) : (
          <BlackHoleCanvas
            config={config}
            objects={objects}
            objectsVersion={objectsVersion}
            setObjects={setObjects}
            viewport={viewport}
            setViewport={setViewport}
            onLaunchBody={handleLaunchBody}
            selectedObjectId={selectedObjectId}
            onSelectObject={handleSelectObject}
            isTrackingSelected={isTrackingSelected}
            onStopTracking={() => setIsTrackingSelected(false)}
            onFpsUpdate={setFps}
            onQualityUpdate={setResolvedQuality}
            onBlackHoleMerger={handleBlackHoleMerger}
            onStellarCollision={handleStellarCollision}
            selectedMilkyWaySystemId={selectedMwSystem?.id ?? null}
            selectedMilkyWayPlanetId={selectedMwPlanet?.id ?? null}
            selectedNebulaId={selectedNebula?.id ?? null}
            nebulaSpectralMode={nebulaSpectralMode}
            selectedLandmarkId={selectedLandmark?.id ?? null}
            onSelectMilkyWayTarget={handleSelectMilkyWayTarget}
            onSelectExtragalacticLandmark={setSelectedLandmark}
            onMilkyWayZoomBoundary={handleMilkyWayZoomBoundary}
            onEnterGalaxy={handleEnterGalaxy}
            onExitGalaxyToBackground={handleExitGalaxyToBackground}
          />
        )}

        {/* Mapped-Only Zoom Boundary Scientific Notice */}
        {mwBoundaryNotice && config.activeGalaxyId !== null && (
          <div className="absolute top-20 left-1/2 -translate-x-1/2 z-40 pointer-events-none bg-amber-950/92 border border-amber-400/60 text-amber-100 px-4 py-2 rounded-xl text-[11px] font-mono shadow-2xl backdrop-blur-xl max-w-xl text-center">
            ⚑ {mwBoundaryNotice}
          </div>
        )}

        {/* Spawn Confirmation Toast */}
        {spawnBanner && (
          <div className="absolute top-16 sm:top-20 left-1/2 -translate-x-1/2 z-40 pointer-events-none bg-emerald-950/92 border border-emerald-400/60 text-emerald-100 px-3.5 py-1.5 rounded-full text-[11px] font-mono shadow-2xl backdrop-blur-xl whitespace-nowrap">
            ✦ {spawnBanner}
          </div>
        )}

        {/* Gravitational-Wave Merger Toast */}
        {mergerBanner && (
          <div className="absolute top-20 left-1/2 -translate-x-1/2 z-40 pointer-events-none bg-purple-950/90 border border-purple-400/60 text-purple-100 px-4 py-2 rounded-full text-xs font-mono shadow-2xl backdrop-blur-xl">
            ✦ {mergerBanner}
          </div>
        )}

        {/* Stellar Collision / Supernova / Luminous Red Nova Telemetry Toast */}
        {stellarBanner && (
          <div
            className={`absolute ${
              mergerBanner ? 'top-32' : 'top-20'
            } left-1/2 -translate-x-1/2 z-40 pointer-events-none px-4 py-2 rounded-xl border shadow-2xl backdrop-blur-xl max-w-xl text-center ${
              stellarBanner.outcome === 'SUPERNOVA_BH'
                ? 'bg-cyan-950/92 border-cyan-400/70 text-cyan-100'
                : stellarBanner.outcome === 'HYPERVELOCITY_DISRUPTION'
                  ? 'bg-amber-950/92 border-amber-400/70 text-amber-100'
                  : 'bg-blue-950/92 border-blue-400/70 text-blue-100'
            }`}
          >
            <div className="text-[11px] font-mono font-bold tracking-wide">
              ✦ {stellarBanner.title}
            </div>
            <div className="text-[10px] opacity-85 mt-0.5">{stellarBanner.detail}</div>
          </div>
        )}

        {/* Observatory Top Telemetry Bar */}
        <TopTelemetryBar
          config={config}
          setConfig={setConfig}
          viewport={viewport}
          objectCount={objects.length}
          fps={fps}
          resolvedQuality={resolvedQuality}
          centralBlackHoleName={centralBlackHoleName}
          viewDimension={viewDimension}
          onChangeViewDimension={handleChangeViewDimension}
          isSidebarExpanded={isSidebarExpanded}
          toggleSidebar={() => setIsSidebarExpanded(prev => !prev)}
        />

        {/* Selected Body Scientific Inspector (or Scientific Galaxy Observatory HUD) */}
        {config.activeGalaxyId !== null ? (
          <MilkyWayInspector
            activeGalaxy={SCIENTIFIC_GALAXIES[config.activeGalaxyId]}
            zoom={viewport.zoom}
            selectedSystem={selectedMwSystem}
            selectedPlanet={selectedMwPlanet}
            selectedNebula={selectedNebula}
            selectedLandmark={selectedLandmark}
            nebulaSpectralMode={nebulaSpectralMode}
            onChangeNebulaSpectralMode={setNebulaSpectralMode}
            onSelectPlanet={setSelectedMwPlanet}
            onVisitPlanetSky={(sys, pl, moonId = null) =>
              setVisitedPlanetSky({ system: sys, planet: pl, moonId })
            }
            onZoomToSystem={handleJumpToMilkyWaySystem}
            onZoomToNebula={handleJumpToNebula}
            onZoomToLandmark={handleJumpToLandmark}
            onResetGalacticView={handleResetGalacticView}
            onExitGalaxy={() => handleExitGalaxyToBackground(config.activeGalaxyId!)}
            onCloseInspector={() => {
              setSelectedMwSystem(null);
              setSelectedMwPlanet(null);
              setSelectedNebula(null);
              setSelectedLandmark(null);
            }}
          />
        ) : (
          <BodyInspector
            body={selectedBody}
            blackHoleMass={config.blackHoleMass}
            enableTimeDilation={config.enableTimeDilation}
            isTracking={isTrackingSelected}
            onToggleTracking={() => setIsTrackingSelected(prev => !prev)}
            onBurn={handleBurnBody}
            onRemove={handleRemoveBody}
            onVisitSandboxSky={planetId => setSandboxSkyPlanetId(planetId)}
            onClose={() => handleSelectObject(null)}
          />
        )}

        {/* Bottom Playback & Scenario Dock */}
        <PlaybackDock
          isPaused={config.isPaused}
          onTogglePause={() => setConfig(prev => ({ ...prev, isPaused: !prev.isPaused }))}
          timeScale={config.timeScale}
          onChangeTimeScale={scale => setConfig(prev => ({ ...prev, timeScale: scale }))}
          activeScenario={activeScenario}
          onSelectScenario={handleSelectScenario}
          interactionMode={config.interactionMode}
          onChangeInteractionMode={mode =>
            setConfig(prev => ({ ...prev, interactionMode: mode }))
          }
          launchBodyType={config.launchBodyType}
          onChangeLaunchBodyType={type =>
            setConfig(prev => ({ ...prev, launchBodyType: type }))
          }
          launchBlackHoleKey={config.launchBlackHoleKey}
          onChangeLaunchBlackHoleKey={key =>
            setConfig(prev => ({ ...prev, launchBlackHoleKey: key }))
          }
          launchPhenomenonKey={config.launchPhenomenonKey}
          onChangeLaunchPhenomenonKey={key =>
            setConfig(prev => ({ ...prev, launchPhenomenonKey: key }))
          }
          scaleMode={config.scaleMode}
          onChangeScaleMode={mode => setConfig(prev => ({ ...prev, scaleMode: mode }))}
          onResetCamera={handleResetCamera}
        />
      </div>

      {/* Collapsible Observatory Controls Drawer */}
      <ControlPanel
        config={config}
        setConfig={setConfig}
        viewport={viewport}
        setViewport={setViewport}
        onReset={handleReset}
        onAddObject={handleAddObject}
        onAddPlanet={handleAddPlanet}
        onAddStar={handleAddStar}
        onSpawnSystem={handleSpawnSystem}
        onSpawnBlackHole={handleSpawnBlackHole}
        onSetCentralBlackHole={handleSetCentralBlackHole}
        onSpawnPhenomenon={handleSpawnPhenomenon}
        onSpawnKilonovaBinary={handleSpawnKilonovaBinary}
        onEnterGalaxy={handleEnterGalaxy}
        onExitGalaxy={() =>
          config.activeGalaxyId && handleExitGalaxyToBackground(config.activeGalaxyId)
        }
        onJumpToMilkyWaySystem={handleJumpToMilkyWaySystem}
        onJumpToNebula={handleJumpToNebula}
        onJumpToLandmark={handleJumpToLandmark}
        nebulaSpectralMode={nebulaSpectralMode}
        onChangeNebulaSpectralMode={setNebulaSpectralMode}
        savedScenarios={savedScenarios}
        onSaveCustomScenario={handleSaveCustomScenario}
        onLoadCustomScenario={handleLoadCustomScenario}
        onDeleteCustomScenario={handleDeleteCustomScenario}
        onLaunchSlingshot={handleLaunchSlingshot}
        onBoost={handleBoost}
        isExpanded={isSidebarExpanded}
        toggleExpand={() => setIsSidebarExpanded(prev => !prev)}
      />

      {/* Full-Screen First-Person Planetary Sky Observatory ("Visit Planet" — Native Milky Way) */}
      {visitedPlanetSky && (
        <PlanetarySkyView
          system={visitedPlanetSky.system}
          planet={visitedPlanetSky.planet}
          initialMoonId={visitedPlanetSky.moonId ?? null}
          onSwitchPlanet={nextPlanet => {
            setSelectedMwPlanet(nextPlanet);
            setVisitedPlanetSky({ system: visitedPlanetSky.system, planet: nextPlanet, moonId: null });
          }}
          onExit={() => setVisitedPlanetSky(null)}
        />
      )}

      {/* Full-Screen Sandbox Planet Sky View (Relativistic Black Hole & Live Sandbox Bodies Overhead) */}
      {sandboxSkyPlanetId && (
        <SandboxPlanetSkyView
          planetId={sandboxSkyPlanetId}
          objects={objects}
          blackHoleMass={config.blackHoleMass}
          centralBlackHoleName={centralBlackHoleName}
          isPaused={config.isPaused}
          timeScale={config.timeScale}
          onTogglePause={() => setConfig(prev => ({ ...prev, isPaused: !prev.isPaused }))}
          onChangeTimeScale={scale => setConfig(prev => ({ ...prev, timeScale: scale }))}
          onExit={() => setSandboxSkyPlanetId(null)}
        />
      )}
    </div>
  );
};

export default App;
