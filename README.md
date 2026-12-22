# 📻 [ShadowClaw RTL-SDR](https://xt-ml.github.io/shadow-claw-rtl-sdr/)

[![ShadowClaw](https://img.shields.io/badge/Github-xt--ml%2Fshadow--claw-red.svg)](https://github.com/xt-ml/shadow-claw)
[![ShadowClaw RTL-SDR](https://img.shields.io/badge/Github-xt--ml%2Fshadow--claw--rtl--sdr-green.svg)](https://github.com/xt-ml/shadow-claw-rtl-sdr)
[![Ask DeepWiki](https://img.shields.io/badge/DeepWiki-xt--ml%2Fshadow--claw--rtl--sdr-blue.svg)](https://deepwiki.com/xt-ml/shadow-claw-rtl-sdr)

**[ShadowClaw RTL-SDR](https://xt-ml.github.io/shadow-claw-rtl-sdr/)** is a mobile-first, in-browser software-defined radio workbench built with [ShadowClaw](https://github.com/xt-ml/shadow-claw). It connects RTL2832U-compatible WebUSB dongles directly from Chromium, tunes and demodulates radio signals, records SigMF I/Q captures, and replays captures through the same receiver pipeline.

[![ShadowClaw RTL-SDR Screenshot](pages/resources/assets/screenshots/shadow-claw-rtl-sdr-1460x989.png)](https://xt-ml.github.io/shadow-claw-rtl-sdr/main/rtl-sdr/)

## Overview

- **Direct WebUSB Reception**: User-activated RTL-SDR connection through `@jtarrio/webrtlsdr`.
- **Live Demodulation**: WBFM, NBFM, AM, USB, LSB, and CW through `@jtarrio/signals`.
- **Live Spectrum**: FFT trace with center-relative bin mapping, dB grid lines, peak readout, and a worker-backed spectrum fallback.
- **Waterfall History**: Fixed-size 64-frame rolling waterfall with bounded 10 FPS rendering and no per-frame growing canvas history.
- **Oscilloscope**: Waveform, I/Q constellation, I channel, and Q channel views with decimated 2048-point drawing, grid, pause, and hidden-drawer lifecycle cleanup.
- **Tuning & VFOs**: Frequency entry, sample-rate/gain/source controls, PPM correction, bias tee, direct I/Q sampling, and immutable VFO state.
- **SigMF Recording**: Timed or manual ci8, ci16_le, and cf32_le I/Q capture with paired `.sigmf-data` / `.sigmf-meta` downloads.
- **SigMF Replay**: Load recorded metadata and I/Q data, pace replay by capture sample rate, feed the demodulator and visualizers, and stop cleanly at EOF.
- **Bookmarks**: Create, tune, remove, and persist local frequency bookmarks.
- **Responsive Workbench**: Mobile stacked layout, desktop split layout, collapsible drawers, 44px coarse-pointer targets, and localStorage drawer/card order persistence.
- **Accessible Interaction**: Native summaries, live status regions, canvas textual readouts, visible focus, keyboard reorder controls, and 10/8 oscilloscope grid divisions.
- **Reusable Plain-JavaScript Components**: Namespaced Custom Elements and pure helper modules with node:test coverage.

## Workbench Components

| Element                                 | Purpose                                                                            |
| --------------------------------------- | ---------------------------------------------------------------------------------- |
| `<shadow-claw-rtl-sdr-workbench>`       | Owns radio lifecycle, receiver commands, replay source, and component coordination |
| `<shadow-claw-rtl-sdr-source>`          | Connect/stop controls and WebUSB source state                                      |
| `<shadow-claw-rtl-sdr-tuner>`           | Frequency entry and tuning events                                                  |
| `<shadow-claw-rtl-sdr-mode>`            | Demodulation, sample rate, gain, source, volume, PPM, and bias tee                 |
| `<shadow-claw-rtl-sdr-status>`          | Accessible receiver status and event log                                           |
| `<shadow-claw-rtl-sdr-spectrum>`        | Live FFT spectrum and cursor readout                                               |
| `<shadow-claw-rtl-sdr-waterfall>`       | Rolling frequency-history waterfall                                                |
| `<shadow-claw-rtl-sdr-oscilloscope>`    | Waveform, I/Q constellation, I, and Q visualizations                               |
| `<shadow-claw-rtl-sdr-vfo>`             | Multiple VFO state and controls                                                    |
| `<shadow-claw-rtl-sdr-recorder>`        | SigMF timed/manual capture                                                         |
| `<shadow-claw-rtl-sdr-replay-panel>`    | SigMF replay metadata/data loading and playback                                    |
| `<shadow-claw-rtl-sdr-bookmarks-panel>` | Persistent local frequency bookmarks                                               |
| `<shadow-claw-rtl-sdr-rds-panel>`       | RDS status surface, currently not connected to a live decoder                      |
| `<shadow-claw-rtl-sdr-adsb-panel>`      | ADS-B result surface, currently not connected to a live decoder                    |

The compatibility element `<shadow-claw-rtl-sdr-control-panel>` remains available and renders the workbench for existing embeds.

## Browser and Hardware Requirements

- Chromium-based browser: Chrome, Edge, Opera, or Samsung Internet
- Desktop or Android WebUSB support
- HTTPS or `localhost`
- Compatible RTL2832U-based RTL-SDR hardware
- A direct user activation for the WebUSB device chooser

Firefox and Safari do not provide the WebUSB API required by this workbench.

## Live Signal Flow

```text
RTL-SDR / SigMF replay
        │
        ▼
Composite Receiver
  ├── Demodulator ──> Web Audio
  ├── Oscilloscope I/Q receiver
  ├── Spectrum / FFT receiver
  └── Optional SigMF recorder
```

Replay and live hardware feed the same composite receiver. Replay reads are paced at the capture sample rate and stop at EOF.

## Documentation

| Topic              | Source                                                             | Live Site                                                                                    |
| ------------------ | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| Workbench          | [pages/main/rtl-sdr.html](pages/main/rtl-sdr.html)                 | [main/rtl-sdr/](https://xt-ml.github.io/shadow-claw-rtl-sdr/main/rtl-sdr/)                   |
| Architecture       | [01-architecture.md](pages/main/~/content/02-architecture.md)      | [main/architecture/](https://xt-ml.github.io/shadow-claw-rtl-sdr/main/architecture/)         |
| Workbench Guide    | [workbench.md](pages/main/~/content/03-workbench.md)               | [main/workbench/](https://xt-ml.github.io/shadow-claw-rtl-sdr/main/workbench/)               |
| Recording & Replay | [recording-replay.md](pages/main/~/content/04-recording-replay.md) | [main/recording-replay/](https://xt-ml.github.io/shadow-claw-rtl-sdr/main/recording-replay/) |
| Troubleshooting    | [troubleshooting.md](pages/main/~/content/05-troubleshooting.md)   | [main/troubleshooting/](https://xt-ml.github.io/shadow-claw-rtl-sdr/main/troubleshooting/)   |
| Attribution        | [attribution.md](pages/main/~/content/06-attribution.md)           | [main/attribution/](https://xt-ml.github.io/shadow-claw-rtl-sdr/main/attribution/)           |

## Local Development

```bash
npm install
npm run dev
```

The local preview normally uses `http://127.0.0.1:8888`. Localhost is the supported WebUSB development origin.

## Validation

```bash
npm test
npm run build
```

Tests cover receiver mocks, I/Q scope decimation, Spectrum bin mapping, replay metadata and block decoding, VFO state, SigMF encoding, radio command ordering, bookmarks, RDS/ADS-B state, responsive layout, namespaces, PWA assets, and public discovery resources.

## License

MIT.
