import { MappedExoplanet, MappedStarSystem } from './milkyWayCatalog';

export interface SkyMoonSpec {
  name: string;
  orbitPeriodHours: number;
  angularSizeDeg: number; // Apparent diameter in degrees as seen from the planet
  inclinationDeg: number;
  initialPhase: number;
  color: string;
  detail: string;
}

export interface PlanetarySkyProfile {
  vistaLabel: string;
  atmosphereSummary: string;
  /** 0 = airless (Mercury), 1 = dense scattering (Earth/Mars), 1.4 = opaque cloud deck (Venus) */
  atmosphereDensity: number;
  dayZenithRgb: [number, number, number];
  dayHorizonRgb: [number, number, number];
  twilightZenithRgb: [number, number, number];
  twilightHorizonRgb: [number, number, number];
  nightZenithRgb: [number, number, number];
  nightHorizonRgb: [number, number, number];
  horizonType: 'mountains' | 'cratered' | 'cloud_deck' | 'lava';
  horizonColorTop: string;
  horizonColorBottom: string;
  /** Visual sidereal rotation speed (rad/sec at 1x timeScale) */
  rotationSpeedRadPerSec: number;
  rotationPeriodLabel: string;
  axialTiltDeg: number;
  tidallyLocked: boolean;
  /** Apparent angular diameter of host star in degrees */
  hostStarAngularDeg: number;
  hostStarColor: string;
  /** Optional planetary ring arch across the sky (Saturn / Uranus) */
  ringArch?: {
    tiltDeg: number;
    innerColor: string;
    outerColor: string;
    opacity: number;
    widthDeg: number;
  };
  moons: SkyMoonSpec[];
}

export const getPlanetarySkyProfile = (
  system: MappedStarSystem,
  planet: MappedExoplanet
): PlanetarySkyProfile => {
  // Real Solar System planetary sky profiles
  if (planet.id === 'sol-earth') {
    return {
      vistaLabel: 'Surface Vista · Sea-Level Horizon',
      atmosphereSummary: 'N₂/O₂ Rayleigh Scattering (1.0 atm)',
      atmosphereDensity: 1.0,
      dayZenithRgb: [22, 82, 178],
      dayHorizonRgb: [135, 198, 245],
      twilightZenithRgb: [18, 28, 68],
      twilightHorizonRgb: [232, 118, 64],
      nightZenithRgb: [3, 6, 16],
      nightHorizonRgb: [10, 18, 36],
      horizonType: 'mountains',
      horizonColorTop: '#0f172a',
      horizonColorBottom: '#020617',
      rotationSpeedRadPerSec: 0.065,
      rotationPeriodLabel: '23h 56m (Sidereal Day)',
      axialTiltDeg: 23.4,
      tidallyLocked: false,
      hostStarAngularDeg: 0.53,
      hostStarColor: '#fffbeb',
      moons: [
        {
          name: 'The Moon (Luna)',
          orbitPeriodHours: 655.7,
          angularSizeDeg: 0.52,
          inclinationDeg: 5.1,
          initialPhase: 1.2,
          color: '#e2e8f0',
          detail: 'Earth’s natural satellite (~384,400 km away, angular size ~0.52° matching the Sun).',
        },
      ],
    };
  }

  if (planet.id === 'sol-jupiter') {
    return {
      vistaLabel: 'Upper Ammonia Cloud-Deck Vista (~0.5 bar)',
      atmosphereSummary: 'H₂/He + Ammonia Haze (Fast 9h 55m Rotation)',
      atmosphereDensity: 0.72,
      dayZenithRgb: [18, 32, 62],
      dayHorizonRgb: [176, 134, 92],
      twilightZenithRgb: [12, 18, 38],
      twilightHorizonRgb: [152, 88, 52],
      nightZenithRgb: [3, 5, 14],
      nightHorizonRgb: [18, 14, 16],
      horizonType: 'cloud_deck',
      horizonColorTop: '#6b442a',
      horizonColorBottom: '#2b190f',
      rotationSpeedRadPerSec: 0.145,
      rotationPeriodLabel: '9h 55m (Fastest Solar System Spin)',
      axialTiltDeg: 3.1,
      tidallyLocked: false,
      hostStarAngularDeg: 0.11,
      hostStarColor: '#fef3c7',
      moons: [
        {
          name: 'Io',
          orbitPeriodHours: 42.5,
          angularSizeDeg: 0.62,
          inclinationDeg: 0.05,
          initialPhase: 0.5,
          color: '#fde047',
          detail: 'Volcanically hyperactive Galilean moon — appears slightly larger than Earth’s Moon from Jupiter’s cloud tops!',
        },
        {
          name: 'Europa',
          orbitPeriodHours: 85.2,
          angularSizeDeg: 0.30,
          inclinationDeg: 0.47,
          initialPhase: 2.1,
          color: '#e0f2fe',
          detail: 'Icy ocean world gleaming brightly as it orbits Jupiter every 3.55 days.',
        },
        {
          name: 'Ganymede',
          orbitPeriodHours: 171.7,
          angularSizeDeg: 0.31,
          inclinationDeg: 0.2,
          initialPhase: 3.9,
          color: '#cbd5e1',
          detail: 'Largest moon in the Solar System (larger than Mercury), orbiting Jupiter every 7.15 days.',
        },
        {
          name: 'Callisto',
          orbitPeriodHours: 400.5,
          angularSizeDeg: 0.16,
          inclinationDeg: 0.19,
          initialPhase: 5.2,
          color: '#94a3b8',
          detail: 'Ancient cratered outer Galilean moon gliding across Jupiter’s equatorial sky.',
        },
      ],
    };
  }

  if (planet.id === 'sol-saturn') {
    return {
      vistaLabel: 'Upper Cloud-Deck Vista · Ring Arch Overhead',
      atmosphereSummary: 'H₂/He Golden Haze + Sweeping Ice Ring Arch',
      atmosphereDensity: 0.68,
      dayZenithRgb: [22, 34, 58],
      dayHorizonRgb: [198, 174, 128],
      twilightZenithRgb: [12, 18, 34],
      twilightHorizonRgb: [158, 124, 78],
      nightZenithRgb: [3, 5, 13],
      nightHorizonRgb: [16, 15, 18],
      horizonType: 'cloud_deck',
      horizonColorTop: '#7d6745',
      horizonColorBottom: '#2d2316',
      rotationSpeedRadPerSec: 0.135,
      rotationPeriodLabel: '10h 33m (Sidereal Day)',
      axialTiltDeg: 26.7,
      tidallyLocked: false,
      hostStarAngularDeg: 0.06,
      hostStarColor: '#fef9c3',
      ringArch: {
        tiltDeg: 24,
        innerColor: 'rgba(244, 228, 192, 0.72)',
        outerColor: 'rgba(206, 184, 144, 0.48)',
        opacity: 0.85,
        widthDeg: 18,
      },
      moons: [
        {
          name: 'Titan',
          orbitPeriodHours: 382.7,
          angularSizeDeg: 0.26,
          inclinationDeg: 0.35,
          initialPhase: 0.9,
          color: '#f59e0b',
          detail: 'Orange haze-shrouded moon with liquid methane seas, orbiting Saturn every 15.95 days.',
        },
        {
          name: 'Enceladus',
          orbitPeriodHours: 32.9,
          angularSizeDeg: 0.16,
          inclinationDeg: 0.02,
          initialPhase: 2.7,
          color: '#f8fafc',
          detail: 'Brilliant snow-white cryovolcanic moon orbiting inside Saturn’s E ring every 1.37 days.',
        },
        {
          name: 'Rhea',
          orbitPeriodHours: 108.4,
          angularSizeDeg: 0.19,
          inclinationDeg: 0.35,
          initialPhase: 4.5,
          color: '#e2e8f0',
          detail: 'Second-largest Kronian moon gleaming along the ring plane.',
        },
      ],
    };
  }

  if (planet.id === 'sol-mars') {
    return {
      vistaLabel: 'Martian Surface Vista · Jezero Ridge',
      atmosphereSummary: 'Thin CO₂ + Iron-Oxide Dust (Blue Mie Sunsets)',
      atmosphereDensity: 0.78,
      dayZenithRgb: [138, 78, 48],
      dayHorizonRgb: [212, 146, 98],
      twilightZenithRgb: [26, 36, 62],
      twilightHorizonRgb: [96, 152, 214], // Real Martian blue sunset!
      nightZenithRgb: [4, 6, 15],
      nightHorizonRgb: [22, 16, 18],
      horizonType: 'cratered',
      horizonColorTop: '#5c2c1b',
      horizonColorBottom: '#1f0d08',
      rotationSpeedRadPerSec: 0.063,
      rotationPeriodLabel: '24h 37m (1 Martian Sol)',
      axialTiltDeg: 25.2,
      tidallyLocked: false,
      hostStarAngularDeg: 0.35,
      hostStarColor: '#fff7ed',
      moons: [
        {
          name: 'Phobos',
          orbitPeriodHours: 7.66,
          angularSizeDeg: 0.22,
          inclinationDeg: 1.09,
          initialPhase: 1.4,
          color: '#cbd5e1',
          detail: 'Orbits Mars faster than Mars rotates — rises in the WEST and races across the sky in ~4.2 hours!',
        },
        {
          name: 'Deimos',
          orbitPeriodHours: 30.3,
          angularSizeDeg: 0.08,
          inclinationDeg: 0.93,
          initialPhase: 4.1,
          color: '#e2e8f0',
          detail: 'Small outer Martian moon drifting slowly like a bright star across the night sky.',
        },
      ],
    };
  }

  if (planet.id === 'sol-mercury') {
    return {
      vistaLabel: 'Airless Cratered Surface · Caloris Rim',
      atmosphereSummary: 'Vacuum Exosphere (Stars Visible at Noon)',
      atmosphereDensity: 0.0,
      dayZenithRgb: [2, 4, 12],
      dayHorizonRgb: [5, 8, 18],
      twilightZenithRgb: [2, 4, 12],
      twilightHorizonRgb: [5, 8, 18],
      nightZenithRgb: [2, 4, 12],
      nightHorizonRgb: [4, 7, 14],
      horizonType: 'cratered',
      horizonColorTop: '#3f3f46',
      horizonColorBottom: '#18181b',
      rotationSpeedRadPerSec: 0.022,
      rotationPeriodLabel: '58.6 Earth Days (3:2 Resonance)',
      axialTiltDeg: 0.03,
      tidallyLocked: false,
      hostStarAngularDeg: 1.42,
      hostStarColor: '#ffffff',
      moons: [],
    };
  }

  if (planet.id === 'sol-venus') {
    return {
      vistaLabel: 'Upper Cloud-Deck Vista (~55 km Altitude)',
      atmosphereSummary: 'Super-Rotating CO₂ / H₂SO₄ Golden Haze',
      atmosphereDensity: 1.25,
      dayZenithRgb: [168, 118, 48],
      dayHorizonRgb: [232, 182, 92],
      twilightZenithRgb: [72, 42, 22],
      twilightHorizonRgb: [188, 102, 44],
      nightZenithRgb: [14, 10, 12],
      nightHorizonRgb: [32, 20, 14],
      horizonType: 'cloud_deck',
      horizonColorTop: '#785024',
      horizonColorBottom: '#2e1b0a',
      rotationSpeedRadPerSec: -0.025, // Retrograde rotation!
      rotationPeriodLabel: '243d Retrograde (Sun Rises West)',
      axialTiltDeg: 177.4,
      tidallyLocked: false,
      hostStarAngularDeg: 0.74,
      hostStarColor: '#fef3c7',
      moons: [],
    };
  }

  if (planet.id === 'sol-uranus' || planet.id === 'sol-neptune') {
    const isUranus = planet.id === 'sol-uranus';
    return {
      vistaLabel: 'Ice Giant Methane Cloud-Deck Vista',
      atmosphereSummary: isUranus
        ? 'H₂/He/CH₄ Pale Cyan Sky (97.8° Extreme Tilt)'
        : 'Deep Azure Methane Sky (Supersonic Winds)',
      atmosphereDensity: 0.62,
      dayZenithRgb: isUranus ? [28, 92, 118] : [16, 48, 118],
      dayHorizonRgb: isUranus ? [125, 211, 232] : [76, 138, 228],
      twilightZenithRgb: [8, 18, 38],
      twilightHorizonRgb: isUranus ? [68, 132, 158] : [48, 86, 168],
      nightZenithRgb: [2, 5, 14],
      nightHorizonRgb: [10, 18, 34],
      horizonType: 'cloud_deck',
      horizonColorTop: isUranus ? '#2d687d' : '#1e3a6e',
      horizonColorBottom: '#0b192c',
      rotationSpeedRadPerSec: 0.095,
      rotationPeriodLabel: isUranus ? '17h 14m (Sideways Tilt)' : '16h 06m (Sidereal Day)',
      axialTiltDeg: isUranus ? 97.8 : 28.3,
      tidallyLocked: false,
      hostStarAngularDeg: 0.04,
      hostStarColor: '#f8fafc',
      ringArch: isUranus
        ? {
            tiltDeg: 68,
            innerColor: 'rgba(186, 230, 253, 0.36)',
            outerColor: 'rgba(125, 211, 252, 0.18)',
            opacity: 0.5,
            widthDeg: 7,
          }
        : undefined,
      moons: isUranus
        ? [
            {
              name: 'Titania',
              orbitPeriodHours: 209,
              angularSizeDeg: 0.21,
              inclinationDeg: 0.34,
              initialPhase: 1.1,
              color: '#e2e8f0',
              detail: 'Largest Uranian moon orbiting along Uranus’s sideways equatorial plane.',
            },
          ]
        : [
            {
              name: 'Triton',
              orbitPeriodHours: 141,
              angularSizeDeg: 0.45,
              inclinationDeg: 23,
              initialPhase: 2.3,
              color: '#fce7f3',
              detail: 'Captured Kuiper Belt moon in a retrograde orbit with nitrogen geysers.',
            },
          ],
    };
  }

  // Confirmed Exoplanets (TRAPPIST-1, Proxima b, Kepler-90, 55 Cancri, HR 8799, HD 189733, etc.)
  const isRedDwarf = system.spectralType.startsWith('M');
  const isLava = planet.planetClass.toLowerCase().includes('lava');
  const isGasGiant =
    planet.planetClass.toLowerCase().includes('giant') ||
    planet.planetClass.toLowerCase().includes('jupiter') ||
    planet.planetClass.toLowerCase().includes('neptune');
  const tidallyLocked = planet.semiMajorAxisAu < 0.18 && (isRedDwarf || planet.orbitalPeriodDays < 20);
  // Real angular diameter scaling: R_star / a_AU (compressed mildly for readability)
  const starRadiusSolar = isRedDwarf ? 0.15 : Math.pow(system.massSolar, 0.8);
  const rawAngDeg = (0.53 * starRadiusSolar) / Math.max(0.015, planet.semiMajorAxisAu);
  const hostStarAngularDeg = Math.max(0.06, Math.min(4.8, rawAngDeg));

  return {
    vistaLabel: isGasGiant
      ? `Exoplanet Cloud-Deck Vista · ${planet.planetClass}`
      : isLava
        ? `Molten Exoplanet Surface · ${planet.planetClass}`
        : `Exoplanet Surface Vista · ${planet.planetClass}`,
    atmosphereSummary: tidallyLocked
      ? `Tidally Locked ${system.spectralType} Sky (Perpetual Twilight Zone)`
      : `${planet.planetClass} Atmosphere · ${system.distanceEarthLy} ly from Sol`,
    atmosphereDensity: isLava ? 0.45 : isGasGiant ? 0.85 : 0.78,
    dayZenithRgb: isRedDwarf
      ? [68, 22, 26]
      : isGasGiant
        ? [18, 42, 92]
        : [28, 76, 148],
    dayHorizonRgb: isRedDwarf
      ? [196, 86, 52]
      : isLava
        ? [224, 92, 42]
        : [138, 186, 232],
    twilightZenithRgb: [16, 16, 42],
    twilightHorizonRgb: isRedDwarf ? [168, 56, 38] : [214, 112, 68],
    nightZenithRgb: [3, 5, 15],
    nightHorizonRgb: isLava ? [58, 18, 12] : [12, 18, 32],
    horizonType: isLava ? 'lava' : isGasGiant ? 'cloud_deck' : 'mountains',
    horizonColorTop: isLava ? '#5c1912' : isRedDwarf ? '#3b1d1c' : '#1e293b',
    horizonColorBottom: isLava ? '#240806' : '#020617',
    rotationSpeedRadPerSec: tidallyLocked ? 0.0 : 0.075,
    rotationPeriodLabel: tidallyLocked
      ? `Tidally Locked (${planet.orbitalPeriodDays}d Orbit)`
      : `~18h Estimated Rotation`,
    axialTiltDeg: tidallyLocked ? 2.0 : 18.0,
    tidallyLocked,
    hostStarAngularDeg,
    hostStarColor: system.starColor,
    moons: [],
  };
};
