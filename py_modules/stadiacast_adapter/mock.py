"""Fake dongles for working on the plugin without hardware.

They answer with the same bytes as the firmware, refuse what it refuses, and
vanish from USB while they reboot or update. Batteries drain and charge, and
signal strength wanders, fast enough to see in the UI.
"""
import random
import time

from . import protocol as p
from .transport import Candidate, Device, Gone, Refused, Source

REBOOT_S = 6
UPDATE_S = 25
PAIR_S = 3


class FakeDongle:
    def __init__(self, dongle_id, version, mode, players, home_wifi, controllers, headset=False, ssid=None):
        self.id = dongle_id
        self.ssid = ssid  # None: firmware before serj.6, no name in INFO
        self.version = version
        self.saved_mode = mode
        self.players = players
        self.home_wifi = home_wifi
        self.headset = headset
        self.mic_muted = False
        self.mic_gain = 256
        self.deadzone = 1310
        self.tx_power = 52
        self.channel = 6
        self.auto_pair = True
        # controllers[i]: None (waiting) or [battery %, charge state, signal dBm]
        self.controllers = controllers + [None] * (p.MAX_PLAYERS - len(controllers))
        self.boot = 0
        self.away_until = 0.0
        self.after_boot = None
        self.pending_pair = 0.0
        self.last_tick = time.monotonic()

    @property
    def mode(self):
        if self.players > 1 and self.saved_mode in p.SINGLE_PLAYER_MODES:
            return p.MODE_XINPUT  # firmware fallback at init
        return self.saved_mode

    def present(self, now):
        if self.away_until and now >= self.away_until:
            self.away_until = 0.0
            self.boot += 1
            if self.after_boot:
                self.after_boot()
                self.after_boot = None
        return not self.away_until

    def reboot(self, seconds, after=None):
        self.away_until = time.monotonic() + seconds
        self.after_boot = after

    def tick(self):
        now = time.monotonic()
        dt = now - self.last_tick
        self.last_tick = now
        if self.pending_pair and now >= self.pending_pair:
            self.pending_pair = 0.0
            for i in range(self.players):
                if self.controllers[i] is None:
                    self.controllers[i] = [100, p.CHARGE_BATTERY, -55]
                    break
        for c in self.controllers:
            if c is None:
                continue
            if c[1] == p.CHARGE_CHARGING:
                c[0] = min(100, c[0] + dt / 10)
                if c[0] >= 100:
                    c[1] = p.CHARGE_FULL
            elif c[1] == p.CHARGE_BATTERY:
                c[0] = max(0, c[0] - dt / 30)
            c[2] = max(-88, min(-42, c[2] + random.randint(-3, 3)))

    def status(self):
        self.tick()
        plist = []
        for i, c in enumerate(self.controllers):
            on = c is not None and i < self.players
            plist.append({"connected": on, "battery": int(c[0]) if on else -1,
                          "signal": c[2] if on else -127, "charge": c[1] if on else 0})
        return p.build_status({
            "mode": self.mode, "players": self.players, "mic_muted": self.mic_muted,
            "auto_pair": self.auto_pair, "headset": self.headset, "home_wifi": self.home_wifi,
            "mic_gain": self.mic_gain, "deadzone": self.deadzone, "tx_power": self.tx_power,
            "channel": self.channel, "player_list": plist,
        })


class FakeDevice(Device):
    def __init__(self, source, candidate):
        self.source = source
        self.key = candidate.key

    def _dongle(self):
        d = self.source.by_key(self.key)
        if d is None:
            raise Gone(self.key)
        return d

    def get_info(self):
        d = self._dongle()
        if not isinstance(d, FakeDongle):
            raise Refused("no protocol")
        return p.build_info(d.id, d.version, d.ssid)

    def get_status(self):
        d = self._dongle()
        if not isinstance(d, FakeDongle):
            raise Refused("no protocol")
        return d.status()

    def set(self, setting_id, value):
        d = self._dongle()
        if not isinstance(d, FakeDongle) or not p.valid_setting(setting_id, value):
            raise Refused("invalid setting")
        if setting_id == p.SET_MODE:
            d.reboot(REBOOT_S, lambda: setattr(d, "saved_mode", value))
        elif setting_id == p.SET_PLAYERS:
            d.reboot(REBOOT_S, lambda: setattr(d, "players", value))
        elif setting_id == p.SET_MIC_MUTED:
            d.mic_muted = bool(value)
        elif setting_id == p.SET_MIC_GAIN:
            d.mic_gain = value
        elif setting_id == p.SET_DEADZONE:
            d.deadzone = value
        elif setting_id == p.SET_TX_POWER:
            d.tx_power = value
        elif setting_id == p.SET_AUTO_PAIR:
            d.auto_pair = bool(value)

    def action(self, action_id, arg):
        d = self._dongle()
        if not isinstance(d, FakeDongle):
            raise Refused("no protocol")
        if action_id == p.ACT_IDENTIFY and arg < d.players:
            return
        if action_id == p.ACT_PAIR and arg == 0:
            d.pending_pair = time.monotonic() + PAIR_S
            return
        if action_id == p.ACT_UPDATE and arg == 0 and d.home_wifi:
            latest = self.source.latest_version()
            d.reboot(UPDATE_S, lambda: setattr(d, "version", latest or d.version))
            return
        if action_id == p.ACT_REBOOT and arg == 0:
            d.reboot(REBOOT_S)
            return
        raise Refused("invalid action")


class OtherDevice:
    """A device with a dongle VID:PID that doesn't speak the protocol."""

    def __init__(self, vid_pid, serial):
        self.vid_pid = vid_pid
        self.serial = serial

    def present(self, now):
        return True


class MockSource(Source):
    def __init__(self, latest_version=lambda: None):
        self.latest_version = latest_version  # firmware version an update installs
        self.devices = [
            FakeDongle("3030f9a1b2c3", "1.8.10-serj.6", p.MODE_STADIA_HID, 4, True,
                       [[82, p.CHARGE_BATTERY, -52], [40, p.CHARGE_CHARGING, -67],
                        [23, p.CHARGE_BATTERY, -79], None], ssid="Living room"),
            FakeDongle("3030f9d4e5f6", "1.8.10-serj.5", p.MODE_XINPUT, 1, False,
                       [[64, p.CHARGE_BATTERY, -58]], headset=True),
            OtherDevice("1209:9401", "STADIA-XIN-S3-0A1B2C"),  # dongle with firmware before the protocol
            OtherDevice("054c:09cc", ""),                      # a real DualShock 4
        ]

    def _key(self, i, dev):
        return "mock:%d.%d" % (i, getattr(dev, "boot", 0))

    def by_key(self, key):
        now = time.monotonic()
        for i, dev in enumerate(self.devices):
            if dev.present(now) and self._key(i, dev) == key:
                return dev
        return None

    def scan(self):
        now = time.monotonic()
        out = []
        for i, dev in enumerate(self.devices):
            if not dev.present(now):
                continue
            if isinstance(dev, FakeDongle):
                vid_pid = {p.MODE_STADIA_HID: "18d1:9400", p.MODE_XINPUT: "1209:9401", p.MODE_DS4: "054c:09cc",
                           p.MODE_SWITCH_PRO: "057e:2009", p.MODE_PS3: "054c:0268"}[dev.mode]
                serial = {p.MODE_STADIA_HID: "STADIA-WIFI-S3-", p.MODE_XINPUT: "STADIA-XIN-S3-"}.get(dev.mode, "")
                if serial:
                    serial += dev.id[6:].upper()
                elif dev.mode == p.MODE_SWITCH_PRO:
                    serial = "000000000001"
                out.append(Candidate(self._key(i, dev), vid_pid, serial))
            else:
                out.append(Candidate(self._key(i, dev), dev.vid_pid, dev.serial))
        return out

    def open(self, candidate):
        if self.by_key(candidate.key) is None:
            raise Gone(candidate.key)
        return FakeDevice(self, candidate)
