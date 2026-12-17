import React, { useState } from 'react';
import { Settings, Play, Pause, RefreshCw, PlusCircle, Grid3X3, Eye, Globe, Sun, Rocket, ChevronsUp, Compass, Clock, RotateCw, Disc, Tag, CircleDot, Maximize2, Navigation, Sparkles, Orbit, Save, FolderOpen, Trash2, Telescope } from 'lucide-react';
import { BlackHolePresetKey, CosmicPhenomenonKey, PlanetarySystemKey, QualityTier, ScientificGalaxyId, SimulationConfig, ViewportState } from '../types';
import { PLANET_PRESETS, PlanetPresetKey, STAR_PRESETS, StarPresetKey, PLANETARY_SYSTEM_PRESETS, BLACK_HOLE_PRESETS } from '../constants';
import { COSMIC_PHENOMENA_LIST, COSMIC_PHENOMENA_PRESETS } from '../utils/cosmicPhenomenaCatalog';
import { SavedCustomScenario } from '../utils/storage';
import { MAPPED_MILKY_WAY_SYSTEMS, MappedStarSystem } from '../utils/milkyWayCatalog';
import {
  MAPPED_MILKY_WAY_NEBULAE,
  MappedNebula,
  NebulaSpectralMode,
} from '../utils/nebulaCatalog';
import {
  ExtragalacticLandmark,
  SCIENTIFIC_GALAXIES,
  SCIENTIFIC_GALAXY_LIST,
} from '../utils/scientificGalaxiesCatalog';

interface ControlPanelProps {
  config: SimulationConfig;
  setConfig: React.Dispatch<React.SetStateAction<SimulationConfig>>;
  viewport: ViewportState;
  setViewport: React.Dispatch<React.SetStateAction<ViewportState>>;
  onReset: () => void;
  onAddObject: () => void; // Adds Comet
  onAddPlanet: (key: PlanetPresetKey) => void;
  onAddStar: (key: StarPresetKey) => void;
  onSpawnSystem: (key: PlanetarySystemKey, replaceExisting: boolean) => void;
  onSpawnBlackHole: (key: BlackHolePresetKey) => void;
  onSetCentralBlackHole: (key: BlackHolePresetKey) => void;
  onSpawnPhenomenon: (key: CosmicPhenomenonKey) => void;
  onSpawnKilonovaBinary: () => void;
  onEnterGalaxy: (galaxyId: ScientificGalaxyId) => void;
  onExitGalaxy: () => void;
  onJumpToMilkyWaySystem: (system: MappedStarSystem, planetaryScale: boolean) => void;
  onJumpToNebula: (nebula: MappedNebula) => void;
  onJumpToLandmark: (landmark: ExtragalacticLandmark) => void;
  nebulaSpectralMode: NebulaSpectralMode;
  onChangeNebulaSpectralMode: (mode: NebulaSpectralMode) => void;
  savedScenarios: SavedCustomScenario[];
  onSaveCustomScenario: (name: string) => void;
  onLoadCustomScenario: (scenario: SavedCustomScenario) => void;
  onDeleteCustomScenario: (id: string) => void;
  onLaunchSlingshot: () => void;
  onBoost: () => void;
  isExpanded: boolean;
  toggleExpand: () => void;
}

const ControlPanel: React.FC<ControlPanelProps> = ({ 
  config, 
  setConfig, 
  viewport,
  setViewport,
  onReset, 
  onAddObject,
  onAddPlanet,
  onAddStar,
  onSpawnSystem,
  onSpawnBlackHole,
  onSetCentralBlackHole,
  onSpawnPhenomenon,
  onSpawnKilonovaBinary,
  onEnterGalaxy,
  onExitGalaxy,
  onJumpToMilkyWaySystem,
  onJumpToNebula,
  onJumpToLandmark,
  nebulaSpectralMode,
  onChangeNebulaSpectralMode,
  savedScenarios,
  onSaveCustomScenario,
  onLoadCustomScenario,
  onDeleteCustomScenario,
  onLaunchSlingshot,
  onBoost,
  isExpanded,
  toggleExpand 
}) => {
  const [selectedPlanet, setSelectedPlanet] = useState<PlanetPresetKey>('EARTH');
  const [selectedStar, setSelectedStar] = useState<StarPresetKey>('SUN');
  const [selectedSystem, setSelectedSystem] = useState<PlanetarySystemKey>('SOLAR_SYSTEM');
  const [selectedBlackHole, setSelectedBlackHole] = useState<BlackHolePresetKey>('SGR_A_STAR');
  const [selectedPhenomenon, setSelectedPhenomenon] = useState<CosmicPhenomenonKey>('QUASAR_3C273');
  const [selectedGalaxyId, setSelectedGalaxyId] = useState<ScientificGalaxyId>('milky_way');
  const [scenarioName, setScenarioName] = useState('');
  
  const updateConfig = <K extends keyof SimulationConfig>(key: K, value: SimulationConfig[K]) => {
    setConfig(prev => ({ ...prev, [key]: value }));
  };

  const updateRotation = (degrees: number) => {
    setViewport(prev => ({ ...prev, rotation: degrees * (Math.PI / 180) }));
  };

  return (
    <div
      className={`fixed md:absolute inset-x-2 bottom-2 h-[72dvh] md:inset-x-auto md:top-16 md:right-3 md:bottom-24 md:h-auto md:w-80 bg-slate-950/94 backdrop-blur-xl border border-slate-700/80 rounded-2xl md:rounded-xl shadow-2xl transition-all duration-300 ease-in-out z-40 md:z-30 ${
        isExpanded
          ? 'translate-y-0 md:translate-x-0 opacity-100 pointer-events-auto'
          : 'translate-y-[115%] md:translate-y-0 md:translate-x-[115%] opacity-0 pointer-events-none'
      }`}
    >
      {isExpanded && (
        <div className="flex flex-col h-full overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 flex justify-between items-center">
             <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Settings className="text-cyan-400" size={16} />
                Observatory Controls
             </h2>
             <button onClick={toggleExpand} className="text-slate-400 hover:text-white text-sm">
                ✕
             </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-6">
            
            {/* Scientific Galaxies Observatory (Milky Way, Andromeda M31, LMC, M33, M51, M104) */}
            <div className="space-y-2.5 bg-gradient-to-br from-cyan-950/50 to-indigo-950/40 p-3.5 rounded-xl border border-cyan-500/30">
              <div className="flex items-center justify-between">
                <label className="text-xs uppercase tracking-wider text-cyan-300 font-semibold flex items-center gap-1.5">
                  <Telescope size={14} /> Scientific Galaxies
                </label>
                <span className="text-[9px] font-mono text-cyan-200/80 bg-cyan-950/80 px-1.5 py-0.5 rounded border border-cyan-500/30">
                  {SCIENTIFIC_GALAXIES[config.activeGalaxyId ?? selectedGalaxyId].hubbleType}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Spawn &amp; explore real cataloged galaxies (Gaia, HST, JWST, Chandra) with mapped-only scientific zoom limits.
              </p>

              <select
                value={config.activeGalaxyId ?? selectedGalaxyId}
                onChange={e => {
                  const nextId = e.target.value as ScientificGalaxyId;
                  setSelectedGalaxyId(nextId);
                  if (config.activeGalaxyId !== null) {
                    onEnterGalaxy(nextId);
                  }
                }}
                className="w-full bg-slate-900/90 border border-cyan-500/40 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-400"
              >
                {SCIENTIFIC_GALAXY_LIST.map(g => (
                  <option key={g.id} value={g.id}>
                    {g.shortName} ({g.distanceLabel})
                  </option>
                ))}
              </select>

              <div className="flex gap-1.5">
                <button
                  onClick={() => onEnterGalaxy(selectedGalaxyId)}
                  className="flex-1 py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 bg-cyan-600 hover:bg-cyan-500 text-white shadow-lg shadow-cyan-950/60 transition"
                >
                  <Telescope size={14} />
                  {config.activeGalaxyId === selectedGalaxyId
                    ? 'Center Galaxy'
                    : `Spawn ${SCIENTIFIC_GALAXIES[selectedGalaxyId].shortName}`}
                </button>
                {config.activeGalaxyId !== null && (
                  <button
                    onClick={onExitGalaxy}
                    className="py-2 px-3 rounded-lg text-xs font-semibold bg-rose-600/85 hover:bg-rose-500 text-white transition"
                    title="Exit to deep-sky view with this galaxy visible in background"
                  >
                    Exit
                  </button>
                )}
              </div>

              {config.activeGalaxyId !== null && (
                <div className="pt-2 border-t border-cyan-500/20 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span>Beacons &amp; Survey Overlays</span>
                    <input
                      type="checkbox"
                      checked={config.showMilkyWayOverlays}
                      onChange={e => updateConfig('showMilkyWayOverlays', e.target.checked)}
                      className="rounded bg-slate-800 border-slate-600 text-cyan-500 focus:ring-0"
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span>Nebula Spectrum</span>
                    <div className="inline-flex rounded-md bg-slate-900 p-0.5 border border-slate-700 text-[10px]">
                      <button
                        onClick={() => onChangeNebulaSpectralMode('optical')}
                        className={`px-2 py-0.5 rounded transition ${
                          nebulaSpectralMode === 'optical'
                            ? 'bg-cyan-600 text-white font-semibold'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        HST Optical
                      </button>
                      <button
                        onClick={() => onChangeNebulaSpectralMode('jwst_ir')}
                        className={`px-2 py-0.5 rounded transition ${
                          nebulaSpectralMode === 'jwst_ir'
                            ? 'bg-amber-600 text-white font-semibold'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        JWST IR
                      </button>
                    </div>
                  </div>
                  <div className="text-[10px] font-mono uppercase tracking-wider text-cyan-300/90 pt-1">
                    {config.activeGalaxyId === 'milky_way'
                      ? 'Galactic Navigator (Stars & Nebulae)'
                      : `${SCIENTIFIC_GALAXIES[config.activeGalaxyId].shortName} Mapped Landmarks`}
                  </div>
                  <div className="max-h-52 overflow-y-auto space-y-1 pr-1">
                    {config.activeGalaxyId === 'milky_way' ? (
                      <>
                        <div className="text-[9px] font-mono uppercase text-teal-300/80 pt-0.5 pb-0.5">
                          Mapped Nebulae &amp; Gas Clouds
                        </div>
                        {MAPPED_MILKY_WAY_NEBULAE.map(neb => (
                          <button
                            key={neb.id}
                            onClick={() => onJumpToNebula(neb)}
                            className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-teal-900/50 text-left transition"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: neb.color }}
                              />
                              <span className="text-[11px] text-slate-200 truncate">{neb.name}</span>
                            </div>
                            <span className="text-[9px] font-mono shrink-0 px-1.5 py-0.5 rounded bg-teal-500/20 text-teal-300">
                              Cloud
                            </span>
                          </button>
                        ))}
                        <div className="text-[9px] font-mono uppercase text-cyan-300/80 pt-1.5 pb-0.5">
                          Mapped Star &amp; Planetary Systems
                        </div>
                        {MAPPED_MILKY_WAY_SYSTEMS.map(sys => (
                          <button
                            key={sys.id}
                            onClick={() => onJumpToMilkyWaySystem(sys, sys.hasConfirmedPlanets)}
                            className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-slate-800 text-left transition"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: sys.starColor }}
                              />
                              <span className="text-[11px] text-slate-200 truncate">{sys.name}</span>
                            </div>
                            <span
                              className={`text-[9px] font-mono shrink-0 px-1.5 py-0.5 rounded ${
                                sys.hasConfirmedPlanets
                                  ? 'bg-cyan-500/20 text-cyan-300'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {sys.hasConfirmedPlanets ? `${sys.planets.length}P` : 'Star'}
                            </span>
                          </button>
                        ))}
                      </>
                    ) : (
                      SCIENTIFIC_GALAXIES[config.activeGalaxyId].landmarks.map(lm => (
                        <button
                          key={lm.id}
                          onClick={() => onJumpToLandmark(lm)}
                          className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-slate-800 text-left transition"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: lm.color }}
                            />
                            <span className="text-[11px] text-slate-200 truncate">{lm.name}</span>
                          </div>
                          <span className="text-[9px] font-mono shrink-0 px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                            {lm.distanceFromCoreKly === 0 ? 'Core' : `${lm.distanceFromCoreKly}kly`}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Exotic Cosmic Phenomena (Quasars, Pulsars, Magnetars, Kilonovae, White Dwarfs, HH Jets) */}
            <div className="space-y-2.5 bg-gradient-to-br from-fuchsia-950/40 to-slate-950/60 p-3.5 rounded-xl border border-fuchsia-500/30">
              <div className="flex items-center justify-between">
                <label className="text-xs uppercase tracking-wider text-fuchsia-300 font-semibold flex items-center gap-1.5">
                  <Sparkles size={14} /> Exotic Phenomena
                </label>
                <span className="text-[9px] font-mono text-fuchsia-200/80 bg-fuchsia-950/80 px-1.5 py-0.5 rounded border border-fuchsia-500/30">
                  {COSMIC_PHENOMENA_PRESETS[selectedPhenomenon].category}
                </span>
              </div>

              <select
                value={selectedPhenomenon}
                onChange={e => setSelectedPhenomenon(e.target.value as CosmicPhenomenonKey)}
                className="w-full bg-slate-900/90 border border-fuchsia-500/40 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-fuchsia-400"
              >
                {COSMIC_PHENOMENA_LIST.map(ph => (
                  <option key={ph.key} value={ph.key}>
                    {ph.label} ({ph.realMassLabel})
                  </option>
                ))}
              </select>

              <p className="text-[10.5px] text-slate-300 leading-relaxed">
                {COSMIC_PHENOMENA_PRESETS[selectedPhenomenon].summary}
              </p>

              <div className="flex gap-1.5">
                <button
                  onClick={() => onSpawnPhenomenon(selectedPhenomenon)}
                  className="flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold bg-fuchsia-600 hover:bg-fuchsia-500 text-white transition"
                >
                  Spawn Object
                </button>
                <button
                  onClick={onSpawnKilonovaBinary}
                  className="py-1.5 px-2.5 rounded-lg text-[11px] font-semibold bg-cyan-700/80 hover:bg-cyan-600 text-cyan-100 border border-cyan-400/40 transition"
                  title="Spawn two inspiraling neutron stars to trigger a GW170817-class Kilonova merger"
                >
                  Kilonova
                </button>
              </div>
            </div>

            {/* Playback */}
            <div className="space-y-3">
              <label className="text-xs uppercase tracking-wider text-gray-400 font-semibold">Playback</label>
              <div className="flex gap-2">
                <button 
                  onClick={() => updateConfig('isPaused', !config.isPaused)}
                  className={`flex-1 flex items-center justify-center gap-2 py-2 rounded font-medium transition ${config.isPaused ? 'bg-green-600 hover:bg-green-500 text-white' : 'bg-red-600 hover:bg-red-500 text-white'}`}
                >
                  {config.isPaused ? <><Play size={16} /> Resume</> : <><Pause size={16} /> Pause</>}
                </button>
                <button 
                  onClick={onReset}
                  className="bg-gray-700 hover:bg-gray-600 text-white p-2 rounded transition"
                  title="Reset Simulation"
                >
                  <RefreshCw size={18} />
                </button>
              </div>
            </div>

            {/* Maneuvers Section */}
            <div className="space-y-3">
              <label className="text-xs uppercase tracking-wider text-green-400 font-semibold flex items-center gap-2">
                <Rocket size={12}/> Maneuvers
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button 
                  onClick={onLaunchSlingshot}
                  className="bg-gray-800 hover:bg-gray-700 border border-green-700/50 text-green-100 p-2 rounded text-xs flex flex-col items-center gap-1 transition"
                >
                   <Rocket size={16} className="text-green-400" />
                   Launch Slingshot
                </button>
                <button 
                  onClick={onBoost}
                  className="bg-gray-800 hover:bg-gray-700 border border-amber-700/50 text-amber-100 p-2 rounded text-xs flex flex-col items-center gap-1 transition"
                >
                   <ChevronsUp size={16} className="text-amber-400" />
                   Gravity Assist
                </button>
              </div>
              <p className="text-[10px] text-gray-500">
                Launch a high-speed comet or boost existing objects.
              </p>
            </div>

            {/* Black Hole Properties */}
            <div className="space-y-4">
               <label className="text-xs uppercase tracking-wider text-gray-400 font-semibold">Singularity</label>
               
               <div>
                 <div className="flex justify-between text-sm mb-1">
                    <span className="text-gray-300">Mass</span>
                    <span className="text-cyan-400 font-mono">{config.blackHoleMass.toFixed(1)} M☉</span>
                 </div>
                 <input 
                    type="range" min="1" max="50" step="0.5"
                    value={config.blackHoleMass}
                    onChange={(e) => updateConfig('blackHoleMass', parseFloat(e.target.value))}
                    className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-cyan-500"
                 />
               </div>
            </div>

            {/* Visuals */}
            <div className="space-y-4">
               <label className="text-xs uppercase tracking-wider text-gray-400 font-semibold">Visuals & Lensing</label>
               
               <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-300 flex items-center gap-2"><Eye size={16}/> Show Lensing</span>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input type="checkbox" checked={config.showLensing} onChange={(e) => updateConfig('showLensing', e.target.checked)} className="sr-only peer" />
                    <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-cyan-600"></div>
                  </label>
               </div>

               <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-300 flex items-center gap-2"><Clock size={16}/> Time Dilation</span>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input type="checkbox" checked={config.enableTimeDilation} onChange={(e) => updateConfig('enableTimeDilation', e.target.checked)} className="sr-only peer" />
                    <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-cyan-600"></div>
                  </label>
               </div>

               <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-300 flex items-center gap-2"><Grid3X3 size={16}/> Show Grid</span>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input type="checkbox" checked={config.showGrid} onChange={(e) => updateConfig('showGrid', e.target.checked)} className="sr-only peer" />
                    <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-cyan-600"></div>
                  </label>
               </div>

               <div className="flex items-center justify-between" title="Display instantaneous velocity vectors on all orbiting bodies">
                  <span className="text-sm text-gray-300 flex items-center gap-2"><Navigation size={16}/> Velocity Vectors</span>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input type="checkbox" checked={config.showVelocityVectors} onChange={(e) => updateConfig('showVelocityVectors', e.target.checked)} className="sr-only peer" />
                    <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-cyan-600"></div>
                  </label>
               </div>

               <div className="flex items-center justify-between" title="Show Event Horizon (1.0 Rs), Photon Sphere (1.5 Rs), and ISCO (3.0 Rs)">
                  <span className="text-sm text-gray-300 flex items-center gap-2"><CircleDot size={16}/> Reference Rings (Rs)</span>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input type="checkbox" checked={config.showReferenceRings} onChange={(e) => updateConfig('showReferenceRings', e.target.checked)} className="sr-only peer" />
                    <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-cyan-600"></div>
                  </label>
               </div>

               <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-300 flex items-center gap-2"><Disc size={16}/> Doppler Accretion Disk</span>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input type="checkbox" checked={config.showDopplerDisk} onChange={(e) => updateConfig('showDopplerDisk', e.target.checked)} className="sr-only peer" />
                    <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-cyan-600"></div>
                  </label>
               </div>

               <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-300 flex items-center gap-2"><Tag size={16}/> Body Labels</span>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input type="checkbox" checked={config.showLabels} onChange={(e) => updateConfig('showLabels', e.target.checked)} className="sr-only peer" />
                    <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-cyan-600"></div>
                  </label>
               </div>

               <div className="space-y-1.5">
                  <span className="text-sm text-gray-300 flex items-center gap-2"><Maximize2 size={14}/> Visual Scale Mode</span>
                  <div className="grid grid-cols-2 gap-1.5 bg-gray-800 p-1 rounded-lg border border-gray-700">
                    <button
                      onClick={() => updateConfig('scaleMode', 'visual')}
                      className={`py-1 rounded text-xs font-medium transition ${config.scaleMode === 'visual' ? 'bg-cyan-600 text-white' : 'text-gray-400 hover:text-white'}`}
                    >
                      Visual
                    </button>
                    <button
                      onClick={() => updateConfig('scaleMode', 'logarithmic')}
                      className={`py-1 rounded text-xs font-medium transition ${config.scaleMode === 'logarithmic' ? 'bg-cyan-600 text-white' : 'text-gray-400 hover:text-white'}`}
                    >
                      Logarithmic
                    </button>
                  </div>
               </div>

               <div className="space-y-1.5" title="Auto starts at High quality and only steps down if FPS drops below 42">
                  <span className="text-sm text-gray-300 flex items-center gap-2"><Sparkles size={14}/> Render Quality</span>
                  <div className="grid grid-cols-4 gap-1 bg-gray-800 p-1 rounded-lg border border-gray-700">
                    {(['auto', 'high', 'balanced', 'performance'] as QualityTier[]).map(tier => (
                      <button
                        key={tier}
                        onClick={() => updateConfig('qualityTier', tier)}
                        className={`py-1 rounded text-[10px] font-mono uppercase transition ${config.qualityTier === tier ? 'bg-cyan-600 text-white' : 'text-gray-400 hover:text-white'}`}
                      >
                        {tier === 'performance' ? 'Perf' : tier === 'balanced' ? 'Bal' : tier}
                      </button>
                    ))}
                  </div>
               </div>

               <div>
                 <div className="flex justify-between text-sm mb-1">
                    <span className="text-gray-300">Time Scale</span>
                    <span className="text-cyan-400 font-mono">{config.timeScale.toFixed(1)}x</span>
                 </div>
                 <input 
                    type="range" min="0.1" max="5.0" step="0.1"
                    value={config.timeScale}
                    onChange={(e) => updateConfig('timeScale', parseFloat(e.target.value))}
                    className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-cyan-500"
                 />
               </div>

               <div>
                 <div className="flex justify-between text-sm mb-1">
                    <span className="text-gray-300 flex items-center gap-2"><Compass size={14}/> Camera Rotation</span>
                    <span className="text-cyan-400 font-mono">{(viewport.rotation * 180 / Math.PI).toFixed(0)}°</span>
                 </div>
                 <input 
                    type="range" min="0" max="360" step="5"
                    value={(viewport.rotation * 180 / Math.PI) % 360}
                    onChange={(e) => updateRotation(parseFloat(e.target.value))}
                    className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-cyan-500"
                 />
               </div>

               <div>
                 <div className="flex justify-between text-sm mb-1" title="Calibrate brightness and contrast of OBAFGKM starfield and Hubble galaxies">
                    <span className="text-gray-300 flex items-center gap-2"><Sparkles size={14}/> Deep-Sky Exposure</span>
                    <span className="text-cyan-400 font-mono">{config.deepSkyExposure.toFixed(2)}x</span>
                 </div>
                 <input 
                    type="range" min="0.4" max="2.0" step="0.05"
                    value={config.deepSkyExposure}
                    onChange={(e) => updateConfig('deepSkyExposure', parseFloat(e.target.value))}
                    className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-cyan-500"
                 />
               </div>

               <div>
                 <div className="flex justify-between text-sm mb-1">
                    <span className="text-gray-300 flex items-center gap-2"><RotateCw size={14}/> Galaxy Rotation</span>
                    <span className="text-cyan-400 font-mono">{config.galaxyRotationSpeed.toFixed(1)}x</span>
                 </div>
                 <input 
                    type="range" min="0" max="2.0" step="0.1"
                    value={config.galaxyRotationSpeed}
                    onChange={(e) => updateConfig('galaxyRotationSpeed', parseFloat(e.target.value))}
                    className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-cyan-500"
                 />
               </div>
            </div>

            {/* Objects */}
            <div className="space-y-3">
               <label className="text-xs uppercase tracking-wider text-gray-400 font-semibold">Matter</label>

               {/* Real Cataloged Black Holes */}
               <div className="bg-purple-950/30 p-2.5 rounded-lg border border-purple-700/50 space-y-2">
                 <div className="flex items-center justify-between text-sm text-purple-200">
                    <span className="flex items-center gap-2 font-medium">
                      <CircleDot size={14} className="text-purple-400"/>
                      New Black Hole
                    </span>
                    <span className="text-[10px] font-mono text-purple-300/90">
                      {BLACK_HOLE_PRESETS[selectedBlackHole].category}
                    </span>
                 </div>
                 <select
                   value={selectedBlackHole}
                   onChange={(e) => setSelectedBlackHole(e.target.value as BlackHolePresetKey)}
                   className="w-full bg-gray-900 border border-gray-600 rounded px-2 py-1.5 text-sm text-white focus:outline-none focus:border-purple-400"
                 >
                   {Object.entries(BLACK_HOLE_PRESETS).map(([key, val]) => (
                     <option key={key} value={key}>
                       {val.label} ({val.realMassLabel})
                     </option>
                   ))}
                 </select>
                 <div className="text-[10px] font-mono text-slate-300/90 space-y-0.5 bg-slate-950/60 p-2 rounded border border-slate-800">
                   <div className="flex justify-between">
                     <span className="text-slate-500">Real Mass:</span>
                     <span className="text-amber-300">{BLACK_HOLE_PRESETS[selectedBlackHole].realMassLabel}</span>
                   </div>
                   <div className="flex justify-between">
                     <span className="text-slate-500">Horizon Rs:</span>
                     <span className="text-cyan-300">{BLACK_HOLE_PRESETS[selectedBlackHole].realRsLabel}</span>
                   </div>
                   <div className="flex justify-between">
                     <span className="text-slate-500">Spin / Dist:</span>
                     <span className="text-purple-300">
                       {BLACK_HOLE_PRESETS[selectedBlackHole].spin} · {BLACK_HOLE_PRESETS[selectedBlackHole].distance}
                     </span>
                   </div>
                 </div>
                 <p className="text-[10px] text-slate-400 leading-snug">
                   {BLACK_HOLE_PRESETS[selectedBlackHole].summary}
                 </p>
                 <div className="grid grid-cols-2 gap-1.5">
                   <button
                     onClick={() => onSpawnBlackHole(selectedBlackHole)}
                     className="bg-purple-700 hover:bg-purple-600 text-white py-1.5 px-2 rounded text-xs font-medium flex items-center justify-center gap-1 transition"
                     title="Spawn this cataloged black hole on an orbit around the central singularity"
                   >
                     <PlusCircle size={13} /> Spawn Orbiting
                   </button>
                   <button
                     onClick={() => onSetCentralBlackHole(selectedBlackHole)}
                     className="bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 py-1.5 px-2 rounded text-xs font-medium transition"
                     title="Configure the central singularity to this cataloged black hole"
                   >
                     Set Central
                   </button>
                 </div>
               </div>

               {/* Complete Planetary Systems */}
               <div className="bg-cyan-950/30 p-2.5 rounded-lg border border-cyan-800/60 space-y-2">
                 <div className="flex items-center justify-between text-sm text-cyan-200">
                    <span className="flex items-center gap-2 font-medium">
                      <Orbit size={14} className="text-cyan-400"/>
                      Planetary System
                    </span>
                    <span className="text-[10px] font-mono text-cyan-400/90">
                      {PLANETARY_SYSTEM_PRESETS[selectedSystem].planets.length + 1} bodies
                    </span>
                 </div>
                 <select
                   value={selectedSystem}
                   onChange={(e) => setSelectedSystem(e.target.value as PlanetarySystemKey)}
                   className="w-full bg-gray-900 border border-gray-600 rounded px-2 py-1.5 text-sm text-white focus:outline-none focus:border-cyan-500"
                 >
                   {Object.entries(PLANETARY_SYSTEM_PRESETS).map(([key, val]) => (
                     <option key={key} value={key}>{val.label}</option>
                   ))}
                 </select>
                 <p className="text-[10px] text-slate-400 leading-snug">
                   {PLANETARY_SYSTEM_PRESETS[selectedSystem].subtitle}
                 </p>
                 <div className="grid grid-cols-2 gap-1.5">
                   <button
                     onClick={() => onSpawnSystem(selectedSystem, false)}
                     className="bg-cyan-700 hover:bg-cyan-600 text-white py-1.5 px-2 rounded text-xs font-medium flex items-center justify-center gap-1 transition"
                     title="Spawn this complete planetary system orbiting the black hole alongside existing bodies"
                   >
                     <PlusCircle size={13} /> Add System
                   </button>
                   <button
                     onClick={() => onSpawnSystem(selectedSystem, true)}
                     className="bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 py-1.5 px-2 rounded text-xs font-medium transition"
                     title="Clear existing bodies and spawn only this planetary system"
                   >
                     Load Solo
                   </button>
                 </div>
               </div>

               {/* Comets */}
               <button 
                  onClick={onAddObject}
                  className="w-full py-2 bg-gray-800 hover:bg-gray-700 border border-gray-600 text-gray-200 rounded flex items-center justify-center gap-2 transition text-sm"
               >
                 <PlusCircle size={16} /> Add Random Comet
               </button>

               {/* Planets */}
               <div className="bg-gray-800/50 p-2 rounded border border-gray-700 space-y-2 mt-2">
                 <div className="flex items-center gap-2 text-sm text-gray-300">
                    <Globe size={14} className="text-cyan-400"/>
                    <span>New Planet</span>
                 </div>
                 <div className="flex gap-2">
                    <select 
                      value={selectedPlanet} 
                      onChange={(e) => setSelectedPlanet(e.target.value as PlanetPresetKey)}
                      className="flex-1 bg-gray-900 border border-gray-600 rounded px-2 py-1 text-sm text-white focus:outline-none focus:border-cyan-500"
                    >
                      {Object.entries(PLANET_PRESETS).map(([key, val]) => (
                        <option key={key} value={key}>{val.label}</option>
                      ))}
                    </select>
                    <button 
                      onClick={() => onAddPlanet(selectedPlanet)}
                      className="bg-cyan-700 hover:bg-cyan-600 text-white px-3 py-1 rounded transition"
                      title="Add Planet"
                    >
                      <PlusCircle size={18} />
                    </button>
                 </div>
               </div>

               {/* Stars */}
               <div className="bg-gray-800/50 p-2 rounded border border-gray-700 space-y-2 mt-2">
                 <div className="flex items-center gap-2 text-sm text-gray-300">
                    <Sun size={14} className="text-yellow-400"/>
                    <span>New Star</span>
                 </div>
                 <div className="flex gap-2">
                    <select 
                      value={selectedStar} 
                      onChange={(e) => setSelectedStar(e.target.value as StarPresetKey)}
                      className="flex-1 bg-gray-900 border border-gray-600 rounded px-2 py-1 text-sm text-white focus:outline-none focus:border-cyan-500"
                    >
                      {Object.entries(STAR_PRESETS).map(([key, val]) => (
                        <option key={key} value={key}>{val.label}</option>
                      ))}
                    </select>
                    <button 
                      onClick={() => onAddStar(selectedStar)}
                      className="bg-yellow-700 hover:bg-yellow-600 text-white px-3 py-1 rounded transition"
                      title="Add Star"
                    >
                      <PlusCircle size={18} />
                    </button>
                 </div>
               </div>

            </div>
            
            {/* Saved Custom Scenarios (IndexedDB) */}
            <div className="space-y-2.5 pt-3 border-t border-gray-800">
              <label className="text-xs uppercase tracking-wider text-gray-400 font-semibold flex items-center gap-1.5">
                <FolderOpen size={13} className="text-cyan-400" /> Saved Snapshots
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={scenarioName}
                  onChange={e => setScenarioName(e.target.value)}
                  placeholder="Snapshot name..."
                  className="flex-1 bg-gray-900 border border-gray-700 rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-cyan-500"
                />
                <button
                  onClick={() => {
                    onSaveCustomScenario(scenarioName || `Snapshot ${savedScenarios.length + 1}`);
                    setScenarioName('');
                  }}
                  className="bg-cyan-700 hover:bg-cyan-600 text-white px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1 transition"
                  title="Save current simulation setup to browser IndexedDB"
                >
                  <Save size={12} /> Save
                </button>
              </div>
              {savedScenarios.length > 0 && (
                <div className="space-y-1 max-h-32 overflow-y-auto">
                  {savedScenarios.map(sc => (
                    <div
                      key={sc.id}
                      className="flex items-center justify-between gap-1.5 bg-slate-900/80 border border-slate-800 rounded px-2 py-1.5 text-[11px]"
                    >
                      <button
                        onClick={() => onLoadCustomScenario(sc)}
                        className="text-left text-slate-200 hover:text-cyan-300 truncate flex-1"
                        title={`Load ${sc.name} (${sc.objects.length} bodies)`}
                      >
                        <div className="font-medium truncate">{sc.name}</div>
                        <div className="text-[9px] font-mono text-slate-500">
                          {sc.objects.length} bodies · {sc.blackHoleMass.toFixed(1)} M☉
                        </div>
                      </button>
                      <button
                        onClick={() => onDeleteCustomScenario(sc.id)}
                        className="text-slate-500 hover:text-rose-400 p-1 transition"
                        title="Delete snapshot"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-gray-800">
               <p className="text-xs text-gray-500 leading-relaxed">
                  Tip: Use Maneuvers to test gravity assists. High velocity objects can escape the pull.
               </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ControlPanel;