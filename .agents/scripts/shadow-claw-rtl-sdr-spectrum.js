import {
  BaseElement,
  defineElement,
} from "shadow-claw/components/shadow-claw-element";
import {
  binToFrequency,
  decimateSpectrum,
  mapDbToHeight,
} from "./shadow-claw-rtl-sdr-spectrum-math.js";

const STYLES = `
:host { display: block; width: 100%; container-type: inline-size; }
* { box-sizing: border-box; }
h3 { margin: var(--rtl-sdr-h3-margin, 0); }
.spectrum {
  display: grid; gap: .55rem; min-width: 0;
  padding: .65rem; border: 1px solid var(--shadow-claw-border-color, #3b494a);
  border-radius: var(--shadow-claw-radius-m, 10px);
  background: var(--shadow-claw-bg-tertiary, #242b2c);
}
.spectrum__header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: .5rem; }
.spectrum__header-left { display: flex; align-items: center; gap: .35rem; min-width: 0; }
.workbench__drag-handle {
  min-width: 44px; min-height: 44px; display: inline-grid; place-items: center;
  border: 0; border-radius: var(--shadow-claw-radius-s, 6px); background: transparent;
  color: var(--shadow-claw-text-secondary, #94a3b8); cursor: grab; touch-action: none;
  font: 700 1.1rem var(--shadow-claw-font-mono, monospace);
}
.workbench__drag-handle:focus-visible { outline: 2px solid var(--shadow-claw-accent-primary, #bcc2c2); outline-offset: 2px; }
.spectrum__title { margin: 0; color: var(--shadow-claw-accent-primary, #bcc2c2); font-size: .86rem; }
.spectrum__controls { display: flex; gap: .5rem; flex-wrap: wrap; }
.spectrum__controls select,
.spectrum__controls button {
  min-height: 44px; border: 1px solid var(--shadow-claw-border-color, #3b494a);
  border-radius: var(--shadow-claw-radius-s, 6px); background: var(--shadow-claw-bg-primary, #0c1213);
  color: var(--shadow-claw-text-primary, #dfe4e4); padding: .55rem .65rem;
}
.spectrum__canvas {
  display: block; width: 100%; height: 180px;
  border: 1px solid var(--shadow-claw-border-color, #3b494a);
  border-radius: var(--shadow-claw-radius-s, 6px);
  background: var(--shadow-claw-bg-primary, #0c1213);
}
.spectrum__readout {
  min-height: 44px; display: flex; align-items: center;
  color: var(--shadow-claw-text-secondary, #94a3b8);
  font: .72rem/1.45 var(--shadow-claw-font-mono, monospace);
}
.spectrum__canvas:focus-visible,
.spectrum__controls select:focus-visible,
.spectrum__controls button:focus-visible {
  outline: 2px solid var(--shadow-claw-accent-primary, #bcc2c2); outline-offset: 2px;
}
@container (min-width: 640px) { .spectrum__canvas { height: 220px; } }
@supports not (container-type: inline-size) {
  @media (min-width: 640px) { .spectrum__canvas { height: 220px; } }
}
`;

export class ShadowClawRtlSdrSpectrum extends BaseElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.centerFrequency = 100000000;
    this.sampleRate = 2048000;
    this.dbFloor = -100;
    this.dbCeiling = 0;
    this.frame = new Float32Array();
  }

  connectedCallback() {
    this.render();
    this._onFrame = (event) => this.setFrame(event.detail);
    window.addEventListener("shadow-claw-rtl-sdr-spectrum", this._onFrame);
  }

  disconnectedCallback() {
    if (this._onFrame) {
      window.removeEventListener("shadow-claw-rtl-sdr-spectrum", this._onFrame);
      this._onFrame = null;
    }
  }

  render() {
    this.shadowRoot.innerHTML = `
      <style>${STYLES}</style>
      <section class="spectrum" aria-labelledby="spectrum-title">
        <div class="spectrum__header">
          <div class="spectrum__header-left">
            <button class="workbench__drag-handle" type="button" draggable="true" data-drag-card="live-spectrum" aria-label="Drag to reorder Live Spectrum" title="Drag or use arrow keys to reorder Live Spectrum">⠿</button>
            <h3 class="spectrum__title" id="spectrum-title">Live Spectrum</h3>
          </div>
          <div class="spectrum__controls" role="toolbar" aria-label="Spectrum controls">
            <select id="fft-size" aria-label="FFT size">
              ${[512, 1024, 2048, 4096, 8192]
                .map(
                  (size) =>
                    `<option value="${size}" ${size === 2048 ? "selected" : ""}>FFT ${size}</option>`,
                )
                .join("")}
            </select>
            <button id="pause-spectrum" type="button" aria-pressed="false">Pause</button>
          </div>
        </div>
        <canvas
          class="spectrum__canvas"
          id="spectrum-canvas"
          width="280"
          height="180"
          role="img"
          aria-label="Live frequency spectrum"
          tabindex="0"
        ></canvas>
        <div class="spectrum__readout" id="spectrum-readout" role="status" aria-live="polite">
          Waiting for spectrum data
        </div>
      </section>
    `;
    this._canvas = this.shadowRoot.getElementById("spectrum-canvas");
    this._readout = this.shadowRoot.getElementById("spectrum-readout");
    this._paused = false;
    this._pauseButton = this.shadowRoot.getElementById("pause-spectrum");
    this._pauseButton.addEventListener("click", () => {
      this._paused = !this._paused;
      this._pauseButton.setAttribute("aria-pressed", String(this._paused));
      this._pauseButton.textContent = this._paused ? "Resume" : "Pause";
    });
    this._canvas.addEventListener("pointermove", (event) =>
      this.onPointer(event),
    );
    this._canvas.addEventListener("keydown", (event) => this.onKeydown(event));
    if (typeof ResizeObserver !== "undefined") {
      this._resizeObserver = new ResizeObserver(() => this.resizeCanvas());
      this._resizeObserver.observe(this);
    }
    this.resizeCanvas();
  }

  setFrame(detail) {
    if (this._paused) return;
    this.centerFrequency =
      Number(detail?.centerFrequency) || this.centerFrequency;
    this.sampleRate = Number(detail?.sampleRate) || this.sampleRate;
    if (detail?.spectrum instanceof Float32Array) {
      this.frame = detail.spectrum;
      this.draw();
    }
  }

  resizeCanvas() {
    if (!this._canvas) return;
    const rect = this._canvas.getBoundingClientRect();
    const ratio = Math.min(2, globalThis.devicePixelRatio || 1);
    const width = Math.max(1, Math.round((rect.width || 280) * ratio));
    const height = Math.max(1, Math.round((rect.height || 180) * ratio));
    if (this._canvas.width !== width || this._canvas.height !== height) {
      this._canvas.width = width;
      this._canvas.height = height;
    }
    this.draw();
  }

  getCursorFrequency(fraction) {
    return (
      this.centerFrequency -
      this.sampleRate / 2 +
      Math.max(0, Math.min(1, fraction)) * this.sampleRate
    );
  }

  onPointer(event) {
    const rect = this._canvas.getBoundingClientRect();
    const fraction = rect.width
      ? (event.clientX - rect.left) / rect.width
      : 0.5;
    const frequency = this.getCursorFrequency(fraction);
    const bin = Math.max(
      0,
      Math.min(this.frame.length - 1, Math.round(fraction * this.frame.length)),
    );
    const db = this.frame[bin];
    this.updateReadout(frequency, db);
  }

  onKeydown(event) {
    const step = event.shiftKey ? 100000 : 10000;
    let frequency = null;
    if (event.key === "ArrowLeft") frequency = this.centerFrequency - step;
    if (event.key === "ArrowRight") frequency = this.centerFrequency + step;
    if (event.key === "Home")
      frequency = this.centerFrequency - this.sampleRate / 2;
    if (event.key === "End")
      frequency = this.centerFrequency + this.sampleRate / 2;
    if (frequency !== null) {
      event.preventDefault();
      this.dispatchEvent(
        new CustomEvent("rtl-sdr-tune", {
          bubbles: true,
          composed: true,
          detail: { frequency: Math.round(frequency) },
        }),
      );
    }
  }

  updateReadout(frequency, db) {
    if (!this._readout) return;
    const dbText = Number.isFinite(db) ? `${db.toFixed(1)} dB` : "no level";
    this._readout.textContent = `Cursor ${(frequency / 1000000).toFixed(6)} MHz · ${dbText}`;
  }

  draw() {
    if (!this._canvas) return;
    const context = this._canvas.getContext("2d");
    if (!context) return;
    const width = this._canvas.width;
    const height = this._canvas.height;
    context.clearRect(0, 0, width, height);
    context.fillStyle =
      getComputedStyle(this)
        .getPropertyValue("--shadow-claw-bg-primary")
        .trim() || "#0c1213";
    context.fillRect(0, 0, width, height);

    context.strokeStyle = "rgba(188, 194, 194, 0.16)";
    context.lineWidth = 1;
    context.beginPath();
    for (const fraction of [0.25, 0.5, 0.75]) {
      context.moveTo(width * fraction, 0);
      context.lineTo(width * fraction, height);
    }
    context.stroke();

    context.strokeStyle = "rgba(188, 194, 194, 0.24)";
    context.fillStyle = "rgba(223, 228, 228, 0.72)";
    context.font = "10px ui-monospace, monospace";
    context.textAlign = "right";
    context.textBaseline = "middle";
    context.beginPath();
    for (const db of [0, -20, -40, -60, -80, -100]) {
      const y = mapDbToHeight(db, this.dbFloor, this.dbCeiling) * height;
      context.moveTo(0, y);
      context.lineTo(width, y);
      context.fillText(`${db}`, width - 4, y - 7);
    }
    context.stroke();

    if (!this.frame.length) {
      this._readout.textContent = "Waiting for spectrum data";
      return;
    }

    const samples = decimateSpectrum(this.frame, Math.max(1, width));
    context.beginPath();
    for (let index = 0; index < samples.length; index += 1) {
      const db = Math.max(
        this.dbFloor,
        Math.min(this.dbCeiling, samples[index]),
      );
      const y = mapDbToHeight(db, this.dbFloor, this.dbCeiling) * height;
      const x = (index / Math.max(1, samples.length - 1)) * width;
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.strokeStyle =
      getComputedStyle(this)
        .getPropertyValue("--shadow-claw-accent-primary")
        .trim() || "#bcc2c2";
    context.lineWidth = 1.5;
    context.stroke();

    if (this.frame.length) {
      const peakIndex = this.frame.reduce(
        (peak, value, index) => (value > this.frame[peak] ? index : peak),
        0,
      );
      const peakFrequency = binToFrequency(
        peakIndex,
        this.frame.length,
        this.centerFrequency,
        this.sampleRate,
      );
      this.updateReadout(peakFrequency, this.frame[peakIndex]);
    }
  }
}

defineElement("shadow-claw-rtl-sdr-spectrum", ShadowClawRtlSdrSpectrum);
