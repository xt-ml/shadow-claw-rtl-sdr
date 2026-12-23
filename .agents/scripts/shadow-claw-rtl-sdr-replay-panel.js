import {
  BaseElement,
  defineElement,
} from "shadow-claw/components/shadow-claw-element";
import {
  bytesPerReplayComplexSample,
  parseSigMfMetadata,
  replayDuration,
} from "./shadow-claw-rtl-sdr-replay.js";

export class ShadowClawRtlSdrReplayPanel extends BaseElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._detail = null;
    this._paused = false;
    this._totalSamples = 0;
  }

  connectedCallback() {
    this.render();
  }

  render() {
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; width: 100%; min-width: 0; container-type: inline-size; }
        * { box-sizing: border-box; }
        h3 { margin: var(--rtl-sdr-h3-margin, 0); }
        .replay { display: grid; gap: .55rem; }
        .replay__actions { display: flex; flex-wrap: wrap; gap: .45rem; }
        .replay__row { display: grid; gap: .25rem; }
        label { color: var(--shadow-claw-text-secondary, #94a3b8); font-size: .76rem; font-weight: 700; }
        input, select, button {
          min-height: 44px; min-width: 0;
          border: 1px solid var(--shadow-claw-border-color, #3b494a);
          border-radius: var(--shadow-claw-radius-s, 6px);
          background: var(--shadow-claw-bg-primary, #0c1213);
          color: var(--shadow-claw-text-primary, #dfe4e4);
          padding: .5rem .65rem;
        }
        input[type="range"] { padding-inline: 0; accent-color: var(--shadow-claw-accent-primary, #bcc2c2); }
        button { cursor: pointer; font-weight: 700; }
        button:focus-visible, input:focus-visible, select:focus-visible {
          outline: 2px solid var(--shadow-claw-accent-primary, #bcc2c2); outline-offset: 2px;
        }
        .replay__status { min-height: 44px; color: var(--shadow-claw-text-secondary, #94a3b8); font: .72rem/1.45 var(--shadow-claw-font-mono, monospace); }
      </style>
      <section class="replay" aria-labelledby="replay-title">
        <h3 id="replay-title">SigMF Replay</h3>
        <input id="replay-data" type="file" accept=".sigmf-data,application/octet-stream" aria-label="SigMF data file">
        <input id="replay-meta" type="file" accept=".sigmf-meta,application/json" aria-label="SigMF metadata file">
        <div class="replay__actions">
          <button id="replay-load" type="button">Load replay</button>
          <button id="replay-play" type="button" disabled>Play replay</button>
          <button id="replay-pause" type="button" disabled aria-pressed="false">Pause</button>
          <button id="replay-stop" type="button" disabled>Stop replay</button>
        </div>
        <div class="replay__row">
          <label for="replay-seek">Timeline position</label>
          <input id="replay-seek" type="range" min="0" max="100" step="1" value="0" disabled aria-label="Replay timeline position">
        </div>
        <div class="replay__row">
          <label for="replay-speed">Playback speed</label>
          <select id="replay-speed" aria-label="Replay playback speed">
            <option value="0.5">0.5×</option>
            <option value="1" selected>1×</option>
            <option value="2">2×</option>
          </select>
        </div>
        <div class="replay__status" id="replay-status" role="status" aria-live="polite">No replay loaded</div>
      </section>
    `;
    this.shadowRoot
      .getElementById("replay-load")
      .addEventListener("click", () => this.load());
    this.shadowRoot
      .getElementById("replay-play")
      .addEventListener("click", () => {
        this._paused = false;
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-replay-start", {
            bubbles: true,
            composed: true,
          }),
        );
      });
    this.shadowRoot
      .getElementById("replay-pause")
      .addEventListener("click", (ev) => {
        this._paused = !this._paused;
        ev.currentTarget.setAttribute("aria-pressed", String(this._paused));
        ev.currentTarget.textContent = this._paused ? "Resume" : "Pause";
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-replay-pause", {
            bubbles: true,
            composed: true,
            detail: { paused: this._paused },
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
    this.shadowRoot
      .getElementById("replay-seek")
      .addEventListener("change", (ev) => {
        if (!this._totalSamples) return;
        const pct = Number(ev.target.value) / 100;
        const sampleOffset = Math.round(pct * this._totalSamples);
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-replay-seek", {
            bubbles: true,
            composed: true,
            detail: { sampleOffset },
          }),
        );
      });
    this.shadowRoot
      .getElementById("replay-speed")
      .addEventListener("change", (ev) => {
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-replay-speed", {
            bubbles: true,
            composed: true,
            detail: { rate: Number(ev.target.value) || 1 },
          }),
        );
      });
  }

  setPlaying(playing) {
    const play = this.shadowRoot?.getElementById("replay-play");
    const pause = this.shadowRoot?.getElementById("replay-pause");
    const stop = this.shadowRoot?.getElementById("replay-stop");
    const seek = this.shadowRoot?.getElementById("replay-seek");
    if (play) play.disabled = playing || !this._detail;
    if (pause) {
      pause.disabled = !playing;
      if (!playing) {
        this._paused = false;
        pause.setAttribute("aria-pressed", "false");
        pause.textContent = "Pause";
      }
    }
    if (stop) stop.disabled = !playing;
    if (seek) seek.disabled = !this._detail;
  }

  setStatus(message) {
    const status = this.shadowRoot?.getElementById("replay-status");
    if (status) status.textContent = message;
  }

  setProgress(sampleOffset, sampleCount) {
    if (!sampleCount) return;
    this._totalSamples = sampleCount;
    const percent = Math.min(
      100,
      Math.round((sampleOffset / sampleCount) * 100),
    );
    const seek = this.shadowRoot?.getElementById("replay-seek");
    if (seek) seek.value = String(percent);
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
      this._totalSamples = Math.floor(
        dataFile.size / bytesPerReplayComplexSample(state.format),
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
      this.shadowRoot.getElementById("replay-seek").disabled = false;
    } catch (error) {
      status.textContent = `Replay error: ${error.message || error}`;
    }
  }
}

defineElement("shadow-claw-rtl-sdr-replay-panel", ShadowClawRtlSdrReplayPanel);
