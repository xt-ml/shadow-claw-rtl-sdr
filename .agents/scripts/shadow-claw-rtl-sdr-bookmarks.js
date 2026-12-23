/**
 * @fileoverview Immutable bookmark CRUD, validation, filtering, safe JSON
 * import/export, and clearly marked sample station presets.
 */

export const SAMPLE_STATION_PRESETS = Object.freeze([
  Object.freeze({
    id: "preset-fm-100",
    label: "Sample FM Broadcast (100.0 MHz)",
    frequency: 100000000,
    mode: "WBFM",
    bandwidth: 150000,
    gain: null,
    ppm: 0,
    color: "#bcc2c2",
    sample: true,
  }),
  Object.freeze({
    id: "preset-air-121-5",
    label: "Sample Aviation Guard (121.5 MHz)",
    frequency: 121500000,
    mode: "AM",
    bandwidth: 15000,
    gain: null,
    ppm: 0,
    color: "#f5b971",
    sample: true,
  }),
  Object.freeze({
    id: "preset-amateur-2m",
    label: "Sample 2m Amateur Calling (146.52 MHz)",
    frequency: 146520000,
    mode: "NBFM",
    bandwidth: 12500,
    gain: null,
    ppm: 0,
    color: "#8ec5ff",
    sample: true,
  }),
  Object.freeze({
    id: "preset-marine-16",
    label: "Sample Marine VHF Ch 16 (156.8 MHz)",
    frequency: 156800000,
    mode: "NBFM",
    bandwidth: 12500,
    gain: null,
    ppm: 0,
    color: "#7dd3fc",
    sample: true,
  }),
  Object.freeze({
    id: "preset-noaa-wx",
    label: "Sample NOAA Weather (162.55 MHz)",
    frequency: 162550000,
    mode: "NBFM",
    bandwidth: 12500,
    gain: null,
    ppm: 0,
    color: "#94a3b8",
    sample: true,
  }),
]);

export function createBookmark(input = {}) {
  const frequency = Math.round(Number(input.frequency) || 0);
  if (frequency < 24000000 || frequency > 1766000000) {
    throw new RangeError("Bookmark frequency must be between 24 and 1766 MHz");
  }
  const color =
    typeof input.color === "string" &&
    /^#[0-9a-fA-F]{3,8}$/.test(input.color.trim())
      ? input.color.trim()
      : null;
  return Object.freeze({
    id: String(input.id || `bookmark-${Date.now()}`),
    label: String(
      input.label || `${(frequency / 1000000).toFixed(3)} MHz`,
    ).slice(0, 120),
    frequency,
    mode: ["WBFM", "NBFM", "AM", "USB", "LSB", "CW"].includes(input.mode)
      ? input.mode
      : "WBFM",
    bandwidth: Math.max(
      100,
      Math.min(500000, Math.round(Number(input.bandwidth) || 150000)),
    ),
    gain:
      input.gain === null ||
      input.gain === undefined ||
      !Number.isFinite(Number(input.gain))
        ? null
        : Number(input.gain),
    ppm: Number(input.ppm) || 0,
    ...(color ? { color } : {}),
    ...(input.sample ? { sample: true } : {}),
  });
}

export function updateBookmark(bookmark, patch = {}) {
  return createBookmark({
    ...bookmark,
    ...patch,
  });
}

export function removeBookmark(bookmarks, id) {
  return bookmarks.filter((bookmark) => bookmark.id !== id);
}

export function validateBookmarks(bookmarks) {
  if (!Array.isArray(bookmarks)) return false;
  return bookmarks.every(
    (bookmark) =>
      typeof bookmark?.id === "string" &&
      typeof bookmark?.label === "string" &&
      Number.isFinite(bookmark.frequency) &&
      bookmark.frequency >= 24000000 &&
      bookmark.frequency <= 1766000000,
  );
}

/**
 * Filter bookmarks by label, mode, or frequency (MHz string).
 * @param {Array<import("./shadow-claw-rtl-sdr-types.js").BookmarkItem>} bookmarks
 * @param {string} query
 */
export function filterBookmarks(bookmarks, query) {
  const q = String(query || "")
    .trim()
    .toLowerCase();
  if (!q) return Array.isArray(bookmarks) ? bookmarks.slice() : [];
  return (bookmarks || []).filter((item) => {
    const mhz = (item.frequency / 1000000).toFixed(3);
    return (
      item.label.toLowerCase().includes(q) ||
      item.mode.toLowerCase().includes(q) ||
      mhz.includes(q)
    );
  });
}

export function exportBookmarksJson(bookmarks) {
  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      bookmarks: (bookmarks || []).map((item) => createBookmark(item)),
    },
    null,
    2,
  );
}

/**
 * Parse and strictly validate imported bookmark JSON (array or `{ bookmarks }`).
 * @param {string} jsonText
 */
export function parseImportedBookmarks(jsonText) {
  let parsed;
  try {
    parsed = JSON.parse(String(jsonText));
  } catch (_) {
    throw new Error("Invalid bookmark JSON");
  }
  const list = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.bookmarks)
      ? parsed.bookmarks
      : null;
  if (!list || !validateBookmarks(list)) {
    throw new Error("JSON does not contain valid bookmark records");
  }
  return list.map((item) => createBookmark(item));
}
