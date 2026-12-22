# AGENTS.md — ShadowClaw RTL-SDR

> Guidance for AI agents working on the published RTL-SDR workbench.

## Project Snapshot

RTL2832U WebUSB receiver built with [ShadowClaw](https://xt-ml.github.io/shadow-claw/). The hardware interface is provided by `@jtarrio/webrtlsdr`; live demodulation and audio are provided by `@jtarrio/signals`.

## Layout

- `pages/main/index.html` — project portal
- `pages/main/rtl-sdr.html` — WebUSB workbench page
- `pages/main/theme.css` — RTL-SDR Material theme and semantic ShadowClaw tokens
- `.agents/scripts/shadow-claw-rtl-sdr-control-panel.js` — namespaced RTL-SDR custom element
- `pages/resources/` — static resources copied to the site root (`robots.txt`, `llms.txt`, `manifest.json`, `404.html`, `assets/`)
- `pages/resources/routes.json` — maps source files to pretty URLs and drives `sitemap.xml` generation
- `shadow-claw.config.json` — site, branding, theme, security, custom-element, and sidebar settings
- `.agents/skills/`, `.agents/tools/`, `.agents/scripts/` — agent skills, declarative tools, and helper scripts
- `AGENTS.md`, `README.md` — repository documentation copied to the site root during deployment

## Conventions

- Add or rename a page through `pages/resources/routes.json`; `sitemap.xml` is generated at build time.
- Keep the custom element name namespaced as `shadow-claw-rtl-sdr-*`.
- Bind UI styles to `--shadow-claw-*` and `--md-sys-*` theme tokens; avoid hardware-specific hardcoded palettes.
- Preserve accessible labels, 44px touch targets, live status, and responsive container-query behavior.
- WebUSB device selection must remain a direct response to a user gesture. Do not introduce WebUSB permission or hardware assumptions during page load.
- Update `pages/resources/llms.txt`, `robots.txt`, and tests when public pages or routes change.
- Files in `pages/resources/` override ShadowClaw's defaults for the same root file.

## Commands

```bash
npm run dev                                                      # local dev server on http://127.0.0.1:8888
npm test                                                         # repository tests
npm run build                                                   # production build to dist/public
```

## Reference

- [ShadowClaw AGENTS.md](https://xt-ml.github.io/shadow-claw/AGENTS.md)
- [llms.txt](llms.txt)
