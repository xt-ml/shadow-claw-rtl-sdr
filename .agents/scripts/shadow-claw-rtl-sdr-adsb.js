export function createAdsbAircraft(icao, seenAt) {
  return Object.freeze({
    icao: String(icao).toUpperCase(),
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
  return Object.freeze({
    ...aircraft,
    callsign: patch.callsign ?? aircraft.callsign,
    altitude: patch.altitude ?? aircraft.altitude,
    speed: patch.speed ?? aircraft.speed,
    heading: patch.heading ?? aircraft.heading,
    latitude: patch.latitude ?? aircraft.latitude,
    longitude: patch.longitude ?? aircraft.longitude,
    lastSeen: seenAt,
  });
}

export function expireAdsbAircraft(aircraft, now, lifetime) {
  return aircraft.filter((item) => now - item.lastSeen <= lifetime);
}
