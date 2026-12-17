"""
Buttons on the add-on's settings screen (Phase 13): show the address to open,
and show the server's log on the TV, so problems can be seen without SSH.

Started by Kodi as RunScript(.../tools.py,address|log), from resources/settings.xml.
"""

import os
import sys

import xbmcaddon
import xbmcgui
import xbmcvfs

ADDON_ID = "service.watchdeck"
DATA_DIR = xbmcvfs.translatePath(xbmcaddon.Addon(ADDON_ID).getAddonInfo("profile"))
LOG_FILE = os.path.join(DATA_DIR, "watchdeck.log")
LOG_LINES = 300


def read(path):
    try:
        with open(path, encoding="utf-8", errors="replace") as f:
            return f.read()
    except OSError:
        return ""


def show_address():
    # Written by service.py each time it starts or the box's IP changes.
    address = read(os.path.join(DATA_DIR, "last-address")).strip()
    if address:
        xbmcgui.Dialog().ok("Watchdeck", f"On your phone (home Wi-Fi), open:[CR][B]{address}[/B]")
    else:
        xbmcgui.Dialog().ok("Watchdeck", "Watchdeck hasn't started yet. Try again in a moment.")


def show_log():
    lines = read(LOG_FILE).splitlines()[-LOG_LINES:]
    text = "\n".join(lines) if lines else "The log is empty: Watchdeck hasn't written anything yet."
    xbmcgui.Dialog().textviewer("Watchdeck log (newest at the bottom)", text, usemono=True)


if __name__ == "__main__":
    action = sys.argv[1] if len(sys.argv) > 1 else ""
    if action == "address":
        show_address()
    elif action == "log":
        show_log()
