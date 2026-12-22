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
