import {
  BaseElement,
  defineElement,
} from "shadow-claw/components/shadow-claw-element";
import {
  CaptureController,
  calculateCaptureBytes,
  createSigMfMetadata,
} from "./shadow-claw-rtl-sdr-recording.js";
import { attachNumberDrag } from "./shadow-claw-rtl-sdr-number-drag.js";

export class ShadowClawRtlSdrRecorder extends BaseElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.format = "ci8";
    this.captureMode = "manual";
    this.durationUnit = "seconds";
    this.sampleRate = 2048000;
    this.receiverState = null;
    this._controller = null;
    this._writable = null;
    this._writeFailed = false;
  }

  get recording() {
    return Boolean(this._controller?.recording);
  }

  connectedCallback() {
    this.render();
  }

  setReceiverState(state) {
    this.receiverState = state;
  }

  setSampleRate(sampleRate) {
    this.sampleRate = sampleRate;
  }

  /**
   * Cancel an active capture cleanly (e.g. on retune, stop, gain/rate change,
   * or USB disconnect).
   * @param {string} [reason]
   */
  abortCapture(reason = "receiver state changed") {
    if (!this._controller?.recording) return;
    this._controller.abort(reason);
    this._closeStream(true);
    this._syncButtons(false);
    this._setStatus(`Capture aborted: ${reason}`);
  }

  receiveSamples(block) {
    if (!this._controller?.recording || !block) return;
    const outcome = this._controller.push(block.I, block.Q);
    if (outcome.aborted) {
      this._closeStream(true);
      this._syncButtons(false);
      this._setStatus(`Capture aborted: ${outcome.reason}`);
      return;
    }
    if (this._writable && outcome.accepted) {
      const last = this._controller.chunks.at(-1);
      if (last) {
        this._writable.write(last).catch(() => {
          this._writeFailed = true;
          this.abortCapture("disk write failed");
        });
      }
    }
    this.updateProgress();
    if (outcome.done) {
      void this.stop();
    }
  }

  _targetDurationSeconds() {
    const raw =
      Number(this.shadowRoot?.getElementById("record-duration")?.value) || 5;
    return this.durationUnit === "minutes" ? raw * 60 : raw;
  }

  _syncButtons(recording) {
    const start = this.shadowRoot?.getElementById("record-start");
    const stop = this.shadowRoot?.getElementById("record-stop");
    if (start) start.disabled = recording;
    if (stop) stop.disabled = !recording;
  }

  _setStatus(message) {
    const el = this.shadowRoot?.getElementById("record-status");
    if (el) el.textContent = message;
  }

  async _closeStream(abort = false) {
    const writable = this._writable;
    this._writable = null;
    if (!writable) return;
    try {
      if (abort && typeof writable.abort === "function") {
        await writable.abort();
      } else if (typeof writable.close === "function") {
        await writable.close();
      }
    } catch (_) {}
  }

  render() {
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; width: 100%; min-width: 0; container-type: inline-size; }
        * { box-sizing: border-box; }
        h3 { margin: var(--rtl-sdr-h3-margin, 0); }
        .recorder { display: grid; gap: .55rem; }
        .recorder__grid { display: grid; gap: .55rem; }
        .recorder__field { display: grid; gap: .25rem; min-width: 0; }
        .recorder__actions { display: flex; flex-wrap: wrap; gap: .5rem; }
        label { color: var(--shadow-claw-text-secondary, #94a3b8); font-size: .78rem; font-weight: 700; }
        input, select, button {
          min-height: 44px; min-width: 0;
          border: 1px solid var(--shadow-claw-border-color, #3b494a);
          border-radius: var(--shadow-claw-radius-s, 6px);
          background: var(--shadow-claw-bg-primary, #0c1213);
          color: var(--shadow-claw-text-primary, #dfe4e4);
          padding: .5rem .65rem;
        }
        button { cursor: pointer; font-weight: 700; }
        button.primary { background: var(--shadow-claw-accent-primary, #bcc2c2); color: var(--shadow-claw-on-primary, #00363c); }
        button:focus-visible, input:focus-visible, select:focus-visible {
          outline: 2px solid var(--shadow-claw-accent-primary, #bcc2c2); outline-offset: 2px;
        }
        progress { width: 100%; height: 10px; accent-color: var(--shadow-claw-accent-primary, #bcc2c2); }
        .recorder__status { min-height: 44px; color: var(--shadow-claw-text-secondary, #94a3b8); font: .72rem/1.45 var(--shadow-claw-font-mono, monospace); }
        @container (min-width: 520px) { .recorder__grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
        @supports not (container-type: inline-size) {
          @media (min-width: 520px) { .recorder__grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
        }
      </style>
      <section class="recorder" aria-labelledby="recorder-title">
        <h3 id="recorder-title">IQ Recording</h3>
        <div class="recorder__grid">
          <div class="recorder__field">
            <label for="record-mode">Capture mode</label>
            <select id="record-mode">
              <option value="manual" selected>Manual stop</option>
              <option value="timed">Timed</option>
            </select>
          </div>
          <div class="recorder__field">
            <label for="record-format">SigMF format</label>
            <select id="record-format">
              <option value="ci8" selected>ci8</option>
              <option value="ci16_le">ci16_le</option>
              <option value="cf32_le">cf32_le</option>
            </select>
          </div>
          <div class="recorder__field">
            <label for="record-duration">Duration</label>
            <input id="record-duration" type="number" min="1" max="3600" step="1" value="5" inputmode="numeric">
          </div>
          <div class="recorder__field">
            <label for="record-unit">Duration unit</label>
            <select id="record-unit">
              <option value="seconds" selected>Seconds</option>
              <option value="minutes">Minutes</option>
            </select>
          </div>
        </div>
        <progress id="record-progress" value="0" max="100" hidden aria-label="Recording progress"></progress>
        <div class="recorder__actions">
          <button class="primary" id="record-start" type="button">Start recording</button>
          <button id="record-stop" type="button" disabled>Stop</button>
        </div>
        <div class="recorder__status" id="record-status" role="status" aria-live="polite">
          Recording is stopped
        </div>
      </section>
    `;
    attachNumberDrag(this.shadowRoot.getElementById("record-duration"));
    this.shadowRoot
      .getElementById("record-mode")
      .addEventListener("change", (event) => {
        this.captureMode = event.target.value;
        this.updateEstimate();
      });
    this.shadowRoot
      .getElementById("record-format")
      .addEventListener("change", (event) => {
        this.format = event.target.value;
        this.updateEstimate();
      });
    this.shadowRoot
      .getElementById("record-unit")
      .addEventListener("change", (event) => {
        this.durationUnit = event.target.value;
        this.updateEstimate();
      });
    this.shadowRoot
      .getElementById("record-duration")
      .addEventListener("input", () => this.updateEstimate());
    this.shadowRoot
      .getElementById("record-start")
      .addEventListener("click", () => {
        void this.start();
      });
    this.shadowRoot
      .getElementById("record-stop")
      .addEventListener("click", () => {
        void this.stop();
      });
  }

  updateEstimate() {
    const duration = this._targetDurationSeconds();
    const sampleRate =
      this.sampleRate || this.receiverState?.sampleRate || 2048000;
    const bytes = calculateCaptureBytes(sampleRate, duration, this.format);
    const mb = (bytes / (1024 * 1024)).toFixed(2);
    this._setStatus(
      `Estimated ${this.captureMode} capture: ${bytes.toLocaleString()} bytes (${mb} MiB)`,
    );
  }

  updateProgress() {
    if (!this.shadowRoot || !this._controller) return;
    const elapsed = (
      this._controller.samples / Math.max(1, this._controller.sampleRate)
    ).toFixed(1);
    const progress = this.shadowRoot.getElementById("record-progress");
    if (progress) {
      if (this._controller.targetSamples !== Infinity) {
        progress.hidden = false;
        progress.value = Math.min(
          100,
          Math.round(
            (this._controller.samples / this._controller.targetSamples) * 100,
          ),
        );
      } else {
        progress.hidden = true;
      }
    }
    this._setStatus(
      `Recording ${elapsed}s · ${this._controller.bytes.toLocaleString()} bytes`,
    );
  }

  async start() {
    if (this.recording) return;
    const sampleRate =
      this.sampleRate || this.receiverState?.sampleRate || 2048000;
    const durationSeconds = this._targetDurationSeconds();
    this._writeFailed = false;
    this._controller = new CaptureController({
      mode: this.captureMode,
      format: this.format,
      sampleRate,
      durationSeconds,
    });

    // Prefer File System Access API streaming when supported for large captures.
    const base = `shadow-claw-rtl-sdr-${new Date().toISOString().replace(/[:.]/g, "-")}`;
    if (
      typeof window !== "undefined" &&
      typeof window.showSaveFilePicker === "function"
    ) {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: `${base}.sigmf-data`,
          types: [
            {
              description: "SigMF Data",
              accept: { "application/octet-stream": [".sigmf-data"] },
            },
          ],
        });
        this._writable = await handle.createWritable();
      } catch (_) {
        this._writable = null;
      }
    }

    this._controller.start();
    this._syncButtons(true);
    this.updateProgress();
  }

  async stop() {
    if (!this._controller) return;
    const wasStreamed = Boolean(this._writable);
    const snapshot = this._controller.stop();
    await this._closeStream(false);
    this._syncButtons(false);
    const progress = this.shadowRoot?.getElementById("record-progress");
    if (progress) progress.hidden = true;
    this.download(snapshot, wasStreamed);
  }

  download(snapshot, wasStreamed = false) {
    if (!snapshot?.chunks?.length) {
      this._setStatus("Recording contained no IQ samples");
      return;
    }
    const base = `shadow-claw-rtl-sdr-${(this._controller?.startedAt || new Date()).toISOString().replace(/[:.]/g, "-")}`;

    if (!wasStreamed) {
      const data = new Blob(snapshot.chunks, {
        type: "application/octet-stream",
      });
      const dataUrl = URL.createObjectURL(data);
      const dataLink = document.createElement("a");
      dataLink.href = dataUrl;
      dataLink.download = `${base}.sigmf-data`;
      dataLink.click();
      setTimeout(() => URL.revokeObjectURL(dataUrl), 1000);
    }

    const receiver = this.receiverState || {};
    const metadata = createSigMfMetadata(
      {
        centerFrequency: receiver.frequency || 100000000,
        sampleRate: this.sampleRate || receiver.sampleRate || 2048000,
        gain: receiver.gain ?? null,
        ppm: receiver.ppm || 0,
        source: receiver.source || "tuner",
      },
      (this._controller?.startedAt || new Date()).toISOString(),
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
    this._setStatus(
      `Recorded ${snapshot.bytes.toLocaleString()} bytes (${snapshot.samples.toLocaleString()} samples); SigMF pair ${wasStreamed ? "saved (streamed + meta)" : "downloaded"}`,
    );
  }
}

defineElement("shadow-claw-rtl-sdr-recorder", ShadowClawRtlSdrRecorder);
