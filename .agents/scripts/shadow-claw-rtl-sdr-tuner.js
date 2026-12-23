import {
  BaseElement,
  defineElement,
} from "shadow-claw/components/shadow-claw-element";
import { attachNumberDrag } from "./shadow-claw-rtl-sdr-number-drag.js";

export class ShadowClawRtlSdrTuner extends BaseElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }

  connectedCallback() {
    this.render();
  }

  setFrequency(mhz) {
    const input = this.shadowRoot?.getElementById("frequency");
    if (input) input.value = Number(mhz / 1000000).toFixed(3);
  }

  render() {
    this.shadowRoot.innerHTML = `
      <style>
        :host { width: 100%; min-width: 0; }
        * { box-sizing: border-box; }
        :host { display: block; }
        h3 { margin: var(--rtl-sdr-h3-margin, 0); }
        .tuner { display: grid; gap: .35rem; }
        label { color: var(--shadow-claw-text-secondary, #94a3b8); font-size: .78rem; font-weight: 700; }
        input {
          min-height: 44px; width: 100%; border: 1px solid var(--shadow-claw-border-color, #3b494a);
          border-radius: var(--shadow-claw-radius-s, 6px); background: var(--shadow-claw-bg-tertiary, #242b2c);
          color: var(--shadow-claw-text-primary, #dfe4e4); padding: .55rem .65rem;
        }
        input:focus-visible { outline: 2px solid var(--shadow-claw-accent-primary, #bcc2c2); outline-offset: 2px; }
      </style>
      <section class="tuner" aria-labelledby="tuner-title">
        <h3 id="tuner-title">Tuner</h3>
        <label for="frequency">Frequency (MHz)</label>
        <input id="frequency" type="number" min="24" max="1766" step="0.001" value="100" inputmode="decimal">
      </section>
    `;
    const input = this.shadowRoot.getElementById("frequency");
    attachNumberDrag(input);
    const tune = () => {
      const mhz = Number(input.value);
      if (!Number.isFinite(mhz) || mhz < 24 || mhz > 1766) {
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-tune-error", {
            bubbles: true,
            composed: true,
            detail: { message: "Enter a frequency from 24 to 1766 MHz." },
          }),
        );
        return;
      }
      this.dispatchEvent(
        new CustomEvent("rtl-sdr-tune", {
          bubbles: true,
          composed: true,
          detail: { frequency: Math.round(mhz * 1000000) },
        }),
      );
    };
    input.addEventListener("change", tune);
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") tune();
    });
  }
}

defineElement("shadow-claw-rtl-sdr-tuner", ShadowClawRtlSdrTuner);
