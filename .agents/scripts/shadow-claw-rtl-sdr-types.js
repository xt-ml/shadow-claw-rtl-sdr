/**
 * @fileoverview Shared JSDoc typedefs for ShadowClaw RTL-SDR components.
 * Kept in plain JavaScript so components stay build-free and type-documented.
 */

/**
 * @typedef {"ready" | "connecting" | "receiving" | "stopped" | "error"} ReceiverLifecycleState
 */

/**
 * @typedef {Object} ReceiverState
 * @property {number} frequency Center frequency in Hertz.
 * @property {number} sampleRate Sample rate in samples per second.
 * @property {number | null} gain Gain in dB, or `null` for automatic gain.
 * @property {number} ppm Frequency correction in parts per million.
 * @property {"tuner" | "direct"} source Active RF input path.
 * @property {string} [mode] Active demodulation scheme.
 * @property {boolean} [stereo] Whether stereo decoding is active (WBFM).
 * @property {boolean} [replay] Whether samples originate from SigMF replay.
 */

/**
 * @typedef {Object} RadioEventDetail
 * @property {"started" | "stopped" | "error"} type Lifecycle event name.
 * @property {Error | string} [exception] Error payload when `type === "error"`.
 */

/**
 * @typedef {Object} SpectrumFrame
 * @property {Float32Array} spectrum FFT magnitudes in dBFS, centered on DC.
 * @property {number} centerFrequency Center frequency in Hertz.
 * @property {number} sampleRate Sample rate in samples per second.
 * @property {number} [fftSize] Number of FFT bins in the frame.
 * @property {number} [timestamp] Optional capture timestamp (ms).
 */

/**
 * @typedef {Object} VfoState
 * @property {string} id Stable VFO identifier.
 * @property {number} frequency Center frequency in Hertz.
 * @property {string} mode Demodulation scheme (WBFM, NBFM, AM, USB, LSB, CW).
 * @property {number} bandwidth Passband bandwidth in Hertz.
 * @property {number} volume Output gain between 0 and 1.
 * @property {boolean} muted Whether audio output for this VFO is muted.
 * @property {number} squelch Squelch threshold in dB (-100 to 0).
 * @property {number} offset Converter/LO offset in Hertz.
 */

/**
 * @typedef {Object} RecorderState
 * @property {boolean} recording Whether capture is currently active.
 * @property {"manual" | "timed"} mode Capture termination mode.
 * @property {"ci8" | "ci16_le" | "cf32_le"} format SigMF datatype format.
 * @property {number} durationSeconds Target duration when in timed mode.
 * @property {number} bytes Total encoded bytes recorded so far.
 * @property {number} samples Total complex samples recorded so far.
 * @property {string | null} abortReason Optional cancellation/error reason.
 */

/**
 * @typedef {Object} BookmarkItem
 * @property {string} id Unique bookmark identifier.
 * @property {string} label Human-readable station label.
 * @property {number} frequency Center frequency in Hertz.
 * @property {string} mode Demodulation scheme.
 * @property {number} bandwidth Passband bandwidth in Hertz.
 * @property {number | null} gain Gain in dB, or `null` for automatic.
 * @property {number} ppm Frequency correction in PPM.
 * @property {string} [color] Optional CSS color token/hex swatch.
 * @property {boolean} [sample] True for built-in sample/band presets.
 */

/**
 * @typedef {Object} DeviceInfo
 * @property {string} [manufacturerName] USB manufacturer string.
 * @property {string} [productName] USB product string.
 * @property {string} [serialNumber] USB serial number string.
 * @property {string} [tunerName] Detected RTL-SDR tuner name.
 * @property {string} [firmwareVersion] Reported firmware version string.
 */

/**
 * @typedef {Object} WorkbenchSettings
 * @property {number} version Settings schema version.
 * @property {number} dockWidthPx Desktop left-dock width in pixels.
 * @property {number} fftSize Active FFT size (power of two).
 * @property {number} dbFloor Spectrum lower bound in dBFS.
 * @property {number} dbCeiling Spectrum upper bound in dBFS.
 * @property {"neutral" | "warm" | "cool"} palette Visualization palette key.
 * @property {number} zoom Spectrum zoom multiplier (>= 1).
 * @property {number} waterfallDepth Maximum retained waterfall frames.
 * @property {string | null} selectedVfoId Active VFO identifier.
 * @property {"normal" | "spectrum" | "scope"} viewMode Focus/view layout mode.
 * @property {VfoState[]} vfos Persisted virtual frequency oscillators.
 */

export {};
