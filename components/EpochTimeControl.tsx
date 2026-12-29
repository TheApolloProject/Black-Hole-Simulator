import React, { useEffect, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Compass,
  History,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  DEFAULT_EPOCH_YEAR,
  HISTORICAL_EPOCH_PRESETS,
  PoleStarInfo,
  SEASON_PRESETS,
  epochYearToSlider,
  findClosestEpochPreset,
  formatDayOfYear,
  formatHistoricalYear,
  getEpochSkySummary,
  normalizeEpochYear,
  parseHistoricalYearInput,
  sliderToEpochYear,
} from '../utils/historicalSkyEpoch';

interface EpochTimeControlProps {
  epochYear: number;
  dayOfYear: number;
  bodyName: string;
  obliquityDeg: number;
  precessionPeriodYears: number;
  poleInfo: PoleStarInfo;
  showPrecessionRing: boolean;
  accent?: 'cyan' | 'amber';
  onChangeEpochYear: (year: number) => void;
  onChangeDayOfYear: (day: number) => void;
  onSetSolarHour?: (hour: number) => void;
  onTogglePrecessionRing: () => void;
  onLookAtNorthPole?: () => void;
}

const EpochTimeControl: React.FC<EpochTimeControlProps> = ({
  epochYear,
  dayOfYear,
  bodyName,
  obliquityDeg,
  precessionPeriodYears,
  poleInfo,
  showPrecessionRing,
  accent = 'cyan',
  onChangeEpochYear,
  onChangeDayOfYear,
  onSetSolarHour,
  onTogglePrecessionRing,
  onLookAtNorthPole,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [yearInput, setYearInput] = useState(formatHistoricalYear(epochYear));
  const [inputError, setInputError] = useState(false);

  useEffect(() => {
    setYearInput(formatHistoricalYear(epochYear));
    setInputError(false);
  }, [epochYear]);

  const activePreset = findClosestEpochPreset(epochYear, 80);
  const epochSummary = getEpochSkySummary(epochYear, bodyName, poleInfo, obliquityDeg);

  const handleApplyInput = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseHistoricalYearInput(yearInput);
    if (parsed === null) {
      setInputError(true);
      return;
    }
    setInputError(false);
    onChangeEpochYear(parsed);
  };

  const stepYear = (delta: number) => {
    let next = epochYear + delta;
    if (epochYear < 0 && next >= 0) next += 1;
    else if (epochYear > 0 && next <= 0) next -= 1;
    onChangeEpochYear(normalizeEpochYear(next));
  };

  const borderAccent =
    accent === 'amber' ? 'border-amber-500/45' : 'border-cyan-500/45';
  const textAccent = accent === 'amber' ? 'text-amber-300' : 'text-cyan-300';
  const activeChipCls =
    accent === 'amber'
      ? 'bg-amber-500/25 border-amber-400/70 text-amber-100'
      : 'bg-cyan-500/25 border-cyan-400/70 text-cyan-100';
  const rangeAccent = accent === 'amber' ? 'accent-amber-400' : 'accent-cyan-400';

  return (
    <div className="absolute top-20 left-3 sm:left-4 z-20 flex flex-col items-start gap-2 pointer-events-none max-w-[calc(100vw-1.5rem)]">
      {/* Compact Always-Visible Epoch Pill */}
      <div
        className={`pointer-events-auto flex items-center gap-1.5 bg-slate-950/88 backdrop-blur-xl border ${borderAccent} rounded-2xl px-2.5 py-1.5 shadow-2xl text-slate-200`}
      >
        <button
          type="button"
          onClick={() => stepYear(-1000)}
          className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
          title="Step back 1,000 years"
        >
          <ChevronLeft size={13} />
        </button>

        <button
          type="button"
          onClick={() => setIsOpen(o => !o)}
          className="flex items-center gap-2 px-1.5 py-0.5 rounded-lg hover:bg-slate-900/90 transition text-left"
          title="Open Historical Time Period & Precession Controls"
        >
          <History size={14} className={textAccent} />
          <div className="leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-mono font-bold text-white">
                {formatHistoricalYear(epochYear)}
              </span>
              <span className="text-[10px] font-mono text-slate-400">
                · {formatDayOfYear(dayOfYear)}
              </span>
            </div>
            <div className="text-[9.5px] text-slate-400 truncate max-w-[185px] sm:max-w-[230px]">
              {activePreset ? activePreset.eraTitle : `North Pole: ${poleInfo.northStarName}`}
            </div>
          </div>
          {isOpen ? (
            <ChevronUp size={13} className="text-slate-400 ml-0.5" />
          ) : (
            <ChevronDown size={13} className="text-slate-400 ml-0.5" />
          )}
        </button>

        <button
          type="button"
          onClick={() => stepYear(1000)}
          className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
          title="Step forward 1,000 years"
        >
          <ChevronRight size={13} />
        </button>
      </div>

      {/* Expandable Time-Machine Drawer */}
      {isOpen && (
        <div
          className={`pointer-events-auto w-[320px] sm:w-[356px] max-h-[calc(100vh-11.5rem)] overflow-y-auto bg-slate-950/94 backdrop-blur-xl border ${borderAccent} rounded-2xl p-3.5 shadow-2xl text-slate-200 space-y-3`}
        >
          {/* Header + Reset to Present */}
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <div className="flex items-center gap-1.5">
              <History size={14} className={textAccent} />
              <span className="text-xs font-semibold text-white">
                Sky Time Period · {bodyName}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onChangeEpochYear(DEFAULT_EPOCH_YEAR)}
              className="text-[10px] font-mono text-slate-400 hover:text-white flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-800 transition"
              title="Reset to Present Day (2026 AD)"
            >
              <RotateCcw size={10} /> Present
            </button>
          </div>

          {/* Direct Year Entry (e.g. "10 000 BC", "-10000", "3000 BC", "14000 AD") */}
          <form onSubmit={handleApplyInput} className="flex items-center gap-1.5">
            <input
              type="text"
              value={yearInput}
              onChange={e => {
                setYearInput(e.target.value);
                if (inputError) setInputError(false);
              }}
              placeholder="e.g. 10,000 BC or 2026 AD"
              aria-label="Historical year input"
              className={`flex-1 bg-slate-900/95 border rounded-xl px-2.5 py-1.5 text-xs font-mono text-white placeholder-slate-500 focus:outline-none ${
                inputError
                  ? 'border-rose-500 focus:border-rose-400'
                  : 'border-slate-700 focus:border-cyan-400'
              }`}
            />
            <button
              type="submit"
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold text-white transition ${
                accent === 'amber'
                  ? 'bg-amber-600 hover:bg-amber-500'
                  : 'bg-cyan-600 hover:bg-cyan-500'
              }`}
            >
              Set Era
            </button>
          </form>
          {inputError && (
            <p className="text-[10px] text-rose-400 -mt-1.5">
              Enter a year between 100,000 BC and 100,000 AD (e.g. &quot;10 000 BC&quot;, &quot;3000 BC&quot;, &quot;2026&quot;).
            </p>
          )}

          {/* Smooth Timeline Scrub Slider */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
              <span>100,000 BC</span>
              <span className="text-white font-semibold">{formatHistoricalYear(epochYear)}</span>
              <span>100,000 AD</span>
            </div>
            <input
              type="range"
              min={-1000}
              max={1000}
              step={1}
              value={epochYearToSlider(epochYear)}
              onChange={e => onChangeEpochYear(sliderToEpochYear(Number(e.target.value)))}
              aria-label="Epoch year timeline slider"
              className={`w-full ${rangeAccent}`}
            />
          </div>

          {/* One-Click Historical & Astronomical Era Presets */}
          <div>
            <div className="text-[9.5px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">
              Historical &amp; Deep-Time Epochs
            </div>
            <div className="grid grid-cols-3 gap-1">
              {HISTORICAL_EPOCH_PRESETS.map(preset => {
                const isSelected = activePreset?.id === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onChangeEpochYear(preset.year)}
                    title={`${preset.eraTitle}: ${preset.description}`}
                    className={`px-1.5 py-1 rounded-lg text-[10px] font-mono border transition truncate ${
                      isSelected
                        ? activeChipCls
                        : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:text-white hover:bg-slate-800'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Season / Day of Year & Local Solar Time */}
          <div className="space-y-2 pt-2 border-t border-slate-800">
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
              <span className="flex items-center gap-1">
                <Calendar size={11} className={textAccent} /> Season / Date
              </span>
              <span className="text-slate-200">{formatDayOfYear(dayOfYear)}</span>
            </div>
            <input
              type="range"
              min={1}
              max={365}
              step={1}
              value={dayOfYear}
              onChange={e => onChangeDayOfYear(Number(e.target.value))}
              aria-label="Day of year slider"
              className={`w-full ${rangeAccent}`}
            />
            <div className="grid grid-cols-4 gap-1">
              {SEASON_PRESETS.map(s => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => onChangeDayOfYear(s.dayOfYear)}
                  className={`py-1 rounded-lg text-[9.5px] font-mono border transition ${
                    Math.abs(dayOfYear - s.dayOfYear) <= 4
                      ? activeChipCls
                      : 'bg-slate-900/75 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {s.shortLabel}
                </button>
              ))}
            </div>

            {onSetSolarHour && (
              <div className="flex items-center gap-1 pt-1">
                <span className="text-[9.5px] font-mono text-slate-400 flex items-center gap-1 mr-1">
                  <Clock size={10} /> Time:
                </span>
                {[
                  { label: 'Midnight', hour: 0 },
                  { label: 'Dawn', hour: 6 },
                  { label: 'Noon', hour: 12 },
                  { label: 'Dusk', hour: 19.5 },
                ].map(t => (
                  <button
                    key={t.label}
                    type="button"
                    onClick={() => onSetSolarHour(t.hour)}
                    className="flex-1 py-1 rounded-lg text-[9.5px] font-mono bg-slate-900/80 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white transition"
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Live Epoch Astronomical Almanac */}
          <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-2.5 space-y-2">
            <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono">
              <div className="bg-slate-950/80 rounded-lg p-1.5 border border-slate-800/80">
                <span className="text-[9px] text-slate-400 block">NORTH POLE STAR</span>
                <span className="text-white font-semibold">
                  {poleInfo.northStarName} ({poleInfo.northSeparationDeg.toFixed(1)}°)
                </span>
              </div>
              <div className="bg-slate-950/80 rounded-lg p-1.5 border border-slate-800/80">
                <span className="text-[9px] text-slate-400 block">AXIAL TILT / CYCLE</span>
                <span className="text-white font-semibold">
                  {obliquityDeg.toFixed(1)}° ·{' '}
                  {Math.abs(precessionPeriodYears) >= 1000000
                    ? `${(Math.abs(precessionPeriodYears) / 1000000).toFixed(1)}M yr`
                    : `${Math.round(Math.abs(precessionPeriodYears) / 1000)}k yr`}
                </span>
              </div>
            </div>

            <p className="text-[10.5px] text-slate-300 leading-relaxed">{epochSummary}</p>

            <div className="flex items-center gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={onTogglePrecessionRing}
                className={`flex-1 py-1.5 px-2 rounded-lg text-[10px] font-medium border flex items-center justify-center gap-1 transition ${
                  showPrecessionRing
                    ? activeChipCls
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
                title="Show North Celestial Pole reticle & axial precession circle"
              >
                <Sparkles size={11} /> Pole &amp; Precession Ring
              </button>
              {onLookAtNorthPole && (
                <button
                  type="button"
                  onClick={onLookAtNorthPole}
                  className="py-1.5 px-2.5 rounded-lg text-[10px] font-medium bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 flex items-center gap-1 transition"
                  title="Point camera toward the North Celestial Pole"
                >
                  <Compass size={11} /> Aim Pole
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default EpochTimeControl;
