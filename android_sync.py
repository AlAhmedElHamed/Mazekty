"""
Sends songs to an Android phone on a cable, through adb.

    /sdcard/Music/Mazekty/<Playlist>/Song.mp3

Songs that are already there with the same size are passed over. Nothing on the phone is deleted,
except a song that was cut off halfway by this program.
"""

import os
import re
import shlex
import subprocess
import threading
import time
import urllib.parse
from typing import Any, Dict, List

from platform_utils import CURRENT_OS, find_adb_executable, run_silent_cmd
from usb_sync import LIBRARY_ID, Source, SyncError, safe_name

ROOT = "/sdcard/Music/Mazekty"


class _Phone:
    def __init__(self, adb: str, device: str):
        self.base = [adb, "-s", device]

    def shell(self, command: str, timeout: float = 20) -> str:
        """Output of a command on the phone, or "" when it fails."""
        try:
            done = run_silent_cmd([*self.base, "shell", command], capture_output=True, timeout=timeout)
        except (OSError, subprocess.SubprocessError):
            return ""
        return done.stdout.decode("utf-8", "replace") if done.returncode == 0 else ""

    def connected(self) -> bool:
        try:
            done = run_silent_cmd([*self.base, "get-state"], capture_output=True, timeout=10)
        except (OSError, subprocess.SubprocessError):
            return False
        return done.stdout.strip() == b"device"

    def sizes(self) -> Dict[str, int]:
        """Path -> size of everything sent before."""
        listed = self.shell(f"find {shlex.quote(ROOT)} -type f -exec stat -c '%s %n' {{}} +", 60)
        found = (re.match(r"(\d+) (/.+)", line.rstrip("\r")) for line in listed.splitlines())
        return {m.group(2): int(m.group(1)) for m in found if m}

    def push(self, src: str, dest: str, size: int, cancel: threading.Event) -> str:
        """Copies one file. Returns "" when done, else the reason. Raises on cancel."""
        flags = {"creationflags": subprocess.CREATE_NO_WINDOW} if CURRENT_OS == "Windows" else {}
        started = time.monotonic()
        work = subprocess.Popen([*self.base, "push", src, dest], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, **flags)
        why = ""
        while True:
            try:
                out, _ = work.communicate(timeout=0.3)
                break
            except subprocess.TimeoutExpired:
                too_long = time.monotonic() - started > 60 + size / 500_000
                if cancel.is_set() or too_long:
                    why = "cancelled" if cancel.is_set() else "الموبايل مش بيرد"
                    work.kill()
        if work.returncode == 0 and not why:
            return ""
        self.shell(f"rm -f {shlex.quote(dest)}")
        lines = out.decode("utf-8", "replace").strip().splitlines()
        return why or (lines[-1] if lines else "adb")

    def show_in_players(self, paths: List[str]) -> None:
        """Music players list a new song only after Android has looked at it."""
        done = self.shell("content call --method scan_volume --uri content://media --arg external_primary 2>&1", 120)
        if done and "rror" not in done and "xception" not in done:
            return
        for path in paths:  # Android 10 and older
            uri = "file://" + urllib.parse.quote(path)
            self.shell(f"am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d {shlex.quote(uri)}", 10)


def send(device: str, sources: List[Source], progress: Dict[str, Any], cancel: threading.Event) -> Dict[str, Any]:
    adb = find_adb_executable()
    if not adb:
        raise SyncError("برنامج adb اللي بينقل بالكابل مش موجود على الكمبيوتر. انقل بالواي فاي من تبويب الموبايل.")
    phone = _Phone(adb, device)
    if not phone.connected():
        raise SyncError("الموبايل مش جاهز. وصّله بالكابل، وشغّل «تصحيح أخطاء USB» من خيارات المطور، واضغط «سماح» على شاشته.")

    there = phone.sizes()
    result: Dict[str, Any] = {"copied": 0, "skipped": 0, "copied_bytes": 0, "failed": [], "missing": [], "cancelled": False}
    todo = []
    planned = set()
    folders = set()
    for source in sources:
        folder = ROOT
        if source.id != LIBRARY_ID:
            name = base = safe_name(source.name, "Playlist", 80)
            n = 2
            while name.casefold() in folders:
                name, n = f"{base} ({n})", n + 1
            folders.add(name.casefold())
            folder = f"{ROOT}/{name}"
        for key, src in source.files:
            dest = f"{folder}/{safe_name(os.path.basename(src))}"
            if dest in planned:
                continue
            planned.add(dest)
            try:
                size = os.path.getsize(src)
            except OSError:
                result["missing"].append(key)
                continue
            if there.get(dest) == size:
                result["skipped"] += 1
            else:
                todo.append((src, dest, size))
    progress.update(total_files=len(todo), total_bytes=sum(size for _, _, size in todo))

    for folder in {os.path.dirname(dest) for _, dest, _ in todo}:
        phone.shell(f"mkdir -p {shlex.quote(folder)}")
    sent = []
    for src, dest, size in todo:
        if cancel.is_set():
            result["cancelled"] = True
            break
        progress["current"] = os.path.basename(dest)
        why = phone.push(src, dest, size, cancel)
        if why == "cancelled":
            result["cancelled"] = True
            break
        if why:
            if not phone.connected():
                raise SyncError("الموبايل اتفصل أثناء النقل. وصّله وابعت تاني، واللي وصل مش هيتنقل من الأول.")
            if "No space" in why:
                raise SyncError("الموبايل اتملى. فضّي مساحة وابعت تاني، واللي وصل مش هيتنقل من الأول.")
            result["failed"].append({"name": os.path.basename(dest), "error": why})
        else:
            sent.append(dest)
            result["copied"] += 1
            result["copied_bytes"] += size
        progress["done_files"] += 1
        progress["done_bytes"] += size
    if sent:
        phone.show_in_players(sent)
    return result
