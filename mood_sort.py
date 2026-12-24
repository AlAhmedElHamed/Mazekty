"""
Sorts the songs already on a flash drive into one folder per mood.

    <drive>/<Mood>/Song.mp3
    <drive>/.mazekty-moods.json      <- where every moved song came from, for undo

The mood is an estimate. The sound only tells lively songs from quiet ones (about 7 in 10 right on
a test set of Arabic pop), so words in the title and the singer weigh more, and every song the
estimate is not sure about is flagged for the user to check before anything moves.

Songs of the library that are not on the drive yet can be copied straight into these folders.
Songs on the drive are only ever renamed: nothing is overwritten or deleted.
"""

import array
import json
import math
import os
import re
import shutil
import subprocess
import threading
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from operator import mul
from typing import Any, Dict, Iterator, List, Optional, Set, Tuple

from library_files import AUDIO_EXTS, VIDEO_EXTS, _artist_of, _open_tags, track_info
from platform_utils import CURRENT_OS, find_ffmpeg
from usb_sync import (
    MANIFEST_NAME, PART_SUFFIX, SyncCancelled, SyncError, _candidates, _copy_file, _fold, _is_plain_name, safe_name,
)

MOODS = ("party", "love", "sad", "calm", "workout", "faith", "mixed")
VIDEOS = "videos"  # Not a mood: videos of the library go to one folder of their own.
RECORD_NAME = ".mazekty-moods.json"
LONG_MIX_SECONDS = 15 * 60
_SKIP_FOLDERS = {"android", "system volume information", "$recycle.bin", "lost.dir", "found.000"}

# ---------------------------------------------------------------- words

# Matched at the start of a word, after _arabic().
_ARABIC_WORDS = {
    "faith": "قران|القران|سوره|دعاء|ادعيه|اذكار|ابتهال|تواشيح|انشوده|اناشيد|رقيه|الرقيه|تلاوه|مصحف|اذان|الاذان|تكبيرات",
    "workout": "تمرين|تمارين|رياضه|جيم",
    "sad": "جرح|وجع|تعبت|دموع|دمع|بكي|ببكي|حزن|حزين|فراق|الفراق|تفارق|وداع|نسيت|انساك|انسي|نسيك|ناسي|خاين|خيانه"
           "|كداب|ظلم|غايب|ياغايب|غياب|ندم|عذاب|الحنين|حنين|ارجع|مبقاش|زعلان|مابتفرحش|مبتفرحش|الملامه|لوحدي|وحيد|اه يا ليل"
           "|سالت نفسي|يفكروني|بيفكروني|كسر|مكسور|خساره|الوداع",
    "love": "حب|الحب|بحب|احب|احبيني|حبيب|عشق|بنعشق|غرام|الغرام|عمري|قلبي|روحي|معاك|عيون|عيني|عينيا|شوق|والشوق|واحش|ياواحش"
            "|وحش|قمر|بستناك|حياتي|وصال|قرب|خدني|بحتج|عيشالك|احساس|اشتق",
    "party": "رقص|ارقص|دلع|دبكه|شعبي|مهرجان|ريمكس|طبطب|عنتر|هيصه|زفه|عريس|حفله|العب|ونص|بالجو|فرح|الفرح",
    "calm": "رايق|هادي|هاديه|روقان|استرخاء|بيانو",
}
_LATIN_WORDS = {
    "faith": "quran|koran|surah|sura|azkar|adhan|nasheed|ruqyah",
    "workout": "workout|gym|cardio|hiit|fitness|motivation",
    "sad": "sad|broken|cry|crying|tears|goodbye|lonely|heartbreak|alone",
    "love": "love|romantic|hob|hobak|omri|omry|omre|albi|alby|alb|kalby|qalbi|maak|gharam|ghram|rohi|rohy|ainy|einy|hayaty|amarain",
    "party": "dance|party|remix|club|disco|dj|mahragan|dabke|noss|elaab|jaw|bljaw|antar",
    "calm": "chill|lofi|relax|relaxing|sleep|piano|acoustic|unplugged|slow|calm",
}
# Arabic written in Latin letters has no fixed spelling, so only its consonants are compared.
_FRANCO_ROOTS = {
    "sad": "^grh|^wg$|^tbt$|nsk$|^nst$|^b?t?ghb$|kdb|hzn|^dm|^rgly?$|zln|fkrn|tfrhsh|^frq",
    "love": "hbb|hbk$|^shq|whsh|bstnk|^bstn",
    "party": "^tbtb|^dl$|^rqs",
}
_ARTISTS = {
    "party": "حكيم|هيفا|ماريا|علي الديك|ميريام فارس|هشام عباس|سعد الصغير|محمد رمضان|شاكوش|عمر كمال|عدويه|ديسكو مصر"
             "|hakim|haifa|maria|ali deek|myriam fares|hesham abbas|mohamed ramadan|disco misr|saad lamjarred",
    "love": "كاظم الساهر|فضل شاكر|وائل جسار|وائل كفوري|مروان خوري|حسين الجسمي"
            "|kadim|fadl shaker|fadel shaker|fadel chaker|wael jassar|wael kfoury|marwan khoury|hussein al jasmi",
    "sad": "وسوف|تامر عاشور|هاني شاكر|محمد محي|wassouf|tamer ashour|hany shaker|mohamed mohie",
    "calm": "فيروز|شاماميان|ام كلثوم|fairuz|fairouz|chamamyan|om kalthoum|ludovico",
}
_WORD_WEIGHT, _ARTIST_WEIGHT = 1.5, 0.7
_SURE_MARGIN = 0.6


def _arabic(text: str) -> str:
    text = "".join(c for c in unicodedata.normalize("NFKD", text) if not unicodedata.combining(c))
    text = re.sub("[أإآٱ]", "ا", text.replace("ـ", "")).replace("ى", "ي").replace("ة", "ه")
    return " ".join(re.findall(r"\w+", text.casefold()))


def _consonants(word: str) -> str:
    word = word.replace("7", "h").replace("5", "kh").replace("ch", "sh")
    word = re.sub(r"(.)\1", r"\1", word)
    return re.sub(r"[aeiouy\d]", "", word)


_ARABIC_RE = {m: re.compile(rf"(?<!\w)(?:{p})") for m, p in _ARABIC_WORDS.items()}
_LATIN_RE = {m: re.compile(rf"(?<!\w)(?:{p})(?!\w)") for m, p in _LATIN_WORDS.items()}
_FRANCO_RE = {m: re.compile(p) for m, p in _FRANCO_ROOTS.items()}
_ARTIST_RE = {m: re.compile(rf"(?<!\w)(?:{p})(?!\w)") for m, p in _ARTISTS.items()}


def words_score(text: str) -> Dict[str, float]:
    """What the title, singer and genre say about the mood."""
    text = _arabic(re.sub(r"['’`]", "", text))
    franco = [_consonants(w) for w in text.split() if w.isascii()]
    score: Dict[str, float] = {}
    for mood in MOODS:
        if (
            (mood in _ARABIC_RE and _ARABIC_RE[mood].search(text))
            or (mood in _LATIN_RE and _LATIN_RE[mood].search(text))
            or (mood in _FRANCO_RE and any(_FRANCO_RE[mood].search(w) for w in franco))
        ):
            score[mood] = _WORD_WEIGHT
        if mood in _ARTIST_RE and _ARTIST_RE[mood].search(text):
            score[mood] = score.get(mood, 0) + _ARTIST_WEIGHT
    return score


# ---------------------------------------------------------------- sound

_BANDS = ("lowpass=f=140", "highpass=f=200,lowpass=f=800", "highpass=f=900,lowpass=f=3000", "highpass=f=5000")
_FRAMES = 100  # per second
# ffmpeg does the heavy part: the loudness of four bands, 100 times a second.
_GRAPH = (
    "[0:a]aformat=channel_layouts=mono,aresample=16000,asplit=4[a0][a1][a2][a3];"
    + "".join(
        f"[a{i}]{band},aeval=val(0)*val(0):c=mono,aresample={_FRAMES},aformat=channel_layouts=mono[b{i}];"
        for i, band in enumerate(_BANDS)
    )
    + "[b0][b1][b2][b3]join=inputs=4:channel_layout=quad:map=0.0-FL|1.0-FR|2.0-BL|3.0-BR[o]"
)
# Mean and spread over 239 songs, and how much each measurement counts.
_SCALE = {
    "hits_mid": (2.141, 0.654, 1.0),
    "hits_high": (2.099, 0.674, 1.0),
    "beat": (0.412, 0.110, 1.5),
    "bass": (-0.378, 0.142, 0.5),
    "voice": (-0.473, 0.128, -0.5),
}


def _bands(path: str, duration: float) -> List[array.array]:
    start = duration * 0.25 if duration > 120 else 0
    flags = {"creationflags": subprocess.CREATE_NO_WINDOW} if CURRENT_OS == "Windows" else {}
    out = subprocess.run(
        [find_ffmpeg(), "-v", "error", "-nostdin", "-ss", f"{start:.1f}", "-t", "90", "-i", path,
         "-filter_complex", _GRAPH, "-map", "[o]", "-f", "f32le", "-"],
        stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=120, **flags,
    ).stdout
    samples = array.array("f")
    samples.frombytes(out[: len(out) // 16 * 16])
    return [samples[i::4] for i in range(4)]


def energy(path: str, duration: float) -> Optional[float]:
    """How lively a song sounds: about -2 (quiet) to 2 (dance). None when it cannot be read."""
    try:
        bands = _bands(path, duration)
    except (OSError, subprocess.SubprocessError):
        return None
    n = len(bands[0])
    if n < 5 * _FRAMES:
        return None
    power = [sum(b) / n + 1e-9 for b in bands]
    if sum(power) < 1e-7:  # silence
        return None
    hits = []
    for band in bands:
        db = [10 * math.log10(max(v, 0) + 1e-7) for v in band]
        hits.append([0.0] * 3 + [max(0.0, a - b) for a, b in zip(db[3:], db)])
    total = [sum(v) for v in zip(*hits)]
    mean = sum(total) / n
    total = [v - mean for v in total]
    size = sum(map(mul, total, total)) + 1e-9
    found = {
        "hits_mid": sum(hits[1]) / n,
        "hits_high": sum(hits[2]) / n,
        # How strongly the hits repeat every 0.6 to 1.35 seconds.
        "beat": max(sum(map(mul, total, total[lag:])) / size for lag in range(60, 135)),
        "bass": math.log10(power[0] / sum(power) + 1e-5),
        "voice": math.log10(power[1] / sum(power) + 1e-5),
    }
    score = sum((found[k] - mean) / spread * weight for k, (mean, spread, weight) in _SCALE.items())
    return max(-2.0, min(2.0, score / 3))


def judge(text: str, duration: float, lively: Optional[float]) -> Tuple[str, bool]:
    """The most likely mood, and whether the estimate is sure about it."""
    words = words_score(text)
    for mood in ("faith", "workout"):
        if mood in words:
            return mood, True
    if duration > LONG_MIX_SECONDS:
        return "mixed", True
    e = lively or 0.0
    score = {
        "party": 0.9 * e,
        "love": 0.35 - 0.2 * abs(e),
        "sad": -0.4 * e - 0.4,
        "calm": -0.8 * e - 0.4,
    }
    for mood, extra in words.items():
        score[mood] += extra
    first, second = sorted(score, key=lambda m: -score[m])[:2]
    return first, lively is not None and score[first] - score[second] >= _SURE_MARGIN


# ---------------------------------------------------------------- drive

def check_drive(path: str, library: str) -> str:
    """The folder to sort, refused when sorting it would move files that are not on a flash drive."""
    if not path or not os.path.isdir(path):
        raise SyncError("مسار الفلاشة غير موجود أو غير متصل")
    root = os.path.abspath(path)
    real = os.path.normcase(os.path.realpath(root))
    inside = lambda child, parent: child == parent or child.startswith(parent.rstrip(os.sep) + os.sep)
    lib = os.path.normcase(os.path.realpath(library))
    if inside(lib, real) or inside(real, lib):
        raise SyncError("ده مجلد مكتبتك على الكمبيوتر. اختر الفلاشة نفسها.")
    if inside(os.path.normcase(os.path.realpath(os.path.expanduser("~"))), real):
        raise SyncError("ده قرص النظام. اختر الفلاشة نفسها.")
    return root


def _rel_ok(rel: Any) -> bool:
    if not isinstance(rel, str) or not rel or "\x00" in rel or os.path.isabs(rel) or os.path.splitdrive(rel)[0]:
        return False
    return all(p not in ("", ".", "..") for p in re.split(r"[\\/]", rel))


def _on_disk(rel: str) -> str:
    """The record uses "/", so a drive sorted on Windows can be undone on a Mac."""
    return rel.replace("/", os.sep)


def _load_record(root: str) -> Dict[str, Any]:
    """{"folders": {mood: folder}, "songs": {place now: place before}}, both relative to the drive.

    "copied" lists the moods whose folders also got songs from the library. Those outlive an undo.
    """
    empty: Dict[str, Any] = {"version": 1, "folders": {}, "songs": {}, "copied": []}
    try:
        with open(os.path.join(root, RECORD_NAME), "r", encoding="utf-8") as f:
            raw = json.load(f)
        folders, songs = raw["folders"].items(), raw["songs"].items()
        copied = [m for m in raw.get("copied", []) if m in MOODS]
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return empty
    empty["folders"] = {m: n for m, n in folders if m in MOODS and _is_plain_name(n)}
    empty["copied"] = [m for m in copied if m in empty["folders"]]
    # The drive may come from anywhere: only songs, and only places inside it.
    empty["songs"] = {
        _on_disk(a): _on_disk(b) for a, b in songs
        if _rel_ok(a) and _rel_ok(b) and a.lower().endswith(AUDIO_EXTS) and b.lower().endswith(AUDIO_EXTS)
    }
    return empty


def _save_record(root: str, record: Dict[str, Any]) -> None:
    path = os.path.join(root, RECORD_NAME)
    if not record["songs"] and not record["copied"]:
        try:
            os.remove(path)
        except FileNotFoundError:
            pass
        return
    tmp = path + PART_SUFFIX
    with open(tmp, "w", encoding="utf-8") as f:
        songs = {a.replace(os.sep, "/"): b.replace(os.sep, "/") for a, b in record["songs"].items()}
        json.dump({**record, "songs": songs}, f, ensure_ascii=False)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)


def _songs(root: str, synced: bool = False, exts: Tuple[str, ...] = AUDIO_EXTS) -> Iterator[Tuple[str, int, float]]:
    """Every song outside system folders and, unless asked, the folders Mazekty syncs: (relative path, size, time)."""
    stack = [""]
    while stack:
        rel = stack.pop()
        try:
            with os.scandir(os.path.join(root, rel)) as it:
                entries = sorted(it, key=lambda e: e.name.casefold())
        except OSError:
            continue
        if rel and not synced and any(e.name == MANIFEST_NAME for e in entries):
            continue
        for e in entries:
            if e.name.startswith("."):  # hidden, and the "._Song.mp3" leftovers of macOS
                continue
            path = os.path.join(rel, e.name)
            try:
                if e.is_dir(follow_symlinks=False):
                    if e.name.casefold() not in _SKIP_FOLDERS:
                        stack.append(path)
                elif e.is_file(follow_symlinks=False) and e.name.lower().endswith(exts):
                    stat = e.stat()
                    yield path, stat.st_size, stat.st_mtime
            except OSError:
                continue


def overview(root: str) -> Dict[str, Any]:
    """The space on the drive and what the songs take of it."""
    usage = shutil.disk_usage(root)
    record = _load_record(root)
    mood_of = {_fold(folder): mood for mood, folder in record["folders"].items()}
    count = size = loose = in_folders = 0
    moods: Dict[str, int] = {}
    for rel, bytes_, _ in _songs(root):
        count += 1
        size += bytes_
        folder = os.path.dirname(rel)
        if _fold(folder) in mood_of:
            mood = mood_of[_fold(folder)]
            moods[mood] = moods.get(mood, 0) + 1
        elif folder:
            in_folders += 1
        else:
            loose += 1
    return {
        "total": usage.total, "used": usage.used, "free": usage.free,
        "songs": count, "song_bytes": size, "loose": loose, "in_folders": in_folders,
        "videos": sum(1 for _ in _songs(root, exts=VIDEO_EXTS)), "moods": moods, "can_undo": len(record["songs"]),
    }


_heard: Dict[Tuple[str, int, float], Tuple[str, str, float, Optional[float]]] = {}


def choice_key(name: str) -> str:
    return _arabic(os.path.splitext(name)[0])


def _listen(root: str, song: Tuple[str, int, float]) -> Tuple[str, str, float, Optional[float]]:
    """(tags as text, artist, duration, energy) of one song."""
    rel, size, modified = song
    key = (os.path.basename(rel), size, modified)
    if key not in _heard:
        path = os.path.join(root, rel)
        audio = _open_tags(path)
        duration = getattr(getattr(audio, "info", None), "length", 0) or 0
        tags = getattr(audio, "tags", None)
        found = []
        for name in ("TIT2", "TPE1", "TCON", "\xa9nam", "\xa9ART", "\xa9gen", "title", "artist", "genre"):
            try:
                value = tags.get(name) if tags is not None else None
            except (KeyError, ValueError):
                continue
            if value:
                found.append(str(value[0] if isinstance(value, list) else value))
        _heard[key] = (" ".join(found), _artist_of(audio), duration, energy(path, duration))
    return _heard[key]


def scan(
    root: str,
    include_folders: bool,
    choices: Dict[str, str],
    progress: Dict[str, Any],
    cancel: threading.Event,
    only: Optional[Set[str]] = None,
) -> List[Dict[str, Any]]:
    """Suggests a mood for every song, or for those in only. Reads the drive, changes nothing."""
    folders = {_fold(folder): mood for mood, folder in _load_record(root)["folders"].items()}
    songs = [
        s for s in _songs(root)
        if (only is None or s[0] in only) and (include_folders or not os.path.dirname(s[0]) or _fold(os.path.dirname(s[0])) in folders)
    ]
    progress.update(total=len(songs), done=0, current="")

    def one(song: Tuple[str, int, float]) -> Dict[str, Any]:
        if cancel.is_set():
            raise SyncCancelled()
        rel = song[0]
        name = os.path.basename(rel)
        progress["current"] = name
        placed = folders.get(_fold(os.path.dirname(rel)))
        chosen = choices.get(choice_key(name))
        if placed or chosen:  # settled earlier, no need to listen again
            mood, sure = placed or chosen, True
            artist = track_info(os.path.join(root, rel), song[1], song[2])["artist"]
        else:
            tags, artist, duration, lively = _listen(root, song)
            mood, sure = judge(f"{os.path.splitext(name)[0]} {tags}", duration, lively)
        progress["done"] += 1
        return {"path": rel, "name": name, "artist": artist, "mood": mood, "sure": sure, "placed": bool(placed)}

    with ThreadPoolExecutor(max(2, min(6, (os.cpu_count() or 4) // 2))) as pool:
        jobs = [pool.submit(one, s) for s in songs]
        try:
            result = [j.result() for j in jobs]
        except BaseException:
            for j in jobs:
                j.cancel()
            raise
    if not os.path.isdir(root):
        raise SyncError("انقطع الاتصال بالفلاشة. أعد توصيلها وجرّب مرة أخرى.")
    return result


def _free_name(root: str, folder: str, name: str, taken: Dict[str, set]) -> str:
    """A name that no other file in the folder has, now claimed in taken."""
    if folder not in taken:
        try:
            taken[folder] = {_fold(n) for n in os.listdir(os.path.join(root, folder))}
        except FileNotFoundError:
            taken[folder] = set()
    free = next(c for c in _candidates(name) if _fold(c) not in taken[folder])
    taken[folder].add(_fold(free))
    return os.path.join(folder, free)


def _rename(root: str, now: str, new: str) -> None:
    target = os.path.join(root, new)
    if os.path.lexists(target):  # Only Windows refuses this by itself.
        raise FileExistsError("الاسم موجود بالفعل")
    os.rename(os.path.join(root, now), target)


def _tidy(root: str, folders: List[str]) -> None:
    """Removes the given folders when nothing is left in them."""
    for folder in sorted(set(folders), key=len, reverse=True):
        try:
            if folder:
                os.rmdir(os.path.join(root, folder))
        except OSError:
            pass


def _lost(root: str, e: OSError) -> None:
    if not os.path.isdir(root):
        raise SyncError("انقطع الاتصال بالفلاشة أثناء الترتيب. أعد توصيلها وجرّب مرة أخرى.") from e


def _check_folders(moods: Dict[str, str], names: Dict[str, str], known: Tuple[str, ...] = MOODS) -> Set[str]:
    """The moods in use, once each of them has a valid folder of its own."""
    if any(m not in known for m in moods.values()):
        raise SyncError("مود غير معروف")
    needed = set(moods.values())
    if any(not _is_plain_name(names.get(m)) for m in needed) or len({_fold(names[m]) for m in needed}) < len(needed):
        raise SyncError("أسماء الفولدرات غير صالحة")
    return needed


def _cannot_write(e: OSError) -> SyncError:
    return SyncError(f"تعذرت الكتابة على الفلاشة: {e.strerror or e}")


def _present_folders(root: str, names: Dict[str, str], other_names: Dict[str, List[str]]) -> Dict[str, str]:
    """names, but with the folder a mood already has on the drive, which may be in another language."""
    known = _load_record(root)["folders"]
    there = {_fold(e.name): e.name for e in os.scandir(root) if e.is_dir()}
    found = {}
    for mood, name in names.items():
        options = [known.get(mood), name, *other_names.get(mood, [])]
        found[mood] = next((there[_fold(o)] for o in options if isinstance(o, str) and _fold(o) in there), name)
    return found


def copy_in(
    root: str,
    library: str,
    moods: Dict[str, str],
    names: Dict[str, str],
    other_names: Dict[str, List[str]],
    progress: Dict[str, Any],
    cancel: threading.Event,
) -> Dict[str, Any]:
    """Copies songs of the library (file name -> mood) into the folders of their moods, and videos into theirs."""
    try:
        names = _present_folders(root, names, other_names)
        needed = _check_folders(moods, names, (*MOODS, VIDEOS))
        result: Dict[str, Any] = {"copied": 0, "copied_bytes": 0, "missing": 0, "failed": [], "cancelled": False}
        todo = []
        for name, mood in moods.items():
            src = os.path.join(library, name)
            exts = VIDEO_EXTS if mood == VIDEOS else AUDIO_EXTS
            if os.path.basename(name) != name or not name.lower().endswith(exts) or not os.path.isfile(src):
                result["missing"] += 1
            else:
                todo.append((src, name, mood, os.path.getsize(src)))
        total = sum(size for *_, size in todo)
        free = shutil.disk_usage(root).free
        if total > free:
            raise SyncError(f"المساحة مش كفاية: محتاج {total / 2**20:.0f} ميجا والفاضي {free / 2**20:.0f} ميجا. شيل شوية أغاني وجرّب تاني.")
        progress.update(done=0, total=len(todo), done_bytes=0, total_bytes=total, current="")
        for mood in {m for _, _, m, _ in todo}:
            os.makedirs(os.path.join(root, names[mood]), exist_ok=True)
        # Recorded first, so the folders are known as mood folders even if the drive is pulled out.
        needed.discard(VIDEOS)
        record = _load_record(root)
        record["folders"].update({m: names[m] for m in needed})
        record["copied"] = sorted({*record["copied"], *needed})
        _save_record(root, record)
    except OSError as e:
        _lost(root, e)
        raise _cannot_write(e) from e

    def on_bytes(n: int) -> None:
        progress["done_bytes"] += n

    taken: Dict[str, set] = {}
    for src, name, mood, size in todo:
        progress["current"] = name
        before = progress["done_bytes"]
        try:
            new = _free_name(root, names[mood], safe_name(name), taken)
            _copy_file(src, os.path.join(root, new), on_bytes, cancel)
        except SyncCancelled:
            result["cancelled"] = True
            break
        except OSError as e:
            _lost(root, e)
            result["failed"].append({"name": name, "error": e.strerror or str(e)})
            progress["done_bytes"] = before + size
        else:
            result["copied"] += 1
            result["copied_bytes"] += size
        progress["done"] += 1
    return result


def apply(root: str, moods: Dict[str, str], names: Dict[str, str]) -> Dict[str, Any]:
    """Moves each song (relative path -> mood) into the folder of its mood."""
    needed = _check_folders(moods, names)
    present = {rel for rel, _, _ in _songs(root)}
    record = _load_record(root)
    old_folders = list(record["folders"].values())
    before = record["songs"]
    result: Dict[str, Any] = {"moved": 0, "kept": 0, "missing": 0, "failed": [], "moods": {}}

    # Every new place is settled and recorded before the first move, so a pulled drive can still be
    # undone. A song that was not moved yet is not at its new place, and undo passes over it.
    taken: Dict[str, set] = {}
    todo = []
    for rel, mood in moods.items():
        if rel not in present:
            result["missing"] += 1
        elif _fold(os.path.dirname(rel)) == _fold(names[mood]):
            result["kept"] += 1
        else:
            todo.append((rel, _free_name(root, names[mood], os.path.basename(rel), taken), mood))
    record["folders"].update({m: names[m] for m in needed})
    try:
        for mood in {m for _, _, m in todo}:
            os.makedirs(os.path.join(root, names[mood]), exist_ok=True)
        _save_record(root, {**record, "songs": {**before, **{new: before.get(rel, rel) for rel, new, _ in todo}}})
    except OSError as e:
        _lost(root, e)
        raise _cannot_write(e) from e

    try:
        for rel, new, mood in todo:
            try:
                _rename(root, rel, new)
            except OSError as e:
                _lost(root, e)
                result["failed"].append({"name": os.path.basename(rel), "error": e.strerror or str(e)})
                continue
            before[new] = before.pop(rel, rel)
            result["moved"] += 1
            result["moods"][mood] = result["moods"].get(mood, 0) + 1
    finally:
        if os.path.isdir(root):
            try:
                _tidy(root, old_folders)
                _save_record(root, record)
            except OSError:
                pass
    return result


def undo(root: str) -> Dict[str, Any]:
    """Puts every song that was sorted back where it was."""
    record = _load_record(root)
    result: Dict[str, Any] = {"moved": 0, "failed": []}
    taken: Dict[str, set] = {}
    left: Dict[str, str] = {}
    for now, before in record["songs"].items():
        if not os.path.isfile(os.path.join(root, now)):
            continue
        folder = os.path.dirname(before)
        try:
            os.makedirs(os.path.join(root, folder), exist_ok=True)
            _rename(root, now, _free_name(root, folder, os.path.basename(before), taken))
            result["moved"] += 1
        except OSError as e:
            _lost(root, e)
            left[now] = before
            result["failed"].append({"name": os.path.basename(now), "error": e.strerror or str(e)})
    _tidy(root, list(record["folders"].values()))
    record["songs"] = left
    record["copied"] = [m for m in record["copied"] if os.path.isdir(os.path.join(root, record["folders"][m]))]
    record["folders"] = {m: record["folders"][m] for m in record["copied"]}
    try:
        _save_record(root, record)
    except OSError:
        pass
    return result
