import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

test("RTL-SDR tools expose status and consequential tune/stop schemas", () => {
  const root = resolve(import.meta.dirname, "..");
  const status = JSON.parse(
    readFileSync(resolve(root, ".agents/tools/rtl_sdr_status.json"), "utf8"),
  );
  const tune = JSON.parse(
    readFileSync(resolve(root, ".agents/tools/rtl_sdr_tune.json"), "utf8"),
  );
  const stop = JSON.parse(
    readFileSync(resolve(root, ".agents/tools/rtl_sdr_stop.json"), "utf8"),
  );

  assert.equal(status.name, "rtl_sdr_status");
  assert.equal(status.input_schema.type, "object");
  assert.equal(tune.input_schema.required?.[0], "frequency");
  assert.equal(tune.input_schema.properties.frequency.minimum, 24000000);
  assert.equal(tune.input_schema.properties.frequency.maximum, 1766000000);
  assert.equal(stop.name, "rtl_sdr_stop");
});
