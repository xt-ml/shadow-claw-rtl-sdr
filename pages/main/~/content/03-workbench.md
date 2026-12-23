---
title: "Workbench Guide"
created: "1970-01-01T00:00:00Z"
updated: "1970-01-01T00:00:00Z"
slug: "workbench"
---

## Workbench

Open the [RTL-SDR WebUSB Workbench](/main/rtl-sdr/) and either connect a compatible RTL2832U device or start the built-in Synthetic RF Demo signal.

### Connect or Start Demo Signal

- Click **Connect and receive**, then select the dongle in Chromium's device chooser. WebUSB permissions cannot be opened automatically during page load.
- No hardware or non-Chromium browser? Click **Start Demo Signal** to inject deterministic simulated stations (`100.0`, `100.45`, `121.5`, `146.52`, and `162.55 MHz`) through the same demodulator, spectrum, waterfall, oscilloscope, and recorder pipeline.

### Tune and Demodulate

- Enter a center frequency in MHz, pick a tuning step (`1 kHz`–`1 MHz`), and step with `−`/`+` buttons (or drag numeric fields vertically).
- Select WBFM, NBFM, AM, USB, LSB, or CW (using canonical mode presets).
- Choose a sample rate, gain, and tuner or direct I/Q source mode.
- Fine-tune bandwidth, squelch, WBFM stereo and de-emphasis, audio volume, and mute.
- Adjust PPM frequency correction and hardware-gated bias tee (automatically disabled when disconnected), and review device metadata readouts.

### Spectrum and Waterfall

- Choose an FFT size from `512` to `8192` and adjust dB floor/ceiling with the visual gradient range bar.
- Switch between `neutral`, `cubehelix`, `warm`, and `cool` palettes.
- Zoom and pan with wheel, keyboard controls, or the touch-friendly pan slider when zoomed in; the waterfall slices in lockstep with the spectrum.
- Drag the VFO passband center handle to retune or drag the passband edges (or press `[` / `]`) to resize bandwidth.
- Move the pointer over the trace for frequency and dB readouts, export JSON spectrum snapshots, pause/resume the waterfall, or open Focus View.

The waterfall shows older frames at the top and newer frames at the bottom, shifting existing history horizontally on retune and accumulating fixed-height rows up to 64 frames.

### Oscilloscope

The oscilloscope supports:

- **Waveform**: I channel fallback unless demodulated audio is provided
- **I/Q constellation**
- **I channel**
- **Q channel**

Use **Hide Grid** or **Show Grid** to toggle 10 vertical divisions, 8 horizontal divisions, and stronger center axes. Pause/resume controls and Focus View are available, and rendering pauses automatically when the tab or drawer is hidden.

### Multi-VFOs & Bookmarks

- **Multi-VFOs**: Manage multiple VFO entries with snap steps, offsets, duplicate guards, and out-of-band badges.
- **Bookmarks**: Create, edit, search/filter, remove, and load clearly labeled sample band presets. Import and export JSON safely with `<dialog>` confirmation and local persistence.

### Agentic SDR & Operator Controls

Click **Agent Controls** next to **Reset View** to show or hide the compact **Agent Control strip**, which displays the last agent action (`aria-live="polite"`), an **Undo** button for consequential changes, and a persisted **Agent: Read-only** lock toggle that blocks mutating agent commands.

The workbench exposes 14 annotated declarative tools and 5 skills (`/rtl-sdr`, `/rtl-sdr-band-scan`, `/rtl-sdr-identify`, `/rtl-sdr-capture`, `/rtl-sdr-demo-tour`) over `BroadcastChannel("shadow-claw-rtl-sdr")`.

### Layout, Focus Views & Reset

Every drawer header and the Live Spectrum / Waterfall cards expose a drag handle:

- Drag with mouse or touch
- Use native drag-and-drop where supported
- Focus a handle and press ArrowUp or ArrowDown
- Drag near the viewport edge to auto-scroll

On desktop viewports, drag the vertical dock splitter (`280–560px`) to resize the control panel. Expand Focus View on visualizations, and use the scoped **Reset View** or **Reset Receiver Settings** confirmation dialogs when you want to restore defaults. Drawer open/closed state, card order, dock width, and receiver preferences persist in versioned `localStorage`.
