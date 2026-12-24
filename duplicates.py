"""
Finds songs that are in the library more than once, also under different names.

Names only suggest a pair: two files count as one song when they sound the same. The sound is
compared through the rhythm of its loudness, which survives another bitrate, volume or a few
seconds of extra silence at the start.
"""

import array
import math
import os
import re
import subprocess
import threading
from concurrent.futures import ThreadPoolExecutor
from operator import mul
from typing import Any, Callable, Dict, List, Optional, Tuple

from library_files import MEDIA_EXTS, VIDEO_EXTS, find_parents, track_info
from mood_sort import _songs
from platform_utils import CURRENT_OS, find_ffmpeg
from song_names import identity, same_song
from usb_sync import MANIFEST_NAME, MTIME_TOLERANCE, SyncCancelled, _fold, safe_name

RATE = 10                # loudness readings per second
LISTEN_SECONDS = 150
MAX_GAP = 15             # one song's uploads rarely differ by more
CLOSE_GAP = 3            # songs with unrelated names are only compared when this close in length
SAME_SOUND = 0.45        # measured: the same song 0.51 and up, other songs 0.38 and down

_cache: Dict[Tuple[str, int, float], Optional[List[float]]] = {}


def _rhythm(path: str) -> Optional[List[float]]:
    """How the loudness moves, RATE times a second, around zero and scaled to length 1."""
    flags = {"creationflags": subprocess.CREATE_NO_WINDOW} if CURRENT_OS == "Windows" else {}
    try:
        out = subprocess.run(
            [find_ffmpeg(), "-v", "error", "-nostdin", "-t", str(LISTEN_SECONDS), "-i", path, "-vn", "-af",
             f"aformat=channel_layouts=mono,aresample=8000,aeval=val(0)*val(0):c=mono,aresample={RATE * 10}",
             "-f", "f32le", "-"],
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=120, **flags,
        ).stdout
    except (OSError, subprocess.SubprocessError):
        return None
    samples = array.array("f")
    samples.frombytes(out[: len(out) // 40 * 40])
    level = [math.log10(max(sum(samples[i:i + 10]), 0) + 1e-6) for i in range(0, len(samples), 10)]
    if len(level) < 20 * RATE:
        return None
    # Against the last second, so volume and slow fades do not matter.
    moves = [level[i] - sum(level[i - RATE:i]) / RATE for i in range(RATE, len(level))]
    mean = sum(moves) / len(moves)
    moves = [m - mean for m in moves]
    size = math.sqrt(sum(map(mul, moves, moves)))
    return [m / size for m in moves] if size > 1e-6 else None


def likeness(a: List[float], b: List[float], max_shift: float) -> float:
    """1 for the same recording, near 0 for two songs, trying every start within max_shift seconds."""
    best = 0.0
    shift = int(max_shift * RATE)
    for lag in range(-shift, shift + 1):
        x, y = (a[lag:], b) if lag >= 0 else (a, b[-lag:])
        n = min(len(x), len(y))
        if n < 15 * RATE:
            continue
        x, y = x[:n], y[:n]
        size = math.sqrt(sum(map(mul, x, x)) * sum(map(mul, y, y)))
        if size > 1e-9:
            best = max(best, sum(map(mul, x, y)) / size)
    return best


def find(
    folder: str,
    names: List[str],
    progress: Dict[str, Any],
    cancel: threading.Event,
) -> List[List[str]]:
    """Groups of file names that hold the same song. Reads the files, changes nothing."""
    parents = find_parents(names)
    songs = []
    for name in names:
        if name in parents:  # an edited copy is meant to be there
            continue
        path = os.path.join(folder, name)
        try:
            stat = os.stat(path)
        except OSError:
            continue
        info = track_info(path, stat.st_size, stat.st_mtime)
        if info["duration"]:
            songs.append((name, info["duration"], identity(os.path.splitext(name)[0], info["artist"]),
                          (path, stat.st_size, stat.st_mtime)))
    songs.sort(key=lambda s: s[1])

    pairs = []
    for i, a in enumerate(songs):
        for j in range(i + 1, len(songs)):
            b = songs[j]
            gap = b[1] - a[1]
            if gap > MAX_GAP:
                break
            if a[2].version != b[2].version:
                continue
            named = same_song(a[2], b[2], a[1], b[1])
            if named or gap <= CLOSE_GAP:
                pairs.append((i, j, gap, named))

    needed = sorted({i for pair in pairs for i in pair[:2]})
    progress.update(total=len(needed), done=0, current="")

    def hear(i: int) -> None:
        if cancel.is_set():
            raise SyncCancelled()
        name, _, _, key = songs[i]
        progress["current"] = name
        if key not in _cache:
            _cache[key] = _rhythm(key[0])
        progress["done"] += 1

    with ThreadPoolExecutor(max(2, min(6, (os.cpu_count() or 4) // 2))) as pool:
        list(pool.map(hear, needed))

    group = list(range(len(songs)))

    def head(i: int) -> int:
        while group[i] != i:
            i = group[i]
        return i

    for i, j, gap, named in pairs:
        if cancel.is_set():
            raise SyncCancelled()
        if head(i) == head(j):
            continue
        a, b = _cache.get(songs[i][3]), _cache.get(songs[j][3])
        if a and b and likeness(a, b, gap + 2) >= SAME_SOUND:
            group[head(j)] = head(i)
    found: Dict[int, List[str]] = {}
    for i, song in enumerate(songs):
        found.setdefault(head(i), []).append(song[0])
    return [names for names in found.values() if len(names) > 1]


def _same_middle(a: str, b: str, size: int) -> bool:
    """Whether two files of one size hold the same sound. Their titles, at the start, may differ."""
    parts = []
    for path in (a, b):
        try:
            with open(path, "rb") as f:
                f.seek(size // 2)
                parts.append(f.read(65536))
        except OSError:
            return False
    return len(parts[0]) == 65536 and parts[0] == parts[1]  # A few bytes prove nothing.


def on_drive(drive: str, our_folder: Optional[str]) -> Callable[[str], Optional[str]]:
    """A function that finds a song of the library on the drive, leaving out our_folder if given.

    Goes by name and length only, so nothing has to be listened to: a song it misses is just copied.
    """
    ours = _fold(safe_name(our_folder, "Mazekty", 80)) if our_folder is not None else None
    is_video = lambda name: name.lower().endswith(VIDEO_EXTS)
    songs = []
    for rel, size, modified in _songs(drive, our_folder is None, MEDIA_EXTS):
        top = rel.split(os.sep)[0]
        if _fold(top) == ours:
            continue
        path = os.path.join(drive, rel)
        info = track_info(path, size, modified)
        name = os.path.basename(rel)
        if os.path.isfile(os.path.join(drive, top, MANIFEST_NAME)):
            name = re.sub(r"^\d{2,} - ", "", name)  # Synced playlists number their songs.
        songs.append((path, _fold(name), size, modified, info["duration"], identity(os.path.splitext(name)[0], info["artist"]), is_video(name)))

    def find_song(src: str) -> Optional[str]:
        try:
            stat = os.stat(src)
        except OSError:
            return None
        name = os.path.basename(src)
        info = track_info(src, stat.st_size, stat.st_mtime)
        song = identity(os.path.splitext(name)[0], info["artist"])
        for path, other, size, modified, duration, their, video in songs:
            if video != is_video(name):  # A song does not stand in for its video.
                continue
            if size == stat.st_size and (
                other == _fold(name) or abs(modified - stat.st_mtime) <= MTIME_TOLERANCE and _same_middle(path, src, size)
            ):
                return path  # The second is a copy of which only one was renamed.
            if info["duration"] and duration and same_song(song, their, info["duration"], duration):
                return path
        return None

    return find_song
