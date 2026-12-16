import { Vector2 } from '../types';
import { getMilkyWayAssets } from './milkyWayRenderer';

export const MILKY_WAY_BACKGROUND_POS: Vector2 = { x: -820, y: 620 };

export type SpectralClass = 'O' | 'B' | 'A' | 'F' | 'G' | 'K' | 'M';
export type HubbleType = 'Sc' | 'SBb' | 'Sb' | 'E2';

export interface SpectralStar {
  pos: Vector2;
  spectralClass: SpectralClass;
  rgb: [number, number, number];
  magnitude: number; // 0.3 (brightest) to 6.8 (faintest)
  coreRadius: number;
  baseAlpha: number;
  hasSpikes: boolean;
  twinklePhase: number;
  twinkleSpeed: number;
}

export interface ResolvedGalaxyStar {
  localX: number; // galaxy plane coords in [-radius, radius]
  localY: number;
  rgb: [number, number, number];
  magnitude: number; // controls zoom threshold at which this star resolves
  size: number;
  alpha: number;
  isCluster?: boolean;
}

export interface DeepSkyGalaxy {
  id: string;
  name: string;
  hubbleType: HubbleType;
  center: Vector2;
  radius: number;
  tiltAngle: number; // orientation on sky (rad)
  inclination: number; // 0.25 (edge-on) to 1.0 (face-on)
  rotationDir: 1 | -1;
  texture: HTMLCanvasElement; // Pre-rendered photographic continuum texture
  stars: ResolvedGalaxyStar[]; // Individual stars that resolve as you zoom in
}

export interface DeepSkyCatalog {
  stars: SpectralStar[];
  galaxies: DeepSkyGalaxy[];
  starSprites: Record<SpectralClass, HTMLCanvasElement>;
}

// Realistic Morgan-Keenan blackbody RGB approximations (subtle, astrophysical — not neon)
const SPECTRAL_TABLE: Array<{
  cls: SpectralClass;
  rgb: [number, number, number];
  cumWeight: number;
}> = [
  { cls: 'O', rgb: [165, 196, 255], cumWeight: 0.03 },
  { cls: 'B', rgb: [198, 218, 255], cumWeight: 0.13 },
  { cls: 'A', rgb: [238, 243, 255], cumWeight: 0.30 },
  { cls: 'F', rgb: [255, 248, 232], cumWeight: 0.49 },
  { cls: 'G', rgb: [255, 238, 204], cumWeight: 0.69 },
  { cls: 'K', rgb: [255, 212, 164], cumWeight: 0.87 },
  { cls: 'M', rgb: [255, 178, 138], cumWeight: 1.0 },
];

// Deterministic Mulberry32 PRNG
const createRng = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// Fast smooth 2D value noise + FBM for photographic spiral gas & dust filaments
const hash2D = (ix: number, iy: number, seed: number): number => {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};

const smoothNoise2D = (x: number, y: number, seed: number): number => {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
};

const fbm2D = (x: number, y: number, seed: number): number => {
  let v = 0;
  let amp = 0.5;
  let freq = 1;
  for (let o = 0; o < 4; o++) {
    v += amp * smoothNoise2D(x * freq, y * freq, seed + o * 31);
    freq *= 2.05;
    amp *= 0.5;
  }
  return v;
};

const pickSpectralClass = (rng: () => number) => {
  const r = rng();
  for (const entry of SPECTRAL_TABLE) {
    if (r <= entry.cumWeight) return entry;
  }
  return SPECTRAL_TABLE[SPECTRAL_TABLE.length - 1];
};

/**
 * Pre-renders a realistic astronomical PSF (Point Spread Function) sprite for a spectral class:
 * razor-sharp saturated white core with smooth Moffat-like spectral wing.
 */
const createStarPsfSprite = (rgb: [number, number, number]): HTMLCanvasElement => {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const half = size / 2;
  const [sr, sg, sb] = rgb;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - half) / half;
      const dy = (y + 0.5 - half) / half;
      const r2 = dx * dx + dy * dy;
      if (r2 >= 1) continue;

      // Moffat PSF: tight intense core + soft realistic optical halo
      const core = Math.exp(-r2 * 36.0);
      const wing = 0.42 / Math.pow(1 + r2 * 14.0, 2.1);
      const intensity = Math.min(1, core + wing);

      // Core saturates toward pure white; outer wing shows true spectral color
      const whiteMix = Math.min(1, core * 1.15);
      const r = Math.round(sr + (255 - sr) * whiteMix);
      const g = Math.round(sg + (255 - sg) * whiteMix);
      const b = Math.round(sb + (255 - sb) * whiteMix);
      const a = Math.round(Math.min(1, intensity) * 255);

      const idx = (y * size + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = a;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
};

/**
 * Synthesizes a continuous, photographic Hubble-style galaxy texture (256x256)
 * using Sérsic bulge profiles, logarithmic spiral density waves, FBM dust lanes,
 * and subtle H-alpha emission knots.
 */
const createPhotographicGalaxyTexture = (
  hubbleType: HubbleType,
  armCount: number,
  twist: number,
  seed: number
): HTMLCanvasElement => {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const half = size / 2;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const nx = (px + 0.5 - half) / half; // -1..1
      const ny = (py + 0.5 - half) / half; // -1..1
      const r = Math.hypot(nx, ny);
      if (r >= 1.0) continue;

      const edgeFade = Math.pow(Math.max(0, 1 - r), 1.45);
      const theta = Math.atan2(ny, nx);

      let R = 0;
      let G = 0;
      let B = 0;

      if (hubbleType === 'E2') {
        // Giant Elliptical: smooth de Vaucouleurs Sérsic profile (r^1/4)
        const sersic = Math.exp(-5.4 * (Math.pow(r + 0.008, 0.28) - Math.pow(0.008, 0.28)));
        const core = Math.exp(-r * r * 42.0);
        const lum = (sersic * 1.15 + core * 0.65) * edgeFade;
        R = lum * 255;
        G = lum * (222 + core * 28);
        B = lum * (178 + core * 52);
      } else {
        // Spiral / Barred Spiral
        const bulgeSize = hubbleType === 'Sb' ? 0.22 : 0.16;
        const bulge = Math.exp(-Math.pow(r / bulgeSize, 1.35)) * 1.05;
        const nucleus = Math.exp(-r * r * 110.0) * 0.9;

        // Optional galactic bar for SBb
        let bar = 0;
        if (hubbleType === 'SBb') {
          const barLen = 0.34;
          const barThick = 0.065;
          bar =
            Math.exp(
              -Math.pow(Math.abs(nx) / barLen, 2.2) -
                Math.pow(Math.abs(ny) / barThick, 2.0)
            ) * 0.72;
        }

        // Logarithmic spiral density wave modulated by multi-octave FBM noise
        const logR = Math.log(r + 0.085);
        const noise1 = fbm2D(nx * 5.2 + 4.1, ny * 5.2 - 2.7, seed);
        const noise2 = fbm2D(nx * 11.5 - 1.3, ny * 11.5 + 3.4, seed + 97);
        const phase =
          armCount * (theta - twist * logR + (noise1 - 0.5) * 0.72);

        // Primary spiral arm ridge (smooth, wispy, natural)
        const armWave = Math.pow(0.5 + 0.5 * Math.cos(phase), 2.4);
        // Secondary fainter spur arm
        const spurWave = Math.pow(0.5 + 0.5 * Math.cos(phase * 2 + 1.1), 3.0) * 0.32;

        const diskProfile = Math.exp(-r * 2.65) * edgeFade;
        const armMask = Math.min(1, r / 0.16); // arms emerge outside core
        const armDensity =
          diskProfile * (0.22 + armMask * (armWave * 0.85 + spurWave) * (0.55 + noise2 * 0.9));

        // Realistic dark dust lane hugging the concave inner edge of spiral arms
        const dustPhase = phase + 0.55;
        const dustWave = Math.pow(0.5 + 0.5 * Math.cos(dustPhase), 4.0);
        const dustNoise = fbm2D(nx * 9.0 + 7.2, ny * 9.0 + 1.9, seed + 211);
        const dustAbsorption =
          armMask * dustWave * Math.max(0, dustNoise - 0.34) * 0.92 * Math.exp(-r * 1.4);
        const dustFactor = Math.max(0.28, 1 - dustAbsorption);

        // Subtle H-alpha star-forming emission clouds embedded inside arm ridges
        const hiiSignal =
          armMask *
          Math.pow(armWave, 3.0) *
          Math.max(0, noise2 - 0.62) *
          2.2 *
          diskProfile;

        // Combine warm golden bulge/bar + cool blue-white young spiral arms + soft crimson H-alpha
        const warm = (bulge + nucleus + bar) * edgeFade;
        const cool = armDensity * dustFactor;

        R = warm * 255 + cool * 175 + hiiSignal * 225;
        G = warm * 234 + cool * 204 + hiiSignal * 85;
        B = warm * 195 + cool * 248 + hiiSignal * 125;
      }

      // Soft filmic tone-mapping curve so cores never clip harshly
      const mapTone = (v: number) => Math.round((v / (v + 150)) * 255 * 1.25);
      const outR = Math.min(255, mapTone(R));
      const outG = Math.min(255, mapTone(G));
      const outB = Math.min(255, mapTone(B));
      const maxC = Math.max(outR, outG, outB);
      const alpha = Math.min(255, Math.round(maxC * 1.15));

      const idx = (py * size + px) * 4;
      data[idx] = outR;
      data[idx + 1] = outG;
      data[idx + 2] = outB;
      data[idx + 3] = alpha;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
};

/**
 * Generates individual stars belonging to a galaxy so zooming into the galaxy
 * progressively resolves hundreds of pinpoint stars along its real spiral arms & bulge.
 */
const generateResolvedGalaxyStars = (
  hubbleType: HubbleType,
  radius: number,
  armCount: number,
  twist: number,
  rng: () => number
): ResolvedGalaxyStar[] => {
  const stars: ResolvedGalaxyStar[] = [];

  if (hubbleType === 'E2') {
    // Dense warm K/G/M stellar population + outer globular clusters
    for (let i = 0; i < 420; i++) {
      const r = Math.pow(rng(), 1.65) * radius * 0.96;
      const theta = rng() * Math.PI * 2;
      const isWarm = rng() > 0.2;
      const rgb: [number, number, number] = isWarm
        ? [255, 224 + Math.floor(rng() * 24), 178 + Math.floor(rng() * 35)]
        : [242, 245, 255];
      stars.push({
        localX: Math.cos(theta) * r,
        localY: Math.sin(theta) * r,
        rgb,
        magnitude: 0.6 + Math.pow(rng(), 1.1) * 5.2,
        size: 0.45 + rng() * 0.95,
        alpha: 0.45 + (1 - r / radius) * 0.5,
      });
    }
    return stars;
  }

  // Bulge stars (older golden G/K/M stars)
  for (let i = 0; i < 120; i++) {
    const r = Math.pow(rng(), 1.7) * radius * 0.24;
    const theta = rng() * Math.PI * 2;
    stars.push({
      localX: Math.cos(theta) * r,
      localY: Math.sin(theta) * r,
      rgb: [255, 236, 198],
      magnitude: 0.9 + rng() * 4.5,
      size: 0.45 + rng() * 0.85,
      alpha: 0.55 + rng() * 0.4,
    });
  }

  // Bar stars for SBb
  if (hubbleType === 'SBb') {
    for (let i = 0; i < 80; i++) {
      const bx = (rng() - 0.5) * 2 * radius * 0.34;
      const by = (rng() - 0.5) * radius * 0.11;
      stars.push({
        localX: bx,
        localY: by,
        rgb: [255, 232, 194],
        magnitude: 1.0 + rng() * 4.4,
        size: 0.45 + rng() * 0.8,
        alpha: 0.5 + rng() * 0.4,
      });
    }
  }

  // Spiral arm stars (blue O/B supergiants, white A/F stars, subtle H-II knots, field disk stars)
  for (let i = 0; i < 420; i++) {
    const frac = Math.pow(rng(), 0.78);
    const r = radius * (0.14 + frac * 0.84);
    const armIndex = Math.floor(rng() * armCount);
    const armBase = (armIndex / armCount) * Math.PI * 2;
    const logAngle = twist * Math.log(r / radius + 0.085);
    const spread = (rng() - 0.5) * (0.28 + frac * 0.26);
    const angle = armBase + logAngle + spread;

    const roll = rng();
    let rgb: [number, number, number];
    let isCluster = false;
    if (roll < 0.08) {
      // Subtle H-II region
      rgb = [232, 118, 148];
      isCluster = true;
    } else if (roll < 0.58) {
      // Young O/B blue-white supergiant along spiral arm
      rgb = [176, 212, 255];
      isCluster = roll < 0.2;
    } else if (roll < 0.84) {
      // Pure white A/F main sequence star
      rgb = [244, 246, 255];
    } else {
      // Older K/M orange-gold disk star
      rgb = [255, 214, 168];
    }

    stars.push({
      localX: Math.cos(angle) * r,
      localY: Math.sin(angle) * r,
      rgb,
      magnitude: isCluster ? 0.5 + rng() * 1.8 : 1.4 + rng() * 4.8,
      size: isCluster ? 0.9 + rng() * 0.85 : 0.4 + rng() * 0.75,
      alpha: 0.45 + (1 - frac) * 0.5,
      isCluster,
    });
  }

  return stars;
};

const buildGalaxy = (
  id: string,
  name: string,
  hubbleType: HubbleType,
  center: Vector2,
  radius: number,
  tiltAngle: number,
  inclination: number,
  armCount: number,
  twist: number,
  rotationDir: 1 | -1,
  sharedTexture: HTMLCanvasElement,
  rng: () => number
): DeepSkyGalaxy => ({
  id,
  name,
  hubbleType,
  center,
  radius,
  tiltAngle,
  inclination,
  rotationDir,
  texture: sharedTexture,
  stars: generateResolvedGalaxyStars(hubbleType, radius, armCount, twist, rng),
});

export const generateDeepSkyCatalog = (): DeepSkyCatalog => {
  const rng = createRng(4201973);

  // Pre-render photorealistic PSF sprites for each Morgan-Keenan spectral class
  const starSprites = {} as Record<SpectralClass, HTMLCanvasElement>;
  for (const entry of SPECTRAL_TABLE) {
    starSprites[entry.cls] = createStarPsfSprite(entry.rgb);
  }

  // 1. Uniform Stratified Wide-Field OBAFGKM Starfield (covers 20,000 x 14,000 evenly for 0.12x–32x zoom)
  const stars: SpectralStar[] = [];
  const fieldWidth = 20000;
  const fieldHeight = 14000;
  const cols = 64;
  const rows = 46;
  const cellW = fieldWidth / cols;
  const cellH = fieldHeight / rows;

  const pushStar = (x: number, y: number) => {
    const spec = pickSpectralClass(rng);
    // Natural power-law magnitude distribution uniform across the entire sky
    const u = rng();
    const magnitude = 0.45 + Math.pow(u, 0.56) * 5.95;

    const flux = Math.pow(10, -0.26 * (magnitude - 0.45));
    const coreRadius = Math.max(0.45, Math.min(2.2, 0.45 + flux * 1.85));
    const baseAlpha = Math.max(0.28, Math.min(1.0, 0.28 + flux * 0.84));
    const hasSpikes = magnitude < 1.05;

    stars.push({
      pos: { x, y },
      spectralClass: spec.cls,
      rgb: spec.rgb,
      magnitude,
      coreRadius,
      baseAlpha,
      hasSpikes,
      twinklePhase: rng() * Math.PI * 2,
      twinkleSpeed: 0.25 + rng() * 0.65,
    });
  };

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const originX = -fieldWidth / 2 + col * cellW;
      const originY = -fieldHeight / 2 + row * cellH;
      // 1 primary star + 50% chance of a second star per cell -> ~4,400 evenly distributed stars
      pushStar(originX + rng() * cellW, originY + rng() * cellH);
      if (rng() < 0.5) {
        pushStar(originX + rng() * cellW, originY + rng() * cellH);
      }
    }
  }

  // 2. Shared Photorealistic Hubble Archetype Textures (fast startup, reused across 22 wide-field galaxies)
  const sharedTextures: Record<HubbleType, HTMLCanvasElement> = {
    Sc: createPhotographicGalaxyTexture('Sc', 2, 3.1, 101),
    SBb: createPhotographicGalaxyTexture('SBb', 2, 2.8, 202),
    Sb: createPhotographicGalaxyTexture('Sb', 2, 3.4, 303),
    E2: createPhotographicGalaxyTexture('E2', 2, 2.0, 404),
  };

  // Curated wide-field galaxy catalog uniformly distributed across the full 0.12x–32x cosmos
  const galaxySpecs: Array<{
    id: string;
    name: string;
    type: HubbleType;
    x: number;
    y: number;
    radius: number;
    tilt: number;
    incl: number;
    arms: number;
    twist: number;
    dir: 1 | -1;
  }> = [
    // Inner scenic field (visible at 1.0x default zoom, including one near the Einstein radius for lensing)
    { id: 'gal-lensed', name: 'Lensed Field · Sc', type: 'Sc', x: -155, y: -125, radius: 64, tilt: 0.35, incl: 0.72, arms: 2, twist: 2.9, dir: 1 },
    { id: 'gal-m51', name: 'Whirlpool M51 · Sc (Interactive)', type: 'Sc', x: -460, y: -245, radius: 124, tilt: -0.42, incl: 0.78, arms: 2, twist: 3.1, dir: 1 },
    { id: 'gal-ngc1300', name: 'NGC 1300 · SBb', type: 'SBb', x: 510, y: 235, radius: 128, tilt: 0.52, incl: 0.66, arms: 2, twist: 2.8, dir: -1 },
    { id: 'gal-m31', name: 'Andromeda M31 · SA(s)b (Interactive)', type: 'Sb', x: 440, y: -290, radius: 162, tilt: -0.58, incl: 0.42, arms: 2, twist: 3.4, dir: 1 },
    { id: 'gal-m87', name: 'M87-class · E2', type: 'E2', x: -520, y: 285, radius: 102, tilt: 0.28, incl: 0.76, arms: 2, twist: 2.0, dir: 1 },
    { id: 'gal-milky-way', name: 'Milky Way · SBbc (Interactive)', type: 'SBb', x: MILKY_WAY_BACKGROUND_POS.x, y: MILKY_WAY_BACKGROUND_POS.y, radius: 155, tilt: 0.0, incl: 0.96, arms: 2, twist: 2.8, dir: 1 },
    { id: 'gal-lmc', name: 'Large Magellanic Cloud · SB(s)m (Interactive)', type: 'SBb', x: -1350, y: 120, radius: 118, tilt: 0.25, incl: 0.84, arms: 1, twist: 2.2, dir: 1 },
    { id: 'gal-m33', name: 'Triangulum M33 · SA(s)cd (Interactive)', type: 'Sc', x: 1180, y: -640, radius: 132, tilt: 0.42, incl: 0.82, arms: 3, twist: 2.9, dir: 1 },

    // Mid-field ring (~1,400–3,200 units)
    { id: 'gal-ngc628', name: 'NGC 628 · Sc', type: 'Sc', x: -1850, y: -1150, radius: 185, tilt: 0.85, incl: 0.86, arms: 3, twist: 3.2, dir: 1 },
    { id: 'gal-ngc4565', name: 'NGC 4565 · Sb', type: 'Sb', x: 1950, y: -1200, radius: 210, tilt: -0.32, incl: 0.26, arms: 2, twist: 3.5, dir: -1 },
    { id: 'gal-m83', name: 'M83 · SBb', type: 'SBb', x: -2100, y: 1250, radius: 195, tilt: 1.15, incl: 0.74, arms: 2, twist: 2.8, dir: 1 },
    { id: 'gal-m49', name: 'M49 · E2', type: 'E2', x: 2150, y: 1350, radius: 165, tilt: -0.48, incl: 0.78, arms: 2, twist: 2.0, dir: 1 },
    { id: 'gal-m104', name: 'Sombrero M104 · SA(s)a (Interactive)', type: 'Sb', x: 150, y: -2250, radius: 205, tilt: 0.14, incl: 0.28, arms: 2, twist: 3.4, dir: -1 },
    { id: 'gal-m101', name: 'M101 Pinwheel · Sc', type: 'Sc', x: -240, y: 2350, radius: 215, tilt: -0.95, incl: 0.88, arms: 3, twist: 3.1, dir: 1 },

    // Wide-field outer expanse (~3,800–7,800 units, fills the 0.12x zoom canvas evenly!)
    { id: 'gal-ngc253', name: 'NGC 253 · Sc', type: 'Sc', x: -5400, y: -3400, radius: 260, tilt: 0.58, incl: 0.36, arms: 2, twist: 3.1, dir: -1 },
    { id: 'gal-m81', name: 'M81 · Sb', type: 'Sb', x: -4600, y: -450, radius: 245, tilt: -0.78, incl: 0.56, arms: 2, twist: 3.3, dir: 1 },
    { id: 'gal-ngc1073', name: 'NGC 1073 · SBb', type: 'SBb', x: -5600, y: 3100, radius: 250, tilt: 0.22, incl: 0.82, arms: 2, twist: 2.8, dir: 1 },
    { id: 'gal-ic1101', name: 'IC 1101 · E2', type: 'E2', x: -2600, y: -4200, radius: 240, tilt: 0.42, incl: 0.72, arms: 2, twist: 2.0, dir: 1 },
    { id: 'gal-ngc3370', name: 'NGC 3370 · Sc', type: 'Sc', x: 2800, y: -4100, radius: 235, tilt: -1.12, incl: 0.68, arms: 2, twist: 3.1, dir: -1 },
    { id: 'gal-ngc6946', name: 'NGC 6946 · Sc', type: 'Sc', x: 5500, y: -3300, radius: 255, tilt: 0.92, incl: 0.84, arms: 3, twist: 3.1, dir: 1 },
    { id: 'gal-m64', name: 'M64 Black Eye · Sb', type: 'Sb', x: 4800, y: -250, radius: 230, tilt: 0.45, incl: 0.54, arms: 2, twist: 3.4, dir: -1 },
    { id: 'gal-ngc2997', name: 'NGC 2997 · Sc', type: 'Sc', x: 5700, y: 3250, radius: 265, tilt: -0.62, incl: 0.76, arms: 2, twist: 3.1, dir: 1 },
    { id: 'gal-m74', name: 'M74 · Sc', type: 'Sc', x: 2500, y: 4250, radius: 240, tilt: 1.35, incl: 0.9, arms: 2, twist: 3.1, dir: -1 },
    { id: 'gal-ngc3953', name: 'NGC 3953 · SBb', type: 'SBb', x: -2850, y: 4150, radius: 245, tilt: -0.38, incl: 0.52, arms: 2, twist: 2.8, dir: 1 },
    { id: 'gal-ngc4414', name: 'NGC 4414 · Sb', type: 'Sb', x: -7400, y: 1200, radius: 270, tilt: 0.74, incl: 0.62, arms: 2, twist: 3.3, dir: -1 },
    { id: 'gal-ngc4921', name: 'NGC 4921 · SBb', type: 'SBb', x: 7450, y: -1450, radius: 265, tilt: -0.52, incl: 0.8, arms: 2, twist: 2.8, dir: 1 },
  ];

  const galaxies: DeepSkyGalaxy[] = galaxySpecs.map(spec =>
    buildGalaxy(
      spec.id,
      spec.name,
      spec.type,
      { x: spec.x, y: spec.y },
      spec.radius,
      spec.tilt,
      spec.incl,
      spec.arms,
      spec.twist,
      spec.dir,
      spec.id === 'gal-milky-way' ? getMilkyWayAssets().texture : sharedTextures[spec.type],
      rng
    )
  );

  return { stars, galaxies, starSprites };
};

export const projectGalaxyStar = (
  galaxy: DeepSkyGalaxy,
  star: ResolvedGalaxyStar,
  rotationOffset: number
): Vector2 => {
  const spin = rotationOffset * galaxy.rotationDir;
  const cosS = Math.cos(spin);
  const sinS = Math.sin(spin);
  const sx = star.localX * cosS - star.localY * sinS;
  const sy = (star.localX * sinS + star.localY * cosS) * galaxy.inclination;

  const cosT = Math.cos(galaxy.tiltAngle);
  const sinT = Math.sin(galaxy.tiltAngle);
  return {
    x: galaxy.center.x + (sx * cosT - sy * sinT),
    y: galaxy.center.y + (sx * sinT + sy * cosT),
  };
};
