/**
 * ShadowClaw RTL-SDR control-panel custom element.
 * Uses the maintained @jtarrio/webrtlsdr and @jtarrio/signals libraries.
 */

import {
  BaseElement,
  defineElement,
} from "shadow-claw/components/shadow-claw-element";
import {
  Radio,
  RtlProvider,
} from "https://esm.sh/@jtarrio/webrtlsdr@3.0.6/radio.js";
import { DirectSampling } from "https://esm.sh/@jtarrio/webrtlsdr@3.0.6/rtlsdr.js";
import { Demodulator } from "https://esm.sh/@jtarrio/signals@0.10.0/demod/demodulator.js";

const STYLES = `
:host {
  display: block;
  width: 100%;
  container-type: inline-size;
  font-family: var(--shadow-claw-font-sans, system-ui, sans-serif);
  color: var(--shadow-claw-text-primary, #dfe4e4);
  --panel: var(--shadow-claw-bg-secondary, rgb(24 31 32));
  --elevated: var(--shadow-claw-bg-tertiary, rgb(36 43 44));
  --border: var(--shadow-claw-border-color, rgb(59 73 74));
  --accent: var(--shadow-claw-accent-primary, rgb(99 205 218));
  --accent-hover: var(--shadow-claw-accent-hover, rgb(147 235 247));
  --on-accent: var(--shadow-claw-on-primary, rgb(0 54 60));
  --danger: var(--shadow-claw-error-color, rgb(255 180 171));
  --success: var(--shadow-claw-success-color, rgb(92 219 167));
  --mono: var(--shadow-claw-font-mono, ui-monospace, monospace);
}
* { box-sizing: border-box; }
.visually-hidden {
  position: absolute; width: 1px; height: 1px; overflow: hidden;
  clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap;
}
.panel {
  width: 100%; padding: 1.15rem; border: 1px solid var(--border);
  border-radius: var(--shadow-claw-radius-m, 10px); background: var(--panel);
  box-shadow: var(--shadow-claw-shadow-sm, 0 4px 12px rgba(0,0,0,.35));
}
.header { display: flex; align-items: center; justify-content: space-between; gap: .75rem; margin-bottom: 1rem; }
.title { margin: 0; font-size: 1.15rem; color: var(--accent); }
.status {
  display: inline-flex; min-height: 32px; align-items: center;
  padding: .3rem .75rem; border: 1px solid var(--border);
  border-radius: var(--shadow-claw-radius-pill, 999px);
  font: 600 .75rem/1 var(--mono); color: var(--shadow-claw-text-secondary);
}
.status[data-state="receiving"] { border-color: var(--success); color: var(--success); }
.status[data-state="error"] { border-color: var(--danger); color: var(--danger); }
.grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .75rem; }
.actions { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: .6rem; }
.control { display: grid; gap: .35rem; }
label { color: var(--shadow-claw-text-secondary); font-size: .78rem; font-weight: 700; }
button, input, select {
  min-height: 44px; width: 100%; border: 1px solid var(--border);
  border-radius: var(--shadow-claw-radius-s, 6px); background: var(--elevated);
  color: var(--shadow-claw-text-primary); font: 600 .875rem var(--shadow-claw-font-sans);
}
button { width: auto; border: 0; padding: .65rem 1rem; cursor: pointer; }
button.primary { background: var(--accent); color: var(--on-accent); }
button.primary:hover:not(:disabled) { background: var(--accent-hover); }
button.danger { background: var(--danger); color: var(--shadow-claw-on-error, #690005); }
button:disabled { opacity: .45; cursor: not-allowed; }
input, select { padding: .55rem .65rem; }
input[type="range"] { padding-inline: 0; accent-color: var(--accent); }
input:focus-visible, select:focus-visible, button:focus-visible {
  outline: 2px solid var(--accent); outline-offset: 2px;
}
.log {
  min-height: 140px; max-height: 260px; overflow: auto; margin: 1rem 0 0;
  padding: .75rem; border: 1px solid var(--border); border-radius: 6px;
  background: var(--shadow-claw-bg-primary, #0c1213); color: var(--success);
  font: .78rem/1.45 var(--mono); white-space: pre-wrap;
}
@container (max-width: 520px) {
  .grid { grid-template-columns: 1fr; }
  .header { align-items: flex-start; flex-direction: column; }
}
`;

export class ShadowClawRtlSdrControlPanel extends BaseElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.frequency = 100000000;
    this.sampleRate = 2048000;
  }

  connectedCallback() {
    this.render();
    this.demodulator = new Demodulator();
    this.demodulator.setVolume(0.8);
    this.radio = new Radio(new RtlProvider(), this.demodulator, {
      buffersPerSecond: 20,
    });
    this.radio.setFrequency(this.frequency);
    this.radio.setSampleRate(this.sampleRate);
    this.radio.setGain(null);
    this.radio.addEventListener("radio", (event) =>
      this.handleRadioEvent(event.detail),
    );
    this.radio.ready();
  }

  disconnectedCallback() {
    if (this.radio?.isPlaying()) this.radio.stop().catch(() => {});
  }

  render() {
    this.shadowRoot.innerHTML = `
      <style>${STYLES}</style>
      <section class="panel" aria-labelledby="receiver-heading">
        <div class="header">
          <h2 class="title" id="receiver-heading">RTL-SDR WebUSB Receiver</h2>
          <span class="status" id="status" role="status" aria-live="polite" data-state="ready">Ready</span>
        </div>
        <div class="grid">
          <div class="actions" role="toolbar" aria-label="Receiver controls">
            <button class="primary" id="start" type="button">Connect and receive</button>
            <button class="danger" id="stop" type="button" disabled>Stop</button>
          </div>
          <div class="control">
            <label for="frequency">Frequency (MHz)</label>
            <input id="frequency" type="number" min="24" max="1766" step="0.001" value="100" inputmode="decimal">
          </div>
          <div class="control">
            <label for="mode">Demodulation</label>
            <select id="mode">
              <option value="WBFM" selected>WBFM</option>
              <option value="NBFM">NBFM</option>
              <option value="AM">AM</option>
              <option value="USB">USB</option>
              <option value="LSB">LSB</option>
              <option value="CW">CW</option>
            </select>
          </div>
          <div class="control">
            <label for="rate">Sample rate</label>
            <select id="rate">
              <option value="240000">0.24 MSPS</option>
              <option value="960000">0.96 MSPS</option>
              <option value="2048000" selected>2.048 MSPS</option>
              <option value="2400000">2.4 MSPS</option>
            </select>
          </div>
          <div class="control">
            <label for="gain">Gain</label>
            <select id="gain">
              <option value="auto" selected>Automatic</option>
              <option value="0">0 dB</option>
              <option value="9">9 dB</option>
              <option value="19">19 dB</option>
              <option value="29">29 dB</option>
              <option value="38">38 dB</option>
              <option value="49">49 dB</option>
            </select>
          </div>
          <div class="control">
            <label for="source">Source</label>
            <select id="source">
              <option value="0" selected>Tuner</option>
              <option value="1">Direct I (HF)</option>
              <option value="2">Direct Q (HF)</option>
            </select>
          </div>
          <div class="control">
            <label for="volume">Volume</label>
            <input id="volume" type="range" min="0" max="1" step="0.05" value="0.8">
          </div>
        </div>
        <pre class="log" id="log" role="log" aria-live="polite" aria-atomic="false">Use "Connect and receive" to select your RTL-SDR.</pre>
      </section>
    `;

    this.startButton = this.shadowRoot.getElementById("start");
    this.stopButton = this.shadowRoot.getElementById("stop");
    this.statusElement = this.shadowRoot.getElementById("status");
    this.logElement = this.shadowRoot.getElementById("log");
    this.frequencyInput = this.shadowRoot.getElementById("frequency");
    this.modeSelect = this.shadowRoot.getElementById("mode");
    this.rateSelect = this.shadowRoot.getElementById("rate");
    this.gainSelect = this.shadowRoot.getElementById("gain");
    this.sourceSelect = this.shadowRoot.getElementById("source");
    this.volumeInput = this.shadowRoot.getElementById("volume");

    this.startButton.addEventListener("click", () => this.start());
    this.stopButton.addEventListener("click", () => this.stop());
    this.frequencyInput.addEventListener("change", () => this.tune());
    this.frequencyInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") this.tune();
    });
    this.modeSelect.addEventListener("change", () => this.changeMode());
    this.rateSelect.addEventListener("change", () => this.changeRate());
    this.gainSelect.addEventListener("change", () => this.changeGain());
    this.sourceSelect.addEventListener("change", () => this.changeSource());
    this.volumeInput.addEventListener("input", () =>
      this.demodulator?.setVolume(Number(this.volumeInput.value)),
    );
  }

  log(message) {
    if (!this.logElement) return;
    this.logElement.textContent += `\n${message}`;
    this.logElement.scrollTop = this.logElement.scrollHeight;
  }

  setStatus(message, state = "ready") {
    if (!this.statusElement) return;
    this.statusElement.textContent = message;
    this.statusElement.dataset.state = state;
    this.log(message);
  }

  handleRadioEvent(detail) {
    if (detail.type === "started") {
      this.startButton.disabled = true;
      this.stopButton.disabled = false;
      this.setStatus("Receiving", "receiving");
    } else if (detail.type === "stopped") {
      this.startButton.disabled = false;
      this.stopButton.disabled = true;
      this.setStatus("Stopped");
    } else if (detail.type === "error") {
      this.startButton.disabled = false;
      this.stopButton.disabled = true;
      const error = detail.exception;
      this.setStatus(`Error: ${error?.message || error}`, "error");
    }
  }

  async start() {
    if (!("usb" in navigator)) {
      this.setStatus(
        "WebUSB requires Chrome or Edge on HTTPS or localhost.",
        "error",
      );
      return;
    }
    this.setStatus("Select an RTL-SDR device");
    await this.radio.start();
  }

  async stop() {
    await this.radio.stop();
  }

  async tune() {
    const mhz = Number(this.frequencyInput.value);
    if (!Number.isFinite(mhz) || mhz < 24 || mhz > 1766) {
      this.setStatus("Enter a frequency from 24 to 1766 MHz.", "error");
      return;
    }
    this.frequency = Math.round(mhz * 1000000);
    await this.radio.setFrequency(this.frequency);
    this.setStatus(`Tuned to ${mhz.toFixed(3)} MHz`);
  }

  changeMode() {
    const scheme = this.modeSelect.value;
    const modes = {
      WBFM: { scheme: "WBFM", stereo: true },
      NBFM: { scheme: "NBFM", maxF: 5000, squelch: 0 },
      AM: { scheme: "AM", bandwidth: 15000, squelch: 0 },
      USB: { scheme: "USB", bandwidth: 2800, squelch: 0 },
      LSB: { scheme: "LSB", bandwidth: 2800, squelch: 0 },
      CW: { scheme: "CW", bandwidth: 50 },
    };
    this.demodulator.setMode(modes[scheme]);
    this.setStatus(`${scheme} demodulator`);
  }

  async changeRate() {
    this.sampleRate = Number(this.rateSelect.value);
    await this.radio.setSampleRate(this.sampleRate);
    this.setStatus(
      `Sample rate ${(this.sampleRate / 1000000).toFixed(3)} MSPS`,
    );
  }

  async changeGain() {
    const gain =
      this.gainSelect.value === "auto" ? null : Number(this.gainSelect.value);
    await this.radio.setGain(gain);
    this.setStatus(gain === null ? "Automatic gain" : `Gain ${gain} dB`);
  }

  async changeSource() {
    const method = Number(this.sourceSelect.value);
    await this.radio.setDirectSamplingMethod(
      method === 1
        ? DirectSampling.I
        : method === 2
          ? DirectSampling.Q
          : DirectSampling.Off,
    );
    this.setStatus(
      method === 0
        ? "Tuner source"
        : `Direct sampling ${method === 1 ? "I" : "Q"}`,
    );
  }
}

defineElement(
  "shadow-claw-rtl-sdr-control-panel",
  ShadowClawRtlSdrControlPanel,
);
