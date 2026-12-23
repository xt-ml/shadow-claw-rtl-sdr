import {
  BaseElement,
  defineElement,
} from "shadow-claw/components/shadow-claw-element";
import {
  Radio,
  RtlProvider,
} from "https://esm.sh/@jtarrio/webrtlsdr@3.0.6/radio.js";
import { DirectSampling } from "https://esm.sh/@jtarrio/webrtlsdr@3.0.6/rtlsdr.js";
import { Demodulator } from "https://esm.sh/@jtarrio/signals@0.10.0/demod/demodulator.js";
import { CompositeReceiver } from "https://esm.sh/@jtarrio/signals@0.10.0/radio/sample_receiver.js";
import { Spectrum } from "https://esm.sh/@jtarrio/signals@0.10.0/demod/spectrum.js";
import "./shadow-claw-rtl-sdr-source.js";
import "./shadow-claw-rtl-sdr-tuner.js";
import "./shadow-claw-rtl-sdr-mode.js";
import "./shadow-claw-rtl-sdr-status.js";
import "./shadow-claw-rtl-sdr-oscilloscope.js";
import "./shadow-claw-rtl-sdr-spectrum.js";
import "./shadow-claw-rtl-sdr-waterfall.js";
import "./shadow-claw-rtl-sdr-vfo.js";
import "./shadow-claw-rtl-sdr-recorder.js";
import "./shadow-claw-rtl-sdr-replay-panel.js";
import "./shadow-claw-rtl-sdr-bookmarks-panel.js";
import "./shadow-claw-rtl-sdr-rds-panel.js";
import "./shadow-claw-rtl-sdr-adsb-panel.js";
import {
  createVfo,
  updateVfo,
  removeVfo,
} from "./shadow-claw-rtl-sdr-vfo-state.js";
import { serializeRadioCommands } from "./shadow-claw-rtl-sdr-radio-commands.js";
import { SigMfReplaySourceProvider } from "./shadow-claw-rtl-sdr-replay.js";
import { ShadowClawRtlSdrPlayer } from "./shadow-claw-rtl-sdr-player.js";

const ENABLE_RDS_ADSB_DECODERS = false;

export class ShadowClawRtlSdrWorkbench extends BaseElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.frequency = 100000000;
    this.sampleRate = 2048000;
    this._replayActive = false;
    this._onPointerMove = null;
    this._onPointerUp = null;
    this.vfos = [createVfo({ id: "vfo-1", frequency: this.frequency })];
  }

  connectedCallback() {
    this.render();
    this._onReplayEof = () => {
      if (!this._replayActive) return;
      this.stopReplay();
      const replayPanel = this.shadowRoot.querySelector(
        "shadow-claw-rtl-sdr-replay-panel",
      );
      replayPanel?.setStatus?.("Replay complete");
    };
    this._onReplayProgress = (event) => {
      const replayPanel = this.shadowRoot.querySelector(
        "shadow-claw-rtl-sdr-replay-panel",
      );
      replayPanel?.setProgress?.(
        event.detail?.sampleOffset,
        event.detail?.sampleCount,
      );
    };
    if (typeof window !== "undefined") {
      window.addEventListener(
        "shadow-claw-rtl-sdr-replay-eof",
        this._onReplayEof,
      );
      window.addEventListener(
        "shadow-claw-rtl-sdr-replay-progress",
        this._onReplayProgress,
      );
    }
    this.audioPlayer = new ShadowClawRtlSdrPlayer();
    this.demodulator = new Demodulator({ player: this.audioPlayer });
    this.demodulator.setVolume(0.8);
    this.scopeReceiver = {
      setSampleRate() {},
      receiveSamples(block) {
        if (typeof window === "undefined" || typeof CustomEvent === "undefined")
          return;
        window.dispatchEvent(
          new CustomEvent("shadow-claw-rtl-sdr-iq", {
            detail: { i: block.I, q: block.Q },
          }),
        );
      },
    };
    this.spectrumAnalyzer = new Spectrum(2048);
    this._spectrumWorker = null;
    try {
      if (typeof Worker !== "undefined") {
        this._spectrumWorker = new Worker(
          new URL("./shadow-claw-rtl-sdr-spectrum-worker.js", import.meta.url),
          { type: "module" },
        );
        this._spectrumWorker.addEventListener("message", (event) => {
          const detail = event.data || {};
          if (!(detail.spectrum instanceof Float32Array)) return;
          window.dispatchEvent(
            new CustomEvent("shadow-claw-rtl-sdr-spectrum", {
              detail,
            }),
          );
        });
        this._spectrumWorker.addEventListener("error", () => {
          this._spectrumWorker?.terminate();
          this._spectrumWorker = null;
        });
      }
    } catch (_) {
      this._spectrumWorker = null;
    }
    this._spectrumTimer = null;
    this._pendingSpectrumBlock = null;
    this.spectrumReceiver = {
      setSampleRate: (sampleRate) =>
        this.spectrumAnalyzer.setSampleRate(sampleRate),
      receiveSamples: (block) => {
        if (this._spectrumWorker) {
          this._pendingSpectrumBlock = block;
        } else {
          this.spectrumAnalyzer.receiveSamples(block);
        }
        if (this._spectrumTimer !== null) return;
        this._spectrumTimer = setTimeout(() => {
          this._spectrumTimer = null;
          const pending = this._pendingSpectrumBlock;
          this._pendingSpectrumBlock = null;
          if (!pending) return;
          if (this._spectrumWorker) {
            this._spectrumWorker.postMessage({
              i: pending.I.slice(),
              q: pending.Q.slice(),
              fftSize: 2048,
              centerFrequency: pending.frequency,
              sampleRate: this.sampleRate,
            });
          } else {
            const spectrum = new Float32Array(this.spectrumAnalyzer.size);
            this.spectrumAnalyzer.getSpectrum(spectrum);
            const shiftedSpectrum = new Float32Array(spectrum.length);
            const half = spectrum.length / 2;
            for (let index = 0; index < spectrum.length; index += 1) {
              shiftedSpectrum[index] =
                spectrum[(index + half) % spectrum.length];
            }
            if (
              typeof window !== "undefined" &&
              typeof CustomEvent !== "undefined"
            ) {
              window.dispatchEvent(
                new CustomEvent("shadow-claw-rtl-sdr-spectrum", {
                  detail: {
                    spectrum: shiftedSpectrum,
                    centerFrequency: pending.frequency,
                    sampleRate: this.sampleRate,
                  },
                }),
              );
            }
          }
        }, 80);
      },
    };
    this.recorder = this.shadowRoot.querySelector(
      "shadow-claw-rtl-sdr-recorder",
    );
    this.recorder?.setReceiverState({
      frequency: this.frequency,
      sampleRate: this.sampleRate,
      gain: null,
      ppm: 0,
      source: "tuner",
    });
    this.recorder?.setSampleRate(this.sampleRate);
    this.recordingReceiver = {
      setSampleRate: (sampleRate) => this.recorder?.setSampleRate(sampleRate),
      receiveSamples: (block) => this.recorder?.receiveSamples(block),
    };
    this._sampleReceiver = CompositeReceiver.of(
      this.demodulator,
      this.scopeReceiver,
      this.spectrumReceiver,
      this.recordingReceiver,
    );
    this.radio = new Radio(new RtlProvider(), this._sampleReceiver, {
      buffersPerSecond: 20,
    });
    this.radio.setFrequency(this.frequency);
    this.radio.setSampleRate(this.sampleRate);
    this.radio.setGain(null);
    this.radio.setFrequencyCorrection(0);
    this.radio.enableBiasTee(false);
    this.radio.addEventListener("radio", (event) =>
      this.handleRadioEvent(event.detail),
    );
    this.radio.ready();
  }

  disconnectedCallback() {
    if (this._onReplayEof && typeof window !== "undefined") {
      window.removeEventListener(
        "shadow-claw-rtl-sdr-replay-eof",
        this._onReplayEof,
      );
    }
    if (this._onReplayProgress && typeof window !== "undefined") {
      window.removeEventListener(
        "shadow-claw-rtl-sdr-replay-progress",
        this._onReplayProgress,
      );
    }
    if (this._onPointerMove) {
      window.removeEventListener("pointermove", this._onPointerMove);
      this._onPointerMove = null;
    }
    if (this._onPointerUp) {
      window.removeEventListener("pointerup", this._onPointerUp);
      this._onPointerUp = null;
    }
    this.classList.remove("workbench-is-dragging");
    this._spectrumWorker?.terminate();
    this._spectrumWorker = null;
    if (this._spectrumTimer !== null) {
      clearTimeout(this._spectrumTimer);
      this._spectrumTimer = null;
    }
    if (this.radio?.isPlaying()) this.radio.stop().catch(() => {});
  }

  _dragHandle(id, label) {
    return `<button class="workbench__drag-handle" type="button" draggable="true" data-drag-card="${id}" aria-label="Drag to reorder ${label}" title="Drag or use arrow keys to reorder ${label}">⠿</button>`;
  }

  render() {
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; width: 100%; container-type: inline-size; }
        * { box-sizing: border-box; }
        .workbench {
          display: grid; gap: 1.25rem; min-width: 0;
          width: 100%; padding: 1.25rem;
          border: 1px solid var(--shadow-claw-border-color, #3b494a);
          border-radius: var(--shadow-claw-radius-m, 10px);
          background: var(--shadow-claw-bg-secondary, #181f20);
        }
        .workbench__header {
          display: flex; justify-content: space-between; align-items: center; gap: .75rem;
          border-bottom: 1px solid var(--shadow-claw-border-color, #3b494a); padding-bottom: .75rem;
        }
        .workbench__title { margin: 0; color: var(--shadow-claw-accent-primary, #bcc2c2); font-size: 1.1rem; }
        .workbench__grid { display: grid; gap: 1.25rem; min-width: 0; }
        .workbench__pane {
          min-width: 0; padding: 1rem; border: 1px solid var(--shadow-claw-border-color, #3b494a);
          border-radius: var(--shadow-claw-radius-s, 6px); background: var(--shadow-claw-bg-tertiary, #242b2c);
        }
        .workbench details {
          min-width: 0;
          border: 1px solid var(--shadow-claw-border-color, #3b494a);
          border-radius: var(--shadow-claw-radius-s, 6px);
          background: var(--shadow-claw-bg-secondary, #181f20);
        }
        .workbench details + details { margin-top: 1rem; }
        .workbench summary {
          min-height: 44px;
          display: flex;
          align-items: center;
          gap: .5rem;
          padding: .875rem 1rem;
          cursor: pointer;
          font-weight: 700;
          color: var(--shadow-claw-text-primary, #dfe4e4);
        }
        .workbench__drag-handle {
          min-width: 44px;
          min-height: 44px;
          flex: 0 0 44px;
          display: inline-grid;
          place-items: center;
          border: 0;
          border-radius: var(--shadow-claw-radius-s, 6px);
          background: transparent;
          color: var(--shadow-claw-text-secondary, #94a3b8);
          cursor: grab;
          touch-action: none;
          user-select: none;
          font: 700 1.1rem var(--shadow-claw-font-mono, monospace);
        }
        .workbench__drag-handle:active { cursor: grabbing; }
        :host(.workbench-is-dragging),
        :host(.workbench-is-dragging) * { cursor: grabbing !important; }
        .workbench__drag-handle:focus-visible {
          outline: 2px solid var(--shadow-claw-accent-primary, #bcc2c2);
          outline-offset: 2px;
        }
        .workbench summary .workbench__drag-handle { margin-left: -0.5rem; }
        .workbench__drawer-body {
          display: grid;
          gap: .75rem;
          width: 100%;
          min-width: 0;
          padding: 1rem;
          border-top: 1px solid var(--shadow-claw-border-color, #3b494a);
        }
        .workbench__drawer-body > * {
          width: 100%;
          min-width: 0;
        }
        .workbench__visual-card {
          position: relative;
          display: grid;
          gap: .35rem;
        }
        .workbench__visual-card > .workbench__drag-handle {
          justify-self: end;
          margin: -0.25rem -0.25rem -0.25rem 0;
        }
        .workbench [hidden] { display: none !important; }
        @container (max-width: 520px) {
          .workbench { padding: .75rem; }
          .workbench__header { align-items: flex-start; }
          .workbench__grid { grid-template-columns: 1fr; }
        }
        @container (min-width: 760px) {
          .workbench__grid { grid-template-columns: minmax(300px, 360px) minmax(0, 1fr); }
        }
        @supports not (container-type: inline-size) {
          @media (min-width: 760px) {
            .workbench__grid { grid-template-columns: minmax(300px, 360px) minmax(0, 1fr); }
          }
        }
        @media (pointer: coarse) {
          .workbench summary,
          .workbench button,
          .workbench input,
          .workbench select { min-height: 44px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .workbench * { scroll-behavior: auto; transition: none !important; animation: none !important; }
        }
      </style>
      <section class="workbench" aria-labelledby="workbench-title">
        <div class="workbench__header">
          <h2 class="workbench__title" id="workbench-title">RTL-SDR WebUSB Receiver</h2>
        </div>
        <div class="workbench__grid">
          <aside class="workbench__pane" aria-label="Receiver controls">
            <details open id="source-drawer">
              <summary>${this._dragHandle("source-drawer", "Source")}<span>Source</span></summary>
              <div class="workbench__drawer-body">
                <shadow-claw-rtl-sdr-source></shadow-claw-rtl-sdr-source>
              </div>
            </details>
            <details open id="tuner-drawer">
              <summary>${this._dragHandle("tuner-drawer", "Tuner")}<span>Tuner</span></summary>
              <div class="workbench__drawer-body">
                <shadow-claw-rtl-sdr-tuner></shadow-claw-rtl-sdr-tuner>
              </div>
            </details>
            <details open id="mode-drawer">
              <summary>${this._dragHandle("mode-drawer", "Mode and reception")}<span>Mode and reception</span></summary>
              <div class="workbench__drawer-body">
                <shadow-claw-rtl-sdr-mode></shadow-claw-rtl-sdr-mode>
              </div>
            </details>
            <details open id="vfo-drawer">
              <summary>${this._dragHandle("vfo-drawer", "Virtual frequency oscillators")}<span>Virtual frequency oscillators</span></summary>
              <div class="workbench__drawer-body">
                <shadow-claw-rtl-sdr-vfo></shadow-claw-rtl-sdr-vfo>
              </div>
            </details>
          </aside>
          <div class="workbench__pane" aria-label="Receiver visualization and status">
            <details open id="spectrum-drawer">
              <summary>${this._dragHandle("spectrum-drawer", "Spectrum")}<span>Spectrum</span></summary>
              <div class="workbench__drawer-body">
                <div class="workbench__visual-card" data-card-id="live-spectrum">
                  <shadow-claw-rtl-sdr-spectrum></shadow-claw-rtl-sdr-spectrum>
                </div>
                <div class="workbench__visual-card" data-card-id="waterfall-history">
                  <shadow-claw-rtl-sdr-waterfall></shadow-claw-rtl-sdr-waterfall>
                </div>
              </div>
            </details>
            <details open id="scope-drawer">
              <summary>${this._dragHandle("scope-drawer", "Oscilloscope")}<span>Oscilloscope</span></summary>
              <div class="workbench__drawer-body">
                <shadow-claw-rtl-sdr-oscilloscope></shadow-claw-rtl-sdr-oscilloscope>
              </div>
            </details>
            <details open id="status-drawer">
              <summary>${this._dragHandle("status-drawer", "Status")}<span>Status</span></summary>
              <div class="workbench__drawer-body">
                <shadow-claw-rtl-sdr-status></shadow-claw-rtl-sdr-status>
              </div>
            </details>
            <details open id="recording-drawer">
              <summary>${this._dragHandle("recording-drawer", "IQ recording")}<span>IQ recording</span></summary>
              <div class="workbench__drawer-body">
                <shadow-claw-rtl-sdr-recorder></shadow-claw-rtl-sdr-recorder>
                <shadow-claw-rtl-sdr-replay-panel></shadow-claw-rtl-sdr-replay-panel>
                <shadow-claw-rtl-sdr-bookmarks-panel></shadow-claw-rtl-sdr-bookmarks-panel>
              </div>
            </details>
            ${
              ENABLE_RDS_ADSB_DECODERS
                ? `
              <details open id="decoder-drawer">
                <summary>${this._dragHandle("decoder-drawer", "Decoder status")}<span>Decoder status</span></summary>
                <div class="workbench__drawer-body">
                  <shadow-claw-rtl-sdr-rds-panel></shadow-claw-rtl-sdr-rds-panel>
                  <shadow-claw-rtl-sdr-adsb-panel></shadow-claw-rtl-sdr-adsb-panel>
                </div>
              </details>
            `
                : ""
            }
          </div>
        </div>
      </section>
    `;

    this.source = this.shadowRoot.querySelector("shadow-claw-rtl-sdr-source");
    this.tuner = this.shadowRoot.querySelector("shadow-claw-rtl-sdr-tuner");
    this.status = this.shadowRoot.querySelector("shadow-claw-rtl-sdr-status");
    this.attachEvents();
    this.vfo = this.shadowRoot.querySelector("shadow-claw-rtl-sdr-vfo");
    this.vfo?.setVfos(this.vfos);
    this.setupDrawers();
    this.setupCardReorder();
  }

  setupDrawers() {
    const drawers = this.shadowRoot.querySelectorAll("details");
    let persisted = null;
    try {
      persisted = JSON.parse(
        localStorage.getItem("shadow-claw-rtl-sdr-drawers") || "null",
      );
    } catch (_) {}

    for (const drawer of drawers) {
      if (persisted && typeof persisted[drawer.id] === "boolean") {
        drawer.open = persisted[drawer.id];
      }
      drawer.addEventListener("toggle", () => {
        const next = {};
        for (const item of drawers) next[item.id] = item.open;
        try {
          localStorage.setItem(
            "shadow-claw-rtl-sdr-drawers",
            JSON.stringify(next),
          );
        } catch (_) {}
        if (drawer.id === "scope-drawer") {
          const scope = this.shadowRoot.querySelector(
            "shadow-claw-rtl-sdr-oscilloscope",
          );
          scope?.syncLoop();
        }
      });
    }
  }

  setupCardReorder() {
    if (!this.shadowRoot) return;
    this._dragCardId = null;
    this._pointerCardId = null;

    const panes = this.shadowRoot.querySelectorAll(".workbench__pane");
    panes.forEach((pane, paneIndex) => {
      const storageKey = `shadow-claw-rtl-sdr-card-order-${paneIndex === 0 ? "left" : "right"}`;
      let order = [];
      try {
        order = JSON.parse(localStorage.getItem(storageKey) || "[]");
      } catch (_) {}
      this.applyCardOrder(pane, ":scope > details", storageKey, order);
    });

    const visualBody = this.shadowRoot.querySelector(
      "#spectrum-drawer .workbench__drawer-body",
    );
    let visualOrder = [];
    try {
      visualOrder = JSON.parse(
        localStorage.getItem("shadow-claw-rtl-sdr-card-order-visual") || "[]",
      );
    } catch (_) {}
    if (visualBody) {
      this.applyCardOrder(
        visualBody,
        ":scope > .workbench__visual-card",
        "shadow-claw-rtl-sdr-card-order-visual",
        visualOrder,
      );
    }

    this.shadowRoot.addEventListener("dragstart", (event) => {
      const handle = event
        .composedPath?.()
        .find((node) => node instanceof HTMLElement && node.dataset?.dragCard);
      if (!handle) return;
      this._dragCardId = handle.dataset.dragCard;
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", this._dragCardId);
      }
      this.classList.add("workbench-is-dragging");
    });

    this.shadowRoot.addEventListener("dragend", () => {
      this._dragCardId = null;
      this.classList.remove("workbench-is-dragging");
    });

    this.shadowRoot.addEventListener("dragover", (event) => {
      if (!this._dragCardId) return;
      this.autoScroll(event.clientY);
      const target = event
        .composedPath?.()
        .find(
          (node) =>
            node instanceof HTMLElement &&
            (node.matches?.("[data-card-id], details") ||
              node.dataset?.dragCard),
        );
      if (target) event.preventDefault();
    });

    this.shadowRoot.addEventListener("drop", (event) => {
      if (!this._dragCardId) return;
      event.preventDefault();
      const target = event
        .composedPath?.()
        .find(
          (node) =>
            node instanceof HTMLElement &&
            (node.matches?.("[data-card-id]") || node.tagName === "DETAILS"),
        );
      if (target) this.moveCardToTarget(this._dragCardId, target);
      this._dragCardId = null;
      this.classList.remove("workbench-is-dragging");
    });

    this.shadowRoot.addEventListener("keydown", (event) => {
      const handle = event
        .composedPath?.()
        .find((node) => node instanceof HTMLElement && node.dataset?.dragCard);
      if (!handle || (event.key !== "ArrowUp" && event.key !== "ArrowDown"))
        return;
      event.preventDefault();
      this.moveCardByDirection(
        handle.dataset.dragCard,
        event.key === "ArrowUp" ? -1 : 1,
      );
    });

    this.shadowRoot.addEventListener("pointerdown", (event) => {
      const handle = event
        .composedPath?.()
        .find((node) => node instanceof HTMLElement && node.dataset?.dragCard);
      if (!handle) return;
      if (event.pointerType === "mouse") return;
      event.preventDefault();
      this._pointerCardId = handle.dataset.dragCard;
      try {
        handle.setPointerCapture?.(event.pointerId);
      } catch (_) {}
    });

    this._onPointerMove = (event) => {
      this.autoScroll(event.clientY);
      this.handlePointerReorder(event);
    };
    this._onPointerUp = () => {
      if (!this._pointerCardId) return;
      this.persistCardOrder(this._pointerCardId);
      this._pointerCardId = null;
    };
    window.addEventListener("pointermove", this._onPointerMove);
    window.addEventListener("pointerup", this._onPointerUp);
  }

  applyCardOrder(container, selector, storageKey, savedOrder) {
    if (!container) return;
    const cards = Array.from(container.querySelectorAll(selector));
    for (const id of savedOrder.slice().reverse()) {
      const card = cards.find(
        (item) => item.id === id || item.dataset?.cardId === id,
      );
      if (card) container.insertBefore(card, container.firstChild);
    }
  }

  findCard(cardId) {
    if (!this.shadowRoot) return null;
    const details = Array.from(
      this.shadowRoot.querySelectorAll("details"),
    ).find((item) => item.id === cardId);
    if (details) return details;
    return (
      Array.from(this.shadowRoot.querySelectorAll("[data-card-id]")).find(
        (item) => item.dataset.cardId === cardId,
      ) || null
    );
  }

  moveCardToTarget(cardId, target) {
    const source = this.findCard(cardId);
    if (
      !source ||
      source === target ||
      source.parentElement !== target.parentElement
    )
      return;
    target.parentElement.insertBefore(source, target);
    this.persistCardOrder(cardId);
  }

  moveCardByDirection(cardId, direction) {
    const source = this.findCard(cardId);
    if (!source?.parentElement) return;
    const siblings = Array.from(source.parentElement.children).filter(
      (child) =>
        child.matches?.("details") || child.matches?.("[data-card-id]"),
    );
    const index = siblings.indexOf(source);
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= siblings.length) return;
    if (direction < 0) {
      source.parentElement.insertBefore(source, siblings[targetIndex]);
    } else {
      source.parentElement.insertBefore(siblings[targetIndex], source);
    }
    this.persistCardOrder(cardId);
  }

  autoScroll(clientY) {
    const edge = 96;
    const speed = 18;
    if (clientY < edge) {
      window.scrollBy(0, -speed);
    } else if (clientY > window.innerHeight - edge) {
      window.scrollBy(0, speed);
    }
  }

  handlePointerReorder(event) {
    if (!this._pointerCardId) return;
    const source = this.findCard(this._pointerCardId);
    if (!source?.parentElement) return;
    const siblings = Array.from(source.parentElement.children).filter(
      (child) =>
        child.matches?.("details") || child.matches?.("[data-card-id]"),
    );
    let target = null;
    let insertBefore = true;
    for (const sibling of siblings) {
      if (sibling === source) continue;
      const rect = sibling.getBoundingClientRect();
      if (event.clientY < rect.top + rect.height / 2) {
        target = sibling;
        insertBefore = true;
        break;
      }
      if (event.clientY > rect.bottom) {
        target = sibling;
        insertBefore = false;
      }
    }
    if (!target) return;
    if (insertBefore) {
      target.parentElement.insertBefore(source, target);
    } else if (target.nextSibling !== source) {
      target.parentElement.insertBefore(source, target.nextSibling);
    }
  }

  persistCardOrder(cardId) {
    const source = this.findCard(cardId);
    if (!source?.parentElement) return;
    const isVisual = source.matches?.("[data-card-id]");
    if (isVisual) {
      const ids = Array.from(
        source.parentElement.querySelectorAll(":scope > [data-card-id]"),
      ).map((card) => card.dataset.cardId);
      try {
        localStorage.setItem(
          "shadow-claw-rtl-sdr-card-order-visual",
          JSON.stringify(ids),
        );
      } catch (_) {}
      return;
    }
    const pane = source.closest(".workbench__pane");
    if (!pane) return;
    const ids = Array.from(pane.querySelectorAll(":scope > details")).map(
      (card) => card.id,
    );
    const paneIndex = Array.from(
      this.shadowRoot.querySelectorAll(".workbench__pane"),
    ).indexOf(pane);
    const storageKey = `shadow-claw-rtl-sdr-card-order-${paneIndex === 0 ? "left" : "right"}`;
    try {
      localStorage.setItem(storageKey, JSON.stringify(ids));
    } catch (_) {}
  }

  attachEvents() {
    this.shadowRoot.addEventListener("rtl-sdr-start", () => this.start());
    this.shadowRoot.addEventListener("rtl-sdr-stop", () => this.stop());
    this.shadowRoot.addEventListener("rtl-sdr-tune", (event) =>
      this.tune(event.detail.frequency),
    );
    this.shadowRoot.addEventListener("rtl-sdr-tune-error", (event) => {
      this.status.setStatus(event.detail.message, "error");
    });
    this.shadowRoot.addEventListener("rtl-sdr-mode", (event) =>
      this.changeMode(event.detail.mode),
    );
    this.shadowRoot.addEventListener("rtl-sdr-rate", (event) =>
      this.changeRate(event.detail.rate),
    );
    this.shadowRoot.addEventListener("rtl-sdr-gain", (event) =>
      this.changeGain(event.detail.gain),
    );
    this.shadowRoot.addEventListener("rtl-sdr-source", (event) =>
      this.changeSource(event.detail.source),
    );
    this.shadowRoot.addEventListener("rtl-sdr-volume", (event) => {
      this.demodulator?.setVolume(event.detail.volume);
    });
    this.shadowRoot.addEventListener("rtl-sdr-ppm", (event) => {
      serializeRadioCommands([
        async () => this.radio.setFrequencyCorrection(event.detail.ppm),
      ])
        .then(() => {
          this.recorder?.setReceiverState({
            frequency: this.frequency,
            sampleRate: this.sampleRate,
            gain: this.radio.getGain(),
            ppm: event.detail.ppm,
            source:
              this.radio.getDirectSamplingMethod() === 0 ? "tuner" : "direct",
          });
        })
        .catch((error) =>
          this.status?.setStatus(`Error: ${error.message || error}`, "error"),
        );
    });
    this.shadowRoot.addEventListener("rtl-sdr-bias-tee", (event) => {
      serializeRadioCommands([
        async () => this.radio.enableBiasTee(event.detail.enabled),
      ]).catch((error) =>
        this.status?.setStatus(`Error: ${error.message || error}`, "error"),
      );
    });
    this.shadowRoot.addEventListener("rtl-sdr-vfo-add", () => {
      const nextId = `vfo-${this.vfos.length + 1}`;
      const nextFrequency = this.frequency + this.vfos.length * 100000;
      this.vfos = [
        ...this.vfos,
        createVfo({ id: nextId, frequency: nextFrequency }),
      ];
      this.vfo?.setVfos(this.vfos);
    });
    this.shadowRoot.addEventListener("rtl-sdr-vfo-remove", (event) => {
      this.vfos = removeVfo(this.vfos, event.detail.id);
      this.vfo?.setVfos(this.vfos);
    });
    this.shadowRoot.addEventListener("rtl-sdr-vfo-update", (event) => {
      this.vfos = this.vfos.map((vfo) =>
        vfo.id === event.detail.id ? updateVfo(vfo, event.detail.patch) : vfo,
      );
      this.vfo?.setVfos(this.vfos);
      if (event.detail.patch.frequency) this.tune(event.detail.patch.frequency);
    });
    this.shadowRoot.addEventListener("rtl-sdr-replay-load", (event) => {
      this.replayDetail = event.detail;
    });
    this.shadowRoot.addEventListener("rtl-sdr-replay-start", () => {
      this.startReplay();
    });
    this.shadowRoot.addEventListener("rtl-sdr-replay-stop", () => {
      this.stopReplay();
    });
  }

  handleRadioEvent(detail) {
    if (detail.type === "started") {
      this.source?.setState("receiving");
      this.status?.setStatus("Receiving", "receiving");
    } else if (detail.type === "stopped") {
      this.source?.setState("stopped");
      this.status?.setStatus("Stopped");
    } else if (detail.type === "error") {
      this.source?.setState("error");
      const error = detail.exception;
      this.status?.setStatus(`Error: ${error?.message || error}`, "error");
    }
  }

  async startReplay() {
    if (!this.replayDetail) {
      this.status?.setStatus("Load a SigMF replay first", "error");
      return;
    }
    try {
      if (this.radio?.isPlaying()) await this.radio.stop();
      const arrayBuffer = await this.replayDetail.dataFile.arrayBuffer();
      const state = this.replayDetail.state;
      this.sampleRate = state.sampleRate;
      this.frequency = state.centerFrequency;
      const replayProvider = new SigMfReplaySourceProvider(
        arrayBuffer,
        state.format,
        this.frequency,
        this.sampleRate,
      );
      this.radio = new Radio(replayProvider, this._sampleReceiver, {
        buffersPerSecond: 20,
      });
      this.radio.addEventListener("radio", (event) =>
        this.handleRadioEvent(event.detail),
      );
      await this.radio.setFrequency(this.frequency);
      await this.radio.setSampleRate(this.sampleRate);
      await this.radio.start();
      this._replayActive = true;
      const replayPanel = this.shadowRoot.querySelector(
        "shadow-claw-rtl-sdr-replay-panel",
      );
      replayPanel?.setPlaying(true);
      this.status?.setStatus("Replay started", "receiving");
    } catch (error) {
      this.status?.setStatus(
        `Replay error: ${error?.message || error}`,
        "error",
      );
    }
  }

  async stopReplay() {
    this.audioPlayer?.stop?.();
    this.demodulator?.stopPlayback?.();
    if (this.radio?.isPlaying()) await this.radio.stop();
    this._replayActive = false;
    const replayPanel = this.shadowRoot.querySelector(
      "shadow-claw-rtl-sdr-replay-panel",
    );
    replayPanel?.setPlaying(false);
    this.status?.setStatus("Replay stopped");
  }

  async start() {
    if (!("usb" in navigator)) {
      this.status?.setStatus(
        "WebUSB requires Chrome or Edge on HTTPS or localhost.",
        "error",
      );
      return;
    }
    if (this._replayActive) {
      if (this.radio?.isPlaying()) await this.radio.stop();
      this._replayActive = false;
      this.radio = new Radio(new RtlProvider(), this._sampleReceiver, {
        buffersPerSecond: 20,
      });
      this.radio.setFrequency(this.frequency);
      this.radio.setSampleRate(this.sampleRate);
      this.radio.setGain(null);
      this.radio.addEventListener("radio", (event) =>
        this.handleRadioEvent(event.detail),
      );
      this.radio.ready();
    }
    this.status?.setStatus("Select an RTL-SDR device");
    await this.radio.start();
  }

  async stop() {
    this.audioPlayer?.stop?.();
    this.demodulator?.stopPlayback?.();
    await this.radio.stop();
  }

  async tune(frequency) {
    this.frequency = frequency;
    await this.radio.setFrequency(this.frequency);
    this.recorder?.setReceiverState({
      frequency: this.frequency,
      sampleRate: this.sampleRate,
      gain: this.radio.getGain(),
      ppm: this.radio.getFrequencyCorrection(),
      source: this.radio.getDirectSamplingMethod() === 0 ? "tuner" : "direct",
    });
    this.status?.setStatus(`Tuned to ${(frequency / 1000000).toFixed(3)} MHz`);
  }

  changeMode(scheme) {
    const modes = {
      WBFM: { scheme: "WBFM", stereo: true },
      NBFM: { scheme: "NBFM", maxF: 5000, squelch: 0 },
      AM: { scheme: "AM", bandwidth: 15000, squelch: 0 },
      USB: { scheme: "USB", bandwidth: 2800, squelch: 0 },
      LSB: { scheme: "LSB", bandwidth: 2800, squelch: 0 },
      CW: { scheme: "CW", bandwidth: 50 },
    };
    this.demodulator.setMode(modes[scheme]);
    this.status?.setStatus(`${scheme} demodulator`);
  }

  async changeRate(rate) {
    this.sampleRate = rate;
    await this.radio.setSampleRate(this.sampleRate);
    this.recorder?.setSampleRate(this.sampleRate);
    this.recorder?.setReceiverState({
      frequency: this.frequency,
      sampleRate: this.sampleRate,
      gain: this.radio.getGain(),
      ppm: this.radio.getFrequencyCorrection(),
      source: this.radio.getDirectSamplingMethod() === 0 ? "tuner" : "direct",
    });
    this.status?.setStatus(
      `Sample rate ${(this.sampleRate / 1000000).toFixed(3)} MSPS`,
    );
  }

  async changeGain(value) {
    const gain = value === "auto" ? null : Number(value);
    await this.radio.setGain(gain);
    this.recorder?.setReceiverState({
      frequency: this.frequency,
      sampleRate: this.sampleRate,
      gain,
      ppm: this.radio.getFrequencyCorrection(),
      source: this.radio.getDirectSamplingMethod() === 0 ? "tuner" : "direct",
    });
    this.status?.setStatus(
      gain === null ? "Automatic gain" : `Gain ${gain} dB`,
    );
  }

  async changeSource(method) {
    await this.radio.setDirectSamplingMethod(
      method === 1
        ? DirectSampling.I
        : method === 2
          ? DirectSampling.Q
          : DirectSampling.Off,
    );
    this.recorder?.setReceiverState({
      frequency: this.frequency,
      sampleRate: this.sampleRate,
      gain: this.radio.getGain(),
      ppm: this.radio.getFrequencyCorrection(),
      source: method === 0 ? "tuner" : "direct",
    });
    this.status?.setStatus(
      method === 0
        ? "Tuner source"
        : `Direct sampling ${method === 1 ? "I" : "Q"}`,
    );
  }
}

defineElement("shadow-claw-rtl-sdr-workbench", ShadowClawRtlSdrWorkbench);
