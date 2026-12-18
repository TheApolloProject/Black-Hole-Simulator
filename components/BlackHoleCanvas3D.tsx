import React, { useRef, useEffect, useState } from 'react';
import * as THREE from 'three';
import {
  Camera3DPreset,
  CelestialObject,
  CelestialType,
  ScientificGalaxyId,
  SimulationConfig,
  StellarCollisionEventInfo,
  Vector2,
  ViewportState,
} from '../types';
import {
  getIscoRadius,
  getPhotonSphereRadius,
  getSchwarzschildRadius,
  getTidalStretch,
} from '../utils/physics';
import {
  GravitationalWaveRipple,
  MAX_EJECTA_PARTICLES,
  StellarEjectaParticle,
  StellarEventEffect,
  stepSimulation,
} from '../utils/simulationEngine';
import { TrailRingPool } from '../utils/trailPool';
import {
  BLACK_HOLE_RAYMARCH_FRAG,
  BLACK_HOLE_RAYMARCH_VERT,
  RAYMARCH_QUALITY_PROFILES,
  createBlackHoleRaymarchUniforms,
} from '../utils/blackHoleShader3D';
import {
  Body3DRecord,
  createBody3DRecord,
  createShared3DResources,
  disposeBody3DRecord,
  disposeShared3DResources,
  predictTrajectory3D,
} from '../utils/celestial3DFactory';
import {
  Galaxy3DSceneBundle,
  applyNebulaSpectralMode3D,
  buildDeepSkyGalaxies3D,
  buildGalaxy3DScene,
  resolveLandmarkFromUserData,
  resolveMilkyWayHitFromUserData,
} from '../utils/galaxyNebula3DBuilder';
import { NebulaSpectralMode } from '../utils/nebulaCatalog';
import { MilkyWayHitResult } from '../utils/milkyWayRenderer';
import { ExtragalacticLandmark } from '../utils/scientificGalaxiesCatalog';
import { MAX_TRAIL_LENGTH } from '../constants';

interface BlackHoleCanvas3DProps {
  config: SimulationConfig;
  objects: CelestialObject[];
  objectsVersion: number;
  setObjects: React.Dispatch<React.SetStateAction<CelestialObject[]>>;
  viewport: ViewportState;
  setViewport: React.Dispatch<React.SetStateAction<ViewportState>>;
  onLaunchBody: (pos: Vector2, vel: Vector2) => void;
  selectedObjectId: string | null;
  onSelectObject: (id: string | null) => void;
  isTrackingSelected: boolean;
  onStopTracking: () => void;
  cameraPreset: Camera3DPreset;
  cameraResetSignal: number;
  onChangeCameraPreset: (preset: Camera3DPreset) => void;
  onFallbackTo2D: () => void;
  onFpsUpdate?: (fps: number) => void;
  onQualityUpdate?: (tier: 'high' | 'balanced' | 'performance') => void;
  onBlackHoleMerger?: (addedMass: number, mergedName: string) => void;
  onStellarCollision?: (event: StellarCollisionEventInfo) => void;
  selectedMilkyWaySystemId?: string | null;
  selectedNebulaId?: string | null;
  nebulaSpectralMode?: NebulaSpectralMode;
  selectedLandmarkId?: string | null;
  onSelectMilkyWayTarget?: (hit: MilkyWayHitResult | null) => void;
  onSelectExtragalacticLandmark?: (landmark: ExtragalacticLandmark | null) => void;
  onEnterGalaxy?: (galaxyId: ScientificGalaxyId) => void;
}

interface SphericalCameraState {
  theta: number; // Azimuth (rad)
  phi: number; // Polar angle from +Y axis (rad)
  radius: number; // Distance from target
  target: THREE.Vector3;
}

const PRESET_VIEWS: Record<Camera3DPreset, { theta: number; phi: number; radius: number }> = {
  equatorial: { theta: 0.45, phi: 1.43, radius: 680 },
  inclined: { theta: 0.65, phi: 0.96, radius: 740 },
  polar: { theta: 0.0, phi: 0.12, radius: 860 },
  grazing: { theta: 1.15, phi: 1.36, radius: 340 },
};

const FIXED_STEP = 1 / 60;
const BASE_ZOOM_RADIUS = 740;
const LAUNCH_VELOCITY_SCALE_3D = 0.055;

// Build Flamm's paraboloid embedding grid geometry: y(r) = -depth * sqrt(rs * (r - rs))
function buildFlammFunnelGeometry(
  rs: number,
  outerRadius: number,
  radialRings: number,
  spokes: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const innerR = Math.max(rs * 1.06, 12);
  const maxDepth = Math.min(260, rs * 3.8);
  const maxFlamm = Math.sqrt(Math.max(1, rs * (outerRadius - rs)));

  const flammY = (r: number): number => {
    const clamped = Math.max(innerR, r);
    const val = Math.sqrt(Math.max(0, rs * (clamped - rs)));
    return -12 - maxDepth * (1 - val / Math.max(1, maxFlamm));
  };

  const colorAtR = (r: number): THREE.Color => {
    const t = Math.max(0, Math.min(1, (r - innerR) / (outerRadius - innerR)));
    const c = new THREE.Color();
    if (t < 0.22) {
      c.setRGB(0.95 - t * 2.2, 0.42 + t * 0.6, 0.92);
    } else {
      const fade = 1 - (t - 0.22) / 0.78;
      c.setRGB(0.14 * fade + 0.04, 0.58 * fade + 0.14, 0.88 * fade + 0.22);
    }
    return c;
  };

  const radii: number[] = [];
  for (let i = 0; i <= radialRings; i++) {
    const u = i / radialRings;
    radii.push(innerR + (outerRadius - innerR) * (u * u));
  }

  const segsPerRing = Math.max(64, spokes * 2);
  for (const r of radii) {
    const y = flammY(r);
    const col = colorAtR(r);
    for (let s = 0; s < segsPerRing; s++) {
      const a0 = (s / segsPerRing) * Math.PI * 2;
      const a1 = ((s + 1) / segsPerRing) * Math.PI * 2;
      positions.push(
        Math.cos(a0) * r,
        y,
        Math.sin(a0) * r,
        Math.cos(a1) * r,
        y,
        Math.sin(a1) * r
      );
      colors.push(col.r, col.g, col.b, col.r, col.g, col.b);
    }
  }

  for (let s = 0; s < spokes; s++) {
    const angle = (s / spokes) * Math.PI * 2;
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    for (let i = 0; i < radii.length - 1; i++) {
      const r0 = radii[i];
      const r1 = radii[i + 1];
      const c0 = colorAtR(r0);
      const c1 = colorAtR(r1);
      positions.push(ca * r0, flammY(r0), sa * r0, ca * r1, flammY(r1), sa * r1);
      colors.push(c0.r, c0.g, c0.b, c1.r, c1.g, c1.b);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geom;
}

function createHorizontalRing(
  radius: number,
  color: number,
  opacity: number,
  segments = 128
): THREE.LineLoop {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
  }
  const geom = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
  return new THREE.LineLoop(geom, mat);
}

function findBodyIdFromObject(obj: THREE.Object3D | null): string | null {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (typeof cur.userData?.bodyId === 'string') {
      return cur.userData.bodyId;
    }
    cur = cur.parent;
  }
  return null;
}

const BlackHoleCanvas3D: React.FC<BlackHoleCanvas3DProps> = ({
  config,
  objects,
  objectsVersion,
  setObjects,
  viewport,
  setViewport,
  onLaunchBody,
  selectedObjectId,
  onSelectObject,
  isTrackingSelected,
  onStopTracking,
  cameraPreset,
  cameraResetSignal,
  onChangeCameraPreset,
  onFallbackTo2D,
  onFpsUpdate,
  onQualityUpdate,
  onBlackHoleMerger,
  onStellarCollision,
  selectedMilkyWaySystemId = null,
  selectedNebulaId = null,
  nebulaSpectralMode = 'optical' as NebulaSpectralMode,
  selectedLandmarkId = null,
  onSelectMilkyWayTarget,
  onSelectExtragalacticLandmark,
  onEnterGalaxy,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [launchInclinationDeg, setLaunchInclinationDeg] = useState<number>(25);
  const [dragMode3D, setDragMode3D] = useState<'orbit' | 'pan'>('orbit');

  const configRef = useRef(config);
  const selectedIdRef = useRef(selectedObjectId);
  const isTrackingRef = useRef(isTrackingSelected);
  const launchInclinationRef = useRef<number>(launchInclinationDeg);
  const dragMode3DRef = useRef<'orbit' | 'pan'>(dragMode3D);
  const onLaunchBodyRef = useRef(onLaunchBody);
  const nebulaSpectralModeRef = useRef<NebulaSpectralMode>(nebulaSpectralMode);
  const onSelectMilkyWayTargetRef = useRef(onSelectMilkyWayTarget);
  const onSelectLandmarkRef = useRef(onSelectExtragalacticLandmark);
  const onEnterGalaxyRef = useRef(onEnterGalaxy);
  const onSelectObjectRef = useRef(onSelectObject);
  const onStopTrackingRef = useRef(onStopTracking);
  const onFpsUpdateRef = useRef(onFpsUpdate);
  const onQualityUpdateRef = useRef(onQualityUpdate);
  const onBlackHoleMergerRef = useRef(onBlackHoleMerger);
  const onStellarCollisionRef = useRef(onStellarCollision);
  const setObjectsRef = useRef(setObjects);
  const setViewportRef = useRef(setViewport);
  const lastSyncedZoomRef = useRef<number>(viewport.zoom);
  const galaxyBundleRef = useRef<Galaxy3DSceneBundle | null>(null);
  const simObjectsRef = useRef<CelestialObject[]>(objects);
  const trailPoolRef = useRef<TrailRingPool>(new TrailRingPool(MAX_TRAIL_LENGTH));
  const gwRipplesRef = useRef<GravitationalWaveRipple[]>([]);
  const stellarEventsRef = useRef<StellarEventEffect[]>([]);
  const ejectaParticlesRef = useRef<StellarEjectaParticle[]>([]);
  const lastVersionRef = useRef<number>(objectsVersion);

  const initialTargetX = -viewport.offset.x;
  const initialTargetZ = -viewport.offset.y;
  const initialRadius =
    config.activeGalaxyId !== null
      ? Math.max(24, Math.min(3600, 560 / Math.max(0.15, viewport.zoom)))
      : Math.max(140, Math.min(12000, BASE_ZOOM_RADIUS / Math.max(0.08, viewport.zoom)));

  const camTargetStateRef = useRef<SphericalCameraState>({
    theta: PRESET_VIEWS[cameraPreset].theta,
    phi: PRESET_VIEWS[cameraPreset].phi,
    radius: initialRadius,
    target: new THREE.Vector3(initialTargetX, 0, initialTargetZ),
  });
  const camCurrentStateRef = useRef<SphericalCameraState>({
    theta: PRESET_VIEWS[cameraPreset].theta,
    phi: PRESET_VIEWS[cameraPreset].phi,
    radius: initialRadius,
    target: new THREE.Vector3(initialTargetX, 0, initialTargetZ),
  });
  const pendingFocusKeyRef = useRef<string | null>(
    selectedMilkyWaySystemId
      ? `sys:${selectedMilkyWaySystemId}`
      : selectedNebulaId
        ? `neb:${selectedNebulaId}`
        : selectedLandmarkId
          ? `lm:${selectedLandmarkId}`
          : null
  );
  const presetMountedRef = useRef(false);
  const prevGalaxyIdRef = useRef<ScientificGalaxyId | null>(config.activeGalaxyId);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  useEffect(() => {
    selectedIdRef.current = selectedObjectId;
  }, [selectedObjectId]);

  useEffect(() => {
    dragMode3DRef.current = dragMode3D;
  }, [dragMode3D]);

  useEffect(() => {
    isTrackingRef.current = isTrackingSelected;
  }, [isTrackingSelected]);

  useEffect(() => {
    launchInclinationRef.current = launchInclinationDeg;
  }, [launchInclinationDeg]);

  useEffect(() => {
    onLaunchBodyRef.current = onLaunchBody;
  }, [onLaunchBody]);

  useEffect(() => {
    nebulaSpectralModeRef.current = nebulaSpectralMode;
    if (galaxyBundleRef.current) {
      applyNebulaSpectralMode3D(galaxyBundleRef.current.nebulaEntries, nebulaSpectralMode);
    }
  }, [nebulaSpectralMode]);

  useEffect(() => {
    onSelectMilkyWayTargetRef.current = onSelectMilkyWayTarget;
  }, [onSelectMilkyWayTarget]);

  useEffect(() => {
    onSelectLandmarkRef.current = onSelectExtragalacticLandmark;
  }, [onSelectExtragalacticLandmark]);

  useEffect(() => {
    onEnterGalaxyRef.current = onEnterGalaxy;
  }, [onEnterGalaxy]);

  useEffect(() => {
    onSelectObjectRef.current = onSelectObject;
    onStopTrackingRef.current = onStopTracking;
    onFpsUpdateRef.current = onFpsUpdate;
    onQualityUpdateRef.current = onQualityUpdate;
    onBlackHoleMergerRef.current = onBlackHoleMerger;
    onStellarCollisionRef.current = onStellarCollision;
    setObjectsRef.current = setObjects;
    setViewportRef.current = setViewport;
  }, [
    onSelectObject,
    onStopTracking,
    onFpsUpdate,
    onQualityUpdate,
    onBlackHoleMerger,
    onStellarCollision,
    setObjects,
    setViewport,
  ]);

  // Smoothly fly 3D camera when selecting a Milky Way system, nebula, or extragalactic landmark
  useEffect(() => {
    const key = selectedMilkyWaySystemId
      ? `sys:${selectedMilkyWaySystemId}`
      : selectedNebulaId
        ? `neb:${selectedNebulaId}`
        : selectedLandmarkId
          ? `lm:${selectedLandmarkId}`
          : null;
    pendingFocusKeyRef.current = key;
    const bundle = galaxyBundleRef.current;
    if (!bundle || !key) return;
    const focus = bundle.focusPoints.get(key);
    if (focus) {
      camTargetStateRef.current.target.copy(focus.pos);
      camTargetStateRef.current.radius = focus.recommendedRadius;
      camTargetStateRef.current.phi = 0.92;
      pendingFocusKeyRef.current = null;
    }
  }, [selectedMilkyWaySystemId, selectedNebulaId, selectedLandmarkId]);

  // Frame full 3D galaxy nicely only when newly entering a galaxy without an explicit target
  useEffect(() => {
    if (config.activeGalaxyId !== prevGalaxyIdRef.current) {
      prevGalaxyIdRef.current = config.activeGalaxyId;
      if (
        config.activeGalaxyId !== null &&
        !selectedMilkyWaySystemId &&
        !selectedNebulaId &&
        !selectedLandmarkId
      ) {
        camTargetStateRef.current.target.set(0, 0, 0);
        camTargetStateRef.current.radius = 2400;
        camTargetStateRef.current.phi = 0.88;
      }
    }
  }, [config.activeGalaxyId, selectedMilkyWaySystemId, selectedNebulaId, selectedLandmarkId]);

  // Sync external mutations (spawn, scenario load, burn, remove) into live physics ref
  useEffect(() => {
    if (objectsVersion !== lastVersionRef.current) {
      lastVersionRef.current = objectsVersion;
      simObjectsRef.current = objects.map(o => ({
        ...o,
        pos: { ...o.pos },
        vel: { ...o.vel },
      }));
      const activeIds = new Set(objects.map(o => o.id));
      trailPoolRef.current.prune(activeIds);
    }
  }, [objects, objectsVersion]);

  useEffect(() => {
    if (!presetMountedRef.current) {
      presetMountedRef.current = true;
      return;
    }
    const p = PRESET_VIEWS[cameraPreset];
    camTargetStateRef.current.theta = p.theta;
    camTargetStateRef.current.phi = p.phi;
    camTargetStateRef.current.radius = p.radius;
    if (!isTrackingRef.current && configRef.current.activeGalaxyId === null) {
      camTargetStateRef.current.target.set(0, 0, 0);
    }
  }, [cameraPreset, cameraResetSignal]);

  const syncZoomToViewportRef = useRef((radius: number) => {
    const approxZoom = Math.max(0.08, Math.min(8, BASE_ZOOM_RADIUS / Math.max(80, radius)));
    if (Math.abs(approxZoom - lastSyncedZoomRef.current) > 0.02) {
      lastSyncedZoomRef.current = approxZoom;
      setViewportRef.current(prev => ({ ...prev, zoom: approxZoom }));
    }
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglError('WebGL2 is unavailable in this browser context.');
      return;
    }

    const glCanvas = renderer.domElement;
    glCanvas.style.display = 'block';
    glCanvas.style.width = '100%';
    glCanvas.style.height = '100%';
    glCanvas.style.touchAction = 'none';
    container.innerHTML = '';
    container.appendChild(glCanvas);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('WebGL graphics context was lost. Switch to 2D or reload to recover.');
    };
    const handleContextRestored = () => setWebglError(null);
    glCanvas.addEventListener('webglcontextlost', handleContextLost);
    glCanvas.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x03050a);

    const camera = new THREE.PerspectiveCamera(
      48,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      1,
      65000
    );

    // Scientific lighting for lit 3D planets & rings
    const ambientLight = new THREE.AmbientLight(0x64748b, 0.85);
    scene.add(ambientLight);
    const diskKeyLight = new THREE.PointLight(0xffc978, 3.2, 3200, 1.1);
    diskKeyLight.position.set(0, 24, 0);
    scene.add(diskKeyLight);
    // Local stellar light that tracks the focused Milky Way system so planets have sunlit day/night sides
    const galaxyStarLight = new THREE.PointLight(0xfff4d6, 3.6, 28, 1.05);
    galaxyStarLight.visible = false;
    scene.add(galaxyStarLight);
    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.65);
    rimLight.position.set(-450, 360, -320);
    scene.add(rimLight);

    const sharedRes = createShared3DResources();

    // 1. Fullscreen GLSL Relativistic Schwarzschild Black Hole Raymarcher
    const initialRs = getSchwarzschildRadius(configRef.current.blackHoleMass);
    let lastBuiltRs = initialRs;
    const isMobileGpu =
      window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768;
    let resolvedQuality: 'high' | 'balanced' | 'performance' =
      configRef.current.qualityTier === 'auto'
        ? isMobileGpu
          ? 'balanced'
          : 'high'
        : configRef.current.qualityTier;

    const raymarchUniforms = createBlackHoleRaymarchUniforms(
      initialRs,
      configRef.current.showLensing,
      configRef.current.renderMode !== 'wireframe',
      configRef.current.showDopplerDisk,
      configRef.current.deepSkyExposure,
      resolvedQuality
    );
    const raymarchGeom = new THREE.PlaneGeometry(2, 2);
    const raymarchMat = new THREE.ShaderMaterial({
      vertexShader: BLACK_HOLE_RAYMARCH_VERT,
      fragmentShader: BLACK_HOLE_RAYMARCH_FRAG,
      uniforms: raymarchUniforms,
      depthTest: false,
      depthWrite: false,
    });
    const raymarchQuad = new THREE.Mesh(raymarchGeom, raymarchMat);
    raymarchQuad.frustumCulled = false;
    raymarchQuad.renderOrder = -100;
    scene.add(raymarchQuad);

    // 2. Central Black Hole Depth Occluder & Reference Geometry
    const bhGroup = new THREE.Group();
    scene.add(bhGroup);

    const horizonGeom = new THREE.SphereGeometry(1, 48, 36);
    const horizonMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      colorWrite: false,
      depthWrite: true,
    });
    const horizonMesh = new THREE.Mesh(horizonGeom, horizonMat);
    horizonMesh.scale.setScalar(initialRs);
    horizonMesh.renderOrder = -10;
    bhGroup.add(horizonMesh);

    const photonShellGeom = new THREE.SphereGeometry(1.5, 32, 24);
    const photonShellMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.14,
    });
    const photonShellMesh = new THREE.Mesh(photonShellGeom, photonShellMat);
    photonShellMesh.scale.setScalar(initialRs);
    bhGroup.add(photonShellMesh);

    // 3. Reference Rings (1.0 Rs, 1.5 Rs, 3.0 Rs)
    const refRingsGroup = new THREE.Group();
    refRingsGroup.add(
      createHorizontalRing(1.0, 0xf43f5e, 0.7),
      createHorizontalRing(1.5, 0x38bdf8, 0.65),
      createHorizontalRing(3.0, 0xf59e0b, 0.55)
    );
    refRingsGroup.scale.setScalar(initialRs);
    scene.add(refRingsGroup);

    // 4. Flamm's Paraboloid Spacetime Curvature Funnel
    let funnelGeom = buildFlammFunnelGeometry(initialRs, 950, 22, 36);
    const funnelMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.42,
    });
    const funnelLines = new THREE.LineSegments(funnelGeom, funnelMat);
    scene.add(funnelLines);

    // 5. Dynamic Celestial Bodies, Orbital Trails, Velocity Arrows & Astrophysical FX
    const bodiesGroup = new THREE.Group();
    scene.add(bodiesGroup);
    const trailsGroup = new THREE.Group();
    scene.add(trailsGroup);
    const vectorsGroup = new THREE.Group();
    scene.add(vectorsGroup);
    const fxGroup = new THREE.Group();
    scene.add(fxGroup);

    // 3D Roche-Lobe Plasma Bridge lines (rebuilt dynamically when close binaries interact)
    const rocheGeom = new THREE.BufferGeometry();
    const rochePositions = new Float32Array(120 * 3);
    rocheGeom.setAttribute('position', new THREE.BufferAttribute(rochePositions, 3));
    rocheGeom.setDrawRange(0, 0);
    const rocheMat = new THREE.LineBasicMaterial({
      color: 0xfb923c,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
    });
    const rocheLines = new THREE.LineSegments(rocheGeom, rocheMat);
    rocheLines.frustumCulled = false;
    fxGroup.add(rocheLines);

    // 3D Supernova / Kilonova / Nova Ejecta Particle Cloud
    const ejectaPositions = new Float32Array(MAX_EJECTA_PARTICLES * 3);
    const ejectaColors = new Float32Array(MAX_EJECTA_PARTICLES * 3);
    const ejectaGeom = new THREE.BufferGeometry();
    ejectaGeom.setAttribute('position', new THREE.BufferAttribute(ejectaPositions, 3));
    ejectaGeom.setAttribute('color', new THREE.BufferAttribute(ejectaColors, 3));
    ejectaGeom.setDrawRange(0, 0);
    const ejectaMat = new THREE.PointsMaterial({
      size: 14,
      map: sharedRes.glowTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ejectaPoints = new THREE.Points(ejectaGeom, ejectaMat);
    ejectaPoints.frustumCulled = false;
    fxGroup.add(ejectaPoints);

    // Reusable pools for 3D Gravitational Wave Ripples & Stellar Collision Shockwaves
    const gwRipplePool: THREE.Mesh[] = [];
    const gwRingGeom = new THREE.TorusGeometry(1, 0.018, 10, 72);
    gwRingGeom.rotateX(Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(
        gwRingGeom,
        new THREE.MeshBasicMaterial({
          color: 0xa78bfa,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      m.visible = false;
      fxGroup.add(m);
      gwRipplePool.push(m);
    }

    const shockwavePool: THREE.Mesh[] = [];
    const shockGeom = new THREE.SphereGeometry(1, 24, 18);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(
        shockGeom,
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0,
          wireframe: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      m.visible = false;
      fxGroup.add(m);
      shockwavePool.push(m);
    }

    // 6. 3D Launch Inclination Plane Reticle & Live Predicted 3D Trajectory
    const launchPlaneGroup = new THREE.Group();
    const launchDiscGeom = new THREE.RingGeometry(45, 720, 72, 1);
    launchDiscGeom.rotateX(-Math.PI / 2);
    const launchDiscMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const launchDiscMesh = new THREE.Mesh(launchDiscGeom, launchDiscMat);
    const launchOuterRing = createHorizontalRing(720, 0x22d3ee, 0.32, 96);
    const launchInnerRing = createHorizontalRing(360, 0x22d3ee, 0.2, 72);
    launchPlaneGroup.add(launchDiscMesh, launchOuterRing, launchInnerRing);
    launchPlaneGroup.visible = false;
    scene.add(launchPlaneGroup);

    const launchPredPositions = new Float32Array(220 * 3);
    const launchPredGeom = new THREE.BufferGeometry();
    launchPredGeom.setAttribute('position', new THREE.BufferAttribute(launchPredPositions, 3));
    launchPredGeom.setDrawRange(0, 0);
    const launchPredMat = new THREE.LineBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.92,
    });
    const launchPredLine = new THREE.Line(launchPredGeom, launchPredMat);
    launchPredLine.frustumCulled = false;
    launchPredLine.visible = false;
    scene.add(launchPredLine);

    const launchArrow = new THREE.ArrowHelper(
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(),
      1,
      0x38bdf8,
      14,
      9
    );
    launchArrow.visible = false;
    scene.add(launchArrow);

    const selectionRingGeom = new THREE.RingGeometry(1.45, 1.72, 48);
    const selectionRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    });
    const selectionRingMesh = new THREE.Mesh(selectionRingGeom, selectionRingMat);
    selectionRingMesh.visible = false;
    scene.add(selectionRingMesh);

    const bodyRecords = new Map<string, Body3DRecord>();
    const trailLines = new Map<
      string,
      { line: THREE.Line; positions: Float32Array; geom: THREE.BufferGeometry }
    >();
    const velocityArrows = new Map<string, THREE.ArrowHelper>();

    // 7. 3D Deep-Sky Background Galaxies (visible when zooming out in 3D, clickable to enter)
    const deepSkyGalaxies3D = buildDeepSkyGalaxies3D();
    scene.add(deepSkyGalaxies3D.group);

    // 8. Dynamic 3D Volumetric Galaxy & Nebula Container (built on demand when activeGalaxyId != null)
    const galaxyRootGroup = new THREE.Group();
    scene.add(galaxyRootGroup);
    let mountedGalaxyId: ScientificGalaxyId | null = null;

    const ensureGalaxyMounted = (nextGalaxyId: ScientificGalaxyId | null) => {
      if (nextGalaxyId === mountedGalaxyId) return;
      if (galaxyBundleRef.current) {
        galaxyRootGroup.remove(galaxyBundleRef.current.group);
        galaxyBundleRef.current.dispose();
        galaxyBundleRef.current = null;
      }
      mountedGalaxyId = nextGalaxyId;
      if (nextGalaxyId !== null) {
        const bundle = buildGalaxy3DScene(nextGalaxyId, sharedRes, nebulaSpectralModeRef.current);
        galaxyBundleRef.current = bundle;
        galaxyRootGroup.add(bundle.group);
        // Apply any queued focus target (e.g. switching 2D -> 3D at Solar System, or jumping to Helix / HR 8799)
        const pendingKey = pendingFocusKeyRef.current;
        if (pendingKey) {
          const focus = bundle.focusPoints.get(pendingKey);
          if (focus) {
            camTargetStateRef.current.target.copy(focus.pos);
            camTargetStateRef.current.radius = focus.recommendedRadius;
            camTargetStateRef.current.phi = 0.92;
            camCurrentStateRef.current.target.copy(focus.pos);
            camCurrentStateRef.current.radius = focus.recommendedRadius;
            pendingFocusKeyRef.current = null;
          }
        }
      }
    };

    // Pointer interaction (Orbit / Pan / Zoom / Multi-Touch Pinch / Click-to-Select / 3D Launch)
    const activePointers = new Map<number, { x: number; y: number }>();
    let prevPinchDist = 0;
    let prevPinchMidX = 0;
    let prevPinchMidY = 0;
    let isDragging = false;
    let isLaunching3D = false;
    let dragButton = 0;
    let pointerDownX = 0;
    let pointerDownY = 0;
    let lastX = 0;
    let lastY = 0;
    let movedDistance = 0;
    const launchStartWorld = new THREE.Vector3();
    const launchCurrentWorld = new THREE.Vector3();
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const launchPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

    const updateLaunchPlaneNormal = () => {
      const incRad = (launchInclinationRef.current * Math.PI) / 180;
      launchPlane.normal.set(0, Math.cos(incRad), Math.sin(incRad)).normalize();
      launchPlane.constant = 0;
    };

    const raycastToLaunchPlane = (clientX: number, clientY: number, out: THREE.Vector3): boolean => {
      const rect = glCanvas.getBoundingClientRect();
      ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      updateLaunchPlaneNormal();
      return raycaster.ray.intersectPlane(launchPlane, out) !== null;
    };

    const onPointerDown = (e: PointerEvent) => {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      glCanvas.setPointerCapture(e.pointerId);

      // Two-finger pinch-to-zoom & pan on mobile/tablet
      if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        prevPinchDist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        prevPinchMidX = (pts[0].x + pts[1].x) * 0.5;
        prevPinchMidY = (pts[0].y + pts[1].y) * 0.5;
        isDragging = false;
        isLaunching3D = false;
        launchArrow.visible = false;
        launchPredLine.visible = false;
        movedDistance = 999;
        return;
      }

      isDragging = true;
      dragButton = e.button;
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
      lastX = e.clientX;
      lastY = e.clientY;
      movedDistance = 0;

      // Left-drag in Launch mode starts 3D inclined slingshot launch (only in Black Hole sandbox)
      if (
        configRef.current.activeGalaxyId === null &&
        configRef.current.interactionMode === 'launch' &&
        e.button === 0 &&
        !e.shiftKey
      ) {
        if (raycastToLaunchPlane(e.clientX, e.clientY, launchStartWorld)) {
          isLaunching3D = true;
          launchCurrentWorld.copy(launchStartWorld);
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (activePointers.has(e.pointerId)) {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      // Two-finger pinch zoom + simultaneous two-finger pan
      if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        const curDist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        const curMidX = (pts[0].x + pts[1].x) * 0.5;
        const curMidY = (pts[0].y + pts[1].y) * 0.5;
        const camTarget = camTargetStateRef.current;

        if (prevPinchDist > 0) {
          const minR = configRef.current.activeGalaxyId !== null ? 0.35 : 95;
          const zoomRatio = prevPinchDist / curDist;
          camTarget.radius = Math.max(minR, Math.min(14500, camTarget.radius * zoomRatio));
        }

        const dxMid = curMidX - prevPinchMidX;
        const dyMid = curMidY - prevPinchMidY;
        if (Math.hypot(dxMid, dyMid) > 0.5) {
          if (isTrackingRef.current) onStopTrackingRef.current();
          const panScale = camTarget.radius * 0.0014;
          const right = new THREE.Vector3();
          const up = new THREE.Vector3();
          camera.matrix.extractBasis(right, up, new THREE.Vector3());
          camTarget.target.addScaledVector(right, -dxMid * panScale);
          camTarget.target.addScaledVector(up, dyMid * panScale);
        }

        prevPinchDist = curDist;
        prevPinchMidX = curMidX;
        prevPinchMidY = curMidY;
        return;
      }

      if (!isDragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      movedDistance += Math.hypot(dx, dy);

      if (isLaunching3D) {
        if (raycastToLaunchPlane(e.clientX, e.clientY, launchCurrentWorld)) {
          // Pull-back slingshot vector: vel = (start - current) * scale
          const velWorld = new THREE.Vector3()
            .subVectors(launchStartWorld, launchCurrentWorld)
            .multiplyScalar(LAUNCH_VELOCITY_SCALE_3D);
          const dragLen = launchStartWorld.distanceTo(launchCurrentWorld);

          if (dragLen > 6) {
            const dir = velWorld.clone().normalize();
            launchArrow.visible = true;
            launchArrow.position.copy(launchStartWorld);
            launchArrow.setDirection(dir);
            launchArrow.setLength(Math.min(240, dragLen * 0.85), 14, 9);

            // Convert Three.js (x, y_up, z_depth) -> Sim (x, y=z_depth, z=y_up)
            const pred = predictTrajectory3D(
              { x: launchStartWorld.x, y: launchStartWorld.z, z: launchStartWorld.y },
              { x: velWorld.x, y: velWorld.z, z: velWorld.y },
              configRef.current.blackHoleMass,
              configRef.current.enableTimeDilation,
              200
            );
            const count = Math.min(pred.points.length, 220);
            for (let i = 0; i < count; i++) {
              launchPredPositions[i * 3] = pred.points[i].x;
              launchPredPositions[i * 3 + 1] = pred.points[i].y;
              launchPredPositions[i * 3 + 2] = pred.points[i].z;
            }
            (launchPredGeom.attributes.position as THREE.BufferAttribute).needsUpdate = true;
            launchPredGeom.setDrawRange(0, count);
            launchPredMat.color.set(
              pred.outcome === 'capture'
                ? 0xf43f5e
                : pred.outcome === 'escape'
                  ? 0xf59e0b
                  : 0x34d399
            );
            launchPredLine.visible = count > 1;
          }
        }
        return;
      }

      const camTarget = camTargetStateRef.current;
      const isSwapDrag = dragButton === 2 || e.shiftKey;
      const shouldPan =
        dragButton === 1 || (dragMode3DRef.current === 'pan' ? !isSwapDrag : isSwapDrag);
      if (shouldPan) {
        if (isTrackingRef.current) onStopTrackingRef.current();
        const panScale = camTarget.radius * 0.0014;
        const right = new THREE.Vector3();
        const up = new THREE.Vector3();
        camera.matrix.extractBasis(right, up, new THREE.Vector3());
        camTarget.target.addScaledVector(right, -dx * panScale);
        camTarget.target.addScaledVector(up, dy * panScale);
      } else {
        camTarget.theta -= dx * 0.0065;
        camTarget.phi = Math.max(0.06, Math.min(Math.PI - 0.06, camTarget.phi - dy * 0.0065));
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) {
        prevPinchDist = 0;
      }
      try {
        glCanvas.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if capture was already released
      }
      if (!isDragging) return;
      isDragging = false;

      if (isLaunching3D) {
        isLaunching3D = false;
        launchArrow.visible = false;
        launchPredLine.visible = false;
        if (launchStartWorld.distanceTo(launchCurrentWorld) > 10) {
          const velWorld = new THREE.Vector3()
            .subVectors(launchStartWorld, launchCurrentWorld)
            .multiplyScalar(LAUNCH_VELOCITY_SCALE_3D);
          // Map Three.js (x, y_up, z_depth) -> Sim (x, y=z_depth, z=y_up)
          onLaunchBodyRef.current(
            { x: launchStartWorld.x, y: launchStartWorld.z, z: launchStartWorld.y },
            { x: velWorld.x, y: velWorld.z, z: velWorld.y }
          );
          return;
        }
      }

      // Short click without drag -> 3D raycast pick (Galaxy target or Sandbox body)
      if (movedDistance < 6 && Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY) < 6) {
        const rect = glCanvas.getBoundingClientRect();
        ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(ndc, camera);

        const activeGal = configRef.current.activeGalaxyId;
        if (activeGal !== null && galaxyBundleRef.current) {
          const hits = raycaster.intersectObjects(galaxyBundleRef.current.pickables, false);
          if (hits.length > 0) {
            const ud = hits[0].object.userData as Record<string, unknown>;
            if (activeGal === 'milky_way') {
              const mwHit = resolveMilkyWayHitFromUserData(ud);
              if (mwHit && onSelectMilkyWayTargetRef.current) {
                onSelectMilkyWayTargetRef.current(mwHit);
              }
            } else {
              const lm = resolveLandmarkFromUserData(activeGal, ud);
              if (lm && onSelectLandmarkRef.current) {
                onSelectLandmarkRef.current(lm);
              }
            }
          }
          return;
        }

        const groups = Array.from(bodyRecords.values()).map(r => r.group);
        const hits = raycaster.intersectObjects(groups, true);
        if (hits.length > 0) {
          onSelectObjectRef.current(findBodyIdFromObject(hits[0].object));
        } else {
          // Check clickable 3D deep-sky galaxies (Milky Way, Andromeda, LMC, M33, M51, Sombrero)
          const galHits = raycaster.intersectObjects(deepSkyGalaxies3D.pickables, false);
          if (galHits.length > 0) {
            const enterId = galHits[0].object.userData?.enterGalaxyId as ScientificGalaxyId | undefined;
            if (enterId && onEnterGalaxyRef.current) {
              onEnterGalaxyRef.current(enterId);
              return;
            }
          }
          onSelectObjectRef.current(null);
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const camTarget = camTargetStateRef.current;
      const minR = configRef.current.activeGalaxyId !== null ? 0.35 : 95;
      const factor = Math.exp(e.deltaY * 0.0012);
      camTarget.radius = Math.max(minR, Math.min(14500, camTarget.radius * factor));
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    // Keyboard panning (Arrow keys / WASD) for smooth 3D left/right/up/down navigation
    const pressedKeys = new Set<string>();
    const PAN_KEYS = new Set([
      'ArrowLeft',
      'ArrowRight',
      'ArrowUp',
      'ArrowDown',
      'KeyA',
      'KeyD',
      'KeyW',
      'KeyS',
    ]);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (PAN_KEYS.has(e.code)) {
        if (e.code.startsWith('Arrow')) e.preventDefault();
        pressedKeys.add(e.code);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      pressedKeys.delete(e.code);
    };
    const onWindowBlur = () => {
      pressedKeys.clear();
    };

    glCanvas.addEventListener('pointerdown', onPointerDown);
    glCanvas.addEventListener('pointermove', onPointerMove);
    glCanvas.addEventListener('pointerup', onPointerUp);
    glCanvas.addEventListener('pointercancel', onPointerUp);
    glCanvas.addEventListener('wheel', onWheel, { passive: false });
    glCanvas.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      const profile = RAYMARCH_QUALITY_PROFILES[resolvedQuality];
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.maxDpr));
      renderer.setSize(w, h, false);
    };
    handleResize();
    window.addEventListener('resize', handleResize);

    // Reusable scratch vectors (zero per-frame GC)
    const tmpRadialDir = new THREE.Vector3();
    const tmpQuat = new THREE.Quaternion();
    const unitX = new THREE.Vector3(1, 0, 0);
    const tmpColor = new THREE.Color();
    const tmpPanRight = new THREE.Vector3();
    const tmpPanUp = new THREE.Vector3();
    const tmpPanFwd = new THREE.Vector3();

    let rafId = 0;
    let lastFrameSec = 0;
    let accumulator = 0;
    let lastHudSyncMs = 0;
    let fpsCounter = 0;
    let lastFpsMs = performance.now();

    const animate = (nowMs: number) => {
      rafId = requestAnimationFrame(animate);
      if (document.hidden) return;

      const nowSec = nowMs / 1000;
      if (lastFrameSec === 0) lastFrameSec = nowSec;
      const frameDt = Math.min(0.05, Math.max(0, nowSec - lastFrameSec));
      lastFrameSec = nowSec;

      const cfg = configRef.current;

      // Fixed-timestep shared 2D/3D physics
      accumulator += frameDt;
      let steps = 0;
      while (accumulator >= FIXED_STEP && steps < 3) {
        if (!cfg.isPaused && cfg.activeGalaxyId === null) {
          const result = stepSimulation(simObjectsRef.current, {
            config: cfg,
            fixedDt: FIXED_STEP,
            nowSec,
            gwRipples: gwRipplesRef.current,
            stellarEvents: stellarEventsRef.current,
            ejectaParticles: ejectaParticlesRef.current,
            recordTrailPoint: (id, x, y, z) => {
              trailPoolRef.current.push(id, x, y, z);
            },
          });
          simObjectsRef.current = result.objects;
          ejectaParticlesRef.current = result.ejectaParticles;
          if (result.centralMergers.length > 0 && onBlackHoleMergerRef.current) {
            result.centralMergers.forEach(m => onBlackHoleMergerRef.current?.(m.addedMass, m.name));
          }
          if (result.stellarCollisionNotices.length > 0 && onStellarCollisionRef.current) {
            result.stellarCollisionNotices.forEach(ev => onStellarCollisionRef.current?.(ev));
          }
        }
        accumulator -= FIXED_STEP;
        steps += 1;
      }

      // Update Black Hole scale & Flamm's Paraboloid if mass changed
      const rs = getSchwarzschildRadius(cfg.blackHoleMass);
      if (Math.abs(rs - lastBuiltRs) > 0.25) {
        lastBuiltRs = rs;
        horizonMesh.scale.setScalar(rs);
        photonShellMesh.scale.setScalar(rs);
        refRingsGroup.scale.setScalar(rs);

        const newFunnel = buildFlammFunnelGeometry(rs, Math.max(950, rs * 22), 22, 36);
        funnelLines.geometry.dispose();
        funnelLines.geometry = newFunnel;
        funnelGeom = newFunnel;
      }

      // Overlay visibility & adaptive raymarch shader uniforms
      const inGalaxyMode = cfg.activeGalaxyId !== null;
      ensureGalaxyMounted(cfg.activeGalaxyId);

      const isWireframe = cfg.renderMode === 'wireframe';
      deepSkyGalaxies3D.group.visible = !inGalaxyMode;
      funnelLines.visible = !inGalaxyMode && cfg.showGrid;
      refRingsGroup.visible = !inGalaxyMode && cfg.showReferenceRings;
      photonShellMesh.visible = !inGalaxyMode && (cfg.showReferenceRings || isWireframe);
      bhGroup.visible = !inGalaxyMode;
      bodiesGroup.visible = !inGalaxyMode;
      trailsGroup.visible = !inGalaxyMode;
      vectorsGroup.visible = !inGalaxyMode;
      fxGroup.visible = !inGalaxyMode;
      horizonMat.colorWrite = isWireframe;
      raymarchQuad.visible = !inGalaxyMode && !isWireframe;

      // Animate 3D galaxy exoplanet orbits, axial spins & local host-star sunlight when in galaxy mode
      galaxyStarLight.visible = inGalaxyMode;
      diskKeyLight.visible = !inGalaxyMode;
      if (inGalaxyMode && galaxyBundleRef.current) {
        const bundle = galaxyBundleRef.current;
        const spinDt = cfg.isPaused ? 0 : frameDt * Math.max(0.25, cfg.timeScale);
        for (const orb of bundle.planetOrbits) {
          const ang = orb.phase + nowSec * orb.speed * (cfg.isPaused ? 0 : Math.max(0.2, cfg.timeScale));
          orb.mesh.position.set(
            orb.center.x + Math.cos(ang) * orb.orbitR,
            orb.center.y,
            orb.center.z + Math.sin(ang) * orb.orbitR
          );
          if (orb.spinMesh && spinDt > 0) {
            orb.spinMesh.rotation.y += spinDt * 0.65;
          }
        }
        if (spinDt > 0) {
          for (const starMesh of bundle.starSpinMeshes) {
            starMesh.rotation.y += spinDt * 0.18;
          }
        }
        // Fade distant galactic beacon halos cleanly when zooming into planetary scale
        const beaconAlpha = Math.max(0, Math.min(0.85, (camCurrentStateRef.current.radius - 16) / 60));
        for (const bhSprite of bundle.beaconHalos) {
          bhSprite.visible = beaconAlpha > 0.02;
          bhSprite.material.opacity = beaconAlpha;
        }
        // Position local sunlight at the focused host star so planets show realistic day/night sides
        galaxyStarLight.position.copy(camCurrentStateRef.current.target);
        galaxyStarLight.position.y += 0.15;
      }

      // Dynamic camera near-plane so close-up 3D planets never clip while keeping deep-sky depth precision
      const desiredNear = inGalaxyMode && camCurrentStateRef.current.radius < 35 ? 0.04 : 1.0;
      if (Math.abs(camera.near - desiredNear) > 0.01) {
        camera.near = desiredNear;
        camera.updateProjectionMatrix();
      }

      // Inclined Launch Plane visual reticle when in launch mode
      launchPlaneGroup.visible = !inGalaxyMode && cfg.interactionMode === 'launch';
      if (launchPlaneGroup.visible) {
        launchPlaneGroup.rotation.x = (launchInclinationRef.current * Math.PI) / 180;
      }

      const qualityProfile = RAYMARCH_QUALITY_PROFILES[resolvedQuality];
      raymarchUniforms.uRs.value = rs;
      raymarchUniforms.uTime.value = nowSec;
      raymarchUniforms.uShowLensing.value = cfg.showLensing ? 1.0 : 0.0;
      raymarchUniforms.uShowDisk.value = isWireframe ? 0.0 : 1.0;
      raymarchUniforms.uShowDoppler.value = cfg.showDopplerDisk ? 1.0 : 0.0;
      raymarchUniforms.uExposure.value = cfg.deepSkyExposure;
      raymarchUniforms.uMaxSteps.value = qualityProfile.maxSteps;
      raymarchUniforms.uStepScale.value = qualityProfile.stepScale;

      // Smoothly track selected body in 3D if enabled
      const liveObjects = simObjectsRef.current;
      if (isTrackingRef.current && selectedIdRef.current) {
        const tracked = liveObjects.find(o => o.id === selectedIdRef.current);
        if (tracked) {
          camTargetStateRef.current.target.set(
            tracked.pos.x,
            tracked.pos.z ?? 0,
            tracked.pos.y
          );
        }
      }

      // Smoothly damp spherical camera toward target
      const cur = camCurrentStateRef.current;
      const tgt = camTargetStateRef.current;

      // Apply continuous keyboard panning (WASD / Arrow keys)
      if (pressedKeys.size > 0) {
        let panX = 0;
        let panY = 0;
        if (pressedKeys.has('ArrowLeft') || pressedKeys.has('KeyA')) panX -= 1;
        if (pressedKeys.has('ArrowRight') || pressedKeys.has('KeyD')) panX += 1;
        if (pressedKeys.has('ArrowUp') || pressedKeys.has('KeyW')) panY += 1;
        if (pressedKeys.has('ArrowDown') || pressedKeys.has('KeyS')) panY -= 1;
        if (panX !== 0 || panY !== 0) {
          if (isTrackingRef.current) onStopTrackingRef.current();
          const panSpeed = tgt.radius * 0.85 * frameDt;
          camera.matrix.extractBasis(tmpPanRight, tmpPanUp, tmpPanFwd);
          tgt.target.addScaledVector(tmpPanRight, panX * panSpeed);
          tgt.target.addScaledVector(tmpPanUp, panY * panSpeed);
        }
      }

      const damp = 1 - Math.exp(-frameDt * 9.5);
      cur.theta += (tgt.theta - cur.theta) * damp;
      cur.phi += (tgt.phi - cur.phi) * damp;
      cur.radius += (tgt.radius - cur.radius) * damp;
      cur.target.lerp(tgt.target, damp);

      const sinPhi = Math.sin(cur.phi);
      camera.position.set(
        cur.target.x + cur.radius * sinPhi * Math.cos(cur.theta),
        cur.target.y + cur.radius * Math.cos(cur.phi),
        cur.target.z + cur.radius * sinPhi * Math.sin(cur.theta)
      );
      camera.lookAt(cur.target);
      camera.updateMatrixWorld();
      raymarchUniforms.uCamPos.value.copy(camera.position);
      raymarchUniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
      raymarchUniforms.uCamWorld.value.copy(camera.matrixWorld);

      // Sync 3D textured bodies, tidal spaghettification, trails, and velocity arrows (sandbox only)
      const activeIds = new Set<string>();
      let selectedPos: THREE.Vector3 | null = null;
      let selectedRadius = 10;

      if (!inGalaxyMode) {
      for (let i = 0; i < liveObjects.length; i++) {
        const obj = liveObjects[i];
        activeIds.add(obj.id);

        const wx = obj.pos.x;
        const wy = obj.pos.z ?? 0;
        const wz = obj.pos.y;
        const dist = Math.hypot(wx, wy, wz);
        const visualRadius =
          obj.type === CelestialType.BLACK_HOLE
            ? Math.max(9, getSchwarzschildRadius(obj.mass))
            : Math.max(6, obj.radius * (cfg.scaleMode === 'logarithmic' ? 0.92 : 1.18));

        let record = bodyRecords.get(obj.id);
        if (!record) {
          record = createBody3DRecord(obj, sharedRes);
          bodiesGroup.add(record.group);
          bodyRecords.set(obj.id, record);
        }

        record.group.position.set(wx, wy, wz);

        // Axial spin (planets rotate gently; pulsars sweep their twin beams rapidly)
        if (record.spinNode && !cfg.isPaused) {
          record.spinNode.rotation.y += frameDt * record.spinSpeed * Math.max(0.25, cfg.timeScale);
        }

        // Radial Tidal Stretching (Spaghettification) near the Event Horizon
        const stretch =
          obj.type === CelestialType.BLACK_HOLE
            ? 1
            : getTidalStretch(dist, rs, obj.radius);
        if (stretch > 1.03 && dist > 1) {
          tmpRadialDir.set(wx / dist, wy / dist, wz / dist);
          tmpQuat.setFromUnitVectors(unitX, tmpRadialDir);
          record.group.quaternion.copy(tmpQuat);
          const perpScale = visualRadius / Math.sqrt(stretch);
          record.group.scale.set(visualRadius * stretch, perpScale, perpScale);
        } else {
          record.group.quaternion.identity();
          record.group.scale.setScalar(visualRadius);
        }

        // Subtle gravitational redshift glow inside 4.5 Rs for lit bodies
        if (record.coreMesh.material instanceof THREE.MeshStandardMaterial) {
          const redT = Math.max(0, Math.min(1, (rs * 4.5 - dist) / Math.max(1, rs * 3.5)));
          if (redT > 0.02) {
            tmpColor.copy(record.baseColor).lerp(new THREE.Color(0xdc2626), redT * 0.85);
            record.coreMesh.material.emissive.copy(tmpColor);
            record.coreMesh.material.emissiveIntensity = 0.14 + redT * 0.65;
          } else {
            record.coreMesh.material.emissive.copy(record.baseColor);
            record.coreMesh.material.emissiveIntensity = 0.14;
          }
        }

        if (obj.id === selectedIdRef.current) {
          selectedPos = record.group.position;
          selectedRadius = visualRadius;
        }

        // 3D Orbital Trail
        let trailEntry = trailLines.get(obj.id);
        if (!trailEntry) {
          const positions = new Float32Array(MAX_TRAIL_LENGTH * 3);
          const geom = new THREE.BufferGeometry();
          geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
          geom.setDrawRange(0, 0);
          const mat = new THREE.LineBasicMaterial({
            color: new THREE.Color(obj.color || '#38bdf8'),
            transparent: true,
            opacity: 0.56,
          });
          const line = new THREE.Line(geom, mat);
          line.frustumCulled = false;
          trailsGroup.add(line);
          trailEntry = { line, positions, geom };
          trailLines.set(obj.id, trailEntry);
        }

        let ptCount = 0;
        trailPoolRef.current.forEachPoint3D(obj.id, (tx, ty, tz) => {
          if (ptCount < MAX_TRAIL_LENGTH) {
            trailEntry!.positions[ptCount * 3] = tx;
            trailEntry!.positions[ptCount * 3 + 1] = tz;
            trailEntry!.positions[ptCount * 3 + 2] = ty;
            ptCount += 1;
          }
        });
        if (ptCount > 1) {
          (trailEntry.geom.attributes.position as THREE.BufferAttribute).needsUpdate = true;
          trailEntry.geom.setDrawRange(0, ptCount);
          trailEntry.line.visible = true;
        } else {
          trailEntry.line.visible = false;
        }

        // 3D Velocity Vector Arrow
        let arrow = velocityArrows.get(obj.id);
        if (cfg.showVelocityVectors) {
          const vx = obj.vel.x;
          const vy = obj.vel.z ?? 0;
          const vz = obj.vel.y;
          const speed = Math.hypot(vx, vy, vz);
          if (speed > 0.05) {
            const dir = new THREE.Vector3(vx / speed, vy / speed, vz / speed);
            const len = Math.min(120, Math.max(18, speed * 5.2));
            if (!arrow) {
              arrow = new THREE.ArrowHelper(
                dir,
                new THREE.Vector3(wx, wy, wz),
                len,
                0x34d399,
                8,
                5
              );
              vectorsGroup.add(arrow);
              velocityArrows.set(obj.id, arrow);
            } else {
              arrow.visible = true;
              arrow.position.set(wx, wy, wz);
              arrow.setDirection(dir);
              arrow.setLength(len, 8, 5);
            }
          } else if (arrow) {
            arrow.visible = false;
          }
        } else if (arrow) {
          arrow.visible = false;
        }
      }

      // Prune removed bodies
      for (const [id, rec] of bodyRecords.entries()) {
        if (!activeIds.has(id)) {
          bodiesGroup.remove(rec.group);
          disposeBody3DRecord(rec, sharedRes.sphereGeom);
          bodyRecords.delete(id);
        }
      }
      for (const [id, entry] of trailLines.entries()) {
        if (!activeIds.has(id)) {
          trailsGroup.remove(entry.line);
          entry.geom.dispose();
          (entry.line.material as THREE.Material).dispose();
          trailLines.delete(id);
        }
      }
      for (const [id, arrow] of velocityArrows.entries()) {
        if (!activeIds.has(id)) {
          vectorsGroup.remove(arrow);
          velocityArrows.delete(id);
        }
      }

      // 3D Roche-Lobe Plasma Mass-Transfer Bridges between close binary stars
      let rocheVerts = 0;
      for (let i = 0; i < liveObjects.length && rocheVerts < 110; i++) {
        const a = liveObjects[i];
        if (a.type !== CelestialType.STAR) continue;
        for (let j = i + 1; j < liveObjects.length && rocheVerts < 110; j++) {
          const b = liveObjects[j];
          if (b.type !== CelestialType.STAR) continue;
          const az0 = a.pos.z ?? 0;
          const bz0 = b.pos.z ?? 0;
          const d = Math.hypot(b.pos.x - a.pos.x, b.pos.y - a.pos.y, bz0 - az0);
          if (d < (a.radius + b.radius) * 2.55 && d > 1) {
            const segs = 10;
            for (let s = 0; s < segs && rocheVerts + 2 <= 120; s++) {
              const t0 = s / segs;
              const t1 = (s + 1) / segs;
              const arc0 = Math.sin(t0 * Math.PI) * 10 * Math.sin(nowSec * 5 + s);
              const arc1 = Math.sin(t1 * Math.PI) * 10 * Math.sin(nowSec * 5 + s + 1);
              rochePositions[rocheVerts * 3] = a.pos.x + (b.pos.x - a.pos.x) * t0;
              rochePositions[rocheVerts * 3 + 1] = az0 + (bz0 - az0) * t0 + arc0 * 0.4;
              rochePositions[rocheVerts * 3 + 2] = a.pos.y + (b.pos.y - a.pos.y) * t0;
              rocheVerts++;
              rochePositions[rocheVerts * 3] = a.pos.x + (b.pos.x - a.pos.x) * t1;
              rochePositions[rocheVerts * 3 + 1] = az0 + (bz0 - az0) * t1 + arc1 * 0.4;
              rochePositions[rocheVerts * 3 + 2] = a.pos.y + (b.pos.y - a.pos.y) * t1;
              rocheVerts++;
            }
          }
        }
      }
      rocheLines.visible = rocheVerts > 0;
      if (rocheVerts > 0) {
        (rocheGeom.attributes.position as THREE.BufferAttribute).needsUpdate = true;
        rocheGeom.setDrawRange(0, rocheVerts);
      }

      // 3D Gravitational Wave Ripples
      const activeRipples: GravitationalWaveRipple[] = [];
      let gwIdx = 0;
      for (const rip of gwRipplesRef.current) {
        const age = nowSec - rip.startTime;
        const progress = age / 4.2;
        if (progress < 1) {
          activeRipples.push(rip);
          if (gwIdx < gwRipplePool.length) {
            const mesh = gwRipplePool[gwIdx++];
            mesh.visible = true;
            mesh.position.set(rip.x, rip.z ?? 0, rip.y);
            mesh.scale.setScalar(Math.max(8, rip.maxRadius * progress));
            const mat = mesh.material as THREE.MeshBasicMaterial;
            mat.color.set(rip.color);
            mat.opacity = (1 - progress) * 0.65;
          }
        }
      }
      gwRipplesRef.current = activeRipples;
      for (let k = gwIdx; k < gwRipplePool.length; k++) {
        gwRipplePool[k].visible = false;
      }

      // 3D Stellar Collision / Supernova / Kilonova Shockwave Shells
      const activeEvents: StellarEventEffect[] = [];
      let swIdx = 0;
      for (const ev of stellarEventsRef.current) {
        const age = nowSec - ev.startTime;
        const progress = age / ev.duration;
        if (progress < 1) {
          activeEvents.push(ev);
          if (swIdx < shockwavePool.length) {
            const mesh = shockwavePool[swIdx++];
            mesh.visible = true;
            mesh.position.set(
              ev.x + ev.vx * age * 0.25,
              (ev.z ?? 0) + (ev.vz ?? 0) * age * 0.25,
              ev.y + ev.vy * age * 0.25
            );
            const rShell = Math.max(10, ev.maxRadius * Math.pow(progress, 0.65));
            mesh.scale.setScalar(rShell);
            const mat = mesh.material as THREE.MeshBasicMaterial;
            mat.color.set(progress < 0.35 ? ev.primaryColor : ev.secondaryColor);
            mat.opacity = (1 - progress) * (1 - progress) * 0.42;
          }
        }
      }
      stellarEventsRef.current = activeEvents;
      for (let k = swIdx; k < shockwavePool.length; k++) {
        shockwavePool[k].visible = false;
      }

      // 3D Supernova / Kilonova Ejecta Particle Cloud
      const ejecta = ejectaParticlesRef.current;
      const eCount = Math.min(ejecta.length, MAX_EJECTA_PARTICLES);
      for (let k = 0; k < eCount; k++) {
        const p = ejecta[k];
        ejectaPositions[k * 3] = p.x;
        ejectaPositions[k * 3 + 1] = p.z ?? 0;
        ejectaPositions[k * 3 + 2] = p.y;
        const fade = Math.max(0, 1 - (nowSec - p.birthTime) / Math.max(0.1, p.life));
        tmpColor.set(p.color);
        ejectaColors[k * 3] = tmpColor.r * fade;
        ejectaColors[k * 3 + 1] = tmpColor.g * fade;
        ejectaColors[k * 3 + 2] = tmpColor.b * fade;
      }
      ejectaPoints.visible = eCount > 0;
      if (eCount > 0) {
        (ejectaGeom.attributes.position as THREE.BufferAttribute).needsUpdate = true;
        (ejectaGeom.attributes.color as THREE.BufferAttribute).needsUpdate = true;
        ejectaGeom.setDrawRange(0, eCount);
      }
      }

      // Selection reticle facing camera
      if (!inGalaxyMode && selectedPos) {
        selectionRingMesh.visible = true;
        selectionRingMesh.position.copy(selectedPos);
        selectionRingMesh.scale.setScalar(selectedRadius);
        selectionRingMesh.lookAt(camera.position);
      } else {
        selectionRingMesh.visible = false;
      }

      renderer.render(scene, camera);

      // FPS + Quality tier telemetry
      fpsCounter += 1;
      if (nowMs - lastFpsMs >= 500) {
        const measuredFps = Math.round((fpsCounter * 1000) / (nowMs - lastFpsMs));
        fpsCounter = 0;
        lastFpsMs = nowMs;
        if (onFpsUpdateRef.current) onFpsUpdateRef.current(measuredFps);

        const nextQ: 'high' | 'balanced' | 'performance' =
          cfg.qualityTier !== 'auto'
            ? cfg.qualityTier
            : measuredFps >= 48
              ? 'high'
              : measuredFps >= 30
                ? 'balanced'
                : 'performance';
        if (nextQ !== resolvedQuality) {
          resolvedQuality = nextQ;
          if (onQualityUpdateRef.current) onQualityUpdateRef.current(nextQ);
          handleResize();
        }
      }

      // 10 Hz HUD telemetry sync (skip sandbox object clones when paused or in galaxy mode)
      if (nowMs - lastHudSyncMs >= 100) {
        lastHudSyncMs = nowMs;
        if (!inGalaxyMode && !cfg.isPaused) {
          setObjectsRef.current([...simObjectsRef.current]);
        }
        syncZoomToViewportRef.current(cur.radius);
      }
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      glCanvas.removeEventListener('pointerdown', onPointerDown);
      glCanvas.removeEventListener('pointermove', onPointerMove);
      glCanvas.removeEventListener('pointerup', onPointerUp);
      glCanvas.removeEventListener('pointercancel', onPointerUp);
      glCanvas.removeEventListener('wheel', onWheel);
      glCanvas.removeEventListener('contextmenu', onContextMenu);
      glCanvas.removeEventListener('webglcontextlost', handleContextLost);
      glCanvas.removeEventListener('webglcontextrestored', handleContextRestored);

      raymarchGeom.dispose();
      raymarchMat.dispose();
      horizonGeom.dispose();
      horizonMat.dispose();
      photonShellGeom.dispose();
      photonShellMat.dispose();
      funnelGeom.dispose();
      funnelMat.dispose();
      rocheGeom.dispose();
      rocheMat.dispose();
      ejectaGeom.dispose();
      ejectaMat.dispose();
      gwRingGeom.dispose();
      gwRipplePool.forEach(m => (m.material as THREE.Material).dispose());
      shockGeom.dispose();
      shockwavePool.forEach(m => (m.material as THREE.Material).dispose());
      launchDiscGeom.dispose();
      launchDiscMat.dispose();
      launchOuterRing.geometry.dispose();
      (launchOuterRing.material as THREE.Material).dispose();
      launchInnerRing.geometry.dispose();
      (launchInnerRing.material as THREE.Material).dispose();
      launchPredGeom.dispose();
      launchPredMat.dispose();
      selectionRingGeom.dispose();
      selectionRingMat.dispose();
      refRingsGroup.children.forEach(child => {
        const l = child as THREE.LineLoop;
        l.geometry.dispose();
        (l.material as THREE.Material).dispose();
      });
      bodyRecords.forEach(rec => disposeBody3DRecord(rec, sharedRes.sphereGeom));
      trailLines.forEach(entry => {
        entry.geom.dispose();
        (entry.line.material as THREE.Material).dispose();
      });
      if (galaxyBundleRef.current) {
        galaxyRootGroup.remove(galaxyBundleRef.current.group);
        galaxyBundleRef.current.dispose();
        galaxyBundleRef.current = null;
      }
      deepSkyGalaxies3D.dispose();
      disposeShared3DResources(sharedRes);
      renderer.dispose();
    };
  }, []);

  const rs = getSchwarzschildRadius(config.blackHoleMass);
  const ps = getPhotonSphereRadius(rs);
  const isco = getIscoRadius(rs);
  const isLaunchMode = config.interactionMode === 'launch' && config.activeGalaxyId === null;

  return (
    <div className="w-full h-full relative select-none">
      <div
        ref={containerRef}
        className={`w-full h-full ${
          isLaunchMode
            ? 'cursor-crosshair'
            : dragMode3D === 'pan'
              ? 'cursor-move'
              : 'cursor-grab active:cursor-grabbing'
        }`}
      />

      {/* 3D Camera Angle Presets & Inclined 3D Launch Controls */}
      <div
        className={`absolute left-2 sm:left-3 z-20 sm:z-30 flex flex-col gap-1.5 pointer-events-auto max-w-[calc(100vw-1rem)] ${
          config.activeGalaxyId !== null
            ? 'bottom-44 sm:bottom-44'
            : 'bottom-16 sm:bottom-24'
        }`}
      >
        {isLaunchMode && (
          <div className="bg-cyan-950/88 backdrop-blur-xl border border-cyan-500/50 rounded-xl px-3 py-2 shadow-2xl flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-3 text-[10px] font-mono">
              <span className="text-cyan-200 font-semibold uppercase tracking-wider">
                3D Launch Orbital Inclination
              </span>
              <span className="text-amber-300 font-bold tabular-nums">{launchInclinationDeg}°</span>
            </div>
            <input
              type="range"
              min={0}
              max={90}
              step={5}
              value={launchInclinationDeg}
              onChange={e => setLaunchInclinationDeg(Number(e.target.value))}
              className="w-56 accent-cyan-400 cursor-pointer"
              aria-label="3D Launch Orbital Inclination"
            />
            <div className="flex items-center justify-between text-[9px] font-mono text-cyan-200/75">
              <button
                onClick={() => setLaunchInclinationDeg(0)}
                className="hover:text-white transition"
              >
                0° Equatorial
              </button>
              <button
                onClick={() => setLaunchInclinationDeg(45)}
                className="hover:text-white transition"
              >
                45° Inclined
              </button>
              <button
                onClick={() => setLaunchInclinationDeg(90)}
                className="hover:text-white transition"
              >
                90° Polar
              </button>
            </div>
            <div className="text-[9px] font-mono text-slate-300/90">
              Drag on cyan plane to slingshot · Right-Drag: Orbit
            </div>
          </div>
        )}

        <div className="bg-slate-950/85 backdrop-blur-xl border border-slate-800/90 rounded-xl px-2.5 py-2 shadow-2xl flex flex-col gap-1.5">
          <div className="text-[9px] font-mono uppercase tracking-wider text-cyan-300/90 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span>3D Camera</span>
              <div
                className="inline-flex rounded-md border border-slate-700/80 bg-slate-900/90 p-0.5"
                role="group"
                aria-label="3D Drag Mode"
              >
                <button
                  type="button"
                  onClick={() => setDragMode3D('orbit')}
                  className={`px-1.5 py-0.5 rounded text-[9px] font-mono transition ${
                    dragMode3D === 'orbit'
                      ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/50'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                  title="Left-drag / 1-finger rotates 3D space"
                >
                  Orbit
                </button>
                <button
                  type="button"
                  onClick={() => setDragMode3D('pan')}
                  className={`px-1.5 py-0.5 rounded text-[9px] font-mono transition ${
                    dragMode3D === 'pan'
                      ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                  title="Left-drag / 1-finger pans left, right, up, and down"
                >
                  Pan
                </button>
              </div>
            </div>
            <span className="text-slate-500 hidden sm:inline">
              Rs {rs.toFixed(0)} · PS {ps.toFixed(0)} · ISCO {isco.toFixed(0)}
            </span>
          </div>
          <div className="flex items-center gap-1 flex-wrap">
            {(
              [
                { id: 'inclined', label: 'Inclined 35°' },
                { id: 'equatorial', label: 'Equatorial' },
                { id: 'polar', label: 'Polar' },
                { id: 'grazing', label: 'Grazing' },
              ] as Array<{ id: Camera3DPreset; label: string }>
            ).map(preset => (
              <button
                key={preset.id}
                onClick={() => onChangeCameraPreset(preset.id)}
                className={`px-2 py-1 rounded-md text-[10px] font-mono border transition ${
                  cameraPreset === preset.id
                    ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
                    : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
          <div className="hidden sm:block text-[9px] font-mono text-slate-400">
            {dragMode3D === 'pan'
              ? 'Drag / WASD / Arrows: Pan · Right/Shift-Drag: Orbit · Scroll: Zoom'
              : 'Drag: Orbit · Right/Middle/Shift-Drag or WASD/Arrows: Pan · Scroll: Zoom'}
          </div>
          <div className="sm:hidden text-[9px] font-mono text-slate-400">
            {dragMode3D === 'pan'
              ? '1-Finger: Pan · Pinch: Zoom · 2-Finger: Pan · Tap: Inspect'
              : '1-Finger: Orbit · Pinch: Zoom · 2-Finger: Pan · Tap: Inspect'}
          </div>
        </div>
      </div>

      {/* WebGL2 Fallback Overlay */}
      {webglError && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/92 backdrop-blur-md p-6">
          <div className="max-w-md bg-slate-900 border border-rose-500/40 rounded-2xl p-5 text-center space-y-3 shadow-2xl">
            <div className="text-sm font-semibold text-rose-300">3D WebGL2 Renderer Unavailable</div>
            <p className="text-xs text-slate-300 leading-relaxed">{webglError}</p>
            <button
              onClick={onFallbackTo2D}
              className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition"
            >
              Return to 2D Observatory
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default BlackHoleCanvas3D;
