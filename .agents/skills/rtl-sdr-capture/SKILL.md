---
name: rtl-sdr-capture
description: Tune a target frequency, check signal SNR, estimate file size, and run a timed SigMF IQ capture.
user-invocable: true
metadata:
  allowed-tools: rtl_sdr_status rtl_sdr_tune rtl_sdr_scan_peaks rtl_sdr_record
---

# RTL-SDR Guided SigMF Capture

1. Confirm the target frequency and desired duration/format (`ci8`, `ci16_le`, or `cf32_le`).
2. Call `rtl_sdr_tune` (if needed) and `rtl_sdr_scan_peaks` to verify signal presence above the noise floor.
3. Call `rtl_sdr_record` with `action: "estimate"` to report the expected file size in bytes/MiB before capturing.
4. Only after user confirmation, call `rtl_sdr_record` with `action: "start"` (or remind the user that File System Access streaming is preferred for large captures).
