import {
  BaseElement,
  defineElement,
} from "shadow-claw/components/shadow-claw-element";

export class ShadowClawRtlSdrStatus extends BaseElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._telemetry = {
      frequency: 100000000,
      sampleRate: 2048000,
      gain: null,
      mode: "WBFM",
      stereo: true,
      replay: false,
    };
  }

  connectedCallback() {
    this.render();
  }

  /**
   * Update status badge, busy state, and event log.
   * @param {string} message
   * @param {"ready" | "connecting" | "receiving" | "stopped" | "error"} [state]
   */
  setStatus(message, state = "ready") {
    if (!this.shadowRoot) return;
    const status = this.shadowRoot.getElementById("status");
    const log = this.shadowRoot.getElementById("log");
    const section = this.shadowRoot.querySelector("section");
    if (section) {
      section.setAttribute("aria-busy", String(state === "connecting"));
    }
    if (status) {
      status.textContent = message;
      status.dataset.state = state;
    }
    if (log) {
      log.textContent += `\n${message}`;
      log.scrollTop = log.scrollHeight;
    }
  }

  /**
   * Update the compact receiver telemetry summary.
   * @param {Partial<import("./shadow-claw-rtl-sdr-types.js").ReceiverState>} patch
   */
  setTelemetry(patch = {}) {
    this._telemetry = { ...this._telemetry, ...patch };
    const el = this.shadowRoot?.getElementById("telemetry");
    if (!el) return;
    const t = this._telemetry;
    const freqText = `${((Number(t.frequency) || 0) / 1000000).toFixed(3)} MHz`;
    const rateText = `${((Number(t.sampleRate) || 0) / 1000000).toFixed(3)} MSPS`;
    const gainText =
      t.gain === null || t.gain === undefined ? "Auto" : `${t.gain} dB`;
    const modeText =
      t.mode === "WBFM"
        ? `WBFM ${t.stereoLocked === true ? "Stereo Locked" : t.stereo === false ? "Mono" : "Stereo"}`
        : t.mode || "WBFM";
    const srcText = t.demo ? "Demo RF" : t.replay ? "Replay" : "Live";
    const levelText = Number.isFinite(Number(t.signalLevel))
      ? ` · Level ${Number(t.signalLevel).toFixed(1)} dB`
      : "";
    el.textContent = `${srcText} · ${freqText} · ${rateText} · Gain ${gainText} · ${modeText}${levelText}`;
  }

  render() {
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; width: 100%; min-width: 0; }
        * { box-sizing: border-box; }
        h3 { margin: var(--rtl-sdr-h3-margin, 0); }
        .status-header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .75rem; }
        .status {
          display: inline-flex; min-height: 32px; align-items: center; padding: .3rem .75rem;
          border: 1px solid var(--shadow-claw-border-color, #3b494a);
          border-radius: var(--shadow-claw-radius-pill, 999px);
          font: 600 .75rem/1 var(--shadow-claw-font-mono, monospace);
          color: var(--shadow-claw-text-secondary, #94a3b8);
        }
        .status[data-state="receiving"] { border-color: var(--shadow-claw-success-color, #bcc2c2); color: var(--shadow-claw-success-color, #bcc2c2); }
        .status[data-state="error"] { border-color: var(--shadow-claw-error-color, #ffb4ab); color: var(--shadow-claw-error-color, #ffb4ab); }
        .telemetry {
          margin: .5rem 0 0; padding: .45rem .65rem;
          border: 1px solid var(--shadow-claw-border-color, #3b494a);
          border-radius: 6px;
          background: var(--shadow-claw-bg-tertiary, #242b2c);
          color: var(--shadow-claw-text-primary, #dfe4e4);
          font: .74rem/1.4 var(--shadow-claw-font-mono, monospace);
        }
        .log {
          min-height: 140px; max-height: 260px; overflow: auto; margin: .75rem 0 0; padding: .75rem;
          border: 1px solid var(--shadow-claw-border-color, #3b494a); border-radius: 6px;
          background: var(--shadow-claw-bg-primary, #0c1213); color: var(--shadow-claw-success-color, #bcc2c2);
          font: .78rem/1.45 var(--shadow-claw-font-mono, monospace); white-space: pre-wrap;
        }
      </style>
      <section aria-labelledby="status-heading" aria-busy="false">
        <div class="status-header">
          <h3 id="status-heading">Receiver status</h3>
          <span class="status" id="status" role="status" aria-live="polite" data-state="ready">Ready</span>
        </div>
        <p class="telemetry" id="telemetry" role="status" aria-live="polite"></p>
        <pre class="log" id="log" role="log" aria-live="polite" aria-atomic="false">Use "Connect and receive" to select your RTL-SDR.</pre>
      </section>
    `;
    this.setTelemetry(this._telemetry);
  }
}

defineElement("shadow-claw-rtl-sdr-status", ShadowClawRtlSdrStatus);
