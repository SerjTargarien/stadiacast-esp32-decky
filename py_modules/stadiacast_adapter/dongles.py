"""Registry of dongles by dongle ID: discovery, polling, reboots and updates.

Runs on Decky's event loop. Every device request goes through one worker
thread, so there is never more than one request at a time.
"""
import asyncio
import time
from concurrent.futures import ThreadPoolExecutor

from . import protocol as p
from .transport import Gone, Refused

SCAN_S = 3.0           # look for new or removed devices
SCAN_WAITING_S = 1.0   # ... while a dongle is restarting or updating
POLL_S = 3.0           # STATUS per dongle
POLL_PANEL_S = 1.0     # ... while the Quick Access panel is open
RESTART_TIMEOUT_S = 90
UPDATE_TIMEOUT_S = 300
PROBE_TRIES = 3        # USB errors (not refusals) before a device is ignored
STALE_S = 15           # how long a dongle's old device is ignored after a reboot request
LOW_BATTERY_DEFAULT = 20

OK, RESTARTING, UPDATING, NEEDS_FIRMWARE = "ok", "restarting", "updating", "needs_firmware"


class Dongle:
    def __init__(self, dongle_id):
        self.id = dongle_id
        self.state = OK
        self.key = None          # device key while attached
        self.device = None
        self.version = None
        self.status = None       # parse_status() result
        self.serial = None       # only for needs_firmware
        self.ssid = None         # Wi-Fi name from INFO (firmware serj.6 on)
        self.since = 0.0         # when restarting/updating started
        self.version_before = None
        self.last_update = None  # {"result", "from", "to"} after an update
        self.next_poll = 0.0

    def tail(self):
        """Last 3 bytes of the MAC, as in the USB serial."""
        if self.serial:
            return self.serial.rsplit("-", 1)[-1]
        return self.id[6:].upper()

    def snapshot(self, latest, name):
        st = self.status if self.state == OK else None
        players = []
        if st:
            for i, pl in enumerate(st["player_list"][:st["players"]]):
                players.append(dict(pl, index=i))
        return {
            "id": self.id,
            "name": name,
            "state": self.state,
            "version": self.version,
            "serial": self.serial,
            "status": {k: v for k, v in st.items() if k != "player_list"} if st else None,
            "players": players,
            "has_audio": bool(st) and p.has_audio(st["mode"], st["players"]),
            "latest_version": latest,
            "update_available": bool(latest and self.version and latest != self.version),
            "last_update": self.last_update,
        }


class DongleRegistry:
    def __init__(self, emit, log):
        self.emit = emit            # async (event, *args)
        self.log = log
        self.source = None
        self.latest = None          # releases.LatestRelease
        self.low_battery = LOW_BATTERY_DEFAULT
        self.notifications = True
        self.dongles = {}           # id -> Dongle, in the order they were found
        self.ignored = set()        # keys of devices that aren't dongles with the protocol
        self.stale = {}             # key -> until: a rebooting dongle's old device
        self.failures = {}          # key -> failed probes
        self.low = set()            # (dongle id, player index) below the threshold
        self.panel_open = False
        self.next_scan = 0.0
        self.last_snapshot = []     # nothing to announce before the first dongle
        self.pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="dongle-io")

    # ---- device I/O -------------------------------------------------------

    async def io(self, fn, *args):
        return await asyncio.get_running_loop().run_in_executor(self.pool, fn, *args)

    async def close_device(self, d):
        dev, d.device, d.key = d.device, None, None
        if dev is not None:
            try:
                await self.io(dev.close)
            except Exception:
                pass

    # ---- source -------------------------------------------------------------

    async def set_source(self, source):
        for d in list(self.dongles.values()):
            await self.close_device(d)
        self.dongles.clear()
        self.ignored.clear()
        self.stale.clear()
        self.failures.clear()
        self.low.clear()
        self.source = source
        self.next_scan = 0.0
        await self.publish()

    # ---- main loop ------------------------------------------------------------

    async def run(self):
        while True:
            try:
                await self.tick()
            except asyncio.CancelledError:
                raise
            except Exception:
                self.log.exception("Dongle loop")
            await asyncio.sleep(0.25)

    async def tick(self):
        now = time.monotonic()
        if self.source is not None and now >= self.next_scan:
            waiting = any(d.state in (RESTARTING, UPDATING) for d in self.dongles.values())
            self.next_scan = now + (SCAN_WAITING_S if waiting else SCAN_S)
            await self.scan()
        for d in list(self.dongles.values()):
            if d.device is not None and d.state == OK and time.monotonic() >= d.next_poll:
                await self.poll(d)
        self.expire()
        self.check_release()
        await self.publish()

    async def scan(self):
        try:
            candidates = await self.io(self.source.scan)
        except Exception:
            self.log.exception("Device scan")
            return
        now = time.monotonic()
        present = {c.key for c in candidates}
        self.ignored &= present
        self.failures = {k: n for k, n in self.failures.items() if k in present}
        self.stale = {k: t for k, t in self.stale.items() if k in present and t > now}

        for d in list(self.dongles.values()):
            if d.key is not None and d.key not in present:
                await self.close_device(d)
                if d.state in (OK, NEEDS_FIRMWARE):
                    self.remove(d)

        attached = {d.key for d in self.dongles.values() if d.key is not None}
        for c in candidates:
            if c.key in attached or c.key in self.ignored or c.key in self.stale:
                continue
            await self.probe(c)

    def probe_failed(self, c, e):
        """A USB error other than a refusal: try again at the next scans, then give up."""
        n = self.failures.get(c.key, 0) + 1
        self.failures[c.key] = n
        self.log.info("%s %s: probe failed (%s), attempt %d", c.key, c.vid_pid, e, n)
        return n >= PROBE_TRIES

    async def probe(self, c):
        try:
            dev = await self.io(self.source.open, c)
        except Gone:
            return
        except OSError as e:
            if self.probe_failed(c, e):
                self.ignored.add(c.key)
            return
        try:
            info = p.parse_info(await self.io(dev.get_info))
        except Gone:
            await self.io(dev.close)
            return
        except (Refused, p.ProtocolError, OSError) as e:
            await self.io(dev.close)
            if isinstance(e, OSError) and not self.probe_failed(c, e):
                return
            if c.serial.startswith(p.OLD_FIRMWARE_SERIAL_PREFIXES):
                d = self.dongles.get("serial:" + c.serial) or Dongle("serial:" + c.serial)
                d.state, d.serial, d.key = NEEDS_FIRMWARE, c.serial, c.key
                self.dongles[d.id] = d
                self.log.info("%s %s %s: dongle without the USB protocol", c.key, c.vid_pid, c.serial)
            else:
                self.log.info("%s %s: not a dongle with the USB protocol (%s)", c.key, c.vid_pid, e)
            self.ignored.add(c.key)
            return
        self.failures.pop(c.key, None)

        d = self.dongles.get(info["id"])
        if d is None:
            d = Dongle(info["id"])
            self.dongles[d.id] = d
        elif d.device is not None:  # same dongle on another key: the old one is stale
            await self.close_device(d)
        if d.state == UPDATING:
            d.last_update = {
                "result": "updated" if info["version"] != d.version_before else "not_installed",
                "from": d.version_before,
                "to": info["version"],
            }
        d.state = OK
        d.device, d.key = dev, c.key
        d.version, d.ssid = info["version"], info["ssid"]
        d.next_poll = 0.0
        self.log.info("%s %s: dongle %s, firmware %s", c.key, c.vid_pid, d.id, d.version)
        await self.poll(d)

    async def poll(self, d):
        d.next_poll = time.monotonic() + (POLL_PANEL_S if self.panel_open else POLL_S)
        try:
            d.status = p.parse_status(await self.io(d.device.get_status))
        except (Gone, OSError) as e:
            self.log.info("Dongle %s: gone (%s)", d.id, e)
            await self.close_device(d)
            if d.state == OK:
                self.remove(d)
            return
        except (Refused, p.ProtocolError) as e:
            self.log.warning("Dongle %s: STATUS failed (%s)", d.id, e)
            return
        self.check_batteries(d)

    def expire(self):
        now = time.monotonic()
        for d in list(self.dongles.values()):
            limit = {RESTARTING: RESTART_TIMEOUT_S, UPDATING: UPDATE_TIMEOUT_S}.get(d.state)
            if limit and d.device is None and now - d.since > limit:
                self.log.warning("Dongle %s didn't come back after %d s", d.id, limit)
                self.remove(d)

    def remove(self, d):
        self.dongles.pop(d.id, None)
        self.low = {k for k in self.low if k[0] != d.id}

    def check_release(self):
        if self.latest is None or not self.latest.due():
            return
        if any(d.state != NEEDS_FIRMWARE for d in self.dongles.values()):
            self.latest.next_check = time.monotonic() + 60  # refresh() sets the real next check
            asyncio.get_running_loop().run_in_executor(None, self.latest.refresh)

    # ---- events ---------------------------------------------------------------

    def display_name(self, d):
        """The dongle's Wi-Fi name; with the MAC tail when another known dongle
        (restarting and updating ones too) has the same name, the default
        STADIA_ESP32 being the usual case; "Dongle A1B2C3" without a name."""
        if not d.ssid:
            return "Dongle " + d.tail()
        if any(o is not d and o.ssid == d.ssid for o in self.dongles.values()):
            return "%s · %s" % (d.ssid, d.tail())
        return d.ssid

    def snapshot(self):
        latest = self.latest.version if self.latest else None
        return [d.snapshot(latest, self.display_name(d)) for d in self.dongles.values()]

    async def publish(self):
        snap = self.snapshot()
        if snap != self.last_snapshot:
            await self.emit("dongles_changed", snap)
            self.last_snapshot = snap

    def check_batteries(self, d):
        st = d.status
        for i, pl in enumerate(st["player_list"][:st["players"]]):
            key = (d.id, i)
            if not pl["connected"] or pl["battery"] < 0:
                continue  # keep the mark while disconnected: reconnecting isn't a new crossing
            low = pl["battery"] < self.low_battery and pl["charge"] not in (p.CHARGE_CHARGING, p.CHARGE_FULL)
            if low and key not in self.low:
                self.low.add(key)
                if self.notifications:
                    asyncio.get_running_loop().create_task(
                        self.emit("battery_low", {"dongle": self.display_name(d), "player": i + 1, "battery": pl["battery"]}))
            elif not low:
                self.low.discard(key)

    def set_low_battery(self, threshold, notifications):
        if threshold != self.low_battery:
            self.low.clear()  # re-evaluate every player against the new threshold
        self.low_battery = threshold
        self.notifications = notifications

    # ---- frontend calls ---------------------------------------------------------

    def ready(self, dongle_id):
        d = self.dongles.get(dongle_id)
        if d is None or d.state != OK or d.device is None or d.status is None:
            return None
        return d

    def start_waiting(self, d, state):
        d.state = state
        d.since = time.monotonic()
        d.version_before = d.version
        if d.key is not None:
            self.stale[d.key] = d.since + STALE_S  # the old device answers until the reboot
        d.device, dev = None, d.device
        d.key = None
        if dev is not None:
            self.pool.submit(dev.close)

    async def set_setting(self, dongle_id, setting_id, value):
        d = self.ready(dongle_id)
        if d is None:
            return {"ok": False, "error": "not_ready"}
        if not p.valid_setting(setting_id, value):
            return {"ok": False, "error": "invalid"}
        reboots = setting_id in p.REBOOTING_SETTINGS
        if not reboots and value == current_value(d.status, setting_id):
            return {"ok": True, "reboots": False}
        try:
            await self.io(d.device.set, setting_id, value)
        except (Refused, Gone, OSError) as e:
            self.log.warning("Dongle %s: SET %d=%d refused (%s)", d.id, setting_id, value, e)
            return {"ok": False, "error": "refused"}
        self.log.info("Dongle %s: SET %d=%d", d.id, setting_id, value)
        if reboots:
            self.start_waiting(d, RESTARTING)
        elif d.device is not None:
            await self.poll(d)
        await self.publish()
        return {"ok": True, "reboots": reboots}

    async def action(self, dongle_id, action_id, arg):
        d = self.ready(dongle_id)
        if d is None:
            return {"ok": False, "error": "not_ready"}
        if action_id not in p.ACTIONS:
            return {"ok": False, "error": "invalid"}
        try:
            await self.io(d.device.action, action_id, arg)
        except (Refused, Gone, OSError) as e:
            self.log.warning("Dongle %s: ACTION %d(%d) refused (%s)", d.id, action_id, arg, e)
            return {"ok": False, "error": "refused"}
        self.log.info("Dongle %s: ACTION %d(%d)", d.id, action_id, arg)
        if action_id == p.ACT_UPDATE:
            d.last_update = None
            self.start_waiting(d, UPDATING)
        elif action_id == p.ACT_REBOOT:
            self.start_waiting(d, RESTARTING)
        await self.publish()
        return {"ok": True}

    def set_panel_open(self, is_open):
        self.panel_open = bool(is_open)
        for d in self.dongles.values():
            if self.panel_open:
                d.next_poll = 0.0  # poll at the next tick
            elif d.state == OK:
                d.last_update = None  # shown until the panel closes


def current_value(st, setting_id):
    return {
        p.SET_MODE: st["mode"],
        p.SET_PLAYERS: st["players"],
        p.SET_MIC_MUTED: int(st["mic_muted"]),
        p.SET_MIC_GAIN: st["mic_gain"],
        p.SET_DEADZONE: st["deadzone"],
        p.SET_TX_POWER: st["tx_power"],
        p.SET_AUTO_PAIR: int(st["auto_pair"]),
    }[setting_id]
