import test from "node:test";
import assert from "node:assert/strict";

import {
  createVfo,
  updateVfo,
  removeVfo,
  isVfoInBandwidth,
  validateVfoFrequency,
} from "../.agents/scripts/shadow-claw-rtl-sdr-vfo-state.js";

test("createVfo returns a normalized immutable VFO", () => {
  const vfo = createVfo({
    id: "vfo-1",
    frequency: 100123456,
    mode: "WBFM",
    bandwidth: 150000,
  });

  assert.equal(vfo.frequency, 100123456);
  assert.equal(vfo.mode, "WBFM");
  assert.equal(vfo.bandwidth, 150000);
  assert.equal(vfo.muted, false);
  assert.ok(Object.isFrozen(vfo));
});

test("updateVfo preserves immutability and normalizes tuning values", () => {
  const original = createVfo({ id: "vfo-1", frequency: 100000000 });
  const updated = updateVfo(original, { frequency: 145500000, volume: 0.6 });

  assert.notEqual(updated, original);
  assert.equal(original.frequency, 100000000);
  assert.equal(updated.frequency, 145500000);
  assert.equal(updated.volume, 0.6);
  assert.ok(Object.isFrozen(updated));
});

test("removeVfo removes only the selected VFO", () => {
  const list = [
    createVfo({ id: "vfo-1", frequency: 100000000 }),
    createVfo({ id: "vfo-2", frequency: 145500000 }),
  ];
  assert.deepEqual(
    removeVfo(list, "vfo-1").map((vfo) => vfo.id),
    ["vfo-2"],
  );
});

test("VFO capture-span validation checks center and bandwidth", () => {
  assert.equal(validateVfoFrequency(23000000), false);
  assert.equal(validateVfoFrequency(1766000000), true);
  assert.equal(isVfoInBandwidth(102000000, 100000000, 2048000, 150000), false);
  assert.equal(isVfoInBandwidth(100500000, 100000000, 2048000, 150000), true);
});
