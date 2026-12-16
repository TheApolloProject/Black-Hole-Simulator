import React, { useRef, useEffect, useState, useCallback } from 'react';
import { G, C, COLORS, MAX_TRAIL_LENGTH, MIN_ZOOM, MAX_ZOOM, PLANET_PRESETS, PlanetPresetKey, PLANETARY_SYSTEM_PRESETS, BLACK_HOLE_PRESETS } from '../constants';
import {
  CelestialObject,
  CosmicPhenomenonKey,
  PlanetarySystemKey,
  ScientificGalaxyId,
  SimulationConfig,
  StellarCollisionEventInfo,
  StellarCollisionOutcome,
  Vector2,
  ViewportState,
  CelestialType,
} from '../types';
import {
  getSchwarzschildRadius,
  getPhotonSphereRadius,
  getIscoRadius,
  getTimeDilationFactor,
  getDisplayRadius,
  getTidalStretch,
  computeRedshiftColor,
  predictTrajectory,
  TrajectoryPrediction,
} from '../utils/physics';
import {
  DeepSkyCatalog,
  DeepSkyGalaxy,
  SpectralStar,
  generateDeepSkyCatalog,
  projectGalaxyStar,
} from '../utils/deepSky';
import { getCelestialTexture, disposeCelestialTextures } from '../utils/celestialTextures';
import { calculateLensingFast, getLensedPositionFast } from '../utils/physicsLut';
import { TrailRingPool } from '../utils/trailPool';
import {
  renderMilkyWayLayer,
  disposeMilkyWayAssets,
  hitTestMilkyWay,
  findNearestMappedSystem,
  findNearestMappedNebula,
  MilkyWayHitResult,
} from '../utils/milkyWayRenderer';
import { isInZoneOfAvoidance } from '../utils/milkyWayCatalog';
import { NebulaSpectralMode } from '../utils/nebulaCatalog';
import { disposeNebulaTextures } from '../utils/nebulaRenderer';
import { COSMIC_PHENOMENA_PRESETS } from '../utils/cosmicPhenomenaCatalog';

const isMassiveAttractorType = (t: CelestialType): boolean =>
  t === CelestialType.STAR ||
  t === CelestialType.QUASAR ||
  t === CelestialType.PULSAR ||
  t === CelestialType.WHITE_DWARF ||
  t === CelestialType.PROTOSTAR_JET;
import {
  ExtragalacticLandmark,
  SCIENTIFIC_GALAXIES,
  getScientificGalaxyByDeepSkyId,
} from '../utils/scientificGalaxiesCatalog';
import {
  renderExtragalacticLayer,
  hitTestExtragalacticGalaxy,
  disposeExtragalacticAssets,
} from '../utils/scientificGalaxyRenderer';

// LUT-accelerated gravitational lensing (Float32Array precomputed deflection & magnification)
const calculateLensing = calculateLensingFast;
const getLensedPosition = getLensedPositionFast;

interface BlackHoleCanvasProps {
  config: SimulationConfig;
  objects: CelestialObject[];
  objectsVersion: number;
  setObjects: React.Dispatch<React.SetStateAction<CelestialObject[]>>;
  viewport: ViewportState;
  setViewport: React.Dispatch<React.SetStateAction<ViewportState>>;
  onLaunchBody: (pos: Vector2, vel: Vector2) => void;
  selectedObjectId: string | null;
  onSelectObject: (id: string | null) => void;
  isTrackingSelected: boolean;
  onStopTracking: () => void;
  onFpsUpdate?: (fps: number) => void;
  onQualityUpdate?: (tier: 'high' | 'balanced' | 'performance') => void;
  onBlackHoleMerger?: (addedMass: number, mergedName: string) => void;
  onStellarCollision?: (event: StellarCollisionEventInfo) => void;
  selectedMilkyWaySystemId?: string | null;
  selectedMilkyWayPlanetId?: string | null;
  selectedNebulaId?: string | null;
  nebulaSpectralMode?: NebulaSpectralMode;
  selectedLandmarkId?: string | null;
  onSelectMilkyWayTarget?: (hit: MilkyWayHitResult | null) => void;
  onSelectExtragalacticLandmark?: (landmark: ExtragalacticLandmark | null) => void;
  onMilkyWayZoomBoundary?: (message: string) => void;
  onEnterGalaxy?: (galaxyId: ScientificGalaxyId) => void;
  onExitGalaxyToBackground?: (galaxyId: ScientificGalaxyId) => void;
}

interface AccretionFilament {
  radiusFactor: number; // multiples of Rs (1.6 to 6.0)
  angle: number;
  angularSpeed: number;
  arcLength: number;
  width: number;
  alpha: number;
}

interface DragLaunchState {
  startWorld: Vector2;
  currentWorld: Vector2;
  velocity: Vector2;
  prediction: TrajectoryPrediction;
}

interface GravitationalWaveRipple {
  x: number;
  y: number;
  startTime: number;
  maxRadius: number;
  color: string;
}

interface StellarEventEffect {
  x: number;
  y: number;
  vx: number;
  vy: number;
  startTime: number;
  duration: number;
  maxRadius: number;
  outcome: StellarCollisionOutcome;
  primaryColor: string;
  secondaryColor: string;
}

interface StellarEjectaParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  birthTime: number;
  life: number;
  size: number;
  color: string;
}

const MAX_EJECTA_PARTICLES = 240;
const LAUNCH_VELOCITY_SCALE = 0.055;

const BlackHoleCanvas: React.FC<BlackHoleCanvasProps> = ({
  config,
  objects,
  objectsVersion,
  setObjects,
  viewport,
  setViewport,
  onLaunchBody,
  selectedObjectId,
  onSelectObject,
  isTrackingSelected,
  onStopTracking,
  onFpsUpdate,
  onQualityUpdate,
  onBlackHoleMerger,
  onStellarCollision,
  selectedMilkyWaySystemId = null,
  selectedMilkyWayPlanetId = null,
  selectedNebulaId = null,
  nebulaSpectralMode = 'optical',
  selectedLandmarkId = null,
  onSelectMilkyWayTarget,
  onSelectExtragalacticLandmark,
  onMilkyWayZoomBoundary,
  onEnterGalaxy,
  onExitGalaxyToBackground,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const requestRef = useRef<number>(0);
  const isPanning = useRef(false);
  const pointerDownPos = useRef<Vector2>({ x: 0, y: 0 });
  const didDrag = useRef(false);
  const lastMousePos = useRef<Vector2>({ x: 0, y: 0 });
  const deepSkyRef = useRef<DeepSkyCatalog | null>(null);
  const accretionFilaments = useRef<AccretionFilament[]>([]);
  const gwRipplesRef = useRef<GravitationalWaveRipple[]>([]);
  const stellarEventsRef = useRef<StellarEventEffect[]>([]);
  const ejectaParticlesRef = useRef<StellarEjectaParticle[]>([]);
  const trailPoolRef = useRef<TrailRingPool>(new TrailRingPool(MAX_TRAIL_LENGTH));
  const diskAngleRef = useRef(0);
  const galaxyRotationAccumulator = useRef(0);
  const milkyWayTimeRef = useRef(0);
  const lastBoundaryToastRef = useRef(0);
  const lastFrameTimeRef = useRef(0);
  const physicsAccumulatorRef = useRef(0);
  const lastTelemetrySyncRef = useRef(0);
  const isTabHiddenRef = useRef(false);

  // Authoritative mutable simulation refs — decouples 60/120 FPS physics & canvas rendering from React state
  const simObjectsRef = useRef<CelestialObject[]>(objects);
  const configRef = useRef(config);
  const viewportRef = useRef(viewport);
  const selectedIdRef = useRef(selectedObjectId);
  const isTrackingRef = useRef(isTrackingSelected);
  const selectedMwSystemRef = useRef(selectedMilkyWaySystemId);
  const selectedMwPlanetRef = useRef(selectedMilkyWayPlanetId);
  const selectedNebulaRef = useRef(selectedNebulaId);
  const nebulaSpectralRef = useRef<NebulaSpectralMode>(nebulaSpectralMode);
  const selectedLandmarkRef = useRef(selectedLandmarkId);

  configRef.current = config;
  viewportRef.current = viewport;
  selectedIdRef.current = selectedObjectId;
  isTrackingRef.current = isTrackingSelected;
  selectedMwSystemRef.current = selectedMilkyWaySystemId;
  selectedMwPlanetRef.current = selectedMilkyWayPlanetId;
  selectedNebulaRef.current = selectedNebulaId;
  nebulaSpectralRef.current = nebulaSpectralMode;
  selectedLandmarkRef.current = selectedLandmarkId;

  // Sync external mutations (spawn, scenario switch, burn, remove, reset) immediately into simulation ref
  useEffect(() => {
    simObjectsRef.current = objects;
    const activeIds = new Set(objects.map(o => o.id));
    trailPoolRef.current.prune(activeIds);
  }, [objectsVersion]);

  // Explicit disposal of pooled ring buffers and offscreen procedural canvases on unmount
  useEffect(() => {
    return () => {
      trailPoolRef.current.clear();
      disposeCelestialTextures();
      disposeMilkyWayAssets();
      disposeExtragalacticAssets();
      disposeNebulaTextures();
      if (deepSkyRef.current) {
        (Object.values(deepSkyRef.current.starSprites) as HTMLCanvasElement[]).forEach(c => {
          c.width = 0;
          c.height = 0;
        });
        const uniqueTextures = new Set<HTMLCanvasElement>(
          deepSkyRef.current.galaxies.map(g => g.texture)
        );
        uniqueTextures.forEach(c => {
          c.width = 0;
          c.height = 0;
        });
        deepSkyRef.current = null;
      }
    };
  }, []);

  // Adaptive quality monitor state
  const resolvedQualityRef = useRef<'high' | 'balanced' | 'performance'>('high');
  const lowFpsStreakRef = useRef(0);
  const highFpsStreakRef = useRef(0);
  const fpsFrameCount = useRef(0);
  const fpsLastReport = useRef(performance.now());

  useEffect(() => {
    if (config.qualityTier !== 'auto') {
      resolvedQualityRef.current = config.qualityTier;
      onQualityUpdate?.(config.qualityTier);
    }
  }, [config.qualityTier, onQualityUpdate]);

  // Auto-pause simulation & rendering when browser tab is hidden to save CPU/GPU & battery
  useEffect(() => {
    const handleVisibility = () => {
      isTabHiddenRef.current = document.hidden;
      if (!document.hidden) {
        lastFrameTimeRef.current = 0;
        physicsAccumulatorRef.current = 0;
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  const [hoverInfo, setHoverInfo] = useState<{ id: string; x: number; y: number } | null>(null);
  const [dragLaunch, setDragLaunch] = useState<DragLaunchState | null>(null);
  const dragLaunchRef = useRef<DragLaunchState | null>(null);

  const screenToWorld = useCallback(
    (sx: number, sy: number): Vector2 => {
      const container = containerRef.current;
      if (!container) return { x: 0, y: 0 };
      const cx = container.clientWidth / 2;
      const cy = container.clientHeight / 2;
      const dx = (sx - cx) / viewport.zoom;
      const dy = (sy - cy) / viewport.zoom;
      const cos = Math.cos(-viewport.rotation);
      const sin = Math.sin(-viewport.rotation);
      const rx = dx * cos - dy * sin;
      const ry = dx * sin + dy * cos;
      return {
        x: rx - viewport.offset.x,
        y: ry - viewport.offset.y,
      };
    },
    [viewport]
  );

  // Initialize Scientific Deep-Sky Catalog (OBAFGKM Stars + Hubble Galaxies) and Accretion Filaments
  useEffect(() => {
    if (!deepSkyRef.current) {
      deepSkyRef.current = generateDeepSkyCatalog();
    }

    if (accretionFilaments.current.length === 0) {
      const filaments: AccretionFilament[] = [];
      for (let i = 0; i < 56; i++) {
        const t = i / 56;
        const radiusFactor = 1.65 + t * 4.4 + (Math.random() - 0.5) * 0.18;
        filaments.push({
          radiusFactor,
          angle: Math.random() * Math.PI * 2,
          angularSpeed: (1.5 / Math.pow(radiusFactor, 1.35)) * (0.85 + Math.random() * 0.3),
          arcLength: 0.35 + Math.random() * 0.95,
          width: 1.2 + (1 - t) * 2.6,
          alpha: 0.16 + (1 - t) * 0.45,
        });
      }
      accretionFilaments.current = filaments;
    }
  }, []);

  // Pure fixed-timestep Verlet step operating directly on simObjectsRef (zero per-frame React re-renders)
  const stepSimulationFixed = useCallback(
    (fixedDt: number) => {
      const cfg = configRef.current;
      if (cfg.isPaused || cfg.activeGalaxyId !== null) return;

      const baseDt = fixedDt * cfg.timeScale;
      const rs = getSchwarzschildRadius(cfg.blackHoleMass);
      const bhMu = G * cfg.blackHoleMass;
      const nowSec = performance.now() / 1000;
      const pendingCentralMergers: Array<{ addedMass: number; name: string }> = [];
      const pendingStellarEvents: StellarCollisionEventInfo[] = [];

      const spawnEjectaBurst = (
        cx: number,
        cy: number,
        baseVx: number,
        baseVy: number,
        count: number,
        minSpeed: number,
        maxSpeed: number,
        colors: string[],
        minLife: number,
        maxLife: number,
        minSize: number,
        maxSize: number
      ) => {
        const pool = ejectaParticlesRef.current;
        for (let k = 0; k < count; k++) {
          const angle = (k / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
          const speed = minSpeed + Math.random() * (maxSpeed - minSpeed);
          const p: StellarEjectaParticle = {
            x: cx + Math.cos(angle) * (4 + Math.random() * 10),
            y: cy + Math.sin(angle) * (4 + Math.random() * 10),
            vx: baseVx + Math.cos(angle) * speed,
            vy: baseVy + Math.sin(angle) * speed,
            birthTime: nowSec,
            life: minLife + Math.random() * (maxLife - minLife),
            size: minSize + Math.random() * (maxSize - minSize),
            color: colors[k % colors.length],
          };
          if (pool.length >= MAX_EJECTA_PARTICLES) {
            pool.shift();
          }
          pool.push(p);
        }
      };

      const computeAcc = (
        px: number,
        py: number,
        attractors: Array<{ id: string; x: number; y: number; mass: number; softening: number }>,
        selfId: string
      ) => {
        const distSq = px * px + py * py;
        const dist = Math.sqrt(distSq);
        const invR3 = 1 / Math.max(1, distSq * dist);
        let ax = -bhMu * px * invR3;
        let ay = -bhMu * py * invR3;

        for (let i = 0; i < attractors.length; i++) {
          const att = attractors[i];
          if (att.id === selfId) continue;
          const dx = px - att.x;
          const dy = py - att.y;
          const r2 = dx * dx + dy * dy + att.softening;
          const r = Math.sqrt(r2);
          const sInvR3 = (G * att.mass) / (r2 * r);
          ax -= dx * sInvR3;
          ay -= dy * sInvR3;
        }
        return { ax, ay };
      };

      const stepOnce = (
        currentObjects: CelestialObject[],
        subDt: number,
        recordTrail: boolean
      ): CelestialObject[] => {
        const secondaryBhsBefore = currentObjects
          .filter(o => o.type === CelestialType.BLACK_HOLE && o.mass > 0)
          .map(b => ({ id: b.id, x: b.pos.x, y: b.pos.y, mass: b.mass, softening: 40 }));

        const starsBefore = currentObjects
          .filter(o => isMassiveAttractorType(o.type) && o.mass > 0)
          .map(s => ({ id: s.id, x: s.pos.x, y: s.pos.y, mass: s.mass, softening: 14 }));

        const nextBhMap = new Map<string, { x: number; y: number; mass: number; softening: number }>();
        const afterBhs = currentObjects.map(obj => {
          if (obj.type !== CelestialType.BLACK_HOLE) return obj;
          const objRs = getSchwarzschildRadius(obj.mass);
          const dist = Math.hypot(obj.pos.x, obj.pos.y);
          if (dist < rs + objRs * 0.85) {
            pendingCentralMergers.push({ addedMass: obj.mass * 0.6, name: obj.name || 'Black Hole' });
            gwRipplesRef.current.push({
              x: 0,
              y: 0,
              startTime: nowSec,
              maxRadius: Math.max(420, (rs + objRs) * 14),
              color: obj.color || '#38bdf8',
            });
            return { ...obj, type: CelestialType.GAS_CLOUD, radius: 0, mass: 0 };
          }

          const dt = cfg.enableTimeDilation
            ? subDt * getTimeDilationFactor(dist, rs)
            : subDt;

          const { ax: ax1, ay: ay1 } = computeAcc(obj.pos.x, obj.pos.y, secondaryBhsBefore, obj.id);
          const newPos = {
            x: obj.pos.x + obj.vel.x * dt + 0.5 * ax1 * dt * dt,
            y: obj.pos.y + obj.vel.y * dt + 0.5 * ay1 * dt * dt,
          };
          const nDist = Math.hypot(newPos.x, newPos.y);
          if (nDist < rs + objRs * 0.85) {
            pendingCentralMergers.push({ addedMass: obj.mass * 0.6, name: obj.name || 'Black Hole' });
            gwRipplesRef.current.push({
              x: 0,
              y: 0,
              startTime: nowSec,
              maxRadius: Math.max(420, (rs + objRs) * 14),
              color: obj.color || '#38bdf8',
            });
            return { ...obj, type: CelestialType.GAS_CLOUD, radius: 0, mass: 0 };
          }

          const { ax: ax2, ay: ay2 } = computeAcc(newPos.x, newPos.y, secondaryBhsBefore, obj.id);
          const newVel = {
            x: obj.vel.x + 0.5 * (ax1 + ax2) * dt,
            y: obj.vel.y + 0.5 * (ay1 + ay2) * dt,
          };
          if (recordTrail) trailPoolRef.current.push(obj.id, obj.pos.x, obj.pos.y);
          nextBhMap.set(obj.id, { x: newPos.x, y: newPos.y, mass: obj.mass, softening: 40 });
          return { ...obj, pos: newPos, vel: newVel };
        });

        const mergedIds = new Set<string>();
        for (let i = 0; i < afterBhs.length; i++) {
          const a = afterBhs[i];
          if (a.type !== CelestialType.BLACK_HOLE || a.mass <= 0 || mergedIds.has(a.id)) continue;
          for (let j = i + 1; j < afterBhs.length; j++) {
            const b = afterBhs[j];
            if (b.type !== CelestialType.BLACK_HOLE || b.mass <= 0 || mergedIds.has(b.id)) continue;
            const d = Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y);
            const combinedRs = getSchwarzschildRadius(a.mass) + getSchwarzschildRadius(b.mass);
            if (d < combinedRs * 0.9) {
              const totalMass = a.mass + b.mass;
              const finalMass = totalMass * 0.95;
              const mx = (a.pos.x * a.mass + b.pos.x * b.mass) / totalMass;
              const my = (a.pos.y * a.mass + b.pos.y * b.mass) / totalMass;
              const mvx = (a.vel.x * a.mass + b.vel.x * b.mass) / totalMass;
              const mvy = (a.vel.y * a.mass + b.vel.y * b.mass) / totalMass;
              afterBhs[i] = {
                ...a,
                mass: finalMass,
                pos: { x: mx, y: my },
                vel: { x: mvx, y: mvy },
                name: `${a.name || 'BH'} + ${b.name || 'BH'}`,
              };
              mergedIds.add(b.id);
              nextBhMap.set(a.id, { x: mx, y: my, mass: finalMass, softening: 40 });
              nextBhMap.delete(b.id);
              gwRipplesRef.current.push({
                x: mx,
                y: my,
                startTime: nowSec,
                maxRadius: Math.max(360, combinedRs * 14),
                color: '#a78bfa',
              });
            }
          }
        }

        const bhsAfter = Array.from(nextBhMap.entries()).map(([id, b]) => ({ id, ...b }));
        const nextStarMap = new Map<string, { x: number; y: number; mass: number; softening: number }>();
        const starAttractorsBefore = [...secondaryBhsBefore, ...starsBefore];

        // First pass: predict star positions with mutual star-star + BH gravity (Verlet step 1)
        const starStep1 = afterBhs.map(obj => {
          if (mergedIds.has(obj.id)) {
            return { ...obj, type: CelestialType.GAS_CLOUD, radius: 0, mass: 0 };
          }
          if (!isMassiveAttractorType(obj.type)) return obj;
          const dist = Math.hypot(obj.pos.x, obj.pos.y);
          if (dist < rs) {
            return { ...obj, type: CelestialType.GAS_CLOUD, radius: 0, mass: 0 };
          }
          for (const bh of bhsAfter) {
            if (Math.hypot(obj.pos.x - bh.x, obj.pos.y - bh.y) < getSchwarzschildRadius(bh.mass)) {
              return { ...obj, type: CelestialType.GAS_CLOUD, radius: 0, mass: 0 };
            }
          }

          const dt = cfg.enableTimeDilation
            ? subDt * getTimeDilationFactor(dist, rs)
            : subDt;

          const { ax: ax1, ay: ay1 } = computeAcc(obj.pos.x, obj.pos.y, starAttractorsBefore, obj.id);
          const newPos = {
            x: obj.pos.x + obj.vel.x * dt + 0.5 * ax1 * dt * dt,
            y: obj.pos.y + obj.vel.y * dt + 0.5 * ay1 * dt * dt,
          };
          if (Math.hypot(newPos.x, newPos.y) < rs) {
            return { ...obj, type: CelestialType.GAS_CLOUD, radius: 0, mass: 0 };
          }
          nextStarMap.set(obj.id, { x: newPos.x, y: newPos.y, mass: obj.mass, softening: 18 });
          return { ...obj, pos: newPos, _ax1: ax1, _ay1: ay1, _dt: dt, _oldPos: obj.pos } as CelestialObject & {
            _ax1?: number;
            _ay1?: number;
            _dt?: number;
            _oldPos?: Vector2;
          };
        });

        const starsMid = Array.from(nextStarMap.entries()).map(([id, s]) => ({ id, ...s }));
        const starAttractorsAfter = [...bhsAfter, ...starsMid];

        // Second pass: complete Verlet velocity update using updated companion star positions
        const updatedStars: CelestialObject[] = starStep1.map(raw => {
          const obj = raw as CelestialObject & {
            _ax1?: number;
            _ay1?: number;
            _dt?: number;
            _oldPos?: Vector2;
          };
          if (!isMassiveAttractorType(obj.type) || obj._dt === undefined) return obj;
          const { ax: ax2, ay: ay2 } = computeAcc(obj.pos.x, obj.pos.y, starAttractorsAfter, obj.id);
          const newVel = {
            x: obj.vel.x + 0.5 * ((obj._ax1 ?? 0) + ax2) * obj._dt,
            y: obj.vel.y + 0.5 * ((obj._ay1 ?? 0) + ay2) * obj._dt,
          };
          if (recordTrail && obj._oldPos) {
            trailPoolRef.current.push(obj.id, obj._oldPos.x, obj._oldPos.y);
          }
          return {
            id: obj.id,
            name: obj.name,
            presetKey: obj.presetKey,
            type: obj.type,
            pos: obj.pos,
            vel: newVel,
            mass: obj.mass,
            radius: obj.radius,
            color: obj.color,
            trail: obj.trail,
          };
        });

        // Pairwise Star-Star Astrophysics: Roche-Lobe Mass Transfer, Tidal Dissipation & Stellar Collisions
        const removedStarIds = new Set<string>();
        for (let i = 0; i < updatedStars.length; i++) {
          const a = updatedStars[i];
          if (a.type !== CelestialType.STAR || a.mass <= 0 || removedStarIds.has(a.id)) continue;
          for (let j = i + 1; j < updatedStars.length; j++) {
            const b = updatedStars[j];
            if (b.type !== CelestialType.STAR || b.mass <= 0 || removedStarIds.has(b.id)) continue;

            const dx = b.pos.x - a.pos.x;
            const dy = b.pos.y - a.pos.y;
            const dist = Math.hypot(dx, dy);
            const sumR = a.radius + b.radius;
            const contactDist = sumR * 0.9;
            const rocheDist = sumR * 2.45;

            if (dist < contactDist) {
              // STELLAR COLLISION! Classify outcome by combined mass & impact velocity vs escape velocity
              const totalMass = a.mass + b.mass;
              const mx = (a.pos.x * a.mass + b.pos.x * b.mass) / totalMass;
              const my = (a.pos.y * a.mass + b.pos.y * b.mass) / totalMass;
              const mvx = (a.vel.x * a.mass + b.vel.x * b.mass) / totalMass;
              const mvy = (a.vel.y * a.mass + b.vel.y * b.mass) / totalMass;
              const vRel = Math.hypot(a.vel.x - b.vel.x, a.vel.y - b.vel.y);
              const vEsc = Math.sqrt((2 * G * totalMass) / Math.max(12, sumR));
              const nameA = a.name || 'Star';
              const nameB = b.name || 'Companion';

              if (totalMass >= 75) {
                // 1. Core-Collapse / Pair-Instability Supernova -> Stellar-Mass Black Hole Remnant
                const bhMass = Math.max(7.5, Math.min(24, totalMass * 0.16));
                const bhRadius = Math.max(12, getSchwarzschildRadius(bhMass));
                updatedStars[i] = {
                  ...a,
                  type: CelestialType.BLACK_HOLE,
                  name: `SN Remnant BH`,
                  presetKey: undefined,
                  mass: bhMass,
                  radius: bhRadius,
                  color: '#38bdf8',
                  pos: { x: mx, y: my },
                  vel: { x: mvx, y: mvy },
                };
                removedStarIds.add(b.id);
                nextStarMap.delete(a.id);
                nextStarMap.delete(b.id);
                nextBhMap.set(a.id, { x: mx, y: my, mass: bhMass, softening: 40 });

                stellarEventsRef.current.push({
                  x: mx,
                  y: my,
                  vx: mvx,
                  vy: mvy,
                  startTime: nowSec,
                  duration: 5.5,
                  maxRadius: Math.max(260, sumR * 6.5),
                  outcome: 'SUPERNOVA_BH',
                  primaryColor: '#e0f2fe',
                  secondaryColor: '#f97316',
                });
                gwRipplesRef.current.push({
                  x: mx,
                  y: my,
                  startTime: nowSec,
                  maxRadius: Math.max(380, sumR * 9),
                  color: '#38bdf8',
                });
                spawnEjectaBurst(
                  mx,
                  my,
                  mvx,
                  mvy,
                  64,
                  8,
                  34,
                  ['#ffffff', '#bae6fd', '#fde047', '#fb923c', '#ef4444'],
                  2.8,
                  6.2,
                  1.6,
                  4.2
                );
                pendingStellarEvents.push({
                  outcome: 'SUPERNOVA_BH',
                  title: `CORE-COLLAPSE SUPERNOVA · ${nameA} + ${nameB}`,
                  detail: `Collapsed core formed a ${bhMass.toFixed(1)} M☉ Black Hole (~${Math.round(totalMass - bhMass)} M☉ envelope ejected)`,
                  accentColor: 'cyan',
                });
              } else if (vRel >= vEsc * 1.35) {
                // 2. Hypervelocity Catastrophic Disruption
                const fullDisruption = vRel >= vEsc * 1.85;
                if (fullDisruption) {
                  removedStarIds.add(a.id);
                  removedStarIds.add(b.id);
                  nextStarMap.delete(a.id);
                  nextStarMap.delete(b.id);
                } else {
                  const coreMass = Math.max(5, totalMass * 0.35);
                  const coreRadius = Math.max(
                    10,
                    Math.cbrt(a.radius * a.radius * a.radius + b.radius * b.radius * b.radius) * 0.52
                  );
                  updatedStars[i] = {
                    ...a,
                    name: `Stripped Core`,
                    presetKey: 'SIRIUS',
                    mass: coreMass,
                    radius: coreRadius,
                    color: '#e0f2fe',
                    pos: { x: mx, y: my },
                    vel: { x: mvx, y: mvy },
                  };
                  removedStarIds.add(b.id);
                  nextStarMap.set(a.id, { x: mx, y: my, mass: coreMass, softening: 18 });
                  nextStarMap.delete(b.id);
                }

                stellarEventsRef.current.push({
                  x: mx,
                  y: my,
                  vx: mvx,
                  vy: mvy,
                  startTime: nowSec,
                  duration: 4.0,
                  maxRadius: Math.max(210, sumR * 5.4),
                  outcome: 'HYPERVELOCITY_DISRUPTION',
                  primaryColor: '#fef08a',
                  secondaryColor: '#f43f5e',
                });
                spawnEjectaBurst(
                  mx,
                  my,
                  mvx,
                  mvy,
                  52,
                  12,
                  Math.max(26, vRel * 0.95),
                  ['#fef08a', '#fb923c', '#f43f5e', a.color, b.color],
                  2.2,
                  5.0,
                  1.5,
                  3.8
                );
                pendingStellarEvents.push({
                  outcome: 'HYPERVELOCITY_DISRUPTION',
                  title: `HYPERVELOCITY DISRUPTION · ${nameA} × ${nameB}`,
                  detail: fullDisruption
                    ? `Impact (${(vRel / vEsc).toFixed(1)}× v_esc) exceeded binding energy — both stars shredded into plasma`
                    : `High-energy grazing impact (${(vRel / vEsc).toFixed(1)}× v_esc) stripped envelopes into plasma ejecta`,
                  accentColor: 'amber',
                });
              } else {
                // 3. Blue Straggler Coalescence / Luminous Red Nova
                const mergedMass = totalMass * 0.94;
                const mergedRadius = Math.min(
                  42,
                  Math.cbrt(a.radius * a.radius * a.radius + b.radius * b.radius * b.radius) * 0.92
                );
                const isBlueSupergiant = mergedMass >= 36;
                updatedStars[i] = {
                  ...a,
                  name: `Blue Straggler`,
                  presetKey: isBlueSupergiant ? 'RIGEL' : 'SIRIUS',
                  mass: mergedMass,
                  radius: mergedRadius,
                  color: isBlueSupergiant ? '#60a5fa' : '#bae6fd',
                  pos: { x: mx, y: my },
                  vel: { x: mvx, y: mvy },
                };
                removedStarIds.add(b.id);
                nextStarMap.set(a.id, { x: mx, y: my, mass: mergedMass, softening: 18 });
                nextStarMap.delete(b.id);

                stellarEventsRef.current.push({
                  x: mx,
                  y: my,
                  vx: mvx,
                  vy: mvy,
                  startTime: nowSec,
                  duration: 4.2,
                  maxRadius: Math.max(190, sumR * 4.8),
                  outcome: 'BLUE_STRAGGLER',
                  primaryColor: '#93c5fd',
                  secondaryColor: '#fb923c',
                });
                spawnEjectaBurst(
                  mx,
                  my,
                  mvx,
                  mvy,
                  38,
                  5,
                  18,
                  ['#e0f2fe', '#93c5fd', '#fdba74', '#f97316'],
                  2.4,
                  4.8,
                  1.4,
                  3.2
                );
                pendingStellarEvents.push({
                  outcome: 'BLUE_STRAGGLER',
                  title: `LUMINOUS RED NOVA · Blue Straggler Formed`,
                  detail: `${nameA} + ${nameB} coalesced (${mergedMass.toFixed(1)} M☉) — fresh core hydrogen reignited hotter blue surface`,
                  accentColor: 'blue',
                });
              }
              break;
            } else if (dist < rocheDist && dist > 1) {
              // PRE-COLLISION ROCHE LOBE OVERFLOW & TIDAL DISSIPATION
              const nx = dx / dist;
              const ny = dy / dist;
              // Gently damp relative radial velocity via tidal friction so close binaries inspiral naturally
              const rvx = b.vel.x - a.vel.x;
              const rvy = b.vel.y - a.vel.y;
              const radialSpeed = rvx * nx + rvy * ny;
              const proximity = 1 - (dist - contactDist) / Math.max(1, rocheDist - contactDist);
              const damp = 1 - Math.min(0.06, 0.028 * proximity * subDt * 60);
              const deltaRadial = radialSpeed * (1 - damp);
              const totalM = a.mass + b.mass;
              const fracA = b.mass / totalM;
              const fracB = a.mass / totalM;

              a.vel = {
                x: a.vel.x + nx * deltaRadial * fracA,
                y: a.vel.y + ny * deltaRadial * fracA,
              };
              b.vel = {
                x: b.vel.x - nx * deltaRadial * fracB,
                y: b.vel.y - ny * deltaRadial * fracB,
              };

              // Mass transfer from the star with lower surface gravity (higher R / M^0.35) to its companion
              const fillA = a.radius / Math.pow(Math.max(1, a.mass), 0.35);
              const fillB = b.radius / Math.pow(Math.max(1, b.mass), 0.35);
              const donor = fillA >= fillB ? a : b;
              const accretor = fillA >= fillB ? b : a;
              const transferRate = 0.09 * proximity * subDt;
              const dm = Math.min(donor.mass * transferRate, Math.max(0, donor.mass - 4.5));
              if (dm > 0.0005) {
                const newAccMass = accretor.mass + dm;
                // Momentum conservation during mass transfer
                accretor.vel = {
                  x: (accretor.vel.x * accretor.mass + donor.vel.x * dm) / newAccMass,
                  y: (accretor.vel.y * accretor.mass + donor.vel.y * dm) / newAccMass,
                };
                donor.mass -= dm;
                accretor.mass = newAccMass;
                donor.radius = Math.max(9, donor.radius * Math.pow(donor.mass / (donor.mass + dm), 0.22));
                accretor.radius = Math.min(54, accretor.radius * Math.pow(newAccMass / (newAccMass - dm), 0.16));
                nextStarMap.set(a.id, { x: a.pos.x, y: a.pos.y, mass: a.mass, softening: 18 });
                nextStarMap.set(b.id, { x: b.pos.x, y: b.pos.y, mass: b.mass, softening: 18 });
              }
            }
          }
        }

        // Pairwise Exotic Compact Object Collisions: Pulsar+Pulsar -> Kilonova (GW170817) & White Dwarf+White Dwarf -> Type Ia Supernova
        for (let i = 0; i < updatedStars.length; i++) {
          const a = updatedStars[i];
          if (
            (a.type !== CelestialType.PULSAR && a.type !== CelestialType.WHITE_DWARF) ||
            a.mass <= 0 ||
            removedStarIds.has(a.id)
          ) {
            continue;
          }
          for (let j = i + 1; j < updatedStars.length; j++) {
            const b = updatedStars[j];
            if (b.type !== a.type || b.mass <= 0 || removedStarIds.has(b.id)) continue;
            const d = Math.hypot(b.pos.x - a.pos.x, b.pos.y - a.pos.y);
            const sumR = a.radius + b.radius;
            if (d >= sumR * 1.15) continue;

            const totalMass = a.mass + b.mass;
            const mx = (a.pos.x * a.mass + b.pos.x * b.mass) / totalMass;
            const my = (a.pos.y * a.mass + b.pos.y * b.mass) / totalMass;
            const mvx = (a.vel.x * a.mass + b.vel.x * b.mass) / totalMass;
            const mvy = (a.vel.y * a.mass + b.vel.y * b.mass) / totalMass;

            if (a.type === CelestialType.PULSAR) {
              // Binary Neutron Star Merger -> KILONOVA (GW170817-class) + Stellar-Mass Black Hole
              const bhMass = Math.max(8, Math.min(20, totalMass * 0.45));
              updatedStars[i] = {
                ...a,
                type: CelestialType.BLACK_HOLE,
                name: 'Kilonova Remnant BH',
                presetKey: undefined,
                mass: bhMass,
                radius: Math.max(12, getSchwarzschildRadius(bhMass)),
                color: '#38bdf8',
                pos: { x: mx, y: my },
                vel: { x: mvx, y: mvy },
              };
              removedStarIds.add(b.id);
              nextStarMap.delete(a.id);
              nextStarMap.delete(b.id);
              nextBhMap.set(a.id, { x: mx, y: my, mass: bhMass, softening: 40 });

              stellarEventsRef.current.push({
                x: mx,
                y: my,
                vx: mvx,
                vy: mvy,
                startTime: nowSec,
                duration: 5.8,
                maxRadius: Math.max(300, sumR * 12),
                outcome: 'KILONOVA',
                primaryColor: '#38bdf8',
                secondaryColor: '#f59e0b',
              });
              gwRipplesRef.current.push({
                x: mx,
                y: my,
                startTime: nowSec,
                maxRadius: Math.max(460, sumR * 18),
                color: '#22d3ee',
              });
              spawnEjectaBurst(
                mx,
                my,
                mvx,
                mvy,
                72,
                10,
                38,
                ['#ffffff', '#38bdf8', '#c084fc', '#fbbf24', '#f97316', '#f43f5e'],
                3.0,
                6.5,
                1.6,
                4.2
              );
              pendingStellarEvents.push({
                outcome: 'KILONOVA',
                title: `KILONOVA MERGER (GW170817-CLASS) · ${a.name || 'Pulsar'} + ${b.name || 'Pulsar'}`,
                detail: `Binary neutron star merger forged r-process heavy elements (gold/platinum), emitted a GW chirp & collapsed into a ${bhMass.toFixed(1)} M☉ Black Hole`,
                accentColor: 'cyan',
              });
              break;
            } else {
              // Binary White Dwarf Merger -> Type Ia Thermonuclear Supernova (Complete Disruption)
              removedStarIds.add(a.id);
              removedStarIds.add(b.id);
              nextStarMap.delete(a.id);
              nextStarMap.delete(b.id);

              stellarEventsRef.current.push({
                x: mx,
                y: my,
                vx: mvx,
                vy: mvy,
                startTime: nowSec,
                duration: 5.0,
                maxRadius: Math.max(280, sumR * 13),
                outcome: 'TYPE_IA_SUPERNOVA',
                primaryColor: '#e0f2fe',
                secondaryColor: '#fb923c',
              });
              spawnEjectaBurst(
                mx,
                my,
                mvx,
                mvy,
                64,
                12,
                36,
                ['#ffffff', '#bae6fd', '#fde047', '#fb923c'],
                2.8,
                5.6,
                1.5,
                3.8
              );
              pendingStellarEvents.push({
                outcome: 'TYPE_IA_SUPERNOVA',
                title: `TYPE Ia THERMONUCLEAR SUPERNOVA · Chandrasekhar Limit Exceeded`,
                detail: `Binary white dwarf merger detonated completely with zero central remnant — standard candle luminosity peak`,
                accentColor: 'amber',
              });
              break;
            }
          }
        }

        const starsAfter = Array.from(nextStarMap.entries()).map(([id, s]) => ({ id, ...s }));
        const bhsFinal = Array.from(nextBhMap.entries()).map(([id, b]) => ({ id, ...b }));
        const allAttractorsBefore = [...secondaryBhsBefore, ...starsBefore];
        const allAttractorsAfter = [...bhsFinal, ...starsAfter];

        // Advect active supernova/nova ejecta particles under central black hole gravity
        if (ejectaParticlesRef.current.length > 0) {
          const nextParticles: StellarEjectaParticle[] = [];
          for (let k = 0; k < ejectaParticlesRef.current.length; k++) {
            const p = ejectaParticlesRef.current[k];
            if (nowSec - p.birthTime >= p.life) continue;
            const r2 = p.x * p.x + p.y * p.y;
            const r = Math.sqrt(r2);
            if (r < rs * 1.02) continue;
            const invR3 = 1 / Math.max(1, r2 * r);
            p.vx += -bhMu * p.x * invR3 * subDt;
            p.vy += -bhMu * p.y * invR3 * subDt;
            p.x += p.vx * subDt;
            p.y += p.vy * subDt;
            nextParticles.push(p);
          }
          ejectaParticlesRef.current = nextParticles;
        }

        return updatedStars
          .map(obj => {
            if (removedStarIds.has(obj.id)) {
              return { ...obj, type: CelestialType.GAS_CLOUD, radius: 0, mass: 0 };
            }
            if (
              isMassiveAttractorType(obj.type) ||
              obj.type === CelestialType.BLACK_HOLE ||
              obj.mass <= 0
            ) {
              return obj;
            }
            const dist = Math.hypot(obj.pos.x, obj.pos.y);
            if (dist < rs) {
              return { ...obj, type: CelestialType.GAS_CLOUD, radius: 0, mass: 0 };
            }
            for (const bh of bhsFinal) {
              if (Math.hypot(obj.pos.x - bh.x, obj.pos.y - bh.y) < getSchwarzschildRadius(bh.mass)) {
                return { ...obj, type: CelestialType.GAS_CLOUD, radius: 0, mass: 0 };
              }
            }

            const dt = cfg.enableTimeDilation
              ? subDt * getTimeDilationFactor(dist, rs)
              : subDt;

            const { ax: ax1, ay: ay1 } = computeAcc(obj.pos.x, obj.pos.y, allAttractorsBefore, obj.id);
            const newPos = {
              x: obj.pos.x + obj.vel.x * dt + 0.5 * ax1 * dt * dt,
              y: obj.pos.y + obj.vel.y * dt + 0.5 * ay1 * dt * dt,
            };
            if (Math.hypot(newPos.x, newPos.y) < rs) {
              return { ...obj, type: CelestialType.GAS_CLOUD, radius: 0, mass: 0 };
            }
            const { ax: ax2, ay: ay2 } = computeAcc(newPos.x, newPos.y, allAttractorsAfter, obj.id);
            const newVel = {
              x: obj.vel.x + 0.5 * (ax1 + ax2) * dt,
              y: obj.vel.y + 0.5 * (ay1 + ay2) * dt,
            };
            if (recordTrail) trailPoolRef.current.push(obj.id, obj.pos.x, obj.pos.y);
            return { ...obj, pos: newPos, vel: newVel };
          })
          .filter(o => o.mass > 0);
      };

      const midState = stepOnce(simObjectsRef.current, baseDt * 0.5, false);
      simObjectsRef.current = stepOnce(midState, baseDt * 0.5, true);

      if (pendingCentralMergers.length > 0 && onBlackHoleMerger) {
        pendingCentralMergers.forEach(m => onBlackHoleMerger(m.addedMass, m.name));
      }
      if (pendingStellarEvents.length > 0 && onStellarCollision) {
        pendingStellarEvents.forEach(ev => onStellarCollision(ev));
      }
    },
    [onBlackHoleMerger, onStellarCollision]
  );

  const renderFrame = useCallback(
    (nowSec: number, frameDt: number) => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const cfg = configRef.current;
      const vp = viewportRef.current;
      const simObjects = simObjectsRef.current;
      const selId = selectedIdRef.current;
      const quality = resolvedQualityRef.current;

      const maxDpr = quality === 'high' ? 2.0 : quality === 'balanced' ? 1.5 : 1.25;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      const w = container.clientWidth;
      const h = container.clientHeight;
      const targetW = Math.floor(w * dpr);
      const targetH = Math.floor(h * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      const cx = w / 2;
      const cy = h / 2;
      if (!cfg.isPaused) {
        galaxyRotationAccumulator.current += frameDt * cfg.galaxyRotationSpeed * 0.2;
        diskAngleRef.current += frameDt * cfg.timeScale * 0.85;
        if (cfg.activeGalaxyId === 'milky_way') {
          milkyWayTimeRef.current += frameDt * cfg.timeScale;
        }
      }

      const cos = Math.cos(vp.rotation);
      const sin = Math.sin(vp.rotation);

      const toScreen = (v: Vector2) => {
        const rx = v.x + vp.offset.x;
        const ry = v.y + vp.offset.y;
        const rotX = rx * cos - ry * sin;
        const rotY = rx * sin + ry * cos;
        return { x: cx + rotX * vp.zoom, y: cy + rotY * vp.zoom };
      };

      ctx.fillStyle = COLORS.background;
      ctx.fillRect(0, 0, w, h);

      const rs = getSchwarzschildRadius(cfg.blackHoleMass);
      const photonR = getPhotonSphereRadius(rs);
      const iscoR = getIscoRadius(rs);
      const screenCenter = toScreen({ x: 0, y: 0 });

      // Fast world-space viewport cull bounds (saves 70-95% star lensing math when zoomed in!)
      const diagHalf = Math.hypot(w, h) / (2 * vp.zoom);
      const einsteinPad = cfg.showLensing ? Math.sqrt(2.2 * G * cfg.blackHoleMass) * 2.5 : 40;
      const worldCenterX = -vp.offset.x;
      const worldCenterY = -vp.offset.y;
      const cullRadiusX = diagHalf + einsteinPad;
      const cullRadiusY = diagHalf + einsteinPad;

      // 1. Scientific OBAFGKM Starfield (Photographic PSF) & Hubble-Classified Deep-Sky Galaxies
      const exposure = cfg.deepSkyExposure ?? 1.15;
      const catalog = deepSkyRef.current;

      if (catalog) {
        const drawSpectralStar = (pos: Vector2, mag: number, star: SpectralStar) => {
          const screenPos = toScreen(pos);
          const margin = star.hasSpikes ? 28 : 10;
          if (
            screenPos.x < -margin ||
            screenPos.x > w + margin ||
            screenPos.y < -margin ||
            screenPos.y > h + margin
          ) {
            return;
          }
          const twinkle =
            Math.sin(nowSec * star.twinkleSpeed + star.twinklePhase) * 0.05 +
            Math.sin(nowSec * star.twinkleSpeed * 1.9 + star.twinklePhase) * 0.025;
          const magBoost = Math.sqrt(Math.max(0.25, mag));
          const alpha = Math.max(
            0.1,
            Math.min(1.0, star.baseAlpha * exposure * magBoost + twinkle)
          );
          const coreR = Math.max(
            0.45,
            Math.min(2.6, star.coreRadius * Math.pow(vp.zoom, 0.18) * Math.min(1.45, magBoost))
          );

          const sprite = catalog.starSprites[star.spectralClass];
          const drawSize = coreR * 6.4;
          ctx.globalAlpha = alpha;
          ctx.drawImage(
            sprite,
            screenPos.x - drawSize / 2,
            screenPos.y - drawSize / 2,
            drawSize,
            drawSize
          );

          if (star.hasSpikes && alpha > 0.55) {
            const [r, g, b] = star.rgb;
            const spikeLen = coreR * 7.5 * Math.min(1.3, exposure);
            const hGrad = ctx.createLinearGradient(
              screenPos.x - spikeLen,
              screenPos.y,
              screenPos.x + spikeLen,
              screenPos.y
            );
            hGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0)`);
            hGrad.addColorStop(0.5, `rgba(255, 255, 255, ${Math.min(0.65, alpha * 0.55)})`);
            hGrad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

            const vGrad = ctx.createLinearGradient(
              screenPos.x,
              screenPos.y - spikeLen,
              screenPos.x,
              screenPos.y + spikeLen
            );
            vGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0)`);
            vGrad.addColorStop(0.5, `rgba(255, 255, 255, ${Math.min(0.65, alpha * 0.55)})`);
            vGrad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

            ctx.globalAlpha = 1.0;
            ctx.lineWidth = 0.65;
            ctx.strokeStyle = hGrad;
            ctx.beginPath();
            ctx.moveTo(screenPos.x - spikeLen, screenPos.y);
            ctx.lineTo(screenPos.x + spikeLen, screenPos.y);
            ctx.stroke();

            ctx.strokeStyle = vGrad;
            ctx.beginPath();
            ctx.moveTo(screenPos.x, screenPos.y - spikeLen);
            ctx.lineTo(screenPos.x, screenPos.y + spikeLen);
            ctx.stroke();
          }
        };

        const useLensing = cfg.showLensing && cfg.activeGalaxyId === null;
        const renderSecondaryStars = useLensing && quality !== 'performance';
        for (let i = 0; i < catalog.stars.length; i++) {
          const star = catalog.stars[i];
          // Fast world-bounds reject before expensive lensing square roots
          if (
            Math.abs(star.pos.x - worldCenterX) > cullRadiusX ||
            Math.abs(star.pos.y - worldCenterY) > cullRadiusY
          ) {
            continue;
          }
          const lensing = calculateLensing(star.pos, cfg.blackHoleMass, useLensing);
          drawSpectralStar(lensing.pos, lensing.mag, star);
          if (renderSecondaryStars && lensing.pos2 && lensing.mag2 > 0.1) {
            drawSpectralStar(lensing.pos2, lensing.mag2, star);
          }
        }
        ctx.globalAlpha = 1.0;

        // Scientific Galaxy Observatory Mode (Milky Way OR Extragalactic Cataloged Galaxies)
        if (cfg.activeGalaxyId !== null) {
          if (cfg.activeGalaxyId === 'milky_way') {
            renderMilkyWayLayer(
              ctx,
              w,
              h,
              vp.zoom,
              milkyWayTimeRef.current,
              cfg.showMilkyWayOverlays,
              cfg.showLabels,
              selectedMwSystemRef.current,
              selectedMwPlanetRef.current,
              selectedNebulaRef.current,
              nebulaSpectralRef.current,
              toScreen
            );
          } else {
            renderExtragalacticLayer(
              ctx,
              SCIENTIFIC_GALAXIES[cfg.activeGalaxyId],
              w,
              h,
              vp.zoom,
              nowSec,
              cfg.showMilkyWayOverlays,
              cfg.showLabels,
              selectedLandmarkRef.current,
              nebulaSpectralRef.current,
              toScreen
            );
          }
          ctx.restore();
          fpsFrameCount.current += 1;
          const nowMsMw = performance.now();
          if (nowMsMw - fpsLastReport.current >= 500) {
            onFpsUpdate?.(
              Math.round((fpsFrameCount.current * 1000) / (nowMsMw - fpsLastReport.current))
            );
            fpsFrameCount.current = 0;
            fpsLastReport.current = nowMsMw;
          }
          return;
        }

        // 1b. Photorealistic Hubble-Classified Galaxies + Deep-Zoom Individual Star Resolution
        const renderGalaxyContinuum = (
          galaxy: DeepSkyGalaxy,
          worldPos: Vector2,
          mag: number,
          isSecondary: boolean
        ) => {
          const sp = toScreen(worldPos);
          const radPx = galaxy.radius * vp.zoom * Math.min(2.0, Math.sqrt(mag));
          if (
            sp.x < -radPx * 1.4 ||
            sp.x > w + radPx * 1.4 ||
            sp.y < -radPx * 1.4 ||
            sp.y > h + radPx * 1.4
          ) {
            return false;
          }

          const zoomSoften =
            vp.zoom > 4.0 ? Math.max(0.42, 1 - (vp.zoom - 4.0) * 0.03) : 1.0;
          const alpha = Math.min(
            0.95,
            (isSecondary ? 0.42 : 0.88) * Math.min(1.35, exposure) * zoomSoften
          );

          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          ctx.globalAlpha = alpha;
          ctx.translate(sp.x, sp.y);

          const distFromBh = Math.hypot(worldPos.x, worldPos.y);
          const shear =
            cfg.showLensing && distFromBh < rs * 10
              ? Math.min(1.85, 1 + (rs * 4.8) / Math.max(distFromBh, rs * 1.4))
              : 1.0;

          if (shear > 1.02) {
            const tangentAngle =
              Math.atan2(sp.y - screenCenter.y, sp.x - screenCenter.x) + Math.PI / 2;
            ctx.rotate(tangentAngle);
            ctx.scale(shear, 1 / Math.sqrt(shear));
            ctx.rotate(galaxy.tiltAngle + vp.rotation - tangentAngle);
          } else {
            ctx.rotate(galaxy.tiltAngle + vp.rotation);
          }

          ctx.scale(1, galaxy.inclination);
          ctx.rotate(galaxyRotationAccumulator.current * galaxy.rotationDir);
          ctx.drawImage(galaxy.texture, -radPx, -radPx, radPx * 2, radPx * 2);
          ctx.restore();
          return true;
        };

        for (let gIdx = 0; gIdx < catalog.galaxies.length; gIdx++) {
          const galaxy = catalog.galaxies[gIdx];
          const centerLens = calculateLensing(galaxy.center, cfg.blackHoleMass, cfg.showLensing);
          const primaryVisible = renderGalaxyContinuum(
            galaxy,
            centerLens.pos,
            centerLens.mag,
            false
          );

          if (cfg.showLensing && centerLens.pos2 && centerLens.mag2 > 0.14) {
            renderGalaxyContinuum(galaxy, centerLens.pos2, centerLens.mag2, true);
          }

          if (!primaryVisible) continue;

          const galaxyScreenRadius = galaxy.radius * vp.zoom;
          if (galaxyScreenRadius > 140) {
            const resolveProgress = Math.min(1, (galaxyScreenRadius - 140) / 520);
            const maxVisibleMag = 1.6 + resolveProgress * 4.6;

            for (let s = 0; s < galaxy.stars.length; s++) {
              const gStar = galaxy.stars[s];
              if (gStar.magnitude > maxVisibleMag) continue;

              const worldPt = projectGalaxyStar(galaxy, gStar, galaxyRotationAccumulator.current);
              const lensedPt = getLensedPosition(worldPt, cfg.blackHoleMass, cfg.showLensing);
              const sp = toScreen(lensedPt);
              if (sp.x < -8 || sp.x > w + 8 || sp.y < -8 || sp.y > h + 8) continue;

              const fadeIn = Math.min(1, (maxVisibleMag - gStar.magnitude) / 1.1);
              const starAlpha = Math.min(
                0.95,
                gStar.alpha * fadeIn * exposure * (0.4 + resolveProgress * 0.6)
              );
              const starR = Math.max(
                0.45,
                Math.min(2.1, gStar.size * Math.pow(vp.zoom / 3.0, 0.25))
              );
              const [r, g, b] = gStar.rgb;

              if (gStar.isCluster || starR >= 1.1) {
                const haloR = starR * (gStar.isCluster ? 3.8 : 2.6);
                const halo = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, haloR);
                halo.addColorStop(0, `rgba(255, 255, 255, ${starAlpha})`);
                halo.addColorStop(0.35, `rgba(${r}, ${g}, ${b}, ${starAlpha * 0.65})`);
                halo.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
                ctx.fillStyle = halo;
                ctx.beginPath();
                ctx.arc(sp.x, sp.y, haloR, 0, Math.PI * 2);
                ctx.fill();
              } else {
                ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${starAlpha})`;
                ctx.beginPath();
                ctx.arc(sp.x, sp.y, starR, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }

          const centerSp = toScreen(centerLens.pos);
          if (cfg.showLabels && galaxyScreenRadius >= 32 && galaxyScreenRadius < 520) {
            ctx.font = '500 9px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.fillStyle = `rgba(148, 163, 184, ${Math.min(0.55, 0.38 * exposure)})`;
            ctx.fillText(
              galaxy.name,
              centerSp.x + galaxyScreenRadius * 0.45,
              centerSp.y - galaxyScreenRadius * 0.38
            );
          }
        }
      }

      // 2. Spacetime Curvature Grid (adaptive step size for smooth wide-zoom performance)
      if (cfg.showGrid) {
        ctx.strokeStyle = COLORS.grid;
        ctx.lineWidth = 1;
        const gridSize = cfg.gridDensity * (vp.zoom < 0.35 ? 3 : vp.zoom < 0.6 ? 2 : 1);
        const stepSize = quality === 'high' ? 44 : quality === 'balanced' ? 60 : 80;
        const diag = Math.sqrt(w * w + h * h);
        const range = diag / vp.zoom / 2 + 160;
        const minX = -range - vp.offset.x;
        const maxX = range - vp.offset.x;
        const minY = -range - vp.offset.y;
        const maxY = range - vp.offset.y;
        const startX = Math.floor(minX / gridSize) * gridSize;
        const startY = Math.floor(minY / gridSize) * gridSize;
        const dynStep = Math.max(stepSize, range / 28);
        ctx.beginPath();
        for (let x = startX; x <= maxX; x += gridSize) {
          let first = true;
          for (let y = minY; y <= maxY; y += dynStep) {
            const lensedWorld = calculateLensing({ x, y }, cfg.blackHoleMass, cfg.showLensing).pos;
            const sp = toScreen(lensedWorld);
            if (first) {
              ctx.moveTo(sp.x, sp.y);
              first = false;
            } else {
              ctx.lineTo(sp.x, sp.y);
            }
          }
        }
        for (let y = startY; y <= maxY; y += gridSize) {
          let first = true;
          for (let x = minX; x <= maxX; x += dynStep) {
            const lensedWorld = calculateLensing({ x, y }, cfg.blackHoleMass, cfg.showLensing).pos;
            const sp = toScreen(lensedWorld);
            if (first) {
              ctx.moveTo(sp.x, sp.y);
              first = false;
            } else {
              ctx.lineTo(sp.x, sp.y);
            }
          }
        }
        ctx.stroke();
      }

      // 3. Doppler-Beamed Accretion Disk
      const rsPx = rs * vp.zoom;
      const photonPx = photonR * vp.zoom;
      const iscoPx = iscoR * vp.zoom;
      const outerDiskPx = rs * 6.2 * vp.zoom;

      if (cfg.showDopplerDisk) {
        const outerHalo = ctx.createRadialGradient(
          screenCenter.x,
          screenCenter.y,
          rsPx * 1.1,
          screenCenter.x,
          screenCenter.y,
          outerDiskPx
        );
        outerHalo.addColorStop(0, 'rgba(0, 0, 0, 0)');
        outerHalo.addColorStop(0.18, 'rgba(255, 220, 160, 0.42)');
        outerHalo.addColorStop(0.36, 'rgba(249, 115, 22, 0.34)');
        outerHalo.addColorStop(0.65, 'rgba(185, 28, 28, 0.16)');
        outerHalo.addColorStop(1, 'rgba(60, 10, 10, 0)');
        ctx.fillStyle = outerHalo;
        ctx.beginPath();
        ctx.arc(screenCenter.x, screenCenter.y, outerDiskPx, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.translate(screenCenter.x, screenCenter.y);
        ctx.rotate(vp.rotation);

        const dopplerGrad = ctx.createLinearGradient(-outerDiskPx * 0.85, 0, outerDiskPx * 0.85, 0);
        dopplerGrad.addColorStop(0.0, 'rgba(147, 197, 253, 0.35)');
        dopplerGrad.addColorStop(0.35, 'rgba(254, 240, 138, 0.32)');
        dopplerGrad.addColorStop(0.65, 'rgba(234, 88, 12, 0.18)');
        dopplerGrad.addColorStop(1.0, 'rgba(127, 29, 29, 0.08)');

        ctx.fillStyle = dopplerGrad;
        ctx.beginPath();
        ctx.arc(0, 0, outerDiskPx * 0.88, 0, Math.PI * 2);
        ctx.fill();

        accretionFilaments.current.forEach(fil => {
          const rPx = fil.radiusFactor * rsPx;
          if (rPx < photonPx * 1.02) return;
          const startA = fil.angle + diskAngleRef.current * fil.angularSpeed;
          const endA = startA + fil.arcLength;
          const midA = startA + fil.arcLength * 0.5;
          const approachFactor = -Math.cos(midA);
          const dopplerBoost = 0.55 + (approachFactor + 1) * 0.45;

          const heat = Math.max(0, 1 - (fil.radiusFactor - 1.6) / 4.6);
          const rCol = Math.min(255, Math.round(215 + heat * 40));
          const gCol = Math.min(
            255,
            Math.round(85 + heat * 135 + Math.max(0, approachFactor) * 45)
          );
          const bCol = Math.min(
            255,
            Math.round(25 + heat * 95 + Math.max(0, approachFactor) * 110)
          );

          ctx.strokeStyle = `rgba(${rCol}, ${gCol}, ${bCol}, ${Math.min(0.85, fil.alpha * dopplerBoost)})`;
          ctx.lineWidth = Math.max(0.8, fil.width * Math.min(1.6, vp.zoom));
          ctx.beginPath();
          ctx.arc(0, 0, rPx, startA, endA);
          ctx.stroke();
        });

        ctx.restore();
      }

      // 4. Scientific Reference Rings
      if (cfg.showReferenceRings) {
        const drawRefRing = (
          radiusPx: number,
          strokeColor: string,
          label: string,
          dashed: boolean,
          labelAngle: number
        ) => {
          if (radiusPx < 10) return;
          ctx.save();
          ctx.strokeStyle = strokeColor;
          ctx.lineWidth = 1.2;
          if (dashed) ctx.setLineDash([6, 5]);
          ctx.beginPath();
          ctx.arc(screenCenter.x, screenCenter.y, radiusPx, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          if (radiusPx >= 24) {
            const lx = screenCenter.x + Math.cos(labelAngle) * radiusPx;
            const ly = screenCenter.y + Math.sin(labelAngle) * radiusPx;
            ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
            const textW = ctx.measureText(label).width;
            ctx.fillStyle = 'rgba(3, 7, 18, 0.82)';
            ctx.fillRect(lx - 4, ly - 8, textW + 8, 15);
            ctx.fillStyle = strokeColor;
            ctx.fillText(label, lx, ly + 3);
          }
          ctx.restore();
        };

        drawRefRing(iscoPx, COLORS.isco, 'ISCO 3.0 Rs', true, -Math.PI * 0.22);
        drawRefRing(photonPx, COLORS.photonSphere, 'Photon Sphere 1.5 Rs', true, Math.PI * 0.22);
        drawRefRing(rsPx, COLORS.eventHorizon, 'Event Horizon 1.0 Rs', false, -Math.PI * 0.72);
      }

      // 5. Event Horizon Shadow & Crisp Photon Ring
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(screenCenter.x, screenCenter.y, rsPx, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 232, 180, 0.75)';
      ctx.lineWidth = Math.max(1.2, 2.0 * Math.min(vp.zoom, 1.5));
      ctx.shadowBlur = 12;
      ctx.shadowColor = 'rgba(251, 146, 60, 0.85)';
      ctx.beginPath();
      ctx.arc(screenCenter.x, screenCenter.y, rsPx * 1.04, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // 6. Celestial Objects, Gradient Trails, Tidal Stretching & Redshift
      const offscreenBodies: Array<{ obj: CelestialObject; screenPos: Vector2; distRs: number }> = [];

      simObjects.forEach(obj => {
        const dist = Math.hypot(obj.pos.x, obj.pos.y);
        const distRs = dist / rs;
        const { fill: redshiftedColor, redshiftAmount } = computeRedshiftColor(obj.color, dist, rs);

        // Tapered gradient orbital trail read directly from zero-GC Float32Array ring buffer
        ctx.lineCap = 'round';
        let prevTrailSp: Vector2 | null = null;
        trailPoolRef.current.forEachPoint(obj.id, (tx, ty, idx, total) => {
          const spPt = toScreen(getLensedPosition({ x: tx, y: ty }, cfg.blackHoleMass, cfg.showLensing));
          if (prevTrailSp) {
            const progress = idx / total;
            ctx.strokeStyle = obj.color;
            ctx.globalAlpha = progress * progress * 0.65;
            ctx.lineWidth = Math.max(1, (0.8 + progress * 2.2) * Math.min(1.5, vp.zoom));
            ctx.beginPath();
            ctx.moveTo(prevTrailSp.x, prevTrailSp.y);
            ctx.lineTo(spPt.x, spPt.y);
            ctx.stroke();
          }
          prevTrailSp = spPt;
        });
        ctx.globalAlpha = 1.0;

        const lensedPos = getLensedPosition(obj.pos, cfg.blackHoleMass, cfg.showLensing);
        const sp = toScreen(lensedPos);

        const pad = 12;
        if (sp.x < -pad || sp.x > w + pad || sp.y < -pad || sp.y > h + pad) {
          offscreenBodies.push({ obj, screenPos: sp, distRs });
          return;
        }

        if (obj.type === CelestialType.BLACK_HOLE) {
          const bhRsPx = Math.max(10, getSchwarzschildRadius(obj.mass) * vp.zoom);
          const bhDiskPx = bhRsPx * 4.2;

          const diskGrad = ctx.createRadialGradient(sp.x, sp.y, bhRsPx * 1.05, sp.x, sp.y, bhDiskPx);
          diskGrad.addColorStop(0, 'rgba(255, 240, 200, 0.72)');
          diskGrad.addColorStop(0.28, `${obj.color}88`);
          diskGrad.addColorStop(0.65, `${obj.color}28`);
          diskGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          ctx.fillStyle = diskGrad;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, bhDiskPx, 0, Math.PI * 2);
          ctx.fill();

          ctx.translate(sp.x, sp.y);
          ctx.rotate(diskAngleRef.current * 1.8);
          for (let a = 0; a < 4; a++) {
            const rArc = bhRsPx * (1.45 + a * 0.45);
            ctx.strokeStyle = a % 2 === 0 ? `${obj.color}aa` : 'rgba(255, 232, 180, 0.55)';
            ctx.lineWidth = Math.max(1, 1.8 * Math.min(1.4, vp.zoom));
            ctx.beginPath();
            ctx.arc(0, 0, rArc, a * 1.5, a * 1.5 + 1.1);
            ctx.stroke();
          }
          ctx.restore();

          ctx.fillStyle = '#000000';
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, bhRsPx, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = 'rgba(255, 236, 195, 0.9)';
          ctx.lineWidth = Math.max(1.2, 1.8 * Math.min(1.4, vp.zoom));
          ctx.shadowBlur = 10;
          ctx.shadowColor = obj.color;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, bhRsPx * 1.05, 0, Math.PI * 2);
          ctx.stroke();
          ctx.shadowBlur = 0;

          if (cfg.showLabels) {
            const label = obj.name || 'Black Hole';
            const metric = `${distRs.toFixed(1)} Rs · BH`;
            ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif';
            const lx = sp.x + bhRsPx + 10;
            const ly = sp.y - 2;
            ctx.fillStyle = '#f8fafc';
            ctx.fillText(label, lx, ly);
            ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.fillStyle = '#c4b5fd';
            ctx.fillText(metric, lx, ly + 12);
          }

          if (obj.id === selId) {
            const reticleR = bhRsPx + 10 + Math.sin(nowSec * 4) * 1.5;
            ctx.save();
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([5, 4]);
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, reticleR, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
          }
          return;
        }

        // Exotic Cosmic Phenomena Renderer (Quasars, Pulsars/Magnetars, White Dwarfs, HH Protostellar Jets)
        if (
          obj.type === CelestialType.QUASAR ||
          obj.type === CelestialType.PULSAR ||
          obj.type === CelestialType.WHITE_DWARF ||
          obj.type === CelestialType.PROTOSTAR_JET
        ) {
          const exR = getDisplayRadius(obj, vp.zoom, cfg.scaleMode);
          const preset =
            obj.presetKey && obj.presetKey in COSMIC_PHENOMENA_PRESETS
              ? COSMIC_PHENOMENA_PRESETS[obj.presetKey as CosmicPhenomenonKey]
              : null;
          const accent = preset?.accentColor || '#e0f2fe';
          const spinRate = preset?.spinVisualRadPerSec ?? 3.5;

          ctx.save();
          if (obj.type === CelestialType.QUASAR) {
            // 1. Twin collimated relativistic synchrotron jets + moving plasma knots
            const jetLen = Math.max(70, exR * 9.5);
            const jetAngle = -0.58 + vp.rotation;
            ctx.save();
            ctx.translate(sp.x, sp.y);
            ctx.rotate(jetAngle);
            ctx.globalCompositeOperation = 'screen';

            for (const dir of [-1, 1]) {
              const jGrad = ctx.createLinearGradient(0, 0, 0, dir * jetLen);
              jGrad.addColorStop(0, '#ffffff');
              jGrad.addColorStop(0.18, `${obj.color}dd`);
              jGrad.addColorStop(0.65, `${obj.color}44`);
              jGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
              ctx.fillStyle = jGrad;
              ctx.beginPath();
              ctx.moveTo(-exR * 0.2, 0);
              ctx.lineTo(-exR * 0.65, dir * jetLen);
              ctx.lineTo(exR * 0.65, dir * jetLen);
              ctx.lineTo(exR * 0.2, 0);
              ctx.closePath();
              ctx.fill();

              // Moving relativistic synchrotron knots along the jet axis
              for (let k = 0; k < 4; k++) {
                const kt = (nowSec * 0.9 + k * 0.25) % 1;
                const ky = dir * (exR * 1.1 + kt * (jetLen - exR * 1.1));
                const kr = Math.max(1.5, exR * (0.28 - kt * 0.16));
                ctx.fillStyle = `rgba(255, 255, 255, ${(1 - kt) * 0.85})`;
                ctx.beginPath();
                ctx.arc(0, ky, kr, 0, Math.PI * 2);
                ctx.fill();
              }
            }

            // Blazing Eddington accretion disk
            ctx.scale(1, 0.34);
            const qDisk = ctx.createRadialGradient(0, 0, exR * 0.6, 0, 0, exR * 3.8);
            qDisk.addColorStop(0, '#ffffff');
            qDisk.addColorStop(0.28, accent);
            qDisk.addColorStop(0.6, `${obj.color}88`);
            qDisk.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = qDisk;
            ctx.beginPath();
            ctx.arc(0, 0, exR * 3.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            // Central SMBH shadow + blinding photon ring
            ctx.fillStyle = '#000000';
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, exR * 0.62, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.6;
            ctx.stroke();
          } else if (obj.type === CelestialType.PULSAR) {
            // 2. Pulsar / Magnetar: dipole magnetic field loops + sweeping twin lighthouse beams
            const beamAngle = nowSec * spinRate + vp.rotation;
            const beamLen = Math.max(55, exR * 8.5);
            const flareBoost =
              preset?.hasMagnetarFlares && Math.sin(nowSec * 1.7) > 0.92 ? 1.85 : 1.0;

            ctx.save();
            ctx.translate(sp.x, sp.y);
            ctx.rotate(beamAngle);
            ctx.globalCompositeOperation = 'screen';

            // Dipole magnetic field loops
            ctx.strokeStyle = `${obj.color}66`;
            ctx.lineWidth = 1.1;
            for (const side of [-1, 1]) {
              ctx.beginPath();
              ctx.ellipse(side * exR * 1.55, 0, exR * 1.55, exR * 2.1, 0, 0, Math.PI * 2);
              ctx.stroke();
            }

            // Sweeping twin relativistic radio/gamma lighthouse cones
            for (const dir of [-1, 1]) {
              const bGrad = ctx.createLinearGradient(0, 0, 0, dir * beamLen * flareBoost);
              bGrad.addColorStop(0, '#ffffff');
              bGrad.addColorStop(0.25, `${obj.color}cc`);
              bGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
              ctx.fillStyle = bGrad;
              ctx.beginPath();
              ctx.moveTo(-exR * 0.16, 0);
              ctx.lineTo(-exR * 1.25, dir * beamLen * flareBoost);
              ctx.lineTo(exR * 1.25, dir * beamLen * flareBoost);
              ctx.lineTo(exR * 0.16, 0);
              ctx.closePath();
              ctx.fill();
            }

            // Magnetar periodic gamma-ray hyperflare ring
            if (flareBoost > 1.2) {
              const fGrad = ctx.createRadialGradient(0, 0, exR * 0.5, 0, 0, exR * 5.2);
              fGrad.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
              fGrad.addColorStop(0.4, `${obj.color}99`);
              fGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
              ctx.fillStyle = fGrad;
              ctx.beginPath();
              ctx.arc(0, 0, exR * 5.2, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();

            // Compact incandescent neutron-star core
            const nGrad = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, exR * 1.4);
            nGrad.addColorStop(0, '#ffffff');
            nGrad.addColorStop(0.45, accent);
            nGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = nGrad;
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, exR * 1.4, 0, Math.PI * 2);
            ctx.fill();
          } else if (obj.type === CelestialType.WHITE_DWARF) {
            // 3. Electron-degenerate White Dwarf with crisp 4-point diffraction spikes
            ctx.save();
            ctx.globalCompositeOperation = 'screen';
            const wdHalo = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, exR * 3.4);
            wdHalo.addColorStop(0, '#ffffff');
            wdHalo.addColorStop(0.3, '#bae6fd');
            wdHalo.addColorStop(0.65, 'rgba(56, 189, 248, 0.22)');
            wdHalo.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = wdHalo;
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, exR * 3.4, 0, Math.PI * 2);
            ctx.fill();

            const spLen = exR * 3.8;
            ctx.strokeStyle = 'rgba(224, 242, 254, 0.78)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(sp.x - spLen, sp.y);
            ctx.lineTo(sp.x + spLen, sp.y);
            ctx.moveTo(sp.x, sp.y - spLen);
            ctx.lineTo(sp.x, sp.y + spLen);
            ctx.stroke();
            ctx.restore();

            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, exR * 0.75, 0, Math.PI * 2);
            ctx.fill();
          } else {
            // 4. Herbig-Haro Protostellar Bipolar Bow-Shock Outflow (HH 211)
            const hhLen = Math.max(60, exR * 7.2);
            ctx.save();
            ctx.translate(sp.x, sp.y);
            ctx.rotate(0.42 + vp.rotation);
            ctx.globalCompositeOperation = 'screen';
            for (const dir of [-1, 1]) {
              const outGrad = ctx.createLinearGradient(0, 0, dir * hhLen, 0);
              outGrad.addColorStop(0, '#fef08a');
              outGrad.addColorStop(0.35, '#fb7185');
              outGrad.addColorStop(0.78, '#38bdf8');
              outGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
              ctx.strokeStyle = outGrad;
              ctx.lineWidth = Math.max(2, exR * 0.28);
              ctx.beginPath();
              ctx.moveTo(0, 0);
              ctx.lineTo(dir * hhLen, 0);
              ctx.stroke();

              // Symmetric molecular bow-shock arcs at the jet tips
              ctx.strokeStyle = 'rgba(251, 113, 133, 0.75)';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.arc(dir * hhLen * 0.85, 0, exR * 1.15, dir > 0 ? -1.1 : Math.PI - 1.1, dir > 0 ? 1.1 : Math.PI + 1.1);
              ctx.stroke();
            }
            // Dusty circumstellar proto-disk perpendicular to jets
            ctx.fillStyle = '#9a3412';
            ctx.beginPath();
            ctx.ellipse(0, 0, exR * 0.42, exR * 1.5, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fef08a';
            ctx.beginPath();
            ctx.arc(0, 0, exR * 0.48, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
          ctx.restore();

          if (cfg.showLabels) {
            const label = obj.name || obj.type;
            const catTag = preset?.category || obj.type;
            ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif';
            const lx = sp.x + exR + 10;
            const ly = sp.y - 2;
            ctx.fillStyle = '#f8fafc';
            ctx.fillText(label, lx, ly);
            ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.fillStyle = obj.color;
            ctx.fillText(`${distRs.toFixed(1)} Rs · ${catTag}`, lx, ly + 12);
          }

          if (obj.id === selId) {
            const reticleR = exR + 10 + Math.sin(nowSec * 4) * 1.5;
            ctx.save();
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([5, 4]);
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, reticleR, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
          }
          return;
        }

        const displayR = getDisplayRadius(obj, vp.zoom, cfg.scaleMode);
        let stretch = getTidalStretch(dist, rs, obj.radius);
        let radialAngle = Math.atan2(screenCenter.y - sp.y, screenCenter.x - sp.x);
        if (obj.type === CelestialType.STAR) {
          for (let sIdx = 0; sIdx < simObjects.length; sIdx++) {
            const other = simObjects[sIdx];
            if (other.id === obj.id || other.type !== CelestialType.STAR) continue;
            const dStar = Math.hypot(other.pos.x - obj.pos.x, other.pos.y - obj.pos.y);
            const rocheLim = (obj.radius + other.radius) * 2.8;
            if (dStar < rocheLim && dStar > 1) {
              const tComp = Math.max(0, Math.min(1, (rocheLim - dStar) / rocheLim));
              const compStretch = 1 + tComp * tComp * 0.72;
              if (compStretch > stretch) {
                stretch = compStretch;
                const otherSp = toScreen(
                  getLensedPosition(other.pos, cfg.blackHoleMass, cfg.showLensing)
                );
                radialAngle = Math.atan2(otherSp.y - sp.y, otherSp.x - sp.x);
              }
            }
          }
        }
        const texture = getCelestialTexture(obj.type, obj.presetKey);
        const planetMeta =
          obj.type === CelestialType.PLANET &&
          obj.presetKey &&
          obj.presetKey in PLANET_PRESETS
            ? PLANET_PRESETS[obj.presetKey as PlanetPresetKey]
            : null;

        const drawPlanetRingHalf = (half: 'back' | 'front') => {
          if (!planetMeta?.rings) return;
          const { inner, outer, tilt, color, opacity } = planetMeta.rings;
          const isSaturn = obj.presetKey === 'SATURN';
          ctx.save();
          ctx.translate(sp.x, sp.y);
          ctx.rotate(tilt + vp.rotation);
          ctx.scale(1, 0.34);

          const startA = half === 'back' ? Math.PI : 0;
          const endA = half === 'back' ? Math.PI * 2 : Math.PI;

          if (isSaturn) {
            const bands = [
              { r0: inner, r1: inner + 0.16, col: 'rgba(182, 162, 126, 0.32)' },
              { r0: inner + 0.17, r1: inner + 0.56, col: 'rgba(236, 218, 178, 0.85)' },
              { r0: inner + 0.64, r1: outer, col: 'rgba(214, 194, 154, 0.65)' },
            ];
            for (const b of bands) {
              const midR = ((b.r0 + b.r1) / 2) * displayR;
              const lw = Math.max(1, (b.r1 - b.r0) * displayR);
              ctx.strokeStyle = b.col;
              ctx.lineWidth = lw;
              ctx.beginPath();
              ctx.arc(0, 0, midR, startA, endA);
              ctx.stroke();
            }
          } else {
            const midR = ((inner + outer) / 2) * displayR;
            ctx.strokeStyle = color;
            ctx.globalAlpha = opacity;
            ctx.lineWidth = Math.max(0.8, (outer - inner) * displayR * 0.5);
            ctx.beginPath();
            ctx.arc(0, 0, midR, startA, endA);
            ctx.stroke();
          }
          ctx.restore();
        };

        if (obj.type === CelestialType.STAR) {
          const coronaR = displayR * 2.85;
          const coronaGrad = ctx.createRadialGradient(
            sp.x,
            sp.y,
            displayR * 0.72,
            sp.x,
            sp.y,
            coronaR
          );
          coronaGrad.addColorStop(0, redshiftedColor);
          coronaGrad.addColorStop(0.28, `${obj.color}66`);
          coronaGrad.addColorStop(0.62, `${obj.color}1c`);
          coronaGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          ctx.fillStyle = coronaGrad;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, coronaR, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (planetMeta?.atmosphereColor) {
          const atmoR = displayR * 1.42;
          const atmoGrad = ctx.createRadialGradient(
            sp.x,
            sp.y,
            displayR * 0.82,
            sp.x,
            sp.y,
            atmoR
          );
          atmoGrad.addColorStop(0, planetMeta.atmosphereColor);
          atmoGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = atmoGrad;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, atmoR, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const haloGrad = ctx.createRadialGradient(
            sp.x,
            sp.y,
            displayR * 0.3,
            sp.x,
            sp.y,
            displayR * 2.1
          );
          haloGrad.addColorStop(0, redshiftedColor);
          haloGrad.addColorStop(0.5, `${obj.color}33`);
          haloGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = haloGrad;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, displayR * 2.1, 0, Math.PI * 2);
          ctx.fill();
        }

        drawPlanetRingHalf('back');

        ctx.save();
        ctx.translate(sp.x, sp.y);
        ctx.rotate(radialAngle);
        const scaleX = stretch;
        const scaleY = 1 / Math.sqrt(stretch);
        ctx.scale(scaleX, scaleY);

        if (texture) {
          ctx.drawImage(texture, -displayR, -displayR, displayR * 2, displayR * 2);
          if (redshiftAmount > 0.08) {
            ctx.globalCompositeOperation = 'source-atop';
            ctx.fillStyle = `rgba(190, 28, 18, ${Math.min(0.68, redshiftAmount * 0.72)})`;
            ctx.beginPath();
            ctx.arc(0, 0, displayR, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalCompositeOperation = 'source-over';
          }
        } else {
          const bodyGrad = ctx.createRadialGradient(
            displayR * 0.32,
            -displayR * 0.22,
            displayR * 0.1,
            0,
            0,
            displayR
          );
          bodyGrad.addColorStop(0, '#ffffff');
          bodyGrad.addColorStop(0.38, redshiftedColor);
          bodyGrad.addColorStop(1, '#111827');
          ctx.fillStyle = bodyGrad;
          ctx.beginPath();
          ctx.arc(0, 0, displayR, 0, Math.PI * 2);
          ctx.fill();
        }

        if (stretch > 1.25) {
          const streamAlpha = Math.min(0.8, (stretch - 1.25) * 0.55);
          ctx.strokeStyle = `rgba(251, 146, 60, ${streamAlpha})`;
          ctx.lineWidth = Math.max(1, displayR * 0.18);
          ctx.beginPath();
          ctx.moveTo(displayR * 0.8, 0);
          ctx.lineTo(displayR * (1.2 + stretch * 0.75), 0);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-displayR * 0.8, 0);
          ctx.lineTo(-displayR * (1.0 + stretch * 0.45), 0);
          ctx.stroke();
        }
        ctx.restore();

        drawPlanetRingHalf('front');

        if (cfg.showLabels) {
          const label = obj.name || obj.type;
          const metric = `${distRs.toFixed(1)} Rs${stretch > 1.25 ? ' · TIDAL' : ''}`;
          ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif';
          const lx = sp.x + displayR * Math.min(stretch, 1.8) + 8;
          const ly = sp.y - 2;
          ctx.fillStyle = 'rgba(241, 245, 249, 0.92)';
          ctx.fillText(label, lx, ly);
          ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.fillStyle = stretch > 1.25 ? '#fb923c' : 'rgba(148, 163, 184, 0.9)';
          ctx.fillText(metric, lx, ly + 12);
        }

        if (cfg.showVelocityVectors) {
          const vScale = 4.2 * vp.zoom;
          const vRotX = obj.vel.x * cos - obj.vel.y * sin;
          const vRotY = obj.vel.x * sin + obj.vel.y * cos;
          const vx = vRotX * vScale;
          const vy = vRotY * vScale;
          const vLen = Math.hypot(vx, vy);
          if (vLen > 4) {
            const clampedLen = Math.min(vLen, 85);
            const ux = vx / vLen;
            const uy = vy / vLen;
            const ex = sp.x + ux * (displayR + clampedLen);
            const ey = sp.y + uy * (displayR + clampedLen);
            const sx = sp.x + ux * (displayR + 2);
            const sy = sp.y + uy * (displayR + 2);

            ctx.save();
            ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
            ctx.fillStyle = 'rgba(52, 211, 153, 0.9)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(ex, ey);
            ctx.stroke();

            const angle = Math.atan2(ey - sy, ex - sx);
            ctx.beginPath();
            ctx.moveTo(ex, ey);
            ctx.lineTo(ex - 7 * Math.cos(angle - 0.45), ey - 7 * Math.sin(angle - 0.45));
            ctx.lineTo(ex - 7 * Math.cos(angle + 0.45), ey - 7 * Math.sin(angle + 0.45));
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
        }

        if (obj.id === selId) {
          const reticleR = displayR * Math.min(stretch, 1.5) + 9 + Math.sin(nowSec * 4) * 1.5;
          ctx.save();
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, reticleR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
      });

      // 6a. Roche-Lobe Plasma Mass-Transfer Bridges between close binary stars
      const activeStars = simObjects.filter(o => o.type === CelestialType.STAR && o.mass > 0);
      if (activeStars.length >= 2) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (let i = 0; i < activeStars.length; i++) {
          const a = activeStars[i];
          for (let j = i + 1; j < activeStars.length; j++) {
            const b = activeStars[j];
            const dist = Math.hypot(b.pos.x - a.pos.x, b.pos.y - a.pos.y);
            const sumR = a.radius + b.radius;
            const rocheDist = sumR * 2.55;
            if (dist >= rocheDist || dist <= sumR * 0.5) continue;

            const fillA = a.radius / Math.pow(Math.max(1, a.mass), 0.35);
            const fillB = b.radius / Math.pow(Math.max(1, b.mass), 0.35);
            const donor = fillA >= fillB ? a : b;
            const accretor = fillA >= fillB ? b : a;

            const dSp = toScreen(getLensedPosition(donor.pos, cfg.blackHoleMass, cfg.showLensing));
            const aSp = toScreen(getLensedPosition(accretor.pos, cfg.blackHoleMass, cfg.showLensing));
            const sdx = aSp.x - dSp.x;
            const sdy = aSp.y - dSp.y;
            const sDist = Math.hypot(sdx, sdy);
            if (sDist < 6) continue;

            const intensity = Math.max(0.15, Math.min(1, 1 - (dist - sumR * 0.9) / (rocheDist - sumR * 0.9)));
            const midX = (dSp.x + aSp.x) * 0.5;
            const midY = (dSp.y + aSp.y) * 0.5;
            // Coriolis deflection bends the L1 mass-transfer stream subtly along orbital rotation
            const perpX = -sdy / sDist;
            const perpY = sdx / sDist;
            const bend = sDist * 0.16;
            const ctrlX = midX + perpX * bend;
            const ctrlY = midY + perpY * bend;

            const streamGrad = ctx.createLinearGradient(dSp.x, dSp.y, aSp.x, aSp.y);
            streamGrad.addColorStop(0, donor.color);
            streamGrad.addColorStop(0.55, '#fde68a');
            streamGrad.addColorStop(1, '#ffffff');

            ctx.strokeStyle = streamGrad;
            ctx.globalAlpha = 0.28 + intensity * 0.35;
            ctx.lineWidth = Math.max(2.5, (5 + intensity * 7) * Math.min(1.4, vp.zoom));
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(dSp.x, dSp.y);
            ctx.quadraticCurveTo(ctrlX, ctrlY, aSp.x, aSp.y);
            ctx.stroke();

            ctx.globalAlpha = 0.55 + intensity * 0.4;
            ctx.lineWidth = Math.max(1.2, (1.8 + intensity * 2.8) * Math.min(1.4, vp.zoom));
            ctx.beginPath();
            ctx.moveTo(dSp.x, dSp.y);
            ctx.quadraticCurveTo(ctrlX, ctrlY, aSp.x, aSp.y);
            ctx.stroke();

            // Animated plasma knots flowing from donor -> accretor along L1 stream
            for (let k = 0; k < 5; k++) {
              const t = (nowSec * 1.45 + k * 0.2) % 1;
              const inv = 1 - t;
              const kx = inv * inv * dSp.x + 2 * inv * t * ctrlX + t * t * aSp.x;
              const ky = inv * inv * dSp.y + 2 * inv * t * ctrlY + t * t * aSp.y;
              const knotR = Math.max(1.5, (2.2 + intensity * 2.5) * Math.min(1.3, vp.zoom));
              ctx.fillStyle = t > 0.65 ? '#ffffff' : '#fef08a';
              ctx.globalAlpha = Math.sin(t * Math.PI) * (0.5 + intensity * 0.5);
              ctx.beginPath();
              ctx.arc(kx, ky, knotR, 0, Math.PI * 2);
              ctx.fill();
            }

            // Incandescent impact hot-spot on the accretor star
            const accR = getDisplayRadius(accretor, vp.zoom, cfg.scaleMode);
            const impactX = aSp.x - (sdx / sDist) * accR * 0.72;
            const impactY = aSp.y - (sdy / sDist) * accR * 0.72;
            const hotR = Math.max(4, accR * (0.45 + intensity * 0.35));
            const hotGrad = ctx.createRadialGradient(impactX, impactY, 0, impactX, impactY, hotR);
            hotGrad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
            hotGrad.addColorStop(0.4, 'rgba(186, 230, 253, 0.55)');
            hotGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.globalAlpha = 0.65 + intensity * 0.35;
            ctx.fillStyle = hotGrad;
            ctx.beginPath();
            ctx.arc(impactX, impactY, hotR, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      }

      // 6b. Expanding Gravitational-Wave Merger Ringdown Ripples
      if (gwRipplesRef.current.length > 0) {
        gwRipplesRef.current = gwRipplesRef.current.filter(ripple => {
          const age = nowSec - ripple.startTime;
          const duration = 3.2;
          if (age >= duration) return false;
          const progress = age / duration;
          const rSp = toScreen({ x: ripple.x, y: ripple.y });
          ctx.save();
          for (let wave = 0; wave < 3; wave++) {
            const wProg = progress - wave * 0.12;
            if (wProg <= 0 || wProg >= 1) continue;
            const waveR = wProg * ripple.maxRadius * vp.zoom;
            const waveAlpha = (1 - wProg) * (1 - wProg) * (wave === 0 ? 0.75 : 0.45);
            ctx.strokeStyle = wave === 0 ? ripple.color : '#c4b5fd';
            ctx.globalAlpha = waveAlpha;
            ctx.lineWidth = Math.max(1, 3.2 - wProg * 2.2);
            ctx.beginPath();
            ctx.arc(rSp.x, rSp.y, waveR, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
          return true;
        });
      }

      // 6c. Stellar Collision Shockwaves, Luminous Red Novae & Supernova Remnant Nebulae
      if (stellarEventsRef.current.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        stellarEventsRef.current = stellarEventsRef.current.filter(ev => {
          const age = nowSec - ev.startTime;
          if (age >= ev.duration) return false;
          const p = age / ev.duration;
          const easeOut = 1 - Math.pow(1 - p, 2.4);
          // Drift smoothly with the binary's center-of-mass velocity
          const worldX = ev.x + ev.vx * age * 0.45;
          const worldY = ev.y + ev.vy * age * 0.45;
          const eSp = toScreen({ x: worldX, y: worldY });
          const curR = Math.max(8, easeOut * ev.maxRadius * vp.zoom);

          // 1. Initial blinding core flash
          if (p < 0.25) {
            const flashAlpha = Math.pow(1 - p / 0.25, 1.6);
            const flashR = Math.max(18, curR * 1.15);
            const flashGrad = ctx.createRadialGradient(eSp.x, eSp.y, 0, eSp.x, eSp.y, flashR);
            flashGrad.addColorStop(0, `rgba(255, 255, 255, ${flashAlpha})`);
            flashGrad.addColorStop(0.35, ev.primaryColor);
            flashGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.globalAlpha = flashAlpha;
            ctx.fillStyle = flashGrad;
            ctx.beginPath();
            ctx.arc(eSp.x, eSp.y, flashR, 0, Math.PI * 2);
            ctx.fill();
          }

          // 2. Expanding ionized nebula / supernova remnant shell
          const nebulaAlpha = (1 - p) * (1 - p) * (ev.outcome === 'SUPERNOVA_BH' ? 0.65 : 0.48);
          const nebGrad = ctx.createRadialGradient(eSp.x, eSp.y, curR * 0.25, eSp.x, eSp.y, curR);
          nebGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
          nebGrad.addColorStop(0.55, ev.secondaryColor);
          nebGrad.addColorStop(0.82, ev.primaryColor);
          nebGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.globalAlpha = nebulaAlpha;
          ctx.fillStyle = nebGrad;
          ctx.beginPath();
          ctx.arc(eSp.x, eSp.y, curR, 0, Math.PI * 2);
          ctx.fill();

          // 3. Forward & reverse shockwave rings
          const ringAlpha = (1 - p) * 0.85;
          ctx.globalAlpha = ringAlpha;
          ctx.strokeStyle = ev.primaryColor;
          ctx.lineWidth = Math.max(1.2, (4.5 - p * 3.5) * Math.min(1.4, vp.zoom));
          ctx.beginPath();
          ctx.arc(eSp.x, eSp.y, curR, 0, Math.PI * 2);
          ctx.stroke();

          ctx.globalAlpha = ringAlpha * 0.55;
          ctx.strokeStyle = ev.secondaryColor;
          ctx.lineWidth = Math.max(1, (2.6 - p * 1.8) * Math.min(1.4, vp.zoom));
          ctx.beginPath();
          ctx.arc(eSp.x, eSp.y, curR * 0.74, 0, Math.PI * 2);
          ctx.stroke();

          return true;
        });
        ctx.restore();
      }

      // 6d. Gravity-Advected Supernova & Nova Ejecta Plasma Particles
      if (ejectaParticlesRef.current.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (let k = 0; k < ejectaParticlesRef.current.length; k++) {
          const pt = ejectaParticlesRef.current[k];
          const age = nowSec - pt.birthTime;
          if (age >= pt.life) continue;
          const alpha = Math.pow(1 - age / pt.life, 1.4);
          const pSp = toScreen({ x: pt.x, y: pt.y });
          if (pSp.x < -12 || pSp.x > w + 12 || pSp.y < -12 || pSp.y > h + 12) continue;
          const pr = Math.max(1.0, pt.size * Math.min(1.6, Math.max(0.45, vp.zoom)));
          ctx.globalAlpha = alpha * 0.9;
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(pSp.x, pSp.y, pr, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 7. Off-Screen Directional Edge Indicators
      offscreenBodies.forEach(({ obj, screenPos, distRs }) => {
        const margin = 34;
        const dx = screenPos.x - cx;
        const dy = screenPos.y - cy;
        const angle = Math.atan2(dy, dx);
        const halfW = w / 2 - margin;
        const halfH = h / 2 - margin;
        const scale = Math.min(
          Math.abs(halfW / (Math.cos(angle) || 0.0001)),
          Math.abs(halfH / (Math.sin(angle) || 0.0001))
        );
        const ex = cx + Math.cos(angle) * scale;
        const ey = cy + Math.sin(angle) * scale;

        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(angle);
        ctx.fillStyle = obj.color;
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(-5, -6);
        ctx.lineTo(-2, 0);
        ctx.lineTo(-5, 6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        const tag = `${obj.name || obj.type} (${distRs.toFixed(0)} Rs)`;
        ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
        const tw = ctx.measureText(tag).width;
        const tx = Math.max(12, Math.min(w - tw - 20, ex - tw / 2));
        const ty = ey > h / 2 ? ey - 14 : ey + 20;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(tx - 5, ty - 10, tw + 10, 15);
        ctx.strokeStyle = `${obj.color}88`;
        ctx.lineWidth = 1;
        ctx.strokeRect(tx - 5, ty - 10, tw + 10, 15);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillText(tag, tx, ty + 1);
      });

      // 8. Interactive Click-and-Drag Orbit / Slingshot Trajectory Preview
      const activeLaunch = dragLaunchRef.current;
      if (activeLaunch) {
        const { startWorld, velocity, prediction } = activeLaunch;
        const startSp = toScreen(startWorld);
        const outcomeColor =
          prediction.outcome === 'capture'
            ? '#fb7185'
            : prediction.outcome === 'escape'
              ? '#34d399'
              : '#38bdf8';

        if (prediction.points.length > 1) {
          ctx.save();
          ctx.strokeStyle = outcomeColor;
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          prediction.points.forEach((pt, idx) => {
            const sp = toScreen(pt);
            if (idx === 0) ctx.moveTo(sp.x, sp.y);
            else ctx.lineTo(sp.x, sp.y);
          });
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }

        if (prediction.periapsis) {
          const periSp = toScreen(prediction.periapsis.pos);
          ctx.save();
          ctx.strokeStyle = '#fbbf24';
          ctx.fillStyle = '#fbbf24';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(periSp.x, periSp.y, 5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
          const periLabel = `Periapsis q = ${prediction.periapsis.distRs.toFixed(2)} Rs`;
          ctx.fillStyle = 'rgba(3, 7, 18, 0.85)';
          ctx.fillRect(periSp.x + 8, periSp.y - 8, ctx.measureText(periLabel).width + 8, 16);
          ctx.fillStyle = '#fde68a';
          ctx.fillText(periLabel, periSp.x + 12, periSp.y + 3);
          ctx.restore();
        }

        const endSp = toScreen(activeLaunch.currentWorld);
        const launchingSystem =
          cfg.launchBodyType in PLANETARY_SYSTEM_PRESETS
            ? PLANETARY_SYSTEM_PRESETS[cfg.launchBodyType as PlanetarySystemKey]
            : null;
        const launchingBh =
          cfg.launchBodyType === 'BLACK_HOLE'
            ? BLACK_HOLE_PRESETS[cfg.launchBlackHoleKey]
            : null;

        ctx.save();
        if (launchingSystem) {
          const outerR =
            launchingSystem.planets[launchingSystem.planets.length - 1].orbitRadius * vp.zoom;
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
          ctx.lineWidth = 1.2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.arc(startSp.x, startSp.y, outerR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (launchingBh) {
          const bhPreviewR = Math.max(10, getSchwarzschildRadius(launchingBh.simMass) * vp.zoom);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
          ctx.beginPath();
          ctx.arc(startSp.x, startSp.y, bhPreviewR, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = launchingBh.diskColor;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }

        ctx.fillStyle = outcomeColor;
        ctx.beginPath();
        ctx.arc(startSp.x, startSp.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(startSp.x, startSp.y);
        ctx.lineTo(endSp.x, endSp.y);
        ctx.stroke();

        const vAngle = Math.atan2(endSp.y - startSp.y, endSp.x - startSp.x);
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.moveTo(endSp.x, endSp.y);
        ctx.lineTo(endSp.x - 10 * Math.cos(vAngle - 0.4), endSp.y - 10 * Math.sin(vAngle - 0.4));
        ctx.lineTo(endSp.x - 10 * Math.cos(vAngle + 0.4), endSp.y - 10 * Math.sin(vAngle + 0.4));
        ctx.closePath();
        ctx.fill();

        const speed = Math.hypot(velocity.x, velocity.y);
        const speedPctC = Math.min(99.9, (speed / C) * 100);
        const outcomeText =
          prediction.outcome === 'capture'
            ? 'CAPTURE'
            : prediction.outcome === 'escape'
              ? 'SLINGSHOT / ESCAPE'
              : 'BOUND ORBIT';
        const prefix = launchingSystem
          ? `${launchingSystem.label.toUpperCase()} · `
          : launchingBh
            ? `${launchingBh.label.toUpperCase()} · `
            : '';
        const badge = `${prefix}${outcomeText} · v = ${speedPctC.toFixed(1)}% c`;
        ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
        const bw = ctx.measureText(badge).width + 14;
        ctx.fillStyle = 'rgba(2, 6, 23, 0.9)';
        ctx.fillRect(endSp.x + 12, endSp.y - 12, bw, 22);
        ctx.strokeStyle = outcomeColor;
        ctx.lineWidth = 1;
        ctx.strokeRect(endSp.x + 12, endSp.y - 12, bw, 22);
        ctx.fillStyle = outcomeColor;
        ctx.fillText(badge, endSp.x + 19, endSp.y + 3);
        ctx.restore();
      }

      ctx.restore();

      // Rolling FPS & Adaptive Quality Scaling (~2 Hz)
      fpsFrameCount.current += 1;
      const nowMs = performance.now();
      if (nowMs - fpsLastReport.current >= 500) {
        const measuredFps = Math.round(
          (fpsFrameCount.current * 1000) / (nowMs - fpsLastReport.current)
        );
        onFpsUpdate?.(measuredFps);
        fpsFrameCount.current = 0;
        fpsLastReport.current = nowMs;

        if (cfg.qualityTier === 'auto') {
          if (measuredFps < 42) {
            lowFpsStreakRef.current += 1;
            highFpsStreakRef.current = 0;
            if (lowFpsStreakRef.current >= 3) {
              const cur = resolvedQualityRef.current;
              const next = cur === 'high' ? 'balanced' : 'performance';
              if (next !== cur) {
                resolvedQualityRef.current = next;
                onQualityUpdate?.(next);
              }
              lowFpsStreakRef.current = 0;
            }
          } else if (measuredFps >= 54) {
            highFpsStreakRef.current += 1;
            lowFpsStreakRef.current = 0;
            if (highFpsStreakRef.current >= 6) {
              const cur = resolvedQualityRef.current;
              const next = cur === 'performance' ? 'balanced' : 'high';
              if (next !== cur) {
                resolvedQualityRef.current = next;
                onQualityUpdate?.(next);
              }
              highFpsStreakRef.current = 0;
            }
          } else {
            lowFpsStreakRef.current = 0;
          }
        }
      }
    },
    [onFpsUpdate, onQualityUpdate]
  );

  // Single persistent requestAnimationFrame loop with fixed-timestep physics & 10 Hz HUD sync
  useEffect(() => {
    const FIXED_STEP = 1 / 60;

    const loop = (nowMs: number) => {
      if (!isTabHiddenRef.current) {
        const nowSec = nowMs / 1000;
        if (lastFrameTimeRef.current === 0) lastFrameTimeRef.current = nowSec;
        const frameDt = Math.min(0.05, Math.max(0, nowSec - lastFrameTimeRef.current));
        lastFrameTimeRef.current = nowSec;

        physicsAccumulatorRef.current += frameDt;
        let steps = 0;
        while (physicsAccumulatorRef.current >= FIXED_STEP && steps < 3) {
          stepSimulationFixed(FIXED_STEP);
          physicsAccumulatorRef.current -= FIXED_STEP;
          steps += 1;
        }

        // Smooth camera tracking of selected body directly on live simulation positions
        if (isTrackingRef.current && selectedIdRef.current) {
          const target = simObjectsRef.current.find(o => o.id === selectedIdRef.current);
          if (target) {
            const curVp = viewportRef.current;
            const dx = -target.pos.x - curVp.offset.x;
            const dy = -target.pos.y - curVp.offset.y;
            if (Math.hypot(dx, dy) > 0.35) {
              const nextVp = {
                ...curVp,
                offset: {
                  x: curVp.offset.x + dx * 0.16,
                  y: curVp.offset.y + dy * 0.16,
                },
              };
              viewportRef.current = nextVp;
              setViewport(nextVp);
            }
          }
        }

        renderFrame(nowSec, frameDt);

        // Throttled 10 Hz telemetry snapshot to React HUD (BodyInspector & TopTelemetryBar)
        if (nowMs - lastTelemetrySyncRef.current >= 100) {
          lastTelemetrySyncRef.current = nowMs;
          setObjects([...simObjectsRef.current]);
        }
      }
      requestRef.current = requestAnimationFrame(loop);
    };

    requestRef.current = requestAnimationFrame(loop);
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [stepSimulationFixed, renderFrame, setObjects, setViewport]);

  const findBodyAtScreenPos = useCallback(
    (mx: number, my: number): string | null => {
      if (!canvasRef.current) return null;
      const cos = Math.cos(viewport.rotation);
      const sin = Math.sin(viewport.rotation);
      const cw = containerRef.current?.clientWidth ?? canvasRef.current.width;
      const ch = containerRef.current?.clientHeight ?? canvasRef.current.height;
      for (let i = objects.length - 1; i >= 0; i--) {
        const obj = objects[i];
        if (obj.type === CelestialType.GAS_CLOUD) continue;
        const lensed = getLensedPosition(obj.pos, config.blackHoleMass, config.showLensing);
        const rx = lensed.x + viewport.offset.x;
        const ry = lensed.y + viewport.offset.y;
        const sx = cw / 2 + (rx * cos - ry * sin) * viewport.zoom;
        const sy = ch / 2 + (rx * sin + ry * cos) * viewport.zoom;
        const hitRadius = getDisplayRadius(obj, viewport.zoom, config.scaleMode) + 8;
        if (Math.hypot(mx - sx, my - sy) <= hitRadius) {
          return obj.id;
        }
      }
      return null;
    },
    [objects, viewport, config.blackHoleMass, config.showLensing, config.scaleMode]
  );

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    pointerDownPos.current = { x: mx, y: my };
    didDrag.current = false;

    const shouldLaunch = config.activeGalaxyId === null && (config.interactionMode === 'launch' || e.shiftKey);
    if (shouldLaunch) {
      const startWorld = screenToWorld(mx, my);
      const vel = { x: 0, y: 0 };
      const state: DragLaunchState = {
        startWorld,
        currentWorld: startWorld,
        velocity: vel,
        prediction: predictTrajectory(startWorld, vel, config.blackHoleMass, config.enableTimeDilation),
      };
      dragLaunchRef.current = state;
      setDragLaunch(state);
      return;
    }

    isPanning.current = true;
    lastMousePos.current = { x: e.clientX, y: e.clientY };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    if (Math.hypot(mx - pointerDownPos.current.x, my - pointerDownPos.current.y) > 4) {
      didDrag.current = true;
    }

    if (dragLaunchRef.current) {
      const currentWorld = screenToWorld(mx, my);
      const startWorld = dragLaunchRef.current.startWorld;
      const velocity = {
        x: (currentWorld.x - startWorld.x) * LAUNCH_VELOCITY_SCALE,
        y: (currentWorld.y - startWorld.y) * LAUNCH_VELOCITY_SCALE,
      };
      const prediction = predictTrajectory(
        startWorld,
        velocity,
        config.blackHoleMass,
        config.enableTimeDilation
      );
      const nextState: DragLaunchState = { startWorld, currentWorld, velocity, prediction };
      dragLaunchRef.current = nextState;
      setDragLaunch(nextState);
      return;
    }

    const cos = Math.cos(viewport.rotation);
    const sin = Math.sin(viewport.rotation);
    if (isPanning.current) {
      if (didDrag.current && isTrackingSelected) {
        onStopTracking();
      }
      const dx = e.clientX - lastMousePos.current.x;
      const dy = e.clientY - lastMousePos.current.y;
      const dWorldX = (dx * cos + dy * sin) / viewport.zoom;
      const dWorldY = (-dx * sin + dy * cos) / viewport.zoom;
      setViewport(prev => ({
        ...prev,
        offset: { x: prev.offset.x + dWorldX, y: prev.offset.y + dWorldY },
      }));
      lastMousePos.current = { x: e.clientX, y: e.clientY };
      return;
    }

    lastMousePos.current = { x: e.clientX, y: e.clientY };
    const foundId = findBodyAtScreenPos(mx, my);
    if (foundId) setHoverInfo({ id: foundId, x: mx, y: my });
    else setHoverInfo(null);
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    if (dragLaunchRef.current) {
      const { startWorld, velocity } = dragLaunchRef.current;
      onLaunchBody(startWorld, velocity);
      dragLaunchRef.current = null;
      setDragLaunch(null);
      isPanning.current = false;
      return;
    }

    if (isPanning.current && !didDrag.current && canvasRef.current && containerRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      if (config.activeGalaxyId !== null) {
        const cw = containerRef.current.clientWidth;
        const ch = containerRef.current.clientHeight;
        const cos = Math.cos(viewport.rotation);
        const sin = Math.sin(viewport.rotation);
        const toScreenClick = (v: Vector2) => {
          const rx = v.x + viewport.offset.x;
          const ry = v.y + viewport.offset.y;
          return {
            x: cw / 2 + (rx * cos - ry * sin) * viewport.zoom,
            y: ch / 2 + (rx * sin + ry * cos) * viewport.zoom,
          };
        };
        if (config.activeGalaxyId === 'milky_way') {
          const hit = hitTestMilkyWay(mx, my, viewport.zoom, milkyWayTimeRef.current, toScreenClick);
          onSelectMilkyWayTarget?.(hit);
        } else {
          const lm = hitTestExtragalacticGalaxy(
            config.activeGalaxyId,
            mx,
            my,
            viewport.zoom,
            toScreenClick
          );
          onSelectExtragalacticLandmark?.(lm);
        }
      } else {
        const clickedId = findBodyAtScreenPos(mx, my);
        onSelectObject(clickedId);
      }
    }
    isPanning.current = false;
  };

  const handleMouseLeave = () => {
    isPanning.current = false;
    dragLaunchRef.current = null;
    setDragLaunch(null);
    setHoverInfo(null);
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (!canvasRef.current || !containerRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const worldBefore = screenToWorld(mx, my);

    // Smooth logarithmic zoom-to-cursor
    const zoomFactor = Math.exp(-e.deltaY * 0.0014);
    let nextZoom: number;

    if (config.activeGalaxyId !== null) {
      const requestedZoom = viewport.zoom * zoomFactor;
      const MIN_GALAXY_ZOOM = 0.145;

      // Seamless zoom-out transition: zooming past full galaxy overview returns to deep-sky view framed on this galaxy
      if (e.deltaY > 0 && requestedZoom < MIN_GALAXY_ZOOM) {
        onExitGalaxyToBackground?.(config.activeGalaxyId);
        return;
      }

      if (config.activeGalaxyId === 'milky_way') {
        const UNMAPPED_ZOOM_CEILING = 85;
        const MAPPED_NEBULA_MAX_ZOOM = 420;
        const MAPPED_PLANETARY_MAX_ZOOM = 1600;

        if (requestedZoom > UNMAPPED_ZOOM_CEILING) {
          const nearestCursor = findNearestMappedSystem(worldBefore);
          const camCenter = { x: -viewport.offset.x, y: -viewport.offset.y };
          const nearestCenter = findNearestMappedSystem(camCenter);
          const activeNearest =
            nearestCursor.dist <= nearestCenter.dist ? nearestCursor : nearestCenter;

          const nearestNebCursor = findNearestMappedNebula(worldBefore);
          const nearestNebCenter = findNearestMappedNebula(camCenter);
          const activeNeb =
            nearestNebCursor.dist <= nearestNebCenter.dist ? nearestNebCursor : nearestNebCenter;

          if (activeNearest.dist <= 9.5 && activeNearest.system.hasConfirmedPlanets) {
            nextZoom = Math.min(MAPPED_PLANETARY_MAX_ZOOM, requestedZoom);
          } else if (activeNeb.dist <= 11.5) {
            if (requestedZoom > MAPPED_NEBULA_MAX_ZOOM) {
              nextZoom = MAPPED_NEBULA_MAX_ZOOM;
              const nowMs = performance.now();
              if (e.deltaY < 0 && nowMs - lastBoundaryToastRef.current > 2400) {
                lastBoundaryToastRef.current = nowMs;
                onMilkyWayZoomBoundary?.(
                  `${activeNeb.nebula.name} — Mapped molecular cloud structure limit reached (switch to JWST Infrared to reveal embedded protostars).`
                );
              }
            } else {
              nextZoom = requestedZoom;
            }
          } else {
            nextZoom = UNMAPPED_ZOOM_CEILING;
            const nowMs = performance.now();
            if (e.deltaY < 0 && nowMs - lastBoundaryToastRef.current > 2400) {
              lastBoundaryToastRef.current = nowMs;
              if (isInZoneOfAvoidance(worldBefore.x, worldBefore.y)) {
                onMilkyWayZoomBoundary?.(
                  'Zone of Avoidance — Dust-obscured far side behind Galactic Bulge (no planetary survey data).'
                );
              } else if (activeNearest.dist <= 12 && !activeNearest.system.hasConfirmedPlanets) {
                onMilkyWayZoomBoundary?.(
                  `${activeNearest.system.name} — Mapped star with no confirmed orbiting planets in current survey catalogs.`
                );
              } else {
                onMilkyWayZoomBoundary?.(
                  'Unmapped Galactic Sector — Planetary zoom is restricted to mapped systems with confirmed survey data.'
                );
              }
            }
          }
        } else {
          nextZoom = Math.max(MIN_GALAXY_ZOOM, requestedZoom);
        }
      } else {
        // Extragalactic telescope observational resolution limit
        const meta = SCIENTIFIC_GALAXIES[config.activeGalaxyId];
        if (requestedZoom > meta.maxObservationalZoom) {
          nextZoom = meta.maxObservationalZoom;
          const nowMs = performance.now();
          if (e.deltaY < 0 && nowMs - lastBoundaryToastRef.current > 2600) {
            lastBoundaryToastRef.current = nowMs;
            onMilkyWayZoomBoundary?.(meta.resolutionLimitNotice);
          }
        } else {
          nextZoom = Math.max(MIN_GALAXY_ZOOM, requestedZoom);
        }
      }
    } else {
      nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, viewport.zoom * zoomFactor));

      // Seamless zoom-in transition: scrolling deeply into any interactive cataloged background galaxy enters its Observatory view
      if (e.deltaY < 0 && nextZoom >= 4.2 && deepSkyRef.current) {
        for (const bgGal of deepSkyRef.current.galaxies) {
          const sciGal = getScientificGalaxyByDeepSkyId(bgGal.id);
          if (!sciGal) continue;
          const lensedGal = getLensedPosition(
            bgGal.center,
            config.blackHoleMass,
            config.showLensing
          );
          if (Math.hypot(worldBefore.x - lensedGal.x, worldBefore.y - lensedGal.y) <= bgGal.radius * 0.92) {
            onEnterGalaxy?.(sciGal.id);
            return;
          }
        }
      }
    }

    const cx = containerRef.current.clientWidth / 2;
    const cy = containerRef.current.clientHeight / 2;
    const dx = (mx - cx) / nextZoom;
    const dy = (my - cy) / nextZoom;
    const cos = Math.cos(-viewport.rotation);
    const sin = Math.sin(-viewport.rotation);
    const rx = dx * cos - dy * sin;
    const ry = dx * sin + dy * cos;

    setViewport(prev => ({
      ...prev,
      zoom: nextZoom,
      offset: {
        x: rx - worldBefore.x,
        y: ry - worldBefore.y,
      },
    }));
  };

  // Double-click any deep-sky galaxy (or mapped Milky Way star system) to zoom right into it
  const handleDoubleClick = (e: React.MouseEvent) => {
    if (!canvasRef.current || !containerRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    if (config.activeGalaxyId !== null) {
      const cw = containerRef.current.clientWidth;
      const ch = containerRef.current.clientHeight;
      const cos = Math.cos(viewport.rotation);
      const sin = Math.sin(viewport.rotation);
      const toScreenDbl = (v: Vector2) => {
        const rx = v.x + viewport.offset.x;
        const ry = v.y + viewport.offset.y;
        return {
          x: cw / 2 + (rx * cos - ry * sin) * viewport.zoom,
          y: ch / 2 + (rx * sin + ry * cos) * viewport.zoom,
        };
      };
      if (config.activeGalaxyId === 'milky_way') {
        const hit = hitTestMilkyWay(mx, my, viewport.zoom, milkyWayTimeRef.current, toScreenDbl);
        if (hit) {
          onSelectMilkyWayTarget?.(hit);
          if (hit.kind === 'nebula') {
            setViewport(prev => ({
              ...prev,
              offset: { x: -hit.nebula.pos.x, y: -hit.nebula.pos.y },
              zoom: Math.max(prev.zoom, 175),
            }));
          } else {
            const sys = hit.system;
            setViewport(prev => ({
              ...prev,
              offset: { x: -sys.pos.x, y: -sys.pos.y },
              zoom: sys.hasConfirmedPlanets ? Math.max(prev.zoom, 230) : Math.max(prev.zoom, 42),
            }));
          }
        }
      } else {
        const lm = hitTestExtragalacticGalaxy(
          config.activeGalaxyId,
          mx,
          my,
          viewport.zoom,
          toScreenDbl
        );
        if (lm) {
          onSelectExtragalacticLandmark?.(lm);
          setViewport(prev => ({
            ...prev,
            offset: { x: -lm.pos.x, y: -lm.pos.y },
            zoom: Math.max(prev.zoom, 18),
          }));
        }
      }
      return;
    }

    if (!deepSkyRef.current) return;
    const clickWorld = screenToWorld(mx, my);

    for (const galaxy of deepSkyRef.current.galaxies) {
      const lensedCenter = getLensedPosition(
        galaxy.center,
        config.blackHoleMass,
        config.showLensing
      );
      if (Math.hypot(clickWorld.x - lensedCenter.x, clickWorld.y - lensedCenter.y) <= galaxy.radius) {
        const sciGal = getScientificGalaxyByDeepSkyId(galaxy.id);
        if (sciGal) {
          onEnterGalaxy?.(sciGal.id);
          return;
        }
        onStopTracking();
        setViewport(prev => ({
          ...prev,
          offset: { x: -lensedCenter.x, y: -lensedCenter.y },
          zoom: Math.max(prev.zoom * 1.8, 6.5),
        }));
        return;
      }
    }
  };

  const hoveredObj = hoverInfo ? objects.find(o => o.id === hoverInfo.id) : null;
  const rs = getSchwarzschildRadius(config.blackHoleMass);

  const getTooltipStyles = () => {
    if (!hoverInfo || !containerRef.current || dragLaunch) {
      return { opacity: 0, visibility: 'hidden' as const };
    }
    const { clientWidth, clientHeight } = containerRef.current;
    const isRight = hoverInfo.x > clientWidth * 0.7;
    const isBottom = hoverInfo.y > clientHeight * 0.7;
    const offsetX = isRight ? -210 : 20;
    const offsetY = isBottom ? -150 : 20;
    return {
      left: hoverInfo.x + offsetX,
      top: hoverInfo.y + offsetY,
      opacity: 1,
      visibility: 'visible' as const,
      transform: `translateY(${hoveredObj ? '0' : '8px'}) scale(${hoveredObj ? 1 : 0.96})`,
    };
  };

  return (
    <div
      ref={containerRef}
      className={`w-full h-full relative overflow-hidden bg-[#03050a] ${
        config.interactionMode === 'launch' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
      }`}
    >
      <canvas
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseLeave}
        onDoubleClick={handleDoubleClick}
        onWheel={handleWheel}
        className="block touch-none"
      />

      {/* Scientific Hover Telemetry Tooltip */}
      <div
        className="absolute z-50 pointer-events-none p-3.5 rounded-xl bg-slate-950/90 border border-slate-700/80 shadow-2xl backdrop-blur-xl flex flex-col gap-2 min-w-[195px] transition-all duration-150 ease-out"
        style={getTooltipStyles()}
      >
        {hoveredObj && (() => {
          const dist = Math.hypot(hoveredObj.pos.x, hoveredObj.pos.y);
          const speed = Math.hypot(hoveredObj.vel.x, hoveredObj.vel.y);
          const dilation = getTimeDilationFactor(dist, rs);
          const stretch = getTidalStretch(dist, rs, hoveredObj.radius);
          return (
            <>
              <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                <div>
                  <div className="font-semibold text-white text-xs tracking-wide">
                    {hoveredObj.name || hoveredObj.type}
                  </div>
                  <div className="text-[10px] text-slate-400 uppercase tracking-wider">
                    {hoveredObj.type}
                  </div>
                </div>
                <div
                  className="w-3 h-3 rounded-full ring-2 ring-white/20"
                  style={{
                    backgroundColor: hoveredObj.color,
                    boxShadow: `0 0 10px ${hoveredObj.color}`,
                  }}
                />
              </div>
              <div className="space-y-1 text-[11px] font-mono tabular-nums">
                <div className="flex justify-between text-slate-400">
                  <span>Distance:</span>
                  <span className="text-amber-300">{(dist / rs).toFixed(2)} Rs</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Speed:</span>
                  <span className="text-emerald-400">{((speed / C) * 100).toFixed(1)}% c</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Mass:</span>
                  <span className="text-cyan-400">{hoveredObj.mass.toFixed(1)} M</span>
                </div>
                {config.enableTimeDilation && (
                  <div className="flex justify-between text-slate-400 border-t border-slate-800 pt-1 mt-1">
                    <span className="text-purple-400">Time (dτ/dt):</span>
                    <span className="text-purple-300 font-semibold">{dilation.toFixed(3)}x</span>
                  </div>
                )}
                {stretch > 1.15 && (
                  <div className="flex justify-between text-orange-400">
                    <span>Tidal Stretch:</span>
                    <span className="font-semibold">{stretch.toFixed(2)}x</span>
                  </div>
                )}
              </div>
            </>
          );
        })()}
      </div>
    </div>
  );
};

export default BlackHoleCanvas;
