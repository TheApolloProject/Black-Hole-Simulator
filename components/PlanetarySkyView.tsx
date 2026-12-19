import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Compass,
  Eye,
  Pause,
  Play,
  Sparkles,
  Sun,
  Tag,
  X,
} from 'lucide-react';
import { MappedExoplanet, MappedStarSystem } from '../utils/milkyWayCatalog';
import { getExoplanetPosition } from '../utils/milkyWayRenderer';
import {
  IAU_CONSTELLATIONS,
  ProjectedSkyStar,
  generateBackgroundSkyStars,
  getMilkyWayPlanePoints,
  getParallaxAdjustedStars,
} from '../utils/constellationCatalog';
import { getPlanetarySkyProfile } from '../utils/planetarySkyProfiles';

interface PlanetarySkyViewProps {
  system: MappedStarSystem;
  planet: MappedExoplanet;
  onSwitchPlanet?: (planet: MappedExoplanet) => void;
  onExit: () => void;
}

interface SkyInspectTarget {
  id: string;
  name: string;
  subtitle: string;
  kind: 'host_star' | 'planet' | 'moon' | 'star';
  altDeg: number;
  azDeg: number;
  isBelowHorizon?: boolean;
  facts: Array<{ label: string; value: string }>;
  detail: string;
  habitableZone?: boolean;
  sisterPlanet?: MappedExoplanet;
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
  onSwitchPlanet,
  onExit,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const profile = useMemo(() => getPlanetarySkyProfile(system, planet), [system, planet]);
  const catalogStars = useMemo(() => getParallaxAdjustedStars(system), [system]);
  const bgStars = useMemo(() => generateBackgroundSkyStars(), []);
  const milkyWayBand = useMemo(() => getMilkyWayPlanePoints(), []);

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
  const [hudAltDeg, setHudAltDeg] = useState(20);
  const [localSolarHour, setLocalSolarHour] = useState(20.5);

  // Camera & simulation refs for 60 FPS animation loop
  const viewAzRef = useRef((125 * Math.PI) / 180);
  const viewAltRef = useRef((20 * Math.PI) / 180);
  const fovDegRef = useRef(74);
  const isDraggingRef = useRef(false);
  const didDragRef = useRef(false);
  const lastPointerRef = useRef({ x: 0, y: 0 });
  const simTimeRef = useRef(0);
  const lstRef = useRef(4.2); // Start near dramatic twilight / early night so constellations & horizon glow shine immediately
  const hitItemsRef = useRef<HitItem[]>([]);
  const hoveredIdRef = useRef<string | null>(null);
  const inspectedIdRef = useRef<string | null>(null);
  inspectedIdRef.current = inspected?.id ?? null;

  // Keep reactive settings mirrored into refs for rAF loop
  const settingsRef = useRef({
    isPaused,
    timeRate,
    latitudeDeg,
    showConstellations,
    showLabels,
    showAtmosphere,
  });
  settingsRef.current = {
    isPaused,
    timeRate,
    latitudeDeg,
    showConstellations,
    showLabels,
    showAtmosphere,
  };

  // Keyboard Escape to close inspector or exit back to orbit
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (inspected) setInspected(null);
        else onExit();
      } else if (e.code === 'Space') {
        e.preventDefault();
        setIsPaused(p => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inspected, onExit]);

  useEffect(() => {
    let rafId = 0;
    let lastMs = performance.now();
    let lastHudSync = 0;

    // Build star lookup map for constellation stick figures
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
      const obliquityRad = (Math.min(89, profile.axialTiltDeg) * Math.PI) / 180;
      const simT = simTimeRef.current;

      // Live orbital positions of visited planet and host star
      const myPos = getExoplanetPosition(system, planet, simT * 0.25);
      const hostDx = system.pos.x - myPos.x;
      const hostDy = system.pos.y - myPos.y;
      const hostLon = Math.atan2(hostDy, hostDx);
      const hostEq = eclipticToEquatorial(hostLon, 0, obliquityRad);

      // For tidally locked worlds, lock local sidereal time so host star hovers near the golden twilight terminator
      const activeLst = profile.tidallyLocked
        ? (hostEq.raRad - 1.28 + Math.PI * 2) % (Math.PI * 2)
        : lstRef.current;

      const hostAltAz = equatorialToAltAz(hostEq.raRad, hostEq.decRad, activeLst, latRad);
      const sunAltDeg = (hostAltAz.alt * 180) / Math.PI;

      // Camera 3D ENU basis for tangent-plane projection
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

      // 1. Dynamic Day / Twilight / Night Atmospheric Sky Gradient
      const atmoFactor = cfg.showAtmosphere ? profile.atmosphereDensity : 0;
      let zenithRgb = profile.nightZenithRgb;
      let horizonRgb = profile.nightHorizonRgb;
      let starVisibility = 1.0;

      if (atmoFactor > 0.02) {
        if (sunAltDeg > 12) {
          const dayT = Math.min(1, (sunAltDeg - 12) / 22);
          zenithRgb = mixRgb(profile.twilightZenithRgb, profile.dayZenithRgb, dayT);
          horizonRgb = mixRgb(profile.twilightHorizonRgb, profile.dayHorizonRgb, dayT);
          starVisibility = Math.max(0.03, 1 - atmoFactor * (0.65 + 0.35 * dayT));
        } else if (sunAltDeg > -14) {
          const twiT = (sunAltDeg + 14) / 26; // 0 = deep night, 1 = sunset/sunrise
          zenithRgb = mixRgb(profile.nightZenithRgb, profile.twilightZenithRgb, twiT);
          horizonRgb = mixRgb(profile.nightHorizonRgb, profile.twilightHorizonRgb, twiT);
          starVisibility = Math.max(0.18, 1 - atmoFactor * twiT * 0.65);
        }
      }

      const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
      skyGrad.addColorStop(0, rgbStr(zenithRgb));
      skyGrad.addColorStop(0.68, rgbStr(mixRgb(zenithRgb, horizonRgb, 0.55)));
      skyGrad.addColorStop(1, rgbStr(horizonRgb));
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      // 2. Glowing Milky Way Galactic Plane Band (visible at night / low atmosphere)
      if (starVisibility > 0.2) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (let i = 0; i < milkyWayBand.length; i++) {
          const pt = milkyWayBand[i];
          const aa = equatorialToAltAz(pt.raRad, pt.decRad, activeLst, latRad);
          if (aa.alt < -0.1) continue;
          const proj = projectAltAz(aa.alt, aa.az);
          if (!proj || proj.sx < -160 || proj.sx > w + 160 || proj.sy < -160 || proj.sy > h + 160) {
            continue;
          }
          const bandR = 95 * (74 / fovDegRef.current);
          const g = ctx.createRadialGradient(proj.sx, proj.sy, 0, proj.sx, proj.sy, bandR);
          g.addColorStop(0, `rgba(186, 214, 255, ${0.07 * starVisibility})`);
          g.addColorStop(0.5, `rgba(148, 163, 184, ${0.03 * starVisibility})`);
          g.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(proj.sx, proj.sy, bandR, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      const hitItems: HitItem[] = [];

      // 3. Faint Background Sky Stars
      if (starVisibility > 0.12) {
        ctx.save();
        for (let i = 0; i < bgStars.length; i++) {
          const s = bgStars[i];
          const aa = equatorialToAltAz(s.raRad, s.decRad, activeLst, latRad);
          if (aa.alt < -0.02) continue;
          const proj = projectAltAz(aa.alt, aa.az);
          if (!proj || proj.sx < -4 || proj.sx > w + 4 || proj.sy < -4 || proj.sy > h + 4) continue;
          const alpha = Math.max(0.08, (1 - (s.mag - 3.5) / 3.2) * 0.72 * starVisibility);
          ctx.fillStyle = rgbStr(s.rgb, alpha);
          ctx.beginPath();
          ctx.arc(proj.sx, proj.sy, Math.max(0.7, 1.5 - (s.mag - 3.5) * 0.25), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 4. Real Hipparcos/Gaia Bright Stars & IAU Constellation Stick Figures
      const projectedBright = new Map<string, { sx: number; sy: number; alt: number; az: number; star: ProjectedSkyStar }>();
      for (let i = 0; i < catalogStars.length; i++) {
        const s = catalogStars[i];
        const aa = equatorialToAltAz(s.raRad, s.decRad, activeLst, latRad);
        if (aa.alt < -0.04) continue;
        const proj = projectAltAz(aa.alt, aa.az);
        if (!proj) continue;
        projectedBright.set(s.id, { sx: proj.sx, sy: proj.sy, alt: aa.alt, az: aa.az, star: s });
      }

      if (cfg.showConstellations && starVisibility > 0.14) {
        ctx.save();
        ctx.strokeStyle = `rgba(56, 189, 248, ${0.34 * starVisibility})`;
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
              ctx.fillStyle = `rgba(125, 211, 252, ${0.58 * starVisibility})`;
              ctx.textAlign = 'center';
              ctx.fillText(con.name.toUpperCase(), lx, ly - 8);
              ctx.textAlign = 'start';
            }
          }
        }
        ctx.restore();
      }

      // Render bright catalog stars
      if (starVisibility > 0.08) {
        ctx.save();
        projectedBright.forEach(({ sx, sy, alt, az, star }) => {
          if (alt < -0.01 || sx < -20 || sx > w + 20 || sy < -20 || sy > h + 20) return;
          const brightness = Math.max(0.25, Math.min(1, (3.8 - star.mag) / 4.8));
          const r = Math.max(1.3, Math.min(4.6, 1.3 + brightness * 3.1));
          const alpha = Math.min(1, (0.35 + brightness * 0.65) * starVisibility);

          const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 3.2);
          glow.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
          glow.addColorStop(0.35, rgbStr(star.rgb, alpha * 0.75));
          glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(sx, sy, r * 3.2, 0, Math.PI * 2);
          ctx.fill();

          if (cfg.showLabels && (star.mag < 1.1 || star.id === 'polaris' || star.id === 'sol-star')) {
            ctx.font = '500 10px ui-sans-serif, system-ui, sans-serif';
            ctx.fillStyle =
              star.id === 'sol-star'
                ? `rgba(253, 224, 71, ${Math.min(1, starVisibility + 0.2)})`
                : `rgba(226, 232, 240, ${0.82 * starVisibility})`;
            ctx.fillText(star.name, sx + r + 5, sy + 3);
          }

          const specInfo = inferStarSpectralSummary(star.rgb);
          const starHitId = `star:${star.id}`;
          hitItems.push({
            id: starHitId,
            sx,
            sy,
            r: Math.max(13, r + 7),
            target: {
              id: starHitId,
              name: star.name,
              subtitle: `${star.constellation} · Catalog Star`,
              kind: 'star',
              altDeg: (alt * 180) / Math.PI,
              azDeg: (az * 180) / Math.PI,
              facts: [
                { label: 'Apparent Mag', value: `${star.mag.toFixed(2)} V` },
                { label: 'Distance', value: `${star.distFromObserverLy.toFixed(1)} ly` },
                { label: 'Spectral Class', value: specInfo.cls },
                { label: 'Surface Temp', value: specInfo.temp },
              ],
              detail:
                star.id === 'sol-star'
                  ? `Our Sun as seen from ${planet.name} (${system.distanceEarthLy} ly from Earth)!`
                  : `Real Hipparcos/Gaia star in ${star.constellation} projected with 3D parallax from ${system.name}.`,
            },
          });
        });
        ctx.restore();
      }

      // 5. Planetary Ring Arch Overhead (Saturn & Uranus!)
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
          ctx.globalAlpha = ra.opacity * (0.45 + 0.55 * Math.max(0.3, starVisibility));
          ctx.stroke();
        }
        ctx.restore();
      }

      // 6. Host Star (Sun / Red Dwarf / F0V Star)
      if (hostAltAz.alt > -0.14) {
        const hProj = projectAltAz(hostAltAz.alt, hostAltAz.az);
        if (hProj) {
          const sunR = Math.max(5.5, (profile.hostStarAngularDeg * Math.PI / 180) * focal * 0.65);
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          const corona = ctx.createRadialGradient(hProj.sx, hProj.sy, sunR * 0.2, hProj.sx, hProj.sy, sunR * 5.8);
          corona.addColorStop(0, '#ffffff');
          corona.addColorStop(0.25, profile.hostStarColor);
          corona.addColorStop(0.55, `${profile.hostStarColor}44`);
          corona.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = corona;
          ctx.beginPath();
          ctx.arc(hProj.sx, hProj.sy, sunR * 5.8, 0, Math.PI * 2);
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
              facts: [
                { label: 'Spectral Type', value: system.spectralType },
                { label: 'Stellar Mass', value: `${system.massSolar} M☉` },
                { label: 'Apparent Size', value: `${profile.hostStarAngularDeg.toFixed(2)}°` },
                { label: 'Orbital Dist', value: `${planet.semiMajorAxisAu} AU` },
              ],
              detail: profile.tidallyLocked
                ? `Tidally locked host star suspended permanently near the horizon of ${planet.name}.`
                : `Primary star illuminating ${planet.name} from ${planet.semiMajorAxisAu} AU away.`,
            },
          });
        }
      }

      // 7. Live Sister Planets Moving Across the Viewer's Sky (with illumination phases!)
      for (let p = 0; p < system.planets.length; p++) {
        const other = system.planets[p];
        if (other.id === planet.id) continue;
        const otherPos = getExoplanetPosition(system, other, simT * 0.25);
        const rdx = otherPos.x - myPos.x;
        const rdy = otherPos.y - myPos.y;
        const relDist = Math.hypot(rdx, rdy);
        if (relDist < 0.001) continue;

        const pLon = Math.atan2(rdy, rdx);
        const pLat = ((p % 5) - 2) * 0.025; // Subtle real ecliptic inclination spread
        const pEq = eclipticToEquatorial(pLon, pLat, obliquityRad);
        const pAltAz = equatorialToAltAz(pEq.raRad, pEq.decRad, activeLst, latRad);
        if (pAltAz.alt < -0.02) continue;

        const proj = projectAltAz(pAltAz.alt, pAltAz.az);
        if (!proj || proj.sx < -40 || proj.sx > w + 40 || proj.sy < -40 || proj.sy > h + 40) {
          continue;
        }

        // Apparent angular radius: compact exoplanet systems (like TRAPPIST-1) show visible disk phases!
        const isCompact = system.id === 'mw-trappist1' || system.id === 'mw-proxima';
        const baseScale = isCompact ? 11.5 : 4.2;
        const dispR = Math.max(2.8, Math.min(18, (other.radiusEarth * 0.4 + 2.2) * (baseScale / (relDist * 4 + 1.2))));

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

        // Subtle crescent/gibbous shadow terminator when disk is resolved (>= 4.5 px)
        if (dispR >= 4.5) {
          ctx.fillStyle = 'rgba(2, 6, 23, 0.58)';
          ctx.beginPath();
          ctx.arc(proj.sx + dispR * 0.32, proj.sy, dispR * 0.92, -Math.PI / 2, Math.PI / 2);
          ctx.fill();
        }
        ctx.restore();

        if (cfg.showLabels) {
          ctx.font = '600 10.5px ui-sans-serif, system-ui, sans-serif';
          ctx.fillStyle = '#bae6fd';
          ctx.fillText(other.name, proj.sx + dispR + 6, proj.sy + 3);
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
            altDeg: (pAltAz.alt * 180) / Math.PI,
            azDeg: (pAltAz.az * 180) / Math.PI,
            habitableZone: other.habitableZone,
            sisterPlanet: other,
            facts: [
              { label: 'Semi-Major Axis', value: `${other.semiMajorAxisAu} AU` },
              {
                label: 'Orbital Period',
                value:
                  other.orbitalPeriodDays >= 730
                    ? `${(other.orbitalPeriodDays / 365.25).toFixed(1)} yr`
                    : `${other.orbitalPeriodDays} d`,
              },
              { label: 'Radius', value: `${other.radiusEarth} R⊕` },
              { label: 'Class', value: other.planetClass },
            ],
            detail: `Live orbital sightline from ${planet.name} to ${other.name} inside the ${system.name} system.`,
          },
        });
      }

      // 8. Live Major Moons Transiting Across the Sky (Luna, Galilean Io/Europa/Ganymede/Callisto, Titan, Phobos/Deimos!)
      for (let m = 0; m < profile.moons.length; m++) {
        const moon = profile.moons[m];
        const moonRate = 0.85 / Math.pow(Math.max(4, moon.orbitPeriodHours), 0.45);
        const moonLon = moon.initialPhase + simT * moonRate;
        const moonLat = Math.sin(moonLon) * ((moon.inclinationDeg * Math.PI) / 180);
        const mEq = eclipticToEquatorial(moonLon, moonLat, obliquityRad * 0.85);
        const mAltAz = equatorialToAltAz(mEq.raRad, mEq.decRad, activeLst, latRad);
        if (mAltAz.alt < -0.05) continue;

        const proj = projectAltAz(mAltAz.alt, mAltAz.az);
        if (!proj || proj.sx < -40 || proj.sx > w + 40 || proj.sy < -40 || proj.sy > h + 40) {
          continue;
        }

        const moonR = Math.max(4.5, Math.min(26, (moon.angularSizeDeg * Math.PI / 180) * focal * 1.1));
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

        // Phase shading on moon disk
        ctx.fillStyle = 'rgba(2, 6, 23, 0.52)';
        ctx.beginPath();
        ctx.arc(proj.sx - moonR * 0.25, proj.sy, moonR * 0.96, Math.PI * 0.5, Math.PI * 1.5);
        ctx.fill();
        ctx.restore();

        if (cfg.showLabels) {
          ctx.font = '600 10.5px ui-sans-serif, system-ui, sans-serif';
          ctx.fillStyle = '#fde68a';
          ctx.fillText(moon.name, proj.sx + moonR + 6, proj.sy + 3);
        }

        const moonHitId = `moon:${moon.name}`;
        hitItems.push({
          id: moonHitId,
          sx: proj.sx,
          sy: proj.sy,
          r: Math.max(15, moonR + 8),
          target: {
            id: moonHitId,
            name: moon.name,
            subtitle: `Natural Satellite of ${planet.name}`,
            kind: 'moon',
            altDeg: (mAltAz.alt * 180) / Math.PI,
            azDeg: (mAltAz.az * 180) / Math.PI,
            facts: [
              { label: 'Parent World', value: planet.name },
              { label: 'Apparent Size', value: `${moon.angularSizeDeg.toFixed(2)}°` },
              { label: 'Orbit Period', value: `${(moon.orbitPeriodHours / 24).toFixed(2)} d` },
              { label: 'Inclination', value: `${moon.inclinationDeg}°` },
            ],
            detail: moon.detail,
          },
        });
      }

      hitItemsRef.current = hitItems;

      // 8b. Draw crisp Hover & Pulsing Selection Reticles on targeted sky bodies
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
            const tw = ctx.measureText(tag).width + 10;
            ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
            ctx.fillRect(item.sx + reticleR + 6, item.sy - 9, tw, 18);
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.6)';
            ctx.lineWidth = 1;
            ctx.strokeRect(item.sx + reticleR + 6, item.sy - 9, tw, 18);
            ctx.fillStyle = '#e0f2fe';
            ctx.fillText(tag, item.sx + reticleR + 11, item.sy + 3);
          }
        }
        ctx.restore();
      }

      // 9. Procedural Planetary Surface / Cloud-Deck Horizon Silhouette
      ctx.save();
      const horizonPts: Array<{ x: number; y: number }> = [];
      const steps = 64;
      for (let i = 0; i <= steps; i++) {
        const frac = i / steps;
        const screenX = frac * w;
        // Sample azimuth along screen X at alt = 0
        const dxNorm = (screenX - w * 0.5) / focal;
        const rayX = fwdX + dxNorm * rightX;
        const rayY = fwdY + dxNorm * rightY;
        const az = (Math.atan2(rayX, rayY) + Math.PI * 2) % (Math.PI * 2);

        // Deterministic terrain profile based on horizonType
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
          // Smooth undulating gas-giant cloud deck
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

        // Subtle atmospheric horizon rim glow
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

      ctx.restore();

      // Throttled 8 Hz HUD telemetry readout & live-updating inspected sky body coordinates
      if (nowMs - lastHudSync > 125) {
        lastHudSync = nowMs;
        setHudAzDeg(Math.round(((viewAzRef.current * 180) / Math.PI + 360) % 360));
        setHudAltDeg(Math.round((viewAltRef.current * 180) / Math.PI));
        const hourAngle = ((activeLst - hostEq.raRad + Math.PI * 3) % (Math.PI * 2)) / (Math.PI * 2);
        setLocalSolarHour(hourAngle * 24);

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
  }, [system, planet, profile, catalogStars, bgStars, milkyWayBand]);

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
      const sens = (fovDegRef.current / 74) * 0.0038;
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
    fovDegRef.current = Math.max(36, Math.min(102, fovDegRef.current + e.deltaY * 0.04));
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
      fovDegRef.current = Math.max(36, Math.min(102, fovDegRef.current + delta * 0.16));
      pinchDistRef.current = dist;
      return;
    }
    if (e.touches.length === 1 && isDraggingRef.current) {
      const t = e.touches[0];
      const dx = t.clientX - lastPointerRef.current.x;
      const dy = t.clientY - lastPointerRef.current.y;
      if (Math.hypot(dx, dy) > 5) didDragRef.current = true;
      const sens = (fovDegRef.current / 74) * 0.0044;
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

      {/* Top Compass Strip & Planet Sky Header */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-1.5 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-3 bg-slate-950/85 backdrop-blur-xl border border-slate-700/80 rounded-full px-4 py-1.5 shadow-2xl">
          <button
            onClick={onExit}
            className="flex items-center gap-1.5 text-xs font-semibold text-cyan-300 hover:text-cyan-200 transition"
          >
            <ArrowLeft size={14} /> Return to Orbit
          </button>
          <span className="text-slate-700">|</span>
          <span className="text-xs font-semibold text-white">
            Sky from {planet.name}
          </span>
          <span className="text-[10px] font-mono text-slate-400 hidden sm:inline">
            {profile.vistaLabel}
          </span>
        </div>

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
      </div>

      {/* Clicked Sky Object Inspector Card */}
      {inspected && (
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
                  <span className="text-slate-100 font-mono font-medium truncate block" title={f.value}>
                    {f.value}
                  </span>
                </div>
              ))}
            </div>

            <p className="text-[11px] text-slate-300 leading-relaxed">{inspected.detail}</p>

            {inspected.sisterPlanet && onSwitchPlanet && (
              <button
                onClick={() => {
                  const targetPl = inspected.sisterPlanet!;
                  setInspected(null);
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

        {/* Observer Latitude Slider (-90 South Pole .. +90 North Pole) */}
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

        {/* Sky Overlays */}
        <div className="flex items-center gap-1.5 text-[11px]">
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
            title="Toggle atmospheric scattering (turn off to see stars during daytime)"
          >
            <Sun size={12} /> Atmosphere
          </button>
        </div>

        <span className="text-[10px] text-slate-400 hidden lg:inline pl-1">
          <Eye size={11} className="inline mr-1 text-cyan-400" />
          Drag to look 360° · Scroll FOV · Click any sky body
        </span>
      </div>
    </div>
  );
};

export default PlanetarySkyView;
