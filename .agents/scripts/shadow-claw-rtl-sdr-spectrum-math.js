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
