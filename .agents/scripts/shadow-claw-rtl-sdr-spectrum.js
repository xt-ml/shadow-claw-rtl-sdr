import {
  BaseElement,
  defineElement,
} from "shadow-claw/components/shadow-claw-element";
import {
  clampPanOffset,
  clampZoom,
  computeFrequencyTicks,
  computePassbandDrag,
  decimateSpectrum,
  fractionToFrequency,
  frequencyToFraction,
  mapDbToHeight,
  paletteColorForNormalized,
  sanitizeSpectrumFrame,
  sliceSpectrumForView,
  viewSpan,
} from "./shadow-claw-rtl-sdr-spectrum-math.js";
import {
  isElementVisiblyActive,
  resizeCanvasForDpr,
} from "./shadow-claw-rtl-sdr-canvas-utils.js";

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
.spectrum__controls { display: flex; gap: .4rem; flex-wrap: wrap; align-items: center; }
.spectrum__controls select,
.spectrum__controls button,
.spectrum__controls input {
  min-height: 44px; border: 1px solid var(--shadow-claw-border-color, #3b494a);
  border-radius: var(--shadow-claw-radius-s, 6px); background: var(--shadow-claw-bg-primary, #0c1213);
  color: var(--shadow-claw-text-primary, #dfe4e4); padding: .45rem .6rem;
  font: 600 .76rem var(--shadow-claw-font-mono, monospace);
}
.spectrum__controls button { cursor: pointer; }
.spectrum__field { display: inline-flex; align-items: center; gap: .25rem; color: var(--shadow-claw-text-secondary, #94a3b8); font-size: .72rem; }
.spectrum__field input { width: 4.4rem; }
.spectrum__db-bar {
  display: flex; align-items: center; gap: .5rem;
  font: .7rem/1 var(--shadow-claw-font-mono, monospace);
  color: var(--shadow-claw-text-secondary, #94a3b8);
}
.spectrum__db-gradient {
  flex: 1 1 auto; height: 10px; border-radius: 999px;
  border: 1px solid var(--shadow-claw-border-color, #3b494a);
}
.spectrum__pan-row {
  display: flex; align-items: center; gap: .5rem;
  color: var(--shadow-claw-text-secondary, #94a3b8);
  font: .72rem/1 var(--shadow-claw-font-mono, monospace);
}
.spectrum__pan-row[hidden] { display: none !important; }
.spectrum__pan-row input[type="range"] {
  flex: 1 1 auto; min-height: 44px; accent-color: var(--shadow-claw-accent-primary, #bcc2c2);
}
.spectrum__canvas {
  display: block; width: 100%; height: 180px; touch-action: none;
  border: 1px solid var(--shadow-claw-border-color, #3b494a);
  border-radius: var(--shadow-claw-radius-s, 6px);
  background: var(--shadow-claw-bg-primary, #0c1213);
}
.spectrum__readout {
  min-height: 44px; display: flex; align-items: center; flex-wrap: wrap; gap: .5rem;
  color: var(--shadow-claw-text-secondary, #94a3b8);
  font: .72rem/1.45 var(--shadow-claw-font-mono, monospace);
}
.spectrum__canvas:focus-visible,
.spectrum__controls select:focus-visible,
.spectrum__controls button:focus-visible,
.spectrum__controls input:focus-visible,
.spectrum__pan-row input:focus-visible {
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
    this.fftSize = 2048;
    this.palette = "neutral";
    this.zoom = 1;
    this.panHz = 0;
    this.vfos = [];
    this.selectedVfoId = null;
    this.frame = new Float32Array();
    this._paused = false;
    this._dragging = false;
    this._dragMode = "pan";
    this._dragStartX = 0;
    this._dragStartPan = 0;
    this._dragVfoStart = null;
    this._dragMoved = false;
    this._cursorFraction = 0.5;
  }

  connectedCallback() {
    this.render();
    this._onFrame = (event) => this.setFrame(event.detail);
    this._onVisibilityChange = () => {
      if (isElementVisiblyActive(this)) this.draw();
    };
    window.addEventListener("shadow-claw-rtl-sdr-spectrum", this._onFrame);
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this._onVisibilityChange);
    }
  }

  disconnectedCallback() {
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

  setSettings(settings = {}) {
    if (Number.isFinite(Number(settings.fftSize))) {
      this.fftSize = Number(settings.fftSize);
      const sel = this.shadowRoot?.getElementById("fft-size");
      if (sel) sel.value = String(this.fftSize);
    }
    if (Number.isFinite(Number(settings.dbFloor))) {
      this.dbFloor = Math.max(-140, Math.min(-10, Number(settings.dbFloor)));
      const inp = this.shadowRoot?.getElementById("db-floor");
      if (inp) inp.value = String(this.dbFloor);
    }
    if (Number.isFinite(Number(settings.dbCeiling))) {
      this.dbCeiling = Math.max(
        this.dbFloor + 10,
        Math.min(20, Number(settings.dbCeiling)),
      );
      const inp = this.shadowRoot?.getElementById("db-ceiling");
      if (inp) inp.value = String(this.dbCeiling);
    }
    if (["neutral", "warm", "cool", "cubehelix"].includes(settings.palette)) {
      this.palette = settings.palette;
      const sel = this.shadowRoot?.getElementById("spectrum-palette");
      if (sel) sel.value = this.palette;
    }
    if (Number.isFinite(Number(settings.zoom))) {
      this.zoom = clampZoom(settings.zoom);
      this.panHz = clampPanOffset(this.panHz, this.sampleRate, this.zoom);
    }
    if (Number.isFinite(Number(settings.panHz))) {
      this.panHz = clampPanOffset(settings.panHz, this.sampleRate, this.zoom);
    }
    this._syncRangeUi();
    this.draw();
  }

  setVfos(vfos, selectedVfoId = null) {
    this.vfos = Array.isArray(vfos) ? vfos : [];
    this.selectedVfoId = selectedVfoId;
    this.draw();
  }

  setPaused(paused) {
    this._paused = Boolean(paused);
    if (this._pauseButton) {
      this._pauseButton.setAttribute("aria-pressed", String(this._paused));
      this._pauseButton.textContent = this._paused ? "Resume" : "Pause";
    }
    if (this._paused && this._readout) {
      this._readout.textContent = "Spectrum paused";
    } else {
      this.draw();
    }
  }

  _syncRangeUi() {
    const grad = this.shadowRoot?.getElementById("db-gradient");
    const floorLbl = this.shadowRoot?.getElementById("db-floor-label");
    const ceilLbl = this.shadowRoot?.getElementById("db-ceil-label");
    if (grad) {
      const stops = [0, 0.25, 0.5, 0.75, 1]
        .map((t) => {
          const [r, g, b] = paletteColorForNormalized(t, this.palette);
          return `rgb(${r},${g},${b}) ${Math.round(t * 100)}%`;
        })
        .join(", ");
      grad.style.background = `linear-gradient(90deg, ${stops})`;
    }
    if (floorLbl) floorLbl.textContent = `${this.dbFloor} dB`;
    if (ceilLbl) ceilLbl.textContent = `${this.dbCeiling} dB`;

    const panRow = this.shadowRoot?.getElementById("pan-row");
    const panInput = this.shadowRoot?.getElementById("pan-slider");
    if (panRow && panInput) {
      const maxPan = Math.max(
        0,
        (this.sampleRate - viewSpan(this.sampleRate, this.zoom)) / 2,
      );
      panRow.hidden = this.zoom <= 1 || maxPan <= 0;
      panInput.min = String(-Math.round(maxPan));
      panInput.max = String(Math.round(maxPan));
      panInput.value = String(Math.round(this.panHz));
    }
  }

  _detectPassbandDragMode(fraction) {
    const vfo = this.vfos.find((item) => item.id === this.selectedVfoId);
    if (!vfo) return { mode: "pan", vfo: null };
    const centerFrac = frequencyToFraction(
      vfo.frequency,
      this.centerFrequency,
      this.sampleRate,
      this.zoom,
      this.panHz,
    );
    const halfBw = (vfo.bandwidth || 0) / 2;
    const leftFrac = frequencyToFraction(
      vfo.frequency - halfBw,
      this.centerFrequency,
      this.sampleRate,
      this.zoom,
      this.panHz,
    );
    const rightFrac = frequencyToFraction(
      vfo.frequency + halfBw,
      this.centerFrequency,
      this.sampleRate,
      this.zoom,
      this.panHz,
    );
    if (Math.abs(fraction - leftFrac) < 0.025) return { mode: "left", vfo };
    if (Math.abs(fraction - rightFrac) < 0.025) return { mode: "right", vfo };
    if (Math.abs(fraction - centerFrac) < 0.02) return { mode: "center", vfo };
    return { mode: "pan", vfo: null };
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
                    `<option value="${size}" ${size === this.fftSize ? "selected" : ""}>FFT ${size}</option>`,
                )
                .join("")}
            </select>
            <select id="spectrum-palette" aria-label="Spectrum palette">
              <option value="neutral" ${this.palette === "neutral" ? "selected" : ""}>Neutral</option>
              <option value="cubehelix" ${this.palette === "cubehelix" ? "selected" : ""}>CubeHelix</option>
              <option value="warm" ${this.palette === "warm" ? "selected" : ""}>Warm</option>
              <option value="cool" ${this.palette === "cool" ? "selected" : ""}>Cool</option>
            </select>
            <label class="spectrum__field" for="db-floor">Floor
              <input id="db-floor" type="number" min="-140" max="-10" step="5" value="${this.dbFloor}" aria-label="Spectrum floor in dB">
            </label>
            <label class="spectrum__field" for="db-ceiling">Ceil
              <input id="db-ceiling" type="number" min="-40" max="20" step="5" value="${this.dbCeiling}" aria-label="Spectrum ceiling in dB">
            </label>
            <button id="zoom-out" type="button" aria-label="Zoom out spectrum">−</button>
            <button id="zoom-in" type="button" aria-label="Zoom in spectrum">+</button>
            <button id="zoom-reset" type="button" aria-label="Reset spectrum zoom">1×</button>
            <button id="export-snapshot" type="button" aria-label="Export spectrum snapshot">Export</button>
            <button id="pause-spectrum" type="button" aria-pressed="false">Pause</button>
            <button id="focus-spectrum" type="button" aria-pressed="false" aria-label="Toggle spectrum focus view">Focus</button>
          </div>
        </div>
        <div class="spectrum__db-bar" aria-hidden="true">
          <span id="db-floor-label">${this.dbFloor} dB</span>
          <span class="spectrum__db-gradient" id="db-gradient"></span>
          <span id="db-ceil-label">${this.dbCeiling} dB</span>
        </div>
        <canvas
          class="spectrum__canvas"
          id="spectrum-canvas"
          width="280"
          height="180"
          role="img"
          aria-label="Live frequency spectrum (arrows tune, brackets adjust VFO bandwidth, PageUp/PageDown zoom)"
          tabindex="0"
        >Live frequency spectrum. Use the textual readout below for frequency and dB levels.</canvas>
        <div class="spectrum__pan-row" id="pan-row" hidden>
          <label for="pan-slider">Pan</label>
          <input id="pan-slider" type="range" min="0" max="0" step="1000" value="0" aria-label="Pan zoomed spectrum">
        </div>
        <div class="spectrum__readout" id="spectrum-readout" role="status" aria-live="polite">
          Waiting for spectrum data
        </div>
      </section>
    `;
    this._canvas = this.shadowRoot.getElementById("spectrum-canvas");
    this._readout = this.shadowRoot.getElementById("spectrum-readout");
    this._pauseButton = this.shadowRoot.getElementById("pause-spectrum");
    this._focusButton = this.shadowRoot.getElementById("focus-spectrum");

    this._pauseButton.addEventListener("click", () => {
      this.setPaused(!this._paused);
    });
    this.shadowRoot
      .getElementById("fft-size")
      .addEventListener("change", (event) => {
        const fftSize = Number(event.target.value) || 2048;
        this.fftSize = fftSize;
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-fft-size", {
            bubbles: true,
            composed: true,
            detail: { fftSize },
          }),
        );
        this._emitSettings();
      });
    this.shadowRoot
      .getElementById("spectrum-palette")
      .addEventListener("change", (event) => {
        this.palette = event.target.value;
        this._syncRangeUi();
        this._emitSettings();
        this.draw();
      });
    this.shadowRoot
      .getElementById("db-floor")
      .addEventListener("change", (event) => {
        const next = Number(event.target.value);
        if (Number.isFinite(next) && next < this.dbCeiling - 5) {
          this.dbFloor = Math.max(-140, Math.min(-10, next));
          this._syncRangeUi();
          this._emitSettings();
          this.draw();
        }
      });
    this.shadowRoot
      .getElementById("db-ceiling")
      .addEventListener("change", (event) => {
        const next = Number(event.target.value);
        if (Number.isFinite(next) && next > this.dbFloor + 5) {
          this.dbCeiling = Math.max(-40, Math.min(20, next));
          this._syncRangeUi();
          this._emitSettings();
          this.draw();
        }
      });
    this.shadowRoot
      .getElementById("pan-slider")
      .addEventListener("input", (event) => {
        this.panHz = clampPanOffset(
          Number(event.target.value),
          this.sampleRate,
          this.zoom,
        );
        this._emitSettings();
        this.draw();
      });
    this.shadowRoot
      .getElementById("zoom-in")
      .addEventListener("click", () => this.adjustZoom(this.zoom * 2));
    this.shadowRoot
      .getElementById("zoom-out")
      .addEventListener("click", () => this.adjustZoom(this.zoom / 2));
    this.shadowRoot
      .getElementById("zoom-reset")
      .addEventListener("click", () => {
        this.zoom = 1;
        this.panHz = 0;
        this._syncRangeUi();
        this._emitSettings();
        this.draw();
      });
    this.shadowRoot
      .getElementById("export-snapshot")
      .addEventListener("click", () => this.exportSnapshot());
    this._focusButton.addEventListener("click", () => {
      const pressed = this._focusButton.getAttribute("aria-pressed") === "true";
      this._focusButton.setAttribute("aria-pressed", String(!pressed));
      this._focusButton.textContent = pressed ? "Focus" : "Exit focus";
      this.dispatchEvent(
        new CustomEvent("rtl-sdr-focus-view", {
          bubbles: true,
          composed: true,
          detail: { target: "spectrum", focused: !pressed },
        }),
      );
    });

    this._canvas.addEventListener("pointerdown", (event) => {
      const rect = this._canvas.getBoundingClientRect();
      const fraction = rect.width
        ? Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width))
        : 0.5;
      const hit = this._detectPassbandDragMode(fraction);
      this._dragging = true;
      this._dragMode = hit.mode;
      this._dragVfoStart = hit.vfo ? { ...hit.vfo } : null;
      this._dragMoved = false;
      this._dragStartX = event.clientX;
      this._dragStartPan = this.panHz;
      try {
        this._canvas.setPointerCapture?.(event.pointerId);
      } catch (_) {}
    });
    this._canvas.addEventListener("pointermove", (event) =>
      this.onPointer(event),
    );
    this._canvas.addEventListener("pointerup", (event) => {
      if (this._dragging && !this._dragMoved && this._dragMode === "pan") {
        const rect = this._canvas.getBoundingClientRect();
        const fraction = rect.width
          ? (event.clientX - rect.left) / rect.width
          : 0.5;
        const frequency = Math.round(
          fractionToFrequency(
            fraction,
            this.centerFrequency,
            this.sampleRate,
            this.zoom,
            this.panHz,
          ),
        );
        if (frequency >= 24000000 && frequency <= 1766000000) {
          this.dispatchEvent(
            new CustomEvent("rtl-sdr-tune", {
              bubbles: true,
              composed: true,
              detail: { frequency },
            }),
          );
        }
      }
      this._dragging = false;
      this._dragMode = "pan";
      this._dragVfoStart = null;
    });
    this._canvas.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        this.adjustZoom(event.deltaY < 0 ? this.zoom * 1.25 : this.zoom / 1.25);
      },
      { passive: false },
    );
    this._canvas.addEventListener("keydown", (event) => this.onKeydown(event));

    if (typeof ResizeObserver !== "undefined") {
      this._resizeObserver = new ResizeObserver(() => this.resizeCanvas());
      this._resizeObserver.observe(this);
    }
    this._syncRangeUi();
    this.resizeCanvas();
  }

  _emitSettings() {
    this.dispatchEvent(
      new CustomEvent("rtl-sdr-spectrum-settings", {
        bubbles: true,
        composed: true,
        detail: {
          fftSize: this.fftSize,
          dbFloor: this.dbFloor,
          dbCeiling: this.dbCeiling,
          palette: this.palette,
          zoom: this.zoom,
          panHz: this.panHz,
        },
      }),
    );
  }

  adjustZoom(nextZoom) {
    this.zoom = clampZoom(nextZoom);
    this.panHz = clampPanOffset(this.panHz, this.sampleRate, this.zoom);
    this._syncRangeUi();
    this._emitSettings();
    this.draw();
  }

  exportSnapshot() {
    if (!this.frame.length) {
      if (this._readout) {
        this._readout.textContent = "No spectrum frame available to export";
      }
      return;
    }
    const payload = {
      exportedAt: new Date().toISOString(),
      centerFrequency: this.centerFrequency,
      sampleRate: this.sampleRate,
      fftSize: this.frame.length,
      dbFloor: this.dbFloor,
      dbCeiling: this.dbCeiling,
      bins: Array.from(this.frame),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `spectrum-${Math.round(this.centerFrequency)}Hz.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (this._readout) {
      this._readout.textContent = `Exported ${this.frame.length}-bin spectrum snapshot`;
    }
  }

  setFrame(detail) {
    if (this._paused || !isElementVisiblyActive(this)) return;
    const clean = sanitizeSpectrumFrame(detail, this.dbFloor);
    if (!clean) return;
    if (clean.centerFrequency > 0) this.centerFrequency = clean.centerFrequency;
    if (clean.sampleRate > 0) this.sampleRate = clean.sampleRate;
    this.frame = clean.spectrum;
    this.panHz = clampPanOffset(this.panHz, this.sampleRate, this.zoom);
    this._syncRangeUi();
    this.draw();
  }

  resizeCanvas() {
    if (!this._canvas) return;
    resizeCanvasForDpr(this._canvas, {
      maxDpr: 2,
      fallbackWidth: 280,
      fallbackHeight: 180,
    });
    this.draw();
  }

  getCursorFrequency(fraction) {
    return fractionToFrequency(
      fraction,
      this.centerFrequency,
      this.sampleRate,
      this.zoom,
      this.panHz,
    );
  }

  onPointer(event) {
    const rect = this._canvas.getBoundingClientRect();
    const width = rect.width || 1;
    if (this._dragging && Math.abs(event.clientX - this._dragStartX) > 4) {
      this._dragMoved = true;
      const dx = event.clientX - this._dragStartX;
      const deltaHz = (dx / width) * viewSpan(this.sampleRate, this.zoom);

      if (
        this._dragVfoStart &&
        (this._dragMode === "center" ||
          this._dragMode === "left" ||
          this._dragMode === "right")
      ) {
        const patch = computePassbandDrag({
          dragMode: this._dragMode,
          deltaHz,
          vfo: this._dragVfoStart,
        });
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-vfo-update", {
            bubbles: true,
            composed: true,
            detail: { id: this._dragVfoStart.id, patch },
          }),
        );
        return;
      }

      if (this.zoom > 1) {
        this.panHz = clampPanOffset(
          this._dragStartPan - deltaHz,
          this.sampleRate,
          this.zoom,
        );
        this._syncRangeUi();
        this._emitSettings();
        this.draw();
      }
      return;
    }
    const fraction = Math.max(
      0,
      Math.min(1, (event.clientX - rect.left) / width),
    );
    this._cursorFraction = fraction;
    const frequency = this.getCursorFrequency(fraction);
    const fullFraction = frequencyToFraction(
      frequency,
      this.centerFrequency,
      this.sampleRate,
      1,
      0,
    );
    const bin = Math.max(
      0,
      Math.min(
        this.frame.length - 1,
        Math.round(fullFraction * this.frame.length),
      ),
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
    if (event.key === "[" || event.key === "]") {
      const vfo = this.vfos.find((item) => item.id === this.selectedVfoId);
      if (vfo) {
        event.preventDefault();
        const delta = event.key === "]" ? 2500 : -2500;
        const bandwidth = Math.max(
          100,
          Math.min(500000, Math.round(vfo.bandwidth + delta)),
        );
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-vfo-update", {
            bubbles: true,
            composed: true,
            detail: { id: vfo.id, patch: { bandwidth } },
          }),
        );
      }
      return;
    }
    if (event.key === "PageUp") {
      event.preventDefault();
      this.adjustZoom(this.zoom * 1.5);
      return;
    }
    if (event.key === "PageDown") {
      event.preventDefault();
      this.adjustZoom(this.zoom / 1.5);
      return;
    }
    if (event.key === "0") {
      event.preventDefault();
      this.zoom = 1;
      this.panHz = 0;
      this._syncRangeUi();
      this._emitSettings();
      this.draw();
      return;
    }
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
    const spanMhz = (viewSpan(this.sampleRate, this.zoom) / 1000000).toFixed(3);
    this._readout.textContent =
      `Cursor ${(frequency / 1000000).toFixed(6)} MHz · ${dbText} · ` +
      `Span ${spanMhz} MHz (${this.zoom.toFixed(1)}×)`;
  }

  draw() {
    if (!this._canvas) return;
    const context =
      typeof this._canvas.getContext === "function"
        ? this._canvas.getContext("2d")
        : null;
    if (!context) {
      if (this._readout) {
        this._readout.textContent =
          "Canvas 2D context unavailable; spectrum plot disabled";
      }
      return;
    }
    const width = this._canvas.width;
    const height = this._canvas.height;
    const style =
      typeof getComputedStyle === "function" ? getComputedStyle(this) : null;
    const bg =
      style?.getPropertyValue("--shadow-claw-bg-primary").trim() || "#0c1213";
    const accent =
      style?.getPropertyValue("--shadow-claw-accent-primary").trim() ||
      "#bcc2c2";

    context.clearRect(0, 0, width, height);
    context.fillStyle = bg;
    context.fillRect(0, 0, width, height);

    // VFO passband highlights and draggable edge markers.
    for (const vfo of this.vfos) {
      const lowFrac = frequencyToFraction(
        vfo.frequency - (vfo.bandwidth || 0) / 2,
        this.centerFrequency,
        this.sampleRate,
        this.zoom,
        this.panHz,
      );
      const highFrac = frequencyToFraction(
        vfo.frequency + (vfo.bandwidth || 0) / 2,
        this.centerFrequency,
        this.sampleRate,
        this.zoom,
        this.panHz,
      );
      const centerFrac = frequencyToFraction(
        vfo.frequency,
        this.centerFrequency,
        this.sampleRate,
        this.zoom,
        this.panHz,
      );
      if (highFrac < 0 || lowFrac > 1) continue;
      const x1 = Math.max(0, lowFrac * width);
      const x2 = Math.min(width, highFrac * width);
      const isSelected = vfo.id === this.selectedVfoId;
      context.fillStyle = isSelected
        ? "rgba(188, 194, 194, 0.22)"
        : "rgba(188, 194, 194, 0.10)";
      context.fillRect(x1, 0, Math.max(2, x2 - x1), height);
      if (isSelected) {
        context.strokeStyle = "rgba(223, 228, 228, 0.55)";
        context.lineWidth = 1;
        context.beginPath();
        context.moveTo(x1, 0);
        context.lineTo(x1, height);
        context.moveTo(x2, 0);
        context.lineTo(x2, height);
        context.stroke();
      }
      if (centerFrac >= 0 && centerFrac <= 1) {
        context.strokeStyle = isSelected
          ? "rgba(223, 228, 228, 0.9)"
          : "rgba(188, 194, 194, 0.45)";
        context.lineWidth = 1;
        context.beginPath();
        context.moveTo(centerFrac * width, 0);
        context.lineTo(centerFrac * width, height);
        context.stroke();
      }
    }

    // Grid lines + frequency ticks.
    context.strokeStyle = "rgba(188, 194, 194, 0.16)";
    context.lineWidth = 1;
    const ticks = computeFrequencyTicks(
      this.centerFrequency,
      this.sampleRate,
      this.zoom,
      this.panHz,
      5,
    );
    context.fillStyle = "rgba(223, 228, 228, 0.68)";
    context.font = "10px ui-monospace, monospace";
    context.beginPath();
    for (const tick of ticks) {
      const x = tick.fraction * width;
      context.moveTo(x, 0);
      context.lineTo(x, height);
    }
    context.stroke();
    context.textBaseline = "bottom";
    ticks.forEach((tick, idx) => {
      const x = tick.fraction * width;
      context.textAlign =
        idx === 0 ? "left" : idx === ticks.length - 1 ? "right" : "center";
      context.fillText(
        tick.label,
        idx === 0 ? 4 : idx === ticks.length - 1 ? width - 4 : x,
        height - 3,
      );
    });

    context.strokeStyle = "rgba(188, 194, 194, 0.24)";
    context.textAlign = "right";
    context.textBaseline = "middle";
    context.beginPath();
    for (let db = this.dbCeiling; db >= this.dbFloor; db -= 20) {
      const y = mapDbToHeight(db, this.dbFloor, this.dbCeiling) * height;
      context.moveTo(0, y);
      context.lineTo(width, y);
      context.fillText(
        `${db}`,
        width - 4,
        Math.max(8, Math.min(height - 16, y - 7)),
      );
    }
    context.stroke();

    if (!this.frame.length) {
      if (this._readout) {
        this._readout.textContent = "Waiting for spectrum data";
      }
      return;
    }

    const visible = sliceSpectrumForView(
      this.frame,
      this.centerFrequency,
      this.sampleRate,
      this.zoom,
      this.panHz,
    );
    const samples = decimateSpectrum(visible, Math.max(1, width));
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
    const [pr, pg, pb] = paletteColorForNormalized(0.85, this.palette);
    context.strokeStyle =
      this.palette === "neutral" ? accent : `rgb(${pr},${pg},${pb})`;
    context.lineWidth = 1.5;
    context.stroke();

    const peakIndex = this.frame.reduce(
      (peak, value, index) => (value > this.frame[peak] ? index : peak),
      0,
    );
    const peakFrequency = fractionToFrequency(
      peakIndex / Math.max(1, this.frame.length),
      this.centerFrequency,
      this.sampleRate,
      1,
      0,
    );
    this.updateReadout(peakFrequency, this.frame[peakIndex]);
  }
}

defineElement("shadow-claw-rtl-sdr-spectrum", ShadowClawRtlSdrSpectrum);
