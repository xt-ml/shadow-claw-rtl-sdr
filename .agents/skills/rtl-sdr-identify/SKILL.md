---
name: rtl-sdr-identify
description: Identify the radio service and recommended demodulation settings for the current RTL-SDR frequency.
user-invocable: true
metadata:
  allowed-tools: rtl_sdr_status rtl_sdr_identify_band rtl_sdr_set_mode rtl_sdr_undo
---

# RTL-SDR Signal Identification

1. Call `rtl_sdr_status` to get the current center frequency and demodulation mode.
2. Call `rtl_sdr_identify_band` on that frequency.
3. Explain the likely radio service, recommended mode, bandwidth, and any legal or decoder-status caveats (note that live RDS and ADS-B decoders remain gated).
4. Offer to switch modes via `rtl_sdr_set_mode` (noting the operator can press **Undo** or call `rtl_sdr_undo` to revert).
