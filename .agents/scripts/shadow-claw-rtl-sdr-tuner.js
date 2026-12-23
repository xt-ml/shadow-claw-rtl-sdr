import {
  BaseElement,
  defineElement,
} from "shadow-claw/components/shadow-claw-element";
import { attachNumberDrag } from "./shadow-claw-rtl-sdr-number-drag.js";

export class ShadowClawRtlSdrTuner extends BaseElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._stepHz = 100000;
  }

  connectedCallback() {
    this.render();
  }

  /**
   * Update the displayed center frequency from Hertz.
   * @param {number} hz
   */
  setFrequency(hz) {
    const input = this.shadowRoot?.getElementById("frequency");
    if (input && Number.isFinite(Number(hz))) {
      input.value = Number(hz / 1000000).toFixed(3);
    }
  }

  render() {
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; width: 100%; min-width: 0; }
        * { box-sizing: border-box; }
        h3 { margin: var(--rtl-sdr-h3-margin, 0); }
        .tuner { display: grid; gap: .45rem; }
        .tuner__row { display: flex; gap: .35rem; align-items: center; }
        .tuner__row input { flex: 1 1 auto; min-width: 0; }
        label { color: var(--shadow-claw-text-secondary, #94a3b8); font-size: .78rem; font-weight: 700; }
        input, select, button {
          min-height: 44px; min-width: 44px;
          border: 1px solid var(--shadow-claw-border-color, #3b494a);
          border-radius: var(--shadow-claw-radius-s, 6px);
          background: var(--shadow-claw-bg-tertiary, #242b2c);
          color: var(--shadow-claw-text-primary, #dfe4e4);
          padding: .5rem .65rem;
        }
        button { cursor: pointer; font-weight: 700; }
        input:focus-visible, select:focus-visible, button:focus-visible {
          outline: 2px solid var(--shadow-claw-accent-primary, #bcc2c2); outline-offset: 2px;
        }
      </style>
      <section class="tuner" aria-labelledby="tuner-title">
        <h3 id="tuner-title">Tuner</h3>
        <label for="frequency">Frequency (MHz)</label>
        <div class="tuner__row">
          <button id="step-down" type="button" aria-label="Decrease frequency by step">−</button>
          <input id="frequency" type="number" min="24" max="1766" step="0.001" value="100.000" inputmode="decimal">
          <button id="step-up" type="button" aria-label="Increase frequency by step">+</button>
        </div>
        <label for="step">Tuning step</label>
        <select id="step" aria-label="Tuning step size">
          <option value="1000">1 kHz</option>
          <option value="10000">10 kHz</option>
          <option value="25000">25 kHz</option>
          <option value="100000" selected>100 kHz</option>
          <option value="1000000">1 MHz</option>
        </select>
      </section>
    `;
    const input = this.shadowRoot.getElementById("frequency");
    const stepSelect = this.shadowRoot.getElementById("step");
    attachNumberDrag(input);

    const tune = (overrideHz) => {
      const hz =
        overrideHz !== undefined
          ? overrideHz
          : Math.round(Number(input.value) * 1000000);
      if (!Number.isFinite(hz) || hz < 24000000 || hz > 1766000000) {
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-tune-error", {
            bubbles: true,
            composed: true,
            detail: { message: "Enter a frequency from 24 to 1766 MHz." },
          }),
        );
        return;
      }
      input.value = (hz / 1000000).toFixed(3);
      this.dispatchEvent(
        new CustomEvent("rtl-sdr-tune", {
          bubbles: true,
          composed: true,
          detail: { frequency: Math.round(hz) },
        }),
      );
    };

    stepSelect.addEventListener("change", () => {
      this._stepHz = Number(stepSelect.value) || 100000;
    });
    this.shadowRoot
      .getElementById("step-down")
      .addEventListener("click", () => {
        const current = Math.round(Number(input.value) * 1000000);
        tune(Math.max(24000000, current - this._stepHz));
      });
    this.shadowRoot.getElementById("step-up").addEventListener("click", () => {
      const current = Math.round(Number(input.value) * 1000000);
      tune(Math.min(1766000000, current + this._stepHz));
    });
    input.addEventListener("change", () => tune());
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") tune();
    });
  }
}

defineElement("shadow-claw-rtl-sdr-tuner", ShadowClawRtlSdrTuner);
