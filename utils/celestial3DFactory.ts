import * as THREE from 'three';
import { G } from '../constants';
import { CelestialObject, CelestialType } from '../types';
import { getSchwarzschildRadius, getTimeDilationFactor } from './physics';

// Fast deterministic 3D value noise for seamless equirectangular planet/star maps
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

const fbm3 = (x: number, y: number, z: number, seed: number, octaves = 3): number => {
  let v = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    v += amp * noise3(x * freq, y * freq, z * freq, seed + i * 31);
    freq *= 2.05;
    amp *= 0.5;
  }
  return v;
};

const clamp255 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export interface Shared3DResources {
  sphereGeom: THREE.SphereGeometry;
  glowTexture: THREE.CanvasTexture;
  saturnRingTexture: THREE.CanvasTexture;
  uranusRingTexture: THREE.CanvasTexture;
  surfaceTextures: Map<string, THREE.CanvasTexture>;
}

function createRadialGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    grad.addColorStop(0.22, 'rgba(255,255,255,0.72)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0.18)');
    grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createPlanetaryRingTexture(variant: 'saturn' | 'uranus'): THREE.CanvasTexture {
  const width = 256;
  const height = 8;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(width, height);
    for (let x = 0; x < width; x++) {
      const u = x / (width - 1); // 0 = inner, 1 = outer
      let r = 225;
      let g = 205;
      let b = 165;
      let a = 0;
      if (variant === 'saturn') {
        const cassiniGap = u > 0.57 && u < 0.64;
        const enckeGap = u > 0.85 && u < 0.87;
        const fineBands = 0.72 + 0.28 * Math.sin(u * 95) * Math.cos(u * 29);
        const env = Math.sin(u * Math.PI);
        a = cassiniGap ? 0.08 : enckeGap ? 0.18 : Math.min(0.92, env * fineBands * 0.95);
        r = clamp255(mix(198, 240, fineBands));
        g = clamp255(mix(176, 220, fineBands));
        b = clamp255(mix(132, 180, fineBands));
      } else {
        const ringBand = Math.exp(-Math.pow((u - 0.55) / 0.26, 2));
        const fine = 0.65 + 0.35 * Math.sin(u * 68);
        a = ringBand * fine * 0.52;
        r = 165;
        g = 228;
        b = 245;
      }
      const alphaByte = clamp255(a * 255);
      for (let y = 0; y < height; y++) {
        const idx = (y * width + x) * 4;
        img.data[idx] = r;
        img.data[idx + 1] = g;
        img.data[idx + 2] = b;
        img.data[idx + 3] = alphaByte;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createShared3DResources(): Shared3DResources {
  return {
    sphereGeom: new THREE.SphereGeometry(1, 36, 28),
    glowTexture: createRadialGlowTexture(),
    saturnRingTexture: createPlanetaryRingTexture('saturn'),
    uranusRingTexture: createPlanetaryRingTexture('uranus'),
    surfaceTextures: new Map<string, THREE.CanvasTexture>(),
  };
}

export function disposeShared3DResources(res: Shared3DResources): void {
  res.sphereGeom.dispose();
  res.glowTexture.dispose();
  res.saturnRingTexture.dispose();
  res.uranusRingTexture.dispose();
  res.surfaceTextures.forEach(tex => tex.dispose());
  res.surfaceTextures.clear();
}

export function getOrCreateSurfaceTexture(
  key: string,
  baseColorHex: string,
  isStar: boolean,
  cache: Map<string, THREE.CanvasTexture>
): THREE.CanvasTexture {
  const cacheKey = `${isStar ? 'S' : 'P'}:${key}:${baseColorHex}`;
  const existing = cache.get(cacheKey);
  if (existing) return existing;

  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = new THREE.CanvasTexture(canvas);
    cache.set(cacheKey, fallback);
    return fallback;
  }

  const img = ctx.createImageData(w, h);
  const data = img.data;
  const baseCol = new THREE.Color(baseColorHex || '#38bdf8');
  const br = baseCol.r * 255;
  const bg = baseCol.g * 255;
  const bb = baseCol.b * 255;
  const upperKey = key.toUpperCase();

  // Star visual profiles matching 2D photorealistic convective granulation & spectral colors
  const starSpec =
    upperKey.includes('BETELGEUSE')
      ? { core: [255, 206, 134], limb: [195, 48, 24], spot: [110, 22, 12], scale: 3.8, contrast: 0.62, seed: 317 }
      : upperKey.includes('UY_SCUTI')
        ? { core: [255, 186, 112], limb: [168, 34, 20], spot: [92, 16, 10], scale: 3.2, contrast: 0.68, seed: 331 }
        : upperKey.includes('STEPHENSON')
          ? { core: [255, 168, 96], limb: [148, 26, 18], spot: [78, 12, 10], scale: 2.8, contrast: 0.72, seed: 337 }
          : upperKey.includes('SIRIUS')
            ? { core: [255, 255, 255], limb: [168, 212, 255], spot: [130, 182, 245], scale: 10.5, contrast: 0.24, seed: 307 }
            : upperKey.includes('RIGEL')
              ? { core: [242, 250, 255], limb: [86, 152, 255], spot: [56, 118, 225], scale: 9.5, contrast: 0.28, seed: 313 }
              : upperKey.includes('SUN') || upperKey.includes('SOL')
                ? { core: [255, 250, 224], limb: [245, 148, 38], spot: [185, 76, 16], scale: 9.0, contrast: 0.42, seed: 301 }
                : {
                    core: [Math.min(255, br + 42), Math.min(255, bg + 36), Math.min(255, bb + 28)],
                    limb: [br * 0.78, bg * 0.65, bb * 0.55],
                    spot: [br * 0.42, bg * 0.3, bb * 0.25],
                    scale: 7.5,
                    contrast: 0.42,
                    seed: 293,
                  };

  for (let py = 0; py < h; py++) {
    const v = (py + 0.5) / h;
    const lat = (0.5 - v) * Math.PI;
    const cosLat = Math.cos(lat);
    const sinLat = Math.sin(lat);
    const absLat = Math.abs(sinLat);

    for (let px = 0; px < w; px++) {
      const u = (px + 0.5) / w;
      const lon = u * Math.PI * 2;
      const sx = cosLat * Math.cos(lon);
      const sy = sinLat;
      const sz = cosLat * Math.sin(lon);

      let r = br;
      let g = bg;
      let b = bb;

      if (isStar) {
        // Boiling convective granulation cells + bright faculae + cooler dark starspots
        const g1 = fbm3(sx * starSpec.scale, sy * starSpec.scale, sz * starSpec.scale, starSpec.seed, 4);
        const g2 = fbm3(sx * (starSpec.scale * 2.1), sy * (starSpec.scale * 2.1), sz * (starSpec.scale * 2.1), starSpec.seed + 19, 3);
        const spot = fbm3(sx * 3.1, sy * 3.1, sz * 3.1, starSpec.seed + 41, 2);
        const cellT = Math.max(0, Math.min(1, 0.5 + (g1 - 0.5) * (1.2 + starSpec.contrast) + (g2 - 0.5) * 0.45));
        r = mix(starSpec.limb[0], starSpec.core[0], cellT);
        g = mix(starSpec.limb[1], starSpec.core[1], cellT);
        b = mix(starSpec.limb[2], starSpec.core[2], cellT);
        if (spot < 0.30) {
          const sMix = Math.min(1, (0.30 - spot) * 4.5);
          r = mix(r, starSpec.spot[0], sMix);
          g = mix(g, starSpec.spot[1], sMix);
          b = mix(b, starSpec.spot[2], sMix);
        }
      } else if (upperKey.includes('MERCURY')) {
        // Cratered grey-taupe silicate regolith
        const base = fbm3(sx * 4.2, sy * 4.2, sz * 4.2, 11, 4);
        const craters = fbm3(sx * 11.5, sy * 11.5, sz * 11.5, 19, 3);
        const pit = craters < 0.38 ? -0.18 : craters > 0.68 ? 0.12 : 0;
        const tone = Math.max(0.24, Math.min(0.95, 0.48 + (base - 0.5) * 0.58 + pit));
        r = tone * 195;
        g = tone * 186;
        b = tone * 176;
      } else if (upperKey.includes('VENUS')) {
        // Thick banded golden sulfuric acid cloud decks
        const swirl = fbm3(sx * 3.0, sy * 6.5, sz * 3.0, 23, 4);
        const band = 0.5 + 0.5 * Math.sin(lat * 9.0 + swirl * 4.5);
        const t = band * 0.72 + swirl * 0.28;
        r = mix(204, 248, t);
        g = mix(152, 224, t);
        b = mix(84, 165, t);
      } else if (upperKey.includes('EARTH')) {
        // Continents (lush green + arid ochre deserts), deep-to-turquoise oceans, clouds & polar caps
        const cont = fbm3(sx * 2.7 + 1.2, sy * 2.7 - 0.4, sz * 2.7 + 0.8, 37, 4);
        const detail = fbm3(sx * 7.5, sy * 7.5, sz * 7.5, 43, 3);
        const clouds = fbm3(sx * 4.2 - 1.5, sy * 5.8 + 0.7, sz * 4.2, 51, 3);

        if (absLat > 0.84 + (cont - 0.5) * 0.14) {
          r = 238;
          g = 245;
          b = 252;
        } else if (cont > 0.50) {
          const elev = Math.min(1, (cont - 0.50) * 4.2);
          const arid = Math.max(0, 1 - Math.abs(absLat - 0.35) * 3.2) * detail;
          const gr = mix(46, 96, detail);
          const gg = mix(118, 138, detail);
          const gb = mix(66, 72, detail);
          const dr = mix(186, 148, elev);
          const dg = mix(158, 118, elev);
          const db = mix(108, 86, elev);
          const aMix = Math.min(1, arid * 1.15);
          r = mix(gr, dr, aMix);
          g = mix(gg, dg, aMix);
          b = mix(gb, db, aMix);
        } else {
          const depth = Math.min(1, (0.50 - cont) * 4.0);
          r = mix(26, 12, depth);
          g = mix(118, 46, depth);
          b = mix(184, 112, depth);
        }
        if (clouds > 0.56) {
          const cAlpha = Math.min(0.88, (clouds - 0.56) * 3.2);
          r = mix(r, 248, cAlpha);
          g = mix(g, 250, cAlpha);
          b = mix(b, 255, cAlpha);
        }
      } else if (upperKey.includes('MARS')) {
        // Rusty iron-oxide highlands + dark basaltic plains + polar CO2 ice caps
        const terrain = fbm3(sx * 3.6, sy * 3.6, sz * 3.6, 61, 4);
        const basalt = fbm3(sx * 6.8 + 2.0, sy * 6.8, sz * 6.8, 67, 3);
        if (absLat > 0.89 + (terrain - 0.5) * 0.08) {
          r = 242;
          g = 238;
          b = 234;
        } else {
          const bMix = Math.max(0, basalt - 0.52) * 1.5;
          r = mix(mix(145, 224, terrain), 98, Math.min(1, bMix));
          g = mix(mix(62, 124, terrain), 48, Math.min(1, bMix));
          b = mix(mix(36, 76, terrain), 34, Math.min(1, bMix));
        }
      } else if (upperKey.includes('JUPITER')) {
        // Dual-frequency turbulent belts & zones + Great Red Spot
        const turb = fbm3(sx * 4.5, sy * 9.5, sz * 4.5, 73, 4);
        const yBand = sinLat * 7.5 + (turb - 0.5) * 1.45;
        const zone = 0.5 + 0.5 * Math.sin(yBand * Math.PI);
        const belt = Math.max(0, Math.cos(yBand * Math.PI * 0.5 + 0.6)) * 0.38;
        r = mix(mix(238, 186, zone), 142, belt);
        g = mix(mix(224, 116, zone), 92, belt);
        b = mix(mix(198, 72, zone), 64, belt);
        const dSpot = Math.hypot((lat + 0.36) * 2.7, (lon - 2.1) * 1.15);
        if (dSpot < 0.34) {
          const sMix = Math.pow(1 - dSpot / 0.34, 1.15) * 0.88;
          r = mix(r, 198, sMix);
          g = mix(g, 76, sMix);
          b = mix(b, 48, sMix);
        }
      } else if (upperKey.includes('SATURN')) {
        // Golden atmospheric bands + polar hexagon tint
        const turb = fbm3(sx * 3.2, sy * 8.0, sz * 3.2, 83, 3);
        const band = 0.5 + 0.5 * Math.sin(sinLat * 16.0 + (turb - 0.5) * 1.2);
        const t = band * 0.72 + turb * 0.28;
        r = mix(204, 244, t);
        g = mix(174, 228, t);
        b = mix(122, 184, t);
        if (absLat > 0.78) {
          const pMix = Math.min(1, (absLat - 0.78) * 3.2);
          r = mix(r, 162, pMix);
          g = mix(g, 152, pMix);
          b = mix(b, 134, pMix);
        }
      } else if (upperKey.includes('URANUS')) {
        const haze = fbm3(sx * 2.5, sy * 6.0, sz * 2.5, 97, 3);
        const band = 0.5 + 0.5 * Math.sin(sinLat * 8.0 + haze * 0.8);
        const t = band * 0.5 + haze * 0.5;
        r = mix(122, 188, t);
        g = mix(206, 240, t);
        b = mix(224, 248, t);
      } else if (upperKey.includes('NEPTUNE')) {
        const storm = fbm3(sx * 4.0, sy * 8.5, sz * 4.0, 109, 4);
        const band = 0.5 + 0.5 * Math.sin(sinLat * 13.0 + (storm - 0.5) * 2.0);
        const t = band * 0.68 + storm * 0.32;
        r = mix(28, 68, t);
        g = mix(64, 128, t);
        b = mix(168, 240, t);
        // Bright high-altitude methane cirrus streaks
        if (storm > 0.69 && absLat < 0.65) {
          const cMix = Math.min(1, (storm - 0.69) * 2.4);
          r = mix(r, 225, cMix);
          g = mix(g, 240, cMix);
          b = mix(b, 255, cMix);
        }
        // Great Dark Spot
        const dDark = Math.hypot((lat + 0.22) * 3.2, (lon - 3.6) * 1.4);
        if (dDark < 0.32) {
          const dMix = (1 - dDark / 0.32) * 0.65;
          r = mix(r, 18, dMix);
          g = mix(g, 38, dMix);
          b = mix(b, 112, dMix);
        }
      } else {
        // Detailed cratered/banded exoplanet fallback
        const n = fbm3(sx * 4.5, sy * 4.5, sz * 4.5, 19, 4);
        const cr = fbm3(sx * 9.5, sy * 9.5, sz * 9.5, 29, 3);
        const mult = 0.58 + n * 0.62 + (cr < 0.38 ? -0.14 : 0.06);
        r = clamp255(br * mult);
        g = clamp255(bg * mult);
        b = clamp255(bb * mult);
      }

      const idx = (py * w + px) * 4;
      data[idx] = clamp255(r);
      data[idx + 1] = clamp255(g);
      data[idx + 2] = clamp255(b);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cache.set(cacheKey, tex);
  return tex;
}

export interface Body3DRecord {
  group: THREE.Group;
  coreMesh: THREE.Mesh;
  spinNode?: THREE.Object3D;
  spinSpeed: number;
  baseColor: THREE.Color;
  isStarLike: boolean;
}

export function createRingMesh(
  innerR: number,
  outerR: number,
  texture: THREE.CanvasTexture,
  tiltRad: number
): THREE.Mesh {
  const geom = new THREE.RingGeometry(innerR, outerR, 64, 1);
  // Remap UVs radially so 1D ring texture maps from inner -> outer edge
  const pos = geom.attributes.position;
  const uv = geom.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getY(i));
    const u = Math.max(0, Math.min(1, (r - innerR) / Math.max(0.001, outerR - innerR)));
    uv.setXY(i, u, 0.5);
  }
  geom.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.rotation.z = tiltRad;
  return mesh;
}

export function createBody3DRecord(
  obj: CelestialObject,
  res: Shared3DResources
): Body3DRecord {
  const group = new THREE.Group();
  group.userData.bodyId = obj.id;
  const preset = (obj.presetKey || obj.name || '').toUpperCase();
  const baseColor = new THREE.Color(obj.color || '#38bdf8');
  let spinNode: THREE.Object3D | undefined;
  let spinSpeed = 0.45;
  let isStarLike = false;

  const isStar = obj.type === CelestialType.STAR;
  const isBh = obj.type === CelestialType.BLACK_HOLE;
  const isQuasar = obj.type === CelestialType.QUASAR;
  const isPulsar = obj.type === CelestialType.PULSAR;
  const isWhiteDwarf = obj.type === CelestialType.WHITE_DWARF;
  const isProtostar = obj.type === CelestialType.PROTOSTAR_JET;
  const isComet = obj.type === CelestialType.COMET;

  let coreMat: THREE.Material;
  if (isBh || isQuasar) {
    coreMat = new THREE.MeshBasicMaterial({ color: 0x03050a });
  } else if (isStar || isPulsar || isWhiteDwarf || isProtostar) {
    isStarLike = true;
    const tex = getOrCreateSurfaceTexture(preset || 'STAR', obj.color, true, res.surfaceTextures);
    coreMat = new THREE.MeshBasicMaterial({ map: tex, color: 0xffffff });
  } else {
    const tex = getOrCreateSurfaceTexture(preset || 'PLANET', obj.color, false, res.surfaceTextures);
    coreMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.62,
      metalness: 0.08,
      emissive: baseColor.clone(),
      emissiveIntensity: 0.14,
    });
  }

  const coreMesh = new THREE.Mesh(res.sphereGeom, coreMat);
  coreMesh.userData.bodyId = obj.id;
  group.add(coreMesh);
  spinNode = coreMesh;

  // Planet axial rings & atmospheric Fresnel rim glow
  if (obj.type === CelestialType.PLANET) {
    if (preset.includes('SATURN')) {
      const ring = createRingMesh(1.38, 2.42, res.saturnRingTexture, 0.46);
      ring.userData.bodyId = obj.id;
      group.add(ring);
    } else if (preset.includes('URANUS')) {
      const ring = createRingMesh(1.42, 1.92, res.uranusRingTexture, 1.35);
      ring.userData.bodyId = obj.id;
      group.add(ring);
    }

    const hasAtmosphere =
      preset.includes('EARTH') ||
      preset.includes('VENUS') ||
      preset.includes('NEPTUNE') ||
      preset.includes('URANUS') ||
      preset.includes('MARS');
    if (hasAtmosphere) {
      const atmoColor = preset.includes('EARTH')
        ? 0x60a5fa
        : preset.includes('VENUS')
          ? 0xfbbf24
          : preset.includes('MARS')
            ? 0xf97316
            : 0x38bdf8;
      const atmoMat = new THREE.MeshBasicMaterial({
        color: atmoColor,
        transparent: true,
        opacity: 0.22,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const atmoMesh = new THREE.Mesh(res.sphereGeom, atmoMat);
      atmoMesh.scale.setScalar(1.14);
      group.add(atmoMesh);
    }
  }

  // Luminous Corona / Coma Sprite for stars, compact objects, and comets
  if (isStar || isWhiteDwarf || isComet || isProtostar) {
    const spriteMat = new THREE.SpriteMaterial({
      map: res.glowTexture,
      color: baseColor,
      transparent: true,
      opacity: isStar ? 0.78 : isWhiteDwarf ? 0.92 : 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(spriteMat);
    const scale = isStar ? 4.2 : isWhiteDwarf ? 5.2 : 3.2;
    sprite.scale.set(scale, scale, 1);
    group.add(sprite);
  }

  // Secondary Black Hole: tilted glowing accretion ring + photon rim
  if (isBh) {
    const ring = createRingMesh(1.55, 3.3, res.saturnRingTexture, 0.35);
    (ring.material as THREE.MeshBasicMaterial).color.set(0xf59e0b);
    group.add(ring);
    const haloMat = new THREE.SpriteMaterial({
      map: res.glowTexture,
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.scale.set(3.8, 3.8, 1);
    group.add(halo);
  }

  // Quasar: blazing golden accretion disk + bipolar relativistic plasma jets
  if (isQuasar) {
    const disk = createRingMesh(1.4, 4.4, res.saturnRingTexture, 0.22);
    (disk.material as THREE.MeshBasicMaterial).color.set(0xfde68a);
    group.add(disk);

    const jetGeom = new THREE.ConeGeometry(0.95, 11.5, 18, 1, true);
    const jetMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const jetTop = new THREE.Mesh(jetGeom, jetMat);
    jetTop.position.y = 6.2;
    jetTop.rotation.x = Math.PI;
    const jetBot = new THREE.Mesh(jetGeom, jetMat);
    jetBot.position.y = -6.2;
    group.add(jetTop, jetBot);

    const coreGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: res.glowTexture,
        color: 0xfef08a,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    coreGlow.scale.set(6.5, 6.5, 1);
    group.add(coreGlow);
  }

  // Pulsar / Magnetar: sweeping twin lighthouse cones + magnetic dipole rings
  if (isPulsar) {
    const beamRig = new THREE.Group();
    beamRig.rotation.z = 0.55; // Magnetic obliquity angle
    const isMagnetar = preset.includes('MAGNETAR') || preset.includes('SGR');
    const beamColor = isMagnetar ? 0xf43f5e : 0x22d3ee;

    const coneGeom = new THREE.ConeGeometry(1.15, 10.0, 16, 1, true);
    const coneMat = new THREE.MeshBasicMaterial({
      color: beamColor,
      transparent: true,
      opacity: 0.46,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const topCone = new THREE.Mesh(coneGeom, coneMat);
    topCone.position.y = 5.4;
    topCone.rotation.x = Math.PI;
    const botCone = new THREE.Mesh(coneGeom, coneMat);
    botCone.position.y = -5.4;
    beamRig.add(topCone, botCone);

    // Magnetic dipole field torus
    const magGeom = new THREE.TorusGeometry(2.4, 0.06, 8, 40);
    const magMat = new THREE.MeshBasicMaterial({
      color: beamColor,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
    });
    const mag1 = new THREE.Mesh(magGeom, magMat);
    const mag2 = new THREE.Mesh(magGeom, magMat);
    mag2.rotation.y = Math.PI / 2;
    beamRig.add(mag1, mag2);

    group.add(beamRig);
    spinNode = beamRig;
    spinSpeed = preset.includes('J1748') ? 14.0 : isMagnetar ? 3.2 : 6.8;

    const pGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: res.glowTexture,
        color: beamColor,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    pGlow.scale.set(5.2, 5.2, 1);
    group.add(pGlow);
  }

  // Herbig-Haro Protostellar Bipolar Jet (HH 211)
  if (isProtostar) {
    const dustDisk = createRingMesh(1.3, 3.6, res.saturnRingTexture, 0.18);
    (dustDisk.material as THREE.MeshBasicMaterial).color.set(0xfb923c);
    group.add(dustDisk);

    const jetGeom = new THREE.ConeGeometry(0.65, 9.0, 14, 1, true);
    const jetMat = new THREE.MeshBasicMaterial({
      color: 0xf472b6,
      transparent: true,
      opacity: 0.44,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const j1 = new THREE.Mesh(jetGeom, jetMat);
    j1.position.y = 4.9;
    j1.rotation.x = Math.PI;
    const j2 = new THREE.Mesh(jetGeom, jetMat);
    j2.position.y = -4.9;
    group.add(j1, j2);
  }

  return { group, coreMesh, spinNode, spinSpeed, baseColor, isStarLike };
}

export function disposeBody3DRecord(record: Body3DRecord, sharedSphereGeom: THREE.BufferGeometry): void {
  record.group.traverse(child => {
    if (child instanceof THREE.Mesh) {
      if (child.geometry && child.geometry !== sharedSphereGeom) {
        child.geometry.dispose();
      }
      if (Array.isArray(child.material)) {
        child.material.forEach(m => m.dispose());
      } else if (child.material) {
        child.material.dispose();
      }
    } else if (child instanceof THREE.Sprite) {
      child.material.dispose();
    }
  });
}

export interface TrajectoryPrediction3D {
  points: THREE.Vector3[]; // Three.js space (x, z, y)
  outcome: 'capture' | 'bound' | 'escape';
}

/**
 * 3D Velocity-Verlet trajectory predictor for inclined & polar 3D drag-to-launch.
 * Input coordinates are in simulation space (x, y, z); returned points are mapped
 * to Three.js world space (x, z, y).
 */
export function predictTrajectory3D(
  startSim: { x: number; y: number; z: number },
  velSim: { x: number; y: number; z: number },
  blackHoleMass: number,
  enableTimeDilation: boolean,
  steps = 200
): TrajectoryPrediction3D {
  const rs = getSchwarzschildRadius(blackHoleMass);
  const mu = G * blackHoleMass;
  const baseDt = 0.085;

  let x = startSim.x;
  let y = startSim.y;
  let z = startSim.z;
  let vx = velSim.x;
  let vy = velSim.y;
  let vz = velSim.z;

  const initDist = Math.max(Math.hypot(x, y, z), rs + 1);
  const specificEnergy = 0.5 * (vx * vx + vy * vy + vz * vz) - mu / initDist;

  const points: THREE.Vector3[] = [new THREE.Vector3(x, z, y)];
  let captured = false;

  for (let i = 0; i < steps; i++) {
    const r2 = x * x + y * y + z * z;
    const r = Math.sqrt(r2);
    if (r <= rs * 1.03) {
      captured = true;
      points.push(new THREE.Vector3(x, z, y));
      break;
    }

    const dt = enableTimeDilation
      ? baseDt * Math.max(0.25, getTimeDilationFactor(r, rs))
      : baseDt;

    const invR3 = 1 / Math.max(1, r2 * r);
    const ax1 = -mu * x * invR3;
    const ay1 = -mu * y * invR3;
    const az1 = -mu * z * invR3;

    const nx = x + vx * dt + 0.5 * ax1 * dt * dt;
    const ny = y + vy * dt + 0.5 * ay1 * dt * dt;
    const nz = z + vz * dt + 0.5 * az1 * dt * dt;

    const nr2 = nx * nx + ny * ny + nz * nz;
    const nr = Math.sqrt(nr2);
    if (nr <= rs * 1.03) {
      captured = true;
      points.push(new THREE.Vector3(nx, nz, ny));
      break;
    }

    const nInvR3 = 1 / Math.max(1, nr2 * nr);
    const ax2 = -mu * nx * nInvR3;
    const ay2 = -mu * ny * nInvR3;
    const az2 = -mu * nz * nInvR3;

    vx += 0.5 * (ax1 + ax2) * dt;
    vy += 0.5 * (ay1 + ay2) * dt;
    vz += 0.5 * (az1 + az2) * dt;
    x = nx;
    y = ny;
    z = nz;

    if (i % 2 === 0) {
      points.push(new THREE.Vector3(x, z, y));
    }
    if (nr > 3400) break;
  }

  return {
    points,
    outcome: captured ? 'capture' : specificEnergy >= 0 ? 'escape' : 'bound',
  };
}
