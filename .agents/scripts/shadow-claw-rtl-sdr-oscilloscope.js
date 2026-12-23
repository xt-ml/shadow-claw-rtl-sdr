import {
  BaseElement,
  defineElement,
} from "shadow-claw/components/shadow-claw-element";
import {
  decimateScopeIq,
  decimateScopeSamples,
  renderScopeCanvas,
} from "./shadow-claw-rtl-sdr-scope-math.js";
import {
  isElementVisiblyActive,
  resizeCanvasForDpr,
} from "./shadow-claw-rtl-sdr-canvas-utils.js";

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
    this._onVisibilityChange = () => this.syncLoop();
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this._onVisibilityChange);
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
            <button class="scope__button" id="scope-focus" type="button" aria-pressed="false" title="Toggle focus view">Focus</button>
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
        >Live radio waveform oscilloscope. See textual readout below.</canvas>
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
    this._focusButton = this.shadowRoot.getElementById("scope-focus");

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
    this._focusButton?.addEventListener("click", () => {
      const pressed = this._focusButton.getAttribute("aria-pressed") === "true";
      this._focusButton.setAttribute("aria-pressed", String(!pressed));
      this._focusButton.textContent = pressed ? "Focus" : "Exit focus";
      this.dispatchEvent(
        new CustomEvent("rtl-sdr-focus-view", {
          bubbles: true,
          composed: true,
          detail: { target: "scope", focused: !pressed },
        }),
      );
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
      !isElementVisiblyActive(this) ||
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
        !isElementVisiblyActive(this) ||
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
    resizeCanvasForDpr(this._canvas, {
      maxDpr: 2,
      fallbackWidth: 280,
      fallbackHeight: 180,
    });
    this.draw();
  }

  draw() {
    if (!this._canvas) return;
    const style =
      typeof getComputedStyle === "function" ? getComputedStyle(this) : null;
    const result = renderScopeCanvas(this._canvas, {
      mode: this._mode,
      i: this._i,
      q: this._q,
      audio: this._audio,
      grid: this._grid,
      background: style?.getPropertyValue("--scope-bg").trim() || "#0c1213",
      accent: style?.getPropertyValue("--scope-accent").trim() || "#bcc2c2",
    });
    if (this._readout) {
      this._readout.textContent = result.readout;
    }
  }
}

defineElement("shadow-claw-rtl-sdr-oscilloscope", ShadowClawRtlSdrOscilloscope);
