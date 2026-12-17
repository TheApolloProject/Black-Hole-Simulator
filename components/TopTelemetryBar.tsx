import React, { useState } from 'react';
import {
  Activity,
  BookOpen,
  Box,
  CircleDot,
  Eye,
  Grid3X3,
  Layers,
  Navigation,
  Settings,
  X,
} from 'lucide-react';
import { SimulationConfig, ViewDimension, ViewportState } from '../types';
import { getSchwarzschildRadius } from '../utils/physics';

interface TopTelemetryBarProps {
  config: SimulationConfig;
  setConfig: React.Dispatch<React.SetStateAction<SimulationConfig>>;
  viewport: ViewportState;
  objectCount: number;
  fps: number;
  resolvedQuality: 'high' | 'balanced' | 'performance';
  centralBlackHoleName: string;
  viewDimension: ViewDimension;
  onChangeViewDimension: (dim: ViewDimension) => void;
  isSidebarExpanded: boolean;
  toggleSidebar: () => void;
}

const PHYSICS_GLOSSARY = [
  {
    term: 'Event Horizon (1.0 Rs)',
    color: 'text-rose-400',
    dot: 'bg-rose-400',
    desc: 'Boundary where escape velocity equals the speed of light (c). Nothing crossing inward can return.',
  },
  {
    term: 'Photon Sphere (1.5 Rs)',
    color: 'text-sky-400',
    dot: 'bg-sky-400',
    desc: 'Unstable orbital shell where gravity bends light into circular paths around the singularity.',
  },
  {
    term: 'ISCO (3.0 Rs)',
    color: 'text-amber-400',
    dot: 'bg-amber-400',
    desc: 'Innermost Stable Circular Orbit for a non-rotating Schwarzschild black hole; inside this, matter spirals inward.',
  },
  {
    term: 'Time Dilation (dτ/dt)',
    color: 'text-purple-400',
    dot: 'bg-purple-400',
    desc: 'Clocks run slower deeper in the gravity well: dτ/dt = √(1 − Rs / r).',
  },
  {
    term: 'Oberth Effect',
    color: 'text-emerald-400',
    dot: 'bg-emerald-400',
    desc: 'A prograde engine burn yields maximum kinetic energy gain when fired at highest speed (periapsis).',
  },
];

const TopTelemetryBar: React.FC<TopTelemetryBarProps> = ({
  config,
  setConfig,
  viewport,
  objectCount,
  fps,
  resolvedQuality,
  centralBlackHoleName,
  viewDimension,
  onChangeViewDimension,
  isSidebarExpanded,
  toggleSidebar,
}) => {
  const [showLegend, setShowLegend] = useState(false);
  const rs = getSchwarzschildRadius(config.blackHoleMass);

  const toggleOverlay = (
    key: 'showGrid' | 'showLensing' | 'showReferenceRings' | 'showVelocityVectors'
  ) => {
    setConfig(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const fpsColor =
    fps >= 50 ? 'text-emerald-400' : fps >= 35 ? 'text-amber-400' : 'text-rose-400';

  return (
    <header className="absolute top-3 left-3 right-3 z-30 pointer-events-none flex flex-col gap-2">
      <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-2 bg-slate-950/85 backdrop-blur-xl border border-slate-800/90 rounded-xl px-3.5 py-2 shadow-2xl">
        {/* Observatory Brand + Live Core Telemetry */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-4 min-w-0">
          <div className="flex items-center gap-2 pr-2 sm:pr-3 sm:border-r border-slate-800 min-w-0">
            <div className="w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_10px_#f59e0b] shrink-0" />
            <div className="min-w-0">
              <div className="text-[11px] sm:text-xs font-bold tracking-wider uppercase text-slate-100 leading-none truncate max-w-[115px] sm:max-w-none">
                {centralBlackHoleName}
              </div>
              <div className="hidden sm:block text-[10px] font-mono text-slate-400 leading-tight">
                RELATIVISTIC OBSERVATORY
              </div>
            </div>
          </div>

          <div className="hidden md:flex flex-wrap items-center gap-4 text-[11px] font-mono tabular-nums">
            <div title="Black hole mass in solar masses (M☉)">
              <span className="text-slate-500 mr-1">MASS</span>
              <span className="text-cyan-300 font-semibold">
                {config.blackHoleMass.toFixed(1)} M☉
              </span>
            </div>
            <div title="Schwarzschild radius: event horizon scale">
              <span className="text-slate-500 mr-1">Rs</span>
              <span className="text-amber-300 font-semibold">{rs.toFixed(1)} u</span>
            </div>
            <div title="Simulation time warp multiplier">
              <span className="text-slate-500 mr-1">WARP</span>
              <span className="text-slate-100 font-semibold">
                {config.isPaused ? 'PAUSED' : `${config.timeScale.toFixed(2)}x`}
              </span>
            </div>
            <div title="Active celestial bodies in simulation">
              <span className="text-slate-500 mr-1">BODIES</span>
              <span className="text-slate-100 font-semibold">{objectCount}</span>
            </div>
            <div className="hidden md:block" title="Camera magnification">
              <span className="text-slate-500 mr-1">ZOOM</span>
              <span className="text-sky-300 font-semibold">{viewport.zoom.toFixed(2)}x</span>
            </div>
          </div>
        </div>

        {/* Overlay Quick Toggles, 2D/3D Switch, Legend, FPS & Controls Drawer */}
        <div className="flex items-center gap-1.5">
          {/* 2D / 3D Observatory Dimension Switch */}
          <div
            className="flex items-center bg-slate-900/90 border border-slate-700/80 rounded-lg p-0.5 mr-1"
            role="group"
            aria-label="Observatory Dimension"
          >
            <button
              onClick={() => onChangeViewDimension('2d')}
              className={`px-2 py-0.5 rounded-md text-[11px] font-mono flex items-center gap-1 transition ${
                viewDimension === '2d'
                  ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/50'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
              title="2D Relativistic Observatory"
            >
              <Layers size={11} /> 2D
            </button>
            <button
              onClick={() => onChangeViewDimension('3d')}
              className={`px-2 py-0.5 rounded-md text-[11px] font-mono flex items-center gap-1 transition ${
                viewDimension === '3d'
                  ? 'bg-violet-500/30 text-violet-200 border border-violet-400/60 shadow-[0_0_10px_rgba(139,92,246,0.25)]'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
              title="3D WebGL2 Relativistic Observatory"
            >
              <Box size={11} /> 3D
            </button>
          </div>

          <div className="hidden lg:flex items-center gap-1 pr-2 mr-1 border-r border-slate-800">
            <button
              onClick={() => toggleOverlay('showGrid')}
              className={`px-2 py-1 rounded-md text-[11px] font-mono flex items-center gap-1 border transition ${
                config.showGrid
                  ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-200'
                  : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
              title="Toggle Spacetime Curvature Grid (G)"
            >
              <Grid3X3 size={12} /> Grid
            </button>
            <button
              onClick={() => toggleOverlay('showLensing')}
              className={`px-2 py-1 rounded-md text-[11px] font-mono flex items-center gap-1 border transition ${
                config.showLensing
                  ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-200'
                  : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
              title="Toggle Gravitational Lensing Field"
            >
              <Eye size={12} /> Lens
            </button>
            <button
              onClick={() => toggleOverlay('showReferenceRings')}
              className={`px-2 py-1 rounded-md text-[11px] font-mono flex items-center gap-1 border transition ${
                config.showReferenceRings
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                  : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
              title="Toggle Reference Radii (1.0 Rs, 1.5 Rs, 3.0 Rs)"
            >
              <CircleDot size={12} /> Radii
            </button>
            <button
              onClick={() => toggleOverlay('showVelocityVectors')}
              className={`px-2 py-1 rounded-md text-[11px] font-mono flex items-center gap-1 border transition ${
                config.showVelocityVectors
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                  : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
              title="Toggle Instantaneous Velocity Vectors"
            >
              <Navigation size={12} /> Vel
            </button>
          </div>

          <button
            onClick={() => setShowLegend(prev => !prev)}
            className={`hidden sm:flex px-2.5 py-1 rounded-lg text-[11px] font-medium items-center gap-1.5 border transition ${
              showLegend
                ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                : 'bg-slate-900 border-slate-700/80 text-slate-300 hover:text-white'
            }`}
            title="Scientific Legend & Physics Reference"
          >
            <BookOpen size={12} /> Legend
          </button>

          <div
            className="hidden sm:flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-900/90 border border-slate-800 text-[11px] font-mono tabular-nums"
            title={`Live rendering frame rate · Quality tier: ${resolvedQuality.toUpperCase()} (${config.qualityTier === 'auto' ? 'Auto' : 'Manual'})`}
          >
            <Activity size={11} className={fpsColor} />
            <span className={fpsColor}>{fps}</span>
            <span className="text-slate-500">FPS</span>
            <span className="text-[9px] px-1 py-0.2 rounded bg-slate-800 text-sky-300 uppercase">
              {resolvedQuality === 'performance' ? 'PERF' : resolvedQuality === 'balanced' ? 'BAL' : 'HIGH'}
            </span>
          </div>

          <button
            onClick={toggleSidebar}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1.5 border transition ${
              isSidebarExpanded
                ? 'bg-cyan-600/25 border-cyan-400/50 text-cyan-200'
                : 'bg-slate-900 border-slate-700/80 text-slate-300 hover:text-white'
            }`}
            title="Toggle Simulation Controls Drawer"
          >
            <Settings size={12} /> Controls
          </button>
        </div>
      </div>

      {/* Collapsible Scientific Legend & Physics Tooltips Card */}
      {showLegend && (
        <div className="pointer-events-auto self-end w-full max-w-md bg-slate-950/92 backdrop-blur-xl border border-slate-700/80 rounded-xl p-4 shadow-2xl space-y-3">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
              <BookOpen size={13} /> Scientific Reference &amp; Overlays
            </span>
            <button
              onClick={() => setShowLegend(false)}
              className="text-slate-400 hover:text-white"
              aria-label="Close legend"
            >
              <X size={14} />
            </button>
          </div>
          <div className="space-y-2.5">
            {PHYSICS_GLOSSARY.map(item => (
              <div key={item.term} className="text-[11px] leading-relaxed">
                <div className={`font-mono font-semibold flex items-center gap-1.5 ${item.color}`}>
                  <span className={`w-2 h-2 rounded-full ${item.dot}`} />
                  {item.term}
                </div>
                <p className="text-slate-300/90 pl-3.5 mt-0.5">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </header>
  );
};

export default TopTelemetryBar;
