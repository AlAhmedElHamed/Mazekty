"""
Mazekty USB sync engine.

Keeps one or more playlists (and optionally the whole library) in sync with a USB flash drive:

    <drive>/<root>/<Playlist>/01 - Song.mp3
    <drive>/<root>/<Playlist>/<Playlist>.m3u
    <drive>/<root>/.mazekty-sync.json      <- what Mazekty put on this drive

The manifest is what makes this a sync rather than a copy: a reordered or renamed playlist
renames files on the drive instead of copying them again, and only files recorded in it are ever
deleted. It lives on a removable drive, so its contents are validated before use.
"""

import errno
import json
import os
import re
import shutil
import threading
import unicodedata
from dataclasses import dataclass, field
from typing import Any, Callable, Dict, List, Optional, Set, Tuple

MANIFEST_NAME = ".mazekty-sync.json"
PART_SUFFIX = ".mazekty-part"
LIBRARY_ID = "__library__"
COPY_CHUNK = 4 * 1024 * 1024
MTIME_TOLERANCE = 2.0  # FAT32 stores timestamps in 2 second steps
_WINDOWS_RESERVED = re.compile(r"^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$", re.IGNORECASE)


class SyncError(Exception):
    """A sync that cannot start or continue. The message is shown to the user."""


class SyncCancelled(Exception):
    pass


@dataclass
class Source:
    """A playlist (or the library) to sync. files holds (track key, absolute path) in play order."""
    id: str
    name: str
    files: List[Tuple[str, str]]


@dataclass
class _Item:
    key: str
    src: str
    dest: str
    size: int
    mtime: float
    action: str  # keep | move | copy
    move_from: str = ""

    def entry(self) -> Dict[str, Any]:
        return {"src": self.key, "size": self.size, "mtime": self.mtime}


@dataclass
class _SourcePlan:
    source: Source
    folder: str
    old_folder: str
    old_m3u: str
    items: List[_Item] = field(default_factory=list)
    order: List[str] = field(default_factory=list)
    deletes: List[Tuple[str, int]] = field(default_factory=list)
    leftovers: Dict[str, Dict[str, Any]] = field(default_factory=dict)
    missing: List[str] = field(default_factory=list)
    replaces_id: str = ""
    elsewhere: List[str] = field(default_factory=list)  # M3U lines of songs found outside our folder


@dataclass
class Plan:
    root: str
    root_name: str
    source_dir: str
    create_m3u: bool
    manifest: Dict[str, Any]
    sources: List[_SourcePlan]
    free_bytes: int
    orphans: List[str]

    def _items(self, action: str) -> List[_Item]:
        return [i for s in self.sources for i in s.items if i.action == action]

    @property
    def copy_bytes(self) -> int:
        return sum(i.size for i in self._items("copy"))

    @property
    def delete_names(self) -> List[str]:
        return [os.path.join(s.old_folder, n) for s in self.sources for n, _ in s.deletes]

    @property
    def delete_bytes(self) -> int:
        return sum(size for s in self.sources for _, size in s.deletes)

    @property
    def fits(self) -> bool:
        return self.copy_bytes <= self.free_bytes + self.delete_bytes

    def summary(self) -> Dict[str, Any]:
        return {
            "dest_dir": self.root,
            "copy": len(self._items("copy")),
            "move": len(self._items("move")),
            "keep": len(self._items("keep")),
            "delete": len(self.delete_names),
            "elsewhere": sum(len(s.elsewhere) for s in self.sources),
            "delete_names": self.delete_names[:200],
            "missing": [m for s in self.sources for m in s.missing],
            "orphans": self.orphans,
            "copy_bytes": self.copy_bytes,
            "delete_bytes": self.delete_bytes,
            "free_bytes": self.free_bytes,
            "fits": self.fits,
        }


def safe_name(name: str, fallback: str = "track", max_len: int = 200) -> str:
    """A file or folder name that FAT32/exFAT and car stereos accept."""
    cleaned = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", name or "").strip(" .")
    if len(cleaned) > max_len:
        stem, ext = os.path.splitext(cleaned)
        ext = ext if len(ext) <= 10 else ""
        cleaned = stem[: max_len - len(ext)].rstrip(" .") + ext
    if _WINDOWS_RESERVED.match(cleaned):
        cleaned = f"_{cleaned}"
    return cleaned or fallback


def _fold(name: str) -> str:
    """Drives compare names without case, and macOS may hand them back decomposed."""
    return unicodedata.normalize("NFC", name).casefold()


def _is_plain_name(name: Any) -> bool:
    return isinstance(name, str) and bool(name) and name not in (".", "..") and safe_name(name, "") == name


def _candidates(name: str):
    yield name
    stem, ext = os.path.splitext(name)
    n = 2
    while True:
        yield f"{stem} ({n}){ext}"
        n += 1


def _load_manifest(root: str) -> Dict[str, Any]:
    empty: Dict[str, Any] = {"version": 1, "playlists": {}}
    try:
        with open(os.path.join(root, MANIFEST_NAME), "r", encoding="utf-8") as f:
            raw = json.load(f)
        playlists = raw["playlists"].items()
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return empty

    for pid, pl in playlists:
        if not isinstance(pl, dict):
            continue
        folder = pl.get("folder", "")
        if pid == LIBRARY_ID:
            folder = ""
        elif not _is_plain_name(folder):
            continue
        files = {}
        raw_files = pl.get("files")
        for name, e in (raw_files.items() if isinstance(raw_files, dict) else ()):
            if (
                _is_plain_name(name)
                and isinstance(e, dict)
                and isinstance(e.get("src"), str)
                and isinstance(e.get("size"), int)
                and isinstance(e.get("mtime"), (int, float))
            ):
                files[name] = {"src": e["src"], "size": e["size"], "mtime": e["mtime"]}
        m3u = pl.get("m3u", "")
        empty["playlists"][pid] = {
            "name": str(pl.get("name", folder)),
            "folder": folder,
            "source_dir": str(pl.get("source_dir", "")),
            "m3u": m3u if _is_plain_name(m3u) and m3u.lower().endswith(".m3u") else "",
            "files": files,
        }
    return empty


def _save_manifest(root: str, manifest: Dict[str, Any]) -> None:
    path = os.path.join(root, MANIFEST_NAME)
    tmp = path + PART_SUFFIX
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)


def _list_sizes(folder: str) -> Dict[str, int]:
    """Folded file name -> size, for one folder on the drive."""
    try:
        with os.scandir(folder) as it:
            return {_fold(e.name): e.stat().st_size for e in it if e.is_file()}
    except FileNotFoundError:
        return {}


def _same_file(entry: Dict[str, Any], key: str, size: int, mtime: float) -> bool:
    return entry["src"] == key and entry["size"] == size and abs(entry["mtime"] - mtime) <= MTIME_TOLERANCE


def _pick_folder(source: Source, playlists: Dict[str, Any], known_ids: Set[str], taken: Set[str]) -> Tuple[str, str]:
    """Returns (folder, id of a no longer existing playlist whose folder is being continued)."""
    if source.id == LIBRARY_ID:
        return "", ""
    prev = playlists.get(source.id)
    if prev and prev["name"] == source.name and _fold(prev["folder"]) not in taken:
        return prev["folder"], ""
    owners = {_fold(p["folder"]): pid for pid, p in playlists.items() if pid not in (LIBRARY_ID, source.id)}
    for folder in _candidates(safe_name(source.name, "Playlist", 80)):
        folded = _fold(folder)
        owner = owners.get(folded)
        if folded in taken or (owner and (prev or owner in known_ids)):
            continue
        return folder, owner or ""
    raise AssertionError("unreachable")


def _plan_source(
    source: Source,
    folder: str,
    replaces_id: str,
    root: str,
    playlists: Dict[str, Any],
    source_dir: str,
    mirror: bool,
    number_files: bool,
    elsewhere: Optional[Callable[[str], Optional[str]]],
) -> _SourcePlan:
    prev = playlists.get(source.id) or playlists.get(replaces_id) or {}
    old_folder = prev.get("folder", folder)
    prev_files: Dict[str, Dict[str, Any]] = prev.get("files", {})
    same_folder = _fold(old_folder) == _fold(folder)

    old_disk = _list_sizes(os.path.join(root, old_folder))
    disk = old_disk if same_folder else _list_sizes(os.path.join(root, folder))
    # Only what is still on the drive exactly as Mazekty wrote it counts as ours.
    ours = {n: e for n, e in prev_files.items() if old_disk.get(_fold(n)) == e["size"]}
    tracked = {_fold(n): n for n in prev_files} if same_folder else {}

    plan = _SourcePlan(source, folder, old_folder, prev.get("m3u", ""), replaces_id=replaces_id)
    claimed: Set[str] = set()
    protected: Set[str] = set()
    used: Set[str] = set()
    placed: Dict[str, str] = {}
    width = max(2, len(str(len(source.files))))

    for key, src in source.files:
        if key in placed:  # listed twice: one file on the drive, two lines in the M3U
            plan.order.append(placed[key])
            continue
        try:
            st = os.stat(src)
            size, mtime, on_pc = st.st_size, st.st_mtime, True
        except OSError:
            # Gone from this PC but still in the playlist: keep the copy that is on the drive.
            old = next((e for e in ours.values() if e["src"] == key), None)
            if not old:
                plan.missing.append(key)
                continue
            size, mtime, on_pc = old["size"], old["mtime"], False

        base = safe_name(os.path.basename(src))
        if number_files:
            prefix = f"{len(placed) + 1:0{width}d} - "
            base = base if base.startswith(prefix) else prefix + base

        dest = next(
            c for c in _candidates(base)
            if _fold(c) not in used
            and (_fold(c) not in disk or _fold(c) in tracked or disk[_fold(c)] == size)
        )
        existing = tracked.get(_fold(dest))
        on_disk = _fold(dest) in disk
        item = _Item(key, src, dest, size, mtime, "copy")

        if existing in ours and _same_file(ours[existing], key, size, mtime):
            item.action = "keep"
            item.dest = existing
            claimed.add(existing)
        elif on_disk and not existing:
            item.action = "keep"  # same name and size, e.g. copied by an older Mazekty version
        else:
            # Also under another name, when the song was renamed on this PC.
            renamed = lambda e: not os.path.exists(os.path.join(os.path.dirname(src), e["src"]))
            movable = next(
                (n for n, e in ours.items() if n not in claimed and _same_file(e, key, size, mtime)), None
            ) or next(
                (n for n, e in ours.items() if n not in claimed and on_pc and _same_file(e, e["src"], size, mtime) and renamed(e)), None
            )
            if movable and not on_disk:
                item.action = "move"
                item.move_from = movable
                claimed.add(movable)
            elif not on_pc:
                protected.update(n for n, e in ours.items() if e["src"] == key)
                plan.missing.append(key)
                continue

        if item.action == "copy" and not on_disk and elsewhere and (found := elsewhere(src)):
            line = os.path.relpath(found, os.path.join(root, folder)).replace(os.sep, "/")
            placed[key] = line
            plan.elsewhere.append(line)
            plan.order.append(line)
            continue
        used.add(_fold(item.dest))
        placed[key] = item.dest
        plan.items.append(item)
        plan.order.append(item.dest)

    # A library read from another download folder says nothing about what was removed.
    can_delete = mirror and not (
        source.id == LIBRARY_ID and prev.get("source_dir") and prev["source_dir"] != source_dir
    )
    for name, entry in ours.items():
        if name in claimed or (same_folder and _fold(name) in used):
            continue
        if can_delete and name not in protected:
            plan.deletes.append((name, entry["size"]))
        elif same_folder:
            plan.leftovers[name] = entry
    return plan


def build_plan(
    drive_path: str,
    root_name: str,
    sources: List[Source],
    known_ids: Set[str],
    source_dir: str,
    mirror: bool = True,
    create_m3u: bool = True,
    number_files: bool = True,
    elsewhere: Optional[Callable[[str], Optional[str]]] = None,
) -> Plan:
    """Works out what a sync would do. Reads the drive, changes nothing.

    elsewhere tells where on the drive, outside our folder, a song already is. Such a song is not
    copied again; the M3U points at it.
    """
    if not drive_path or not os.path.isdir(drive_path):
        raise SyncError("مسار الفلاشة غير موجود أو غير متصل")
    root_name = safe_name(root_name or "Mazekty", "Mazekty", 80)
    root = os.path.join(os.path.abspath(drive_path), root_name)

    real_root = os.path.normcase(os.path.realpath(root))
    real_src = os.path.normcase(os.path.realpath(source_dir))
    if real_src == real_root or real_src.startswith(real_root.rstrip(os.sep) + os.sep):
        raise SyncError("مجلد التحميل نفسه موجود داخل مجلد المزامنة. اختر فلاشة أو اسم مجلد مختلفاً.")

    manifest = _load_manifest(root)
    playlists = manifest["playlists"]
    taken: Set[str] = set()
    plans: List[_SourcePlan] = []
    for source in sources:
        folder, replaces_id = _pick_folder(source, playlists, known_ids, taken)
        if source.id != LIBRARY_ID:
            taken.add(_fold(folder))
        plans.append(
            _plan_source(source, folder, replaces_id, root, playlists, source_dir, mirror, number_files, elsewhere)
        )

    replaced = {p.replaces_id for p in plans}
    orphans = [
        p["name"] for pid, p in playlists.items()
        if pid != LIBRARY_ID and pid not in known_ids and pid not in replaced
    ]
    free = shutil.disk_usage(drive_path).free
    return Plan(root, root_name, source_dir, create_m3u, manifest, plans, free, orphans)


def _copy_file(src: str, dest: str, on_bytes: Callable[[int], None], cancel: threading.Event) -> None:
    """Copies through a temporary name, so a pulled drive never leaves a half song that looks whole."""
    tmp = dest + PART_SUFFIX
    try:
        with open(src, "rb") as fin, open(tmp, "wb") as fout:
            while chunk := fin.read(COPY_CHUNK):
                if cancel.is_set():
                    raise SyncCancelled()
                fout.write(chunk)
                on_bytes(len(chunk))
            fout.flush()
            os.fsync(fout.fileno())
        try:
            shutil.copystat(src, tmp)
        except OSError:
            pass
        os.replace(tmp, dest)
    except BaseException:
        try:
            os.remove(tmp)
        except OSError:
            pass
        raise


def _remove_if_present(path: str) -> None:
    try:
        os.remove(path)
    except FileNotFoundError:
        pass


def execute_plan(
    plan: Plan,
    progress: Optional[Dict[str, Any]] = None,
    cancel: Optional[threading.Event] = None,
) -> Dict[str, Any]:
    """Applies a plan. progress is updated in place so another thread can read it."""
    progress = progress if progress is not None else {}
    cancel = cancel or threading.Event()
    if not plan.fits:
        need, room = plan.copy_bytes / 1048576, (plan.free_bytes + plan.delete_bytes) / 1048576
        raise SyncError(f"المساحة على الفلاشة لا تكفي: المطلوب {need:.0f} MB والمتاح {room:.0f} MB")

    result: Dict[str, Any] = {
        "dest_dir": plan.root, "copied": 0, "moved": 0, "deleted": 0,
        "skipped": len(plan._items("keep")), "copied_bytes": 0,
        "elsewhere": sum(len(s.elsewhere) for s in plan.sources),
        "failed": [], "missing": [m for s in plan.sources for m in s.missing],
        "orphans": plan.orphans, "cancelled": False,
    }
    progress.update(
        total_bytes=plan.copy_bytes, done_bytes=0,
        total_files=len(plan._items("copy")), done_files=0, current="",
    )

    def fail(name: str, e: OSError) -> None:
        if not os.path.isdir(plan.root):
            raise SyncError("انقطع الاتصال بالفلاشة أثناء النقل. أعد توصيلها وشغّل المزامنة مرة أخرى.") from e
        if e.errno == errno.ENOSPC:
            raise SyncError("امتلأت الفلاشة أثناء النقل") from e
        result["failed"].append({"name": name, "error": e.strerror or str(e)})

    try:
        os.makedirs(plan.root, exist_ok=True)
    except OSError as e:
        raise SyncError(f"تعذر إنشاء المجلد على الفلاشة: {e.strerror or e}") from e

    playlists = plan.manifest["playlists"]
    try:
        # Renames and deletions first: they are quick and make room for the copies.
        for sp in plan.sources:
            folder, old_folder = os.path.join(plan.root, sp.folder), os.path.join(plan.root, sp.old_folder)
            if sp.items or sp.elsewhere:
                os.makedirs(folder, exist_ok=True)
            prev = playlists.pop(sp.source.id, None) or playlists.pop(sp.replaces_id, None) or {"files": {}}
            files: Dict[str, Dict[str, Any]] = dict(sp.leftovers)
            playlists[sp.source.id] = {
                "name": sp.source.name, "folder": sp.folder, "source_dir": plan.source_dir,
                "m3u": sp.old_m3u if sp.folder == sp.old_folder else "", "files": files,
            }
            for name, _ in sp.deletes:
                try:
                    _remove_if_present(os.path.join(old_folder, name))
                    result["deleted"] += 1
                except OSError as e:
                    fail(name, e)
                    if sp.folder == sp.old_folder:
                        files[name] = prev["files"][name]
            for item in sp.items:
                if item.action == "move":
                    try:
                        os.rename(os.path.join(old_folder, item.move_from), os.path.join(folder, item.dest))
                        result["moved"] += 1
                    except OSError as e:
                        fail(item.dest, e)
                        if sp.folder == sp.old_folder:
                            files[item.move_from] = item.entry()
                        continue
                if item.action != "copy":
                    files[item.dest] = item.entry()
        _save_manifest(plan.root, plan.manifest)

        for sp in plan.sources:
            folder = os.path.join(plan.root, sp.folder)
            files = playlists[sp.source.id]["files"]
            for item in sp.items:
                if item.action != "copy":
                    continue
                if cancel.is_set():
                    raise SyncCancelled()
                progress["current"] = item.dest
                before = progress["done_bytes"]

                def on_bytes(n: int) -> None:
                    progress["done_bytes"] += n

                try:
                    _copy_file(item.src, os.path.join(folder, item.dest), on_bytes, cancel)
                    files[item.dest] = item.entry()
                    result["copied"] += 1
                    result["copied_bytes"] += item.size
                except OSError as e:
                    fail(item.dest, e)
                progress["done_bytes"] = before + item.size
                progress["done_files"] += 1
    except SyncCancelled:
        result["cancelled"] = True
    except OSError as e:
        raise SyncError(f"تعذرت الكتابة على الفلاشة: {e.strerror or e}") from e
    finally:
        # Whatever was reached is recorded and playable, also after a cancel or an error.
        try:
            for sp in plan.sources:
                _finish_source(plan, sp)
            _save_manifest(plan.root, plan.manifest)
        except OSError:
            pass
    return result


def _finish_source(plan: Plan, sp: _SourcePlan) -> None:
    """Writes the M3U in playlist order and tidies up the folder."""
    entry = plan.manifest["playlists"].get(sp.source.id)
    if entry is None or not os.path.isdir(plan.root):
        return
    folder, old_folder = os.path.join(plan.root, sp.folder), os.path.join(plan.root, sp.old_folder)
    present = [n for n in sp.order if n in entry["files"] or n in sp.elsewhere]
    m3u = f"{sp.folder or plan.root_name}.m3u" if plan.create_m3u and present else ""
    if sp.old_m3u and (sp.old_m3u != m3u or sp.folder != sp.old_folder):
        _remove_if_present(os.path.join(old_folder, sp.old_m3u))
    if m3u:
        with open(os.path.join(folder, m3u), "w", encoding="utf-8") as f:
            f.write("#EXTM3U\n" + "".join(f"{n}\n" for n in present))
    entry["m3u"] = m3u

    for path in {folder, old_folder}:
        if not os.path.isdir(path):
            continue
        with os.scandir(path) as it:
            stale = [e.path for e in it if e.is_file() and e.name.endswith(PART_SUFFIX)]
        for p in stale:
            _remove_if_present(p)
        if path != os.path.join(plan.root, "") and not os.listdir(path):
            os.rmdir(path)
