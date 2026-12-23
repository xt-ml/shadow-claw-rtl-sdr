# 📻 [ShadowClaw RTL-SDR](https://xt-ml.github.io/shadow-claw-rtl-sdr/)

[![ShadowClaw](https://img.shields.io/badge/Github-xt--ml%2Fshadow--claw-red.svg)](https://github.com/xt-ml/shadow-claw)
[![ShadowClaw RTL-SDR](https://img.shields.io/badge/Github-xt--ml%2Fshadow--claw--rtl--sdr-green.svg)](https://github.com/xt-ml/shadow-claw-rtl-sdr)
[![Ask DeepWiki](https://img.shields.io/badge/DeepWiki-xt--ml%2Fshadow--claw--rtl--sdr-blue.svg)](https://deepwiki.com/xt-ml/shadow-claw-rtl-sdr)

**[ShadowClaw RTL-SDR](https://xt-ml.github.io/shadow-claw-rtl-sdr/)** is a mobile-first, in-browser software-defined radio workbench built with [ShadowClaw](https://github.com/xt-ml/shadow-claw). It connects RTL2832U-compatible WebUSB dongles directly from Chromium, tunes and demodulates radio signals, records SigMF I/Q captures, and replays captures through the same receiver pipeline.

[![ShadowClaw RTL-SDR Screenshot](pages/resources/assets/screenshots/shadow-claw-rtl-sdr-1460x989.png)](https://xt-ml.github.io/shadow-claw-rtl-sdr/main/rtl-sdr/)

## Overview

- **Direct WebUSB Reception**: User-activated RTL-SDR connection through `@jtarrio/webrtlsdr`.
- **Live Demodulation**: WBFM, NBFM, AM, USB, LSB, and CW through `@jtarrio/signals`.
- **Live Spectrum**: FFT trace with adjustable FFT size (512–8192), dB floor/ceiling with gradient range bar, neutral/CubeHelix/warm/cool palettes, zoom/pan/wheel/keyboard navigation with pan slider, draggable VFO passband center & bandwidth handles, frequency ticks, JSON snapshot export, focus view, and a worker-backed spectrum fallback.
- **Waterfall History**: Fixed-size 64-frame rolling waterfall with frequency-shifted horizontal scrolling on retune, synchronized zoom/pan slicing, single-`ImageData` upload, DPR capped at 1, reduced-motion cadence, and pause/resume controls.
- **Oscilloscope**: Waveform, I/Q constellation, I channel, and Q channel views with decimated 2048-point drawing, grid, pause, focus view, visibility-change pause, and hidden-drawer lifecycle cleanup.
- **Zero-Hardware Demo Signal**: Built-in deterministic **Synthetic RF Demo** source (`100.0`, `100.45`, `121.5`, `146.52`, `162.55 MHz`) that feeds the full receiver pipeline without WebUSB or a dongle.
- **Agentic SDR**: `BroadcastChannel("shadow-claw-rtl-sdr")` RPC bridge, pure-JS signal analysis (noise floor, peak/SNR/bandwidth detection, RF band-plan lookup), 14 annotated WebMCP/agent tools, 5 declarative skills (`/rtl-sdr`, `/rtl-sdr-band-scan`, `/rtl-sdr-identify`, `/rtl-sdr-capture`, `/rtl-sdr-demo-tour`), and an operator-in-the-loop **Agent Control strip** with **Undo** and persisted **Agent: Read-only** lock toggle.
- **Tuning & VFOs**: Frequency entry with tuning step selector (`1 kHz`–`1 MHz`) and `−`/`+` buttons, sample-rate/gain/source/bandwidth/squelch/WBFM stereo & de-emphasis/mute controls, PPM correction, bias tee, direct I/Q sampling, device metadata readout, and immutable multi-VFO state with snap steps, offsets, duplicate guard, and out-of-band badges.
- **SigMF Recording**: Timed or manual `ci8`, `ci16_le`, and `cf32_le` I/Q capture with `CaptureController` buffer isolation, bounded queue backpressure, File System Access API streaming (with Blob download fallback), progress bar, abort on retune/stop/disconnect, and paired `.sigmf-data` / `.sigmf-meta` metadata including gain, PPM, and source.
- **SigMF Replay**: Load recorded metadata and I/Q data, seek/pause/resume/speed (`0.5×`–`2×`), pace replay by capture sample rate, feed the demodulator and visualizers, and stop cleanly at EOF.
- **Bookmarks**: Create, edit, search/filter, remove, load clearly labeled sample band presets, safely import/export JSON with `<dialog>` confirmation, keyboard navigation, and persist locally.
- **Responsive Workbench**: Mobile stacked layout, desktop split layout with resizable persisted dock splitter (`280–560px`), collapsible drawers, focus/fullscreen views, scoped Reset View / Reset Receiver Settings dialogs, 44px coarse-pointer targets, and versioned localStorage persistence.
- **Agent & WebMCP Tools**: 14 annotated declarative tools (`rtl_sdr_status`, `rtl_sdr_spectrum`, `rtl_sdr_scan_peaks`, `rtl_sdr_identify_band`, `rtl_sdr_connect`, `rtl_sdr_demo`, `rtl_sdr_tune`, `rtl_sdr_set_mode`, `rtl_sdr_set_gain`, `rtl_sdr_stop`, `rtl_sdr_vfo`, `rtl_sdr_bookmarks`, `rtl_sdr_record`, `rtl_sdr_undo`) plus 5 skills under `.agents/skills/`.
- **Accessible Interaction**: Native summaries, live status regions, canvas textual readouts, visible focus, keyboard reorder controls, and 10/8 oscilloscope grid divisions.
- **Reusable Plain-JavaScript Components**: Namespaced Custom Elements and pure helper modules with node:test coverage.

## Workbench Components

| Element                                 | Purpose                                                                                                                                                         |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<shadow-claw-rtl-sdr-workbench>`       | Owns radio lifecycle, receiver commands, replay/demo sources, Agent Control strip (Undo, Read-only lock), `BroadcastChannel` bridge, and component coordination |
| `<shadow-claw-rtl-sdr-source>`          | Connect/stop controls, WebUSB source state, and Synthetic RF Demo signal toggle                                                                                 |
| `<shadow-claw-rtl-sdr-tuner>`           | Frequency entry and tuning events                                                                                                                               |
| `<shadow-claw-rtl-sdr-mode>`            | Demodulation, sample rate, gain, source, volume, PPM, and bias tee                                                                                              |
| `<shadow-claw-rtl-sdr-status>`          | Accessible receiver status and event log                                                                                                                        |
| `<shadow-claw-rtl-sdr-spectrum>`        | Live FFT spectrum and cursor readout                                                                                                                            |
| `<shadow-claw-rtl-sdr-waterfall>`       | Rolling frequency-history waterfall                                                                                                                             |
| `<shadow-claw-rtl-sdr-oscilloscope>`    | Waveform, I/Q constellation, I, and Q visualizations                                                                                                            |
| `<shadow-claw-rtl-sdr-vfo>`             | Multiple VFO state and controls                                                                                                                                 |
| `<shadow-claw-rtl-sdr-recorder>`        | SigMF timed/manual capture                                                                                                                                      |
| `<shadow-claw-rtl-sdr-replay-panel>`    | SigMF replay metadata/data loading and playback                                                                                                                 |
| `<shadow-claw-rtl-sdr-bookmarks-panel>` | Persistent local frequency bookmarks                                                                                                                            |
| `<shadow-claw-rtl-sdr-rds-panel>`       | RDS status surface, currently not connected to a live decoder                                                                                                   |
| `<shadow-claw-rtl-sdr-adsb-panel>`      | ADS-B result surface, currently not connected to a live decoder                                                                                                 |

The compatibility element `<shadow-claw-rtl-sdr-control-panel>` remains available and renders the workbench for existing embeds.

## Browser and Hardware Requirements

For live RTL2832U reception:

- Chromium-based browser: Chrome, Edge, Opera, or Samsung Internet
- Desktop or Android WebUSB support
- HTTPS or `localhost`
- Compatible RTL2832U-based RTL-SDR hardware
- A direct user activation for the WebUSB device chooser

Firefox and Safari do not provide the WebUSB API required for live dongle access. The built-in **Synthetic RF Demo** mode runs on any modern browser without hardware or WebUSB.

## Live Signal Flow

```text
RTL-SDR / Synthetic RF Demo / SigMF replay
        │
        ▼
Composite Receiver                       BroadcastChannel("shadow-claw-rtl-sdr")
  ├── Demodulator ──> Web Audio               ▲
  ├── Oscilloscope I/Q receiver               │
  ├── Spectrum / FFT receiver            Agentic SDR tools & skills
  └── Optional SigMF recorder            (Undo & Read-only lock enforced)
```

Live hardware, the Synthetic RF Demo source, and SigMF replay all feed the same composite receiver. Replay reads are paced at the capture sample rate and stop cleanly at EOF.

## Documentation

| Topic              | Source                                                                | Live Site                                                                                    |
| ------------------ | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Workbench          | [pages/main/rtl-sdr.html](pages/main/rtl-sdr.html)                    | [main/rtl-sdr/](https://xt-ml.github.io/shadow-claw-rtl-sdr/main/rtl-sdr/)                   |
| Architecture       | [02-architecture.md](pages/main/~/content/02-architecture.md)         | [main/architecture/](https://xt-ml.github.io/shadow-claw-rtl-sdr/main/architecture/)         |
| Workbench Guide    | [03-workbench.md](pages/main/~/content/03-workbench.md)               | [main/workbench/](https://xt-ml.github.io/shadow-claw-rtl-sdr/main/workbench/)               |
| Recording & Replay | [04-recording-replay.md](pages/main/~/content/04-recording-replay.md) | [main/recording-replay/](https://xt-ml.github.io/shadow-claw-rtl-sdr/main/recording-replay/) |
| Troubleshooting    | [05-troubleshooting.md](pages/main/~/content/05-troubleshooting.md)   | [main/troubleshooting/](https://xt-ml.github.io/shadow-claw-rtl-sdr/main/troubleshooting/)   |
| Attribution        | [06-attribution.md](pages/main/~/content/06-attribution.md)           | [main/attribution/](https://xt-ml.github.io/shadow-claw-rtl-sdr/main/attribution/)           |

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
