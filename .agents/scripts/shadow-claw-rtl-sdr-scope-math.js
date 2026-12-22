export function analyzeScopeSamples(samples) {
  if (!samples || samples.length === 0) {
    return {
      peak: 0,
      rms: 0,
      minimum: 0,
      maximum: 0,
      clipped: false,
      count: 0,
    };
  }

  let minimum = Infinity;
  let maximum = -Infinity;
  let peak = 0;
  let sumSquares = 0;
  let clipped = false;

  for (let index = 0; index < samples.length; index += 1) {
    const sample = Number(samples[index]) || 0;
    minimum = Math.min(minimum, sample);
    maximum = Math.max(maximum, sample);
    peak = Math.max(peak, Math.abs(sample));
    sumSquares += sample * sample;
    if (Math.abs(sample) >= 1) clipped = true;
  }

  return {
    peak,
    rms: Math.sqrt(sumSquares / samples.length),
    minimum,
    maximum,
    clipped,
    count: samples.length,
  };
}

export function decimateScopeSamples(samples, limit = 2048) {
  if (!samples?.length) return new Float32Array();
  const outputLength = Math.min(samples.length, Math.max(2, limit));
  const output = new Float32Array(outputLength);
  if (samples.length <= outputLength) {
    output.set(samples);
    return output;
  }
  const step = (samples.length - 1) / (outputLength - 1);
  for (let index = 0; index < outputLength; index += 1) {
    const source = Math.min(samples.length - 1, Math.round(index * step));
    output[index] = samples[source];
  }
  return output;
}

export function decimateScopeIq(i, q, limit = 2048) {
  return {
    i: decimateScopeSamples(i, limit),
    q: decimateScopeSamples(q, limit),
  };
}

export function selectScopeSamples(mode, i, q, audio) {
  if (mode === "i") return i?.length ? i : new Float32Array();
  if (mode === "q") return q?.length ? q : new Float32Array();
  if (audio?.length) return audio;
  if (i?.length) return i;
  return new Float32Array();
}
