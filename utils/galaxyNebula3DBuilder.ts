import * as THREE from 'three';
import {
  MAPPED_MILKY_WAY_SYSTEMS,
  MappedExoplanet,
  MappedStarSystem,
} from './milkyWayCatalog';
import {
  ExtragalacticLandmark,
  GALAXY_OBS_RADIUS,
  SCIENTIFIC_GALAXIES,
  ScientificGalaxyId,
} from './scientificGalaxiesCatalog';
import {
  MAPPED_MILKY_WAY_NEBULAE,
  MappedNebula,
  NebulaSpectralMode,
} from './nebulaCatalog';
import { Shared3DResources } from './celestial3DFactory';

export interface Galaxy3DPlanetOrbit {
  mesh: THREE.Mesh;
  center: THREE.Vector3;
  orbitR: number;
  speed: number;
  phase: number;
}

export interface Galaxy3DNebulaEntry {
  nebula: MappedNebula;
  gasPoints: THREE.Points;
  protostarPoints: THREE.Points;
  opticalColors: Float32Array;
  irColors: Float32Array;
}

export interface Galaxy3DSceneBundle {
  galaxyId: ScientificGalaxyId;
  group: THREE.Group;
  pickables: THREE.Object3D[];
  nebulaEntries: Galaxy3DNebulaEntry[];
  planetOrbits: Galaxy3DPlanetOrbit[];
  focusPoints: Map<string, { pos: THREE.Vector3; recommendedRadius: number }>;
  dispose: () => void;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createOrbitRing3D(radius: number, color: number, opacity: number): THREE.LineLoop {
  const segs = 48;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
  }
  const geom = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
  return new THREE.LineLoop(geom, mat);
}

/**
 * Switches all 3D volumetric nebulae smoothly between Optical (HST) and Infrared (JWST NIRCam).
 */
export function applyNebulaSpectralMode3D(
  entries: Galaxy3DNebulaEntry[],
  mode: NebulaSpectralMode
): void {
  const isIr = mode === 'jwst_ir';
  for (const entry of entries) {
    const colAttr = entry.gasPoints.geometry.attributes.color as THREE.BufferAttribute;
    colAttr.array = isIr ? entry.irColors : entry.opticalColors;
    colAttr.needsUpdate = true;
    (entry.gasPoints.material as THREE.PointsMaterial).opacity = isIr ? 0.72 : 0.88;
    // In JWST Infrared, dust turns translucent and embedded newborn protostars blaze brightly
    entry.protostarPoints.visible = true;
    (entry.protostarPoints.material as THREE.PointsMaterial).opacity = isIr ? 0.98 : 0.28;
    (entry.protostarPoints.material as THREE.PointsMaterial).size = isIr ? 9.5 : 4.5;
  }
}

function buildVolumetricNebula3D(
  nebula: MappedNebula,
  sharedRes: Shared3DResources
): { group: THREE.Group; entry: Galaxy3DNebulaEntry; pickSphere: THREE.Mesh } {
  const group = new THREE.Group();
  const basePos = new THREE.Vector3(nebula.pos.x, 10, nebula.pos.y);
  group.position.copy(basePos);

  const rand = mulberry32(nebula.seed * 73 + 17);
  const cloudCount = 260;
  const positions = new Float32Array(cloudCount * 3);
  const opticalColors = new Float32Array(cloudCount * 3);
  const irColors = new Float32Array(cloudCount * 3);

  const span = Math.max(26, nebula.visualRadius * 22);
  const optPrimary = new THREE.Color(nebula.color || '#2dd4bf');
  const optSecondary =
    nebula.archetype === 'pillars'
      ? new THREE.Color('#c084fc')
      : nebula.archetype === 'snr'
        ? new THREE.Color('#f43f5e')
        : new THREE.Color('#f472b6');
  const irWarm = new THREE.Color('#f59e0b');
  const irBlue = new THREE.Color('#38bdf8');
  const tmpCol = new THREE.Color();

  for (let i = 0; i < cloudCount; i++) {
    let px = 0;
    let py = 0;
    let pz = 0;

    if (nebula.archetype === 'pillars') {
      // Three iconic towering 3D molecular pillars
      const pillarIdx = i % 3;
      const baseOffsetX = (pillarIdx - 1) * span * 0.42;
      const baseOffsetZ = (pillarIdx === 1 ? 0.18 : -0.14) * span;
      const height = rand() * span * (pillarIdx === 0 ? 1.25 : pillarIdx === 1 ? 0.95 : 0.72);
      const radius = (1 - (height / (span * 1.3)) * 0.55) * span * 0.16 * (0.4 + rand() * 0.8);
      const ang = rand() * Math.PI * 2;
      px = baseOffsetX + Math.cos(ang) * radius;
      py = height - span * 0.45;
      pz = baseOffsetZ + Math.sin(ang) * radius;
    } else if (nebula.archetype === 'planetary') {
      // Translucent 3D expanding gas shell
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      const r = span * (0.68 + rand() * 0.25);
      px = r * Math.sin(phi) * Math.cos(theta);
      py = r * Math.cos(phi) * 0.75;
      pz = r * Math.sin(phi) * Math.sin(theta);
    } else if (nebula.archetype === 'cliffs') {
      // Dramatic 3D cosmic mountain ridge
      const u = (rand() - 0.5) * 2;
      const ridgeH = Math.sin(u * 2.8) * span * 0.35 + span * 0.25;
      px = u * span * 0.9;
      py = (rand() - 0.5) * ridgeH;
      pz = (rand() - 0.5) * span * 0.45;
    } else {
      // Volumetric diffuse emission / SNR / dark cloud
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      const r = span * Math.pow(rand(), 0.6) * 0.85;
      px = r * Math.sin(phi) * Math.cos(theta);
      py = r * Math.cos(phi) * 0.65;
      pz = r * Math.sin(phi) * Math.sin(theta);
    }

    positions[i * 3] = px;
    positions[i * 3 + 1] = py;
    positions[i * 3 + 2] = pz;

    const blend = rand();
    tmpCol.copy(optPrimary).lerp(optSecondary, blend * 0.65);
    const dim = nebula.archetype === 'dark' ? 0.42 : 0.85;
    opticalColors[i * 3] = tmpCol.r * dim;
    opticalColors[i * 3 + 1] = tmpCol.g * dim;
    opticalColors[i * 3 + 2] = tmpCol.b * dim;

    tmpCol.copy(irWarm).lerp(irBlue, blend * 0.45);
    irColors[i * 3] = tmpCol.r;
    irColors[i * 3 + 1] = tmpCol.g;
    irColors[i * 3 + 2] = tmpCol.b;
  }

  const gasGeom = new THREE.BufferGeometry();
  gasGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  gasGeom.setAttribute('color', new THREE.BufferAttribute(opticalColors, 3));
  const gasMat = new THREE.PointsMaterial({
    size: 24,
    map: sharedRes.glowTexture,
    vertexColors: true,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const gasPoints = new THREE.Points(gasGeom, gasMat);
  group.add(gasPoints);

  // Embedded newborn protostars (blaze brightly when JWST Infrared mode is active!)
  const protoCount = 36;
  const protoPos = new Float32Array(protoCount * 3);
  const protoCol = new Float32Array(protoCount * 3);
  for (let i = 0; i < protoCount; i++) {
    const idx = Math.floor(rand() * cloudCount) * 3;
    protoPos[i * 3] = positions[idx] * 0.9;
    protoPos[i * 3 + 1] = positions[idx + 1] * 0.9;
    protoPos[i * 3 + 2] = positions[idx + 2] * 0.9;
    const isRuby = rand() > 0.35;
    protoCol[i * 3] = 1.0;
    protoCol[i * 3 + 1] = isRuby ? 0.38 : 0.88;
    protoCol[i * 3 + 2] = isRuby ? 0.25 : 1.0;
  }
  const protoGeom = new THREE.BufferGeometry();
  protoGeom.setAttribute('position', new THREE.BufferAttribute(protoPos, 3));
  protoGeom.setAttribute('color', new THREE.BufferAttribute(protoCol, 3));
  const protoMat = new THREE.PointsMaterial({
    size: 5,
    map: sharedRes.glowTexture,
    vertexColors: true,
    transparent: true,
    opacity: 0.3,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const protostarPoints = new THREE.Points(protoGeom, protoMat);
  group.add(protostarPoints);

  // Invisible hit-sphere for easy 3D raycast picking
  const pickSphere = new THREE.Mesh(
    sharedRes.sphereGeom,
    new THREE.MeshBasicMaterial({ visible: false })
  );
  pickSphere.scale.setScalar(span * 0.95);
  pickSphere.userData = { nebulaId: nebula.id };
  group.add(pickSphere);

  return {
    group,
    pickSphere,
    entry: { nebula, gasPoints, protostarPoints, opticalColors, irColors },
  };
}

/**
 * Builds a complete 3D volumetric scientific galaxy scene (Milky Way or Extragalactic)
 * with 3D galactic bulge, warped spiral arms, interactive mapped star systems,
 * orbiting 3D exoplanets, extragalactic landmarks, and 3D volumetric nebulae.
 */
export function buildGalaxy3DScene(
  galaxyId: ScientificGalaxyId,
  sharedRes: Shared3DResources,
  spectralMode: NebulaSpectralMode
): Galaxy3DSceneBundle {
  const meta = SCIENTIFIC_GALAXIES[galaxyId];
  const morph = meta.morphology;
  const rand = mulberry32(morph.seed * 131 + 7);

  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const nebulaEntries: Galaxy3DNebulaEntry[] = [];
  const planetOrbits: Galaxy3DPlanetOrbit[] = [];
  const focusPoints = new Map<string, { pos: THREE.Vector3; recommendedRadius: number }>();

  // 1. 3D Volumetric Galaxy Star Cloud (5,400 stars with 3D bulge, bar, spiral arms & disk warp)
  const starCount = 5400;
  const positions = new Float32Array(starCount * 3);
  const colors = new Float32Array(starCount * 3);
  const coreCol = new THREE.Color(
    morph.coreRgb[0] / 255,
    morph.coreRgb[1] / 255,
    morph.coreRgb[2] / 255
  );
  const armCol = new THREE.Color(
    morph.armRgb[0] / 255,
    morph.armRgb[1] / 255,
    morph.armRgb[2] / 255
  );
  const h2Col = new THREE.Color('#f472b6');
  const tmpCol = new THREE.Color();

  const bulgeCount = Math.floor(starCount * 0.24);
  const companionCount = morph.companionPos ? 420 : 0;
  const diskCount = starCount - bulgeCount - companionCount;

  let writeIdx = 0;

  // 1a. 3D Ellipsoidal Galactic Bulge & Central Bar
  const bulgeR = GALAXY_OBS_RADIUS * 0.22 * morph.bulgeScale;
  for (let i = 0; i < bulgeCount; i++) {
    const u = rand();
    const v = rand();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const r = bulgeR * Math.pow(rand(), 1.65);
    const barStretch = 1 + morph.barStrength * 0.75;
    const lx = r * Math.sin(phi) * Math.cos(theta) * barStretch;
    const ly = r * Math.cos(phi) * 0.52;
    const lz = r * Math.sin(phi) * Math.sin(theta) * (1 - morph.barStrength * 0.22);

    const ca = Math.cos(morph.barAngleRad);
    const sa = Math.sin(morph.barAngleRad);
    positions[writeIdx * 3] = lx * ca - lz * sa;
    positions[writeIdx * 3 + 1] = ly;
    positions[writeIdx * 3 + 2] = lx * sa + lz * ca;

    const bright = 0.72 + rand() * 0.4;
    colors[writeIdx * 3] = Math.min(1, coreCol.r * bright);
    colors[writeIdx * 3 + 1] = Math.min(1, coreCol.g * bright);
    colors[writeIdx * 3 + 2] = Math.min(1, coreCol.b * bright);
    writeIdx++;
  }

  // 1b. 3D Logarithmic Spiral Arms & Warped Disk
  for (let i = 0; i < diskCount; i++) {
    const arm = i % Math.max(1, morph.armCount);
    const radialT = Math.pow(rand(), 0.72);
    const r = bulgeR * 0.55 + radialT * (GALAXY_OBS_RADIUS - bulgeR * 0.55);
    const armBaseAngle = (arm / Math.max(1, morph.armCount)) * Math.PI * 2;
    const spiralAngle = Math.log(Math.max(1, r / 90)) / Math.max(0.14, morph.pitch);
    const spread = (rand() - 0.5) * (0.45 + radialT * 0.72);
    const theta = armBaseAngle + spiralAngle + spread;

    // Realistic vertical exponential disk thickness + subtle 3D S-warp at outer rim
    const scaleHeight = (18 + (1 - radialT) * 32) * (galaxyId === 'sombrero' ? 1.45 : 1.0);
    const warpY = Math.sin(theta) * Math.pow(radialT, 2.2) * 58;
    const y = (rand() - 0.5) * 2 * scaleHeight * (1 - Math.abs(rand() - 0.5)) + warpY;

    positions[writeIdx * 3] = Math.cos(theta) * r;
    positions[writeIdx * 3 + 1] = y;
    positions[writeIdx * 3 + 2] = Math.sin(theta) * r;

    const isH2 = rand() < morph.h2Richness * 0.08 && Math.abs(spread) < 0.25;
    if (isH2) {
      tmpCol.copy(h2Col);
    } else {
      tmpCol.copy(coreCol).lerp(armCol, Math.min(1, radialT * 1.15));
    }
    const lum = 0.45 + rand() * 0.65;
    colors[writeIdx * 3] = tmpCol.r * lum;
    colors[writeIdx * 3 + 1] = tmpCol.g * lum;
    colors[writeIdx * 3 + 2] = tmpCol.b * lum;
    writeIdx++;
  }

  // 1c. Optional Interacting Companion Galaxy (e.g., NGC 5195 for Whirlpool M51)
  if (morph.companionPos && companionCount > 0) {
    for (let i = 0; i < companionCount; i++) {
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      const r = 240 * Math.pow(rand(), 1.4);
      positions[writeIdx * 3] = morph.companionPos.x + r * Math.sin(phi) * Math.cos(theta);
      positions[writeIdx * 3 + 1] = 35 + r * Math.cos(phi) * 0.45;
      positions[writeIdx * 3 + 2] = morph.companionPos.y + r * Math.sin(phi) * Math.sin(theta);

      colors[writeIdx * 3] = coreCol.r * 0.9;
      colors[writeIdx * 3 + 1] = coreCol.g * 0.85;
      colors[writeIdx * 3 + 2] = coreCol.b * 0.72;
      writeIdx++;
    }
  }

  const galaxyGeom = new THREE.BufferGeometry();
  galaxyGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  galaxyGeom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const galaxyMat = new THREE.PointsMaterial({
    size: 16,
    map: sharedRes.glowTexture,
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const galaxyPoints = new THREE.Points(galaxyGeom, galaxyMat);
  group.add(galaxyPoints);

  // Luminous Central Core Glow Sprite
  const coreSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: sharedRes.glowTexture,
      color: coreCol,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  coreSprite.scale.set(bulgeR * 2.6, bulgeR * 2.6, 1);
  group.add(coreSprite);

  // 2. Milky Way Mapped Star Systems, Confirmed 3D Exoplanets & 3D Volumetric Nebulae
  if (galaxyId === 'milky_way') {
    for (const sys of MAPPED_MILKY_WAY_SYSTEMS) {
      const sysPos = new THREE.Vector3(sys.pos.x, 8, sys.pos.y);
      focusPoints.set(`sys:${sys.id}`, { pos: sysPos.clone(), recommendedRadius: 85 });

      const sysGroup = new THREE.Group();
      sysGroup.position.copy(sysPos);

      // Clickable Star Core
      const starMesh = new THREE.Mesh(
        sharedRes.sphereGeom,
        new THREE.MeshBasicMaterial({ color: new THREE.Color(sys.starColor || '#fde68a') })
      );
      starMesh.scale.setScalar(6.5);
      starMesh.userData = { mwSystemId: sys.id };
      sysGroup.add(starMesh);
      pickables.push(starMesh);

      // Beacon Halo Sprite
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: sharedRes.glowTexture,
          color: new THREE.Color(sys.starColor || '#38bdf8'),
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.scale.set(28, 28, 1);
      sysGroup.add(halo);

      // Orbiting 3D Confirmed Exoplanets around this mapped star
      sys.planets.forEach((pl: MappedExoplanet, pIdx: number) => {
        const orbitR = 14 + pIdx * 8.5;
        const ring = createOrbitRing3D(
          orbitR,
          pl.habitableZone ? 0x34d399 : 0x38bdf8,
          pl.habitableZone ? 0.55 : 0.3
        );
        sysGroup.add(ring);

        const pMesh = new THREE.Mesh(
          sharedRes.sphereGeom,
          new THREE.MeshStandardMaterial({
            color: new THREE.Color(pl.color || '#60a5fa'),
            roughness: 0.55,
            emissive: new THREE.Color(pl.color || '#60a5fa'),
            emissiveIntensity: 0.32,
          })
        );
        pMesh.scale.setScalar(Math.max(2.6, Math.min(4.8, pl.visualRadius * 1.8)));
        pMesh.userData = { mwSystemId: sys.id, mwPlanetId: pl.id };
        sysGroup.add(pMesh);
        pickables.push(pMesh);

        planetOrbits.push({
          mesh: pMesh,
          center: new THREE.Vector3(0, 0, 0),
          orbitR,
          speed: 0.45 / Math.sqrt(Math.max(0.2, orbitR / 14)),
          phase: pl.initialPhase,
        });
      });

      group.add(sysGroup);
    }

    // 3D Volumetric Mapped Nebulae (Pillars of Creation, Orion M42, Carina, Crab, etc.)
    for (const neb of MAPPED_MILKY_WAY_NEBULAE) {
      const built = buildVolumetricNebula3D(neb, sharedRes);
      group.add(built.group);
      pickables.push(built.pickSphere);
      nebulaEntries.push(built.entry);
      focusPoints.set(`neb:${neb.id}`, {
        pos: new THREE.Vector3(neb.pos.x, 10, neb.pos.y),
        recommendedRadius: 115,
      });
    }
    applyNebulaSpectralMode3D(nebulaEntries, spectralMode);
  } else {
    // 3. Extragalactic Landmarks (M31 Mayall II, M33 NGC 604, LMC Tarantula, etc.)
    for (const lm of meta.landmarks) {
      const lmPos = new THREE.Vector3(lm.pos.x, 12, lm.pos.y);
      focusPoints.set(`lm:${lm.id}`, { pos: lmPos.clone(), recommendedRadius: 160 });

      const lmGroup = new THREE.Group();
      lmGroup.position.copy(lmPos);

      const lmMesh = new THREE.Mesh(
        sharedRes.sphereGeom,
        new THREE.MeshBasicMaterial({ color: new THREE.Color(lm.color || '#38bdf8') })
      );
      lmMesh.scale.setScalar(9.5);
      lmMesh.userData = { landmarkId: lm.id };
      lmGroup.add(lmMesh);
      pickables.push(lmMesh);

      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: sharedRes.glowTexture,
          color: new THREE.Color(lm.color || '#38bdf8'),
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.scale.set(44, 44, 1);
      lmGroup.add(halo);

      const ring = createOrbitRing3D(22, new THREE.Color(lm.color || '#38bdf8').getHex(), 0.55);
      lmGroup.add(ring);

      group.add(lmGroup);
    }
  }

  const dispose = () => {
    group.traverse(child => {
      if (child instanceof THREE.Points) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      } else if (child instanceof THREE.LineLoop) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      } else if (child instanceof THREE.Mesh) {
        if (child.geometry !== sharedRes.sphereGeom) {
          child.geometry.dispose();
        }
        (child.material as THREE.Material).dispose();
      } else if (child instanceof THREE.Sprite) {
        child.material.dispose();
      }
    });
  };

  return {
    galaxyId,
    group,
    pickables,
    nebulaEntries,
    planetOrbits,
    focusPoints,
    dispose,
  };
}

export function resolveMilkyWayHitFromUserData(
  userData: Record<string, unknown>
):
  | { kind: 'system'; system: MappedStarSystem }
  | { kind: 'planet'; system: MappedStarSystem; planet: MappedExoplanet }
  | { kind: 'nebula'; nebula: MappedNebula }
  | null {
  if (typeof userData.nebulaId === 'string') {
    const nebula = MAPPED_MILKY_WAY_NEBULAE.find(n => n.id === userData.nebulaId);
    return nebula ? { kind: 'nebula', nebula } : null;
  }
  if (typeof userData.mwSystemId === 'string') {
    const system = MAPPED_MILKY_WAY_SYSTEMS.find(s => s.id === userData.mwSystemId);
    if (!system) return null;
    if (typeof userData.mwPlanetId === 'string') {
      const planet = system.planets.find(p => p.id === userData.mwPlanetId);
      if (planet) return { kind: 'planet', system, planet };
    }
    return { kind: 'system', system };
  }
  return null;
}

export function resolveLandmarkFromUserData(
  galaxyId: ScientificGalaxyId,
  userData: Record<string, unknown>
): ExtragalacticLandmark | null {
  if (typeof userData.landmarkId !== 'string') return null;
  return (
    SCIENTIFIC_GALAXIES[galaxyId].landmarks.find(l => l.id === userData.landmarkId) ?? null
  );
}
