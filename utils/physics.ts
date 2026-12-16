import { G, RS_FACTOR, MIN_SCREEN_RADIUS } from '../constants';
import { CelestialObject, OrbitalState, ScaleMode, Vector2 } from '../types';

export interface TrajectoryPrediction {
  points: Vector2[];
  periapsis: { pos: Vector2; dist: number; distRs: number } | null;
  outcome: 'capture' | 'bound' | 'escape';
}

export const getSchwarzschildRadius = (blackHoleMass: number): number =>
  blackHoleMass * RS_FACTOR;

export const getPhotonSphereRadius = (rs: number): number => rs * 1.5;

export const getIscoRadius = (rs: number): number => rs * 3.0;

export const getTidalRadius = (rs: number, bodyRadius: number): number =>
  rs * 4.2 + bodyRadius * 1.6;

export const getTimeDilationFactor = (dist: number, rs: number): number => {
  const safeDist = Math.max(dist, rs * 1.005);
  const ratio = Math.min(0.99, rs / safeDist);
  return Math.sqrt(1 - ratio);
};

export const getEscapeVelocity = (dist: number, blackHoleMass: number): number => {
  return Math.sqrt((2 * G * blackHoleMass) / Math.max(dist, 1));
};

export const getOrbitalState = (
  obj: CelestialObject,
  blackHoleMass: number
): OrbitalState => {
  const rs = getSchwarzschildRadius(blackHoleMass);
  const dist = Math.hypot(obj.pos.x, obj.pos.y);
  const speedSq = obj.vel.x * obj.vel.x + obj.vel.y * obj.vel.y;
  const mu = G * blackHoleMass;
  const specificEnergy = 0.5 * speedSq - mu / Math.max(dist, 1);

  if (specificEnergy >= 0) return 'HYPERBOLIC';
  // Radial inward velocity + proximity inside ISCO (3.0 Rs) signals inspiral
  const radialVel = (obj.pos.x * obj.vel.x + obj.pos.y * obj.vel.y) / Math.max(dist, 1);
  if (dist < getIscoRadius(rs) * 1.08 && radialVel < 0) return 'INSPIRAL';
  return 'BOUND';
};

export const getDisplayRadius = (
  obj: CelestialObject,
  zoom: number,
  scaleMode: ScaleMode
): number => {
  const minPx = MIN_SCREEN_RADIUS[obj.type] ?? 5;
  if (scaleMode === 'logarithmic') {
    const logScaled = Math.log2(obj.radius + 1.5) * 4.0 * Math.pow(Math.max(zoom, 0.15), 0.55);
    return Math.max(minPx * 0.7, Math.min(logScaled, 64));
  }
  // Visual / educational scale: prominent, readable bodies with screen-space floor
  const visualScaled = obj.radius * 1.45 * zoom;
  return Math.max(minPx, Math.min(visualScaled, 96));
};

export const getTidalStretch = (
  dist: number,
  rs: number,
  bodyRadius: number
): number => {
  const tidalR = getTidalRadius(rs, bodyRadius);
  if (dist >= tidalR || dist <= rs) return 1;
  const t = Math.max(0, Math.min(1, (tidalR - dist) / Math.max(1, tidalR - rs)));
  // Smooth cubic ramp up to ~3.2x radial elongation
  return 1 + t * t * 2.2;
};

const hexToRgb = (hex: string): [number, number, number] => {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [255, 255, 255];
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
};

/**
 * Shifts a body's perceived RGB color toward deep red as it nears the event horizon
 * (visual gravitational redshift cue inside 4.5 Rs).
 */
export const computeRedshiftColor = (
  baseHex: string,
  dist: number,
  rs: number
): { fill: string; redshiftAmount: number } => {
  const [r, g, b] = hexToRgb(baseHex);
  const threshold = rs * 4.5;
  if (dist >= threshold) {
    return { fill: baseHex, redshiftAmount: 0 };
  }
  const t = Math.max(0, Math.min(1, (threshold - dist) / Math.max(1, threshold - rs)));
  const shift = t * t;
  const nr = Math.round(r + (220 - r) * shift * 0.75);
  const ng = Math.round(g * (1 - shift * 0.82));
  const nb = Math.round(b * (1 - shift * 0.92));
  return {
    fill: `rgb(${nr}, ${ng}, ${nb})`,
    redshiftAmount: shift,
  };
};

/**
 * Fast forward integration (Velocity Verlet) to predict orbit/slingshot path
 * during interactive click-and-drag launching.
 */
export const predictTrajectory = (
  startPos: Vector2,
  launchVel: Vector2,
  blackHoleMass: number,
  enableTimeDilation: boolean,
  steps: number = 220
): TrajectoryPrediction => {
  const rs = getSchwarzschildRadius(blackHoleMass);
  const mu = G * blackHoleMass;
  const baseDt = 0.08;

  let x = startPos.x;
  let y = startPos.y;
  let vx = launchVel.x;
  let vy = launchVel.y;

  const points: Vector2[] = [{ x, y }];
  let minDist = Math.hypot(x, y);
  let periPos: Vector2 = { x, y };
  let captured = false;

  const initialDist = Math.max(minDist, rs + 1);
  const speedSq = vx * vx + vy * vy;
  // Specific orbital energy epsilon = v^2 / 2 - mu / r
  const specificEnergy = 0.5 * speedSq - mu / initialDist;

  for (let i = 0; i < steps; i++) {
    const distSq = x * x + y * y;
    const dist = Math.sqrt(distSq);
    if (dist <= rs * 1.02) {
      captured = true;
      points.push({ x, y });
      break;
    }

    const dt = enableTimeDilation
      ? baseDt * Math.max(0.25, getTimeDilationFactor(dist, rs))
      : baseDt;

    // Velocity Verlet step
    const invR3 = 1 / (distSq * dist);
    const ax1 = -mu * x * invR3;
    const ay1 = -mu * y * invR3;

    const nx = x + vx * dt + 0.5 * ax1 * dt * dt;
    const ny = y + vy * dt + 0.5 * ay1 * dt * dt;

    const nDistSq = nx * nx + ny * ny;
    const nDist = Math.sqrt(nDistSq);
    if (nDist <= rs * 1.02) {
      captured = true;
      points.push({ x: nx, y: ny });
      break;
    }

    const nInvR3 = 1 / (nDistSq * nDist);
    const ax2 = -mu * nx * nInvR3;
    const ay2 = -mu * ny * nInvR3;

    vx += 0.5 * (ax1 + ax2) * dt;
    vy += 0.5 * (ay1 + ay2) * dt;
    x = nx;
    y = ny;

    if (nDist < minDist) {
      minDist = nDist;
      periPos = { x, y };
    }

    if (i % 2 === 0) {
      points.push({ x, y });
    }

    if (nDist > 3000) break;
  }

  const outcome: 'capture' | 'bound' | 'escape' = captured
    ? 'capture'
    : specificEnergy >= 0
      ? 'escape'
      : 'bound';

  return {
    points,
    periapsis: minDist < initialDist * 0.99 ? { pos: periPos, dist: minDist, distRs: minDist / rs } : null,
    outcome,
  };
};
