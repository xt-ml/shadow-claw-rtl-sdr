import test from "node:test";
import assert from "node:assert/strict";

import { serializeRadioCommands } from "../.agents/scripts/shadow-claw-rtl-sdr-radio-commands.js";

test("radio command queue executes commands in source order", async () => {
  const order = [];
  const results = await serializeRadioCommands([
    async () => order.push("tune"),
    async () => order.push("gain"),
    async () => order.push("rate"),
  ]);

  assert.deepEqual(order, ["tune", "gain", "rate"]);
  assert.deepEqual(results, [1, 2, 3]);
});

test("radio command queue stops after an error", async () => {
  let reached = false;
  await assert.rejects(
    serializeRadioCommands([
      async () => "first",
      async () => {
        throw new Error("USB rejected command");
      },
      async () => {
        reached = true;
      },
    ]),
    /USB rejected command/,
  );
  assert.equal(reached, false);
});
