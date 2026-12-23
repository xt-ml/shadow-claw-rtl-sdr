import test from "node:test";
import assert from "node:assert/strict";

import {
  RF_BAND_PLAN,
  estimateNoiseFloor,
  findSpectrumPeaks,
  lookupBandPlan,
} from "../.agents/scripts/shadow-claw-rtl-sdr-signal-analysis.js";
import { SyntheticRfSource } from "../.agents/scripts/shadow-claw-rtl-sdr-synthetic-source.js";
import { computeIqSpectrum } from "../.agents/scripts/shadow-claw-rtl-sdr-fft.js";

test("estimateNoiseFloor returns robust lower-percentile/median floor in dB", () => {
  const spectrum = new Float32Array(100).fill(-85);
  spectrum[20] = -20;
  spectrum[60] = -30;
  const floor = estimateNoiseFloor(spectrum);
  assert.ok(Math.abs(floor - -85) < 1, `expected ~-85, got ${floor}`);
  assert.equal(estimateNoiseFloor(new Float32Array()), -120);
});

test("findSpectrumPeaks detects synthetic carriers with frequency, SNR, and bandwidth", async () => {
  const source = new SyntheticRfSource({
    signals: [
      { label: "S1", frequency: 100200000, amplitude: 0.5, mode: "CW" },
      { label: "S2", frequency: 99700000, amplitude: 0.35, mode: "CW" },
    ],
    noiseAmplitude: 0.002,
    sampleRate: 2048000,
    centerFrequency: 100000000,
    paceReads: false,
  });
  await source.startReceiving();
  const block = await source.readSamples(1024);
  const spectrum = computeIqSpectrum(block.I, block.Q, 1024);

  const peaks = findSpectrumPeaks(spectrum, {
    centerFrequency: 100000000,
    sampleRate: 2048000,
    thresholdDb: 12,
    maxPeaks: 5,
  });
  assert.ok(peaks.length >= 2, `expected >= 2 peaks, got ${peaks.length}`);
  assert.ok(peaks[0].snrDb > 12);
  assert.ok(peaks[0].bandwidthHz > 0);
  const near1002 = peaks.some((p) => Math.abs(p.frequency - 100200000) < 10000);
  const near997 = peaks.some((p) => Math.abs(p.frequency - 99700000) < 10000);
  assert.equal(near1002, true);
  assert.equal(near997, true);
});

test("lookupBandPlan identifies major services and falls back safely for unlisted frequencies", () => {
  assert.ok(RF_BAND_PLAN.length >= 8);
  assert.match(lookupBandPlan(100000000).service, /FM/i);
  assert.equal(lookupBandPlan(100000000).recommendedMode, "WBFM");
  assert.match(lookupBandPlan(121500000).service, /Air/i);
  assert.equal(lookupBandPlan(121500000).recommendedMode, "AM");
  assert.match(lookupBandPlan(146520000).service, /2m/i);
  assert.equal(lookupBandPlan(146520000).recommendedMode, "NBFM");
  assert.match(lookupBandPlan(156800000).service, /Marine/i);
  assert.match(lookupBandPlan(162550000).service, /NOAA|Weather/i);
  assert.match(lookupBandPlan(433920000).service, /ISM|433/i);
  assert.match(lookupBandPlan(446000000).service, /70cm|Amateur/i);
  assert.match(lookupBandPlan(915000000).service, /ISM|915/i);
  assert.match(lookupBandPlan(1090000000).service, /ADS-B/i);

  const unknown = lookupBandPlan(300000000);
  assert.ok(unknown.service);
  assert.ok(unknown.recommendedMode);
  assert.ok(unknown.recommendedBandwidth > 0);
});
