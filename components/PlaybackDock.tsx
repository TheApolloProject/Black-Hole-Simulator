import React, { useState } from 'react';
import {
  Crosshair,
  Hand,
  Keyboard,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { BLACK_HOLE_PRESETS, SCENARIOS } from '../constants';
import { COSMIC_PHENOMENA_LIST } from '../utils/cosmicPhenomenaCatalog';
import {
  BlackHolePresetKey,
  CosmicPhenomenonKey,
  InteractionMode,
  LaunchBodyType,
  ScaleMode,
  ScenarioId,
} from '../types';

interface PlaybackDockProps {
  isPaused: boolean;
  onTogglePause: () => void;
  timeScale: number;
  onChangeTimeScale: (scale: number) => void;
  activeScenario: ScenarioId;
  onSelectScenario: (id: ScenarioId) => void;
  interactionMode: InteractionMode;
  onChangeInteractionMode: (mode: InteractionMode) => void;
  launchBodyType: LaunchBodyType;
  onChangeLaunchBodyType: (type: LaunchBodyType) => void;
  launchBlackHoleKey: BlackHolePresetKey;
  onChangeLaunchBlackHoleKey: (key: BlackHolePresetKey) => void;
  launchPhenomenonKey: CosmicPhenomenonKey;
  onChangeLaunchPhenomenonKey: (key: CosmicPhenomenonKey) => void;
  scaleMode: ScaleMode;
  onChangeScaleMode: (mode: ScaleMode) => void;
  onResetCamera: () => void;
}

const TIME_PRESETS = [0.25, 0.5, 1.0, 2.0, 4.0];

const SHORTCUTS = [
  { key: 'Space', desc: 'Play / Pause simulation' },
  { key: 'R', desc: 'Reset camera view' },
  { key: 'G', desc: 'Toggle spacetime curvature grid' },
  { key: '1 – 5', desc: 'Switch guided scientific scenarios' },
  { key: 'Shift + Drag', desc: 'Quick-launch orbit from Pan mode' },
  { key: 'Esc', desc: 'Deselect body & unlock camera' },
];

const PlaybackDock: React.FC<PlaybackDockProps> = ({
  isPaused,
  onTogglePause,
  timeScale,
  onChangeTimeScale,
  activeScenario,
  onSelectScenario,
  interactionMode,
  onChangeInteractionMode,
  launchBodyType,
  onChangeLaunchBodyType,
  launchBlackHoleKey,
  onChangeLaunchBlackHoleKey,
  launchPhenomenonKey,
  onChangeLaunchPhenomenonKey,
  scaleMode,
  onChangeScaleMode,
  onResetCamera,
}) => {
  const [showShortcuts, setShowShortcuts] = useState(false);
  const scenario = SCENARIOS[activeScenario];

  return (
    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-2 max-w-[96vw] pointer-events-none">
      {/* Keyboard Shortcuts Popover */}
      {showShortcuts && (
        <div className="pointer-events-auto bg-slate-950/95 backdrop-blur-xl border border-slate-700/80 rounded-xl p-3.5 shadow-2xl w-80">
          <div className="flex items-center justify-between border-b border-slate-800 pb-1.5 mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
              <Keyboard size={13} /> Keyboard Shortcuts
            </span>
            <button
              onClick={() => setShowShortcuts(false)}
              className="text-slate-400 hover:text-white"
            >
              <X size={13} />
            </button>
          </div>
          <div className="space-y-1.5">
            {SHORTCUTS.map(s => (
              <div key={s.key} className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300">{s.desc}</span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono text-[10px] text-cyan-200">
                  {s.key}
                </kbd>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Subtle Active Scenario Objective Pill (hidden on small mobile screens to maximize canvas) */}
      <div className="hidden sm:flex pointer-events-auto bg-slate-950/75 backdrop-blur-md border border-slate-800/90 rounded-full px-3.5 py-1 text-[11px] text-slate-300 items-center gap-2 shadow-lg max-w-2xl">
        <Sparkles size={12} className="text-cyan-400 shrink-0" />
        <span className="font-semibold text-white shrink-0">{scenario.title}:</span>
        <span className="truncate">{scenario.objective}</span>
      </div>

      {/* Main Dock Bar (horizontally scrollable single row on phones, wrapped on desktop) */}
      <div className="pointer-events-auto flex flex-nowrap sm:flex-wrap items-center justify-start sm:justify-center gap-1.5 sm:gap-2 bg-slate-950/88 backdrop-blur-xl border border-slate-700/80 rounded-2xl px-2.5 sm:px-3 py-1.5 sm:py-2 shadow-2xl overflow-x-auto max-w-[96vw]">
        {/* Play / Pause & Time Warp Scrubbers */}
        <div className="flex items-center gap-1.5 pr-2 border-r border-slate-800">
          <button
            onClick={onTogglePause}
            className={`p-2 rounded-xl text-white transition ${
              isPaused
                ? 'bg-emerald-600 hover:bg-emerald-500'
                : 'bg-cyan-600 hover:bg-cyan-500'
            }`}
            title="Play / Pause (Space)"
          >
            {isPaused ? <Play size={15} /> : <Pause size={15} />}
          </button>

          <div className="flex items-center gap-0.5 bg-slate-900 p-0.5 rounded-lg border border-slate-800 font-mono tabular-nums">
            {TIME_PRESETS.map(preset => (
              <button
                key={preset}
                onClick={() => onChangeTimeScale(preset)}
                className={`px-2 py-1 rounded-md text-[10px] transition ${
                  Math.abs(timeScale - preset) < 0.05
                    ? 'bg-cyan-500/25 text-cyan-200 font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {preset}x
              </button>
            ))}
          </div>
        </div>

        {/* Scenario Switcher */}
        <div className="flex items-center gap-1 pr-2 border-r border-slate-800">
          {(Object.keys(SCENARIOS) as ScenarioId[]).map((id, idx) => {
            const item = SCENARIOS[id];
            const isActive = id === activeScenario;
            return (
              <button
                key={id}
                onClick={() => onSelectScenario(id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition ${
                  isActive
                    ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50'
                    : 'text-slate-400 hover:bg-slate-800/80 hover:text-white border border-transparent'
                }`}
                title={`${item.title} (Key ${idx + 1})`}
              >
                {item.shortLabel}
              </button>
            );
          })}
        </div>

        {/* Pan / Launch + Launch Body Selector */}
        <div className="flex items-center gap-1.5 pr-2 border-r border-slate-800">
          <div className="inline-flex rounded-lg bg-slate-900 p-0.5 border border-slate-800">
            <button
              onClick={() => onChangeInteractionMode('pan')}
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition ${
                interactionMode === 'pan'
                  ? 'bg-slate-700 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Pan & select bodies (Shift+Drag to quick-launch)"
            >
              <Hand size={12} /> Pan
            </button>
            <button
              onClick={() => onChangeInteractionMode('launch')}
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition ${
                interactionMode === 'launch'
                  ? 'bg-cyan-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Click & drag on canvas to launch orbit"
            >
              <Crosshair size={12} /> Launch
            </button>
          </div>

          {interactionMode === 'launch' && (
            <div className="inline-flex flex-wrap items-center gap-0.5">
              {(
                [
                  { id: 'COMET', label: 'COMET', group: 'body' },
                  { id: 'PLANET', label: 'PLANET', group: 'body' },
                  { id: 'STAR', label: 'STAR', group: 'body' },
                  { id: 'BLACK_HOLE', label: 'BLACK HOLE', group: 'bh' },
                  { id: 'PHENOMENON', label: 'EXOTIC', group: 'exotic' },
                  { id: 'SOLAR_SYSTEM', label: 'SOLAR', group: 'sys' },
                  { id: 'KEPLER_90', label: 'KEPLER-90', group: 'sys' },
                  { id: 'TRAPPIST_1', label: 'TRAPPIST-1', group: 'sys' },
                ] as Array<{ id: LaunchBodyType; label: string; group: 'body' | 'bh' | 'exotic' | 'sys' }>
              ).map((item, idx) => {
                const active = launchBodyType === item.id;
                const activeClass =
                  item.group === 'bh'
                    ? 'bg-purple-500/30 border-purple-400/70 text-purple-200'
                    : item.group === 'exotic'
                      ? 'bg-fuchsia-500/30 border-fuchsia-400/70 text-fuchsia-200'
                      : item.group === 'sys'
                        ? 'bg-cyan-500/25 border-cyan-400/70 text-cyan-200'
                        : 'bg-amber-500/20 border-amber-400/60 text-amber-200';
                return (
                  <button
                    key={item.id}
                    onClick={() => onChangeLaunchBodyType(item.id)}
                    className={`px-1.5 py-1 rounded text-[10px] font-mono border transition ${
                      idx === 5 ? 'ml-1' : ''
                    } ${
                      active
                        ? activeClass
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                    title={
                      item.group === 'bh'
                        ? 'Launch a real cataloged black hole'
                        : item.group === 'exotic'
                          ? 'Launch a Quasar, Pulsar, Magnetar, White Dwarf or HH Jet'
                          : item.group === 'sys'
                            ? `Launch complete ${item.label} planetary system`
                            : `Launch ${item.label.toLowerCase()}`
                    }
                  >
                    {item.label}
                  </button>
                );
              })}

              {launchBodyType === 'BLACK_HOLE' && (
                <select
                  value={launchBlackHoleKey}
                  onChange={e => onChangeLaunchBlackHoleKey(e.target.value as BlackHolePresetKey)}
                  className="ml-1 bg-slate-900 border border-purple-500/50 rounded px-1.5 py-0.5 text-[10px] font-mono text-purple-200 focus:outline-none focus:border-purple-400"
                  title="Select cataloged black hole to launch"
                >
                  {Object.entries(BLACK_HOLE_PRESETS).map(([key, bh]) => (
                    <option key={key} value={key}>
                      {bh.label}
                    </option>
                  ))}
                </select>
              )}

              {launchBodyType === 'PHENOMENON' && (
                <select
                  value={launchPhenomenonKey}
                  onChange={e => onChangeLaunchPhenomenonKey(e.target.value as CosmicPhenomenonKey)}
                  className="ml-1 bg-slate-900 border border-fuchsia-500/50 rounded px-1.5 py-0.5 text-[10px] font-mono text-fuchsia-200 focus:outline-none focus:border-fuchsia-400"
                  title="Select exotic cosmic phenomenon to launch"
                >
                  {COSMIC_PHENOMENA_LIST.map(ph => (
                    <option key={ph.key} value={ph.key}>
                      {ph.label}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
        </div>

        {/* Scale Mode, Reset Camera, Shortcuts */}
        <div className="flex items-center gap-1">
          <button
            onClick={() => onChangeScaleMode(scaleMode === 'visual' ? 'logarithmic' : 'visual')}
            className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[11px] font-mono text-slate-200 transition"
            title="Switch between Visual Scale and Logarithmic Scale"
          >
            <Maximize2 size={11} className="text-sky-400" />
            {scaleMode === 'visual' ? 'Visual' : 'Log'}
          </button>

          <button
            onClick={onResetCamera}
            className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white transition"
            title="Reset Camera View (R)"
          >
            <RotateCcw size={13} />
          </button>

          <button
            onClick={() => setShowShortcuts(prev => !prev)}
            className={`p-1.5 rounded-lg border transition ${
              showShortcuts
                ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-300 hover:text-white'
            }`}
            title="Keyboard Shortcuts"
          >
            <Keyboard size={13} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default PlaybackDock;
