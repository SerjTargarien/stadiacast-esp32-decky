"""Vendor control requests through usbfs (as tools/usbctl.py control()).

Device-recipient vendor requests need no interface claim and no driver
detach, only write access to /dev/bus/usb/BBB/DDD (the plugin runs as root).
"""
import ctypes
import errno
import fcntl
import os
import struct

from . import discovery
from . import protocol as p
from .transport import Device, Gone, Refused, Source

TIMEOUT_MS = 1000  # real controllers may not answer an unknown vendor request at all


class CtrlTransfer(ctypes.Structure):
    """struct usbdevfs_ctrltransfer (linux/usbdevice_fs.h)."""
    _fields_ = [("bRequestType", ctypes.c_uint8), ("bRequest", ctypes.c_uint8),
                ("wValue", ctypes.c_uint16), ("wIndex", ctypes.c_uint16),
                ("wLength", ctypes.c_uint16), ("timeout", ctypes.c_uint32),
                ("data", ctypes.c_void_p)]


# _IOWR('U', 0, struct usbdevfs_ctrltransfer)
USBDEVFS_CONTROL = (3 << 30) | (ctypes.sizeof(CtrlTransfer) << 16) | (ord("U") << 8) | 0

GONE_ERRNOS = {errno.ENODEV, errno.ENOENT, errno.ENXIO, errno.ESHUTDOWN}


def _errors(e):
    """usbfs errors as the registry understands them."""
    if e.errno in GONE_ERRNOS:
        return Gone(os.strerror(e.errno))
    if e.errno in (errno.EPIPE, errno.ETIMEDOUT):  # STALL, or no answer
        return Refused(os.strerror(e.errno))
    return e


class UsbDevice(Device):
    def __init__(self, path):
        try:
            self.fd = os.open(path, os.O_RDWR | os.O_CLOEXEC)
        except OSError as e:
            raise _errors(e) from e

    def control(self, request_type, request, index, data_or_length):
        if isinstance(data_or_length, int):
            buf = ctypes.create_string_buffer(data_or_length)
            length = data_or_length
        else:
            buf = ctypes.create_string_buffer(bytes(data_or_length), len(data_or_length))
            length = len(data_or_length)
        xfer = CtrlTransfer(request_type, request, p.MARKER, index, length, TIMEOUT_MS,
                            ctypes.cast(buf, ctypes.c_void_p))
        try:
            n = fcntl.ioctl(self.fd, USBDEVFS_CONTROL, xfer)
        except OSError as e:
            raise _errors(e) from e
        return buf.raw[:n]

    def get_info(self):
        return self.control(p.REQ_IN, p.GET_INFO, 0, p.GET_LENGTH)

    def get_status(self):
        return self.control(p.REQ_IN, p.GET_STATUS, 0, p.GET_LENGTH)

    def set(self, setting_id, value):
        self.control(p.REQ_OUT, p.SET, setting_id, struct.pack("<H", value))

    def action(self, action_id, arg):
        self.control(p.REQ_OUT, p.ACTION, action_id, struct.pack("<H", arg))

    def close(self):
        if self.fd is not None:
            os.close(self.fd)
            self.fd = None


class UsbSource(Source):
    def scan(self):
        return discovery.candidates()

    def open(self, candidate):
        return UsbDevice(candidate.key.split(" ", 1)[0])
