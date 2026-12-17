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
    sphereGeom: new THREE.SphereGeometry(1, 28, 22),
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

  const w = 192;
  const h = 96;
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

  for (let py = 0; py < h; py++) {
    const v = (py + 0.5) / h;
    const lat = (0.5 - v) * Math.PI;
    const cosLat = Math.cos(lat);
    const sinLat = Math.sin(lat);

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
        // Granulated convective photosphere with bright faculae & darker sunspots
        const gran = fbm3(sx * 6.5, sy * 6.5, sz * 6.5, 91, 3);
        const spot = fbm3(sx * 2.6, sy * 2.6, sz * 2.6, 47, 2);
        const mult = 0.72 + gran * 0.55 - (spot < 0.28 ? (0.28 - spot) * 1.1 : 0);
        r = clamp255(br * mult + 28 * gran);
        g = clamp255(bg * mult + 22 * gran);
        b = clamp255(bb * mult + 18 * gran);
      } else if (upperKey === 'EARTH') {
        const cont = fbm3(sx * 2.8, sy * 2.8, sz * 2.8, 13, 3);
        const clouds = fbm3(sx * 4.6 + 1.2, sy * 4.6, sz * 4.6, 59, 3);
        const polar = Math.abs(sinLat) > 0.83;
        if (polar) {
          r = 238;
          g = 244;
          b = 252;
        } else if (cont > 0.51) {
          const elev = Math.min(1, (cont - 0.51) * 3.8);
          r = mix(56, 152, elev);
          g = mix(128, 126, elev);
          b = mix(62, 86, elev);
        } else {
          const depth = Math.min(1, cont * 1.95);
          r = mix(14, 34, depth);
          g = mix(54, 118, depth);
          b = mix(132, 206, depth);
        }
        if (clouds > 0.57) {
          const cAlpha = Math.min(0.85, (clouds - 0.57) * 2.8);
          r = mix(r, 248, cAlpha);
          g = mix(g, 251, cAlpha);
          b = mix(b, 255, cAlpha);
        }
      } else if (upperKey === 'JUPITER') {
        const warp = fbm3(sx * 3.5, sy * 4.0, sz * 3.5, 27, 3) * 0.16;
        const band = Math.sin((sinLat + warp) * 18.0);
        const t = band * 0.5 + 0.5;
        r = mix(178, 236, t);
        g = mix(118, 212, t);
        b = mix(84, 174, t);
        // Great Red Spot
        const dSpot = Math.hypot((lat + 0.36) * 2.6, (lon - 2.1) * 1.1);
        if (dSpot < 0.34) {
          const sMix = 1 - dSpot / 0.34;
          r = mix(r, 214, sMix * 0.82);
          g = mix(g, 82, sMix * 0.82);
          b = mix(b, 56, sMix * 0.82);
        }
      } else if (upperKey === 'SATURN') {
        const warp = fbm3(sx * 2.5, sy * 3.0, sz * 2.5, 39, 2) * 0.08;
        const band = Math.sin((sinLat + warp) * 14.0) * 0.5 + 0.5;
        r = mix(205, 238, band);
        g = mix(182, 214, band);
        b = mix(132, 168, band);
      } else if (upperKey === 'MARS') {
        const terr = fbm3(sx * 3.6, sy * 3.6, sz * 3.6, 71, 3);
        const polar = Math.abs(sinLat) > 0.87;
        r = polar ? 242 : mix(154, 218, terr);
        g = polar ? 236 : mix(68, 118, terr);
        b = polar ? 232 : mix(46, 76, terr);
      } else if (upperKey === 'VENUS') {
        const swirl = fbm3(sx * 2.8, sy * 5.2, sz * 2.8, 83, 3);
        r = mix(212, 246, swirl);
        g = mix(164, 212, swirl);
        b = mix(92, 146, swirl);
      } else if (upperKey === 'NEPTUNE' || upperKey === 'URANUS') {
        const band = Math.sin(sinLat * 10.0) * 0.5 + 0.5;
        const storm = fbm3(sx * 3.4, sy * 3.4, sz * 3.4, 105, 2);
        if (upperKey === 'NEPTUNE') {
          r = mix(34, 78, band * 0.6 + storm * 0.4);
          g = mix(76, 142, band * 0.6 + storm * 0.4);
          b = mix(196, 248, band * 0.6 + storm * 0.4);
        } else {
          r = mix(118, 174, band * 0.5 + storm * 0.5);
          g = mix(208, 238, band * 0.5 + storm * 0.5);
          b = mix(222, 246, band * 0.5 + storm * 0.5);
        }
      } else {
        // Rocky / cratered exoplanet or Mercury
        const n = fbm3(sx * 4.5, sy * 4.5, sz * 4.5, 19, 3);
        const mult = 0.65 + n * 0.65;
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
