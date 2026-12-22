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
