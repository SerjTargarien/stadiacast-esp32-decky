"""USB control protocol v1 of the Stadiacast-ESP32 dongle (firmware main/usb_ctrl.c).

Byte layouts, request codes and accepted values; no I/O.
"""
import struct

PROTO_VERSION = 1
MARKER = 0x5344  # "SD", wValue of every request

GET_INFO, GET_STATUS, SET, ACTION = 0xA0, 0xA1, 0xA2, 0xA3
REQ_IN, REQ_OUT = 0xC0, 0x40  # vendor, device recipient
# Ask for more than any structure: the reply is as long as the firmware's
# structure, so appended fields arrive without a plugin change.
GET_LENGTH = 255

INFO_MIN_LEN = 36    # up to and including the firmware version
INFO_NAME_LEN = 72   # with the dongle's Wi-Fi name, from firmware serj.6
STATUS_MIN_LEN = 28  # v1 length

# USB modes (STATUS byte 1, SET 1)
MODE_STADIA_HID, MODE_XINPUT, MODE_DS4, MODE_SWITCH_PRO, MODE_PS3 = range(5)
SINGLE_PLAYER_MODES = (MODE_DS4, MODE_SWITCH_PRO, MODE_PS3)  # fall back to XInput with Players > 1

# Settings (SET wIndex) and their accepted values
SET_MODE, SET_PLAYERS, SET_MIC_MUTED, SET_MIC_GAIN, SET_DEADZONE, SET_TX_POWER, SET_AUTO_PAIR = range(1, 8)
SETTING_VALUES = {
    SET_MODE: (0, 1, 2, 3, 4),
    SET_PLAYERS: (1, 2, 3, 4),
    SET_MIC_MUTED: (0, 1),
    SET_MIC_GAIN: (256, 384, 512, 640),
    SET_DEADZONE: (0, 1310, 2621),
    SET_TX_POWER: (32, 44, 52, 64, 80),
    SET_AUTO_PAIR: (0, 1),
}
REBOOTING_SETTINGS = (SET_MODE, SET_PLAYERS)

# Actions (ACTION wIndex)
ACT_IDENTIFY, ACT_PAIR, ACT_UPDATE, ACT_REBOOT = range(1, 5)
ACTIONS = (ACT_IDENTIFY, ACT_PAIR, ACT_UPDATE, ACT_REBOOT)

# STATUS flags (byte 3)
FLAG_MIC_MUTED, FLAG_AUTO_PAIR, FLAG_HEADSET, FLAG_HOME_WIFI = 0x01, 0x02, 0x04, 0x08

# Per-player charge state
CHARGE_UNKNOWN, CHARGE_BATTERY, CHARGE_CHARGING, CHARGE_FULL = range(4)

BATTERY_UNKNOWN = -1
SIGNAL_UNKNOWN = -127
MAX_PLAYERS = 4

# USB identities of every mode (docs/PLAN.md section 3)
VID_PIDS = {(0x18D1, 0x9400), (0x1209, 0x9401), (0x054C, 0x09CC), (0x057E, 0x2009), (0x054C, 0x0268)}
OLD_FIRMWARE_SERIAL_PREFIXES = ("STADIA-WIFI-S3-", "STADIA-XIN-S3-")


class ProtocolError(ValueError):
    """A reply that doesn't follow the protocol."""


def has_audio(mode, players):
    """USB audio (mic settings) exists only in these modes with 1 player (usb_gamepad_mode_has_audio)."""
    return players == 1 and mode in (MODE_STADIA_HID, MODE_XINPUT, MODE_DS4)


def valid_setting(setting_id, value):
    return value in SETTING_VALUES.get(setting_id, ())


def parse_info(b):
    b = bytes(b)
    if len(b) < INFO_MIN_LEN or b[:4] != b"SDNG":
        raise ProtocolError("bad INFO (%d bytes)" % len(b))
    return {
        "protocol": b[4],
        "length": b[5],
        "id": b[6:12].hex(),
        "version": b[12:36].split(b"\0")[0].decode("ascii", "replace"),
        # Wi-Fi name (SSID): UTF-8 as typed in the web panel, no NUL when 32 bytes long
        "ssid": (b[40:72].split(b"\0")[0].decode("utf-8", "replace") or None)
        if len(b) >= INFO_NAME_LEN and b[5] >= INFO_NAME_LEN else None,
    }


def parse_status(b):
    b = bytes(b)
    if len(b) < STATUS_MIN_LEN or b[0] < STATUS_MIN_LEN:
        raise ProtocolError("bad STATUS (%d bytes)" % len(b))
    mode, players, flags = b[1], b[2], b[3]
    gain, deadzone = struct.unpack_from("<HH", b, 4)
    st = {
        "mode": mode,
        "players": players,
        "mic_muted": bool(flags & FLAG_MIC_MUTED),
        "auto_pair": bool(flags & FLAG_AUTO_PAIR),
        "headset": bool(flags & FLAG_HEADSET),
        "home_wifi": bool(flags & FLAG_HOME_WIFI),
        "mic_gain": gain,
        "deadzone": deadzone,
        "tx_power": b[8],
        "channel": b[9],
        "player_list": [],
    }
    for i in range(MAX_PLAYERS):
        pflags, battery, signal, charge = struct.unpack_from("<BbbB", b, 12 + 4 * i)
        connected = bool(pflags & 1)
        st["player_list"].append({
            "connected": connected,
            "battery": battery if connected and 0 <= battery <= 100 else BATTERY_UNKNOWN,
            "signal": signal if connected else SIGNAL_UNKNOWN,
            "charge": charge if connected and charge <= CHARGE_FULL else CHARGE_UNKNOWN,
        })
    return st


def build_info(dongle_id, version, ssid=None):
    """INFO as the firmware sends it (used by the fake dongles): 72 bytes with a
    Wi-Fi name (serj.6 on), 40 without (serj.5)."""
    v = version.encode("ascii")[:23]
    length = INFO_NAME_LEN if ssid is not None else 40
    out = b"SDNG" + bytes([PROTO_VERSION, length]) + bytes.fromhex(dongle_id) + v.ljust(24, b"\0") + bytes(4)
    if ssid is not None:
        out += ssid.encode("utf-8")[:32].ljust(32, b"\0")
    return out


def build_status(st):
    """STATUS as the firmware sends it (used by the fake dongles); st as parse_status returns it."""
    flags = ((FLAG_MIC_MUTED if st["mic_muted"] else 0) | (FLAG_AUTO_PAIR if st["auto_pair"] else 0) |
             (FLAG_HEADSET if st["headset"] else 0) | (FLAG_HOME_WIFI if st["home_wifi"] else 0))
    out = struct.pack("<BBBBHHBBxx", STATUS_MIN_LEN, st["mode"], st["players"], flags,
                      st["mic_gain"], st["deadzone"], st["tx_power"], st["channel"])
    for i, p in enumerate(st["player_list"][:MAX_PLAYERS]):
        on = p["connected"] and i < st["players"]
        out += struct.pack("<BbbB", 1 if on else 0, p["battery"] if on else BATTERY_UNKNOWN,
                           p["signal"] if on else SIGNAL_UNKNOWN, p["charge"] if on else CHARGE_UNKNOWN)
    return out
