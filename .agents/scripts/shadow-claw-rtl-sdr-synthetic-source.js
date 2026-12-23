/**
 * @fileoverview Pure-JS deterministic Synthetic RF signal source for
 * zero-hardware Demo mode and automated browser/unit testing. Implements the
 * `SignalSource` / `SignalSourceProvider` interfaces used by `@jtarrio/webrtlsdr`
 * `Radio` without requiring WebUSB or network imports.
 */

/**
 * Default synthetic RF stations across common VHF bands.
 */
export const DEFAULT_DEMO_SIGNALS = Object.freeze([
  Object.freeze({
    label: "Demo FM Broadcast",
    frequency: 100000000,
    amplitude: 0.45,
    mode: "WBFM",
    modulationHz: 1000,
    deviationHz: 45000,
  }),
  Object.freeze({
    label: "Demo FM Alt",
    frequency: 100450000,
    amplitude: 0.25,
    mode: "WBFM",
    modulationHz: 440,
    deviationHz: 35000,
  }),
  Object.freeze({
    label: "Demo Airband AM",
    frequency: 121500000,
    amplitude: 0.35,
    mode: "AM",
    modulationHz: 880,
    depth: 0.7,
  }),
  Object.freeze({
    label: "Demo 2m Amateur",
    frequency: 146520000,
    amplitude: 0.38,
    mode: "NBFM",
    modulationHz: 1000,
    deviationHz: 4000,
  }),
  Object.freeze({
    label: "Demo NOAA Weather",
    frequency: 162550000,
    amplitude: 0.42,
    mode: "NBFM",
    modulationHz: 1050,
    deviationHz: 5000,
  }),
]);

/**
 * Deterministic PRNG (Mulberry32) so tests and Demo mode remain reproducible.
 * @param {number} seed
 */
function createPrng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296 - 0.5;
  };
}

/**
 * Synthetic RTL-SDR-compatible `SignalSource` that synthesizes WBFM, NBFM, AM,
 * and CW carriers plus a reproducible noise floor relative to `centerFrequency`.
 */
export class SyntheticRfSource {
  /**
   * @param {{ signals?: ReadonlyArray<any>, noiseAmplitude?: number, sampleRate?: number, centerFrequency?: number, paceReads?: boolean }} [options]
   */
  constructor(options = {}) {
    this.signals = Array.isArray(options.signals)
      ? options.signals
      : DEFAULT_DEMO_SIGNALS;
    this.noiseAmplitude =
      Number.isFinite(Number(options.noiseAmplitude)) &&
      Number(options.noiseAmplitude) >= 0
        ? Number(options.noiseAmplitude)
        : 0.015;
    this.sampleRate = Number(options.sampleRate) || 2048000;
    this.centerFrequency = Number(options.centerFrequency) || 100000000;
    this.paceReads = options.paceReads !== false;
    this.gain = null;
    this.frequencyCorrection = 0;
    this.directSamplingMethod = 0;
    this.biasTee = false;
    this.sampleIndex = 0;
    this._rng = createPrng(0x5c2026);
    this._params = new Map();
  }

  async setSampleRate(sampleRate) {
    const rate = Number(sampleRate);
    if (Number.isFinite(rate) && rate > 0) {
      this.sampleRate = rate;
    }
    return this.sampleRate;
  }

  async setCenterFrequency(frequency) {
    const freq = Number(frequency);
    if (Number.isFinite(freq) && freq > 0) {
      this.centerFrequency = freq;
    }
    return this.centerFrequency;
  }

  async setParameter(parameter, value) {
    this._params.set(parameter, value);
    if (parameter === "gain") this.gain = value;
    if (parameter === "frequency_correction") this.frequencyCorrection = value;
    if (parameter === "direct_sampling_method")
      this.directSamplingMethod = value;
    if (parameter === "bias_tee") this.biasTee = value;
  }

  getGain() {
    return this.gain;
  }

  getFrequencyCorrection() {
    return this.frequencyCorrection;
  }

  getDirectSamplingMethod() {
    return this.directSamplingMethod;
  }

  isBiasTeeEnabled() {
    return this.biasTee;
  }

  async startReceiving() {
    this.sampleIndex = 0;
    this._rng = createPrng(0x5c2026);
  }

  /**
   * Generate a block of complex I/Q samples centered at `this.centerFrequency`.
   * @param {number} length
   */
  async readSamples(length = 65536) {
    const count = Math.max(1, Math.round(Number(length) || 1024));
    const iOut = new Float32Array(count);
    const qOut = new Float32Array(count);
    const halfSpan = this.sampleRate / 2;
    const twoPi = 2 * Math.PI;
    const active = this.signals.filter(
      (sig) =>
        sig && Math.abs(sig.frequency - this.centerFrequency) <= halfSpan * 1.1,
    );

    const start = this.sampleIndex;
    for (let n = 0; n < count; n += 1) {
      const t = (start + n) / this.sampleRate;
      let re = this._rng() * this.noiseAmplitude;
      let im = this._rng() * this.noiseAmplitude;

      for (const sig of active) {
        const offsetHz = sig.frequency - this.centerFrequency;
        const amp = Number(sig.amplitude) || 0.3;
        const modHz = Number(sig.modulationHz) || 1000;
        let phase = twoPi * offsetHz * t;
        let env = amp;

        if (sig.mode === "WBFM" || sig.mode === "NBFM") {
          const dev =
            Number(sig.deviationHz) || (sig.mode === "WBFM" ? 45000 : 5000);
          phase += (dev / modHz) * Math.sin(twoPi * modHz * t);
        } else if (sig.mode === "AM") {
          const depth = Number.isFinite(Number(sig.depth))
            ? Number(sig.depth)
            : 0.7;
          env = amp * (1 + depth * Math.sin(twoPi * modHz * t)) * 0.6;
        }

        re += env * Math.cos(phase);
        im += env * Math.sin(phase);
      }

      iOut[n] = Math.max(-1, Math.min(1, re));
      qOut[n] = Math.max(-1, Math.min(1, im));
    }

    this.sampleIndex += count;

    if (this.paceReads && this.sampleRate > 0) {
      const ms = Math.min(80, Math.max(5, (count / this.sampleRate) * 1000));
      await new Promise((resolve) => setTimeout(resolve, ms));
    }

    return {
      I: iOut,
      Q: qOut,
      frequency: this.centerFrequency,
      data: { demo: true, directSampling: this.directSamplingMethod !== 0 },
    };
  }

  async close() {}
}

/**
 * `SignalSourceProvider` wrapper returning a configured `SyntheticRfSource`.
 */
export class SyntheticRfSourceProvider {
  constructor(options = {}) {
    this.options = options;
    this.activeSource = null;
  }

  async get() {
    this.activeSource = new SyntheticRfSource(this.options);
    return this.activeSource;
  }
}
