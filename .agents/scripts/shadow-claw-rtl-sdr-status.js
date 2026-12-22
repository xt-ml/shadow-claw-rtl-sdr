import {
  BaseElement,
  defineElement,
} from "shadow-claw/components/shadow-claw-element";

export class ShadowClawRtlSdrStatus extends BaseElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }

  connectedCallback() {
    this.render();
  }

  setStatus(message, state = "ready") {
    if (!this.shadowRoot) return;
    const status = this.shadowRoot.getElementById("status");
    const log = this.shadowRoot.getElementById("log");
    if (status) {
      status.textContent = message;
      status.dataset.state = state;
    }
    if (log) {
      log.textContent += `\n${message}`;
      log.scrollTop = log.scrollHeight;
    }
  }

  render() {
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; }
        h3 { margin: var(--rtl-sdr-h3-margin, 0); }
        .status-header { display: flex; align-items: center; justify-content: space-between; gap: .75rem; }
        .status {
          display: inline-flex; min-height: 32px; align-items: center; padding: .3rem .75rem;
          border: 1px solid var(--shadow-claw-border-color, #3b494a);
          border-radius: var(--shadow-claw-radius-pill, 999px);
          font: 600 .75rem/1 var(--shadow-claw-font-mono, monospace);
          color: var(--shadow-claw-text-secondary, #94a3b8);
        }
        .status[data-state="receiving"] { border-color: var(--shadow-claw-success-color, #bcc2c2); color: var(--shadow-claw-success-color, #bcc2c2); }
        .status[data-state="error"] { border-color: var(--shadow-claw-error-color, #ffb4ab); color: var(--shadow-claw-error-color, #ffb4ab); }
        .log {
          min-height: 140px; max-height: 260px; overflow: auto; margin: .75rem 0 0; padding: .75rem;
          border: 1px solid var(--shadow-claw-border-color, #3b494a); border-radius: 6px;
          background: var(--shadow-claw-bg-primary, #0c1213); color: var(--shadow-claw-success-color, #bcc2c2);
          font: .78rem/1.45 var(--shadow-claw-font-mono, monospace); white-space: pre-wrap;
        }
      </style>
      <section aria-labelledby="status-heading">
        <div class="status-header">
          <h3 id="status-heading">Receiver status</h3>
          <span class="status" id="status" role="status" aria-live="polite" data-state="ready">Ready</span>
        </div>
        <pre class="log" id="log" role="log" aria-live="polite" aria-atomic="false">Use "Connect and receive" to select your RTL-SDR.</pre>
      </section>
    `;
  }
}

defineElement("shadow-claw-rtl-sdr-status", ShadowClawRtlSdrStatus);
