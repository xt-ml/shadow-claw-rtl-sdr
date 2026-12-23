/**
 * @fileoverview Pure radio command sequencing, lifecycle state tracking,
 * demodulator mode configuration, and device metadata formatting helpers.
 */

/**
 * Execute an array of async radio commands strictly in source order.
 *
 * @param {Array<() => Promise<unknown>>} commands
 * @returns {Promise<unknown[]>}
 */
export async function serializeRadioCommands(commands) {
  const results = [];
  for (const command of commands) {
    if (typeof command !== "function") {
      throw new TypeError("Radio command must be a function");
    }
    results.push(await command());
  }
  return results;
}

/**
 * Track receiver lifecycle state across radio events.
 */
export function createRadioStateTracker() {
  /** @type {"ready" | "connecting" | "receiving" | "stopped" | "error"} */
  let state = "ready";
  let message = "Ready";

  return {
    getState() {
      return state;
    },
    getMessage() {
      return message;
    },
    setConnecting() {
      state = "connecting";
      message = "Connecting to RTL-SDR device…";
      return { state, message };
    },
    /**
     * @param {{ type?: string, exception?: Error | string } | null} detail
     */
    handleEvent(detail) {
      if (!detail) return { state, message };
      if (detail.type === "started") {
        state = "receiving";
        message = "Receiving";
      } else if (detail.type === "stopped") {
        state = "stopped";
        message = "Stopped";
      } else if (detail.type === "error") {
        state = "error";
        const err = detail.exception;
        message = `Error: ${err?.message || err || "Unknown radio error"}`;
      }
      return { state, message };
    },
  };
}

/**
 * Default demodulator mode definitions and bandwidth bounds.
 */
export const MODE_DEFAULTS = Object.freeze({
  WBFM: Object.freeze({
    scheme: "WBFM",
    stereo: true,
    bandwidthEditable: false,
    defaultBandwidth: 150000,
    squelchSupported: false,
    deemphasisSupported: true,
  }),
  NBFM: Object.freeze({
    scheme: "NBFM",
    maxF: 5000,
    squelch: 0,
    bandwidthEditable: true,
    defaultBandwidth: 12500,
    squelchSupported: true,
    deemphasisSupported: false,
  }),
  AM: Object.freeze({
    scheme: "AM",
    bandwidth: 15000,
    squelch: 0,
    bandwidthEditable: true,
    defaultBandwidth: 15000,
    squelchSupported: true,
    deemphasisSupported: false,
  }),
  USB: Object.freeze({
    scheme: "USB",
    bandwidth: 2800,
    squelch: 0,
    bandwidthEditable: true,
    defaultBandwidth: 2800,
    squelchSupported: true,
    deemphasisSupported: false,
  }),
  LSB: Object.freeze({
    scheme: "LSB",
    bandwidth: 2800,
    squelch: 0,
    bandwidthEditable: true,
    defaultBandwidth: 2800,
    squelchSupported: true,
    deemphasisSupported: false,
  }),
  CW: Object.freeze({
    scheme: "CW",
    bandwidth: 50,
    bandwidthEditable: true,
    defaultBandwidth: 50,
    squelchSupported: false,
    deemphasisSupported: false,
  }),
});

/**
 * Build a demodulator configuration object compatible with `@jtarrio/signals`.
 *
 * @param {string} scheme
 * @param {{ bandwidth?: number, squelch?: number, stereo?: boolean, deemphasis?: number }} [options]
 * @returns {Record<string, any>}
 */
export function getModeConfig(scheme, options = {}) {
  const key = String(scheme || "WBFM").toUpperCase();
  const base = MODE_DEFAULTS[key] || MODE_DEFAULTS.WBFM;
  const squelch = Math.max(
    0,
    Math.min(
      1,
      Number.isFinite(Number(options.squelch)) ? Number(options.squelch) : 0,
    ),
  );
  const bw = Number(options.bandwidth);
  const bandwidth =
    Number.isFinite(bw) && bw >= 10
      ? Math.min(500000, Math.round(bw))
      : base.defaultBandwidth;

  switch (base.scheme) {
    case "WBFM":
      return {
        scheme: "WBFM",
        stereo: options.stereo !== undefined ? Boolean(options.stereo) : true,
        ...(Number.isFinite(Number(options.deemphasis))
          ? { deemphasis: Number(options.deemphasis) }
          : {}),
      };
    case "NBFM":
      return {
        scheme: "NBFM",
        maxF: Math.max(1000, Math.min(50000, Math.round(bandwidth / 2))),
        squelch,
      };
    case "AM":
      return { scheme: "AM", bandwidth, squelch };
    case "USB":
      return { scheme: "USB", bandwidth, squelch };
    case "LSB":
      return { scheme: "LSB", bandwidth, squelch };
    case "CW":
      return { scheme: "CW", bandwidth };
    default:
      return { scheme: "WBFM", stereo: true };
  }
}

/**
 * Format available RTL-SDR USB/tuner metadata into a concise readable string.
 *
 * @param {{ manufacturerName?: string, productName?: string, serialNumber?: string, tunerName?: string, firmwareVersion?: string } | null | undefined} info
 * @returns {string}
 */
export function formatDeviceInfo(info) {
  if (!info || typeof info !== "object") {
    return "No device connected";
  }
  const parts = [];
  const name = [info.manufacturerName, info.productName]
    .filter((v) => typeof v === "string" && v.trim())
    .join(" ");
  if (name) parts.push(name);
  if (info.tunerName) parts.push(`Tuner: ${info.tunerName}`);
  if (info.serialNumber) parts.push(`S/N: ${info.serialNumber}`);
  if (info.firmwareVersion) parts.push(`FW: ${info.firmwareVersion}`);
  return parts.length ? parts.join(" · ") : "RTL-SDR USB device connected";
}

/**
 * Resolve a demodulator mode object preferring `@jtarrio/signals`'s canonical
 * `getMode(scheme)` when available, falling back safely to `getModeConfig()`.
 *
 * @param {string} scheme
 * @param {{ bandwidth?: number, squelch?: number, stereo?: boolean, deemphasis?: number }} [options]
 * @param {((scheme: string) => Record<string, any>) | null} [getModeFn]
 * @returns {Record<string, any>}
 */
export function resolveDemodModeConfig(scheme, options = {}, getModeFn = null) {
  const local = getModeConfig(scheme, options);
  if (typeof getModeFn !== "function") {
    return local;
  }
  try {
    const canonical = getModeFn(local.scheme);
    if (canonical && typeof canonical === "object") {
      return { ...canonical, ...local };
    }
  } catch (_) {}
  return local;
}

/**
 * Safely extract live stereo-lock and signal-level telemetry from a
 * `Demodulator` instance when exposed.
 *
 * @param {any} demodulator
 * @returns {{ stereoLocked: boolean | null, signalLevel: number | null }}
 */
export function extractDemodTelemetry(demodulator) {
  if (!demodulator || typeof demodulator !== "object") {
    return { stereoLocked: null, signalLevel: null };
  }
  let stereoLocked = null;
  let signalLevel = null;
  try {
    if (typeof demodulator.isStereo === "function") {
      const value = demodulator.isStereo();
      if (typeof value === "boolean") stereoLocked = value;
    } else if (typeof demodulator.stereoLocked === "boolean") {
      stereoLocked = demodulator.stereoLocked;
    }
  } catch (_) {}
  try {
    if (typeof demodulator.getSignalLevel === "function") {
      const level = Number(demodulator.getSignalLevel());
      if (Number.isFinite(level)) signalLevel = level;
    } else if (Number.isFinite(Number(demodulator.signalLevel))) {
      signalLevel = Number(demodulator.signalLevel);
    }
  } catch (_) {}
  return { stereoLocked, signalLevel };
}
