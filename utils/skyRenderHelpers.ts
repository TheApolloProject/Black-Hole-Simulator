import { drawPhotorealisticPlanet } from './photorealPlanetRenderer';

export type ProjectAltAzFn = (
  alt: number,
  az: number
) => { sx: number; sy: number; z: number } | null;

export type EquatorialToAltAzFn = (
  raRad: number,
  decRad: number
) => { alt: number; az: number };

/**
 * Draws the planet's axial precession circle (the path traced by the Celestial Pole
 * across millennia) and crisp North / South Celestial Pole reticles.
 */
export const drawPrecessionAndPoles = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  precessionCircle: Array<{ raRad: number; decRad: number }>,
  equatorialToAltAz: EquatorialToAltAzFn,
  projectAltAz: ProjectAltAzFn,
  starVisibility: number,
  accentColor = '#38bdf8'
) => {
  if (starVisibility <= 0.08) return;

  // 1. Dashed Precession Path Circle
  ctx.save();
  ctx.strokeStyle =
    accentColor === '#fbbf24'
      ? `rgba(251, 191, 36, ${0.32 * starVisibility})`
      : `rgba(56, 189, 248, ${0.34 * starVisibility})`;
  ctx.lineWidth = 1.1;
  ctx.setLineDash([4, 5]);
  ctx.beginPath();
  let started = false;
  let prevX = 0;
  let prevY = 0;
  for (let i = 0; i <= precessionCircle.length; i++) {
    const pt = precessionCircle[i % precessionCircle.length];
    const aa = equatorialToAltAz(pt.raRad, pt.decRad);
    if (aa.alt < -0.04) {
      started = false;
      continue;
    }
    const proj = projectAltAz(aa.alt, aa.az);
    if (!proj || proj.sx < -200 || proj.sx > w + 200 || proj.sy < -200 || proj.sy > h + 200) {
      started = false;
      continue;
    }
    if (!started || Math.hypot(proj.sx - prevX, proj.sy - prevY) > 220) {
      ctx.moveTo(proj.sx, proj.sy);
      started = true;
    } else {
      ctx.lineTo(proj.sx, proj.sy);
    }
    prevX = proj.sx;
    prevY = proj.sy;
  }
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // 2. North Celestial Pole (Dec = +90°) & South Celestial Pole (Dec = -90°) Reticles
  const poles = [
    { label: 'NCP', decRad: Math.PI / 2 - 1e-4, color: accentColor },
    { label: 'SCP', decRad: -Math.PI / 2 + 1e-4, color: '#a78bfa' },
  ];

  for (const pole of poles) {
    const aa = equatorialToAltAz(0, pole.decRad);
    if (aa.alt < -0.02) continue;
    const proj = projectAltAz(aa.alt, aa.az);
    if (!proj || proj.sx < -30 || proj.sx > w + 30 || proj.sy < -30 || proj.sy > h + 30) {
      continue;
    }

    ctx.save();
    ctx.globalAlpha = Math.max(0.35, starVisibility);
    ctx.strokeStyle = pole.color;
    ctx.lineWidth = 1.25;
    const r = 9;
    ctx.beginPath();
    ctx.arc(proj.sx, proj.sy, r, 0, Math.PI * 2);
    ctx.stroke();

    // Crosshair ticks
    ctx.beginPath();
    ctx.moveTo(proj.sx - r - 4, proj.sy);
    ctx.lineTo(proj.sx - r + 3, proj.sy);
    ctx.moveTo(proj.sx + r - 3, proj.sy);
    ctx.lineTo(proj.sx + r + 4, proj.sy);
    ctx.moveTo(proj.sx, proj.sy - r - 4);
    ctx.lineTo(proj.sx, proj.sy - r + 3);
    ctx.moveTo(proj.sx, proj.sy + r - 3);
    ctx.lineTo(proj.sx, proj.sy + r + 4);
    ctx.stroke();

    ctx.font = '700 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = pole.color;
    ctx.fillText(pole.label, proj.sx + r + 6, proj.sy + 3);
    ctx.restore();
  }
};

/**
 * Renders the looming Parent Planet in a moon's sky (e.g. blue-marble Earth from Luna,
 * giant banded Jupiter from Io/Europa, colossal ringed Saturn from Enceladus/Titan,
 * rusty Mars from Phobos) with realistic limb glow, surface features, rings, and phase terminator.
 */
export const drawParentPlanetInMoonSky = (
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  radiusPx: number,
  presetKey: string | undefined,
  planetColor: string,
  phaseAngleRad: number,
  atmosphereDimming = 1.0,
  ringTiltDeg = 20
) => {
  drawPhotorealisticPlanet(
    ctx,
    sx,
    sy,
    radiusPx,
    presetKey,
    planetColor,
    phaseAngleRad,
    atmosphereDimming,
    ringTiltDeg
  );
};
