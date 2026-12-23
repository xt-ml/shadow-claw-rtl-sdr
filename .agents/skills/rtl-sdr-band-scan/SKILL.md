---
name: rtl-sdr-band-scan
description: Scan the active RTL-SDR spectrum span for signals above the noise floor, summarize active carriers, and offer to bookmark the strongest stations.
user-invocable: true
metadata:
  allowed-tools: rtl_sdr_status rtl_sdr_spectrum rtl_sdr_scan_peaks rtl_sdr_identify_band rtl_sdr_bookmarks
---

# RTL-SDR Band Scan

1. Call `rtl_sdr_status` to check whether Live WebUSB, SigMF Replay, or Synthetic Demo mode is active.
2. Call `rtl_sdr_scan_peaks` with `thresholdDb: 12` and `maxPeaks: 8` to locate active carriers.
3. For each detected peak, call `rtl_sdr_identify_band` with the peak frequency in Hertz to label the likely service and recommended mode/bandwidth.
4. Present a concise summary table (frequency in MHz, SNR in dB, estimated bandwidth, likely service) and ask before saving any bookmarks with `rtl_sdr_bookmarks`.
