import { G } from '../constants';
import {
  CelestialObject,
  CelestialType,
  SimulationConfig,
  StellarCollisionEventInfo,
  StellarCollisionOutcome,
  Vector2,
} from '../types';
import { getSchwarzschildRadius, getTimeDilationFactor } from './physics';

export interface GravitationalWaveRipple {
  x: number;
  y: number;
  z?: number;
  startTime: number;
  maxRadius: number;
  color: string;
}

export interface StellarEventEffect {
  x: number;
  y: number;
  z?: number;
  vx: number;
  vy: number;
  vz?: number;
  startTime: number;
  duration: number;
  maxRadius: number;
  outcome: StellarCollisionOutcome;
  primaryColor: string;
  secondaryColor: string;
}

export interface StellarEjectaParticle {
  x: number;
  y: number;
  z?: number;
  vx: number;
  vy: number;
  vz?: number;
  birthTime: number;
  life: number;
  size: number;
  color: string;
}

export interface CentralMergerNotice {
  addedMass: number;
  name: string;
}

export interface SimulationStepContext {
  config: SimulationConfig;
  fixedDt: number;
  nowSec: number;
  gwRipples: GravitationalWaveRipple[];
  stellarEvents: StellarEventEffect[];
  ejectaParticles: StellarEjectaParticle[];
  recordTrailPoint: (id: string, x: number, y: number, z: number) => void;
}

export interface SimulationStepResult {
  objects: CelestialObject[];
  ejectaParticles: StellarEjectaParticle[];
  centralMergers: CentralMergerNotice[];
  stellarCollisionNotices: StellarCollisionEventInfo[];
}

export const MAX_EJECTA_PARTICLES = 240;

export const isMassiveAttractorType = (t: CelestialType): boolean =>
  t === CelestialType.STAR ||
  t === CelestialType.QUASAR ||
  t === CelestialType.PULSAR ||
  t === CelestialType.WHITE_DWARF ||
  t === CelestialType.PROTOSTAR_JET;

interface Attractor3D {
  id: string;
  x: number;
  y: number;
  z: number;
  mass: number;
  softening: number;
}

/**
 * Shared 2D/3D Velocity-Verlet N-body & astrophysical collision engine.
 * Supports optional `z` / `vz` coordinates (defaulting to 0), keeping 2D orbits
 * strictly planar while enabling full 3D inclined/polar orbits in 3D mode.
 */
export function stepSimulation(
  objects: CelestialObject[],
  ctx: SimulationStepContext
): SimulationStepResult {
  const { config: cfg, fixedDt, nowSec, gwRipples, stellarEvents, recordTrailPoint } = ctx;
  let ejectaParticles = ctx.ejectaParticles;

  if (cfg.isPaused) {
    return {
      objects,
      ejectaParticles,
      centralMergers: [],
      stellarCollisionNotices: [],
    };
  }

  const rs = getSchwarzschildRadius(cfg.blackHoleMass);
  const bhMu = G * cfg.blackHoleMass;
  const baseDt = fixedDt * cfg.timeScale;
  const pendingCentralMergers: CentralMergerNotice[] = [];
  const pendingStellarEvents: StellarCollisionEventInfo[] = [];

  const spawnEjectaBurst = (
    cx: number,
    cy: number,
    cz: number,
    baseVx: number,
    baseVy: number,
    baseVz: number,
    count: number,
    minSpeed: number,
    maxSpeed: number,
    colors: string[],
    minLife: number,
    maxLife: number,
    minSize: number,
    maxSize: number
  ) => {
    for (let k = 0; k < count; k++) {
      const angle = (k / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const elev = (Math.random() - 0.5) * Math.PI * 0.75;
      const cosE = Math.cos(elev);
      const sinE = Math.sin(elev);
      const speed = minSpeed + Math.random() * (maxSpeed - minSpeed);
      const spread = 4 + Math.random() * 10;
      const p: StellarEjectaParticle = {
        x: cx + Math.cos(angle) * cosE * spread,
        y: cy + Math.sin(angle) * cosE * spread,
        z: cz + sinE * spread,
        vx: baseVx + Math.cos(angle) * cosE * speed,
        vy: baseVy + Math.sin(angle) * cosE * speed,
        vz: baseVz + sinE * speed,
        birthTime: nowSec,
        life: minLife + Math.random() * (maxLife - minLife),
        size: minSize + Math.random() * (maxSize - minSize),
        color: colors[k % colors.length],
      };
      if (ejectaParticles.length >= MAX_EJECTA_PARTICLES) {
        ejectaParticles.shift();
      }
      ejectaParticles.push(p);
    }
  };

  const computeAcc = (
    px: number,
    py: number,
    pz: number,
    attractors: Attractor3D[],
    selfId: string
  ) => {
    const distSq = px * px + py * py + pz * pz;
    const dist = Math.sqrt(distSq);
    const invR3 = 1 / Math.max(1, distSq * dist);
    let ax = -bhMu * px * invR3;
    let ay = -bhMu * py * invR3;
    let az = -bhMu * pz * invR3;

    for (let i = 0; i < attractors.length; i++) {
      const att = attractors[i];
      if (att.id === selfId) continue;
      const dx = px - att.x;
      const dy = py - att.y;
      const dz = pz - att.z;
      const r2 = dx * dx + dy * dy + dz * dz + att.softening;
      const r = Math.sqrt(r2);
      const sInvR3 = (G * att.mass) / (r2 * r);
      ax -= dx * sInvR3;
      ay -= dy * sInvR3;
      az -= dz * sInvR3;
    }
    return { ax, ay, az };
  };

  const stepOnce = (
    currentObjects: CelestialObject[],
    subDt: number,
    recordTrail: boolean
  ): CelestialObject[] => {
    const secondaryBhsBefore: Attractor3D[] = currentObjects
      .filter(o => o.type === CelestialType.BLACK_HOLE && o.mass > 0)
      .map(b => ({
        id: b.id,
        x: b.pos.x,
        y: b.pos.y,
        z: b.pos.z ?? 0,
        mass: b.mass,
        softening: 40,
      }));

    const starsBefore: Attractor3D[] = currentObjects
      .filter(o => isMassiveAttractorType(o.type) && o.mass > 0)
      .map(s => ({
        id: s.id,
        x: s.pos.x,
        y: s.pos.y,
        z: s.pos.z ?? 0,
        mass: s.mass,
        softening: 14,
      }));

    const nextBhMap = new Map<string, Omit<Attractor3D, 'id'>>();
    const afterBhs = currentObjects.map(obj => {
      if (obj.type !== CelestialType.BLACK_HOLE) return obj;
      const pz = obj.pos.z ?? 0;
      const vz = obj.vel.z ?? 0;
      const objRs = getSchwarzschildRadius(obj.mass);
      const dist = Math.hypot(obj.pos.x, obj.pos.y, pz);
      if (dist < rs + objRs * 0.85) {
        pendingCentralMergers.push({ addedMass: obj.mass * 0.6, name: obj.name || 'Black Hole' });
        gwRipples.push({
          x: 0,
          y: 0,
          z: 0,
          startTime: nowSec,
          maxRadius: Math.max(420, (rs + objRs) * 14),
          color: obj.color || '#38bdf8',
        });
        return { ...obj, type: CelestialType.GAS_CLOUD, radius: 0, mass: 0 };
      }

      const dt = cfg.enableTimeDilation
        ? subDt * getTimeDilationFactor(dist, rs)
        : subDt;

      const { ax: ax1, ay: ay1, az: az1 } = computeAcc(
        obj.pos.x,
        obj.pos.y,
        pz,
        secondaryBhsBefore,
        obj.id
      );
      const nx = obj.pos.x + obj.vel.x * dt + 0.5 * ax1 * dt * dt;
      const ny = obj.pos.y + obj.vel.y * dt + 0.5 * ay1 * dt * dt;
      const nz = pz + vz * dt + 0.5 * az1 * dt * dt;
      const newPos: Vector2 = nz === 0 ? { x: nx, y: ny } : { x: nx, y: ny, z: nz };

      const nDist = Math.hypot(nx, ny, nz);
      if (nDist < rs + objRs * 0.85) {
        pendingCentralMergers.push({ addedMass: obj.mass * 0.6, name: obj.name || 'Black Hole' });
        gwRipples.push({
          x: 0,
          y: 0,
          z: 0,
          startTime: nowSec,
          maxRadius: Math.max(420, (rs + objRs) * 14),
          color: obj.color || '#38bdf8',
        });
        return { ...obj, type: CelestialType.GAS_CLOUD, radius: 0, mass: 0 };
      }

      const { ax: ax2, ay: ay2, az: az2 } = computeAcc(nx, ny, nz, secondaryBhsBefore, obj.id);
      const nvx = obj.vel.x + 0.5 * (ax1 + ax2) * dt;
      const nvy = obj.vel.y + 0.5 * (ay1 + ay2) * dt;
      const nvz = vz + 0.5 * (az1 + az2) * dt;
      const newVel: Vector2 = nvz === 0 ? { x: nvx, y: nvy } : { x: nvx, y: nvy, z: nvz };

      if (recordTrail) recordTrailPoint(obj.id, obj.pos.x, obj.pos.y, pz);
      nextBhMap.set(obj.id, { x: nx, y: ny, z: nz, mass: obj.mass, softening: 40 });
      return { ...obj, pos: newPos, vel: newVel };
    });

    const mergedIds = new Set<string>();
    for (let i = 0; i < afterBhs.length; i++) {
      const a = afterBhs[i];
      if (a.type !== CelestialType.BLACK_HOLE || a.mass <= 0 || mergedIds.has(a.id)) continue;
      for (let j = i + 1; j < afterBhs.length; j++) {
        const b = afterBhs[j];
        if (b.type !== CelestialType.BLACK_HOLE || b.mass <= 0 || mergedIds.has(b.id)) continue;
        const az0 = a.pos.z ?? 0;
        const bz0 = b.pos.z ?? 0;
        const d = Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y, az0 - bz0);
        const combinedRs = getSchwarzschildRadius(a.mass) + getSchwarzschildRadius(b.mass);
        if (d < combinedRs * 0.9) {
          const totalMass = a.mass + b.mass;
          const finalMass = totalMass * 0.95;
          const mx = (a.pos.x * a.mass + b.pos.x * b.mass) / totalMass;
          const my = (a.pos.y * a.mass + b.pos.y * b.mass) / totalMass;
          const mz = (az0 * a.mass + bz0 * b.mass) / totalMass;
          const mvx = (a.vel.x * a.mass + b.vel.x * b.mass) / totalMass;
          const mvy = (a.vel.y * a.mass + b.vel.y * b.mass) / totalMass;
          const mvz = ((a.vel.z ?? 0) * a.mass + (b.vel.z ?? 0) * b.mass) / totalMass;
          afterBhs[i] = {
            ...a,
            mass: finalMass,
            pos: mz === 0 ? { x: mx, y: my } : { x: mx, y: my, z: mz },
            vel: mvz === 0 ? { x: mvx, y: mvy } : { x: mvx, y: mvy, z: mvz },
            name: `${a.name || 'BH'} + ${b.name || 'BH'}`,
          };
          mergedIds.add(b.id);
          nextBhMap.set(a.id, { x: mx, y: my, z: mz, mass: finalMass, softening: 40 });
          nextBhMap.delete(b.id);
          gwRipples.push({
            x: mx,
            y: my,
            z: mz,
            startTime: nowSec,
            maxRadius: Math.max(360, combinedRs * 14),
            color: '#a78bfa',
          });
        }
      }
    }

    const bhsAfter: Attractor3D[] = Array.from(nextBhMap.entries()).map(([id, b]) => ({ id, ...b }));
    const nextStarMap = new Map<string, Omit<Attractor3D, 'id'>>();
    const starAttractorsBefore = [...secondaryBhsBefore, ...starsBefore];

    // First pass: predict star positions with mutual star-star + BH gravity (Verlet step 1)
    const starStep1 = afterBhs.map(obj => {
      if (mergedIds.has(obj.id)) {
        return { ...obj, type: CelestialType.GAS_CLOUD, radius: 0, mass: 0 };
      }
      if (!isMassiveAttractorType(obj.type)) return obj;
      const pz = obj.pos.z ?? 0;
      const vz = obj.vel.z ?? 0;
      const dist = Math.hypot(obj.pos.x, obj.pos.y, pz);
      if (dist < rs) {
        return { ...obj, type: CelestialType.GAS_CLOUD, radius: 0, mass: 0 };
      }
      for (const bh of bhsAfter) {
        if (
          Math.hypot(obj.pos.x - bh.x, obj.pos.y - bh.y, pz - bh.z) <
          getSchwarzschildRadius(bh.mass)
        ) {
          return { ...obj, type: CelestialType.GAS_CLOUD, radius: 0, mass: 0 };
        }
      }

      const dt = cfg.enableTimeDilation
        ? subDt * getTimeDilationFactor(dist, rs)
        : subDt;

      const { ax: ax1, ay: ay1, az: az1 } = computeAcc(
        obj.pos.x,
        obj.pos.y,
        pz,
        starAttractorsBefore,
        obj.id
      );
      const nx = obj.pos.x + obj.vel.x * dt + 0.5 * ax1 * dt * dt;
      const ny = obj.pos.y + obj.vel.y * dt + 0.5 * ay1 * dt * dt;
      const nz = pz + vz * dt + 0.5 * az1 * dt * dt;
      if (Math.hypot(nx, ny, nz) < rs) {
        return { ...obj, type: CelestialType.GAS_CLOUD, radius: 0, mass: 0 };
      }
      const newPos: Vector2 = nz === 0 ? { x: nx, y: ny } : { x: nx, y: ny, z: nz };
      nextStarMap.set(obj.id, { x: nx, y: ny, z: nz, mass: obj.mass, softening: 18 });
      return {
        ...obj,
        pos: newPos,
        _ax1: ax1,
        _ay1: ay1,
        _az1: az1,
        _dt: dt,
        _oldPos: obj.pos,
      } as CelestialObject & {
        _ax1?: number;
        _ay1?: number;
        _az1?: number;
        _dt?: number;
        _oldPos?: Vector2;
      };
    });

    const starsMid: Attractor3D[] = Array.from(nextStarMap.entries()).map(([id, s]) => ({ id, ...s }));
    const starAttractorsAfter = [...bhsAfter, ...starsMid];

    // Second pass: complete Verlet velocity update using updated companion star positions
    const updatedStars: CelestialObject[] = starStep1.map(raw => {
      const obj = raw as CelestialObject & {
        _ax1?: number;
        _ay1?: number;
        _az1?: number;
        _dt?: number;
        _oldPos?: Vector2;
      };
      if (!isMassiveAttractorType(obj.type) || obj._dt === undefined) return obj;
      const pz = obj.pos.z ?? 0;
      const vz = obj.vel.z ?? 0;
      const { ax: ax2, ay: ay2, az: az2 } = computeAcc(
        obj.pos.x,
        obj.pos.y,
        pz,
        starAttractorsAfter,
        obj.id
      );
      const nvx = obj.vel.x + 0.5 * ((obj._ax1 ?? 0) + ax2) * obj._dt;
      const nvy = obj.vel.y + 0.5 * ((obj._ay1 ?? 0) + ay2) * obj._dt;
      const nvz = vz + 0.5 * ((obj._az1 ?? 0) + az2) * obj._dt;
      const newVel: Vector2 = nvz === 0 ? { x: nvx, y: nvy } : { x: nvx, y: nvy, z: nvz };

      if (recordTrail && obj._oldPos) {
        recordTrailPoint(obj.id, obj._oldPos.x, obj._oldPos.y, obj._oldPos.z ?? 0);
      }
      return {
        id: obj.id,
        name: obj.name,
        presetKey: obj.presetKey,
        type: obj.type,
        pos: obj.pos,
        vel: newVel,
        mass: obj.mass,
        radius: obj.radius,
        color: obj.color,
        trail: obj.trail,
      };
    });

    // Pairwise Star-Star Astrophysics: Roche-Lobe Mass Transfer, Tidal Dissipation & Stellar Collisions
    const removedStarIds = new Set<string>();
    for (let i = 0; i < updatedStars.length; i++) {
      const a = updatedStars[i];
      if (a.type !== CelestialType.STAR || a.mass <= 0 || removedStarIds.has(a.id)) continue;
      for (let j = i + 1; j < updatedStars.length; j++) {
        const b = updatedStars[j];
        if (b.type !== CelestialType.STAR || b.mass <= 0 || removedStarIds.has(b.id)) continue;

        const az0 = a.pos.z ?? 0;
        const bz0 = b.pos.z ?? 0;
        const dx = b.pos.x - a.pos.x;
        const dy = b.pos.y - a.pos.y;
        const dz = bz0 - az0;
        const dist = Math.hypot(dx, dy, dz);
        const sumR = a.radius + b.radius;
        const contactDist = sumR * 0.9;
        const rocheDist = sumR * 2.45;

        if (dist < contactDist) {
          const totalMass = a.mass + b.mass;
          const mx = (a.pos.x * a.mass + b.pos.x * b.mass) / totalMass;
          const my = (a.pos.y * a.mass + b.pos.y * b.mass) / totalMass;
          const mz = (az0 * a.mass + bz0 * b.mass) / totalMass;
          const avz = a.vel.z ?? 0;
          const bvz = b.vel.z ?? 0;
          const mvx = (a.vel.x * a.mass + b.vel.x * b.mass) / totalMass;
          const mvy = (a.vel.y * a.mass + b.vel.y * b.mass) / totalMass;
          const mvz = (avz * a.mass + bvz * b.mass) / totalMass;
          const vRel = Math.hypot(a.vel.x - b.vel.x, a.vel.y - b.vel.y, avz - bvz);
          const vEsc = Math.sqrt((2 * G * totalMass) / Math.max(12, sumR));
          const nameA = a.name || 'Star';
          const nameB = b.name || 'Companion';

          if (totalMass >= 75) {
            const bhMass = Math.max(7.5, Math.min(24, totalMass * 0.16));
            const bhRadius = Math.max(12, getSchwarzschildRadius(bhMass));
            updatedStars[i] = {
              ...a,
              type: CelestialType.BLACK_HOLE,
              name: 'SN Remnant BH',
              presetKey: undefined,
              mass: bhMass,
              radius: bhRadius,
              color: '#38bdf8',
              pos: mz === 0 ? { x: mx, y: my } : { x: mx, y: my, z: mz },
              vel: mvz === 0 ? { x: mvx, y: mvy } : { x: mvx, y: mvy, z: mvz },
            };
            removedStarIds.add(b.id);
            nextStarMap.delete(a.id);
            nextStarMap.delete(b.id);
            nextBhMap.set(a.id, { x: mx, y: my, z: mz, mass: bhMass, softening: 40 });

            stellarEvents.push({
              x: mx,
              y: my,
              z: mz,
              vx: mvx,
              vy: mvy,
              vz: mvz,
              startTime: nowSec,
              duration: 5.5,
              maxRadius: Math.max(260, sumR * 6.5),
              outcome: 'SUPERNOVA_BH',
              primaryColor: '#e0f2fe',
              secondaryColor: '#f97316',
            });
            gwRipples.push({
              x: mx,
              y: my,
              z: mz,
              startTime: nowSec,
              maxRadius: Math.max(380, sumR * 9),
              color: '#38bdf8',
            });
            spawnEjectaBurst(
              mx,
              my,
              mz,
              mvx,
              mvy,
              mvz,
              64,
              8,
              34,
              ['#ffffff', '#bae6fd', '#fde047', '#fb923c', '#ef4444'],
              2.8,
              6.2,
              1.6,
              4.2
            );
            pendingStellarEvents.push({
              outcome: 'SUPERNOVA_BH',
              title: `CORE-COLLAPSE SUPERNOVA · ${nameA} + ${nameB}`,
              detail: `Collapsed core formed a ${bhMass.toFixed(1)} M☉ Black Hole (~${Math.round(totalMass - bhMass)} M☉ envelope ejected)`,
              accentColor: 'cyan',
            });
          } else if (vRel >= vEsc * 1.35) {
            const fullDisruption = vRel >= vEsc * 1.85;
            if (fullDisruption) {
              removedStarIds.add(a.id);
              removedStarIds.add(b.id);
              nextStarMap.delete(a.id);
              nextStarMap.delete(b.id);
            } else {
              const coreMass = Math.max(5, totalMass * 0.35);
              const coreRadius = Math.max(
                10,
                Math.cbrt(a.radius * a.radius * a.radius + b.radius * b.radius * b.radius) * 0.52
              );
              updatedStars[i] = {
                ...a,
                name: 'Stripped Core',
                presetKey: 'SIRIUS',
                mass: coreMass,
                radius: coreRadius,
                color: '#e0f2fe',
                pos: mz === 0 ? { x: mx, y: my } : { x: mx, y: my, z: mz },
                vel: mvz === 0 ? { x: mvx, y: mvy } : { x: mvx, y: mvy, z: mvz },
              };
              removedStarIds.add(b.id);
              nextStarMap.set(a.id, { x: mx, y: my, z: mz, mass: coreMass, softening: 18 });
              nextStarMap.delete(b.id);
            }

            stellarEvents.push({
              x: mx,
              y: my,
              z: mz,
              vx: mvx,
              vy: mvy,
              vz: mvz,
              startTime: nowSec,
              duration: 4.0,
              maxRadius: Math.max(210, sumR * 5.4),
              outcome: 'HYPERVELOCITY_DISRUPTION',
              primaryColor: '#fef08a',
              secondaryColor: '#f43f5e',
            });
            spawnEjectaBurst(
              mx,
              my,
              mz,
              mvx,
              mvy,
              mvz,
              52,
              12,
              Math.max(26, vRel * 0.95),
              ['#fef08a', '#fb923c', '#f43f5e', a.color, b.color],
              2.2,
              5.0,
              1.5,
              3.8
            );
            pendingStellarEvents.push({
              outcome: 'HYPERVELOCITY_DISRUPTION',
              title: `HYPERVELOCITY DISRUPTION · ${nameA} × ${nameB}`,
              detail: fullDisruption
                ? `Impact (${(vRel / vEsc).toFixed(1)}× v_esc) exceeded binding energy — both stars shredded into plasma`
                : `High-energy grazing impact (${(vRel / vEsc).toFixed(1)}× v_esc) stripped envelopes into plasma ejecta`,
              accentColor: 'amber',
            });
          } else {
            const mergedMass = totalMass * 0.94;
            const mergedRadius = Math.min(
              42,
              Math.cbrt(a.radius * a.radius * a.radius + b.radius * b.radius * b.radius) * 0.92
            );
            const isBlueSupergiant = mergedMass >= 36;
            updatedStars[i] = {
              ...a,
              name: 'Blue Straggler',
              presetKey: isBlueSupergiant ? 'RIGEL' : 'SIRIUS',
              mass: mergedMass,
              radius: mergedRadius,
              color: isBlueSupergiant ? '#60a5fa' : '#bae6fd',
              pos: mz === 0 ? { x: mx, y: my } : { x: mx, y: my, z: mz },
              vel: mvz === 0 ? { x: mvx, y: mvy } : { x: mvx, y: mvy, z: mvz },
            };
            removedStarIds.add(b.id);
            nextStarMap.set(a.id, { x: mx, y: my, z: mz, mass: mergedMass, softening: 18 });
            nextStarMap.delete(b.id);

            stellarEvents.push({
              x: mx,
              y: my,
              z: mz,
              vx: mvx,
              vy: mvy,
              vz: mvz,
              startTime: nowSec,
              duration: 4.2,
              maxRadius: Math.max(190, sumR * 4.8),
              outcome: 'BLUE_STRAGGLER',
              primaryColor: '#93c5fd',
              secondaryColor: '#fb923c',
            });
            spawnEjectaBurst(
              mx,
              my,
              mz,
              mvx,
              mvy,
              mvz,
              38,
              5,
              18,
              ['#e0f2fe', '#93c5fd', '#fdba74', '#f97316'],
              2.4,
              4.8,
              1.4,
              3.2
            );
            pendingStellarEvents.push({
              outcome: 'BLUE_STRAGGLER',
              title: 'LUMINOUS RED NOVA · Blue Straggler Formed',
              detail: `${nameA} + ${nameB} coalesced (${mergedMass.toFixed(1)} M☉) — fresh core hydrogen reignited hotter blue surface`,
              accentColor: 'blue',
            });
          }
          break;
        } else if (dist < rocheDist && dist > 1) {
          const nx = dx / dist;
          const ny = dy / dist;
          const nz = dz / dist;
          const avz = a.vel.z ?? 0;
          const bvz = b.vel.z ?? 0;
          const rvx = b.vel.x - a.vel.x;
          const rvy = b.vel.y - a.vel.y;
          const rvz = bvz - avz;
          const radialSpeed = rvx * nx + rvy * ny + rvz * nz;
          const proximity = 1 - (dist - contactDist) / Math.max(1, rocheDist - contactDist);
          const damp = 1 - Math.min(0.06, 0.028 * proximity * subDt * 60);
          const deltaRadial = radialSpeed * (1 - damp);
          const totalM = a.mass + b.mass;
          const fracA = b.mass / totalM;
          const fracB = a.mass / totalM;

          const newAvz = avz + nz * deltaRadial * fracA;
          const newBvz = bvz - nz * deltaRadial * fracB;
          a.vel =
            newAvz === 0
              ? { x: a.vel.x + nx * deltaRadial * fracA, y: a.vel.y + ny * deltaRadial * fracA }
              : {
                  x: a.vel.x + nx * deltaRadial * fracA,
                  y: a.vel.y + ny * deltaRadial * fracA,
                  z: newAvz,
                };
          b.vel =
            newBvz === 0
              ? { x: b.vel.x - nx * deltaRadial * fracB, y: b.vel.y - ny * deltaRadial * fracB }
              : {
                  x: b.vel.x - nx * deltaRadial * fracB,
                  y: b.vel.y - ny * deltaRadial * fracB,
                  z: newBvz,
                };

          const fillA = a.radius / Math.pow(Math.max(1, a.mass), 0.35);
          const fillB = b.radius / Math.pow(Math.max(1, b.mass), 0.35);
          const donor = fillA >= fillB ? a : b;
          const accretor = fillA >= fillB ? b : a;
          const transferRate = 0.09 * proximity * subDt;
          const dm = Math.min(donor.mass * transferRate, Math.max(0, donor.mass - 4.5));
          if (dm > 0.0005) {
            const newAccMass = accretor.mass + dm;
            const accVz = ((accretor.vel.z ?? 0) * accretor.mass + (donor.vel.z ?? 0) * dm) / newAccMass;
            accretor.vel =
              accVz === 0
                ? {
                    x: (accretor.vel.x * accretor.mass + donor.vel.x * dm) / newAccMass,
                    y: (accretor.vel.y * accretor.mass + donor.vel.y * dm) / newAccMass,
                  }
                : {
                    x: (accretor.vel.x * accretor.mass + donor.vel.x * dm) / newAccMass,
                    y: (accretor.vel.y * accretor.mass + donor.vel.y * dm) / newAccMass,
                    z: accVz,
                  };
            donor.mass -= dm;
            accretor.mass = newAccMass;
            donor.radius = Math.max(9, donor.radius * Math.pow(donor.mass / (donor.mass + dm), 0.22));
            accretor.radius = Math.min(54, accretor.radius * Math.pow(newAccMass / (newAccMass - dm), 0.16));
            nextStarMap.set(a.id, { x: a.pos.x, y: a.pos.y, z: az0, mass: a.mass, softening: 18 });
            nextStarMap.set(b.id, { x: b.pos.x, y: b.pos.y, z: bz0, mass: b.mass, softening: 18 });
          }
        }
      }
    }

    // Pairwise Exotic Compact Object Collisions: Pulsar+Pulsar -> Kilonova & WD+WD -> Type Ia
    for (let i = 0; i < updatedStars.length; i++) {
      const a = updatedStars[i];
      if (
        (a.type !== CelestialType.PULSAR && a.type !== CelestialType.WHITE_DWARF) ||
        a.mass <= 0 ||
        removedStarIds.has(a.id)
      ) {
        continue;
      }
      for (let j = i + 1; j < updatedStars.length; j++) {
        const b = updatedStars[j];
        if (b.type !== a.type || b.mass <= 0 || removedStarIds.has(b.id)) continue;
        const az0 = a.pos.z ?? 0;
        const bz0 = b.pos.z ?? 0;
        const d = Math.hypot(b.pos.x - a.pos.x, b.pos.y - a.pos.y, bz0 - az0);
        const sumR = a.radius + b.radius;
        if (d >= sumR * 1.15) continue;

        const totalMass = a.mass + b.mass;
        const mx = (a.pos.x * a.mass + b.pos.x * b.mass) / totalMass;
        const my = (a.pos.y * a.mass + b.pos.y * b.mass) / totalMass;
        const mz = (az0 * a.mass + bz0 * b.mass) / totalMass;
        const mvx = (a.vel.x * a.mass + b.vel.x * b.mass) / totalMass;
        const mvy = (a.vel.y * a.mass + b.vel.y * b.mass) / totalMass;
        const mvz = ((a.vel.z ?? 0) * a.mass + (b.vel.z ?? 0) * b.mass) / totalMass;

        if (a.type === CelestialType.PULSAR) {
          const bhMass = Math.max(8, Math.min(20, totalMass * 0.45));
          updatedStars[i] = {
            ...a,
            type: CelestialType.BLACK_HOLE,
            name: 'Kilonova Remnant BH',
            presetKey: undefined,
            mass: bhMass,
            radius: Math.max(12, getSchwarzschildRadius(bhMass)),
            color: '#38bdf8',
            pos: mz === 0 ? { x: mx, y: my } : { x: mx, y: my, z: mz },
            vel: mvz === 0 ? { x: mvx, y: mvy } : { x: mvx, y: mvy, z: mvz },
          };
          removedStarIds.add(b.id);
          nextStarMap.delete(a.id);
          nextStarMap.delete(b.id);
          nextBhMap.set(a.id, { x: mx, y: my, z: mz, mass: bhMass, softening: 40 });

          stellarEvents.push({
            x: mx,
            y: my,
            z: mz,
            vx: mvx,
            vy: mvy,
            vz: mvz,
            startTime: nowSec,
            duration: 5.8,
            maxRadius: Math.max(300, sumR * 12),
            outcome: 'KILONOVA',
            primaryColor: '#38bdf8',
            secondaryColor: '#f59e0b',
          });
          gwRipples.push({
            x: mx,
            y: my,
            z: mz,
            startTime: nowSec,
            maxRadius: Math.max(460, sumR * 18),
            color: '#22d3ee',
          });
          spawnEjectaBurst(
            mx,
            my,
            mz,
            mvx,
            mvy,
            mvz,
            72,
            10,
            38,
            ['#ffffff', '#38bdf8', '#c084fc', '#fbbf24', '#f97316', '#f43f5e'],
            3.0,
            6.5,
            1.6,
            4.2
          );
          pendingStellarEvents.push({
            outcome: 'KILONOVA',
            title: `KILONOVA MERGER (GW170817-CLASS) · ${a.name || 'Pulsar'} + ${b.name || 'Pulsar'}`,
            detail: `Binary neutron star merger forged r-process heavy elements (gold/platinum), emitted a GW chirp & collapsed into a ${bhMass.toFixed(1)} M☉ Black Hole`,
            accentColor: 'cyan',
          });
          break;
        } else {
          removedStarIds.add(a.id);
          removedStarIds.add(b.id);
          nextStarMap.delete(a.id);
          nextStarMap.delete(b.id);

          stellarEvents.push({
            x: mx,
            y: my,
            z: mz,
            vx: mvx,
            vy: mvy,
            vz: mvz,
            startTime: nowSec,
            duration: 5.0,
            maxRadius: Math.max(280, sumR * 13),
            outcome: 'TYPE_IA_SUPERNOVA',
            primaryColor: '#e0f2fe',
            secondaryColor: '#fb923c',
          });
          spawnEjectaBurst(
            mx,
            my,
            mz,
            mvx,
            mvy,
            mvz,
            64,
            12,
            36,
            ['#ffffff', '#bae6fd', '#fde047', '#fb923c'],
            2.8,
            5.6,
            1.5,
            3.8
          );
          pendingStellarEvents.push({
            outcome: 'TYPE_IA_SUPERNOVA',
            title: 'TYPE Ia THERMONUCLEAR SUPERNOVA · Chandrasekhar Limit Exceeded',
            detail: 'Binary white dwarf merger detonated completely with zero central remnant — standard candle luminosity peak',
            accentColor: 'amber',
          });
          break;
        }
      }
    }

    const starsAfter: Attractor3D[] = Array.from(nextStarMap.entries()).map(([id, s]) => ({ id, ...s }));
    const bhsFinal: Attractor3D[] = Array.from(nextBhMap.entries()).map(([id, b]) => ({ id, ...b }));
    const allAttractorsBefore = [...secondaryBhsBefore, ...starsBefore];
    const allAttractorsAfter = [...bhsFinal, ...starsAfter];

    // Advect active supernova/nova ejecta particles under central black hole gravity
    if (ejectaParticles.length > 0) {
      const nextParticles: StellarEjectaParticle[] = [];
      for (let k = 0; k < ejectaParticles.length; k++) {
        const p = ejectaParticles[k];
        if (nowSec - p.birthTime >= p.life) continue;
        const pz = p.z ?? 0;
        const r2 = p.x * p.x + p.y * p.y + pz * pz;
        const r = Math.sqrt(r2);
        if (r < rs * 1.02) continue;
        const invR3 = 1 / Math.max(1, r2 * r);
        p.vx += -bhMu * p.x * invR3 * subDt;
        p.vy += -bhMu * p.y * invR3 * subDt;
        p.vz = (p.vz ?? 0) + -bhMu * pz * invR3 * subDt;
        p.x += p.vx * subDt;
        p.y += p.vy * subDt;
        p.z = pz + p.vz * subDt;
        nextParticles.push(p);
      }
      ejectaParticles = nextParticles;
    }

    return updatedStars
      .map(obj => {
        if (removedStarIds.has(obj.id)) {
          return { ...obj, type: CelestialType.GAS_CLOUD, radius: 0, mass: 0 };
        }
        if (
          isMassiveAttractorType(obj.type) ||
          obj.type === CelestialType.BLACK_HOLE ||
          obj.mass <= 0
        ) {
          return obj;
        }
        const pz = obj.pos.z ?? 0;
        const vz = obj.vel.z ?? 0;
        const dist = Math.hypot(obj.pos.x, obj.pos.y, pz);
        if (dist < rs) {
          return { ...obj, type: CelestialType.GAS_CLOUD, radius: 0, mass: 0 };
        }
        for (const bh of bhsFinal) {
          if (
            Math.hypot(obj.pos.x - bh.x, obj.pos.y - bh.y, pz - bh.z) <
            getSchwarzschildRadius(bh.mass)
          ) {
            return { ...obj, type: CelestialType.GAS_CLOUD, radius: 0, mass: 0 };
          }
        }

        const dt = cfg.enableTimeDilation
          ? subDt * getTimeDilationFactor(dist, rs)
          : subDt;

        const { ax: ax1, ay: ay1, az: az1 } = computeAcc(
          obj.pos.x,
          obj.pos.y,
          pz,
          allAttractorsBefore,
          obj.id
        );
        const nx = obj.pos.x + obj.vel.x * dt + 0.5 * ax1 * dt * dt;
        const ny = obj.pos.y + obj.vel.y * dt + 0.5 * ay1 * dt * dt;
        const nz = pz + vz * dt + 0.5 * az1 * dt * dt;
        if (Math.hypot(nx, ny, nz) < rs) {
          return { ...obj, type: CelestialType.GAS_CLOUD, radius: 0, mass: 0 };
        }
        const { ax: ax2, ay: ay2, az: az2 } = computeAcc(nx, ny, nz, allAttractorsAfter, obj.id);
        const nvx = obj.vel.x + 0.5 * (ax1 + ax2) * dt;
        const nvy = obj.vel.y + 0.5 * (ay1 + ay2) * dt;
        const nvz = vz + 0.5 * (az1 + az2) * dt;
        const newPos: Vector2 = nz === 0 ? { x: nx, y: ny } : { x: nx, y: ny, z: nz };
        const newVel: Vector2 = nvz === 0 ? { x: nvx, y: nvy } : { x: nvx, y: nvy, z: nvz };
        if (recordTrail) recordTrailPoint(obj.id, obj.pos.x, obj.pos.y, pz);
        return { ...obj, pos: newPos, vel: newVel };
      })
      .filter(o => o.mass > 0);
  };

  const midState = stepOnce(objects, baseDt * 0.5, false);
  const nextObjects = stepOnce(midState, baseDt * 0.5, true);

  return {
    objects: nextObjects,
    ejectaParticles,
    centralMergers: pendingCentralMergers,
    stellarCollisionNotices: pendingStellarEvents,
  };
}
