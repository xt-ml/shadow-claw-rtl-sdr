import {
  BaseElement,
  defineElement,
} from "shadow-claw/components/shadow-claw-element";
import { createRdsStation, parseRdsGroup } from "./shadow-claw-rtl-sdr-rds.js";

export class ShadowClawRtlSdrRdsPanel extends BaseElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.station = createRdsStation();
    this._connected = false;
  }

  connectedCallback() {
    this.render();
  }

  setRdsGroup(group) {
    this._connected = true;
    this.station = parseRdsGroup(this.station, group);
    this.render();
  }

  render() {
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; container-type: inline-size; }
        h3 { margin: var(--rtl-sdr-h3-margin, 0); }
        .rds { display: grid; gap: .55rem; min-height: 44px; }
        .rds__value { color: var(--shadow-claw-accent-primary, #bcc2c2); font: 700 .86rem/1.4 var(--shadow-claw-font-mono, monospace); }
        .rds__text { color: var(--shadow-claw-text-secondary, #94a3b8); }
      </style>
      <section class="rds" aria-labelledby="rds-title">
        <h3 id="rds-title">RDS</h3>
        ${
          this._connected
            ? `
          <div class="rds__value">${this.station.ps || "No station name decoded"}</div>
          <div class="rds__text">${this.station.rt || "No radio text decoded"}</div>
          <div class="rds__text" role="status" aria-live="polite">
            PI ${this.station.pi ?? "—"} · PTY ${this.station.pty ?? "—"} · TA ${this.station.ta ?? "—"}
          </div>
        `
            : `
          <div class="rds__text" role="status" aria-live="polite">
            Decoder not connected — RDS decoding is unfinished
          </div>
        `
        }
      </section>
    `;
  }
}

defineElement("shadow-claw-rtl-sdr-rds-panel", ShadowClawRtlSdrRdsPanel);
