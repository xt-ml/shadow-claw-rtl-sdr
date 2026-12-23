---
name: rtl-sdr
description: Inspect, configure, analyze, bookmark, demo, and guide WebUSB RTL-SDR reception and SigMF recording workflows safely.
user-invocable: true
metadata:
  allowed-tools: rtl_sdr_status rtl_sdr_spectrum rtl_sdr_scan_peaks rtl_sdr_identify_band rtl_sdr_connect rtl_sdr_demo rtl_sdr_tune rtl_sdr_set_mode rtl_sdr_set_gain rtl_sdr_stop rtl_sdr_vfo rtl_sdr_bookmarks rtl_sdr_record rtl_sdr_undo
---

# ShadowClaw RTL-SDR Skill

Use these tools to operate the **Agentic SDR** workbench via the `BroadcastChannel("shadow-claw-rtl-sdr")` bridge (with graceful offline/headless fallbacks).

## Safety & Operator Control

- **WebUSB requires a user gesture:** Never bypass the browser chooser. `rtl_sdr_connect` returns instructions directing the user to click **Connect and receive** in the Source drawer.
- **Zero-hardware Demo mode:** Use `rtl_sdr_demo` or click **Start Demo Signal** to test every visualizer and agent tool in any browser without hardware.
- **Read-only Agent lock & Undo:** If the operator enables **Agent: Read-only**, consequential commands return `{ ok: false, locked: true }`. Any consequential change can be reverted via `rtl_sdr_undo` or the **Undo** button.
- **Unfinished live decoders:** Live 57 kHz RDS and 1090 MHz ADS-B decoding remain gated (`ENABLE_RDS_ADSB_DECODERS = false`) and disclose "Decoder not connected — unfinished".

## Companion Skills

- `/rtl-sdr-band-scan` — scan active carriers and identify services
- `/rtl-sdr-identify` — inspect current frequency and recommend mode/bandwidth
- `/rtl-sdr-capture` — estimate size and guide timed SigMF recording
- `/rtl-sdr-demo-tour` — launch zero-hardware Synthetic RF Demo walkthrough

## Available Tools (14)

| Tool                    | Read-Only | Consequential | Purpose                                                                               |
| ----------------------- | --------- | ------------- | ------------------------------------------------------------------------------------- |
| `rtl_sdr_status`        | Yes       | No            | Read receiver lifecycle state, frequency, sample rate, gain, mode, source.            |
| `rtl_sdr_spectrum`      | Yes       | No            | Read spectrum display configuration and waterfall defaults.                           |
| `rtl_sdr_scan_peaks`    | Yes       | No            | Detect peaks above the estimated noise floor (SNR + bandwidth).                       |
| `rtl_sdr_identify_band` | Yes       | No            | Match frequency to RF band plan with recommended mode/bandwidth.                      |
| `rtl_sdr_connect`       | No        | Yes           | Explain user-gesture WebUSB activation requirement.                                   |
| `rtl_sdr_demo`          | No        | Yes           | Start, stop, or inspect the Synthetic RF Demo source.                                 |
| `rtl_sdr_tune`          | No        | Yes           | Validate/tune center frequency (24–1766 MHz, in Hz).                                  |
| `rtl_sdr_set_mode`      | No        | Yes           | Set demodulation mode (`WBFM`, `NBFM`, `AM`, `USB`, `LSB`, `CW`), bandwidth, squelch. |
| `rtl_sdr_set_gain`      | No        | Yes           | Set RF gain (`0`–`50` dB or `"auto"`).                                                |
| `rtl_sdr_stop`          | No        | Yes           | Stop active reception.                                                                |
| `rtl_sdr_vfo`           | No        | No            | Validate VFO list/add/update/remove operations.                                       |
| `rtl_sdr_bookmarks`     | No        | No            | Validate bookmark list/add/remove/presets operations.                                 |
| `rtl_sdr_record`        | No        | Yes           | Estimate capture sizes and prepare manual/timed SigMF capture.                        |
| `rtl_sdr_undo`          | No        | Yes           | Revert the last consequential agent tuning/mode action.                               |
