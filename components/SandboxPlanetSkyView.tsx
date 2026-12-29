import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Compass,
  Eye,
  Moon,
  Pause,
  Play,
  Sparkles,
  Sun,
  Tag,
  Telescope,
  X,
} from 'lucide-react';
import { BLACK_HOLE_PRESETS, C, PLANET_PRESETS } from '../constants';
import {
  BlackHolePresetKey,
  CelestialObject,
  CelestialType,
  CosmicPhenomenonKey,
} from '../types';
import {
  getSchwarzschildRadius,
  getTidalStretch,
  getTimeDilationFactor,
} from '../utils/physics';
import {
  IAU_CONSTELLATIONS,
  ProjectedSkyStar,
  getEpochBackgroundSkyStars,
  getEpochMilkyWayPlanePoints,
  getParallaxAdjustedStars,
} from '../utils/constellationCatalog';
import { COSMIC_PHENOMENA_PRESETS } from '../utils/cosmicPhenomenaCatalog';
import {
  SkyMoonSpec,
  getMoonsForPlanetPreset,
} from '../utils/planetarySkyProfiles';
import {
  DEFAULT_EPOCH_YEAR,
  findEpochPoleStars,
  formatHistoricalYear,
  getEpochMoonOrbitalAngle,
  getEpochObliquityDeg,
  getPlanetPrecessionSpec,
  getPrecessionCirclePoints,
} from '../utils/historicalSkyEpoch';
import {
  drawParentPlanetInMoonSky,
  drawPrecessionAndPoles,
} from '../utils/skyRenderHelpers';
import {
  ComputedTelescopeOptics,
  EyepieceId,
  TELESCOPE_EYEPIECES,
  TelescopeInstrumentId,
  TelescopeVisualMode,
  computeTelescopeOptics,
  getEyepieceById,
  getInstrumentById,
} from '../utils/telescopeOptics';
import { getEpochDeepSkyObjects } from '../utils/telescopeCatalog';
import {
  drawDeepSkyCatalogObject,
  drawTelescopeEyepieceOverlay,
  drawTelescopeFieldStars,
  drawTelescopeResolvedMoon,
  drawTelescopeStarOptics,
} from '../utils/telescopeRenderer';
import EpochTimeControl from './EpochTimeControl';
import TelescopeControlPanel, { TelescopeGoToTarget } from './TelescopeControlPanel';

interface SandboxPlanetSkyViewProps {
  planetId: string;
  objects: CelestialObject[];
  blackHoleMass: number;
  centralBlackHoleName: string;
  isPaused: boolean;
  timeScale: number;
  onTogglePause: () => void;
  onChangeTimeScale: (scale: number) => void;
  onExit: () => void;
}

interface SandboxSkyProfile {
  vistaLabel: string;
  atmosphereDensity: number;
  dayZenithRgb: [number, number, number];
  dayHorizonRgb: [number, number, number];
  nightZenithRgb: [number, number, number];
  nightHorizonRgb: [number, number, number];
  horizonType: 'mountains' | 'cratered' | 'cloud_deck' | 'lava';
  horizonColorTop: string;
  horizonColorBottom: string;
  rotationSpeed: number;
  obliquityDeg: number;
  ringArch?: { innerColor: string; outerColor: string; tiltDeg: number; opacity: number };
}

interface SkyBodyInspect {
  id: string;
  name: string;
  subtitle: string;
  kind?: 'parent_planet' | 'moon' | 'star' | 'sandbox' | 'dso';
  altDeg: number;
  azDeg: number;
  isBelowHorizon?: boolean;
  facts: Array<{ label: string; value: string }>;
  detail: string;
  moonSpec?: SkyMoonSpec;
  recommendedEyepiece?: EyepieceId;
}

interface HitTarget {
  id: string;
  sx: number;
  sy: number;
  r: number;
  info: SkyBodyInspect;
}

const SANDBOX_SPEEDS = [0.02, 0.05, 0.1, 0.25, 0.5, 1, 2, 4];
const COMPASS_POINTS = [
  { deg: 0, label: 'N' },
  { deg: 45, label: 'NE' },
  { deg: 90, label: 'E' },
  { deg: 135, label: 'SE' },
  { deg: 180, label: 'S' },
  { deg: 225, label: 'SW' },
  { deg: 270, label: 'W' },
  { deg: 315, label: 'NW' },
];

const mixRgb = (
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];

const rgbStr = (c: [number, number, number], alpha = 1) =>
  alpha >= 1 ? `rgb(${c[0]}, ${c[1]}, ${c[2]})` : `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${alpha})`;

const lerpAngle = (current: number, target: number, t: number): number => {
  const diff = ((target - current + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  if (Math.abs(diff) < 1e-5) return target;
  return (current + diff * t + Math.PI * 2) % (Math.PI * 2);
};

const getSandboxSkyProfile = (presetKey?: string): SandboxSkyProfile => {
  switch (presetKey) {
    case 'EARTH':
      return {
        vistaLabel: 'Surface Vista · Relativistic Orbit',
        atmosphereDensity: 0.72,
        dayZenithRgb: [18, 56, 128],
        dayHorizonRgb: [148, 178, 224],
        nightZenithRgb: [3, 6, 16],
        nightHorizonRgb: [16, 22, 40],
        horizonType: 'mountains',
        horizonColorTop: '#0f172a',
        horizonColorBottom: '#020617',
        rotationSpeed: 0.055,
        obliquityDeg: 23.4,
      };
    case 'MARS':
      return {
        vistaLabel: 'Martian Ridge · Relativistic Orbit',
        atmosphereDensity: 0.65,
        dayZenithRgb: [108, 58, 36],
        dayHorizonRgb: [196, 128, 86],
        nightZenithRgb: [4, 6, 14],
        nightHorizonRgb: [28, 16, 16],
        horizonType: 'cratered',
        horizonColorTop: '#5c2c1b',
        horizonColorBottom: '#1f0d08',
        rotationSpeed: 0.052,
        obliquityDeg: 25.2,
      };
    case 'JUPITER':
      return {
        vistaLabel: 'Upper Ammonia Cloud Deck · Relativistic Orbit',
        atmosphereDensity: 0.62,
        dayZenithRgb: [16, 26, 52],
        dayHorizonRgb: [168, 122, 82],
        nightZenithRgb: [3, 5, 14],
        nightHorizonRgb: [22, 16, 18],
        horizonType: 'cloud_deck',
        horizonColorTop: '#6b442a',
        horizonColorBottom: '#2b190f',
        rotationSpeed: 0.11,
        obliquityDeg: 3.1,
      };
    case 'SATURN':
      return {
        vistaLabel: 'Upper Cloud Deck · Rings Overhead',
        atmosphereDensity: 0.58,
        dayZenithRgb: [18, 28, 50],
        dayHorizonRgb: [186, 158, 114],
        nightZenithRgb: [3, 5, 13],
        nightHorizonRgb: [18, 16, 18],
        horizonType: 'cloud_deck',
        horizonColorTop: '#7d6745',
        horizonColorBottom: '#2d2316',
        rotationSpeed: 0.1,
        obliquityDeg: 26.7,
        ringArch: {
          innerColor: 'rgba(244, 228, 192, 0.7)',
          outerColor: 'rgba(206, 184, 144, 0.42)',
          tiltDeg: 24,
          opacity: 0.85,
        },
      };
    case 'MERCURY':
      return {
        vistaLabel: 'Airless Cratered Surface · Relativistic Orbit',
        atmosphereDensity: 0.0,
        dayZenithRgb: [2, 4, 12],
        dayHorizonRgb: [5, 8, 18],
        nightZenithRgb: [2, 4, 12],
        nightHorizonRgb: [4, 7, 14],
        horizonType: 'cratered',
        horizonColorTop: '#3f3f46',
        horizonColorBottom: '#18181b',
        rotationSpeed: 0.02,
        obliquityDeg: 0.1,
      };
    case 'VENUS':
      return {
        vistaLabel: 'Sulfuric Cloud Deck (~55 km) · Relativistic Orbit',
        atmosphereDensity: 0.95,
        dayZenithRgb: [138, 92, 38],
        dayHorizonRgb: [212, 158, 78],
        nightZenithRgb: [14, 10, 12],
        nightHorizonRgb: [36, 22, 14],
        horizonType: 'cloud_deck',
        horizonColorTop: '#785024',
        horizonColorBottom: '#2e1b0a',
        rotationSpeed: -0.025,
        obliquityDeg: 177.4,
      };
    case 'URANUS':
    case 'NEPTUNE': {
      const isU = presetKey === 'URANUS';
      return {
        vistaLabel: 'Ice Giant Methane Cloud Deck · Relativistic Orbit',
        atmosphereDensity: 0.55,
        dayZenithRgb: isU ? [22, 78, 102] : [14, 42, 104],
        dayHorizonRgb: isU ? [112, 192, 214] : [68, 126, 212],
        nightZenithRgb: [2, 5, 14],
        nightHorizonRgb: [10, 18, 34],
        horizonType: 'cloud_deck',
        horizonColorTop: isU ? '#2d687d' : '#1e3a6e',
        horizonColorBottom: '#0b192c',
        rotationSpeed: 0.08,
        obliquityDeg: isU ? 82 : 28.3,
        ringArch: isU
          ? {
              innerColor: 'rgba(186, 230, 253, 0.35)',
              outerColor: 'rgba(125, 211, 252, 0.18)',
              tiltDeg: 64,
              opacity: 0.5,
            }
          : undefined,
      };
    }
    default:
      return {
        vistaLabel: 'Planetary Surface · Relativistic Orbit',
        atmosphereDensity: 0.55,
        dayZenithRgb: [18, 44, 96],
        dayHorizonRgb: [128, 148, 192],
        nightZenithRgb: [3, 6, 15],
        nightHorizonRgb: [14, 20, 34],
        horizonType: 'mountains',
        horizonColorTop: '#1e293b',
        horizonColorBottom: '#020617',
        rotationSpeed: 0.06,
        obliquityDeg: 18,
      };
  }
};

const eclipticToEquatorial = (
  lonRad: number,
  latRad: number,
  obliquityRad: number
): { raRad: number; decRad: number } => {
  const sinDec =
    Math.sin(latRad) * Math.cos(obliquityRad) +
    Math.cos(latRad) * Math.sin(obliquityRad) * Math.sin(lonRad);
  const decRad = Math.asin(Math.max(-1, Math.min(1, sinDec)));
  const y =
    Math.sin(lonRad) * Math.cos(obliquityRad) - Math.tan(latRad) * Math.sin(obliquityRad);
  const x = Math.cos(lonRad);
  const raRad = (Math.atan2(y, x) + Math.PI * 2) % (Math.PI * 2);
  return { raRad, decRad };
};

const equatorialToAltAz = (
  raRad: number,
  decRad: number,
  lstRad: number,
  latRad: number
): { alt: number; az: number } => {
  const H = lstRad - raRad;
  const sinAlt =
    Math.sin(latRad) * Math.sin(decRad) +
    Math.cos(latRad) * Math.cos(decRad) * Math.cos(H);
  const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
  const cosAlt = Math.max(1e-5, Math.cos(alt));
  const cosLat = Math.max(1e-5, Math.cos(latRad));
  const cosAz = (Math.sin(decRad) - Math.sin(alt) * Math.sin(latRad)) / (cosAlt * cosLat);
  const sinAz = (-Math.sin(H) * Math.cos(decRad)) / cosAlt;
  const az = (Math.atan2(sinAz, Math.max(-1, Math.min(1, cosAz))) + Math.PI * 2) % (Math.PI * 2);
  return { alt, az };
};

const SandboxPlanetSkyView: React.FC<SandboxPlanetSkyViewProps> = ({
  planetId,
  objects,
  blackHoleMass,
  centralBlackHoleName,
  isPaused,
  timeScale,
  onTogglePause,
  onChangeTimeScale,
  onExit,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const initialPlanet = useMemo(
    () => objects.find(o => o.id === planetId) ?? null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [planetId]
  );
  const planetName = initialPlanet?.name || 'Spawned Planet';
  const presetLabel =
    initialPlanet?.presetKey && initialPlanet.presetKey in PLANET_PRESETS
      ? PLANET_PRESETS[initialPlanet.presetKey as keyof typeof PLANET_PRESETS].label
      : planetName;

  const baseProfile = useMemo(
    () => getSandboxSkyProfile(initialPlanet?.presetKey),
    [initialPlanet?.presetKey]
  );
  const availableMoons = useMemo(
    () => getMoonsForPlanetPreset(initialPlanet?.presetKey),
    [initialPlanet?.presetKey]
  );

  const [activeMoonId, setActiveMoonId] = useState<string | null>(null);
  const activeMoon = useMemo(
    () => availableMoons.find(m => m.id === activeMoonId) ?? null,
    [availableMoons, activeMoonId]
  );

  const profile: SandboxSkyProfile = useMemo(() => {
    if (!activeMoon) return baseProfile;
    return {
      vistaLabel: `${activeMoon.vistaLabel} · Relativistic Orbit`,
      atmosphereDensity: activeMoon.atmosphereDensity,
      dayZenithRgb: activeMoon.dayZenithRgb,
      dayHorizonRgb: activeMoon.dayHorizonRgb,
      nightZenithRgb: activeMoon.nightZenithRgb,
      nightHorizonRgb: activeMoon.nightHorizonRgb,
      horizonType: activeMoon.horizonType,
      horizonColorTop: activeMoon.horizonColorTop,
      horizonColorBottom: activeMoon.horizonColorBottom,
      rotationSpeed: activeMoon.rotationSpeedRadPerSec,
      obliquityDeg: activeMoon.axialTiltDeg,
      ringArch: undefined,
    };
  }, [baseProfile, activeMoon]);

  const surfaceName = activeMoon ? activeMoon.name : presetLabel;

  // Historical epoch state
  const [epochYear, setEpochYear] = useState<number>(DEFAULT_EPOCH_YEAR);
  const [dayOfYear, setDayOfYear] = useState<number>(79);
  const [showPrecessionRing, setShowPrecessionRing] = useState<boolean>(true);
  const [showConstellations, setShowConstellations] = useState<boolean>(true);

  // Ground-Based Visual Telescope state
  const [telescopeActive, setTelescopeActive] = useState<boolean>(false);
  const [instrumentId, setInstrumentId] = useState<TelescopeInstrumentId>('dob_200');
  const [eyepieceId, setEyepieceId] = useState<EyepieceId>('ep_25');
  const [visualMode, setVisualMode] = useState<TelescopeVisualMode>('scotopic');
  const [showReticle, setShowReticle] = useState<boolean>(true);
  const [trackingTargetId, setTrackingTargetId] = useState<string | null>(null);
  const [trackingTargetName, setTrackingTargetName] = useState<string | null>(null);
  const [showZoomDeployHint, setShowZoomDeployHint] = useState<boolean>(false);
  const [goToTargets, setGoToTargets] = useState<TelescopeGoToTarget[]>([]);
  const [liveOptics, setLiveOptics] = useState<ComputedTelescopeOptics>(() =>
    computeTelescopeOptics(getInstrumentById('dob_200'), getEyepieceById('ep_25'), 0.72, 24, true, 0)
  );

  const precessionSpec = useMemo(
    () => getPlanetPrecessionSpec(initialPlanet?.presetKey, baseProfile.obliquityDeg, false),
    [initialPlanet?.presetKey, baseProfile.obliquityDeg]
  );

  const epochObliquityDeg = useMemo(
    () => getEpochObliquityDeg(precessionSpec, epochYear),
    [precessionSpec, epochYear]
  );

  const catalogStars = useMemo(
    () =>
      getParallaxAdjustedStars(
        null,
        epochYear,
        precessionSpec.precessionPeriodYears,
        epochObliquityDeg
      ),
    [epochYear, precessionSpec.precessionPeriodYears, epochObliquityDeg]
  );

  const bgStars = useMemo(
    () =>
      getEpochBackgroundSkyStars(
        epochYear,
        precessionSpec.precessionPeriodYears,
        epochObliquityDeg
      ),
    [epochYear, precessionSpec.precessionPeriodYears, epochObliquityDeg]
  );

  const milkyWayBand = useMemo(
    () =>
      getEpochMilkyWayPlanePoints(
        epochYear,
        precessionSpec.precessionPeriodYears,
        epochObliquityDeg
      ),
    [epochYear, precessionSpec.precessionPeriodYears, epochObliquityDeg]
  );

  const precessionCircle = useMemo(
    () =>
      getPrecessionCirclePoints(
        epochYear,
        precessionSpec.precessionPeriodYears,
        epochObliquityDeg
      ),
    [epochYear, precessionSpec.precessionPeriodYears, epochObliquityDeg]
  );

  const deepSkyObjects = useMemo(
    () =>
      getEpochDeepSkyObjects(
        epochYear,
        precessionSpec.precessionPeriodYears,
        epochObliquityDeg
      ),
    [epochYear, precessionSpec.precessionPeriodYears, epochObliquityDeg]
  );

  const poleInfo = useMemo(() => findEpochPoleStars(catalogStars), [catalogStars]);

  const [latitudeDeg, setLatitudeDeg] = useState(24);
  const [showLabels, setShowLabels] = useState(true);
  const [showAtmosphere, setShowAtmosphere] = useState(true);
  const [inspected, setInspected] = useState<SkyBodyInspect | null>(null);
  const [isHoveringBody, setIsHoveringBody] = useState(false);
  const [hudState, setHudState] = useState({
    azDeg: 180,
    altDeg: 22,
    distRs: 0,
    dilation: 1,
    speedPctC: 0,
    tidalStretch: 1,
    swallowed: false,
  });

  const objectsRef = useRef<CelestialObject[]>(objects);
  const syncTimestampRef = useRef(performance.now() / 1000);
  useEffect(() => {
    objectsRef.current = objects;
    syncTimestampRef.current = performance.now() / 1000;
  }, [objects]);

  const propsRef = useRef({
    blackHoleMass,
    centralBlackHoleName,
    isPaused,
    timeScale,
    latitudeDeg,
    showLabels,
    showAtmosphere,
    showConstellations,
    showPrecessionRing,
    epochYear,
    dayOfYear,
    epochObliquityDeg,
    telescopeActive,
    instrumentId,
    eyepieceId,
    visualMode,
    showReticle,
    trackingTargetId,
    trackingTargetName,
  });
  propsRef.current = {
    blackHoleMass,
    centralBlackHoleName,
    isPaused,
    timeScale,
    latitudeDeg,
    showLabels,
    showAtmosphere,
    showConstellations,
    showPrecessionRing,
    epochYear,
    dayOfYear,
    epochObliquityDeg,
    telescopeActive,
    instrumentId,
    eyepieceId,
    visualMode,
    showReticle,
    trackingTargetId,
    trackingTargetName,
  };

  const viewAzRef = useRef(Math.PI);
  const viewAltRef = useRef((24 * Math.PI) / 180);
  const hasCenteredBhRef = useRef(false);
  const fovDegRef = useRef(76);
  const isDraggingRef = useRef(false);
  const didDragRef = useRef(false);
  const lastPointerRef = useRef({ x: 0, y: 0 });
  const lstRef = useRef(0);
  const simTimeRef = useRef(0);
  const hitTargetsRef = useRef<HitTarget[]>([]);
  const hoveredIdRef = useRef<string | null>(null);
  const inspectedIdRef = useRef<string | null>(null);
  inspectedIdRef.current = inspected?.id ?? null;
  const lastWheelStepMsRef = useRef(0);
  const lastOpticsRef = useRef<ComputedTelescopeOptics>(liveOptics);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (e.key === 'Escape') {
        if (inspected) setInspected(null);
        else if (telescopeActive) {
          setTelescopeActive(false);
          setTrackingTargetId(null);
          setTrackingTargetName(null);
        } else onExit();
      } else if (e.code === 'Space' && !isEditable) {
        e.preventDefault();
        onTogglePause();
      } else if ((e.key === 't' || e.key === 'T') && !isEditable) {
        e.preventDefault();
        setTelescopeActive(v => {
          if (v) {
            setTrackingTargetId(null);
            setTrackingTargetName(null);
          } else {
            setShowZoomDeployHint(false);
          }
          return !v;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inspected, telescopeActive, onExit, onTogglePause]);

  const handleLookAtNorthPole = () => {
    setTrackingTargetId(null);
    setTrackingTargetName(null);
    if (latitudeDeg >= 0) {
      viewAzRef.current = 0;
      viewAltRef.current = Math.max(0.14, Math.min(1.4, (latitudeDeg * Math.PI) / 180));
    } else {
      viewAzRef.current = Math.PI;
      viewAltRef.current = Math.max(0.14, Math.min(1.4, (Math.abs(latitudeDeg) * Math.PI) / 180));
    }
  };

  const handleDeployOnTarget = (
    targetId: string,
    targetName: string,
    altDeg: number,
    azDeg: number,
    recommendedEyepiece?: EyepieceId
  ) => {
    setTelescopeActive(true);
    setShowZoomDeployHint(false);
    setInspected(null);
    setTrackingTargetId(targetId);
    setTrackingTargetName(targetName);
    if (recommendedEyepiece) {
      setEyepieceId(recommendedEyepiece);
    }
    if (altDeg > 0) {
      viewAzRef.current = (((azDeg % 360) + 360) % 360) * (Math.PI / 180);
      viewAltRef.current = Math.max(0.04, Math.min(1.48, (altDeg * Math.PI) / 180));
    }
  };

  const handleSlewToGoToTarget = (target: TelescopeGoToTarget) => {
    if (target.altDeg <= 2) return;
    setTrackingTargetId(target.id);
    setTrackingTargetName(target.name);
    if (target.id === 'central_bh' || target.id === 'parent_planet') {
      setEyepieceId('ep_40');
    } else if (target.category === 'local') {
      setEyepieceId('ep_12');
    } else if (target.id === 'dso-m57' || target.id === 'dso-albireo' || target.id === 'dso-m1') {
      setEyepieceId('ep_12');
    } else if (target.id === 'dso-m31' || target.id === 'dso-lmc' || target.id === 'dso-m45') {
      setEyepieceId('ep_40');
    } else {
      setEyepieceId('ep_25');
    }
  };

  useEffect(() => {
    let rafId = 0;
    let lastMs = performance.now();
    let lastHudSync = 0;

    const loop = (nowMs: number) => {
      const nowSec = nowMs / 1000;
      const dt = Math.min(0.05, Math.max(0, (nowMs - lastMs) / 1000));
      lastMs = nowMs;

      const cfg = propsRef.current;
      if (!cfg.isPaused) {
        simTimeRef.current += dt * cfg.timeScale;
        lstRef.current =
          (lstRef.current + dt * cfg.timeScale * profile.rotationSpeed + Math.PI * 2) %
          (Math.PI * 2);
      }

      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) {
        rafId = requestAnimationFrame(loop);
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = requestAnimationFrame(loop);
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = container.clientWidth;
      const h = container.clientHeight;
      const tw = Math.floor(w * dpr);
      const th = Math.floor(h * dpr);
      if (canvas.width !== tw || canvas.height !== th) {
        canvas.width = tw;
        canvas.height = th;
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
      }

      const liveObjects = objectsRef.current;
      const rawPlanet = liveObjects.find(o => o.id === planetId) ?? null;
      const swallowed = !rawPlanet;
      const interpDt = cfg.isPaused
        ? 0
        : Math.min(0.12, Math.max(0, nowSec - syncTimestampRef.current)) * cfg.timeScale;

      const myX = rawPlanet ? rawPlanet.pos.x + rawPlanet.vel.x * interpDt : 10;
      const myY = rawPlanet ? rawPlanet.pos.y + rawPlanet.vel.y * interpDt : 0;
      const rs = getSchwarzschildRadius(cfg.blackHoleMass);
      const bhDist = Math.hypot(myX, myY);
      const distRs = bhDist / Math.max(1, rs);
      const dilation = getTimeDilationFactor(bhDist, rs);
      const speed = rawPlanet ? Math.hypot(rawPlanet.vel.x, rawPlanet.vel.y) : 0;
      const speedPctC = Math.min(99.9, (speed / C) * 100);
      const tidalStretch = rawPlanet ? getTidalStretch(bhDist, rs, rawPlanet.radius) : 1;

      const latRad = (cfg.latitudeDeg * Math.PI) / 180;
      const effOblDeg =
        cfg.epochObliquityDeg > 90 ? 180 - cfg.epochObliquityDeg : cfg.epochObliquityDeg;
      const obliquityRad = (Math.max(0.05, Math.min(89, effOblDeg)) * Math.PI) / 180;

      // Central Black Hole direction from our planet
      const bhLon = Math.atan2(-myY, -myX);
      const bhEq = eclipticToEquatorial(bhLon, 0.14, obliquityRad);
      if (!hasCenteredBhRef.current) {
        hasCenteredBhRef.current = true;
        lstRef.current = (bhEq.raRad - 0.55 + Math.PI * 2) % (Math.PI * 2);
        const initBhAa = equatorialToAltAz(bhEq.raRad, bhEq.decRad, lstRef.current, latRad);
        viewAzRef.current = initBhAa.az;
        viewAltRef.current = Math.max(0.24, Math.min(0.85, initBhAa.alt));
      }

      const activeLst =
        (lstRef.current + ((cfg.dayOfYear - 79) / 365) * Math.PI * 2 + Math.PI * 2) %
        (Math.PI * 2);
      const bhAltAz = equatorialToAltAz(bhEq.raRad, bhEq.decRad, activeLst, latRad);
      const bhAltDeg = (bhAltAz.alt * 180) / Math.PI;

      // Build live target coordinate table for GoTo & Sidereal Tracking
      const liveTargetCoords = new Map<string, { alt: number; az: number }>();
      const frameGoToList: TelescopeGoToTarget[] = [];

      liveTargetCoords.set('central_bh', { alt: bhAltAz.alt, az: bhAltAz.az });
      frameGoToList.push({
        id: 'central_bh',
        name: cfg.centralBlackHoleName,
        catalogId: `${distRs.toFixed(1)} Rs · Central BH`,
        category: 'local',
        altDeg: bhAltDeg,
        azDeg: (bhAltAz.az * 180) / Math.PI,
      });

      // Parent planet when on a moon
      let parentPos: { alt: number; az: number } | null = null;
      if (activeMoon) {
        const moonOrbitAngle = getEpochMoonOrbitalAngle(
          activeMoon.initialPhase,
          activeMoon.orbitPeriodHours,
          cfg.epochYear,
          cfg.dayOfYear,
          simTimeRef.current * 8
        );
        const parentAz =
          (bhAltAz.az + 0.62 + Math.sin(moonOrbitAngle) * 0.06 + Math.PI * 2) % (Math.PI * 2);
        const parentAlt =
          ((Math.max(18, 42 - Math.abs(cfg.latitudeDeg) * 0.35) +
            Math.cos(moonOrbitAngle) * 2.5) *
            Math.PI) /
          180;
        parentPos = { alt: parentAlt, az: parentAz };
        liveTargetCoords.set('parent_planet', parentPos);
        frameGoToList.push({
          id: 'parent_planet',
          name: presetLabel,
          catalogId: `Parent · ${activeMoon.parentAngularSizeDeg.toFixed(1)}°`,
          category: 'local',
          altDeg: (parentAlt * 180) / Math.PI,
          azDeg: (parentAz * 180) / Math.PI,
        });
      }

      // Live sandbox sibling objects
      const sandboxFrames: Array<{
        obj: CelestialObject;
        alt: number;
        az: number;
        relDist: number;
      }> = [];
      for (let i = 0; i < liveObjects.length; i++) {
        const obj = liveObjects[i];
        if (obj.id === planetId || obj.type === CelestialType.GAS_CLOUD || obj.mass <= 0) continue;
        const ox = obj.pos.x + obj.vel.x * interpDt;
        const oy = obj.pos.y + obj.vel.y * interpDt;
        const rdx = ox - myX;
        const rdy = oy - myY;
        const relDist = Math.hypot(rdx, rdy);
        if (relDist < 1) continue;
        const lon = Math.atan2(rdy, rdx);
        const latSpread = (((i * 7) % 9) - 4) * 0.038;
        const eq = eclipticToEquatorial(lon, latSpread, obliquityRad);
        const aa = equatorialToAltAz(eq.raRad, eq.decRad, activeLst, latRad);
        sandboxFrames.push({ obj, alt: aa.alt, az: aa.az, relDist });
        liveTargetCoords.set(obj.id, { alt: aa.alt, az: aa.az });
        frameGoToList.push({
          id: obj.id,
          name: obj.name || obj.type,
          catalogId: `${(relDist / Math.max(1, rs)).toFixed(1)} Rs · ${obj.type}`,
          category: 'local',
          altDeg: (aa.alt * 180) / Math.PI,
          azDeg: (aa.az * 180) / Math.PI,
        });
      }

      // Visible moons
      const visibleMoons = activeMoon
        ? availableMoons.filter(m => m.id !== activeMoon.id)
        : availableMoons;
      const moonFrames: Array<{ moon: SkyMoonSpec; alt: number; az: number }> = [];
      for (const moon of visibleMoons) {
        const moonLon = getEpochMoonOrbitalAngle(
          moon.initialPhase,
          moon.orbitPeriodHours,
          cfg.epochYear,
          cfg.dayOfYear,
          simTimeRef.current * 10
        );
        const moonLat = Math.sin(moonLon) * ((moon.inclinationDeg * Math.PI) / 180);
        const mEq = eclipticToEquatorial(moonLon, moonLat, obliquityRad * 0.85);
        const mAltAz = equatorialToAltAz(mEq.raRad, mEq.decRad, activeLst, latRad);
        const id = `moon:${moon.id}`;
        moonFrames.push({ moon, alt: mAltAz.alt, az: mAltAz.az });
        liveTargetCoords.set(id, { alt: mAltAz.alt, az: mAltAz.az });
        frameGoToList.push({
          id,
          name: moon.name,
          catalogId: `Moon · ${moon.angularSizeDeg.toFixed(2)}°`,
          category: 'local',
          altDeg: (mAltAz.alt * 180) / Math.PI,
          azDeg: (mAltAz.az * 180) / Math.PI,
        });
      }

      // Deep-sky catalog objects
      const dsoFrames: Array<{ dso: (typeof deepSkyObjects)[number]; alt: number; az: number }> = [];
      for (const dso of deepSkyObjects) {
        const aa = equatorialToAltAz(dso.raRad, dso.decRad, activeLst, latRad);
        dsoFrames.push({ dso, alt: aa.alt, az: aa.az });
        liveTargetCoords.set(dso.id, { alt: aa.alt, az: aa.az });
        frameGoToList.push({
          id: dso.id,
          name: dso.name,
          catalogId: dso.catalogId,
          category:
            dso.kind === 'galaxy'
              ? 'galaxy'
              : dso.kind === 'double_star'
                ? 'star'
                : 'nebula',
          altDeg: (aa.alt * 180) / Math.PI,
          azDeg: (aa.az * 180) / Math.PI,
          magLabel: `mag ${dso.mag.toFixed(1)}`,
        });
      }

      // Notable stars in GoTo list
      const starNotableIds = new Set(['sirius', 'vega', 'polaris', 'thuban', 'betelgeuse', 'rigel', 'arcturus']);
      for (const s of catalogStars) {
        if (!starNotableIds.has(s.id) && cfg.trackingTargetId !== `star:${s.id}`) continue;
        const aa = equatorialToAltAz(s.raRad, s.decRad, activeLst, latRad);
        const id = `star:${s.id}`;
        liveTargetCoords.set(id, { alt: aa.alt, az: aa.az });
        if (starNotableIds.has(s.id)) {
          frameGoToList.push({
            id,
            name: s.name,
            catalogId: s.constellation,
            category: 'star',
            altDeg: (aa.alt * 180) / Math.PI,
            azDeg: (aa.az * 180) / Math.PI,
            magLabel: `mag ${s.mag.toFixed(1)}`,
          });
        }
      }

      // Smooth GoTo slew & sidereal drive
      if (cfg.telescopeActive && cfg.trackingTargetId && !isDraggingRef.current) {
        const lockedPos = liveTargetCoords.get(cfg.trackingTargetId);
        if (lockedPos && lockedPos.alt > -0.05) {
          const targetAlt = Math.max(-0.08, Math.min(1.48, lockedPos.alt));
          const slewFactor = Math.min(1, dt * 8.5);
          viewAzRef.current = lerpAngle(viewAzRef.current, lockedPos.az, slewFactor);
          viewAltRef.current =
            viewAltRef.current + (targetAlt - viewAltRef.current) * slewFactor;
        }
      }

      // 1. Dynamic Relativistic Sky Scattering
      const atmoFactor = cfg.showAtmosphere ? profile.atmosphereDensity : 0;
      const diskGlow = Math.max(0, Math.min(1, (bhAltDeg + 18) / 48));
      const redshiftGlow = distRs < 4.5 ? Math.max(0, Math.min(1, (4.5 - distRs) / 3.5)) : 0;

      let zenithRgb = mixRgb(profile.nightZenithRgb, profile.dayZenithRgb, diskGlow * atmoFactor * 0.65);
      let horizonRgb = mixRgb(profile.nightHorizonRgb, profile.dayHorizonRgb, diskGlow * atmoFactor * 0.8);
      if (redshiftGlow > 0.05) {
        zenithRgb = mixRgb(zenithRgb, [48, 8, 12], redshiftGlow * 0.55);
        horizonRgb = mixRgb(horizonRgb, [145, 32, 22], redshiftGlow * 0.65);
      }
      const starVis = Math.max(0.28, 1 - diskGlow * atmoFactor * 0.55);

      // Compute Ground Telescope Optics
      const instrument = getInstrumentById(cfg.instrumentId);
      const eyepiece = getEyepieceById(cfg.eyepieceId);
      const optics = computeTelescopeOptics(
        instrument,
        eyepiece,
        profile.atmosphereDensity,
        Math.max(3, (viewAltRef.current * 180) / Math.PI),
        cfg.showAtmosphere,
        diskGlow * 0.55
      );
      lastOpticsRef.current = optics;

      const effStarVis = cfg.telescopeActive ? Math.max(starVis, 0.78) : starVis;

      // Seeing shimmer
      let shimmerAz = 0;
      let shimmerAlt = 0;
      if (cfg.telescopeActive && optics.seeingArcsec > 0.15) {
        const ampRad = ((optics.seeingArcsec * 0.1) / 3600) * (Math.PI / 180);
        shimmerAz =
          (Math.sin(nowMs * 0.017) * 0.6 + Math.cos(nowMs * 0.041) * 0.4) * ampRad;
        shimmerAlt =
          (Math.cos(nowMs * 0.023) * 0.6 + Math.sin(nowMs * 0.037) * 0.4) * ampRad;
      }

      // Camera 3D ENU basis
      const vAz = viewAzRef.current + shimmerAz;
      const vAlt = viewAltRef.current + shimmerAlt;
      const cosVA = Math.cos(vAlt);
      const sinVA = Math.sin(vAlt);
      const sinVz = Math.sin(vAz);
      const cosVz = Math.cos(vAz);

      const fwdX = cosVA * sinVz;
      const fwdY = cosVA * cosVz;
      const fwdZ = sinVA;
      const rightX = cosVz;
      const rightY = -sinVz;
      const rightZ = 0;
      const upX = -sinVA * sinVz;
      const upY = -sinVA * cosVz;
      const upZ = cosVA;

      const eyeR = Math.min(w, h) * 0.43;
      const activeFovDeg = cfg.telescopeActive ? optics.tfovDeg : fovDegRef.current;
      const fovRad = (activeFovDeg * Math.PI) / 180;
      const focal = cfg.telescopeActive
        ? eyeR / Math.tan(fovRad * 0.5)
        : (h * 0.5) / Math.tan(fovRad * 0.5);

      const projectAltAz = (
        alt: number,
        az: number
      ): { sx: number; sy: number; z: number } | null => {
        const ca = Math.cos(alt);
        const vx = ca * Math.sin(az);
        const vy = ca * Math.cos(az);
        const vz = Math.sin(alt);
        const z = vx * fwdX + vy * fwdY + vz * fwdZ;
        if (z <= 0.12) return null;
        const x = vx * rightX + vy * rightY + vz * rightZ;
        const y = vx * upX + vy * upY + vz * upZ;
        return {
          sx: w * 0.5 + (x / z) * focal,
          sy: h * 0.5 - (y / z) * focal,
          z,
        };
      };

      ctx.save();
      ctx.scale(dpr, dpr);

      const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
      skyGrad.addColorStop(0, rgbStr(zenithRgb));
      skyGrad.addColorStop(0.68, rgbStr(mixRgb(zenithRgb, horizonRgb, 0.55)));
      skyGrad.addColorStop(1, rgbStr(horizonRgb));
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      // Precompute central Black Hole screen position & angular radius for lensing
      const bhProj = bhAltAz.alt > -0.35 ? projectAltAz(bhAltAz.alt, bhAltAz.az) : null;
      const bhAngRad = Math.atan((rs * 1.35) / Math.max(rs * 1.05, bhDist));
      const maxBhR = cfg.telescopeActive ? eyeR * 0.92 : h * 0.34;
      const bhRadiusPx = Math.max(14, Math.min(maxBhR, Math.tan(bhAngRad) * focal));

      const applyBhLensing = (sx: number, sy: number): { sx: number; sy: number } | null => {
        if (!bhProj) return { sx, sy };
        const dx = sx - bhProj.sx;
        const dy = sy - bhProj.sy;
        const d = Math.hypot(dx, dy);
        if (d < bhRadiusPx * 1.02) return null;
        const einsteinR = bhRadiusPx * 1.85;
        if (d < einsteinR * 2.8) {
          const push = (einsteinR * einsteinR) / (d * 2.6);
          return { sx: sx + (dx / d) * push, sy: sy + (dy / d) * push };
        }
        return { sx, sy };
      };

      // 2. Milky Way Galactic Plane Band
      const mwScale = cfg.telescopeActive ? Math.min(1, optics.tfovDeg / 1.5) : 1;
      if (mwScale > 0.12) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (let i = 0; i < milkyWayBand.length; i++) {
          const pt = milkyWayBand[i];
          const aa = equatorialToAltAz(pt.raRad, pt.decRad, activeLst, latRad);
          if (aa.alt < -0.1) continue;
          const proj = projectAltAz(aa.alt, aa.az);
          if (!proj || proj.sx < -220 || proj.sx > w + 220 || proj.sy < -220 || proj.sy > h + 220) {
            continue;
          }
          const bandR = Math.min(240, 90 * (76 / Math.max(12, activeFovDeg)));
          const g = ctx.createRadialGradient(proj.sx, proj.sy, 0, proj.sx, proj.sy, bandR);
          g.addColorStop(0, `rgba(186, 214, 255, ${0.065 * effStarVis * mwScale})`);
          g.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(proj.sx, proj.sy, bandR, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 3. Gravitationally Lensed Background Starfield + Deep Telescope Field Stars
      ctx.save();
      for (let i = 0; i < bgStars.length; i++) {
        const s = bgStars[i];
        const aa = equatorialToAltAz(s.raRad, s.decRad, activeLst, latRad);
        if (aa.alt < -0.02) continue;
        const proj = projectAltAz(aa.alt, aa.az);
        if (!proj) continue;
        const lensed = applyBhLensing(proj.sx, proj.sy);
        if (!lensed) continue;
        const { sx, sy } = lensed;
        if (sx < -4 || sx > w + 4 || sy < -4 || sy > h + 4) continue;
        const alpha = Math.max(0.12, (1 - (s.mag - 3.5) / 3.2) * 0.78 * effStarVis);
        ctx.fillStyle = rgbStr(s.rgb, alpha);
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(0.75, 1.6 - (s.mag - 3.5) * 0.25), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      if (cfg.telescopeActive) {
        drawTelescopeFieldStars(
          ctx,
          w,
          h,
          focal,
          vAz,
          vAlt,
          activeLst,
          latRad,
          optics,
          instrument,
          effStarVis,
          (ra, dec) => equatorialToAltAz(ra, dec, activeLst, latRad),
          projectAltAz
        );
      }

      const hitTargets: HitTarget[] = [];

      // 3a. Messier / NGC Deep-Sky Catalog Objects (gravitationally lensed if near Black Hole!)
      for (const { dso, alt, az } of dsoFrames) {
        if (alt < -0.04) continue;
        const proj = projectAltAz(alt, az);
        if (!proj) continue;
        const lensed = applyBhLensing(proj.sx, proj.sy);
        if (!lensed) continue;
        if (
          lensed.sx < -420 ||
          lensed.sx > w + 420 ||
          lensed.sy < -420 ||
          lensed.sy > h + 420
        ) {
          continue;
        }
        const hitR = drawDeepSkyCatalogObject(
          ctx,
          dso,
          lensed.sx,
          lensed.sy,
          focal,
          effStarVis,
          cfg.telescopeActive,
          cfg.visualMode,
          cfg.telescopeActive ? optics : null,
          cfg.telescopeActive ? instrument : null
        );
        if (hitR <= 0) continue;

        if (cfg.showLabels && (cfg.telescopeActive || dso.mag <= 4.1)) {
          ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.fillStyle = cfg.telescopeActive
            ? 'rgba(253, 224, 71, 0.85)'
            : `rgba(196, 181, 253, ${0.72 * effStarVis})`;
          const lbl = dso.isPreEventProgenitor
            ? `${dso.name} (Pre-1054 Progenitor)`
            : `${dso.catalogId.split('·')[0].trim()} ${dso.name}`;
          ctx.fillText(lbl, lensed.sx + Math.min(48, hitR) + 6, lensed.sy + 3);
        }

        hitTargets.push({
          id: dso.id,
          sx: lensed.sx,
          sy: lensed.sy,
          r: Math.max(15, Math.min(55, hitR)),
          info: {
            id: dso.id,
            name: dso.name,
            subtitle: `${dso.catalogId} · ${dso.kindLabel}`,
            kind: 'dso',
            altDeg: (alt * 180) / Math.PI,
            azDeg: (az * 180) / Math.PI,
            recommendedEyepiece: dso.id === 'dso-m31' ? 'ep_40' : 'ep_25',
            facts: [
              { label: 'Apparent Mag', value: `${dso.mag.toFixed(1)} V` },
              {
                label: 'Angular Size',
                value: dso.binarySepArcsec
                  ? `${dso.binarySepArcsec}″ sep`
                  : `${dso.majorArcmin}′ × ${dso.minorArcmin}′`,
              },
              { label: 'Distance', value: dso.distanceLabel },
              { label: 'Constellation', value: dso.constellation },
            ],
            detail: dso.isPreEventProgenitor
              ? dso.preBirthNote || dso.summary
              : `${dso.summary} ${dso.visualNote}`,
          },
        });
      }

      // 3b. Axial Precession Circle & North/South Celestial Pole Reticles
      if (cfg.showPrecessionRing && (!cfg.telescopeActive || optics.tfovDeg > 2.5)) {
        drawPrecessionAndPoles(
          ctx,
          w,
          h,
          precessionCircle,
          (ra, dec) => equatorialToAltAz(ra, dec, activeLst, latRad),
          projectAltAz,
          effStarVis,
          '#fbbf24'
        );
      }

      // 3c. Real Hipparcos/Gaia Bright Stars & IAU Constellations
      const projectedBright = new Map<
        string,
        { sx: number; sy: number; alt: number; az: number; star: ProjectedSkyStar }
      >();
      for (let i = 0; i < catalogStars.length; i++) {
        const s = catalogStars[i];
        const aa = equatorialToAltAz(s.raRad, s.decRad, activeLst, latRad);
        if (aa.alt < -0.04) continue;
        const proj = projectAltAz(aa.alt, aa.az);
        if (!proj) continue;
        const lensed = applyBhLensing(proj.sx, proj.sy);
        if (!lensed) continue;
        projectedBright.set(s.id, { sx: lensed.sx, sy: lensed.sy, alt: aa.alt, az: aa.az, star: s });
      }

      if (cfg.showConstellations && effStarVis > 0.14 && !cfg.telescopeActive) {
        ctx.save();
        ctx.strokeStyle = `rgba(251, 191, 36, ${0.28 * effStarVis})`;
        ctx.lineWidth = 1.05;
        for (const con of IAU_CONSTELLATIONS) {
          let sumX = 0;
          let sumY = 0;
          let visCount = 0;
          for (const [idA, idB] of con.edges) {
            const pA = projectedBright.get(idA);
            const pB = projectedBright.get(idB);
            if (!pA || !pB) continue;
            if (pA.alt < 0 && pB.alt < 0) continue;
            if (Math.hypot(pA.sx - pB.sx, pA.sy - pB.sy) > Math.max(w, h) * 0.9) continue;
            ctx.beginPath();
            ctx.moveTo(pA.sx, pA.sy);
            ctx.lineTo(pB.sx, pB.sy);
            ctx.stroke();
            sumX += (pA.sx + pB.sx) * 0.5;
            sumY += (pA.sy + pB.sy) * 0.5;
            visCount += 1;
          }
          if (cfg.showLabels && visCount >= 2) {
            const lx = sumX / visCount;
            const ly = sumY / visCount;
            if (lx > 20 && lx < w - 20 && ly > 40 && ly < h - 40) {
              ctx.font = '600 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
              ctx.fillStyle = `rgba(253, 224, 71, ${0.52 * effStarVis})`;
              ctx.textAlign = 'center';
              ctx.fillText(con.name.toUpperCase(), lx, ly - 8);
              ctx.textAlign = 'start';
            }
          }
        }
        ctx.restore();
      }

      ctx.save();
      projectedBright.forEach(({ sx, sy, alt, az, star }) => {
        if (alt < -0.01 || sx < -60 || sx > w + 60 || sy < -60 || sy > h + 60) return;
        if (cfg.telescopeActive && star.id === 'albireo') return;
        const brightness = Math.max(0.25, Math.min(1, (3.9 - star.mag) / 4.9));
        const r = Math.max(1.2, Math.min(4.2, 1.2 + brightness * 2.9));
        const alpha = Math.min(1, (0.35 + brightness * 0.65) * effStarVis);

        if (cfg.telescopeActive) {
          drawTelescopeStarOptics(
            ctx,
            sx,
            sy,
            r,
            star.rgb,
            alpha,
            star.mag,
            instrument,
            optics,
            focal
          );
        } else {
          const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 3.0);
          glow.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
          glow.addColorStop(0.35, rgbStr(star.rgb, alpha * 0.72));
          glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(sx, sy, r * 3.0, 0, Math.PI * 2);
          ctx.fill();
        }

        const isNotablePole =
          star.id === 'polaris' ||
          star.id === 'thuban' ||
          star.id === 'vega' ||
          star.id === 'alderamin' ||
          star.id === 'kochab';

        if (cfg.showLabels && (cfg.telescopeActive || star.mag < 1.0 || isNotablePole)) {
          ctx.font = '500 9.5px ui-sans-serif, system-ui, sans-serif';
          ctx.fillStyle = isNotablePole
            ? `rgba(253, 224, 71, ${0.85 * effStarVis})`
            : `rgba(226, 232, 240, ${0.75 * effStarVis})`;
          ctx.fillText(star.name, sx + r + 4, sy + 3);
        }

        const driftDeg = star.properMotionShiftDeg ?? 0;
        hitTargets.push({
          id: `star:${star.id}`,
          sx,
          sy,
          r: Math.max(11, r + 6),
          info: {
            id: `star:${star.id}`,
            name: star.name,
            subtitle: `${star.constellation} · ${formatHistoricalYear(cfg.epochYear)}`,
            kind: 'star',
            altDeg: (alt * 180) / Math.PI,
            azDeg: (az * 180) / Math.PI,
            recommendedEyepiece: 'ep_12',
            facts: [
              { label: 'Apparent Mag', value: `${star.mag.toFixed(2)} V` },
              { label: 'Distance', value: `${star.distFromObserverLy.toFixed(1)} ly` },
              { label: 'Epoch', value: formatHistoricalYear(cfg.epochYear) },
              {
                label: 'Epoch Drift',
                value: driftDeg >= 0.05 ? `${driftDeg.toFixed(2)}° from J2000` : 'Minimal',
              },
            ],
            detail:
              star.historicalNote ||
              `Catalog star in ${star.constellation} projected for ${formatHistoricalYear(cfg.epochYear)} with axial precession, 3D proper motion, and gravitational lensing around ${cfg.centralBlackHoleName}.`,
          },
        });
      });
      ctx.restore();

      // 4. Saturn / Uranus Overhead Ring Arch
      if (profile.ringArch) {
        const ra = profile.ringArch;
        const ringInc = (ra.tiltDeg * Math.PI) / 180;
        ctx.save();
        for (let band = 0; band < 3; band++) {
          const elevOffset = (band - 1) * 0.08;
          ctx.beginPath();
          let started = false;
          for (let k = 0; k <= 90; k++) {
            const lon = (k / 90) * Math.PI * 2;
            const eq = eclipticToEquatorial(lon, elevOffset, ringInc);
            const aa = equatorialToAltAz(eq.raRad, eq.decRad, activeLst, latRad);
            if (aa.alt < -0.05) {
              started = false;
              continue;
            }
            const proj = projectAltAz(aa.alt, aa.az);
            if (!proj) {
              started = false;
              continue;
            }
            if (!started) {
              ctx.moveTo(proj.sx, proj.sy);
              started = true;
            } else {
              ctx.lineTo(proj.sx, proj.sy);
            }
          }
          ctx.strokeStyle = band === 1 ? ra.innerColor : ra.outerColor;
          ctx.lineWidth = band === 1 ? 12 : 6;
          ctx.globalAlpha = ra.opacity;
          ctx.stroke();
        }
        ctx.restore();
      }

      // 4b. Parent Planet Looming in the Sky when Standing on a Moon
      if (activeMoon && parentPos) {
        const pProj = projectAltAz(parentPos.alt, parentPos.az);
        if (pProj) {
          const parentAngRad = (activeMoon.parentAngularSizeDeg * Math.PI) / 180;
          const maxR = cfg.telescopeActive ? eyeR * 1.45 : h * 0.32;
          const parentR = Math.max(18, Math.min(maxR, Math.tan(parentAngRad * 0.5) * focal));
          const phaseAngle = bhAltAz.az - parentPos.az;
          const atmoVis = cfg.showAtmosphere
            ? Math.max(0.55, 1 - profile.atmosphereDensity * 0.38)
            : 1.0;

          drawParentPlanetInMoonSky(
            ctx,
            pProj.sx,
            pProj.sy,
            parentR,
            initialPlanet?.presetKey,
            initialPlanet?.color || '#38bdf8',
            phaseAngle,
            atmoVis
          );

          if (cfg.showLabels) {
            ctx.font = '600 11.5px ui-sans-serif, system-ui, sans-serif';
            ctx.fillStyle = '#e0f2fe';
            ctx.fillText(presetLabel, pProj.sx + Math.min(parentR, 140) + 10, pProj.sy - 2);
            ctx.font = '500 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.fillStyle = '#7dd3fc';
            ctx.fillText(
              `Parent Planet · ${activeMoon.parentAngularSizeDeg.toFixed(1)}°`,
              pProj.sx + Math.min(parentR, 140) + 10,
              pProj.sy + 11
            );
          }

          hitTargets.push({
            id: 'parent_planet',
            sx: pProj.sx,
            sy: pProj.sy,
            r: Math.max(22, Math.min(parentR, 140) + 8),
            info: {
              id: 'parent_planet',
              name: presetLabel,
              subtitle: `Parent World · Seen from ${activeMoon.shortName}`,
              kind: 'parent_planet',
              altDeg: (parentPos.alt * 180) / Math.PI,
              azDeg: (parentPos.az * 180) / Math.PI,
              recommendedEyepiece: 'ep_40',
              facts: [
                { label: 'Apparent Size', value: `${activeMoon.parentAngularSizeDeg.toFixed(1)}°` },
                { label: 'Moon Orbit', value: `${(activeMoon.orbitPeriodHours / 24).toFixed(2)} d` },
                { label: 'BH Distance', value: `${distRs.toFixed(1)} Rs` },
                { label: 'Epoch', value: formatHistoricalYear(cfg.epochYear) },
              ],
              detail: `${presetLabel} looms over ${activeMoon.shortName}’s horizon while both orbit ${cfg.centralBlackHoleName}.`,
            },
          });
        }
      }

      // 5. THE LOOMING CENTRAL BLACK HOLE
      if (bhProj) {
        const bx = bhProj.sx;
        const by = bhProj.sy;
        const br = bhRadiusPx;

        ctx.save();
        ctx.globalCompositeOperation = 'screen';

        const outerGlow = ctx.createRadialGradient(bx, by, br * 0.9, bx, by, br * 4.4);
        outerGlow.addColorStop(0, 'rgba(255, 240, 200, 0.85)');
        outerGlow.addColorStop(0.22, 'rgba(251, 146, 60, 0.52)');
        outerGlow.addColorStop(0.55, 'rgba(56, 189, 248, 0.16)');
        outerGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = outerGlow;
        ctx.beginPath();
        ctx.arc(bx, by, br * 4.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(-0.18);
        for (const archDir of [-1, 1]) {
          const archGrad = ctx.createRadialGradient(0, 0, br * 1.0, 0, 0, br * 1.95);
          archGrad.addColorStop(0, 'rgba(255, 248, 225, 0.92)');
          archGrad.addColorStop(0.45, 'rgba(251, 146, 60, 0.72)');
          archGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.strokeStyle = archGrad;
          ctx.lineWidth = Math.max(4, br * 0.34);
          ctx.beginPath();
          ctx.ellipse(
            0,
            0,
            br * 1.48,
            br * 1.38,
            0,
            archDir < 0 ? Math.PI : 0,
            archDir < 0 ? Math.PI * 2 : Math.PI
          );
          ctx.stroke();
        }
        ctx.restore();
        ctx.restore();

        ctx.fillStyle = '#000000';
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 244, 214, 0.92)';
        ctx.lineWidth = Math.max(1.5, br * 0.055);
        ctx.beginPath();
        ctx.arc(bx, by, br * 1.03, 0, Math.PI * 2);
        ctx.stroke();

        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(-0.18);
        ctx.globalCompositeOperation = 'screen';
        const diskW = br * 3.45;
        const diskH = br * 0.42;
        const dopplerGrad = ctx.createLinearGradient(-diskW, 0, diskW, 0);
        dopplerGrad.addColorStop(0, 'rgba(186, 230, 253, 0.0)');
        dopplerGrad.addColorStop(0.22, 'rgba(224, 242, 254, 0.95)');
        dopplerGrad.addColorStop(0.48, 'rgba(255, 245, 214, 0.92)');
        dopplerGrad.addColorStop(0.75, 'rgba(249, 115, 22, 0.68)');
        dopplerGrad.addColorStop(1, 'rgba(154, 52, 18, 0.0)');
        ctx.strokeStyle = dopplerGrad;
        ctx.lineWidth = Math.max(4, br * 0.26);
        ctx.beginPath();
        ctx.ellipse(0, 0, diskW, diskH, 0, 0.04, Math.PI - 0.04);
        ctx.stroke();
        ctx.restore();

        if (cfg.showLabels) {
          ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif';
          ctx.fillStyle = '#fde68a';
          ctx.fillText(cfg.centralBlackHoleName, bx + Math.min(br, 150) + 12, by - 4);
          ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.fillStyle = '#fb923c';
          ctx.fillText(
            `${distRs.toFixed(1)} Rs · Angular ${((bhAngRad * 360) / Math.PI).toFixed(1)}°`,
            bx + Math.min(br, 150) + 12,
            by + 10
          );
        }

        hitTargets.push({
          id: 'central_bh',
          sx: bx,
          sy: by,
          r: Math.max(20, Math.min(br, 150) * 1.1),
          info: {
            id: 'central_bh',
            name: cfg.centralBlackHoleName,
            subtitle: 'Central Supermassive Singularity',
            kind: 'sandbox',
            altDeg: bhAltDeg,
            azDeg: (bhAltAz.az * 180) / Math.PI,
            recommendedEyepiece: 'ep_40',
            facts: [
              { label: 'Distance', value: `${distRs.toFixed(2)} Rs` },
              { label: 'Sim Mass', value: `${cfg.blackHoleMass.toFixed(1)} M` },
              { label: 'Apparent Size', value: `${((bhAngRad * 360) / Math.PI).toFixed(1)}°` },
              { label: 'Time Dilation', value: `${dilation.toFixed(3)} dτ/dt` },
            ],
            detail:
              'The central black hole of your live sandbox as seen directly from this surface, complete with Doppler-beamed accretion disk and lensed Einstein arches.',
          },
        });
      }

      // 6. All Other Live Sandbox Bodies Overhead
      for (const { obj, alt, az, relDist } of sandboxFrames) {
        if (alt < -0.04) continue;
        const proj = projectAltAz(alt, az);
        if (!proj || proj.sx < -160 || proj.sx > w + 160 || proj.sy < -160 || proj.sy > h + 160) {
          continue;
        }
        const angSize = Math.atan((obj.radius * 1.15) / Math.max(12, relDist));
        const maxObjR = cfg.telescopeActive ? eyeR * 0.65 : 34;
        const dispR = Math.max(3.5, Math.min(maxObjR, Math.tan(angSize) * focal * 0.9));

        ctx.save();
        if (obj.type === CelestialType.BLACK_HOLE) {
          const halo = ctx.createRadialGradient(proj.sx, proj.sy, dispR * 0.8, proj.sx, proj.sy, dispR * 3.2);
          halo.addColorStop(0, '#fde68a');
          halo.addColorStop(0.35, `${obj.color}88`);
          halo.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(proj.sx, proj.sy, dispR * 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#000000';
          ctx.beginPath();
          ctx.arc(proj.sx, proj.sy, dispR, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = obj.color;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        } else if (obj.type === CelestialType.QUASAR) {
          ctx.globalCompositeOperation = 'screen';
          const jLen = Math.max(24, dispR * 5.2);
          ctx.strokeStyle = obj.color;
          ctx.lineWidth = Math.max(2, dispR * 0.35);
          ctx.beginPath();
          ctx.moveTo(proj.sx - jLen * 0.4, proj.sy - jLen * 0.85);
          ctx.lineTo(proj.sx + jLen * 0.4, proj.sy + jLen * 0.85);
          ctx.stroke();
          const qg = ctx.createRadialGradient(proj.sx, proj.sy, 0, proj.sx, proj.sy, dispR * 3.4);
          qg.addColorStop(0, '#ffffff');
          qg.addColorStop(0.35, obj.color);
          qg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = qg;
          ctx.beginPath();
          ctx.arc(proj.sx, proj.sy, dispR * 3.4, 0, Math.PI * 2);
          ctx.fill();
        } else if (obj.type === CelestialType.PULSAR) {
          ctx.globalCompositeOperation = 'screen';
          const bAng = nowSec * 6.5;
          const bLen = Math.max(20, dispR * 4.6);
          ctx.strokeStyle = `${obj.color}cc`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(proj.sx - Math.cos(bAng) * bLen, proj.sy - Math.sin(bAng) * bLen);
          ctx.lineTo(proj.sx + Math.cos(bAng) * bLen, proj.sy + Math.sin(bAng) * bLen);
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(proj.sx, proj.sy, dispR * 0.85, 0, Math.PI * 2);
          ctx.fill();
        } else if (cfg.telescopeActive && obj.type === CelestialType.PLANET && dispR >= 8) {
          drawParentPlanetInMoonSky(
            ctx,
            proj.sx,
            proj.sy,
            dispR,
            obj.presetKey,
            obj.color,
            bhAltAz.az - az,
            1.0
          );
        } else {
          const isStarLike =
            obj.type === CelestialType.STAR || obj.type === CelestialType.WHITE_DWARF;
          const g = ctx.createRadialGradient(
            proj.sx,
            proj.sy,
            0,
            proj.sx,
            proj.sy,
            dispR * (isStarLike ? 3.5 : 2.2)
          );
          g.addColorStop(0, isStarLike ? '#ffffff' : obj.color);
          g.addColorStop(0.35, `${obj.color}aa`);
          g.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(proj.sx, proj.sy, dispR * (isStarLike ? 3.5 : 2.2), 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = isStarLike ? '#ffffff' : obj.color;
          ctx.beginPath();
          ctx.arc(proj.sx, proj.sy, dispR, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        if (cfg.showLabels) {
          ctx.font = '600 10.5px ui-sans-serif, system-ui, sans-serif';
          ctx.fillStyle = '#e0f2fe';
          ctx.fillText(obj.name || obj.type, proj.sx + dispR + 6, proj.sy + 3);
        }

        const phMeta =
          obj.presetKey && obj.presetKey in COSMIC_PHENOMENA_PRESETS
            ? COSMIC_PHENOMENA_PRESETS[obj.presetKey as CosmicPhenomenonKey]
            : null;
        const bhMeta =
          obj.presetKey && obj.presetKey in BLACK_HOLE_PRESETS
            ? BLACK_HOLE_PRESETS[obj.presetKey as BlackHolePresetKey]
            : null;

        hitTargets.push({
          id: obj.id,
          sx: proj.sx,
          sy: proj.sy,
          r: Math.max(14, dispR + 7),
          info: {
            id: obj.id,
            name: obj.name || obj.type,
            subtitle: `Live Sandbox ${obj.type}`,
            kind: 'sandbox',
            altDeg: (alt * 180) / Math.PI,
            azDeg: (az * 180) / Math.PI,
            recommendedEyepiece: 'ep_12',
            facts: [
              { label: 'Distance', value: `${(relDist / Math.max(1, rs)).toFixed(1)} Rs` },
              { label: 'Sim Mass', value: `${obj.mass.toFixed(1)} M` },
              { label: 'Type', value: phMeta?.category || bhMeta?.category || obj.type },
              { label: 'Apparent Size', value: `${((angSize * 360) / Math.PI).toFixed(2)}°` },
            ],
            detail:
              phMeta?.summary ||
              bhMeta?.summary ||
              `Live ${obj.type.toLowerCase()} currently orbiting inside your Black Hole Sandbox.`,
          },
        });
      }

      // 6a. Natural Moons of this Sandbox Planet
      for (const { moon, alt, az } of moonFrames) {
        if (alt < -0.05) continue;
        const proj = projectAltAz(alt, az);
        if (!proj || proj.sx < -240 || proj.sx > w + 240 || proj.sy < -240 || proj.sy > h + 240) {
          continue;
        }
        const trueMoonR = Math.tan(((moon.angularSizeDeg * 0.5) * Math.PI) / 180) * focal;
        const moonR = cfg.telescopeActive
          ? Math.max(6, Math.min(eyeR * 1.35, trueMoonR))
          : Math.max(4.5, Math.min(24, ((moon.angularSizeDeg * Math.PI) / 180) * focal * 1.1));

        if (cfg.telescopeActive) {
          drawTelescopeResolvedMoon(ctx, proj.sx, proj.sy, moonR, moon.color, moon.id, bhAltAz.az - az);
        } else {
          ctx.save();
          const mGlow = ctx.createRadialGradient(proj.sx, proj.sy, moonR * 0.4, proj.sx, proj.sy, moonR * 2.4);
          mGlow.addColorStop(0, `${moon.color}88`);
          mGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = mGlow;
          ctx.beginPath();
          ctx.arc(proj.sx, proj.sy, moonR * 2.4, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = moon.color;
          ctx.beginPath();
          ctx.arc(proj.sx, proj.sy, moonR, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        if (cfg.showLabels) {
          ctx.font = '600 10.5px ui-sans-serif, system-ui, sans-serif';
          ctx.fillStyle = '#fde68a';
          ctx.fillText(moon.name, proj.sx + Math.min(moonR, 120) + 6, proj.sy + 3);
        }

        hitTargets.push({
          id: `moon:${moon.id}`,
          sx: proj.sx,
          sy: proj.sy,
          r: Math.max(15, Math.min(moonR, 120) + 8),
          info: {
            id: `moon:${moon.id}`,
            name: moon.name,
            subtitle: `Natural Satellite of ${presetLabel}`,
            kind: 'moon',
            moonSpec: moon,
            altDeg: (alt * 180) / Math.PI,
            azDeg: (az * 180) / Math.PI,
            recommendedEyepiece: 'ep_25',
            facts: [
              { label: 'Parent World', value: presetLabel },
              { label: 'Apparent Size', value: `${moon.angularSizeDeg.toFixed(2)}°` },
              { label: 'Orbit Period', value: `${(moon.orbitPeriodHours / 24).toFixed(2)} d` },
              { label: 'Parent From Moon', value: `${moon.parentAngularSizeDeg.toFixed(1)}°` },
            ],
            detail: moon.detail,
          },
        });
      }

      hitTargetsRef.current = hitTargets;

      // 6b. Hover & Selection Reticles
      const hovId = hoveredIdRef.current;
      const selId = inspectedIdRef.current;
      if (hovId || selId) {
        ctx.save();
        for (const item of hitTargets) {
          const isSel = item.id === selId;
          const isHov = item.id === hovId && !isSel;
          if (!isSel && !isHov) continue;
          const r = Math.max(13, item.r) + (isSel ? Math.sin(nowMs * 0.005) * 2 : 0);
          ctx.strokeStyle = isSel ? '#38bdf8' : 'rgba(226, 232, 240, 0.78)';
          ctx.lineWidth = isSel ? 1.8 : 1.2;
          ctx.setLineDash(isSel ? [4, 3] : []);
          ctx.beginPath();
          ctx.arc(item.sx, item.sy, r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.restore();
      }

      // 7. Planetary or Lunar Horizon Silhouette
      ctx.save();
      const horizonPts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i <= 64; i++) {
        const screenX = (i / 64) * w;
        const dxNorm = (screenX - w * 0.5) / focal;
        const rayX = fwdX + dxNorm * rightX;
        const rayY = fwdY + dxNorm * rightY;
        const az = (Math.atan2(rayX, rayY) + Math.PI * 2) % (Math.PI * 2);
        let ridgeAlt = 0.015;
        if (profile.horizonType === 'mountains') {
          ridgeAlt = 0.025 + Math.sin(az * 7) * 0.018 + Math.sin(az * 17 + 1.2) * 0.01;
        } else if (profile.horizonType === 'cratered' || profile.horizonType === 'lava') {
          ridgeAlt = 0.02 + Math.abs(Math.sin(az * 9 + 0.5)) * 0.02;
        } else {
          ridgeAlt = 0.012 + Math.sin(az * 5) * 0.006;
        }
        const p = projectAltAz(ridgeAlt, az);
        if (p) horizonPts.push({ x: screenX, y: p.sy });
      }
      if (horizonPts.length > 2) {
        const minY = Math.min(...horizonPts.map(p => p.y));
        const hGrad = ctx.createLinearGradient(0, Math.min(minY, h - 40), 0, h);
        hGrad.addColorStop(0, profile.horizonColorTop);
        hGrad.addColorStop(1, profile.horizonColorBottom);
        ctx.fillStyle = hGrad;
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (const pt of horizonPts) ctx.lineTo(pt.x, pt.y);
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // 8. Ground-Based Visual Telescope Optical Eyepiece Overlay
      if (cfg.telescopeActive) {
        drawTelescopeEyepieceOverlay(
          ctx,
          w,
          h,
          optics,
          instrument,
          cfg.visualMode,
          cfg.showReticle,
          cfg.trackingTargetName,
          '#fbbf24'
        );
      }

      ctx.restore();

      if (nowMs - lastHudSync > 140) {
        lastHudSync = nowMs;
        setHudState({
          azDeg: Math.round(((viewAzRef.current * 180) / Math.PI + 360) % 360),
          altDeg: Math.round((viewAltRef.current * 180) / Math.PI),
          distRs,
          dilation,
          speedPctC,
          tidalStretch,
          swallowed,
        });

        if (cfg.telescopeActive) {
          setLiveOptics(optics);
          setGoToTargets(frameGoToList);
        }

        const activeSelId = inspectedIdRef.current;
        if (activeSelId) {
          const liveHit = hitTargets.find(h => h.id === activeSelId);
          setInspected(prev => {
            if (!prev || prev.id !== activeSelId) return prev;
            if (!liveHit) return { ...prev, isBelowHorizon: true };
            return { ...liveHit.info, isBelowHorizon: false };
          });
        }
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [
    planetId,
    presetLabel,
    initialPlanet?.presetKey,
    initialPlanet?.color,
    profile,
    activeMoon,
    availableMoons,
    catalogStars,
    bgStars,
    milkyWayBand,
    precessionCircle,
    deepSkyObjects,
  ]);

  const handleMouseDown = (e: React.MouseEvent) => {
    isDraggingRef.current = true;
    didDragRef.current = false;
    lastPointerRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDraggingRef.current) {
      const dx = e.clientX - lastPointerRef.current.x;
      const dy = e.clientY - lastPointerRef.current.y;
      if (Math.hypot(dx, dy) > 3) {
        didDragRef.current = true;
        if (trackingTargetId) {
          setTrackingTargetId(null);
          setTrackingTargetName(null);
        }
      }
      const activeFov = telescopeActive ? lastOpticsRef.current.tfovDeg : fovDegRef.current;
      const sens = (activeFov / 76) * 0.0038;
      viewAzRef.current = (viewAzRef.current - dx * sens + Math.PI * 2) % (Math.PI * 2);
      viewAltRef.current = Math.max(-0.12, Math.min(1.48, viewAltRef.current + dy * sens));
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
      return;
    }

    if (canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      let bestId: string | null = null;
      let bestD = Infinity;
      for (const item of hitTargetsRef.current) {
        const d = Math.hypot(mx - item.sx, my - item.sy);
        if (d <= item.r && d < bestD) {
          bestD = d;
          bestId = item.id;
        }
      }
      hoveredIdRef.current = bestId;
      setIsHoveringBody(bestId !== null);
    }
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    if (!didDragRef.current && canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      let best: HitTarget | null = null;
      let bestD = Infinity;
      for (const item of hitTargetsRef.current) {
        const d = Math.hypot(mx - item.sx, my - item.sy);
        if (d <= item.r && d < bestD) {
          bestD = d;
          best = item;
        }
      }
      setInspected(best ? best.info : null);
    }
    isDraggingRef.current = false;
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (telescopeActive) {
      const now = performance.now();
      if (now - lastWheelStepMsRef.current < 160) return;
      lastWheelStepMsRef.current = now;
      const idx = TELESCOPE_EYEPIECES.findIndex(ep => ep.id === eyepieceId);
      const nextIdx =
        e.deltaY < 0
          ? Math.min(TELESCOPE_EYEPIECES.length - 1, idx + 1)
          : Math.max(0, idx - 1);
      if (nextIdx !== idx) {
        setEyepieceId(TELESCOPE_EYEPIECES[nextIdx].id);
      }
      return;
    }

    const nextFov = Math.max(24, Math.min(104, fovDegRef.current + e.deltaY * 0.04));
    fovDegRef.current = nextFov;
    setShowZoomDeployHint(nextFov <= 38);
  };

  const pinchDistRef = useRef<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      isDraggingRef.current = false;
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      pinchDistRef.current = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      return;
    }
    if (e.touches.length === 1) {
      pinchDistRef.current = null;
      isDraggingRef.current = true;
      didDragRef.current = false;
      lastPointerRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchDistRef.current !== null) {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dist = Math.max(10, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY));
      const delta = pinchDistRef.current - dist;
      if (!telescopeActive) {
        const nextFov = Math.max(24, Math.min(104, fovDegRef.current + delta * 0.16));
        fovDegRef.current = nextFov;
        setShowZoomDeployHint(nextFov <= 38);
      }
      pinchDistRef.current = dist;
      return;
    }
    if (e.touches.length === 1 && isDraggingRef.current) {
      const t = e.touches[0];
      const dx = t.clientX - lastPointerRef.current.x;
      const dy = t.clientY - lastPointerRef.current.y;
      if (Math.hypot(dx, dy) > 5) {
        didDragRef.current = true;
        if (trackingTargetId) {
          setTrackingTargetId(null);
          setTrackingTargetName(null);
        }
      }
      const activeFov = telescopeActive ? lastOpticsRef.current.tfovDeg : fovDegRef.current;
      const sens = (activeFov / 76) * 0.0044;
      viewAzRef.current = (viewAzRef.current - dx * sens + Math.PI * 2) % (Math.PI * 2);
      viewAltRef.current = Math.max(-0.12, Math.min(1.48, viewAltRef.current + dy * sens));
      lastPointerRef.current = { x: t.clientX, y: t.clientY };
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length < 2) pinchDistRef.current = null;
    if (e.touches.length > 0) return;
    if (!didDragRef.current && canvasRef.current && e.changedTouches.length > 0) {
      const t = e.changedTouches[0];
      const rect = canvasRef.current.getBoundingClientRect();
      const mx = t.clientX - rect.left;
      const my = t.clientY - rect.top;
      let best: HitTarget | null = null;
      let bestD = Infinity;
      for (const item of hitTargetsRef.current) {
        const d = Math.hypot(mx - item.sx, my - item.sy);
        if (d <= item.r + 12 && d < bestD) {
          bestD = d;
          best = item;
        }
      }
      setInspected(best ? best.info : null);
    }
    isDraggingRef.current = false;
  };

  return (
    <div
      ref={containerRef}
      className={`fixed inset-0 z-50 bg-[#02050d] select-none overflow-hidden ${
        isHoveringBody ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'
      }`}
    >
      <canvas
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
          isDraggingRef.current = false;
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        onWheel={handleWheel}
        className="block w-full h-full touch-none"
      />

      {/* Top Sandbox Sky Header, Moon Switcher & Relativistic Telemetry Strip */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-1.5 pointer-events-none max-w-[96vw]">
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2.5 bg-slate-950/88 backdrop-blur-xl border border-amber-500/40 rounded-full px-4 py-1.5 shadow-2xl">
          <button
            onClick={onExit}
            className="flex items-center gap-1.5 text-xs font-semibold text-cyan-300 hover:text-cyan-200 transition"
          >
            <ArrowLeft size={14} /> Return to Sandbox Orbit
          </button>
          <span className="text-slate-700">|</span>
          <span className="text-xs font-semibold text-white">
            {telescopeActive ? `Telescope on ${surfaceName}` : `Sandbox Sky from ${surfaceName}`}
          </span>
          <span className="text-[10px] font-mono text-amber-300">
            {formatHistoricalYear(epochYear)}
          </span>
          <span className="text-[10px] font-mono text-amber-300/80 hidden lg:inline">
            · {hudState.distRs.toFixed(1)} Rs · dτ/dt {hudState.dilation.toFixed(3)} · {hudState.speedPctC.toFixed(1)}% c
          </span>
        </div>

        {/* Planet / Moon Surface Switcher Strip */}
        {availableMoons.length > 0 && (
          <div className="pointer-events-auto flex items-center gap-1 bg-slate-950/80 backdrop-blur-md border border-slate-800 rounded-full px-2 py-0.5 text-[10px] font-mono shadow-lg">
            <Moon size={11} className="text-amber-300 ml-1 mr-0.5" />
            <span className="text-slate-400 mr-1 hidden sm:inline">Surface:</span>
            <button
              type="button"
              onClick={() => {
                setActiveMoonId(null);
                setInspected(null);
              }}
              className={`px-2 py-0.5 rounded-full transition ${
                activeMoonId === null
                  ? 'bg-amber-500/30 text-amber-100 border border-amber-400/60 font-semibold'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              {presetLabel}
            </button>
            {availableMoons.map(m => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setActiveMoonId(m.id);
                  setInspected(null);
                }}
                className={`px-2 py-0.5 rounded-full transition ${
                  activeMoonId === m.id
                    ? 'bg-cyan-500/30 text-cyan-100 border border-cyan-400/60 font-semibold'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
                title={`Land on ${m.name} surface`}
              >
                {m.shortName}
              </button>
            ))}
          </div>
        )}

        {/* Live Compass Strip */}
        <div className="bg-slate-950/75 backdrop-blur-md border border-slate-800/90 rounded-full px-4 py-1 flex items-center gap-3 text-[10px] font-mono text-slate-300 shadow-lg">
          <Compass size={12} className="text-amber-400" />
          <span>AZ {hudState.azDeg}°</span>
          <span>ALT {hudState.altDeg}°</span>
          <span className="text-slate-600">·</span>
          <div className="flex items-center gap-2">
            {COMPASS_POINTS.map(cp => {
              const diff = Math.abs(((cp.deg - hudState.azDeg + 540) % 360) - 180);
              return (
                <span
                  key={cp.label}
                  className={diff < 25 ? 'text-amber-300 font-bold' : 'text-slate-500'}
                >
                  {cp.label}
                </span>
              );
            })}
          </div>
        </div>

        {/* Deep-Zoom Quick Deploy Telescope Prompt */}
        {!telescopeActive && !hudState.swallowed && showZoomDeployHint && (
          <button
            type="button"
            onClick={() => {
              setTelescopeActive(true);
              setShowZoomDeployHint(false);
            }}
            className="pointer-events-auto mt-1 px-4 py-1.5 rounded-full bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 border border-amber-300/60 text-white text-xs font-semibold flex items-center gap-2 shadow-2xl transition animate-pulse"
          >
            <Telescope size={14} /> Deploy Ground Visual Telescope Here
          </button>
        )}

        {/* Tidal Disruption Warning Banner */}
        {!hudState.swallowed && hudState.tidalStretch > 1.25 && (
          <div className="bg-rose-950/90 border border-rose-500/70 text-rose-200 px-3.5 py-1 rounded-full text-[10px] font-mono flex items-center gap-1.5 shadow-xl animate-pulse">
            <AlertTriangle size={12} className="text-rose-400" />
            TIDAL DISRUPTION ZONE ({hudState.distRs.toFixed(2)} Rs · Stretch {hudState.tidalStretch.toFixed(2)}×)
          </div>
        )}
      </div>

      {/* Historical Epoch & Time-Period Selector */}
      {!hudState.swallowed && (
        <EpochTimeControl
          epochYear={epochYear}
          dayOfYear={dayOfYear}
          bodyName={surfaceName}
          obliquityDeg={epochObliquityDeg}
          precessionPeriodYears={precessionSpec.precessionPeriodYears}
          poleInfo={poleInfo}
          showPrecessionRing={showPrecessionRing}
          accent="amber"
          onChangeEpochYear={setEpochYear}
          onChangeDayOfYear={setDayOfYear}
          onTogglePrecessionRing={() => setShowPrecessionRing(v => !v)}
          onLookAtNorthPole={handleLookAtNorthPole}
        />
      )}

      {/* Ground-Based Visual Telescope Control HUD & GoTo Finder */}
      {telescopeActive && !hudState.swallowed && (
        <TelescopeControlPanel
          surfaceName={surfaceName}
          instrumentId={instrumentId}
          eyepieceId={eyepieceId}
          visualMode={visualMode}
          optics={liveOptics}
          showReticle={showReticle}
          trackingTargetId={trackingTargetId}
          trackingTargetName={trackingTargetName}
          targets={goToTargets}
          accent="amber"
          onChangeInstrument={setInstrumentId}
          onChangeEyepiece={setEyepieceId}
          onChangeVisualMode={setVisualMode}
          onToggleReticle={() => setShowReticle(v => !v)}
          onToggleTracking={() => {
            if (trackingTargetId) {
              setTrackingTargetId(null);
              setTrackingTargetName(null);
            } else {
              const best = goToTargets
                .filter(t => t.altDeg > 2)
                .sort((a, b) => {
                  const da = Math.hypot(
                    a.altDeg - hudState.altDeg,
                    ((a.azDeg - hudState.azDeg + 540) % 360) - 180
                  );
                  const db = Math.hypot(
                    b.altDeg - hudState.altDeg,
                    ((b.azDeg - hudState.azDeg + 540) % 360) - 180
                  );
                  return da - db;
                })[0];
              if (best) {
                setTrackingTargetId(best.id);
                setTrackingTargetName(best.name);
              }
            }
          }}
          onSlewToTarget={handleSlewToGoToTarget}
          onStowTelescope={() => {
            setTelescopeActive(false);
            setTrackingTargetId(null);
            setTrackingTargetName(null);
          }}
        />
      )}

      {/* Event Horizon Crossed — Signal Lost Overlay */}
      {hudState.swallowed && (
        <div className="absolute inset-0 z-30 bg-black/85 backdrop-blur-md flex items-center justify-center p-6">
          <div className="max-w-md bg-slate-950/95 border border-rose-500/60 rounded-2xl p-6 text-center shadow-2xl space-y-3">
            <AlertTriangle size={32} className="mx-auto text-rose-400" />
            <h2 className="text-lg font-bold text-white">Event Horizon Crossed — Signal Lost</h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              <strong>{presetLabel}</strong> crossed the Schwarzschild radius (1.0 Rs) of{' '}
              <strong>{centralBlackHoleName}</strong>. All outgoing light cones are now directed
              inward toward the singularity.
            </p>
            <button
              onClick={onExit}
              className="mt-2 px-5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition"
            >
              Return to Sandbox Orbit
            </button>
          </div>
        </div>
      )}

      {/* Clicked Sandbox Sky Object Inspector */}
      {inspected && !hudState.swallowed && !telescopeActive && (
        <div className="absolute top-24 right-4 z-20 w-80 bg-slate-950/92 backdrop-blur-xl border border-amber-500/50 rounded-2xl p-4 shadow-2xl text-slate-200">
          <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-2">
            <div>
              <h3 className="text-sm font-semibold text-white">{inspected.name}</h3>
              <p className="text-[10px] font-mono text-amber-300">{inspected.subtitle}</p>
            </div>
            <button
              onClick={() => setInspected(null)}
              className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
            >
              <X size={14} />
            </button>
          </div>
          <div className="mt-2.5 space-y-2 text-xs">
            <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono">
              <div className="bg-slate-900 rounded-lg p-1.5 border border-slate-800">
                <span className="text-slate-400 block text-[9px]">LIVE ALTITUDE</span>
                <span
                  className={
                    inspected.isBelowHorizon
                      ? 'text-amber-400 font-semibold'
                      : 'text-white font-semibold'
                  }
                >
                  {inspected.isBelowHorizon ? 'Below Horizon' : `${inspected.altDeg.toFixed(1)}°`}
                </span>
              </div>
              <div className="bg-slate-900 rounded-lg p-1.5 border border-slate-800">
                <span className="text-slate-400 block text-[9px]">LIVE AZIMUTH</span>
                <span className="text-white font-semibold">{inspected.azDeg.toFixed(1)}°</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
              {inspected.facts.map(f => (
                <div key={f.label} className="bg-slate-900/75 rounded-lg p-1.5 border border-slate-800/90">
                  <span className="text-slate-400 block text-[9px] uppercase">{f.label}</span>
                  <span className="text-slate-100 font-mono font-medium truncate block">{f.value}</span>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">{inspected.detail}</p>

            {!inspected.isBelowHorizon && (
              <button
                onClick={() =>
                  handleDeployOnTarget(
                    inspected.id,
                    inspected.name,
                    inspected.altDeg,
                    inspected.azDeg,
                    inspected.recommendedEyepiece
                  )
                }
                className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white font-semibold text-[11px] flex items-center justify-center gap-1.5 transition shadow-lg"
              >
                <Telescope size={13} /> Observe in Ground Telescope
              </button>
            )}

            {inspected.moonSpec && (
              <button
                onClick={() => {
                  const targetMoon = inspected.moonSpec!;
                  setInspected(null);
                  setActiveMoonId(targetMoon.id);
                }}
                className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white font-semibold text-[11px] flex items-center justify-center gap-1.5 transition shadow-lg"
              >
                <Moon size={13} /> Land on {inspected.moonSpec.shortName} Surface
              </button>
            )}

            {inspected.kind === 'parent_planet' && (
              <button
                onClick={() => {
                  setInspected(null);
                  setActiveMoonId(null);
                }}
                className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white font-semibold text-[11px] flex items-center justify-center gap-1.5 transition shadow-lg"
              >
                <Eye size={13} /> Return to {presetLabel} Surface
              </button>
            )}
          </div>
        </div>
      )}

      {/* Bottom Controls Dock */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-2.5 bg-slate-950/88 backdrop-blur-xl border border-slate-700/80 rounded-2xl px-4 py-2.5 shadow-2xl max-w-[96vw]">
        <button
          onClick={onTogglePause}
          className={`p-2 rounded-xl text-white transition ${
            isPaused ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-cyan-600 hover:bg-cyan-500'
          }`}
          title="Play / Pause Simulation (Space)"
        >
          {isPaused ? <Play size={14} /> : <Pause size={14} />}
        </button>

        <div className="flex items-center gap-1 pr-2 border-r border-slate-800">
          {SANDBOX_SPEEDS.map(r => (
            <button
              key={r}
              onClick={() => onChangeTimeScale(r)}
              className={`px-2 py-1 rounded-lg text-[10px] font-mono transition ${
                Math.abs(timeScale - r) < 0.005
                  ? 'bg-amber-500/25 text-amber-200 border border-amber-400/50'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              {r}×
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 pr-2 border-r border-slate-800 text-[11px] text-slate-300">
          <span className="font-mono text-[10px] text-slate-400">
            LAT {latitudeDeg >= 0 ? `${latitudeDeg}°N` : `${Math.abs(latitudeDeg)}°S`}
          </span>
          <input
            type="range"
            min={-85}
            max={85}
            step={1}
            value={latitudeDeg}
            onChange={e => setLatitudeDeg(Number(e.target.value))}
            className="w-24 accent-amber-400"
          />
        </div>

        <div className="flex items-center gap-1.5 text-[11px]">
          <button
            onClick={() => {
              setTelescopeActive(v => {
                if (v) {
                  setTrackingTargetId(null);
                  setTrackingTargetName(null);
                } else {
                  setInspected(null);
                  setShowZoomDeployHint(false);
                }
                return !v;
              });
            }}
            className={`px-3 py-1 rounded-lg flex items-center gap-1.5 border font-semibold transition ${
              telescopeActive
                ? 'bg-gradient-to-r from-amber-600 to-orange-600 border-amber-300/70 text-white shadow-lg shadow-amber-950/60'
                : 'bg-amber-950/70 hover:bg-amber-900/70 border-amber-500/50 text-amber-200'
            }`}
            title="Deploy / Stow Ground-Based Visual Telescope (Shortcut: T)"
          >
            <Telescope size={13} /> {telescopeActive ? 'Stow Telescope' : 'Deploy Telescope'}
          </button>

          {!telescopeActive && (
            <button
              onClick={() => setShowConstellations(v => !v)}
              className={`px-2.5 py-1 rounded-lg flex items-center gap-1 border transition ${
                showConstellations
                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              <Sparkles size={12} /> Constellations
            </button>
          )}
          <button
            onClick={() => setShowLabels(v => !v)}
            className={`px-2.5 py-1 rounded-lg flex items-center gap-1 border transition ${
              showLabels
                ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <Tag size={12} /> Labels
          </button>
          <button
            onClick={() => setShowAtmosphere(v => !v)}
            className={`px-2.5 py-1 rounded-lg flex items-center gap-1 border transition ${
              showAtmosphere
                ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <Sun size={12} /> Atmosphere
          </button>
        </div>

        <span className="text-[10px] text-slate-400 hidden xl:inline pl-1">
          <Eye size={11} className="inline mr-1 text-amber-400" />
          {telescopeActive
            ? 'Drag mount · Scroll eyepieces · T to stow'
            : 'Drag 360° · Scroll to zoom · T for Telescope'}
        </span>
      </div>
    </div>
  );
};

export default SandboxPlanetSkyView;
