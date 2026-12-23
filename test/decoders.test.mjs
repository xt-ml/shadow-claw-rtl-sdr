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

test("RDS tracks PI, PTY, TA/TP traffic flags, BER, and handles malformed groups", async () => {
  const { formatRdsExport } =
    await import("../.agents/scripts/shadow-claw-rtl-sdr-rds.js");
  let station = createRdsStation();
  station = parseRdsGroup(station, null); // malformed
  assert.equal(station.blocksTotal, 1);
  assert.equal(station.blocksFailed, 1);
  assert.equal(station.ber, 1);

  station = parseRdsGroup(station, {
    pi: "0x1234",
    pty: 10,
    ta: true,
    tp: true,
    ps: "KEXP FM",
    rt: "Music",
  });
  assert.equal(station.pi, "0x1234");
  assert.equal(station.pty, 10);
  assert.equal(station.ta, true);
  assert.equal(station.tp, true);
  assert.equal(station.blocksTotal, 2);
  assert.equal(station.blocksFailed, 1);
  assert.equal(station.ber, 0.5);

  const json = JSON.parse(formatRdsExport(station));
  assert.equal(json.ps, "KEXP FM");
  assert.equal(json.ber, 0.5);
});

test("ADS-B handles malformed/duplicate records, filtering, and JSON/CSV export", async () => {
  const { filterAdsbAircraft, formatAdsbExport, mergeAdsbRecord } =
    await import("../.agents/scripts/shadow-claw-rtl-sdr-adsb.js");
  const now = 100000;
  assert.deepEqual(mergeAdsbRecord([], null, now), []);
  assert.deepEqual(mergeAdsbRecord([], { icao: "" }, now), []);

  let list = mergeAdsbRecord(
    [],
    { icao: "abc123", callsign: "UAL123", altitude: 31000 },
    now,
  );
  list = mergeAdsbRecord(
    list,
    { icao: "ABC123", speed: 450, heading: 90 },
    now + 1000,
  );
  assert.equal(list.length, 1);
  assert.equal(list[0].callsign, "UAL123");
  assert.equal(list[0].speed, 450);

  list = mergeAdsbRecord(
    list,
    { icao: "def456", callsign: "DAL456", altitude: 28000 },
    now + 2000,
  );
  assert.equal(filterAdsbAircraft(list, "ual").length, 1);
  assert.equal(filterAdsbAircraft(list, "def").length, 1);

  const csv = formatAdsbExport(list, "csv");
  assert.match(csv, /^icao,callsign,altitude,speed,heading/m);
  assert.match(csv, /ABC123,UAL123,31000,450,90/);
  const json = JSON.parse(formatAdsbExport(list, "json"));
  assert.equal(json.length, 2);
});
