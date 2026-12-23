import {
  BaseElement,
  defineElement,
} from "shadow-claw/components/shadow-claw-element";
import { attachNumberDrag } from "./shadow-claw-rtl-sdr-number-drag.js";
import { MODE_DEFAULTS } from "./shadow-claw-rtl-sdr-radio-commands.js";

export class ShadowClawRtlSdrMode extends BaseElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._muted = false;
    this._stereo = true;
    this._capabilities = {
      biasTeeSupported: true,
      directSamplingSupported: true,
    };
    this._connected = false;
  }

  connectedCallback() {
    this.render();
  }

  /**
   * Enable or disable live hardware-only controls based on connection state
   * (e.g. Bias Tee requires an active physical dongle).
   * @param {boolean} connected
   */
  setConnected(connected) {
    this._connected = Boolean(connected);
    const biasTee = this.shadowRoot?.getElementById("bias-tee");
    const biasNote = this.shadowRoot?.getElementById("bias-tee-note");
    if (biasTee) {
      biasTee.disabled =
        !this._connected || !this._capabilities.biasTeeSupported;
    }
    if (biasNote) {
      if (!this._capabilities.biasTeeSupported) {
        biasNote.hidden = false;
        biasNote.textContent = "Not supported on this device";
      } else if (!this._connected) {
        biasNote.hidden = false;
        biasNote.textContent = "Connect hardware to enable bias tee";
      } else {
        biasNote.hidden = true;
      }
    }
  }

  /**
   * Disable hardware-specific controls when unsupported by the connected dongle.
   * @param {{ biasTeeSupported?: boolean, directSamplingSupported?: boolean }} caps
   */
  setCapabilities(caps = {}) {
    this._capabilities = {
      biasTeeSupported: caps.biasTeeSupported !== false,
      directSamplingSupported: caps.directSamplingSupported !== false,
    };
    const biasTee = this.shadowRoot?.getElementById("bias-tee");
    const biasNote = this.shadowRoot?.getElementById("bias-tee-note");
    if (biasTee) {
      biasTee.disabled =
        !this._connected || !this._capabilities.biasTeeSupported;
    }
    if (biasNote) {
      if (!this._capabilities.biasTeeSupported) {
        biasNote.hidden = false;
        biasNote.textContent = "Not supported on this device";
      } else if (!this._connected) {
        biasNote.hidden = false;
        biasNote.textContent = "Connect hardware to enable bias tee";
      } else {
        biasNote.hidden = true;
      }
    }

    const source = this.shadowRoot?.getElementById("source");
    if (source) {
      for (const option of source.querySelectorAll("option")) {
        if (option.value !== "0") {
          option.disabled = !this._capabilities.directSamplingSupported;
        }
      }
    }
  }

  /**
   * Sync displayed mode/gain/rate controls from external state (e.g. bookmarks).
   * @param {{ mode?: string, bandwidth?: number, gain?: number | null, ppm?: number, sampleRate?: number }} state
   */
  setReceiverControls(state = {}) {
    if (!this.shadowRoot) return;
    if (state.mode) {
      const modeEl = this.shadowRoot.getElementById("mode");
      if (modeEl) modeEl.value = state.mode;
      this._syncModeVisibility(state.mode);
    }
    if (Number.isFinite(Number(state.bandwidth))) {
      const bwEl = this.shadowRoot.getElementById("bandwidth");
      if (bwEl) bwEl.value = String(state.bandwidth);
    }
    if (state.gain !== undefined) {
      const gainEl = this.shadowRoot.getElementById("gain");
      if (gainEl) {
        gainEl.value = state.gain === null ? "auto" : String(state.gain);
      }
    }
    if (Number.isFinite(Number(state.ppm))) {
      const ppmEl = this.shadowRoot.getElementById("ppm");
      if (ppmEl) ppmEl.value = String(state.ppm);
    }
    if (Number.isFinite(Number(state.sampleRate))) {
      const rateEl = this.shadowRoot.getElementById("rate");
      if (rateEl) rateEl.value = String(state.sampleRate);
    }
  }

  _syncModeVisibility(scheme) {
    const meta = MODE_DEFAULTS[scheme] || MODE_DEFAULTS.WBFM;
    const bwWrap = this.shadowRoot?.getElementById("bandwidth-control");
    const sqWrap = this.shadowRoot?.getElementById("squelch-control");
    const stereoWrap = this.shadowRoot?.getElementById("stereo-control");
    const deemWrap = this.shadowRoot?.getElementById("deemphasis-control");
    if (bwWrap) bwWrap.hidden = !meta.bandwidthEditable;
    if (sqWrap) sqWrap.hidden = !meta.squelchSupported;
    if (stereoWrap) stereoWrap.hidden = meta.scheme !== "WBFM";
    if (deemWrap) deemWrap.hidden = !meta.deemphasisSupported;
  }

  render() {
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; width: 100%; min-width: 0; container-type: inline-size; }
        * { box-sizing: border-box; }
        h3 { margin: var(--rtl-sdr-h3-margin, 0); }
        .controls { display: grid; gap: .75rem; }
        .control { display: grid; gap: .35rem; min-width: 0; }
        .control[hidden] { display: none !important; }
        .control__check {
          display: inline-flex; align-items: center; gap: .5rem; min-height: 44px; cursor: pointer;
          color: var(--shadow-claw-text-primary, #dfe4e4); font-size: .82rem; font-weight: 600;
        }
        .control__note { color: var(--shadow-claw-text-secondary, #94a3b8); font-size: .72rem; }
        .control__row { display: flex; gap: .5rem; align-items: center; }
        .control__row input[type="range"] { flex: 1 1 auto; }
        label { color: var(--shadow-claw-text-secondary, #94a3b8); font-size: .78rem; font-weight: 700; }
        input, select, button {
          min-height: 44px; width: 100%; min-width: 0; border: 1px solid var(--shadow-claw-border-color, #3b494a);
          border-radius: var(--shadow-claw-radius-s, 6px); background: var(--shadow-claw-bg-tertiary, #242b2c);
          color: var(--shadow-claw-text-primary, #dfe4e4); padding: .5rem .65rem;
        }
        button { cursor: pointer; font-weight: 700; }
        button[aria-pressed="true"] {
          border-color: var(--shadow-claw-accent-primary, #bcc2c2);
          color: var(--shadow-claw-accent-primary, #bcc2c2);
        }
        input[type="range"] { padding-inline: 0; accent-color: var(--shadow-claw-accent-primary, #bcc2c2); }
        input[type="checkbox"] {
          width: 22px;
          min-width: 22px;
          height: 22px;
          min-height: 22px;
          padding: 0;
          accent-color: var(--shadow-claw-accent-primary);
        }
        input:focus-visible, select:focus-visible, button:focus-visible {
          outline: 2px solid var(--shadow-claw-accent-primary, #bcc2c2); outline-offset: 2px;
        }
        @container (min-width: 520px) { .controls { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
        @supports not (container-type: inline-size) {
          @media (min-width: 520px) { .controls { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
        }
      </style>
      <section class="controls" aria-label="Demodulation controls">
        <div class="control">
          <label for="mode">Demodulation</label>
          <select id="mode">
            <option value="WBFM" selected>WBFM</option><option value="NBFM">NBFM</option>
            <option value="AM">AM</option><option value="USB">USB</option>
            <option value="LSB">LSB</option><option value="CW">CW</option>
          </select>
        </div>
        <div class="control">
          <label for="rate">Sample rate</label>
          <select id="rate">
            <option value="240000">0.24 MSPS</option><option value="960000">0.96 MSPS</option>
            <option value="2048000" selected>2.048 MSPS</option><option value="2400000">2.4 MSPS</option>
          </select>
        </div>
        <div class="control">
          <label for="gain">Gain</label>
          <select id="gain">
            <option value="auto" selected>Automatic</option><option value="0">0 dB</option>
            <option value="9">9 dB</option><option value="19">19 dB</option>
            <option value="29">29 dB</option><option value="38">38 dB</option><option value="49">49 dB</option>
          </select>
        </div>
        <div class="control">
          <label for="source">Source</label>
          <select id="source">
            <option value="0" selected>Tuner</option><option value="1">Direct I (HF)</option><option value="2">Direct Q (HF)</option>
          </select>
        </div>
        <div class="control" id="bandwidth-control" hidden>
          <label for="bandwidth">Bandwidth (Hz)</label>
          <input id="bandwidth" type="number" min="50" max="200000" step="100" value="12500" inputmode="numeric">
        </div>
        <div class="control" id="squelch-control" hidden>
          <label for="squelch">Squelch</label>
          <input id="squelch" type="range" min="0" max="1" step="0.05" value="0">
        </div>
        <div class="control" id="stereo-control">
          <label for="stereo">WBFM stereo</label>
          <button id="stereo" type="button" aria-pressed="true">Stereo: On</button>
        </div>
        <div class="control" id="deemphasis-control">
          <label for="deemphasis">WBFM de-emphasis</label>
          <select id="deemphasis">
            <option value="75" selected>75 µs (North America)</option>
            <option value="50">50 µs (Europe / Australia)</option>
          </select>
        </div>
        <div class="control">
          <label for="volume">Volume</label>
          <div class="control__row">
            <input id="volume" type="range" min="0" max="1" step="0.05" value="0.8">
          </div>
        </div>
        <div class="control">
          <label for="mute">Audio output</label>
          <button id="mute" type="button" aria-pressed="false">Mute audio</button>
        </div>
        <div class="control">
          <label for="ppm">Frequency correction (PPM)</label>
          <input id="ppm" type="number" min="-100" max="100" step="0.1" value="0" inputmode="decimal">
        </div>
        <div class="control">
          <label class="control__check" for="bias-tee">
            <input id="bias-tee" type="checkbox">
            <span>Bias tee</span>
          </label>
          <span class="control__note" id="bias-tee-note" hidden>Not supported on this device</span>
        </div>
      </section>
    `;

    attachNumberDrag(this.shadowRoot.getElementById("ppm"));
    attachNumberDrag(this.shadowRoot.getElementById("bandwidth"));

    this.shadowRoot
      .getElementById("mode")
      .addEventListener("change", (event) => {
        const mode = event.target.value;
        this._syncModeVisibility(mode);
        const bwEl = this.shadowRoot.getElementById("bandwidth");
        if (bwEl && MODE_DEFAULTS[mode]) {
          bwEl.value = String(MODE_DEFAULTS[mode].defaultBandwidth);
        }
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-mode", {
            bubbles: true,
            composed: true,
            detail: { mode },
          }),
        );
      });
    this.shadowRoot
      .getElementById("bandwidth")
      .addEventListener("change", (event) => {
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-bandwidth", {
            bubbles: true,
            composed: true,
            detail: { bandwidth: Number(event.target.value) },
          }),
        );
      });
    this.shadowRoot
      .getElementById("squelch")
      .addEventListener("input", (event) => {
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-squelch", {
            bubbles: true,
            composed: true,
            detail: { squelch: Number(event.target.value) },
          }),
        );
      });
    this.shadowRoot.getElementById("stereo").addEventListener("click", (ev) => {
      this._stereo = !this._stereo;
      ev.currentTarget.setAttribute("aria-pressed", String(this._stereo));
      ev.currentTarget.textContent = this._stereo
        ? "Stereo: On"
        : "Stereo: Mono";
      this.dispatchEvent(
        new CustomEvent("rtl-sdr-stereo", {
          bubbles: true,
          composed: true,
          detail: { stereo: this._stereo },
        }),
      );
    });
    this.shadowRoot
      .getElementById("deemphasis")
      .addEventListener("change", (event) => {
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-deemphasis", {
            bubbles: true,
            composed: true,
            detail: { deemphasis: Number(event.target.value) },
          }),
        );
      });
    this.shadowRoot.getElementById("mute").addEventListener("click", (ev) => {
      this._muted = !this._muted;
      ev.currentTarget.setAttribute("aria-pressed", String(this._muted));
      ev.currentTarget.textContent = this._muted
        ? "Unmute audio"
        : "Mute audio";
      this.dispatchEvent(
        new CustomEvent("rtl-sdr-mute", {
          bubbles: true,
          composed: true,
          detail: { muted: this._muted },
        }),
      );
    });
    this.shadowRoot
      .getElementById("rate")
      .addEventListener("change", (event) => {
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-rate", {
            bubbles: true,
            composed: true,
            detail: { rate: Number(event.target.value) },
          }),
        );
      });
    this.shadowRoot
      .getElementById("gain")
      .addEventListener("change", (event) => {
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-gain", {
            bubbles: true,
            composed: true,
            detail: { gain: event.target.value },
          }),
        );
      });
    this.shadowRoot
      .getElementById("source")
      .addEventListener("change", (event) => {
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-source", {
            bubbles: true,
            composed: true,
            detail: { source: Number(event.target.value) },
          }),
        );
      });
    this.shadowRoot
      .getElementById("volume")
      .addEventListener("input", (event) => {
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-volume", {
            bubbles: true,
            composed: true,
            detail: { volume: Number(event.target.value) },
          }),
        );
      });
    this.shadowRoot
      .getElementById("ppm")
      .addEventListener("change", (event) => {
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-ppm", {
            bubbles: true,
            composed: true,
            detail: { ppm: Number(event.target.value) },
          }),
        );
      });
    this.shadowRoot
      .getElementById("bias-tee")
      .addEventListener("change", (event) => {
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-bias-tee", {
            bubbles: true,
            composed: true,
            detail: { enabled: event.target.checked },
          }),
        );
      });
  }
}

defineElement("shadow-claw-rtl-sdr-mode", ShadowClawRtlSdrMode);
