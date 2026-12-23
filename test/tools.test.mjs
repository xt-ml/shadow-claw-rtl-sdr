import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");

function readTool(name) {
  return JSON.parse(
    readFileSync(resolve(ROOT, `.agents/tools/${name}.json`), "utf8"),
  );
}

test("RTL-SDR tools expose status and consequential tune/stop schemas", () => {
  const status = readTool("rtl_sdr_status");
  const tune = readTool("rtl_sdr_tune");
  const stop = readTool("rtl_sdr_stop");

  assert.equal(status.name, "rtl_sdr_status");
  assert.equal(status.input_schema.type, "object");
  assert.equal(status.annotations?.readOnlyHint, true);
  assert.equal(status.annotations?.consequentialHint, false);

  assert.equal(tune.input_schema.required?.[0], "frequency");
  assert.equal(tune.input_schema.properties.frequency.minimum, 24000000);
  assert.equal(tune.input_schema.properties.frequency.maximum, 1766000000);
  assert.equal(tune.annotations?.consequentialHint, true);

  assert.equal(stop.name, "rtl_sdr_stop");
  assert.equal(stop.annotations?.consequentialHint, true);
});

test("RTL-SDR extended WebMCP tools cover connect, mode, gain, VFO, bookmarks, spectrum, and recording", () => {
  const expected = [
    ["rtl_sdr_connect", false, true],
    ["rtl_sdr_set_mode", false, true],
    ["rtl_sdr_set_gain", false, true],
    ["rtl_sdr_vfo", false, false],
    ["rtl_sdr_bookmarks", false, false],
    ["rtl_sdr_spectrum", true, false],
    ["rtl_sdr_record", false, true],
  ];

  for (const [name, readOnly, consequential] of expected) {
    const tool = readTool(name);
    assert.equal(tool.name, name);
    assert.equal(tool.input_schema.type, "object");
    assert.equal(
      tool.annotations?.readOnlyHint,
      readOnly,
      `${name} readOnlyHint`,
    );
    assert.equal(
      tool.annotations?.consequentialHint,
      consequential,
      `${name} consequentialHint`,
    );
    assert.equal(tool.execution?.type, "javascript", `${name} execution`);
  }

  // rtl_sdr_connect must NEVER bypass WebUSB user gesture requirement.
  const connect = readTool("rtl_sdr_connect");
  const fn = new Function("data", connect.execution.code);
  const res = fn(JSON.stringify({}));
  assert.equal(res.ok, false);
  assert.match(res.error, /user gesture/i);
});

test("Agentic SDR tools (scan_peaks, identify_band, demo, undo) and declarative skills exist with annotations", () => {
  const agenticTools = [
    ["rtl_sdr_scan_peaks", true, false],
    ["rtl_sdr_identify_band", true, false],
    ["rtl_sdr_demo", false, true],
    ["rtl_sdr_undo", false, true],
  ];
  for (const [name, readOnly, consequential] of agenticTools) {
    const tool = readTool(name);
    assert.equal(tool.name, name);
    assert.equal(tool.input_schema.type, "object");
    assert.equal(
      tool.annotations?.readOnlyHint,
      readOnly,
      `${name} readOnlyHint`,
    );
    assert.equal(
      tool.annotations?.consequentialHint,
      consequential,
      `${name} consequentialHint`,
    );
    assert.equal(tool.execution?.type, "javascript", `${name} execution`);
  }

  const identify = readTool("rtl_sdr_identify_band");
  const idRes = new Function("data", identify.execution.code)(
    JSON.stringify({ frequency: 162550000 }),
  );
  assert.equal(idRes.ok, true);
  assert.match(idRes.service, /NOAA|Weather/i);

  for (const skill of [
    "rtl-sdr",
    "rtl-sdr-band-scan",
    "rtl-sdr-identify",
    "rtl-sdr-capture",
    "rtl-sdr-demo-tour",
  ]) {
    assert.ok(
      existsSync(resolve(ROOT, `.agents/skills/${skill}/SKILL.md`)),
      `missing skill: ${skill}`,
    );
  }
});
