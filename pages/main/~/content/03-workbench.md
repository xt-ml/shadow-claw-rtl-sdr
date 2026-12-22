---
title: "Workbench Guide"
created: "1970-01-01T00:00:00Z"
updated: "1970-01-01T00:00:00Z"
slug: "workbench"
---

## Workbench

Open the [RTL-SDR WebUSB Workbench](/main/rtl-sdr/) and connect a compatible RTL2832U device.

### Connect

Click **Connect and receive**, then select the dongle in Chromium's device chooser. WebUSB permissions cannot be opened automatically during page load.

### Tune and Demodulate

- Enter a center frequency in MHz.
- Select WBFM, NBFM, AM, USB, LSB, or CW.
- Choose a sample rate and gain.
- Use tuner or direct I/Q source modes.
- Adjust PPM, bias tee, volume, and future direct hardware settings.

### Spectrum and Waterfall

The live spectrum uses dB grid lines from 0 dB through -100 dB. Move the pointer over the trace for frequency and dB readouts.

The waterfall represents older frames at the top and newer frames at the bottom. The first partial history accumulates fixed-height rows until all 64 frame positions are available.

### Oscilloscope

The oscilloscope supports:

- **Waveform**: I channel fallback unless demodulated audio is provided
- **I/Q constellation**
- **I channel**
- **Q channel**

Use **Hide Grid** or **Show Grid** to toggle 10 vertical divisions, 8 horizontal divisions, and stronger center axes.

### Reordering Cards

Every drawer header and the Live Spectrum / Waterfall cards expose a drag handle:

- Drag with mouse or touch
- Use native drag-and-drop where supported
- Focus a handle and press ArrowUp or ArrowDown
- Drag near the viewport edge to auto-scroll

The drawer open/closed state and card order persist in localStorage.
