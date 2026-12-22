import test from "node:test";
import assert from "node:assert/strict";

import {
  parseRdsGroup,
  createRdsStation,
} from "../.agents/scripts/shadow-claw-rtl-sdr-rds.js";
import {
  createAdsbAircraft,
  updateAdsbAircraft,
  expireAdsbAircraft,
} from "../.agents/scripts/shadow-claw-rtl-sdr-adsb.js";

test("RDS parser updates station name and radio text", () => {
  const initial = createRdsStation();
  const named = parseRdsGroup(initial, { group: 0, ps: "TEST FM" });
  const text = parseRdsGroup(named, { group: 2, rt: "Hello from RTL-SDR" });
  assert.equal(text.ps, "TEST FM");
  assert.equal(text.rt, "Hello from RTL-SDR");
  assert.ok(Object.isFrozen(text));
});

test("ADS-B aircraft state creates and updates immutable records", () => {
  const now = 100000;
  const initial = createAdsbAircraft("ABC123", now);
  const updated = updateAdsbAircraft(
    initial,
    {
      callsign: "TEST123",
      altitude: 32000,
      speed: 420,
      heading: 181,
    },
    now + 1000,
  );
  assert.equal(initial.callsign, null);
  assert.equal(updated.callsign, "TEST123");
  assert.equal(updated.altitude, 32000);
  assert.ok(Object.isFrozen(updated));
});

test("ADS-B expiry removes stale aircraft", () => {
  const now = 100000;
  const active = createAdsbAircraft("ABC123", now);
  assert.equal(expireAdsbAircraft([active], now + 29000, 30000).length, 1);
  assert.equal(expireAdsbAircraft([active], now + 30001, 30000).length, 0);
});

test("decoder panels disclose unfinished integration instead of false waiting state", async () => {
  const { readFileSync } = await import("node:fs");
  const { resolve } = await import("node:path");
  const root = resolve(import.meta.dirname, "..");
  const rds = readFileSync(
    resolve(root, ".agents/scripts/shadow-claw-rtl-sdr-rds-panel.js"),
    "utf8",
  );
  const adsb = readFileSync(
    resolve(root, ".agents/scripts/shadow-claw-rtl-sdr-adsb-panel.js"),
    "utf8",
  );
  assert.match(rds, /Decoder not connected/);
  assert.match(adsb, /Decoder not connected/);
  assert.doesNotMatch(rds, /Waiting for station name/);
  assert.doesNotMatch(rds, /Waiting for radio text/);
});
