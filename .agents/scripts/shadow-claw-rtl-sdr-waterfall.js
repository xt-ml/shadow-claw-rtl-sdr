import {
  BaseElement,
  defineElement,
} from "shadow-claw/components/shadow-claw-element";
import {
  decimateSpectrum,
  renderWaterfallImageData,
  shiftWaterfallHistory,
  sliceSpectrumForView,
} from "./shadow-claw-rtl-sdr-spectrum-math.js";
import {
  isElementVisiblyActive,
  resizeCanvasForDpr,
} from "./shadow-claw-rtl-sdr-canvas-utils.js";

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
.waterfall__actions { margin-left: auto; display: flex; align-items: center; gap: .4rem; }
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
    this.capacity = 64;
    this.dbFloor = -100;
    this.dbCeiling = -20;
    this.palette = "neutral";
    this.zoom = 1;
    this.panHz = 0;
    this.centerFrequency = 100000000;
    this.sampleRate = 2048000;
    this._frameTimer = null;
    this._pendingDetail = null;
    this._paused = false;
  }

  connectedCallback() {
    this.render();
    this._onFrame = (event) => this.addFrame(event.detail);
    this._onVisibilityChange = () => {
      if (!isElementVisiblyActive(this) && this._frameTimer !== null) {
        clearTimeout(this._frameTimer);
        this._frameTimer = null;
        this._pendingDetail = null;
      } else if (isElementVisiblyActive(this)) {
        this.draw();
      }
    };
    window.addEventListener("shadow-claw-rtl-sdr-spectrum", this._onFrame);
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this._onVisibilityChange);
    }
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
    if (this._onVisibilityChange && typeof document !== "undefined") {
      document.removeEventListener(
        "visibilitychange",
        this._onVisibilityChange,
      );
      this._onVisibilityChange = null;
    }
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }
  }

  /**
   * Sync display options from workbench or spectrum settings.
   * @param {{ dbFloor?: number, dbCeiling?: number, palette?: "neutral" | "warm" | "cool", waterfallDepth?: number }} settings
   */
  setSettings(settings = {}) {
    if (Number.isFinite(Number(settings.dbFloor))) {
      this.dbFloor = Number(settings.dbFloor);
    }
    if (Number.isFinite(Number(settings.dbCeiling))) {
      this.dbCeiling = Number(settings.dbCeiling);
    }
    if (["neutral", "warm", "cool", "cubehelix"].includes(settings.palette)) {
      this.palette = settings.palette;
    }
    if (Number.isFinite(Number(settings.zoom))) {
      this.zoom = Math.max(1, Math.min(16, Number(settings.zoom)));
    }
    if (Number.isFinite(Number(settings.panHz))) {
      this.panHz = Number(settings.panHz);
    }
    if (
      Number.isFinite(Number(settings.waterfallDepth)) &&
      Number(settings.waterfallDepth) > 0
    ) {
      this.capacity = Math.max(
        16,
        Math.min(128, Math.round(Number(settings.waterfallDepth))),
      );
      if (this.history.length > this.capacity) {
        this.history = this.history.slice(this.history.length - this.capacity);
      }
    }
    this.draw();
  }

  /**
   * Shift existing waterfall rows horizontally when tuning to a new center
   * frequency so prior signals remain aligned with their RF frequency.
   * @param {number} newCenterFrequency
   * @param {number} [sampleRate]
   */
  shiftFrequency(newCenterFrequency, sampleRate = this.sampleRate) {
    const nextFreq = Number(newCenterFrequency);
    if (!Number.isFinite(nextFreq) || nextFreq <= 0) return;
    if (this.centerFrequency && sampleRate > 0 && this.history.length) {
      const delta = nextFreq - this.centerFrequency;
      if (delta !== 0) {
        this.history = shiftWaterfallHistory(
          this.history,
          delta,
          sampleRate,
          this.dbFloor,
        );
        this.draw();
      }
    }
    this.centerFrequency = nextFreq;
    if (Number.isFinite(Number(sampleRate)) && Number(sampleRate) > 0) {
      this.sampleRate = Number(sampleRate);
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
        >Time history frequency waterfall. See frame count readout below.</canvas>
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

  _updateIntervalMs() {
    if (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return 500;
    }
    return 100;
  }

  addFrame(detail) {
    if (!isElementVisiblyActive(this)) return;
    if (this._paused) return;
    if (
      !(detail?.spectrum instanceof Float32Array) ||
      !detail.spectrum.length
    ) {
      return;
    }
    this._pendingDetail = detail;
    if (this._frameTimer !== null) return;
    this._frameTimer = setTimeout(() => {
      this._frameTimer = null;
      const pending = this._pendingDetail;
      this._pendingDetail = null;
      if (!pending || !isElementVisiblyActive(this) || this._paused) return;
      const width = this._canvas?.width || 280;
      const cf = Number(pending.centerFrequency) || this.centerFrequency;
      const sr = Number(pending.sampleRate) || this.sampleRate;
      if (cf !== this.centerFrequency && this.history.length) {
        this.history = shiftWaterfallHistory(
          this.history,
          cf - this.centerFrequency,
          sr,
          this.dbFloor,
        );
      }
      this.centerFrequency = cf;
      this.sampleRate = sr;
      this.history.push(decimateSpectrum(pending.spectrum, width));
      if (this.history.length > this.capacity) this.history.shift();
      this.draw();
    }, this._updateIntervalMs());
  }

  resizeCanvas() {
    if (!this._canvas) return;
    resizeCanvasForDpr(this._canvas, {
      maxDpr: 1,
      fallbackWidth: 280,
      fallbackHeight: 220,
    });
    this.draw();
  }

  draw() {
    if (!this._canvas) return;
    const context =
      typeof this._canvas.getContext === "function"
        ? this._canvas.getContext("2d")
        : null;
    if (!context) {
      if (this._status) {
        this._status.textContent =
          "Canvas 2D context unavailable; waterfall disabled";
      }
      return;
    }
    const width = this._canvas.width;
    const height = this._canvas.height;
    const visibleHistory =
      this.zoom > 1
        ? this.history.map((row) =>
            decimateSpectrum(
              sliceSpectrumForView(
                row,
                this.centerFrequency,
                this.sampleRate,
                this.zoom,
                this.panHz,
              ),
              width,
            ),
          )
        : this.history;
    renderWaterfallImageData(context, visibleHistory, {
      width,
      height,
      capacity: this.capacity,
      dbFloor: this.dbFloor,
      dbCeiling: this.dbCeiling,
      palette: this.palette,
    });
    if (!this._status) return;
    if (!this.history.length) {
      this._status.textContent = "Waiting for waterfall data";
      return;
    }
    this._status.textContent = this._paused
      ? `Paused · ${this.history.length} of ${this.capacity} waterfall frames`
      : `${this.history.length} of ${this.capacity} waterfall frames`;
  }
}

defineElement("shadow-claw-rtl-sdr-waterfall", ShadowClawRtlSdrWaterfall);
