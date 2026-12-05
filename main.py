import asyncio
import json
import os

import decky

from stadiacast_adapter import releases
from stadiacast_adapter.dongles import DongleRegistry
from stadiacast_adapter.mock import MockSource
from stadiacast_adapter.usb import UsbSource

SETTINGS_FILE = os.path.join(decky.DECKY_PLUGIN_SETTINGS_DIR, "settings.json")
DEFAULT_SETTINGS = {
    "low_battery_threshold": 20,
    "notifications": True,
    "release_repo": releases.DEFAULT_REPO,
    "mock": False,
}
THRESHOLDS = (10, 15, 20, 25, 30)


def load_settings():
    settings = dict(DEFAULT_SETTINGS)
    try:
        with open(SETTINGS_FILE, encoding="utf-8") as f:
            saved = json.load(f)
        settings.update(validate(saved))
    except FileNotFoundError:
        pass
    except (OSError, ValueError) as e:
        decky.logger.warning("Settings not read, using defaults: %s", e)
    return settings


def validate(patch):
    """Known keys with valid values only."""
    out = {}
    if patch.get("low_battery_threshold") in THRESHOLDS:
        out["low_battery_threshold"] = patch["low_battery_threshold"]
    for key in ("notifications", "mock"):
        if isinstance(patch.get(key), bool):
            out[key] = patch[key]
    repo = patch.get("release_repo")
    if isinstance(repo, str):
        repo = repo.strip()
        parts = repo.split("/")
        if len(parts) == 2 and all(parts) and " " not in repo:
            out["release_repo"] = repo
    return out


class Plugin:
    async def _main(self):
        self.settings = load_settings()
        self.latest = releases.LatestRelease(decky.logger)
        self.registry = DongleRegistry(decky.emit, decky.logger)
        self.registry.latest = self.latest
        await self.apply_settings()
        self.loop_task = asyncio.get_running_loop().create_task(self.registry.run())
        decky.logger.info("Stadiacast Adapter backend started")
        await self.loop_task

    async def _unload(self):
        task = getattr(self, "loop_task", None)
        if task:
            task.cancel()
        decky.logger.info("Stadiacast Adapter backend stopped")

    async def apply_settings(self, source_changed=True):
        s = self.settings
        self.latest.set_repo(s["release_repo"])
        self.registry.set_low_battery(s["low_battery_threshold"], s["notifications"])
        if source_changed:
            await self.registry.set_source(MockSource(lambda: self.latest.version) if s["mock"] else UsbSource())

    # ---- called by the frontend ---------------------------------------------

    async def list_dongles(self):
        return self.registry.snapshot()

    async def set_setting(self, dongle_id: str, setting_id: int, value: int):
        return await self.registry.set_setting(dongle_id, int(setting_id), int(value))

    async def action(self, dongle_id: str, action_id: int, arg: int):
        return await self.registry.action(dongle_id, int(action_id), int(arg))

    async def set_panel_open(self, is_open: bool):
        self.registry.set_panel_open(is_open)

    async def log_debug(self, text: str):
        """Temporary: the frontend's Steam controller log."""
        decky.logger.info("%s", str(text)[:8000])

    async def get_plugin_settings(self):
        return self.settings

    async def set_plugin_settings(self, patch: dict):
        valid = validate(patch or {})
        source_changed = "mock" in valid and valid["mock"] != self.settings["mock"]
        self.settings.update(valid)
        try:
            os.makedirs(decky.DECKY_PLUGIN_SETTINGS_DIR, exist_ok=True)
            tmp = SETTINGS_FILE + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(self.settings, f, indent=2)
            os.replace(tmp, SETTINGS_FILE)
        except OSError as e:
            decky.logger.error("Settings not saved: %s", e)
        await self.apply_settings(source_changed)
        return self.settings
