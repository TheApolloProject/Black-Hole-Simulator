import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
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
import { MappedExoplanet, MappedStarSystem } from '../utils/milkyWayCatalog';
import {
  IAU_CONSTELLATIONS,
  ProjectedSkyStar,
  getEpochBackgroundSkyStars,
  getEpochMilkyWayPlanePoints,
  getParallaxAdjustedStars,
} from '../utils/constellationCatalog';
import {
  SkyMoonSpec,
  getMoonSkyProfile,
  getPlanetarySkyProfile,
} from '../utils/planetarySkyProfiles';
import {
  DEFAULT_EPOCH_YEAR,
  findEpochPoleStars,
  formatHistoricalYear,
  getEpochMoonOrbitalAngle,
  getEpochObliquityDeg,
  getEpochPlanetOrbitalAngle,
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
  drawTelescopeResolvedPlanet,
  drawTelescopeStarOptics,
} from '../utils/telescopeRenderer';
import EpochTimeControl from './EpochTimeControl';
import TelescopeControlPanel, { TelescopeGoToTarget } from './TelescopeControlPanel';

interface PlanetarySkyViewProps {
  system: MappedStarSystem;
  planet: MappedExoplanet;
  initialMoonId?: string | null;
  onSwitchPlanet?: (planet: MappedExoplanet) => void;
  onExit: () => void;
}

interface SkyInspectTarget {
  id: string;
  name: string;
  subtitle: string;
  kind: 'host_star' | 'planet' | 'parent_planet' | 'moon' | 'star' | 'dso';
  altDeg: number;
  azDeg: number;
  isBelowHorizon?: boolean;
  facts: Array<{ label: string; value: string }>;
  detail: string;
  habitableZone?: boolean;
  sisterPlanet?: MappedExoplanet;
  moonSpec?: SkyMoonSpec;
  recommendedEyepiece?: EyepieceId;
}

interface HitItem {
  id: string;
  sx: number;
  sy: number;
  r: number;
  target: SkyInspectTarget;
}

const inferStarSpectralSummary = (rgb: [number, number, number]): { cls: string; temp: string } => {
  const [r, g, b] = rgb;
  if (b >= 250 && r < 200) return { cls: 'O / B Blue-White', temp: '~15,000–30,000 K' };
  if (b >= 235 && r >= 200 && r < 245) return { cls: 'A White-Blue', temp: '~8,000–10,000 K' };
  if (r >= 245 && g >= 240 && b >= 210) return { cls: 'F Yellow-White', temp: '~6,200–7,500 K' };
  if (r >= 245 && g >= 215 && b >= 165) return { cls: 'G / K Golden', temp: '~4,800–6,000 K' };
  return { cls: 'K / M Orange-Red Giant', temp: '~3,200–4,500 K' };
};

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

const lerpAngle = (current: number, target: number, t: number): number => {
  let diff = ((target - current + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  if (Math.abs(diff) < 1e-5) return target;
  return (current + diff * t + Math.PI * 2) % (Math.PI * 2);
};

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

const TIME_RATES = [0.02, 0.05, 0.1, 0.25, 0.5, 1, 5, 25];

const PlanetarySkyView: React.FC<PlanetarySkyViewProps> = ({
  system,
  planet,
  initialMoonId = null,
  onSwitchPlanet,
  onExit,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const baseProfile = useMemo(() => getPlanetarySkyProfile(system, planet), [system, planet]);
  const [activeMoonId, setActiveMoonId] = useState<string | null>(initialMoonId);

  useEffect(() => {
    if (initialMoonId && baseProfile.moons.some(m => m.id === initialMoonId)) {
      setActiveMoonId(initialMoonId);
    } else {
      setActiveMoonId(null);
    }
    setInspected(null);
  }, [planet.id, initialMoonId, baseProfile.moons]);

  const activeMoon = useMemo(
    () => baseProfile.moons.find(m => m.id === activeMoonId) ?? null,
    [baseProfile.moons, activeMoonId]
  );

  const profile = useMemo(
    () => (activeMoon ? getMoonSkyProfile(baseProfile, activeMoon) : baseProfile),
    [baseProfile, activeMoon]
  );

  const surfaceName = activeMoon ? activeMoon.name : planet.name;

  // Historical epoch & season state
  const [epochYear, setEpochYear] = useState<number>(DEFAULT_EPOCH_YEAR);
  const [dayOfYear, setDayOfYear] = useState<number>(79);
  const [showPrecessionRing, setShowPrecessionRing] = useState<boolean>(true);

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
    computeTelescopeOptics(getInstrumentById('dob_200'), getEyepieceById('ep_25'), 1.0, 30, true, 0)
  );

  const precessionSpec = useMemo(
    () => getPlanetPrecessionSpec(planet.id, baseProfile.axialTiltDeg, baseProfile.tidallyLocked),
    [planet.id, baseProfile.axialTiltDeg, baseProfile.tidallyLocked]
  );

  const epochObliquityDeg = useMemo(
    () => getEpochObliquityDeg(precessionSpec, epochYear),
    [precessionSpec, epochYear]
  );

  const catalogStars = useMemo(
    () =>
      getParallaxAdjustedStars(
        system,
        epochYear,
        precessionSpec.precessionPeriodYears,
        epochObliquityDeg
      ),
    [system, epochYear, precessionSpec.precessionPeriodYears, epochObliquityDeg]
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

  const [isPaused, setIsPaused] = useState(false);
  const [timeRate, setTimeRate] = useState(0.1);
  const [latitudeDeg, setLatitudeDeg] = useState(
    planet.id === 'sol-earth' ? 32 : planet.id === 'sol-saturn' ? 28 : 22
  );
  const [showConstellations, setShowConstellations] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [showAtmosphere, setShowAtmosphere] = useState(true);
  const [inspected, setInspected] = useState<SkyInspectTarget | null>(null);
  const [isHoveringBody, setIsHoveringBody] = useState(false);
  const [hudAzDeg, setHudAzDeg] = useState(125);
  const [hudAltDeg, setHudAltDeg] = useState(24);
  const [localSolarHour, setLocalSolarHour] = useState(21.5);

  // Camera & simulation refs for 60 FPS animation loop
  const viewAzRef = useRef((125 * Math.PI) / 180);
  const viewAltRef = useRef((24 * Math.PI) / 180);
  const fovDegRef = useRef(74);
  const isDraggingRef = useRef(false);
  const didDragRef = useRef(false);
  const lastPointerRef = useRef({ x: 0, y: 0 });
  const simTimeRef = useRef(0);
  const lstRef = useRef(4.2);
  const hostRaRef = useRef(0);
  const hitItemsRef = useRef<HitItem[]>([]);
  const hoveredIdRef = useRef<string | null>(null);
  const inspectedIdRef = useRef<string | null>(null);
  inspectedIdRef.current = inspected?.id ?? null;
  const lastWheelStepMsRef = useRef(0);
  const lastOpticsRef = useRef<ComputedTelescopeOptics>(liveOptics);

  // When landing on a moon, aim gently toward the looming parent planet
  useEffect(() => {
    if (activeMoon) {
      setTrackingTargetId(null);
      setTrackingTargetName(null);
      viewAzRef.current = (182 * Math.PI) / 180;
      viewAltRef.current = (30 * Math.PI) / 180;
    }
  }, [activeMoon]);

  const settingsRef = useRef({
    isPaused,
    timeRate,
    latitudeDeg,
    showConstellations,
    showLabels,
    showAtmosphere,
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
  settingsRef.current = {
    isPaused,
    timeRate,
    latitudeDeg,
    showConstellations,
    showLabels,
    showAtmosphere,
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

  // Keyboard shortcuts (Escape priority: close inspector -> stow telescope -> exit; T toggles telescope)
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
        setIsPaused(p => !p);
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
  }, [inspected, telescopeActive, onExit]);

  const handleSetSolarHour = (hour: number) => {
    const targetH = (hour / 24) * Math.PI * 2 - Math.PI;
    lstRef.current = (hostRaRef.current + targetH + Math.PI * 4) % (Math.PI * 2);
  };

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
      viewAzRef.current = ((azDeg % 360) + 360) % 360 * (Math.PI / 180);
      viewAltRef.current = Math.max(0.04, Math.min(1.48, (altDeg * Math.PI) / 180));
    }
  };

  const handleSlewToGoToTarget = (target: TelescopeGoToTarget) => {
    if (target.altDeg <= 2) return;
    setTrackingTargetId(target.id);
    setTrackingTargetName(target.name);
    // Pick an ideal starting eyepiece based on target type so the view is immediately dramatic!
    if (target.category === 'local') {
      setEyepieceId(target.id === 'parent_planet' ? 'ep_40' : 'ep_6');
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

    const starById = new Map<string, ProjectedSkyStar>();
    catalogStars.forEach(s => starById.set(s.id, s));

    const loop = (nowMs: number) => {
      const dt = Math.min(0.05, Math.max(0, (nowMs - lastMs) / 1000));
      lastMs = nowMs;

      const cfg = settingsRef.current;
      if (!cfg.isPaused) {
        simTimeRef.current += dt * cfg.timeRate;
        lstRef.current =
          (lstRef.current + dt * cfg.timeRate * profile.rotationSpeedRadPerSec + Math.PI * 2) %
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

      ctx.save();
      ctx.scale(dpr, dpr);

      const latRad = (cfg.latitudeDeg * Math.PI) / 180;
      const effOblDeg =
        cfg.epochObliquityDeg > 90 ? 180 - cfg.epochObliquityDeg : cfg.epochObliquityDeg;
      const obliquityRad = (Math.max(0.05, Math.min(89, effOblDeg)) * Math.PI) / 180;
      const simT = simTimeRef.current;

      // Epoch-accurate heliocentric orbital position of our planet (and host star direction)
      const myOrbitAngle = getEpochPlanetOrbitalAngle(
        planet.id,
        planet.orbitalPeriodDays,
        planet.initialPhase,
        cfg.epochYear,
        cfg.dayOfYear,
        simT * 2.5
      );
      const myX = Math.cos(myOrbitAngle) * planet.semiMajorAxisAu;
      const myY = Math.sin(myOrbitAngle) * planet.semiMajorAxisAu;
      const hostLon = Math.atan2(-myY, -myX);
      const hostEq = eclipticToEquatorial(hostLon, 0, obliquityRad);
      hostRaRef.current = hostEq.raRad;

      const activeLst = profile.tidallyLocked
        ? (hostEq.raRad - 1.28 + Math.PI * 2) % (Math.PI * 2)
        : lstRef.current;

      const hostAltAz = equatorialToAltAz(hostEq.raRad, hostEq.decRad, activeLst, latRad);
      const sunAltDeg = (hostAltAz.alt * 180) / Math.PI;

      // Precompute sky positions for GoTo targets & live Sidereal Tracking
      const liveTargetCoords = new Map<string, { alt: number; az: number }>();
      const frameGoToList: TelescopeGoToTarget[] = [];

      // Parent planet when on a moon
      let parentPos: { alt: number; az: number; moonOrbitAngle: number } | null = null;
      if (activeMoon) {
        const moonOrbitAngle = getEpochMoonOrbitalAngle(
          activeMoon.initialPhase,
          activeMoon.orbitPeriodHours,
          cfg.epochYear,
          cfg.dayOfYear,
          simT * 8
        );
        const parentAz = ((182 + Math.sin(moonOrbitAngle) * 4.5) * Math.PI) / 180;
        const parentAlt =
          ((Math.max(16, 46 - Math.abs(cfg.latitudeDeg) * 0.45) +
            Math.cos(moonOrbitAngle) * 3.0) *
            Math.PI) /
          180;
        parentPos = { alt: parentAlt, az: parentAz, moonOrbitAngle };
        liveTargetCoords.set('parent_planet', { alt: parentAlt, az: parentAz });
        frameGoToList.push({
          id: 'parent_planet',
          name: planet.name,
          catalogId: `Parent · ${activeMoon.parentAngularSizeDeg.toFixed(1)}°`,
          category: 'local',
          altDeg: (parentAlt * 180) / Math.PI,
          azDeg: (parentAz * 180) / Math.PI,
        });
      }

      // Sister planets
      const sisterFrames: Array<{
        other: MappedExoplanet;
        alt: number;
        az: number;
        relDist: number;
        phaseAngle: number;
      }> = [];
      for (let p = 0; p < system.planets.length; p++) {
        const other = system.planets[p];
        if (other.id === planet.id) continue;
        const otherAngle = getEpochPlanetOrbitalAngle(
          other.id,
          other.orbitalPeriodDays,
          other.initialPhase,
          cfg.epochYear,
          cfg.dayOfYear,
          simT * 2.5
        );
        const ox = Math.cos(otherAngle) * other.semiMajorAxisAu;
        const oy = Math.sin(otherAngle) * other.semiMajorAxisAu;
        const rdx = ox - myX;
        const rdy = oy - myY;
        const relDist = Math.hypot(rdx, rdy);
        if (relDist < 0.001) continue;

        const pLon = Math.atan2(rdy, rdx);
        const pLat = ((p % 5) - 2) * 0.025;
        const pEq = eclipticToEquatorial(pLon, pLat, obliquityRad);
        const pAltAz = equatorialToAltAz(pEq.raRad, pEq.decRad, activeLst, latRad);
        // Sun-Planet-Observer phase angle for authentic Venus/Mars/Jupiter illumination
        const toSunX = -ox;
        const toSunY = -oy;
        const toObsX = myX - ox;
        const toObsY = myY - oy;
        const phaseAngle = Math.atan2(
          toSunX * toObsY - toSunY * toObsX,
          toSunX * toObsX + toSunY * toObsY
        );
        const id = `planet:${other.id}`;
        sisterFrames.push({ other, alt: pAltAz.alt, az: pAltAz.az, relDist, phaseAngle });
        liveTargetCoords.set(id, { alt: pAltAz.alt, az: pAltAz.az });
        frameGoToList.push({
          id,
          name: other.name,
          catalogId: `${relDist.toFixed(2)} AU · ${other.planetClass}`,
          category: 'local',
          altDeg: (pAltAz.alt * 180) / Math.PI,
          azDeg: (pAltAz.az * 180) / Math.PI,
        });
      }

      // Moons
      const moonFrames: Array<{ moon: SkyMoonSpec; alt: number; az: number }> = [];
      for (let m = 0; m < profile.moons.length; m++) {
        const moon = profile.moons[m];
        const moonLon = getEpochMoonOrbitalAngle(
          moon.initialPhase,
          moon.orbitPeriodHours,
          cfg.epochYear,
          cfg.dayOfYear,
          simT * 10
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
      for (let i = 0; i < deepSkyObjects.length; i++) {
        const dso = deepSkyObjects[i];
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

      // Notable bright stars in GoTo list
      const starNotableIds = new Set([
        'sirius',
        'vega',
        'polaris',
        'thuban',
        'betelgeuse',
        'rigel',
        'arcturus',
        'alpha_cen',
        'antares',
      ]);
      for (let i = 0; i < catalogStars.length; i++) {
        const s = catalogStars[i];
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

      // Smooth GoTo Slew & Sidereal Tracking Drive when Telescope is locked on a target!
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

      // 1. Dynamic Day / Twilight / Night Atmospheric Sky Gradient
      const atmoFactor = cfg.showAtmosphere ? profile.atmosphereDensity : 0;
      let zenithRgb = profile.nightZenithRgb;
      let horizonRgb = profile.nightHorizonRgb;
      let starVisibility = 1.0;
      let skyBrightnessFactor = 0.0;

      if (atmoFactor > 0.02) {
        if (sunAltDeg > 12) {
          const dayT = Math.min(1, (sunAltDeg - 12) / 22);
          zenithRgb = mixRgb(profile.twilightZenithRgb, profile.dayZenithRgb, dayT);
          horizonRgb = mixRgb(profile.twilightHorizonRgb, profile.dayHorizonRgb, dayT);
          starVisibility = Math.max(0.03, 1 - atmoFactor * (0.65 + 0.35 * dayT));
          skyBrightnessFactor = 0.55 + 0.45 * dayT;
        } else if (sunAltDeg > -14) {
          const twiT = (sunAltDeg + 14) / 26;
          zenithRgb = mixRgb(profile.nightZenithRgb, profile.twilightZenithRgb, twiT);
          horizonRgb = mixRgb(profile.nightHorizonRgb, profile.twilightHorizonRgb, twiT);
          starVisibility = Math.max(0.18, 1 - atmoFactor * twiT * 0.65);
          skyBrightnessFactor = twiT * 0.52;
        }
      }

      // Compute real Ground Telescope Optical Performance
      const instrument = getInstrumentById(cfg.instrumentId);
      const eyepiece = getEyepieceById(cfg.eyepieceId);
      const viewAltDegLive = (viewAltRef.current * 180) / Math.PI;
      const optics = computeTelescopeOptics(
        instrument,
        eyepiece,
        profile.atmosphereDensity,
        Math.max(3, viewAltDegLive),
        cfg.showAtmosphere,
        skyBrightnessFactor
      );
      lastOpticsRef.current = optics;

      // Telescope increases star/DSO contrast against twilight via smaller exit pupil
      const effStarVisibility = cfg.telescopeActive
        ? Math.min(1, Math.max(starVisibility, 1 - skyBrightnessFactor * atmoFactor * 0.68))
        : starVisibility;

      // Subtle atmospheric seeing micro-shimmer at high magnification (0 on airless moons!)
      let shimmerAz = 0;
      let shimmerAlt = 0;
      if (cfg.telescopeActive && optics.seeingArcsec > 0.15) {
        const ampRad = ((optics.seeingArcsec * 0.1) / 3600) * (Math.PI / 180);
        shimmerAz =
          (Math.sin(nowMs * 0.017) * 0.6 + Math.cos(nowMs * 0.041) * 0.4) * ampRad;
        shimmerAlt =
          (Math.cos(nowMs * 0.023) * 0.6 + Math.sin(nowMs * 0.037) * 0.4) * ampRad;
      }

      // Camera 3D ENU basis for tangent-plane projection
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

      const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
      skyGrad.addColorStop(0, rgbStr(zenithRgb));
      skyGrad.addColorStop(0.68, rgbStr(mixRgb(zenithRgb, horizonRgb, 0.55)));
      skyGrad.addColorStop(1, rgbStr(horizonRgb));
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      // 2. Milky Way Galactic Plane Band (softer at very narrow high-power telescope TFOV)
      const mwScale = cfg.telescopeActive ? Math.min(1, optics.tfovDeg / 1.5) : 1;
      if (effStarVisibility > 0.2 && mwScale > 0.12) {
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
          const bandR = Math.min(260, 95 * (74 / Math.max(12, activeFovDeg)));
          const g = ctx.createRadialGradient(proj.sx, proj.sy, 0, proj.sx, proj.sy, bandR);
          g.addColorStop(0, `rgba(186, 214, 255, ${0.07 * effStarVisibility * mwScale})`);
          g.addColorStop(0.5, `rgba(148, 163, 184, ${0.03 * effStarVisibility * mwScale})`);
          g.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(proj.sx, proj.sy, bandR, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      const hitItems: HitItem[] = [];

      // 3. Faint Background Sky Stars + Telescope Deep-Field Faint Starfield (mag 6..18!)
      if (effStarVisibility > 0.12) {
        ctx.save();
        for (let i = 0; i < bgStars.length; i++) {
          const s = bgStars[i];
          const aa = equatorialToAltAz(s.raRad, s.decRad, activeLst, latRad);
          if (aa.alt < -0.02) continue;
          const proj = projectAltAz(aa.alt, aa.az);
          if (!proj || proj.sx < -4 || proj.sx > w + 4 || proj.sy < -4 || proj.sy > h + 4) continue;
          const alpha = Math.max(0.08, (1 - (s.mag - 3.5) / 3.2) * 0.72 * effStarVisibility);
          ctx.fillStyle = rgbStr(s.rgb, alpha);
          ctx.beginPath();
          ctx.arc(proj.sx, proj.sy, Math.max(0.7, 1.5 - (s.mag - 3.5) * 0.25), 0, Math.PI * 2);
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
            effStarVisibility,
            (ra, dec) => equatorialToAltAz(ra, dec, activeLst, latRad),
            projectAltAz
          );
        }
      }

      // 3a. Messier / NGC Deep-Sky Objects (Galaxies, Nebulae, Globulars, Double Stars!)
      for (let i = 0; i < dsoFrames.length; i++) {
        const { dso, alt, az } = dsoFrames[i];
        if (alt < -0.04) continue;
        const proj = projectAltAz(alt, az);
        if (!proj || proj.sx < -420 || proj.sx > w + 420 || proj.sy < -420 || proj.sy > h + 420) {
          continue;
        }
        const hitR = drawDeepSkyCatalogObject(
          ctx,
          dso,
          proj.sx,
          proj.sy,
          focal,
          effStarVisibility,
          cfg.telescopeActive,
          cfg.visualMode,
          cfg.telescopeActive ? optics : null,
          cfg.telescopeActive ? instrument : null
        );
        if (hitR <= 0) continue;

        if (cfg.showLabels && (cfg.telescopeActive || dso.mag <= 4.1)) {
          ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.fillStyle = cfg.telescopeActive
            ? 'rgba(165, 243, 252, 0.85)'
            : `rgba(196, 181, 253, ${0.72 * effStarVisibility})`;
          const labelTxt = dso.isPreEventProgenitor
            ? `${dso.name} (Pre-1054 Progenitor)`
            : `${dso.catalogId.split('·')[0].trim()} ${dso.name}`;
          ctx.fillText(labelTxt, proj.sx + Math.min(48, hitR) + 6, proj.sy + 3);
        }

        const recEp: EyepieceId =
          dso.id === 'dso-m57' || dso.id === 'dso-albireo' || dso.id === 'dso-m1'
            ? 'ep_12'
            : dso.id === 'dso-m31' || dso.id === 'dso-lmc' || dso.id === 'dso-m45'
              ? 'ep_40'
              : 'ep_25';

        hitItems.push({
          id: dso.id,
          sx: proj.sx,
          sy: proj.sy,
          r: Math.max(15, Math.min(55, hitR)),
          target: {
            id: dso.id,
            name: dso.name,
            subtitle: `${dso.catalogId} · ${dso.kindLabel}`,
            kind: 'dso',
            altDeg: (alt * 180) / Math.PI,
            azDeg: (az * 180) / Math.PI,
            recommendedEyepiece: recEp,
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

      // 3b. Axial Precession Circle & North/South Celestial Pole Reticles (hidden at high telescope mag)
      if (cfg.showPrecessionRing && (!cfg.telescopeActive || optics.tfovDeg > 2.5)) {
        drawPrecessionAndPoles(
          ctx,
          w,
          h,
          precessionCircle,
          (ra, dec) => equatorialToAltAz(ra, dec, activeLst, latRad),
          projectAltAz,
          effStarVisibility,
          '#38bdf8'
        );
      }

      // 4. Real Hipparcos/Gaia Bright Stars & IAU Constellations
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
        projectedBright.set(s.id, { sx: proj.sx, sy: proj.sy, alt: aa.alt, az: aa.az, star: s });
      }

      if (cfg.showConstellations && effStarVisibility > 0.14 && !cfg.telescopeActive) {
        ctx.save();
        ctx.strokeStyle = `rgba(56, 189, 248, ${0.34 * effStarVisibility})`;
        ctx.lineWidth = 1.1;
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
              ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
              ctx.fillStyle = `rgba(125, 211, 252, ${0.58 * effStarVisibility})`;
              ctx.textAlign = 'center';
              ctx.fillText(con.name.toUpperCase(), lx, ly - 8);
              ctx.textAlign = 'start';
            }
          }
        }
        ctx.restore();
      }

      // Render bright catalog stars (with Airy disk & spider diffraction spikes in telescope mode!)
      if (effStarVisibility > 0.08) {
        ctx.save();
        projectedBright.forEach(({ sx, sy, alt, az, star }) => {
          if (alt < -0.01 || sx < -60 || sx > w + 60 || sy < -60 || sy > h + 60) return;
          // In telescope mode, Albireo is already rendered as a split 34.3" visual binary by DSO catalog!
          if (cfg.telescopeActive && star.id === 'albireo') return;

          const brightness = Math.max(0.25, Math.min(1, (3.9 - star.mag) / 4.9));
          const r = Math.max(1.3, Math.min(4.6, 1.3 + brightness * 3.1));
          const alpha = Math.min(1, (0.35 + brightness * 0.65) * effStarVisibility);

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
            const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 3.2);
            glow.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
            glow.addColorStop(0.35, rgbStr(star.rgb, alpha * 0.75));
            glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(sx, sy, r * 3.2, 0, Math.PI * 2);
            ctx.fill();
          }

          const isNotablePoleStar =
            star.id === 'polaris' ||
            star.id === 'thuban' ||
            star.id === 'vega' ||
            star.id === 'alderamin' ||
            star.id === 'kochab' ||
            star.id === 'barnards_star';

          if (
            cfg.showLabels &&
            (cfg.telescopeActive || star.mag < 1.1 || isNotablePoleStar || star.id === 'sol-star')
          ) {
            ctx.font = '500 10px ui-sans-serif, system-ui, sans-serif';
            ctx.fillStyle =
              star.id === 'sol-star'
                ? `rgba(253, 224, 71, ${Math.min(1, effStarVisibility + 0.2)})`
                : isNotablePoleStar
                  ? `rgba(186, 230, 253, ${0.88 * effStarVisibility})`
                  : `rgba(226, 232, 240, ${0.82 * effStarVisibility})`;
            ctx.fillText(star.name, sx + r + 5, sy + 3);
          }

          const specInfo = inferStarSpectralSummary(star.rgb);
          const starHitId = `star:${star.id}`;
          const driftDeg = star.properMotionShiftDeg ?? 0;
          hitItems.push({
            id: starHitId,
            sx,
            sy,
            r: Math.max(13, r + 7),
            target: {
              id: starHitId,
              name: star.name,
              subtitle: `${star.constellation} · ${formatHistoricalYear(cfg.epochYear)}`,
              kind: 'star',
              altDeg: (alt * 180) / Math.PI,
              azDeg: (az * 180) / Math.PI,
              recommendedEyepiece: 'ep_12',
              facts: [
                { label: 'Apparent Mag', value: `${star.mag.toFixed(2)} V` },
                { label: 'Distance', value: `${star.distFromObserverLy.toFixed(1)} ly` },
                { label: 'Spectral Class', value: specInfo.cls },
                {
                  label: 'Epoch Drift',
                  value: driftDeg >= 0.05 ? `${driftDeg.toFixed(2)}° from J2000` : specInfo.temp,
                },
              ],
              detail:
                star.historicalNote ||
                (star.id === 'sol-star'
                  ? `Our Sun as seen from ${surfaceName} (${system.distanceEarthLy} ly from Earth) in ${formatHistoricalYear(cfg.epochYear)}!`
                  : `Real Hipparcos/Gaia star in ${star.constellation} with 3D proper motion, parallax, and axial precession applied for ${formatHistoricalYear(cfg.epochYear)}.`),
            },
          });
        });
        ctx.restore();
      }

      // 5. Planetary Ring Arch Overhead (when standing on Saturn or Uranus directly)
      if (profile.ringArch) {
        const ra = profile.ringArch;
        const ringInc = (ra.tiltDeg * Math.PI) / 180;
        ctx.save();
        for (let band = 0; band < 3; band++) {
          const elevOffset = (band - 1) * (ra.widthDeg * 0.35) * (Math.PI / 180);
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
          ctx.globalAlpha = ra.opacity * (0.45 + 0.55 * Math.max(0.3, effStarVisibility));
          ctx.stroke();
        }
        ctx.restore();
      }

      // 6. Host Star (Sun / Red Dwarf / F0V Star)
      if (hostAltAz.alt > -0.14) {
        const hProj = projectAltAz(hostAltAz.alt, hostAltAz.az);
        if (hProj) {
          const sunR = Math.max(
            5.5,
            Math.min(h * 0.42, ((profile.hostStarAngularDeg * Math.PI) / 180) * focal * 0.5)
          );
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          const corona = ctx.createRadialGradient(
            hProj.sx,
            hProj.sy,
            sunR * 0.2,
            hProj.sx,
            hProj.sy,
            sunR * 5.2
          );
          corona.addColorStop(0, '#ffffff');
          corona.addColorStop(0.25, profile.hostStarColor);
          corona.addColorStop(0.55, `${profile.hostStarColor}44`);
          corona.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = corona;
          ctx.beginPath();
          ctx.arc(hProj.sx, hProj.sy, sunR * 5.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(hProj.sx, hProj.sy, sunR, 0, Math.PI * 2);
          ctx.fill();

          if (cfg.showLabels) {
            ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif';
            ctx.fillStyle = '#fef08a';
            ctx.fillText(system.name.split(' ')[0], hProj.sx + sunR + 8, hProj.sy + 4);
          }

          hitItems.push({
            id: 'host_star',
            sx: hProj.sx,
            sy: hProj.sy,
            r: Math.max(18, sunR + 9),
            target: {
              id: 'host_star',
              name: system.name,
              subtitle: `Host Star · ${system.spectralType}`,
              kind: 'host_star',
              altDeg: sunAltDeg,
              azDeg: (hostAltAz.az * 180) / Math.PI,
              recommendedEyepiece: 'ep_40',
              facts: [
                { label: 'Spectral Type', value: system.spectralType },
                { label: 'Stellar Mass', value: `${system.massSolar} M☉` },
                { label: 'Apparent Size', value: `${profile.hostStarAngularDeg.toFixed(2)}°` },
                { label: 'Epoch Year', value: formatHistoricalYear(cfg.epochYear) },
              ],
              detail: profile.tidallyLocked
                ? `Tidally locked host star suspended near the horizon of ${surfaceName}.`
                : `Primary star illuminating ${surfaceName} from ${planet.semiMajorAxisAu} AU away in ${formatHistoricalYear(cfg.epochYear)}.`,
            },
          });
        }
      }

      // 6b. Colossal Parent Planet Looming in the Sky when Standing on a Moon's Surface!
      if (activeMoon && parentPos) {
        const pProj = projectAltAz(parentPos.alt, parentPos.az);
        if (pProj) {
          const parentAngRad = (activeMoon.parentAngularSizeDeg * Math.PI) / 180;
          const maxR = cfg.telescopeActive ? eyeR * 1.45 : h * 0.34;
          const parentR = Math.max(18, Math.min(maxR, Math.tan(parentAngRad * 0.5) * focal));
          const phaseAngle = hostAltAz.az - parentPos.az;
          const atmoVis = cfg.showAtmosphere
            ? Math.max(0.52, 1 - profile.atmosphereDensity * 0.42)
            : 1.0;

          drawParentPlanetInMoonSky(
            ctx,
            pProj.sx,
            pProj.sy,
            parentR,
            planet.presetKey,
            planet.color,
            phaseAngle,
            atmoVis
          );

          if (cfg.showLabels) {
            ctx.font = '600 11.5px ui-sans-serif, system-ui, sans-serif';
            ctx.fillStyle = '#e0f2fe';
            ctx.fillText(planet.name, pProj.sx + Math.min(parentR, 140) + 10, pProj.sy - 2);
            ctx.font = '500 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.fillStyle = '#7dd3fc';
            ctx.fillText(
              `Parent Planet · ${activeMoon.parentAngularSizeDeg.toFixed(1)}°`,
              pProj.sx + Math.min(parentR, 140) + 10,
              pProj.sy + 11
            );
          }

          hitItems.push({
            id: 'parent_planet',
            sx: pProj.sx,
            sy: pProj.sy,
            r: Math.max(22, Math.min(parentR, 140) + 8),
            target: {
              id: 'parent_planet',
              name: planet.name,
              subtitle: `Parent World · Seen from ${activeMoon.shortName}`,
              kind: 'parent_planet',
              altDeg: (parentPos.alt * 180) / Math.PI,
              azDeg: (parentPos.az * 180) / Math.PI,
              recommendedEyepiece: 'ep_40',
              facts: [
                { label: 'Apparent Size', value: `${activeMoon.parentAngularSizeDeg.toFixed(1)}°` },
                { label: 'World Class', value: planet.planetClass },
                { label: 'Moon Orbit', value: `${(activeMoon.orbitPeriodHours / 24).toFixed(2)} d` },
                { label: 'Epoch', value: formatHistoricalYear(cfg.epochYear) },
              ],
              detail: `${planet.name} hangs nearly stationary in ${activeMoon.shortName}’s tidally locked sky, cycling through illuminated phases as the Sun crosses the sky.`,
            },
          });
        }
      }

      // 7. Live Sister Planets (Naked-Eye Dots -> Scientifically Resolved Rings/Bands/Moons in Telescope!)
      for (let p = 0; p < sisterFrames.length; p++) {
        const { other, alt, az, relDist, phaseAngle } = sisterFrames[p];
        if (alt < -0.02) continue;
        const proj = projectAltAz(alt, az);
        if (!proj || proj.sx < -220 || proj.sx > w + 220 || proj.sy < -220 || proj.sy > h + 220) {
          continue;
        }

        let dispR = 4;
        let angArcsec = 0;

        if (cfg.telescopeActive) {
          const res = drawTelescopeResolvedPlanet(
            ctx,
            proj.sx,
            proj.sy,
            other.presetKey,
            other.color,
            other.radiusEarth,
            relDist,
            focal,
            phaseAngle,
            simT,
            optics,
            cfg.showLabels
          );
          dispR = res.displayRadiusPx;
          angArcsec = res.angularDiameterArcsec;
        } else {
          const isCompact = system.id === 'mw-trappist1' || system.id === 'mw-proxima';
          const baseScale = isCompact ? 11.5 : 4.2;
          dispR = Math.max(
            2.8,
            Math.min(18, (other.radiusEarth * 0.4 + 2.2) * (baseScale / (relDist * 1.4 + 1.2)))
          );
          ctx.save();
          const halo = ctx.createRadialGradient(proj.sx, proj.sy, 0, proj.sx, proj.sy, dispR * 2.6);
          halo.addColorStop(0, other.color);
          halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(proj.sx, proj.sy, dispR * 2.6, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = other.color;
          ctx.beginPath();
          ctx.arc(proj.sx, proj.sy, dispR, 0, Math.PI * 2);
          ctx.fill();

          if (dispR >= 4.5) {
            ctx.fillStyle = 'rgba(2, 6, 23, 0.58)';
            ctx.beginPath();
            ctx.arc(proj.sx + dispR * 0.32, proj.sy, dispR * 0.92, -Math.PI / 2, Math.PI / 2);
            ctx.fill();
          }
          ctx.restore();
        }

        if (cfg.showLabels) {
          ctx.font = '600 10.5px ui-sans-serif, system-ui, sans-serif';
          ctx.fillStyle = '#bae6fd';
          const label =
            cfg.telescopeActive && angArcsec > 0.1
              ? `${other.name} (${angArcsec >= 60 ? `${(angArcsec / 60).toFixed(1)}′` : `${angArcsec.toFixed(1)}″`})`
              : other.name;
          ctx.fillText(label, proj.sx + dispR + 8, proj.sy + 3);
        }

        const planetHitId = `planet:${other.id}`;
        hitItems.push({
          id: planetHitId,
          sx: proj.sx,
          sy: proj.sy,
          r: Math.max(14, dispR + 8),
          target: {
            id: planetHitId,
            name: other.name,
            subtitle: `Sister Planet · ${other.planetClass}`,
            kind: 'planet',
            altDeg: (alt * 180) / Math.PI,
            azDeg: (az * 180) / Math.PI,
            habitableZone: other.habitableZone,
            sisterPlanet: other,
            recommendedEyepiece: 'ep_6',
            facts: [
              { label: 'Semi-Major Axis', value: `${other.semiMajorAxisAu} AU` },
              {
                label: 'Apparent Diam',
                value:
                  angArcsec > 0
                    ? `${angArcsec.toFixed(1)}″`
                    : `${((2 * other.radiusEarth * 6371) / (relDist * 149597870) * 206265).toFixed(1)}″`,
              },
              { label: 'Distance Now', value: `${relDist.toFixed(2)} AU` },
              { label: 'Epoch', value: formatHistoricalYear(cfg.epochYear) },
            ],
            detail: `Epoch-computed orbital sightline from ${surfaceName} to ${other.name} in ${formatHistoricalYear(cfg.epochYear)}. Deploy the visual telescope to resolve its disk, rings, phases, and moons!`,
          },
        });
      }

      // 8. Live Major Moons (High-Resolution Craters & Maria in Telescope Mode!)
      for (let m = 0; m < moonFrames.length; m++) {
        const { moon, alt, az } = moonFrames[m];
        if (alt < -0.05) continue;
        const proj = projectAltAz(alt, az);
        if (!proj || proj.sx < -260 || proj.sx > w + 260 || proj.sy < -260 || proj.sy > h + 260) {
          continue;
        }

        const trueMoonR = Math.tan(((moon.angularSizeDeg * 0.5) * Math.PI) / 180) * focal;
        const moonR = cfg.telescopeActive
          ? Math.max(6, Math.min(eyeR * 1.4, trueMoonR))
          : Math.max(4.5, Math.min(26, ((moon.angularSizeDeg * Math.PI) / 180) * focal * 1.1));

        if (cfg.telescopeActive) {
          const moonPhase = hostAltAz.az - az;
          drawTelescopeResolvedMoon(ctx, proj.sx, proj.sy, moonR, moon.color, moon.id, moonPhase);
        } else {
          ctx.save();
          const mGlow = ctx.createRadialGradient(
            proj.sx,
            proj.sy,
            moonR * 0.4,
            proj.sx,
            proj.sy,
            moonR * 2.4
          );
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

          ctx.fillStyle = 'rgba(2, 6, 23, 0.52)';
          ctx.beginPath();
          ctx.arc(proj.sx - moonR * 0.25, proj.sy, moonR * 0.96, Math.PI * 0.5, Math.PI * 1.5);
          ctx.fill();
          ctx.restore();
        }

        if (cfg.showLabels) {
          ctx.font = '600 10.5px ui-sans-serif, system-ui, sans-serif';
          ctx.fillStyle = '#fde68a';
          ctx.fillText(moon.name, proj.sx + Math.min(moonR, 120) + 6, proj.sy + 3);
        }

        const moonHitId = `moon:${moon.id}`;
        hitItems.push({
          id: moonHitId,
          sx: proj.sx,
          sy: proj.sy,
          r: Math.max(15, Math.min(moonR, 120) + 8),
          target: {
            id: moonHitId,
            name: moon.name,
            subtitle: `Natural Satellite of ${planet.name}`,
            kind: 'moon',
            altDeg: (alt * 180) / Math.PI,
            azDeg: (az * 180) / Math.PI,
            moonSpec: moon,
            recommendedEyepiece: 'ep_25',
            facts: [
              { label: 'Parent World', value: planet.name },
              { label: 'Apparent Size', value: `${moon.angularSizeDeg.toFixed(2)}°` },
              { label: 'Orbit Period', value: `${(moon.orbitPeriodHours / 24).toFixed(2)} d` },
              { label: 'Parent From Moon', value: `${moon.parentAngularSizeDeg.toFixed(1)}°` },
            ],
            detail: moon.detail,
          },
        });
      }

      hitItemsRef.current = hitItems;

      // 8b. Hover & Pulsing Selection Reticles (only outside telescope barrel or inside eyepiece)
      const hovId = hoveredIdRef.current;
      const selId = inspectedIdRef.current;
      if (hovId || selId) {
        ctx.save();
        for (const item of hitItems) {
          const isSel = item.id === selId;
          const isHov = item.id === hovId && !isSel;
          if (!isSel && !isHov) continue;
          const reticleR = Math.max(12, item.r) + (isSel ? Math.sin(nowMs * 0.005) * 2 : 0);
          ctx.strokeStyle = isSel ? '#38bdf8' : 'rgba(226, 232, 240, 0.78)';
          ctx.lineWidth = isSel ? 1.8 : 1.2;
          ctx.setLineDash(isSel ? [4, 3] : []);
          ctx.beginPath();
          ctx.arc(item.sx, item.sy, reticleR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          if (isHov) {
            const tag = `Click: ${item.target.name}`;
            ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
            const tagW = ctx.measureText(tag).width + 10;
            ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
            ctx.fillRect(item.sx + reticleR + 6, item.sy - 9, tagW, 18);
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.6)';
            ctx.lineWidth = 1;
            ctx.strokeRect(item.sx + reticleR + 6, item.sy - 9, tagW, 18);
            ctx.fillStyle = '#e0f2fe';
            ctx.fillText(tag, item.sx + reticleR + 11, item.sy + 3);
          }
        }
        ctx.restore();
      }

      // 9. Procedural Planetary or Lunar Surface Horizon Silhouette
      ctx.save();
      const horizonPts: Array<{ x: number; y: number }> = [];
      const steps = 64;
      for (let i = 0; i <= steps; i++) {
        const frac = i / steps;
        const screenX = frac * w;
        const dxNorm = (screenX - w * 0.5) / focal;
        const rayX = fwdX + dxNorm * rightX;
        const rayY = fwdY + dxNorm * rightY;
        const az = (Math.atan2(rayX, rayY) + Math.PI * 2) % (Math.PI * 2);

        let ridgeAlt = 0;
        if (profile.horizonType === 'mountains') {
          ridgeAlt =
            0.025 +
            Math.sin(az * 7) * 0.018 +
            Math.sin(az * 17 + 1.2) * 0.011 +
            Math.cos(az * 31) * 0.005;
        } else if (profile.horizonType === 'cratered' || profile.horizonType === 'lava') {
          ridgeAlt =
            0.02 +
            Math.abs(Math.sin(az * 9 + 0.5)) * 0.022 +
            Math.cos(az * 23) * 0.007;
        } else {
          ridgeAlt = 0.012 + Math.sin(az * 5) * 0.006 + Math.cos(az * 11) * 0.003;
        }

        const p = projectAltAz(ridgeAlt, az);
        if (p) {
          horizonPts.push({ x: screenX, y: p.sy });
        }
      }

      if (horizonPts.length > 2) {
        const minY = Math.min(...horizonPts.map(p => p.y));
        const hGrad = ctx.createLinearGradient(0, Math.min(minY, h - 40), 0, h);
        hGrad.addColorStop(0, profile.horizonColorTop);
        hGrad.addColorStop(1, profile.horizonColorBottom);
        ctx.fillStyle = hGrad;
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (const pt of horizonPts) {
          ctx.lineTo(pt.x, pt.y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle =
          profile.horizonType === 'lava'
            ? 'rgba(251, 146, 60, 0.55)'
            : rgbStr(horizonRgb, 0.35);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        horizonPts.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();
      }
      ctx.restore();

      // 10. Ground-Based Visual Telescope Optical Eyepiece Overlay (Field Stop, Reticle, Scale Bar)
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
          '#38bdf8'
        );
      }

      ctx.restore();

      // Throttled 8 Hz HUD telemetry & GoTo target list sync
      if (nowMs - lastHudSync > 140) {
        lastHudSync = nowMs;
        setHudAzDeg(Math.round(((viewAzRef.current * 180) / Math.PI + 360) % 360));
        setHudAltDeg(Math.round((viewAltRef.current * 180) / Math.PI));
        const hourAngle = ((activeLst - hostEq.raRad + Math.PI * 3) % (Math.PI * 2)) / (Math.PI * 2);
        setLocalSolarHour(hourAngle * 24);
        if (cfg.telescopeActive) {
          setLiveOptics(optics);
          setGoToTargets(frameGoToList);
        }

        const activeSelId = inspectedIdRef.current;
        if (activeSelId) {
          const liveHit = hitItems.find(h => h.id === activeSelId);
          setInspected(prev => {
            if (!prev || prev.id !== activeSelId) return prev;
            if (!liveHit) return { ...prev, isBelowHorizon: true };
            return {
              ...prev,
              altDeg: liveHit.target.altDeg,
              azDeg: liveHit.target.azDeg,
              isBelowHorizon: false,
            };
          });
        }
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [
    system,
    planet,
    activeMoon,
    surfaceName,
    profile,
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
        // Manually panning disengages GoTo tracking lock cleanly
        if (trackingTargetId) {
          setTrackingTargetId(null);
          setTrackingTargetName(null);
        }
      }
      const activeFov = telescopeActive ? lastOpticsRef.current.tfovDeg : fovDegRef.current;
      const sens = (activeFov / 74) * 0.0038;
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
      for (const item of hitItemsRef.current) {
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
      let best: HitItem | null = null;
      let bestD = Infinity;
      for (const item of hitItemsRef.current) {
        const d = Math.hypot(mx - item.sx, my - item.sy);
        if (d <= item.r && d < bestD) {
          bestD = d;
          best = item;
        }
      }
      setInspected(best ? best.target : null);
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

    const nextFov = Math.max(24, Math.min(102, fovDegRef.current + e.deltaY * 0.04));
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
        const nextFov = Math.max(24, Math.min(102, fovDegRef.current + delta * 0.16));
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
      const sens = (activeFov / 74) * 0.0044;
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
      let best: HitItem | null = null;
      let bestD = Infinity;
      for (const item of hitItemsRef.current) {
        const d = Math.hypot(mx - item.sx, my - item.sy);
        if (d <= item.r + 12 && d < bestD) {
          bestD = d;
          best = item;
        }
      }
      setInspected(best ? best.target : null);
    }
    isDraggingRef.current = false;
  };

  const formatSolarTime = (hr: number) => {
    const hInt = Math.floor(hr) % 24;
    const mInt = Math.floor((hr - Math.floor(hr)) * 60);
    return `${String(hInt).padStart(2, '0')}:${String(mInt).padStart(2, '0')}`;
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

      {/* Top Compass Strip, Planet/Moon Surface Switcher & Header */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-1.5 pointer-events-none max-w-[96vw]">
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2.5 bg-slate-950/88 backdrop-blur-xl border border-slate-700/80 rounded-full px-4 py-1.5 shadow-2xl">
          <button
            onClick={onExit}
            className="flex items-center gap-1.5 text-xs font-semibold text-cyan-300 hover:text-cyan-200 transition"
          >
            <ArrowLeft size={14} /> Return to Orbit
          </button>
          <span className="text-slate-700">|</span>
          <span className="text-xs font-semibold text-white">
            {telescopeActive ? `Telescope on ${surfaceName}` : `Sky from ${surfaceName}`}
          </span>
          <span className="text-[10px] font-mono text-cyan-300">
            {formatHistoricalYear(epochYear)}
          </span>
          <span className="text-[10px] font-mono text-slate-400 hidden lg:inline">
            · {profile.vistaLabel}
          </span>
        </div>

        {/* Planet / Moon Surface Switcher Strip */}
        {baseProfile.moons.length > 0 && (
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
                  ? 'bg-cyan-500/30 text-cyan-100 border border-cyan-400/60 font-semibold'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              {planet.name}
            </button>
            {baseProfile.moons.map(m => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setActiveMoonId(m.id);
                  setInspected(null);
                }}
                className={`px-2 py-0.5 rounded-full transition ${
                  activeMoonId === m.id
                    ? 'bg-amber-500/30 text-amber-100 border border-amber-400/60 font-semibold'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
                title={`Land on ${m.name} surface`}
              >
                {m.shortName}
              </button>
            ))}
          </div>
        )}

        {/* Live Compass Azimuth Strip */}
        <div className="bg-slate-950/75 backdrop-blur-md border border-slate-800/90 rounded-full px-4 py-1 flex items-center gap-3 text-[10px] font-mono text-slate-300 shadow-lg">
          <Compass size={12} className="text-cyan-400" />
          <span>AZ {hudAzDeg}°</span>
          <span>ALT {hudAltDeg}°</span>
          <span className="text-slate-600">·</span>
          <div className="flex items-center gap-2">
            {COMPASS_POINTS.map(cp => {
              const diff = Math.abs(((cp.deg - hudAzDeg + 540) % 360) - 180);
              const isNear = diff < 25;
              return (
                <span
                  key={cp.label}
                  className={isNear ? 'text-cyan-300 font-bold' : 'text-slate-500'}
                >
                  {cp.label}
                </span>
              );
            })}
          </div>
          <span className="text-slate-600">·</span>
          <span className="text-amber-300">
            {profile.tidallyLocked ? 'TIDAL LOCK' : `LST ${formatSolarTime(localSolarHour)}`}
          </span>
        </div>

        {/* Deep-Zoom Quick Deploy Telescope Prompt */}
        {!telescopeActive && showZoomDeployHint && (
          <button
            type="button"
            onClick={() => {
              setTelescopeActive(true);
              setShowZoomDeployHint(false);
            }}
            className="pointer-events-auto mt-1 px-4 py-1.5 rounded-full bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 border border-cyan-300/60 text-white text-xs font-semibold flex items-center gap-2 shadow-2xl transition animate-pulse"
          >
            <Telescope size={14} /> Deploy Ground Visual Telescope Here
          </button>
        )}
      </div>

      {/* Historical Epoch & Time-Period Selector (Left) */}
      <EpochTimeControl
        epochYear={epochYear}
        dayOfYear={dayOfYear}
        bodyName={surfaceName}
        obliquityDeg={epochObliquityDeg}
        precessionPeriodYears={precessionSpec.precessionPeriodYears}
        poleInfo={poleInfo}
        showPrecessionRing={showPrecessionRing}
        accent="cyan"
        onChangeEpochYear={setEpochYear}
        onChangeDayOfYear={setDayOfYear}
        onSetSolarHour={profile.tidallyLocked ? undefined : handleSetSolarHour}
        onTogglePrecessionRing={() => setShowPrecessionRing(v => !v)}
        onLookAtNorthPole={handleLookAtNorthPole}
      />

      {/* Ground-Based Visual Telescope Control HUD & GoTo Finder (Right) */}
      {telescopeActive && (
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
          accent="cyan"
          onChangeInstrument={setInstrumentId}
          onChangeEyepiece={setEyepieceId}
          onChangeVisualMode={setVisualMode}
          onToggleReticle={() => setShowReticle(v => !v)}
          onToggleTracking={() => {
            if (trackingTargetId) {
              setTrackingTargetId(null);
              setTrackingTargetName(null);
            } else {
              // Lock onto the nearest visible target to crosshair!
              const best = goToTargets
                .filter(t => t.altDeg > 2)
                .sort((a, b) => {
                  const da = Math.hypot(a.altDeg - hudAltDeg, (((a.azDeg - hudAzDeg + 540) % 360) - 180));
                  const db = Math.hypot(b.altDeg - hudAltDeg, (((b.azDeg - hudAzDeg + 540) % 360) - 180));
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

      {/* Clicked Sky Object Inspector Card */}
      {inspected && !telescopeActive && (
        <div className="absolute top-24 right-4 z-20 w-80 bg-slate-950/92 backdrop-blur-xl border border-cyan-500/50 rounded-2xl p-4 shadow-2xl text-slate-200">
          <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-2">
            <div>
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-semibold text-white">{inspected.name}</h3>
                {inspected.habitableZone && (
                  <span className="text-[8px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/50 text-emerald-300">
                    HZ
                  </span>
                )}
              </div>
              <p className="text-[10px] font-mono text-cyan-300">{inspected.subtitle}</p>
            </div>
            <button
              onClick={() => setInspected(null)}
              className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
            >
              <X size={14} />
            </button>
          </div>
          <div className="mt-2.5 space-y-2.5 text-xs">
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
                  <span className="text-slate-100 font-mono font-medium truncate block" title={f.value}>
                    {f.value}
                  </span>
                </div>
              ))}
            </div>

            <p className="text-[11px] text-slate-300 leading-relaxed">{inspected.detail}</p>

            {/* Observe this object in Ground-Based Visual Telescope */}
            {!inspected.isBelowHorizon && inspected.kind !== 'host_star' && (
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
                className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-sky-600 to-cyan-600 hover:from-sky-500 hover:to-cyan-500 text-white font-semibold text-[11px] flex items-center justify-center gap-1.5 transition shadow-lg"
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
                className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white font-semibold text-[11px] flex items-center justify-center gap-1.5 transition shadow-lg"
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
                className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white font-semibold text-[11px] flex items-center justify-center gap-1.5 transition shadow-lg"
              >
                <Eye size={13} /> Return to {planet.name} Surface
              </button>
            )}

            {inspected.sisterPlanet && onSwitchPlanet && (
              <button
                onClick={() => {
                  const targetPl = inspected.sisterPlanet!;
                  setInspected(null);
                  setActiveMoonId(null);
                  onSwitchPlanet(targetPl);
                }}
                className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white font-semibold text-[11px] flex items-center justify-center gap-1.5 transition shadow-lg"
              >
                <Eye size={13} /> Visit {inspected.sisterPlanet.name} Sky
              </button>
            )}
          </div>
        </div>
      )}

      {/* Bottom Sky Observatory Controls Dock */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-2.5 bg-slate-950/88 backdrop-blur-xl border border-slate-700/80 rounded-2xl px-4 py-2.5 shadow-2xl max-w-[96vw]">
        <button
          onClick={() => setIsPaused(p => !p)}
          className={`p-2 rounded-xl text-white transition ${
            isPaused ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-cyan-600 hover:bg-cyan-500'
          }`}
          title="Play / Pause Sky Rotation (Space)"
        >
          {isPaused ? <Play size={14} /> : <Pause size={14} />}
        </button>

        <div className="flex items-center gap-1 pr-2 border-r border-slate-800">
          {TIME_RATES.map(r => (
            <button
              key={r}
              onClick={() => setTimeRate(r)}
              className={`px-2 py-1 rounded-lg text-[10px] font-mono transition ${
                timeRate === r
                  ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/50'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              {r}×
            </button>
          ))}
        </div>

        {/* Observer Latitude Slider */}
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
            className="w-24 accent-cyan-400"
            title="Observer Latitude (Switch Northern vs Southern Hemisphere Constellations)"
          />
        </div>

        {/* Ground-Based Visual Telescope Deploy Button & Sky Overlays */}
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
                ? 'bg-gradient-to-r from-cyan-600 to-indigo-600 border-cyan-300/70 text-white shadow-lg shadow-cyan-950/60'
                : 'bg-sky-950/70 hover:bg-sky-900/70 border-sky-500/50 text-sky-200'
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
                  ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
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
            title="Toggle atmospheric scattering & seeing (turn off for clear vacuum view)"
          >
            <Sun size={12} /> Atmosphere
          </button>
        </div>

        <span className="text-[10px] text-slate-400 hidden xl:inline pl-1">
          <Eye size={11} className="inline mr-1 text-cyan-400" />
          {telescopeActive
            ? 'Drag mount · Scroll eyepieces · T to stow'
            : 'Drag 360° · Scroll to zoom · T for Telescope'}
        </span>
      </div>
    </div>
  );
};

export default PlanetarySkyView;
