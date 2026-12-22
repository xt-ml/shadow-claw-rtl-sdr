import {
  BaseElement,
  defineElement,
} from "shadow-claw/components/shadow-claw-element";
import {
  parseSigMfMetadata,
  replayDuration,
} from "./shadow-claw-rtl-sdr-replay.js";

export class ShadowClawRtlSdrReplayPanel extends BaseElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }

  connectedCallback() {
    this.render();
  }

  render() {
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; container-type: inline-size; }
        h3 { margin: var(--rtl-sdr-h3-margin, 0); }
        .replay { display: grid; gap: .55rem; }
        input, button {
          min-height: 44px; border: 1px solid var(--shadow-claw-border-color, #3b494a);
          border-radius: var(--shadow-claw-radius-s, 6px); background: var(--shadow-claw-bg-primary, #0c1213);
          color: var(--shadow-claw-text-primary, #dfe4e4); padding: .55rem .65rem;
        }
        button { cursor: pointer; }
        button:focus-visible, input:focus-visible {
          outline: 2px solid var(--shadow-claw-accent-primary, #bcc2c2); outline-offset: 2px;
        }
        .replay__status { min-height: 44px; color: var(--shadow-claw-text-secondary, #94a3b8); font: .72rem/1.45 var(--shadow-claw-font-mono, monospace); }
      </style>
      <section class="replay" aria-labelledby="replay-title">
        <h3 id="replay-title">SigMF Replay</h3>
        <input id="replay-data" type="file" accept=".sigmf-data,application/octet-stream" aria-label="SigMF data file">
        <input id="replay-meta" type="file" accept=".sigmf-meta,application/json" aria-label="SigMF metadata file">
        <button id="replay-load" type="button">Load replay</button>
        <button id="replay-play" type="button" disabled>Play replay</button>
        <button id="replay-stop" type="button" disabled>Stop replay</button>
        <div class="replay__status" id="replay-status" role="status" aria-live="polite">No replay loaded</div>
      </section>
    `;
    this.shadowRoot
      .getElementById("replay-load")
      .addEventListener("click", () => this.load());
    this.shadowRoot
      .getElementById("replay-play")
      .addEventListener("click", () => {
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-replay-start", {
            bubbles: true,
            composed: true,
          }),
        );
      });
    this.shadowRoot
      .getElementById("replay-stop")
      .addEventListener("click", () => {
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-replay-stop", {
            bubbles: true,
            composed: true,
          }),
        );
      });
  }

  setPlaying(playing) {
    const play = this.shadowRoot?.getElementById("replay-play");
    const stop = this.shadowRoot?.getElementById("replay-stop");
    if (play) play.disabled = playing || !this._detail;
    if (stop) stop.disabled = !playing;
  }

  setStatus(message) {
    const status = this.shadowRoot?.getElementById("replay-status");
    if (status) status.textContent = message;
  }

  setProgress(sampleOffset, sampleCount) {
    if (!sampleCount) return;
    const percent = Math.round((sampleOffset / sampleCount) * 100);
    this.setStatus(`Replay ${percent}%`);
  }

  async load() {
    const dataFile = this.shadowRoot.getElementById("replay-data").files?.[0];
    const metaFile = this.shadowRoot.getElementById("replay-meta").files?.[0];
    const status = this.shadowRoot.getElementById("replay-status");
    if (!dataFile || !metaFile) {
      status.textContent = "Select both a SigMF data file and metadata file";
      return;
    }
    try {
      const metadata = JSON.parse(await metaFile.text());
      const state = parseSigMfMetadata(metadata);
      const duration = replayDuration(
        dataFile.size,
        state.sampleRate,
        state.format,
      );
      this._detail = { dataFile, metadata, state, duration };
      this.dispatchEvent(
        new CustomEvent("rtl-sdr-replay-load", {
          bubbles: true,
          composed: true,
          detail: this._detail,
        }),
      );
      status.textContent =
        `Loaded ${(state.centerFrequency / 1000000).toFixed(6)} MHz · ` +
        `${(state.sampleRate / 1000000).toFixed(3)} MSPS · ${duration.toFixed(2)} seconds`;
      this.shadowRoot.getElementById("replay-play").disabled = false;
    } catch (error) {
      status.textContent = `Replay error: ${error.message || error}`;
    }
  }
}

defineElement("shadow-claw-rtl-sdr-replay-panel", ShadowClawRtlSdrReplayPanel);
