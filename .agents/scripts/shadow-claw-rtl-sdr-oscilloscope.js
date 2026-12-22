import {
  BaseElement,
  defineElement,
} from "shadow-claw/components/shadow-claw-element";
import {
  analyzeScopeSamples,
  decimateScopeIq,
  decimateScopeSamples,
  selectScopeSamples,
} from "./shadow-claw-rtl-sdr-scope-math.js";

const STYLES = `
:host {
  display: block;
  width: 100%;
  container-type: inline-size;
  color: var(--shadow-claw-text-primary, #dfe4e4);
  --scope-border: var(--shadow-claw-border-color, rgb(59 73 74));
  --scope-accent: var(--shadow-claw-accent-primary, rgb(188 194 194));
  --scope-panel: var(--shadow-claw-bg-tertiary, rgb(36 43 44));
  --scope-bg: var(--shadow-claw-bg-primary, rgb(12 18 19));
  --scope-mono: var(--shadow-claw-font-mono, ui-monospace, monospace);
}
* { box-sizing: border-box; }
h3 { margin: var(--rtl-sdr-h3-margin, 0); }
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  clip-path: inset(50%);
  white-space: nowrap;
}
.scope {
  display: grid;
  gap: .55rem;
  min-width: 0;
  padding: .65rem;
  border: 1px solid var(--scope-border);
  border-radius: var(--shadow-claw-radius-m, 10px);
  background: var(--scope-panel);
}
.scope__header,
.scope__actions,
.scope__readout {
  display: flex;
  align-items: center;
  gap: .5rem;
  min-width: 0;
}
.scope__header {
  justify-content: space-between;
  flex-wrap: wrap;
}
.scope__title {
  margin: 0;
  color: var(--scope-accent);
  font: 700 .86rem/1.2 var(--shadow-claw-font-sans, system-ui);
}
.scope__actions { flex-wrap: wrap; }
.scope__select,
.scope__button {
  min-height: 44px;
  border: 1px solid var(--scope-border);
  border-radius: var(--shadow-claw-radius-s, 6px);
  background: var(--scope-bg);
  color: var(--shadow-claw-text-primary);
  font: 600 .78rem var(--scope-mono);
}
.scope__select { min-width: 140px; padding: .55rem .65rem; }
.scope__button { min-width: 44px; padding: .55rem .75rem; cursor: pointer; }
.scope__button[aria-pressed="true"] {
  border-color: var(--scope-accent);
  color: var(--scope-accent);
}
.scope__canvas {
  display: block;
  width: 100%;
  height: 180px;
  border: 1px solid var(--scope-border);
  border-radius: var(--shadow-claw-radius-s, 6px);
  background: var(--scope-bg);
}
.scope__readout {
  min-height: 44px;
  flex-wrap: wrap;
  color: var(--shadow-claw-text-secondary, #94a3b8);
  font: .72rem/1.45 var(--scope-mono);
}
.scope__canvas:focus-visible,
.scope__select:focus-visible,
.scope__button:focus-visible {
  outline: 2px solid var(--scope-accent);
  outline-offset: 2px;
}
@container (min-width: 640px) {
  .scope__canvas { height: 220px; }
  .scope__header { flex-wrap: nowrap; }
}
@supports not (container-type: inline-size) {
  @media (min-width: 640px) {
    .scope__canvas { height: 220px; }
  }
}
`;

export class ShadowClawRtlSdrOscilloscope extends BaseElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._i = new Float32Array();
    this._q = new Float32Array();
    this._audio = new Float32Array();
    this._mode = "waveform";
    this._paused = false;
    this._grid = true;
    this._rafId = null;
    this._resizeObserver = null;
    this._lastDraw = 0;
  }

  static get observedAttributes() {
    return ["mode", "paused", "grid"];
  }

  attributeChangedCallback(name, oldValue, newValue) {
    if (oldValue === newValue) return;
    if (name === "mode") {
      this._mode = newValue || "waveform";
      this.draw();
    } else if (name === "paused") {
      this._paused = newValue !== null;
      this.syncLoop();
    } else if (name === "grid") {
      this.grid = newValue !== "false";
    }
  }

  connectedCallback() {
    this.render();
    this._onIq = (event) => {
      this.setIqData(event.detail?.i, event.detail?.q);
    };
    if (typeof window !== "undefined") {
      window.addEventListener("shadow-claw-rtl-sdr-iq", this._onIq);
    }
    if (typeof ResizeObserver !== "undefined") {
      this._resizeObserver = new ResizeObserver(() => this.resizeCanvas());
      this._resizeObserver.observe(this);
    }
    this.syncLoop();
  }

  disconnectedCallback() {
    this.stopLoop();
    if (this._onIq && typeof window !== "undefined") {
      window.removeEventListener("shadow-claw-rtl-sdr-iq", this._onIq);
      this._onIq = null;
    }
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }
  }

  render() {
    this.shadowRoot.innerHTML = `
      <style>${STYLES}</style>
      <section class="scope" aria-labelledby="scope-title">
        <div class="scope__header">
          <h3 class="scope__title" id="scope-title">Live Oscilloscope</h3>
          <div class="scope__actions" role="toolbar" aria-label="Oscilloscope controls">
            <label class="visually-hidden" for="scope-mode">Oscilloscope mode</label>
            <select class="scope__select" id="scope-mode" aria-label="Oscilloscope mode">
              <option value="waveform">Waveform</option>
              <option value="constellation">I/Q constellation</option>
              <option value="i">I channel</option>
              <option value="q">Q channel</option>
            </select>
            <button class="scope__button" id="scope-grid" type="button" aria-pressed="true" title="Hide oscilloscope grid">Hide Grid</button>
            <button class="scope__button" id="scope-pause" type="button" aria-pressed="false">Pause</button>
          </div>
        </div>
        <canvas
          class="scope__canvas"
          id="scope-canvas"
          width="280"
          height="180"
          role="img"
          aria-label="Live radio waveform oscilloscope"
          tabindex="0"
        ></canvas>
        <div class="scope__readout" id="scope-readout" role="status" aria-live="polite">
          Waiting for I/Q or audio samples
        </div>
      </section>
    `;

    this._canvas = this.shadowRoot.getElementById("scope-canvas");
    this._readout = this.shadowRoot.getElementById("scope-readout");
    this._modeSelect = this.shadowRoot.getElementById("scope-mode");
    this._gridButton = this.shadowRoot.getElementById("scope-grid");
    this._pauseButton = this.shadowRoot.getElementById("scope-pause");

    this._modeSelect.value = this._mode;
    this._modeSelect.addEventListener("change", () => {
      this.mode = this._modeSelect.value;
    });
    this._gridButton.addEventListener("click", () => {
      this.grid = this._grid === false;
    });
    this._pauseButton.addEventListener("click", () => {
      this.paused = !this._paused;
    });

    this.resizeCanvas();
  }

  get mode() {
    return this._mode;
  }

  set mode(value) {
    this._mode = ["waveform", "constellation", "i", "q"].includes(value)
      ? value
      : "waveform";
    if (this._modeSelect) this._modeSelect.value = this._mode;
    this.draw();
    this.syncLoop();
  }

  get paused() {
    return this._paused;
  }

  set paused(value) {
    this._paused = Boolean(value);
    if (this._pauseButton) {
      this._pauseButton.setAttribute("aria-pressed", String(this._paused));
      this._pauseButton.textContent = this._paused ? "Resume" : "Pause";
    }
    this.syncLoop();
  }

  get grid() {
    return this._grid;
  }

  set grid(value) {
    this._grid = Boolean(value);
    if (this._gridButton) {
      this._gridButton.setAttribute("aria-pressed", String(this._grid));
      this._gridButton.textContent = this._grid ? "Hide Grid" : "Show Grid";
      this._gridButton.title = this._grid
        ? "Hide oscilloscope grid"
        : "Show oscilloscope grid";
    }
    this.draw();
  }

  setAudioData(samples) {
    this._audio =
      samples instanceof Float32Array
        ? samples
        : new Float32Array(samples || []);
  }

  setIqData(i, q) {
    this._i = i instanceof Float32Array ? i : new Float32Array(i || []);
    this._q = q instanceof Float32Array ? q : new Float32Array(q || []);
  }

  clear() {
    this._i = new Float32Array();
    this._q = new Float32Array();
    this._audio = new Float32Array();
    this.draw();
  }

  _isDrawerClosed() {
    const details = this.closest?.("details");
    return Boolean(details && "open" in details && details.open === false);
  }

  syncLoop() {
    if (
      this._paused ||
      this.hidden ||
      this.classList?.contains("hidden") ||
      this._isDrawerClosed()
    ) {
      this.stopLoop();
      return;
    }
    if (typeof requestAnimationFrame !== "function" || this._rafId !== null) {
      this.draw();
      return;
    }
    const tick = () => {
      if (
        this._paused ||
        this.hidden ||
        this.classList?.contains("hidden") ||
        this._isDrawerClosed()
      ) {
        this._rafId = null;
        return;
      }
      const now = performance.now();
      if (now - this._lastDraw >= 33) {
        this.draw();
        this._lastDraw = now;
      }
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  stopLoop() {
    if (this._rafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(this._rafId);
    }
    this._rafId = null;
  }

  resizeCanvas() {
    if (!this._canvas) return;
    const rect = this._canvas.getBoundingClientRect();
    const cssWidth = rect.width || 280;
    const cssHeight = rect.height || 180;
    const ratio = Math.min(2, globalThis.devicePixelRatio || 1);
    const width = Math.max(1, Math.round(cssWidth * ratio));
    const height = Math.max(1, Math.round(cssHeight * ratio));
    if (this._canvas.width !== width || this._canvas.height !== height) {
      this._canvas.width = width;
      this._canvas.height = height;
    }
    this.draw();
  }

  draw() {
    if (!this._canvas || typeof this._canvas.getContext !== "function") return;
    const context = this._canvas.getContext("2d");
    if (!context) return;

    const width = this._canvas.width;
    const height = this._canvas.height;
    context.clearRect(0, 0, width, height);
    context.fillStyle =
      getComputedStyle(this).getPropertyValue("--scope-bg").trim() || "#0c1213";
    context.fillRect(0, 0, width, height);

    if (this._grid) {
      context.strokeStyle = "rgba(188, 194, 194, 0.16)";
      context.lineWidth = 1;
      context.beginPath();
      for (let column = 1; column < 10; column += 1) {
        const x = (column / 10) * width;
        context.moveTo(x, 0);
        context.lineTo(x, height);
      }
      for (let row = 1; row < 8; row += 1) {
        const y = (row / 8) * height;
        context.moveTo(0, y);
        context.lineTo(width, y);
      }
      context.stroke();

      context.strokeStyle = "rgba(223, 228, 228, 0.32)";
      context.lineWidth = 1.5;
      context.beginPath();
      context.moveTo(0, height / 2);
      context.lineTo(width, height / 2);
      context.moveTo(width / 2, 0);
      context.lineTo(width / 2, height);
      context.stroke();
    }

    const samples = selectScopeSamples(
      this._mode,
      this._i,
      this._q,
      this._audio,
    );
    const stats = analyzeScopeSamples(decimateScopeSamples(samples, 2048));
    context.strokeStyle =
      getComputedStyle(this).getPropertyValue("--scope-accent").trim() ||
      "#bcc2c2";
    context.lineWidth = Math.max(1.5, width / 280);

    if (this._mode === "constellation") {
      context.beginPath();
      const pair = decimateScopeIq(this._i, this._q, 2048);
      const count = Math.min(pair.i.length, pair.q.length);
      for (let index = 0; index < count; index += 1) {
        const x = width / 2 + pair.i[index] * width * 0.44;
        const y = height / 2 - pair.q[index] * height * 0.44;
        if (index === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.stroke();
    } else if (samples.length > 0) {
      const plotted = decimateScopeSamples(samples, 2048);
      context.beginPath();
      for (let index = 0; index < plotted.length; index += 1) {
        const x = (index / Math.max(1, plotted.length - 1)) * width;
        const y =
          height / 2 -
          Math.max(-1, Math.min(1, plotted[index])) * height * 0.44;
        if (index === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.stroke();
    }

    if (this._readout) {
      if (stats.count === 0) {
        this._readout.textContent = "Waiting for I/Q or audio samples";
      } else {
        this._readout.textContent =
          `Peak ${stats.peak.toFixed(3)} · RMS ${stats.rms.toFixed(3)} · ` +
          `Range ${stats.minimum.toFixed(3)} to ${stats.maximum.toFixed(3)} · ` +
          (stats.clipped ? "Clipping" : "No clipping");
      }
    }
  }
}

defineElement("shadow-claw-rtl-sdr-oscilloscope", ShadowClawRtlSdrOscilloscope);
