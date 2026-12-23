import {
  BaseElement,
  defineElement,
} from "shadow-claw/components/shadow-claw-element";
import {
  SAMPLE_STATION_PRESETS,
  createBookmark,
  exportBookmarksJson,
  filterBookmarks,
  parseImportedBookmarks,
  removeBookmark,
  updateBookmark,
  validateBookmarks,
} from "./shadow-claw-rtl-sdr-bookmarks.js";
import { attachNumberDrag } from "./shadow-claw-rtl-sdr-number-drag.js";

function escapeHtml(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export class ShadowClawRtlSdrBookmarksPanel extends BaseElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.bookmarks = [];
    this.query = "";
    this.editingId = null;
    this._pendingAction = null;
  }

  connectedCallback() {
    this.restore();
    this.render();
  }

  restore() {
    try {
      const stored = JSON.parse(
        localStorage.getItem("shadow-claw-rtl-sdr-bookmarks") || "[]",
      );
      if (validateBookmarks(stored)) {
        this.bookmarks = stored.map((bookmark) => createBookmark(bookmark));
      } else {
        this.bookmarks = [];
      }
    } catch (_) {
      this.bookmarks = [];
    }
  }

  persist() {
    try {
      localStorage.setItem(
        "shadow-claw-rtl-sdr-bookmarks",
        JSON.stringify(this.bookmarks),
      );
    } catch (_) {}
  }

  _setStatus(message) {
    const status = this.shadowRoot?.getElementById("bookmark-status");
    if (status) status.textContent = message;
  }

  _confirmAction(message, onConfirm) {
    const dialog = this.shadowRoot?.getElementById("bookmark-confirm");
    const msgEl = this.shadowRoot?.getElementById("bookmark-confirm-msg");
    this._pendingAction = onConfirm;
    if (dialog && typeof dialog.showModal === "function" && msgEl) {
      msgEl.textContent = message;
      dialog.showModal();
      return;
    }
    if (typeof window !== "undefined" && typeof window.confirm === "function") {
      if (window.confirm(message)) onConfirm();
      this._pendingAction = null;
    } else {
      onConfirm();
      this._pendingAction = null;
    }
  }

  render() {
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; width: 100%; min-width: 0; container-type: inline-size; }
        * { box-sizing: border-box; }
        h3 { margin: var(--rtl-sdr-h3-margin, 0); }
        .bookmarks { display: grid; gap: .55rem; }
        .bookmarks__form { display: grid; gap: .45rem; }
        .bookmarks__actions { display: flex; flex-wrap: wrap; gap: .4rem; }
        input, select, button {
          min-height: 44px; min-width: 0;
          border: 1px solid var(--shadow-claw-border-color, #3b494a);
          border-radius: var(--shadow-claw-radius-s, 6px);
          background: var(--shadow-claw-bg-primary, #0c1213);
          color: var(--shadow-claw-text-primary, #dfe4e4);
          padding: .45rem .65rem;
        }
        button { cursor: pointer; font-weight: 600; }
        button:focus-visible, input:focus-visible, select:focus-visible {
          outline: 2px solid var(--shadow-claw-accent-primary, #bcc2c2); outline-offset: 2px;
        }
        .bookmarks__list { display: grid; gap: .35rem; }
        .bookmarks__item { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; }
        .bookmarks__item > [data-tune] { flex: 1 1 11rem; text-align: left; }
        .bookmarks__status { min-height: 32px; color: var(--shadow-claw-text-secondary, #94a3b8); font-size: .78rem; }
        dialog {
          max-width: min(26rem, 92vw);
          border: 1px solid var(--shadow-claw-border-color, #3b494a);
          border-radius: var(--shadow-claw-radius-m, 10px);
          background: var(--shadow-claw-bg-secondary, #181f20);
          color: var(--shadow-claw-text-primary, #dfe4e4);
          padding: 1rem;
        }
        dialog::backdrop { background: rgba(0, 0, 0, 0.6); }
      </style>
      <section class="bookmarks" aria-labelledby="bookmarks-title">
        <h3 id="bookmarks-title">Bookmarks</h3>
        <input id="bookmark-search" type="search" aria-label="Filter bookmarks by label, mode, or frequency" placeholder="Search bookmarks or MHz">
        <div class="bookmarks__form">
          <input id="bookmark-label" type="text" aria-label="Bookmark label" placeholder="Station name">
          <input id="bookmark-frequency" type="number" min="24" max="1766" step="0.001" aria-label="Bookmark frequency in MHz" value="100.000" inputmode="decimal">
          <select id="bookmark-mode" aria-label="Bookmark mode">
            <option value="WBFM">WBFM</option><option value="NBFM">NBFM</option>
            <option value="AM">AM</option><option value="USB">USB</option>
            <option value="LSB">LSB</option><option value="CW">CW</option>
          </select>
          <div class="bookmarks__actions">
            <button id="bookmark-add" type="button">Save bookmark</button>
            <button id="bookmark-presets" type="button">Load sample presets</button>
            <button id="bookmark-export" type="button">Export JSON</button>
            <label style="display:inline-flex;align-items:center;">
              <input id="bookmark-import" type="file" accept=".json,application/json" aria-label="Import bookmarks JSON">
            </label>
            <button id="bookmark-clear" type="button">Clear all</button>
          </div>
        </div>
        <div class="bookmarks__list" id="bookmark-list" role="list"></div>
        <div class="bookmarks__status" id="bookmark-status" role="status" aria-live="polite"></div>
        <dialog id="bookmark-confirm" aria-labelledby="bookmark-confirm-title">
          <h4 id="bookmark-confirm-title" style="margin:0 0 .5rem;">Confirm bookmark action</h4>
          <p id="bookmark-confirm-msg" style="margin:0 0 .75rem;"></p>
          <div class="bookmarks__actions">
            <button id="bookmark-confirm-ok" type="button">Confirm</button>
            <button id="bookmark-confirm-cancel" type="button">Cancel</button>
          </div>
        </dialog>
      </section>
    `;
    attachNumberDrag(this.shadowRoot.getElementById("bookmark-frequency"));
    this.shadowRoot
      .getElementById("bookmark-search")
      .addEventListener("input", (ev) => {
        this.query = ev.target.value;
        this.draw();
      });
    this.shadowRoot
      .getElementById("bookmark-add")
      .addEventListener("click", () => this.save());
    this.shadowRoot
      .getElementById("bookmark-presets")
      .addEventListener("click", () => {
        this._confirmAction(
          "Append sample band presets (local FM, aviation, 2m amateur, marine VHF, NOAA weather)?",
          () => {
            const existing = new Set(this.bookmarks.map((b) => b.id));
            const additions = SAMPLE_STATION_PRESETS.filter(
              (p) => !existing.has(p.id),
            );
            this.bookmarks = [...this.bookmarks, ...additions];
            this.persist();
            this._setStatus(`Loaded ${additions.length} sample presets`);
            this.draw();
          },
        );
      });
    this.shadowRoot
      .getElementById("bookmark-export")
      .addEventListener("click", () => this.exportJson());
    this.shadowRoot
      .getElementById("bookmark-import")
      .addEventListener("change", (ev) => void this.importJson(ev));
    this.shadowRoot
      .getElementById("bookmark-clear")
      .addEventListener("click", () => {
        if (!this.bookmarks.length) return;
        this._confirmAction(
          "Remove all saved bookmarks from this browser?",
          () => {
            this.bookmarks = [];
            this.persist();
            this._setStatus("Bookmarks cleared");
            this.draw();
          },
        );
      });

    const dialog = this.shadowRoot.getElementById("bookmark-confirm");
    this.shadowRoot
      .getElementById("bookmark-confirm-ok")
      .addEventListener("click", () => {
        dialog?.close?.();
        const fn = this._pendingAction;
        this._pendingAction = null;
        fn?.();
      });
    this.shadowRoot
      .getElementById("bookmark-confirm-cancel")
      .addEventListener("click", () => {
        dialog?.close?.();
        this._pendingAction = null;
      });

    this.draw();
  }

  save() {
    const label = this.shadowRoot.getElementById("bookmark-label").value.trim();
    const mhz = Number(
      this.shadowRoot.getElementById("bookmark-frequency").value,
    );
    const mode = this.shadowRoot.getElementById("bookmark-mode").value;
    try {
      if (this.editingId) {
        this.bookmarks = this.bookmarks.map((item) =>
          item.id === this.editingId
            ? updateBookmark(item, {
                label,
                frequency: Math.round(mhz * 1000000),
                mode,
              })
            : item,
        );
        this.editingId = null;
        this._setStatus("Bookmark updated");
      } else {
        const bookmark = createBookmark({
          id: `bookmark-${Date.now()}`,
          label,
          frequency: Math.round(mhz * 1000000),
          mode,
        });
        this.bookmarks = [...this.bookmarks, bookmark];
        this._setStatus(`Saved ${bookmark.label}`);
      }
      this.persist();
      this.draw();
    } catch (error) {
      this._setStatus(`Bookmark error: ${error.message || error}`);
    }
  }

  exportJson() {
    const json = exportBookmarksJson(this.bookmarks);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "shadow-claw-rtl-sdr-bookmarks.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    this._setStatus(`Exported ${this.bookmarks.length} bookmarks`);
  }

  async importJson(event) {
    const file = event.target?.files?.[0];
    if (!file) return;
    try {
      const imported = parseImportedBookmarks(await file.text());
      this._confirmAction(
        `Replace ${this.bookmarks.length} existing bookmarks with ${imported.length} imported bookmarks?`,
        () => {
          this.bookmarks = imported;
          this.persist();
          this._setStatus(`Imported ${imported.length} bookmarks`);
          this.draw();
        },
      );
    } catch (error) {
      this._setStatus(`Import error: ${error.message || error}`);
    } finally {
      if (event.target) event.target.value = "";
    }
  }

  draw() {
    const list = this.shadowRoot?.getElementById("bookmark-list");
    if (!list) return;
    const filtered = filterBookmarks(this.bookmarks, this.query);
    if (!filtered.length) {
      list.innerHTML = `<div class="bookmarks__status">${this.bookmarks.length ? "No matching bookmarks" : "No bookmarks saved"}</div>`;
      return;
    }
    list.innerHTML = filtered
      .map(
        (bookmark) => `
      <div class="bookmarks__item" role="listitem">
        <button type="button" data-tune="${escapeHtml(bookmark.id)}">
          ${escapeHtml(bookmark.label)} · ${(bookmark.frequency / 1000000).toFixed(3)} MHz (${escapeHtml(bookmark.mode)})
        </button>
        <button type="button" data-edit="${escapeHtml(bookmark.id)}" aria-label="Edit ${escapeHtml(bookmark.label)}">Edit</button>
        <button type="button" data-remove="${escapeHtml(bookmark.id)}" aria-label="Remove ${escapeHtml(bookmark.label)}">Remove</button>
      </div>
    `,
      )
      .join("");

    const tuneButtons = Array.from(list.querySelectorAll("[data-tune]"));
    tuneButtons.forEach((button, idx) => {
      button.addEventListener("keydown", (ev) => {
        if (ev.key === "ArrowDown" && tuneButtons[idx + 1]) {
          ev.preventDefault();
          tuneButtons[idx + 1].focus();
        } else if (ev.key === "ArrowUp" && tuneButtons[idx - 1]) {
          ev.preventDefault();
          tuneButtons[idx - 1].focus();
        }
      });
      button.addEventListener("click", () => {
        const bookmark = this.bookmarks.find(
          (item) => item.id === button.dataset.tune,
        );
        if (!bookmark) return;
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-bookmark-select", {
            bubbles: true,
            composed: true,
            detail: bookmark,
          }),
        );
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-tune", {
            bubbles: true,
            composed: true,
            detail: { frequency: bookmark.frequency },
          }),
        );
      });
    });

    list.querySelectorAll("[data-edit]").forEach((button) => {
      button.addEventListener("click", () => {
        const bookmark = this.bookmarks.find(
          (item) => item.id === button.dataset.edit,
        );
        if (!bookmark) return;
        this.editingId = bookmark.id;
        this.shadowRoot.getElementById("bookmark-label").value = bookmark.label;
        this.shadowRoot.getElementById("bookmark-frequency").value = (
          bookmark.frequency / 1000000
        ).toFixed(3);
        this.shadowRoot.getElementById("bookmark-mode").value = bookmark.mode;
        this._setStatus(`Editing ${bookmark.label} — click Save bookmark`);
      });
    });

    list.querySelectorAll("[data-remove]").forEach((button) => {
      button.addEventListener("click", () => {
        this.bookmarks = removeBookmark(this.bookmarks, button.dataset.remove);
        this.persist();
        this.draw();
      });
    });
  }
}

defineElement(
  "shadow-claw-rtl-sdr-bookmarks-panel",
  ShadowClawRtlSdrBookmarksPanel,
);
