"""
Song names: turning a YouTube title into "Artist - Song", and telling whether two names are the
same song even when one is written in Arabic and the other in Latin letters.
"""

import re
import unicodedata
from functools import lru_cache
from typing import FrozenSet, List, NamedTuple, Optional, Tuple

STYLES = ("latin", "arabic", "original")

_ARABIC = "\u0600-\u06ff\u0750-\u077f\ufb50-\ufdff\ufe70-\ufeff"

# Said about the video, never about the song. Safe to cut from the end of any part.
_NOISE = (
    r"(?:the\s+)?official\s+(?:(?:hd|4k|music|lyrics?|audio|video|clip|visuali[sz]er|song|version)\s*)+|official"
    r"|(?:exclusive\s+)?(?:music|lyrics?)\s+video|video\s*clip|(?:with|w/)\s+lyrics|full\s+hd|hd\s+version|hd\s+quality"
    r"|visuali[sz]er|exclusive|master\s+i"
    r"|(?:ال)?فيديو\s*كليب|(?:ال)?كليب\s+(?:ال)?رسمي|(?:ال)?فيديو\s+(?:ال)?رسمي|النسخه الاصليه|النسخة الأصلية|النسخة الاصلية"
    r"|(?:ب?جود[ةه]|دق[ةه])\s+عالي[ةه]|مع\s+الكلمات|بالكلمات|حصريا?ً?اً?"
)
# These can also be a song's name, so they go only when nothing else is in the part.
_WEAK_NOISE = r"audio|video|clip|lyrics?|hd|hq|4k|uhd|\d{3,4}p|photo|master|كليب|كلمات|فيديو|صور|ماستر|(?:19|20)\d\d"
_NOISE_END = re.compile(rf"(?:^|[\s\-–—:,(\[]+)(?:{_NOISE})[\s\-–—:,.)\]]*$", re.IGNORECASE)
_ALL_NOISE = re.compile(rf"^(?:(?:{_NOISE}|{_WEAK_NOISE})[\s\-–—:,.]*)+$", re.IGNORECASE)
_BRACKETS = re.compile(r"\s*[(\[{]([^()\[\]{}]*)[)\]}]")
# A clip in another version is another song to the listener.
_VERSION = re.compile(
    r"(?<!\w)(remix|ريمكس|live|لايف|حفل[ةه]?|cover|كفر|acoustic|unplugged|karaoke|كاريوكي|instrumental|موسيقى فقط"
    r"|slowed|reverb|sped up|nightcore|8d|mashup|medley|ميدلي|extended|demo|part \d+|بدون موسيقى)(?!\w)",
    re.IGNORECASE,
)


class SongName(NamedTuple):
    artist: str
    title: str

    @property
    def full(self) -> str:
        return f"{self.artist} - {self.title}" if self.artist else self.title


def _script(text: str) -> str:
    arabic = len(re.findall(f"[{_ARABIC}]", text))
    latin = len(re.findall(r"[A-Za-z\u00c0-\u024f]", text))
    return "arabic" if arabic > latin else "latin" if latin else ""


def _tidy(text: str) -> str:
    text = re.sub(r"\s+", " ", text)
    text = re.sub(r"\s+-(?=\S)|(?<=\S)-\s+", " - ", text)  # "Amr Diab -Song" and "Amr Diab- Song"
    text = re.sub(r"(?:\s*-\s+){2,}", " - ", re.sub(r"\s+", " ", text))
    return text.strip(" -–—|/:,.·•*_~\"'“”«»")


def _without_noise(part: str) -> str:
    while True:
        shorter = _tidy(_NOISE_END.sub("", part))
        if shorter == part or not shorter:
            break
        part = shorter
    return "" if _ALL_NOISE.match(part) else part


def _clean_part(text: str) -> str:
    """One language of the title, without what was said about the video."""
    # Mixed Arabic and Latin titles often lose one bracket.
    text = re.sub(r"[()\[\]{}]", " ", text) if text.count("(") != text.count(")") else text
    raw = [_tidy(p) for p in re.split(r"\s+-\s+", _tidy(text))]
    if len(raw) == 2 and len(raw[0].split()) <= 3 and re.fullmatch(_WEAK_NOISE, raw[1], re.IGNORECASE):
        return " - ".join(raw)  # India Arie does have a song called "Video"
    pieces = [_without_noise(p) for p in raw]
    return _tidy(" - ".join(p for p in pieces if p))


def _by_script(text: str) -> List[str]:
    """"Artist - Song المطرب - الأغنية" as two parts, when at least one of them is complete."""
    runs: List[Tuple[str, List[str]]] = []
    for word in text.split():
        script = _script(word)
        if runs and script in ("", runs[-1][0]):
            runs[-1][1].append(word)
        elif runs and not runs[-1][0]:
            runs[-1] = (script, runs[-1][1] + [word])
        else:
            runs.append((script, [word]))
    parts = [" ".join(words) for _, words in runs]
    if len(parts) == 2 and any(" - " in _clean_part(p) for p in parts):
        return parts
    return [text]


def _parts(raw: str) -> List[str]:
    text = unicodedata.normalize("NFC", raw or "")
    for wide, plain in (("｜", "|"), ("⧸", " / "), ("＂", ""), ('"', ""), ("：", ":"), ("？", "?"), ("＊", "*"), ("–", "-"), ("—", "-")):
        text = text.replace(wide, plain)
    text = "".join(c for c in text if unicodedata.category(c) not in ("So", "Cs", "Cf", "Cc", "Co") and not 0xFE00 <= ord(c) <= 0xFE0F)
    text = re.sub(r"#[^\s#]+", " ", text)
    text = re.sub(r"(?<!\S)@(?=\w)", "", text)
    text = _BRACKETS.sub(lambda m: "" if not m.group(1).strip() or not _without_noise(_tidy(m.group(1))) else m.group(0), text)
    parts: List[str] = []
    for segment in re.split(rf"\s*\|+\s*|\s+/+\s*|\s*/+\s+|\s+[lI]\s+(?=[{_ARABIC}])", text):
        if " - " not in _clean_part(segment):  # "Elissa ... Faker"
            segment = re.sub(r"(?<=[\w)])\s*(?:\.{2,}|…)\s*(?=\w)", " - ", segment, count=1)
        parts += [_clean_part(p) for p in _by_script(segment)]
    return [p for p in parts if p and re.search(r"\w", p)]


def _split(part: str) -> SongName:
    artist, dash, title = part.partition(" - ")
    return SongName(artist, title) if dash else SongName("", part)


def _same_words(a: str, b: str) -> bool:
    a, b = skeleton(a), skeleton(b)
    return bool(a) and a == b


@lru_cache(maxsize=4096)
def clean_name(raw: str, style: str = "latin", artist: str = "", track: str = "", uploader: str = "") -> SongName:
    """The best "Artist - Song" in a video title. artist and track are YouTube Music's own fields."""
    original = SongName("", re.sub(r"\s+", " ", raw or "").strip())
    if style == "original":
        return original
    parts = _parts(raw)
    if not parts:
        return original
    topic = uploader[: -len(" - Topic")] if uploader.endswith(" - Topic") else ""
    artist = re.split(r"\s*,\s*", (artist or topic).strip())[0]

    whole = [p for p in parts if " - " in p]
    if topic and not whole:
        return SongName(artist, _clean_part(track) or parts[0])
    if whole:
        wanted = [p for p in whole if _script(p) == style]
        name = _split((wanted or whole)[0])
        # "Song - Artist" when the singer is known.
        for known in (artist, uploader):
            if known and _same_words(name.title, known) and not _same_words(name.artist, known):
                return SongName(name.title, name.artist)
        return name
    # "Song | Artist": two short parts in one language.
    for script in dict.fromkeys((style, _script(parts[0]))):
        same = [p for p in parts if _script(p) == script]
        if len(same) > 1 and all(len(p.split()) <= 4 for p in same[:2]):
            first, second = same[:2]
            if any(known and _same_words(second, known) for known in (artist, uploader)):
                first, second = second, first
            return SongName(first, second)
    wanted = [p for p in parts if _script(p) == style]
    title = (wanted or parts)[0]
    return SongName(artist if artist and skeleton(artist) not in skeleton(title) else "", title)


# ---------------------------------------------------------------- the same song under two names

_SOUNDS = {
    "ب": "b", "ت": "t", "ث": "s", "ج": "g", "ح": "h", "خ": "k", "د": "d", "ذ": "z", "ر": "r", "ز": "z", "س": "s",
    "ش": "$", "ص": "s", "ض": "d", "ط": "t", "ظ": "z", "غ": "g", "ف": "f", "ك": "k", "ل": "l", "م": "m", "ن": "n",
    "ه": "h", "ة": "", "ڤ": "f", "پ": "b", "چ": "g",
}


def _sound(word: str) -> str:
    """The consonants of a word. Neither Franco nor Arabic writes the vowels the same way twice."""
    word = re.sub(r"(.)\1+", r"\1", word)
    if re.search(f"[{_ARABIC}]", word):
        def sounds(text):
            return "".join(_SOUNDS.get(c, c if c.isdigit() else "") for c in text)
        bare = re.sub("^[اأإ]ل", "", word)
        # "الحب" is "Hob", but "اليسا" is a name that starts with these letters.
        word = sounds(bare if len(sounds(bare)) > 1 else word)
    else:
        word = "".join(c for c in unicodedata.normalize("NFKD", word) if not unicodedata.combining(c))
        word = re.sub(r"(?<=[a-z])[23]|[23](?=[a-z])", "", word)
        word = re.sub(r"(?<=[a-z])7|7(?=[a-z])", "h", word)
        word = re.sub(r"(?<=[a-z])5|5(?=[a-z])", "k", word)
        word = re.sub(r"(?<!s)c(?=[eiy])", "s", word)  # Nancy, Cyrine
        for spelled, sound in (("sh", "$"), ("ch", "$"), ("kh", "k"), ("gh", "g"), ("th", "s"), ("ph", "f"), ("ou", ""), ("x", "ks")):
            word = word.replace(spelled, sound)
        word = word.translate(str.maketrans("jcpv", "gkbf"))
        word = re.sub(r"[aeiouywq']", "", word)
    return word


def _words(text: str) -> List[str]:
    text = "".join(c for c in unicodedata.normalize("NFC", text).casefold() if not unicodedata.combining(c))
    return re.findall(r"[^\W_]+", re.sub(r"['’`]", "", text))


def skeleton(text: str) -> str:
    """"Tamer Hosny" and "تامر حسني" give the same letters."""
    return "".join(s for s in (_sound(w) for w in _words(text) if w not in ("el", "al", "ft", "feat", "و")) if s)


class Identity(NamedTuple):
    names: FrozenSet[Tuple[str, str]]  # (artist, title) in every language of the name, as sounds
    exact: FrozenSet[str]              # titles as written
    version: FrozenSet[str]


def identity(name: str, artist: str = "") -> Identity:
    parts = [_split(p) for p in _parts(name)] or [SongName("", name)]
    return Identity(
        frozenset((skeleton(p.artist or artist), skeleton(p.title)) for p in parts),
        frozenset(" ".join(_words(p.full)) for p in parts),
        frozenset(m.casefold() for m in _VERSION.findall(name)),
    )


def same_song(a: Identity, b: Identity, seconds_a: Optional[float] = None, seconds_b: Optional[float] = None) -> bool:
    """Whether two names are surely one song. Different lengths or versions are never the same."""
    if a.version != b.version:
        return False
    gap = abs(seconds_a - seconds_b) if seconds_a and seconds_b else None
    if a.exact & b.exact and (gap is None or gap <= 15):
        return True
    if gap is None or gap > 15:
        return False
    for artist_a, title_a in a.names:
        for artist_b, title_b in b.names:
            if len(title_a) < 2 or title_a != title_b:
                continue
            if artist_a and artist_b:
                if artist_a in artist_b or artist_b in artist_a:
                    return True
            elif gap <= 2 and len(title_a) >= 4:
                return True
    return False
