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
  assert.ok(workbench.includes("<shadow-claw-rtl-sdr-control-panel>"));
  assert.ok(workbench.includes("shadow-claw-rtl-sdr-control-panel"));

  const element = readFileSync(
    resolve(ROOT, ".agents/scripts/shadow-claw-rtl-sdr-control-panel.js"),
    "utf8",
  );
  assert.ok(element.includes("@jtarrio/webrtlsdr"));
  assert.ok(element.includes("@jtarrio/signals"));
  assert.ok(element.includes("var(--shadow-claw-accent-primary"));
  assert.ok(element.includes('role="status"'));
  assert.ok(element.includes('role="log"'));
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
});

test("PWA manifest is RTL-SDR branded", () => {
  const manifest = JSON.parse(
    readFileSync(resolve(ROOT, "pages/resources/manifest.json"), "utf8"),
  );
  assert.equal(manifest.id, "shadow-claw-rtl-sdr");
  assert.equal(manifest.start_url, ".");
  assert.equal(manifest.scope, ".");
  assert.equal(manifest.theme_color, "#0f1718");
});
