---
title: "Troubleshooting"
created: "1970-01-01T00:00:00Z"
updated: "1970-01-01T00:00:00Z"
slug: "troubleshooting"
---

## No RTL-SDR Hardware or Non-Chromium Browser

- Live dongle access requires WebUSB in Chrome, Edge, Opera, or Samsung Internet.
- Without hardware (or in Firefox/Safari), click **Start Demo Signal** to run the deterministic **Synthetic RF Demo** source through the full demodulator, spectrum, waterfall, oscilloscope, and Agentic SDR pipeline.

## WebUSB Device Does Not Appear

- Use Chrome, Edge, Opera, or Samsung Internet.
- Serve the site over HTTPS or `localhost`.
- Click **Connect and receive** from a direct user activation.
- Confirm the RTL-SDR is not occupied by native software.
- Reconnect the USB dongle and retry.

## Audio Does Not Play

- Confirm the browser user gesture unlocked Web Audio.
- Check the volume control and confirm mute is disabled.
- If `AudioContext` is unavailable or suspended by browser policy, visualizers continue operating with graceful degradation.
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

## Agent Commands Blocked or Ignored

- Confirm the **Agent: Read-only** toggle in the Agent Control strip is unlocked if you want an agent to tune, change modes, or start demo/recording actions.
- Keep the workbench tab open so it can listen on `BroadcastChannel("shadow-claw-rtl-sdr")`.
- Use **Undo** in the Agent Control strip (or `rtl_sdr_undo`) to revert the last consequential agent action.
- Note that `rtl_sdr_connect` intentionally returns a user-gesture notice rather than bypassing Chromium's WebUSB permission prompt.

## RDS or ADS-B Displays Not Connected

RDS and ADS-B panels are currently state/panel surfaces, not live decoder integrations. They explicitly report `Decoder not connected — unfinished` until worker decoders receive I/Q data.
