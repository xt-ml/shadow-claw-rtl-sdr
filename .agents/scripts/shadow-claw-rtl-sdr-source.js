import {
  BaseElement,
  defineElement,
} from "shadow-claw/components/shadow-claw-element";
import { formatDeviceInfo } from "./shadow-claw-rtl-sdr-radio-commands.js";

export class ShadowClawRtlSdrSource extends BaseElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._deviceInfo = null;
  }

  connectedCallback() {
    this.render();
  }

  /**
   * Update button enablement and `aria-busy` state for connection transitions.
   * @param {import("./shadow-claw-rtl-sdr-types.js").ReceiverLifecycleState} state
   */
  setState(state) {
    if (!this.shadowRoot) return;
    const section = this.shadowRoot.querySelector(".source");
    const start = this.shadowRoot.getElementById("start");
    const stop = this.shadowRoot.getElementById("stop");
    const demo = this.shadowRoot.getElementById("demo-start");
    const demoActive = state === "demo";
    if (section) {
      section.setAttribute("aria-busy", String(state === "connecting"));
    }
    if (start) {
      start.disabled =
        state === "receiving" || state === "connecting" || demoActive;
    }
    if (stop) {
      stop.disabled = state !== "receiving" && !demoActive;
    }
    if (demo) {
      demo.setAttribute("aria-pressed", String(demoActive));
      demo.textContent = demoActive ? "Stop Demo Signal" : "Start Demo Signal";
    }
  }

  /**
   * Display connected USB/tuner metadata when exposed by WebUSB/provider.
   * @param {import("./shadow-claw-rtl-sdr-types.js").DeviceInfo | null} info
   */
  setDeviceInfo(info) {
    this._deviceInfo = info;
    const el = this.shadowRoot?.getElementById("device-info");
    if (el) {
      el.textContent = formatDeviceInfo(info);
    }
  }

  render() {
    const hasWebUsb = typeof navigator !== "undefined" && "usb" in navigator;
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; width: 100%; min-width: 0; }
        * { box-sizing: border-box; }
        h3 { margin: var(--rtl-sdr-h3-margin, 0); }
        .source { display: grid; gap: .55rem; }
        .source__actions { display: flex; flex-wrap: wrap; gap: .6rem; }
        button {
          min-height: 44px; border: 0; border-radius: var(--shadow-claw-radius-s, 6px);
          padding: .65rem 1rem; cursor: pointer; font-weight: 700;
          background: var(--shadow-claw-bg-tertiary, #242b2c);
          color: var(--shadow-claw-text-primary, #dfe4e4);
        }
        button.primary {
          flex: 1 1 12rem;
          background: var(--shadow-claw-accent-primary, #bcc2c2);
          color: var(--shadow-claw-on-primary, #00363c);
        }
        button.danger {
          background: var(--shadow-claw-error-color, #ffb4ab);
          color: var(--shadow-claw-on-error, #690005);
        }
        button:focus-visible { outline: 2px solid var(--shadow-claw-accent-primary, #bcc2c2); outline-offset: 2px; }
        button:disabled { opacity: .45; cursor: not-allowed; }
        p { margin: 0; color: var(--shadow-claw-text-secondary, #94a3b8); font-size: .78rem; }
        .source__meta {
          color: var(--shadow-claw-text-secondary, #94a3b8);
          font: .72rem/1.4 var(--shadow-claw-font-mono, monospace);
        }
        .source__warning {
          color: var(--shadow-claw-error-color, #ffb4ab);
          font-size: .76rem;
        }
      </style>
      <section class="source" aria-labelledby="source-title" aria-busy="false">
        <h3 id="source-title">Source</h3>
        <div class="source__actions" role="toolbar" aria-label="RTL-SDR source controls">
          <button class="primary" id="start" type="button">Connect and receive</button>
          <button id="demo-start" type="button" aria-pressed="false">Start Demo Signal</button>
          <button class="danger" id="stop" type="button" disabled>Stop</button>
        </div>
        ${
          hasWebUsb
            ? `<p>Chromium WebUSB connection is requested only after activation.</p>`
            : `<p class="source__warning" role="note">WebUSB is unavailable in this browser. Live reception requires Chrome, Edge, Opera, Samsung Internet, or Android Chromium over HTTPS or localhost. Local SigMF replay remains available.</p>`
        }
        <p class="source__meta" id="device-info" role="status" aria-live="polite">${formatDeviceInfo(this._deviceInfo)}</p>
      </section>
    `;
    this.shadowRoot.getElementById("start").addEventListener("click", () => {
      this.dispatchEvent(
        new CustomEvent("rtl-sdr-start", { bubbles: true, composed: true }),
      );
    });
    this.shadowRoot
      .getElementById("demo-start")
      .addEventListener("click", (ev) => {
        const active = ev.currentTarget.getAttribute("aria-pressed") === "true";
        this.dispatchEvent(
          new CustomEvent(active ? "rtl-sdr-demo-stop" : "rtl-sdr-demo-start", {
            bubbles: true,
            composed: true,
          }),
        );
      });
    this.shadowRoot.getElementById("stop").addEventListener("click", () => {
      this.dispatchEvent(
        new CustomEvent("rtl-sdr-stop", { bubbles: true, composed: true }),
      );
    });
  }
}

defineElement("shadow-claw-rtl-sdr-source", ShadowClawRtlSdrSource);
