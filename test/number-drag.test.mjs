import test from "node:test";
import assert from "node:assert/strict";

import {
  normalizeDraggedNumber,
  shouldRestoreNumberSelection,
} from "../.agents/scripts/shadow-claw-rtl-sdr-number-drag.js";

test("dragged numbers use the input step and clamp to bounds", () => {
  assert.equal(normalizeDraggedNumber(100, 0, 0.001, 24, 1766, 0), 100);
  assert.equal(normalizeDraggedNumber(100, 12, 0.001, 24, 1766, 6), 99.998);
  assert.equal(normalizeDraggedNumber(100, -240, 0.001, 24, 1766, 6), 100.04);
  assert.equal(normalizeDraggedNumber(23, 100, 1, 24, 1766, 0), 24);
  assert.equal(normalizeDraggedNumber(1765, -100, 1, 24, 1766, 6), 1766);
});

test("dragged PPM values preserve decimal steps", () => {
  assert.equal(normalizeDraggedNumber(0, -200, 0.1, -100, 100, 6), 3.3);
  assert.equal(normalizeDraggedNumber(0, 200, 0.1, -100, 100, 6), -3.3);
});

test("tap or release restores selection only when no drag occurred", () => {
  assert.equal(shouldRestoreNumberSelection(0, 0), true);
  assert.equal(shouldRestoreNumberSelection(0, 2), true);
  assert.equal(shouldRestoreNumberSelection(0, 8), false);
});
