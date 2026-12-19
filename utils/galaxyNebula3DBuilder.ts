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
import {
  createRingMesh,
  getOrCreateSurfaceTexture,
  Shared3DResources,
} from './celestial3DFactory';

export interface Galaxy3DPlanetOrbit {
  mesh: THREE.Object3D;
  spinMesh?: THREE.Mesh;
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
  starSpinMeshes: THREE.Mesh[];
  beaconHalos: THREE.Sprite[];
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
    (entry.gasPoints.material as THREE.PointsMaterial).opacity = isIr ? 0.30 : 0.36;
    // In JWST Infrared, dust turns translucent and embedded newborn protostars blaze brightly
    entry.protostarPoints.visible = true;
    (entry.protostarPoints.material as THREE.PointsMaterial).opacity = isIr ? 0.92 : 0.24;
    (entry.protostarPoints.material as THREE.PointsMaterial).size = isIr ? 5.5 : 3.0;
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
  const cloudCount = 110;
  const positions = new Float32Array(cloudCount * 3);
  const opticalColors = new Float32Array(cloudCount * 3);
  const irColors = new Float32Array(cloudCount * 3);

  const span = Math.max(18, nebula.visualRadius * 15);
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
    size: 11,
    map: sharedRes.glowTexture,
    vertexColors: true,
    transparent: true,
    opacity: 0.36,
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
  const starSpinMeshes: THREE.Mesh[] = [];
  const beaconHalos: THREE.Sprite[] = [];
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
    size: 8.5,
    map: sharedRes.glowTexture,
    vertexColors: true,
    transparent: true,
    opacity: 0.72,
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
  // Uses true 2D-matched planetary scale (SYSTEM_SCALE = 2.0 -> Solar System radius ~2.92u
  // vs ~40.5u to Proxima Centauri) so neighboring stars NEVER intrude into planetary orbits.
  if (galaxyId === 'milky_way') {
    const SYSTEM_SCALE = 2.0;
    MAPPED_MILKY_WAY_SYSTEMS.forEach((sys, sysIdx) => {
      // Realistic 3D galactic disk thickness offset (Sol sits on galactic plane y = 0)
      const galacticY = sys.id === 'mw-sol' ? 0 : (((sysIdx * 37) % 29) - 14) * 1.1;
      const sysPos = new THREE.Vector3(sys.pos.x, galacticY, sys.pos.y);
      const starR = Math.max(0.14, Math.min(0.28, 0.19 * Math.cbrt(Math.max(0.1, sys.massSolar))));
      const maxOrbitR =
        sys.planets.length > 0
          ? Math.max(...sys.planets.map(p => p.visualOrbitR * SYSTEM_SCALE))
          : 0.6;
      focusPoints.set(`sys:${sys.id}`, {
        pos: sysPos.clone(),
        recommendedRadius: sys.planets.length > 0 ? Math.max(2.6, maxOrbitR * 1.95) : 2.2,
      });

      const sysGroup = new THREE.Group();
      sysGroup.position.copy(sysPos);

      // Realistic procedural convective photosphere texture for the host star
      const starTex = getOrCreateSurfaceTexture(
        sys.starPresetKey || sys.spectralType || 'STAR',
        sys.starColor || '#fde68a',
        true,
        sharedRes.surfaceTextures
      );
      const starMesh = new THREE.Mesh(
        sharedRes.sphereGeom,
        new THREE.MeshBasicMaterial({ map: starTex, color: 0xffffff })
      );
      starMesh.scale.setScalar(starR);
      starMesh.userData = { mwSystemId: sys.id };
      sysGroup.add(starMesh);
      pickables.push(starMesh);
      starSpinMeshes.push(starMesh);

      // Local stellar corona scaled tightly to the physical star radius
      const corona = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: sharedRes.glowTexture,
          color: new THREE.Color(sys.starColor || '#fde68a'),
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const coronaSize = starR * 4.5;
      corona.scale.set(coronaSize, coronaSize, 1);
      sysGroup.add(corona);

      // Distant galactic-scale beacon halo (fades out automatically when zoomed into a system)
      const beaconHalo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: sharedRes.glowTexture,
          color: new THREE.Color(sys.starColor || '#fde68a'),
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      beaconHalo.scale.set(14, 14, 1);
      sysGroup.add(beaconHalo);
      beaconHalos.push(beaconHalo);

      // Invisible pick sphere for easy clicking from galactic overview scale
      const pickStar = new THREE.Mesh(
        sharedRes.sphereGeom,
        new THREE.MeshBasicMaterial({ visible: false })
      );
      pickStar.scale.setScalar(2.6);
      pickStar.userData = { mwSystemId: sys.id };
      sysGroup.add(pickStar);
      pickables.push(pickStar);

      // Orbiting 3D Confirmed Exoplanets with realistic procedural textures, rings & atmospheres
      sys.planets.forEach((pl: MappedExoplanet) => {
        const orbitR = pl.visualOrbitR * SYSTEM_SCALE;
        const ring = createOrbitRing3D(
          orbitR,
          pl.habitableZone ? 0x34d399 : 0x38bdf8,
          pl.habitableZone ? 0.55 : 0.26
        );
        sysGroup.add(ring);

        const planetNode = new THREE.Group();
        const planetR = Math.max(0.052, Math.min(0.155, pl.visualRadius * 3.1));
        planetNode.scale.setScalar(planetR);

        const preset = (pl.presetKey || pl.name || 'PLANET').toUpperCase();
        const pTex = getOrCreateSurfaceTexture(
          preset,
          pl.color || '#60a5fa',
          false,
          sharedRes.surfaceTextures
        );
        const pMesh = new THREE.Mesh(
          sharedRes.sphereGeom,
          new THREE.MeshStandardMaterial({
            map: pTex,
            roughness: 0.65,
            metalness: 0.06,
            emissive: new THREE.Color(pl.color || '#60a5fa'),
            emissiveIntensity: 0.16,
          })
        );
        pMesh.userData = { mwSystemId: sys.id, mwPlanetId: pl.id };
        planetNode.add(pMesh);
        pickables.push(pMesh);

        // Tilted planetary ring systems for Saturn & Uranus
        if (preset.includes('SATURN')) {
          const satRing = createRingMesh(1.38, 2.42, sharedRes.saturnRingTexture, 0.46);
          satRing.userData = { mwSystemId: sys.id, mwPlanetId: pl.id };
          planetNode.add(satRing);
        } else if (preset.includes('URANUS')) {
          const urRing = createRingMesh(1.42, 1.92, sharedRes.uranusRingTexture, 1.35);
          urRing.userData = { mwSystemId: sys.id, mwPlanetId: pl.id };
          planetNode.add(urRing);
        }

        // Subtle atmospheric Fresnel rim halo for worlds with atmospheres
        const hasAtmosphere =
          preset.includes('EARTH') ||
          preset.includes('VENUS') ||
          preset.includes('NEPTUNE') ||
          preset.includes('URANUS') ||
          preset.includes('MARS') ||
          pl.habitableZone;
        if (hasAtmosphere) {
          const atmoColor = preset.includes('EARTH')
            ? 0x60a5fa
            : preset.includes('VENUS')
              ? 0xfbbf24
              : preset.includes('MARS')
                ? 0xf97316
                : 0x38bdf8;
          const atmoMesh = new THREE.Mesh(
            sharedRes.sphereGeom,
            new THREE.MeshBasicMaterial({
              color: atmoColor,
              transparent: true,
              opacity: 0.24,
              side: THREE.BackSide,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          atmoMesh.scale.setScalar(1.14);
          planetNode.add(atmoMesh);
        }

        sysGroup.add(planetNode);

        planetOrbits.push({
          mesh: planetNode,
          spinMesh: pMesh,
          center: new THREE.Vector3(0, 0, 0),
          orbitR,
          speed: 0.36 / Math.sqrt(Math.max(0.18, orbitR)),
          phase: pl.initialPhase,
        });
      });

      group.add(sysGroup);
    });

    // 3D Volumetric Mapped Nebulae (Pillars of Creation, Orion M42, Carina, Crab, etc.)
    for (const neb of MAPPED_MILKY_WAY_NEBULAE) {
      const built = buildVolumetricNebula3D(neb, sharedRes);
      group.add(built.group);
      pickables.push(built.pickSphere);
      nebulaEntries.push(built.entry);
      focusPoints.set(`neb:${neb.id}`, {
        pos: new THREE.Vector3(neb.pos.x, 10, neb.pos.y),
        recommendedRadius: 48,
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
    starSpinMeshes,
    beaconHalos,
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

export interface DeepSkyGalaxies3DBundle {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  dispose: () => void;
}

function createProceduralGalaxyTexture(
  seed: number,
  armCount: number,
  pitch: number,
  barStrength: number,
  coreRgb: [number, number, number],
  armRgb: [number, number, number],
  h2Richness: number
): THREE.CanvasTexture {
  const size = 192;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(canvas);

  const half = size / 2;
  const rand = mulberry32(seed * 97 + 13);

  // Soft golden galactic bulge & outer halo glow
  const coreGrad = ctx.createRadialGradient(half, half, 0, half, half, half * 0.46);
  coreGrad.addColorStop(0.0, `rgba(${coreRgb[0]},${coreRgb[1]},${coreRgb[2]},0.98)`);
  coreGrad.addColorStop(0.32, `rgba(${coreRgb[0]},${coreRgb[1]},${coreRgb[2]},0.48)`);
  coreGrad.addColorStop(0.7, `rgba(${armRgb[0]},${armRgb[1]},${armRgb[2]},0.12)`);
  coreGrad.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = coreGrad;
  ctx.fillRect(0, 0, size, size);

  // Optional central galactic bar
  if (barStrength > 0.25) {
    ctx.save();
    ctx.translate(half, half);
    ctx.scale(1.65, 0.42);
    const barGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, half * 0.28);
    barGrad.addColorStop(0, `rgba(${coreRgb[0]},${coreRgb[1]},${coreRgb[2]},0.7)`);
    barGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = barGrad;
    ctx.beginPath();
    ctx.arc(0, 0, half * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Logarithmic spiral arms with star-forming knots
  const dots = 1100;
  for (let i = 0; i < dots; i++) {
    const arm = i % Math.max(1, armCount);
    const t = Math.pow(rand(), 0.72);
    const r = half * (0.1 + t * 0.84);
    const baseAngle = (arm / Math.max(1, armCount)) * Math.PI * 2;
    const spiral = Math.log(Math.max(1.0, r / 6)) / Math.max(0.16, pitch);
    const jitter = (rand() - 0.5) * (0.38 + t * 0.65);
    const ang = baseAngle + spiral + jitter;
    const x = half + Math.cos(ang) * r;
    const y = half + Math.sin(ang) * r;

    const isH2 = rand() < h2Richness * 0.09 && Math.abs(jitter) < 0.25;
    const alpha = (1 - t * 0.78) * (0.28 + rand() * 0.55);
    const rad = isH2 ? 1.8 + rand() * 1.4 : 0.9 + rand() * 1.6;
    ctx.fillStyle = isH2
      ? `rgba(244,114,182,${alpha.toFixed(2)})`
      : `rgba(${Math.round(coreRgb[0] * (1 - t) + armRgb[0] * t)},${Math.round(
          coreRgb[1] * (1 - t) + armRgb[1] * t
        )},${Math.round(coreRgb[2] * (1 - t) + armRgb[2] * t)},${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds 3D deep-sky background galaxies distributed spherically around the central
 * black hole (visible when zooming out in 3D), including all 6 interactive scientific
 * galaxies (Milky Way, Andromeda M31, LMC, Triangulum M33, Whirlpool M51, Sombrero M104)
 * that can be clicked/tapped directly in 3D to dive into their volumetric observatories.
 */
export function buildDeepSkyGalaxies3D(): DeepSkyGalaxies3DBundle {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const textures: THREE.CanvasTexture[] = [];
  const sharedPlaneGeom = new THREE.PlaneGeometry(1, 1);

  const scientificPlacements: Record<
    ScientificGalaxyId,
    { pos: [number, number, number]; size: number; tilt: [number, number, number] }
  > = {
    milky_way: { pos: [-2400, 420, 1850], size: 1180, tilt: [1.05, 0.2, 0.35] },
    andromeda: { pos: [2950, 780, -2100], size: 1380, tilt: [1.22, -0.35, 0.52] },
    lmc: { pos: [-1900, -680, -2250], size: 780, tilt: [0.85, 0.4, -0.25] },
    triangulum: { pos: [2450, -520, 2650], size: 920, tilt: [0.65, -0.2, 0.4] },
    whirlpool: { pos: [650, 1450, -3700], size: 1060, tilt: [0.42, 0.15, -0.3] },
    sombrero: { pos: [-3550, -340, -620], size: 1120, tilt: [1.46, 0.12, 0.24] },
  };

  // 1. Six Interactive Scientific Galaxies (clickable to enter 3D Galaxy Observatory)
  (Object.keys(scientificPlacements) as ScientificGalaxyId[]).forEach(galId => {
    const meta = SCIENTIFIC_GALAXIES[galId];
    const pl = scientificPlacements[galId];
    const m = meta.morphology;
    const tex = createProceduralGalaxyTexture(
      m.seed,
      m.armCount,
      m.pitch,
      m.barStrength,
      m.coreRgb,
      m.armRgb,
      m.h2Richness
    );
    textures.push(tex);

    const galHolder = new THREE.Group();
    galHolder.position.set(pl.pos[0], pl.pos[1], pl.pos[2]);
    galHolder.rotation.set(pl.tilt[0], pl.tilt[1], pl.tilt[2]);

    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.94,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(sharedPlaneGeom, mat);
    mesh.scale.setScalar(pl.size);
    mesh.userData = { enterGalaxyId: galId };
    galHolder.add(mesh);
    pickables.push(mesh);

    // Subtle scientific target ring so users recognize clickable galaxies when zoomed out
    const ring = createOrbitRing3D(pl.size * 0.48, galId === 'milky_way' ? 0x38bdf8 : 0xfbbf24, 0.28);
    ring.rotation.x = Math.PI / 2;
    galHolder.add(ring);

    group.add(galHolder);
  });

  // 2. 18 Surrounding Deep-Sky Field Galaxies distributed evenly in 3D space
  const rand = mulberry32(90210);
  const bgTextures: THREE.CanvasTexture[] = [
    createProceduralGalaxyTexture(301, 2, 0.24, 0.5, [255, 228, 178], [132, 178, 255], 0.6),
    createProceduralGalaxyTexture(409, 4, 0.28, 0.1, [255, 214, 154], [164, 194, 255], 0.4),
    createProceduralGalaxyTexture(521, 2, 0.34, 0.7, [255, 236, 198], [218, 186, 148], 0.2),
  ];
  textures.push(...bgTextures);

  for (let i = 0; i < 18; i++) {
    // Golden-angle Fibonacci sphere distribution for even 3D deep-sky coverage
    const yNorm = 1 - (i / 17) * 2;
    const radiusAtY = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));
    const theta = i * 2.3999632 + rand() * 0.35;
    const dist = 4200 + rand() * 5800;

    const px = Math.cos(theta) * radiusAtY * dist;
    const py = yNorm * dist * 0.78;
    const pz = Math.sin(theta) * radiusAtY * dist;

    const tex = bgTextures[i % bgTextures.length];
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.62 + rand() * 0.25,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(sharedPlaneGeom, mat);
    mesh.position.set(px, py, pz);
    mesh.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
    const sz = 520 + rand() * 740;
    mesh.scale.setScalar(sz);
    group.add(mesh);
  }

  const dispose = () => {
    sharedPlaneGeom.dispose();
    textures.forEach(t => t.dispose());
    group.traverse(child => {
      if (child instanceof THREE.Mesh) {
        (child.material as THREE.Material).dispose();
      } else if (child instanceof THREE.LineLoop) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    });
  };

  return { group, pickables, dispose };
}
