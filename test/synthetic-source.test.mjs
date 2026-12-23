import test from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_DEMO_SIGNALS,
  SyntheticRfSource,
  SyntheticRfSourceProvider,
} from "../.agents/scripts/shadow-claw-rtl-sdr-synthetic-source.js";
import { computeIqSpectrum } from "../.agents/scripts/shadow-claw-rtl-sdr-fft.js";
import {
  extractDemodTelemetry,
  resolveDemodModeConfig,
} from "../.agents/scripts/shadow-claw-rtl-sdr-radio-commands.js";

test("DEFAULT_DEMO_SIGNALS defines realistic test stations across VHF bands", () => {
  assert.ok(Array.isArray(DEFAULT_DEMO_SIGNALS));
  assert.ok(DEFAULT_DEMO_SIGNALS.length >= 4);
  const freqs = DEFAULT_DEMO_SIGNALS.map((s) => s.frequency);
  assert.ok(freqs.includes(100000000));
  assert.ok(freqs.includes(121500000));
  assert.ok(freqs.includes(146520000));
  assert.ok(freqs.includes(162550000));
});

test("SyntheticRfSource generates deterministic I/Q blocks and shifts carrier bin on retune", async () => {
  const signals = [
    { label: "CW Test", frequency: 100256000, amplitude: 0.6, mode: "CW" },
  ];
  const provider = new SyntheticRfSourceProvider({
    signals,
    noiseAmplitude: 0.002,
    sampleRate: 1024000,
    centerFrequency: 100000000,
    paceReads: false,
  });
  const source = await provider.get();
  await source.startReceiving();
  assert.equal(await source.setSampleRate(1024000), 1024000);
  assert.equal(await source.setCenterFrequency(100000000), 100000000);
  await source.setParameter("gain", 20);

  const block1 = await source.readSamples(1024);
  assert.equal(block1.I.length, 1024);
  assert.equal(block1.Q.length, 1024);
  assert.equal(block1.frequency, 100000000);
  assert.equal(block1.data.demo, true);

  const spec1 = computeIqSpectrum(block1.I, block1.Q, 1024);
  const peak1 = spec1.reduce((p, v, i) => (v > spec1[p] ? i : p), 0);
  // +256 kHz at 1024 kHz / 1024 bins => bin 512 + 256 = 768
  assert.ok(Math.abs(peak1 - 768) <= 2, `expected peak near 768, got ${peak1}`);

  // Retune to +256 kHz -> carrier shifts to DC (bin 512)
  await source.setCenterFrequency(100256000);
  const block2 = await source.readSamples(1024);
  const spec2 = computeIqSpectrum(block2.I, block2.Q, 1024);
  const peak2 = spec2.reduce((p, v, i) => (v > spec2[p] ? i : p), 0);
  assert.ok(Math.abs(peak2 - 512) <= 2, `expected peak near 512, got ${peak2}`);

  await source.close();
});

test("resolveDemodModeConfig prefers canonical getMode() when provided and falls back safely", () => {
  const fromGetMode = resolveDemodModeConfig(
    "WBFM",
    { stereo: false, deemphasis: 50 },
    (scheme) => ({ scheme, stereo: true, canonical: true }),
  );
  assert.equal(fromGetMode.canonical, true);
  assert.equal(fromGetMode.stereo, false);
  assert.equal(fromGetMode.deemphasis, 50);

  const fallback = resolveDemodModeConfig(
    "AM",
    { bandwidth: 12000, squelch: 0.3 },
    () => {
      throw new Error("missing");
    },
  );
  assert.deepEqual(fallback, { scheme: "AM", bandwidth: 12000, squelch: 0.3 });
});

test("extractDemodTelemetry reads stereo and signal metrics gracefully", () => {
  assert.deepEqual(extractDemodTelemetry(null), {
    stereoLocked: null,
    signalLevel: null,
  });
  assert.deepEqual(
    extractDemodTelemetry({
      isStereo: () => true,
      getSignalLevel: () => -42.5,
    }),
    { stereoLocked: true, signalLevel: -42.5 },
  );
});
