---
title: "Recording & Replay"
created: "1970-01-01T00:00:00Z"
updated: "1970-01-01T00:00:00Z"
slug: "recording-replay"
---

## SigMF Recording

The recorder captures raw interleaved I/Q samples before demodulation.

Supported formats:

- `ci8`
- `ci16_le`
- `cf32_le`

Capture metadata is written as a paired SigMF `.sigmf-meta` file. Download the matching `.sigmf-data` and `.sigmf-meta` files and keep identical base names.

Metadata includes center frequency, sample rate, capture time, gain, PPM, source mode, and the SigMF datatype.

## Replay

Load both files in the **SigMF Replay** panel:

1. Choose the `.sigmf-data` file.
2. Choose the matching `.sigmf-meta` file.
3. Click **Load replay**.
4. Click **Play replay**.
5. Use **Stop replay** to stop playback and queued audio immediately.

Replay uses the metadata sample rate and center frequency. It decodes I/Q blocks and sends them through the same Composite Receiver used by live reception:

- Demodulator and Web Audio
- Oscilloscope
- Spectrum and waterfall
- Optional recorder

Replay reads are paced to real capture time and stop cleanly at EOF.
