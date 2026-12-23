import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

test("RTL-SDR theme exposes separate light and dark palettes", () => {
  const theme = readFileSync(
    resolve(import.meta.dirname, "../pages/main/theme.css"),
    "utf8",
  );
  assert.match(theme, /\.light-mode\s*\{/);
  assert.match(theme, /\.dark,\s*\.dark-mode\s*\{/);
  assert.match(theme, /--shadow-claw-bg-primary:\s*rgb\(247 248 248\)/);
  assert.match(theme, /--md-sys-color-background:\s*rgb\(12 18 19\)/);
  assert.match(theme, /@media \(prefers-color-scheme:\s*light\)/);
});
