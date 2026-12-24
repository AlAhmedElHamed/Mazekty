"""Library file operations: grouping edited versions, renaming and deleting."""

import base64
import os
import re
from functools import lru_cache
from typing import Any, Dict, List, Optional, Tuple

try:
    import mutagen
    from mutagen.flac import Picture
except ImportError:
    mutagen = None

AUDIO_EXTS = (".mp3", ".m4a", ".flac", ".wav", ".m4r", ".aac")
VIDEO_EXTS = (".mp4",)
MEDIA_EXTS = AUDIO_EXTS + VIDEO_EXTS

# The endings the studio and video tools add to the name of the file they edit.
_VERSION_SUFFIX = re.compile(
    r"(?:_boosted|_karaoke_inst|_pitch_[+-]\d+\.\d_speed_\d+\.\dx|_8D_spatial"
    r"|_eq_[a-z0-9]+(?:_[a-z0-9]+)*?|_clean_silence|_denoised|_ringtone|_trimmed"
    r"|_studio_enhanced|_converted|_stems_(?:vocals|instruments|bass|drums)|_\d+p_lite)$"
)


class LibraryError(Exception):
    """A problem to show to the user as it is."""


def _kind(name: str) -> str:
    return "video" if name.lower().endswith(".mp4") else "audio"


def find_parents(names: List[str]) -> Dict[str, str]:
    """Maps each edited version to its original, when the original is in the list."""
    originals = {}
    for name in names:
        stem = os.path.splitext(name)[0]
        originals.setdefault((_kind(name), stem), name)

    parents = {}
    for name in names:
        stem = os.path.splitext(name)[0]
        parent = None
        while True:
            m = _VERSION_SUFFIX.search(stem)
            if not m or m.start() == 0:
                break
            stem = stem[:m.start()]
            parent = originals.get((_kind(name), stem), parent)
        if parent:
            parents[name] = parent
    return parents


def _open_tags(path: str):
    try:
        return mutagen.File(path) if mutagen else None
    except Exception:  # A damaged file still has to show up in the library.
        return None


def _cover_of(audio) -> Optional[Tuple[bytes, str]]:
    """The front cover stored in an opened file, as (bytes, mime type)."""
    tags = getattr(audio, "tags", None)
    pictures = list(getattr(audio, "pictures", None) or [])  # FLAC
    if tags is not None:
        if hasattr(tags, "getall"):  # ID3, in MP3 and WAV
            pictures += tags.getall("APIC")
        elif tags.get("covr"):  # MP4 and M4A
            data = bytes(tags["covr"][0])
            return data, "image/png" if data[:4] == b"\x89PNG" else "image/jpeg"
        elif tags.get("metadata_block_picture"):
            pictures += [Picture(base64.b64decode(b)) for b in tags["metadata_block_picture"]]
    pictures = [p for p in pictures if p.data]
    if not pictures:
        return None
    best = next((p for p in pictures if p.type == 3), pictures[0])
    mime = best.mime if best.mime in ("image/jpeg", "image/png", "image/webp", "image/gif") else "image/jpeg"
    return best.data, mime


def _text_tag(audio, *keys: str) -> str:
    tags = getattr(audio, "tags", None)
    if tags is None:
        return ""
    for key in keys:
        try:
            value = tags.get(key)
        except (KeyError, ValueError):
            continue
        if value:
            return str(value[0] if isinstance(value, list) else value).strip()
    return ""


def _artist_of(audio) -> str:
    return _text_tag(audio, "TPE1", "\xa9ART", "artist")


# Size and time are part of the key, so an edited file is read again.
@lru_cache(maxsize=5000)
def track_info(path: str, size: int, modified: float) -> Dict[str, Any]:
    audio = _open_tags(path)
    if audio is None:
        return {"artist": "", "title": "", "duration": 0, "has_cover": False}
    return {
        "artist": _artist_of(audio),
        "title": _text_tag(audio, "TIT2", "\xa9nam", "title"),
        "duration": round(getattr(audio.info, "length", 0) or 0),
        "has_cover": _cover_of(audio) is not None,
    }


def read_cover(path: str) -> Optional[Tuple[bytes, str]]:
    return _cover_of(_open_tags(path))


def list_media(folder: str) -> List[Dict[str, Any]]:
    files = []
    for entry in os.scandir(folder):
        if entry.is_file() and entry.name.lower().endswith(MEDIA_EXTS):
            stat = entry.stat()
            files.append({
                "name": entry.name,
                "size_mb": round(stat.st_size / (1024 * 1024), 2),
                "modified": stat.st_mtime,
                "is_video": entry.name.lower().endswith(".mp4"),
                "is_ringtone": entry.name.lower().endswith(".m4r"),
                **track_info(entry.path, stat.st_size, stat.st_mtime),
            })
    files.sort(key=lambda f: f["modified"], reverse=True)
    parents = find_parents([f["name"] for f in files])
    for f in files:
        f["parent"] = parents.get(f["name"])
    return files


def _media_path(folder: str, name: str) -> str:
    if not name or os.path.basename(name) != name or not name.lower().endswith(MEDIA_EXTS):
        raise LibraryError("اسم الملف غير صالح")
    path = os.path.join(folder, name)
    if not os.path.isfile(path):
        raise LibraryError("الملف غير موجود")
    return path


def rename_media(folder: str, name: str, new_title: str) -> Dict[str, str]:
    """Renames a file, its edited versions and its lyrics. Returns {old name: new name}."""
    _media_path(folder, name)
    stem, ext = os.path.splitext(name)
    title = re.sub(r"\s+", " ", new_title or "").strip()
    if title.lower().endswith(ext.lower()):
        title = title[:-len(ext)]
    title = title.strip().rstrip(". ")
    if not title or len(title) > 180 or re.search(r'[<>:"/\\|?*\x00-\x1f]', title):
        raise LibraryError('الاسم فاضي أو طويل أو فيه رمز ممنوع مثل / \\ : * ? "')
    if re.fullmatch(r"(?i)con|prn|aux|nul|com\d|lpt\d", title.split(".")[0]):
        raise LibraryError("الاسم ده محجوز في ويندوز، اختار اسم تاني")
    return rename_to(folder, name, title)


def rename_to(folder: str, name: str, title: str) -> Dict[str, str]:
    """rename_media for a title that is known to be a good file name."""
    stem = os.path.splitext(name)[0]
    if title == stem:
        return {}

    listed = [e.name for e in os.scandir(folder) if e.is_file()]
    media = [n for n in listed if n.lower().endswith(MEDIA_EXTS)]
    versions = [n for n, parent in find_parents(media).items() if parent == name]
    renames = {n: title + n[len(stem):] for n in [name] + versions}
    # Lyrics belong to the title, so they move only when no other file still uses it.
    if f"{stem}.lrc" in listed and not any(
        os.path.splitext(n)[0] == stem and n not in renames for n in media
    ):
        renames[f"{stem}.lrc"] = f"{title}.lrc"

    moving = {n.casefold() for n in renames}
    taken = {n.casefold() for n in listed} - moving
    clash = next((new for new in renames.values() if new.casefold() in taken), None)
    if clash:
        raise LibraryError(f"فيه ملف بنفس الاسم: {clash}")

    done = []
    try:
        for old, new in renames.items():
            os.rename(os.path.join(folder, old), os.path.join(folder, new))
            done.append((old, new))
    except OSError as e:
        for old, new in reversed(done):
            os.rename(os.path.join(folder, new), os.path.join(folder, old))
        raise LibraryError("مقدرتش أغيّر الاسم. لو الملف مفتوح في برنامج تاني اقفله وجرّب.") from e
    return renames


def _has_trash(path: str) -> bool:
    """Windows deletes for good, without asking, on removable and network drives."""
    if os.name != "nt":
        return True
    import ctypes
    root = os.path.splitdrive(os.path.abspath(path))[0] + "\\"
    removable, remote = 2, 4
    return ctypes.windll.kernel32.GetDriveTypeW(root) not in (removable, remote)


def trash_media(folder: str, name: str) -> None:
    """Moves a file to the system's recycle bin. Never deletes permanently."""
    path = _media_path(folder, name)
    if not _has_trash(path):
        raise LibraryError("المجلد ده على فلاشة أو شبكة ومالهوش سلة محذوفات. امسح الملف من المجلد نفسه.")
    try:
        from send2trash import send2trash
    except ImportError as e:
        raise LibraryError("مكتبة سلة المحذوفات (send2trash) مش متسطبة") from e
    try:
        send2trash(os.path.normpath(path))
    except Exception as e:
        raise LibraryError("مقدرتش أنقل الملف لسلة المحذوفات. لو مفتوح في برنامج تاني اقفله وجرّب.") from e
    if os.path.exists(path):
        raise LibraryError("الملف لسه في مكانه، ما اتنقلش لسلة المحذوفات")
