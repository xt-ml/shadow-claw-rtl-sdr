import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");

test("RTL-SDR site config", () => {
  const config = JSON.parse(
    readFileSync(resolve(ROOT, "shadow-claw.config.json"), "utf8"),
  );
  assert.equal(config.site.title, "ShadowClaw RTL-SDR");
  assert.equal(config.theme.stylesheet, "pages/main/theme.css");
  assert.equal(config.pages.defaultPinnedPage, "/pages/main/rtl-sdr.html");
  assert.equal(
    config.customElements.allowedElements.includes(
      "shadow-claw-rtl-sdr-control-panel",
    ),
    true,
  );
  const script = config.customElements.scripts.find(
    (item) => item.id === "shadow-claw-rtl-sdr-control-panel",
  );
  assert.ok(script);
  assert.equal(script.global, true);
  assert.equal(script.autoload, true);
  assert.ok(config.security.connectSrc.includes("https://esm.sh"));
});

test("RTL-SDR workbench page and element", () => {
  const workbench = readFileSync(
    resolve(ROOT, "pages/main/rtl-sdr.html"),
    "utf8",
  );
  assert.ok(workbench.includes("<shadow-claw-rtl-sdr-workbench>"));
  assert.ok(workbench.includes("shadow-claw-rtl-sdr-workbench"));

  const element = readFileSync(
    resolve(ROOT, ".agents/scripts/shadow-claw-rtl-sdr-workbench.js"),
    "utf8",
  );
  assert.ok(element.includes("@jtarrio/webrtlsdr"));
  assert.ok(element.includes("@jtarrio/signals"));
  assert.ok(element.includes("var(--shadow-claw-accent-primary"));
  const status = readFileSync(
    resolve(ROOT, ".agents/scripts/shadow-claw-rtl-sdr-status.js"),
    "utf8",
  );
  assert.ok(status.includes('role="status"'));
  assert.ok(status.includes('role="log"'));
});

test("RTL-SDR workbench is split into namespaced component boundaries", () => {
  const config = JSON.parse(
    readFileSync(resolve(ROOT, "shadow-claw.config.json"), "utf8"),
  );
  const names = [
    "shadow-claw-rtl-sdr-workbench",
    "shadow-claw-rtl-sdr-source",
    "shadow-claw-rtl-sdr-tuner",
    "shadow-claw-rtl-sdr-mode",
    "shadow-claw-rtl-sdr-status",
    "shadow-claw-rtl-sdr-spectrum",
    "shadow-claw-rtl-sdr-waterfall",
    "shadow-claw-rtl-sdr-vfo",
    "shadow-claw-rtl-sdr-recorder",
    "shadow-claw-rtl-sdr-replay-panel",
    "shadow-claw-rtl-sdr-bookmarks-panel",
    "shadow-claw-rtl-sdr-rds-panel",
    "shadow-claw-rtl-sdr-adsb-panel",
  ];
  for (const name of names) {
    assert.equal(
      config.customElements.allowedElements.includes(name),
      true,
      name,
    );
    assert.ok(
      config.customElements.scripts.find((item) => item.id === name),
      name,
    );
  }

  const workbench = readFileSync(
    resolve(ROOT, "pages/main/rtl-sdr.html"),
    "utf8",
  );
  assert.match(workbench, /shadow-claw-rtl-sdr-workbench/);
  assert.doesNotMatch(workbench, /<shadow-claw-rtl-sdr-control-panel>/);
});

test("RTL-SDR workbench has mobile-first responsive and accessible controls", () => {
  const workbench = readFileSync(
    resolve(ROOT, ".agents/scripts/shadow-claw-rtl-sdr-workbench.js"),
    "utf8",
  );
  assert.match(workbench, /<details/);
  assert.match(workbench, /<summary/);
  assert.match(workbench, /@container \(max-width:/);
  assert.match(workbench, /@container \(min-width:/);
  assert.match(workbench, /@media \(pointer: coarse\)/);
  assert.match(workbench, /aria-label=/);
  assert.match(workbench, /\[hidden\]/);
  assert.match(workbench, /prefers-reduced-motion/);
});

test("RTL-SDR page does not squeeze the workbench into an outer desktop grid", () => {
  const theme = readFileSync(resolve(ROOT, "pages/main/theme.css"), "utf8");
  assert.doesNotMatch(
    theme,
    /\.rtl-sdr-workbench__main\s*\{[^}]*grid-template-columns:/,
  );
});

test("RTL-SDR layout avoids detail margin overflow and uses neutral grey accents", () => {
  const workbench = readFileSync(
    resolve(ROOT, ".agents/scripts/shadow-claw-rtl-sdr-workbench.js"),
    "utf8",
  );
  assert.doesNotMatch(
    workbench,
    /\.workbench details > :not\(summary\) \{[^}]*margin:\s*\.75rem;/,
  );

  const theme = readFileSync(resolve(ROOT, "pages/main/theme.css"), "utf8");
  assert.match(theme, /--md-sys-color-primary:\s*rgb\(188 194 194\)/);
  assert.doesNotMatch(theme, /rgb\(99 205 218\)/);
});

test("RTL-SDR drawers use explicit padded bodies instead of component margins", () => {
  const workbench = readFileSync(
    resolve(ROOT, ".agents/scripts/shadow-claw-rtl-sdr-workbench.js"),
    "utf8",
  );
  assert.match(workbench, /workbench__drawer-body/);
  assert.match(workbench, /padding:\s*1rem/);
  assert.match(workbench, /margin-top:\s*1rem/);
  assert.doesNotMatch(workbench, /details > :not\(summary\)\s*\{/);
});

test("RTL-SDR waterfall exposes pause and resume controls", () => {
  const waterfall = readFileSync(
    resolve(ROOT, ".agents/scripts/shadow-claw-rtl-sdr-waterfall.js"),
    "utf8",
  );
  assert.match(waterfall, /Pause/);
  assert.match(waterfall, /Resume/);
  assert.match(waterfall, /aria-pressed/);
  assert.match(waterfall, /this\._paused/);
});

test("RTL-SDR cards expose drag handles and persisted keyboard reorder", () => {
  const workbench = readFileSync(
    resolve(ROOT, ".agents/scripts/shadow-claw-rtl-sdr-workbench.js"),
    "utf8",
  );
  assert.match(workbench, /workbench__drag-handle/);
  assert.match(workbench, /localStorage/);
  assert.match(workbench, /ArrowUp/);
  assert.match(workbench, /ArrowDown/);
  assert.match(workbench, /pointermove/);
  assert.match(workbench, /draggable="true"/);
  assert.match(workbench, /pointerType/);
  assert.match(workbench, /autoScroll/);
  assert.match(workbench, /dragend/);

  const spectrum = readFileSync(
    resolve(ROOT, ".agents/scripts/shadow-claw-rtl-sdr-spectrum.js"),
    "utf8",
  );
  const waterfall = readFileSync(
    resolve(ROOT, ".agents/scripts/shadow-claw-rtl-sdr-waterfall.js"),
    "utf8",
  );
  assert.match(spectrum, /workbench__drag-handle/);
  assert.match(waterfall, /workbench__drag-handle/);
});

test("unfinished RDS and ADS-B drawers are feature-gated", () => {
  const workbench = readFileSync(
    resolve(ROOT, ".agents/scripts/shadow-claw-rtl-sdr-workbench.js"),
    "utf8",
  );
  assert.match(workbench, /ENABLE_RDS_ADSB_DECODERS\s*=\s*false/);
  assert.match(workbench, /ENABLE_RDS_ADSB_DECODERS\s*\n?\s*\?\s*`/);
});

test("RTL-SDR numeric fields use drag-to-adjust behavior", () => {
  const files = [
    ".agents/scripts/shadow-claw-rtl-sdr-tuner.js",
    ".agents/scripts/shadow-claw-rtl-sdr-mode.js",
    ".agents/scripts/shadow-claw-rtl-sdr-vfo.js",
    ".agents/scripts/shadow-claw-rtl-sdr-recorder.js",
    ".agents/scripts/shadow-claw-rtl-sdr-bookmarks-panel.js",
  ];
  for (const file of files) {
    const source = readFileSync(resolve(ROOT, file), "utf8");
    assert.match(source, /attachNumberDrag/);
  }
});

test("RTL-SDR checkbox uses the neutral theme accent", () => {
  const mode = readFileSync(
    resolve(ROOT, ".agents/scripts/shadow-claw-rtl-sdr-mode.js"),
    "utf8",
  );
  assert.match(mode, /input\[type="checkbox"\]/);
  assert.match(mode, /accent-color:\s*var\(--shadow-claw-accent-primary\)/);
});

test("RTL-SDR mode and tuner controls use shrink-safe box sizing", () => {
  for (const file of [
    ".agents/scripts/shadow-claw-rtl-sdr-mode.js",
    ".agents/scripts/shadow-claw-rtl-sdr-tuner.js",
  ]) {
    const element = readFileSync(resolve(ROOT, file), "utf8");
    assert.match(element, /box-sizing:\s*border-box/);
    assert.match(element, /min-width:\s*0/);
  }
});

test("RTL-SDR oscilloscope decimates plots and pauses closed drawers", () => {
  const scope = readFileSync(
    resolve(ROOT, ".agents/scripts/shadow-claw-rtl-sdr-oscilloscope.js"),
    "utf8",
  );
  assert.match(scope, /decimateScopeSamples/);
  assert.match(scope, /decimateScopeIq/);
  assert.match(scope, /_isDrawerClosed/);
  assert.match(scope, /33/);
  assert.match(scope, /Hide Grid/);
  assert.match(scope, /Show Grid/);
});

test("Replay stops queued audio at end of capture", () => {
  const workbench = readFileSync(
    resolve(ROOT, ".agents/scripts/shadow-claw-rtl-sdr-workbench.js"),
    "utf8",
  );
  const replay = readFileSync(
    resolve(ROOT, ".agents/scripts/shadow-claw-rtl-sdr-replay.js"),
    "utf8",
  );
  assert.match(workbench, /stopPlayback/);
  assert.match(replay, /_readLock/);
  assert.match(replay, /replayEnd/);
});

test("RTL-SDR reusable oscilloscope is namespaced and statically registered", () => {
  const config = JSON.parse(
    readFileSync(resolve(ROOT, "shadow-claw.config.json"), "utf8"),
  );
  assert.equal(
    config.customElements.allowedElements.includes(
      "shadow-claw-rtl-sdr-oscilloscope",
    ),
    true,
  );
  const script = config.customElements.scripts.find(
    (item) => item.id === "shadow-claw-rtl-sdr-oscilloscope",
  );
  assert.ok(script);
  assert.equal(script.global, true);
  assert.equal(script.autoload, true);

  const workbench = readFileSync(
    resolve(ROOT, "pages/main/rtl-sdr.html"),
    "utf8",
  );
  assert.match(workbench, /shadow-claw-rtl-sdr-oscilloscope/);

  const element = readFileSync(
    resolve(ROOT, ".agents/scripts/shadow-claw-rtl-sdr-oscilloscope.js"),
    "utf8",
  );
  assert.match(element, /role="img"/);
  assert.match(element, /aria-label=/);
  assert.match(element, /requestAnimationFrame/);
  assert.match(element, /cancelAnimationFrame/);
  assert.match(element, /ResizeObserver/);
  assert.match(element, /shadow-claw-rtl-sdr-oscilloscope/);
});

test("RTL-SDR receiver exposes I/Q data to the reusable oscilloscope", () => {
  const element = readFileSync(
    resolve(ROOT, ".agents/scripts/shadow-claw-rtl-sdr-workbench.js"),
    "utf8",
  );
  assert.match(element, /CompositeReceiver/);
  assert.match(element, /shadow-claw-rtl-sdr-iq/);

  const scope = readFileSync(
    resolve(ROOT, ".agents/scripts/shadow-claw-rtl-sdr-oscilloscope.js"),
    "utf8",
  );
  assert.match(scope, /shadow-claw-rtl-sdr-iq/);
  assert.match(scope, /setIqData/);
});

test("RTL-SDR h3 headings use a site-level margin-top custom property", () => {
  const theme = readFileSync(resolve(ROOT, "pages/main/theme.css"), "utf8");
  assert.match(theme, /--rtl-sdr-h3-margin:\s*0/);

  const files = [
    ".agents/scripts/shadow-claw-rtl-sdr-tuner.js",
    ".agents/scripts/shadow-claw-rtl-sdr-source.js",
    ".agents/scripts/shadow-claw-rtl-sdr-spectrum.js",
    ".agents/scripts/shadow-claw-rtl-sdr-waterfall.js",
    ".agents/scripts/shadow-claw-rtl-sdr-oscilloscope.js",
    ".agents/scripts/shadow-claw-rtl-sdr-vfo.js",
    ".agents/scripts/shadow-claw-rtl-sdr-recorder.js",
    ".agents/scripts/shadow-claw-rtl-sdr-replay-panel.js",
    ".agents/scripts/shadow-claw-rtl-sdr-bookmarks-panel.js",
    ".agents/scripts/shadow-claw-rtl-sdr-rds-panel.js",
    ".agents/scripts/shadow-claw-rtl-sdr-adsb-panel.js",
  ];
  for (const file of files) {
    const element = readFileSync(resolve(ROOT, file), "utf8");
    assert.match(
      element,
      /h3\s*\{[^}]*margin:\s*var\(--rtl-sdr-h3-margin,\s*0\)/,
    );
  }
});

test("RTL-SDR documentation surfaces describe the workbench", () => {
  const readme = readFileSync(resolve(ROOT, "README.md"), "utf8");
  assert.match(readme, /Live Spectrum/);
  assert.match(readme, /Waterfall History/);
  assert.match(readme, /SigMF Recording/);
  assert.match(readme, /SigMF Replay/);
  assert.match(readme, /mobile-first/);

  const agents = readFileSync(resolve(ROOT, "AGENTS.md"), "utf8");
  assert.match(agents, /Composite Receiver/);
  assert.match(agents, /Mobile-First Layout/);
  assert.match(agents, /Test-Driven Changes/);

  const routes = JSON.parse(
    readFileSync(resolve(ROOT, "pages/resources/routes.json"), "utf8"),
  );
  for (const prettyPath of [
    "/main/architecture/",
    "/main/workbench/",
    "/main/recording-replay/",
    "/main/troubleshooting/",
    "/main/attribution/",
  ]) {
    assert.ok(
      Object.values(routes.routes).some(
        (route) => route.prettyPath === prettyPath,
      ),
      prettyPath,
    );
  }
});

test("RTL-SDR theme and routes", () => {
  const theme = readFileSync(resolve(ROOT, "pages/main/theme.css"), "utf8");
  assert.ok(theme.includes("--md-sys-color-primary"));
  assert.ok(theme.includes("--shadow-claw-accent-primary"));
  assert.ok(existsSync(resolve(ROOT, "pages/main/theme.css")));

  const routes = JSON.parse(
    readFileSync(resolve(ROOT, "pages/resources/routes.json"), "utf8"),
  );
  assert.equal(
    routes.routes["/pages/main/rtl-sdr.html"].prettyPath,
    "/main/rtl-sdr/",
  );

  const index = readFileSync(resolve(ROOT, "pages/main/index.html"), "utf8");
  assert.ok(index.includes('href="main/rtl-sdr/"'));
  assert.ok(!index.includes('href="/main/rtl-sdr/"'));
  assert.ok(index.includes("desktop, mobile, or tablet"));
});

test("PWA manifest is RTL-SDR branded", () => {
  const manifest = JSON.parse(
    readFileSync(resolve(ROOT, "pages/resources/manifest.json"), "utf8"),
  );
  assert.equal(manifest.id, "shadow-claw-rtl-sdr");
  assert.equal(manifest.start_url, ".");
  assert.equal(manifest.scope, ".");
  assert.equal(manifest.theme_color, "#0f1718");
  for (const screenshot of manifest.screenshots) {
    assert.ok(
      existsSync(resolve(ROOT, "pages/resources", screenshot.src)),
      `Screenshot must exist: ${screenshot.src}`,
    );
  }
});

test("Published discovery resources are RTL-SDR branded", () => {
  const llms = readFileSync(resolve(ROOT, "pages/resources/llms.txt"), "utf8");
  assert.ok(llms.includes("ShadowClaw RTL-SDR"));
  assert.ok(llms.includes("/main/rtl-sdr/"));
  assert.ok(llms.includes("Chromium-based browser"));
  assert.ok(llms.includes("Chrome"));
  assert.ok(llms.includes("Edge"));
  assert.ok(llms.includes("Opera"));
  assert.ok(llms.includes("Samsung Internet"));
  assert.ok(llms.includes("HTTPS"));
  assert.ok(llms.includes("localhost"));
  assert.ok(!llms.includes("shadow-claw-template"));

  const robots = readFileSync(
    resolve(ROOT, "pages/resources/robots.txt"),
    "utf8",
  );
  assert.ok(
    robots.includes(
      "Sitemap: https://xt-ml.github.io/shadow-claw-rtl-sdr/sitemap.xml",
    ),
  );

  const notFound = readFileSync(
    resolve(ROOT, "pages/resources/404.html"),
    "utf8",
  );
  assert.ok(notFound.includes("ShadowClaw RTL-SDR"));
  assert.ok(notFound.includes("/shadow-claw-rtl-sdr/main/rtl-sdr/"));
  assert.ok(!notFound.includes("shadow-claw-template"));

  const agents = readFileSync(resolve(ROOT, "AGENTS.md"), "utf8");
  assert.ok(agents.includes("# AGENTS.md — ShadowClaw RTL-SDR"));
  assert.ok(agents.includes("@jtarrio/webrtlsdr"));
  assert.ok(agents.includes("shadow-claw-rtl-sdr-control-panel"));
});

test("RTL-SDR workbench includes settings persistence, resizable dock, focus view, and reset dialogs", () => {
  const workbench = readFileSync(
    resolve(ROOT, ".agents/scripts/shadow-claw-rtl-sdr-workbench.js"),
    "utf8",
  );
  assert.match(workbench, /role="separator"/);
  assert.match(workbench, /aria-orientation="vertical"/);
  assert.match(workbench, /dock-splitter/);
  assert.match(workbench, /reset-view/);
  assert.match(workbench, /reset-receiver/);
  assert.match(workbench, /reset-dialog/);
  assert.match(workbench, /\.hidden/);
  assert.match(workbench, /loadSettings/);
  assert.match(workbench, /workbench__focused/);
  assert.match(workbench, /@container \(min-width: 1024px\)/);
  assert.ok(
    existsSync(resolve(ROOT, ".agents/scripts/shadow-claw-rtl-sdr-types.js")),
  );
  assert.ok(
    existsSync(
      resolve(ROOT, ".agents/scripts/shadow-claw-rtl-sdr-canvas-utils.js"),
    ),
  );
  assert.ok(
    existsSync(
      resolve(ROOT, ".agents/scripts/shadow-claw-rtl-sdr-settings.js"),
    ),
  );
  assert.ok(existsSync(resolve(ROOT, ".agents/skills/rtl-sdr/SKILL.md")));
});

test("Agentic SDR UI strip, BroadcastChannel bridge cleanup, Demo RF source, and CubeHelix are wired", () => {
  const workbench = readFileSync(
    resolve(ROOT, ".agents/scripts/shadow-claw-rtl-sdr-workbench.js"),
    "utf8",
  );
  assert.match(workbench, /id="toggle-agent-controls"/);
  assert.match(workbench, /aria-controls="agent-control-strip"/);
  assert.match(workbench, /aria-expanded="false"/);
  assert.match(workbench, /id="agent-control-strip"[^>]*hidden/);
  assert.match(workbench, /id="agent-control-strip"/);
  assert.match(workbench, /id="agent-undo"/);
  assert.match(workbench, /id="agent-lock"/);
  assert.match(workbench, /createAgentBridge/);
  assert.match(workbench, /_agentBridge\?\.close\(\)/);
  assert.match(workbench, /SyntheticRfSourceProvider/);
  assert.match(workbench, /rtl-sdr-demo-start/);
  assert.match(workbench, /shiftFrequency/);
  assert.match(workbench, /ENABLE_RDS_ADSB_DECODERS\s*=\s*false/);

  const spectrum = readFileSync(
    resolve(ROOT, ".agents/scripts/shadow-claw-rtl-sdr-spectrum.js"),
    "utf8",
  );
  assert.match(spectrum, /cubehelix/);
  assert.match(spectrum, /db-gradient/);
  assert.match(spectrum, /pan-slider/);
  assert.match(spectrum, /computePassbandDrag/);

  const waterfall = readFileSync(
    resolve(ROOT, ".agents/scripts/shadow-claw-rtl-sdr-waterfall.js"),
    "utf8",
  );
  assert.match(waterfall, /shiftWaterfallHistory/);
  assert.match(waterfall, /sliceSpectrumForView/);
});

test("Every custom element exposes accessible names, live status, and responsive rules", () => {
  const components = [
    "shadow-claw-rtl-sdr-source.js",
    "shadow-claw-rtl-sdr-tuner.js",
    "shadow-claw-rtl-sdr-mode.js",
    "shadow-claw-rtl-sdr-status.js",
    "shadow-claw-rtl-sdr-spectrum.js",
    "shadow-claw-rtl-sdr-waterfall.js",
    "shadow-claw-rtl-sdr-oscilloscope.js",
    "shadow-claw-rtl-sdr-vfo.js",
    "shadow-claw-rtl-sdr-recorder.js",
    "shadow-claw-rtl-sdr-replay-panel.js",
    "shadow-claw-rtl-sdr-bookmarks-panel.js",
  ];
  for (const file of components) {
    const content = readFileSync(
      resolve(ROOT, ".agents/scripts", file),
      "utf8",
    );
    assert.match(content, /aria-label(ledby)?=/, file);
    assert.match(content, /box-sizing:\s*border-box/, file);
  }
});
