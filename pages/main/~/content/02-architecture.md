---
title: "Architecture & Signal Pipeline"
created: "1970-01-01T00:00:00Z"
updated: "1970-01-01T00:00:00Z"
slug: "architecture"
---

## Architecture

ShadowClaw RTL-SDR uses plain JavaScript, JSDoc, Web Components, the maintained RTL-SDR libraries, and test-first pure helpers.

### Component Layers

1. **Live Hardware, Synthetic Demo, and Replay Source**
   - `RtlProvider` provides RTL2832U WebUSB samples.
   - `SyntheticRfSourceProvider` provides deterministic multi-station RF samples without hardware or WebUSB.
   - `SigMfReplaySourceProvider` provides paced I/Q samples from loaded SigMF files.
   - The workbench may replace the radio source without replacing the visualizers or demodulator.

2. **Composite Receiver**
   - `CompositeReceiver` sends every I/Q block to demodulation, scope, spectrum, and recording receivers.
   - Replay and live hardware feed the same downstream components.

3. **Demodulation and Audio**
   - `@jtarrio/signals` provides WBFM, NBFM, AM, USB, LSB, and CW demodulation.
   - The ShadowClaw RTL-SDR player queues Web Audio buffers and can stop them explicitly at replay EOF or manual stop.

4. **Spectrum, Waterfall, and Scope**
   - Spectrum I/Q ring buffers feed configurable `512–8192` FFT sizes with neutral, CubeHelix, warm, and cool palettes.
   - Spectrum and waterfall stay synchronized on zoom and pan slicing, expose draggable VFO passband center and bandwidth handles, and shift waterfall history horizontally on retune.
   - FFT work is offloaded to a worker when available, with the library Spectrum fallback.
   - The scope receives I/Q blocks and supports waveform, I, Q, and I/Q constellation views.
   - Scope points are decimated to a bounded 2048-point canvas path.

5. **Recording and Replay**
   - `CaptureController` isolates I/Q buffer copies, applies bounded queue backpressure, encodes `ci8`, `ci16_le`, and `cf32_le` blocks, and streams via File System Access API with Blob download fallback.
   - Replay decodes the same formats, dispatches paced I/Q blocks, supports seek/pause/resume/speed (`0.5×`–`2×`), serializes reads, and stops cleanly at EOF.

6. **Mobile Workbench & Operator Controls**
   - `<shadow-claw-rtl-sdr-workbench>` owns radio state, the operator Agent Control strip (live status, Undo, Read-only lock), and component coordination.
   - Source, tuner, mode, status, VFO, recorder, replay, bookmarks, RDS, and ADS-B are separate namespaced elements.
   - Cards, drawers, and the resizable desktop dock splitter (`280–560px`) support localStorage persistence, focus views, and scoped reset dialogs.

## Performance Boundaries

- Spectrum delivery is capped independently from waterfall history.
- Waterfall history is bounded to 64 frames.
- The waterfall draws 64 target rows, never stretching 3–20 frames across the full canvas.
- FFT canvas work is worker-assisted.
- Hidden oscilloscopes and waterfalls stop idle rendering.
- Waterfall updates pack the entire frame into one `ImageData` buffer and upload once per draw with DPR capped at 1.
- Replay reads are paced by capture sample rate to avoid fast-forwarding a recording.

## Pinned Dependency APIs

### `@jtarrio/webrtlsdr@3.0.6`

- `Radio(provider, receiver, { buffersPerSecond })`: manages lifecycle (`ready()`, `start()`, `stop()`, `isPlaying()`), tuning/hardware commands (`setFrequency(hz)`, `setSampleRate(hz)`, `setGain(dB | null)`, `setFrequencyCorrection(ppm)`, `enableBiasTee(bool)`, `setDirectSamplingMethod(method)`), getters (`getGain()`, `getFrequencyCorrection()`, `getDirectSamplingMethod()`), and emits `"radio"` events (`started`, `stopped`, `error`).
- `RtlProvider`: WebUSB-backed RTL2832U source provider (must only be started inside a user gesture).
- `DirectSampling`: enum exposing `Off`, `I`, and `Q`.

### `@jtarrio/signals@0.10.0`

- `CompositeReceiver.of(...receivers)`: fans each I/Q sample block out to demodulator, scope, spectrum, and recorder receivers.
- `Demodulator({ player })`: supports `setMode(config)` (`WBFM`, `NBFM`, `AM`, `USB`, `LSB`, `CW`), `setVolume(0..1)`, and `stopPlayback()`.
- `Spectrum(fftSize)`: ring-buffered FFT analyzer with `setSampleRate(hz)`, `receiveSamples(block)`, and `getSpectrum(outFloat32Array)`.

## Browser Constraints

WebUSB is unavailable to Firefox and Safari. Chromium must be served over HTTPS or localhost. The browser device chooser appears only after direct user activation. The built-in **Synthetic RF Demo** source runs on any modern browser without hardware or WebUSB.

## Agentic SDR Layer

- `shadow-claw-rtl-sdr-synthetic-source.js`: deterministic multi-station RF signal generator (`100.0`, `100.45`, `121.5`, `146.52`, `162.55 MHz`) implementing `SignalSource`/`SignalSourceProvider`.
- `shadow-claw-rtl-sdr-signal-analysis.js`: median noise-floor estimator, peak/SNR/occupied-bandwidth detector, and RF band-plan lookup.
- `shadow-claw-rtl-sdr-agent-bridge.js`: `BroadcastChannel("shadow-claw-rtl-sdr")` RPC bridge with timeout/offline degradation and operator **Read-only for Agent** lock enforcement.
- Operator control strip in `<shadow-claw-rtl-sdr-workbench>` exposes last agent action (`aria-live="polite"`), **Undo**, and persisted **Agent: Read-only** lock.
