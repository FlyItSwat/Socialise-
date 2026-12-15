export interface ParallaxSample {
  translateY: number;
  scale: number;
  progress: number;
}

/**
 * Computes GPU-compositor parallax displacement for an element as it moves across
 * the viewport. Clamped cleanly so edges never expose empty background when
 * wrapped inside an overflow-hidden container with baseline overscan.
 */
export function computeParallaxOffset(
  elementTop: number,
  elementHeight: number,
  viewportHeight: number,
  speed = 0.14,
  maxShiftPx = 28
): ParallaxSample {
  const safeVpH = Math.max(1, viewportHeight);
  const safeElH = Math.max(1, elementHeight);
  const totalTravel = safeVpH + safeElH;
  const rawProgress = (safeVpH - elementTop) / totalTravel;
  const progress = Math.max(0, Math.min(1, rawProgress));
  // Centered progress from -1 (entering bottom) to +1 (exiting top)
  const centered = (progress - 0.5) * 2;
  const unclampedShift = centered * maxShiftPx * Math.max(0.25, Math.min(2, speed / 0.14));
  const translateY = Math.max(-maxShiftPx, Math.min(maxShiftPx, Number(unclampedShift.toFixed(2))));
  // Subtle micro-zoom from 1.09 at center up to 1.13 at edges to guarantee full bleed
  const scale = Number((1.1 + Math.abs(centered) * 0.025).toFixed(4));
  return { translateY, scale, progress: Number(progress.toFixed(4)) };
}

/**
 * Computes overall document scroll progress in [0, 1] for progress hairlines and
 * ambient parallax backdrops.
 */
export function computeScrollProgress(
  scrollY: number,
  scrollHeight: number,
  clientHeight: number
): number {
  const scrollable = Math.max(0, scrollHeight - clientHeight);
  if (scrollable === 0) return 0;
  const ratio = scrollY / scrollable;
  return Math.max(0, Math.min(1, Number(ratio.toFixed(4))));
}

/**
 * Calculates capped entrance stagger delay in milliseconds so card grids
 * animate sequentially without delaying lower items too long.
 */
export function staggerDelayMs(index: number, baseMs = 55, capMs = 275): number {
  if (index <= 0) return 0;
  return Math.min(capMs, Math.round(index * baseMs));
}
