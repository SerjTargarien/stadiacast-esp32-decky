"""Devices with a dongle VID:PID, from sysfs (as tools/usbctl.py candidates())."""
import glob
import os

from . import protocol as p
from .transport import Candidate

SYSFS = "/sys/bus/usb/devices"
DEVFS = "/dev/bus/usb"


def _read(path):
    with open(path, encoding="ascii", errors="replace") as f:
        return f.read().strip()


def candidates(sysfs=SYSFS):
    out = []
    for d in sorted(glob.glob(os.path.join(sysfs, "*"))):
        try:
            vid = int(_read(d + "/idVendor"), 16)
            pid = int(_read(d + "/idProduct"), 16)
            bus = int(_read(d + "/busnum"))
            dev = int(_read(d + "/devnum"))
        except (OSError, ValueError):
            continue  # interfaces and hubs without these files, or a device going away
        if (vid, pid) not in p.VID_PIDS:
            continue
        try:
            serial = _read(d + "/serial")
        except OSError:
            serial = ""  # DS4 and PS3 modes have no serial
        vid_pid = "%04x:%04x" % (vid, pid)
        path = "%s/%03d/%03d" % (DEVFS, bus, dev)
        # The VID:PID is part of the key so a device number reused by a dongle
        # that came back in another mode still counts as a new device.
        out.append(Candidate("%s %s" % (path, vid_pid), vid_pid, serial))
    return out
