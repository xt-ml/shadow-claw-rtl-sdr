export function binToFrequency(bin, fftSize, centerFrequency, sampleRate) {
  if (fftSize <= 0 || sampleRate <= 0) return centerFrequency;
  const fftOffset = bin - fftSize / 2;
  return centerFrequency + (fftOffset * sampleRate) / fftSize;
}

export function clampDb(db, floor, ceiling) {
  return Math.max(floor, Math.min(ceiling, db));
}

export function mapDbToHeight(db, floor, ceiling) {
  if (ceiling === floor) return 0;
  const normalized = (clampDb(db, floor, ceiling) - floor) / (ceiling - floor);
  return 1 - normalized;
}

export function decimateSpectrum(spectrum, outputSize) {
  if (!spectrum?.length || outputSize <= 0)
    return new Float32Array(outputSize || 0);
  const output = new Float32Array(outputSize);
  const factor = spectrum.length / outputSize;
  for (let index = 0; index < outputSize; index += 1) {
    const start = Math.floor(index * factor);
    const end = Math.max(start + 1, Math.floor((index + 1) * factor));
    let maximum = -Infinity;
    for (
      let source = start;
      source < end && source < spectrum.length;
      source += 1
    ) {
      maximum = Math.max(maximum, spectrum[source]);
    }
    output[index] = Number.isFinite(maximum) ? maximum : -Infinity;
  }
  return output;
}

export function shouldDispatchFrame(now, lastDispatch, interval) {
  return now - lastDispatch >= interval;
}

export function capHistory(history, limit) {
  if (history.length <= limit) return history;
  return history.slice(history.length - limit);
}

export function waterfallTopOffset(height, historyLength) {
  const visibleFrames = Math.min(64, Math.max(0, historyLength));
  return Math.max(0, height - visibleFrames);
}

export function waterfallRowHeight(height, capacity = 64) {
  if (!Number.isFinite(height) || !Number.isFinite(capacity) || capacity <= 0)
    return 1;
  return height / capacity;
}

export function waterfallBandHeight(height, historyLength, capacity = 64) {
  const visibleFrames = Math.min(capacity, Math.max(0, historyLength));
  return visibleFrames * waterfallRowHeight(height, capacity);
}

/**
 * Clamp spectrum zoom multiplier to [1, 16].
 * @param {number} zoom
 * @returns {number}
 */
export function clampZoom(zoom) {
  const num = Number(zoom);
  if (!Number.isFinite(num) || num < 1) return 1;
  return Math.min(16, num);
}

/**
 * Visible frequency span in Hertz for the active zoom multiplier.
 * @param {number} sampleRate
 * @param {number} zoom
 * @returns {number}
 */
export function viewSpan(sampleRate, zoom = 1) {
  const rate = Number(sampleRate);
  if (!Number.isFinite(rate) || rate <= 0) return 0;
  return rate / clampZoom(zoom);
}

/**
 * Clamp pan offset in Hertz so the visible window stays inside the capture span.
 * @param {number} panHz
 * @param {number} sampleRate
 * @param {number} zoom
 * @returns {number}
 */
export function clampPanOffset(panHz, sampleRate, zoom = 1) {
  const z = clampZoom(zoom);
  const rate = Number(sampleRate);
  if (!Number.isFinite(rate) || rate <= 0 || z <= 1) return 0;
  const maxPan = (rate - rate / z) / 2;
  const raw = Number(panHz);
  if (!Number.isFinite(raw)) return 0;
  return Math.max(-maxPan, Math.min(maxPan, raw));
}

/**
 * Convert a horizontal plot fraction [0..1] into frequency in Hertz.
 * @param {number} fraction
 * @param {number} centerFrequency
 * @param {number} sampleRate
 * @param {number} [zoom]
 * @param {number} [panHz]
 * @returns {number}
 */
export function fractionToFrequency(
  fraction,
  centerFrequency,
  sampleRate,
  zoom = 1,
  panHz = 0,
) {
  const clamped = Math.max(0, Math.min(1, Number(fraction) || 0));
  const span = viewSpan(sampleRate, zoom);
  const pan = clampPanOffset(panHz, sampleRate, zoom);
  const start = centerFrequency + pan - span / 2;
  return start + clamped * span;
}

/**
 * Convert a frequency in Hertz into a horizontal plot fraction (may fall outside [0..1]).
 * @param {number} frequency
 * @param {number} centerFrequency
 * @param {number} sampleRate
 * @param {number} [zoom]
 * @param {number} [panHz]
 * @returns {number}
 */
export function frequencyToFraction(
  frequency,
  centerFrequency,
  sampleRate,
  zoom = 1,
  panHz = 0,
) {
  const span = viewSpan(sampleRate, zoom);
  if (span <= 0) return 0.5;
  const pan = clampPanOffset(panHz, sampleRate, zoom);
  const start = centerFrequency + pan - span / 2;
  return (frequency - start) / span;
}

/**
 * Generate evenly spaced frequency axis tick descriptors.
 * @param {number} centerFrequency
 * @param {number} sampleRate
 * @param {number} [zoom]
 * @param {number} [panHz]
 * @param {number} [count]
 * @returns {Array<{ fraction: number, frequency: number, label: string }>}
 */
export function computeFrequencyTicks(
  centerFrequency,
  sampleRate,
  zoom = 1,
  panHz = 0,
  count = 5,
) {
  const tickCount = Math.max(2, Math.round(count));
  const ticks = [];
  for (let index = 0; index < tickCount; index += 1) {
    const fraction = index / (tickCount - 1);
    const frequency = fractionToFrequency(
      fraction,
      centerFrequency,
      sampleRate,
      zoom,
      panHz,
    );
    ticks.push({
      fraction,
      frequency,
      label: `${(frequency / 1000000).toFixed(3)} MHz`,
    });
  }
  return ticks;
}

/**
 * Validate and sanitize an incoming spectrum frame without throwing.
 * @param {any} detail
 * @param {number} [fallbackFloor]
 * @returns {{ spectrum: Float32Array, centerFrequency: number, sampleRate: number, timestamp: number } | null}
 */
export function sanitizeSpectrumFrame(detail, fallbackFloor = -120) {
  if (!detail || typeof detail !== "object") return null;
  const raw = detail.spectrum;
  if (!(raw instanceof Float32Array) || raw.length === 0) return null;
  const clean = new Float32Array(raw.length);
  for (let index = 0; index < raw.length; index += 1) {
    const val = raw[index];
    clean[index] = Number.isFinite(val) ? val : fallbackFloor;
  }
  const centerFrequency = Number(detail.centerFrequency);
  const sampleRate = Number(detail.sampleRate);
  return {
    spectrum: clean,
    centerFrequency:
      Number.isFinite(centerFrequency) && centerFrequency > 0
        ? centerFrequency
        : 0,
    sampleRate: Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 0,
    timestamp: Number.isFinite(Number(detail.timestamp))
      ? Number(detail.timestamp)
      : Date.now(),
  };
}

/**
 * CubeHelix perceptually uniform colormap (Green 2011), ported from
 * `@jtarrio/radioreceiver`'s `palette.ts` (`start=2, rotations=1, hue=3, gamma=1`).
 * @param {number} normalized
 * @returns {[number, number, number]}
 */
export function cubeHelixColor(
  normalized,
  start = 2,
  rotations = 1,
  hue = 3,
  gamma = 1,
) {
  const t = Math.max(0, Math.min(1, Number(normalized) || 0));
  const gf = Math.pow(t, gamma);
  const angle = 2 * Math.PI * (start / 3 + rotations * t);
  const amp = (hue * gf * (1 - gf)) / 2;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const r = gf + amp * (-0.14861 * c + 1.78277 * s);
  const g = gf + amp * (-0.29227 * c - 0.90649 * s);
  const b = gf + amp * 1.97294 * c;
  return [
    Math.floor(Math.max(0, Math.min(255, 256 * r))),
    Math.floor(Math.max(0, Math.min(255, 256 * g))),
    Math.floor(Math.max(0, Math.min(255, 256 * b))),
  ];
}

/**
 * Map a normalized intensity [0..1] into an RGB triplet for the selected palette.
 * @param {number} normalized
 * @param {"neutral" | "warm" | "cool" | "cubehelix"} [palette]
 * @returns {[number, number, number]}
 */
export function paletteColorForNormalized(normalized, palette = "neutral") {
  const t = Math.max(0, Math.min(1, Number(normalized) || 0));
  if (palette === "cubehelix") {
    return cubeHelixColor(t);
  }
  if (palette === "warm") {
    const r = Math.round(24 + Math.min(1, t * 1.6) * 231);
    const g = Math.round(16 + Math.pow(t, 1.4) * 210);
    const b = Math.round(24 + Math.pow(t, 3.0) * 160);
    return [r, g, b];
  }
  if (palette === "cool") {
    const r = Math.round(16 + Math.pow(t, 2.2) * 185);
    const g = Math.round(28 + Math.pow(t, 1.2) * 195);
    const b = Math.round(48 + Math.min(1, t * 1.3) * 207);
    return [r, g, b];
  }
  const level = Math.round(24 + t * 191);
  return [level, level, level];
}

/**
 * Shift every row of waterfall history horizontally when the center frequency
 * changes, keeping prior signals aligned with their true RF frequency.
 *
 * @param {Float32Array[]} history
 * @param {number} deltaFrequencyHz New center minus old center.
 * @param {number} sampleRate Capture sample rate in Hz.
 * @param {number} [fillDb] Fill value for newly uncovered edge bins.
 * @returns {Float32Array[]}
 */
export function shiftWaterfallHistory(
  history,
  deltaFrequencyHz,
  sampleRate,
  fillDb = -100,
) {
  if (!Array.isArray(history) || !history.length || !sampleRate) return history;
  const fraction = Number(deltaFrequencyHz) / Number(sampleRate);
  if (!Number.isFinite(fraction) || fraction === 0) return history;

  return history.map((row) => {
    const len = row.length;
    const shiftBins = Math.round(fraction * len);
    if (shiftBins === 0) return row;
    const next = new Float32Array(len);
    next.fill(fillDb);
    for (let x = 0; x < len; x += 1) {
      const src = x + shiftBins;
      if (src >= 0 && src < len) {
        next[x] = row[src];
      }
    }
    return next;
  });
}

/**
 * Slice a full FFT frame to the visible `{ zoom, panHz }` window so spectrum
 * and waterfall share one synchronized coordinate mapping.
 *
 * @param {Float32Array} frame
 * @param {number} centerFrequency
 * @param {number} sampleRate
 * @param {number} [zoom]
 * @param {number} [panHz]
 * @returns {Float32Array}
 */
export function sliceSpectrumForView(
  frame,
  centerFrequency,
  sampleRate,
  zoom = 1,
  panHz = 0,
) {
  if (!frame || !frame.length || clampZoom(zoom) <= 1) return frame;
  const startFrac = Math.max(
    0,
    frequencyToFraction(
      fractionToFrequency(0, centerFrequency, sampleRate, zoom, panHz),
      centerFrequency,
      sampleRate,
      1,
      0,
    ),
  );
  const endFrac = Math.min(
    1,
    frequencyToFraction(
      fractionToFrequency(1, centerFrequency, sampleRate, zoom, panHz),
      centerFrequency,
      sampleRate,
      1,
      0,
    ),
  );
  const start = Math.floor(startFrac * frame.length);
  const end = Math.max(start + 1, Math.ceil(endFrac * frame.length));
  return frame.subarray(start, end);
}

/**
 * Compute updated VFO center frequency or bandwidth from a pointer drag gesture.
 *
 * @param {{ dragMode: "center" | "left" | "right", deltaHz: number, vfo: { frequency: number, bandwidth: number } }} params
 * @returns {{ frequency?: number, bandwidth?: number }}
 */
export function computePassbandDrag({ dragMode, deltaHz, vfo }) {
  const delta = Number(deltaHz) || 0;
  if (dragMode === "center") {
    const nextFreq = Math.max(
      24000000,
      Math.min(1766000000, Math.round(vfo.frequency + delta)),
    );
    return { frequency: nextFreq };
  }
  const sign = dragMode === "right" ? 1 : -1;
  const nextBw = Math.max(
    100,
    Math.min(500000, Math.round(vfo.bandwidth + sign * delta * 2)),
  );
  return { bandwidth: nextBw };
}

/**
 * Render the entire waterfall history into a single ImageData buffer and upload
 * it in one `putImageData(image, 0, 0)` call.
 *
 * @param {CanvasRenderingContext2D | { createImageData: Function, putImageData: Function }} context
 * @param {Float32Array[]} history
 * @param {{ width: number, height: number, capacity?: number, dbFloor?: number, dbCeiling?: number, palette?: "neutral" | "warm" | "cool", bgRgb?: [number, number, number] }} options
 * @returns {boolean}
 */
export function renderWaterfallImageData(context, history, options = {}) {
  if (
    !context ||
    typeof context.createImageData !== "function" ||
    typeof context.putImageData !== "function"
  ) {
    return false;
  }
  const width = Math.max(1, Math.round(options.width || 1));
  const height = Math.max(1, Math.round(options.height || 1));
  const capacity =
    Number.isFinite(options.capacity) && options.capacity > 0
      ? options.capacity
      : 64;
  const dbFloor = Number.isFinite(options.dbFloor) ? options.dbFloor : -100;
  const dbCeiling = Number.isFinite(options.dbCeiling)
    ? options.dbCeiling
    : -20;
  const span = dbCeiling > dbFloor ? dbCeiling - dbFloor : 80;
  const palette = options.palette || "neutral";
  const [bgR, bgG, bgB] = options.bgRgb || [12, 18, 19];

  const image = context.createImageData(width, height);
  const data = image.data;
  for (let offset = 0; offset < data.length; offset += 4) {
    data[offset] = bgR;
    data[offset + 1] = bgG;
    data[offset + 2] = bgB;
    data[offset + 3] = 255;
  }

  if (history?.length) {
    const historyLength = Math.min(capacity, history.length);
    const rowHeight = waterfallRowHeight(height, capacity);
    const bandHeight = waterfallBandHeight(height, historyLength, capacity);
    const bandTop = Math.max(0, height - bandHeight);

    for (
      let historyIndex = 0;
      historyIndex < historyLength;
      historyIndex += 1
    ) {
      const row = history[history.length - historyLength + historyIndex];
      if (!row?.length) continue;
      const yStart = Math.max(
        0,
        Math.round(bandTop + historyIndex * rowHeight),
      );
      const yEnd = Math.min(
        height,
        Math.round(bandTop + (historyIndex + 1) * rowHeight),
      );
      if (yEnd <= yStart) continue;

      const rowColors = new Uint8ClampedArray(width * 4);
      for (let x = 0; x < width; x += 1) {
        const db = row[x] ?? dbFloor;
        const norm = (db - dbFloor) / span;
        const [r, g, b] = paletteColorForNormalized(norm, palette);
        const p = x * 4;
        rowColors[p] = r;
        rowColors[p + 1] = g;
        rowColors[p + 2] = b;
        rowColors[p + 3] = 255;
      }

      for (let y = yStart; y < yEnd; y += 1) {
        data.set(rowColors, y * width * 4);
      }
    }
  }

  context.putImageData(image, 0, 0);
  return true;
}
