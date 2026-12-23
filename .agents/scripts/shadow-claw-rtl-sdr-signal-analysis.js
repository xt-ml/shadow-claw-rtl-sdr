/**
 * @fileoverview Pure-JS RF signal analysis helpers: noise-floor estimation,
 * spectrum peak detection with SNR & estimated occupied bandwidth, and a
 * region-neutral RF band-plan lookup for Agentic SDR workflows.
 */

import { binToFrequency } from "./shadow-claw-rtl-sdr-spectrum-math.js";

/**
 * Common VHF/UHF band plan table used for agentic identification hints.
 */
export const RF_BAND_PLAN = Object.freeze([
  Object.freeze({
    minHz: 87500000,
    maxHz: 108000000,
    service: "FM Broadcast",
    recommendedMode: "WBFM",
    recommendedBandwidth: 150000,
    notes: "Commercial broadcast FM radio (stereo / optional RDS subcarrier).",
  }),
  Object.freeze({
    minHz: 108000000,
    maxHz: 137000000,
    service: "Aviation Airband (AM)",
    recommendedMode: "AM",
    recommendedBandwidth: 15000,
    notes: "VHF aeronautical voice communications (121.5 MHz emergency guard).",
  }),
  Object.freeze({
    minHz: 144000000,
    maxHz: 148000000,
    service: "2m Amateur Radio",
    recommendedMode: "NBFM",
    recommendedBandwidth: 12500,
    notes: "Amateur VHF band (146.52 MHz FM calling frequency in Region 2).",
  }),
  Object.freeze({
    minHz: 156000000,
    maxHz: 158000000,
    service: "Marine VHF",
    recommendedMode: "NBFM",
    recommendedBandwidth: 12500,
    notes: "Maritime voice channels (Channel 16 = 156.800 MHz).",
  }),
  Object.freeze({
    minHz: 162400000,
    maxHz: 162550000,
    service: "NOAA Weather Radio",
    recommendedMode: "NBFM",
    recommendedBandwidth: 12500,
    notes: "Continuous NWS/NOAA VHF weather broadcasts.",
  }),
  Object.freeze({
    minHz: 420000000,
    maxHz: 450000000,
    service: "70cm Amateur Radio",
    recommendedMode: "NBFM",
    recommendedBandwidth: 12500,
    notes: "Amateur UHF repeaters, simplex, and weak-signal modes.",
  }),
  Object.freeze({
    minHz: 433050000,
    maxHz: 434790000,
    service: "ISM 433 MHz",
    recommendedMode: "AM",
    recommendedBandwidth: 25000,
    notes: "Short-range weather sensors, remotes, and unlicensed telemetry.",
  }),
  Object.freeze({
    minHz: 902000000,
    maxHz: 928000000,
    service: "ISM 915 MHz",
    recommendedMode: "NBFM",
    recommendedBandwidth: 50000,
    notes: "Region 2 unlicensed telemetry, LoRa, and smart-meter band.",
  }),
  Object.freeze({
    minHz: 1089000000,
    maxHz: 1091000000,
    service: "ADS-B (1090 MHz)",
    recommendedMode: "AM",
    recommendedBandwidth: 2000000,
    notes:
      "Mode S / 1090ES aircraft transponder bursts (live decoder not connected).",
  }),
]);

/**
 * Estimate the noise floor (dBFS) using the median of finite spectrum bins.
 * @param {Float32Array | number[]} spectrum
 * @returns {number}
 */
export function estimateNoiseFloor(spectrum) {
  if (!spectrum || !spectrum.length) return -120;
  const finite = [];
  for (let i = 0; i < spectrum.length; i += 1) {
    const val = Number(spectrum[i]);
    if (Number.isFinite(val)) finite.push(val);
  }
  if (!finite.length) return -120;
  finite.sort((a, b) => a - b);
  return finite[Math.floor(finite.length * 0.5)];
}

/**
 * Detect local spectral peaks above `noiseFloor + thresholdDb`, estimating
 * center frequency, SNR, and occupied bandwidth around each peak.
 *
 * @param {Float32Array} spectrum
 * @param {{ centerFrequency: number, sampleRate: number, thresholdDb?: number, maxPeaks?: number, minSeparationBins?: number }} options
 * @returns {Array<{ bin: number, frequency: number, powerDb: number, snrDb: number, bandwidthHz: number, band: ReturnType<typeof lookupBandPlan> }>}
 */
export function findSpectrumPeaks(spectrum, options) {
  if (!spectrum || !spectrum.length || !options?.sampleRate) return [];
  const centerFrequency = Number(options.centerFrequency) || 0;
  const sampleRate = Number(options.sampleRate);
  const thresholdDb = Number.isFinite(Number(options.thresholdDb))
    ? Number(options.thresholdDb)
    : 12;
  const maxPeaks = Math.max(1, Math.min(20, Number(options.maxPeaks) || 5));
  const minSep = Math.max(
    2,
    Math.round(Number(options.minSeparationBins) || spectrum.length / 64),
  );
  const noiseFloor = estimateNoiseFloor(spectrum);
  const cutoff = noiseFloor + thresholdDb;
  const binHz = sampleRate / spectrum.length;

  const candidates = [];
  for (let i = 1; i < spectrum.length - 1; i += 1) {
    const val = spectrum[i];
    if (!Number.isFinite(val) || val < cutoff) continue;
    if (val >= spectrum[i - 1] && val >= spectrum[i + 1]) {
      candidates.push({ bin: i, powerDb: val });
    }
  }
  candidates.sort((a, b) => b.powerDb - a.powerDb);

  const selected = [];
  for (const cand of candidates) {
    if (selected.some((s) => Math.abs(s.bin - cand.bin) < minSep)) continue;

    // Estimate occupied bandwidth at -6 dB below peak (bounded above noise floor).
    const bwCutoff = Math.max(noiseFloor + 3, cand.powerDb - 6);
    let left = cand.bin;
    let right = cand.bin;
    while (left > 0 && spectrum[left - 1] >= bwCutoff) left -= 1;
    while (right < spectrum.length - 1 && spectrum[right + 1] >= bwCutoff)
      right += 1;

    const frequency = Math.round(
      binToFrequency(cand.bin, spectrum.length, centerFrequency, sampleRate),
    );
    selected.push({
      bin: cand.bin,
      frequency,
      powerDb: Number(cand.powerDb.toFixed(1)),
      snrDb: Number((cand.powerDb - noiseFloor).toFixed(1)),
      bandwidthHz: Math.max(
        Math.round(binHz),
        Math.round((right - left + 1) * binHz),
      ),
      band: lookupBandPlan(frequency),
    });
    if (selected.length >= maxPeaks) break;
  }

  return selected;
}

/**
 * Look up the most specific RF band-plan entry for a frequency in Hertz.
 * Specific narrow allocations (e.g. ISM 433 MHz) take priority over wider
 * enclosing bands (e.g. 70cm Amateur).
 *
 * @param {number} frequencyHz
 * @returns {{ service: string, recommendedMode: string, recommendedBandwidth: number, notes: string, matched: boolean }}
 */
export function lookupBandPlan(frequencyHz) {
  const f = Number(frequencyHz);
  if (!Number.isFinite(f)) {
    return {
      service: "Unknown",
      recommendedMode: "NBFM",
      recommendedBandwidth: 12500,
      notes: "Provide a valid frequency in Hertz.",
      matched: false,
    };
  }
  const matches = RF_BAND_PLAN.filter(
    (band) => f >= band.minHz && f <= band.maxHz,
  );
  if (matches.length) {
    matches.sort((a, b) => a.maxHz - a.minHz - (b.maxHz - b.minHz));
    const best = matches[0];
    return {
      service: best.service,
      recommendedMode: best.recommendedMode,
      recommendedBandwidth: best.recommendedBandwidth,
      notes: best.notes,
      matched: true,
    };
  }
  return {
    service: "Unlisted / General VHF-UHF",
    recommendedMode: "NBFM",
    recommendedBandwidth: 12500,
    notes:
      "No specific band-plan entry matched; check local regulations before recording.",
    matched: false,
  };
}
