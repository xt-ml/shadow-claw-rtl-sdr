import {
  BaseElement,
  defineElement,
} from "shadow-claw/components/shadow-claw-element";
import {
  calculateCaptureBytes,
  createSigMfMetadata,
  encodeCf32,
  encodeCi8,
  encodeCi16,
} from "./shadow-claw-rtl-sdr-recording.js";
import { attachNumberDrag } from "./shadow-claw-rtl-sdr-number-drag.js";

export class ShadowClawRtlSdrRecorder extends BaseElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.recording = false;
    this.chunks = [];
    this.bytes = 0;
  }

  connectedCallback() {
    this.render();
  }

  setReceiverState(state) {
    this.receiverState = state;
  }

  receiveSamples(block) {
    if (!this.recording) return;
    let chunk;
    if (this.format === "ci16_le") {
      chunk = encodeCi16(block.I, block.Q);
    } else if (this.format === "cf32_le") {
      chunk = encodeCf32(block.I, block.Q);
    } else {
      chunk = encodeCi8(block.I, block.Q).buffer;
    }
    this.chunks.push(chunk);
    this.bytes += chunk.byteLength;
    this.updateProgress();
  }

  setSampleRate(sampleRate) {
    this.sampleRate = sampleRate;
  }

  render() {
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; container-type: inline-size; }
        h3 { margin: var(--rtl-sdr-h3-margin, 0); }
        .recorder { display: grid; gap: .55rem; }
        .recorder__grid { display: grid; gap: .55rem; }
        label { color: var(--shadow-claw-text-secondary, #94a3b8); font-size: .78rem; font-weight: 700; }
        input, select, button {
          min-height: 44px; border: 1px solid var(--shadow-claw-border-color, #3b494a);
          border-radius: var(--shadow-claw-radius-s, 6px); background: var(--shadow-claw-bg-primary, #0c1213);
          color: var(--shadow-claw-text-primary, #dfe4e4); padding: .55rem .65rem;
        }
        button { cursor: pointer; }
        button.primary { background: var(--shadow-claw-accent-primary, #bcc2c2); color: var(--shadow-claw-on-primary, #00363c); }
        button:focus-visible, input:focus-visible, select:focus-visible {
          outline: 2px solid var(--shadow-claw-accent-primary, #bcc2c2); outline-offset: 2px;
        }
        .recorder__status { min-height: 44px; color: var(--shadow-claw-text-secondary, #94a3b8); font: .72rem/1.45 var(--shadow-claw-font-mono, monospace); }
        @container (min-width: 520px) { .recorder__grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
      </style>
      <section class="recorder" aria-labelledby="recorder-title">
        <h3 id="recorder-title">IQ Recording</h3>
        <div class="recorder__grid">
          <label for="record-duration">Duration (seconds)</label>
          <input id="record-duration" type="number" min="1" max="3600" step="1" value="5" inputmode="numeric">
          <label for="record-format">SigMF format</label>
          <select id="record-format">
            <option value="ci8" selected>ci8</option>
            <option value="ci16_le">ci16_le</option>
            <option value="cf32_le">cf32_le</option>
          </select>
        </div>
        <div>
          <button class="primary" id="record-start" type="button">Start recording</button>
          <button id="record-stop" type="button" disabled>Stop</button>
        </div>
        <div class="recorder__status" id="record-status" role="status" aria-live="polite">
          Recording is stopped
        </div>
      </section>
    `;
    attachNumberDrag(this.shadowRoot.getElementById("record-duration"));
    this.format = "ci8";
    this.shadowRoot
      .getElementById("record-format")
      .addEventListener("change", (event) => {
        this.format = event.target.value;
        this.updateEstimate();
      });
    this.shadowRoot
      .getElementById("record-duration")
      .addEventListener("input", () => this.updateEstimate());
    this.shadowRoot
      .getElementById("record-start")
      .addEventListener("click", () => this.start());
    this.shadowRoot
      .getElementById("record-stop")
      .addEventListener("click", () => this.stop());
  }

  updateEstimate() {
    const duration =
      Number(this.shadowRoot.getElementById("record-duration").value) || 0;
    const sampleRate =
      this.sampleRate || this.receiverState?.sampleRate || 2048000;
    const bytes = calculateCaptureBytes(sampleRate, duration, this.format);
    this.shadowRoot.getElementById("record-status").textContent =
      `Estimated capture ${bytes.toLocaleString()} bytes`;
  }

  updateProgress() {
    if (!this.shadowRoot) return;
    this.shadowRoot.getElementById("record-status").textContent =
      `Recording ${this.bytes.toLocaleString()} bytes`;
  }

  start() {
    if (this.recording) return;
    this.recording = true;
    this.chunks = [];
    this.bytes = 0;
    this.startedAt = new Date();
    this.shadowRoot.getElementById("record-start").disabled = true;
    this.shadowRoot.getElementById("record-stop").disabled = false;
    this.updateProgress();
  }

  stop() {
    if (!this.recording) return;
    this.recording = false;
    this.shadowRoot.getElementById("record-start").disabled = false;
    this.shadowRoot.getElementById("record-stop").disabled = true;
    this.download();
  }

  download() {
    if (!this.chunks.length) {
      this.shadowRoot.getElementById("record-status").textContent =
        "Recording contained no IQ samples";
      return;
    }
    const base = `shadow-claw-rtl-sdr-${this.startedAt.toISOString().replace(/[:.]/g, "-")}`;
    const data = new Blob(this.chunks, { type: "application/octet-stream" });
    const dataUrl = URL.createObjectURL(data);
    const dataLink = document.createElement("a");
    dataLink.href = dataUrl;
    dataLink.download = `${base}.sigmf-data`;
    dataLink.click();
    setTimeout(() => URL.revokeObjectURL(dataUrl), 1000);

    const receiver = this.receiverState || {};
    const metadata = createSigMfMetadata(
      {
        centerFrequency: receiver.frequency || 100000000,
        sampleRate: this.sampleRate || receiver.sampleRate || 2048000,
        gain: receiver.gain ?? null,
        ppm: receiver.ppm || 0,
        source: receiver.source || "tuner",
      },
      this.startedAt.toISOString(),
      this.format,
    );
    const metadataBlob = new Blob([JSON.stringify(metadata, null, 2)], {
      type: "application/json",
    });
    const metadataUrl = URL.createObjectURL(metadataBlob);
    const metadataLink = document.createElement("a");
    metadataLink.href = metadataUrl;
    metadataLink.download = `${base}.sigmf-meta`;
    metadataLink.click();
    setTimeout(() => URL.revokeObjectURL(metadataUrl), 1000);
    this.shadowRoot.getElementById("record-status").textContent =
      `Recorded ${this.bytes.toLocaleString()} bytes; SigMF pair downloaded`;
  }
}

defineElement("shadow-claw-rtl-sdr-recorder", ShadowClawRtlSdrRecorder);
