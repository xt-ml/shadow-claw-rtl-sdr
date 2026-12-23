import {
  BaseElement,
  defineElement,
} from "shadow-claw/components/shadow-claw-element";
import { attachNumberDrag } from "./shadow-claw-rtl-sdr-number-drag.js";
import { createVfo } from "./shadow-claw-rtl-sdr-vfo-state.js";

export class ShadowClawRtlSdrVfo extends BaseElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.vfos = [];
  }

  connectedCallback() {
    if (!this.vfos.length) {
      this.vfos = [createVfo({ id: "vfo-1", frequency: 100000000 })];
    }
    this.render();
  }

  setVfos(vfos) {
    this.vfos = vfos;
    this.render();
  }

  render() {
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; container-type: inline-size; }
        h3 { margin: var(--rtl-sdr-h3-margin, 0); }
        .vfo { display: grid; gap: .55rem; }
        .vfo__row { display: grid; gap: .35rem; min-width: 0; }
        .vfo__row + .vfo__row { border-top: 1px solid var(--shadow-claw-border-color, #3b494a); padding-top: .55rem; }
        label { color: var(--shadow-claw-text-secondary, #94a3b8); font-size: .78rem; font-weight: 700; }
        input, select, button {
          min-height: 44px; border: 1px solid var(--shadow-claw-border-color, #3b494a);
          border-radius: var(--shadow-claw-radius-s, 6px); background: var(--shadow-claw-bg-primary, #0c1213);
          color: var(--shadow-claw-text-primary, #dfe4e4); padding: .55rem .65rem;
        }
        button { cursor: pointer; }
        button:focus-visible, input:focus-visible, select:focus-visible {
          outline: 2px solid var(--shadow-claw-accent-primary, #bcc2c2); outline-offset: 2px;
        }
        .vfo__actions { display: flex; gap: .5rem; flex-wrap: wrap; }
        @container (min-width: 520px) { .vfo__row { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
      </style>
      <section class="vfo" aria-labelledby="vfo-title">
        <h3 id="vfo-title">Virtual Frequency Oscillators</h3>
        ${this.vfos
          .map(
            (vfo, index) => `
          <div class="vfo__row" data-vfo-id="${vfo.id}">
            <label for="frequency-${index}">VFO ${index + 1} frequency (MHz)</label>
            <input id="frequency-${index}" type="number" min="24" max="1766" step="0.001"
              value="${(vfo.frequency / 1000000).toFixed(3)}" inputmode="decimal">
            <label for="mode-${index}">Mode</label>
            <select id="mode-${index}">
              ${["WBFM", "NBFM", "AM", "USB", "LSB", "CW"]
                .map(
                  (mode) =>
                    `<option value="${mode}" ${mode === vfo.mode ? "selected" : ""}>${mode}</option>`,
                )
                .join("")}
            </select>
            <div class="vfo__actions">
              <button type="button" data-action="mute" aria-pressed="${vfo.muted}">
                ${vfo.muted ? "Unmute" : "Mute"}
              </button>
              <button type="button" data-action="remove" ${this.vfos.length === 1 ? "disabled" : ""}>Remove</button>
            </div>
          </div>
        `,
          )
          .join("")}
        <button type="button" id="add-vfo">Add VFO</button>
      </section>
    `;
    this.attachListeners();
  }

  attachListeners() {
    this.shadowRoot.querySelectorAll("[data-vfo-id]").forEach((row) => {
      const id = row.dataset.vfoId;
      const frequencyInput = row.querySelector("input");
      const modeSelect = row.querySelector("select");
      attachNumberDrag(frequencyInput);
      frequencyInput.addEventListener("change", () => {
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-vfo-update", {
            bubbles: true,
            composed: true,
            detail: {
              id,
              patch: {
                frequency: Math.round(Number(frequencyInput.value) * 1000000),
              },
            },
          }),
        );
      });
      modeSelect.addEventListener("change", () => {
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-vfo-update", {
            bubbles: true,
            composed: true,
            detail: { id, patch: { mode: modeSelect.value } },
          }),
        );
      });
      row
        .querySelector('[data-action="mute"]')
        .addEventListener("click", (event) => {
          const vfo = this.vfos.find((item) => item.id === id);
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
        .addEventListener("click", () => {
          this.dispatchEvent(
            new CustomEvent("rtl-sdr-vfo-remove", {
              bubbles: true,
              composed: true,
              detail: { id },
            }),
          );
        });
    });
    this.shadowRoot.getElementById("add-vfo").addEventListener("click", () => {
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
