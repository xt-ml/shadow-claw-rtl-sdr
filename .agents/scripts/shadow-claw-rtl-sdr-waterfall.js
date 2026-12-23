import {
  BaseElement,
  defineElement,
} from "shadow-claw/components/shadow-claw-element";
import {
  decimateSpectrum,
  waterfallBandHeight,
  waterfallRowHeight,
} from "./shadow-claw-rtl-sdr-spectrum-math.js";

const STYLES = `
:host { display: block; width: 100%; container-type: inline-size; }
* { box-sizing: border-box; }
h3 { margin: var(--rtl-sdr-h3-margin, 0); }
.waterfall {
  display: grid; gap: .55rem; min-width: 0; padding: .65rem;
  border: 1px solid var(--shadow-claw-border-color, #3b494a);
  border-radius: var(--shadow-claw-radius-m, 10px);
  background: var(--shadow-claw-bg-tertiary, #242b2c);
}
.waterfall__title { margin: 0; color: var(--shadow-claw-accent-primary, #bcc2c2); font-size: .86rem; }
.waterfall__header { display: flex; align-items: center; gap: .35rem; min-width: 0; }
.waterfall__actions { margin-left: auto; display: flex; align-items: center; }
.waterfall__pause {
  min-height: 44px;
  border: 1px solid var(--shadow-claw-border-color, #3b494a);
  border-radius: var(--shadow-claw-radius-s, 6px);
  background: var(--shadow-claw-bg-primary, #0c1213);
  color: var(--shadow-claw-text-primary, #dfe4e4);
  padding: .55rem .75rem;
  cursor: pointer;
  font: 600 .78rem var(--shadow-claw-font-mono, monospace);
}
.waterfall__pause:focus-visible {
  outline: 2px solid var(--shadow-claw-accent-primary, #bcc2c2);
  outline-offset: 2px;
}
.workbench__drag-handle {
  min-width: 44px; min-height: 44px; display: inline-grid; place-items: center;
  border: 0; border-radius: var(--shadow-claw-radius-s, 6px); background: transparent;
  color: var(--shadow-claw-text-secondary, #94a3b8); cursor: grab; touch-action: none;
  font: 700 1.1rem var(--shadow-claw-font-mono, monospace);
}
.workbench__drag-handle:focus-visible { outline: 2px solid var(--shadow-claw-accent-primary, #bcc2c2); outline-offset: 2px; }
.waterfall__canvas {
  display: block; width: 100%; height: 220px;
  border: 1px solid var(--shadow-claw-border-color, #3b494a);
  border-radius: var(--shadow-claw-radius-s, 6px);
  background: var(--shadow-claw-bg-primary, #0c1213);
}
.waterfall__status {
  min-height: 44px; display: flex; align-items: center;
  color: var(--shadow-claw-text-secondary, #94a3b8);
  font: .72rem/1.45 var(--shadow-claw-font-mono, monospace);
}
.waterfall__canvas:focus-visible {
  outline: 2px solid var(--shadow-claw-accent-primary, #bcc2c2); outline-offset: 2px;
}
@container (min-width: 640px) { .waterfall__canvas { height: 280px; } }
@supports not (container-type: inline-size) {
  @media (min-width: 640px) { .waterfall__canvas { height: 280px; } }
}
`;

export class ShadowClawRtlSdrWaterfall extends BaseElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.history = [];
    this._frameTimer = null;
    this._pendingDetail = null;
    this._paused = false;
    this._paused = false;
  }

  connectedCallback() {
    this.render();
    this._onFrame = (event) => this.addFrame(event.detail);
    window.addEventListener("shadow-claw-rtl-sdr-spectrum", this._onFrame);
  }

  disconnectedCallback() {
    if (this._frameTimer !== null) {
      clearTimeout(this._frameTimer);
      this._frameTimer = null;
    }
    if (this._onFrame) {
      window.removeEventListener("shadow-claw-rtl-sdr-spectrum", this._onFrame);
      this._onFrame = null;
    }
  }

  get paused() {
    return this._paused;
  }

  set paused(value) {
    this._paused = Boolean(value);
    if (this._pauseButton) {
      this._pauseButton.setAttribute("aria-pressed", String(this._paused));
      this._pauseButton.textContent = this._paused ? "Resume" : "Pause";
      this._pauseButton.title = this._paused
        ? "Resume waterfall history"
        : "Pause waterfall history";
    }
    if (this._paused) {
      this._pendingDetail = null;
      if (this._frameTimer !== null) {
        clearTimeout(this._frameTimer);
        this._frameTimer = null;
      }
    }
    this.draw();
  }

  render() {
    this.shadowRoot.innerHTML = `
      <style>${STYLES}</style>
      <section class="waterfall" aria-labelledby="waterfall-title">
        <div class="waterfall__header">
          <button class="workbench__drag-handle" type="button" draggable="true" data-drag-card="waterfall-history" aria-label="Drag to reorder Waterfall History" title="Drag or use arrow keys to reorder Waterfall History">⠿</button>
          <h3 class="waterfall__title" id="waterfall-title">Waterfall History</h3>
          <div class="waterfall__actions">
            <button class="waterfall__pause" id="waterfall-pause" type="button" aria-pressed="false" title="Pause waterfall history">Pause</button>
          </div>
        </div>
        <canvas
          class="waterfall__canvas"
          id="waterfall-canvas"
          width="280"
          height="220"
          role="img"
          aria-label="Time history frequency waterfall"
          tabindex="0"
        ></canvas>
        <div class="waterfall__status" id="waterfall-status" role="status" aria-live="polite">
          Waiting for waterfall data
        </div>
      </section>
    `;
    this._canvas = this.shadowRoot.getElementById("waterfall-canvas");
    this._status = this.shadowRoot.getElementById("waterfall-status");
    this._pauseButton = this.shadowRoot.getElementById("waterfall-pause");
    this._pauseButton?.addEventListener("click", () => {
      this.paused = !this._paused;
    });
    if (typeof ResizeObserver !== "undefined") {
      this._resizeObserver = new ResizeObserver(() => this.resizeCanvas());
      this._resizeObserver.observe(this);
    }
    this.resizeCanvas();
  }

  addFrame(detail) {
    if (this.hidden || this.classList?.contains("hidden")) return;
    if (this._paused) return;
    if (!(detail?.spectrum instanceof Float32Array)) return;
    this._pendingDetail = detail;
    if (this._frameTimer !== null) return;
    this._frameTimer = setTimeout(() => {
      this._frameTimer = null;
      const pending = this._pendingDetail;
      this._pendingDetail = null;
      if (!pending) return;
      const width = this._canvas?.width || 280;
      this.history.push(decimateSpectrum(pending.spectrum, width));
      if (this.history.length > 64) this.history.shift();
      this.draw();
    }, 100);
  }

  resizeCanvas() {
    if (!this._canvas) return;
    const rect = this._canvas.getBoundingClientRect();
    const ratio = 1;
    const width = Math.max(1, Math.round((rect.width || 280) * ratio));
    const height = Math.max(1, Math.round((rect.height || 220) * ratio));
    if (this._canvas.width !== width || this._canvas.height !== height) {
      this._canvas.width = width;
      this._canvas.height = height;
    }
    this.draw();
  }

  colorForDb(db) {
    const normalized = Math.max(0, Math.min(1, (db + 100) / 80));
    const level = Math.round(24 + normalized * 191);
    return `rgb(${level}, ${level}, ${level})`;
  }

  draw() {
    if (!this._canvas) return;
    const context = this._canvas.getContext("2d");
    if (!context) return;
    const width = this._canvas.width;
    const height = this._canvas.height;
    context.fillStyle =
      getComputedStyle(this)
        .getPropertyValue("--shadow-claw-bg-primary")
        .trim() || "#0c1213";
    context.fillRect(0, 0, width, height);
    if (!this.history.length) {
      this._status.textContent = "Waiting for waterfall data";
      return;
    }

    const capacity = 64;
    const historyLength = Math.min(capacity, this.history.length);
    const rowHeight = waterfallRowHeight(height, capacity);
    const bandHeight = waterfallBandHeight(height, historyLength, capacity);
    const bandTop = Math.max(0, height - bandHeight);
    for (
      let historyIndex = 0;
      historyIndex < historyLength;
      historyIndex += 1
    ) {
      const row =
        this.history[this.history.length - historyLength + historyIndex];
      const image = context.createImageData(width, 1);
      for (let index = 0; index < width; index += 1) {
        const db = row[index] ?? -Infinity;
        const normalized = Math.max(0, Math.min(1, (db + 100) / 80));
        const level = Math.round(24 + normalized * 191);
        image.data[index * 4] = level;
        image.data[index * 4 + 1] = level;
        image.data[index * 4 + 2] = level;
        image.data[index * 4 + 3] = 255;
      }
      const destinationStart = Math.round(bandTop + historyIndex * rowHeight);
      const destinationEnd = Math.round(
        bandTop + (historyIndex + 1) * rowHeight,
      );
      for (let y = destinationStart; y < destinationEnd && y < height; y += 1) {
        context.putImageData(image, 0, y);
      }
    }
    this._status.textContent = this._paused
      ? `Paused · ${this.history.length} of 64 waterfall frames`
      : `${this.history.length} of 64 waterfall frames`;
  }
}

defineElement("shadow-claw-rtl-sdr-waterfall", ShadowClawRtlSdrWaterfall);
