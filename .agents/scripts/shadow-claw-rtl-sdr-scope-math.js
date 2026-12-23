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

/**
 * Render an oscilloscope frame onto a 2D canvas (or mocked canvas) and return
 * the textual readout. Returns `{ rendered: false }` cleanly when 2D canvas is
 * unavailable.
 *
 * @param {HTMLCanvasElement | { width: number, height: number, getContext?: (type: string) => any } | null} canvas
 * @param {{ mode?: string, i?: Float32Array, q?: Float32Array, audio?: Float32Array, grid?: boolean, background?: string, accent?: string }} state
 * @returns {{ rendered: boolean, readout: string, stats: { peak: number, rms: number, minimum: number, maximum: number, clipped: boolean, count: number } }}
 */
export function renderScopeCanvas(canvas, state = {}) {
  const emptyStats = {
    peak: 0,
    rms: 0,
    minimum: 0,
    maximum: 0,
    clipped: false,
    count: 0,
  };
  if (!canvas || typeof canvas.getContext !== "function") {
    return {
      rendered: false,
      readout:
        "Canvas rendering unavailable; textual oscilloscope readout only",
      stats: emptyStats,
    };
  }
  const context = canvas.getContext("2d");
  if (!context) {
    return {
      rendered: false,
      readout:
        "Canvas 2D context unavailable; textual oscilloscope readout only",
      stats: emptyStats,
    };
  }

  const mode = state.mode || "waveform";
  const i = state.i || new Float32Array();
  const q = state.q || new Float32Array();
  const audio = state.audio || new Float32Array();
  const showGrid = state.grid !== false;
  const width = canvas.width || 280;
  const height = canvas.height || 180;

  context.clearRect(0, 0, width, height);
  context.fillStyle = state.background || "#0c1213";
  context.fillRect(0, 0, width, height);

  if (showGrid) {
    context.strokeStyle = "rgba(188, 194, 194, 0.16)";
    context.lineWidth = 1;
    context.beginPath();
    for (let column = 1; column < 10; column += 1) {
      const x = (column / 10) * width;
      context.moveTo(x, 0);
      context.lineTo(x, height);
    }
    for (let row = 1; row < 8; row += 1) {
      const y = (row / 8) * height;
      context.moveTo(0, y);
      context.lineTo(width, y);
    }
    context.stroke();

    context.strokeStyle = "rgba(223, 228, 228, 0.32)";
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(0, height / 2);
    context.lineTo(width, height / 2);
    context.moveTo(width / 2, 0);
    context.lineTo(width / 2, height);
    context.stroke();
  }

  const samples = selectScopeSamples(mode, i, q, audio);
  const stats = analyzeScopeSamples(decimateScopeSamples(samples, 2048));
  context.strokeStyle = state.accent || "#bcc2c2";
  context.lineWidth = Math.max(1.5, width / 280);

  if (mode === "constellation") {
    const pair = decimateScopeIq(i, q, 2048);
    const count = Math.min(pair.i.length, pair.q.length);
    if (count > 0) {
      context.beginPath();
      for (let index = 0; index < count; index += 1) {
        const x = width / 2 + pair.i[index] * width * 0.44;
        const y = height / 2 - pair.q[index] * height * 0.44;
        if (index === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.stroke();
    }
  } else if (samples.length > 0) {
    const plotted = decimateScopeSamples(samples, 2048);
    context.beginPath();
    for (let index = 0; index < plotted.length; index += 1) {
      const x = (index / Math.max(1, plotted.length - 1)) * width;
      const y =
        height / 2 - Math.max(-1, Math.min(1, plotted[index])) * height * 0.44;
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.stroke();
  }

  const readout =
    stats.count === 0
      ? "Waiting for I/Q or audio samples"
      : `Peak ${stats.peak.toFixed(3)} · RMS ${stats.rms.toFixed(3)} · ` +
        `Range ${stats.minimum.toFixed(3)} to ${stats.maximum.toFixed(3)} · ` +
        (stats.clipped ? "Clipping" : "No clipping");

  return { rendered: true, readout, stats };
}
