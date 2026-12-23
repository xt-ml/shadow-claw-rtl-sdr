import test from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  loadSettings,
  resetReceiverSettings,
  resetViewSettings,
  saveSettings,
  validateAndMigrateSettings,
} from "../.agents/scripts/shadow-claw-rtl-sdr-settings.js";

function makeMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}

test("validateAndMigrateSettings recovers safely from null, corrupt, and out-of-range input", () => {
  const empty = validateAndMigrateSettings(null);
  assert.deepEqual(empty.fftSize, DEFAULT_SETTINGS.fftSize);
  assert.equal(empty.dockWidthPx, DEFAULT_SETTINGS.dockWidthPx);

  const migrated = validateAndMigrateSettings({
    version: 0,
    dockWidthPx: 9999,
    fftSize: 777,
    dbFloor: -200,
    dbCeiling: 50,
    palette: "neon",
    zoom: 99,
    waterfallDepth: 2,
    viewMode: "invalid",
    vfos: [
      { id: "vfo-1", frequency: 95500000 },
      { id: "bad", frequency: 12 },
    ],
  });

  assert.equal(migrated.version, DEFAULT_SETTINGS.version);
  assert.equal(migrated.dockWidthPx, 560);
  assert.equal(migrated.fftSize, 2048);
  assert.equal(migrated.dbFloor, -140);
  assert.equal(migrated.dbCeiling, 20);
  assert.equal(migrated.palette, "neutral");
  assert.equal(migrated.zoom, 16);
  assert.equal(migrated.waterfallDepth, 16);
  assert.equal(migrated.viewMode, "normal");
  assert.equal(migrated.vfos.length, 1);
  assert.equal(migrated.vfos[0].frequency, 95500000);
});

test("loadSettings and saveSettings persist validated settings and handle corrupt JSON", () => {
  const storage = makeMemoryStorage({
    [SETTINGS_STORAGE_KEY]: "{not-json",
  });
  const recovered = loadSettings(storage);
  assert.equal(recovered.fftSize, 2048);

  const saved = saveSettings(storage, {
    ...recovered,
    dockWidthPx: 420,
    fftSize: 4096,
    palette: "cool",
  });
  assert.equal(saved.dockWidthPx, 420);
  assert.equal(saved.fftSize, 4096);

  const reloaded = loadSettings(storage);
  assert.equal(reloaded.dockWidthPx, 420);
  assert.equal(reloaded.fftSize, 4096);
  assert.equal(reloaded.palette, "cool");
});

test("resetViewSettings and resetReceiverSettings reset only their own domain", () => {
  const custom = validateAndMigrateSettings({
    dockWidthPx: 480,
    fftSize: 4096,
    dbFloor: -90,
    dbCeiling: -10,
    palette: "warm",
    zoom: 4,
    waterfallDepth: 32,
    viewMode: "spectrum",
    selectedVfoId: "vfo-2",
    vfos: [
      { id: "vfo-1", frequency: 98500000 },
      { id: "vfo-2", frequency: 145500000 },
    ],
  });

  const viewReset = resetViewSettings(custom);
  assert.equal(viewReset.dockWidthPx, DEFAULT_SETTINGS.dockWidthPx);
  assert.equal(viewReset.palette, "neutral");
  assert.equal(viewReset.zoom, 1);
  assert.equal(viewReset.vfos.length, 2);

  const rxReset = resetReceiverSettings(custom);
  assert.equal(rxReset.dockWidthPx, 480);
  assert.equal(rxReset.palette, "warm");
  assert.equal(rxReset.vfos.length, 1);
  assert.equal(rxReset.fftSize, DEFAULT_SETTINGS.fftSize);
});
