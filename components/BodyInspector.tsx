import React from 'react';
import {
  Crosshair,
  Eye,
  Flame,
  RotateCcw,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { BLACK_HOLE_PRESETS, C } from '../constants';
import { BlackHolePresetKey, CelestialObject, CelestialType, CosmicPhenomenonKey } from '../types';
import { COSMIC_PHENOMENA_PRESETS } from '../utils/cosmicPhenomenaCatalog';
import {
  getEscapeVelocity,
  getOrbitalState,
  getSchwarzschildRadius,
  getTidalStretch,
  getTimeDilationFactor,
} from '../utils/physics';

interface BodyInspectorProps {
  body: CelestialObject | null;
  blackHoleMass: number;
  enableTimeDilation: boolean;
  isTracking: boolean;
  onToggleTracking: () => void;
  onBurn: (bodyId: string, factor: number) => void;
  onRemove: (bodyId: string) => void;
  onVisitSandboxSky?: (planetId: string) => void;
  onClose: () => void;
}

const BodyInspector: React.FC<BodyInspectorProps> = ({
  body,
  blackHoleMass,
  enableTimeDilation,
  isTracking,
  onToggleTracking,
  onBurn,
  onRemove,
  onVisitSandboxSky,
  onClose,
}) => {
  if (!body) return null;

  const rs = getSchwarzschildRadius(blackHoleMass);
  const dist = Math.hypot(body.pos.x, body.pos.y);
  const distRs = dist / rs;
  const speed = Math.hypot(body.vel.x, body.vel.y);
  const speedPctC = Math.min(99.9, (speed / C) * 100);
  const escapeVel = getEscapeVelocity(dist, blackHoleMass);
  const escapePctC = Math.min(99.9, (escapeVel / C) * 100);
  const dilation = getTimeDilationFactor(dist, rs);
  const stretch = getTidalStretch(dist, rs, body.radius);
  const orbitalState = getOrbitalState(body, blackHoleMass);
  const bhCatalog =
    body.type === CelestialType.BLACK_HOLE &&
    body.presetKey &&
    body.presetKey in BLACK_HOLE_PRESETS
      ? BLACK_HOLE_PRESETS[body.presetKey as BlackHolePresetKey]
      : null;
  const phenomenonCatalog =
    body.presetKey && body.presetKey in COSMIC_PHENOMENA_PRESETS
      ? COSMIC_PHENOMENA_PRESETS[body.presetKey as CosmicPhenomenonKey]
      : null;

  const stateBadge =
    orbitalState === 'HYPERBOLIC'
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
      : orbitalState === 'INSPIRAL'
        ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
        : 'bg-sky-500/15 text-sky-300 border-sky-500/40';

  return (
    <aside className="absolute top-16 sm:top-20 left-2 sm:left-3 z-20 w-[calc(100vw-1rem)] sm:w-72 max-h-[54dvh] sm:max-h-none overflow-y-auto bg-slate-950/90 backdrop-blur-xl border border-slate-700/80 rounded-xl shadow-2xl pointer-events-auto">
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="w-3 h-3 rounded-full shrink-0 ring-2 ring-white/20"
            style={{
              backgroundColor: body.color,
              boxShadow: `0 0 10px ${body.color}`,
            }}
          />
          <div className="min-w-0">
            <div className="text-xs font-bold text-white truncate">
              {body.name || body.type}
            </div>
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              {body.type} INSPECTOR
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <span
            className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold border ${stateBadge}`}
          >
            {orbitalState}
          </span>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-0.5"
            title="Deselect body (Esc)"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Real-time Telemetry Grid */}
      <div className="p-3.5 space-y-2.5">
        <div className="grid grid-cols-2 gap-2 font-mono tabular-nums text-[11px]">
          <div className="bg-slate-900/80 border border-slate-800/90 rounded-lg p-2">
            <div className="text-[9px] uppercase text-slate-500">Distance</div>
            <div className="text-amber-300 font-semibold text-xs mt-0.5">
              {distRs.toFixed(2)} Rs
            </div>
          </div>
          <div className="bg-slate-900/80 border border-slate-800/90 rounded-lg p-2">
            <div className="text-[9px] uppercase text-slate-500">Orbital Speed</div>
            <div className="text-emerald-400 font-semibold text-xs mt-0.5">
              {speedPctC.toFixed(1)}% c
            </div>
          </div>
          <div className="bg-slate-900/80 border border-slate-800/90 rounded-lg p-2">
            <div className="text-[9px] uppercase text-slate-500">Time (dτ/dt)</div>
            <div className="text-purple-300 font-semibold text-xs mt-0.5">
              {enableTimeDilation ? `${dilation.toFixed(3)}x` : '1.000x (off)'}
            </div>
          </div>
          <div className="bg-slate-900/80 border border-slate-800/90 rounded-lg p-2">
            <div className="text-[9px] uppercase text-slate-500">Escape Vel</div>
            <div className="text-sky-300 font-semibold text-xs mt-0.5">
              {escapePctC.toFixed(1)}% c
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400 px-1">
          <span>
            Mass: <strong className="text-slate-200">{body.mass.toFixed(1)} M</strong>
          </span>
          <span>
            Radius: <strong className="text-slate-200">{body.radius.toFixed(1)}</strong>
          </span>
          {stretch > 1.1 && body.type !== CelestialType.BLACK_HOLE && (
            <span className="text-orange-400 font-semibold">
              Tidal {stretch.toFixed(2)}x
            </span>
          )}
        </div>

        {/* Real Astrophysical Catalog Card for Spawned Black Holes */}
        {bhCatalog && (
          <div className="bg-purple-950/35 border border-purple-700/50 rounded-lg p-2.5 space-y-1 text-[10px] font-mono">
            <div className="text-purple-300 font-semibold uppercase tracking-wider">
              {bhCatalog.category} · {bhCatalog.host}
            </div>
            <div className="flex justify-between text-slate-400">
              <span>Catalog Mass:</span>
              <span className="text-amber-300">{bhCatalog.realMassLabel}</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>Real Horizon:</span>
              <span className="text-cyan-300">{bhCatalog.realRsLabel}</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>Spin / Dist:</span>
              <span className="text-purple-200">
                {bhCatalog.spin} · {bhCatalog.distance}
              </span>
            </div>
          </div>
        )}

        {/* Real Astrophysical Catalog Card for Exotic Cosmic Phenomena */}
        {phenomenonCatalog && (
          <div className="bg-cyan-950/35 border border-cyan-600/50 rounded-lg p-2.5 space-y-1 text-[10px] font-mono">
            <div className="text-cyan-300 font-semibold uppercase tracking-wider">
              {phenomenonCatalog.category} · {phenomenonCatalog.distance}
            </div>
            <div className="flex justify-between text-slate-400">
              <span>Catalog Mass:</span>
              <span className="text-amber-300">{phenomenonCatalog.realMassLabel}</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>Spin / Period:</span>
              <span className="text-cyan-200">{phenomenonCatalog.spinOrPeriod}</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>Magnetic Field:</span>
              <span className="text-fuchsia-300">{phenomenonCatalog.magneticField}</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>Jet / Luminosity:</span>
              <span className="text-emerald-300">{phenomenonCatalog.jetSpeed}</span>
            </div>
            <div className="text-[9.5px] font-sans text-slate-300 pt-1 leading-relaxed border-t border-cyan-800/40">
              {phenomenonCatalog.summary}
            </div>
          </div>
        )}

        {/* Camera Tracking & Orbital Maneuver Actions */}
        <div className="pt-2 border-t border-slate-800 space-y-1.5">
          {body.type === CelestialType.PLANET && onVisitSandboxSky && (
            <button
              onClick={() => onVisitSandboxSky(body.id)}
              className="w-full py-2 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white shadow-lg shadow-amber-950/50 transition"
              title="Look up from this planet's surface/cloud deck to see the Black Hole and live sandbox bodies overhead"
            >
              <Eye size={13} /> Visit Planet Sky (Sandbox)
            </button>
          )}
          <button
            onClick={onToggleTracking}
            className={`w-full py-1.5 px-2.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 border transition ${
              isTracking
                ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
          >
            {isTracking ? (
              <>
                <Unlock size={13} /> Unlock Camera Tracking
              </>
            ) : (
              <>
                <Crosshair size={13} /> Lock Camera on Body
              </>
            )}
          </button>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => onBurn(body.id, 1.15)}
              className="py-1.5 px-2 rounded-lg bg-emerald-950/60 hover:bg-emerald-900/60 border border-emerald-700/50 text-emerald-200 text-[11px] font-medium flex items-center justify-center gap-1 transition"
              title="Prograde burn: increase speed +15% along velocity vector (Oberth Effect)"
            >
              <Flame size={12} /> Prograde +15%
            </button>
            <button
              onClick={() => onBurn(body.id, 0.85)}
              className="py-1.5 px-2 rounded-lg bg-amber-950/60 hover:bg-amber-900/60 border border-amber-700/50 text-amber-200 text-[11px] font-medium flex items-center justify-center gap-1 transition"
              title="Retrograde burn: reduce speed -15% to lower periapsis"
            >
              <RotateCcw size={12} /> Retro -15%
            </button>
          </div>

          <button
            onClick={() => onRemove(body.id)}
            className="w-full py-1.5 px-2.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/50 border border-rose-800/50 text-rose-300 text-[11px] font-medium flex items-center justify-center gap-1.5 transition"
          >
            <Trash2 size={12} /> Remove Body
          </button>
        </div>
      </div>
    </aside>
  );
};

export default BodyInspector;
