# Stadia Wireless Adapter: USB control protocol and Decky Loader plugin plan

This document hands off planning done in the firmware repository
([SerjTargarien/stadiacast-esp32](https://github.com/SerjTargarien/stadiacast-esp32))
to the plugin repository. Every firmware fact here was checked against the
firmware code at release `v1.8.10-serj.5`, the first with the protocol, and
the dongle's Wi-Fi name in INFO at `v1.8.10-serj.6`.

The plugin talks to the dongles over USB, through a small control protocol
(section 4). Nothing goes over Wi-Fi and nothing is read from Linux's battery
entries. The protocol is implemented, released and tested on hardware; the
plugin is built against fake dongles first, then switched to real USB
(section 8).

### Reference files in the firmware repo

| File | What it gives the plugin |
|---|---|
| `main/usb_ctrl.c` | The protocol as implemented; byte layout in the top comment |
| `tools/usbctl.py` | Working host side in standard-library Python: usbfs ioctl, device discovery, INFO/STATUS parsing, SET/ACTION. Port it into `py_modules/` rather than rewriting |
| `main/web_ui.c` | The web panel: labels and option lists for every setting |
| `main/usb_gamepad.c` | Mode names (`usb_gamepad_mode_name`), mode fallback, USB serials |
| `README.md` | What each mode is for and how users flash and update |

Decky Loader runs on any Linux system in Steam's Gaming Mode / Big Picture
(Steam Deck, Steam Machine, desktop distributions such as CachyOS). Do not
assume Steam Deck hardware.

## 1. What the dongle is

- An ESP32-S3 board plugged into the host over USB. Stadia controllers connect
  to it over Wi-Fi (the dongle runs its own access point). The dongle presents
  them to the host as USB gamepads.
- 1 to 4 controllers per dongle; several dongles per host (tested: 2 × 4).
- It also serves a web control panel at `http://192.168.4.1` to devices on its
  Wi-Fi. The panel stays the place for setup tasks (section 6).

## 2. Why the protocol looks the way it does

The USB connection is the dongle's gamepad link. Anything the protocol does
shares the firmware's USB task with button presses going to the host, so:

- **Answer instantly, work later.** Every request is answered from values
  already in memory (measured from Linux: at most 2 ms per round trip at 20
  requests/s). Anything slow (saving settings to flash, rumble, pairing,
  rebooting) is handed to a separate worker after the answer.
- **Small fixed-layout messages, not JSON.** STATUS fits in one 64-byte USB
  packet; INFO (72 bytes from serj.6) takes two, which the USB stacks on both
  sides split and join on their own. No text building.
- **Settings are single numbers.** One request per setting; the value travels
  in a 2-byte data packet, so the request itself can carry a fixed marker.
- **The plugin is installed separately from the firmware,** so the two can be
  out of step: the protocol carries a version number, and new fields are only
  ever appended.
- **Settings that reboot the dongle make it vanish from USB** and come back,
  possibly as a different USB device (the mode changes its identity). The
  dongle reports a fixed ID so the plugin recognises it again.
- **Modes imitate real controllers** (Stadia HID uses the Stadia controller's
  own `18d1:9400`; DS4, Switch and PS3 imitate Sony/Nintendo pads). The plugin
  finds dongles by asking; how a real controller answers an unknown vendor
  request is untested, so use a short timeout (the test tool uses 1 s) and
  treat a refusal or a timeout the same way.

## 3. USB identity

| `usb_mode` | Mode | VID:PID | Players | USB serial |
|---|---|---|---|---|
| 0 | Stadia HID | `18d1:9400` | 1–4 | `STADIA-WIFI-S3-XXXXXX` |
| 1 | XInput / Xbox 360 | `1209:9401` | 1–4 | `STADIA-XIN-S3-XXXXXX` |
| 2 | DualShock 4 v2 | `054c:09cc` | 1 | none |
| 3 | Switch Pro | `057e:2009` | 1 | fixed `000000000001` |
| 4 | PS3 / DualShock 3 | `054c:0268` | 1 | none |

- Modes 2–4 with Players > 1 fall back to XInput (`usb_gamepad.c`, at init).
  STATUS reports the mode in use after that fallback, like the web panel; the
  saved mode isn't reported. So with DS4 saved and 4 players, STATUS says
  XInput, and going back to 1 player brings DS4 back.
- USB audio, and so the mic settings, exists only in Stadia HID, XInput and DS4
  with 1 player (`usb_gamepad_mode_has_audio`).
- The dongle's ID in the protocol is the chip's MAC; the `XXXXXX` in the serial
  is its last 3 bytes (both from `esp_efuse_mac_get_default`).
- Mode names as the firmware writes them: Stadia HID, XInput, DualShock 4,
  Switch Pro, PS3 (DS3).
- Dongles are shown by their Wi-Fi name (SSID, from INFO since serj.6), the
  name users see in Wi-Fi lists: `Living room`. When another known dongle has
  the same name (the default `STADIA_ESP32` for every dongle not renamed),
  each one sharing it gets the MAC tail as in the USB serial:
  `STADIA_ESP32 · A1B2C3`. Known means in the plugin's list, restarting and
  updating ones included, so a title doesn't change while another dongle
  reboots. Without a name (serj.5, or firmware too old): `Dongle A1B2C3`. The
  MAC stays the key for everything; the name is for display only. Routers
  don't show it: the firmware sets no hostname when it joins the home Wi-Fi
  for Auto-OTA (ESP-IDF's default, usually `espressif`).

## 4. Protocol v1

### Transport

USB vendor control requests to the device (recipient: device) on the default
control endpoint. They use no USB endpoints and change no descriptors, so games,
Steam and kernel drivers don't see them, in every mode. On Linux they need no
interface claiming or driver detaching, only write access to
`/dev/bus/usb/BBB/DDD` (root).

| Request | bmRequestType | bRequest | wValue | wIndex | wLength | Data |
|---|---|---|---|---|---|---|
| GET_INFO | `0xC0` (IN) | `0xA0` | `0x5344` | 0 | 255 | INFO, device → host |
| GET_STATUS | `0xC0` (IN) | `0xA1` | `0x5344` | 0 | 255 | STATUS, device → host |
| SET | `0x40` (OUT) | `0xA2` | `0x5344` | setting ID | 2 | u16 value, host → device |
| ACTION | `0x40` (OUT) | `0xA3` | `0x5344` | action ID | 2 | u16 argument, host → device |

- `bRequest` 0xA0–0xA3 avoids `0x20`, which XInput mode already uses for its
  Windows descriptor request.
- `0x5344` ("SD") is a fixed marker on every request; the firmware rejects any
  request without it, so no host can change a setting or reboot the dongle by
  sending a vendor request that happens to use the same number. (For
  device-recipient requests Linux doesn't check `wIndex`, so the ID can go there.)
- Nothing announces the protocol: no descriptor, interface or string changes in
  any mode. Consoles and PCs see exactly the same device as before, and the
  console protocols (Switch, DS4, PS3, XInput) are class/HID requests that
  never reach this code.
- Rejected requests (unknown ID, invalid value, wrong marker) are answered with a
  USB STALL; the host sees an error (`EPIPE`). Accepted SET/ACTION requests mean
  "valid, will be done": the effect shows in the next GET_STATUS, or the dongle
  reboots. A full queue (4 pending changes) also STALLs; send one at a time.
- A SET of mode or players reboots even when the value is unchanged.
- All multi-byte fields little-endian.
- Ask for 255 bytes on GET: the reply is as long as the firmware's structure,
  so appended fields arrive without changing the plugin. A shorter request gets
  the structure cut off at that length.

### INFO (read once per connection)

| Offset | Type | Field |
|---|---|---|
| 0 | char[4] | `"SDNG"` |
| 4 | u8 | Protocol version (1) |
| 5 | u8 | Length of this structure in bytes |
| 6 | u8[6] | Dongle ID (chip MAC) |
| 12 | char[24] | Firmware version, NUL-padded, at most 23 characters (e.g. `1.8.10-serj.5`) |
| 36 | u8[4] | Reserved, 0 |
| 40 | char[32] | Dongle Wi-Fi name (SSID), 1–32 bytes of UTF-8 as typed in the web panel, NUL-padded; no NUL when it is exactly 32 bytes (serj.6 on) |

72 bytes from serj.6, 40 in serj.5: read the name only when the length is at
least 72, and decode it as UTF-8 replacing invalid bytes. The Wi-Fi name only
changes with a reboot (saving it in the web panel reboots the dongle), so INFO
is read again after one. Everything else that can change while the dongle runs
is in STATUS.

### STATUS (polled)

| Offset | Type | Field |
|---|---|---|
| 0 | u8 | Length of this structure in bytes |
| 1 | u8 | USB mode (0–4) |
| 2 | u8 | Players configured (1–4) |
| 3 | u8 | Flags: bit 0 mic muted, bit 1 auto-pair on, bit 2 headset in controller 1, bit 3 home Wi-Fi saved (Auto-OTA possible) |
| 4 | u16 | Mic gain, q8 (256 = 1.0x) |
| 6 | u16 | Stick deadzone |
| 8 | u8 | Wi-Fi TX power, quarter-dBm |
| 9 | u8 | Wi-Fi channel (read-only) |
| 10 | u8[2] | Reserved, 0 |
| 12 | 4 × 4 bytes | Per player 1–4: u8 flags (bit 0 connected), i8 battery % (-1 unknown), i8 signal dBm (-127 unknown), u8 charge state (0 unknown, 1 on battery, 2 charging, 3 full) |

28 bytes in v1. Player entries past Players read as not connected. Battery is
live from the controller, -1 when no controller is connected (unlike Linux's
battery entries, which keep the last saved value) or before its first report.
TX power (byte 8, SET 6) is in the protocol but not used by the plugin; it
stays a web panel setting.
Charge state comes from the controller: field 11 of its state reply at connect,
then notification 11 whenever it changes. 1 and 2 were confirmed on hardware
(plug/unplug test); 3 = full is assumed from the value range and not yet seen.
Signal strength is only looked up for connected players, refreshed once per
second while requests arrive, and -127 on the first STATUS after a pause. The
firmware's lookup falls back to the first Wi-Fi client if a player's address
isn't found.

### Settings (SET)

| ID | Setting | Accepted values | Reboots |
|---|---|---|---|
| 1 | USB mode (0 Stadia HID, 1 XInput, 2 DS4, 3 Switch Pro, 4 PS3) | 0–4 | yes |
| 2 | Players | 1–4 | yes |
| 3 | Mic muted | 0, 1 | no |
| 4 | Mic gain q8 | 256, 384, 512, 640 | no |
| 5 | Stick deadzone | 0, 1310, 2621 (0%, 4%, 8%) | no |
| 6 | Wi-Fi TX power, quarter-dBm | 32, 44, 52, 64, 80 (+8 to +20 dBm) | no |
| 7 | Auto-pair | 0, 1 | no |

Values are the ones the web panel offers. Mic mute is kept in memory only
(`usb_audio.c`): it is unmuted after every reboot, and the mic-mute hotkey on a
controller also toggles it, so the plugin sees it change by itself. Every other
setting is saved to flash. Not settable over USB: dongle Wi-Fi
name, password and channel, home Wi-Fi, update URL, status LED.

### Actions (ACTION)

| ID | Action | Argument |
|---|---|---|
| 1 | Identify: rumble a controller for 0.25 s (accepted even if nobody is connected) | player 0 to Players-1 |
| 2 | Pair a controller in orange-blink mode now | 0 |
| 3 | Update via Auto-OTA (rejected unless STATUS says home Wi-Fi saved) | 0 |
| 4 | Reboot | 0 |

What ACTION 3 does (`ota_updater.c`): the dongle reboots, joins the home Wi-Fi
(waits up to 20 s), downloads from the update URL and reboots again. This runs
before USB starts, so the dongle is absent from USB for the whole update and
its controllers disconnect. Every outcome ends in a reboot: it comes back with
a new version (updated) or the same one (already up to date, Wi-Fi or download
failed; the reason is only shown in the web panel). The default URL is the
latest GitHub release of the fork; it installs whenever the version differs,
newer or not. With a custom URL saved in the web panel it always installs, and
the plugin can't see that URL.

### Versioning

- Fields are only appended; the length bytes let an older plugin ignore what it
  doesn't know.
- The protocol version goes up only for an incompatible change.
- A refused GET_INFO means "not a dongle with this protocol"; see Backend
  behaviour for telling older dongles from real controllers.

### Cost

- Device: GET builds the block from plain variable reads (no waiting on Wi-Fi,
  flash or locks). SET/ACTION validate the value and queue it. A worker task
  exists only while requests keep arriving (it ends 15–16 s after the last one):
  it runs queued changes and, once per second, refreshes the two values that
  need Wi-Fi or flash (signal strength, home Wi-Fi saved). No plugin, no task:
  zero cost. The first STATUS after a pause shows signal as unknown.
- Host: one control transfer per dongle every few seconds while Decky runs,
  faster only while the Quick Access panel is open. Polling more often than every
  15 s keeps the worker (4 KB of internal RAM) alive while Decky runs.

## 5. Firmware status (firmware repo)

- Released in `v1.8.10-serj.5` (fork only; not offered upstream yet). The
  Wi-Fi name in INFO was added in `v1.8.10-serj.6`.
- `main/usb_ctrl.c` / `.h` hold the whole protocol. `tud_vendor_control_xfer_cb`
  in `main/usb_gamepad.c` hands requests 0xA0–0xA3 to it. `usb_ctrl_init()`
  runs before USB starts. Charge state lives in `stadia_transport.c`
  (`handle_charge_state`) and resets with the battery when a controller drops.
- Checked against the code actually built (TinyUSB 0.21.0 from esp_tinyusb
  1.7.6): every vendor request reaches that callback in every mode, a false
  return STALLs, and OUT data arrives in a second call where an invalid value
  STALLs. Linux usbfs passes vendor requests without an interface claim and
  without checking `wIndex` (`drivers/usb/core/devio.c`).
- Setting changes and actions call the same functions as the web panel's
  handlers and reboot with `ota_updater_reboot_clean` after 0.5 s, as the panel
  does.
- Rules for future changes: never block in the USB callback; never change
  descriptors in any mode; unknown or unmarked requests keep STALLing; new
  fields only appended.
- Tested on hardware with `tools/usbctl.py`: selftest (12 kinds of invalid
  request refused, valid ones accepted) in Stadia HID, XInput and Switch Pro;
  20 status requests/s for 60 s while playing, no errors, at most 2 ms; players
  changed over USB; charging/battery switching live. Not yet done: Switch mode
  on a Switch 2 console.

## 6. Plugin features

### In the plugin

| Feature | Protocol |
|---|---|
| All dongles in one view, named by their Wi-Fi name, players per dongle | discovery + INFO |
| Battery per player (live; unknown when disconnected), charging / full mark | STATUS |
| Low-battery notification (threshold in plugin settings) | STATUS |
| Player connected / waiting, signal strength as bars (spots a player too far away or behind an obstacle at a glance) | STATUS |
| Identify a controller (which pad is P3 on which dongle?) | ACTION 1 |
| Players 1–4, USB mode (both with reboot confirmation); replaces remembering the hotkey combos | SET 1, 2 |
| Mic mute and gain (only with audio: Stadia HID, XInput, DS4, 1 player) | SET 3, 4 |
| Stick deadzone | SET 5 |
| Pair a controller now; auto-pair on/off | ACTION 2, SET 7 |
| Firmware version, "update available" (latest GitHub release tag `v<version>` differs from INFO's version, matching what Auto-OTA does), update | INFO, ACTION 3 |
| Reboot dongle (with confirmation) | ACTION 4 |

### Left to the web panel

| Feature | Why |
|---|---|
| Firmware upload from a `.bin` file | Picking files in Gaming Mode; Auto-OTA covers updates |
| Home Wi-Fi for updates, custom update URL | One-time setup, typing passwords, sensitive |
| Dongle Wi-Fi name, password, channel | Set once per dongle (channel shown read-only; the name is shown as the dongle's title) |
| Wi-Fi TX power | How far the dongle transmits; rarely changed. The plugin shows each player's signal strength instead |
| Status LED type and GPIO | Board-specific, set once |
| USB bootloader reboot | Developer recovery |
| Live input visualizer | Steam's controller test does this |
| USB debug log, memory statistics | Diagnostics |

## 7. Plugin architecture (plugin repo)

### Repository layout

From [SteamDeckHomebrew/decky-plugin-template](https://github.com/SteamDeckHomebrew/decky-plugin-template)
(pnpm 9, rollup).

**Library versions: pin `@decky/ui` 4.16.5 and keep `@decky/api` 1.1.3.** The
template's lockfile has `@decky/ui` 4.11.0; 4.11.1–4.16.5 are mostly fixes for
finding Steam's components after Steam updates. 5.0.0 drops support for
today's stable Steam ("does not support webpack-based steam anymore") and is
only used by the Decky Loader 4.0 pre-releases for the Steam beta; Decky
Loader 3.3.1, the stable release, uses `@decky/ui` ^4.16.4. `@decky/api`
1.2.0 adds tab patching, which this plugin doesn't need, and raises the plugin
API version from 2 to 3; Decky Loader 3.3.1 handles up to 2. Target: stable
Steam with stable Decky Loader. Move to `@decky/ui` 5.x when stable Steam and a
stable Decky Loader 4.0 switch to the new interface. The template's VS Code
task `updatefrontendlib` runs `pnpm update @decky/ui --latest`, and the
template's README recommends the same command for build errors; it would
install 5.x: don't use it until then.

```
├── plugin.json              name, author, flags: ["debug", "root"]; "debug" lets Decky reload
│                            the plugin when its files change: drop it for releases
├── package.json             frontend build: pnpm i && pnpm run build -> dist/index.js
├── main.py                  class Plugin: methods for the frontend, _main() poll loop
├── py_modules/              on the backend's import path; standard library only
│   └── stadiacast_adapter/
│       ├── protocol.py      request codes, INFO/STATUS parsing (struct), setting/action IDs
│       ├── transport.py     what the registry needs from a source of devices (USB or fake)
│       ├── usb.py           control transfers via usbfs (USBDEVFS_CONTROL ioctl, ctypes + fcntl), from tools/usbctl.py
│       ├── discovery.py     candidate devices from /sys/bus/usb/devices (VID:PID table above), from tools/usbctl.py
│       ├── dongles.py       registry by dongle ID, polling, change detection
│       ├── mock.py          fake dongles (same bytes as the firmware), "Fake dongles" in plugin settings
│       └── releases.py      latest release version from GitHub, for "update available"
├── tests/                   backend tests against the fake dongles (python3 -m unittest discover tests)
├── src/                     frontend, see below
├── .github/workflows/build.yml  builds and zips the plugin on every push
├── LICENSE                  own license on top, the template's BSD-3 below it
└── README.md
```

- The flag must be exactly `"root"`. The template ships `"_root"`, which Decky
  Loader ignores: it checks `"root" in flags` (decky-loader
  `backend/decky_loader/plugin/plugin.py` and `sandboxed_plugin.py`). Without
  root the backend can't open `/dev/bus/usb/...` and every dongle looks absent.
- Delete the template's `backend/` folder: Decky's store CI reserves it for
  compiled binaries, and this plugin has none.
- The installable zip layout is documented in the template's README
  ("Distribution"). That layout doesn't list `py_modules/`, but Decky Loader
  adds `<plugin dir>/py_modules` to the import path (`sandboxed_plugin.py`),
  so the zip must include it.

### Backend behaviour

- Every ~3 s: list `/sys/bus/usb/devices/*` with a dongle VID:PID (cheap file
  reads). A new device gets GET_INFO. If it is refused, the `serial` file
  decides: `STADIA-WIFI-S3-…` or `STADIA-XIN-S3-…` is a dongle with older
  firmware ("needs firmware update"); anything else is ignored from then on (a
  real controller, or an older dongle in DS4/Switch/PS3 mode, which can't be
  told apart). Other USB errors (not a refusal) are retried at the next scans
  and treated like a refusal after 3 tries.
- Every ~3 s per dongle: GET_STATUS (every 1 s while the Quick Access panel is open). Emit an
  event only when something changed.
- After a SET that reboots, or ACTION 3/4: mark the dongle "restarting" (or
  "updating" after ACTION 3) until a device with the same dongle ID answers
  again. After ACTION 3, a changed version means updated; the same version
  means nothing was installed (point to the web panel for the reason).

### Backend contract (what the frontend calls)

| Method | Returns |
|---|---|
| `list_dongles()` | Dongles: ID, display name (section 3), firmware version, state (`ok` / `restarting` / `updating` / `needs_firmware`), status fields, players, latest version, result of the last update |
| `set_setting(dongle_id, setting_id, value)` | `{ok, reboots}` |
| `action(dongle_id, action_id, arg)` | `{ok}` |
| `set_panel_open(open)` | nothing: switches every dongle to fast polling while the panel is on screen |
| `get_plugin_settings()` / `set_plugin_settings(patch)` | Low-battery threshold, notifications on/off, release repository, mock mode |

| Event | When |
|---|---|
| `dongles_changed` | A dongle appeared, disappeared or changed |
| `battery_low` | A player crossed the threshold (once per crossing) |

### Frontend layout

```
src/
├── index.tsx                 definePlugin: name, titleView, icon, <QuickAccessPanel/>,
│                             registers the event listeners; removes them in onDismount
├── api/
│   ├── backend.ts            typed callable() wrappers for the contract above
│   └── types.ts              Dongle, Player, DongleState, SettingId, ActionId, PluginSettings
├── constants.ts              setting values and labels (section 4 tables)
├── hooks/
│   ├── useDongles.ts         list_dongles() once, then follows dongles_changed
│   └── usePluginSettings.ts  plugin settings, shared by the components
├── views/
│   └── QuickAccessPanel.tsx  one DongleSection per dongle, empty state, plugin settings;
│                             tells the backend while it is on screen (set_panel_open)
├── components/
│   ├── DongleSection.tsx     "Living room": player rows, collapsible Settings
│   ├── Collapsible.tsx       row with an arrow that shows or hides the rows below it
│   ├── PlayerRow.tsx         number · mode icon · charge bar · % · signal bars;
│   │                         A to identify
│   ├── Battery.tsx           charge bar and %: yellow charging, red low, green full
│   ├── ModeIcon.tsx          the mode the dongle runs as (XInput for 1-player modes
│   │                         with more players)
│   ├── SignalBars.tsx
│   ├── ConfirmRebootModal.tsx  explains what happens; the dongle shows "restarting" after
│   ├── NeedsFirmware.tsx     dongle found but firmware too old: how to update it
│   ├── PluginSettings.tsx    collapsible: low-battery threshold, notifications, release
│   │                         repository, fake dongles
│   ├── feedback.tsx          confirmation modal, toast when a request fails
│   └── settings/             rows inside a dongle's Settings, in this order
│       ├── ModeSection.tsx       mode, players (both reboot)
│       ├── AudioSection.tsx      mic mute, gain (only when the mode has audio)
│       ├── InputSection.tsx      stick deadzone
│       ├── PairingSection.tsx    auto-pair, pair now
│       └── AboutSection.tsx      firmware version, update result, update; Wi-Fi
│                                 channel (read-only); restart
└── utils/
    └── format.ts             mode names, signal dBm → bars
```

UI rules:
- Everything works in the Quick Access Menu, without full-screen pages. It is
  narrow and navigated with a controller: players are always shown; settings
  that are rarely needed sit in collapsible sections (closed by default, kept
  open or closed while the menu closes and reopens).
- Short names for the narrow panel: the setting is "Mode", and the modes are
  Stadia, XInput, DS4, Switch and DS3.
- Settings show the dongle's reported values; no optimistic state.
- Controls that don't apply are hidden (mic without audio: co-op, Switch Pro,
  PS3; update without home Wi-Fi saved).
- Rows that belong together have no line between them: auto-pair and pair now;
  firmware version, update result and update.
- Player rows keep every part in a fixed place: the percentage never moves the
  bar, and bars line up from row to row.
- Picking DS4, Switch or PS3 with more than 1 player: say it will run as XInput.
- Updating: warn that the dongle's controllers disconnect for the update.
- Use `@decky/ui` components (`PanelSection`, `PanelSectionRow`, `ButtonItem`,
  `ToggleField`, `DropdownItem`, `Field`, `ConfirmModal` with `showModal`).

## 8. Work plan

**Firmware repo:** done (`v1.8.10-serj.5`); the Wi-Fi name in INFO followed in `v1.8.10-serj.6`.

**Plugin rules:** send a SET only when the value actually changes (mode and
players reboot even when unchanged); sliders and steppers send on release, not
while moving (each SET except mic mute is a flash write); one request at a time
per dongle.

**Plugin repo:**
1. Repo from the template, `backend/` removed, plugin name set, GitHub Actions
   building the zip. Installed on the test machine through Decky's developer
   settings (install from ZIP or URL); nothing built by hand.
2. `protocol.py`, `mock.py`, `dongles.py`, the contract, and the whole frontend,
   all against fake dongles.
3. `usb.py` and `discovery.py` (ported from `tools/usbctl.py`) against a dongle on `v1.8.10-serj.5` or later.

**Live development on a PC with Decky (e.g. the CachyOS machine):** `@decky/ui`
finds its components inside Steam's own interface at runtime, so the plugin
can't be previewed in a normal browser. Instead: `pnpm run watch` rebuilds on
every save; sync `dist/`, `main.py`, `py_modules/`, `plugin.json` and
`package.json` into `~/homebrew/plugins/<plugin>/` (root-owned: sudo or a
one-time chown, as the template's VS Code tasks do); Decky reloads plugins with
the `"debug"` flag when their files change (live reload is on by default,
decky-loader `loader.py`). Whether a symlinked checkout also triggers the
reload is untested. For inspecting layout and CSS live, enable "Allow Remote
CEF Debugging" in Decky's developer settings and open Steam's UI in Chrome
DevTools (the Decky wiki gives port 8081 from another machine; locally it may
be 8080, unconfirmed).

## 9. Open questions

- Charge state 3 (full) is assumed, not yet observed: the plugin should show
  "full" for 3 and treat any other unknown value as "unknown".
- Whether Steam already shows these batteries somewhere, which affects how
  prominent the plugin's battery view should be.
- Plugin name, and whether it goes to the Decky store later (needs the license
  layout above).
