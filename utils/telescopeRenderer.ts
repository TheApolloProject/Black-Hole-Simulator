import { MAPPED_MILKY_WAY_NEBULAE } from './nebulaCatalog';
import { getNebulaTexture } from './nebulaRenderer';
import { getExtragalacticAssets } from './scientificGalaxyRenderer';
import {
  ComputedTelescopeOptics,
  TelescopeInstrumentSpec,
  TelescopeVisualMode,
  formatAngularSize,
} from './telescopeOptics';
import { ProjectedDeepSkyObject } from './telescopeCatalog';
import { drawParentPlanetInMoonSky } from './skyRenderHelpers';
import { drawPhotorealisticMoon } from './photorealPlanetRenderer';

const nebulaById = new Map(MAPPED_MILKY_WAY_NEBULAE.map(n => [n.id, n]));

const deterministicRand = (seed: number) => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/**
 * Generates deterministic deep-field faint stars (mag 6..16) inside the telescope eyepiece
 * so zooming into any patch of sky reveals hundreds of faint stars governed by the
 * telescope's real limiting magnitude and aperture!
 */
export const drawTelescopeFieldStars = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  focal: number,
  viewAzRad: number,
  viewAltRad: number,
  activeLstRad: number,
  latRad: number,
  optics: ComputedTelescopeOptics,
  instrument: TelescopeInstrumentSpec,
  starVisibility: number,
  equatorialToAltAz: (ra: number, dec: number) => { alt: number; az: number },
  projectAltAz: (alt: number, az: number) => { sx: number; sy: number; z: number } | null
) => {
  if (starVisibility < 0.08 || optics.limitingMag < 6.5) return;

  // Approximate view center in RA/Dec so we only synthesize stars in local sky tiles around the aim
  const sinLat = Math.sin(latRad);
  const cosLat = Math.cos(latRad);
  const sinAlt = Math.sin(viewAltRad);
  const cosAlt = Math.cos(viewAltRad);
  const centerDec = Math.asin(
    Math.max(-1, Math.min(1, sinAlt * sinLat + cosAlt * cosLat * Math.cos(viewAzRad)))
  );
  const cosDec = Math.max(1e-4, Math.cos(centerDec));
  const sinH = (-Math.sin(viewAzRad) * cosAlt) / cosDec;
  const cosH = (sinAlt - sinLat * Math.sin(centerDec)) / (Math.max(1e-4, cosLat) * cosDec);
  const centerH = Math.atan2(sinH, Math.max(-1, Math.min(1, cosH)));
  const centerRa = ((activeLstRad - centerH) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);

  // Choose tile size matched to TFOV so tile loop stays O(1) and smooth at 60 FPS
  const tileDeg = Math.max(0.2, Math.min(4.0, optics.tfovDeg * 0.75));
  const tileRad = (tileDeg * Math.PI) / 180;
  const cRaIdx = Math.floor(centerRa / tileRad);
  const cDecIdx = Math.floor((centerDec + Math.PI * 0.5) / tileRad);
  const nRaTiles = Math.max(1, Math.round((Math.PI * 2) / tileRad));

  // Scale star density with aperture limiting magnitude (80mm -> subtle, 2.5m -> rich starfield)
  const starsPerTile = Math.min(28, Math.max(6, Math.round((optics.limitingMag - 6.0) * 2.4)));
  const seeingBlurPx = Math.min(
    3.5,
    (optics.seeingArcsec / 3600) * (Math.PI / 180) * focal * 0.45
  );

  ctx.save();
  for (let dDec = -1; dDec <= 1; dDec++) {
    const decIdx = cDecIdx + dDec;
    if (decIdx < 0 || decIdx * tileRad >= Math.PI) continue;
    for (let dRa = -1; dRa <= 1; dRa++) {
      const raIdx = ((cRaIdx + dRa) % nRaTiles + nRaTiles) % nRaTiles;
      const seed = (raIdx * 73856093) ^ (decIdx * 19349663) ^ Math.round(tileDeg * 1000);
      const rand = deterministicRand(seed);

      for (let i = 0; i < starsPerTile; i++) {
        const ra = (raIdx + rand()) * tileRad;
        const dec = -Math.PI * 0.5 + (decIdx + rand()) * tileRad;
        const mag = 6.2 + Math.pow(rand(), 0.58) * 11.5;
        if (mag > optics.limitingMag) continue;

        const aa = equatorialToAltAz(ra, dec);
        if (aa.alt < 0.0) continue;
        const proj = projectAltAz(aa.alt, aa.az);
        if (!proj || proj.sx < -8 || proj.sx > w + 8 || proj.sy < -8 || proj.sy > h + 8) continue;

        const magHeadroom = Math.max(0.05, Math.min(1, (optics.limitingMag - mag) / 5.5));
        const alpha = Math.min(0.92, (0.14 + magHeadroom * 0.78) * starVisibility);
        const radius = Math.max(0.55, 0.55 + magHeadroom * 1.45 + seeingBlurPx * 0.35);

        const tintPick = rand();
        const col =
          tintPick < 0.25
            ? `rgba(196, 224, 255, ${alpha})`
            : tintPick < 0.72
              ? `rgba(244, 248, 255, ${alpha})`
              : `rgba(255, 228, 196, ${alpha})`;

        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(proj.sx, proj.sy, radius, 0, Math.PI * 2);
        ctx.fill();

        // Subtle diffraction spikes only on very bright field stars in reflector scopes
        if (instrument.hasSpiderSpikes && mag < 8.2 && magHeadroom > 0.65) {
          const spLen = radius * 4.5;
          ctx.strokeStyle = `rgba(226, 240, 255, ${alpha * 0.32})`;
          ctx.lineWidth = 0.7;
          ctx.beginPath();
          ctx.moveTo(proj.sx - spLen, proj.sy);
          ctx.lineTo(proj.sx + spLen, proj.sy);
          ctx.moveTo(proj.sx, proj.sy - spLen);
          ctx.lineTo(proj.sx, proj.sy + spLen);
          ctx.stroke();
        }
      }
    }
  }
  ctx.restore();
};

/**
 * Renders a bright catalog star inside the telescope eyepiece with optical Airy core,
 * seeing halo, and authentic 4-vane spider diffraction spikes for Newtonian / Observatory reflectors.
 */
export const drawTelescopeStarOptics = (
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  baseR: number,
  rgb: [number, number, number],
  alpha: number,
  mag: number,
  instrument: TelescopeInstrumentSpec,
  optics: ComputedTelescopeOptics,
  focal: number
) => {
  const seeingPx = Math.min(5.5, ((optics.seeingArcsec / 3600) * Math.PI) / 180 * focal * 0.5);
  const coreR = Math.max(1.4, baseR * 0.9 + seeingPx * 0.35);

  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  // Optical Airy glow halo
  const haloR = coreR * (3.6 + Math.max(0, 2.5 - mag) * 0.7);
  const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, haloR);
  g.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
  g.addColorStop(0.28, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha * 0.85})`);
  g.addColorStop(0.65, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha * 0.2})`);
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(sx, sy, haloR, 0, Math.PI * 2);
  ctx.fill();

  // Crisp first Airy diffraction ring on bright stars in refractors / airless vacuum
  if (mag < 2.2 && optics.seeingArcsec < 1.2 && coreR > 1.8) {
    ctx.strokeStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha * 0.28})`;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(sx, sy, coreR * 2.2, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 4-vane spider diffraction spikes on Newtonian Dobsonian & 2.5m Observatory Reflector
  if (instrument.hasSpiderSpikes && mag < 3.4) {
    const spikeLen = Math.max(12, Math.min(88, (4.2 - mag) * 14 + coreR * 4.5));
    const spikeAlpha = Math.min(0.75, alpha * (0.28 + Math.max(0, 3.0 - mag) * 0.14));
    for (const angle of [0, Math.PI * 0.5]) {
      const dx = Math.cos(angle) * spikeLen;
      const dy = Math.sin(angle) * spikeLen;
      const sg = ctx.createLinearGradient(sx - dx, sy - dy, sx + dx, sy + dy);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.42, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${spikeAlpha * 0.65})`);
      sg.addColorStop(0.5, `rgba(255, 255, 255, ${spikeAlpha})`);
      sg.addColorStop(0.58, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${spikeAlpha * 0.65})`);
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = sg;
      ctx.lineWidth = mag < 0.8 ? 1.5 : 1.05;
      ctx.beginPath();
      ctx.moveTo(sx - dx, sy - dy);
      ctx.lineTo(sx + dx, sy + dy);
      ctx.stroke();
    }
  }

  ctx.restore();
};

/**
 * Renders a Messier / NGC Deep-Sky Object at its TRUE apparent angular scale!
 * - In naked-eye mode: only the brightest DSOs (M31, M42, M45, LMC, Carina, Omega Cen) show subtle misty glows.
 * - In telescope mode: aperture light-gathering, scotopic human-eye vision vs color-sensor mode,
 *   procedural galaxy/nebula assets, globular star resolution, M42 Trapezium, Albireo double star,
 *   and pre-1054 AD Crab Nebula progenitor physics all render authentically!
 */
export const drawDeepSkyCatalogObject = (
  ctx: CanvasRenderingContext2D,
  dso: ProjectedDeepSkyObject,
  sx: number,
  sy: number,
  focal: number,
  starVisibility: number,
  telescopeActive: boolean,
  visualMode: TelescopeVisualMode,
  optics: ComputedTelescopeOptics | null,
  instrument: TelescopeInstrumentSpec | null
): number => {
  // Apparent radius in pixels from true angular size (arcminutes -> radians -> tangent projection)
  const majorRad = ((dso.majorArcmin / 60) * Math.PI) / 180;
  const minorRad = ((dso.minorArcmin / 60) * Math.PI) / 180;
  const majorPx = Math.tan(majorRad * 0.5) * focal;
  const minorPx = Math.tan(minorRad * 0.5) * focal;

  // Naked-eye visibility gate: only mag <= 4.5 objects show subtle hazy smudges without a telescope
  if (!telescopeActive) {
    if (dso.mag > 4.6 || starVisibility < 0.25 || dso.isPreEventProgenitor) return 0;
    const r = Math.max(4, Math.min(34, majorPx));
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const alpha = Math.max(0.06, Math.min(0.28, (4.8 - dso.mag) * 0.065)) * starVisibility;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    g.addColorStop(0, `rgba(210, 228, 255, ${alpha})`);
    g.addColorStop(0.55, `rgba(148, 175, 220, ${alpha * 0.45})`);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return r;
  }

  if (!optics || !instrument || starVisibility < 0.05) return 0;

  // Historical Pre-Supernova Progenitor (e.g. Crab Nebula M1 prior to 1054 AD!)
  if (dso.isPreEventProgenitor) {
    const r = 3.2;
    drawTelescopeStarOptics(
      ctx,
      sx,
      sy,
      2.2,
      [215, 232, 255],
      Math.min(0.85, starVisibility),
      6.5,
      instrument,
      optics,
      focal
    );
    return Math.max(12, r);
  }

  // Visibility scales realistically with telescope limiting magnitude vs object magnitude
  const magMargin = optics.limitingMag - dso.mag;
  if (magMargin < -1.2) return 0;
  const apertureBoost = Math.max(0.22, Math.min(1.0, (magMargin + 1.2) / 7.5));
  const isScotopic = visualMode === 'scotopic';

  // Double Star Albireo: split the two contrasting stars at their real 34.3" separation!
  if (dso.kind === 'double_star' && dso.binarySepArcsec) {
    const sepRad = ((dso.binarySepArcsec / 3600) * Math.PI) / 180;
    const sepPx = Math.max(1.5, Math.tan(sepRad) * focal);
    const paRad = (dso.paDeg * Math.PI) / 180;
    const dx = Math.sin(paRad) * sepPx * 0.5;
    const dy = -Math.cos(paRad) * sepPx * 0.5;
    // Gold primary (mag 3.1) + Sapphire companion (mag 5.1)
    drawTelescopeStarOptics(
      ctx,
      sx - dx,
      sy - dy,
      3.0,
      dso.colorRgb,
      Math.min(1, starVisibility * 0.98),
      3.08,
      instrument,
      optics,
      focal
    );
    drawTelescopeStarOptics(
      ctx,
      sx + dx,
      sy + dy,
      2.1,
      dso.secondaryRgb ?? [120, 196, 255],
      Math.min(0.95, starVisibility * 0.92),
      5.1,
      instrument,
      optics,
      focal
    );
    return Math.max(14, sepPx * 0.8 + 8);
  }

  // Open Cluster (Pleiades M45): Seven Sisters + sapphire reflection nebulosity
  if (dso.kind === 'open_cluster') {
    const span = Math.max(18, Math.min(480, majorPx));
    const rand = deterministicRand(45045);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    // Subtle Merope reflection mist (stronger in color sensor or large aperture)
    const mistAlpha =
      (isScotopic ? 0.12 : 0.34) * apertureBoost * starVisibility;
    const mist = ctx.createRadialGradient(sx, sy, span * 0.06, sx, sy, span * 0.72);
    mist.addColorStop(
      0,
      isScotopic
        ? `rgba(195, 220, 240, ${mistAlpha})`
        : `rgba(116, 184, 255, ${mistAlpha})`
    );
    mist.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mist;
    ctx.beginPath();
    ctx.arc(sx, sy, span * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Seven Sisters exact relative layout + cluster members
    const sisters = [
      { ox: 0.0, oy: 0.0, mag: 2.87 },     // Alcyone
      { ox: -0.32, oy: -0.18, mag: 3.7 },  // Electra
      { ox: -0.26, oy: 0.14, mag: 3.87 },  // Maia
      { ox: -0.09, oy: 0.28, mag: 4.18 },  // Merope
      { ox: -0.21, oy: -0.04, mag: 4.3 },  // Taygeta
      { ox: 0.28, oy: -0.08, mag: 3.62 },  // Atlas
      { ox: 0.31, oy: -0.2, mag: 5.09 },   // Pleione
    ];
    for (const s of sisters) {
      drawTelescopeStarOptics(
        ctx,
        sx + s.ox * span * 0.65,
        sy + s.oy * span * 0.65,
        Math.max(1.8, 3.6 - s.mag * 0.35),
        [188, 220, 255],
        Math.min(1, starVisibility * 0.96),
        s.mag,
        instrument,
        optics,
        focal
      );
    }
    const extraCount = Math.min(48, Math.round(12 + apertureBoost * 36));
    ctx.save();
    for (let i = 0; i < extraCount; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = Math.pow(rand(), 0.7) * span * 0.78;
      const px = sx + Math.cos(ang) * dist;
      const py = sy + Math.sin(ang) * dist;
      const a = (0.25 + rand() * 0.65) * apertureBoost * starVisibility;
      ctx.fillStyle = `rgba(205, 228, 255, ${a})`;
      ctx.beginPath();
      ctx.arc(px, py, 0.8 + rand() * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return Math.max(18, span * 0.65);
  }

  // Globular Cluster (M13, Omega Centauri): dense glowing core resolving into pinpoint stars!
  if (dso.kind === 'globular_cluster') {
    const r = Math.max(10, Math.min(340, majorPx));
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const coreG = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 0.92);
    coreG.addColorStop(0, `rgba(255, 250, 238, ${0.78 * apertureBoost * starVisibility})`);
    coreG.addColorStop(0.28, `rgba(232, 236, 245, ${0.42 * apertureBoost * starVisibility})`);
    coreG.addColorStop(0.68, `rgba(180, 198, 224, ${0.14 * apertureBoost * starVisibility})`);
    coreG.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = coreG;
    ctx.beginPath();
    ctx.arc(sx, sy, r * 0.92, 0, Math.PI * 2);
    ctx.fill();

    // Resolved cluster stars scale dramatically with aperture (80mm fuzzy -> 200mm/2.5m sparkling swarm!)
    const resolvedCount = Math.min(
      260,
      Math.round((instrument.apertureMm / 4.2) * apertureBoost * Math.min(2.2, r / 18))
    );
    const seed = dso.id === 'dso-omega-cen' ? 5139 : 6205;
    const rand = deterministicRand(seed);
    for (let i = 0; i < resolvedCount; i++) {
      const ang = rand() * Math.PI * 2;
      // King-profile radial concentration (dense toward center)
      const rad = Math.pow(rand(), 1.9) * r * 0.95;
      const px = sx + Math.cos(ang) * rad;
      const py = sy + Math.sin(ang) * rad;
      const starA = Math.min(0.95, (0.3 + rand() * 0.7) * apertureBoost * starVisibility);
      const warm = !isScotopic && rand() > 0.65;
      ctx.fillStyle = warm
        ? `rgba(255, 226, 184, ${starA})`
        : `rgba(238, 244, 255, ${starA})`;
      ctx.beginPath();
      ctx.arc(px, py, 0.55 + rand() * 0.85, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return Math.max(14, r * 0.85);
  }

  // Galaxies & Nebulae backed by our high-res procedural textures!
  const drawMajor = Math.max(10, Math.min(680, majorPx));
  const drawMinor = Math.max(5, Math.min(680, minorPx));
  const paRad = (dso.paDeg * Math.PI) / 180;

  let texture: HTMLCanvasElement | null = null;
  if (dso.galaxyAssetId) {
    texture = getExtragalacticAssets(dso.galaxyAssetId).texture;
  } else if (dso.nebulaAssetId) {
    const neb = nebulaById.get(dso.nebulaAssetId);
    if (neb) {
      texture = getNebulaTexture(neb.archetype, neb.seed, 'optical');
    }
  }

  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(paRad);
  ctx.globalCompositeOperation = 'screen';

  // Realistic Scotopic Eye vs Color-Sensor Astro-Cam filter!
  // Human eyes see faint galaxies/nebulae nearly monochrome (silvery-gray / soft [O III] pale cyan)
  const effectiveAlpha =
    (isScotopic ? 0.44 + apertureBoost * 0.42 : 0.62 + apertureBoost * 0.36) *
    starVisibility;

  if (texture) {
    if (isScotopic) {
      // Subtle scotopic desaturation + slight seeing softness on thick atmospheres
      const blurPx = optics.seeingArcsec > 1.8 ? Math.min(3.0, (optics.seeingArcsec - 1.5) * 0.9) : 0;
      ctx.filter =
        dso.kind === 'planetary_nebula' || dso.kind === 'emission_nebula'
          ? `saturate(0.28) brightness(0.95)${blurPx > 0.2 ? ` blur(${blurPx.toFixed(1)}px)` : ''}`
          : `saturate(0.12) brightness(0.92)${blurPx > 0.2 ? ` blur(${blurPx.toFixed(1)}px)` : ''}`;
    } else if (optics.seeingArcsec > 2.2) {
      const blurPx = Math.min(2.8, (optics.seeingArcsec - 1.8) * 0.85);
      ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
    }

    ctx.globalAlpha = Math.min(0.95, effectiveAlpha);
    ctx.drawImage(texture, -drawMajor, -drawMinor, drawMajor * 2, drawMinor * 2);
    ctx.filter = 'none';
  } else {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, drawMajor);
    const [r, gr, b] = isScotopic ? [204, 224, 232] : dso.colorRgb;
    g.addColorStop(0, `rgba(${r}, ${gr}, ${b}, ${effectiveAlpha})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, drawMajor, drawMinor, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Extra authentic eyepiece hallmark details:
  // 1) M42 Orion Nebula -> crisp 4-star Trapezium Cluster right in the bright core!
  if (dso.id === 'dso-m42' && drawMajor > 18) {
    const trapScale = Math.max(2.5, Math.min(18, drawMajor * 0.08));
    const trapOffsets = [
      { x: -trapScale * 0.55, y: -trapScale * 0.2, r: 1.5 },
      { x: trapScale * 0.45, y: -trapScale * 0.35, r: 1.8 },
      { x: trapScale * 0.3, y: trapScale * 0.48, r: 1.4 },
      { x: -trapScale * 0.4, y: trapScale * 0.4, r: 1.3 },
    ];
    ctx.globalAlpha = Math.min(1, starVisibility);
    for (const t of trapOffsets) {
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2) M31 Andromeda -> iconic satellite dwarf elliptical galaxies M32 & M110!
  if (dso.id === 'dso-m31' && drawMajor > 26) {
    const m32x = drawMajor * 0.16;
    const m32y = drawMinor * 0.44;
    const m110x = -drawMajor * 0.26;
    const m110y = -drawMinor * 0.62;
    for (const sat of [
      { x: m32x, y: m32y, rx: Math.max(3, drawMajor * 0.055), ry: Math.max(2.5, drawMajor * 0.045) },
      { x: m110x, y: m110y, rx: Math.max(4, drawMajor * 0.09), ry: Math.max(2.5, drawMajor * 0.055) },
    ]) {
      const sg = ctx.createRadialGradient(sat.x, sat.y, 0, sat.x, sat.y, sat.rx);
      sg.addColorStop(0, `rgba(248, 244, 232, ${0.72 * apertureBoost * starVisibility})`);
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(sat.x, sat.y, sat.rx, sat.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3) M57 Ring Nebula -> faint central 15th-mag white dwarf visible in 355mm / 2.5m scopes!
  if (dso.id === 'dso-m57' && optics.limitingMag >= 14.5 && drawMajor > 12) {
    ctx.globalAlpha = Math.min(0.85, (optics.limitingMag - 14.2) * 0.35 * starVisibility);
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.arc(0, 0, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  return Math.max(14, drawMajor * 0.72);
};

/**
 * Renders a sister planet through the telescope eyepiece at its TRUE apparent angular
 * diameter (in arcseconds, derived from physical planet radius / instantaneous distance AU!),
 * showing Saturn's tilted rings & Cassini Division, Jupiter's cloud bands + 4 Galilean moons,
 * Mars's polar cap, and Venus/Mercury illuminated phases!
 */
export const drawTelescopeResolvedPlanet = (
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  presetKey: string | undefined,
  planetColor: string,
  radiusEarth: number,
  distAu: number,
  focal: number,
  phaseAngleRad: number,
  simTimeSec: number,
  optics: ComputedTelescopeOptics,
  showLabels: boolean
): { displayRadiusPx: number; angularDiameterArcsec: number } => {
  // Real apparent angular diameter: 2 * R_km / (dist_AU * 149,597,870 km)
  const radiusKm = radiusEarth * 6371;
  const distKm = Math.max(10000, distAu * 149597870);
  const angularDiameterRad = (2 * radiusKm) / distKm;
  const angularDiameterArcsec = (angularDiameterRad * 180 * 3600) / Math.PI;
  const truePxRadius = Math.tan(angularDiameterRad * 0.5) * focal;

  // Ensure planet remains at least a crisp optical disk if small at low power,
  // while scaling faithfully at medium/high planetary magnification!
  const displayRadiusPx = Math.max(3.5, Math.min(220, truePxRadius));

  const key = (presetKey || '').toUpperCase();
  const seeingBlurPx =
    optics.seeingArcsec > 1.2
      ? Math.min(3.5, ((optics.seeingArcsec - 0.9) / 3600) * (Math.PI / 180) * focal * 0.35)
      : 0;

  ctx.save();
  if (seeingBlurPx > 0.35) {
    ctx.filter = `blur(${seeingBlurPx.toFixed(1)}px)`;
  }

  if (displayRadiusPx >= 7.5) {
    drawParentPlanetInMoonSky(
      ctx,
      sx,
      sy,
      displayRadiusPx,
      key,
      planetColor,
      phaseAngleRad,
      1.0
    );
  } else {
    // Unresolved or tiny planetary disk at wide finder power
    const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, displayRadiusPx * 2.8);
    halo.addColorStop(0, planetColor);
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sx, sy, displayRadiusPx * 2.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = planetColor;
    ctx.beginPath();
    ctx.arc(sx, sy, displayRadiusPx, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.filter = 'none';

  // Galilean moons strung along Jupiter's equator when viewing Jupiter through a telescope!
  if (key === 'JUPITER' && displayRadiusPx >= 4.5 && optics.limitingMag >= 7.5) {
    const galMoons = [
      { name: 'Io', distR: 5.9, phase: 0.7 + simTimeSec * 0.14, col: '#fde047' },
      { name: 'Europa', distR: 9.4, phase: 2.3 + simTimeSec * 0.07, col: '#e0f2fe' },
      { name: 'Ganymede', distR: 15.0, phase: 4.1 + simTimeSec * 0.035, col: '#e2e8f0' },
      { name: 'Callisto', distR: 26.3, phase: 5.5 + simTimeSec * 0.015, col: '#cbd5e1' },
    ];
    const eqTilt = -0.14;
    for (const gm of galMoons) {
      const offset = Math.sin(gm.phase) * gm.distR * Math.max(4, displayRadiusPx) * 0.36;
      const mx = sx + Math.cos(eqTilt) * offset;
      const my = sy + Math.sin(eqTilt) * offset;
      ctx.fillStyle = gm.col;
      ctx.beginPath();
      ctx.arc(mx, my, Math.max(1.2, Math.min(2.6, displayRadiusPx * 0.09)), 0, Math.PI * 2);
      ctx.fill();
      if (showLabels && displayRadiusPx >= 11) {
        ctx.font = '500 9px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = 'rgba(226, 232, 240, 0.75)';
        ctx.fillText(gm.name, mx + 4, my - 4);
      }
    }
  }

  // Titan & Rhea along Saturn's ring plane when viewing Saturn through a telescope!
  if (key === 'SATURN' && displayRadiusPx >= 4.5 && optics.limitingMag >= 9.0) {
    const satMoons = [
      { name: 'Titan', distR: 14.5, phase: 1.2 + simTimeSec * 0.025, col: '#fbbf24' },
      { name: 'Rhea', distR: 7.5, phase: 3.9 + simTimeSec * 0.08, col: '#e2e8f0' },
      { name: 'Enceladus', distR: 4.1, phase: 2.1 + simTimeSec * 0.16, col: '#f8fafc' },
    ];
    const ringTilt = -0.28;
    for (const sm of satMoons) {
      const offset = Math.sin(sm.phase) * sm.distR * Math.max(4, displayRadiusPx) * 0.42;
      const mx = sx + Math.cos(ringTilt) * offset;
      const my = sy + Math.sin(ringTilt) * offset;
      ctx.fillStyle = sm.col;
      ctx.beginPath();
      ctx.arc(mx, my, Math.max(1.2, Math.min(2.4, displayRadiusPx * 0.075)), 0, Math.PI * 2);
      ctx.fill();
      if (showLabels && displayRadiusPx >= 11) {
        ctx.font = '500 9px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = 'rgba(253, 230, 138, 0.78)';
        ctx.fillText(sm.name, mx + 4, my - 4);
      }
    }
  }

  ctx.restore();
  return { displayRadiusPx, angularDiameterArcsec };
};

/**
 * Renders a high-resolution cratered moon disk (especially Earth's Moon / Luna with lunar maria,
 * Tycho rays, craters, and sharp terminator shadow!) when viewed through the telescope eyepiece.
 */
export const drawTelescopeResolvedMoon = (
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  radiusPx: number,
  moonColor: string,
  moonId: string,
  phaseAngleRad: number
) => {
  drawPhotorealisticMoon(ctx, sx, sy, radiusPx, moonColor, moonId, phaseAngleRad);
};

/**
 * Draws the circular optical eyepiece field stop, subtle optical glass ring, optional
 * graduated crosshairs & angular scale bar, and live atmospheric seeing indicator.
 */
export const drawTelescopeEyepieceOverlay = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  optics: ComputedTelescopeOptics,
  instrument: TelescopeInstrumentSpec,
  visualMode: TelescopeVisualMode,
  showReticle: boolean,
  trackingLabel: string | null,
  accentColor = '#38bdf8'
) => {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const eyeR = Math.min(w, h) * 0.43;

  ctx.save();

  // 1. Pitch-black circular eyepiece barrel mask (even-odd fill rule)
  ctx.fillStyle = 'rgba(2, 4, 10, 0.94)';
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.arc(cx, cy, eyeR, 0, Math.PI * 2, true);
  ctx.fill('evenodd');

  // 2. Soft internal eyepiece edge vignette (optical field-stop darkening)
  const vig = ctx.createRadialGradient(cx, cy, eyeR * 0.78, cx, cy, eyeR);
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(0.84, 'rgba(2, 6, 18, 0.25)');
  vig.addColorStop(1, 'rgba(0, 0, 0, 0.88)');
  ctx.fillStyle = vig;
  ctx.beginPath();
  ctx.arc(cx, cy, eyeR, 0, Math.PI * 2);
  ctx.fill();

  // 3. Crisp Machined Eyepiece Field-Stop Rim
  ctx.strokeStyle =
    accentColor === '#fbbf24'
      ? 'rgba(251, 191, 36, 0.48)'
      : 'rgba(56, 189, 248, 0.48)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, eyeR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, eyeR + 6, 0, Math.PI * 2);
  ctx.stroke();

  // 4. Optional Illuminated Astronomical Reticle + Angular Scale Bar
  if (showReticle) {
    const retColor =
      visualMode === 'scotopic'
        ? 'rgba(248, 113, 113, 0.42)' // Authentic astronomer red-illuminated night-vision reticle!
        : 'rgba(56, 189, 248, 0.42)';
    ctx.strokeStyle = retColor;
    ctx.lineWidth = 1;

    // Crosshair lines with open center gap so target isn't obscured
    const gap = 16;
    ctx.beginPath();
    ctx.moveTo(cx - eyeR + 12, cy);
    ctx.lineTo(cx - gap, cy);
    ctx.moveTo(cx + gap, cy);
    ctx.lineTo(cx + eyeR - 12, cy);
    ctx.moveTo(cx, cy - eyeR + 12);
    ctx.lineTo(cx, cy - gap);
    ctx.moveTo(cx, cy + gap);
    ctx.lineTo(cx, cy + eyeR - 12);
    ctx.stroke();

    // Central precision ring
    ctx.beginPath();
    ctx.arc(cx, cy, gap, 0, Math.PI * 2);
    ctx.stroke();

    // Graduated tick marks along axes (every 25% of radius)
    for (let k = 1; k <= 3; k++) {
      const off = (eyeR * k) / 4;
      ctx.beginPath();
      ctx.moveTo(cx - off, cy - 4);
      ctx.lineTo(cx - off, cy + 4);
      ctx.moveTo(cx + off, cy - 4);
      ctx.lineTo(cx + off, cy + 4);
      ctx.moveTo(cx - 4, cy - off);
      ctx.lineTo(cx + 4, cy - off);
      ctx.moveTo(cx - 4, cy + off);
      ctx.lineTo(cx + 4, cy + off);
      ctx.stroke();
    }

    // Angular Scale Bar inside lower-left of eyepiece
    const barPx = eyeR * 0.32;
    const barDeg = (barPx / (eyeR * 2)) * optics.tfovDeg;
    const bx = cx - eyeR * 0.62;
    const by = cy + eyeR * 0.72;
    ctx.strokeStyle = retColor.replace('0.42', '0.78');
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(bx, by - 4);
    ctx.lineTo(bx, by);
    ctx.lineTo(bx + barPx, by);
    ctx.lineTo(bx + barPx, by - 4);
    ctx.stroke();

    ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = retColor.replace('0.42', '0.9');
    ctx.fillText(formatAngularSize(barDeg), bx + 2, by - 7);
  }

  // 5. Subtle Optical Spec Caption just below the eyepiece field stop
  ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = 'rgba(203, 213, 225, 0.75)';
  ctx.textAlign = 'center';
  const caption = `${instrument.shortName} (${instrument.focalRatio}) · ${Math.round(
    optics.magnification
  )}× · TFOV ${formatAngularSize(optics.tfovDeg)} · Seeing ${
    optics.seeingArcsec < 0.05 ? '0.00″ (Vacuum)' : `${optics.seeingArcsec.toFixed(2)}″`
  }${trackingLabel ? ` · LOCK: ${trackingLabel}` : ''}`;
  ctx.fillText(caption, cx, Math.min(h - 74, cy + eyeR + 22));
  ctx.textAlign = 'start';

  ctx.restore();
};
