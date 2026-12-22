import { computeIqSpectrum } from "./shadow-claw-rtl-sdr-fft.js";

addEventListener("message", (event) => {
  const { i, q, fftSize, centerFrequency, sampleRate } = event.data || {};
  if (!(i instanceof Float32Array) || !(q instanceof Float32Array)) return;
  const spectrum = computeIqSpectrum(i, q, fftSize);
  postMessage(
    {
      spectrum,
      centerFrequency,
      sampleRate,
    },
    [spectrum.buffer],
  );
});
