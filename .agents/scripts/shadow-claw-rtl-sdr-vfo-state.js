export function validateVfoFrequency(frequency) {
  return (
    Number.isFinite(frequency) &&
    frequency >= 24000000 &&
    frequency <= 1766000000
  );
}

export function createVfo(input = {}) {
  const frequency = Math.round(Number(input.frequency) || 100000000);
  if (!validateVfoFrequency(frequency)) {
    throw new RangeError("VFO frequency must be between 24 and 1766 MHz");
  }
  return Object.freeze({
    id: String(input.id || `vfo-${Date.now()}`),
    frequency,
    mode: String(input.mode || "WBFM"),
    bandwidth: Math.max(
      100,
      Math.min(500000, Math.round(Number(input.bandwidth) || 150000)),
    ),
    volume: Math.max(0, Math.min(1, Number(input.volume ?? 0.8))),
    muted: Boolean(input.muted),
    squelch: Math.max(-100, Math.min(0, Number(input.squelch) || 0)),
    offset: Number(input.offset) || 0,
  });
}

export function updateVfo(vfo, patch = {}) {
  return createVfo({
    id: vfo.id,
    frequency: patch.frequency ?? vfo.frequency,
    mode: patch.mode ?? vfo.mode,
    bandwidth: patch.bandwidth ?? vfo.bandwidth,
    volume: patch.volume ?? vfo.volume,
    muted: patch.muted ?? vfo.muted,
    squelch: patch.squelch ?? vfo.squelch,
    offset: patch.offset ?? vfo.offset,
  });
}

export function removeVfo(vfos, id) {
  return vfos.filter((vfo) => vfo.id !== id);
}

export function isVfoInBandwidth(
  vfoFrequency,
  centerFrequency,
  sampleRate,
  bandwidth = 0,
) {
  if (!validateVfoFrequency(vfoFrequency) || sampleRate <= 0) return false;
  const captureLow = centerFrequency - sampleRate / 2;
  const captureHigh = centerFrequency + sampleRate / 2;
  const vfoLow = vfoFrequency - Math.max(0, bandwidth) / 2;
  const vfoHigh = vfoFrequency + Math.max(0, bandwidth) / 2;
  return vfoLow >= captureLow && vfoHigh <= captureHigh;
}

/**
 * Snap a frequency in Hertz to the nearest multiple of `stepHz`.
 * @param {number} frequency
 * @param {number} stepHz
 * @returns {number}
 */
export function snapFrequency(frequency, stepHz) {
  const f = Number(frequency);
  const s = Number(stepHz);
  if (!Number.isFinite(f)) return 100000000;
  if (!Number.isFinite(s) || s <= 0) return Math.round(f);
  return Math.round(f / s) * s;
}

/**
 * Apply a converter/LO offset in Hertz to a display/tuned frequency.
 * @param {number} frequency
 * @param {number} offsetHz
 * @returns {number}
 */
export function applyFrequencyOffset(frequency, offsetHz) {
  const f = Number(frequency) || 0;
  const o = Number(offsetHz) || 0;
  return Math.round(f + o);
}

/**
 * Return true if another VFO already uses the same center frequency.
 * @param {Array<{ id: string, frequency: number }>} vfos
 * @param {number} frequency
 * @param {string | null} [excludeId]
 * @returns {boolean}
 */
export function hasDuplicateVfoFrequency(vfos, frequency, excludeId = null) {
  const target = Math.round(Number(frequency));
  return (vfos || []).some(
    (vfo) => vfo.id !== excludeId && Math.round(vfo.frequency) === target,
  );
}

/**
 * Validate and normalize an arbitrary stored VFO array, recovering safely with
 * a single default VFO if the payload is missing or corrupted.
 * @param {unknown} raw
 * @param {number} [defaultFrequency]
 */
export function normalizeVfoList(raw, defaultFrequency = 100000000) {
  const list = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!item || typeof item !== "object") continue;
      if (!validateVfoFrequency(Number(item.frequency))) continue;
      try {
        list.push(createVfo(item));
      } catch (_) {}
    }
  }
  if (!list.length) {
    return [createVfo({ id: "vfo-1", frequency: defaultFrequency })];
  }
  return list;
}
