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

test("getModeConfig builds safe demodulator presets for all modes", async () => {
  const { getModeConfig, MODE_DEFAULTS } =
    await import("../.agents/scripts/shadow-claw-rtl-sdr-radio-commands.js");
  assert.ok(MODE_DEFAULTS.WBFM);
  assert.deepEqual(getModeConfig("WBFM", { stereo: false, deemphasis: 50 }), {
    scheme: "WBFM",
    stereo: false,
    deemphasis: 50,
  });
  assert.deepEqual(getModeConfig("NBFM", { bandwidth: 12000, squelch: 0.4 }), {
    scheme: "NBFM",
    maxF: 6000,
    squelch: 0.4,
  });
  assert.deepEqual(getModeConfig("AM", { bandwidth: 10000, squelch: 0.2 }), {
    scheme: "AM",
    bandwidth: 10000,
    squelch: 0.2,
  });
  assert.deepEqual(getModeConfig("USB", { bandwidth: 2800 }), {
    scheme: "USB",
    bandwidth: 2800,
    squelch: 0,
  });
  assert.deepEqual(getModeConfig("LSB", { bandwidth: 2400 }), {
    scheme: "LSB",
    bandwidth: 2400,
    squelch: 0,
  });
  assert.deepEqual(getModeConfig("CW", { bandwidth: 300 }), {
    scheme: "CW",
    bandwidth: 300,
  });
  // Clamps squelch out-of-range
  assert.equal(getModeConfig("AM", { squelch: 5 }).squelch, 1);
  assert.equal(getModeConfig("AM", { squelch: -2 }).squelch, 0);
});

test("formatDeviceInfo renders manufacturer, product, serial, tuner, and firmware", async () => {
  const { formatDeviceInfo } =
    await import("../.agents/scripts/shadow-claw-rtl-sdr-radio-commands.js");
  assert.equal(formatDeviceInfo(null), "No device connected");
  assert.equal(
    formatDeviceInfo({
      manufacturerName: "Realtek",
      productName: "RTL2838UHIDIR",
      serialNumber: "00000001",
      tunerName: "R820T2",
      firmwareVersion: "1.0",
    }),
    "Realtek RTL2838UHIDIR · Tuner: R820T2 · S/N: 00000001 · FW: 1.0",
  );
  assert.equal(formatDeviceInfo({}), "RTL-SDR USB device connected");
});

test("source, mode, tuner, and status components include accessibility and capability controls", async () => {
  const { readFileSync } = await import("node:fs");
  const { resolve } = await import("node:path");
  const root = resolve(import.meta.dirname, "..");

  const source = readFileSync(
    resolve(root, ".agents/scripts/shadow-claw-rtl-sdr-source.js"),
    "utf8",
  );
  assert.match(source, /aria-busy/);
  assert.match(source, /setDeviceInfo/);
  assert.match(source, /usb" in navigator/);

  const tuner = readFileSync(
    resolve(root, ".agents/scripts/shadow-claw-rtl-sdr-tuner.js"),
    "utf8",
  );
  assert.match(tuner, /id="step"/);
  assert.match(tuner, /step-down/);
  assert.match(tuner, /step-up/);

  const mode = readFileSync(
    resolve(root, ".agents/scripts/shadow-claw-rtl-sdr-mode.js"),
    "utf8",
  );
  assert.match(mode, /id="bandwidth"/);
  assert.match(mode, /id="squelch"/);
  assert.match(mode, /id="stereo"/);
  assert.match(mode, /id="deemphasis"/);
  assert.match(mode, /id="mute"/);
  assert.match(mode, /setCapabilities/);

  const status = readFileSync(
    resolve(root, ".agents/scripts/shadow-claw-rtl-sdr-status.js"),
    "utf8",
  );
  assert.match(status, /setTelemetry/);
  assert.match(status, /aria-busy/);
});

test("modePanel disables bias tee when disconnected or unsupported, and source exposes Demo Signal", async () => {
  const { readFileSync } = await import("node:fs");
  const { resolve } = await import("node:path");
  const root = resolve(import.meta.dirname, "..");

  const mode = readFileSync(
    resolve(root, ".agents/scripts/shadow-claw-rtl-sdr-mode.js"),
    "utf8",
  );
  assert.match(mode, /setConnected/);
  assert.match(mode, /Not supported on this device/);
  assert.match(mode, /Connect hardware to enable bias tee/);

  const source = readFileSync(
    resolve(root, ".agents/scripts/shadow-claw-rtl-sdr-source.js"),
    "utf8",
  );
  assert.match(source, /id="demo-start"/);
  assert.match(source, /rtl-sdr-demo-start/);
  assert.match(source, /rtl-sdr-demo-stop/);
});
