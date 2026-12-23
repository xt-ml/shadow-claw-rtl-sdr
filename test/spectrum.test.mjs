import test from "node:test";
import assert from "node:assert/strict";

import {
  binToFrequency,
  clampDb,
  mapDbToHeight,
  decimateSpectrum,
  shouldDispatchFrame,
  capHistory,
  waterfallTopOffset,
  waterfallRowHeight,
  waterfallBandHeight,
} from "../.agents/scripts/shadow-claw-rtl-sdr-spectrum-math.js";
import { computeIqSpectrum } from "../.agents/scripts/shadow-claw-rtl-sdr-fft.js";

test("spectrum bin maps to center-relative frequency", () => {
  const size = 2048;
  const center = 100000000;
  const sampleRate = 2048000;

  assert.ok(
    Math.abs(
      binToFrequency(0, size, center, sampleRate) - (center - sampleRate / 2),
    ) < 1,
  );
  assert.ok(
    Math.abs(binToFrequency(size / 2, size, center, sampleRate) - center) < 1,
  );
  assert.ok(
    Math.abs(
      binToFrequency(size - 1, size, center, sampleRate) -
        (center + sampleRate / 2 - sampleRate / size),
    ) < 2,
  );
});

test("dB values clamp and map to normalized plot height", () => {
  assert.equal(clampDb(-120, -100, -20), -100);
  assert.equal(clampDb(10, -100, -20), -20);
  assert.equal(mapDbToHeight(-100, -100, -20), 1);
  assert.equal(mapDbToHeight(-20, -100, -20), 0);
  assert.equal(mapDbToHeight(-60, -100, -20), 0.5);
});

test("spectrum dB axis includes 0 dB at the top", () => {
  assert.equal(mapDbToHeight(0, -100, 0), 0);
  assert.ok(Math.abs(mapDbToHeight(-20, -100, 0) - 0.2) < 0.0001);
  assert.equal(mapDbToHeight(-100, -100, 0), 1);
});

test("spectrum decimation uses max hold for canvas bins", () => {
  const result = decimateSpectrum(
    new Float32Array([-40, -30, -20, -25, -50, -60]),
    3,
  );
  assert.deepEqual(Array.from(result), [-30, -20, -50]);
});

test("spectrum dispatch frames are throttled independently of input", () => {
  assert.equal(shouldDispatchFrame(100, 0, 80), true);
  assert.equal(shouldDispatchFrame(150, 100, 80), false);
  assert.equal(shouldDispatchFrame(180, 100, 80), true);
});

test("waterfall history retains a bounded recent frame window", () => {
  const history = Array.from({ length: 80 }, (_, index) => index);
  assert.equal(capHistory(history, 64).length, 64);
  assert.deepEqual(capHistory(history, 64).slice(0, 3), [16, 17, 18]);
});

test("worker FFT produces a peak for a synthetic IQ tone", () => {
  const fftSize = 256;
  const i = new Float32Array(fftSize);
  const q = new Float32Array(fftSize);
  const toneBin = 32;
  for (let index = 0; index < fftSize; index += 1) {
    const angle = (2 * Math.PI * toneBin * index) / fftSize;
    i[index] = Math.cos(angle);
    q[index] = Math.sin(angle);
  }
  const spectrum = computeIqSpectrum(i, q, fftSize);
  let peakBin = 0;
  for (let index = 1; index < spectrum.length; index += 1) {
    if (spectrum[index] > spectrum[peakBin]) peakBin = index;
  }
  assert.equal(peakBin, toneBin + fftSize / 2);
});

test("waterfall starts at the bottom and never stretches a partial frame history", () => {
  assert.equal(waterfallTopOffset(220, 19), 201);
  assert.equal(waterfallTopOffset(220, 64), 156);
  assert.equal(waterfallTopOffset(220, 100), 156);
});

test("waterfall frame row size is fixed by the 64-frame target capacity", () => {
  assert.ok(Math.abs(waterfallRowHeight(220, 64) - 220 / 64) < 0.001);
  assert.ok(
    Math.abs(waterfallBandHeight(220, 19, 64) - (220 / 64) * 19) < 0.001,
  );
  assert.equal(waterfallBandHeight(220, 64, 64), 220);
});

test("zoom, pan, and frequency-fraction mapping stay within capture span", async () => {
  const {
    clampZoom,
    viewSpan,
    clampPanOffset,
    fractionToFrequency,
    frequencyToFraction,
  } = await import("../.agents/scripts/shadow-claw-rtl-sdr-spectrum-math.js");

  assert.equal(clampZoom(0.2), 1);
  assert.equal(clampZoom(50), 16);
  assert.equal(clampZoom(2), 2);
  assert.equal(viewSpan(2000000, 2), 1000000);
  assert.equal(clampPanOffset(900000, 2000000, 2), 500000);
  assert.equal(clampPanOffset(-900000, 2000000, 2), -500000);
  assert.equal(clampPanOffset(100000, 2000000, 1), 0);

  assert.equal(fractionToFrequency(0, 100000000, 2000000, 2, 0), 99500000);
  assert.equal(fractionToFrequency(1, 100000000, 2000000, 2, 0), 100500000);
  assert.equal(
    fractionToFrequency(0.5, 100000000, 2000000, 2, 200000),
    100200000,
  );
  assert.ok(
    Math.abs(frequencyToFraction(100000000, 100000000, 2000000, 1, 0) - 0.5) <
      0.0001,
  );
});

test("computeFrequencyTicks and sanitizeSpectrumFrame handle edge cases safely", async () => {
  const {
    computeFrequencyTicks,
    sanitizeSpectrumFrame,
    paletteColorForNormalized,
  } = await import("../.agents/scripts/shadow-claw-rtl-sdr-spectrum-math.js");

  const ticks = computeFrequencyTicks(100000000, 2000000, 1, 0, 5);
  assert.equal(ticks.length, 5);
  assert.equal(ticks[0].frequency, 99000000);
  assert.equal(ticks[2].frequency, 100000000);
  assert.equal(ticks[4].frequency, 101000000);
  assert.equal(ticks[2].label, "100.000 MHz");

  assert.equal(sanitizeSpectrumFrame(null), null);
  assert.equal(sanitizeSpectrumFrame({ spectrum: "bad" }), null);
  assert.equal(sanitizeSpectrumFrame({ spectrum: new Float32Array() }), null);
  const clean = sanitizeSpectrumFrame({
    spectrum: new Float32Array([
      -50,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      -80,
    ]),
    centerFrequency: 100000000,
    sampleRate: 2048000,
  });
  assert.ok(clean);
  assert.equal(clean.spectrum.length, 4);
  assert.equal(clean.spectrum[0], -50);
  assert.equal(Number.isFinite(clean.spectrum[1]), true);
  assert.equal(clean.spectrum[3], -80);

  const neutral = paletteColorForNormalized(0.5, "neutral");
  const warm = paletteColorForNormalized(0.5, "warm");
  const cool = paletteColorForNormalized(0.5, "cool");
  assert.equal(neutral.length, 3);
  assert.notDeepEqual(warm, neutral);
  assert.notDeepEqual(cool, neutral);
});

test("computeIqSpectrum supports multiple FFT sizes", () => {
  for (const size of [512, 1024, 2048, 4096]) {
    const i = new Float32Array(size);
    const q = new Float32Array(size);
    i[0] = 0.5;
    const out = computeIqSpectrum(i, q, size);
    assert.equal(out.length, size);
  }
});

test("renderWaterfallImageData uploads the entire frame in a single putImageData call", async () => {
  const { renderWaterfallImageData } =
    await import("../.agents/scripts/shadow-claw-rtl-sdr-spectrum-math.js");
  let createCalls = 0;
  let putCalls = 0;
  const ctx = {
    createImageData(width, height) {
      createCalls += 1;
      return { width, height, data: new Uint8ClampedArray(width * height * 4) };
    },
    putImageData() {
      putCalls += 1;
    },
  };
  const history = [
    new Float32Array([-100, -60, -20, -40]),
    new Float32Array([-80, -40, -10, -50]),
  ];
  const ok = renderWaterfallImageData(ctx, history, {
    width: 4,
    height: 16,
    capacity: 64,
    dbFloor: -100,
    dbCeiling: -20,
    palette: "neutral",
  });
  assert.equal(ok, true);
  assert.equal(createCalls, 1);
  assert.equal(putCalls, 1);
});

test("Phase C: CubeHelix palette, frequency-shifted waterfall history, synced slice, and passband drag", async () => {
  const {
    cubeHelixColor,
    paletteColorForNormalized,
    shiftWaterfallHistory,
    sliceSpectrumForView,
    computePassbandDrag,
  } = await import("../.agents/scripts/shadow-claw-rtl-sdr-spectrum-math.js");

  const ch = cubeHelixColor(0.5);
  assert.equal(ch.length, 3);
  assert.ok(ch.every((v) => v >= 0 && v <= 255));
  assert.deepEqual(paletteColorForNormalized(0.5, "cubehelix"), ch);
  assert.notDeepEqual(ch, paletteColorForNormalized(0.5, "neutral"));
  assert.notDeepEqual(ch, paletteColorForNormalized(0.5, "cool"));

  // Shift right when tuning down, left when tuning up.
  const row = new Float32Array([-90, -80, -20, -70, -60, -50, -40, -30]);
  const shifted = shiftWaterfallHistory([row], 250000, 1000000, -100);
  // +250 kHz / 1000 kHz = +0.25 * 8 = +2 bins shifted left
  assert.equal(shifted[0][0], -20);
  assert.equal(shifted[0][6], -100);
  assert.equal(shifted[0][7], -100);

  // Synced slice for spectrum and waterfall
  const frame = Float32Array.from({ length: 16 }, (_, i) => i);
  const sliced = sliceSpectrumForView(frame, 100000000, 1600000, 2, 0);
  assert.equal(sliced.length, 8);
  assert.equal(sliced[0], 4);
  assert.equal(sliced[7], 11);

  // Draggable passband center and edges
  const vfo = { id: "vfo-1", frequency: 100000000, bandwidth: 100000 };
  assert.deepEqual(
    computePassbandDrag({ dragMode: "center", deltaHz: 50000, vfo }),
    { frequency: 100050000 },
  );
  assert.deepEqual(
    computePassbandDrag({ dragMode: "right", deltaHz: 25000, vfo }),
    { bandwidth: 150000 },
  );
  assert.deepEqual(
    computePassbandDrag({ dragMode: "left", deltaHz: 20000, vfo }),
    { bandwidth: 60000 },
  );
  // Clamping
  assert.equal(
    computePassbandDrag({ dragMode: "right", deltaHz: 999999, vfo }).bandwidth,
    500000,
  );
  assert.equal(
    computePassbandDrag({ dragMode: "center", deltaHz: -999999999, vfo })
      .frequency,
    24000000,
  );
});
