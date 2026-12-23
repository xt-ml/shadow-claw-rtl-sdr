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

test("SigMF metadata includes gain, ppm, and source fields", () => {
  const meta = createSigMfMetadata(
    {
      centerFrequency: 145500000,
      sampleRate: 2048000,
      gain: 29,
      ppm: -1.5,
      source: "direct",
    },
    "2026-12-22T15:00:00Z",
    "cf32_le",
  );
  assert.equal(meta.global["core:datatype"], "cf32_le");
  assert.equal(meta.captures[0]["shadow-claw:gain"], 29);
  assert.equal(meta.captures[0]["shadow-claw:ppm"], -1.5);
  assert.equal(meta.captures[0]["shadow-claw:source"], "direct");
});

test("CaptureController isolates buffers, enforces timed sample limits, queue backpressure, and abort", async () => {
  const { CaptureController } =
    await import("../.agents/scripts/shadow-claw-rtl-sdr-recording.js");

  // Timed capture + buffer reuse isolation
  const timed = new CaptureController({
    mode: "timed",
    format: "ci8",
    sampleRate: 2,
    durationSeconds: 2, // max 4 complex samples
  });
  timed.start();
  const iBuf = new Float32Array([0.5, -0.5, 0.25]);
  const qBuf = new Float32Array([0, 0, 0]);
  const r1 = timed.push(iBuf, qBuf);
  assert.equal(r1.accepted, true);
  assert.equal(r1.done, false);
  // Mutate caller buffers after push — recorded bytes must not change!
  iBuf.fill(-1);
  const r2 = timed.push(
    new Float32Array([1, 1, 1]),
    new Float32Array([0, 0, 0]),
  );
  assert.equal(r2.done, true);
  assert.equal(timed.samples, 4);
  assert.equal(timed.bytes, 8);
  const firstSample = new Int8Array(timed.chunks[0]);
  assert.ok(firstSample[0] > 0); // preserved original +0.5, not mutated -1

  // Backpressure / queue limit
  const bounded = new CaptureController({
    mode: "manual",
    format: "ci8",
    sampleRate: 2048000,
    maxQueueChunks: 1,
  });
  bounded.start();
  assert.equal(
    bounded.push(new Float32Array([0]), new Float32Array([0])).accepted,
    true,
  );
  const overflow = bounded.push(new Float32Array([0]), new Float32Array([0]));
  assert.equal(overflow.accepted, false);
  assert.equal(overflow.aborted, true);
  assert.match(overflow.reason, /backpressure|queue/i);

  // Explicit abort on retune
  const aborted = new CaptureController({ mode: "manual", format: "ci16_le" });
  aborted.start();
  aborted.abort("retune");
  assert.equal(aborted.recording, false);
  assert.equal(aborted.abortReason, "retune");
});
