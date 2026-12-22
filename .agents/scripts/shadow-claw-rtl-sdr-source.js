import {
  BaseElement,
  defineElement,
} from "shadow-claw/components/shadow-claw-element";

export class ShadowClawRtlSdrSource extends BaseElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }

  connectedCallback() {
    this.render();
  }

  setState(state) {
    if (!this.shadowRoot) return;
    const start = this.shadowRoot.getElementById("start");
    const stop = this.shadowRoot.getElementById("stop");
    if (start) start.disabled = state === "receiving";
    if (stop) stop.disabled = state !== "receiving";
  }

  render() {
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; }
        h3 { margin: var(--rtl-sdr-h3-margin, 0); }
        .source { display: grid; gap: .55rem; }
        .source__actions { display: flex; flex-wrap: wrap; gap: .6rem; }
        button {
          min-height: 44px; border: 0; border-radius: var(--shadow-claw-radius-s, 6px);
          padding: .65rem 1rem; cursor: pointer; font-weight: 700;
          background: var(--shadow-claw-bg-tertiary, #242b2c);
          color: var(--shadow-claw-text-primary, #dfe4e4);
        }
        button.primary { background: var(--shadow-claw-accent-primary, #bcc2c2); color: var(--shadow-claw-on-primary, #00363c); }
        button.danger { background: var(--shadow-claw-error-color, #ffb4ab); color: var(--shadow-claw-on-error, #690005); }
        button:focus-visible { outline: 2px solid var(--shadow-claw-accent-primary, #bcc2c2); outline-offset: 2px; }
        button:disabled { opacity: .45; cursor: not-allowed; }
        p { margin: 0; color: var(--shadow-claw-text-secondary, #94a3b8); font-size: .78rem; }
      </style>
      <section class="source" aria-labelledby="source-title">
        <h3 id="source-title">Source</h3>
        <div class="source__actions" role="toolbar" aria-label="RTL-SDR source controls">
          <button class="primary" id="start" type="button">Connect and receive</button>
          <button class="danger" id="stop" type="button" disabled>Stop</button>
        </div>
        <p>Chromium WebUSB connection is requested only after activation.</p>
      </section>
    `;
    this.shadowRoot.getElementById("start").addEventListener("click", () => {
      this.dispatchEvent(
        new CustomEvent("rtl-sdr-start", { bubbles: true, composed: true }),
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
