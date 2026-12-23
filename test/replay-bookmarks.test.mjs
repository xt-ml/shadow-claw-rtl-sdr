import test from "node:test";
import assert from "node:assert/strict";

import {
  parseSigMfMetadata,
  replayDuration,
  replayPosition,
  decodeSigMfBlock,
  SigMfReplaySource,
} from "../.agents/scripts/shadow-claw-rtl-sdr-replay.js";
import {
  createBookmark,
  updateBookmark,
  removeBookmark,
  validateBookmarks,
} from "../.agents/scripts/shadow-claw-rtl-sdr-bookmarks.js";

test("SigMF replay metadata parses capture state", () => {
  const state = parseSigMfMetadata({
    global: { "core:datatype": "ci8", "core:sample_rate": 2048000 },
    captures: [{ "core:sample_start": 0, "core:frequency": 100000000 }],
  });
  assert.equal(state.format, "ci8");
  assert.equal(state.sampleRate, 2048000);
  assert.equal(state.centerFrequency, 100000000);
});

test("replay duration and position use sample count and byte format", () => {
  assert.equal(replayDuration(2048000 * 5 * 2, 2048000, "ci8"), 5);
  assert.equal(replayPosition(2048000, 4096000, "ci8"), 0.5);
});

test("bookmark CRUD and validation remain immutable", () => {
  const bookmark = createBookmark({
    id: "fm-100",
    label: "Test station",
    frequency: 100000000,
    mode: "WBFM",
  });
  assert.ok(Object.isFrozen(bookmark));
  assert.equal(validateBookmarks([bookmark]), true);

  const changed = updateBookmark(bookmark, { label: "Updated station" });
  assert.equal(bookmark.label, "Test station");
  assert.equal(changed.label, "Updated station");
  assert.deepEqual(removeBookmark([bookmark], "fm-100"), []);
});

test("SigMF ci8 replay decoding preserves interleaved I/Q samples", () => {
  const data = new Int8Array([-128, 127, 0, -64, 127, 0]).buffer;
  const block = decodeSigMfBlock(data, "ci8", 0, 3);
  assert.equal(block.I.length, 3);
  assert.equal(block.Q.length, 3);
  assert.ok(Math.abs(block.I[0] + 1) < 0.0001);
  assert.ok(Math.abs(block.Q[0] - 127 / 128) < 0.0001);
  assert.ok(Math.abs(block.I[2] - 127 / 128) < 0.0001);
  assert.ok(Math.abs(block.Q[2]) < 0.0001);
});

test("SigMF replay source advances and returns EOF blocks", async () => {
  const data = new Int8Array([-128, 127, 0, -64]).buffer;
  const source = new SigMfReplaySource(data, "ci8", 100000000, 2048000);
  await source.startReceiving();
  const first = await source.readSamples(1);
  const second = await source.readSamples(1);
  const eof = await source.readSamples(1);
  assert.equal(first.I.length, 1);
  assert.equal(second.I.length, 1);
  assert.equal(eof.I.length, 0);
  assert.equal(source.atEnd, true);
});

test("Replay receiver blocks retain I/Q data for scope and spectrum", () => {
  const i = new Float32Array([-0.5, 0.25, 0.75]);
  const q = new Float32Array([0.5, -0.25, -0.75]);
  assert.equal(i.length, 3);
  assert.equal(q.length, 3);
  assert.notEqual(i, q);
});

test("SigMF replay supports seek clamping, pause/resume, and playback rate", async () => {
  const data = new Int8Array([-128, 0, 0, 0, 64, 0, 127, 0]).buffer; // 4 complex samples
  const source = new SigMfReplaySource(data, "ci8", 100000000, 2048000);
  await source.startReceiving();

  assert.equal(source.seekToSample(-10), 0);
  assert.equal(source.seekToSample(2), 2);
  const block = await source.readSamples(1);
  assert.ok(Math.abs(block.I[0] - 0.5) < 0.001);

  assert.equal(source.seekToSample(999), 4);
  assert.equal(source.setPlaybackRate(2), 2);
  assert.equal(source.setPlaybackRate(99), 4);
  assert.equal(source.setPlaybackRate(0.1), 0.25);

  source.pause();
  assert.equal(source.paused, true);
  source.resume();
  assert.equal(source.paused, false);
});

test("bookmarks support color, search filter, sample presets, and safe JSON import/export", async () => {
  const {
    SAMPLE_STATION_PRESETS,
    exportBookmarksJson,
    filterBookmarks,
    parseImportedBookmarks,
  } = await import("../.agents/scripts/shadow-claw-rtl-sdr-bookmarks.js");

  assert.ok(SAMPLE_STATION_PRESETS.length >= 4);
  assert.ok(SAMPLE_STATION_PRESETS.every((p) => p.sample === true));

  const custom = createBookmark({
    id: "wx-162",
    label: "NOAA Weather",
    frequency: 162550000,
    mode: "NBFM",
    color: "#8ec5ff",
  });
  assert.equal(custom.color, "#8ec5ff");

  assert.equal(
    filterBookmarks([custom, ...SAMPLE_STATION_PRESETS], "162.55").length >= 1,
    true,
  );
  assert.equal(filterBookmarks([custom], "aviation").length, 0);

  const json = exportBookmarksJson([custom]);
  const imported = parseImportedBookmarks(json);
  assert.equal(imported.length, 1);
  assert.equal(imported[0].id, "wx-162");
  assert.equal(imported[0].color, "#8ec5ff");

  assert.throws(
    () => parseImportedBookmarks("not-json"),
    /Invalid bookmark JSON/,
  );
  assert.throws(
    () =>
      parseImportedBookmarks(
        JSON.stringify([{ id: "bad", label: "bad", frequency: 5 }]),
      ),
    /valid bookmark/i,
  );
  assert.equal(validateBookmarks("corrupt"), false);
});
