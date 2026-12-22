---
title: "Troubleshooting"
created: "1970-01-01T00:00:00Z"
updated: "1970-01-01T00:00:00Z"
slug: "troubleshooting"
---

## WebUSB Device Does Not Appear

- Use Chrome, Edge, Opera, or Samsung Internet.
- Serve the site over HTTPS or `localhost`.
- Click **Connect and receive** from a direct user activation.
- Confirm the RTL-SDR is not occupied by native software.
- Reconnect the USB dongle and retry.

## Audio Does Not Play

- Confirm the browser user gesture unlocked Web Audio.
- Check the volume control.
- Try WBFM or WBFM stereo on a known broadcast.
- Verify the center frequency and sample rate.
- Stop and restart replay or live reception after changing the source.

## Spectrum or Oscilloscope Is Flat

- The trace may contain only the receiver noise floor.
- Tune to a carrier or known transmitting frequency.
- Raise dB contrast by selecting a narrower or stronger signal area.
- Verify sample rate and source mode.
- For replay, confirm the selected `.sigmf-data` and `.sigmf-meta` belong to the same capture.

## Replay Stops Visuals Before Audio

Replay should stop queued Web Audio and visual receivers together at EOF. If the display and audio drift, reload the replay page and reconnect the same capture pair. The replay source uses capture sample rate pacing and a serialized read lock.

## RDS or ADS-B Displays Not Connected

RDS and ADS-B panels are currently state/panel surfaces, not live decoder integrations. They explicitly report `Decoder not connected — unfinished` until worker decoders receive I/Q data.
