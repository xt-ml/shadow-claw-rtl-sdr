import {
  BaseElement,
  defineElement,
} from "shadow-claw/components/shadow-claw-element";
import { expireAdsbAircraft } from "./shadow-claw-rtl-sdr-adsb.js";

export class ShadowClawRtlSdrAdsbPanel extends BaseElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.aircraft = [];
    this._connected = false;
  }

  connectedCallback() {
    this.render();
  }

  setAircraft(aircraft) {
    this._connected = true;
    this.aircraft = expireAdsbAircraft(aircraft, Date.now(), 120000);
    this.render();
  }

  render() {
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; container-type: inline-size; }
        h3 { margin: var(--rtl-sdr-h3-margin, 0); }
        .adsb { display: grid; gap: .55rem; }
        table { width: 100%; border-collapse: collapse; }
        th, td { border-bottom: 1px solid var(--shadow-claw-border-color, #3b494a); padding: .55rem; text-align: left; }
        th { color: var(--shadow-claw-text-secondary, #94a3b8); }
        .adsb__status { min-height: 44px; color: var(--shadow-claw-text-secondary, #94a3b8); }
      </style>
      <section class="adsb" aria-labelledby="adsb-title">
        <h3 id="adsb-title">ADS-B Aircraft</h3>
        ${
          !this._connected
            ? `
          <div class="adsb__status" role="status" aria-live="polite">
            Decoder not connected — ADS-B decoding is unfinished
          </div>
        `
            : this.aircraft.length
              ? `
          <table aria-label="ADS-B aircraft">
            <thead><tr><th>Aircraft</th><th>Altitude</th><th>Speed</th><th>Track</th></tr></thead>
            <tbody>${this.aircraft
              .map(
                (item) => `
              <tr>
                <td>${item.callsign || item.icao}</td>
                <td>${item.altitude ?? "—"} ft</td>
                <td>${item.speed ?? "—"} kt</td>
                <td>${item.heading ?? "—"}°</td>
              </tr>
            `,
              )
              .join("")}</tbody>
          </table>
        `
              : `<div class="adsb__status" role="status" aria-live="polite">Waiting for aircraft transmissions</div>`
        }
      </section>
    `;
  }
}

defineElement("shadow-claw-rtl-sdr-adsb-panel", ShadowClawRtlSdrAdsbPanel);
