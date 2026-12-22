---
title: "Architecture & Signal Pipeline"
created: "1970-01-01T00:00:00Z"
updated: "1970-01-01T00:00:00Z"
slug: "architecture"
---

## Architecture

ShadowClaw RTL-SDR uses plain JavaScript, JSDoc, Web Components, the maintained RTL-SDR libraries, and test-first pure helpers.

### Component Layers

1. **Live Hardware and Replay Source**
   - `RtlProvider` provides RTL2832U WebUSB samples.
   - `SigMfReplaySourceProvider` provides paced I/Q samples from loaded SigMF files.
   - The workbench may replace the radio source without replacing the visualizers or demodulator.

2. **Composite Receiver**
   - `CompositeReceiver` sends every I/Q block to demodulation, scope, spectrum, and recording receivers.
   - Replay and live hardware feed the same downstream components.

3. **Demodulation and Audio**
   - `@jtarrio/signals` provides WBFM, NBFM, AM, USB, LSB, and CW demodulation.
   - The ShadowClaw RTL-SDR player queues Web Audio buffers and can stop them explicitly at replay EOF or manual stop.

4. **Spectrum and Scope**
   - Spectrum I/Q ring buffers feed the 2048-bin FFT path.
   - FFT work is offloaded to a worker when available, with the library Spectrum fallback.
   - The scope receives I/Q blocks and supports waveform, I, Q, and I/Q constellation views.
   - Scope points are decimated to a bounded 2048-point canvas path.

5. **Recording and Replay**
   - Recording encodes ci8, ci16_le, and cf32_le blocks.
   - Replay decodes the same formats and dispatches paced I/Q blocks.
   - The replay source serializes reads and stops cleanly at EOF.

6. **Mobile Workbench**
   - `<shadow-claw-rtl-sdr-workbench>` owns radio state and component coordination.
   - Source, tuner, mode, status, VFO, recorder, replay, bookmarks, RDS, and ADS-B are separate namespaced elements.
   - Cards and drawers support localStorage order and open/closed state.

## Performance Boundaries

- Spectrum delivery is capped independently from waterfall history.
- Waterfall history is bounded to 64 frames.
- The waterfall draws 64 target rows, never stretching 3–20 frames across the full canvas.
- FFT canvas work is worker-assisted.
- Hidden oscilloscopes and waterfalls stop idle rendering.
- Replay reads are paced by capture sample rate to avoid fast-forwarding a recording.

## Browser Constraints

WebUSB is unavailable to Firefox and Safari. Chromium must be served over HTTPS or localhost. The browser device chooser appears only after direct user activation.
