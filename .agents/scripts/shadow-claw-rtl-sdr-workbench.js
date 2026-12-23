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
import { getMode } from "https://esm.sh/@jtarrio/signals@0.10.0/demod/modes.js";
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
import {
  extractDemodTelemetry,
  resolveDemodModeConfig,
  serializeRadioCommands,
} from "./shadow-claw-rtl-sdr-radio-commands.js";
import { SigMfReplaySourceProvider } from "./shadow-claw-rtl-sdr-replay.js";
import { SyntheticRfSourceProvider } from "./shadow-claw-rtl-sdr-synthetic-source.js";
import {
  findSpectrumPeaks,
  lookupBandPlan,
} from "./shadow-claw-rtl-sdr-signal-analysis.js";
import { createAgentBridge } from "./shadow-claw-rtl-sdr-agent-bridge.js";
import { ShadowClawRtlSdrPlayer } from "./shadow-claw-rtl-sdr-player.js";
import {
  clampDockWidth,
  loadSettings,
  resetReceiverSettings,
  resetViewSettings,
  saveSettings,
} from "./shadow-claw-rtl-sdr-settings.js";

const ENABLE_RDS_ADSB_DECODERS = false;

export class ShadowClawRtlSdrWorkbench extends BaseElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.settings = loadSettings(
      typeof localStorage !== "undefined" ? localStorage : null,
    );
    this.frequency = 100000000;
    this.sampleRate = 2048000;
    this.currentMode = "WBFM";
    this.currentBandwidth = 150000;
    this.currentSquelch = 0;
    this.currentStereo = true;
    this.currentDeemphasis = 75;
    this.fftSize = this.settings.fftSize;
    this._replayActive = false;
    this._demoActive = false;
    this._hardwareConnected = false;
    this._replayProvider = null;
    this._agentBridge = null;
    this._lastSpectrumFrame = null;
    this._lastAgentSnapshot = null;
    this._lastAgentAction = "No agent actions yet";
    this._agentReadOnly = Boolean(this.settings.agentReadOnly);
    this._onPointerMove = null;
    this._onPointerUp = null;
    this._onDockMove = null;
    this._onDockUp = null;
    this._onUsbDisconnect = null;
    this._onKeydownEscape = null;
    this._pendingReset = null;
    this.vfos = this.settings.vfos;
    this.selectedVfoId = this.settings.selectedVfoId;
  }

  connectedCallback() {
    this.render();
    this._onReplayEof = () => {
      if (!this._replayActive) return;
      void this.stopReplay();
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
    this._onUsbDisconnect = () => {
      this.recorder?.abortCapture?.("USB device disconnected");
      this.source?.setState("stopped");
      this.source?.setDeviceInfo(null);
      this.status?.setStatus("USB device disconnected", "error");
    };
    this._onKeydownEscape = (event) => {
      if (event.key === "Escape") {
        this._clearFocusView();
      }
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
      window.addEventListener("keydown", this._onKeydownEscape);
    }
    if (
      typeof navigator !== "undefined" &&
      navigator.usb &&
      typeof navigator.usb.addEventListener === "function"
    ) {
      navigator.usb.addEventListener("disconnect", this._onUsbDisconnect);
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
    this.spectrumAnalyzer = new Spectrum(this.fftSize);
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
          this._lastSpectrumFrame = detail;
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
              fftSize: this.fftSize,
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
              const frameDetail = {
                spectrum: shiftedSpectrum,
                centerFrequency: pending.frequency,
                sampleRate: this.sampleRate,
              };
              this._lastSpectrumFrame = frameDetail;
              window.dispatchEvent(
                new CustomEvent("shadow-claw-rtl-sdr-spectrum", {
                  detail: frameDetail,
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
    this._syncRecorderState();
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
    this.modePanel?.setConnected?.(false);
    this._setupAgentBridge();
    this._syncTelemetry();
  }

  _captureAgentSnapshot() {
    this._lastAgentSnapshot = {
      frequency: this.frequency,
      sampleRate: this.sampleRate,
      mode: this.currentMode,
      bandwidth: this.currentBandwidth,
      squelch: this.currentSquelch,
      stereo: this.currentStereo,
      gain: this.radio?.getGain?.() ?? null,
    };
    const undoBtn = this.shadowRoot?.getElementById("agent-undo");
    if (undoBtn) undoBtn.disabled = false;
  }

  _updateAgentStatus(message) {
    this._lastAgentAction = message;
    const el = this.shadowRoot?.getElementById("agent-action-status");
    if (el) el.textContent = message;
  }

  async _undoAgentAction() {
    const snap = this._lastAgentSnapshot;
    if (!snap) {
      return { ok: false, error: "Nothing to undo." };
    }
    this._lastAgentSnapshot = null;
    const undoBtn = this.shadowRoot?.getElementById("agent-undo");
    if (undoBtn) undoBtn.disabled = true;
    this.currentMode = snap.mode;
    this.currentBandwidth = snap.bandwidth;
    this.currentSquelch = snap.squelch;
    this.currentStereo = snap.stereo;
    this.applyDemodMode();
    await this.tune(snap.frequency);
    await this.changeGain(snap.gain === null ? "auto" : String(snap.gain));
    this._updateAgentStatus(
      `Undid last action (restored ${(snap.frequency / 1000000).toFixed(3)} MHz ${snap.mode})`,
    );
    return { ok: true, restored: snap };
  }

  _setupAgentBridge() {
    this._agentBridge?.close();
    this._agentBridge = createAgentBridge({
      isLocked: () => this._agentReadOnly,
      onAction: ({ action, payload }) => {
        const suffix = payload?.frequency
          ? ` ${(Number(payload.frequency) / 1000000).toFixed(3)} MHz`
          : payload?.mode
            ? ` ${payload.mode}`
            : "";
        this._updateAgentStatus(`Agent executed ${action}${suffix}`);
      },
      handlers: {
        status: () => ({
          ok: true,
          frequency: this.frequency,
          sampleRate: this.sampleRate,
          gain: this.radio?.getGain?.() ?? null,
          mode: this.currentMode,
          demo: this._demoActive,
          replay: this._replayActive,
          connected: this._hardwareConnected,
          readOnlyLock: this._agentReadOnly,
          vfos: this.vfos,
        }),
        spectrum: () => ({
          ok: true,
          fftSize: this.fftSize,
          dbFloor: this.settings.dbFloor,
          dbCeiling: this.settings.dbCeiling,
          palette: this.settings.palette,
          zoom: this.settings.zoom,
          waterfallDepth: this.settings.waterfallDepth,
        }),
        scan_peaks: (payload) => {
          const frame = this._lastSpectrumFrame;
          if (!frame?.spectrum?.length) {
            return { ok: true, peaks: [], note: "No spectrum frame yet." };
          }
          const peaks = findSpectrumPeaks(frame.spectrum, {
            centerFrequency: frame.centerFrequency || this.frequency,
            sampleRate: frame.sampleRate || this.sampleRate,
            thresholdDb: payload?.thresholdDb,
            maxPeaks: payload?.maxPeaks,
          });
          return { ok: true, peaks };
        },
        identify_band: (payload) => {
          const freq = Number(payload?.frequency) || this.frequency;
          return { ok: true, frequency: freq, ...lookupBandPlan(freq) };
        },
        tune: async (payload) => {
          const freq = Number(payload?.frequency);
          if (!Number.isFinite(freq) || freq < 24000000 || freq > 1766000000) {
            return {
              ok: false,
              error: "Frequency must be between 24 and 1766 MHz.",
            };
          }
          this._captureAgentSnapshot();
          await this.tune(Math.round(freq));
          return { ok: true, frequency: Math.round(freq) };
        },
        set_mode: (payload) => {
          this._captureAgentSnapshot();
          if (payload?.bandwidth)
            this.currentBandwidth = Number(payload.bandwidth);
          if (payload?.squelch !== undefined)
            this.currentSquelch = Number(payload.squelch);
          this.changeMode(
            String(payload?.mode || this.currentMode).toUpperCase(),
          );
          return { ok: true, mode: this.currentMode };
        },
        set_gain: async (payload) => {
          this._captureAgentSnapshot();
          await this.changeGain(
            payload?.gain === null ? "auto" : payload?.gain,
          );
          return { ok: true, gain: this.radio?.getGain?.() ?? null };
        },
        stop: async () => {
          await this.stop();
          return { ok: true, state: "stopped" };
        },
        demo: async (payload) => {
          const action = payload?.action || "status";
          if (action === "start") {
            await this.startDemo();
          } else if (action === "stop") {
            await this.stopDemo();
          }
          return { ok: true, active: this._demoActive };
        },
        undo: async () => this._undoAgentAction(),
      },
    });
  }

  disconnectedCallback() {
    this._agentBridge?.close();
    this._agentBridge = null;
    this.recorder?.abortCapture?.("workbench disconnected");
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
    if (this._onKeydownEscape && typeof window !== "undefined") {
      window.removeEventListener("keydown", this._onKeydownEscape);
      this._onKeydownEscape = null;
    }
    if (
      this._onUsbDisconnect &&
      typeof navigator !== "undefined" &&
      navigator.usb &&
      typeof navigator.usb.removeEventListener === "function"
    ) {
      navigator.usb.removeEventListener("disconnect", this._onUsbDisconnect);
      this._onUsbDisconnect = null;
    }
    if (this._onPointerMove) {
      window.removeEventListener("pointermove", this._onPointerMove);
      this._onPointerMove = null;
    }
    if (this._onPointerUp) {
      window.removeEventListener("pointerup", this._onPointerUp);
      this._onPointerUp = null;
    }
    if (this._onDockMove) {
      window.removeEventListener("pointermove", this._onDockMove);
      this._onDockMove = null;
    }
    if (this._onDockUp) {
      window.removeEventListener("pointerup", this._onDockUp);
      this._onDockUp = null;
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

  _persistSettings() {
    this.settings = saveSettings(
      typeof localStorage !== "undefined" ? localStorage : null,
      {
        ...this.settings,
        fftSize: this.fftSize,
        agentReadOnly: this._agentReadOnly,
        vfos: this.vfos,
        selectedVfoId: this.selectedVfoId,
      },
    );
  }

  _syncRecorderState() {
    this.recorder?.setReceiverState({
      frequency: this.frequency,
      sampleRate: this.sampleRate,
      gain: this.radio?.getGain?.() ?? null,
      ppm: this.radio?.getFrequencyCorrection?.() ?? 0,
      source:
        this.radio?.getDirectSamplingMethod?.() === 0 ? "tuner" : "direct",
    });
  }

  _syncTelemetry() {
    const demod = extractDemodTelemetry(this.demodulator);
    this.status?.setTelemetry?.({
      frequency: this.frequency,
      sampleRate: this.sampleRate,
      gain: this.radio?.getGain?.() ?? null,
      mode: this.currentMode,
      stereo: this.currentStereo,
      stereoLocked: demod.stereoLocked,
      signalLevel: demod.signalLevel,
      replay: this._replayActive,
      demo: this._demoActive,
    });
    this.spectrum?.setVfos?.(this.vfos, this.selectedVfoId);
  }

  _dragHandle(id, label) {
    return `<button class="workbench__drag-handle" type="button" draggable="true" data-drag-card="${id}" aria-label="Drag to reorder ${label}" title="Drag or use arrow keys to reorder ${label}">⠿</button>`;
  }

  render() {
    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: block; width: 100%; container-type: inline-size;
          --rtl-sdr-dock-width: ${this.settings.dockWidthPx}px;
        }
        * { box-sizing: border-box; }
        .workbench {
          display: grid; gap: 1.25rem; min-width: 0;
          width: 100%; padding: 1.25rem;
          border: 1px solid var(--shadow-claw-border-color, #3b494a);
          border-radius: var(--shadow-claw-radius-m, 10px);
          background: var(--shadow-claw-bg-secondary, #181f20);
        }
        .workbench__header {
          display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: .75rem;
          border-bottom: 1px solid var(--shadow-claw-border-color, #3b494a); padding-bottom: .75rem;
        }
        .workbench__title { margin: 0; color: var(--shadow-claw-accent-primary, #bcc2c2); font-size: 1.1rem; }
        .workbench__header-actions { display: flex; flex-wrap: wrap; gap: .4rem; }
        .workbench__agent-strip {
          display: flex; flex-wrap: wrap; align-items: center; gap: .5rem;
          padding: .55rem .75rem;
          border: 1px solid var(--shadow-claw-border-color, #3b494a);
          border-radius: var(--shadow-claw-radius-s, 6px);
          background: var(--shadow-claw-bg-tertiary, #242b2c);
          font: .76rem/1.4 var(--shadow-claw-font-mono, monospace);
          color: var(--shadow-claw-text-secondary, #94a3b8);
        }
        .workbench__agent-strip[hidden] { display: none; }
        .workbench__agent-status { flex: 1 1 12rem; min-width: 0; }
        .workbench__action-btn[aria-pressed="true"] {
          border-color: var(--shadow-claw-accent-primary, #bcc2c2);
          color: var(--shadow-claw-accent-primary, #bcc2c2);
        }
        .workbench__action-btn {
          min-height: 44px; padding: .45rem .75rem; cursor: pointer;
          border: 1px solid var(--shadow-claw-border-color, #3b494a);
          border-radius: var(--shadow-claw-radius-s, 6px);
          background: var(--shadow-claw-bg-tertiary, #242b2c);
          color: var(--shadow-claw-text-primary, #dfe4e4);
          font: 600 .78rem var(--shadow-claw-font-mono, monospace);
        }
        .workbench__action-btn:focus-visible {
          outline: 2px solid var(--shadow-claw-accent-primary, #bcc2c2);
          outline-offset: 2px;
        }
        .workbench__grid { display: grid; gap: 1.25rem; min-width: 0; }
        .workbench__splitter { display: none; }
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
        .workbench__focused {
          position: fixed;
          inset: .75rem;
          z-index: 1000;
          overflow: auto;
          background: var(--shadow-claw-bg-secondary, #181f20);
          border: 2px solid var(--shadow-claw-accent-primary, #bcc2c2);
          border-radius: var(--shadow-claw-radius-m, 10px);
          padding: 1rem;
        }
        .workbench [hidden], .workbench .hidden { display: none !important; }
        dialog {
          max-width: min(28rem, 92vw);
          border: 1px solid var(--shadow-claw-border-color, #3b494a);
          border-radius: var(--shadow-claw-radius-m, 10px);
          background: var(--shadow-claw-bg-secondary, #181f20);
          color: var(--shadow-claw-text-primary, #dfe4e4);
          padding: 1rem;
        }
        dialog::backdrop { background: rgba(0, 0, 0, 0.6); }
        @container (max-width: 520px) {
          .workbench { padding: .75rem; }
          .workbench__header { align-items: flex-start; }
          .workbench__grid { grid-template-columns: 1fr; }
        }
        @container (min-width: 760px) {
          .workbench__grid { grid-template-columns: minmax(280px, var(--rtl-sdr-dock-width, 340px)) minmax(0, 1fr); }
        }
        @container (min-width: 1024px) {
          .workbench__grid { grid-template-columns: minmax(280px, var(--rtl-sdr-dock-width, 340px)) 12px minmax(0, 1fr); }
          .workbench__splitter {
            display: block; cursor: col-resize; touch-action: none;
            border-radius: 999px; background: var(--shadow-claw-border-color, #3b494a);
            min-height: 44px;
          }
          .workbench__splitter:focus-visible {
            outline: 2px solid var(--shadow-claw-accent-primary, #bcc2c2);
            outline-offset: 2px;
          }
        }
        @supports not (container-type: inline-size) {
          @media (min-width: 760px) {
            .workbench__grid { grid-template-columns: minmax(280px, var(--rtl-sdr-dock-width, 340px)) minmax(0, 1fr); }
          }
          @media (min-width: 1024px) {
            .workbench__grid { grid-template-columns: minmax(280px, var(--rtl-sdr-dock-width, 340px)) 12px minmax(0, 1fr); }
            .workbench__splitter { display: block; cursor: col-resize; }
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
          <div class="workbench__header-actions">
            <button class="workbench__action-btn" id="toggle-agent-controls" type="button" aria-expanded="false" aria-controls="agent-control-strip">Agent Controls</button>
            <button class="workbench__action-btn" id="reset-view" type="button">Reset View</button>
            <button class="workbench__action-btn" id="reset-receiver" type="button">Reset Receiver Settings</button>
          </div>
        </div>
        <div class="workbench__agent-strip" id="agent-control-strip" aria-label="Agent control safety bar" hidden>
          <span class="workbench__agent-status" id="agent-action-status" role="status" aria-live="polite">${this._lastAgentAction}</span>
          <button class="workbench__action-btn" id="agent-undo" type="button" ${this._lastAgentSnapshot ? "" : "disabled"}>Undo</button>
          <button class="workbench__action-btn" id="agent-lock" type="button" aria-pressed="${this._agentReadOnly}">
            ${this._agentReadOnly ? "Agent: Read-only" : "Agent: Active"}
          </button>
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
          <div
            class="workbench__splitter"
            id="dock-splitter"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize receiver controls dock"
            aria-valuemin="280"
            aria-valuemax="560"
            aria-valuenow="${this.settings.dockWidthPx}"
            tabindex="0"
          ></div>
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
        <dialog id="reset-dialog" aria-labelledby="reset-dialog-title">
          <h3 id="reset-dialog-title" style="margin:0 0 .5rem;">Confirm reset</h3>
          <p id="reset-dialog-message" style="margin:0 0 .75rem;"></p>
          <div class="workbench__header-actions">
            <button class="workbench__action-btn" id="reset-confirm" type="button">Confirm reset</button>
            <button class="workbench__action-btn" id="reset-cancel" type="button">Cancel</button>
          </div>
        </dialog>
      </section>
    `;

    this.source = this.shadowRoot.querySelector("shadow-claw-rtl-sdr-source");
    this.tuner = this.shadowRoot.querySelector("shadow-claw-rtl-sdr-tuner");
    this.modePanel = this.shadowRoot.querySelector("shadow-claw-rtl-sdr-mode");
    this.status = this.shadowRoot.querySelector("shadow-claw-rtl-sdr-status");
    this.spectrum = this.shadowRoot.querySelector(
      "shadow-claw-rtl-sdr-spectrum",
    );
    this.waterfall = this.shadowRoot.querySelector(
      "shadow-claw-rtl-sdr-waterfall",
    );
    this.vfo = this.shadowRoot.querySelector("shadow-claw-rtl-sdr-vfo");

    this.spectrum?.setSettings?.(this.settings);
    this.waterfall?.setSettings?.(this.settings);
    this.vfo?.setVfos?.(this.vfos, {
      selectedId: this.selectedVfoId,
      centerFrequency: this.frequency,
      sampleRate: this.sampleRate,
    });

    this.attachEvents();
    this.setupAgentControls();
    this.setupDockSplitter();
    this.setupResetDialogs();
    this.setupDrawers();
    this.setupCardReorder();
  }

  setupAgentControls() {
    this.shadowRoot
      .getElementById("toggle-agent-controls")
      ?.addEventListener("click", (ev) => {
        const strip = this.shadowRoot.getElementById("agent-control-strip");
        if (!strip) return;
        strip.hidden = !strip.hidden;
        ev.currentTarget.setAttribute("aria-expanded", String(!strip.hidden));
      });
    this.shadowRoot
      .getElementById("agent-undo")
      ?.addEventListener("click", () => {
        void this._undoAgentAction();
      });
    this.shadowRoot
      .getElementById("agent-lock")
      ?.addEventListener("click", (ev) => {
        this._agentReadOnly = !this._agentReadOnly;
        ev.currentTarget.setAttribute(
          "aria-pressed",
          String(this._agentReadOnly),
        );
        ev.currentTarget.textContent = this._agentReadOnly
          ? "Agent: Read-only"
          : "Agent: Active";
        this._persistSettings();
        this._updateAgentStatus(
          this._agentReadOnly
            ? "Agent locked to read-only"
            : "Agent commands unlocked",
        );
      });
  }

  setupDockSplitter() {
    const splitter = this.shadowRoot.getElementById("dock-splitter");
    if (!splitter) return;
    const applyWidth = (px) => {
      const clamped = clampDockWidth(px);
      this.settings.dockWidthPx = clamped;
      this.style.setProperty("--rtl-sdr-dock-width", `${clamped}px`);
      splitter.setAttribute("aria-valuenow", String(clamped));
      this._persistSettings();
    };

    splitter.addEventListener("keydown", (event) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        applyWidth(this.settings.dockWidthPx - 20);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        applyWidth(this.settings.dockWidthPx + 20);
      }
    });

    let dragging = false;
    let startX = 0;
    let startWidth = this.settings.dockWidthPx;
    splitter.addEventListener("pointerdown", (event) => {
      dragging = true;
      startX = event.clientX;
      startWidth = this.settings.dockWidthPx;
      splitter.setPointerCapture?.(event.pointerId);
    });
    this._onDockMove = (event) => {
      if (!dragging) return;
      applyWidth(startWidth + (event.clientX - startX));
    };
    this._onDockUp = () => {
      dragging = false;
    };
    window.addEventListener("pointermove", this._onDockMove);
    window.addEventListener("pointerup", this._onDockUp);
  }

  setupResetDialogs() {
    const dialog = this.shadowRoot.getElementById("reset-dialog");
    const msg = this.shadowRoot.getElementById("reset-dialog-message");
    const openConfirm = (message, onConfirm) => {
      this._pendingReset = onConfirm;
      if (dialog && typeof dialog.showModal === "function" && msg) {
        msg.textContent = message;
        dialog.showModal();
      } else if (
        typeof window !== "undefined" &&
        typeof window.confirm === "function"
      ) {
        if (window.confirm(message)) onConfirm();
        this._pendingReset = null;
      } else {
        onConfirm();
        this._pendingReset = null;
      }
    };

    this.shadowRoot
      .getElementById("reset-view")
      ?.addEventListener("click", () => {
        openConfirm(
          "Reset layout view? This restores default dock width, palette, zoom, dB range, drawer order, and open drawers without removing bookmarks or VFOs.",
          () => {
            this.settings = saveSettings(
              typeof localStorage !== "undefined" ? localStorage : null,
              resetViewSettings(this.settings),
            );
            try {
              localStorage.removeItem("shadow-claw-rtl-sdr-drawers");
              localStorage.removeItem("shadow-claw-rtl-sdr-card-order-left");
              localStorage.removeItem("shadow-claw-rtl-sdr-card-order-right");
              localStorage.removeItem("shadow-claw-rtl-sdr-card-order-visual");
            } catch (_) {}
            this.render();
            this.status?.setStatus("View settings reset");
          },
        );
      });

    this.shadowRoot
      .getElementById("reset-receiver")
      ?.addEventListener("click", () => {
        openConfirm(
          "Reset receiver settings? This restores default FFT size (2048), frequency (100 MHz), sample rate (2.048 MSPS), and a single default VFO.",
          () => {
            this.settings = saveSettings(
              typeof localStorage !== "undefined" ? localStorage : null,
              resetReceiverSettings(this.settings),
            );
            this.fftSize = this.settings.fftSize;
            this.vfos = this.settings.vfos;
            this.selectedVfoId = this.settings.selectedVfoId;
            this.spectrumAnalyzer = new Spectrum(this.fftSize);
            this.vfo?.setVfos?.(this.vfos, {
              selectedId: this.selectedVfoId,
              centerFrequency: this.frequency,
              sampleRate: this.sampleRate,
            });
            void this.tune(100000000);
            void this.changeRate(2048000);
            this.status?.setStatus("Receiver settings reset");
          },
        );
      });

    this.shadowRoot
      .getElementById("reset-confirm")
      ?.addEventListener("click", () => {
        dialog?.close?.();
        const fn = this._pendingReset;
        this._pendingReset = null;
        fn?.();
      });
    this.shadowRoot
      .getElementById("reset-cancel")
      ?.addEventListener("click", () => {
        dialog?.close?.();
        this._pendingReset = null;
      });
  }

  _clearFocusView() {
    this.shadowRoot
      ?.querySelectorAll(".workbench__focused")
      .forEach((el) => el.classList.remove("workbench__focused"));
    if (typeof document !== "undefined" && document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  _toggleFocusView(target, focused) {
    this._clearFocusView();
    if (!focused) return;
    const selector = target === "scope" ? "#scope-drawer" : "#spectrum-drawer";
    const el = this.shadowRoot?.querySelector(selector);
    if (!el) return;
    el.open = true;
    el.classList.add("workbench__focused");
    if (typeof el.requestFullscreen === "function") {
      el.requestFullscreen().catch(() => {});
    }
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
        } else if (drawer.id === "spectrum-drawer") {
          if (drawer.open) {
            this.spectrum?.draw?.();
            this.waterfall?.draw?.();
          }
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
    this.shadowRoot.addEventListener(
      "rtl-sdr-demo-start",
      () => void this.startDemo(),
    );
    this.shadowRoot.addEventListener(
      "rtl-sdr-demo-stop",
      () => void this.stopDemo(),
    );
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
    this.shadowRoot.addEventListener("rtl-sdr-bandwidth", (event) => {
      this.currentBandwidth =
        Number(event.detail.bandwidth) || this.currentBandwidth;
      this.applyDemodMode();
    });
    this.shadowRoot.addEventListener("rtl-sdr-squelch", (event) => {
      this.currentSquelch = Number(event.detail.squelch) || 0;
      this.applyDemodMode();
    });
    this.shadowRoot.addEventListener("rtl-sdr-stereo", (event) => {
      this.currentStereo = Boolean(event.detail.stereo);
      this.applyDemodMode();
      this._syncTelemetry();
    });
    this.shadowRoot.addEventListener("rtl-sdr-deemphasis", (event) => {
      this.currentDeemphasis = Number(event.detail.deemphasis) || 75;
      this.applyDemodMode();
    });
    this.shadowRoot.addEventListener("rtl-sdr-mute", (event) => {
      this.audioPlayer?.setMuted?.(Boolean(event.detail.muted));
    });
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
          this._syncRecorderState();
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
    this.shadowRoot.addEventListener("rtl-sdr-fft-size", (event) => {
      const next = Number(event.detail.fftSize);
      if ([512, 1024, 2048, 4096, 8192].includes(next)) {
        this.fftSize = next;
        this.spectrumAnalyzer = new Spectrum(this.fftSize);
        this.spectrumAnalyzer.setSampleRate(this.sampleRate);
        this._persistSettings();
        this.status?.setStatus(`FFT size ${this.fftSize}`);
      }
    });
    this.shadowRoot.addEventListener("rtl-sdr-spectrum-settings", (event) => {
      const detail = event.detail || {};
      this.settings = {
        ...this.settings,
        ...(Number.isFinite(Number(detail.fftSize))
          ? { fftSize: Number(detail.fftSize) }
          : {}),
        ...(Number.isFinite(Number(detail.dbFloor))
          ? { dbFloor: Number(detail.dbFloor) }
          : {}),
        ...(Number.isFinite(Number(detail.dbCeiling))
          ? { dbCeiling: Number(detail.dbCeiling) }
          : {}),
        ...(detail.palette ? { palette: detail.palette } : {}),
        ...(Number.isFinite(Number(detail.zoom))
          ? { zoom: Number(detail.zoom) }
          : {}),
      };
      this.waterfall?.setSettings?.({
        ...this.settings,
        ...(Number.isFinite(Number(detail.panHz))
          ? { panHz: Number(detail.panHz) }
          : {}),
      });
      this._persistSettings();
    });
    this.shadowRoot.addEventListener("rtl-sdr-focus-view", (event) => {
      this._toggleFocusView(
        event.detail?.target,
        Boolean(event.detail?.focused),
      );
    });
    this.shadowRoot.addEventListener("rtl-sdr-vfo-add", () => {
      const nextId = `vfo-${Date.now()}`;
      const nextFrequency = Math.min(
        1766000000,
        this.frequency + this.vfos.length * 100000,
      );
      this.vfos = [
        ...this.vfos,
        createVfo({ id: nextId, frequency: nextFrequency }),
      ];
      this.selectedVfoId = nextId;
      this.vfo?.setVfos(this.vfos, {
        selectedId: this.selectedVfoId,
        centerFrequency: this.frequency,
        sampleRate: this.sampleRate,
      });
      this._persistSettings();
      this._syncTelemetry();
    });
    this.shadowRoot.addEventListener("rtl-sdr-vfo-select", (event) => {
      this.selectedVfoId = event.detail.id;
      const vfo = this.vfos.find((item) => item.id === this.selectedVfoId);
      if (vfo) {
        this.changeMode(vfo.mode);
        void this.tune(vfo.frequency);
      }
      this._persistSettings();
      this._syncTelemetry();
    });
    this.shadowRoot.addEventListener("rtl-sdr-vfo-remove", (event) => {
      this.vfos = removeVfo(this.vfos, event.detail.id);
      if (this.selectedVfoId === event.detail.id) {
        this.selectedVfoId = this.vfos[0]?.id || null;
      }
      this.vfo?.setVfos(this.vfos, {
        selectedId: this.selectedVfoId,
        centerFrequency: this.frequency,
        sampleRate: this.sampleRate,
      });
      this._persistSettings();
      this._syncTelemetry();
    });
    this.shadowRoot.addEventListener("rtl-sdr-vfo-update", (event) => {
      this.vfos = this.vfos.map((vfo) =>
        vfo.id === event.detail.id ? updateVfo(vfo, event.detail.patch) : vfo,
      );
      this.vfo?.setVfos(this.vfos, {
        selectedId: this.selectedVfoId,
        centerFrequency: this.frequency,
        sampleRate: this.sampleRate,
      });
      if (event.detail.patch.frequency)
        void this.tune(event.detail.patch.frequency);
      if (event.detail.patch.mode && event.detail.id === this.selectedVfoId) {
        this.changeMode(event.detail.patch.mode);
      }
      this._persistSettings();
      this._syncTelemetry();
    });
    this.shadowRoot.addEventListener("rtl-sdr-bookmark-select", (event) => {
      const bm = event.detail;
      if (!bm) return;
      this.modePanel?.setReceiverControls?.({
        mode: bm.mode,
        bandwidth: bm.bandwidth,
        gain: bm.gain,
        ppm: bm.ppm,
      });
      if (bm.mode) this.changeMode(bm.mode);
      if (bm.gain !== undefined) {
        void this.changeGain(bm.gain === null ? "auto" : String(bm.gain));
      }
    });
    this.shadowRoot.addEventListener("rtl-sdr-replay-load", (event) => {
      this.replayDetail = event.detail;
    });
    this.shadowRoot.addEventListener("rtl-sdr-replay-start", () => {
      void this.startReplay();
    });
    this.shadowRoot.addEventListener("rtl-sdr-replay-stop", () => {
      void this.stopReplay();
    });
    this.shadowRoot.addEventListener("rtl-sdr-replay-seek", (event) => {
      this._replayProvider?.activeSource?.seekToSample?.(
        event.detail?.sampleOffset,
      );
    });
    this.shadowRoot.addEventListener("rtl-sdr-replay-pause", (event) => {
      const src = this._replayProvider?.activeSource;
      if (!src) return;
      if (event.detail?.paused) src.pause?.();
      else src.resume?.();
    });
    this.shadowRoot.addEventListener("rtl-sdr-replay-speed", (event) => {
      this._replayProvider?.activeSource?.setPlaybackRate?.(event.detail?.rate);
    });
  }

  applyDemodMode() {
    if (!this.demodulator) return;
    const config = resolveDemodModeConfig(
      this.currentMode,
      {
        bandwidth: this.currentBandwidth,
        squelch: this.currentSquelch,
        stereo: this.currentStereo,
        deemphasis: this.currentDeemphasis,
      },
      typeof getMode === "function" ? getMode : null,
    );
    this.demodulator.setMode(config);
  }

  handleRadioEvent(detail) {
    if (detail.type === "started") {
      this._hardwareConnected = !this._replayActive && !this._demoActive;
      this.source?.setState(this._demoActive ? "demo" : "receiving");
      this.modePanel?.setConnected?.(this._hardwareConnected);
      this.status?.setStatus(
        this._demoActive ? "Demo RF active" : "Receiving",
        "receiving",
      );
    } else if (detail.type === "stopped") {
      this._hardwareConnected = false;
      this.recorder?.abortCapture?.("radio stopped");
      this.source?.setState("stopped");
      this.modePanel?.setConnected?.(false);
      this.status?.setStatus("Stopped");
    } else if (detail.type === "error") {
      this._hardwareConnected = false;
      this.recorder?.abortCapture?.("radio error");
      this.source?.setState("error");
      this.modePanel?.setConnected?.(false);
      const error = detail.exception;
      this.status?.setStatus(`Error: ${error?.message || error}`, "error");
    }
    this._syncTelemetry();
  }

  async startDemo() {
    try {
      this.recorder?.abortCapture?.("switched to demo signal");
      if (this.radio?.isPlaying()) await this.radio.stop();
      this._replayActive = false;
      this._replayProvider = null;
      this._demoActive = true;
      this._hardwareConnected = false;
      const demoProvider = new SyntheticRfSourceProvider({
        sampleRate: this.sampleRate,
        centerFrequency: this.frequency,
      });
      this.radio = new Radio(demoProvider, this._sampleReceiver, {
        buffersPerSecond: 20,
      });
      this.radio.addEventListener("radio", (event) =>
        this.handleRadioEvent(event.detail),
      );
      await this.radio.setFrequency(this.frequency);
      await this.radio.setSampleRate(this.sampleRate);
      await this.radio.start();
      this.source?.setState("demo");
      this.modePanel?.setConnected?.(false);
      this.status?.setStatus(
        "Demo RF active (100.0, 121.5, 146.52, 162.55 MHz)",
        "receiving",
      );
      this._syncTelemetry();
    } catch (error) {
      this._demoActive = false;
      this.status?.setStatus(`Demo error: ${error?.message || error}`, "error");
    }
  }

  async stopDemo() {
    this.audioPlayer?.stop?.();
    this.demodulator?.stopPlayback?.();
    if (this.radio?.isPlaying()) await this.radio.stop();
    this._demoActive = false;
    this.source?.setState("stopped");
    this.status?.setStatus("Demo RF stopped");
    this._syncTelemetry();
  }

  async startReplay() {
    if (!this.replayDetail) {
      this.status?.setStatus("Load a SigMF replay first", "error");
      return;
    }
    try {
      this.recorder?.abortCapture?.("switched to replay");
      if (this.radio?.isPlaying()) await this.radio.stop();
      const arrayBuffer = await this.replayDetail.dataFile.arrayBuffer();
      const state = this.replayDetail.state;
      this.sampleRate = state.sampleRate;
      this.frequency = state.centerFrequency;
      this._replayProvider = new SigMfReplaySourceProvider(
        arrayBuffer,
        state.format,
        this.frequency,
        this.sampleRate,
      );
      this.radio = new Radio(this._replayProvider, this._sampleReceiver, {
        buffersPerSecond: 20,
      });
      this.radio.addEventListener("radio", (event) =>
        this.handleRadioEvent(event.detail),
      );
      await this.radio.setFrequency(this.frequency);
      await this.radio.setSampleRate(this.sampleRate);
      await this.radio.start();
      this._replayActive = true;
      this.tuner?.setFrequency?.(this.frequency);
      const replayPanel = this.shadowRoot.querySelector(
        "shadow-claw-rtl-sdr-replay-panel",
      );
      replayPanel?.setPlaying(true);
      this.status?.setStatus("Replay started", "receiving");
      this._syncTelemetry();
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
    this._replayProvider = null;
    const replayPanel = this.shadowRoot.querySelector(
      "shadow-claw-rtl-sdr-replay-panel",
    );
    replayPanel?.setPlaying(false);
    this.status?.setStatus("Replay stopped");
    this._syncTelemetry();
  }

  async start() {
    if (!("usb" in navigator)) {
      this.status?.setStatus(
        "WebUSB requires Chrome or Edge on HTTPS or localhost.",
        "error",
      );
      return;
    }
    if (this._replayActive || this._demoActive) {
      if (this.radio?.isPlaying()) await this.radio.stop();
      this._replayActive = false;
      this._demoActive = false;
      this._replayProvider = null;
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
    this.source?.setState("connecting");
    this.status?.setStatus("Select an RTL-SDR device", "connecting");
    await this.radio.start();
    this._syncTelemetry();
  }

  async stop() {
    this.recorder?.abortCapture?.("receiver stopped");
    this.audioPlayer?.stop?.();
    this.demodulator?.stopPlayback?.();
    await this.radio.stop();
    this._syncTelemetry();
  }

  async tune(frequency) {
    this.recorder?.abortCapture?.("frequency changed");
    this.frequency = frequency;
    this.tuner?.setFrequency?.(frequency);
    this.waterfall?.shiftFrequency?.(frequency, this.sampleRate);
    await this.radio.setFrequency(this.frequency);
    this._syncRecorderState();
    this.vfo?.setVfos?.(this.vfos, {
      selectedId: this.selectedVfoId,
      centerFrequency: this.frequency,
      sampleRate: this.sampleRate,
    });
    this.status?.setStatus(`Tuned to ${(frequency / 1000000).toFixed(3)} MHz`);
    this._syncTelemetry();
  }

  changeMode(scheme) {
    this.currentMode = scheme || "WBFM";
    this.applyDemodMode();
    this.status?.setStatus(`${this.currentMode} demodulator`);
    this._syncTelemetry();
  }

  async changeRate(rate) {
    this.recorder?.abortCapture?.("sample rate changed");
    this.sampleRate = rate;
    await this.radio.setSampleRate(this.sampleRate);
    this.recorder?.setSampleRate(this.sampleRate);
    this._syncRecorderState();
    this.vfo?.setVfos?.(this.vfos, {
      selectedId: this.selectedVfoId,
      centerFrequency: this.frequency,
      sampleRate: this.sampleRate,
    });
    this.status?.setStatus(
      `Sample rate ${(this.sampleRate / 1000000).toFixed(3)} MSPS`,
    );
    this._syncTelemetry();
  }

  async changeGain(value) {
    this.recorder?.abortCapture?.("gain changed");
    const gain = value === "auto" ? null : Number(value);
    await this.radio.setGain(gain);
    this._syncRecorderState();
    this.status?.setStatus(
      gain === null ? "Automatic gain" : `Gain ${gain} dB`,
    );
    this._syncTelemetry();
  }

  async changeSource(method) {
    this.recorder?.abortCapture?.("source changed");
    await this.radio.setDirectSamplingMethod(
      method === 1
        ? DirectSampling.I
        : method === 2
          ? DirectSampling.Q
          : DirectSampling.Off,
    );
    this._syncRecorderState();
    this.status?.setStatus(
      method === 0
        ? "Tuner source"
        : `Direct sampling ${method === 1 ? "I" : "Q"}`,
    );
    this._syncTelemetry();
  }
}

defineElement("shadow-claw-rtl-sdr-workbench", ShadowClawRtlSdrWorkbench);
