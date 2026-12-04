"""Latest firmware release on GitHub, for "update available".

Auto-OTA installs the latest release whenever its version differs from the
running one (ota_updater.c), so an update is available when the latest tag,
v<version>, differs from INFO's version.
"""
import json
import ssl
import time
import urllib.request

DEFAULT_REPO = "SerjTargarien/stadiacast-esp32"
CACHE_S = 6 * 3600
RETRY_S = 15 * 60
TIMEOUT_S = 10


def _ssl_context():
    try:
        import certifi  # bundled with Decky Loader, which uses it for its own requests
        return ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        return ssl.create_default_context()


def fetch_latest_version(repo):
    """Blocking. Returns the latest release's version without the leading "v"."""
    req = urllib.request.Request(
        "https://api.github.com/repos/%s/releases/latest" % repo,
        headers={"Accept": "application/vnd.github+json", "User-Agent": "stadiacast-adapter"},
    )
    with urllib.request.urlopen(req, timeout=TIMEOUT_S, context=_ssl_context()) as r:
        tag = json.load(r)["tag_name"]
    return tag[1:] if tag.startswith("v") else tag


class LatestRelease:
    """Cached latest version; refresh() is blocking and called off the event loop."""

    def __init__(self, log):
        self.log = log
        self.repo = DEFAULT_REPO
        self.version = None
        self.next_check = 0.0

    def set_repo(self, repo):
        if repo != self.repo:
            self.repo = repo
            self.version = None
            self.next_check = 0.0

    def due(self):
        return time.monotonic() >= self.next_check

    def refresh(self):
        repo = self.repo
        try:
            version = fetch_latest_version(repo)
        except Exception as e:  # network, HTTP, JSON: try again later
            self.log.warning("Latest release of %s: %s", repo, e)
            self.next_check = time.monotonic() + RETRY_S
            return
        if repo == self.repo:
            self.version = version
            self.next_check = time.monotonic() + CACHE_S
