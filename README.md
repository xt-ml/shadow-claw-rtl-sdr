# 📻 [ShadowClaw RTL-SDR](https://xt-ml.github.io/shadow-claw-rtl-sdr/)

[![ShadowClaw](https://img.shields.io/badge/Github-xt--ml%2Fshadow--claw-red.svg)](https://github.com/xt-ml/shadow-claw)
[![ShadowClaw RTL-SDR](https://img.shields.io/badge/Github-xt--ml%2Fshadow--claw--rtl--sdr-green.svg)](https://github.com/xt-ml/shadow-claw-rtl-sdr)
[![Ask DeepWiki](https://img.shields.io/badge/DeepWiki-xt--ml%2Fshadow--claw--rtl--sdr-blue.svg)](https://deepwiki.com/xt-ml/shadow-claw-rtl-sdr)

An RTL-SDR WebUSB receiver workbench built with ShadowClaw. The interface is delivered through a namespaced custom element:

[![ShadowClaw RTL-SDR Screenshot](pages/resources/assets/screenshots/shadow-claw-rtl-sdr-1420x934.png)](https://xt-ml.github.io/shadow-claw-rtl-sdr/)

```html
<shadow-claw-rtl-sdr-control-panel></shadow-claw-rtl-sdr-control-panel>
```

## Local development

```bash
npm install
npm run dev
```

Build the production site with:

```bash
npm run build
```

WebUSB requires a Chromium-based browser (such as Chrome, Edge, Opera, or Samsung Internet on desktop or Android) over HTTPS or `localhost`.
