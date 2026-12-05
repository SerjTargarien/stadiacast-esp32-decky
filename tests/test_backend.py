"""Backend tests against the fake dongles: python3 -m unittest discover tests"""
import asyncio
import logging
import os
import sys
import time
import unittest
import unittest.mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "py_modules"))

from stadiacast_adapter import dongles, mock, protocol as p  # noqa: E402
from stadiacast_adapter.dongles import DongleRegistry  # noqa: E402

LOG = logging.getLogger("test")

mock.REBOOT_S = 0.3
mock.UPDATE_S = 0.4
mock.PAIR_S = 0.1
dongles.SCAN_S = dongles.SCAN_WAITING_S = 0.05
dongles.POLL_S = dongles.POLL_PANEL_S = 0.05

A, B = "3030f9a1b2c3", "3030f9d4e5f6"


class ProtocolTest(unittest.TestCase):
    def test_info_without_name(self):
        # serj.5: 40 bytes, no Wi-Fi name
        info = p.parse_info(p.build_info(A, "1.8.10-serj.5"))
        self.assertEqual(info, {"protocol": 1, "length": 40, "id": A, "version": "1.8.10-serj.5", "ssid": None})

    def test_info_with_name(self):
        b = p.build_info(A, "1.8.10-serj.6", "Living room")
        self.assertEqual((len(b), b[5]), (72, 72))
        self.assertEqual(p.parse_info(b)["ssid"], "Living room")
        self.assertEqual(p.parse_info(b + bytes(8))["ssid"], "Living room")  # longer INFO from later firmware

    def test_info_name_edge_cases(self):
        def info(name_bytes):
            return p.parse_info(p.build_info(A, "1.8.10-serj.6", "x")[:40] + name_bytes.ljust(32, b"\0"))["ssid"]
        self.assertEqual(info(b"N" * 32), "N" * 32)  # 32 bytes, no NUL
        self.assertEqual(info("Wohnzimmer Ü".encode()), "Wohnzimmer Ü")
        self.assertEqual(info(b"bad \xff\xfe"), "bad \ufffd\ufffd")
        self.assertIsNone(info(b""))

    def test_info_cut_short_has_no_name(self):
        b = p.build_info(A, "1.8.10-serj.6", "Living room")
        self.assertIsNone(p.parse_info(b[:64])["ssid"])

    def test_status_layout(self):
        # Bytes as the firmware builds them (usb_ctrl.c build_status)
        b = bytes([28, 1, 2, 0x0B, 0x80, 0x01, 0x1E, 0x05, 52, 11, 0, 0,
                   1, 55, 0xC4, 2,   0, 0xFF, 0x81, 0,   0, 0xFF, 0x81, 0,   0, 0xFF, 0x81, 0])
        st = p.parse_status(b)
        self.assertEqual((st["mode"], st["players"], st["mic_gain"], st["deadzone"], st["tx_power"], st["channel"]),
                         (1, 2, 384, 1310, 52, 11))
        self.assertEqual((st["mic_muted"], st["auto_pair"], st["headset"], st["home_wifi"]), (True, True, False, True))
        self.assertEqual(st["player_list"][0], {"connected": True, "battery": 55, "signal": -60, "charge": 2})
        self.assertEqual(st["player_list"][1], {"connected": False, "battery": -1, "signal": -127, "charge": 0})

    def test_longer_status_is_accepted(self):
        b = bytearray(p.build_status(p.parse_status(bytes([28] + [0] * 27))))
        b[0] = 32
        p.parse_status(bytes(b) + bytes(4))

    def test_unknown_charge_state_reads_unknown(self):
        b = bytearray(28)
        b[0], b[2] = 28, 1
        b[12:16] = bytes([1, 50, 0xC4, 7])
        self.assertEqual(p.parse_status(bytes(b))["player_list"][0]["charge"], p.CHARGE_UNKNOWN)

    def test_bad_replies(self):
        with self.assertRaises(p.ProtocolError):
            p.parse_info(b"SDNG\x01")
        with self.assertRaises(p.ProtocolError):
            p.parse_status(bytes([20] + [0] * 27))

    def test_has_audio(self):
        self.assertTrue(p.has_audio(p.MODE_DS4, 1))
        self.assertFalse(p.has_audio(p.MODE_SWITCH_PRO, 1))
        self.assertFalse(p.has_audio(p.MODE_STADIA_HID, 2))


class RegistryTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.events = []

        async def emit(event, *args):
            self.events.append((event, args))

        self.latest_version = "1.8.10-serj.7"
        self.reg = DongleRegistry(emit, LOG)
        self.source = mock.MockSource(lambda: self.latest_version)
        await self.reg.set_source(self.source)

    async def asyncTearDown(self):
        self.reg.pool.shutdown()

    async def run_until(self, cond, timeout=3.0):
        end = time.monotonic() + timeout
        while time.monotonic() < end:
            await self.reg.tick()
            if cond():
                return
            await asyncio.sleep(0.02)
        self.fail("condition not reached")

    def get(self, dongle_id):
        return next((d for d in self.reg.snapshot() if d["id"] == dongle_id), None)

    async def found(self):
        await self.run_until(lambda: self.get(A) and self.get(B))

    async def test_discovery(self):
        await self.found()
        snap = self.reg.snapshot()
        self.assertEqual([d["state"] for d in snap], ["ok", "ok", "needs_firmware"])
        self.assertEqual(snap[2]["name"], "Dongle 0A1B2C")
        self.assertEqual(self.get(B)["name"], "Dongle D4E5F6")  # serj.5: no Wi-Fi name
        a = self.get(A)
        self.assertEqual(a["name"], "Living room")
        self.assertEqual(a["version"], "1.8.10-serj.6")
        self.assertEqual(len(a["players"]), 4)
        self.assertFalse(a["players"][3]["connected"])
        self.assertFalse(a["has_audio"])
        self.assertTrue(self.get(B)["has_audio"])
        self.assertEqual(self.events[-1][0], "dongles_changed")

    async def test_setting_without_reboot(self):
        await self.found()
        res = await self.reg.set_setting(A, p.SET_DEADZONE, 2621)
        self.assertEqual(res, {"ok": True, "reboots": False})
        self.assertEqual(self.get(A)["status"]["deadzone"], 2621)
        self.assertEqual((await self.reg.set_setting(A, p.SET_DEADZONE, 1234))["error"], "invalid")

    async def test_unchanged_value_is_not_sent(self):
        await self.found()
        calls = []
        dev = self.reg.dongles[A].device
        orig = dev.set
        dev.set = lambda *a: (calls.append(a), orig(*a))
        await self.reg.set_setting(A, p.SET_DEADZONE, self.get(A)["status"]["deadzone"])
        self.assertEqual(calls, [])

    async def test_players_reboot(self):
        await self.found()
        res = await self.reg.set_setting(A, p.SET_PLAYERS, 2)
        self.assertEqual(res, {"ok": True, "reboots": True})
        self.assertEqual(self.get(A)["state"], "restarting")
        self.assertIsNone(self.get(A)["status"])
        await self.run_until(lambda: self.get(A)["state"] == "ok")
        self.assertEqual(self.get(A)["status"]["players"], 2)
        self.assertEqual(len(self.get(A)["players"]), 2)

    async def test_single_player_mode_falls_back_to_xinput(self):
        await self.found()
        await self.reg.set_setting(A, p.SET_MODE, p.MODE_DS4)
        await self.run_until(lambda: self.get(A)["state"] == "ok")
        self.assertEqual(self.get(A)["status"]["mode"], p.MODE_XINPUT)
        await self.reg.set_setting(A, p.SET_PLAYERS, 1)
        await self.run_until(lambda: self.get(A)["state"] == "ok")
        self.assertEqual(self.get(A)["status"]["mode"], p.MODE_DS4)

    async def test_update(self):
        await self.found()
        self.assertEqual((await self.reg.action(A, p.ACT_UPDATE, 0)), {"ok": True})
        self.assertEqual(self.get(A)["state"], "updating")
        await self.run_until(lambda: self.get(A)["state"] == "ok")
        self.assertEqual(self.get(A)["last_update"],
                         {"result": "updated", "from": "1.8.10-serj.6", "to": "1.8.10-serj.7"})

    async def test_update_without_new_version(self):
        await self.found()
        self.latest_version = None
        await self.reg.action(A, p.ACT_UPDATE, 0)
        await self.run_until(lambda: self.get(A)["state"] == "ok")
        self.assertEqual(self.get(A)["last_update"]["result"], "not_installed")

    async def test_refused_actions(self):
        await self.found()
        self.assertEqual((await self.reg.action(B, p.ACT_UPDATE, 0))["error"], "refused")  # no home Wi-Fi
        self.assertEqual((await self.reg.action(B, p.ACT_IDENTIFY, 1))["error"], "refused")  # 1 player
        self.assertTrue((await self.reg.action(A, p.ACT_IDENTIFY, 3))["ok"])
        self.assertEqual((await self.reg.set_setting("nope", p.SET_DEADZONE, 0))["error"], "not_ready")

    async def test_pair(self):
        await self.found()
        await self.reg.action(A, p.ACT_PAIR, 0)
        await self.run_until(lambda: self.get(A)["players"][3]["connected"])

    async def test_battery_low_once_per_crossing(self):
        await self.found()
        self.reg.set_low_battery(30, True)
        await self.run_until(lambda: any(e[0] == "battery_low" for e in self.events))
        for _ in range(5):
            await self.reg.tick()
            await asyncio.sleep(0.02)
        lows = [e[1][0] for e in self.events if e[0] == "battery_low"]
        self.assertEqual(lows, [{"dongle": "Living room", "player": 3, "battery": 22}])

    async def test_restart_timeout(self):
        await self.found()
        dongles.RESTART_TIMEOUT_S, saved = 0.1, dongles.RESTART_TIMEOUT_S
        try:
            mock.REBOOT_S = 5
            await self.reg.action(A, p.ACT_REBOOT, 0)
            await self.run_until(lambda: self.get(A) is None)
        finally:
            dongles.RESTART_TIMEOUT_S = saved
            mock.REBOOT_S = 0.3

    async def test_usb_errors_while_probing_are_retried(self):
        fails = {"n": 2}
        orig = mock.FakeDevice.get_info

        def flaky(dev):
            if dev.key.startswith("mock:0.") and fails["n"]:
                fails["n"] -= 1
                raise OSError(71, "Protocol error")
            return orig(dev)

        with unittest.mock.patch.object(mock.FakeDevice, "get_info", flaky):
            await self.found()
        self.assertEqual(self.get(A)["state"], "ok")

    async def test_device_failing_every_probe_is_ignored(self):
        def broken(dev):
            raise OSError(71, "Protocol error")

        with unittest.mock.patch.object(mock.FakeDevice, "get_info", broken):
            await self.run_until(lambda: len(self.reg.ignored) == 4)
        # Devices with a dongle's USB serial that never answer are shown as needing firmware.
        self.assertEqual([d["name"] for d in self.reg.snapshot()], ["Dongle A1B2C3", "Dongle D4E5F6", "Dongle 0A1B2C"])
        self.assertEqual({d["state"] for d in self.reg.snapshot()}, {"needs_firmware"})

    async def test_same_wifi_name_gets_the_mac_tail(self):
        for d in self.source.devices[:2]:
            d.ssid = "STADIA_ESP32"
        await self.found()
        self.assertEqual((self.get(A)["name"], self.get(B)["name"]), ("STADIA_ESP32 · A1B2C3", "STADIA_ESP32 · D4E5F6"))
        # While one restarts, both keep the tail
        mock.REBOOT_S = 0.5
        try:
            await self.reg.action(B, p.ACT_REBOOT, 0)
            await self.reg.tick()
            self.assertEqual(self.get(B)["state"], "restarting")
            self.assertEqual(self.get(A)["name"], "STADIA_ESP32 · A1B2C3")
            await self.run_until(lambda: self.get(B)["state"] == "ok")
        finally:
            mock.REBOOT_S = 0.3
        # Unplugged: the other one gets its plain name back
        self.source.devices[1].away_until = time.monotonic() + 60
        await self.run_until(lambda: self.get(B) is None)
        self.assertEqual(self.get(A)["name"], "STADIA_ESP32")

    async def test_unplugged_dongle_disappears(self):
        await self.found()
        self.source.devices[1].away_until = time.monotonic() + 60
        await self.run_until(lambda: self.get(B) is None)


if __name__ == "__main__":
    unittest.main()
