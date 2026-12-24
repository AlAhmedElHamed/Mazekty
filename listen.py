"""
Turns a short recording from the microphone into something to search for.

What was said is written down by Google's speech service, which gets the recording. A song that is
playing is recognised by Shazam, which only gets a fingerprint of the sound. Both are free,
unofficial services, so either may refuse or stop working: the other one is then used alone.
"""

import asyncio
import io
import os
import re
import subprocess
import tempfile
import wave
from concurrent.futures import ThreadPoolExecutor
from typing import Dict, List, Optional, Tuple

from platform_utils import CURRENT_OS, find_ffmpeg

RATE = 16000
MAX_SECONDS = 15
SONG_SECONDS = 4  # Shorter recordings are words, and too short to recognise a song.
MUSIC_SECONDS = 8  # Nobody says a name for this long without a pause, so this is a song playing.
SPEECH_URL = "https://www.google.com/speech-api/v2/recognize"  # The library's own default is not encrypted.
LANGUAGES = {
    "ar": "ar-EG", "en": "en-US", "es": "es-ES", "fr": "fr-FR",
    "de": "de-DE", "tr": "tr-TR", "pt": "pt-BR", "ru": "ru-RU",
}


class ListenError(Exception):
    """A message for the user."""


class Busy(Exception):
    """The service asks for a pause between songs."""


def _ffmpeg(args: List[str], data: Optional[bytes] = None) -> bytes:
    flags = {"creationflags": subprocess.CREATE_NO_WINDOW} if CURRENT_OS == "Windows" else {}
    given = {"input": data} if data is not None else {"stdin": subprocess.DEVNULL}
    return subprocess.run(
        [find_ffmpeg(), "-v", "error", *args, "-"], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
        timeout=30, check=True, **given, **flags,
    ).stdout


def _samples(recording: bytes) -> bytes:
    """The recording as 16 bit mono sound. A file is used because some formats cannot be read from a pipe."""
    handle, path = tempfile.mkstemp(prefix="mazekty_listen_")
    try:
        with os.fdopen(handle, "wb") as f:
            f.write(recording)
        return _ffmpeg(["-i", path, "-t", str(MAX_SECONDS), "-vn", "-ac", "1", "-ar", str(RATE), "-f", "s16le"])
    except (OSError, subprocess.SubprocessError) as e:
        raise ListenError("مقدرتش أقرا التسجيل، جرّب تاني") from e
    finally:
        os.remove(path)


def _flac(sound: bytes) -> bytes:
    return _ffmpeg(["-f", "s16le", "-ar", str(RATE), "-ac", "1", "-i", "pipe:0", "-f", "flac"], sound)


def _wav(sound: bytes) -> bytes:
    """Not made by ffmpeg: through a pipe it cannot go back to write the length, and Shazam's reader needs it."""
    file = io.BytesIO()
    with wave.open(file, "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(RATE)
        f.writeframes(sound)
    return file.getvalue()


def words(sound: bytes, language: str) -> str:
    """What was said, or "" when nothing was understood."""
    import speech_recognition as sr

    class Sound(sr.AudioData):
        def get_flac_data(self, convert_rate=None, convert_width=None):  # Saves shipping another converter.
            return _flac(sound)

    first = LANGUAGES.get(language, "ar-EG")
    listener = sr.Recognizer()
    listener.operation_timeout = 12
    for code in (first, "en-US" if first == "ar-EG" else "ar-EG"):
        try:
            return listener.recognize_google(Sound(sound, RATE, 2), language=code, endpoint=SPEECH_URL).strip()
        except sr.UnknownValueError:
            continue
    return ""


def song(sound: bytes) -> Optional[Tuple[str, str]]:
    """(singer, title) of the song that is playing, or None."""
    from aiohttp_retry import ExponentialRetry
    from shazamio import Shazam
    from shazamio.client import HTTPClient
    from shazamio.exceptions import RateLimited

    async def ask() -> Dict:
        client = HTTPClient(ExponentialRetry(attempts=1))  # The library would otherwise keep asking for minutes.
        try:
            return await asyncio.wait_for(Shazam(http_client=client).recognize(_wav(sound), max_skew=1e-3), 12)
        finally:
            await client.close()

    try:
        track = asyncio.run(ask()).get("track") or {}
    except RateLimited as e:
        raise Busy() from e
    return (track.get("subtitle") or "", track["title"]) if track.get("title") else None


# "شغل لي أغنية كذا" asks for the song, so only its name is searched for. A bare "هات" may start a title.
_SONG = r"(?:ال)?[اأ]غني[ةهت]"
_ASKING = re.compile(
    rf"^(?:(?:لو سمحت|من فضلك|ممكن|يا ريت)\s+)*"
    rf"(?:(?:عايز|عاوز)(?:[ةه]|ين)?(?:\s+[اأ]سمع)?\s+{_SONG}\s+"
    rf"|(?:شغل|حمل|نزل|هات|سمع|جيب)(?:ي|و)?\s*(?:لي|لى|لنا|ني)\s+(?:{_SONG}\s+)?"
    rf"|(?:شغل|حمل|نزل|هات|جيب)(?:ي|و)?\s+{_SONG}\s+"
    rf"|(?:دور|[اإ]بحث)(?:ي|و)?\s*(?:لي|لى)?\s+(?:على|علي|عن)\s+(?:{_SONG}\s+)?"
    rf"|(?:please\s+)?(?:play|download|find|get)\s+(?:me\s+)?(?:(?:the|a)\s+)?song\s+(?:called\s+)?"
    rf"|(?:please\s+)?(?:search|look)\s+for\s+(?:the\s+song\s+)?)",
    re.IGNORECASE,
)


def wanted(said: str) -> str:
    said = re.sub(r"[ًٌٍَُِّْ]", "", said).strip()
    return _ASKING.sub("", said, count=1).strip() or said


# "دور لي على بلاي ليست فيها كذا" asks for a playlist, so only what should be in it is searched for.
_PLAYLIST = re.compile(
    r"(?<!\w)(?:[بول]?(?:ال)?|لل)(?:بلاي\s*ليست(?:ات|[ةه])?|(?:قا[ئي]م[ةه]|قوا[ئي]م)\s+(?:ال)?تشغيل)(?!\w)|\bplay\s?lists?\b",
    re.IGNORECASE,
)
_ASKING_PLAYLIST = re.compile(
    r"^(?:(?:لو سمحت|من فضلك|ممكن|يا ريت|please)\s+)*"
    r"(?:(?:عايز|عاوز)(?:[ةه]|ين)?(?:\s+[اأ]سمع)?"
    r"|(?:شغل|حمل|نزل|هات|سمع|جيب|دور|[اإ]بحث)(?:ي|و)?\s*(?:لي|لى|لنا|ني)?"
    r"|play|find|get|download|search|look)?"
    r"(?:\s*(?<!\w)(?:على|علي|عن|[اأ]ي|me|for|a|an|the|any))*\s*$",
    re.IGNORECASE,
)
_IN_PLAYLIST = re.compile(r"^\s*(?:(?:[اأ]سمها|فيها|فيه|فيهم|بتاع(?:[ةهت])?|عن|من|of|with|for|by|called)(?!\w)\s*)+", re.IGNORECASE)


def playlist_wanted(text: str) -> Optional[str]:
    """What to look for when the words ask for a playlist, otherwise None."""
    text = re.sub(r"[ًٌٍَُِّْ]", "", text).strip()
    found = _PLAYLIST.search(text)
    if not found:
        return None
    before = _ASKING_PLAYLIST.sub("", text[:found.start()]).strip()
    after = _IN_PLAYLIST.sub("", text[found.end():]).strip()
    return f"{before} {after}".strip() or text


def listen(recording: bytes, language: str) -> Dict[str, Optional[str]]:
    """{"kind": "song" or "words" or None, "query": what to search for, "heard": what to show}"""
    sound = _samples(recording)
    seconds = len(sound) / 2 / RATE
    if seconds < 0.5:
        return {"kind": None, "query": "", "heard": ""}

    with ThreadPoolExecutor(2) as pool:
        said = pool.submit(words, sound, language)
        playing = pool.submit(song, sound) if seconds >= SONG_SECONDS else None
        problem = None
        try:
            found = playing.result() if playing else None
        except Exception as e:
            found, problem = None, e
        if found:
            name = " - ".join(p for p in found if p)
            return {"kind": "song", "query": " ".join(p for p in found if p), "heard": name}
        try:
            text = said.result()
        except Exception as e:
            text, problem = "", problem or e
    if isinstance(problem, Busy) and seconds >= MUSIC_SECONDS:
        text = ""  # Half heard lyrics find the wrong song. Asking again in a minute finds the right one.
    if text:
        return {"kind": "words", "query": wanted(text), "heard": text}
    if isinstance(problem, Busy):
        raise ListenError("خدمة معرفة الأغاني مشغولة، استنى دقيقة وجرّب تاني")
    if problem:
        print(f"Listening failed: {problem!r}")
        raise ListenError("مقدرتش أوصل لخدمة التعرّف على الصوت. اتأكد من النت وجرّب تاني.")
    return {"kind": None, "query": "", "heard": ""}
