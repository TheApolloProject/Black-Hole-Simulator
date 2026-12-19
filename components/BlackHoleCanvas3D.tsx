import React, { useRef, useEffect, useState, useCallback } from 'react';
import * as THREE from 'three';
import {
  Camera3DPreset,
  CelestialObject,
  CelestialType,
  SimulationConfig,
  StellarCollisionEventInfo,
  ViewportState,
} from '../types';
import {
  getIscoRadius,
  getPhotonSphereRadius,
  getSchwarzschildRadius,
} from '../utils/physics';
import {
  GravitationalWaveRipple,
  StellarEjectaParticle,
  StellarEventEffect,
  stepSimulation,
} from '../utils/simulationEngine';
import { TrailRingPool } from '../utils/trailPool';
import { MAX_TRAIL_LENGTH } from '../constants';

interface BlackHoleCanvas3DProps {
  config: SimulationConfig;
  objects: CelestialObject[];
  objectsVersion: number;
  setObjects: React.Dispatch<React.SetStateAction<CelestialObject[]>>;
  viewport: ViewportState;
  setViewport: React.Dispatch<React.SetStateAction<ViewportState>>;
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

// Deterministic PRNG for 360° spherical spectral starfield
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

// Build Flamm's paraboloid embedding grid geometry: y(r) = -depth * sqrt(rs * (r - rs))
function buildFlammFunnelGeometry(rs: number, outerRadius: number, radialRings: number, spokes: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const innerR = Math.max(rs * 1.06, 12);
  const maxDepth = Math.min(260, rs * 3.8);
  const maxFlamm = Math.sqrt(Math.max(1, rs * (outerRadius - rs)));

  const flammY = (r: number): number => {
    const clamped = Math.max(innerR, r);
    const val = Math.sqrt(Math.max(0, rs * (clamped - rs)));
    // Shift so outer edge sits at y = -12 and plunges smoothly toward -maxDepth at horizon
    return -12 - maxDepth * (1 - val / Math.max(1, maxFlamm));
  };

  const colorAtR = (r: number): THREE.Color => {
    const t = Math.max(0, Math.min(1, (r - innerR) / (outerRadius - innerR)));
    const c = new THREE.Color();
    if (t < 0.22) {
      // Intense amber/violet horizon well
      c.setRGB(0.95 - t * 2.2, 0.42 + t * 0.6, 0.92);
    } else {
      // Cool cyan spacetime mesh fading gently outward
      const fade = 1 - (t - 0.22) / 0.78;
      c.setRGB(0.14 * fade + 0.04, 0.58 * fade + 0.14, 0.88 * fade + 0.22);
    }
    return c;
  };

  // Concentric rings (logarithmic spacing for higher detail near horizon)
  const radii: number[] = [];
  for (let i = 0; i <= radialRings; i++) {
    const u = i / radialRings;
    const r = innerR + (outerRadius - innerR) * (u * u);
    radii.push(r);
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

  // Radial geodesics plunging into the gravity well
  for (let s = 0; s < spokes; s++) {
    const angle = (s / spokes) * Math.PI * 2;
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    for (let i = 0; i < radii.length - 1; i++) {
      const r0 = radii[i];
      const r1 = radii[i + 1];
      const c0 = colorAtR(r0);
      const c1 = colorAtR(r1);
      positions.push(
        ca * r0,
        flammY(r0),
        sa * r0,
        ca * r1,
        flammY(r1),
        sa * r1
      );
      colors.push(c0.r, c0.g, c0.b, c1.r, c1.g, c1.b);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geom;
}

// Create a crisp flat ring in XZ plane
function createHorizontalRing(radius: number, color: number, opacity: number, segments = 128): THREE.LineLoop {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
  }
  const geom = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity,
  });
  return new THREE.LineLoop(geom, mat);
}

// Lightweight GLSL shader for the Epic 1 baseline 3D Doppler-beamed accretion disk
const ACCRETION_DISK_VERT = `
  varying vec2 vUv;
  varying vec3 vLocalPos;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vLocalPos = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const ACCRETION_DISK_FRAG = `
  uniform float uTime;
  uniform float uInnerR;
  uniform float uOuterR;
  uniform float uDoppler;
  varying vec2 vUv;
  varying vec3 vLocalPos;
  varying vec3 vWorldPos;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    float r = length(vLocalPos.xz);
    float normR = clamp((r - uInnerR) / max(0.001, (uOuterR - uInnerR)), 0.0, 1.0);
    if (r < uInnerR || r > uOuterR) discard;

    float angle = atan(vLocalPos.z, vLocalPos.x);
    float keplerSpeed = 2.4 / pow(max(0.18, normR + 0.16), 1.25);
    float swirl = angle + uTime * keplerSpeed + normR * 7.5;

    float n1 = noise(vec2(normR * 12.0, swirl * 2.2));
    float n2 = noise(vec2(normR * 26.0 - uTime * 0.4, swirl * 4.5));
    float bands = 0.55 + 0.45 * sin(normR * 28.0 - uTime * 1.4 + n1 * 3.5);
    float filament = mix(0.45, 1.25, n1 * 0.6 + n2 * 0.4) * bands;

    // Relativistic Doppler beaming: tangential velocity projected along view vector
    vec3 tangent = normalize(vec3(-vLocalPos.z, 0.0, vLocalPos.x));
    vec3 toCam = normalize(cameraPosition - vWorldPos);
    float approach = dot(tangent, toCam);
    float dopplerBoost = mix(1.0, clamp(1.0 + approach * 0.65, 0.42, 1.75), uDoppler);

    // Thermal blackbody palette: white-blue inner ISCO -> gold -> crimson outer edge
    vec3 innerCol = vec3(1.0, 0.96, 0.88);
    vec3 midCol = vec3(1.0, 0.62, 0.18);
    vec3 outerCol = vec3(0.68, 0.16, 0.06);
    vec3 baseCol = normR < 0.35
      ? mix(innerCol, midCol, normR / 0.35)
      : mix(midCol, outerCol, (normR - 0.35) / 0.65);

    // Slight blue-shift on approaching limb, red-shift on receding limb
    baseCol += vec3(-0.08, 0.04, 0.22) * max(0.0, approach) * uDoppler;
    baseCol *= vec3(1.0, 0.85, 0.72) * (1.0 - max(0.0, -approach) * 0.25 * uDoppler) + (1.0 - uDoppler) * 0.0;

    float innerFade = smoothstep(0.0, 0.09, normR);
    float outerFade = 1.0 - smoothstep(0.62, 1.0, normR);
    float alpha = innerFade * outerFade * filament * 0.88;

    gl_FragColor = vec4(baseCol * filament * dopplerBoost * 1.35, clamp(alpha, 0.0, 0.95));
  }
`;

const BlackHoleCanvas3D: React.FC<BlackHoleCanvas3DProps> = ({
  config,
  objects,
  objectsVersion,
  setObjects,
  viewport,
  setViewport,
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
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const configRef = useRef(config);
  const selectedIdRef = useRef(selectedObjectId);
  const isTrackingRef = useRef(isTrackingSelected);
  const simObjectsRef = useRef<CelestialObject[]>(objects);
  const trailPoolRef = useRef<TrailRingPool>(new TrailRingPool(MAX_TRAIL_LENGTH));
  const gwRipplesRef = useRef<GravitationalWaveRipple[]>([]);
  const stellarEventsRef = useRef<StellarEventEffect[]>([]);
  const ejectaParticlesRef = useRef<StellarEjectaParticle[]>([]);
  const lastVersionRef = useRef<number>(objectsVersion);

  const camTargetStateRef = useRef<SphericalCameraState>({
    theta: PRESET_VIEWS[cameraPreset].theta,
    phi: PRESET_VIEWS[cameraPreset].phi,
    radius: PRESET_VIEWS[cameraPreset].radius,
    target: new THREE.Vector3(0, 0, 0),
  });
  const camCurrentStateRef = useRef<SphericalCameraState>({
    theta: PRESET_VIEWS[cameraPreset].theta,
    phi: PRESET_VIEWS[cameraPreset].phi,
    radius: PRESET_VIEWS[cameraPreset].radius,
    target: new THREE.Vector3(0, 0, 0),
  });

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  useEffect(() => {
    selectedIdRef.current = selectedObjectId;
  }, [selectedObjectId]);

  useEffect(() => {
    isTrackingRef.current = isTrackingSelected;
  }, [isTrackingSelected]);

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

  // Apply camera preset or explicit reset
  useEffect(() => {
    const p = PRESET_VIEWS[cameraPreset];
    camTargetStateRef.current.theta = p.theta;
    camTargetStateRef.current.phi = p.phi;
    camTargetStateRef.current.radius = p.radius;
    if (!isTrackingRef.current) {
      camTargetStateRef.current.target.set(0, 0, 0);
    }
  }, [cameraPreset, cameraResetSignal]);

  const syncZoomToViewport = useCallback(
    (radius: number) => {
      const approxZoom = Math.max(0.08, Math.min(8, BASE_ZOOM_RADIUS / Math.max(80, radius)));
      if (Math.abs(approxZoom - viewport.zoom) > 0.02) {
        setViewport(prev => ({ ...prev, zoom: approxZoom }));
      }
    },
    [setViewport, viewport.zoom]
  );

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
    container.innerHTML = '';
    container.appendChild(glCanvas);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('WebGL graphics context was lost. Switch to 2D or reload to recover.');
    };
    const handleContextRestored = () => {
      setWebglError(null);
    };
    glCanvas.addEventListener('webglcontextlost', handleContextLost);
    glCanvas.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x03050a);

    const camera = new THREE.PerspectiveCamera(
      48,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      1,
      40000
    );

    // Subtle scientific lighting so 3D bodies have clear spherical shading
    const ambientLight = new THREE.AmbientLight(0x475569, 0.75);
    scene.add(ambientLight);
    const diskKeyLight = new THREE.PointLight(0xffb454, 2.4, 2400, 1.3);
    diskKeyLight.position.set(0, 28, 0);
    scene.add(diskKeyLight);
    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.6);
    rimLight.position.set(-400, 320, -300);
    scene.add(rimLight);

    // 1. 360° Deep-Sky Spectral Starfield Skybox (2,800 O/B/A/F/G/K/M stars)
    const starCount = 2800;
    const starRand = mulberry32(42019);
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const spectralPalette = [
      new THREE.Color('#9bb8ff'), // O/B
      new THREE.Color('#cad8ff'), // A
      new THREE.Color('#f8f7ff'), // F
      new THREE.Color('#fff2d6'), // G
      new THREE.Color('#ffd2a1'), // K
      new THREE.Color('#ffad70'), // M
    ];
    for (let i = 0; i < starCount; i++) {
      const u = starRand();
      const v = starRand();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      // Slight Milky Way galactic band concentration
      const galacticBias = starRand() < 0.35 ? (phi - Math.PI / 2) * 0.25 + Math.PI / 2 : phi;
      const dist = 9500 + starRand() * 4500;
      starPositions[i * 3] = dist * Math.sin(galacticBias) * Math.cos(theta);
      starPositions[i * 3 + 1] = dist * Math.cos(galacticBias);
      starPositions[i * 3 + 2] = dist * Math.sin(galacticBias) * Math.sin(theta);

      const spec = spectralPalette[Math.floor(starRand() * spectralPalette.length)];
      const mag = 0.45 + Math.pow(starRand(), 2.2) * 0.55;
      starColors[i * 3] = spec.r * mag;
      starColors[i * 3 + 1] = spec.g * mag;
      starColors[i * 3 + 2] = spec.b * mag;
    }
    const starGeom = new THREE.BufferGeometry();
    starGeom.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeom.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starMat = new THREE.PointsMaterial({
      size: 22,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const starField = new THREE.Points(starGeom, starMat);
    scene.add(starField);

    // 2. Central Black Hole Group (scales dynamically with Schwarzschild radius)
    const bhGroup = new THREE.Group();
    scene.add(bhGroup);

    const initialRs = getSchwarzschildRadius(configRef.current.blackHoleMass);
    let lastBuiltRs = initialRs;

    // Event Horizon pitch-black sphere
    const horizonGeom = new THREE.SphereGeometry(1, 48, 36);
    const horizonMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    const horizonMesh = new THREE.Mesh(horizonGeom, horizonMat);
    horizonMesh.scale.setScalar(initialRs);
    bhGroup.add(horizonMesh);

    // Photon Sphere translucent shell (1.5 Rs)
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

    // Camera-facing subtle photon ring glow halo
    const haloRingGeom = new THREE.RingGeometry(1.01, 1.58, 96);
    const haloRingMat = new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const haloRingMesh = new THREE.Mesh(haloRingGeom, haloRingMat);
    haloRingMesh.scale.setScalar(initialRs);
    bhGroup.add(haloRingMesh);

    // Equatorial Volumetric-Style Accretion Disk (custom Doppler shader)
    const diskUniforms = {
      uTime: { value: 0 },
      uInnerR: { value: initialRs * 1.85 },
      uOuterR: { value: initialRs * 6.4 },
      uDoppler: { value: configRef.current.showDopplerDisk ? 1.0 : 0.0 },
    };
    const diskGeom = new THREE.RingGeometry(initialRs * 1.85, initialRs * 6.4, 128, 8);
    diskGeom.rotateX(-Math.PI / 2);
    const diskMat = new THREE.ShaderMaterial({
      vertexShader: ACCRETION_DISK_VERT,
      fragmentShader: ACCRETION_DISK_FRAG,
      uniforms: diskUniforms,
      transparent: true,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const diskMesh = new THREE.Mesh(diskGeom, diskMat);
    bhGroup.add(diskMesh);

    // 3. Reference Rings (Event Horizon 1.0 Rs, Photon Sphere 1.5 Rs, ISCO 3.0 Rs)
    const refRingsGroup = new THREE.Group();
    const ehRing = createHorizontalRing(1.0, 0xf43f5e, 0.7);
    const psRing = createHorizontalRing(1.5, 0x38bdf8, 0.65);
    const iscoRing = createHorizontalRing(3.0, 0xf59e0b, 0.55);
    refRingsGroup.add(ehRing, psRing, iscoRing);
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

    // 5. Dynamic Celestial Bodies, Orbital Trails & Velocity Vectors
    const bodiesGroup = new THREE.Group();
    scene.add(bodiesGroup);
    const trailsGroup = new THREE.Group();
    scene.add(trailsGroup);
    const vectorsGroup = new THREE.Group();
    scene.add(vectorsGroup);

    const sharedSphereGeom = new THREE.SphereGeometry(1, 24, 20);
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

    const bodyMeshes = new Map<string, THREE.Mesh>();
    const trailLines = new Map<
      string,
      { line: THREE.Line; positions: Float32Array; geom: THREE.BufferGeometry }
    >();
    const velocityArrows = new Map<string, THREE.ArrowHelper>();

    // Pointer interaction (Orbit / Pan / Zoom / Click-to-Select)
    let isDragging = false;
    let dragButton = 0;
    let pointerDownX = 0;
    let pointerDownY = 0;
    let lastX = 0;
    let lastY = 0;
    let movedDistance = 0;
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      dragButton = e.button;
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
      lastX = e.clientX;
      lastY = e.clientY;
      movedDistance = 0;
      glCanvas.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      movedDistance += Math.hypot(dx, dy);

      const camTarget = camTargetStateRef.current;
      if (dragButton === 2 || e.shiftKey) {
        // Pan target in camera-right / camera-up plane
        if (isTrackingRef.current) onStopTracking();
        const panScale = camTarget.radius * 0.0014;
        const right = new THREE.Vector3();
        const up = new THREE.Vector3();
        camera.matrix.extractBasis(right, up, new THREE.Vector3());
        camTarget.target.addScaledVector(right, -dx * panScale);
        camTarget.target.addScaledVector(up, dy * panScale);
      } else {
        // Spherical orbit
        camTarget.theta -= dx * 0.0065;
        camTarget.phi = Math.max(0.06, Math.min(Math.PI - 0.06, camTarget.phi - dy * 0.0065));
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging) return;
      isDragging = false;
      try {
        glCanvas.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if capture was already released
      }

      // Short click without drag -> 3D raycast pick body
      if (movedDistance < 6 && Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY) < 6) {
        const rect = glCanvas.getBoundingClientRect();
        ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(ndc, camera);
        const meshes = Array.from(bodyMeshes.values());
        const hits = raycaster.intersectObjects(meshes, false);
        if (hits.length > 0) {
          const hitId = hits[0].object.userData.bodyId as string | undefined;
          onSelectObject(hitId ?? null);
        } else {
          onSelectObject(null);
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const camTarget = camTargetStateRef.current;
      const factor = Math.exp(e.deltaY * 0.0011);
      camTarget.radius = Math.max(95, Math.min(4800, camTarget.radius * factor));
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    glCanvas.addEventListener('pointerdown', onPointerDown);
    glCanvas.addEventListener('pointermove', onPointerMove);
    glCanvas.addEventListener('pointerup', onPointerUp);
    glCanvas.addEventListener('wheel', onWheel, { passive: false });
    glCanvas.addEventListener('contextmenu', onContextMenu);

    // Resize handling
    const handleResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      const q = configRef.current.qualityTier;
      const maxDpr = q === 'high' ? 2.0 : q === 'performance' ? 1.15 : 1.5;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
      renderer.setSize(w, h, false);
    };
    handleResize();
    window.addEventListener('resize', handleResize);

    // Main simulation + Three.js render loop
    let rafId = 0;
    let lastFrameSec = 0;
    let accumulator = 0;
    let lastHudSyncMs = 0;
    let fpsCounter = 0;
    let lastFpsMs = performance.now();
    let resolvedQuality: 'high' | 'balanced' | 'performance' = 'high';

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
          if (result.centralMergers.length > 0 && onBlackHoleMerger) {
            result.centralMergers.forEach(m => onBlackHoleMerger(m.addedMass, m.name));
          }
          if (result.stellarCollisionNotices.length > 0 && onStellarCollision) {
            result.stellarCollisionNotices.forEach(ev => onStellarCollision(ev));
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
        haloRingMesh.scale.setScalar(rs);
        refRingsGroup.scale.setScalar(rs);

        diskUniforms.uInnerR.value = rs * 1.85;
        diskUniforms.uOuterR.value = rs * 6.4;
        const newDiskGeom = new THREE.RingGeometry(rs * 1.85, rs * 6.4, 128, 8);
        newDiskGeom.rotateX(-Math.PI / 2);
        diskMesh.geometry.dispose();
        diskMesh.geometry = newDiskGeom;

        const newFunnel = buildFlammFunnelGeometry(rs, Math.max(950, rs * 22), 22, 36);
        funnelLines.geometry.dispose();
        funnelLines.geometry = newFunnel;
        funnelGeom = newFunnel;
      }

      // Overlay visibility & shader uniforms
      funnelLines.visible = cfg.showGrid;
      refRingsGroup.visible = cfg.showReferenceRings;
      photonShellMesh.visible = cfg.showReferenceRings;
      haloRingMesh.visible = cfg.showLensing;
      diskMesh.visible = cfg.renderMode !== 'wireframe';
      diskUniforms.uTime.value = nowSec;
      diskUniforms.uDoppler.value = cfg.showDopplerDisk ? 1.0 : 0.0;
      starMat.opacity = Math.max(0.25, Math.min(1.0, cfg.deepSkyExposure * 0.85));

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
      haloRingMesh.lookAt(camera.position);

      // Sync 3D body meshes, trails, and velocity arrows
      const activeIds = new Set<string>();
      let selectedMesh: THREE.Mesh | null = null;
      let selectedRadius = 10;

      for (let i = 0; i < liveObjects.length; i++) {
        const obj = liveObjects[i];
        activeIds.add(obj.id);

        // Coordinate mapping: sim (x, y, z) -> Three.js (x, z, y)
        const wx = obj.pos.x;
        const wy = obj.pos.z ?? 0;
        const wz = obj.pos.y;
        const visualRadius =
          obj.type === CelestialType.BLACK_HOLE
            ? Math.max(8, getSchwarzschildRadius(obj.mass))
            : Math.max(5.5, obj.radius * (cfg.scaleMode === 'logarithmic' ? 0.9 : 1.15));

        let mesh = bodyMeshes.get(obj.id);
        if (!mesh) {
          const isEmissive =
            obj.type === CelestialType.STAR ||
            obj.type === CelestialType.QUASAR ||
            obj.type === CelestialType.PULSAR ||
            obj.type === CelestialType.WHITE_DWARF;
          const isBh = obj.type === CelestialType.BLACK_HOLE;
          const mat = isBh
            ? new THREE.MeshBasicMaterial({ color: 0x05070e })
            : isEmissive
              ? new THREE.MeshBasicMaterial({ color: new THREE.Color(obj.color || '#fde047') })
              : new THREE.MeshStandardMaterial({
                  color: new THREE.Color(obj.color || '#38bdf8'),
                  roughness: 0.55,
                  metalness: 0.15,
                  emissive: new THREE.Color(obj.color || '#38bdf8'),
                  emissiveIntensity: 0.18,
                });
          mesh = new THREE.Mesh(sharedSphereGeom, mat);
          mesh.userData.bodyId = obj.id;
          bodiesGroup.add(mesh);
          bodyMeshes.set(obj.id, mesh);
        }
        mesh.position.set(wx, wy, wz);
        mesh.scale.setScalar(visualRadius);

        if (obj.id === selectedIdRef.current) {
          selectedMesh = mesh;
          selectedRadius = visualRadius;
        }

        // Update 3D orbital trail line
        let trailEntry = trailLines.get(obj.id);
        if (!trailEntry) {
          const positions = new Float32Array(MAX_TRAIL_LENGTH * 3);
          const geom = new THREE.BufferGeometry();
          geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
          geom.setDrawRange(0, 0);
          const mat = new THREE.LineBasicMaterial({
            color: new THREE.Color(obj.color || '#38bdf8'),
            transparent: true,
            opacity: 0.52,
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

        // Optional 3D velocity vector arrow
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
              arrow = new THREE.ArrowHelper(dir, new THREE.Vector3(wx, wy, wz), len, 0x34d399, 8, 5);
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
      for (const [id, mesh] of bodyMeshes.entries()) {
        if (!activeIds.has(id)) {
          bodiesGroup.remove(mesh);
          (mesh.material as THREE.Material).dispose();
          bodyMeshes.delete(id);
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

      // Selection reticle facing camera
      if (selectedMesh) {
        selectionRingMesh.visible = true;
        selectionRingMesh.position.copy(selectedMesh.position);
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
        if (onFpsUpdate) onFpsUpdate(measuredFps);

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
          if (onQualityUpdate) onQualityUpdate(nextQ);
          handleResize();
        }
      }

      // 10 Hz HUD telemetry sync
      if (nowMs - lastHudSyncMs >= 100) {
        lastHudSyncMs = nowMs;
        setObjects([...simObjectsRef.current]);
        syncZoomToViewport(cur.radius);
      }
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      glCanvas.removeEventListener('pointerdown', onPointerDown);
      glCanvas.removeEventListener('pointermove', onPointerMove);
      glCanvas.removeEventListener('pointerup', onPointerUp);
      glCanvas.removeEventListener('wheel', onWheel);
      glCanvas.removeEventListener('contextmenu', onContextMenu);
      glCanvas.removeEventListener('webglcontextlost', handleContextLost);
      glCanvas.removeEventListener('webglcontextrestored', handleContextRestored);

      // Dispose all GPU resources cleanly
      starGeom.dispose();
      starMat.dispose();
      horizonGeom.dispose();
      horizonMat.dispose();
      photonShellGeom.dispose();
      photonShellMat.dispose();
      haloRingGeom.dispose();
      haloRingMat.dispose();
      diskMesh.geometry.dispose();
      diskMat.dispose();
      funnelGeom.dispose();
      funnelMat.dispose();
      sharedSphereGeom.dispose();
      selectionRingGeom.dispose();
      selectionRingMat.dispose();
      refRingsGroup.children.forEach(child => {
        const l = child as THREE.LineLoop;
        l.geometry.dispose();
        (l.material as THREE.Material).dispose();
      });
      bodyMeshes.forEach(mesh => (mesh.material as THREE.Material).dispose());
      trailLines.forEach(entry => {
        entry.geom.dispose();
        (entry.line.material as THREE.Material).dispose();
      });
      renderer.dispose();
    };
  }, [
    onBlackHoleMerger,
    onFpsUpdate,
    onQualityUpdate,
    onSelectObject,
    onStellarCollision,
    onStopTracking,
    setObjects,
    syncZoomToViewport,
  ]);

  const rs = getSchwarzschildRadius(config.blackHoleMass);
  const ps = getPhotonSphereRadius(rs);
  const isco = getIscoRadius(rs);

  return (
    <div className="w-full h-full relative select-none">
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* 3D Camera Angle Presets & Controls Hint */}
      <div className="absolute left-3 bottom-24 z-30 flex flex-col gap-1.5 pointer-events-auto">
        <div className="bg-slate-950/85 backdrop-blur-xl border border-slate-800/90 rounded-xl px-2.5 py-2 shadow-2xl flex flex-col gap-1.5">
          <div className="text-[9px] font-mono uppercase tracking-wider text-cyan-300/90 flex items-center justify-between gap-3">
            <span>3D Camera Angle</span>
            <span className="text-slate-500">
              Rs {rs.toFixed(0)} · PS {ps.toFixed(0)} · ISCO {isco.toFixed(0)}
            </span>
          </div>
          <div className="flex items-center gap-1">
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
          <div className="text-[9px] font-mono text-slate-400">
            Drag: Orbit · Shift/Right-Drag: Pan · Scroll: Zoom · Click: Inspect Body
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
