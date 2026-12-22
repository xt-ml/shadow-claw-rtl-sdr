import test from "node:test";
import assert from "node:assert/strict";

import { analyzeScopeSamples } from "../.agents/scripts/shadow-claw-rtl-sdr-scope-math.js";
import {
  decimateScopeSamples,
  decimateScopeIq,
  selectScopeSamples,
} from "../.agents/scripts/shadow-claw-rtl-sdr-scope-math.js";

test("scope sample analysis returns peak, RMS, and range", () => {
  const result = analyzeScopeSamples(new Float32Array([-1, -0.25, 0, 0.5, 1]));
  assert.equal(result.peak, 1);
  assert.ok(Math.abs(result.rms - Math.sqrt(0.4625)) < 0.001);
  assert.equal(result.minimum, -1);
  assert.equal(result.maximum, 1);
  assert.equal(result.clipped, true);
  assert.equal(result.count, 5);
});

test("scope sample analysis handles empty and sparse arrays", () => {
  assert.deepEqual(analyzeScopeSamples(new Float32Array()), {
    peak: 0,
    rms: 0,
    minimum: 0,
    maximum: 0,
    clipped: false,
    count: 0,
  });
  assert.equal(analyzeScopeSamples(new Float32Array([0.25])).clipped, false);
});

test("scope point decimation bounds waveform and constellation work", () => {
  const samples = Float32Array.from({ length: 100000 }, (_, index) => index);
  const decimated = decimateScopeSamples(samples, 2048);
  assert.equal(decimated.length, 2048);
  assert.equal(decimated[0], 0);
  assert.equal(decimated[decimated.length - 1], 99999);

  const pair = decimateScopeIq(
    Float32Array.from({ length: 100000 }, (_, index) => index),
    Float32Array.from({ length: 100000 }, (_, index) => -index),
    2048,
  );
  assert.equal(pair.i.length, 2048);
  assert.equal(pair.q.length, 2048);
});

test("waveform falls back to I/Q samples and never reports waiting when I/Q exists", () => {
  const i = new Float32Array([0.1, -0.2, 0.3]);
  const q = new Float32Array([0.2, 0.1, -0.1]);
  assert.equal(selectScopeSamples("waveform", i, q, new Float32Array()), i);
  assert.equal(selectScopeSamples("i", i, q, new Float32Array()), i);
  assert.equal(selectScopeSamples("q", i, q, new Float32Array()), q);
  assert.equal(
    selectScopeSamples("waveform", i, q, new Float32Array([0.5])).length,
    1,
  );
});
