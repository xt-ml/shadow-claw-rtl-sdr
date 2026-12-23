/**
 * @fileoverview Pure-JS ADS-B aircraft state tracker, deduplicator, filter,
 * and JSON/CSV exporter. Live 1090 MHz decoding remains gated in the workbench.
 */

export function createAdsbAircraft(icao, seenAt) {
  return Object.freeze({
    icao: String(icao).trim().toUpperCase(),
    callsign: null,
    altitude: null,
    speed: null,
    heading: null,
    latitude: null,
    longitude: null,
    lastSeen: seenAt,
  });
}

export function updateAdsbAircraft(aircraft, patch, seenAt) {
  const safe = patch && typeof patch === "object" ? patch : {};
  const alt =
    safe.altitude === null || safe.altitude === undefined
      ? aircraft.altitude
      : Number.isFinite(Number(safe.altitude))
        ? Number(safe.altitude)
        : aircraft.altitude;
  const spd =
    safe.speed === null || safe.speed === undefined
      ? aircraft.speed
      : Number.isFinite(Number(safe.speed))
        ? Number(safe.speed)
        : aircraft.speed;
  const hdg =
    safe.heading === null || safe.heading === undefined
      ? aircraft.heading
      : Number.isFinite(Number(safe.heading))
        ? Number(safe.heading)
        : aircraft.heading;

  return Object.freeze({
    ...aircraft,
    callsign:
      typeof safe.callsign === "string" && safe.callsign.trim()
        ? safe.callsign.trim().toUpperCase()
        : aircraft.callsign,
    altitude: alt,
    speed: spd,
    heading: hdg,
    latitude: Number.isFinite(Number(safe.latitude))
      ? Number(safe.latitude)
      : aircraft.latitude,
    longitude: Number.isFinite(Number(safe.longitude))
      ? Number(safe.longitude)
      : aircraft.longitude,
    lastSeen: seenAt,
  });
}

/**
 * Merge a raw ADS-B record into an immutable list, ignoring malformed entries
 * and deduplicating by uppercase ICAO address.
 */
export function mergeAdsbRecord(list, record, seenAt = Date.now()) {
  const current = Array.isArray(list) ? list : [];
  if (!record || typeof record !== "object") return current;
  const icao =
    typeof record.icao === "string" ? record.icao.trim().toUpperCase() : "";
  if (!icao) return current;

  const index = current.findIndex((item) => item.icao === icao);
  if (index === -1) {
    const created = updateAdsbAircraft(
      createAdsbAircraft(icao, seenAt),
      record,
      seenAt,
    );
    return [...current, created];
  }
  const updated = updateAdsbAircraft(current[index], record, seenAt);
  return current.map((item, idx) => (idx === index ? updated : item));
}

export function expireAdsbAircraft(aircraft, now, lifetime) {
  return (aircraft || []).filter((item) => now - item.lastSeen <= lifetime);
}

/**
 * Filter aircraft records by ICAO address or callsign substring.
 */
export function filterAdsbAircraft(aircraft, query) {
  const q = String(query || "")
    .trim()
    .toLowerCase();
  if (!q) return Array.isArray(aircraft) ? aircraft.slice() : [];
  return (aircraft || []).filter(
    (item) =>
      String(item.icao || "")
        .toLowerCase()
        .includes(q) ||
      String(item.callsign || "")
        .toLowerCase()
        .includes(q),
  );
}

/**
 * Export aircraft records as JSON or CSV.
 * @param {Array<Record<string, any>>} aircraft
 * @param {"json" | "csv"} [format]
 */
export function formatAdsbExport(aircraft, format = "json") {
  const list = Array.isArray(aircraft) ? aircraft : [];
  if (format === "csv") {
    const header =
      "icao,callsign,altitude,speed,heading,latitude,longitude,lastSeen";
    const rows = list.map((item) =>
      [
        item.icao ?? "",
        item.callsign ?? "",
        item.altitude ?? "",
        item.speed ?? "",
        item.heading ?? "",
        item.latitude ?? "",
        item.longitude ?? "",
        item.lastSeen ?? "",
      ].join(","),
    );
    return [header, ...rows].join("\n");
  }
  return JSON.stringify(list, null, 2);
}
