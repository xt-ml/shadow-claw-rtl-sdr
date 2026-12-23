import {
  BaseElement,
  defineElement,
} from "shadow-claw/components/shadow-claw-element";
import { attachNumberDrag } from "./shadow-claw-rtl-sdr-number-drag.js";
import {
  createVfo,
  hasDuplicateVfoFrequency,
  isVfoInBandwidth,
  snapFrequency,
} from "./shadow-claw-rtl-sdr-vfo-state.js";

function escapeAttr(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export class ShadowClawRtlSdrVfo extends BaseElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.vfos = [];
    this.selectedId = null;
    this.centerFrequency = 100000000;
    this.sampleRate = 2048000;
    this.snapStepHz = 10000;
    this._statusMessage = "";
  }

  connectedCallback() {
    if (!this.vfos.length) {
      this.vfos = [createVfo({ id: "vfo-1", frequency: 100000000 })];
    }
    if (!this.selectedId && this.vfos[0]) {
      this.selectedId = this.vfos[0].id;
    }
    this.render();
  }

  /**
   * Update rendered VFOs and capture-span context.
   * @param {import("./shadow-claw-rtl-sdr-types.js").VfoState[]} vfos
   * @param {{ selectedId?: string | null, centerFrequency?: number, sampleRate?: number }} [meta]
   */
  setVfos(vfos, meta = {}) {
    this.vfos = Array.isArray(vfos) ? vfos : [];
    if (meta.selectedId !== undefined) this.selectedId = meta.selectedId;
    if (Number.isFinite(Number(meta.centerFrequency))) {
      this.centerFrequency = Number(meta.centerFrequency);
    }
    if (Number.isFinite(Number(meta.sampleRate))) {
      this.sampleRate = Number(meta.sampleRate);
    }
    if (!this.selectedId && this.vfos[0]) {
      this.selectedId = this.vfos[0].id;
    }
    this.render();
  }

  render() {
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; width: 100%; min-width: 0; container-type: inline-size; }
        * { box-sizing: border-box; }
        h3 { margin: var(--rtl-sdr-h3-margin, 0); }
        .vfo { display: grid; gap: .6rem; }
        .vfo__toolbar { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; }
        .vfo__row {
          display: grid; gap: .4rem; min-width: 0; padding: .55rem;
          border: 1px solid var(--shadow-claw-border-color, #3b494a);
          border-radius: var(--shadow-claw-radius-s, 6px);
          background: var(--shadow-claw-bg-tertiary, #242b2c);
        }
        .vfo__row--selected { border-color: var(--shadow-claw-accent-primary, #bcc2c2); }
        .vfo__field { display: grid; gap: .25rem; min-width: 0; }
        .vfo__freq-row { display: flex; gap: .35rem; align-items: center; }
        .vfo__freq-row input { flex: 1 1 auto; min-width: 0; }
        .vfo__badge {
          display: inline-flex; align-items: center; padding: .2rem .5rem;
          border-radius: var(--shadow-claw-radius-pill, 999px);
          border: 1px solid var(--shadow-claw-error-color, #ffb4ab);
          color: var(--shadow-claw-error-color, #ffb4ab);
          font: 600 .7rem/1 var(--shadow-claw-font-mono, monospace);
        }
        label { color: var(--shadow-claw-text-secondary, #94a3b8); font-size: .76rem; font-weight: 700; }
        input, select, button {
          min-height: 44px; min-width: 44px;
          border: 1px solid var(--shadow-claw-border-color, #3b494a);
          border-radius: var(--shadow-claw-radius-s, 6px);
          background: var(--shadow-claw-bg-primary, #0c1213);
          color: var(--shadow-claw-text-primary, #dfe4e4);
          padding: .45rem .6rem;
        }
        input[type="range"] { padding-inline: 0; accent-color: var(--shadow-claw-accent-primary, #bcc2c2); }
        button { cursor: pointer; }
        button[aria-pressed="true"] {
          border-color: var(--shadow-claw-accent-primary, #bcc2c2);
          color: var(--shadow-claw-accent-primary, #bcc2c2);
          font-weight: 700;
        }
        button:focus-visible, input:focus-visible, select:focus-visible {
          outline: 2px solid var(--shadow-claw-accent-primary, #bcc2c2); outline-offset: 2px;
        }
        .vfo__actions { display: flex; gap: .4rem; flex-wrap: wrap; align-items: center; }
        .vfo__status {
          min-height: 24px; color: var(--shadow-claw-text-secondary, #94a3b8);
          font: .72rem/1.4 var(--shadow-claw-font-mono, monospace);
        }
        @container (min-width: 520px) { .vfo__grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .45rem; } }
        @supports not (container-type: inline-size) {
          @media (min-width: 520px) { .vfo__grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .45rem; } }
        }
      </style>
      <section class="vfo" aria-labelledby="vfo-title">
        <h3 id="vfo-title">Virtual Frequency Oscillators</h3>
        <div class="vfo__toolbar">
          <label for="vfo-snap">Snap step</label>
          <select id="vfo-snap" aria-label="VFO snap step">
            ${[
              [1000, "1 kHz"],
              [10000, "10 kHz"],
              [25000, "25 kHz"],
              [100000, "100 kHz"],
            ]
              .map(
                ([val, label]) =>
                  `<option value="${val}" ${val === this.snapStepHz ? "selected" : ""}>${label}</option>`,
              )
              .join("")}
          </select>
          <button type="button" id="add-vfo">Add VFO</button>
        </div>
        ${this.vfos
          .map((vfo, index) => {
            const selected = vfo.id === this.selectedId;
            const inSpan = isVfoInBandwidth(
              vfo.frequency,
              this.centerFrequency,
              this.sampleRate,
              vfo.bandwidth,
            );
            const idAttr = escapeAttr(vfo.id);
            return `
          <div class="vfo__row ${selected ? "vfo__row--selected" : ""}" data-vfo-id="${idAttr}">
            <div class="vfo__actions">
              <button type="button" data-action="select" aria-pressed="${selected}" aria-label="Select VFO ${index + 1}">
                VFO ${index + 1}${selected ? " (Active)" : ""}
              </button>
              ${!inSpan ? `<span class="vfo__badge" role="note">Out of capture span</span>` : ""}
            </div>
            <div class="vfo__field">
              <label for="frequency-${index}">VFO ${index + 1} frequency (MHz)</label>
              <div class="vfo__freq-row">
                <button type="button" data-action="step-down" aria-label="Tune VFO ${index + 1} down">−</button>
                <input id="frequency-${index}" data-field="frequency" type="number" min="24" max="1766" step="0.001"
                  value="${(vfo.frequency / 1000000).toFixed(3)}" inputmode="decimal">
                <button type="button" data-action="step-up" aria-label="Tune VFO ${index + 1} up">+</button>
              </div>
            </div>
            <div class="vfo__grid">
              <div class="vfo__field">
                <label for="mode-${index}">Mode</label>
                <select id="mode-${index}" data-field="mode">
                  ${["WBFM", "NBFM", "AM", "USB", "LSB", "CW"]
                    .map(
                      (mode) =>
                        `<option value="${mode}" ${mode === vfo.mode ? "selected" : ""}>${mode}</option>`,
                    )
                    .join("")}
                </select>
              </div>
              <div class="vfo__field">
                <label for="bw-${index}">Bandwidth (Hz)</label>
                <input id="bw-${index}" data-field="bandwidth" type="number" min="100" max="500000" step="100"
                  value="${vfo.bandwidth}" inputmode="numeric">
              </div>
              <div class="vfo__field">
                <label for="vol-${index}">Volume (${Math.round(vfo.volume * 100)}%)</label>
                <input id="vol-${index}" data-field="volume" type="range" min="0" max="1" step="0.05" value="${vfo.volume}">
              </div>
              <div class="vfo__field">
                <label for="sq-${index}">Squelch (${vfo.squelch} dB)</label>
                <input id="sq-${index}" data-field="squelch" type="range" min="-100" max="0" step="1" value="${vfo.squelch}">
              </div>
              <div class="vfo__field">
                <label for="offset-${index}">Offset (Hz)</label>
                <input id="offset-${index}" data-field="offset" type="number" step="100" value="${vfo.offset}" inputmode="numeric">
              </div>
            </div>
            <div class="vfo__actions">
              <button type="button" data-action="mute" aria-pressed="${vfo.muted}" aria-label="${vfo.muted ? "Unmute" : "Mute"} VFO ${index + 1}">
                ${vfo.muted ? "Unmute" : "Mute"}
              </button>
              <button type="button" data-action="remove" aria-label="Remove VFO ${index + 1}" ${this.vfos.length === 1 ? "disabled" : ""}>Remove</button>
            </div>
          </div>
        `;
          })
          .join("")}
        <div class="vfo__status" id="vfo-status" role="status" aria-live="polite">${escapeAttr(this._statusMessage)}</div>
      </section>
    `;
    this.attachListeners();
  }

  _commitFrequency(id, rawHz) {
    const snapped = snapFrequency(rawHz, this.snapStepHz);
    if (snapped < 24000000 || snapped > 1766000000) {
      this._statusMessage = "VFO frequency must be between 24 and 1766 MHz.";
      const status = this.shadowRoot.getElementById("vfo-status");
      if (status) status.textContent = this._statusMessage;
      return;
    }
    if (hasDuplicateVfoFrequency(this.vfos, snapped, id)) {
      this._statusMessage = `Frequency ${(snapped / 1000000).toFixed(3)} MHz is already used by another VFO.`;
      const status = this.shadowRoot.getElementById("vfo-status");
      if (status) status.textContent = this._statusMessage;
      return;
    }
    this._statusMessage = "";
    this.dispatchEvent(
      new CustomEvent("rtl-sdr-vfo-update", {
        bubbles: true,
        composed: true,
        detail: { id, patch: { frequency: snapped } },
      }),
    );
  }

  attachListeners() {
    this.shadowRoot
      .getElementById("vfo-snap")
      ?.addEventListener("change", (event) => {
        this.snapStepHz = Number(event.target.value) || 10000;
      });

    this.shadowRoot.querySelectorAll("[data-vfo-id]").forEach((row) => {
      const id = row.dataset.vfoId;
      const vfo = this.vfos.find((item) => item.id === id);
      const frequencyInput = row.querySelector('[data-field="frequency"]');
      const modeSelect = row.querySelector('[data-field="mode"]');
      const bwInput = row.querySelector('[data-field="bandwidth"]');
      const volInput = row.querySelector('[data-field="volume"]');
      const sqInput = row.querySelector('[data-field="squelch"]');
      const offsetInput = row.querySelector('[data-field="offset"]');

      if (frequencyInput) {
        attachNumberDrag(frequencyInput);
        frequencyInput.addEventListener("change", () => {
          this._commitFrequency(
            id,
            Math.round(Number(frequencyInput.value) * 1000000),
          );
        });
        frequencyInput.addEventListener("keydown", (event) => {
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            const delta =
              (event.key === "ArrowRight" ? 1 : -1) *
              (event.shiftKey ? this.snapStepHz * 10 : this.snapStepHz);
            this._commitFrequency(id, (vfo?.frequency ?? 100000000) + delta);
          }
        });
      }
      if (bwInput) attachNumberDrag(bwInput);
      if (offsetInput) attachNumberDrag(offsetInput);

      row
        .querySelector('[data-action="select"]')
        ?.addEventListener("click", () => {
          this.selectedId = id;
          this.dispatchEvent(
            new CustomEvent("rtl-sdr-vfo-select", {
              bubbles: true,
              composed: true,
              detail: { id },
            }),
          );
          this.render();
        });
      row
        .querySelector('[data-action="step-down"]')
        ?.addEventListener("click", () => {
          this._commitFrequency(
            id,
            (vfo?.frequency ?? 100000000) - this.snapStepHz,
          );
        });
      row
        .querySelector('[data-action="step-up"]')
        ?.addEventListener("click", () => {
          this._commitFrequency(
            id,
            (vfo?.frequency ?? 100000000) + this.snapStepHz,
          );
        });
      modeSelect?.addEventListener("change", () => {
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-vfo-update", {
            bubbles: true,
            composed: true,
            detail: { id, patch: { mode: modeSelect.value } },
          }),
        );
      });
      bwInput?.addEventListener("change", () => {
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-vfo-update", {
            bubbles: true,
            composed: true,
            detail: { id, patch: { bandwidth: Number(bwInput.value) } },
          }),
        );
      });
      volInput?.addEventListener("change", () => {
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-vfo-update", {
            bubbles: true,
            composed: true,
            detail: { id, patch: { volume: Number(volInput.value) } },
          }),
        );
      });
      sqInput?.addEventListener("change", () => {
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-vfo-update", {
            bubbles: true,
            composed: true,
            detail: { id, patch: { squelch: Number(sqInput.value) } },
          }),
        );
      });
      offsetInput?.addEventListener("change", () => {
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-vfo-update", {
            bubbles: true,
            composed: true,
            detail: { id, patch: { offset: Number(offsetInput.value) } },
          }),
        );
      });
      row
        .querySelector('[data-action="mute"]')
        ?.addEventListener("click", () => {
          this.dispatchEvent(
            new CustomEvent("rtl-sdr-vfo-update", {
              bubbles: true,
              composed: true,
              detail: { id, patch: { muted: !vfo?.muted } },
            }),
          );
        });
      row
        .querySelector('[data-action="remove"]')
        ?.addEventListener("click", () => {
          this.dispatchEvent(
            new CustomEvent("rtl-sdr-vfo-remove", {
              bubbles: true,
              composed: true,
              detail: { id },
            }),
          );
        });
    });

    this.shadowRoot.getElementById("add-vfo")?.addEventListener("click", () => {
      this.dispatchEvent(
        new CustomEvent("rtl-sdr-vfo-add", {
          bubbles: true,
          composed: true,
        }),
      );
    });
  }
}

defineElement("shadow-claw-rtl-sdr-vfo", ShadowClawRtlSdrVfo);
