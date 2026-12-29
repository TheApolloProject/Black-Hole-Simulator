/**
 * Photorealistic 3D Analytic Ray-Traced Planet, Ring & Moon Renderer
 *
 * Computes true 3D ellipsoid ray intersections, oblate gas-giant flattening,
 * Minnaert/Lommel-Seeliger planetary reflectance, Rayleigh atmospheric limb scattering,
 * multi-zone turbulent cloud bands, and physically accurate 3D mutual shadows
 * (Saturn's globe shadow cast across its C/B/A rings + translucent ring shadows cast
 * onto Saturn's cloud tops with sunlight streaming through the Cassini Division!).
 *
 * Rendered into high-resolution offscreen canvases and cached with quantized phase/tilt
 * keys so runtime telescope & sky rendering runs smoothly at 60 FPS.
 */

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const clamp255 = (v: number) => (v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

// Fast deterministic 3D value noise & FBM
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

const noise3 = (x: number, y: number, z: number, seed: number): number => {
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

const fbm3 = (x: number, y: number, z: number, seed: number, octaves = 4): number => {
  let sum = 0;
  let amp = 0.5;
  let freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise3(x * freq, y * freq, z * freq, seed + i * 31);
    freq *= 2.03;
    amp *= 0.5;
  }
  return sum;
};

interface RingSample {
  r: number;
  g: number;
  b: number;
  alpha: number; // Optical depth / opacity (0..1)
}

/**
 * Physically grounded radial profile of Saturn's ring system (C, B, Cassini Division, A, Encke Gap, F)
 * in units of Saturn equatorial radius (R = 1.0).
 */
const sampleSaturnRing = (rad: number): RingSample | null => {
  if (rad < 1.23 || rad > 2.34) return null;

  // Fine concentric ringlets from density waves & resonances
  const fine1 = 0.5 + 0.5 * Math.sin(rad * 145.0);
  const fine2 = 0.5 + 0.5 * Math.sin(rad * 310.0 + 1.4);
  const fine3 = 0.5 + 0.5 * Math.sin(rad * 68.0 - 0.8);
  const ringletMod = 0.86 + 0.08 * fine1 + 0.04 * fine2 + 0.06 * fine3;

  // C Ring (Crepe Ring: 1.23 .. 1.525) — translucent smoky warm-slate
  if (rad < 1.525) {
    const t = smoothstep(1.23, 1.28, rad) * (1 - 0.15 * smoothstep(1.48, 1.525, rad));
    const colMod = 0.72 + 0.28 * fine3;
    const alpha = clamp(t * (0.16 + 0.16 * smoothstep(1.32, 1.51, rad)) * ringletMod, 0, 0.36);
    return {
      r: 162 * colMod,
      g: 148 * colMod,
      b: 128 * colMod,
      alpha,
    };
  }

  // B Ring (1.525 .. 1.948) — brightest, densest, warm ivory & butterscotch ringlets
  if (rad < 1.948) {
    const innerRamp = smoothstep(1.525, 1.555, rad);
    const outerRamp = 1 - 0.12 * smoothstep(1.92, 1.948, rad);
    const bandTone = 0.86 + 0.14 * Math.sin((rad - 1.525) * 28.0) + 0.07 * Math.cos(rad * 92.0);
    const warmShift = smoothstep(1.58, 1.88, rad);
    const r = mix(222, 245, warmShift) * bandTone * ringletMod;
    const g = mix(204, 229, warmShift) * bandTone * ringletMod;
    const b = mix(172, 196, warmShift) * bandTone * ringletMod;
    const alpha = clamp(innerRamp * outerRamp * (0.78 + 0.2 * fine1), 0.2, 0.97);
    return { r, g, b, alpha };
  }

  // Cassini Division (1.948 .. 2.028) — iconic razor-sharp dark resonance gap (Huygens ringlet faint inside)
  if (rad < 2.028) {
    const huygens = Math.exp(-Math.pow((rad - 1.956) / 0.004, 2)) * 0.28;
    const edgeSoft =
      Math.exp(-Math.pow((rad - 1.948) / 0.006, 2)) * 0.35 +
      Math.exp(-Math.pow((rad - 2.028) / 0.006, 2)) * 0.3;
    const alpha = clamp(0.03 + huygens + edgeSoft, 0, 0.45);
    return { r: 158, g: 146, b: 128, alpha };
  }

  // A Ring (2.028 .. 2.268) — slightly cooler, medium-bright outer ring with Encke & Keeler gaps
  if (rad < 2.268) {
    // Encke Gap (~2.214 R)
    const encke = 1 - 0.92 * Math.exp(-Math.pow((rad - 2.214) / 0.0055, 2));
    // Keeler Gap (~2.260 R)
    const keeler = 1 - 0.65 * Math.exp(-Math.pow((rad - 2.260) / 0.0025, 2));
    const edgeFade = smoothstep(2.028, 2.042, rad) * (1 - smoothstep(2.262, 2.268, rad));
    const tone = (0.85 + 0.1 * fine1 + 0.07 * fine3) * ringletMod;
    const alpha = clamp(edgeFade * encke * keeler * (0.62 + 0.14 * fine2), 0.03, 0.78);
    return {
      r: 208 * tone,
      g: 196 * tone,
      b: 176 * tone,
      alpha,
    };
  }

  // F Ring (narrow delicate shepherd ring at ~2.322 R)
  const fRing = Math.exp(-Math.pow((rad - 2.322) / 0.007, 2));
  if (fRing > 0.06) {
    return {
      r: 214,
      g: 204,
      b: 186,
      alpha: fRing * 0.32,
    };
  }

  return null;
};

/**
 * Delicate narrow dusty-ice rings of Uranus (1.64 .. 1.96 R)
 */
const sampleUranusRing = (rad: number): RingSample | null => {
  if (rad < 1.56 || rad > 2.02) return null;
  const eps = Math.exp(-Math.pow((rad - 1.95) / 0.018, 2)) * 0.42;
  const inner =
    Math.exp(-Math.pow((rad - 1.64) / 0.012, 2)) * 0.18 +
    Math.exp(-Math.pow((rad - 1.75) / 0.014, 2)) * 0.22 +
    Math.exp(-Math.pow((rad - 1.84) / 0.012, 2)) * 0.2;
  const alpha = clamp(eps + inner, 0, 0.46);
  if (alpha < 0.02) return null;
  return { r: 182, g: 222, b: 238, alpha };
};

interface SurfaceSample {
  r: number;
  g: number;
  b: number;
  specular: number;
  atmoRgb: [number, number, number] | null;
  atmoStrength: number;
  /** Minnaert darkening exponent (0.5 = airless/lunar, 0.85-1.05 = gas giant soft limb) */
  minnaertK: number;
}

/**
 * Evaluates photorealistic planetary surface albedo & atmospheric parameters at 3D body-space
 * point (px, py, pz) on the unit sphere (with py = sin(latitude)).
 */
const samplePlanetSurface = (
  key: string,
  px: number,
  py: number,
  pz: number,
  fallbackRgb: [number, number, number]
): SurfaceSample => {
  const absLat = Math.abs(py);

  if (key === 'SATURN') {
    // True Cassini/Hubble Saturn palette: creamy equatorial zone, subtle golden-ochre belts,
    // delicate zonal turbulence, and muted slate-blue/olive north polar hexagon tint!
    const shear = fbm3(px * 2.2, py * 14.0, pz * 2.2, 83, 4);
    const fineTurb = fbm3(px * 6.5, py * 24.0, pz * 6.5, 91, 3);
    const yWarp = py + (shear - 0.5) * 0.042 + (fineTurb - 0.5) * 0.012;

    // Multi-harmonic authentic Saturnian zonal bands
    const ez = Math.exp(-Math.pow(yWarp / 0.17, 2)); // Bright creamy equatorial zone
    const neb = Math.exp(-Math.pow((yWarp - 0.24) / 0.09, 2)); // Warm ochre North Equatorial Belt
    const seb = Math.exp(-Math.pow((yWarp + 0.23) / 0.095, 2)); // South Equatorial Belt
    const ntb = Math.exp(-Math.pow((yWarp - 0.48) / 0.11, 2)); // North Temperate Belt
    const stb = Math.exp(-Math.pow((yWarp + 0.46) / 0.12, 2)); // South Temperate Belt
    const microBand = 0.5 + 0.5 * Math.sin(yWarp * 46.0 + shear * 2.4);

    let r = 216;
    let g = 194;
    let b = 148;

    // Creamy luminous equatorial zone
    r = mix(r, 245, ez * 0.78);
    g = mix(g, 232, ez * 0.78);
    b = mix(b, 194, ez * 0.78);

    // Warm butterscotch/ochre belts
    const beltWeight = clamp(neb * 0.85 + seb * 0.75, 0, 1);
    r = mix(r, 184, beltWeight * 0.72);
    g = mix(g, 148, beltWeight * 0.72);
    b = mix(b, 102, beltWeight * 0.72);

    // Mid-latitude temperate subtle tan/olive bands
    const tempWeight = clamp(ntb * 0.65 + stb * 0.6, 0, 1);
    r = mix(r, 196, tempWeight * 0.55);
    g = mix(g, 174, tempWeight * 0.55);
    b = mix(b, 134, tempWeight * 0.55);

    // Fine zonal ripples
    const ripple = (microBand - 0.5) * 18;
    r += ripple;
    g += ripple * 0.92;
    b += ripple * 0.78;

    // Iconic polar region subtle dusky blue-olive hood (Cassini north polar hexagon)
    if (absLat > 0.68) {
      const pT = smoothstep(0.68, 0.97, absLat);
      r = mix(r, 136, pT * 0.75);
      g = mix(g, 144, pT * 0.65);
      b = mix(b, 142, pT * 0.55);
    }

    return {
      r,
      g,
      b,
      specular: 0,
      atmoRgb: [238, 224, 186],
      atmoStrength: 0.24,
      minnaertK: 0.86,
    };
  }

  if (key === 'JUPITER') {
    const shear = fbm3(px * 3.4, py * 12.0, pz * 3.4, 73, 4);
    const curl = fbm3(px * 8.2 + shear * 1.4, py * 18.0, pz * 8.2, 79, 3);
    const yW = py + (shear - 0.5) * 0.085 + (curl - 0.5) * 0.028;

    // Alternating bright ammonia zones and deep rust-umber equatorial belts
    const ez = Math.exp(-Math.pow(yW / 0.14, 2));
    const neb = Math.exp(-Math.pow((yW - 0.22) / 0.085, 2));
    const seb = Math.exp(-Math.pow((yW + 0.24) / 0.10, 2));
    const ntb = Math.exp(-Math.pow((yW - 0.48) / 0.075, 2));
    const stb = Math.exp(-Math.pow((yW + 0.48) / 0.08, 2));
    const wave = 0.5 + 0.5 * Math.sin(yW * 38.0 + shear * 4.2);

    let r = mix(228, 242, wave);
    let g = mix(208, 228, wave);
    let b = mix(178, 200, wave);

    // Bright equatorial zone + bluish convective festoons along NEB edge
    r = mix(r, 245, ez * 0.65);
    g = mix(g, 236, ez * 0.65);
    b = mix(b, 214, ez * 0.65);

    const festoon =
      Math.exp(-Math.pow((yW - 0.12) / 0.038, 2)) * smoothstep(0.56, 0.78, curl);
    r = mix(r, 132, festoon * 0.55);
    g = mix(g, 150, festoon * 0.55);
    b = mix(b, 174, festoon * 0.55);

    // Deep ochre/rust NEB & SEB
    const mainBelts = clamp(neb * 0.95 + seb * 0.88, 0, 1);
    r = mix(r, 174, mainBelts * 0.82);
    g = mix(g, 102, mainBelts * 0.82);
    b = mix(b, 64, mainBelts * 0.82);

    // Temperate bands
    const tempBelts = clamp(ntb * 0.7 + stb * 0.7, 0, 1);
    r = mix(r, 168, tempBelts * 0.6);
    g = mix(g, 128, tempBelts * 0.6);
    b = mix(b, 98, tempBelts * 0.6);

    // Great Red Spot (swirling anticyclone with pale hollow collar in SEB)
    const lon = Math.atan2(px, pz);
    const dLon = ((lon - 0.34 + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    const grsX = dLon / 0.24;
    const grsY = (py + 0.33) / 0.115;
    const grsR2 = grsX * grsX + grsY * grsY;
    if (grsR2 < 1.5) {
      if (grsR2 < 1.0) {
        const swirlAng = Math.atan2(grsY, grsX) + (1 - grsR2) * 3.5;
        const spiral = 0.5 + 0.5 * Math.sin(swirlAng * 3.0 + curl * 3.0);
        const coreT = Math.pow(1 - grsR2, 0.75);
        r = mix(r, mix(186, 224, spiral), coreT * 0.92);
        g = mix(g, mix(68, 104, spiral), coreT * 0.92);
        b = mix(b, mix(42, 66, spiral), coreT * 0.92);
      } else {
        // Pale collar framing the GRS
        const collar = smoothstep(1.5, 1.0, grsR2) * 0.48;
        r = mix(r, 242, collar);
        g = mix(g, 232, collar);
        b = mix(b, 212, collar);
      }
    }

    // Polar bluish-gray turbulent haze
    if (absLat > 0.74) {
      const pT = smoothstep(0.74, 0.97, absLat);
      r = mix(r, 124, pT * 0.7);
      g = mix(g, 118, pT * 0.65);
      b = mix(b, 118, pT * 0.55);
    }

    return {
      r,
      g,
      b,
      specular: 0,
      atmoRgb: [238, 214, 184],
      atmoStrength: 0.22,
      minnaertK: 0.88,
    };
  }

  if (key === 'EARTH') {
    const cont = fbm3(px * 2.5 + 1.1, py * 2.5 - 0.4, pz * 2.5 + 0.7, 37, 5);
    const detail = fbm3(px * 8.0, py * 8.0, pz * 8.0, 43, 4);
    const clouds = fbm3(px * 3.9 - 1.4, py * 5.2 + 0.6, pz * 3.9, 51, 5);
    const cloudWisps = fbm3(px * 9.5 + clouds * 1.5, py * 10.0, pz * 9.5, 59, 3);

    let r = 18;
    let g = 72;
    let b = 152;
    let specular = 0;

    if (absLat > 0.84 + (cont - 0.5) * 0.13) {
      r = 240;
      g = 246;
      b = 252;
    } else if (cont > 0.505) {
      const elev = clamp((cont - 0.505) * 4.5, 0, 1);
      const arid = clamp(1 - Math.abs(absLat - 0.34) * 3.3, 0, 1) * detail;
      const gR = mix(38, 86, detail);
      const gG = mix(106, 134, detail);
      const gB = mix(56, 66, detail);
      const dR = mix(194, 152, elev);
      const dG = mix(164, 124, elev);
      const dB = mix(114, 88, elev);
      const aridT = clamp(arid * 1.25, 0, 1);
      r = mix(gR, dR, aridT);
      g = mix(gG, dG, aridT);
      b = mix(gB, dB, aridT);
      if (elev > 0.72) {
        const snow = smoothstep(0.72, 0.95, elev);
        r = mix(r, 232, snow);
        g = mix(g, 236, snow);
        b = mix(b, 240, snow);
      }
    } else {
      const depth = clamp((0.505 - cont) * 4.8, 0, 1);
      r = mix(24, 9, depth);
      g = mix(118, 38, depth);
      b = mix(184, 102, depth);
      specular = 0.42;
    }

    const cloudVal = clouds * 0.72 + cloudWisps * 0.28;
    if (cloudVal > 0.53) {
      const cA = clamp((cloudVal - 0.53) * 3.4, 0, 0.92);
      r = mix(r, 248, cA);
      g = mix(g, 250, cA);
      b = mix(b, 255, cA);
      specular *= 1 - cA;
    }

    return {
      r,
      g,
      b,
      specular,
      atmoRgb: [100, 178, 255],
      atmoStrength: 0.72,
      minnaertK: 0.72,
    };
  }

  if (key === 'MARS') {
    const terrain = fbm3(px * 3.2, py * 3.2, pz * 3.2, 61, 5);
    const basalt = fbm3(px * 6.5 + 1.8, py * 6.5, pz * 6.5, 67, 4);
    if (absLat > 0.88 + (terrain - 0.5) * 0.09) {
      return {
        r: 244,
        g: 238,
        b: 232,
        specular: 0,
        atmoRgb: [238, 152, 108],
        atmoStrength: 0.28,
        minnaertK: 0.68,
      };
    }
    let r = mix(152, 224, terrain);
    let g = mix(68, 126, terrain);
    let b = mix(38, 76, terrain);
    // Dark basaltic albedo features (Syrtis Major / Acidalia Planitia)
    const darkBasalt = smoothstep(0.54, 0.78, basalt);
    r = mix(r, 92, darkBasalt * 0.68);
    g = mix(g, 48, darkBasalt * 0.68);
    b = mix(b, 34, darkBasalt * 0.68);
    return {
      r,
      g,
      b,
      specular: 0,
      atmoRgb: [242, 154, 112],
      atmoStrength: 0.34,
      minnaertK: 0.68,
    };
  }

  if (key === 'VENUS') {
    const swirl = fbm3(px * 2.8, py * 5.8, pz * 2.8, 23, 4);
    const chev = 0.5 + 0.5 * Math.sin(py * 10.0 + Math.abs(px) * 2.8 + swirl * 4.2);
    const r = mix(212, 250, chev * 0.7 + swirl * 0.3);
    const g = mix(168, 230, chev * 0.7 + swirl * 0.3);
    const b = mix(102, 178, chev * 0.7 + swirl * 0.3);
    return {
      r,
      g,
      b,
      specular: 0,
      atmoRgb: [255, 232, 180],
      atmoStrength: 0.52,
      minnaertK: 0.85,
    };
  }

  if (key === 'MERCURY') {
    const base = fbm3(px * 4.0, py * 4.0, pz * 4.0, 11, 5);
    const craters = fbm3(px * 13.0, py * 13.0, pz * 13.0, 19, 4);
    const pit = craters < 0.38 ? -0.18 : craters > 0.68 ? 0.12 : 0;
    const tone = clamp(0.42 + (base - 0.5) * 0.55 + pit, 0.18, 0.92);
    return {
      r: tone * 198,
      g: tone * 190,
      b: tone * 182,
      specular: 0,
      atmoRgb: null,
      atmoStrength: 0,
      minnaertK: 0.52,
    };
  }

  if (key === 'URANUS') {
    const haze = fbm3(px * 2.4, py * 6.0, pz * 2.4, 97, 3);
    const band = 0.5 + 0.5 * Math.sin(py * 9.0 + haze * 0.9);
    let r = mix(132, 186, band * 0.5 + haze * 0.5);
    let g = mix(212, 238, band * 0.5 + haze * 0.5);
    let b = mix(226, 246, band * 0.5 + haze * 0.5);
    if (absLat > 0.65) {
      const hood = smoothstep(0.65, 0.95, absLat) * 0.35;
      r = mix(r, 218, hood);
      g = mix(g, 244, hood);
      b = mix(b, 248, hood);
    }
    return {
      r,
      g,
      b,
      specular: 0,
      atmoRgb: [180, 242, 255],
      atmoStrength: 0.44,
      minnaertK: 0.85,
    };
  }

  if (key === 'NEPTUNE') {
    const storm = fbm3(px * 4.2, py * 9.0, pz * 4.2, 109, 4);
    const band = 0.5 + 0.5 * Math.sin(py * 15.0 + (storm - 0.5) * 2.2);
    let r = mix(32, 68, band * 0.68 + storm * 0.32);
    let g = mix(74, 134, band * 0.68 + storm * 0.32);
    let b = mix(178, 242, band * 0.68 + storm * 0.32);

    if (storm > 0.68 && absLat < 0.65) {
      const cirrus = smoothstep(0.68, 0.86, storm) * 0.72;
      r = mix(r, 224, cirrus);
      g = mix(g, 240, cirrus);
      b = mix(b, 255, cirrus);
    }

    const lon = Math.atan2(px, pz);
    const dLon = ((lon + 0.32 + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    const dsR2 = Math.pow(dLon / 0.22, 2) + Math.pow((py + 0.22) / 0.11, 2);
    if (dsR2 < 1.0) {
      const t = (1 - dsR2) * 0.65;
      r = mix(r, 16, t);
      g = mix(g, 38, t);
      b = mix(b, 118, t);
    }

    return {
      r,
      g,
      b,
      specular: 0,
      atmoRgb: [104, 174, 255],
      atmoStrength: 0.48,
      minnaertK: 0.85,
    };
  }

  return {
    r: fallbackRgb[0],
    g: fallbackRgb[1],
    b: fallbackRgb[2],
    specular: 0,
    atmoRgb: fallbackRgb,
    atmoStrength: 0.25,
    minnaertK: 0.75,
  };
};

// LRU Cache for rendered photorealistic planet+ring & moon sprites
const MAX_CACHE_ENTRIES = 42;
const spriteCache = new Map<string, HTMLCanvasElement>();

const cachePut = (key: string, canvas: HTMLCanvasElement) => {
  if (spriteCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = spriteCache.keys().next().value;
    if (oldest !== undefined) spriteCache.delete(oldest);
  }
  spriteCache.set(key, canvas);
};

const hexToRgb = (hex: string): [number, number, number] => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [180, 200, 220];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/**
 * Generates (and caches) a true 3D ray-traced sprite for any planet (with Saturn/Uranus
 * multi-ring systems, real planet-on-ring shadow, and real ring-on-planet shadows!).
 *
 * The sprite canvas spans `[-spanR, +spanR]` in planet radii:
 *   - Ringed planets (SATURN / URANUS): `spanR = 2.55` (fits full A/B/C/F rings cleanly)
 *   - Non-ringed planets: `spanR = 1.22` (fits atmospheric limb halo cleanly)
 */
const getPhotorealPlanetSprite = (
  presetKey: string,
  fallbackHex: string,
  phaseAngleRad: number,
  ringTiltDeg: number
): { canvas: HTMLCanvasElement; spanR: number } => {
  const key = (presetKey || '').toUpperCase();
  const hasSaturnRings = key === 'SATURN';
  const hasUranusRings = key === 'URANUS';
  const hasRings = hasSaturnRings || hasUranusRings;
  const spanR = hasRings ? 2.55 : 1.22;

  // Quantize phase to 3° steps and ring tilt to 3° steps so caching is fast & smooth
  const qPhase = Math.round(((phaseAngleRad * 180) / Math.PI) / 3) * 3;
  const qTilt = hasRings ? Math.round(ringTiltDeg / 3) * 3 : 0;
  const cacheKey = `planet:${key}:${qPhase}:${qTilt}:${hasRings ? '' : fallbackHex}`;

  const cached = spriteCache.get(cacheKey);
  if (cached) return { canvas: cached, spanR };

  const size = hasRings ? 420 : 280;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { canvas, spanR };

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const half = size * 0.5;
  const fallbackRgb = hexToRgb(fallbackHex);

  // Oblate polar flattening (real Saturn = 0.902, Jupiter = 0.935, Uranus/Neptune = 0.978)
  const polarRatio =
    key === 'SATURN'
      ? 0.902
      : key === 'JUPITER'
        ? 0.935
        : key === 'URANUS' || key === 'NEPTUNE'
          ? 0.978
          : 1.0;
  const invPolar2 = 1 / (polarRatio * polarRatio);

  // Camera tilt (viewer elevation B above planet's equatorial plane)
  const bRad = hasRings ? (qTilt * Math.PI) / 180 : 0.08;
  const cosB = Math.cos(bRad);
  const sinB = Math.sin(bRad);

  // Sun light vector in viewer space:
  //   phaseAngle = 0 -> opposition (Sun behind viewer -> L = (0, +elev, +1))
  //   For Saturn from Earth, phaseAngle is small (~0..6°), giving a nearly full globe
  //   AND casting a real dramatic curved umbra shadow onto the back rings!
  const pRad = (qPhase * Math.PI) / 180;
  // Slightly lower solar elevation than viewer elevation on Saturn so globe casts a crisp curved shadow
  // across the back B/A rings while the front rings cast delicate shadow bands onto southern cloud tops!
  const sunElev = hasRings ? -0.05 : 0.12;
  const lxV = Math.sin(pRad);
  const lyV = sunElev;
  const lzV = Math.cos(pRad);
  const lLen = Math.hypot(lxV, lyV, lzV);
  const Lvx = lxV / lLen;
  const Lvy = lyV / lLen;
  const Lvz = lzV / lLen;

  // Transform light vector into Planet-Body Frame (rotated around X by +B so equatorial plane is y = 0)
  // Viewer frame: camera looks along -Z, viewer is at +Z.
  // Body frame transform:
  //   xb = xv
  //   yb = yv * cosB + zv * sinB
  //   zb = -yv * sinB + zv * cosB
  const Lbx = Lvx;
  const Lby = Lvy * cosB + Lvz * sinB;
  const Lbz = -Lvy * sinB + Lvz * cosB;

  // Orthographic ray direction in Body frame (camera looks from +Z toward -Z -> ray dir D = (0, 0, -1) in view frame)
  const Dbx = 0;
  const Dby = -sinB;
  const Dbz = -cosB;

  // Helper: does ray from body point (ox, oy, oz) toward Sun Lb hit the planet's oblate ellipsoid?
  const planetShadowFactor = (ox: number, oy: number, oz: number): number => {
    // Solve (O + t*L)_x^2 + (O + t*L)_y^2 * invPolar2 + (O + t*L)_z^2 = 1 for t > 0
    const A = Lbx * Lbx + Lby * Lby * invPolar2 + Lbz * Lbz;
    const B = 2 * (ox * Lbx + oy * Lby * invPolar2 + oz * Lbz);
    const C = ox * ox + oy * oy * invPolar2 + oz * oz - 1.0;
    const disc = B * B - 4 * A * C;
    if (disc <= 0) return 1.0;
    const sqrtD = Math.sqrt(disc);
    const t1 = (-B - sqrtD) / (2 * A);
    const t2 = (-B + sqrtD) / (2 * A);
    if (t2 <= 0) return 1.0;
    // Soft penumbra over grazing chords
    if (t1 > 0 || t2 > 0) {
      const penumbra = smoothstep(0.0, 0.045, Math.sqrt(disc) / (2 * A));
      return mix(1.0, 0.05, penumbra);
    }
    return 1.0;
  };

  // Helper: optical transmission of rings along ray from planet surface (px, py, pz) toward Sun Lb
  const ringShadowTransmission = (px: number, py: number, pz: number): number => {
    if (!hasRings || Math.abs(Lby) < 1e-4) return 1.0;
    const t = -py / Lby;
    if (t <= 0) return 1.0;
    const rx = px + t * Lbx;
    const rz = pz + t * Lbz;
    const rDist = Math.hypot(rx, rz);
    const sample = hasSaturnRings ? sampleSaturnRing(rDist) : sampleUranusRing(rDist);
    if (!sample) return 1.0;
    // Sunlight passes partially through translucent C ring and cleanly through Cassini Division!
    return clamp(1.0 - sample.alpha * 0.88, 0.1, 1.0);
  };

  for (let pyIdx = 0; pyIdx < size; pyIdx++) {
    // View-space y (+up)
    const yv = ((half - (pyIdx + 0.5)) / half) * spanR;
    // Quick vertical skip for non-ringed planets
    if (!hasRings && Math.abs(yv) > 1.15) continue;

    for (let pxIdx = 0; pxIdx < size; pxIdx++) {
      const xv = (((pxIdx + 0.5) - half) / half) * spanR;
      if (!hasRings && xv * xv + yv * yv > 1.32) continue;

      // Ray starts at view-space (xv, yv, +4) -> transform to body space:
      const zv0 = 4.0;
      const Obx = xv;
      const Oby = yv * cosB + zv0 * sinB;
      const Obz = -yv * sinB + zv0 * cosB;

      // 1. Intersect ray with oblate planet ellipsoid: x^2 + y^2*invPolar2 + z^2 = 1
      const aE = Dbx * Dbx + Dby * Dby * invPolar2 + Dbz * Dbz;
      const bE = 2 * (Obx * Dbx + Oby * Dby * invPolar2 + Obz * Dbz);
      const cE = Obx * Obx + Oby * Oby * invPolar2 + Obz * Obz - 1.0;
      const discE = bE * bE - 4 * aE * cE;

      let hitPlanet = false;
      let tPlanet = Infinity;
      let pR = 0;
      let pG = 0;
      let pB = 0;
      let pA = 0;

      if (discE >= 0) {
        const sqrtD = Math.sqrt(discE);
        const tHit = (-bE - sqrtD) / (2 * aE);
        if (tHit > 0) {
          hitPlanet = true;
          tPlanet = tHit;
          const hx = Obx + tHit * Dbx;
          const hy = Oby + tHit * Dby;
          const hz = Obz + tHit * Dbz;

          // Ellipsoid outward normal
          const nxRaw = hx;
          const nyRaw = hy * invPolar2;
          const nzRaw = hz;
          const nLen = Math.hypot(nxRaw, nyRaw, nzRaw);
          const nx = nxRaw / nLen;
          const ny = nyRaw / nLen;
          const nz = nzRaw / nLen;

          // View vector toward camera in body space = -D = (0, sinB, cosB)
          const mu = clamp(nx * (-Dbx) + ny * (-Dby) + nz * (-Dbz), 0, 1);
          const mu0 = nx * Lbx + ny * Lby + nz * Lbz;

          const surf = samplePlanetSurface(key, hx, hy / polarRatio, hz, fallbackRgb);

          // Minnaert planetary shading: realistic soft limb darkening + smooth twilight terminator
          let diffuse = 0.025;
          if (mu0 > -0.08) {
            const lit = clamp((mu0 + 0.06) / 1.06, 0, 1);
            const k = surf.minnaertK;
            const minnaert = Math.pow(Math.max(0.001, lit), k) * Math.pow(Math.max(0.02, mu), k - 1);
            // Clamp grazing boost cleanly
            diffuse = 0.025 + clamp(minnaert, 0, 1.12) * 0.98;
          }

          // Ring shadows cast onto planet cloud tops!
          const ringTrans = mu0 > 0 ? ringShadowTransmission(hx, hy, hz) : 1.0;
          const totalLight = 0.025 + (diffuse - 0.025) * ringTrans;

          // Specular solar glint (Earth oceans)
          let specBoost = 0;
          if (surf.specular > 0 && mu0 > 0) {
            const hvx = Lbx - Dbx;
            const hvy = Lby - Dby;
            const hvz = Lbz - Dbz;
            const hvLen = Math.hypot(hvx, hvy, hvz);
            const ndoth = clamp((nx * hvx + ny * hvy + nz * hvz) / hvLen, 0, 1);
            specBoost = Math.pow(ndoth, 28) * surf.specular * 165 * ringTrans;
          }

          let cr = surf.r * totalLight + specBoost;
          let cg = surf.g * totalLight + specBoost;
          let cb = surf.b * totalLight + specBoost;

          // Rayleigh atmospheric Fresnel limb scatter on sunlit hemisphere
          if (surf.atmoRgb && surf.atmoStrength > 0) {
            const fresnel =
              Math.pow(1 - mu, 3.0) * surf.atmoStrength * smoothstep(-0.22, 0.45, mu0);
            cr = mix(cr, surf.atmoRgb[0], clamp(fresnel, 0, 0.85));
            cg = mix(cg, surf.atmoRgb[1], clamp(fresnel, 0, 0.85));
            cb = mix(cb, surf.atmoRgb[2], clamp(fresnel, 0, 0.85));
          }

          // Smooth anti-aliased limb edge
          const edgeA = smoothstep(0.0, 0.14, mu);
          pR = cr;
          pG = cg;
          pB = cb;
          pA = edgeA;
        }
      }

      // 2. Intersect ray with equatorial ring plane y_body = 0 (for Saturn & Uranus)
      let hitRing = false;
      let tRing = Infinity;
      let rR = 0;
      let rG = 0;
      let rB = 0;
      let rA = 0;

      if (hasRings && Math.abs(Dby) > 1e-4) {
        const t = -Oby / Dby;
        if (t > 0) {
          const rx = Obx + t * Dbx;
          const rz = Obz + t * Dbz;
          const rDist = Math.hypot(rx, rz);
          const ringSample = hasSaturnRings ? sampleSaturnRing(rDist) : sampleUranusRing(rDist);
          if (ringSample) {
            hitRing = true;
            tRing = t;
            // Real 3D planet shadow cast across the back rings!
            const shadow = planetShadowFactor(rx, 0, rz);
            // Subtle opposition surge (Seeliger brightening when phaseAngle is small!)
            const phaseBright = 0.86 + 0.18 * Math.max(0, Math.cos(pRad));
            const lit = (0.04 + 0.96 * shadow) * phaseBright;
            rR = ringSample.r * lit;
            rG = ringSample.g * lit;
            rB = ringSample.b * lit;
            rA = ringSample.alpha;
          }
        }
      }

      // 3. Depth-sorted compositing (Front Rings over Planet over Back Rings!)
      let outR = 0;
      let outG = 0;
      let outB = 0;
      let outA = 0;

      if (hitPlanet && hitRing) {
        if (tRing < tPlanet) {
          // Ring is IN FRONT of planet -> blend translucent ring over planet cloud tops!
          outA = rA + pA * (1 - rA);
          if (outA > 1e-4) {
            outR = (rR * rA + pR * pA * (1 - rA)) / outA;
            outG = (rG * rA + pG * pA * (1 - rA)) / outA;
            outB = (rB * rA + pB * pA * (1 - rA)) / outA;
          }
        } else {
          // Ring is BEHIND planet -> planet occludes ring (anti-aliased limb lets back ring peek smoothly)
          outA = pA + rA * (1 - pA);
          if (outA > 1e-4) {
            outR = (pR * pA + rR * rA * (1 - pA)) / outA;
            outG = (pG * pA + rG * rA * (1 - pA)) / outA;
            outB = (pB * pA + rB * rA * (1 - pA)) / outA;
          }
        }
      } else if (hitPlanet) {
        outR = pR;
        outG = pG;
        outB = pB;
        outA = pA;
      } else if (hitRing) {
        outR = rR;
        outG = rG;
        outB = rB;
        outA = rA;
      } else if (!hasRings) {
        // Soft subtle outer atmospheric halo for Earth/Mars/Venus/Neptune just outside limb
        const d = Math.hypot(xv, yv);
        if (d > 0.98 && d < 1.18 && (key === 'EARTH' || key === 'NEPTUNE' || key === 'VENUS')) {
          const glow = Math.pow(1 - (d - 0.98) / 0.2, 2.4) * 0.34;
          const sunSide = smoothstep(-0.3, 0.5, (xv * Lvx + yv * Lvy) / Math.max(0.01, d) + Lvz * 0.4);
          outA = glow * sunSide;
          if (key === 'EARTH') {
            outR = 105;
            outG = 180;
            outB = 255;
          } else if (key === 'NEPTUNE') {
            outR = 96;
            outG = 165;
            outB = 255;
          } else {
            outR = 255;
            outG = 224;
            outB = 168;
          }
        }
      }

      if (outA > 0.004) {
        const idx = (pyIdx * size + pxIdx) * 4;
        data[idx] = clamp255(outR);
        data[idx + 1] = clamp255(outG);
        data[idx + 2] = clamp255(outB);
        data[idx + 3] = clamp255(outA * 255);
      }
    }
  }

  ctx.putImageData(img, 0, 0);
  cachePut(cacheKey, canvas);
  return { canvas, spanR };
};

/**
 * Generates (and caches) a 3D ray-traced photorealistic Moon sprite (especially Earth's
 * Moon / Luna with Mare Imbrium, Serenitatis, Tranquillitatis, Procellarum, Crisium,
 * Tycho ejecta rays, and crisp shaded relief craters along the terminator!).
 */
const getPhotorealMoonSprite = (
  moonId: string,
  moonHex: string,
  phaseAngleRad: number
): HTMLCanvasElement => {
  const qPhase = Math.round(((phaseAngleRad * 180) / Math.PI) / 4) * 4;
  const cacheKey = `moon:${moonId}:${qPhase}:${moonHex}`;
  const cached = spriteCache.get(cacheKey);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const half = size * 0.5;
  const baseRgb = hexToRgb(moonHex);

  const pRad = (qPhase * Math.PI) / 180;
  const lx = Math.sin(pRad);
  const ly = 0.08;
  const lz = Math.cos(pRad);
  const lLen = Math.hypot(lx, ly, lz);
  const Lx = lx / lLen;
  const Ly = ly / lLen;
  const Lz = lz / lLen;

  const isLuna = moonId === 'luna';
  const isIo = moonId === 'io';
  const isEuropa = moonId === 'europa';
  const isTitan = moonId === 'titan';

  // Authentic nearside Lunar maria positions on unit sphere
  const maria = [
    { x: -0.24, y: 0.34, rx: 0.34, ry: 0.28, dark: 0.44 }, // Mare Imbrium
    { x: 0.18, y: 0.26, rx: 0.24, ry: 0.21, dark: 0.42 },  // Mare Serenitatis
    { x: 0.34, y: 0.06, rx: 0.26, ry: 0.20, dark: 0.46 },  // Mare Tranquillitatis
    { x: -0.46, y: 0.05, rx: 0.32, ry: 0.42, dark: 0.40 }, // Oceanus Procellarum
    { x: 0.62, y: 0.22, rx: 0.14, ry: 0.13, dark: 0.48 },  // Mare Crisium
    { x: 0.44, y: -0.16, rx: 0.20, ry: 0.18, dark: 0.42 }, // Mare Fecunditatis
    { x: -0.18, y: -0.28, rx: 0.22, ry: 0.18, dark: 0.36 },// Mare Nubium
  ];

  for (let py = 0; py < size; py++) {
    const ny = (half - (py + 0.5)) / (half - 2);
    for (let px = 0; px < size; px++) {
      const nx = ((px + 0.5) - half) / (half - 2);
      const r2 = nx * nx + ny * ny;
      if (r2 > 1.0) continue;
      const nz = Math.sqrt(Math.max(0, 1 - r2));

      // Multi-scale regolith + crater elevation heightfield for real terminator relief shading!
      const hBase = fbm3(nx * 4.5, ny * 4.5, nz * 4.5, 1969, 4);
      const hCrat = fbm3(nx * 14.5, ny * 14.5, nz * 14.5, 2001, 3);
      const eps = 0.025;
      const hDx = fbm3((nx + eps) * 14.5, ny * 14.5, nz * 14.5, 2001, 2) - hCrat;
      const hDy = fbm3(nx * 14.5, (ny + eps) * 14.5, nz * 14.5, 2001, 2) - hCrat;

      // Perturbed surface normal for crisp sunlit crater rims near the terminator!
      const bumpScale = isTitan ? 0.0 : isEuropa ? 0.45 : 1.35;
      const bnx = nx - hDx * bumpScale;
      const bny = ny - hDy * bumpScale;
      const bnz = nz;
      const bnLen = Math.hypot(bnx, bny, bnz);
      const pnx = bnx / bnLen;
      const pny = bny / bnLen;
      const pnz = bnz / bnLen;

      let r = baseRgb[0];
      let g = baseRgb[1];
      let b = baseRgb[2];

      if (isLuna) {
        let albedo = 0.72 + (hBase - 0.5) * 0.24 + (hCrat - 0.5) * 0.16;
        for (const m of maria) {
          const md2 = Math.pow((nx - m.x) / m.rx, 2) + Math.pow((ny - m.y) / m.ry, 2);
          if (md2 < 1.3) {
            const mT = smoothstep(1.3, 0.25, md2 + (hBase - 0.5) * 0.45);
            albedo = mix(albedo, 0.34 + (hBase - 0.5) * 0.08, mT * m.dark * 1.65);
          }
        }
        // Bright Tycho crater & radial rays in southern highlands
        const tyDx = nx + 0.11;
        const tyDy = ny + 0.64;
        const tyR = Math.hypot(tyDx, tyDy);
        if (tyR < 0.48) {
          const rayAng = Math.atan2(tyDy, tyDx);
          const rays = Math.pow(0.5 + 0.5 * Math.sin(rayAng * 11.0 + 0.6), 5.0);
          albedo += Math.exp(-tyR * 5.2) * (0.18 + rays * 0.16);
        }
        albedo = clamp(albedo, 0.2, 0.98);
        r = albedo * 238;
        g = albedo * 235;
        b = albedo * 228;
      } else if (isIo) {
        const sulfur = fbm3(nx * 5.5, ny * 5.5, nz * 5.5, 421, 4);
        r = mix(198, 252, sulfur);
        g = mix(132, 224, sulfur);
        b = mix(42, 88, sulfur);
      } else if (isEuropa) {
        const cracks = Math.abs(fbm3(nx * 7.5, ny * 7.5, nz * 7.5, 852, 4) - 0.5);
        const lineae = smoothstep(0.06, 0.01, cracks);
        r = mix(226, 158, lineae * 0.65);
        g = mix(234, 128, lineae * 0.65);
        b = mix(244, 108, lineae * 0.65);
      } else if (isTitan) {
        const haze = fbm3(nx * 2.5, ny * 6.0, nz * 2.5, 382, 3);
        r = mix(206, 242, haze);
        g = mix(138, 178, haze);
        b = mix(48, 78, haze);
      } else {
        const tone = clamp(0.65 + (hBase - 0.5) * 0.35 + (hCrat - 0.5) * 0.2, 0.25, 0.98);
        r = baseRgb[0] * tone;
        g = baseRgb[1] * tone;
        b = baseRgb[2] * tone;
      }

      // Lommel-Seeliger lunar regolith reflectance (bright across full disk + dramatic terminator relief!)
      const mu0 = pnx * Lx + pny * Ly + pnz * Lz;
      const macroMu0 = nx * Lx + ny * Ly + nz * Lz;
      let light = 0.02;
      if (macroMu0 > -0.05) {
        const termMask = smoothstep(-0.04, 0.08, macroMu0);
        const safeMu0 = Math.max(0.001, mu0);
        const lommel = (2 * safeMu0) / (safeMu0 + Math.max(0.12, nz));
        light = 0.02 + clamp(lommel, 0, 1.15) * termMask * 0.98;
      }

      const edgeA = smoothstep(0.0, 0.12, nz);
      const idx = (py * size + px) * 4;
      data[idx] = clamp255(r * light);
      data[idx + 1] = clamp255(g * light);
      data[idx + 2] = clamp255(b * light);
      data[idx + 3] = clamp255(edgeA * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  cachePut(cacheKey, canvas);
  return canvas;
};

/**
 * Draws a photorealistic 3D ray-traced planet (including Saturn's translucent C/B/A/F rings,
 * Cassini Division, Encke Gap, globe shadow on rings, and ring shadows on cloud tops!)
 * centered at (sx, sy) with globe equatorial radius `radiusPx`.
 */
export const drawPhotorealisticPlanet = (
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  radiusPx: number,
  presetKey: string | undefined,
  planetColor: string,
  phaseAngleRad: number,
  atmosphereDimming = 1.0,
  ringTiltDeg = 19,
  rollAngleRad?: number
) => {
  const key = (presetKey || '').toUpperCase();
  const r = Math.max(6, radiusPx);
  const { canvas, spanR } = getPhotorealPlanetSprite(key, planetColor, phaseAngleRad, ringTiltDeg);
  const drawHalf = r * spanR;
  const roll =
    rollAngleRad !== undefined
      ? rollAngleRad
      : key === 'SATURN'
        ? -0.28
        : key === 'URANUS'
          ? 1.15
          : key === 'JUPITER'
            ? -0.1
            : 0;

  ctx.save();
  ctx.globalAlpha = clamp(atmosphereDimming, 0.25, 1.0);
  ctx.translate(sx, sy);
  if (roll !== 0) ctx.rotate(roll);
  ctx.drawImage(canvas, -drawHalf, -drawHalf, drawHalf * 2, drawHalf * 2);
  ctx.restore();
};

/**
 * Draws a photorealistic 3D ray-traced moon (e.g. cratered Luna with real lunar maria,
 * Tycho rays, and crisp terminator relief shading) centered at (sx, sy).
 */
export const drawPhotorealisticMoon = (
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  radiusPx: number,
  moonColor: string,
  moonId: string,
  phaseAngleRad: number
) => {
  const r = Math.max(5, radiusPx);
  const sprite = getPhotorealMoonSprite(moonId, moonColor, phaseAngleRad);
  ctx.save();
  ctx.drawImage(sprite, sx - r, sy - r, r * 2, r * 2);
  ctx.restore();
};
