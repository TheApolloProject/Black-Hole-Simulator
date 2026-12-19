import * as THREE from 'three';

export interface RaymarchQualityProfile {
  maxSteps: number;
  stepScale: number;
  maxDpr: number;
}

export const RAYMARCH_QUALITY_PROFILES: Record<
  'high' | 'balanced' | 'performance',
  RaymarchQualityProfile
> = {
  high: { maxSteps: 96, stepScale: 0.085, maxDpr: 1.5 },
  balanced: { maxSteps: 64, stepScale: 0.12, maxDpr: 1.25 },
  performance: { maxSteps: 44, stepScale: 0.165, maxDpr: 1.0 },
};

export const BLACK_HOLE_RAYMARCH_VERT = `
  varying vec2 vNdc;
  void main() {
    vNdc = position.xy;
    gl_Position = vec4(position.xy, 0.9999, 1.0);
  }
`;

/**
 * WebGL2 / GLSL 3D Relativistic Schwarzschild Black Hole Raymarching Shader.
 *
 * Solves exact null geodesics in Cartesian coordinates normalized by Rs:
 *   d²r/dλ² = -(3/2) * h² * r / |r|⁵,   where h = |r × d|
 *
 * Features:
 * - True 3D gravitational light bending (far accretion disk arches over & under the shadow)
 * - Multi-octave turbulent volumetric accretion disk with relativistic Doppler beaming (g³)
 * - Crisp photon ring at critical impact parameter b_crit ≈ 2.598 Rs
 * - Real-time 360° background starfield & galactic band Einstein lensing
 * - Fast analytical Einstein deflection outside 18 Rs for high GPU efficiency
 * - Adaptive QualityTier step budget (uMaxSteps, uStepScale)
 */
export const BLACK_HOLE_RAYMARCH_FRAG = `
  precision highp float;

  varying vec2 vNdc;

  uniform vec3 uCamPos;
  uniform mat4 uInvProj;
  uniform mat4 uCamWorld;
  uniform float uRs;
  uniform float uTime;
  uniform float uShowLensing;
  uniform float uShowDisk;
  uniform float uShowDoppler;
  uniform float uExposure;
  uniform int uMaxSteps;
  uniform float uStepScale;

  // --- Deterministic 2D / 3D Hash & Value Noise ---
  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float hash13(vec3 p3) {
    p3 = fract(p3 * 0.1031);
    p3 += dot(p3, p3.zyx + 31.32);
    return fract((p3.x + p3.y) * p3.z);
  }

  vec3 hash33(vec3 p3) {
    p3 = fract(p3 * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yxz + 33.33);
    return fract((p3.xxy + p3.yxx) * p3.zyx);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash12(i);
    float b = hash12(i + vec2(1.0, 0.0));
    float c = hash12(i + vec2(0.0, 1.0));
    float d = hash12(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm2(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += amp * noise2(p);
      p = rot * p * 2.06 + vec2(17.1, 31.7);
      amp *= 0.5;
    }
    return v;
  }

  // --- Procedural 360° Deep-Sky Starfield & Faint Galactic Band ---
  vec3 sampleLensedSky(vec3 dir, float exposure) {
    // Deep cosmic background with subtle Milky Way galactic band tilted 28 deg
    vec3 galNormal = normalize(vec3(0.28, 0.88, 0.38));
    float galLat = abs(dot(dir, galNormal));
    float band = exp(-galLat * galLat * 14.0);
    float dustNoise = fbm2(vec2(atan(dir.z, dir.x) * 3.5, dir.y * 5.0));
    float dustLane = smoothstep(0.32, 0.68, dustNoise) * exp(-galLat * galLat * 48.0);

    vec3 bg = vec3(0.008, 0.012, 0.024);
    bg += vec3(0.055, 0.072, 0.115) * band * (0.65 + 0.55 * dustNoise) * (1.0 - dustLane * 0.65);

    // Multi-scale crisp 3D grid stars (distorted naturally by bent exit ray dir)
    vec3 stars = vec3(0.0);
    float scales[2];
    scales[0] = 140.0;
    scales[1] = 280.0;

    for (int layer = 0; layer < 2; layer++) {
      float sc = scales[layer];
      vec3 p = dir * sc;
      vec3 id = floor(p);
      vec3 f = fract(p) - 0.5;
      vec3 rnd = hash33(id + float(layer) * 19.3);

      // Keep ~9% of cells populated (higher near galactic plane)
      float threshold = layer == 0 ? (0.91 - band * 0.05) : (0.935 - band * 0.04);
      if (rnd.x > threshold) {
        vec3 offset = (rnd - 0.5) * 0.58;
        float d = length(f - offset);
        float size = layer == 0 ? (0.045 + rnd.y * 0.055) : (0.032 + rnd.y * 0.038);
        float core = exp(-(d * d) / (size * size));

        // Spectral O/B/A/F/G/K/M color tint
        float temp = rnd.z;
        vec3 sCol = temp < 0.22
          ? vec3(0.68, 0.80, 1.00)
          : temp < 0.52
            ? vec3(0.95, 0.96, 1.00)
            : temp < 0.78
              ? vec3(1.00, 0.91, 0.74)
              : vec3(1.00, 0.68, 0.44);

        float mag = (layer == 0 ? 1.45 : 0.85) * pow(hash13(id + 7.1), 1.6);
        stars += sCol * core * mag;
      }
    }

    return (bg + stars) * clamp(exposure, 0.4, 2.0);
  }

  // --- Volumetric Relativistic Accretion Disk Sample ---
  vec4 sampleAccretionDisk(vec3 hitPos, vec3 rayDir, float time, float showDoppler) {
    float r = length(hitPos.xz);
    const float rInner = 1.78;
    const float rOuter = 6.90;
    if (r < rInner || r > rOuter) return vec4(0.0);

    float normR = clamp((r - rInner) / (rOuter - rInner), 0.0, 1.0);
    float angle = atan(hitPos.z, hitPos.x);

    // Keplerian differential shear + spiral MRI turbulence
    float omega = 1.95 / pow(max(0.25, r * 0.45), 1.35);
    float swirl = angle + time * omega + log(max(1.0, r)) * 4.2;

    float turb1 = fbm2(vec2(normR * 7.5 - time * 0.08, swirl * 1.4));
    float turb2 = fbm2(vec2(normR * 16.0 + turb1 * 1.8, swirl * 2.8 - time * 0.18));
    float rings = 0.62 + 0.38 * sin(normR * 26.0 - time * 1.1 + turb1 * 4.0);
    float density = mix(0.32, 1.35, turb1 * 0.55 + turb2 * 0.45) * rings;

    // Smooth radial envelope with hot inner ISCO edge
    float innerEdge = smoothstep(0.0, 0.075, normR);
    float outerEdge = pow(1.0 - smoothstep(0.45, 1.0, normR), 1.35);
    float radialProfile = innerEdge * outerEdge;

    // Relativistic Doppler beaming: tangential velocity projected onto ray direction
    // (ray travels from camera -> scene, so approaching plasma has dot(vel, -rayDir) > 0)
    vec3 tangent = normalize(vec3(-hitPos.z, 0.0, hitPos.x));
    float beta = clamp(sqrt(0.48 / max(0.55, r - 0.95)), 0.08, 0.62);
    float cosAngle = dot(tangent, -rayDir);
    float gammaInv = sqrt(max(0.05, 1.0 - beta * beta));
    float dopplerFactor = gammaInv / max(0.28, 1.0 - beta * cosAngle);
    float beaming = mix(1.0, clamp(pow(dopplerFactor, 2.7), 0.24, 3.2), showDoppler);

    // Gravitational redshift near ISCO
    float gravRedshift = sqrt(max(0.15, 1.0 - 1.0 / max(1.05, r)));

    // Blackbody palette shifted by radius + Doppler temperature shift
    float tempParam = clamp(normR - (dopplerFactor - 1.0) * 0.28 * showDoppler, 0.0, 1.0);
    vec3 hotWhiteBlue = vec3(0.95, 0.97, 1.00);
    vec3 warmGold = vec3(1.00, 0.68, 0.26);
    vec3 deepAmber = vec3(0.86, 0.24, 0.06);
    vec3 col = tempParam < 0.34
      ? mix(hotWhiteBlue, warmGold, tempParam / 0.34)
      : mix(warmGold, deepAmber, (tempParam - 0.34) / 0.66);

    // Subtle blue-tint boost on approaching limb
    col += vec3(-0.04, 0.06, 0.18) * max(0.0, dopplerFactor - 1.05) * showDoppler;

    float alpha = clamp(radialProfile * density * 0.78, 0.0, 0.94);
    vec3 emission = col * density * radialProfile * beaming * (0.55 + 0.55 * gravRedshift) * 1.45;
    return vec4(emission, alpha);
  }

  void main() {
    // Reconstruct world-space ray from NDC pixel coordinates
    vec4 clipPos = vec4(vNdc, -1.0, 1.0);
    vec4 viewPos = uInvProj * clipPos;
    viewPos = vec4(viewPos.xy, -1.0, 0.0);
    vec3 rayDir = normalize((uCamWorld * viewPos).xyz);

    float rs = max(1.0, uRs);
    vec3 p = uCamPos / rs;
    vec3 v = rayDir;

    // Conserved specific angular momentum h = |p × v|
    vec3 hVec = cross(p, v);
    float h2 = dot(hVec, hVec);
    float impactParam = sqrt(h2);

    // Fast path: far outside black hole strong-field zone (> 18 Rs) -> analytical Einstein deflection
    float closestApproach = dot(p, v) < 0.0 ? impactParam : length(p);
    if (closestApproach > 18.0) {
      vec3 outDir = v;
      if (uShowLensing > 0.5 && dot(p, v) < 0.0) {
        // First-order GR deflection: Δθ = 2 Rs / b toward black hole center
        vec3 perp = normalize(p - v * dot(p, v));
        float deflection = 2.0 / max(18.0, impactParam);
        outDir = normalize(v - perp * deflection);
      }
      vec3 sky = sampleLensedSky(outDir, uExposure);
      gl_FragColor = vec4(sky, 1.0);
      return;
    }

    // Full 3D Schwarzschild geodesic raymarching
    vec3 accumCol = vec3(0.0);
    float accumAlpha = 0.0;
    bool captured = false;
    float minR = length(p);
    float lensingWeight = uShowLensing > 0.5 ? 1.0 : 0.0;
    float escapeR = max(36.0, length(p) + 16.0);

    for (int i = 0; i < 120; i++) {
      if (i >= uMaxSteps) break;

      float r = length(p);
      minR = min(minR, r);

      // Event horizon capture (1.0 Rs)
      if (r <= 1.02) {
        captured = true;
        break;
      }

      // Escaped to infinity
      if (r > escapeR && dot(p, v) > 0.0) {
        break;
      }

      // Adaptive step size: fine near photon sphere (1.5 Rs), larger far away
      float dt = clamp(r * uStepScale, 0.035, 1.6);
      // Refine step near equatorial disk plane so disk crossings stay razor sharp
      if (r < 7.8 && abs(p.y) < 1.2) {
        dt = min(dt, max(0.035, abs(p.y) * 0.45 + 0.03));
      }

      vec3 prevP = p;

      // Exact Schwarzschild null-geodesic acceleration (Velocity Verlet / midpoint)
      float invR5 = 1.0 / max(0.0001, r * r * r * r * r);
      vec3 acc = -1.5 * h2 * lensingWeight * p * invR5;
      vec3 vMid = v + acc * (0.5 * dt);
      p += vMid * dt;

      float rNext = length(p);
      float invR5Next = 1.0 / max(0.0001, rNext * rNext * rNext * rNext * rNext);
      vec3 accNext = -1.5 * h2 * lensingWeight * p * invR5Next;
      v = normalize(v + 0.5 * (acc + accNext) * dt);

      // Check equatorial accretion disk plane crossing (y = 0)
      if (uShowDisk > 0.5 && accumAlpha < 0.98) {
        if ((prevP.y > 0.0 && p.y <= 0.0) || (prevP.y < 0.0 && p.y >= 0.0)) {
          float denom = abs(prevP.y) + abs(p.y);
          float frac = denom > 1e-5 ? abs(prevP.y) / denom : 0.5;
          vec3 hit = mix(prevP, p, frac);
          vec4 diskSample = sampleAccretionDisk(hit, v, uTime, uShowDoppler);
          if (diskSample.a > 0.001) {
            accumCol += (1.0 - accumAlpha) * diskSample.rgb;
            accumAlpha += (1.0 - accumAlpha) * diskSample.a;
          }
        }
      }
    }

    // Crisp relativistic photon ring glow for rays skimming the photon sphere (~1.5 Rs)
    if (uShowDisk > 0.5 && lensingWeight > 0.5) {
      float photonProximity = exp(-pow((minR - 1.52) / 0.14, 2.0));
      float ringBoost = captured ? 0.35 : 0.85;
      accumCol += (1.0 - accumAlpha * 0.65) * vec3(1.0, 0.86, 0.62) * photonProximity * ringBoost;
    }

    vec3 finalCol = accumCol;
    if (!captured) {
      vec3 lensedSky = sampleLensedSky(normalize(v), uExposure);
      finalCol += (1.0 - accumAlpha) * lensedSky;
    }

    // Subtle filmic tone-mapping to preserve bright Doppler core without harsh clipping
    finalCol = finalCol / (1.0 + finalCol * 0.38);
    finalCol = pow(max(finalCol, vec3(0.0)), vec3(0.95));

    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

export function createBlackHoleRaymarchUniforms(
  rs: number,
  showLensing: boolean,
  showDisk: boolean,
  showDoppler: boolean,
  exposure: number,
  quality: 'high' | 'balanced' | 'performance'
): Record<string, THREE.IUniform> {
  const profile = RAYMARCH_QUALITY_PROFILES[quality];
  return {
    uCamPos: { value: new THREE.Vector3() },
    uInvProj: { value: new THREE.Matrix4() },
    uCamWorld: { value: new THREE.Matrix4() },
    uRs: { value: rs },
    uTime: { value: 0 },
    uShowLensing: { value: showLensing ? 1.0 : 0.0 },
    uShowDisk: { value: showDisk ? 1.0 : 0.0 },
    uShowDoppler: { value: showDoppler ? 1.0 : 0.0 },
    uExposure: { value: exposure },
    uMaxSteps: { value: profile.maxSteps },
    uStepScale: { value: profile.stepScale },
  };
}
