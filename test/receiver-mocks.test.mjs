import test from "node:test";
import assert from "node:assert/strict";

import {
  MockRtlSource,
  MockSampleReceiver,
} from "../.agents/scripts/shadow-claw-rtl-sdr-test-mocks.js";

test("mock RTL source returns deterministic I/Q blocks", async () => {
  const source = new MockRtlSource({
    sampleRate: 2048000,
    centerFrequency: 100000000,
  });

  await source.startReceiving();
  const block = await source.readSamples(4);

  assert.equal(block.frequency, 100000000);
  assert.equal(block.I.length, 4);
  assert.equal(block.Q.length, 4);
  assert.equal(source.getGain(), null);
  assert.equal(source.getDirectSamplingMethod(), 0);
});

test("mock RTL source records command order and honors gain/rate/frequency", async () => {
  const source = new MockRtlSource();

  await source.setParameter("gain", 29);
  await source.setParameter("bias_tee", true);
  await source.setParameter("frequency_correction", 2);
  await source.setSampleRate(960000);
  await source.setCenterFrequency(145500000);

  assert.deepEqual(
    source.getCommands().map((command) => command.name),
    [
      "gain",
      "bias_tee",
      "frequency_correction",
      "sampleRate",
      "centerFrequency",
    ],
  );
  assert.equal(source.getGain(), 29);
  assert.equal(source.isBiasTeeEnabled(), true);
  assert.equal(source.getFrequencyCorrection(), 2);
});

test("mock sample receiver copies I/Q blocks and tracks sample rate", () => {
  const receiver = new MockSampleReceiver();
  receiver.setSampleRate(2048000);
  const i = new Float32Array([0.1, 0.2]);
  const q = new Float32Array([-0.1, -0.2]);

  receiver.receiveSamples({
    I: i,
    Q: q,
    frequency: 100000000,
  });

  assert.equal(receiver.sampleRate, 2048000);
  assert.equal(receiver.blocks.length, 1);
  assert.notEqual(receiver.blocks[0].I, i);
  assert.ok(Math.abs(receiver.blocks[0].I[0] - 0.1) < 0.0001);
  assert.ok(Math.abs(receiver.blocks[0].I[1] - 0.2) < 0.0001);
});
