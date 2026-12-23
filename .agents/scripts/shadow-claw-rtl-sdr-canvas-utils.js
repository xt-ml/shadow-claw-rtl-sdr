/**
 * @fileoverview Shared DPR canvas sizing and visibility guards for
 * ShadowClaw RTL-SDR visualizers.
 */

/**
 * Resize a canvas backing store to match its CSS size scaled by a capped
 * devicePixelRatio without reallocating when dimensions are unchanged.
 *
 * @param {HTMLCanvasElement | { width: number, height: number, getBoundingClientRect?: () => { width: number, height: number } } | null} canvas
 * @param {{ maxDpr?: number, fallbackWidth?: number, fallbackHeight?: number }} [options]
 * @returns {{ width: number, height: number, dpr: number, resized: boolean }}
 */
export function resizeCanvasForDpr(canvas, options = {}) {
  const maxDpr =
    Number.isFinite(options.maxDpr) && options.maxDpr > 0 ? options.maxDpr : 2;
  const fallbackWidth =
    Number.isFinite(options.fallbackWidth) && options.fallbackWidth > 0
      ? options.fallbackWidth
      : 280;
  const fallbackHeight =
    Number.isFinite(options.fallbackHeight) && options.fallbackHeight > 0
      ? options.fallbackHeight
      : 180;

  if (!canvas) {
    return { width: 0, height: 0, dpr: 1, resized: false };
  }

  const rect =
    typeof canvas.getBoundingClientRect === "function"
      ? canvas.getBoundingClientRect()
      : null;
  const cssWidth = rect && rect.width > 0 ? rect.width : fallbackWidth;
  const cssHeight = rect && rect.height > 0 ? rect.height : fallbackHeight;
  const rawDpr = Number(globalThis.devicePixelRatio);
  const dpr = Math.max(
    1,
    Math.min(maxDpr, Number.isFinite(rawDpr) && rawDpr > 0 ? rawDpr : 1),
  );
  const width = Math.max(1, Math.round(cssWidth * dpr));
  const height = Math.max(1, Math.round(cssHeight * dpr));

  if (canvas.width === width && canvas.height === height) {
    return { width, height, dpr, resized: false };
  }
  canvas.width = width;
  canvas.height = height;
  return { width, height, dpr, resized: true };
}

/**
 * Determine whether a visualizer element should continue animating/rendering.
 * Returns false when hidden via `[hidden]`, `.hidden`, a closed `<details>`
 * drawer, or a backgrounded document tab.
 *
 * @param {Element | { hidden?: boolean, classList?: { contains: (cls: string) => boolean }, closest?: (selector: string) => any } | null} element
 * @param {Document | { visibilityState?: string } | null} [doc]
 * @returns {boolean}
 */
export function isElementVisiblyActive(element, doc = globalThis.document) {
  if (!element) return false;
  if (element.hidden) return false;
  if (element.classList?.contains?.("hidden")) return false;
  const details =
    typeof element.closest === "function" ? element.closest("details") : null;
  if (details && "open" in details && details.open === false) {
    return false;
  }
  if (doc && doc.visibilityState === "hidden") {
    return false;
  }
  return true;
}
