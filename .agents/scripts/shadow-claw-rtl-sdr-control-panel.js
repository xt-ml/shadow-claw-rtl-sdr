import {
  BaseElement,
  defineElement,
} from "shadow-claw/components/shadow-claw-element";
import "./shadow-claw-rtl-sdr-workbench.js";

export class ShadowClawRtlSdrControlPanel extends BaseElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }

  connectedCallback() {
    this.shadowRoot.innerHTML =
      "<shadow-claw-rtl-sdr-workbench></shadow-claw-rtl-sdr-workbench>";
  }
}

defineElement(
  "shadow-claw-rtl-sdr-control-panel",
  ShadowClawRtlSdrControlPanel,
);
