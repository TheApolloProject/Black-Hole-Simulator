import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Compass,
  Eye,
  Pause,
  Play,
  Sun,
  Tag,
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
  generateBackgroundSkyStars,
  getMilkyWayPlanePoints,
} from '../utils/constellationCatalog';
import { COSMIC_PHENOMENA_PRESETS } from '../utils/cosmicPhenomenaCatalog';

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
  horizonType: 'mountains' | 'cratered' | 'cloud_deck';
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
  altDeg: number;
  azDeg: number;
  isBelowHorizon?: boolean;
  facts: Array<{ label: string; value: string }>;
  detail: string;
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

  // Capture initial planet metadata so even if swallowed by Event Horizon we keep its name/profile
  const initialPlanet = useMemo(
    () => objects.find(o => o.id === planetId) ?? null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [planetId]
  );
  const planetName = initialPlanet?.name || 'Spawned Planet';
  const profile = useMemo(
    () => getSandboxSkyProfile(initialPlanet?.presetKey),
    [initialPlanet?.presetKey]
  );
  const bgStars = useMemo(() => generateBackgroundSkyStars(), []);
  const milkyWayBand = useMemo(() => getMilkyWayPlanePoints(), []);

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

  // Live synced sandbox state mirrored into refs for 60 FPS rendering with smooth velocity interpolation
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
  });
  propsRef.current = {
    blackHoleMass,
    centralBlackHoleName,
    isPaused,
    timeScale,
    latitudeDeg,
    showLabels,
    showAtmosphere,
  };

  // Start facing straight toward the looming Black Hole!
  const viewAzRef = useRef(Math.PI);
  const viewAltRef = useRef((24 * Math.PI) / 180);
  const hasCenteredBhRef = useRef(false);
  const fovDegRef = useRef(76);
  const isDraggingRef = useRef(false);
  const didDragRef = useRef(false);
  const lastPointerRef = useRef({ x: 0, y: 0 });
  const lstRef = useRef(0);
  const hitTargetsRef = useRef<HitTarget[]>([]);
  const hoveredIdRef = useRef<string | null>(null);
  const inspectedIdRef = useRef<string | null>(null);
  inspectedIdRef.current = inspected?.id ?? null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (inspected) setInspected(null);
        else onExit();
      } else if (e.code === 'Space') {
        e.preventDefault();
        onTogglePause();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inspected, onExit, onTogglePause]);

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
      const obliquityRad = (Math.min(89, profile.obliquityDeg) * Math.PI) / 180;

      // Central Black Hole direction from our planet
      const bhLon = Math.atan2(-myY, -myX);
      const bhEq = eclipticToEquatorial(bhLon, 0.14, obliquityRad);
      // On first frame, align LST & camera so the giant Black Hole rises majestically right in front of the viewer!
      if (!hasCenteredBhRef.current) {
        hasCenteredBhRef.current = true;
        lstRef.current = (bhEq.raRad - 0.55 + Math.PI * 2) % (Math.PI * 2);
        const initBhAa = equatorialToAltAz(bhEq.raRad, bhEq.decRad, lstRef.current, latRad);
        viewAzRef.current = initBhAa.az;
        viewAltRef.current = Math.max(0.24, Math.min(0.85, initBhAa.alt));
      }

      const activeLst = lstRef.current;
      const bhAltAz = equatorialToAltAz(bhEq.raRad, bhEq.decRad, activeLst, latRad);
      const bhAltDeg = (bhAltAz.alt * 180) / Math.PI;

      // Camera 3D ENU basis
      const vAz = viewAzRef.current;
      const vAlt = viewAltRef.current;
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

      const fovRad = (fovDegRef.current * Math.PI) / 180;
      const focal = (h * 0.5) / Math.tan(fovRad * 0.5);

      const projectAltAz = (alt: number, az: number): { sx: number; sy: number; z: number } | null => {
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

      // 1. Dynamic Relativistic Sky Scattering (illuminated by the Black Hole's blazing accretion disk!)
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

      const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
      skyGrad.addColorStop(0, rgbStr(zenithRgb));
      skyGrad.addColorStop(0.68, rgbStr(mixRgb(zenithRgb, horizonRgb, 0.55)));
      skyGrad.addColorStop(1, rgbStr(horizonRgb));
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      // Precompute central Black Hole screen position & angular radius for lensing & rendering
      const bhProj = bhAltAz.alt > -0.35 ? projectAltAz(bhAltAz.alt, bhAltAz.az) : null;
      const bhAngRad = Math.atan((rs * 1.35) / Math.max(rs * 1.05, bhDist));
      const bhRadiusPx = Math.max(14, Math.min(h * 0.34, Math.tan(bhAngRad) * focal));

      // 2. Milky Way Galactic Plane Band
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < milkyWayBand.length; i++) {
        const pt = milkyWayBand[i];
        const aa = equatorialToAltAz(pt.raRad, pt.decRad, activeLst, latRad);
        if (aa.alt < -0.1) continue;
        const proj = projectAltAz(aa.alt, aa.az);
        if (!proj || proj.sx < -140 || proj.sx > w + 140 || proj.sy < -140 || proj.sy > h + 140) continue;
        const bandR = 90 * (76 / fovDegRef.current);
        const g = ctx.createRadialGradient(proj.sx, proj.sy, 0, proj.sx, proj.sy, bandR);
        g.addColorStop(0, `rgba(186, 214, 255, ${0.065 * starVis})`);
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(proj.sx, proj.sy, bandR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 3. Gravitationally Lensed Background Starfield
      ctx.save();
      for (let i = 0; i < bgStars.length; i++) {
        const s = bgStars[i];
        const aa = equatorialToAltAz(s.raRad, s.decRad, activeLst, latRad);
        if (aa.alt < -0.02) continue;
        const proj = projectAltAz(aa.alt, aa.az);
        if (!proj) continue;
        let sx = proj.sx;
        let sy = proj.sy;

        // Visual gravitational lensing deflection around the looming Black Hole in the sky!
        if (bhProj) {
          const dx = sx - bhProj.sx;
          const dy = sy - bhProj.sy;
          const d = Math.hypot(dx, dy);
          if (d < bhRadiusPx * 1.02) continue; // Occluded by Event Horizon shadow
          const einsteinR = bhRadiusPx * 1.85;
          if (d < einsteinR * 2.8) {
            const push = (einsteinR * einsteinR) / (d * 2.6);
            sx += (dx / d) * push;
            sy += (dy / d) * push;
          }
        }

        if (sx < -4 || sx > w + 4 || sy < -4 || sy > h + 4) continue;
        const alpha = Math.max(0.12, (1 - (s.mag - 3.5) / 3.2) * 0.78 * starVis);
        ctx.fillStyle = rgbStr(s.rgb, alpha);
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(0.75, 1.6 - (s.mag - 3.5) * 0.25), 0, Math.PI * 2);
        ctx.fill();
      }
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

      const hitTargets: HitTarget[] = [];

      // 5. THE LOOMING CENTRAL BLACK HOLE (Gargantua / Miller's Planet Sky Rendering!)
      if (bhProj) {
        const bx = bhProj.sx;
        const by = bhProj.sy;
        const br = bhRadiusPx;

        ctx.save();
        ctx.globalCompositeOperation = 'screen';

        // Outer relativistic accretion corona
        const outerGlow = ctx.createRadialGradient(bx, by, br * 0.9, bx, by, br * 4.4);
        outerGlow.addColorStop(0, 'rgba(255, 240, 200, 0.85)');
        outerGlow.addColorStop(0.22, 'rgba(251, 146, 60, 0.52)');
        outerGlow.addColorStop(0.55, 'rgba(56, 189, 248, 0.16)');
        outerGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = outerGlow;
        ctx.beginPath();
        ctx.arc(bx, by, br * 4.4, 0, Math.PI * 2);
        ctx.fill();

        // Gravitationally lensed UPPER & LOWER Einstein disk arches wrapping over the shadow!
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

        // Pitch-black Event Horizon Shadow
        ctx.fillStyle = '#000000';
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();

        // Crisp glowing Photon Ring
        ctx.strokeStyle = 'rgba(255, 244, 214, 0.92)';
        ctx.lineWidth = Math.max(1.5, br * 0.055);
        ctx.beginPath();
        ctx.arc(bx, by, br * 1.03, 0, Math.PI * 2);
        ctx.stroke();

        // Front Doppler-beamed Equatorial Accretion Disk slicing across the shadow
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(-0.18);
        ctx.globalCompositeOperation = 'screen';
        const diskW = br * 3.45;
        const diskH = br * 0.42;
        const dopplerGrad = ctx.createLinearGradient(-diskW, 0, diskW, 0);
        dopplerGrad.addColorStop(0, 'rgba(186, 230, 253, 0.0)');
        dopplerGrad.addColorStop(0.22, 'rgba(224, 242, 254, 0.95)'); // Approaching blueshifted side!
        dopplerGrad.addColorStop(0.48, 'rgba(255, 245, 214, 0.92)');
        dopplerGrad.addColorStop(0.75, 'rgba(249, 115, 22, 0.68)');  // Receding redshifted side!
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
          ctx.fillText(cfg.centralBlackHoleName, bx + br + 12, by - 4);
          ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.fillStyle = '#fb923c';
          ctx.fillText(`${distRs.toFixed(1)} Rs · Angular ${(bhAngRad * 360 / Math.PI).toFixed(1)}°`, bx + br + 12, by + 10);
        }

        hitTargets.push({
          id: 'central_bh',
          sx: bx,
          sy: by,
          r: Math.max(20, br * 1.1),
          info: {
            id: 'central_bh',
            name: cfg.centralBlackHoleName,
            subtitle: 'Central Supermassive Singularity',
            altDeg: bhAltDeg,
            azDeg: (bhAltAz.az * 180) / Math.PI,
            facts: [
              { label: 'Distance', value: `${distRs.toFixed(2)} Rs` },
              { label: 'Sim Mass', value: `${cfg.blackHoleMass.toFixed(1)} M` },
              { label: 'Apparent Size', value: `${((bhAngRad * 360) / Math.PI).toFixed(1)}°` },
              { label: 'Time Dilation', value: `${dilation.toFixed(3)} dτ/dt` },
            ],
            detail:
              'The central black hole of your live sandbox as seen directly from this planet’s sky, complete with Doppler-beamed accretion disk and lensed Einstein arches.',
          },
        });
      }

      // 6. All Other Live Sandbox Bodies Overhead (Stars, Planets, Quasars, Pulsars, Secondary BHs!)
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
        // Subtle vertical elevation spread by object hash so sandbox bodies form a rich 3D band
        const latSpread = (((i * 7) % 9) - 4) * 0.038;
        const eq = eclipticToEquatorial(lon, latSpread, obliquityRad);
        const aa = equatorialToAltAz(eq.raRad, eq.decRad, activeLst, latRad);
        if (aa.alt < -0.04) continue;

        const proj = projectAltAz(aa.alt, aa.az);
        if (!proj || proj.sx < -50 || proj.sx > w + 50 || proj.sy < -50 || proj.sy > h + 50) continue;

        const angSize = Math.atan((obj.radius * 1.15) / Math.max(12, relDist));
        const dispR = Math.max(3.5, Math.min(34, Math.tan(angSize) * focal * 0.9));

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
            altDeg: (aa.alt * 180) / Math.PI,
            azDeg: (aa.az * 180) / Math.PI,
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

      hitTargetsRef.current = hitTargets;

      // 6b. Hover & Pulsing Selection Reticles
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

      // 7. Planetary Horizon Silhouette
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
        } else if (profile.horizonType === 'cratered') {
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

      ctx.restore();

      if (nowMs - lastHudSync > 125) {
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
  }, [planetId, profile, bgStars, milkyWayBand]);

  const handleMouseDown = (e: React.MouseEvent) => {
    isDraggingRef.current = true;
    didDragRef.current = false;
    lastPointerRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDraggingRef.current) {
      const dx = e.clientX - lastPointerRef.current.x;
      const dy = e.clientY - lastPointerRef.current.y;
      if (Math.hypot(dx, dy) > 3) didDragRef.current = true;
      const sens = (fovDegRef.current / 76) * 0.0038;
      viewAzRef.current = (viewAzRef.current - dx * sens + Math.PI * 2) % (Math.PI * 2);
      viewAltRef.current = Math.max(-0.12, Math.min(1.42, viewAltRef.current + dy * sens));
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
    fovDegRef.current = Math.max(36, Math.min(104, fovDegRef.current + e.deltaY * 0.04));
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
      fovDegRef.current = Math.max(36, Math.min(104, fovDegRef.current + delta * 0.16));
      pinchDistRef.current = dist;
      return;
    }
    if (e.touches.length === 1 && isDraggingRef.current) {
      const t = e.touches[0];
      const dx = t.clientX - lastPointerRef.current.x;
      const dy = t.clientY - lastPointerRef.current.y;
      if (Math.hypot(dx, dy) > 5) didDragRef.current = true;
      const sens = (fovDegRef.current / 76) * 0.0044;
      viewAzRef.current = (viewAzRef.current - dx * sens + Math.PI * 2) % (Math.PI * 2);
      viewAltRef.current = Math.max(-0.12, Math.min(1.42, viewAltRef.current + dy * sens));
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

  const presetLabel =
    initialPlanet?.presetKey && initialPlanet.presetKey in PLANET_PRESETS
      ? PLANET_PRESETS[initialPlanet.presetKey as keyof typeof PLANET_PRESETS].label
      : planetName;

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

      {/* Top Sandbox Sky Header & Relativistic Telemetry Strip */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-1.5 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-3 bg-slate-950/88 backdrop-blur-xl border border-amber-500/40 rounded-full px-4 py-1.5 shadow-2xl">
          <button
            onClick={onExit}
            className="flex items-center gap-1.5 text-xs font-semibold text-cyan-300 hover:text-cyan-200 transition"
          >
            <ArrowLeft size={14} /> Return to Sandbox Orbit
          </button>
          <span className="text-slate-700">|</span>
          <span className="text-xs font-semibold text-white">
            Sandbox Sky from {presetLabel}
          </span>
          <span className="text-[10px] font-mono text-amber-300 hidden sm:inline">
            {hudState.distRs.toFixed(1)} Rs · dτ/dt {hudState.dilation.toFixed(3)} · {hudState.speedPctC.toFixed(1)}% c
          </span>
        </div>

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

        {/* Tidal Disruption Warning Banner when diving inside 4.2 Rs */}
        {!hudState.swallowed && hudState.tidalStretch > 1.25 && (
          <div className="bg-rose-950/90 border border-rose-500/70 text-rose-200 px-3.5 py-1 rounded-full text-[10px] font-mono flex items-center gap-1.5 shadow-xl animate-pulse">
            <AlertTriangle size={12} className="text-rose-400" />
            TIDAL DISRUPTION ZONE ({hudState.distRs.toFixed(2)} Rs · Stretch {hudState.tidalStretch.toFixed(2)}×)
          </div>
        )}
      </div>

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
      {inspected && !hudState.swallowed && (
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
                <span className={inspected.isBelowHorizon ? 'text-amber-400 font-semibold' : 'text-white font-semibold'}>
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

        <span className="text-[10px] text-slate-400 hidden lg:inline pl-1">
          <Eye size={11} className="inline mr-1 text-amber-400" />
          Drag 360° · Scroll FOV · Click Black Hole or any sandbox body
        </span>
      </div>
    </div>
  );
};

export default SandboxPlanetSkyView;
