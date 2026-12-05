"""USB layer tests without hardware: python3 -m unittest discover tests"""
import ctypes
import errno
import os
import struct
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "py_modules"))

from stadiacast_adapter import discovery, protocol as p, usb  # noqa: E402
from stadiacast_adapter.transport import Gone, Refused  # noqa: E402


def make_device(root, name, files):
    d = os.path.join(root, name)
    os.makedirs(d)
    for k, v in files.items():
        with open(os.path.join(d, k), "w") as f:
            f.write(v + "\n")


class DiscoveryTest(unittest.TestCase):
    def test_candidates(self):
        with tempfile.TemporaryDirectory() as root:
            make_device(root, "1-1", {"idVendor": "18d1", "idProduct": "9400", "busnum": "1", "devnum": "4",
                                      "serial": "STADIA-WIFI-S3-A1B2C3"})
            make_device(root, "1-2", {"idVendor": "054c", "idProduct": "09cc", "busnum": "1", "devnum": "12"})
            make_device(root, "1-3", {"idVendor": "046d", "idProduct": "c52b", "busnum": "1", "devnum": "5"})
            make_device(root, "1-1:1.0", {"bInterfaceClass": "03"})
            got = discovery.candidates(root)
        self.assertEqual([(c.key, c.vid_pid, c.serial) for c in got], [
            ("/dev/bus/usb/001/004 18d1:9400", "18d1:9400", "STADIA-WIFI-S3-A1B2C3"),
            ("/dev/bus/usb/001/012 054c:09cc", "054c:09cc", ""),
        ])

    def test_ioctl_number(self):
        # _IOWR('U', 0, struct usbdevfs_ctrltransfer): 24 bytes on 64-bit Linux
        if ctypes.sizeof(ctypes.c_void_p) == 8:
            self.assertEqual(usb.USBDEVFS_CONTROL, 0xC0185500)


class FakeFirmware:
    """Answers usbfs control transfers the way main/usb_ctrl.c does."""

    def __init__(self):
        self.calls = []
        self.error = None

    def ioctl(self, fd, request, xfer):
        assert request == usb.USBDEVFS_CONTROL
        call = (xfer.bRequestType, xfer.bRequest, xfer.wValue, xfer.wIndex, xfer.wLength, xfer.timeout)
        self.calls.append(call)
        if self.error:
            raise OSError(self.error, os.strerror(self.error))
        if xfer.wValue != p.MARKER:
            raise OSError(errno.EPIPE, "stall")
        if (xfer.bRequestType, xfer.bRequest) == (p.REQ_IN, p.GET_INFO):
            reply = p.build_info("3030f9a1b2c3", "1.8.10-serj.6", "Living room")
        elif (xfer.bRequestType, xfer.bRequest) == (p.REQ_IN, p.GET_STATUS):
            reply = bytes([28, 0, 1, 0]) + bytes(24)
        elif xfer.bRequestType == p.REQ_OUT and xfer.bRequest in (p.SET, p.ACTION):
            self.data = ctypes.string_at(xfer.data, xfer.wLength)
            return xfer.wLength
        else:
            raise OSError(errno.EPIPE, "stall")
        n = min(len(reply), xfer.wLength)
        ctypes.memmove(xfer.data, reply, n)
        return n


class UsbDeviceTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.NamedTemporaryFile()
        self.fw = FakeFirmware()
        patcher = mock.patch.object(usb.fcntl, "ioctl", self.fw.ioctl)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.dev = usb.UsbDevice(self.tmp.name)
        self.addCleanup(self.dev.close)
        self.addCleanup(self.tmp.close)

    def test_get_info_and_status(self):
        info = p.parse_info(self.dev.get_info())
        self.assertEqual((info["version"], info["ssid"]), ("1.8.10-serj.6", "Living room"))
        self.assertEqual(p.parse_status(self.dev.get_status())["players"], 1)
        self.assertEqual(self.fw.calls, [(0xC0, 0xA0, 0x5344, 0, 255, 1000), (0xC0, 0xA1, 0x5344, 0, 255, 1000)])

    def test_set_and_action(self):
        self.dev.set(p.SET_DEADZONE, 1310)
        self.assertEqual(self.fw.calls[-1], (0x40, 0xA2, 0x5344, 5, 2, 1000))
        self.assertEqual(self.fw.data, struct.pack("<H", 1310))
        self.dev.action(p.ACT_IDENTIFY, 2)
        self.assertEqual(self.fw.calls[-1], (0x40, 0xA3, 0x5344, 1, 2, 1000))
        self.assertEqual(self.fw.data, b"\x02\x00")

    def test_errors(self):
        for err, exc in [(errno.EPIPE, Refused), (errno.ETIMEDOUT, Refused), (errno.ENODEV, Gone),
                         (errno.ESHUTDOWN, Gone)]:
            self.fw.error = err
            with self.assertRaises(exc):
                self.dev.get_status()
        self.fw.error = errno.EPROTO
        with self.assertRaises(OSError):
            self.dev.get_status()

    def test_open_missing_device(self):
        with self.assertRaises(Gone):
            usb.UsbDevice("/dev/bus/usb/999/999")


if __name__ == "__main__":
    unittest.main()
