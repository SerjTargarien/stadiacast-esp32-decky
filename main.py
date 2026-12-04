import os
import platform

import decky


class Plugin:
    # Placeholder until the dongle backend exists: shows that the backend runs
    # and has the root access it needs for /dev/bus/usb.
    async def backend_info(self) -> dict:
        return {
            "root": os.geteuid() == 0,
            "python": platform.python_version(),
            "decky": decky.DECKY_VERSION,
        }

    async def _main(self):
        decky.logger.info("Stadiacast Adapter backend started")

    async def _unload(self):
        decky.logger.info("Stadiacast Adapter backend stopped")
