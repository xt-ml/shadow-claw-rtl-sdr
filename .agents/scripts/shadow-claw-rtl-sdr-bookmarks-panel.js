import {
  BaseElement,
  defineElement,
} from "shadow-claw/components/shadow-claw-element";
import {
  createBookmark,
  removeBookmark,
  validateBookmarks,
} from "./shadow-claw-rtl-sdr-bookmarks.js";
import { attachNumberDrag } from "./shadow-claw-rtl-sdr-number-drag.js";

export class ShadowClawRtlSdrBookmarksPanel extends BaseElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.bookmarks = [];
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
      if (validateBookmarks(stored))
        this.bookmarks = stored.map((bookmark) => createBookmark(bookmark));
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

  render() {
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; container-type: inline-size; }
        h3 { margin: var(--rtl-sdr-h3-margin, 0); }
        .bookmarks { display: grid; gap: .55rem; }
        .bookmarks__form { display: grid; gap: .55rem; }
        input, button {
          min-height: 44px; border: 1px solid var(--shadow-claw-border-color, #3b494a);
          border-radius: var(--shadow-claw-radius-s, 6px); background: var(--shadow-claw-bg-primary, #0c1213);
          color: var(--shadow-claw-text-primary, #dfe4e4); padding: .55rem .65rem;
        }
        button { cursor: pointer; }
        button:focus-visible, input:focus-visible {
          outline: 2px solid var(--shadow-claw-accent-primary, #bcc2c2); outline-offset: 2px;
        }
        .bookmarks__list { display: grid; gap: .35rem; }
        .bookmarks__item { display: flex; justify-content: space-between; align-items: center; gap: .5rem; }
        .bookmarks__status { min-height: 44px; color: var(--shadow-claw-text-secondary, #94a3b8); }
      </style>
      <section class="bookmarks" aria-labelledby="bookmarks-title">
        <h3 id="bookmarks-title">Bookmarks</h3>
        <div class="bookmarks__form">
          <input id="bookmark-label" type="text" aria-label="Bookmark label" placeholder="Station name">
          <input id="bookmark-frequency" type="number" min="24" max="1766" step="0.001" aria-label="Bookmark frequency in MHz" value="100" inputmode="decimal">
          <button id="bookmark-add" type="button">Add bookmark</button>
        </div>
        <div class="bookmarks__list" id="bookmark-list"></div>
        <div class="bookmarks__status" id="bookmark-status" role="status" aria-live="polite"></div>
      </section>
    `;
    attachNumberDrag(this.shadowRoot.getElementById("bookmark-frequency"));
    this.shadowRoot
      .getElementById("bookmark-add")
      .addEventListener("click", () => this.add());
    this.draw();
  }

  add() {
    const label = this.shadowRoot.getElementById("bookmark-label").value.trim();
    const mhz = Number(
      this.shadowRoot.getElementById("bookmark-frequency").value,
    );
    try {
      const bookmark = createBookmark({
        id: `bookmark-${Date.now()}`,
        label,
        frequency: Math.round(mhz * 1000000),
      });
      this.bookmarks = [...this.bookmarks, bookmark];
      this.persist();
      this.shadowRoot.getElementById("bookmark-status").textContent =
        `Saved ${bookmark.label}`;
      this.draw();
    } catch (error) {
      this.shadowRoot.getElementById("bookmark-status").textContent =
        `Bookmark error: ${error.message || error}`;
    }
  }

  draw() {
    const list = this.shadowRoot?.getElementById("bookmark-list");
    if (!list) return;
    list.innerHTML = this.bookmarks
      .map(
        (bookmark) => `
      <div class="bookmarks__item">
        <button type="button" data-tune="${bookmark.id}">
          ${bookmark.label} · ${(bookmark.frequency / 1000000).toFixed(3)} MHz
        </button>
        <button type="button" data-remove="${bookmark.id}" aria-label="Remove ${bookmark.label}">Remove</button>
      </div>
    `,
      )
      .join("");
    list.querySelectorAll("[data-tune]").forEach((button) => {
      button.addEventListener("click", () => {
        const bookmark = this.bookmarks.find(
          (item) => item.id === button.dataset.tune,
        );
        if (!bookmark) return;
        this.dispatchEvent(
          new CustomEvent("rtl-sdr-tune", {
            bubbles: true,
            composed: true,
            detail: { frequency: bookmark.frequency },
          }),
        );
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
