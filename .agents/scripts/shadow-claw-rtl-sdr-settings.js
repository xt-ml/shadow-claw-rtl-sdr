/**
 * @fileoverview Versioned localStorage settings persistence, validation,
 * migration, and scoped resets for the RTL-SDR workbench.
 */

import { clampZoom } from "./shadow-claw-rtl-sdr-spectrum-math.js";
import {
  createVfo,
  normalizeVfoList,
} from "./shadow-claw-rtl-sdr-vfo-state.js";

export const SETTINGS_STORAGE_KEY = "shadow-claw-rtl-sdr-settings";
export const SETTINGS_SCHEMA_VERSION = 1;
const VALID_FFT_SIZES = new Set([512, 1024, 2048, 4096, 8192]);
const VALID_PALETTES = new Set(["neutral", "warm", "cool", "cubehelix"]);
const VALID_VIEW_MODES = new Set(["normal", "spectrum", "scope"]);

/** @type {import("./shadow-claw-rtl-sdr-types.js").WorkbenchSettings} */
export const DEFAULT_SETTINGS = Object.freeze({
  version: SETTINGS_SCHEMA_VERSION,
  dockWidthPx: 340,
  fftSize: 2048,
  dbFloor: -100,
  dbCeiling: 0,
  palette: "neutral",
  zoom: 1,
  waterfallDepth: 64,
  selectedVfoId: "vfo-1",
  viewMode: "normal",
  agentReadOnly: false,
  vfos: Object.freeze([createVfo({ id: "vfo-1", frequency: 100000000 })]),
});

/**
 * Clamp desktop left-dock width in pixels.
 * @param {number} widthPx
 * @returns {number}
 */
export function clampDockWidth(widthPx) {
  const num = Number(widthPx);
  if (!Number.isFinite(num)) return DEFAULT_SETTINGS.dockWidthPx;
  return Math.max(280, Math.min(560, Math.round(num)));
}

/**
 * Validate and migrate arbitrary parsed settings into a safe object.
 * @param {unknown} raw
 * @returns {import("./shadow-claw-rtl-sdr-types.js").WorkbenchSettings}
 */
export function validateAndMigrateSettings(raw) {
  if (!raw || typeof raw !== "object") {
    return {
      ...DEFAULT_SETTINGS,
      vfos: normalizeVfoList(undefined),
    };
  }
  const input = /** @type {Record<string, any>} */ (raw);
  const fftNum = Number(input.fftSize);
  const fftSize = VALID_FFT_SIZES.has(fftNum)
    ? fftNum
    : DEFAULT_SETTINGS.fftSize;

  const rawFloor = Number(input.dbFloor);
  const dbFloor = Number.isFinite(rawFloor)
    ? Math.max(-140, Math.min(-10, rawFloor))
    : DEFAULT_SETTINGS.dbFloor;

  const rawCeil = Number(input.dbCeiling);
  const dbCeiling = Number.isFinite(rawCeil)
    ? Math.max(dbFloor + 10, Math.min(20, rawCeil))
    : DEFAULT_SETTINGS.dbCeiling;

  const rawDepth = Number(input.waterfallDepth);
  const waterfallDepth = Number.isFinite(rawDepth)
    ? Math.max(16, Math.min(128, Math.round(rawDepth)))
    : DEFAULT_SETTINGS.waterfallDepth;

  const vfos = normalizeVfoList(input.vfos);
  const selectedVfoId = vfos.some((v) => v.id === input.selectedVfoId)
    ? input.selectedVfoId
    : vfos[0]?.id || null;

  return {
    version: SETTINGS_SCHEMA_VERSION,
    dockWidthPx: clampDockWidth(input.dockWidthPx),
    fftSize,
    dbFloor,
    dbCeiling,
    palette: VALID_PALETTES.has(input.palette)
      ? input.palette
      : DEFAULT_SETTINGS.palette,
    zoom: clampZoom(input.zoom),
    waterfallDepth,
    selectedVfoId,
    viewMode: VALID_VIEW_MODES.has(input.viewMode)
      ? input.viewMode
      : DEFAULT_SETTINGS.viewMode,
    agentReadOnly: Boolean(input.agentReadOnly),
    vfos,
  };
}

/**
 * Load and validate workbench settings from storage (recovers safely on errors).
 * @param {Storage | { getItem: (k: string) => string | null } | null} [storage]
 */
export function loadSettings(storage = globalThis.localStorage) {
  try {
    const rawText = storage?.getItem?.(SETTINGS_STORAGE_KEY);
    if (!rawText) return validateAndMigrateSettings(null);
    return validateAndMigrateSettings(JSON.parse(rawText));
  } catch (_) {
    return validateAndMigrateSettings(null);
  }
}

/**
 * Validate and persist workbench settings.
 * @param {Storage | { setItem: (k: string, v: string) => void } | null} storage
 * @param {Partial<import("./shadow-claw-rtl-sdr-types.js").WorkbenchSettings>} settings
 */
export function saveSettings(storage, settings) {
  const validated = validateAndMigrateSettings(settings);
  try {
    storage?.setItem?.(SETTINGS_STORAGE_KEY, JSON.stringify(validated));
  } catch (_) {}
  return validated;
}

/**
 * Reset visual layout settings (dock width, palette, zoom, dB bounds, view mode)
 * while preserving receiver VFOs and tuning.
 * @param {import("./shadow-claw-rtl-sdr-types.js").WorkbenchSettings} settings
 */
export function resetViewSettings(settings) {
  const current = validateAndMigrateSettings(settings);
  return {
    ...current,
    dockWidthPx: DEFAULT_SETTINGS.dockWidthPx,
    dbFloor: DEFAULT_SETTINGS.dbFloor,
    dbCeiling: DEFAULT_SETTINGS.dbCeiling,
    palette: DEFAULT_SETTINGS.palette,
    zoom: DEFAULT_SETTINGS.zoom,
    waterfallDepth: DEFAULT_SETTINGS.waterfallDepth,
    viewMode: DEFAULT_SETTINGS.viewMode,
  };
}

/**
 * Reset receiver settings (FFT size and VFO list) while preserving visual layout.
 * @param {import("./shadow-claw-rtl-sdr-types.js").WorkbenchSettings} settings
 */
export function resetReceiverSettings(settings) {
  const current = validateAndMigrateSettings(settings);
  return {
    ...current,
    fftSize: DEFAULT_SETTINGS.fftSize,
    agentReadOnly: false,
    vfos: normalizeVfoList(undefined),
    selectedVfoId: DEFAULT_SETTINGS.selectedVfoId,
  };
}
