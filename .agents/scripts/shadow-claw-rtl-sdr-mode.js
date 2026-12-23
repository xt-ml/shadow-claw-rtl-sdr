import {
  BaseElement,
  defineElement,
} from "shadow-claw/components/shadow-claw-element";
import { attachNumberDrag } from "./shadow-claw-rtl-sdr-number-drag.js";

export class ShadowClawRtlSdrMode extends BaseElement {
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
        :host { display: block; width: 100%; min-width: 0; container-type: inline-size; }
        * { box-sizing: border-box; }
        h3 { margin: var(--rtl-sdr-h3-margin, 0); }
        .controls { display: grid; gap: .75rem; }
        .control { display: grid; gap: .35rem; }
        label { color: var(--shadow-claw-text-secondary, #94a3b8); font-size: .78rem; font-weight: 700; }
        input, select {
          min-height: 44px; width: 100%; min-width: 0; border: 1px solid var(--shadow-claw-border-color, #3b494a);
          border-radius: var(--shadow-claw-radius-s, 6px); background: var(--shadow-claw-bg-tertiary, #242b2c);
          color: var(--shadow-claw-text-primary, #dfe4e4); padding: .55rem .65rem;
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
        input:focus-visible, select:focus-visible { outline: 2px solid var(--shadow-claw-accent-primary, #bcc2c2); outline-offset: 2px; }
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
        <div class="control">
          <label for="volume">Volume</label>
          <input id="volume" type="range" min="0" max="1" step="0.05" value="0.8">
        </div>
        <div class="control">
          <label for="ppm">Frequency correction (PPM)</label>
          <input id="ppm" type="number" min="-100" max="100" step="0.1" value="0" inputmode="decimal">
        </div>
        <div class="control">
          <label for="bias-tee">Bias tee</label>
          <input id="bias-tee" type="checkbox">
        </div>
      </section>
    `;

    attachNumberDrag(this.shadowRoot.getElementById("ppm"));

    this.shadowRoot
      .getElementById("mode")
      .addEventListener("change", (event) => {
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-mode", {
            bubbles: true,
            composed: true,
            detail: { mode: event.target.value },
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
