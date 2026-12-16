import { NebulaArchetype, NebulaSpectralMode } from './nebulaCatalog';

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
    sum += amp * noise2D(x * freq, y * freq, seed + i * 31);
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

const nebulaTextureCache = new Map<string, HTMLCanvasElement>();

/**
 * Lazily generates and caches a photorealistic 320x320 offscreen volumetric nebula texture
 * supporting both Optical (Hubble / SHO) and JWST Infrared (NIRCam / MIRI) spectral palettes.
 */
export const getNebulaTexture = (
  archetype: NebulaArchetype,
  seed: number,
  spectralMode: NebulaSpectralMode = 'optical'
): HTMLCanvasElement => {
  const cacheKey = `${archetype}:${seed}:${spectralMode}`;
  const cached = nebulaTextureCache.get(cacheKey);
  if (cached) return cached;

  const size = 320;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const half = size / 2;
  const isIr = spectralMode === 'jwst_ir';

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const nx = (px - half) / half; // -1..1
      const ny = (py - half) / half;
      const r = Math.hypot(nx, ny);
      if (r > 1.0) continue;

      // Soft radial vignette so every cloud blends seamlessly into the galactic starfield
      const radialMask = Math.max(0, 1 - Math.pow(r, 2.6));
      const warpX = (fbm2D(nx * 3.8 + 2.1, ny * 3.8 - 1.4, seed, 4) - 0.5) * 0.34;
      const warpY = (fbm2D(nx * 3.8 - 3.7, ny * 3.8 + 2.9, seed + 17, 4) - 0.5) * 0.34;
      const wx = nx + warpX;
      const wy = ny + warpY;
      const cloud = fbm2D(wx * 4.5 + 1.2, wy * 4.5 - 0.8, seed + 41, 4);
      const fine = fbm2D(wx * 11.0 - 2.3, wy * 11.0 + 4.1, seed + 83, 3);

      let red = 0;
      let green = 0;
      let blue = 0;
      let alpha = 0;

      if (archetype === 'pillars') {
        // Three towering diagonal-vertical elephant trunks rising from bottom-left to upper-right
        // Background ionized [O III] teal / JWST deep indigo-cyan gas
        const bgGas = (0.35 + 0.65 * cloud) * radialMask;
        red = isIr ? bgGas * 48 : bgGas * 28;
        green = isIr ? bgGas * 92 : bgGas * 145;
        blue = isIr ? bgGas * 155 : bgGas * 168;

        // Define 3 sculpted dust pillars: (baseX, topY, halfWidth, tilt)
        const trunks = [
          { bx: -0.34, topY: -0.52, w: 0.16, tilt: 0.22 },
          { bx: 0.04, topY: -0.26, w: 0.135, tilt: 0.19 },
          { bx: 0.36, topY: 0.02, w: 0.12, tilt: 0.16 },
        ];

        let pillarMask = 0;
        let rimMask = 0;
        for (const t of trunks) {
          const cx = t.bx - (ny - 0.45) * t.tilt + (fine - 0.5) * 0.14;
          const dx = Math.abs(nx - cx);
          const taper = 1 + Math.max(0, ny - t.topY) * 0.35;
          const width = t.w * taper;
          if (ny > t.topY - 0.08) {
            const topFade = Math.min(1, Math.max(0, (ny - (t.topY - 0.08)) / 0.16));
            const core = Math.exp(-Math.pow(dx / Math.max(0.02, width), 3.0)) * topFade;
            const rim =
              Math.exp(-Math.pow((dx - width * 0.92) / 0.055, 2)) * topFade +
              Math.exp(-Math.pow((ny - t.topY) / 0.06, 2)) *
                Math.exp(-Math.pow(dx / (width * 1.1), 2));
            pillarMask = Math.max(pillarMask, core);
            rimMask = Math.max(rimMask, rim);
          }
        }

        if (isIr) {
          // JWST NIRCam: semi-translucent fiery amber/rust pillars with glowing crimson tips
          red += pillarMask * (165 + fine * 70) + rimMask * 140;
          green += pillarMask * (78 + fine * 45) + rimMask * 82;
          blue += pillarMask * (36 + fine * 25) + rimMask * 55;
        } else {
          // Hubble SHO Optical: opaque dark brown-ochre dust pillars with blazing gold/teal UV rims
          const darkAtten = 1 - pillarMask * 0.82;
          red = red * darkAtten + pillarMask * (58 * fine) + rimMask * 215;
          green = green * darkAtten + pillarMask * (38 * fine) + rimMask * 168;
          blue = blue * darkAtten + pillarMask * (24 * fine) + rimMask * 86;
        }
        alpha = Math.min(1, (bgGas * 0.78 + pillarMask * 0.88 + rimMask * 0.75) * radialMask);
      } else if (archetype === 'cliffs') {
        // Carina Cosmic Cliffs: jagged golden-amber dust ridge along lower half, blue-teal ionized sky above
        const ridgeY = 0.06 + (cloud - 0.5) * 0.55 + (fine - 0.5) * 0.22 + nx * 0.12;
        const belowRidge = Math.min(1, Math.max(0, (ny - ridgeY + 0.08) / 0.16));
        const rimGlow = Math.exp(-Math.pow((ny - ridgeY) / 0.09, 2));
        const upperGas = (1 - belowRidge) * (0.45 + 0.55 * cloud);

        if (isIr) {
          red = upperGas * 60 + belowRidge * (185 + fine * 65) + rimGlow * 170;
          green = upperGas * 130 + belowRidge * (95 + fine * 55) + rimGlow * 115;
          blue = upperGas * 215 + belowRidge * (42 + fine * 30) + rimGlow * 75;
        } else {
          red = upperGas * 45 + belowRidge * (155 + fine * 68) + rimGlow * 235;
          green = upperGas * 148 + belowRidge * (92 + fine * 52) + rimGlow * 172;
          blue = upperGas * 215 + belowRidge * (48 + fine * 28) + rimGlow * 96;
        }
        alpha = Math.min(1, (upperGas * 0.65 + belowRidge * 0.92 + rimGlow * 0.8) * radialMask);
      } else if (archetype === 'emission') {
        // Orion M42 / Lagoon M8 / Tarantula: bright OB core + multi-layered crimson H-alpha & teal [O III]
        const coreGlow = Math.exp(-r * 3.4) * (0.75 + 0.35 * fine);
        const outerCloud = Math.pow(cloud, 1.35) * radialMask;
        const dustLane = Math.max(0, 1 - Math.exp(-Math.pow((wx * 0.7 - wy * 0.5) / 0.14, 2)) * fine * 0.75);

        if (isIr) {
          red = (coreGlow * 255 + outerCloud * 245) * dustLane;
          green = (coreGlow * 215 + outerCloud * 118) * dustLane;
          blue = (coreGlow * 165 + outerCloud * 72) * dustLane;
        } else {
          red = (coreGlow * 235 + outerCloud * 230) * dustLane;
          green = (coreGlow * 242 + outerCloud * 96 + Math.exp(-r * 2.1) * 75) * dustLane;
          blue = (coreGlow * 255 + outerCloud * 158 + Math.exp(-r * 2.0) * 95) * dustLane;
        }
        alpha = Math.min(1, (coreGlow * 0.95 + outerCloud * 0.85) * radialMask);
      } else if (archetype === 'dark') {
        // Horsehead Nebula B33: opaque dark silhouette rising into glowing crimson H-alpha curtain
        const curtain = Math.max(0, 1 - Math.abs(ny + 0.1) * 1.15) * (0.55 + 0.45 * cloud);
        // Sculpted horsehead silhouette
        const stemDx = Math.abs(nx - 0.04 + (fine - 0.5) * 0.08);
        const headDist = Math.hypot((nx + 0.06) / 0.24, (ny + 0.12) / 0.18);
        const snoutDist = Math.hypot((nx + 0.22) / 0.15, (ny + 0.04) / 0.1);
        const inNeck = ny > -0.14 && stemDx < 0.18 + Math.max(0, ny) * 0.28;
        const darkBody =
          inNeck || headDist < 0.92 + (fine - 0.5) * 0.16 || snoutDist < 0.85 ? 1.0 : 0.0;
        const crestRim =
          Math.exp(-Math.pow(headDist - 0.95, 2) / 0.04) * (ny < 0.05 ? 1 : 0.2);

        if (isIr) {
          red = curtain * 135 + darkBody * (65 + fine * 40) + crestRim * 195;
          green = curtain * 65 + darkBody * (85 + fine * 45) + crestRim * 155;
          blue = curtain * 115 + darkBody * (135 + fine * 55) + crestRim * 245;
          alpha = Math.min(1, (curtain * 0.72 + darkBody * 0.65 + crestRim * 0.8) * radialMask);
        } else {
          const atten = 1 - darkBody * 0.9;
          red = curtain * 238 * atten + crestRim * 255;
          green = curtain * 62 * atten + crestRim * 145;
          blue = curtain * 96 * atten + crestRim * 165;
          alpha = Math.min(1, (curtain * 0.82 + darkBody * 0.85 + crestRim * 0.75) * radialMask);
        }
      } else if (archetype === 'snr') {
        // Crab Nebula M1: synchrotron sapphire core + tangled red-gold filamentary cage
        const ellipR = Math.hypot(nx / 0.92, ny / 0.74);
        const synch = Math.exp(-ellipR * 2.5) * (0.7 + 0.3 * cloud);
        const web = Math.pow(Math.abs(Math.sin((wx * 9 + wy * 7) * 1.4 + fine * 5.2)), 4.5);
        const shell = Math.exp(-Math.pow((ellipR - 0.58) / 0.28, 2)) * (0.45 + 0.55 * web);

        if (isIr) {
          red = synch * 140 + shell * 245;
          green = synch * 195 + shell * 145;
          blue = synch * 255 + shell * 85;
        } else {
          red = synch * 95 + shell * 238;
          green = synch * 185 + shell * 118;
          blue = synch * 255 + shell * 92;
        }
        alpha = Math.min(1, (synch * 0.85 + shell * 0.88) * radialMask);
      } else {
        // Planetary Nebula (Helix / Ring): central white dwarf + concentric teal [O III] & crimson H-alpha ring
        const ellipR = Math.hypot(nx / 0.86, ny / 0.76);
        const angle = Math.atan2(ny, nx);
        const knots = 0.75 + 0.25 * Math.sin(angle * 28 + fine * 6.0);
        const innerEye = Math.exp(-ellipR * 3.1) * 0.85;
        const mainRing = Math.exp(-Math.pow((ellipR - 0.58) / 0.14, 2)) * knots * (0.7 + 0.3 * cloud);
        const outerHalo = Math.exp(-Math.pow((ellipR - 0.74) / 0.12, 2)) * 0.65;

        if (isIr) {
          red = innerEye * 110 + mainRing * 245 + outerHalo * 220;
          green = innerEye * 210 + mainRing * 165 + outerHalo * 95;
          blue = innerEye * 235 + mainRing * 85 + outerHalo * 125;
        } else {
          red = innerEye * 48 + mainRing * 228 + outerHalo * 235;
          green = innerEye * 215 + mainRing * 148 + outerHalo * 68;
          blue = innerEye * 235 + mainRing * 112 + outerHalo * 92;
        }
        alpha = Math.min(1, (innerEye * 0.68 + mainRing * 0.92 + outerHalo * 0.72) * radialMask);
      }

      const a255 = Math.min(255, Math.round(alpha * 255));
      if (a255 <= 1) continue;
      const idx = (py * size + px) * 4;
      data[idx] = Math.min(255, Math.round(red));
      data[idx + 1] = Math.min(255, Math.round(green));
      data[idx + 2] = Math.min(255, Math.round(blue));
      data[idx + 3] = a255;
    }
  }

  ctx.putImageData(img, 0, 0);

  // Overlay embedded newborn protostars / Trapezium OB stars / white dwarf core
  const rand = createPrng(seed * 97 + (isIr ? 777 : 13));
  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  if (archetype === 'planetary') {
    // Central 120,000 K white dwarf
    const wdGrad = ctx.createRadialGradient(half, half, 0, half, half, 12);
    wdGrad.addColorStop(0, '#ffffff');
    wdGrad.addColorStop(0.35, '#bae6fd');
    wdGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = wdGrad;
    ctx.beginPath();
    ctx.arc(half, half, 12, 0, Math.PI * 2);
    ctx.fill();
  } else if (archetype === 'snr') {
    // Central Crab Pulsar
    const pGrad = ctx.createRadialGradient(half, half, 0, half, half, 14);
    pGrad.addColorStop(0, '#ffffff');
    pGrad.addColorStop(0.4, '#38bdf8');
    pGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.arc(half, half, 14, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Embedded newborn stars & JWST-revealed ruby protostars
    const starCount = isIr ? 42 : 16;
    for (let i = 0; i < starCount; i++) {
      const sx = half + (rand() - 0.5) * size * 0.72;
      const sy = half + (rand() - 0.5) * size * 0.72;
      const isRubyProtostar = isIr && i % 3 === 0;
      const sr = isRubyProtostar ? 2.6 + rand() * 2.2 : 1.4 + rand() * 2.0;
      const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr * 2.8);
      sg.addColorStop(0, '#ffffff');
      sg.addColorStop(0.35, isRubyProtostar ? '#fb7185' : '#bae6fd');
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sx, sy, sr * 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  nebulaTextureCache.set(cacheKey, canvas);
  return canvas;
};

export const disposeNebulaTextures = (): void => {
  nebulaTextureCache.forEach(c => {
    c.width = 0;
    c.height = 0;
  });
  nebulaTextureCache.clear();
};
