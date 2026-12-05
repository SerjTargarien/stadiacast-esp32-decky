# stadiacast-esp32-decky
Decky Loader plugin for Stadiacast-ESP32 Wi-Fi dongles: controller battery, charging and signal at a glance, and dongle settings. Needs firmware v1.8.10-serj.5 or later; dongles are named by their Wi-Fi name from v1.8.10-serj.6.

## Install

1. Download `stadiacast-adapter-v<version>.zip` from the latest release.
2. In Decky's settings, turn on Developer mode, then under Developer use
   "Install Plugin from ZIP File" (or "Install Plugin from URL" with the zip's
   download link).

Every push builds a zip too: it's the artifact of the "Build" workflow run.

## Build

```bash
pnpm install
pnpm run build
python3 -m unittest discover tests
```

To run the plugin without a dongle, set `"mock": true` in
`~/homebrew/settings/stadiacast-adapter/settings.json` and reload the plugin:
it then shows simulated dongles.

`docs/PLAN.md` describes the dongle's USB protocol and the plugin's design.
