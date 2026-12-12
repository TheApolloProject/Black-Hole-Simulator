import React from 'react';
import { Compass, Globe, Orbit, Sparkles, Telescope, X } from 'lucide-react';
import {
  MILKY_WAY_LY_PER_UNIT,
  MappedExoplanet,
  MappedStarSystem,
} from '../utils/milkyWayCatalog';

interface MilkyWayInspectorProps {
  zoom: number;
  selectedSystem: MappedStarSystem | null;
  selectedPlanet: MappedExoplanet | null;
  onSelectPlanet: (planet: MappedExoplanet | null) => void;
  onZoomToSystem: (system: MappedStarSystem, planetaryScale: boolean) => void;
  onResetGalacticView: () => void;
  onExitMilkyWay: () => void;
  onCloseInspector: () => void;
}

const formatScaleBar = (zoom: number): { label: string; regime: string } => {
  // 100 px bar in world units = 100 / zoom
  if (zoom >= 24) {
    // Inside mapped planetary system compressed AU scale
    const auApprox = 140 / zoom;
    const label =
      auApprox >= 10
        ? `${auApprox.toFixed(0)} AU`
        : auApprox >= 1
          ? `${auApprox.toFixed(1)} AU`
          : `${auApprox.toFixed(2)} AU`;
    return { label, regime: 'MAPPED PLANETARY SCALE' };
  }
  const lySpan = (100 / zoom) * MILKY_WAY_LY_PER_UNIT;
  if (lySpan >= 1000) {
    return {
      label: `${(lySpan / 1000).toFixed(lySpan >= 10000 ? 0 : 1)} kly`,
      regime: 'GALACTIC SCALE',
    };
  }
  return {
    label: `${Math.max(1, Math.round(lySpan))} ly`,
    regime: 'LOCAL STELLAR NEIGHBORHOOD',
  };
};

const MilkyWayInspector: React.FC<MilkyWayInspectorProps> = ({
  zoom,
  selectedSystem,
  selectedPlanet,
  onSelectPlanet,
  onZoomToSystem,
  onResetGalacticView,
  onExitMilkyWay,
  onCloseInspector,
}) => {
  const scaleInfo = formatScaleBar(zoom);

  return (
    <>
      {/* Dynamic Scientific Scale Bar & Quick Exit Pill (bottom-left) */}
      <div className="absolute bottom-24 left-4 z-30 flex flex-col gap-2 pointer-events-auto">
        <div className="bg-slate-950/88 backdrop-blur-xl border border-cyan-500/40 rounded-xl px-3.5 py-2.5 shadow-2xl">
          <div className="flex items-center justify-between gap-4 mb-1.5">
            <span className="text-[10px] font-mono uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
              <Telescope size={12} /> Milky Way · {scaleInfo.regime}
            </span>
            <span className="text-[10px] font-mono text-slate-300">{scaleInfo.label}</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-[100px] h-1.5 border-x border-b border-cyan-400/80 relative">
              <div className="absolute left-1/2 bottom-0 w-px h-1 bg-cyan-400/60" />
            </div>
            <button
              onClick={onResetGalacticView}
              className="text-[10px] font-medium px-2 py-0.5 rounded bg-slate-800/90 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
              title="Zoom out to full 105,700 ly Milky Way overview"
            >
              Full Galaxy
            </button>
            <button
              onClick={onExitMilkyWay}
              className="text-[10px] font-medium px-2 py-0.5 rounded bg-rose-950/70 hover:bg-rose-900/80 text-rose-200 border border-rose-500/40 transition"
              title="Return to Black Hole Relativistic Sandbox"
            >
              Exit
            </button>
          </div>
        </div>
      </div>

      {/* Selected Mapped System / Confirmed Exoplanet Inspector (top-left) */}
      {selectedSystem && (
        <div className="absolute top-16 left-4 z-30 w-80 max-h-[calc(100vh-14rem)] overflow-y-auto bg-slate-950/92 backdrop-blur-xl border border-slate-700/80 rounded-2xl p-4 shadow-2xl text-slate-200 pointer-events-auto">
          <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-2.5">
            <div>
              <div className="flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: selectedSystem.starColor }}
                />
                <h3 className="text-sm font-semibold text-white leading-tight">
                  {selectedPlanet ? selectedPlanet.name : selectedSystem.name}
                </h3>
              </div>
              <p className="text-[10px] font-mono text-cyan-300 mt-0.5">
                {selectedPlanet
                  ? `${selectedSystem.name} · ${selectedPlanet.planetClass}`
                  : `${selectedSystem.catalogId} · ${selectedSystem.arm}`}
              </p>
            </div>
            <button
              onClick={onCloseInspector}
              className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
              title="Close inspector"
            >
              <X size={14} />
            </button>
          </div>

          {selectedPlanet ? (
            <div className="mt-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <button
                  onClick={() => onSelectPlanet(null)}
                  className="text-[10px] font-mono text-cyan-300 hover:text-cyan-200 underline"
                >
                  ← Back to {selectedSystem.name}
                </button>
                {selectedPlanet.habitableZone && (
                  <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/50 text-emerald-300">
                    HABITABLE ZONE
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="bg-slate-900/80 rounded-lg p-2 border border-slate-800">
                  <div className="text-[9px] text-slate-400 uppercase">Semi-Major Axis</div>
                  <div className="font-mono text-white font-semibold">
                    {selectedPlanet.semiMajorAxisAu} AU
                  </div>
                </div>
                <div className="bg-slate-900/80 rounded-lg p-2 border border-slate-800">
                  <div className="text-[9px] text-slate-400 uppercase">Orbital Period</div>
                  <div className="font-mono text-white font-semibold">
                    {selectedPlanet.orbitalPeriodDays >= 730
                      ? `${(selectedPlanet.orbitalPeriodDays / 365.25).toFixed(1)} yr`
                      : `${selectedPlanet.orbitalPeriodDays} d`}
                  </div>
                </div>
                <div className="bg-slate-900/80 rounded-lg p-2 border border-slate-800">
                  <div className="text-[9px] text-slate-400 uppercase">Radius</div>
                  <div className="font-mono text-white font-semibold">
                    {selectedPlanet.radiusEarth} R⊕
                  </div>
                </div>
                <div className="bg-slate-900/80 rounded-lg p-2 border border-slate-800">
                  <div className="text-[9px] text-slate-400 uppercase">Discovery</div>
                  <div className="font-mono text-white font-semibold">
                    {selectedPlanet.discoveryYear <= 0
                      ? 'Known'
                      : selectedPlanet.discoveryYear}
                  </div>
                </div>
              </div>

              <div className="text-[10px] text-slate-400 bg-slate-900/60 rounded-lg p-2 border border-slate-800/80">
                <span className="text-slate-300 font-semibold">Survey / Mission:</span>{' '}
                {selectedPlanet.discoveryMission}
              </div>
            </div>
          ) : (
            <div className="mt-3 space-y-2.5 text-xs">
              <p className="text-[11px] text-slate-300 leading-relaxed">{selectedSystem.summary}</p>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="bg-slate-900/80 rounded-lg p-2 border border-slate-800">
                  <div className="text-[9px] text-slate-400 uppercase">Distance (Earth)</div>
                  <div className="font-mono text-white font-semibold">
                    {selectedSystem.distanceEarthLy === 0
                      ? '0 ly (Home)'
                      : `${selectedSystem.distanceEarthLy.toLocaleString()} ly`}
                  </div>
                </div>
                <div className="bg-slate-900/80 rounded-lg p-2 border border-slate-800">
                  <div className="text-[9px] text-slate-400 uppercase">Galactic Longitude</div>
                  <div className="font-mono text-white font-semibold">
                    l = {selectedSystem.galacticLongitudeDeg.toFixed(1)}°
                  </div>
                </div>
                <div className="bg-slate-900/80 rounded-lg p-2 border border-slate-800">
                  <div className="text-[9px] text-slate-400 uppercase">From Sgr A* Core</div>
                  <div className="font-mono text-white font-semibold">
                    {selectedSystem.galacticRadiusLy.toLocaleString()} ly
                  </div>
                </div>
                <div className="bg-slate-900/80 rounded-lg p-2 border border-slate-800">
                  <div className="text-[9px] text-slate-400 uppercase">Host Mass</div>
                  <div className="font-mono text-white font-semibold">
                    {selectedSystem.massSolar >= 1000
                      ? '4.3×10⁶ M☉'
                      : `${selectedSystem.massSolar} M☉`}
                  </div>
                </div>
              </div>

              <div className="text-[10px] text-slate-400">
                <span className="text-slate-300 font-medium">Survey Data:</span>{' '}
                {selectedSystem.surveySource}
              </div>

              {selectedSystem.hasConfirmedPlanets ? (
                <>
                  <button
                    onClick={() => onZoomToSystem(selectedSystem, true)}
                    className="w-full py-2 px-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition shadow-lg shadow-cyan-950/50"
                  >
                    <Orbit size={14} /> Zoom into {selectedSystem.planets.length} Confirmed Planets
                  </button>

                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1">
                      <Globe size={11} /> Confirmed Orbiting Worlds
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedSystem.planets.map(p => (
                        <button
                          key={p.id}
                          onClick={() => {
                            onSelectPlanet(p);
                            if (zoom < 120) onZoomToSystem(selectedSystem, true);
                          }}
                          className="text-[10px] px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-slate-200 flex items-center gap-1 transition"
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: p.color }}
                          />
                          <span>{p.name}</span>
                          {p.habitableZone && (
                            <span className="text-[8px] font-mono text-emerald-400 font-bold">
                              HZ
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <div className="rounded-xl bg-amber-950/50 border border-amber-500/40 p-2.5 text-[10px] text-amber-200 flex items-start gap-2">
                  <Sparkles size={13} className="shrink-0 mt-0.5 text-amber-400" />
                  <span>
                    <strong>Mapped Star Only:</strong> No confirmed orbiting planets in current
                    observational catalogs. Planetary-scale zoom is disabled for scientific
                    accuracy.
                  </span>
                </div>
              )}

              <button
                onClick={onResetGalacticView}
                className="w-full py-1.5 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 text-[11px] flex items-center justify-center gap-1.5 border border-slate-800 transition"
              >
                <Compass size={12} /> Return to Full Milky Way Overview
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
};

export default MilkyWayInspector;
