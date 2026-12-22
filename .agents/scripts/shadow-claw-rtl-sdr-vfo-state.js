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
