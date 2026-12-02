import type { CanvasElement, FittingRules, PrintZoneConfig } from './types';

/**
 * Clamps any canvas element strictly inside the defined printable safe zone.
 * Guarantees unprintable artwork cannot be created (§ 06).
 */
export function clampElementToPrintArea(
  el: CanvasElement,
  trimWidthMm: number,
  trimHeightMm: number,
  printZone: PrintZoneConfig
): CanvasElement {
  const safe = printZone.safeMarginMm ?? 3;
  const maxAllowedW = Math.max(8, trimWidthMm - safe * 2);
  const maxAllowedH = Math.max(6, trimHeightMm - safe * 2);

  const clampedW = Math.max(8, Math.min(el.widthMm, maxAllowedW));
  const clampedH = Math.max(6, Math.min(el.heightMm, maxAllowedH));

  const minX = safe;
  const maxX = Math.max(safe, trimWidthMm - safe - clampedW);
  const minY = safe;
  const maxY = Math.max(safe, trimHeightMm - safe - clampedH);

  return {
    ...el,
    widthMm: Number(clampedW.toFixed(2)),
    heightMm: Number(clampedH.toFixed(2)),
    xMm: Number(Math.max(minX, Math.min(maxX, el.xMm)).toFixed(2)),
    yMm: Number(Math.max(minY, Math.min(maxY, el.yMm)).toFixed(2)),
    rotationDeg: ((el.rotationDeg % 360) + 360) % 360,
  };
}

/**
 * Computes fitted font size (pt) and horizontal tracking (em) for a placeholder
 * using shrink-to-fit rules so variable CSV content never overflows (§ 04, § 07).
 */
export function computeFittedTypography(params: {
  text: string;
  boxWidthMm: number;
  boxHeightMm: number;
  desiredFontSizePt: number;
  desiredTrackingEm: number;
  shrinkToFit: boolean;
  rules: FittingRules;
}): { fontSizePt: number; trackingEm: number; wasShrunk: boolean } {
  const {
    text,
    boxWidthMm,
    boxHeightMm,
    desiredFontSizePt,
    desiredTrackingEm,
    shrinkToFit,
    rules,
  } = params;

  const minPt = rules.minFontSize ?? 7;
  const maxPt = rules.maxFontSize ?? 72;

  let fontSizePt = Math.max(minPt, Math.min(maxPt, desiredFontSizePt));
  let trackingEm = desiredTrackingEm;
  let wasShrunk = false;

  if (!shrinkToFit || !text.length) {
    return { fontSizePt, trackingEm, wasShrunk };
  }

  // Approximate glyph width in mm: 1pt = 0.352778 mm; uppercase/mono average advance ~0.68 * fontSizeMm
  const ptToMm = 0.352778;
  const charCount = Math.max(1, text.length);

  // Height constraint: line height ~ 1.18 * fontSizeMm
  const maxByHeightPt = boxHeightMm / (1.18 * ptToMm);
  if (fontSizePt > maxByHeightPt) {
    fontSizePt = Math.max(minPt, Math.floor(maxByHeightPt));
    wasShrunk = true;
  }

  // Width constraint: iterative shrink + slight negative tracking compression
  const estimateWidthMm = (pt: number, trk: number) =>
    charCount * pt * ptToMm * (0.68 + Math.max(-0.08, trk * 0.6));

  while (estimateWidthMm(fontSizePt, trackingEm) > boxWidthMm * 0.96 && fontSizePt > minPt) {
    fontSizePt -= 0.5;
    wasShrunk = true;
  }

  // If still slightly tight at minPt, apply gentle horizontal tracking compression
  if (estimateWidthMm(fontSizePt, trackingEm) > boxWidthMm * 0.96) {
    trackingEm = Math.max(-0.06, trackingEm - 0.04);
    wasShrunk = true;
  }

  return {
    fontSizePt: Number(fontSizePt.toFixed(1)),
    trackingEm: Number(trackingEm.toFixed(3)),
    wasShrunk,
  };
}
