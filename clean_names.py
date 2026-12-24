"""
Gives the songs that are already here the clean names that new downloads get.

Works on the library and on a flash drive alike. The song's own title and singer, which car stereos
show instead of the file name, are changed with it. What everything was called before is kept in a
record, so all of it can be put back.
"""

import json
import os
import re
import shutil
import threading
from typing import Any, Dict, List, NamedTuple, Optional, Tuple

from mutagen.id3 import ID3, TIT2, TPE1
from yt_dlp.utils import sanitize_filename

from library_files import _VERSION_SUFFIX, LibraryError, MEDIA_EXTS, _artist_of, _open_tags, _text_tag, find_parents, rename_to, track_info
from mood_sort import _load_record as _load_moods, _save_record as _save_moods, _songs
from song_names import SongName, _split, clean_name
from usb_sync import PART_SUFFIX, _candidates, _fold

RECORD_NAME = ".mazekty-names.json"  # on a drive; the library's is kept with the settings
_NUMBER = re.compile(r"^\d{1,3}\s*[-.]\s+(?=\S)")  # "01 - Song" keeps its place in an album


class _Song(NamedTuple):
    rel: str
    stem: str
    ext: str
    artist: str


def _proposal(stem: str, style: str, artist: str) -> str:
    """The clean file name, without its ending."""
    base = stem
    while (version := _VERSION_SUFFIX.search(base)) and version.start():
        base = base[:version.start()]
    number = _NUMBER.match(base)
    number = number.group(0) if number else ""
    # The singer in an old file is often just the channel, so it is only used to tell which half is the singer.
    name = clean_name(base[len(number):], style, uploader=artist).full[:150].strip(" .")
    return sanitize_filename(number + name) + stem[len(base):] if name else stem


# ---------------------------------------------------------------- record

def _load(record: str) -> List[Dict[str, str]]:
    """[{"new": name now, "old": name before, "title": ..., "artist": ...}]"""
    keys = ("new", "old", "title", "artist")
    try:
        with open(record, "r", encoding="utf-8") as f:
            songs = json.load(f)["songs"]
        found = [{k: s[k] for k in keys} for s in songs if all(isinstance(s[k], str) for k in keys)]
    except (OSError, ValueError, KeyError, TypeError):
        return []
    # A drive may come from anywhere: only names of songs, never places.
    plain = lambda name: name.lower().endswith(MEDIA_EXTS) and not re.search(r'[<>:"/\\|?*\x00-\x1f]', name)
    return [s for s in found if plain(s["new"]) and plain(s["old"])]


def _save(record: str, songs: List[Dict[str, str]]) -> None:
    if not songs:
        if os.path.exists(record):
            os.remove(record)
        return
    with open(record + PART_SUFFIX, "w", encoding="utf-8") as f:
        json.dump({"version": 1, "songs": songs}, f, ensure_ascii=False)
        f.flush()
        os.fsync(f.fileno())
    os.replace(record + PART_SUFFIX, record)


# ---------------------------------------------------------------- the title and singer inside a file

class _NoRoom(Exception):
    pass


def _in_place(info) -> int:
    """Keeps the file's size: nothing after the tags moves, and a sync still knows the file."""
    if info.padding < 0:
        raise _NoRoom()
    return info.padding


def _write(path: str, title: str, artist: str, padding=None) -> None:
    if path.lower().endswith(".mp3"):
        tags = ID3(path, translate=False)
        for frame, text in ((TIT2, title), (TPE1, artist)):
            old = tags.get(frame.__name__)
            tags.delall(frame.__name__)
            if text:
                tags.add(frame(encoding=old.encoding if old and old.encoding else 1, text=text))
        tags.save(path, v2_version=tags.version[1] if tags.version[1] in (3, 4) else 3, padding=padding)
        return
    audio = _open_tags(path)
    if audio is None or audio.tags is None:
        return
    if hasattr(audio.tags, "getall"):  # WAV
        audio.tags.setall("TIT2", [TIT2(encoding=1, text=title)] if title else [])
        audio.tags.setall("TPE1", [TPE1(encoding=1, text=artist)] if artist else [])
    else:
        mp4 = path.lower().endswith((".m4a", ".m4r", ".mp4"))
        for key, text in (("\xa9nam" if mp4 else "title", title), ("\xa9ART" if mp4 else "artist", artist)):
            if text:
                audio.tags[key] = [text]
            elif key in audio.tags:
                del audio.tags[key]
    audio.save(padding=padding) if padding else audio.save()


def _retag(path: str, title: str, artist: str) -> None:
    """Changes what players show. A file that has no title inside, or cannot be read, stays as it is."""
    before = os.stat(path)
    try:
        try:
            _write(path, title, artist, _in_place)
        except _NoRoom:
            # Making room moves the whole song, so that is done on a copy: a pulled drive must not break it.
            copy = path + PART_SUFFIX
            try:
                shutil.copyfile(path, copy)
                os.replace(copy, _with_room(copy, path, title, artist))
            finally:
                if os.path.exists(copy):
                    os.remove(copy)
    except Exception as e:  # The name is what matters.
        print(f"Could not change the title inside {os.path.basename(path)}: {e!r}")
    finally:
        os.utime(path, ns=(before.st_atime_ns, before.st_mtime_ns))  # "Newest first" stays true.


def _with_room(copy: str, path: str, title: str, artist: str) -> str:
    ending = os.path.splitext(path)[1]
    named = copy + ending
    os.rename(copy, named)
    try:
        _write(named, title, artist)
    finally:
        os.rename(named, copy)
    return path


def _inside(path: str) -> Tuple[str, str]:
    audio = _open_tags(path)
    return _text_tag(audio, "TIT2", "\xa9nam", "title"), _artist_of(audio)


# ---------------------------------------------------------------- names

def _all(root: str, deep: bool) -> List[_Song]:
    """Every song and video, without edited versions of another one: those follow it."""
    if deep:
        found = list(_songs(root, exts=MEDIA_EXTS))
    else:
        found = [(e.name, e.stat().st_size, e.stat().st_mtime) for e in os.scandir(root)
                 if e.is_file() and e.name.lower().endswith(MEDIA_EXTS) and not e.name.startswith(".")]
    folders: Dict[str, List[str]] = {}
    for rel, *_ in found:
        folders.setdefault(os.path.dirname(rel), []).append(os.path.basename(rel))
    versions = {os.path.join(folder, v) for folder, names in folders.items() for v in find_parents(names)}
    return [
        _Song(rel, *os.path.splitext(os.path.basename(rel)), track_info(os.path.join(root, rel), size, modified)["artist"])
        for rel, size, modified in found if rel not in versions
    ]


def preview(root: str, record: str, style: str, deep: bool) -> Dict[str, Any]:
    """What would be renamed. Changes nothing. deep looks inside folders, for a drive."""
    songs = _all(root, deep)
    known = {_fold(s["new"]): s for s in _load(record)}
    taken = {_fold(s.rel) for s in songs}
    result = []
    for song in songs:
        stem, artist = song.stem, song.artist
        before = known.get(_fold(stem + song.ext))
        if before:
            # Cleaned earlier in the other language: the full name still has this one.
            original = os.path.splitext(before["old"])[0]
            if stem in (_proposal(original, s, before["artist"]) for s in ("latin", "arabic") if s != style):
                stem, artist = original, before["artist"]
        new = _proposal(stem, style, artist)
        if new == song.stem:
            continue
        folder = os.path.dirname(song.rel)
        free = next(c for c in _candidates(new + song.ext)
                    if _fold(os.path.join(folder, c)) not in taken or _fold(c) == _fold(song.stem + song.ext))
        taken.add(_fold(os.path.join(folder, free)))
        result.append({"path": song.rel, "old": song.stem, "new": os.path.splitext(free)[0]})
    synced = sum(1 for _ in _songs(root, True, MEDIA_EXTS)) - sum(1 for _ in _songs(root, exts=MEDIA_EXTS)) if deep else 0
    return {
        "songs": sorted(result, key=lambda s: s["new"].casefold()), "total": len(songs), "synced": synced,
        "can_undo": sum(_fold(s.stem + s.ext) in known for s in songs),
    }


def _follow(root: str, moved: Dict[str, str], deep: bool) -> None:
    """Tells the playlists in the folder, and the record of the mood folders, the new names."""
    if not moved:
        return
    if deep:
        moods = _load_moods(root)
        places = {moved.get(now, now): os.path.join(os.path.dirname(old), os.path.basename(moved[now])) if now in moved else old
                  for now, old in moods["songs"].items()}
        if places != moods["songs"]:
            _save_moods(root, {**moods, "songs": places})
    now_at = {os.path.normcase(old): new for old, new in moved.items()}
    for rel, *_ in _songs(root, True, (".m3u", ".m3u8")) if deep else [(n,) for n in os.listdir(root) if n.lower().endswith((".m3u", ".m3u8"))]:
        path, folder = os.path.join(root, rel), os.path.dirname(rel)
        try:
            with open(path, "r", encoding="utf-8", newline="") as f:
                lines = f.read().split("\n")
            fixed = []
            for line in lines:
                place = os.path.normpath(os.path.join(folder, line.strip().replace("/", os.sep)))
                new = now_at.get(os.path.normcase(place)) if line.strip() and not line.startswith("#") else None
                end = "\r" if line.endswith("\r") else ""
                fixed.append(os.path.relpath(new, folder or ".").replace(os.sep, "/") + end if new else line)
            if fixed != lines:
                with open(path + PART_SUFFIX, "w", encoding="utf-8", newline="") as f:
                    f.write("\n".join(fixed))
                os.replace(path + PART_SUFFIX, path)
        except (OSError, ValueError):  # A list in another encoding is left alone.
            continue


def _change(
    root: str, deep: bool, work: List[Tuple[str, str, Optional[Tuple[str, str]]]],
    progress: Dict[str, Any], cancel: threading.Event,
) -> Dict[str, Any]:
    """work: (place, name without its ending, (title, singer) or None to take them from the name)."""
    result: Dict[str, Any] = {"renamed": {}, "failed": [], "cancelled": False}
    progress.update(total=len(work), done=0, current="")
    for rel, stem, inside in work:
        if cancel.is_set():
            result["cancelled"] = True
            break
        folder, name = os.path.split(rel)
        place, ext = os.path.join(root, folder), os.path.splitext(name)[1]
        progress["current"] = name
        try:
            there = {_fold(n) for n in os.listdir(place)} - {_fold(name)}
            free = os.path.splitext(next(c for c in _candidates(stem + ext) if _fold(c) not in there))[0]
            renames = rename_to(place, name, free)
            path = os.path.join(place, free + ext)
            if inside is None:
                number = _NUMBER.match(stem)
                song: SongName = _split(stem[number.end():] if number else stem)
                title, artist = _inside(path)
                if title:  # A song that carries no title is shown by its file name anyway.
                    _retag(path, song.title, song.artist or artist)
            else:
                _retag(path, *inside)
        except (OSError, LibraryError) as e:
            if not os.path.isdir(root):
                break
            result["failed"].append({"name": name, "error": str(e) if isinstance(e, LibraryError) else e.strerror or str(e)})
        else:
            result["renamed"].update({os.path.join(folder, a): os.path.join(folder, b) for a, b in renames.items()})
        progress["done"] += 1
    if not os.path.isdir(root):
        raise LibraryError("انقطع الاتصال بالفلاشة. وصّلها وجرّب تاني، واللي اتغيّر تقدر ترجّعه.")
    _follow(root, result["renamed"], deep)
    return result


def apply(
    root: str, record: str, names: Dict[str, str], deep: bool, progress: Dict[str, Any], cancel: threading.Event,
) -> Dict[str, Any]:
    """Renames each song (its place -> the name to give it, without the ending)."""
    there = {s.rel: s for s in _all(root, deep)}
    known = {_fold(s["new"]): s for s in _load(record)}
    work = []
    for rel, new in names.items():
        stem = sanitize_filename(re.sub(r"\s+", " ", new or "").strip())[:150].strip(" .")
        if rel in there and stem and stem != there[rel].stem:
            work.append((rel, stem, None))
    # Recorded before the first change, so a pulled drive can still be put back.
    entries = {}
    for rel, stem, _ in work:
        name = os.path.basename(rel)
        title, artist = _inside(os.path.join(root, rel))
        entries[rel] = known.pop(_fold(name), None) or {"old": name, "title": title, "artist": artist}
        entries[rel] = {**entries[rel], "new": stem + there[rel].ext}
    kept = list(known.values())
    _save(record, kept + list(entries.values()) + [{**e, "new": os.path.basename(rel)} for rel, e in entries.items() if e["old"] != os.path.basename(rel)])
    result: Dict[str, Any] = {"renamed": {}}
    try:
        result = _change(root, deep, work, progress, cancel)
    finally:
        if os.path.isdir(root) and "failed" in result:
            for rel, entry in entries.items():
                entry["new"] = os.path.basename(result["renamed"].get(rel, rel))
            _save(record, kept + [e for e in entries.values() if e["new"] != e["old"]])
    return result


def undo(root: str, record: str, deep: bool, progress: Dict[str, Any], cancel: threading.Event) -> Dict[str, Any]:
    """Gives every song the name, title and singer it had before."""
    left = _load(record)
    work, done = [], {}
    for song in _all(root, deep):
        entry = next((s for s in left if _fold(s["new"]) == _fold(song.stem + song.ext)), None)
        if entry:
            left.remove(entry)
            done[song.rel] = entry
            work.append((song.rel, os.path.splitext(entry["old"])[0], (entry["title"], entry["artist"])))
    result = _change(root, deep, work, progress, cancel)
    _save(record, left + [e for rel, e in done.items() if rel not in result["renamed"]])
    return {**result, "undone": True}
