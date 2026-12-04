"""What the registry needs from a source of dongles: real USB (usb.py, discovery.py) or fake (mock.py).

All calls block and are made from one worker thread, so a source sees one request at a time.
"""
from dataclasses import dataclass


class Refused(Exception):
    """The device refused the request (USB STALL) or didn't answer in time."""


class Gone(Exception):
    """The device is no longer there."""


@dataclass(frozen=True)
class Candidate:
    key: str        # stable while the device stays plugged in, e.g. /dev/bus/usb/001/004
    vid_pid: str    # "18d1:9400"
    serial: str     # USB serial number, "" if none


class Device:
    def get_info(self) -> bytes:
        raise NotImplementedError

    def get_status(self) -> bytes:
        raise NotImplementedError

    def set(self, setting_id: int, value: int) -> None:
        raise NotImplementedError

    def action(self, action_id: int, arg: int) -> None:
        raise NotImplementedError

    def close(self) -> None:
        pass


class Source:
    def scan(self) -> "list[Candidate]":
        """Devices with a dongle VID:PID; cheap, called every few seconds."""
        raise NotImplementedError

    def open(self, candidate: Candidate) -> Device:
        raise NotImplementedError
