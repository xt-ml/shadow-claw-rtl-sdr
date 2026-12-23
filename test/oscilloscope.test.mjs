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

test("mocked canvas oscilloscope helper renders waveform, constellation, I, Q, empty, and no-context states", async () => {
  const { renderScopeCanvas } =
    await import("../.agents/scripts/shadow-claw-rtl-sdr-scope-math.js");

  function makeMockCanvas(hasCtx = true) {
    const ops = [];
    const ctx = hasCtx
      ? {
          clearRect: (...a) => ops.push(["clearRect", ...a]),
          fillRect: (...a) => ops.push(["fillRect", ...a]),
          beginPath: () => ops.push(["beginPath"]),
          moveTo: (...a) => ops.push(["moveTo", ...a]),
          lineTo: (...a) => ops.push(["lineTo", ...a]),
          stroke: () => ops.push(["stroke"]),
          fillStyle: "",
          strokeStyle: "",
          lineWidth: 1,
        }
      : null;
    return {
      width: 280,
      height: 180,
      getContext: () => ctx,
      ops,
    };
  }

  const noCtx = makeMockCanvas(false);
  const noCtxResult = renderScopeCanvas(noCtx, {
    mode: "waveform",
    i: new Float32Array(),
    q: new Float32Array(),
    audio: new Float32Array(),
    grid: true,
  });
  assert.equal(noCtxResult.rendered, false);
  assert.match(noCtxResult.readout, /unavailable/i);

  const empty = makeMockCanvas(true);
  const emptyResult = renderScopeCanvas(empty, {
    mode: "waveform",
    i: new Float32Array(),
    q: new Float32Array(),
    audio: new Float32Array(),
    grid: true,
  });
  assert.equal(emptyResult.rendered, true);
  assert.match(emptyResult.readout, /Waiting for I\/Q or audio samples/);

  const iData = new Float32Array([-0.5, 0, 0.5]);
  const qData = new Float32Array([0.5, -0.25, 0.25]);
  for (const mode of ["waveform", "constellation", "i", "q"]) {
    const canvas = makeMockCanvas(true);
    const result = renderScopeCanvas(canvas, {
      mode,
      i: iData,
      q: qData,
      audio: new Float32Array(),
      grid: true,
    });
    assert.equal(result.rendered, true, mode);
    assert.ok(
      canvas.ops.some((op) => op[0] === "lineTo"),
      mode,
    );
    assert.match(result.readout, /Peak/, mode);
  }
});
