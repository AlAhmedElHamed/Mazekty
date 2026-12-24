import os
import re
import ssl
import sys
import html
import json
import shutil
import urllib.request
import urllib.parse
import subprocess
import unicodedata
from typing import Callable, Optional, Dict, Any, List
import certifi
import yt_dlp
from yt_dlp.postprocessor import PostProcessor
from yt_dlp.utils import DownloadCancelled, sanitize_filename

try:
    import mutagen
    from mutagen.id3 import ID3, TIT2, TPE1, TALB, TYER, TDRC, TCON, APIC, ID3NoHeaderError
    from mutagen.mp4 import MP4, MP4Cover
    from mutagen.flac import FLAC, Picture
except ImportError:
    mutagen = None

from library_files import find_parents, track_info
from platform_utils import find_ffmpeg, sync_to_system_music_library, run_silent_cmd, get_cookies_path
from song_names import clean_name, identity, same_song

# Windows can lack the root certificate some sites need (Spotify, for one), so urllib
# also trusts the certifi bundle that ships with the app.
_ssl_context = ssl.create_default_context()
_ssl_context.load_verify_locations(certifi.where())
urllib.request.install_opener(urllib.request.build_opener(urllib.request.HTTPSHandler(context=_ssl_context)))

FFMPEG_PATH = find_ffmpeg()


class AlreadyHave(DownloadCancelled):
    """Stops a download whose song turned out to be in the library."""

    def __init__(self, filename: str):
        super().__init__(filename)
        self.filename = filename


class _NameSong(PostProcessor):
    """Runs once the video is known and before its file gets a name."""

    def __init__(self, library: "YouTubeDownloader", folder: str, ext: str, style: str, title: str, force: bool):
        super().__init__()
        self.library, self.folder, self.ext, self.style, self.title, self.force = library, folder, ext, style, title, force

    def run(self, info):
        raw = self.title or info.get("title") or info.get("id") or "track"
        artist = info.get("artist") or ", ".join(info.get("artists") or [])
        uploader = info.get("uploader") or info.get("channel") or ""
        name = clean_name(raw, self.style, artist, info.get("track") or "", uploader)
        singer = name.artist or artist.split(",")[0]
        if self.ext != "mp4" and not self.force:
            existing = self.library.is_already_downloaded(
                raw, self.folder, self.ext, duration=info.get("duration"), artist=singer, name_style=self.style)
            if existing:
                raise AlreadyHave(existing)
        full = name.full[:150].strip(" .") or raw[:150]
        if self.ext != "mp4":  # Another song with this name keeps its file.
            taken = {n.casefold() for n in os.listdir(self.folder)}
            stem, n = full, 2
            while f"{sanitize_filename(full)}.{self.ext}".casefold() in taken:
                full, n = f"{stem} ({n})", n + 1
        info["song_name"] = full
        if self.style != "original":
            info["meta_title"] = name.title
            if singer:
                info["meta_artist"] = singer
        return [], info


class YouTubeDownloader:
    def __init__(self, output_dir: str = "downloads"):
        self.output_dir = os.path.abspath(output_dir)
        os.makedirs(self.output_dir, exist_ok=True)

    @staticmethod
    def fetch_oembed_title(url: str) -> Optional[str]:
        """Fetch video title using official YouTube oEmbed API without bot challenges."""
        try:
            clean_url = url.split('&')[0]
            oembed_url = f"https://www.youtube.com/oembed?url={urllib.parse.quote(clean_url)}&format=json"
            req = urllib.request.Request(oembed_url, headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'})
            with urllib.request.urlopen(req, timeout=5) as resp:
                data = json.loads(resp.read().decode('utf-8'))
                return data.get('title')
        except Exception:
            return None

    @staticmethod
    def normalize_url(url: str) -> str:
        """Auto-append /videos to YouTube channel URLs to download all uploads."""
        url = url.strip()
        # YouTube Channel pattern: @channel, /c/name, /channel/UC..., /user/name
        chan_pattern = r'^(https?://(?:www\.)?youtube\.com/(@[\w\.-]+|channel/[\w-]+|c/[\w-]+|user/[\w-]+))/?$'
        m = re.match(chan_pattern, url)
        if m:
            return f"{m.group(1)}/videos"
        return url

    @staticmethod
    def clean_urls(raw_input: str) -> List[str]:
        """Extract valid URLs from input string."""
        lines = re.split(r'[\r\n,]+', raw_input.strip())
        urls = []
        for line in lines:
            line = line.strip()
            if line.startswith("http://") or line.startswith("https://"):
                urls.append(YouTubeDownloader.normalize_url(line))
        return urls

    @staticmethod
    def resolve_external_track_info(url: str) -> Optional[Dict[str, Any]]:
        """Resolves Spotify or Apple Music track metadata to search on YouTube."""
        if "open.spotify.com" in url and "/track/" not in url:
            raise ValueError("روابط قوائم وألبومات Spotify مش مدعومة. الصق رابط الأغنية نفسها.")
        try:
            if "open.spotify.com" in url:
                oembed_url = f"https://open.spotify.com/oembed?url={urllib.parse.quote(url, safe='')}"
                req = urllib.request.Request(oembed_url, headers={'User-Agent': 'Mozilla/5.0'})
                with urllib.request.urlopen(req, timeout=5) as resp:
                    data = json.loads(resp.read().decode('utf-8'))
                    title = data.get('title', '')
                    artist = YouTubeDownloader._spotify_artist(url)
                    return {
                        "title": f"{artist} - {title}" if artist else title,
                        "query": f"{artist} {title} audio".strip(),
                        "thumbnail": data.get('thumbnail_url'),
                        "source": "spotify"
                    }
            elif "music.apple.com" in url:
                req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
                with urllib.request.urlopen(req, timeout=5) as resp:
                    page = resp.read().decode('utf-8', errors='ignore')
                    og_title = re.search(r'<meta\s+property=["\']og:title["\']\s+content=["\']([^"\']+)["\']', page)
                    og_desc = re.search(r'<meta\s+property=["\']og:description["\']\s+content=["\']([^"\']+)["\']', page)
                    if og_title:
                        t = og_title.group(1).replace("&#39;", "'").replace("&amp;", "&")
                        d = og_desc.group(1) if og_desc else ""
                        return {
                            "title": t,
                            "query": f"{t} {d} audio",
                            "thumbnail": None,
                            "source": "applemusic"
                        }
        except Exception as e:
            print(f"External metadata resolution error: {e}")
        return None

    @staticmethod
    def _spotify_artist(url: str) -> str:
        """The track page describes itself as "Artist · Album · Song · Year"."""
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
            with urllib.request.urlopen(req, timeout=5) as resp:
                page = resp.read().decode('utf-8', errors='ignore')
            m = re.search(r'<meta property="og:description" content="([^"]*)"', page)
            parts = html.unescape(m.group(1)).split(" · ") if m else []
            return parts[0].strip() if len(parts) > 1 else ""
        except Exception as e:
            print(f"Spotify artist lookup error: {e}")
            return ""

    @staticmethod
    def normalize_string(s: str) -> str:
        """Normalize string for fuzzy comparison."""
        if not s:
            return ""
        for ext in [".mp3", ".m4a", ".flac", ".wav", ".m4r", ".mp4", ".aac"]:
            if s.lower().endswith(ext):
                s = s[:-len(ext)]
                break
        s = unicodedata.normalize('NFKD', s)
        s = re.sub(r'[\W_]+', '', s.lower())
        return s

    @staticmethod
    def _detect_js_runtimes() -> Dict[str, Dict[str, str]]:
        """Detect installed JS runtimes (deno/node/bun) for yt-dlp EJS YouTube challenge solving."""
        runtimes: Dict[str, Dict[str, str]] = {}
        deno = shutil.which("deno") or next(
            (p for p in [
                os.path.expanduser(r"~\.deno\bin\deno.exe"),
                os.path.expanduser("~/.deno/bin/deno"),
                "/opt/homebrew/bin/deno",
                "/usr/local/bin/deno",
            ] if os.path.isfile(p)),
            None
        )
        if deno:
            runtimes["deno"] = {"path": deno}

        node = shutil.which("node") or next(
            (p for p in [
                r"C:\Program Files\nodejs\node.exe",
                r"C:\Program Files (x86)\nodejs\node.exe",
                "/opt/homebrew/bin/node",
                "/usr/local/bin/node",
                "/usr/bin/node",
            ] if os.path.isfile(p)),
            None
        )
        if node:
            runtimes["node"] = {"path": node}
        return runtimes

    def is_already_downloaded(
        self,
        title: str,
        folder: Optional[str] = None,
        target_format: Optional[str] = None,
        target_quality: Optional[str] = None,
        duration: Optional[float] = None,
        artist: str = "",
        name_style: str = "original",
    ) -> Optional[str]:
        """The file that already holds this song in the wanted format, also under another name."""
        target_dir = os.path.abspath(folder) if folder else self.output_dir
        fmt = (target_format or "").strip().lower().lstrip(".")
        try:
            files = [e.name for e in os.scandir(target_dir) if e.is_file() and e.stat().st_size > 10240]
        except OSError:
            return None
        titles = {title, clean_name(title, name_style).full}

        if fmt == "mp4":
            height = self._normalize_video_height(target_quality)
            if height is None:
                # The real height of "best" is known only to yt-dlp, which skips an exact match itself.
                return None
            wanted = {self.normalize_string(f"{t} {height}p") for t in titles} - {""}
            return next((n for n in files if n.lower().endswith(".mp4") and self.normalize_string(n) in wanted), None)

        exts = (f".{fmt}",) if fmt else (".mp3", ".m4a", ".flac", ".wav", ".m4r")
        wanted = {self.normalize_string(t) for t in titles} - {""}
        song = identity(title, artist)
        edited = find_parents(files)
        for name in files:
            if not name.lower().endswith(exts) or name in edited:
                continue
            path = os.path.join(target_dir, name)
            try:
                stat = os.stat(path)
            except OSError:
                continue
            info = track_info(path, stat.st_size, stat.st_mtime)
            gap = abs(info["duration"] - duration) if info["duration"] and duration else 0
            if self.normalize_string(name) in wanted and gap <= 15:
                return name
            if same_song(identity(os.path.splitext(name)[0], info["artist"]), song, info["duration"], duration):
                return name
        return None

    def search_youtube(self, query: str, limit: int = 12, playlists: bool = False) -> List[Dict[str, Any]]:
        """Search YouTube for songs, or for playlists, via yt-dlp (100% free, zero external API keys)."""
        if not query or not query.strip():
            return []

        ydl_opts = {
            'quiet': True,
            'no_warnings': True,
            'extract_flat': True,
            'skip_download': True,
            'playlistend': limit,
        }

        search_query = f"ytsearch{limit}:{query.strip()}"
        if playlists:  # The search page itself, with its "Playlists" filter on.
            search_query = f"https://www.youtube.com/results?search_query={urllib.parse.quote(query.strip())}&sp=EgIQAw%3D%3D"
        results = []

        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            try:
                info = ydl.extract_info(search_query, download=False)
                entries = info.get('entries', [])
                for e in entries:
                    if not e:
                        continue
                    v_id = e.get('id')
                    if playlists:
                        results.append({
                            "id": v_id,
                            "title": e.get('title') or '',
                            "uploader": e.get('uploader') or e.get('channel') or '',
                            "thumbnail": next((x['url'] for x in reversed(e.get('thumbnails') or []) if x.get('url')), ""),
                            "url": e.get('url') or f"https://www.youtube.com/playlist?list={v_id}"
                        })
                        continue
                    results.append({
                        "id": v_id,
                        "title": e.get('title', 'Unknown Title'),
                        "uploader": e.get('uploader') or e.get('channel', ''),
                        "duration": e.get('duration'),
                        "thumbnail": e.get('thumbnail') or (f"https://i.ytimg.com/vi/{v_id}/hqdefault.jpg" if re.fullmatch(r"[\w-]{11}", str(v_id)) else ""),
                        "url": e.get('url') or f"https://www.youtube.com/watch?v={v_id}"
                    })
            except Exception as err:
                print(f"Search error: {err}")

        return results

    def resolve_urls(self, raw_input: str) -> List[Dict[str, Any]]:
        """Resolve URLs into flat list of tracks with channel, playlist, Spotify & SoundCloud support."""
        urls = self.clean_urls(raw_input)
        resolved = []

        ydl_opts = {
            'quiet': True,
            'no_warnings': True,
            'extract_flat': 'in_playlist',
            'skip_download': True,
        }
        js_runtimes = self._detect_js_runtimes()
        if js_runtimes:
            ydl_opts['js_runtimes'] = js_runtimes

        cookie_file = get_cookies_path()
        if os.path.isfile(cookie_file) and os.path.getsize(cookie_file) > 10:
            ydl_opts['cookiefile'] = cookie_file

        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            for url in urls:
                # 1. Spotify & Apple Music Resolver
                if "open.spotify.com" in url or "music.apple.com" in url:
                    try:
                        ext_info = self.resolve_external_track_info(url)
                    except ValueError:
                        ext_info = None  # Unsupported link: the download reports it.
                    if ext_info and ext_info.get("query"):
                        matches = self.search_youtube(ext_info["query"], limit=1)
                        if matches:
                            m = matches[0]
                            resolved.append({
                                "url": m["url"],
                                "title": ext_info.get("title") or m["title"],
                                "is_playlist": False,
                                "duration": m.get("duration"),
                                "thumbnail": ext_info.get("thumbnail") or m.get("thumbnail"),
                                "uploader": m.get("uploader", ""),
                                "original_url": url,
                                "source": ext_info.get("source", "external")
                            })
                            continue

                # 2. YouTube, SoundCloud & Generic extractors
                try:
                    info = ydl.extract_info(url, download=False)
                    if not info:
                        resolved.append({"url": url, "title": "فيديو يوتيوب", "is_playlist": False})
                        continue

                    is_channel = bool(re.search(r'youtube\.com/(@[\w\.-]+|channel/[\w-]+|c/[\w-]+|user/[\w-]+)', url))

                    if 'entries' in info and info['entries']:
                        playlist_title = info.get('title', 'قناة' if is_channel else 'قائمة تشغيل')
                        entries = [e for e in info['entries'] if e]
                        total = len(entries)
                        for idx, e in enumerate(entries, start=1):
                            entry_id = e.get('id')
                            entry_url = e.get('url') or (f"https://www.youtube.com/watch?v={entry_id}" if entry_id else url)
                            entry_title = e.get('title') or f"مقطع {idx} من {playlist_title}"
                            resolved.append({
                                "url": entry_url,
                                "title": entry_title,
                                "is_playlist": True,
                                "is_channel": is_channel,
                                "playlist_title": playlist_title,
                                "playlist_url": url,
                                "playlist_index": idx,
                                "playlist_total": total,
                                "duration": e.get('duration'),
                                "thumbnail": e.get('thumbnail'),
                                "uploader": e.get('uploader') or e.get('channel') or ''
                            })
                    else:
                        resolved.append({
                            "url": info.get('webpage_url', url),
                            "title": info.get('title', 'فيديو يوتيوب'),
                            "is_playlist": False,
                            "is_channel": False,
                            "duration": info.get('duration'),
                            "thumbnail": info.get('thumbnail'),
                            "uploader": info.get('uploader') or info.get('channel', '')
                        })
                except Exception as err:
                    err_str = str(err).lower()
                    if "sign in to confirm" in err_str or "not a bot" in err_str or "cookies" in err_str:
                        o_title = self.fetch_oembed_title(url)
                        if o_title:
                            resolved.append({
                                "url": url,
                                "title": o_title,
                                "is_playlist": False,
                                "is_channel": False,
                                "duration": None,
                                "thumbnail": None,
                                "uploader": "YouTube"
                            })
                            continue
                    resolved.append({"url": url, "title": url, "is_playlist": False, "error": str(err)})

        return resolved

    def get_info(self, url: str) -> Dict[str, Any]:
        """Fetch metadata preview for single video, channel, or playlist."""
        norm_url = self.normalize_url(url)
        ydl_opts = {
            'quiet': True,
            'no_warnings': True,
            'extract_flat': 'in_playlist',
            'skip_download': True,
        }
        js_runtimes = self._detect_js_runtimes()
        if js_runtimes:
            ydl_opts['js_runtimes'] = js_runtimes
        cookie_file = get_cookies_path()
        if os.path.isfile(cookie_file) and os.path.getsize(cookie_file) > 10:
            ydl_opts['cookiefile'] = cookie_file

        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            # Check for Spotify / Apple Music
            if "open.spotify.com" in norm_url or "music.apple.com" in norm_url:
                ext_info = self.resolve_external_track_info(norm_url)
                if ext_info:
                    return {
                        "is_playlist": False,
                        "is_channel": False,
                        "id": "external",
                        "title": ext_info.get("title", "Unknown Track"),
                        "thumbnail": ext_info.get("thumbnail"),
                        "uploader": ext_info.get("source", "External"),
                        "url": norm_url
                    }
                raise ValueError("مقدرتش أجيب بيانات الأغنية من الرابط ده. اتأكد من الإنترنت ومن الرابط.")

            try:
                info = ydl.extract_info(norm_url, download=False)
            except Exception as e:
                err_str = str(e).lower()
                if "sign in to confirm" in err_str or "not a bot" in err_str or "cookies" in err_str:
                    o_title = self.fetch_oembed_title(norm_url)
                    if o_title:
                        return {
                            "is_playlist": False,
                            "is_channel": False,
                            "id": norm_url.split("v=")[-1].split("&")[0] if "v=" in norm_url else "",
                            "title": o_title,
                            "duration": None,
                            "thumbnail": None,
                            "uploader": "YouTube",
                            "url": norm_url
                        }
                raise e

            if not info:
                raise ValueError("تعذر جلب معلومات هذا الرابط")

            is_channel = bool(re.search(r'youtube\.com/(@[\w\.-]+|channel/[\w-]+|c/[\w-]+|user/[\w-]+)', norm_url))
            is_playlist = ('entries' in info and info['entries']) or is_channel

            if is_playlist and 'entries' in info:
                entries = list(info.get('entries', []))
                default_title = "قناة يوتيوب" if is_channel else "قائمة تشغيل"
                return {
                    "is_playlist": True,
                    "is_channel": is_channel,
                    "id": info.get('id'),
                    "title": info.get('title', default_title),
                    "count": len(entries),
                    "entries": [
                        {
                            "id": e.get('id'),
                            "title": e.get('title', 'مقطع'),
                            "duration": e.get('duration'),
                            "url": e.get('url') or f"https://www.youtube.com/watch?v={e.get('id')}"
                        }
                        for e in entries if e
                    ]
                }
            else:
                heights = {
                    int(f.get('height'))
                    for f in (info.get('formats') or [])
                    if isinstance(f, dict) and f.get('vcodec') not in (None, 'none') and f.get('height')
                }
                std_heights = [2160, 1440, 1080, 720, 480, 360, 240, 144]
                available_qualities = [f"{h}p" for h in std_heights if any(vh >= h for vh in heights)]
                return {
                    "is_playlist": False,
                    "is_channel": False,
                    "id": info.get('id'),
                    "title": info.get('title', 'فيديو يوتيوب'),
                    "duration": info.get('duration'),
                    "thumbnail": info.get('thumbnail'),
                    "uploader": info.get('uploader') or info.get('channel', ''),
                    "url": info.get('webpage_url', norm_url),
                    "available_qualities": available_qualities
                }

    @staticmethod
    def _normalize_video_height(quality: Optional[str]) -> Optional[int]:
        """Parse requested video resolution (e.g. '1080', '1080p', '4k') into target pixel height, or None for best."""
        if not quality:
            return None
        q = str(quality).strip().lower().rstrip('p')
        aliases = {"4k": "2160", "uhd": "2160", "2k": "1440", "qhd": "1440", "fhd": "1080", "hd": "720", "sd": "480"}
        q = aliases.get(q, q)
        valid_heights = {"2160", "1440", "1080", "720", "480", "360", "240", "144"}
        if q in valid_heights:
            return int(q)
        return None

    @classmethod
    def _build_video_format_selector(cls, quality: Optional[str]) -> str:
        """Build a yt-dlp format selector prioritizing target resolution over container before MP4 merge."""
        height = cls._normalize_video_height(quality)
        if height is not None:
            return (
                f"bestvideo[height<={height}]+bestaudio[ext=m4a]/"
                f"bestvideo[height<={height}]+bestaudio/"
                f"best[height<={height}]/best"
            )
        return "bestvideo+bestaudio[ext=m4a]/bestvideo+bestaudio/best"

    def download_item(
        self,
        url: str,
        quality: str = "320",
        audio_format: str = "mp3",
        embed_thumbnail: bool = True,
        embed_metadata: bool = True,
        rate_limit_kbps: Optional[int] = None,
        custom_folder: Optional[str] = None,
        name_style: str = "latin",
        title: str = "",
        force: bool = False,
        progress_hook: Optional[Callable[[Dict[str, Any]], None]] = None,
        postprocessor_hook: Optional[Callable[[Dict[str, Any]], None]] = None
    ) -> Dict[str, Any]:
        """Downloads one song or video and returns its info, with the new file's name as "file_name".

        Raises AlreadyHave when the song is in the folder, unless force is set. title replaces the
        video's own title (used for Spotify and Apple Music links).
        """
        if "open.spotify.com" in url or "music.apple.com" in url:
            # Resolving swaps these for a YouTube link; reaching here means it failed.
            raise ValueError("الرابط ده مش مدعوم أو مقدرتش أقراه. الصق رابط أغنية واحدة من Spotify أو Apple Music.")
        target_dir = os.path.abspath(custom_folder) if custom_folder else self.output_dir
        os.makedirs(target_dir, exist_ok=True)

        is_video = (audio_format.lower() == "mp4")
        if is_video:
            outtmpl = os.path.join(target_dir, "%(song_name,title)s [%(height&{}p|Video)s].%(ext)s")
        else:
            outtmpl = os.path.join(target_dir, "%(song_name,title)s.%(ext)s")

        ydl_opts: Dict[str, Any] = {
            'outtmpl': outtmpl,
            'quiet': True,
            'no_warnings': True,
            'ignoreerrors': False,
            'nocheckcertificate': False,
            'overwrites': False,
            'noplaylist': True,
            'socket_timeout': 30,
            'retries': 15,
            'fragment_retries': 15,
            'http_chunk_size': 10485760,  # 10MB chunking prevents YouTube throttling on long videos
            'buffersize': 1024 * 64,
            'concurrent_fragment_downloads': 4,
            'keepvideo': False,
        }

        js_runtimes = self._detect_js_runtimes()
        if js_runtimes:
            ydl_opts['js_runtimes'] = js_runtimes

        # Set ffmpeg_location so yt-dlp finds portable or local FFmpeg
        current_ffmpeg = find_ffmpeg()
        if current_ffmpeg and current_ffmpeg != "ffmpeg" and os.path.isabs(current_ffmpeg):
            ydl_opts['ffmpeg_location'] = os.path.dirname(current_ffmpeg)

        # Bandwidth Limiter
        if rate_limit_kbps and rate_limit_kbps > 0:
            ydl_opts['ratelimit'] = rate_limit_kbps * 1024  # bytes per second

        if is_video:
            ydl_opts['format'] = self._build_video_format_selector(quality)
            ydl_opts['merge_output_format'] = 'mp4'
            postprocessors = []
            if embed_metadata:
                postprocessors.append({'key': 'FFmpegMetadata'})
            if embed_thumbnail:
                postprocessors.append({'key': 'EmbedThumbnail', 'already_have_thumbnail': False})
            ydl_opts['postprocessors'] = postprocessors
            ydl_opts['writethumbnail'] = embed_thumbnail
        else:
            codec = 'mp3'
            if audio_format in ['m4a', 'flac', 'wav', 'aac']:
                codec = audio_format

            postprocessors = [
                {
                    'key': 'FFmpegExtractAudio',
                    'preferredcodec': codec,
                    # YouTube's sound is about 130-160 kbps, so 192 already keeps all of it.
                    'preferredquality': '192' if quality == 'auto' else quality,
                }
            ]

            if embed_metadata:
                postprocessors.append({'key': 'FFmpegMetadata'})

            if embed_thumbnail and codec in ['mp3', 'm4a']:
                postprocessors.append({'key': 'EmbedThumbnail', 'already_have_thumbnail': False})

            # An M4A source goes into an M4A file as it is, without converting it again.
            ydl_opts['format'] = 'bestaudio[ext=m4a]/bestaudio/best' if (codec, quality) == ('m4a', 'auto') else 'bestaudio/best'
            ydl_opts['postprocessors'] = postprocessors
            ydl_opts['writethumbnail'] = embed_thumbnail and codec in ['mp3', 'm4a']

        hooks = []
        if progress_hook:
            hooks.append(progress_hook)
        ydl_opts['progress_hooks'] = hooks

        pp_hooks = []
        if postprocessor_hook:
            pp_hooks.append(postprocessor_hook)
        ydl_opts['postprocessor_hooks'] = pp_hooks

        cookie_file = get_cookies_path()
        if os.path.isfile(cookie_file) and os.path.getsize(cookie_file) > 10:
            ydl_opts['cookiefile'] = cookie_file

        def fetch(opts: Dict[str, Any], target: str, ext: str) -> Dict[str, Any]:
            with yt_dlp.YoutubeDL(opts) as ydl:
                ydl.add_post_processor(_NameSong(self, target_dir, ext, name_style, title, force), when='video')
                info = ydl.extract_info(target, download=True)
            if info and 'entries' in info:
                info = next(iter(info['entries']), None)
            if not info:
                raise RuntimeError("مفيش نتيجة للرابط ده")
            files = info.get('requested_downloads') or [{}]
            info['file_name'] = os.path.basename(files[0].get('filepath') or '')
            return info

        ext = 'mp4' if is_video else codec
        try:
            return fetch(ydl_opts, url, ext)
        except DownloadCancelled:
            raise
        except Exception as first_err:
            err_msg = str(first_err).lower()
            # Handle YouTube bot challenge (Sign in to confirm you're not a bot)
            if "sign in to confirm" in err_msg or "not a bot" in err_msg or "cookies" in err_msg:
                o_title = self.fetch_oembed_title(url)
                if o_title:
                    try:
                        fallback_search_opts = dict(ydl_opts)
                        fallback_search_opts['noplaylist'] = True
                        search_suffix = "" if is_video else " audio"
                        return fetch(fallback_search_opts, f"ytsearch1:{o_title}{search_suffix}", ext)
                    except DownloadCancelled:
                        raise
                    except Exception:
                        pass
                raise RuntimeError(
                    "يتطلب هذا المقطع التحقق الأمني من يوتيوب (Sign in to confirm you're not a bot). "
                    "يرجى استيراد كوكيز المتصفح (cookies.txt) من الإعدادات للتحميل بنجاح."
                )

            # Smart Fallback for Video: retry without thumbnail embedding / strict container constraints
            if is_video:
                try:
                    video_fallback_opts = dict(ydl_opts)
                    height = self._normalize_video_height(quality)
                    video_fallback_opts['format'] = (
                        f"bestvideo[height<={height}]+bestaudio/best[height<={height}]/best"
                        if height is not None else "bestvideo+bestaudio/best"
                    )
                    video_fallback_opts['merge_output_format'] = 'mp4'
                    video_fallback_opts['writethumbnail'] = False
                    video_fallback_opts['postprocessors'] = [{'key': 'FFmpegMetadata'}] if embed_metadata else []
                    return fetch(video_fallback_opts, url, ext)
                except DownloadCancelled:
                    raise
                except Exception:
                    pass

            # Smart Fallback: If custom format / high bitrate failed, fallback to standard MP3 192k
            if not is_video and (quality in ["320", "256", "auto"] or audio_format in ["flac", "wav", "m4a"]):
                try:
                    fallback_opts = dict(ydl_opts)
                    fallback_opts['postprocessors'] = [{
                        'key': 'FFmpegExtractAudio',
                        'preferredcodec': 'mp3',
                        'preferredquality': '192',
                    }]
                    if embed_metadata:
                        fallback_opts['postprocessors'].append({'key': 'FFmpegMetadata'})
                    fallback_opts['format'] = 'bestaudio/best'
                    return fetch(fallback_opts, url, 'mp3')
                except DownloadCancelled:
                    raise
                except Exception:
                    pass
            raise first_err

    # ==========================================
    # PRO & ADVANCED AUDIO ENGINEERING METHODS
    # ==========================================

    @staticmethod
    def trim_audio(input_file: str, start_sec: float, end_sec: float, output_file: str, is_ringtone: bool = False) -> bool:
        """Trim audio file using local FFmpeg."""
        if not os.path.exists(input_file):
            raise FileNotFoundError("Input audio file not found")

        duration = max(0.1, end_sec - start_sec)
        # FFmpeg does not know .m4r, and a cover picture inside a ringtone makes it fail.
        output_args = ["-vn", "-c:a", "aac", "-b:a", "256k", "-f", "ipod"] if is_ringtone else \
            ["-c:a", "libmp3lame", "-b:a", "320k"]

        cmd = [
            FFMPEG_PATH, "-y",
            "-ss", str(start_sec),
            "-i", input_file,
            "-t", str(duration),
            *output_args,
            output_file
        ]

        res = run_silent_cmd(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(f"FFmpeg trim error: {res.stderr}")
        return True

    @staticmethod
    def enhance_audio(input_file: str, output_file: str, bass_boost: bool = True, normalize: bool = True) -> bool:
        """Loudness normalization & Bass boost via FFmpeg."""
        if not os.path.exists(input_file):
            raise FileNotFoundError("Input audio file not found")

        filters = []
        if normalize:
            filters.append("loudnorm=I=-16:TP=-1.5:LRA=11")
        if bass_boost:
            filters.append("bass=g=6:f=110")

        filter_str = ",".join(filters) if filters else "anull"

        cmd = [
            FFMPEG_PATH, "-y",
            "-i", input_file,
            "-af", filter_str,
            "-c:a", "libmp3lame",
            "-b:a", "320k",
            output_file
        ]

        res = run_silent_cmd(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(f"FFmpeg audio enhancement error: {res.stderr}")
        return True

    @staticmethod
    def remove_vocals(input_file: str, output_file: str) -> bool:
        """
        Vocal Remover / Karaoke Maker using local FFmpeg phase cancellation.
        Subtracts center channel vocals while keeping wide stereophonic instruments.
        """
        if not os.path.exists(input_file):
            raise FileNotFoundError("Input audio file not found")

        # Phase inversion of center vocal frequency band
        filter_str = "pan=stereo|c0=c0-c1|c1=c1-c0,volume=1.4"

        cmd = [
            FFMPEG_PATH, "-y",
            "-i", input_file,
            "-af", filter_str,
            "-c:a", "libmp3lame",
            "-b:a", "320k",
            output_file
        ]

        res = run_silent_cmd(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(f"Vocal remover error: {res.stderr}")
        return True

    @staticmethod
    def change_pitch_and_speed(input_file: str, output_file: str, pitch_semitones: float = 0.0, speed_multiplier: float = 1.0) -> bool:
        """
        Key / Pitch Shifter and BPM / Tempo changer.
        Changes pitch without distortion and alters playback speed.
        """
        if not os.path.exists(input_file):
            raise FileNotFoundError("Input audio file not found")

        # pitch_semitones: e.g. +2 (2 semitones up), -3 (3 semitones down)
        # pitch factor: 2^(semitones / 12)
        pitch_factor = 2.0 ** (pitch_semitones / 12.0)

        # Detect original sample rate via ffprobe
        original_sr = 44100
        try:
            from platform_utils import find_ffprobe
            ffprobe_path = find_ffprobe()
            probe_cmd = [
                ffprobe_path, "-v", "quiet", "-select_streams", "a:0",
                "-show_entries", "stream=sample_rate",
                "-of", "default=noprint_wrappers=1:nokey=1", input_file
            ]
            probe_res = run_silent_cmd(probe_cmd, capture_output=True, text=True, timeout=5)
            if probe_res.returncode == 0 and probe_res.stdout.strip().isdigit():
                original_sr = int(probe_res.stdout.strip())
        except Exception:
            pass

        new_sample_rate = int(original_sr * pitch_factor)

        # To retain target speed, atempo must compensate for sample rate shift
        tempo_comp = speed_multiplier / pitch_factor

        # FFmpeg atempo must be within [0.5, 2.0]. Chain filters if outside.
        filters = [f"asetrate={new_sample_rate}"]
        
        # Clamp tempo chunks
        current_tempo = tempo_comp
        while current_tempo > 2.0:
            filters.append("atempo=2.0")
            current_tempo /= 2.0
        while current_tempo < 0.5:
            filters.append("atempo=0.5")
            current_tempo /= 0.5
        filters.append(f"atempo={current_tempo:.4f}")
        filters.append(f"aresample={original_sr}")

        filter_str = ",".join(filters)

        cmd = [
            FFMPEG_PATH, "-y",
            "-i", input_file,
            "-af", filter_str,
            "-c:a", "libmp3lame",
            "-b:a", "320k",
            output_file
        ]

        res = run_silent_cmd(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(f"Pitch/Speed error: {res.stderr}")
        return True

    @staticmethod
    def apply_equalizer(input_file: str, output_file: str, preset: str = "bass_boost", custom_gains: Optional[Dict[str, float]] = None) -> bool:
        """10-Band Graphic Equalizer with studio presets."""
        if not os.path.exists(input_file):
            raise FileNotFoundError("Input audio file not found")

        # 10 frequency bands
        bands = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]
        presets_gains = {
            "bass_boost": {31: 7, 62: 7, 125: 5, 250: 2, 500: 0, 1000: 0, 2000: 0, 4000: 1, 8000: 2, 16000: 3},
            "vocal_clarity": {31: -4, 62: -3, 125: 0, 250: 2, 500: 4, 1000: 5, 2000: 5, 4000: 4, 8000: 2, 16000: 0},
            "rock": {31: 4, 62: 3, 125: 1, 250: 0, 500: -1, 1000: 1, 2000: 3, 4000: 4, 8000: 5, 16000: 4},
            "electronic": {31: 6, 62: 6, 125: 3, 250: 0, 500: 1, 1000: 2, 2000: 3, 4000: 4, 8000: 6, 16000: 6},
            "podcast": {31: -6, 62: -4, 125: 1, 250: 4, 500: 4, 1000: 4, 2000: 3, 4000: 1, 8000: -2, 16000: -4}
        }

        gains = presets_gains.get(preset, presets_gains["bass_boost"])
        if custom_gains:
            # Convert string keys from JSON to int to match preset gains
            gains.update({int(k): v for k, v in custom_gains.items()})

        eq_filters = []
        for freq in bands:
            g = gains.get(freq, 0.0)
            if g != 0:
                eq_filters.append(f"equalizer=f={freq}:width_type=o:width=1:g={g}")

        filter_str = ",".join(eq_filters) if eq_filters else "anull"

        cmd = [
            FFMPEG_PATH, "-y",
            "-i", input_file,
            "-af", filter_str,
            "-c:a", "libmp3lame",
            "-b:a", "320k",
            output_file
        ]

        res = run_silent_cmd(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(f"Equalizer error: {res.stderr}")
        return True

    @staticmethod
    def spatial_8d(input_file: str, output_file: str) -> bool:
        """8D Audio generator creating binaural circular panning."""
        if not os.path.exists(input_file):
            raise FileNotFoundError("Input audio file not found")

        # apulsator creates cyclical stereo panning (0.125 Hz = 8 seconds per full revolution)
        cmd = [
            FFMPEG_PATH, "-y",
            "-i", input_file,
            "-af", "apulsator=hz=0.125:mode=sine:width=0.88,aecho=0.8:0.88:40:0.3",
            "-c:a", "libmp3lame",
            "-b:a", "320k",
            output_file
        ]

        res = run_silent_cmd(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(f"8D audio error: {res.stderr}")
        return True

    @staticmethod
    def remove_silence(input_file: str, output_file: str) -> bool:
        """Automatically detects and trims leading and trailing silence."""
        if not os.path.exists(input_file):
            raise FileNotFoundError("Input audio file not found")

        silence_filter = (
            "silenceremove=start_periods=1:start_duration=0.5:start_threshold=-50dB:detection=peak,"
            "areverse,"
            "silenceremove=start_periods=1:start_duration=0.5:start_threshold=-50dB:detection=peak,"
            "areverse"
        )

        cmd = [
            FFMPEG_PATH, "-y",
            "-i", input_file,
            "-af", silence_filter,
            "-c:a", "libmp3lame",
            "-b:a", "320k",
            output_file
        ]

        res = run_silent_cmd(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(f"Silence remove error: {res.stderr}")
        return True

    @staticmethod
    def boost_volume(input_file: str, output_file: str, gain_db: float = 6.0) -> bool:
        """One-click volume boost for quiet audio files."""
        if not os.path.exists(input_file):
            raise FileNotFoundError("Input audio file not found")

        cmd = [
            FFMPEG_PATH, "-y",
            "-i", input_file,
            "-af", f"volume={gain_db}dB",
            "-c:a", "libmp3lame",
            "-b:a", "320k",
            output_file
        ]

        res = run_silent_cmd(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(f"Volume boost error: {res.stderr}")
        return True

    @staticmethod
    def batch_convert(folder_path: str, target_format: str = "mp3", bitrate: str = "320") -> Dict[str, Any]:
        """Convert entire folder of audio files to target format."""
        if not os.path.isdir(folder_path):
            return {"converted": 0, "failed": 0, "total": 0}

        valid_in = (".mp3", ".m4a", ".flac", ".wav", ".aac", ".ogg", ".wma", ".webm")
        entries = [
            os.path.join(folder_path, e.name)
            for e in os.scandir(folder_path)
            if e.is_file() and e.name.lower().endswith(valid_in)
        ]
        # Convert the songs themselves, not every edited copy of them.
        versions = find_parents([os.path.basename(p) for p in entries])
        entries = [p for p in entries if os.path.basename(p) not in versions]

        converted_count = 0
        failed_count = 0

        target_ext = f".{target_format.lower().strip('.')}"
        codec_map = {
            ".mp3": ("libmp3lame", f"{bitrate}k"),
            ".m4a": ("aac", f"{bitrate}k"),
            ".flac": ("flac", None),
            ".wav": ("pcm_s16le", None),
        }
        codec, br = codec_map.get(target_ext, ("libmp3lame", "320k"))

        for file_path in entries:
            base, ext = os.path.splitext(file_path)
            if ext.lower() == target_ext:
                continue

            out_file = f"{base}_converted{target_ext}"
            audio_args = ["-c:a", codec] + (["-b:a", br] if br else [])
            # Copy the cover picture as it is: FFmpeg would try to turn it into a video.
            cover_args = ["-map", "0:a", "-map", "0:v?", "-c:v", "copy", "-disposition:v", "attached_pic"]

            try:
                res = None
                for picture in ([cover_args] if target_ext != ".wav" else []) + [["-vn"]]:
                    res = run_silent_cmd(
                        [FFMPEG_PATH, "-y", "-i", file_path, *picture, *audio_args, out_file],
                        capture_output=True, text=True
                    )
                    if res.returncode == 0:
                        break
                if res.returncode == 0 and os.path.exists(out_file):
                    converted_count += 1
                else:
                    failed_count += 1
            except Exception:
                failed_count += 1

        return {"converted": converted_count, "failed": failed_count, "total": len(entries)}

    @staticmethod
    def export_m3u_playlist(folder_path: str, output_file: Optional[str] = None) -> str:
        """Exports all audio files in the folder to a standard M3U playlist file."""
        if not os.path.isdir(folder_path):
            raise FileNotFoundError("Directory not found")

        valid_exts = (".mp3", ".m4a", ".flac", ".wav", ".aac")
        files = [
            e.name for e in os.scandir(folder_path)
            if e.is_file() and e.name.lower().endswith(valid_exts)
        ]
        files.sort()

        target = output_file or os.path.join(folder_path, "Mazekty_Playlist.m3u")
        with open(target, "w", encoding="utf-8") as f:
            f.write("#EXTM3U\n")
            f.write("#PLAYLIST:Mazekty Music Library\n\n")
            for filename in files:
                title = os.path.splitext(filename)[0]
                f.write(f"#EXTINF:-1,{title}\n")
                f.write(f"{filename}\n\n")

        return target

    # ==========================================
    # METADATA & ID3 TAG EDITOR
    # ==========================================

    @staticmethod
    def get_audio_tags(file_path: str) -> Dict[str, Any]:
        """Extract title, artist, album, year, and genre from an audio file."""
        if not os.path.exists(file_path) or not mutagen:
            return {}

        tags = {
            "title": "",
            "artist": "",
            "album": "",
            "year": "",
            "genre": "",
            "has_cover": False
        }

        try:
            if file_path.lower().endswith(".mp3"):
                try:
                    audio = ID3(file_path)
                    if "TIT2" in audio: tags["title"] = str(audio["TIT2"].text[0])
                    if "TPE1" in audio: tags["artist"] = str(audio["TPE1"].text[0])
                    if "TALB" in audio: tags["album"] = str(audio["TALB"].text[0])
                    if "TDRC" in audio: tags["year"] = str(audio["TDRC"].text[0])
                    elif "TYER" in audio: tags["year"] = str(audio["TYER"].text[0])
                    if "TCON" in audio: tags["genre"] = str(audio["TCON"].text[0])
                    tags["has_cover"] = any(k.startswith("APIC") for k in audio.keys())
                except ID3NoHeaderError:
                    pass
            elif file_path.lower().endswith(".m4a"):
                audio = MP4(file_path)
                if "\xa9nam" in audio: tags["title"] = str(audio["\xa9nam"][0])
                if "\xa9ART" in audio: tags["artist"] = str(audio["\xa9ART"][0])
                if "\xa9alb" in audio: tags["album"] = str(audio["\xa9alb"][0])
                if "\xa9day" in audio: tags["year"] = str(audio["\xa9day"][0])
                if "\xa9gen" in audio: tags["genre"] = str(audio["\xa9gen"][0])
                tags["has_cover"] = "covr" in audio and len(audio["covr"]) > 0
            elif file_path.lower().endswith(".flac"):
                audio = FLAC(file_path)
                if "title" in audio: tags["title"] = str(audio["title"][0])
                if "artist" in audio: tags["artist"] = str(audio["artist"][0])
                if "album" in audio: tags["album"] = str(audio["album"][0])
                if "date" in audio: tags["year"] = str(audio["date"][0])
                if "genre" in audio: tags["genre"] = str(audio["genre"][0])
                tags["has_cover"] = len(audio.pictures) > 0
        except Exception as e:
            print(f"Tag read error: {e}")

        # Fallback to filename if title is empty
        if not tags["title"]:
            tags["title"] = os.path.splitext(os.path.basename(file_path))[0]

        return tags

    @staticmethod
    def save_audio_tags(file_path: str, tags: Dict[str, str]) -> bool:
        """Write ID3 tags directly into audio file."""
        if not os.path.exists(file_path) or not mutagen:
            return False

        try:
            if file_path.lower().endswith(".mp3"):
                try:
                    audio = ID3(file_path)
                except ID3NoHeaderError:
                    audio = ID3()

                if "title" in tags: audio["TIT2"] = TIT2(encoding=3, text=tags["title"])
                if "artist" in tags: audio["TPE1"] = TPE1(encoding=3, text=tags["artist"])
                if "album" in tags: audio["TALB"] = TALB(encoding=3, text=tags["album"])
                if "year" in tags: audio["TDRC"] = TDRC(encoding=3, text=str(tags["year"]))
                if "genre" in tags: audio["TCON"] = TCON(encoding=3, text=tags["genre"])
                audio.save(file_path)
                return True

            elif file_path.lower().endswith(".m4a"):
                audio = MP4(file_path)
                if "title" in tags: audio["\xa9nam"] = [tags["title"]]
                if "artist" in tags: audio["\xa9ART"] = [tags["artist"]]
                if "album" in tags: audio["\xa9alb"] = [tags["album"]]
                if "year" in tags: audio["\xa9day"] = [str(tags["year"])]
                if "genre" in tags: audio["\xa9gen"] = [tags["genre"]]
                audio.save()
                return True

            elif file_path.lower().endswith(".flac"):
                audio = FLAC(file_path)
                if "title" in tags: audio["title"] = [tags["title"]]
                if "artist" in tags: audio["artist"] = [tags["artist"]]
                if "album" in tags: audio["album"] = [tags["album"]]
                if "year" in tags: audio["date"] = [str(tags["year"])]
                if "genre" in tags: audio["genre"] = [tags["genre"]]
                audio.save()
                return True
        except Exception as e:
            print(f"Tag write error: {e}")
            return False

        return False

    @staticmethod
    def replace_artwork(audio_file: str, image_file: str) -> bool:
        """Embed custom album artwork into audio file."""
        if not os.path.exists(audio_file) or not os.path.exists(image_file) or not mutagen:
            return False

        try:
            with open(image_file, "rb") as img_f:
                image_data = img_f.read()

            mime = "image/jpeg" if image_file.lower().endswith((".jpg", ".jpeg")) else "image/png"

            if audio_file.lower().endswith(".mp3"):
                try:
                    audio = ID3(audio_file)
                except ID3NoHeaderError:
                    audio = ID3()
                # Remove existing APIC
                audio.delall("APIC")
                audio["APIC"] = APIC(
                    encoding=3,
                    mime=mime,
                    type=3,  # cover front
                    desc="Cover",
                    data=image_data
                )
                audio.save(audio_file)
                return True

            elif audio_file.lower().endswith(".m4a"):
                audio = MP4(audio_file)
                fmt = MP4Cover.FORMAT_JPEG if mime == "image/jpeg" else MP4Cover.FORMAT_PNG
                audio["covr"] = [MP4Cover(image_data, imageformat=fmt)]
                audio.save()
                return True

            elif audio_file.lower().endswith(".flac"):
                audio = FLAC(audio_file)
                audio.clear_pictures()
                pic = Picture()
                pic.data = image_data
                pic.type = 3
                pic.mime = mime
                audio.add_picture(pic)
                audio.save()
                return True
        except Exception as e:
            print(f"Artwork replace error: {e}")
            return False

        return False

    @staticmethod
    def merge_audio_tracks(files: List[str], crossfade_sec: float, output_file: str) -> bool:
        """Merges multiple audio tracks with smooth DJ crossfade."""
        if not files or len(files) < 2:
            raise ValueError("At least 2 audio files required to merge")

        for f in files:
            if not os.path.exists(f):
                raise FileNotFoundError(f"File not found: {f}")

        cmd = [FFMPEG_PATH, "-y"]
        for f in files:
            cmd.extend(["-i", f])

        filter_parts = []
        n = len(files)
        prev_label = "[0]"
        for i in range(1, n):
            next_label = f"[{i}]"
            out_label = f"[a{i}]" if i < n - 1 else "[aout]"
            filter_parts.append(f"{prev_label}{next_label}acrossfade=d={crossfade_sec}:c1=tri:c2=tri{out_label}")
            prev_label = f"[a{i}]"

        filter_complex = ";".join(filter_parts)
        cmd.extend([
            "-filter_complex", filter_complex,
            "-map", "[aout]",
            "-c:a", "libmp3lame",
            "-b:a", "320k",
            output_file
        ])

        res = run_silent_cmd(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(f"Merge error: {res.stderr}")
        return True

    @staticmethod
    def denoise_audio(input_file: str, output_file: str) -> bool:
        """FFT Adaptive De-Noiser & Voice Enhancer."""
        if not os.path.exists(input_file):
            raise FileNotFoundError("Audio file not found")

        filter_str = "afftdn=nr=18:nf=-25:tn=1,highpass=f=75,lowpass=f=12000,volume=1.2"
        cmd = [
            FFMPEG_PATH, "-y",
            "-i", input_file,
            "-af", filter_str,
            "-c:a", "libmp3lame",
            "-b:a", "320k",
            output_file
        ]

        res = run_silent_cmd(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(f"Denoise error: {res.stderr}")
        return True

    @staticmethod
    def separate_stems(input_file: str, output_folder: Optional[str] = None) -> Dict[str, str]:
        """Separates audio into 4 stems: Vocals, Music/Instruments, Bass, Drums."""
        if not os.path.exists(input_file):
            raise FileNotFoundError("Audio file not found")

        folder = output_folder or os.path.dirname(input_file)
        base = os.path.splitext(os.path.basename(input_file))[0]

        vocals_file = os.path.join(folder, f"{base}_stems_vocals.mp3")
        instruments_file = os.path.join(folder, f"{base}_stems_instruments.mp3")
        bass_file = os.path.join(folder, f"{base}_stems_bass.mp3")
        drums_file = os.path.join(folder, f"{base}_stems_drums.mp3")

        # 1. Vocals (Mid-channel bandpass: 220Hz - 4200Hz center frequency)
        run_silent_cmd([
            FFMPEG_PATH, "-y", "-i", input_file,
            "-af", "pan=mono|c0=0.5*c0+0.5*c1,highpass=f=220,lowpass=f=4200,volume=1.6",
            "-c:a", "libmp3lame", "-b:a", "320k", vocals_file
        ])

        # 2. Instruments (Karaoke: center vocal cancellation)
        run_silent_cmd([
            FFMPEG_PATH, "-y", "-i", input_file,
            "-af", "pan=stereo|c0=c0-c1|c1=c1-c0,volume=1.4",
            "-c:a", "libmp3lame", "-b:a", "320k", instruments_file
        ])

        # 3. Bass (Low-pass sub-bass & bass guitar: < 220Hz)
        run_silent_cmd([
            FFMPEG_PATH, "-y", "-i", input_file,
            "-af", "lowpass=f=220,volume=1.8",
            "-c:a", "libmp3lame", "-b:a", "320k", bass_file
        ])

        # 4. Drums / Percussion (High-frequency transients: > 3500Hz)
        run_silent_cmd([
            FFMPEG_PATH, "-y", "-i", input_file,
            "-af", "highpass=f=3500,volume=1.5",
            "-c:a", "libmp3lame", "-b:a", "320k", drums_file
        ])

        return {
            "vocals": os.path.basename(vocals_file),
            "instruments": os.path.basename(instruments_file),
            "bass": os.path.basename(bass_file),
            "drums": os.path.basename(drums_file)
        }

    @staticmethod
    def fetch_synced_lyrics(title: str, artist: Optional[str] = None) -> Dict[str, Any]:
        """Fetch synced .lrc lyrics from LRCLIB open database."""
        clean_title = re.sub(r'\(.*?\)|\[.*?\]', '', title)
        clean_title = re.sub(r'(?i)(official\s*(music\s*)?video|lyrics?|audio|hd|4k)', '', clean_title).strip()

        query = f"{artist} {clean_title}".strip() if artist else clean_title
        url = f"https://lrclib.net/api/search?q={urllib.parse.quote(query)}"
        req = urllib.request.Request(url, headers={'User-Agent': 'Mazekty/2.5'})
        try:
            with urllib.request.urlopen(req, timeout=6) as resp:
                data = json.loads(resp.read().decode('utf-8'))
                if data and isinstance(data, list) and len(data) > 0:
                    best = data[0]
                    for item in data:
                        if item.get("syncedLyrics"):
                            best = item
                            break
                    return {
                        "found": True,
                        "track_name": best.get("trackName"),
                        "artist_name": best.get("artistName"),
                        "album_name": best.get("albumName"),
                        "duration": best.get("duration"),
                        "synced_lyrics": best.get("syncedLyrics"),
                        "plain_lyrics": best.get("plainLyrics")
                    }
        except Exception as e:
            print(f"Lyrics search error: {e}")
        return {"found": False, "error": "No lyrics found"}

    @staticmethod
    def save_lrc_file(target_path: str, synced_lyrics: str) -> str:
        """Saves synced lyrics as a standard .lrc file matching audio filename."""
        base, _ = os.path.splitext(target_path)
        lrc_path = f"{base}.lrc"
        with open(lrc_path, "w", encoding="utf-8") as f:
            f.write(synced_lyrics)
        return lrc_path

    @staticmethod
    def identify_audio(file_path: str) -> Dict[str, Any]:
        """Identify unknown track, fetch tags, album art and year."""
        if not os.path.exists(file_path):
            raise FileNotFoundError("Audio file not found")

        current_tags = YouTubeDownloader.get_audio_tags(file_path)
        base_name = os.path.splitext(os.path.basename(file_path))[0]

        query = current_tags.get("title") or base_name
        if current_tags.get("artist"):
            query = f"{current_tags['artist']} {query}"

        query = re.sub(r'\(.*?\)|\[.*?\]', '', query)
        query = re.sub(r'(?i)(official\s*(music\s*)?video|lyrics?|audio|hd|4k|1080p|remix|feat\.?|ft\.?)', '', query).strip()

        url = f"https://itunes.apple.com/search?term={urllib.parse.quote(query)}&entity=song&limit=3"
        req = urllib.request.Request(url, headers={'User-Agent': 'Mazekty/2.5'})
        try:
            with urllib.request.urlopen(req, timeout=6) as resp:
                data = json.loads(resp.read().decode('utf-8'))
                results = data.get("results", [])
                if results:
                    top = results[0]
                    artwork = top.get("artworkUrl100", "").replace("100x100bb.jpg", "1000x1000bb.jpg")
                    year = top.get("releaseDate", "")[:4]
                    return {
                        "found": True,
                        "title": top.get("trackName"),
                        "artist": top.get("artistName"),
                        "album": top.get("collectionName"),
                        "year": year,
                        "genre": top.get("primaryGenreName"),
                        "artwork_url": artwork,
                        "preview_url": top.get("previewUrl")
                    }
        except Exception as e:
            print(f"Identify iTunes error: {e}")

        # Fallback: MusicBrainz Open Audio Database
        try:
            mb_url = f"https://musicbrainz.org/ws/2/recording/?query={urllib.parse.quote(query)}&fmt=json&limit=1"
            mb_req = urllib.request.Request(mb_url, headers={'User-Agent': 'MazektyPro/1.5 (contact@mazekty.app)'})
            with urllib.request.urlopen(mb_req, timeout=5) as mb_resp:
                mb_data = json.loads(mb_resp.read().decode('utf-8'))
                recs = mb_data.get("recordings", [])
                if recs:
                    rec = recs[0]
                    artist_credit = rec.get("artist-credit", [{}])[0].get("name", "")
                    release = rec.get("releases", [{}])[0] if rec.get("releases") else {}
                    return {
                        "found": True,
                        "title": rec.get("title"),
                        "artist": artist_credit,
                        "album": release.get("title", ""),
                        "year": (release.get("date") or "")[:4],
                        "genre": "",
                        "artwork_url": "",
                        "preview_url": ""
                    }
        except Exception:
            pass

        return {"found": False, "query": query, "tags": current_tags}

    # ==========================================
    # SYSTEM MEDIA SYNC (CROSS-PLATFORM)
    # ==========================================

    @staticmethod
    def sync_to_apple_music(file_path: str, playlist_name: str = "Mazekty") -> Dict[str, Any]:
        """Add audio file directly into Apple Music / OS Music Library with playlist support."""
        return sync_to_system_music_library(file_path, playlist_name)

    @classmethod
    def sync_all_to_apple_music(cls, folder_path: str, playlist_name: str = "Mazekty") -> Dict[str, Any]:
        """Import all audio files from folder into a designated playlist in Apple Music."""
        if not os.path.isdir(folder_path):
            return {"added_count": 0, "failed_count": 0, "total": 0, "playlist": playlist_name}

        valid_exts = (".mp3", ".m4a", ".wav", ".flac")
        files = [
            os.path.join(folder_path, entry.name)
            for entry in os.scandir(folder_path)
            if entry.is_file() and entry.name.lower().endswith(valid_exts)
        ]

        added_count = 0
        failed_count = 0
        for f in files:
            res = sync_to_system_music_library(f, playlist_name)
            if res.get("success"):
                added_count += 1
            else:
                failed_count += 1

        return {
            "added_count": added_count,
            "failed_count": failed_count,
            "total": len(files),
            "playlist": playlist_name
        }

    @staticmethod
    def create_playlist_zip(folder_path: str, file_names: Optional[List[str]] = None, output_zip: Optional[str] = None) -> str:
        """Packages audio files into a single ZIP file for mobile downloading."""
        import zipfile
        if not os.path.isdir(folder_path):
            raise FileNotFoundError("Directory not found")

        valid_exts = (".mp3", ".m4a", ".wav", ".flac", ".mp4")
        if file_names and len(file_names) > 0:
            target_files = [
                os.path.join(folder_path, name)
                for name in file_names
                if os.path.exists(os.path.join(folder_path, name))
            ]
        else:
            target_files = [
                os.path.join(folder_path, entry.name)
                for entry in os.scandir(folder_path)
                if entry.is_file() and entry.name.lower().endswith((".mp3", ".m4a", ".wav", ".flac"))
            ]

        target_zip = output_zip or os.path.join(folder_path, "Mazekty_Playlist_Mobile.zip")
        with zipfile.ZipFile(target_zip, 'w', zipfile.ZIP_DEFLATED) as zf:
            for tf in target_files:
                zf.write(tf, arcname=os.path.basename(tf))

        return target_zip

    # ==========================================
    # VIDEO HUB PROCESSING (LOCAL FFMPEG)
    # ==========================================

    @staticmethod
    def extract_audio_from_video(
        input_file: str,
        output_file: str,
        target_format: str = "mp3",
        bitrate: str = "320"
    ) -> bool:
        """Extract high-resolution audio track from an MP4 video file using local FFmpeg."""
        if not os.path.exists(input_file):
            raise FileNotFoundError("Input video file not found")

        fmt = (target_format or "mp3").lower().strip(".")
        codec_map = {
            "mp3": ("libmp3lame", f"{bitrate}k"),
            "m4a": ("aac", f"{bitrate}k"),
            "flac": ("flac", None),
            "wav": ("pcm_s16le", None),
        }
        codec, br = codec_map.get(fmt, ("libmp3lame", f"{bitrate}k"))
        cmd = [FFMPEG_PATH, "-y", "-i", input_file, "-vn", "-c:a", codec]
        if br:
            cmd.extend(["-b:a", br])
        cmd.append(output_file)

        res = run_silent_cmd(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(f"Video audio extraction error: {res.stderr}")
        return True

    @staticmethod
    def trim_video(input_file: str, start_sec: float, end_sec: float, output_file: str) -> bool:
        """Trim a video segment cleanly to MP4 using local FFmpeg."""
        if not os.path.exists(input_file):
            raise FileNotFoundError("Input video file not found")

        duration = max(0.5, end_sec - start_sec)
        # Try fast stream copy first; re-encode cleanly if stream copy fails
        fast_cmd = [
            FFMPEG_PATH, "-y",
            "-ss", str(start_sec),
            "-i", input_file,
            "-t", str(duration),
            "-c", "copy",
            "-movflags", "+faststart",
            output_file
        ]
        res = run_silent_cmd(fast_cmd, capture_output=True, text=True)
        if res.returncode == 0 and os.path.isfile(output_file) and os.path.getsize(output_file) > 1024:
            return True

        encode_cmd = [
            FFMPEG_PATH, "-y",
            "-ss", str(start_sec),
            "-i", input_file,
            "-t", str(duration),
            "-c:v", "libx264", "-preset", "fast", "-crf", "22",
            "-c:a", "aac", "-b:a", "192k",
            "-movflags", "+faststart",
            output_file
        ]
        res2 = run_silent_cmd(encode_cmd, capture_output=True, text=True)
        if res2.returncode != 0:
            raise RuntimeError(f"Video trim error: {res2.stderr}")
        return True

    @staticmethod
    def compress_video(input_file: str, output_file: str, max_height: int = 720) -> bool:
        """Compress and resize a video to H.264/AAC MP4 (ideal for mobile & car headunits)."""
        if not os.path.exists(input_file):
            raise FileNotFoundError("Input video file not found")

        scale_filter = f"scale=-2:'min({int(max_height)},ih)'"
        cmd = [
            FFMPEG_PATH, "-y",
            "-i", input_file,
            "-vf", scale_filter,
            "-c:v", "libx264", "-preset", "fast", "-crf", "24",
            "-c:a", "aac", "-b:a", "160k",
            "-movflags", "+faststart",
            output_file
        ]
        res = run_silent_cmd(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(f"Video compress error: {res.stderr}")
        return True
