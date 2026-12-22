import test from "node:test";
import assert from "node:assert/strict";

import {
  calculateCaptureBytes,
  createSigMfMetadata,
  encodeCi8,
  encodeCi16,
} from "../.agents/scripts/shadow-claw-rtl-sdr-recording.js";

test("capture size uses interleaved I/Q sample bytes", () => {
  assert.equal(calculateCaptureBytes(2048000, 5, "ci8"), 2048000 * 5 * 2);
  assert.equal(calculateCaptureBytes(2048000, 5, "ci16_le"), 2048000 * 5 * 4);
  assert.equal(calculateCaptureBytes(2048000, 5, "cf32_le"), 2048000 * 5 * 8);
});

test("SigMF metadata contains receiver capture fields", () => {
  const metadata = createSigMfMetadata(
    {
      centerFrequency: 100000000,
      sampleRate: 2048000,
      gain: null,
      ppm: 2,
      source: "tuner",
    },
    "2026-12-22T15:00:00Z",
  );

  assert.equal(metadata["global"]["core:datatype"], "ci8");
  assert.equal(metadata["captures"][0]["core:frequency"], 100000000);
  assert.equal(metadata["captures"][0]["core:sample_rate"], 2048000);
  assert.equal(
    metadata["captures"][0]["core:datetime"],
    "2026-12-22T15:00:00Z",
  );
  assert.deepEqual(metadata["annotations"], []);
});

test("ci8 and ci16 encodings preserve exact I/Q sample boundaries", () => {
  const i = new Float32Array([-1, 0, 1]);
  const q = new Float32Array([1, -0.5, 0]);

  const ci8 = encodeCi8(i, q);
  assert.equal(ci8.length, 6);
  assert.deepEqual(Array.from(ci8), [-128, 127, 0, -64, 127, 0]);

  const ci16 = encodeCi16(i, q);
  assert.equal(ci16.byteLength, 12);
  const view = new Int16Array(ci16);
  assert.deepEqual(Array.from(view), [-32768, 32767, 0, -16384, 32767, 0]);
});
