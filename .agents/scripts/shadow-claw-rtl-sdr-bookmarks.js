export function createBookmark(input = {}) {
  const frequency = Math.round(Number(input.frequency) || 0);
  if (frequency < 24000000 || frequency > 1766000000) {
    throw new RangeError("Bookmark frequency must be between 24 and 1766 MHz");
  }
  return Object.freeze({
    id: String(input.id || `bookmark-${Date.now()}`),
    label: String(input.label || `${(frequency / 1000000).toFixed(3)} MHz`),
    frequency,
    mode: String(input.mode || "WBFM"),
    bandwidth: Math.max(
      100,
      Math.min(500000, Math.round(Number(input.bandwidth) || 150000)),
    ),
    gain: input.gain ?? null,
    ppm: Number(input.ppm) || 0,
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
