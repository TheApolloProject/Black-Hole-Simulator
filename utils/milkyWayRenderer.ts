import {
  MAPPED_MILKY_WAY_SYSTEMS,
  MILKY_WAY_RADIUS,
  MILKY_WAY_SPIRAL_ARMS,
  MappedExoplanet,
  MappedStarSystem,
  SOL_WORLD_POS,
} from './milkyWayCatalog';
import { getCelestialTexture } from './celestialTextures';
import {
  MAPPED_MILKY_WAY_NEBULAE,
  MappedNebula,
  NebulaSpectralMode,
} from './nebulaCatalog';
import { getNebulaTexture } from './nebulaRenderer';
import { CelestialType, Vector2 } from '../types';
import { PLANET_PRESETS } from '../constants';

export interface MilkyWayDiskStar {
  x: number;
  y: number;
  size: number;
  alpha: number;
  color: string;
}

export interface MilkyWayAssets {
  texture: HTMLCanvasElement;
  diskStars: MilkyWayDiskStar[];
}

export type MilkyWayHitResult =
  | { kind: 'system'; system: MappedStarSystem }
  | { kind: 'planet'; system: MappedStarSystem; planet: MappedExoplanet }
  | { kind: 'nebula'; nebula: MappedNebula };

const hash2 = (x: number, y: number): number => {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};

const valueNoise2D = (x: number, y: number): number => {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const n00 = hash2(ix, iy);
  const n10 = hash2(ix + 1, iy);
  const n01 = hash2(ix, iy + 1);
  const n11 = hash2(ix + 1, iy + 1);
  const x0 = n00 + (n10 - n00) * ux;
  const x1 = n01 + (n11 - n01) * ux;
  return x0 + (x1 - x0) * uy;
};

const fbm2D = (x: number, y: number, octaves = 4): number => {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise2D(x * freq, y * freq);
    freq *= 2.05;
    amp *= 0.5;
  }
  return sum;
};

const createPrng = (seed: number) => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

let cachedAssets: MilkyWayAssets | null = null;

/**
 * Generates and caches a photorealistic 768x768 offscreen texture of the Milky Way (SBbc)
 * featuring the ~27° central bar, Population II bulge, 4 major spiral arms + Orion Spur,
 * concave molecular dust lanes, and H II star-forming knots, plus 3,200 disk stars.
 */
export const getMilkyWayAssets = (): MilkyWayAssets => {
  if (cachedAssets) return cachedAssets;

  const size = 768;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const half = size / 2;
    const barAngle = (27 * Math.PI) / 180; // Real Milky Way bar angle ~27 deg
    const cosB = Math.cos(barAngle);
    const sinB = Math.sin(barAngle);

    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        const nx = (px - half) / half; // -1..1
        const ny = (py - half) / half;
        const r = Math.hypot(nx, ny);
        if (r > 1.0) continue;

        const theta = Math.atan2(ny, nx);

        // 1. Exponential central bulge + ~27° barred core (warm Population II stars)
        const bx = nx * cosB + ny * sinB;
        const by = -nx * sinB + ny * cosB;
        const barDist = Math.hypot(bx / 0.28, by / 0.095);
        const barIntensity = Math.exp(-barDist * 2.15) * 0.95;
        const bulgeIntensity = Math.exp(-r * 6.2) * 1.15;

        // 2. Logarithmic spiral arm density (Perseus, Scutum-Centaurus, Sagittarius-Carina, Norma-Outer, Orion Spur)
        const logR = Math.log(Math.max(0.06, r) / 0.14);
        let armSignal = 0;
        let dustSignal = 0;
        const nWarp = (fbm2D(nx * 5.2 + 4.1, ny * 5.2 - 2.7, 4) - 0.5) * 0.42;

        for (let a = 0; a < MILKY_WAY_SPIRAL_ARMS.length; a++) {
          const arm = MILKY_WAY_SPIRAL_ARMS[a];
          const expectedTheta = arm.angleOffset + logR / arm.pitch;
          let dTheta = theta - expectedTheta + nWarp;
          dTheta = Math.atan2(Math.sin(dTheta), Math.cos(dTheta));

          // Orion Spur is localized around Sol's quadrant (y > 0)
          let localMask = 1.0;
          if (arm.name === 'Orion–Cygnus Spur') {
            localMask = r > 0.34 && r < 0.72 && ny > 0.05 ? 0.85 : 0.0;
          }

          const width = 0.24 + r * 0.22;
          const ridge = Math.exp(-(dTheta * dTheta) / (2 * width * width)) * arm.weight * localMask;
          armSignal = Math.max(armSignal, ridge);

          // Concave molecular dust lane shifted slightly inward from arm crest
          const dustOffset = dTheta + 0.12;
          const dustWidth = 0.095 + r * 0.06;
          const dustRidge =
            Math.exp(-(dustOffset * dustOffset) / (2 * dustWidth * dustWidth)) *
            arm.weight *
            localMask;
          dustSignal = Math.max(dustSignal, dustRidge);
        }

        const diskFalloff = Math.exp(-r * 2.35) * Math.max(0, 1 - Math.pow(r, 4.5));
        const clumping = 0.55 + 0.85 * fbm2D(nx * 11.5 - 3.2, ny * 11.5 + 7.4, 4);
        const fineDust = fbm2D(nx * 19.0 + 1.3, ny * 19.0 - 5.1, 3);

        const armLight = armSignal * diskFalloff * clumping * 1.15;
        const diffuseDisk = diskFalloff * 0.24 * (0.7 + 0.6 * clumping);
        const coreLight = bulgeIntensity + barIntensity * (0.85 + 0.25 * clumping);

        // Dark dust absorption strongest on inner spiral lanes and outer midplane
        const dustAbsorb = Math.min(
          0.62,
          dustSignal * fineDust * 0.78 * Math.min(1, r * 3.8) * (1 - r * 0.45)
        );

        // H II pink-magenta star-forming knots along bright spiral arm ridges
        const h2Noise = valueNoise2D(nx * 28 + 11.7, ny * 28 - 8.3);
        const h2Knot =
          armSignal > 0.52 && h2Noise > 0.79 && r > 0.16 && r < 0.82
            ? (h2Noise - 0.79) * 3.6 * armSignal * diskFalloff
            : 0;

        // Spectral color composition: warm gold-white bulge/bar + blue-white OB spiral arms + magenta H II
        let red =
          coreLight * 255 +
          diffuseDisk * 195 +
          armLight * 155 +
          h2Knot * 255;
        let green =
          coreLight * 218 +
          diffuseDisk * 188 +
          armLight * 198 +
          h2Knot * 88;
        let blue =
          coreLight * 165 +
          diffuseDisk * 215 +
          armLight * 255 +
          h2Knot * 165;

        const atten = 1 - dustAbsorb;
        red *= atten;
        green *= atten;
        blue *= atten;

        const lum = Math.max(red, green, blue);
        const alpha = Math.min(255, Math.round(lum * 1.05));
        if (alpha <= 1) continue;

        const idx = (py * size + px) * 4;
        data[idx] = Math.min(255, Math.round(red));
        data[idx + 1] = Math.min(255, Math.round(green));
        data[idx + 2] = Math.min(255, Math.round(blue));
        data[idx + 3] = alpha;
      }
    }

    ctx.putImageData(img, 0, 0);
  }

  // Generate 3,200 resolved Milky Way disk stars distributed along bar + spiral arms
  const rand = createPrng(20260412);
  const diskStars: MilkyWayDiskStar[] = [];
  const barAngle = (27 * Math.PI) / 180;
  const armColors = ['#9bb0ff', '#cad7ff', '#f8f7ff', '#fff4ea', '#ffd2a1', '#ffcc6f'];
  const bulgeColors = ['#fff4ea', '#ffd2a1', '#ffcc6f', '#ffad70'];

  for (let i = 0; i < 3200; i++) {
    const isBulge = i < 750;
    let x = 0;
    let y = 0;
    let color = '#f8f7ff';

    if (isBulge) {
      const r = Math.pow(rand(), 1.8) * MILKY_WAY_RADIUS * 0.28;
      const a = rand() * Math.PI * 2;
      const lx = Math.cos(a) * r;
      const ly = Math.sin(a) * r * 0.45;
      x = lx * Math.cos(barAngle) - ly * Math.sin(barAngle);
      y = lx * Math.sin(barAngle) + ly * Math.cos(barAngle);
      color = bulgeColors[Math.floor(rand() * bulgeColors.length)];
    } else {
      const arm = MILKY_WAY_SPIRAL_ARMS[i % MILKY_WAY_SPIRAL_ARMS.length];
      const frac = 0.1 + Math.pow(rand(), 0.78) * 0.86;
      const r = frac * MILKY_WAY_RADIUS;
      const logR = Math.log(Math.max(0.06, frac) / 0.14);
      const scatter = (rand() - 0.5) * (0.42 + frac * 0.35);
      const theta = arm.angleOffset + logR / arm.pitch + scatter;
      x = Math.cos(theta) * r;
      y = Math.sin(theta) * r;
      color = armColors[Math.floor(rand() * armColors.length)];
    }

    diskStars.push({
      x,
      y,
      size: 0.65 + Math.pow(rand(), 2.2) * 1.8,
      alpha: 0.3 + rand() * 0.65,
      color,
    });
  }

  cachedAssets = { texture: canvas, diskStars };
  return cachedAssets;
};

export const disposeMilkyWayAssets = (): void => {
  if (!cachedAssets) return;
  cachedAssets.texture.width = 0;
  cachedAssets.texture.height = 0;
  cachedAssets = null;
};

/**
 * Computes live Keplerian orbital angle for a confirmed exoplanet in Milky Way mode.
 */
export const getExoplanetPosition = (
  system: MappedStarSystem,
  planet: MappedExoplanet,
  simTimeSec: number
): Vector2 => {
  // Compressed angular speed: fast inner planets (days) orbit briskly, outer giants (years) glide serenely
  const angularSpeed = 2.6 / Math.pow(Math.max(0.5, planet.orbitalPeriodDays), 0.42);
  const angle = planet.initialPhase + simTimeSec * angularSpeed;
  return {
    x: system.pos.x + Math.cos(angle) * planet.visualOrbitR,
    y: system.pos.y + Math.sin(angle) * planet.visualOrbitR,
  };
};

/**
 * Finds the closest mapped system to a world coordinate (used for mapped-only zoom guard).
 */
export const findNearestMappedSystem = (
  worldPos: Vector2
): { system: MappedStarSystem; dist: number } => {
  let best = MAPPED_MILKY_WAY_SYSTEMS[0];
  let bestDist = Infinity;
  for (let i = 0; i < MAPPED_MILKY_WAY_SYSTEMS.length; i++) {
    const sys = MAPPED_MILKY_WAY_SYSTEMS[i];
    const d = Math.hypot(worldPos.x - sys.pos.x, worldPos.y - sys.pos.y);
    if (d < bestDist) {
      bestDist = d;
      best = sys;
    }
  }
  return { system: best, dist: bestDist };
};

export const findNearestMappedNebula = (
  worldPos: Vector2
): { nebula: MappedNebula; dist: number } => {
  let best = MAPPED_MILKY_WAY_NEBULAE[0];
  let bestDist = Infinity;
  for (let i = 0; i < MAPPED_MILKY_WAY_NEBULAE.length; i++) {
    const neb = MAPPED_MILKY_WAY_NEBULAE[i];
    const d = Math.hypot(worldPos.x - neb.pos.x, worldPos.y - neb.pos.y);
    if (d < bestDist) {
      bestDist = d;
      best = neb;
    }
  }
  return { nebula: best, dist: bestDist };
};

/**
 * Screen-space hit testing for mapped Milky Way star systems and their resolved planets.
 */
export const hitTestMilkyWay = (
  screenX: number,
  screenY: number,
  zoom: number,
  simTimeSec: number,
  toScreen: (v: Vector2) => Vector2
): MilkyWayHitResult | null => {
  // 1. Check resolved confirmed planets first when zoomed into planetary scale
  if (zoom >= 24) {
    for (let i = 0; i < MAPPED_MILKY_WAY_SYSTEMS.length; i++) {
      const sys = MAPPED_MILKY_WAY_SYSTEMS[i];
      if (!sys.hasConfirmedPlanets) continue;
      for (let p = 0; p < sys.planets.length; p++) {
        const planet = sys.planets[p];
        const pPos = getExoplanetPosition(sys, planet, simTimeSec);
        const sp = toScreen(pPos);
        const hitR = Math.max(12, planet.visualRadius * zoom + 7);
        if (Math.hypot(screenX - sp.x, screenY - sp.y) <= hitR) {
          return { kind: 'planet', system: sys, planet };
        }
      }
    }
  }

  // 2. Check mapped star system beacons / host stars
  let bestSys: MappedStarSystem | null = null;
  let bestDist = 20;
  for (let i = 0; i < MAPPED_MILKY_WAY_SYSTEMS.length; i++) {
    const sys = MAPPED_MILKY_WAY_SYSTEMS[i];
    const sp = toScreen(sys.pos);
    const d = Math.hypot(screenX - sp.x, screenY - sp.y);
    const hitR = Math.max(14, Math.min(28, 0.08 * zoom + 12));
    if (d <= hitR && d < bestDist) {
      bestDist = d;
      bestSys = sys;
    }
  }
  if (bestSys) return { kind: 'system', system: bestSys };

  // 3. Check mapped nebulae & molecular gas clouds
  let bestNeb: MappedNebula | null = null;
  let bestNebDist = 26;
  for (let i = 0; i < MAPPED_MILKY_WAY_NEBULAE.length; i++) {
    const neb = MAPPED_MILKY_WAY_NEBULAE[i];
    const sp = toScreen(neb.pos);
    const d = Math.hypot(screenX - sp.x, screenY - sp.y);
    const hitR = Math.max(16, Math.min(72, neb.visualRadius * zoom * 0.65 + 10));
    if (d <= hitR && d < bestNebDist) {
      bestNebDist = d;
      bestNeb = neb;
    }
  }
  if (bestNeb) return { kind: 'nebula', nebula: bestNeb };
  return null;
};

/**
 * Renders the full multi-scale Milky Way Observatory layer:
 * 1. Photorealistic SBbc barred spiral continuum texture
 * 2. Resolved Milky Way disk star cloud (LOD)
 * 3. Optional scientific overlays (Spiral Arms, Zone of Avoidance)
 * 4. Mapped star system beacons
 * 5. Multi-scale confirmed planetary orbits & realistic procedural planets (mapped systems ONLY)
 */
export const renderMilkyWayLayer = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  zoom: number,
  simTimeSec: number,
  showOverlays: boolean,
  showLabels: boolean,
  selectedSystemId: string | null,
  selectedPlanetId: string | null,
  selectedNebulaId: string | null,
  nebulaSpectralMode: NebulaSpectralMode,
  toScreen: (v: Vector2) => Vector2
): void => {
  const assets = getMilkyWayAssets();
  const centerSp = toScreen({ x: 0, y: 0 });
  const radiusPx = MILKY_WAY_RADIUS * zoom;

  // 1. Galactic Continuum Texture (softens gracefully as you zoom deep into a star system)
  const continuumAlpha =
    zoom < 18 ? 0.94 : Math.max(0.14, 0.94 - Math.log10(zoom / 18) * 0.42);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = continuumAlpha;
  ctx.drawImage(
    assets.texture,
    centerSp.x - radiusPx,
    centerSp.y - radiusPx,
    radiusPx * 2,
    radiusPx * 2
  );
  ctx.restore();

  // 2. Resolved Milky Way Disk Stars (fade in cleanly from mid-zoom to star-field scale)
  const starCloudAlpha = zoom < 0.35 ? 0.35 : zoom < 60 ? 0.85 : Math.max(0.25, 0.85 - (zoom - 60) / 400);
  if (starCloudAlpha > 0.05) {
    ctx.save();
    for (let i = 0; i < assets.diskStars.length; i++) {
      const s = assets.diskStars[i];
      const sp = toScreen(s);
      if (sp.x < -6 || sp.x > w + 6 || sp.y < -6 || sp.y > h + 6) continue;
      ctx.globalAlpha = s.alpha * starCloudAlpha;
      ctx.fillStyle = s.color;
      const r = Math.max(0.65, Math.min(2.2, s.size * Math.pow(Math.min(zoom, 12), 0.16)));
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 3. Scientific Galactic Overlays (Spiral Arms, Zone of Avoidance, Galactocentric Ring)
  if (showOverlays && zoom < 14) {
    const overlayAlpha = Math.max(0, Math.min(0.85, 1 - (zoom - 3.5) / 10));
    if (overlayAlpha > 0.04) {
      ctx.save();
      ctx.globalAlpha = overlayAlpha;

      // Zone of Avoidance (Dust-obscured far side behind Galactic Bulge)
      const solSp = toScreen(SOL_WORLD_POS);
      ctx.save();
      ctx.fillStyle = 'rgba(244, 63, 94, 0.07)';
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      const zoaAngleCenter = -Math.PI / 2;
      const zoaHalfCone = 0.36;
      const zoaInnerR = 160 * zoom;
      const zoaOuterR = MILKY_WAY_RADIUS * 0.98 * zoom;
      ctx.arc(centerSp.x, centerSp.y, zoaOuterR, zoaAngleCenter - zoaHalfCone, zoaAngleCenter + zoaHalfCone);
      ctx.arc(centerSp.x, centerSp.y, zoaInnerR, zoaAngleCenter + zoaHalfCone, zoaAngleCenter - zoaHalfCone, true);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      const zoaLabelSp = toScreen({ x: 0, y: -1180 });
      if (zoaLabelSp.x > 0 && zoaLabelSp.x < w && zoaLabelSp.y > 0 && zoaLabelSp.y < h) {
        ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(253, 164, 175, 0.82)';
        ctx.fillText('ZONE OF AVOIDANCE (DUST-OBSCURED · UNMAPPED)', zoaLabelSp.x, zoaLabelSp.y);
      }
      ctx.restore();

      // Solar Circle (26,670 ly galactocentric orbit of Sol)
      const solOrbitPx = Math.hypot(SOL_WORLD_POS.x, SOL_WORLD_POS.y) * zoom;
      if (solOrbitPx > 40 && solOrbitPx < 4000) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
        ctx.lineWidth = 1;
        ctx.setLineDash([5, 6]);
        ctx.beginPath();
        ctx.arc(centerSp.x, centerSp.y, solOrbitPx, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Line of sight Sol -> Sgr A* (l = 0°)
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.22)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 5]);
      ctx.beginPath();
      ctx.moveTo(solSp.x, solSp.y);
      ctx.lineTo(centerSp.x, centerSp.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Spiral Arm labels
      ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(186, 230, 253, 0.78)';
      for (const arm of MILKY_WAY_SPIRAL_ARMS) {
        const sp = toScreen(arm.labelPos);
        if (sp.x < -80 || sp.x > w + 80 || sp.y < -40 || sp.y > h + 40) continue;
        ctx.fillText(arm.name.toUpperCase(), sp.x, sp.y);
      }
      ctx.textAlign = 'start';
      ctx.restore();
    }
  }

  // 4 & 5. Mapped Star Systems + Confirmed Planetary Systems (Strict Mapped-Only Zoom)
  for (let i = 0; i < MAPPED_MILKY_WAY_SYSTEMS.length; i++) {
    const sys = MAPPED_MILKY_WAY_SYSTEMS[i];
    const sp = toScreen(sys.pos);
    const maxSysPx = (sys.hasConfirmedPlanets ? 1.65 : 0.35) * zoom;
    if (
      sp.x < -maxSysPx - 60 ||
      sp.x > w + maxSysPx + 60 ||
      sp.y < -maxSysPx - 60 ||
      sp.y > h + maxSysPx + 60
    ) {
      continue;
    }

    const isSelectedSys = sys.id === selectedSystemId;
    const isPlanetaryZoom = sys.hasConfirmedPlanets && zoom >= 20;
    const planetaryBlend = isPlanetaryZoom ? Math.min(1, (zoom - 20) / 38) : 0;

    // 5a. Confirmed Planetary System Orbits & Live Planets (only when zoomed into a mapped planetary system!)
    if (planetaryBlend > 0.01) {
      ctx.save();
      ctx.globalAlpha = planetaryBlend;

      // Subtle Habitable Zone annulus (when system has mapped HZ range)
      if (sys.habitableZoneVisualRange) {
        const [hzIn, hzOut] = sys.habitableZoneVisualRange;
        const hzInPx = hzIn * zoom;
        const hzOutPx = hzOut * zoom;
        ctx.save();
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.14)';
        ctx.lineWidth = Math.max(2, hzOutPx - hzInPx);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, (hzInPx + hzOutPx) * 0.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Orbital paths
      for (let p = 0; p < sys.planets.length; p++) {
        const planet = sys.planets[p];
        const orbitPx = planet.visualOrbitR * zoom;
        const isSelPlanet = planet.id === selectedPlanetId;
        ctx.strokeStyle = isSelPlanet
          ? 'rgba(56, 189, 248, 0.85)'
          : planet.habitableZone
            ? 'rgba(52, 211, 153, 0.42)'
            : 'rgba(148, 163, 184, 0.28)';
        ctx.lineWidth = isSelPlanet ? 1.6 : 1;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, orbitPx, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Live orbiting confirmed exoplanets with realistic procedural textures
      for (let p = 0; p < sys.planets.length; p++) {
        const planet = sys.planets[p];
        const pWorld = getExoplanetPosition(sys, planet, simTimeSec);
        const pSp = toScreen(pWorld);
        const pRadiusPx = Math.max(4.5, Math.min(48, planet.visualRadius * zoom));
        const isSelPlanet = planet.id === selectedPlanetId;
        const pTex = getCelestialTexture(CelestialType.PLANET, planet.presetKey);
        const pMeta = PLANET_PRESETS[planet.presetKey];

        // Optional planetary rings (Saturn / Uranus)
        if (pMeta?.rings && pRadiusPx >= 5) {
          ctx.save();
          ctx.translate(pSp.x, pSp.y);
          ctx.rotate(pMeta.rings.tilt);
          ctx.scale(1, 0.34);
          ctx.strokeStyle = pMeta.rings.color;
          ctx.globalAlpha = planetaryBlend * pMeta.rings.opacity;
          ctx.lineWidth = Math.max(1.2, (pMeta.rings.outer - pMeta.rings.inner) * pRadiusPx * 0.5);
          ctx.beginPath();
          ctx.arc(0, 0, ((pMeta.rings.inner + pMeta.rings.outer) / 2) * pRadiusPx, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        if (pTex) {
          const litAngle = Math.atan2(sp.y - pSp.y, sp.x - pSp.x);
          ctx.save();
          ctx.translate(pSp.x, pSp.y);
          ctx.rotate(litAngle);
          ctx.drawImage(pTex, -pRadiusPx, -pRadiusPx, pRadiusPx * 2, pRadiusPx * 2);
          ctx.restore();
        } else {
          ctx.fillStyle = planet.color;
          ctx.beginPath();
          ctx.arc(pSp.x, pSp.y, pRadiusPx, 0, Math.PI * 2);
          ctx.fill();
        }

        if (isSelPlanet) {
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.arc(pSp.x, pSp.y, pRadiusPx + 6, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        if (showLabels && planet.visualOrbitR * zoom >= 26) {
          ctx.font = '600 10px ui-sans-serif, system-ui, sans-serif';
          ctx.fillStyle = isSelPlanet ? '#7dd3fc' : 'rgba(226, 232, 240, 0.92)';
          ctx.fillText(planet.name, pSp.x + pRadiusPx + 6, pSp.y - 1);
          ctx.font = '500 9px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.fillStyle = planet.habitableZone ? '#6ee7b7' : 'rgba(148, 163, 184, 0.85)';
          ctx.fillText(
            `${planet.semiMajorAxisAu} AU${planet.habitableZone ? ' · HZ' : ''}`,
            pSp.x + pRadiusPx + 6,
            pSp.y + 10
          );
        }
      }
      ctx.restore();
    }

    // 4b. Host Star / Sgr A* Core rendering
    if (sys.id === 'mw-sgra') {
      const coreR = Math.max(5, Math.min(28, 0.07 * zoom + 4));
      const glow = ctx.createRadialGradient(sp.x, sp.y, coreR * 0.4, sp.x, sp.y, coreR * 3.2);
      glow.addColorStop(0, 'rgba(255, 240, 200, 0.95)');
      glow.addColorStop(0.35, 'rgba(251, 146, 60, 0.55)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, coreR * 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, coreR * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else if (planetaryBlend > 0.1) {
      // Photorealistic convective host star texture at planetary scale
      const starR = Math.max(8, Math.min(44, 0.085 * zoom));
      const corona = ctx.createRadialGradient(sp.x, sp.y, starR * 0.3, sp.x, sp.y, starR * 3.2);
      corona.addColorStop(0, '#ffffff');
      corona.addColorStop(0.28, sys.starColor);
      corona.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = corona;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, starR * 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const starTex = getCelestialTexture(CelestialType.STAR, sys.starPresetKey);
      if (starTex) {
        ctx.drawImage(starTex, sp.x - starR, sp.y - starR, starR * 2, starR * 2);
      } else {
        ctx.fillStyle = sys.starColor;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, starR, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 4c. Mapped System Beacon (visible at galactic & regional zoom levels)
    if (showOverlays || isSelectedSys || zoom >= 2) {
      const beaconAlpha = planetaryBlend > 0.6 ? Math.max(0, 1 - (planetaryBlend - 0.6) * 2.5) : 1;
      if (beaconAlpha > 0.05) {
        ctx.save();
        ctx.globalAlpha = beaconAlpha;
        const r = sys.id === 'mw-sol' ? 5.5 : sys.hasConfirmedPlanets ? 4.2 : 3.4;

        // Glow halo
        const halo = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, r * 3.2);
        halo.addColorStop(0, sys.starColor);
        halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r * 3.2, 0, Math.PI * 2);
        ctx.fill();

        // Crisp diamond reticle for Confirmed Planetary Systems, circle for Landmark Stars
        if (sys.hasConfirmedPlanets) {
          ctx.strokeStyle = isSelectedSys ? '#ffffff' : '#38bdf8';
          ctx.lineWidth = isSelectedSys ? 1.8 : 1.2;
          ctx.beginPath();
          ctx.moveTo(sp.x, sp.y - r - 3);
          ctx.lineTo(sp.x + r + 3, sp.y);
          ctx.lineTo(sp.x, sp.y + r + 3);
          ctx.lineTo(sp.x - r - 3, sp.y);
          ctx.closePath();
          ctx.stroke();
        }

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r * 0.65, 0, Math.PI * 2);
        ctx.fill();

        // System label (de-cluttered at wide galactic zoom: show Sol, Sgr A*, Kepler-90, and selected; show all when zoomed into Solar Neighborhood)
        const showThisLabel =
          showLabels &&
          (isSelectedSys ||
            sys.id === 'mw-sol' ||
            sys.id === 'mw-sgra' ||
            sys.id === 'mw-kepler90' ||
            zoom >= 2.2);

        if (showThisLabel) {
          ctx.font = '600 10.5px ui-sans-serif, system-ui, sans-serif';
          ctx.fillStyle = isSelectedSys ? '#7dd3fc' : 'rgba(241, 245, 249, 0.94)';
          ctx.fillText(sys.name, sp.x + r + 7, sp.y - 1);
          ctx.font = '500 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.fillStyle = sys.hasConfirmedPlanets ? '#67e8f9' : '#cbd5e1';
          const tag = sys.hasConfirmedPlanets
            ? `${sys.planets.length} mapped planet${sys.planets.length === 1 ? '' : 's'}`
            : sys.id === 'mw-sgra'
              ? 'Galactic Center'
              : 'Mapped star (no planets)';
          ctx.fillText(tag, sp.x + r + 7, sp.y + 10);
        }
        ctx.restore();
      }
    }
  }

  // 6. Mapped Nebulae & Molecular Gas Clouds (Pillars of Creation, Orion, Carina, Crab, Helix, Ring, Horsehead, Lagoon)
  for (let i = 0; i < MAPPED_MILKY_WAY_NEBULAE.length; i++) {
    const neb = MAPPED_MILKY_WAY_NEBULAE[i];
    const sp = toScreen(neb.pos);
    const nebRadiusPx = Math.max(8, neb.visualRadius * zoom);
    if (
      sp.x < -nebRadiusPx - 80 ||
      sp.x > w + nebRadiusPx + 80 ||
      sp.y < -nebRadiusPx - 80 ||
      sp.y > h + nebRadiusPx + 80
    ) {
      continue;
    }

    const isSelectedNeb = neb.id === selectedNebulaId;

    // Crossfade into high-detail offscreen-cached volumetric nebula texture as user zooms in
    if (zoom >= 4.5 || isSelectedNeb) {
      const detailAlpha = isSelectedNeb ? Math.max(0.75, Math.min(1, zoom / 12)) : Math.min(1, (zoom - 4.5) / 14);
      const tex = getNebulaTexture(neb.archetype, neb.seed, nebulaSpectralMode);
      const drawR = Math.max(24, neb.visualRadius * zoom);
      ctx.save();
      ctx.globalCompositeOperation = neb.archetype === 'dark' && nebulaSpectralMode === 'optical' ? 'source-over' : 'screen';
      ctx.globalAlpha = detailAlpha * 0.96;
      ctx.drawImage(tex, sp.x - drawR, sp.y - drawR, drawR * 2, drawR * 2);
      ctx.restore();
    }

    // Subtle nebula beacon & label at galactic / mid zoom
    if (showOverlays || isSelectedNeb) {
      const beaconAlpha = zoom > 75 ? Math.max(0, 1 - (zoom - 75) / 60) : 1;
      if (beaconAlpha > 0.05) {
        ctx.save();
        ctx.globalAlpha = beaconAlpha;
        const glowR = isSelectedNeb ? 16 : 11;
        const glow = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, glowR);
        glow.addColorStop(0, neb.color);
        glow.addColorStop(0.5, `${neb.color}55`);
        glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, glowR, 0, Math.PI * 2);
        ctx.fill();

        // Dashed circular cloud beacon
        ctx.strokeStyle = isSelectedNeb ? '#ffffff' : neb.color;
        ctx.lineWidth = isSelectedNeb ? 1.6 : 1.1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, isSelectedNeb ? 9 : 6.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        if (showLabels && (isSelectedNeb || neb.id === 'neb-pillars' || neb.id === 'neb-orion' || zoom >= 1.5)) {
          ctx.font = '600 10.5px ui-sans-serif, system-ui, sans-serif';
          ctx.fillStyle = isSelectedNeb ? '#5eead4' : 'rgba(241, 245, 249, 0.92)';
          ctx.fillText(neb.name, sp.x + 11, sp.y - 1);
          ctx.font = '500 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.fillStyle = neb.color;
          ctx.fillText(`Gas Cloud · ${neb.spanLy} ly`, sp.x + 11, sp.y + 10);
        }
        ctx.restore();
      }
    }
  }
};
