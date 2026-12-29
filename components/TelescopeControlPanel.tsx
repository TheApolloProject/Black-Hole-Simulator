import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Eye,
  Lock,
  Search,
  Sparkles,
  Telescope,
  Unlock,
  X,
} from 'lucide-react';
import {
  ComputedTelescopeOptics,
  EyepieceId,
  TELESCOPE_EYEPIECES,
  TELESCOPE_INSTRUMENTS,
  TelescopeInstrumentId,
  TelescopeVisualMode,
  formatAngularSize,
  getInstrumentById,
} from '../utils/telescopeOptics';

export interface TelescopeGoToTarget {
  id: string;
  name: string;
  catalogId?: string;
  category: 'local' | 'galaxy' | 'nebula' | 'star';
  altDeg: number;
  azDeg: number;
  magLabel?: string;
  note?: string;
}

interface TelescopeControlPanelProps {
  surfaceName: string;
  instrumentId: TelescopeInstrumentId;
  eyepieceId: EyepieceId;
  visualMode: TelescopeVisualMode;
  optics: ComputedTelescopeOptics;
  showReticle: boolean;
  trackingTargetId: string | null;
  trackingTargetName: string | null;
  targets: TelescopeGoToTarget[];
  accent?: 'cyan' | 'amber';
  onChangeInstrument: (id: TelescopeInstrumentId) => void;
  onChangeEyepiece: (id: EyepieceId) => void;
  onChangeVisualMode: (mode: TelescopeVisualMode) => void;
  onToggleReticle: () => void;
  onToggleTracking: () => void;
  onSlewToTarget: (target: TelescopeGoToTarget) => void;
  onStowTelescope: () => void;
}

const TelescopeControlPanel: React.FC<TelescopeControlPanelProps> = ({
  surfaceName,
  instrumentId,
  eyepieceId,
  visualMode,
  optics,
  showReticle,
  trackingTargetId,
  trackingTargetName,
  targets,
  accent = 'cyan',
  onChangeInstrument,
  onChangeEyepiece,
  onChangeVisualMode,
  onToggleReticle,
  onToggleTracking,
  onSlewToTarget,
  onStowTelescope,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<'all' | 'local' | 'galaxy' | 'nebula' | 'star'>('all');
  const [query, setQuery] = useState('');

  const instrument = getInstrumentById(instrumentId);

  const filteredTargets = useMemo(() => {
    const q = query.trim().toLowerCase();
    return targets
      .filter(t => (activeTab === 'all' ? true : t.category === activeTab))
      .filter(
        t =>
          !q ||
          t.name.toLowerCase().includes(q) ||
          (t.catalogId && t.catalogId.toLowerCase().includes(q))
      )
      .sort((a, b) => {
        // Above-horizon targets first, then highest altitude first
        const aUp = a.altDeg > 2 ? 1 : 0;
        const bUp = b.altDeg > 2 ? 1 : 0;
        if (aUp !== bUp) return bUp - aUp;
        return b.altDeg - a.altDeg;
      });
  }, [targets, activeTab, query]);

  const borderCls = accent === 'amber' ? 'border-amber-500/45' : 'border-cyan-500/45';
  const textAccent = accent === 'amber' ? 'text-amber-300' : 'text-cyan-300';
  const activeBtnCls =
    accent === 'amber'
      ? 'bg-amber-500/25 border-amber-400/70 text-amber-100'
      : 'bg-cyan-500/25 border-cyan-400/70 text-cyan-100';

  return (
    <div className="absolute top-20 right-3 sm:right-4 z-20 flex flex-col items-end gap-2 pointer-events-none max-w-[calc(100vw-1.5rem)]">
      {/* Compact Header / Collapse Toggle */}
      <div
        className={`pointer-events-auto flex items-center gap-2 bg-slate-950/92 backdrop-blur-xl border ${borderCls} rounded-2xl px-3 py-1.5 shadow-2xl text-slate-200`}
      >
        <button
          type="button"
          onClick={() => setCollapsed(c => !c)}
          className="flex items-center gap-2 text-left hover:text-white transition"
          title="Expand / Collapse Ground Telescope Controls"
        >
          <Telescope size={15} className={textAccent} />
          <div className="leading-tight">
            <div className="text-xs font-semibold text-white flex items-center gap-1.5">
              <span>{instrument.shortName}</span>
              <span className={`font-mono text-[10px] ${textAccent}`}>
                {Math.round(optics.magnification)}×
              </span>
            </div>
            <div className="text-[9.5px] font-mono text-slate-400">
              TFOV {formatAngularSize(optics.tfovDeg)} ·{' '}
              {optics.seeingArcsec < 0.05 ? 'Vacuum 0.00″' : `Seeing ${optics.seeingArcsec.toFixed(1)}″`}
            </div>
          </div>
          {collapsed ? (
            <ChevronDown size={13} className="text-slate-400 ml-1" />
          ) : (
            <ChevronUp size={13} className="text-slate-400 ml-1" />
          )}
        </button>

        <span className="text-slate-700">|</span>

        <button
          type="button"
          onClick={onStowTelescope}
          className="px-2 py-1 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 text-rose-200 text-[10px] font-semibold flex items-center gap-1 transition"
          title="Stow Visual Telescope (T or Esc)"
        >
          <X size={11} /> Stow
        </button>
      </div>

      {/* Main Observatory Telescope Drawer */}
      {!collapsed && (
        <div
          className={`pointer-events-auto w-[320px] sm:w-[348px] max-h-[calc(100vh-12rem)] overflow-y-auto bg-slate-950/94 backdrop-blur-xl border ${borderCls} rounded-2xl p-3.5 shadow-2xl text-slate-200 space-y-3`}
        >
          {/* Instrument Selector */}
          <div>
            <div className="flex items-center justify-between text-[9.5px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">
              <span>Ground Instrument ({surfaceName})</span>
              <span className="text-slate-300">{instrument.focalRatio}</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {TELESCOPE_INSTRUMENTS.map(inst => {
                const selected = inst.id === instrumentId;
                return (
                  <button
                    key={inst.id}
                    type="button"
                    onClick={() => onChangeInstrument(inst.id)}
                    title={inst.description}
                    className={`px-2 py-1.5 rounded-xl border text-left transition ${
                      selected
                        ? activeBtnCls
                        : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <div className="text-[11px] font-semibold leading-tight">{inst.shortName}</div>
                    <div className="text-[9px] font-mono text-slate-400">
                      D={inst.apertureMm >= 1000 ? `${inst.apertureMm / 1000}m` : `${inst.apertureMm}mm`} ·{' '}
                      {inst.hasSpiderSpikes ? 'Reflector' : 'Unobstructed'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Eyepiece / Magnification Selector */}
          <div>
            <div className="flex items-center justify-between text-[9.5px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">
              <span>Eyepiece (Scroll to Zoom)</span>
              <span className={textAccent}>
                {Math.round(optics.magnification)}× · TFOV {formatAngularSize(optics.tfovDeg)}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {TELESCOPE_EYEPIECES.map(ep => {
                const selected = ep.id === eyepieceId;
                return (
                  <button
                    key={ep.id}
                    type="button"
                    onClick={() => onChangeEyepiece(ep.id)}
                    title={`${ep.label} (${ep.apparentFovDeg}° AFOV) — ${ep.role}`}
                    className={`py-1.5 px-1 rounded-lg border text-center transition ${
                      selected
                        ? activeBtnCls
                        : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <div className="text-[10.5px] font-mono font-semibold">{ep.label}</div>
                    <div className="text-[8px] text-slate-400 truncate">{ep.role.split(' ')[0]}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Visual Eye (Scotopic) vs Astro-Color Sensor */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onChangeVisualMode('scotopic')}
              className={`py-1.5 px-2 rounded-xl border text-[10.5px] font-medium flex items-center justify-center gap-1.5 transition ${
                visualMode === 'scotopic'
                  ? activeBtnCls
                  : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-white'
              }`}
              title="Realistic human scotopic night vision: faint nebulae & galaxies appear silvery-gray/teal; bright planets & stars stay in true color"
            >
              <Eye size={12} /> Visual Eye
            </button>
            <button
              type="button"
              onClick={() => onChangeVisualMode('color_sensor')}
              className={`py-1.5 px-2 rounded-xl border text-[10.5px] font-medium flex items-center justify-center gap-1.5 transition ${
                visualMode === 'color_sensor'
                  ? 'bg-fuchsia-500/25 border-fuchsia-400/70 text-fuchsia-100'
                  : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-white'
              }`}
              title="Live-stacked astro-camera sensor revealing full emission colors (Hα, O III, dust lanes)"
            >
              <Sparkles size={12} /> Color Sensor
            </button>
          </div>

          {/* Live Optical Telemetry */}
          <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-2.5 space-y-1.5">
            <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono">
              <div className="bg-slate-950/80 rounded-lg p-1.5 border border-slate-800/80">
                <span className="text-[8.5px] text-slate-400 block">DAWES / EFF. RES</span>
                <span className="text-white font-semibold">
                  {optics.dawesLimitArcsec.toFixed(2)}″ / {optics.effectiveResArcsec.toFixed(2)}″
                </span>
              </div>
              <div className="bg-slate-950/80 rounded-lg p-1.5 border border-slate-800/80">
                <span className="text-[8.5px] text-slate-400 block">LIMITING MAG</span>
                <span className="text-white font-semibold">
                  {optics.limitingMag.toFixed(1)} V ({Math.round(optics.lightGatheringFactor).toLocaleString()}× eye)
                </span>
              </div>
              <div className="bg-slate-950/80 rounded-lg p-1.5 border border-slate-800/80">
                <span className="text-[8.5px] text-slate-400 block">SEEING / AIRMASS</span>
                <span className={optics.seeingArcsec < 0.05 ? 'text-emerald-300 font-semibold' : 'text-white font-semibold'}>
                  {optics.seeingArcsec < 0.05
                    ? '0.00″ · Vacuum'
                    : `${optics.seeingArcsec.toFixed(2)}″ · X=${optics.airmass.toFixed(2)}`}
                </span>
              </div>
              <div className="bg-slate-950/80 rounded-lg p-1.5 border border-slate-800/80">
                <span className="text-[8.5px] text-slate-400 block">EXIT PUPIL</span>
                <span className="text-white font-semibold">{optics.exitPupilMm.toFixed(2)} mm</span>
              </div>
            </div>

            <div className="text-[10px] text-slate-300 flex items-center justify-between pt-0.5">
              <span className="font-mono text-[9.5px] text-slate-400">{optics.seeingRating}</span>
              {optics.isEmptyMagnification && (
                <span className="text-[9.5px] font-mono text-amber-300 flex items-center gap-1">
                  <AlertTriangle size={10} /> Seeing-Limited
                </span>
              )}
            </div>

            {/* Mount Tracking & Reticle Controls */}
            <div className="flex items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={onToggleTracking}
                className={`flex-1 py-1.5 px-2 rounded-lg text-[10px] font-medium border flex items-center justify-center gap-1 transition ${
                  trackingTargetId
                    ? activeBtnCls
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
                title="Toggle Equatorial Sidereal Drive (when OFF, celestial objects naturally drift across the eyepiece!)"
              >
                {trackingTargetId ? <Lock size={11} /> : <Unlock size={11} />}
                {trackingTargetName ? `Track: ${trackingTargetName}` : 'Drift (Unguided)'}
              </button>
              <button
                type="button"
                onClick={onToggleReticle}
                className={`py-1.5 px-2.5 rounded-lg text-[10px] font-medium border flex items-center gap-1 transition ${
                  showReticle
                    ? activeBtnCls
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
                title="Toggle Illuminated Reticle & Angular Scale Bar"
              >
                <Crosshair size={11} /> Reticle
              </button>
            </div>
          </div>

          {/* GoTo Target Finder Catalog */}
          <div className="space-y-2 pt-1 border-t border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-[9.5px] font-mono uppercase tracking-wider text-slate-400">
                GoTo Target Catalog
              </span>
              <span className="text-[9.5px] font-mono text-emerald-300">
                {targets.filter(t => t.altDeg > 2).length} Above Horizon
              </span>
            </div>

            <div className="relative">
              <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search Saturn, M31, M42, Albireo..."
                aria-label="Search telescope GoTo targets"
                className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-7 pr-2.5 py-1.5 text-[11px] text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div className="grid grid-cols-5 gap-1 text-[9.5px] font-mono">
              {(
                [
                  ['all', 'All'],
                  ['local', 'Solar'],
                  ['galaxy', 'Galaxies'],
                  ['nebula', 'Nebulae'],
                  ['star', 'Stars'],
                ] as const
              ).map(([tabKey, label]) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setActiveTab(tabKey)}
                  className={`py-1 rounded-lg border transition ${
                    activeTab === tabKey
                      ? activeBtnCls
                      : 'bg-slate-900/75 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="max-h-44 overflow-y-auto space-y-1 pr-0.5">
              {filteredTargets.map(target => {
                const isUp = target.altDeg > 2;
                const isLocked = trackingTargetId === target.id;
                return (
                  <button
                    key={target.id}
                    type="button"
                    disabled={!isUp}
                    onClick={() => onSlewToTarget(target)}
                    className={`w-full px-2.5 py-1.5 rounded-xl border text-left flex items-center justify-between gap-2 transition ${
                      isLocked
                        ? activeBtnCls
                        : isUp
                          ? 'bg-slate-900/80 hover:bg-slate-800 border-slate-800 text-slate-200'
                          : 'bg-slate-950/60 border-slate-900 text-slate-500 cursor-not-allowed opacity-65'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold truncate">{target.name}</div>
                      <div className="text-[9px] font-mono text-slate-400 truncate">
                        {target.catalogId || target.category.toUpperCase()}
                        {target.magLabel ? ` · ${target.magLabel}` : ''}
                      </div>
                    </div>
                    <div className="text-right shrink-0 font-mono text-[9.5px]">
                      <span className={isUp ? 'text-emerald-300' : 'text-slate-600'}>
                        {isUp ? `ALT ${Math.round(target.altDeg)}°` : 'Below'}
                      </span>
                    </div>
                  </button>
                );
              })}
              {filteredTargets.length === 0 && (
                <div className="text-[10.5px] text-slate-500 text-center py-3">
                  No matching targets found.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TelescopeControlPanel;
