import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  isElementVisiblyActive,
  resizeCanvasForDpr,
} from "../.agents/scripts/shadow-claw-rtl-sdr-canvas-utils.js";
import { ShadowClawRtlSdrPlayer } from "../.agents/scripts/shadow-claw-rtl-sdr-player.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");

test("resizeCanvasForDpr caps DPR and avoids redundant reallocations", () => {
  const prevDpr = globalThis.devicePixelRatio;
  globalThis.devicePixelRatio = 3;
  try {
    const canvas = {
      width: 0,
      height: 0,
      getBoundingClientRect: () => ({ width: 320, height: 200 }),
    };

    const first = resizeCanvasForDpr(canvas, { maxDpr: 2 });
    assert.deepEqual(first, { width: 640, height: 400, dpr: 2, resized: true });
    assert.equal(canvas.width, 640);
    assert.equal(canvas.height, 400);

    const second = resizeCanvasForDpr(canvas, { maxDpr: 2 });
    assert.equal(second.resized, false);

    const wf = resizeCanvasForDpr(canvas, { maxDpr: 1 });
    assert.deepEqual(wf, { width: 320, height: 200, dpr: 1, resized: true });
  } finally {
    globalThis.devicePixelRatio = prevDpr;
  }
});

test("resizeCanvasForDpr falls back when bounding rect is empty or missing", () => {
  const prevDpr = globalThis.devicePixelRatio;
  globalThis.devicePixelRatio = 1;
  try {
    const zeroCanvas = {
      width: 0,
      height: 0,
      getBoundingClientRect: () => ({ width: 0, height: 0 }),
    };
    const res = resizeCanvasForDpr(zeroCanvas, {
      maxDpr: 2,
      fallbackWidth: 280,
      fallbackHeight: 180,
    });
    assert.equal(res.width, 280);
    assert.equal(res.height, 180);

    const nullRes = resizeCanvasForDpr(null);
    assert.equal(nullRes.resized, false);
  } finally {
    globalThis.devicePixelRatio = prevDpr;
  }
});

test("isElementVisiblyActive checks hidden, .hidden, closed details, and document visibility", () => {
  const openEl = {
    hidden: false,
    classList: { contains: () => false },
    closest: () => ({ open: true }),
  };
  assert.equal(
    isElementVisiblyActive(openEl, { visibilityState: "visible" }),
    true,
  );
  assert.equal(
    isElementVisiblyActive(openEl, { visibilityState: "hidden" }),
    false,
  );

  const hiddenEl = {
    hidden: true,
    classList: { contains: () => false },
    closest: () => null,
  };
  assert.equal(
    isElementVisiblyActive(hiddenEl, { visibilityState: "visible" }),
    false,
  );

  const hiddenClassEl = {
    hidden: false,
    classList: { contains: (cls) => cls === "hidden" },
    closest: () => null,
  };
  assert.equal(
    isElementVisiblyActive(hiddenClassEl, { visibilityState: "visible" }),
    false,
  );

  const closedDrawerEl = {
    hidden: false,
    classList: { contains: () => false },
    closest: () => ({ open: false }),
  };
  assert.equal(
    isElementVisiblyActive(closedDrawerEl, { visibilityState: "visible" }),
    false,
  );
});

test("ShadowClawRtlSdrPlayer degrades gracefully without AudioContext and supports mute", () => {
  const prevAudio = globalThis.AudioContext;
  const prevWebkit = globalThis.webkitAudioContext;
  delete globalThis.AudioContext;
  delete globalThis.webkitAudioContext;
  try {
    const player = new ShadowClawRtlSdrPlayer();
    assert.equal(player.isAvailable(), false);
    assert.equal(player.getContext(), null);
    assert.doesNotThrow(() =>
      player.play(new Float32Array([0.1, 0.2]), new Float32Array([0.1, 0.2])),
    );
    assert.equal(player.isMuted(), false);
    player.setMuted(true);
    assert.equal(player.isMuted(), true);
    player.setVolume(0.5);
    assert.equal(player.getVolume(), 0.5);
    assert.doesNotThrow(() => player.stop());
  } finally {
    if (prevAudio !== undefined) globalThis.AudioContext = prevAudio;
    if (prevWebkit !== undefined) globalThis.webkitAudioContext = prevWebkit;
  }
});

test("ShadowClawRtlSdrPlayer applies mute to GainNode when AudioContext exists", () => {
  const prevAudio = globalThis.AudioContext;
  let lastGain = null;
  globalThis.AudioContext = class FakeAudioContext {
    constructor() {
      this.state = "running";
      this.currentTime = 0;
      this.destination = {};
    }
    createGain() {
      lastGain = { gain: { value: 1 }, connect() {} };
      return lastGain;
    }
    createBuffer() {
      return { copyToChannel() {} };
    }
    createBufferSource() {
      return {
        buffer: null,
        connect() {},
        start() {},
        stop() {},
        onended: null,
      };
    }
  };
  try {
    const player = new ShadowClawRtlSdrPlayer();
    assert.equal(player.isAvailable(), true);
    player.setVolume(0.6);
    player.getContext();
    assert.equal(lastGain.gain.value, 0.6);
    player.setMuted(true);
    assert.equal(lastGain.gain.value, 0);
    player.setMuted(false);
    assert.equal(lastGain.gain.value, 0.6);
  } finally {
    if (prevAudio !== undefined) globalThis.AudioContext = prevAudio;
    else delete globalThis.AudioContext;
  }
});

test("WebUSB is never requested during construction or connectedCallback", () => {
  const workbench = readFileSync(
    resolve(ROOT, ".agents/scripts/shadow-claw-rtl-sdr-workbench.js"),
    "utf8",
  );
  const source = readFileSync(
    resolve(ROOT, ".agents/scripts/shadow-claw-rtl-sdr-source.js"),
    "utf8",
  );

  // Extract constructor + connectedCallback in workbench
  const startMatch = workbench.match(
    /constructor\(\)\s*\{[\s\S]*?disconnectedCallback\(\)/,
  );
  assert.ok(startMatch);
  // Passive disconnect listener is allowed; device enumeration and start() are forbidden.
  assert.doesNotMatch(
    startMatch[0],
    /requestDevice|getDevices|this\.radio\.start\(/,
  );

  // Source must only dispatch rtl-sdr-start inside click handler
  assert.doesNotMatch(source, /navigator\.usb|requestDevice|getDevices/);
  assert.match(source, /addEventListener\(\s*"click"[\s\S]*?rtl-sdr-start/);
});

test("Visualization and station components never import Radio, RtlProvider, or Demodulator", () => {
  const files = [
    "shadow-claw-rtl-sdr-spectrum.js",
    "shadow-claw-rtl-sdr-waterfall.js",
    "shadow-claw-rtl-sdr-oscilloscope.js",
    "shadow-claw-rtl-sdr-vfo.js",
    "shadow-claw-rtl-sdr-recorder.js",
    "shadow-claw-rtl-sdr-replay-panel.js",
    "shadow-claw-rtl-sdr-bookmarks-panel.js",
  ];
  for (const file of files) {
    const content = readFileSync(
      resolve(ROOT, ".agents/scripts", file),
      "utf8",
    );
    assert.doesNotMatch(content, /@jtarrio\/webrtlsdr/, file);
    assert.doesNotMatch(content, /@jtarrio\/signals/, file);
    assert.doesNotMatch(
      content,
      /\bimport\s+.*\b(Radio|RtlProvider|Demodulator)\b/,
      file,
    );
  }
});

test("Spectrum, waterfall, and oscilloscope pause on hidden/visibilitychange and clean up observers on disconnect", () => {
  for (const file of [
    "shadow-claw-rtl-sdr-spectrum.js",
    "shadow-claw-rtl-sdr-waterfall.js",
    "shadow-claw-rtl-sdr-oscilloscope.js",
  ]) {
    const content = readFileSync(
      resolve(ROOT, ".agents/scripts", file),
      "utf8",
    );
    assert.match(content, /isElementVisiblyActive/, `${file} visibility guard`);
    assert.match(
      content,
      /visibilitychange/,
      `${file} visibilitychange listener`,
    );
    assert.match(
      content,
      /removeEventListener\(\s*"visibilitychange"/,
      `${file} visibilitychange cleanup`,
    );
    assert.match(
      content,
      /_resizeObserver\.disconnect\(\)/,
      `${file} ResizeObserver cleanup`,
    );
  }
});
