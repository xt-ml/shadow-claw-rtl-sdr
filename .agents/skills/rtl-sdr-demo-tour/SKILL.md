---
name: rtl-sdr-demo-tour
description: Launch zero-hardware Synthetic RF Demo mode and guide the user through the spectrum, waterfall, oscilloscope, and VFO features in any browser.
user-invocable: true
metadata:
  allowed-tools: rtl_sdr_demo rtl_sdr_tune rtl_sdr_set_mode rtl_sdr_scan_peaks
---

# RTL-SDR Zero-Hardware Demo Tour

1. Start the built-in Synthetic RF Demo source via `rtl_sdr_demo` (`action: "start"`) or ask the user to click **Start Demo Signal** in the Source drawer.
2. Highlight the built-in stations: FM Broadcast (`100.000 MHz`), Aviation AM (`121.500 MHz`), 2m Amateur (`146.520 MHz`), and NOAA Weather (`162.550 MHz`).
3. Guide the user through zooming/panning the synchronized Spectrum and Waterfall, switching to the CubeHelix palette, dragging a VFO passband handle, and opening the Oscilloscope constellation/waveform views.
4. Call `rtl_sdr_scan_peaks` and `rtl_sdr_identify_band` to showcase closed-loop Agentic SDR analysis.
