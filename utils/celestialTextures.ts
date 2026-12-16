import { CelestialType } from '../types';
import { PlanetPresetKey, StarPresetKey } from '../constants';

// Fast deterministic 3D value noise + FBM for seamless spherical planet & star surfaces
const hash3 = (ix: number, iy: number, iz: number, seed: number): number => {
  let n =
    Math.imul(ix, 374761393) +
    Math.imul(iy, 668265263) +
    Math.imul(iz, 2147483647) +
    Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};

const noise3D = (x: number, y: number, z: number, seed: number): number => {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const n000 = hash3(ix, iy, iz, seed);
  const n100 = hash3(ix + 1, iy, iz, seed);
  const n010 = hash3(ix, iy + 1, iz, seed);
  const n110 = hash3(ix + 1, iy + 1, iz, seed);
  const n001 = hash3(ix, iy, iz + 1, seed);
  const n101 = hash3(ix + 1, iy, iz + 1, seed);
  const n011 = hash3(ix, iy + 1, iz + 1, seed);
  const n111 = hash3(ix + 1, iy + 1, iz + 1, seed);

  const x00 = n000 + (n100 - n000) * ux;
  const x10 = n010 + (n110 - n010) * ux;
  const x01 = n001 + (n101 - n001) * ux;
  const x11 = n011 + (n111 - n011) * ux;

  const y0 = x00 + (x10 - x00) * uy;
  const y1 = x01 + (x11 - x01) * uy;
  return y0 + (y1 - y0) * uz;
};

const fbm3D = (x: number, y: number, z: number, seed: number, octaves = 4): number => {
  let v = 0;
  let amp = 0.5;
  let freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    v += amp * noise3D(x * freq, y * freq, z * freq, seed + i * 29);
    freq *= 2.04;
    amp *= 0.5;
  }
  return v;
};

const clamp255 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixRgb = (
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/**
 * Generates a 128x128 spherical procedural texture for any Solar System planet,
 * shaded with a realistic directional light coming from +x (oriented toward the
 * black hole accretion disk at render time!).
 */
const generatePlanetTexture = (preset: PlanetPresetKey): HTMLCanvasElement => {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const half = size / 2;

  // Light direction in texture-local space: +x (lit toward accretion disk) + slight z
  const lx = 0.78;
  const ly = -0.18;
  const lz = 0.6;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const nx = (px + 0.5 - half) / (half - 1.5);
      const ny = (py + 0.5 - half) / (half - 1.5);
      const r2 = nx * nx + ny * ny;
      if (r2 > 1.0) continue;

      const nz = Math.sqrt(Math.max(0, 1.0 - r2));
      const lat = Math.asin(Math.max(-1, Math.min(1, ny))); // -pi/2..pi/2
      const absLat = Math.abs(ny);

      // Smooth anti-aliased edge
      const edgeAlpha = r2 > 0.94 ? Math.max(0, (1 - Math.sqrt(r2)) / 0.03) : 1;

      let rgb: [number, number, number] = [180, 180, 180];
      let specular = 0;
      let atmoColor: [number, number, number] | null = null;
      let atmoStrength = 0;

      if (preset === 'MERCURY') {
        const base = fbm3D(nx * 4.2, ny * 4.2, nz * 4.2, 11, 4);
        const craters = fbm3D(nx * 11.5, ny * 11.5, nz * 11.5, 19, 3);
        const pit = craters < 0.38 ? -0.16 : craters > 0.68 ? 0.1 : 0;
        const tone = Math.max(0.25, Math.min(0.95, 0.45 + (base - 0.5) * 0.55 + pit));
        rgb = [tone * 195, tone * 186, tone * 176];
      } else if (preset === 'VENUS') {
        const swirl = fbm3D(nx * 3.0, ny * 6.5, nz * 3.0, 23, 4);
        const band = 0.5 + 0.5 * Math.sin(lat * 9.0 + swirl * 4.5);
        rgb = mixRgb([204, 152, 84], [248, 224, 165], band * 0.72 + swirl * 0.28);
        atmoColor = [255, 228, 165];
        atmoStrength = 0.55;
      } else if (preset === 'EARTH') {
        const cont = fbm3D(nx * 2.7 + 1.2, ny * 2.7 - 0.4, nz * 2.7 + 0.8, 37, 5);
        const detail = fbm3D(nx * 7.5, ny * 7.5, nz * 7.5, 43, 3);
        const clouds = fbm3D(nx * 4.2 - 1.5, ny * 5.8 + 0.7, nz * 4.2, 51, 4);

        if (absLat > 0.84 + (cont - 0.5) * 0.14) {
          // Polar ice caps
          rgb = [238, 245, 252];
        } else if (cont > 0.51) {
          // Continents (coastal lush green -> interior ochre/desert -> highlands)
          const elev = Math.min(1, (cont - 0.51) * 4.2);
          const arid = Math.max(0, 1 - Math.abs(absLat - 0.35) * 3.2) * detail;
          const greenLand = mixRgb([46, 118, 66], [96, 138, 72], detail);
          const desertLand = mixRgb([186, 158, 108], [148, 118, 86], elev);
          rgb = mixRgb(greenLand, desertLand, Math.min(1, arid * 1.15));
        } else {
          // Deep oceans to turquoise shallow shelves
          const depth = Math.min(1, (0.51 - cont) * 4.0);
          rgb = mixRgb([26, 114, 178], [12, 46, 108], depth);
          specular = 0.35;
        }

        // Translucent swirling white cloud cover
        if (clouds > 0.56) {
          const cloudAlpha = Math.min(0.88, (clouds - 0.56) * 3.2);
          rgb = mixRgb(rgb, [248, 250, 255], cloudAlpha);
          specular *= 1 - cloudAlpha;
        }
        atmoColor = [105, 178, 255];
        atmoStrength = 0.65;
      } else if (preset === 'MARS') {
        const terrain = fbm3D(nx * 3.6, ny * 3.6, nz * 3.6, 61, 4);
        const basalt = fbm3D(nx * 6.8 + 2.0, ny * 6.8, nz * 6.8, 67, 3);
        if (absLat > 0.89 + (terrain - 0.5) * 0.08) {
          rgb = [242, 238, 234]; // Polar CO2/water ice cap
        } else {
          const rust = mixRgb([145, 62, 36], [224, 124, 76], terrain);
          rgb = mixRgb(rust, [98, 48, 34], Math.max(0, basalt - 0.52) * 1.5);
        }
        atmoColor = [245, 148, 105];
        atmoStrength = 0.32;
      } else if (preset === 'JUPITER') {
        const turb = fbm3D(nx * 4.5, ny * 9.5, nz * 4.5, 73, 4);
        const yBand = ny * 7.5 + (turb - 0.5) * 1.45;
        const zone = Math.sin(yBand * Math.PI);
        const belt = Math.cos(yBand * Math.PI * 0.5 + 0.6);
        let col = mixRgb([238, 224, 198], [186, 116, 72], 0.5 + 0.5 * zone);
        col = mixRgb(col, [142, 92, 64], Math.max(0, belt) * 0.38);

        // Iconic Great Red Spot in southern tropical belt
        const grsDx = (nx - 0.24) / 0.22;
        const grsDy = (ny - 0.28) / 0.13;
        const grsD2 = grsDx * grsDx + grsDy * grsDy;
        if (grsD2 < 1.0) {
          const spotT = Math.pow(1 - grsD2, 1.2);
          col = mixRgb(col, [198, 76, 48], spotT * 0.88);
        }
        rgb = col;
        atmoColor = [245, 212, 172];
        atmoStrength = 0.28;
      } else if (preset === 'SATURN') {
        const turb = fbm3D(nx * 3.2, ny * 8.0, nz * 3.2, 83, 3);
        const band = 0.5 + 0.5 * Math.sin(ny * 16.0 + (turb - 0.5) * 1.2);
        rgb = mixRgb([204, 174, 122], [244, 228, 184], band * 0.72 + turb * 0.28);
        if (absLat > 0.78) {
          // Subtle polar hexagon tint
          rgb = mixRgb(rgb, [162, 152, 134], (absLat - 0.78) * 3.2);
        }
        atmoColor = [245, 226, 178];
        atmoStrength = 0.25;
      } else if (preset === 'URANUS') {
        const haze = fbm3D(nx * 2.5, ny * 6.0, nz * 2.5, 97, 3);
        const band = 0.5 + 0.5 * Math.sin(ny * 8.0 + haze * 0.8);
        rgb = mixRgb([122, 206, 224], [188, 240, 248], band * 0.5 + haze * 0.5);
        atmoColor = [180, 244, 255];
        atmoStrength = 0.48;
      } else if (preset === 'NEPTUNE') {
        const storm = fbm3D(nx * 4.0, ny * 8.5, nz * 4.0, 109, 4);
        const band = 0.5 + 0.5 * Math.sin(ny * 13.0 + (storm - 0.5) * 2.0);
        let col = mixRgb([28, 64, 168], [68, 128, 240], band * 0.68 + storm * 0.32);
        // Bright high-altitude methane cirrus streaks
        if (storm > 0.69 && absLat < 0.65) {
          col = mixRgb(col, [225, 240, 255], (storm - 0.69) * 2.4);
        }
        // Subtle Great Dark Spot
        const dsDx = (nx + 0.22) / 0.18;
        const dsDy = (ny - 0.2) / 0.11;
        const dsD2 = dsDx * dsDx + dsDy * dsDy;
        if (dsD2 < 1.0) {
          col = mixRgb(col, [18, 38, 112], (1 - dsD2) * 0.65);
        }
        rgb = col;
        atmoColor = [96, 165, 255];
        atmoStrength = 0.52;
      }

      // Spherical directional illumination (lit from +x accretion disk side, soft night side)
      const ndotl = nx * lx + ny * ly + nz * lz;
      const diffuse = Math.max(0.14, Math.min(1.08, 0.18 + Math.max(0, ndotl) * 0.92));

      // Specular highlight on Earth oceans
      let specBoost = 0;
      if (specular > 0 && ndotl > 0) {
        const hx = lx;
        const hy = ly;
        const hz = lz + 1.0;
        const hLen = Math.hypot(hx, hy, hz);
        const ndoth = Math.max(0, (nx * hx + ny * hy + nz * hz) / hLen);
        specBoost = Math.pow(ndoth, 18) * specular * 140;
      }

      // Fresnel atmospheric limb scattering
      const fresnel = Math.pow(1 - nz, 2.8) * atmoStrength * Math.max(0.25, ndotl + 0.45);
      let r = rgb[0] * diffuse + specBoost;
      let g = rgb[1] * diffuse + specBoost;
      let b = rgb[2] * diffuse + specBoost;

      if (atmoColor) {
        r = mix(r, atmoColor[0], Math.min(0.85, fresnel));
        g = mix(g, atmoColor[1], Math.min(0.85, fresnel));
        b = mix(b, atmoColor[2], Math.min(0.85, fresnel));
      }

      const idx = (py * size + px) * 4;
      data[idx] = clamp255(r);
      data[idx + 1] = clamp255(g);
      data[idx + 2] = clamp255(b);
      data[idx + 3] = clamp255(edgeAlpha * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
};

interface StarVisualSpec {
  coreRgb: [number, number, number];
  limbRgb: [number, number, number];
  spotRgb: [number, number, number];
  granuleScale: number; // smaller = huge boiling convective cells (red supergiants)
  contrast: number;
  seed: number;
}

const STAR_SPECS: Record<StarPresetKey, StarVisualSpec> = {
  SUN: {
    coreRgb: [255, 250, 224],
    limbRgb: [245, 148, 38],
    spotRgb: [195, 88, 18],
    granuleScale: 9.0,
    contrast: 0.36,
    seed: 301,
  },
  SIRIUS: {
    coreRgb: [255, 255, 255],
    limbRgb: [168, 212, 255],
    spotRgb: [130, 182, 245],
    granuleScale: 10.5,
    contrast: 0.24,
    seed: 307,
  },
  RIGEL: {
    coreRgb: [242, 250, 255],
    limbRgb: [86, 152, 255],
    spotRgb: [56, 118, 225],
    granuleScale: 9.5,
    contrast: 0.28,
    seed: 313,
  },
  BETELGEUSE: {
    coreRgb: [255, 206, 134],
    limbRgb: [195, 48, 24],
    spotRgb: [110, 22, 12],
    granuleScale: 3.6, // Giant boiling convective super-cells
    contrast: 0.62,
    seed: 317,
  },
  UY_SCUTI: {
    coreRgb: [255, 186, 112],
    limbRgb: [168, 34, 20],
    spotRgb: [92, 16, 10],
    granuleScale: 3.0,
    contrast: 0.68,
    seed: 331,
  },
  STEPHENSON: {
    coreRgb: [255, 168, 96],
    limbRgb: [148, 26, 18],
    spotRgb: [78, 12, 10],
    granuleScale: 2.6,
    contrast: 0.72,
    seed: 337,
  },
};

/**
 * Generates a 128x128 photorealistic stellar photosphere texture with
 * convective granulation cells, Eddington limb darkening, and blackbody color gradient.
 */
const generateStarTexture = (preset: StarPresetKey): HTMLCanvasElement => {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const spec = STAR_SPECS[preset];
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const half = size / 2;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const nx = (px + 0.5 - half) / (half - 1.5);
      const ny = (py + 0.5 - half) / (half - 1.5);
      const r2 = nx * nx + ny * ny;
      if (r2 > 1.0) continue;

      const nz = Math.sqrt(Math.max(0, 1.0 - r2));
      const edgeAlpha = r2 > 0.93 ? Math.max(0, (1 - Math.sqrt(r2)) / 0.035) : 1;

      // Convective granulation (cellular bright upwellings + cooler dark lanes)
      const g1 = fbm3D(
        nx * spec.granuleScale,
        ny * spec.granuleScale,
        nz * spec.granuleScale,
        spec.seed,
        4
      );
      const g2 = fbm3D(
        nx * spec.granuleScale * 2.3 + 4.1,
        ny * spec.granuleScale * 2.3 - 2.2,
        nz * spec.granuleScale * 2.3,
        spec.seed + 53,
        3
      );

      // Ridge-like granulation contrast
      const cell = Math.max(0, Math.min(1, g1 * 0.7 + g2 * 0.3));
      const granule = 1.0 + (cell - 0.5) * spec.contrast * 2.2;

      // Eddington-style astrophysical limb darkening: I(mu) = 1 - u * (1 - mu), mu = nz
      const limbDarkening = Math.pow(nz, 0.52);
      const colorT = Math.max(0, Math.min(1, 1 - limbDarkening));

      let rgb = mixRgb(spec.coreRgb, spec.limbRgb, colorT);
      // Darker magnetic cool spots / intergranular lanes
      if (cell < 0.36) {
        const spotT = ((0.36 - cell) / 0.36) * spec.contrast;
        rgb = mixRgb(rgb, spec.spotRgb, Math.min(0.85, spotT));
      }

      const lum = Math.max(0.28, (0.42 + limbDarkening * 0.72) * granule);
      const idx = (py * size + px) * 4;
      data[idx] = clamp255(rgb[0] * lum);
      data[idx + 1] = clamp255(rgb[1] * lum);
      data[idx + 2] = clamp255(rgb[2] * lum);
      data[idx + 3] = clamp255(edgeAlpha * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
};

// Lazy in-memory cache for procedural celestial textures (generated once per preset)
const planetTextureCache = new Map<PlanetPresetKey, HTMLCanvasElement>();
const starTextureCache = new Map<StarPresetKey, HTMLCanvasElement>();

export const getCelestialTexture = (
  type: CelestialType,
  presetKey?: string
): HTMLCanvasElement | null => {
  if (type === CelestialType.PLANET) {
    const key = (presetKey && presetKey in PLANET_KEYS ? presetKey : 'EARTH') as PlanetPresetKey;
    let tex = planetTextureCache.get(key);
    if (!tex) {
      tex = generatePlanetTexture(key);
      planetTextureCache.set(key, tex);
    }
    return tex;
  }

  if (type === CelestialType.STAR) {
    const key = (presetKey && presetKey in STAR_SPECS ? presetKey : 'SUN') as StarPresetKey;
    let tex = starTextureCache.get(key);
    if (!tex) {
      tex = generateStarTexture(key);
      starTextureCache.set(key, tex);
    }
    return tex;
  }

  return null;
};

const PLANET_KEYS: Record<PlanetPresetKey, true> = {
  MERCURY: true,
  VENUS: true,
  EARTH: true,
  MARS: true,
  JUPITER: true,
  SATURN: true,
  URANUS: true,
  NEPTUNE: true,
};

/**
 * Releases cached offscreen procedural planet and star canvases to prevent memory leaks on unmount.
 */
export const disposeCelestialTextures = (): void => {
  planetTextureCache.forEach(canvas => {
    canvas.width = 0;
    canvas.height = 0;
  });
  planetTextureCache.clear();

  starTextureCache.forEach(canvas => {
    canvas.width = 0;
    canvas.height = 0;
  });
  starTextureCache.clear();
};
