import {
  ExtragalacticLandmark,
  GALAXY_OBS_RADIUS,
  SCIENTIFIC_GALAXIES,
  ScientificGalaxyId,
  ScientificGalaxyMeta,
} from './scientificGalaxiesCatalog';
import { Vector2 } from '../types';
import { NebulaSpectralMode } from './nebulaCatalog';
import { getNebulaTexture } from './nebulaRenderer';

interface GalaxyStarDot {
  x: number;
  y: number;
  size: number;
  alpha: number;
  color: string;
}

interface ExtragalacticAssets {
  texture: HTMLCanvasElement;
  stars: GalaxyStarDot[];
}

const hash2 = (x: number, y: number, seed: number): number => {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};

const noise2D = (x: number, y: number, seed: number): number => {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const n00 = hash2(ix, iy, seed);
  const n10 = hash2(ix + 1, iy, seed);
  const n01 = hash2(ix, iy + 1, seed);
  const n11 = hash2(ix + 1, iy + 1, seed);
  return n00 + (n10 - n00) * ux + (n01 - n00) * uy + (n00 - n10 - n01 + n11) * ux * uy;
};

const fbm2D = (x: number, y: number, seed: number, octaves = 4): number => {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2D(x * freq, y * freq, seed + i * 37);
    freq *= 2.04;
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

const assetCache = new Map<ScientificGalaxyId, ExtragalacticAssets>();

/**
 * Lazily synthesizes and caches a photorealistic 640x640 offscreen texture & 2,200-star
 * disk/halo population tailored to each cataloged extragalactic galaxy's true morphology.
 */
export const getExtragalacticAssets = (galaxyId: ScientificGalaxyId): ExtragalacticAssets => {
  const existing = assetCache.get(galaxyId);
  if (existing) return existing;

  const meta = SCIENTIFIC_GALAXIES[galaxyId];
  const m = meta.morphology;
  const size = 640;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const half = size / 2;
    const cosB = Math.cos(m.barAngleRad);
    const sinB = Math.sin(m.barAngleRad);
    const isSombrero = galaxyId === 'sombrero';
    const isLmc = galaxyId === 'lmc';
    const isWhirlpool = galaxyId === 'whirlpool';

    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        const nx = (px - half) / half;
        const ny = (py - half) / half;
        // Disk-plane coordinates accounting for viewing inclination
        const dyDisk = ny / Math.max(0.25, m.inclinationY);
        const rDisk = Math.hypot(nx, dyDisk);
        const rSph = Math.hypot(nx, ny);
        if (rSph > 1.0 && rDisk > 1.08) continue;

        const theta = Math.atan2(dyDisk, nx);

        // 1. Bulge & Bar
        const bx = nx * cosB + dyDisk * sinB;
        const by = -nx * sinB + dyDisk * cosB;
        const barDist = Math.hypot(bx / 0.32, by / 0.105);
        const barLight = m.barStrength * Math.exp(-barDist * 2.1);
        const bulgeLight = Math.exp(-rSph * m.bulgeScale) * (isSombrero ? 1.45 : 1.08);

        // 2. Spiral arms / irregular starbursts
        const logR = Math.log(Math.max(0.05, rDisk) / 0.14);
        const warp = (fbm2D(nx * 5.0 + 3.1, dyDisk * 5.0 - 2.3, m.seed, 4) - 0.5) * 0.45;
        let armSignal = 0;
        let dustSignal = 0;

        for (let a = 0; a < m.armCount; a++) {
          const offset = (a * Math.PI * 2) / m.armCount + 0.55;
          const expectedTheta = offset + logR / m.pitch;
          let dTheta = theta - expectedTheta + warp;
          dTheta = Math.atan2(Math.sin(dTheta), Math.cos(dTheta));
          const width = (isLmc ? 0.55 : 0.24) + rDisk * 0.2;
          const ridge = Math.exp(-(dTheta * dTheta) / (2 * width * width));
          armSignal = Math.max(armSignal, ridge);

          const dustOffset = dTheta + 0.11;
          const dustW = 0.09 + rDisk * 0.05;
          dustSignal = Math.max(dustSignal, Math.exp(-(dustOffset * dustOffset) / (2 * dustW * dustW)));
        }

        const diskFalloff =
          rDisk <= 1.0 ? Math.exp(-rDisk * (isLmc ? 1.9 : 2.35)) * Math.max(0, 1 - Math.pow(rDisk, 4.2)) : 0;
        const clump = 0.55 + 0.85 * fbm2D(nx * 10.5 - 2.1, dyDisk * 10.5 + 4.7, m.seed + 19, 4);
        const fineDust = fbm2D(nx * 17 + 1.1, dyDisk * 17 - 3.9, m.seed + 53, 3);

        let armLight = armSignal * diskFalloff * clump * (isSombrero ? 0.45 : 1.15);
        let diffuseDisk = diskFalloff * (isSombrero ? 0.35 : 0.25) * (0.7 + 0.6 * clump);
        let coreLight = bulgeLight + barLight * (0.8 + 0.3 * clump);

        // Whirlpool (M51) companion galaxy NGC 5195 & luminous tidal bridge
        if (isWhirlpool && m.companionPos) {
          const cx = m.companionPos.x / GALAXY_OBS_RADIUS;
          const cy = m.companionPos.y / GALAXY_OBS_RADIUS;
          const rComp = Math.hypot(nx - cx, ny - cy);
          coreLight += Math.exp(-rComp * 7.8) * 1.1;
          diffuseDisk += Math.exp(-rComp * 4.2) * 0.25;
        }

        // Dust absorption (prominent symmetric outer dust ring for Sombrero M104 & Andromeda M31)
        let dustAbsorb = dustSignal * fineDust * 0.62 * m.dustRingStrength * Math.min(1, rDisk * 3.5);
        if (isSombrero && rDisk > 0.52 && rDisk < 0.82 && ny > -0.06 && ny < 0.16) {
          const ringBand = Math.exp(-Math.pow((rDisk - 0.68) / 0.085, 2));
          dustAbsorb = Math.max(dustAbsorb, ringBand * (0.72 + 0.22 * fineDust));
        }
        dustAbsorb = Math.min(0.84, dustAbsorb);

        // Ionized H II star-forming knots
        const h2Noise = noise2D(nx * 24 + 7.1, dyDisk * 24 - 6.3, m.seed + 91);
        const h2Knot =
          armSignal > 0.48 && h2Noise > 0.76 && rDisk > 0.12 && rDisk < 0.86
            ? (h2Noise - 0.76) * 3.8 * m.h2Richness * armSignal * diskFalloff
            : 0;

        let red = coreLight * m.coreRgb[0] + diffuseDisk * 195 + armLight * m.armRgb[0] + h2Knot * 255;
        let green = coreLight * m.coreRgb[1] + diffuseDisk * 192 + armLight * m.armRgb[1] + h2Knot * 88;
        let blue = coreLight * m.coreRgb[2] + diffuseDisk * 214 + armLight * m.armRgb[2] + h2Knot * 175;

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

  // Generate 2,200 resolved disk & halo stars matching the galaxy's inclination & morphology
  const rand = createPrng(m.seed * 73 + 11);
  const stars: GalaxyStarDot[] = [];
  const armColors = ['#9bb0ff', '#cad7ff', '#f8f7ff', '#fff4ea', '#ffd2a1'];
  const bulgeColors = ['#fff4ea', '#ffd2a1', '#ffcc6f'];

  for (let i = 0; i < 2200; i++) {
    const isHaloOrBulge = i < 650;
    let x = 0;
    let y = 0;
    let color = '#f8f7ff';

    if (isHaloOrBulge) {
      const r = Math.pow(rand(), 1.7) * GALAXY_OBS_RADIUS * (galaxyId === 'sombrero' ? 0.62 : 0.34);
      const a = rand() * Math.PI * 2;
      x = Math.cos(a) * r;
      y = Math.sin(a) * r * (galaxyId === 'sombrero' ? 0.72 : m.inclinationY);
      color = bulgeColors[Math.floor(rand() * bulgeColors.length)];
    } else {
      const armIdx = i % Math.max(1, m.armCount);
      const frac = 0.08 + Math.pow(rand(), 0.8) * 0.86;
      const r = frac * GALAXY_OBS_RADIUS;
      const logR = Math.log(Math.max(0.05, frac) / 0.14);
      const scatter = (rand() - 0.5) * (0.45 + frac * 0.35);
      const theta = (armIdx * Math.PI * 2) / Math.max(1, m.armCount) + 0.55 + logR / m.pitch + scatter;
      x = Math.cos(theta) * r;
      y = Math.sin(theta) * r * m.inclinationY;
      color = armColors[Math.floor(rand() * armColors.length)];
    }

    stars.push({
      x,
      y,
      size: 0.65 + Math.pow(rand(), 2.2) * 1.65,
      alpha: 0.28 + rand() * 0.62,
      color,
    });
  }

  const assets: ExtragalacticAssets = { texture: canvas, stars };
  assetCache.set(galaxyId, assets);
  return assets;
};

export const disposeExtragalacticAssets = (): void => {
  assetCache.forEach(a => {
    a.texture.width = 0;
    a.texture.height = 0;
  });
  assetCache.clear();
};

export const hitTestExtragalacticGalaxy = (
  galaxyId: ScientificGalaxyId,
  screenX: number,
  screenY: number,
  zoom: number,
  toScreen: (v: Vector2) => Vector2
): ExtragalacticLandmark | null => {
  const meta = SCIENTIFIC_GALAXIES[galaxyId];
  let best: ExtragalacticLandmark | null = null;
  let bestDist = 24;
  for (let i = 0; i < meta.landmarks.length; i++) {
    const lm = meta.landmarks[i];
    const sp = toScreen(lm.pos);
    const d = Math.hypot(screenX - sp.x, screenY - sp.y);
    const hitR = Math.max(16, Math.min(34, lm.visualRadius * zoom * 0.35 + 12));
    if (d <= hitR && d < bestDist) {
      bestDist = d;
      best = lm;
    }
  }
  return best;
};

export const renderExtragalacticLayer = (
  ctx: CanvasRenderingContext2D,
  galaxyMeta: ScientificGalaxyMeta,
  w: number,
  h: number,
  zoom: number,
  nowSec: number,
  showOverlays: boolean,
  showLabels: boolean,
  selectedLandmarkId: string | null,
  nebulaSpectralMode: NebulaSpectralMode,
  toScreen: (v: Vector2) => Vector2
): void => {
  const assets = getExtragalacticAssets(galaxyMeta.id);
  const centerSp = toScreen({ x: 0, y: 0 });
  const radiusPx = GALAXY_OBS_RADIUS * zoom;

  // 1. Photorealistic offscreen-cached galaxy continuum
  const continuumAlpha =
    zoom < 10 ? 0.94 : Math.max(0.22, 0.94 - Math.log10(zoom / 10) * 0.38);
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

  // 2. Resolved disk & halo star population
  const starAlpha = zoom < 0.35 ? 0.32 : 0.84;
  ctx.save();
  for (let i = 0; i < assets.stars.length; i++) {
    const s = assets.stars[i];
    const sp = toScreen(s);
    if (sp.x < -6 || sp.x > w + 6 || sp.y < -6 || sp.y > h + 6) continue;
    ctx.globalAlpha = s.alpha * starAlpha;
    ctx.fillStyle = s.color;
    const r = Math.max(0.65, Math.min(2.1, s.size * Math.pow(Math.min(zoom, 10), 0.15)));
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 3. Mapped Scientific Landmarks (Nuclei, H II Regions, Globular Clusters, Supergiants, SNRs, XRBs)
  for (let i = 0; i < galaxyMeta.landmarks.length; i++) {
    const lm = galaxyMeta.landmarks[i];
    const sp = toScreen(lm.pos);
    const localR = Math.max(5, Math.min(54, lm.visualRadius * zoom * 0.45));
    if (sp.x < -localR - 80 || sp.x > w + localR + 80 || sp.y < -localR - 80 || sp.y > h + localR + 80) {
      continue;
    }

    const isSelected = lm.id === selectedLandmarkId;
    ctx.save();

    // Category-specific astronomical rendering when zoomed in
    if (lm.category === 'SMBH_CORE') {
      const glow = ctx.createRadialGradient(sp.x, sp.y, localR * 0.25, sp.x, sp.y, localR * 2.6);
      glow.addColorStop(0, 'rgba(255, 245, 214, 0.95)');
      glow.addColorStop(0.4, `${lm.color}66`);
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, localR * 2.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, Math.max(3, localR * 0.42), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = lm.color;
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // Andromeda's famous double nucleus P1/P2 peaks when zoomed in
      if (lm.id === 'm31-core' && zoom >= 6) {
        const sep = Math.min(18, zoom * 0.8);
        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.arc(sp.x - sep * 0.6, sp.y - sep * 0.2, 3.2, 0, Math.PI * 2);
        ctx.arc(sp.x + sep * 0.6, sp.y + sep * 0.2, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (lm.category === 'SUPERNOVA_REMNANT') {
      // Glowing expanding equatorial ring (e.g., JWST SN 1987A pearl ring)
      const ringR = Math.max(6, localR * 0.85);
      ctx.strokeStyle = lm.color;
      ctx.lineWidth = Math.max(1.5, ringR * 0.14);
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, ringR, ringR * 0.68, -0.3, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, Math.max(1.8, ringR * 0.16), 0, Math.PI * 2);
      ctx.fill();
    } else if (lm.category === 'HII_NEBULA') {
      ctx.globalCompositeOperation = 'screen';
      const nebSeed = lm.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 19, 701);
      const tex = getNebulaTexture('emission', nebSeed, nebulaSpectralMode);
      const drawR = Math.max(18, localR * 2.1);
      ctx.globalAlpha = 0.9;
      ctx.drawImage(tex, sp.x - drawR, sp.y - drawR, drawR * 2, drawR * 2);
    } else {
      const halo = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, localR * 1.9);
      halo.addColorStop(0, '#ffffff');
      halo.addColorStop(0.35, `${lm.color}99`);
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, localR * 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Beacon reticle & label
    if (showOverlays || isSelected) {
      const r = Math.max(5, Math.min(18, localR * 0.65));
      ctx.strokeStyle = isSelected ? '#ffffff' : lm.color;
      ctx.lineWidth = isSelected ? 1.8 : 1.1;
      if (lm.category === 'EXOPLANET_CANDIDATE') {
        ctx.setLineDash([3, 3]);
      }
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r + 4 + (isSelected ? Math.sin(nowSec * 4) * 1.5 : 0), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      if (showLabels) {
        ctx.font = '600 10.5px ui-sans-serif, system-ui, sans-serif';
        ctx.fillStyle = isSelected ? '#7dd3fc' : 'rgba(241, 245, 249, 0.94)';
        ctx.fillText(lm.name, sp.x + r + 9, sp.y - 1);
        ctx.font = '500 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = lm.color;
        ctx.fillText(lm.categoryLabel, sp.x + r + 9, sp.y + 10);
      }
    }

    ctx.restore();
  }
};
