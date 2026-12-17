"""
Watchdeck's Kodi service (Phase 13): runs the Watchdeck web server on this box.

Kodi starts this script when it boots and tells it when it is shutting down.
The script's whole job is to look after one child process: the bundled Node.js
running the built SvelteKit app in ./app.

- Picks the Node binary that matches this box (32-bit or 64-bit ARM).
- Passes the add-on settings to the server as environment variables.
- Restarts the server when the settings are saved or Kodi's web server login
  changes, and after a crash.
- Uses port 80 when it's free (so the address is just http://<name>), else 8095.
- Writes the server's output to watchdeck.log in the add-on data folder.
- Starts POV for Watchdeck's Play buttons, the way POV's own menus do (0.9.4).
"""

import json
import os
import platform
import re
import secrets
import socket
import struct
import subprocess
import time

import xbmc
import xbmcaddon
import xbmcgui
import xbmcvfs

ADDON_ID = "service.watchdeck"
ADDON_PATH = xbmcvfs.translatePath(xbmcaddon.Addon(ADDON_ID).getAddonInfo("path"))
# special://profile/addon_data/service.watchdeck/ : survives add-on updates.
DATA_DIR = xbmcvfs.translatePath(xbmcaddon.Addon(ADDON_ID).getAddonInfo("profile"))
LOG_FILE = os.path.join(DATA_DIR, "watchdeck.log")
LOG_MAX_BYTES = 1_000_000

# Keeps Node's memory in check so Kodi keeps plenty for playback.
NODE_MEMORY_MB = 192
# How long to wait before restarting a server that crashed, doubling each time.
RESTART_DELAYS = [3, 10, 30, 60]
# A server that ran this long counts as healthy, so the delays start again.
HEALTHY_AFTER_S = 120
CHECK_EVERY_S = 60
# 80 is the normal web port, so the address needs no :number. Kodi runs as
# root on CoreELEC and LibreELEC, which is what lets us use it.
DEFAULT_PORT = 80
FALLBACK_PORT = 8095


def log(message, level=xbmc.LOGINFO):
    xbmc.log(f"[{ADDON_ID}] {message}", level)


def notify(message, error=False):
    icon = xbmcgui.NOTIFICATION_ERROR if error else xbmcgui.NOTIFICATION_INFO
    xbmcgui.Dialog().notification("Watchdeck", message, icon, 8000)


def node_binary():
    """
    The Node runtime for this box, or None if there isn't one.

    platform.machine() reports the *kernel*, which can be 64-bit while every
    program on the box is 32-bit (CoreELEC Amlogic-ng). The size of a pointer
    in this Python tells us what the programs are, which is what Node must match.
    """
    machine = platform.machine().lower()
    bits = struct.calcsize("P") * 8
    if machine in ("aarch64", "arm64", "armv8l", "armv7l", "armv7", "armhf") or machine.startswith("arm"):
        name = "arm64" if bits == 64 else "arm"
    elif machine in ("x86_64", "amd64"):
        name = "x64"  # not shipped today; lets a developer drop one in to test
    else:
        name = machine
    path = os.path.join(ADDON_PATH, "node", name, "node")
    log(f"Machine {machine}, {bits}-bit programs: using node/{name}")
    if not os.path.isfile(path):
        return None
    # Zip files don't always keep the "may run" permission, so set it each time.
    os.chmod(path, 0o755)
    return path


def session_secret():
    """
    The key that seals sign-in cookies. Made once, then kept in the data folder,
    so nobody has to invent one and sign-ins survive updates and restarts.
    """
    path = os.path.join(DATA_DIR, "session-secret")
    try:
        with open(path, encoding="utf-8") as f:
            secret = f.read().strip()
        if len(secret) >= 32:
            return secret
    except OSError:
        pass
    secret = secrets.token_urlsafe(48)
    with open(path, "w", encoding="utf-8") as f:
        f.write(secret)
    os.chmod(path, 0o600)
    return secret


def builtin_default(name):
    """A value baked in when the zip was built (defaults.json), or ''."""
    try:
        with open(os.path.join(ADDON_PATH, "defaults.json"), encoding="utf-8") as f:
            return str(json.load(f).get(name) or "").strip()
    except (OSError, ValueError):
        return ""


def builtin_tmdb_token():
    return builtin_default("tmdbToken")


def box_ip():
    """This box's LAN address, or '' while the network isn't up yet."""
    ip = xbmc.getIPAddress() or ""
    return "" if ip.startswith("127.") else ip


def kodi_setting(name):
    """
    One of Kodi's own settings. Asked through Kodi's JSON-RPC first; if Kodi
    won't say (it may keep passwords to itself), read the saved settings file.
    """
    answer = json.loads(
        xbmc.executeJSONRPC(
            json.dumps({"jsonrpc": "2.0", "id": 1, "method": "Settings.GetSettingValue", "params": {"setting": name}})
        )
    )
    value = (answer.get("result") or {}).get("value")
    if value not in (None, ""):
        return value
    try:
        path = xbmcvfs.translatePath("special://profile/guisettings.xml")
        with open(path, encoding="utf-8") as f:
            match = re.search(rf'<setting id="{re.escape(name)}"[^>]*>([^<]*)</setting>', f.read())
        return match.group(1) if match else value
    except OSError:
        return value


def local_kodi():
    """
    How Watchdeck reaches the Kodi it runs beside: its web server's port and
    login, so the box is already filled in on Watchdeck's Settings page.
    """
    return {
        "KODI_LOCAL_PORT": str(kodi_setting("services.webserverport") or 8080),
        "KODI_LOCAL_USERNAME": str(kodi_setting("services.webserverusername") or ""),
        "KODI_LOCAL_PASSWORD": str(kodi_setting("services.webserverpassword") or ""),
        "KODI_LOCAL_NAME": xbmc.getInfoLabel("System.FriendlyName") or "This box",
    }


class Settings:
    """A snapshot of the add-on settings. A fresh Addon() reads saved changes."""

    def __init__(self):
        addon = xbmcaddon.Addon(ADDON_ID)
        # Your own token if you entered one, else the one built into the zip.
        self.tmdb_token = addon.getSettingString("tmdb_token").strip() or builtin_tmdb_token()
        self.port = addon.getSettingInt("port") or DEFAULT_PORT
        self.origin = addon.getSettingString("origin").strip().rstrip("/")


def port_free(port):
    """True if nothing else on the box is listening on this port."""
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            s.bind(("0.0.0.0", port))
            return True
        except OSError:
            return False


def pick_port(wanted):
    """
    The port to use: the one in the settings (80, the normal web port, so the
    address needs no :number), or FALLBACK_PORT if something else has it.
    """
    if port_free(wanted) or wanted == FALLBACK_PORT:
        return wanted
    notify(f"Port {wanted} is in use, so Watchdeck is on {FALLBACK_PORT}", error=True)
    log(f"Port {wanted} is in use; using {FALLBACK_PORT}", xbmc.LOGWARNING)
    return FALLBACK_PORT


def address(host, port):
    return f"http://{host}" if port == 80 else f"http://{host}:{port}"


class Server:
    def __init__(self, node):
        self.node = node
        self.proc = None
        self.log_file = None
        self.started_at = 0.0
        self.port = DEFAULT_PORT
        self.origin = ""
        self.kodi = {}

    def running(self):
        return self.proc is not None and self.proc.poll() is None

    def start(self, settings):
        self.port = pick_port(settings.port)
        self.origin = settings.origin
        env = dict(os.environ)
        env.update(
            {
                "NODE_ENV": "production",
                "HOST": "0.0.0.0",
                "PORT": str(self.port),
                "CACHE_DIR": os.path.join(DATA_DIR, "cache"),
                # Trakt integration: saved Trakt sign-ins, kept apart from the caches.
                "DATA_DIR": os.path.join(DATA_DIR, "data"),
                # The built-in Trakt app for "Sign in with Trakt" ('' if the zip has none).
                "TRAKT_CLIENT_ID": builtin_default("traktClientId"),
                "SESSION_SECRET": session_secret(),
                "TMDB_READ_TOKEN": settings.tmdb_token,
            }
        )
        env.pop("ORIGIN", None)
        if settings.origin:
            # One fixed address, from the "Address override" setting.
            env["ORIGIN"] = settings.origin
        else:
            # Any local name works: start.mjs marks each request as plain http
            # in this header, and the server builds the address from it.
            env["PROTOCOL_HEADER"] = "x-watchdeck-proto"
        # Kept so a change to Kodi's own web server login can restart us (see main).
        self.kodi = local_kodi()
        env.update(self.kodi)
        if not kodi_setting("services.webserver"):
            notify("Turn on Settings > Services > Control > Allow remote control via HTTP", error=True)
        # Start a fresh log, keeping the previous one for a crash that just happened.
        if os.path.exists(LOG_FILE) and os.path.getsize(LOG_FILE) > LOG_MAX_BYTES:
            os.replace(LOG_FILE, LOG_FILE + ".old")
        self.log_file = open(LOG_FILE, "a", encoding="utf-8")
        self.log_file.write(f"\n--- {time.strftime('%Y-%m-%d %H:%M:%S')} starting on port {self.port}\n")
        self.log_file.flush()
        self.proc = subprocess.Popen(
            [self.node, f"--max-old-space-size={NODE_MEMORY_MB}", os.path.join(ADDON_PATH, "start.mjs")],
            cwd=DATA_DIR,
            env=env,
            stdin=subprocess.DEVNULL,
            stdout=self.log_file,
            stderr=subprocess.STDOUT,
        )
        self.started_at = time.time()
        log(f"Started Watchdeck (pid {self.proc.pid}) on port {self.port}")

    def stop(self):
        if self.proc is not None and self.proc.poll() is None:
            self.proc.terminate()  # SIGTERM: Node closes its connections and exits
            try:
                self.proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self.proc.kill()
                self.proc.wait()
            log("Stopped Watchdeck")
        self.proc = None
        if self.log_file is not None:
            self.log_file.close()
            self.log_file = None


# Only POV play links: Watchdeck builds them from numbers and a few fixed words, so
# anything else (another add-on, odd characters) is refused.
POV_PLAY = re.compile(r"^plugin://plugin\.video\.pov/\?[A-Za-z0-9_=&%.-]+$")


def play_pov(url):
    """
    Start POV with RunPlugin, as POV's own menus do (0.9.4).

    Why not over JSON-RPC: JSON-RPC can only start a plugin:// link as a queued item
    (Player.Open), and Kodi then waits for POV to hand that item a stream. POV never
    does: it plays the stream itself. So Kodi kept waiting for the whole episode, went
    back to the queued item when the episode ended (POV started it again), and reported
    the item as failed once POV finished ("Playback failed" / the playlist error).
    RunPlugin just runs POV, with nothing queued and nothing for Kodi to wait on.
    (Addons.ExecuteAddon isn't an option: for a video add-on Kodi opens the link as a
    folder in the Videos window, which made POV start again after Stop.)
    """
    if not POV_PLAY.match(url):
        log(f"Refused to play {url!r}: not a POV play link", xbmc.LOGWARNING)
        return
    log("Starting POV for Watchdeck")
    xbmc.executebuiltin(f"RunPlugin({url})")


class Monitor(xbmc.Monitor):
    def __init__(self):
        super().__init__()
        self.settings_changed = False

    def onSettingsChanged(self):
        self.settings_changed = True

    def onNotification(self, sender, method, data):
        # Watchdeck's server sends JSONRPC.NotifyAll(sender, "play", {url}); Kodi
        # passes it on to every add-on as "Other.play".
        if sender != ADDON_ID or method != "Other.play":
            return
        try:
            play_pov(json.loads(data)["url"])
        except (ValueError, KeyError, TypeError) as err:
            log(f"Couldn't read a play request: {err}", xbmc.LOGWARNING)


def announce(server, ip):
    """
    Show the address to open, once: after install, or when it changes. The box
    announces its own name on the network (CoreELEC, LibreELEC), so
    <name>.local usually works on the phone, with the IP as a backup.
    """
    if server.origin:
        text = server.origin
    elif ip:
        name = socket.gethostname().split(".")[0].lower()
        text = f"{address(name + '.local', server.port)} or {address(ip, server.port)}"
    else:
        return  # no network yet: try again on the next check
    path = os.path.join(DATA_DIR, "last-address")
    try:
        with open(path, encoding="utf-8") as f:
            if f.read().strip() == text:
                return
    except OSError:
        pass
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)
    notify(f"Open {text} on your phone")


def main():
    os.makedirs(DATA_DIR, exist_ok=True)
    monitor = Monitor()

    node = node_binary()
    if node is None:
        notify("This box isn't supported (needs 32-bit or 64-bit ARM)", error=True)
        log(f"No Node runtime for {platform.machine()}", xbmc.LOGERROR)
        return

    server = Server(node)
    crashes = 0
    last_check = 0.0

    while not monitor.abortRequested():
        if not server.running():
            if server.proc is not None:
                # It stopped by itself: a crash. Wait a little longer each time.
                code = server.proc.returncode
                healthy = time.time() - server.started_at > HEALTHY_AFTER_S
                crashes = 1 if healthy else crashes + 1
                server.stop()
                delay = RESTART_DELAYS[min(crashes - 1, len(RESTART_DELAYS) - 1)]
                log(f"Watchdeck exited with code {code}; restarting in {delay} s (see {LOG_FILE})", xbmc.LOGERROR)
                if crashes == 3:
                    notify("Watchdeck keeps stopping. See watchdeck.log", error=True)
                if monitor.waitForAbort(delay):
                    break
            settings = Settings()
            server.start(settings)
            if not settings.tmdb_token:
                notify("No TMDB token: add your own in the add-on settings", error=True)
            announce(server, box_ip())
            last_check = time.time()

        if monitor.waitForAbort(2):
            break

        if monitor.settings_changed:
            monitor.settings_changed = False
            log("Settings changed: restarting Watchdeck")
            server.stop()
            crashes = 0
            continue

        # Every minute: show the address again if the box's IP changed (or the
        # network only just came up), and restart if Kodi's web server login
        # changed, since that is how Watchdeck reaches Kodi.
        if time.time() - last_check > CHECK_EVERY_S:
            last_check = time.time()
            announce(server, box_ip())
            if local_kodi() != server.kodi:
                log("Kodi's web server settings changed: restarting Watchdeck")
                server.stop()
                continue

    server.stop()


if __name__ == "__main__":
    main()
