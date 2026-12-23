# AGENTS.md — ShadowClaw RTL-SDR

> Guidance for AI agents working on the published RTL-SDR workbench.

## Project Snapshot

RTL2832U WebUSB receiver built with [ShadowClaw](https://xt-ml.github.io/shadow-claw/). The hardware interface is provided by `@jtarrio/webrtlsdr`; live demodulation and audio are provided by `@jtarrio/signals`.

- **Assistant Name**: `ShadowClaw RTL-SDR`
- **Custom Element Prefix**: `shadow-claw-rtl-sdr-*`
- **Pinned Workbench**: `pages/main/rtl-sdr.html`
- **Implementation Language**: Plain JavaScript plus JSDoc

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
- `.agents/scripts/shadow-claw-rtl-sdr-workbench.js` — receiver lifecycle owner and replay/live source coordinator
- `.agents/scripts/shadow-claw-rtl-sdr-{source,tuner,mode,status}.js` — hardware and receiver controls
- `.agents/scripts/shadow-claw-rtl-sdr-{spectrum,waterfall,oscilloscope}.js` — live and replay visualization components
- `.agents/scripts/shadow-claw-rtl-sdr-{vfo,recorder,replay-panel,bookmarks-panel,rds-panel,adsb-panel}.js` — station and capture components
- `.agents/scripts/shadow-claw-rtl-sdr-{types,canvas-utils,settings}.js` — shared JSDoc typedefs, DPR/visibility helpers, and versioned localStorage settings
- `.agents/scripts/shadow-claw-rtl-sdr-{synthetic-source,signal-analysis,agent-bridge}.js` — zero-hardware Demo RF source, peak/SNR/band-plan analysis, and `BroadcastChannel` RPC bridge
- `.agents/scripts/shadow-claw-rtl-sdr-{radio-commands,spectrum-math,spectrum-worker,scope-math,vfo-state,recording,replay,bookmarks,rds,adsb,player,fft,number-drag}.js` — pure helper, DSP, worker, state, and codec modules
- `.agents/tools/rtl_sdr_*.json` and `.agents/skills/rtl-sdr*/SKILL.md` — 14 annotated Agentic SDR tools and 5 declarative skills

## Conventions

- Add or rename a page through `pages/resources/routes.json`; `sitemap.xml` is generated at build time.
- Keep the custom element name namespaced as `shadow-claw-rtl-sdr-*`.
- Bind UI styles to `--shadow-claw-*` and `--md-sys-*` theme tokens; avoid hardware-specific hardcoded palettes.
- Preserve accessible labels, 44px touch targets, live status, and responsive container-query behavior.
- WebUSB device selection must remain a direct response to a user gesture. Do not introduce WebUSB permission or hardware assumptions during page load.
- Update `pages/resources/llms.txt`, `robots.txt`, and tests when public pages or routes change.
- Files in `pages/resources/` override ShadowClaw's defaults for the same root file.

## Subsystem Architecture & Guardrails

1. **Live and Replay Share a Composite Receiver**:
   - The workbench owns the active `Radio`, `Demodulator`, source provider, and composite `SampleReceiver`.
   - Live hardware, `SyntheticRfSourceProvider` (Demo RF), and SigMF replay may replace the radio source, but must continue feeding the same demodulator, scope receiver, spectrum receiver, and recorder receiver.
   - Replay reads must be paced by capture sample rate and must stop cleanly at EOF.
   - Replay audio must stop or flush queued Web Audio buffers at EOF or manual stop.

2. **Namespaced Components**:
   - Every custom element name starts with `shadow-claw-rtl-sdr-`.
   - Hardware imports stay in the workbench/source boundary.
   - Spectrum, waterfall, scope, and replay components should receive public I/Q or state data without importing `Radio`, `RtlProvider`, or `Demodulator`.
   - Keep plain JavaScript and JSDoc; do not introduce TypeScript.

3. **Mobile-First Layout**:
   - Design stacked first and add desktop layout only with container or viewport enhancements.
   - Use `@container` with isolated media fallbacks for browsers without container queries.
   - Use `44px` coarse-pointer targets, `[hidden]`/`.hidden` visibility, and `:focus-visible` outlines.
   - Every canvas needs a textual readout and an accessible fallback.
   - Drawer and card order persistence uses localStorage and must survive reload.

4. **Performance**:
   - Bound RAF scope redraws and I/Q canvas point counts.
   - Throttle spectrum delivery independently from waterfall history.
   - Keep waterfall history bounded and avoid per-pixel `fillRect()` loops.
   - Run FFT work in a worker when available and retain a pure main-thread fallback.
   - Stop hidden scopes and waterfalls instead of continuing idle canvas work.

5. **Test-Driven Changes**:
   - Add a focused failing test before implementation.
   - Keep pure logic, state, DSP, metadata, and encoding tests in `test/*.test.mjs`.
   - Run `npm test`, then `npm run build`, after behavior changes.

6. **Agentic SDR & Operator Safety**:
   - Agent tools communicate with the open workbench over `BroadcastChannel("shadow-claw-rtl-sdr")` with offline/timeout degradation.
   - `rtl_sdr_connect` must never bypass the WebUSB user-gesture requirement; return a user-gesture notice instead.
   - Consequential agent actions record a snapshot for single-step **Undo** in the operator control strip.
   - The persisted `agentReadOnly` lock (**Agent: Read-only**) must block all mutating agent commands while allowing read-only inspection.

## Commands

```bash
npm run dev                                                      # local dev server on http://127.0.0.1:8888
npm test                                                         # repository tests
npm run build                                                   # production build to dist/public
```

## Reference

- [ShadowClaw AGENTS.md](https://xt-ml.github.io/shadow-claw/AGENTS.md)
- [llms.txt](llms.txt)
