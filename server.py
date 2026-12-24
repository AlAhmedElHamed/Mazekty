import os
import sys
import re
import shutil
import time
import json
import uuid
import asyncio
import subprocess
import traceback
import ipaddress
import secrets
import tempfile
import threading
import urllib.request
import urllib.parse
from collections import defaultdict
from http.cookies import SimpleCookie
from typing import List, Dict, Any, Literal, Optional
from contextlib import asynccontextmanager
from pydantic import BaseModel
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException, BackgroundTasks, UploadFile, File, Form, Request
from fastapi.staticfiles import StaticFiles
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, Response
from starlette.requests import HTTPConnection
from mutagen import File as MediaFile

import android_sync
import clean_names
import duplicates
import listen
from downloader import AlreadyHave, DownloadCancelled, YouTubeDownloader
from library_files import MEDIA_EXTS, LibraryError, list_media, read_cover, rename_media, trash_media
from pro_license import check_serial
from song_names import clean_name
import mood_sort
from usb_sync import LIBRARY_ID, Source, SyncError, build_plan, execute_plan
from platform_utils import (
    get_config_path,
    get_cookies_path,
    get_playlists_path,
    get_user_data_dir,
    get_default_download_dir,
    open_folder_in_explorer,
    choose_folder_dialog,
    get_os_name,
    sync_to_system_music_library,
    get_local_ip,
    get_all_local_ips,
    detect_connected_ios_devices,
    detect_connected_android_devices,
    detect_all_connected_mobile_devices,
    detect_usb_storage_drives,
    trigger_finder_ios_sync
)

@asynccontextmanager
async def lifespan(app_instance: FastAPI):
    global main_event_loop, queue_worker_task, download_queue, queue_resume_event
    # Initialize asyncio objects inside the running loop
    download_queue = asyncio.Queue()
    queue_resume_event = asyncio.Event()
    queue_resume_event.set()
    main_event_loop = asyncio.get_running_loop()
    restore_queue()
    queue_worker_task = asyncio.create_task(queue_worker())
    asyncio.create_task(background_update_checker())
    yield
    if queue_worker_task:
        queue_worker_task.cancel()

app = FastAPI(title="مزيكتي - Mazekty", lifespan=lifespan)

# Everything the phone page needs. Any other address is refused to other devices.
PHONE_PATHS = ("/mobile", "/AppIcon.png", "/api/downloads", "/api/mobile/download-zip", "/api/mobile/playlists", "/api/export-m3u")
PHONE_COOKIE = "mazekty_phone"

# Features that need a serial. The interface marks the same ones as PRO.
PRO_PATHS = (
    "/api/search", "/api/listen", "/api/schedule-download", "/api/studio/", "/api/vocal-remove", "/api/pitch-speed",
    "/api/spatial-8d", "/api/equalizer", "/api/remove-silence", "/api/batch-convert", "/api/replace-artwork",
    "/api/trim", "/api/enhance", "/api/sync", "/api/mobile/", "/mobile",
)

PHONE_DENIED_PAGE = """<!DOCTYPE html><html lang="ar" dir="rtl"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Mazekty</title>
<body style="font-family:sans-serif;background:#0b1b20;color:#eaf4f2;text-align:center;padding:20vh 24px">
<h2>الرابط ده مش مسموح</h2><p>افتح مزيكتي على الكمبيوتر، وامسح كود QR من صفحة النقل والمزامنة.</p>"""


def is_this_computer(host: str) -> bool:
    try:
        ip = ipaddress.ip_address(host)
        return (getattr(ip, "ipv4_mapped", None) or ip).is_loopback
    except ValueError:
        return False


class AccessGuard:
    """Decides who may call the app.

    This computer may use everything, but only from the app's own page: a website open
    in the browser is refused. Other devices get the phone page alone, and only with
    the key inside the QR code.
    """

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] not in ("http", "websocket"):
            return await self.app(scope, receive, send)
        request = HTTPConnection(scope)
        refusal, set_cookie = self.check(request)
        if refusal is None:
            if set_cookie:
                send = self.with_cookie(send, set_cookie)
            return await self.app(scope, receive, send)
        if scope["type"] == "websocket":
            return await WebSocket(scope, receive, send).close(code=1008)
        return await refusal(scope, receive, send)

    @staticmethod
    def with_cookie(send, value):
        async def wrapped(message):
            if message["type"] == "http.response.start":
                cookie = f"{PHONE_COOKIE}={value}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax"
                message = {**message, "headers": [*message.get("headers", []), (b"set-cookie", cookie.encode())]}
            await send(message)
        return wrapped

    @staticmethod
    def check(request):
        path = request.url.path
        origin = request.headers.get("origin")
        host = request.headers.get("host", "")
        if origin and urllib.parse.urlsplit(origin).netloc != host:
            return JSONResponse({"detail": "Request from another site refused"}, status_code=403), None

        set_cookie = None
        if is_this_computer(request.client.host if request.client else ""):
            # A website can point its own domain at 127.0.0.1, so the name has to match too.
            name = urllib.parse.urlsplit(f"//{host}").hostname or ""
            if name != "localhost" and not is_this_computer(name):
                return JSONResponse({"detail": "Unknown host name"}, status_code=403), None
        else:
            cookies = SimpleCookie(request.headers.get("cookie", ""))
            sent = request.query_params.get("k") or (cookies[PHONE_COOKIE].value if PHONE_COOKIE in cookies else "")
            key = get_phone_key()
            allowed = (
                request.scope["type"] == "http"
                and (path in PHONE_PATHS or path.startswith(("/api/audio/", "/api/cover/")))
                and "folder" not in request.query_params
                and secrets.compare_digest(sent.encode(), key.encode())
                and load_config()["is_pro"]
            )
            if not allowed:
                return HTMLResponse(PHONE_DENIED_PAGE, status_code=403), None
            if path == "/mobile":
                set_cookie = key

        if path.startswith(PRO_PATHS) and not load_config()["is_pro"]:
            return JSONResponse({"detail": "الميزة دي محتاجة تفعيل برو بالسيريال", "pro_required": True}, status_code=402), None
        return None, set_cookie


app.add_middleware(AccessGuard)

if getattr(sys, 'frozen', False):
    BASE_DIR = getattr(sys, '_MEIPASS', os.path.dirname(sys.executable))
else:
    BASE_DIR = os.path.dirname(os.path.abspath(__file__))

STATIC_DIR = os.path.join(BASE_DIR, "static")
if not os.path.exists(STATIC_DIR) and getattr(sys, 'frozen', False):
    STATIC_DIR = os.path.join(os.path.dirname(sys.executable), "static")

CONFIG_FILE = get_config_path()

def sanitize_download_folder(folder_path: Optional[str]) -> str:
    default_dir = get_default_download_dir(BASE_DIR)
    if not folder_path or not str(folder_path).strip():
        return default_dir
    abs_path = os.path.abspath(str(folder_path).strip())
    # Prevent download folder from ever pointing into program files / app distribution
    bad_markers = ["_internal", "site-packages", "Mazekty.exe"]
    if any(m.lower() in abs_path.lower() for m in bad_markers) or os.path.isfile(os.path.join(abs_path, "Mazekty.exe")):
        return default_dir
    try:
        os.makedirs(abs_path, exist_ok=True)
    except Exception:
        return default_dir
    return abs_path

def load_config() -> Dict[str, Any]:
    default_dir = get_default_download_dir(BASE_DIR)
    cfg = {
        "download_folder": default_dir,
        "language": "ar",
        "theme_accent": "mango",
        "theme_mode": "dark",
        "os_name": get_os_name()
    }
    if os.path.exists(CONFIG_FILE):
        try:
            with open(CONFIG_FILE, "r", encoding="utf-8") as f:
                loaded = json.load(f)
                if isinstance(loaded, dict):
                    cfg.update(loaded)
        except Exception:
            pass
    cfg["download_folder"] = sanitize_download_folder(cfg.get("download_folder"))
    # Always worked out from the serial, so editing config.json cannot turn Pro on.
    cfg["license_id"] = check_serial(str(cfg.get("license_key") or ""))
    cfg["is_pro"] = cfg["license_id"] is not None
    return cfg

def save_config(updates: Dict[str, Any]):
    cfg = load_config()
    if "download_folder" in updates:
        updates["download_folder"] = sanitize_download_folder(updates["download_folder"])
    cfg.update(updates)
    try:
        with open(CONFIG_FILE, "w", encoding="utf-8") as f:
            json.dump(cfg, f, ensure_ascii=False, indent=2)
    except Exception as e:
        print(f"Could not save config to {CONFIG_FILE}: {e}")
    return cfg

def get_phone_key() -> str:
    """The key inside the phone QR code. Kept between runs so a saved phone page still works."""
    key = load_config().get("phone_key")
    if not key:
        key = secrets.token_urlsafe(16)
        save_config({"phone_key": key})
    return key

def check_trim_range(path: str, start: float, end: float) -> None:
    if start < 0 or end <= start:
        raise HTTPException(status_code=400, detail="وقت النهاية لازم يكون بعد وقت البداية")
    try:
        length = MediaFile(path).info.length
    except Exception:
        return  # Unknown length: let FFmpeg decide.
    if length and start >= length:
        raise HTTPException(status_code=400, detail=f"وقت البداية بعد نهاية الملف (طوله {int(length)} ثانية)")

def validate_file_path(target_dir: str, filename: str) -> str:
    """Validates that filename resolves within target_dir, preventing path traversal."""
    resolved = os.path.realpath(os.path.join(target_dir, filename))
    if not resolved.startswith(os.path.realpath(target_dir) + os.sep) and resolved != os.path.realpath(target_dir):
        raise HTTPException(status_code=400, detail="Invalid file path")
    return resolved

class SimpleRateLimiter:
    """In-memory sliding window rate limiter for public-facing API endpoints."""
    def __init__(self, max_requests: int = 60, window_seconds: float = 60.0):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self.requests: Dict[str, List[float]] = defaultdict(list)

    def is_allowed(self, client_ip: str) -> bool:
        now = time.time()
        cutoff = now - self.window_seconds
        timestamps = [t for t in self.requests[client_ip] if t > cutoff]
        if len(timestamps) >= self.max_requests:
            self.requests[client_ip] = timestamps
            return False
        timestamps.append(now)
        self.requests[client_ip] = timestamps
        return True

search_limiter = SimpleRateLimiter(max_requests=40, window_seconds=60.0)
download_limiter = SimpleRateLimiter(max_requests=60, window_seconds=60.0)
analyze_limiter = SimpleRateLimiter(max_requests=30, window_seconds=60.0)

initial_cfg = load_config()
DEFAULT_DOWNLOAD_DIR = os.path.abspath(initial_cfg.get("download_folder", get_default_download_dir(BASE_DIR)))
os.makedirs(DEFAULT_DOWNLOAD_DIR, exist_ok=True)
os.makedirs(STATIC_DIR, exist_ok=True)

class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def broadcast(self, message: Dict[str, Any]):
        for connection in list(self.active_connections):
            try:
                await connection.send_json(message)
            except Exception:
                self.disconnect(connection)

manager = ConnectionManager()

# Queue and State (initialized in lifespan to avoid asyncio issues on Python 3.12+)
download_queue: Optional[asyncio.Queue] = None
queue_worker_task: Optional[asyncio.Task] = None
main_event_loop: Optional[asyncio.AbstractEventLoop] = None

# Queue Pause / Cancel controls
is_queue_paused: bool = False
queue_resume_event: Optional[asyncio.Event] = None
cancelled_item_ids = set()

session_stats = {
    "total": 0,
    "completed": 0,
    "skipped": 0,
    "failed": 0,
    "in_progress": 0
}

all_items: Dict[str, Dict[str, Any]] = {}
downloader_instance = YouTubeDownloader(output_dir=DEFAULT_DOWNLOAD_DIR)

# Unfinished and scheduled downloads are written down, so closing the app does not lose them.
UNFINISHED = ("queued", "downloading", "error")
waiting: Dict[str, Dict[str, Any]] = {}  # id -> {"due": time, "later": asked for by the user, "request": ...}
waiting_tasks: Dict[str, asyncio.Task] = {}

def _queue_file() -> str:
    return os.path.join(os.path.dirname(CONFIG_FILE), "queue.json")

def save_queue() -> None:
    data = {
        "paused": is_queue_paused,
        "items": [i for i in all_items.values() if i.get("status") in UNFINISHED],
        "waiting": waiting,
    }
    try:
        tmp = _queue_file() + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False)
        os.replace(tmp, _queue_file())
    except OSError as e:
        print(f"Could not save the download queue: {e}")

def restore_queue() -> None:
    """Continues what was left when the app was closed."""
    global is_queue_paused
    try:
        with open(_queue_file(), "r", encoding="utf-8") as f:
            data = json.load(f)
        items = [i for i in data["items"] if i["id"] and i["url"] and i["title"] and i["status"] in UNFINISHED]
        later = {k: {**w, "request": DownloadRequest(**w["request"]).model_dump()} for k, w in data["waiting"].items() if w["due"] > 0}
    except FileNotFoundError:
        return
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as e:
        print(f"Could not read the saved download queue: {e}")
        return
    for item in items:
        all_items[item["id"]] = item
        session_stats["total"] += 1
        if item["status"] == "error":
            session_stats["failed"] += 1
        else:
            item["status"] = "queued"
            download_queue.put_nowait(item)
    if data.get("paused") and items:
        is_queue_paused = True
        queue_resume_event.clear()
    for key, entry in later.items():
        _wait_then_download(key, entry)

def scheduled_list() -> List[Dict[str, Any]]:
    entries = [
        {"id": k, "due": w["due"], "urls": YouTubeDownloader.clean_urls(w["request"]["urls"])}
        for k, w in waiting.items() if w.get("later")
    ]
    return sorted(entries, key=lambda e: e["due"])

def _wait_then_download(key: str, entry: Dict[str, Any]) -> None:
    waiting[key] = entry

    async def run():
        try:
            # Short sleeps: a computer that slept through the time starts as soon as it wakes up.
            while (left := entry["due"] - time.time()) > 0:
                await asyncio.sleep(min(left, 30))
            await resolve_and_enqueue(DownloadRequest(**entry["request"]))
            waiting.pop(key, None)
            save_queue()
            if entry.get("later"):
                await manager.broadcast({"event": "scheduled", "items": scheduled_list()})
        except asyncio.CancelledError:
            raise
        except Exception:
            traceback.print_exc()
        finally:
            waiting_tasks.pop(key, None)

    waiting_tasks[key] = asyncio.create_task(run())
    save_queue()

async def queue_worker():
    """Continuously processes items from the download queue with pause/cancel controls."""
    while True:
        # Check if queue is paused
        await queue_resume_event.wait()

        item = await download_queue.get()
        await queue_resume_event.wait()  # Paused while it was waiting for something to do.
        item_id = item["id"]
        target_folder = item.get("folder") or DEFAULT_DOWNLOAD_DIR

        # Check if cancelled before starting
        if item_id in cancelled_item_ids:
            item["status"] = "cancelled"
            session_stats["skipped"] += 1
            await manager.broadcast({
                "event": "item_cancelled",
                "item_id": item_id,
                "title": item["title"],
                "stats": session_stats
            })
            cancelled_item_ids.discard(item_id)
            save_queue()
            download_queue.task_done()
            continue

        session_stats["in_progress"] += 1
        await manager.broadcast({
            "event": "stats_update",
            "stats": session_stats
        })

        # 1. Smart Skip Existing (matching requested format & video quality)
        requested_format = item.get("audio_format", "mp3")
        requested_quality = item.get("quality", "320")
        existing_file = None if item.get("force") else await asyncio.to_thread(
            downloader_instance.is_already_downloaded,
            item["title"],
            target_folder,
            target_format=requested_format,
            target_quality=requested_quality,
            duration=item.get("duration"),
            name_style=item.get("name_style", "latin"),
        )
        if existing_file:
            await _song_skipped(item, existing_file)
            download_queue.task_done()
            continue

        # 2. Download Item
        item["status"] = "downloading"
        await manager.broadcast({
            "event": "item_started",
            "item_id": item_id,
            "title": item["title"],
            "url": item["url"],
            "index": item.get("playlist_index"),
            "total": item.get("playlist_total"),
            "format": requested_format,
            "quality": item.get("quality", "320"),
            "stats": session_stats
        })

        partial = ""

        def progress_hook(d):
            nonlocal partial
            partial = d.get("tmpfilename") or partial
            if item_id in cancelled_item_ids:
                raise DownloadCancelled()
            status = d.get('status')
            if status == 'downloading':
                downloaded = d.get('downloaded_bytes', 0)
                total = d.get('total_bytes') or d.get('total_bytes_estimate') or 0
                if total and total > 0:
                    percent = round((downloaded / total) * 100, 1)
                else:
                    percent = -1  # Indeterminate stream or long fragmented video
                downloaded_mb = round(downloaded / (1024 * 1024), 1)
                total_mb = round(total / (1024 * 1024), 1) if total and total > 0 else 0
                speed = d.get('_speed_str', '')
                eta = d.get('_eta_str', '')
                info_dict = d.get('info_dict', {})
                title = info_dict.get('title') or item["title"]

                if main_event_loop and main_event_loop.is_running():
                    asyncio.run_coroutine_threadsafe(
                        manager.broadcast({
                            "event": "progress",
                            "item_id": item_id,
                            "percent": percent,
                            "downloaded_mb": downloaded_mb,
                            "total_mb": total_mb,
                            "speed": speed,
                            "eta": eta,
                            "title": title,
                            "status": "downloading"
                        }),
                        main_event_loop
                    )
            elif status == 'finished':
                if main_event_loop and main_event_loop.is_running():
                    asyncio.run_coroutine_threadsafe(
                        manager.broadcast({
                            "event": "progress",
                            "item_id": item_id,
                            "percent": 100,
                            "status": "converting",
                            "stage_text": "جاري تحويل ومعالجة الصوت (FFmpeg)...",
                            "title": item["title"]
                        }),
                        main_event_loop
                    )

        def postprocessor_hook(d):
            pp = d.get('postprocessor', '')
            status = d.get('status')
            if status == 'started':
                stage_text = "دمج صورة الغلاف والبيانات..." if ("Thumbnail" in pp or "Metadata" in pp) else "معالجة وتحسين الصوت..."
                if main_event_loop and main_event_loop.is_running():
                    asyncio.run_coroutine_threadsafe(
                        manager.broadcast({
                            "event": "progress",
                            "item_id": item_id,
                            "percent": 100,
                            "status": "processing",
                            "stage_text": stage_text,
                            "title": item["title"]
                        }),
                        main_event_loop
                    )

        try:
            loop = asyncio.get_running_loop()
            info = await loop.run_in_executor(
                None,
                lambda: downloader_instance.download_item(
                    url=item["url"],
                    quality=item.get("quality", "320"),
                    audio_format=item.get("audio_format", "mp3"),
                    embed_thumbnail=item.get("embed_thumbnail", True),
                    embed_metadata=item.get("embed_metadata", True),
                    rate_limit_kbps=item.get("rate_limit_kbps"),
                    custom_folder=target_folder,
                    name_style=item.get("name_style", "latin"),
                    title=item["title"] if item.get("external") else "",
                    force=item.get("force", False),
                    progress_hook=progress_hook,
                    postprocessor_hook=postprocessor_hook
                )
            )

            final_title = os.path.splitext(info["file_name"])[0] or info.get("title") or item["title"]
            item["status"] = "completed"
            item["file"] = info["file_name"]
            item["title"] = final_title
            session_stats["in_progress"] -= 1
            session_stats["completed"] += 1

            await manager.broadcast({
                "event": "item_completed",
                "item_id": item_id,
                "title": final_title,
                "file": info["file_name"],
                "stats": session_stats
            })
            await _add_to_source_playlist(item, info["file_name"])
        except AlreadyHave as have:
            await _song_skipped(item, have.filename)
        except DownloadCancelled:
            cancelled_item_ids.discard(item_id)
            if partial.endswith(".part"):
                try:
                    os.remove(partial)
                except OSError:
                    pass
            item["status"] = "cancelled"
            session_stats["in_progress"] -= 1
            session_stats["skipped"] += 1
            await manager.broadcast({"event": "item_cancelled", "item_id": item_id, "title": item["title"], "stats": session_stats})
        except Exception as err:
            err_msg = str(err)
            traceback.print_exc()
            item["status"] = "error"
            item["error"] = err_msg
            session_stats["in_progress"] -= 1
            session_stats["failed"] += 1

            await manager.broadcast({
                "event": "item_error",
                "item_id": item_id,
                "title": item["title"],
                "error": err_msg,
                "stats": session_stats
            })
        finally:
            save_queue()
            download_queue.task_done()
            if len(all_items) > 500:
                finished_keys = [k for k, v in list(all_items.items()) if v.get("status") in ("completed", "skipped", "cancelled", "error")]
                for k in finished_keys[:len(all_items) - 200]:
                    all_items.pop(k, None)

async def _song_skipped(item: Dict[str, Any], existing_file: str) -> None:
    item["status"] = "skipped"
    item["existing_file"] = existing_file
    session_stats["in_progress"] -= 1
    session_stats["skipped"] += 1
    save_queue()
    await manager.broadcast({
        "event": "item_skipped",
        "item_id": item["id"],
        "title": item["title"],
        "existing_file": existing_file,
        "stats": session_stats
    })
    await _add_to_source_playlist(item, existing_file)

def _source_playlist(title: str, url: str) -> str:
    """The app's own playlist for a YouTube playlist: a new one, or the one made the last time."""
    listed = urllib.parse.parse_qs(urllib.parse.urlsplit(url).query).get("list")
    source = listed[0] if listed else url
    playlists = load_playlists()
    known = next((p for p in playlists if p.get("source") == source), None)
    if known:
        return known["id"]
    names = {p["name"].casefold() for p in playlists}
    base = name = title.strip()[:80] or "YouTube"
    n = 2
    while name.casefold() in names:
        name, n = f"{base} ({n})", n + 1
    pl = {"id": f"pl_{uuid.uuid4().hex[:8]}", "name": name, "tracks": [], "created_at": int(time.time()), "source": source, "order": {}}
    save_playlists(playlists + [pl])
    return pl["id"]

async def _add_to_source_playlist(item: Dict[str, Any], filename: str) -> None:
    playlists = load_playlists()
    pl = next((p for p in playlists if p["id"] == item.get("playlist_id")), None)
    if not pl or not filename or filename in pl["tracks"]:
        return
    order = pl.setdefault("order", {})
    place = order[filename] = item.get("playlist_index") or 0
    # Songs finish in any order after a retry; each one still goes to its place in the list.
    at = next((i for i, t in enumerate(pl["tracks"]) if order.get(t, 0) > place), len(pl["tracks"]))
    pl["tracks"].insert(at, filename)
    save_playlists(playlists)
    await manager.broadcast({"event": "playlists_changed", "playlists": playlists})

# ==========================================
# REQUEST MODELS
# ==========================================

class AnalyzeRequest(BaseModel):
    url: str

class DownloadRequest(BaseModel):
    urls: str
    quality: str = "320"
    audio_format: Optional[str] = "mp3"
    embed_thumbnail: bool = True
    embed_metadata: bool = True
    rate_limit_kbps: Optional[int] = None
    folder: Optional[str] = None
    selected_urls: Optional[List[str]] = None
    name_style: str = "latin"  # latin, arabic or original: how the file is named
    make_playlist: bool = True

class SearchRequest(BaseModel):
    query: str
    limit: Optional[int] = 12
    kind: Optional[Literal["songs", "playlists"]] = None  # None: playlists when the words ask for one

class TrimRequest(BaseModel):
    filename: str
    start: float
    end: float
    is_ringtone: bool = False
    folder: Optional[str] = None

class EnhanceRequest(BaseModel):
    filename: str
    bass_boost: bool = True
    normalize: bool = True
    folder: Optional[str] = None

class VocalRemoveRequest(BaseModel):
    filename: str
    folder: Optional[str] = None

class PitchSpeedRequest(BaseModel):
    filename: str
    pitch: float = 0.0      # semitones (-6 to +6)
    speed: float = 1.0      # multiplier (0.5 to 2.0)
    folder: Optional[str] = None

class Spatial8DRequest(BaseModel):
    filename: str
    folder: Optional[str] = None

class EqualizerRequest(BaseModel):
    filename: str
    preset: str = "bass_boost"
    folder: Optional[str] = None
    custom_gains: Optional[Dict[str, float]] = None

class SilenceRemoveRequest(BaseModel):
    filename: str
    folder: Optional[str] = None

class VolumeBoostRequest(BaseModel):
    filename: str
    gain_db: float = 6.0
    folder: Optional[str] = None

class BatchConvertRequest(BaseModel):
    target_format: str = "mp3"
    bitrate: str = "320"
    folder: Optional[str] = None

class TagEditRequest(BaseModel):
    filename: str
    title: Optional[str] = None
    artist: Optional[str] = None
    album: Optional[str] = None
    year: Optional[str] = None
    genre: Optional[str] = None
    folder: Optional[str] = None

class SyncMusicRequest(BaseModel):
    filename: str
    playlist_name: Optional[str] = "Mazekty"
    folder: Optional[str] = None

class SyncAllRequest(BaseModel):
    folder: Optional[str] = None
    playlist_name: Optional[str] = "Mazekty"

class SyncAndroidRequest(BaseModel):
    device_id: str
    playlist_ids: List[str] = []
    include_library: bool = False
    include_audio: bool = True
    include_videos: bool = True
    folder: Optional[str] = None

class OpenFolderRequest(BaseModel):
    folder: Optional[str] = None

class ScheduleDownloadRequest(BaseModel):
    download_request: DownloadRequest
    delay_seconds: int

class ConfigUpdateRequest(BaseModel):
    download_folder: Optional[str] = None
    language: Optional[str] = None
    theme_accent: Optional[str] = None
    theme_mode: Optional[str] = None
    usb_sync: Optional[Dict[str, Any]] = None
    ui_prefs: Optional[Dict[str, Any]] = None

class LicenseRequest(BaseModel):
    serial: str

class LibraryRenameRequest(BaseModel):
    filename: str
    new_name: str
    folder: Optional[str] = None

class LibraryDeleteRequest(BaseModel):
    filename: Optional[str] = None
    filenames: List[str] = []
    folder: Optional[str] = None

class RetrySingleRequest(BaseModel):
    item_id: str
    quality: Optional[str] = None
    audio_format: Optional[str] = None
    new_quality: Optional[str] = None
    new_format: Optional[str] = None
    force: bool = False  # download it although the song is in the library

class SaveLrcRequest(BaseModel):
    filename: str
    lyrics: str
    folder: Optional[str] = None

class MergeTracksRequest(BaseModel):
    filenames: List[str]
    crossfade: float = 4.0
    output_filename: Optional[str] = None
    folder: Optional[str] = None

class DenoiseRequest(BaseModel):
    filename: str
    folder: Optional[str] = None

class StemsRequest(BaseModel):
    filename: str
    folder: Optional[str] = None

class IdentifyRequest(BaseModel):
    filename: str
    folder: Optional[str] = None

class VideoExtractAudioRequest(BaseModel):
    filename: str
    target_format: str = "mp3"
    bitrate: str = "320"
    folder: Optional[str] = None

class VideoTrimRequest(BaseModel):
    filename: str
    start: float = 0.0
    end: float = 30.0
    folder: Optional[str] = None

class VideoCompressRequest(BaseModel):
    filename: str
    max_height: int = 720
    folder: Optional[str] = None

class PlaylistCreateRequest(BaseModel):
    name: str

class PlaylistTracksRequest(BaseModel):
    tracks: List[str]

class UsbDriveSyncRequest(BaseModel):
    drive_path: str
    folder_name: Optional[str] = "Mazekty"
    include_audio: bool = True
    include_videos: bool = True
    create_m3u: bool = True
    preserve_order: bool = False
    include_library: bool = False
    playlist_ids: List[str] = []
    mirror: bool = True
    skip_existing: bool = True  # leave out songs that are elsewhere on the drive
    confirm_deletes: bool = False
    folder: Optional[str] = None

# ==========================================
# QUEUE CONTROL ENDPOINTS (FREE FEATURE)
# ==========================================

@app.post("/api/queue/pause")
async def pause_queue():
    global is_queue_paused
    is_queue_paused = True
    queue_resume_event.clear()
    save_queue()
    await manager.broadcast({"event": "queue_paused"})
    return {"status": "paused"}

@app.post("/api/queue/resume")
async def resume_queue():
    global is_queue_paused
    is_queue_paused = False
    queue_resume_event.set()
    save_queue()
    await manager.broadcast({"event": "queue_resumed"})
    return {"status": "resumed"}

@app.post("/api/queue/cancel/{item_id}")
async def cancel_queue_item(item_id: str):
    cancelled_item_ids.add(item_id)
    if item_id in all_items:
        all_items[item_id]["status"] = "cancelled"
        save_queue()
    await manager.broadcast({"event": "item_cancelled", "item_id": item_id})
    return {"status": "cancelled", "item_id": item_id}

@app.get("/api/queue/status")
async def get_queue_status():
    return {
        "is_paused": is_queue_paused,
        "queue_size": download_queue.qsize(),
        "stats": session_stats
    }

@app.post("/api/queue/reset-stats")
async def reset_queue_stats():
    global session_stats
    session_stats = {"total": 0, "completed": 0, "skipped": 0, "failed": 0, "in_progress": 0}
    all_items.clear()
    cancelled_item_ids.clear()
    save_queue()
    await manager.broadcast({"event": "stats_reset", "stats": session_stats})
    return {"status": "reset"}

@app.post("/api/queue/clear-completed")
async def clear_completed_queue():
    to_remove = [k for k, v in list(all_items.items()) if v.get("status") in ("completed", "skipped", "cancelled", "error")]
    for k in to_remove:
        all_items.pop(k, None)
    save_queue()
    await manager.broadcast({"event": "items_cleared", "cleared_ids": to_remove})
    return {"status": "cleared", "count": len(to_remove)}

@app.post("/api/queue/retry-failed")
async def retry_failed_downloads():
    global session_stats
    retried_items = []
    for item_id, item in list(all_items.items()):
        if item.get("status") == "error":
            item["status"] = "queued"
            item.pop("error", None)
            session_stats["failed"] = max(0, session_stats["failed"] - 1)
            await download_queue.put(item)
            retried_items.append(item)

    if retried_items:
        save_queue()
        await manager.broadcast({
            "event": "items_queued",
            "items": retried_items,
            "stats": session_stats,
            "queue_size": download_queue.qsize()
        })
    return {"status": "retried", "count": len(retried_items), "retried_count": len(retried_items)}

@app.post("/api/queue/retry-single")
async def retry_single_download(req: RetrySingleRequest):
    global session_stats
    if req.item_id not in all_items:
        raise HTTPException(status_code=404, detail="Item not found in queue")

    item = all_items[req.item_id]
    if item.get("status") == "error":
        session_stats["failed"] = max(0, session_stats["failed"] - 1)
    if req.force:
        item["force"] = True

    next_quality = req.quality or req.new_quality
    next_format = req.audio_format or req.new_format
    if next_quality:
        item["quality"] = next_quality
    if next_format:
        item["audio_format"] = next_format

    item["status"] = "queued"
    item.pop("error", None)
    cancelled_item_ids.discard(req.item_id)
    await download_queue.put(item)
    save_queue()

    await manager.broadcast({
        "event": "items_queued",
        "items": [item],
        "stats": session_stats,
        "queue_size": download_queue.qsize()
    })
    return {"status": "retried", "item": item}

# ==========================================
# CONFIG & SYSTEM ENDPOINTS
# ==========================================

@app.get("/api/config")
async def get_config():
    cfg = load_config()
    cfg["os_name"] = get_os_name()
    return cfg

@app.post("/api/config")
async def update_config(req: ConfigUpdateRequest):
    updates = {}
    if req.download_folder:
        updates["download_folder"] = os.path.abspath(req.download_folder)
        os.makedirs(updates["download_folder"], exist_ok=True)
    if req.language:
        updates["language"] = req.language
    if req.theme_accent:
        updates["theme_accent"] = req.theme_accent
    if req.theme_mode:
        updates["theme_mode"] = req.theme_mode
    if req.usb_sync is not None:
        updates["usb_sync"] = req.usb_sync
    if req.ui_prefs is not None:
        updates["ui_prefs"] = req.ui_prefs
    return save_config(updates)

@app.post("/api/license/activate")
async def activate_license(req: LicenseRequest):
    serial = req.serial.strip()
    if not check_serial(serial):
        raise HTTPException(status_code=400, detail="السيريال مش صحيح. انسخه كامل من غير ما تنقّص منه حاجة")
    save_config({"license_key": serial})
    cfg = load_config()
    if not cfg["is_pro"]:
        raise HTTPException(status_code=500, detail="السيريال صحيح لكن مقدرتش أحفظه على الجهاز")
    return {"is_pro": True, "license_id": cfg["license_id"]}

@app.post("/api/library/rename")
async def rename_library_file(req: LibraryRenameRequest):
    target_dir = _resolve_target_folder(req.folder)
    try:
        renames = await asyncio.to_thread(rename_media, target_dir, req.filename, req.new_name)
    except LibraryError as e:
        raise HTTPException(status_code=400, detail=str(e))
    _songs_renamed(renames)
    return {"status": "success", "filename": renames.get(req.filename, req.filename), "renamed": renames}

def _songs_renamed(renames: Dict[str, str], in_library: bool = True) -> None:
    """Keeps the moods, and for the library the playlists, of songs that got another name."""
    if not renames:
        return
    if in_library:
        playlists = load_playlists()
        for pl in playlists:
            pl["tracks"] = [renames.get(t, t) for t in pl.get("tracks", [])]
            if pl.get("order"):
                pl["order"] = {renames.get(t, t): n for t, n in pl["order"].items()}
        save_playlists(playlists)
    keys = [(mood_sort.choice_key(os.path.basename(old)), mood_sort.choice_key(os.path.basename(new))) for old, new in renames.items()]
    choices, heard = _load_mood_choices(), _load_library_moods()
    _save_mood_choices({new: choices[old] for old, new in keys if old in choices})
    if any(old in heard for old, _ in keys):
        _write_json(_library_moods_file(), {**heard, **{new: heard[old] for old, new in keys if old in heard}})

class NamesRequest(BaseModel):
    style: str = "latin"
    drive_path: str = ""  # only for the names on a drive
    names: Dict[str, str] = {}  # song -> the name to give it, without its ending

def _style(req: NamesRequest) -> str:
    return "arabic" if req.style == "arabic" else "latin"

def _library_names_file() -> str:
    return os.path.join(os.path.dirname(CONFIG_FILE), "library_names.json")

@app.post("/api/library/names")
async def preview_library_names(req: NamesRequest):
    """The clean names the songs of the library could have. Changes nothing."""
    return await asyncio.to_thread(clean_names.preview, _resolve_target_folder(None), _library_names_file(), _style(req), False)

def _change_library_names(change, *args) -> Dict[str, str]:
    _refuse_while_drive_is_busy()  # It may be copying these files.
    folder = _resolve_target_folder(None)

    def work():
        result = change(folder, _library_names_file(), *args, False, library_job, library_cancel)
        _songs_renamed(result["renamed"])
        return result
    return _start_library_job("names", work)

@app.post("/api/library/names/apply")
async def clean_library_names(req: NamesRequest):
    """Renames songs of the library. Poll /api/library/job."""
    return _change_library_names(clean_names.apply, req.names)

@app.post("/api/library/names/undo")
async def undo_library_names():
    return _change_library_names(clean_names.undo)

def _trash(target_dir: str, names: List[str]) -> Dict[str, Any]:
    deleted, failed = [], []
    for name in names:
        try:
            trash_media(target_dir, name)
            deleted.append(name)
        except LibraryError as e:
            failed.append({"name": name, "error": str(e)})
    return {"deleted": deleted, "failed": failed}

def _replace_in_playlists(changes: Dict[str, Optional[str]]) -> None:
    """Puts another song in the place of each one that is gone, or nothing."""
    playlists = load_playlists()
    for pl in playlists:
        tracks = (changes.get(t, t) for t in pl.get("tracks", []))
        pl["tracks"] = list(dict.fromkeys(t for t in tracks if t))
    save_playlists(playlists)

@app.post("/api/library/delete")
async def delete_library_file(req: LibraryDeleteRequest):
    """Moves files to the recycle bin and takes them out of the playlists."""
    names = list(dict.fromkeys(req.filenames or [req.filename or ""]))
    result = await asyncio.to_thread(_trash, _resolve_target_folder(req.folder), names)
    _replace_in_playlists({n: None for n in result["deleted"]})
    if len(names) == 1 and result["failed"]:
        raise HTTPException(status_code=400, detail=result["failed"][0]["error"])
    return {"status": "success", **result}

# One slow look at the library at a time: "moods" or "duplicates".
library_job: Dict[str, Any] = {"state": "idle"}
library_cancel = threading.Event()

class LibraryMoodRequest(BaseModel):
    moods: Dict[str, str]  # file name -> mood

class CleanDuplicatesRequest(BaseModel):
    groups: List[Dict[str, Any]]  # {"keep": name, "remove": [names]}

def _library_moods_file() -> str:
    return os.path.join(os.path.dirname(CONFIG_FILE), "library_moods.json")

def _load_library_moods() -> Dict[str, List[Any]]:
    """What the app thinks of each song it listened to: {song: [mood, sure]}."""
    try:
        with open(_library_moods_file(), "r", encoding="utf-8") as f:
            return {k: v for k, v in json.load(f).items() if v[0] in mood_sort.MOODS}
    except (OSError, ValueError, AttributeError, TypeError, IndexError, KeyError):
        return {}

def _with_names(files: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Adds the singer and title to show. The files keep their own names."""
    style = "arabic" if (load_config().get("ui_prefs") or {}).get("names") == "arabic" else "latin"
    for f in files:
        name = clean_name(os.path.splitext(f["name"])[0], style, f["artist"])
        f["shown_artist"], f["shown_title"] = name.artist, name.title
    return files

def _with_moods(files: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    heard, choices = _load_library_moods(), _load_mood_choices()
    for f in files:
        key = mood_sort.choice_key(f["name"])
        f["mood"], f["mood_sure"] = (choices[key], True) if key in choices else heard.get(key, [None, False])
    return files

def _start_library_job(kind: str, work) -> Dict[str, str]:
    if library_job["state"] == "running":
        raise HTTPException(status_code=409, detail="فيه فحص شغال على المكتبة، استنى لما يخلص")
    library_job.clear()
    library_job.update(state="running", kind=kind, done=0, total=0, current="")
    library_cancel.clear()

    def run():
        try:
            library_job.update(state="done", result=work())
        except mood_sort.SyncCancelled:
            library_job.update(state="cancelled")
        except Exception as e:
            traceback.print_exc()
            library_job.update(state="error", message=str(e))

    threading.Thread(target=run, daemon=True).start()
    return {"status": "started"}

@app.get("/api/library/job")
async def library_job_status():
    return dict(library_job)

@app.post("/api/library/job/cancel")
async def cancel_library_job():
    library_cancel.set()
    return {"status": "cancelling"}

@app.post("/api/library/moods/scan")
async def scan_library_moods():
    """Listens to the songs that have no mood yet."""
    folder = _resolve_target_folder(None)

    def work():
        files = _with_moods(list_media(folder))
        names = {f["name"] for f in files if not f["is_video"] and not f["parent"] and not f["mood"]}
        songs = mood_sort.scan(folder, False, {}, library_job, library_cancel, only=names)
        moods = {**_load_library_moods(), **{mood_sort.choice_key(s["name"]): [s["mood"], s["sure"]] for s in songs}}
        _write_json(_library_moods_file(), moods)
        return {"songs": len(songs)}
    return _start_library_job("moods", work)

@app.post("/api/library/moods")
async def set_library_moods(req: LibraryMoodRequest):
    if any(m not in mood_sort.MOODS for m in req.moods.values()):
        raise HTTPException(status_code=400, detail="مود غير معروف")
    _save_mood_choices({mood_sort.choice_key(name): mood for name, mood in req.moods.items()})
    return {"status": "success"}

@app.post("/api/library/duplicates")
async def find_library_duplicates():
    """Looks for songs that are there twice. Poll /api/library/job."""
    folder = _resolve_target_folder(None)

    def work():
        files = {f["name"]: f for f in list_media(folder) if not f["is_video"]}
        groups = duplicates.find(folder, list(files), library_job, library_cancel)
        used = [t for pl in load_playlists() for t in pl.get("tracks", [])]

        def worth(name):  # the copy to keep: in playlists, with its singer in the name, then the better sound
            f = files[name]
            return used.count(name), " - " in name, round(f["size_mb"] / max(f["duration"], 1), 3), f["has_cover"], f["size_mb"]
        return {"groups": [sorted(g, key=worth, reverse=True) for g in groups]}
    return _start_library_job("duplicates", work)

@app.post("/api/library/duplicates/clean")
async def clean_library_duplicates(req: CleanDuplicatesRequest):
    """Moves the extra copies to the recycle bin. Playlists get the copy that stays."""
    folder = _resolve_target_folder(None)
    keeps: Dict[str, str] = {}
    for group in req.groups:
        keep = group.get("keep")
        if not isinstance(keep, str) or not os.path.isfile(validate_file_path(folder, keep)):
            raise HTTPException(status_code=400, detail="الأغنية اللي هتفضل مش موجودة")
        keeps.update({name: keep for name in group.get("remove", []) if isinstance(name, str)})
    if set(keeps) & set(keeps.values()):
        raise HTTPException(status_code=400, detail="مينفعش نفس الأغنية تفضل وتتمسح")
    result = await asyncio.to_thread(_trash, folder, list(keeps))
    _replace_in_playlists({n: keeps[n] for n in result["deleted"]})
    return {"status": "success", **result}

@app.post("/api/select-folder")
async def select_folder(save: bool = True):
    """Opens the folder chooser. save=false only returns the choice (e.g. a USB target)."""
    cfg = load_config()
    current_dir = cfg.get("download_folder", DEFAULT_DOWNLOAD_DIR)
    loop = asyncio.get_running_loop()
    chosen = await loop.run_in_executor(None, lambda: choose_folder_dialog(initial_dir=current_dir))
    if chosen:
        if save:
            save_config({"download_folder": chosen})
        return {"folder": chosen}
    return {"folder": None}

@app.post("/api/open-folder")
async def open_folder(req: OpenFolderRequest):
    cfg = load_config()
    target_dir = os.path.abspath(req.folder) if req.folder and req.folder.strip() else cfg.get("download_folder", DEFAULT_DOWNLOAD_DIR)
    os.makedirs(target_dir, exist_ok=True)
    success = open_folder_in_explorer(target_dir)
    return {"status": "opened" if success else "failed", "folder": target_dir}

# ==========================================
# FREE FEATURES: ID3 TAGS, M3U EXPORT, VOLUME
# ==========================================

@app.get("/api/tags")
async def get_tags_endpoint(filename: str, folder: Optional[str] = None):
    cfg = load_config()
    target_dir = os.path.abspath(folder) if folder and folder.strip() else cfg.get("download_folder", DEFAULT_DOWNLOAD_DIR)
    file_path = validate_file_path(target_dir, filename)
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="File not found")
    return YouTubeDownloader.get_audio_tags(file_path)

@app.post("/api/tags")
async def save_tags_endpoint(req: TagEditRequest):
    cfg = load_config()
    target_dir = os.path.abspath(req.folder) if req.folder and req.folder.strip() else cfg.get("download_folder", DEFAULT_DOWNLOAD_DIR)
    file_path = validate_file_path(target_dir, req.filename)
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="File not found")

    tags = {k: v for k, v in req.model_dump().items() if k not in ["filename", "folder"] and v is not None}
    success = YouTubeDownloader.save_audio_tags(file_path, tags)
    if success:
        return {"status": "success", "tags": tags}
    raise HTTPException(status_code=500, detail="Could not save audio tags")

@app.post("/api/export-m3u")
async def export_m3u_endpoint(req: SyncAllRequest, request: Request):
    from_phone = not is_this_computer(request.client.host if request.client else "")
    target_dir = _resolve_target_folder(None if from_phone else req.folder)
    try:
        m3u_path = YouTubeDownloader.export_m3u_playlist(target_dir)
        return {"status": "success", "file": os.path.basename(m3u_path), "path": m3u_path}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/boost-volume")
async def boost_volume_endpoint(req: VolumeBoostRequest):
    cfg = load_config()
    target_dir = os.path.abspath(req.folder) if req.folder and req.folder.strip() else cfg.get("download_folder", DEFAULT_DOWNLOAD_DIR)
    input_file = validate_file_path(target_dir, req.filename)
    if not os.path.exists(input_file):
        raise HTTPException(status_code=404, detail="File not found")

    base, ext = os.path.splitext(req.filename)
    out_name = f"{base}_boosted{ext}"
    output_file = os.path.join(target_dir, out_name)

    loop = asyncio.get_running_loop()
    try:
        await loop.run_in_executor(
            None,
            lambda: YouTubeDownloader.boost_volume(input_file, output_file, gain_db=req.gain_db)
        )
        return {"status": "success", "filename": out_name}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ==========================================
# PRO STUDIO FEATURES
# ==========================================

@app.post("/api/vocal-remove")
async def vocal_remove_endpoint(req: VocalRemoveRequest):
    cfg = load_config()
    target_dir = os.path.abspath(req.folder) if req.folder and req.folder.strip() else cfg.get("download_folder", DEFAULT_DOWNLOAD_DIR)
    input_file = validate_file_path(target_dir, req.filename)
    if not os.path.exists(input_file):
        raise HTTPException(status_code=404, detail="File not found")

    base, _ = os.path.splitext(req.filename)
    out_name = f"{base}_karaoke_inst.mp3"
    output_file = os.path.join(target_dir, out_name)

    loop = asyncio.get_running_loop()
    try:
        await loop.run_in_executor(
            None,
            lambda: YouTubeDownloader.remove_vocals(input_file, output_file)
        )
        return {"status": "success", "filename": out_name}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/pitch-speed")
async def pitch_speed_endpoint(req: PitchSpeedRequest):
    cfg = load_config()
    target_dir = os.path.abspath(req.folder) if req.folder and req.folder.strip() else cfg.get("download_folder", DEFAULT_DOWNLOAD_DIR)
    input_file = validate_file_path(target_dir, req.filename)
    if not os.path.exists(input_file):
        raise HTTPException(status_code=404, detail="File not found")

    base, _ = os.path.splitext(req.filename)
    out_name = f"{base}_pitch_{req.pitch:+0.1f}_speed_{req.speed:.1f}x.mp3"
    output_file = os.path.join(target_dir, out_name)

    loop = asyncio.get_running_loop()
    try:
        await loop.run_in_executor(
            None,
            lambda: YouTubeDownloader.change_pitch_and_speed(input_file, output_file, req.pitch, req.speed)
        )
        return {"status": "success", "filename": out_name}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/spatial-8d")
async def spatial_8d_endpoint(req: Spatial8DRequest):
    cfg = load_config()
    target_dir = os.path.abspath(req.folder) if req.folder and req.folder.strip() else cfg.get("download_folder", DEFAULT_DOWNLOAD_DIR)
    input_file = validate_file_path(target_dir, req.filename)
    if not os.path.exists(input_file):
        raise HTTPException(status_code=404, detail="File not found")

    base, _ = os.path.splitext(req.filename)
    out_name = f"{base}_8D_spatial.mp3"
    output_file = os.path.join(target_dir, out_name)

    loop = asyncio.get_running_loop()
    try:
        await loop.run_in_executor(
            None,
            lambda: YouTubeDownloader.spatial_8d(input_file, output_file)
        )
        return {"status": "success", "filename": out_name}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/equalizer")
async def equalizer_endpoint(req: EqualizerRequest):
    cfg = load_config()
    target_dir = os.path.abspath(req.folder) if req.folder and req.folder.strip() else cfg.get("download_folder", DEFAULT_DOWNLOAD_DIR)
    input_file = validate_file_path(target_dir, req.filename)
    if not os.path.exists(input_file):
        raise HTTPException(status_code=404, detail="File not found")

    base, _ = os.path.splitext(req.filename)
    out_name = f"{base}_eq_{req.preset}.mp3"
    output_file = os.path.join(target_dir, out_name)

    loop = asyncio.get_running_loop()
    try:
        await loop.run_in_executor(
            None,
            lambda: YouTubeDownloader.apply_equalizer(input_file, output_file, req.preset, req.custom_gains)
        )
        return {"status": "success", "filename": out_name}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/remove-silence")
async def remove_silence_endpoint(req: SilenceRemoveRequest):
    cfg = load_config()
    target_dir = os.path.abspath(req.folder) if req.folder and req.folder.strip() else cfg.get("download_folder", DEFAULT_DOWNLOAD_DIR)
    input_file = validate_file_path(target_dir, req.filename)
    if not os.path.exists(input_file):
        raise HTTPException(status_code=404, detail="File not found")

    base, ext = os.path.splitext(req.filename)
    out_name = f"{base}_clean_silence{ext}"
    output_file = os.path.join(target_dir, out_name)

    loop = asyncio.get_running_loop()
    try:
        await loop.run_in_executor(
            None,
            lambda: YouTubeDownloader.remove_silence(input_file, output_file)
        )
        return {"status": "success", "filename": out_name}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/batch-convert")
async def batch_convert_endpoint(req: BatchConvertRequest):
    cfg = load_config()
    target_dir = os.path.abspath(req.folder) if req.folder and req.folder.strip() else cfg.get("download_folder", DEFAULT_DOWNLOAD_DIR)
    loop = asyncio.get_running_loop()
    try:
        res = await loop.run_in_executor(
            None,
            lambda: YouTubeDownloader.batch_convert(target_dir, req.target_format, req.bitrate)
        )
        return res
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/replace-artwork")
async def replace_artwork_endpoint(
    filename: str = Form(...),
    folder: Optional[str] = Form(None),
    image: UploadFile = File(...)
):
    cfg = load_config()
    target_dir = os.path.abspath(folder) if folder and folder.strip() else cfg.get("download_folder", DEFAULT_DOWNLOAD_DIR)
    audio_file = os.path.join(target_dir, filename)
    if not os.path.exists(audio_file):
        raise HTTPException(status_code=404, detail="Audio file not found")

    temp_img_path = os.path.join(target_dir, f"_temp_art_{uuid.uuid4().hex[:6]}.jpg")
    try:
        with open(temp_img_path, "wb") as f:
            f.write(await image.read())

        success = YouTubeDownloader.replace_artwork(audio_file, temp_img_path)
        if success:
            return {"status": "success", "filename": filename}
        raise HTTPException(status_code=500, detail="Could not replace album art")
    finally:
        if os.path.exists(temp_img_path):
            os.remove(temp_img_path)

@app.get("/api/lyrics")
async def get_lyrics_endpoint(title: Optional[str] = None, artist: Optional[str] = None, url: Optional[str] = None):
    loop = asyncio.get_running_loop()
    if title:
        res = await loop.run_in_executor(None, lambda: YouTubeDownloader.fetch_synced_lyrics(title, artist))
        if res.get("found"):
            return res
    if url:
        yt_res = await loop.run_in_executor(None, lambda: YouTubeDownloader.extract_lyrics(url))
        return yt_res
    return {"found": False, "error": "No lyrics found"}

@app.post("/api/lyrics/save-lrc")
async def save_lrc_endpoint(req: SaveLrcRequest):
    cfg = load_config()
    target_dir = os.path.abspath(req.folder) if req.folder and req.folder.strip() else cfg.get("download_folder", DEFAULT_DOWNLOAD_DIR)
    file_path = validate_file_path(target_dir, req.filename)
    loop = asyncio.get_running_loop()
    try:
        lrc_file = await loop.run_in_executor(None, lambda: YouTubeDownloader.save_lrc_file(file_path, req.lyrics))
        return {"status": "success", "file": os.path.basename(lrc_file)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/studio/merge")
async def merge_tracks_endpoint(req: MergeTracksRequest):
    cfg = load_config()
    target_dir = os.path.abspath(req.folder) if req.folder and req.folder.strip() else cfg.get("download_folder", DEFAULT_DOWNLOAD_DIR)
    full_paths = [validate_file_path(target_dir, f) for f in req.filenames]
    out_name = req.output_filename or f"Mazekty_DJ_Mix_{int(time.time())}.mp3"
    if not out_name.lower().endswith(".mp3"):
        out_name += ".mp3"
    out_path = os.path.join(target_dir, out_name)

    loop = asyncio.get_running_loop()
    try:
        await loop.run_in_executor(
            None,
            lambda: YouTubeDownloader.merge_audio_tracks(full_paths, req.crossfade, out_path)
        )
        return {"status": "success", "filename": out_name}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/studio/denoise")
async def denoise_endpoint(req: DenoiseRequest):
    cfg = load_config()
    target_dir = os.path.abspath(req.folder) if req.folder and req.folder.strip() else cfg.get("download_folder", DEFAULT_DOWNLOAD_DIR)
    input_file = validate_file_path(target_dir, req.filename)
    if not os.path.exists(input_file):
        raise HTTPException(status_code=404, detail="File not found")

    base, _ = os.path.splitext(req.filename)
    out_name = f"{base}_denoised.mp3"
    out_path = os.path.join(target_dir, out_name)

    loop = asyncio.get_running_loop()
    try:
        await loop.run_in_executor(
            None,
            lambda: YouTubeDownloader.denoise_audio(input_file, out_path)
        )
        return {"status": "success", "filename": out_name}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/studio/stems")
async def stems_endpoint(req: StemsRequest):
    cfg = load_config()
    target_dir = os.path.abspath(req.folder) if req.folder and req.folder.strip() else cfg.get("download_folder", DEFAULT_DOWNLOAD_DIR)
    input_file = validate_file_path(target_dir, req.filename)
    if not os.path.exists(input_file):
        raise HTTPException(status_code=404, detail="File not found")

    loop = asyncio.get_running_loop()
    try:
        res = await loop.run_in_executor(
            None,
            lambda: YouTubeDownloader.separate_stems(input_file, target_dir)
        )
        return {"status": "success", "stems": res}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/studio/identify")
async def identify_endpoint(req: IdentifyRequest):
    cfg = load_config()
    target_dir = os.path.abspath(req.folder) if req.folder and req.folder.strip() else cfg.get("download_folder", DEFAULT_DOWNLOAD_DIR)
    input_file = validate_file_path(target_dir, req.filename)
    if not os.path.exists(input_file):
        raise HTTPException(status_code=404, detail="File not found")

    loop = asyncio.get_running_loop()
    try:
        res = await loop.run_in_executor(
            None,
            lambda: YouTubeDownloader.identify_audio(input_file)
        )
        return res
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ==========================================
# SCHEDULED DOWNLOAD TIMER (PRO FEATURE)
# ==========================================

@app.post("/api/schedule-download")
async def schedule_download_endpoint(req: ScheduleDownloadRequest):
    if not YouTubeDownloader.clean_urls(req.download_request.urls):
        raise HTTPException(status_code=400, detail="مفيش رابط صالح للجدولة")
    request = req.download_request.model_copy(update={"folder": _resolve_target_folder(req.download_request.folder)})
    due = time.time() + max(0, req.delay_seconds)
    _wait_then_download(f"later_{uuid.uuid4().hex[:8]}", {"due": due, "later": True, "request": request.model_dump()})
    await manager.broadcast({"event": "scheduled", "items": scheduled_list()})
    return {"status": "scheduled", "due": due}

@app.delete("/api/schedule-download/{key}")
async def cancel_scheduled_download(key: str):
    if not waiting.get(key, {}).get("later"):
        raise HTTPException(status_code=404, detail="الموعد ده مش موجود")
    waiting.pop(key)
    task = waiting_tasks.pop(key, None)
    if task:
        task.cancel()
    save_queue()
    await manager.broadcast({"event": "scheduled", "items": scheduled_list()})
    return {"status": "cancelled"}

# ==========================================
# SEARCH & TRIM & ENHANCE & SYNC
# ==========================================

@app.post("/api/search")
async def search_youtube_endpoint(req: SearchRequest, request: Request):
    client_ip = request.client.host if request.client else "127.0.0.1"
    if not search_limiter.is_allowed(client_ip):
        raise HTTPException(status_code=429, detail="Too many search requests. Please wait a moment.")
    query = req.query.strip()
    if not query:
        return {"results": []}

    kind = req.kind or "songs"
    if not req.kind:
        named = listen.playlist_wanted(query)
        if named:
            query, kind = named, "playlists"

    loop = asyncio.get_running_loop()
    results = await loop.run_in_executor(
        None,
        lambda: downloader_instance.search_youtube(query=query, limit=req.limit or 12, playlists=kind == "playlists")
    )
    return {"results": results, "query": query, "kind": kind}

MAX_RECORDING_BYTES = 5 * 1024 * 1024

@app.post("/api/listen")
async def listen_endpoint(recording: UploadFile = File(...), language: str = Form("ar")):
    """What was said, or which song is playing, in a short recording. The recording is not kept."""
    data = await recording.read(MAX_RECORDING_BYTES + 1)
    if len(data) > MAX_RECORDING_BYTES:
        raise HTTPException(status_code=413, detail="التسجيل طويل، خليه في حدود 10 ثواني")
    try:
        return await run_in_threadpool(listen.listen, data, language)
    except listen.ListenError as e:
        raise HTTPException(status_code=502, detail=str(e))

@app.post("/api/trim")
async def trim_audio_endpoint(req: TrimRequest):
    cfg = load_config()
    target_dir = os.path.abspath(req.folder) if req.folder and req.folder.strip() else cfg.get("download_folder", DEFAULT_DOWNLOAD_DIR)
    input_file = validate_file_path(target_dir, req.filename)

    if not os.path.exists(input_file):
        raise HTTPException(status_code=404, detail="الملف غير موجود")
    check_trim_range(input_file, req.start, req.end)

    base, _ = os.path.splitext(req.filename)
    out_filename = f"{base}_ringtone.m4r" if req.is_ringtone else f"{base}_trimmed.mp3"
    output_file = os.path.join(target_dir, out_filename)

    loop = asyncio.get_running_loop()
    try:
        await loop.run_in_executor(
            None,
            lambda: YouTubeDownloader.trim_audio(
                input_file=input_file,
                start_sec=req.start,
                end_sec=req.end,
                output_file=output_file,
                is_ringtone=req.is_ringtone
            )
        )
        return {"status": "success", "filename": out_filename, "folder": target_dir}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/enhance")
async def enhance_audio_endpoint(req: EnhanceRequest):
    cfg = load_config()
    target_dir = os.path.abspath(req.folder) if req.folder and req.folder.strip() else cfg.get("download_folder", DEFAULT_DOWNLOAD_DIR)
    input_file = validate_file_path(target_dir, req.filename)

    if not os.path.exists(input_file):
        raise HTTPException(status_code=404, detail="الملف غير موجود")

    base, _ = os.path.splitext(req.filename)
    out_filename = f"{base}_studio_enhanced.mp3"
    output_file = os.path.join(target_dir, out_filename)

    loop = asyncio.get_running_loop()
    try:
        await loop.run_in_executor(
            None,
            lambda: YouTubeDownloader.enhance_audio(
                input_file=input_file,
                output_file=output_file,
                bass_boost=req.bass_boost,
                normalize=req.normalize
            )
        )
        return {"status": "success", "filename": out_filename, "folder": target_dir}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/sync-music")
@app.post("/api/sync/apple-music")
async def sync_music_endpoint(req: SyncMusicRequest):
    cfg = load_config()
    target_dir = os.path.abspath(req.folder) if req.folder and req.folder.strip() else cfg.get("download_folder", DEFAULT_DOWNLOAD_DIR)
    file_path = validate_file_path(target_dir, req.filename)

    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="الملف غير موجود")

    loop = asyncio.get_running_loop()
    res = await loop.run_in_executor(
        None,
        lambda: sync_to_system_music_library(file_path=file_path, playlist_name=req.playlist_name or "Mazekty")
    )

    if res.get("success"):
        return {"status": "success", "message": res.get("message"), "playlist": res.get("playlist")}
    else:
        raise HTTPException(status_code=500, detail=res.get("message", "تعذر ربط الملف مع مشغل الموسيقى."))

@app.post("/api/sync-all-music")
@app.post("/api/sync/apple-music-all")
async def sync_all_music_endpoint(req: SyncAllRequest):
    """Batch import all audio files in the folder to System / Apple Music under a playlist."""
    cfg = load_config()
    target_dir = os.path.abspath(req.folder) if req.folder and req.folder.strip() else cfg.get("download_folder", DEFAULT_DOWNLOAD_DIR)

    loop = asyncio.get_running_loop()
    res = await loop.run_in_executor(
        None,
        lambda: YouTubeDownloader.sync_all_to_apple_music(folder_path=target_dir, playlist_name=req.playlist_name or "Mazekty")
    )
    return res

# ==========================================
# MOBILE & IPHONE SYNC ENDPOINTS
# ==========================================

@app.get("/mobile")
async def get_mobile_page():
    """Serves the mobile web player and downloader optimized for iOS Safari."""
    mobile_html_path = os.path.join(STATIC_DIR, "mobile.html")
    if os.path.exists(mobile_html_path):
        return FileResponse(mobile_html_path, media_type="text/html")
    raise HTTPException(status_code=404, detail="Mobile page not found")

@app.get("/api/mobile/info")
async def get_mobile_info(request: Request, ip: Optional[str] = None):
    """Returns local network URL for QR Code and iPhone connectivity."""
    all_ips = get_all_local_ips()
    primary_ip = ip if (ip and ip in all_ips) else get_local_ip()
    port = request.url.port or 8000
    return {
        "local_ip": primary_ip,
        "available_ips": all_ips,
        "port": port,
        "mobile_url": f"http://{primary_ip}:{port}/mobile?k={get_phone_key()}"
    }

@app.get("/api/mobile/playlists")
async def get_mobile_playlists():
    """The phone page may read the playlists, but not change them."""
    return {"playlists": [{"id": p["id"], "name": p["name"], "tracks": p.get("tracks", [])} for p in load_playlists()]}

@app.get("/api/mobile/download-zip")
async def download_mobile_zip(folder: Optional[str] = None, playlist: Optional[str] = None):
    """Packages all audio files, or one playlist, into a single ZIP for instant iPhone Files app download."""
    if playlist:
        return await download_single_playlist_zip_api(playlist)
    cfg = load_config()
    target_dir = os.path.abspath(folder) if folder and folder.strip() else cfg.get("download_folder", DEFAULT_DOWNLOAD_DIR)
    loop = asyncio.get_running_loop()
    try:
        zip_path = await loop.run_in_executor(
            None,
            lambda: YouTubeDownloader.create_playlist_zip(target_dir)
        )
        return FileResponse(zip_path, media_type="application/zip", filename="Mazekty_Playlist_Mobile.zip")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/sync/devices")
async def get_connected_devices():
    """Detects both iOS (iPhone/iPad) and Android mobile devices connected via USB."""
    loop = asyncio.get_running_loop()
    devices = await loop.run_in_executor(None, detect_all_connected_mobile_devices)
    ios_count = sum(1 for d in devices if d.get("platform") == "ios")
    android_count = sum(1 for d in devices if d.get("platform") == "android")
    return {
        "devices": devices,
        "count": len(devices),
        "ios_count": ios_count,
        "android_count": android_count
    }

@app.post("/api/sync/trigger-ios")
async def trigger_ios_sync_endpoint():
    """Triggers Finder sync for connected iOS devices on macOS."""
    loop = asyncio.get_running_loop()
    res = await loop.run_in_executor(None, trigger_finder_ios_sync)
    return res

android_job: Dict[str, Any] = {"state": "idle"}
android_cancel = threading.Event()

@app.post("/api/sync/android")
async def start_android_sync(req: SyncAndroidRequest):
    """Sends playlists and/or the library to an Android phone on a cable. Poll /status."""
    if android_job["state"] == "running":
        raise HTTPException(status_code=409, detail="فيه نقل شغال للموبايل، استنى لما يخلص")
    _, sources = _chosen_sources(req)
    android_job.clear()
    android_job.update(state="running", done_files=0, total_files=0, done_bytes=0, total_bytes=0, current="")
    android_cancel.clear()

    def run():
        try:
            android_job.update(state="done", result=android_sync.send(req.device_id, sources, android_job, android_cancel))
        except SyncError as e:
            android_job.update(state="error", message=str(e))
        except Exception as e:
            traceback.print_exc()
            android_job.update(state="error", message=str(e))

    threading.Thread(target=run, daemon=True).start()
    return {"status": "started"}

@app.get("/api/sync/android/status")
async def android_sync_status():
    return dict(android_job)

@app.post("/api/sync/android/cancel")
async def cancel_android_sync():
    android_cancel.set()
    return {"status": "cancelling"}

# ==========================================
# CAR USB FLASH DRIVE SYNC ENDPOINTS
# ==========================================

@app.get("/api/sync/usb-drives")
async def get_usb_storage_drives():
    """Detects removable USB flash drives for Car stereo & offline media sync."""
    loop = asyncio.get_running_loop()
    drives = await loop.run_in_executor(None, detect_usb_storage_drives)
    return {"drives": drives, "count": len(drives)}

usb_sync_job: Dict[str, Any] = {"state": "idle"}
usb_sync_cancel = threading.Event()
mood_job: Dict[str, Any] = {"state": "idle"}
mood_cancel = threading.Event()

def _refuse_while_drive_is_busy():
    if "running" in (usb_sync_job["state"], mood_job["state"]):
        raise HTTPException(status_code=409, detail="في عملية شغالة على الفلاشة، استنى لما تخلص")

def _chosen_sources(req):
    """(download folder, what to send) for the playlists and the library ticked by the user."""
    target_dir = _resolve_target_folder(req.folder)
    if not os.path.isdir(target_dir):
        raise HTTPException(status_code=404, detail="مجلد التحميل غير موجود")

    audio_exts = (".mp3", ".m4a", ".flac", ".wav", ".m4r", ".aac")
    video_exts = (".mp4",)
    allowed_exts = (audio_exts if req.include_audio else ()) + (video_exts if req.include_videos else ())
    if not allowed_exts:
        raise HTTPException(status_code=400, detail="اختر نوع الوسائط (صوت أو فيديو) للمزامنة")

    playlists = {p["id"]: p for p in load_playlists()}
    sources: List[Source] = []
    if req.include_library:
        names = sorted((e.name for e in os.scandir(target_dir) if e.is_file()), key=str.lower)
        sources.append(Source(LIBRARY_ID, "Library", [
            (n, os.path.join(target_dir, n)) for n in names if n.lower().endswith(allowed_exts)
        ]))
    for pid in dict.fromkeys(req.playlist_ids):
        pl = playlists.get(pid)
        if not pl:
            raise HTTPException(status_code=404, detail="قائمة التشغيل غير موجودة")
        sources.append(Source(pid, pl["name"], [
            (t, validate_file_path(target_dir, t)) for t in pl.get("tracks", []) if t.lower().endswith(allowed_exts)
        ]))
    if not sources:
        raise HTTPException(status_code=400, detail="اختر قائمة تشغيل واحدة على الأقل للمزامنة")
    return target_dir, sources

def _plan_usb_sync(req: UsbDriveSyncRequest):
    target_dir, sources = _chosen_sources(req)
    known_ids = {p["id"] for p in load_playlists()}
    try:
        return build_plan(
            drive_path=req.drive_path,
            root_name=req.folder_name or "Mazekty",
            sources=sources,
            known_ids=known_ids,
            source_dir=target_dir,
            mirror=req.mirror,
            create_m3u=req.create_m3u,
            number_files=req.preserve_order,
            elsewhere=duplicates.on_drive(req.drive_path, req.folder_name or "Mazekty") if req.skip_existing else None,
        )
    except SyncError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except OSError as e:
        raise HTTPException(status_code=400, detail=f"تعذرت قراءة الفلاشة: {e.strerror or e}")

@app.post("/api/sync/usb-drive/plan")
async def plan_usb_drive_sync(req: UsbDriveSyncRequest):
    """Previews a sync: what would be copied, renamed and deleted. Changes nothing."""
    loop = asyncio.get_running_loop()
    plan = await loop.run_in_executor(None, _plan_usb_sync, req)
    return plan.summary()

def _run_usb_sync(plan) -> None:
    try:
        result = execute_plan(plan, usb_sync_job, usb_sync_cancel)
        usb_sync_job.update(state="cancelled" if result["cancelled"] else "done", result=result)
    except SyncError as e:
        usb_sync_job.update(state="error", message=str(e))
    except Exception as e:
        traceback.print_exc()
        usb_sync_job.update(state="error", message=str(e))

@app.post("/api/sync/usb-drive")
async def start_usb_drive_sync(req: UsbDriveSyncRequest):
    """Starts syncing playlists and/or the library to a USB drive. Poll /status for progress."""
    _refuse_while_drive_is_busy()
    usb_sync_job.clear()
    usb_sync_job["state"] = "running"
    usb_sync_cancel.clear()
    started = False
    try:
        loop = asyncio.get_running_loop()
        plan = await loop.run_in_executor(None, _plan_usb_sync, req)
        if plan.delete_names and not req.confirm_deletes:
            raise HTTPException(status_code=409, detail="المزامنة ستحذف ملفات من الفلاشة وتحتاج تأكيداً")
        threading.Thread(target=_run_usb_sync, args=(plan,), daemon=True).start()
        started = True
    finally:
        if not started:
            usb_sync_job.clear()
            usb_sync_job["state"] = "idle"
    return {"status": "started"}

@app.get("/api/sync/usb-drive/status")
async def usb_drive_sync_status():
    return dict(usb_sync_job)

@app.post("/api/sync/usb-drive/cancel")
async def cancel_usb_drive_sync():
    usb_sync_cancel.set()
    return {"status": "cancelling"}

class MoodRequest(BaseModel):
    drive_path: str
    include_folders: bool = False

class MoodApplyRequest(BaseModel):
    drive_path: str
    moods: Dict[str, str]  # song's place on the drive -> mood
    names: Dict[str, str]  # mood -> folder name
    changed: List[str] = []  # the songs whose mood the user picked
    other_names: Dict[str, List[str]] = {}  # mood -> what its folder is called in other languages

def _mood_choices_file() -> str:
    return os.path.join(os.path.dirname(CONFIG_FILE), "moods.json")

def _load_mood_choices() -> Dict[str, str]:
    try:
        with open(_mood_choices_file(), "r", encoding="utf-8") as f:
            raw = json.load(f)
        return {k: v for k, v in raw.items() if v in mood_sort.MOODS}
    except (OSError, ValueError, AttributeError, TypeError):
        return {}

def _write_json(path: str, data: Any) -> None:
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False)
    os.replace(tmp, path)

def _save_mood_choices(picked: Dict[str, str]) -> None:
    """The user's own picks are used the next time the same song turns up, here or on any drive."""
    if picked:
        _write_json(_mood_choices_file(), {**_load_mood_choices(), **picked})

async def _on_drive(drive_path: str, work):
    """Runs work(root) in a thread and turns its problems into messages for the user."""
    def run():
        try:
            return work(mood_sort.check_drive(drive_path, _resolve_target_folder(None)))
        except SyncError as e:
            raise HTTPException(status_code=400, detail=str(e))
        except OSError as e:
            raise HTTPException(status_code=400, detail=f"تعذرت قراءة الفلاشة: {e.strerror or e}")
    return await asyncio.get_running_loop().run_in_executor(None, run)

@app.post("/api/sync/moods/overview")
async def drive_overview(req: MoodRequest):
    """Used and free space, and how the songs on the drive are arranged."""
    return await _on_drive(req.drive_path, mood_sort.overview)

def _start_mood_job(kind: str, work) -> Dict[str, str]:
    """Runs work() in the background. Follow it at /status."""
    _refuse_while_drive_is_busy()
    mood_job.clear()
    mood_job.update(state="running", kind=kind, done=0, total=0, current="")
    mood_cancel.clear()

    def run():
        try:
            mood_job.update(state="done", result=work())
        except mood_sort.SyncCancelled:
            mood_job.update(state="cancelled")
        except Exception as e:
            if not isinstance(e, SyncError):
                traceback.print_exc()
            mood_job.update(state="error", message=str(e))

    threading.Thread(target=run, daemon=True).start()
    return {"status": "started"}

@app.post("/api/sync/moods/scan")
async def start_mood_scan(req: MoodRequest):
    """Suggests a mood for every song on the drive. Changes nothing. Poll /status."""
    root = await _on_drive(req.drive_path, lambda root: root)
    return _start_mood_job("scan", lambda: {
        "drive_path": root, "songs": mood_sort.scan(root, req.include_folders, _load_mood_choices(), mood_job, mood_cancel)
    })

@app.get("/api/sync/moods/status")
async def mood_scan_status():
    return dict(mood_job)

@app.post("/api/sync/moods/cancel")
async def cancel_mood_scan():
    mood_cancel.set()
    return {"status": "cancelling"}

def _songs_not_on(root: str) -> List[Dict[str, Any]]:
    """The songs and videos of the library that are nowhere on the drive. Edited copies and ringtones are left out."""
    folder = _resolve_target_folder(None)
    if not os.path.isdir(folder):
        return []
    find = duplicates.on_drive(root, None)
    songs = []
    for f in _with_moods(list_media(folder)):
        path = os.path.join(folder, f["name"])
        if not f["is_ringtone"] and not f["parent"] and not find(path):
            songs.append({**f, "size": os.path.getsize(path), **({"mood": mood_sort.VIDEOS, "mood_sure": True} if f["is_video"] else {})})
    return songs

@app.post("/api/sync/moods/missing")
async def songs_missing_on_drive(req: MoodRequest):
    """How many songs and videos of the library are not on the drive yet."""
    songs = await _on_drive(req.drive_path, _songs_not_on)
    videos = sum(s["is_video"] for s in songs)
    return {"count": len(songs) - videos, "videos": videos, "bytes": sum(s["size"] for s in songs)}

@app.post("/api/sync/moods/missing/scan")
async def scan_missing_songs(req: MoodRequest):
    """Suggests a mood for every song of the library that is not on the drive. Changes nothing."""
    root = await _on_drive(req.drive_path, lambda root: root)

    def work():
        songs = _songs_not_on(root)
        unheard = {s["name"] for s in songs if not s["mood"]}
        heard = mood_sort.scan(_resolve_target_folder(None), False, {}, mood_job, mood_cancel, only=unheard) if unheard else []
        moods = {s["name"]: [s["mood"], s["sure"]] for s in heard}
        if moods:
            _write_json(_library_moods_file(), {**_load_library_moods(), **{mood_sort.choice_key(n): m for n, m in moods.items()}})
        result = []
        for s in songs:
            mood, sure = moods.get(s["name"]) or (s["mood"], s["mood_sure"])
            if mood:
                result.append({"path": s["name"], "name": s["name"], "artist": s["artist"], "size": s["size"], "mood": mood, "sure": sure, "placed": False})
        return {"drive_path": root, "songs": result, "copy": True, "free": shutil.disk_usage(root).free}
    return _start_mood_job("scan", work)

def _remember_picks(req: MoodApplyRequest) -> None:
    try:
        _save_mood_choices({mood_sort.choice_key(os.path.basename(p)): req.moods[p] for p in req.changed if req.moods.get(p) in mood_sort.MOODS})
    except OSError as e:
        print(f"Could not save mood choices: {e}")

@app.post("/api/sync/moods/copy")
async def copy_songs_by_mood(req: MoodApplyRequest):
    """Copies songs of the library into the mood folders of the drive."""
    root = await _on_drive(req.drive_path, lambda root: root)
    folder = _resolve_target_folder(None)

    def work():
        result = mood_sort.copy_in(root, folder, req.moods, req.names, req.other_names, mood_job, mood_cancel)
        _remember_picks(req)
        return result
    return _start_mood_job("copy", work)

async def _change_drive(drive_path: str, work):
    _refuse_while_drive_is_busy()
    mood_job.clear()
    mood_job["state"] = "running"
    try:
        return await _on_drive(drive_path, work)
    finally:
        mood_job.clear()
        mood_job["state"] = "idle"

@app.post("/api/sync/moods/apply")
async def apply_moods(req: MoodApplyRequest):
    """Moves the songs into one folder per mood. Nothing is overwritten or deleted."""
    result = await _change_drive(req.drive_path, lambda root: mood_sort.apply(root, req.moods, req.names))
    _remember_picks(req)
    return result

@app.post("/api/sync/moods/undo")
async def undo_moods(req: MoodRequest):
    """Puts the sorted songs back where they were."""
    return await _change_drive(req.drive_path, mood_sort.undo)

@app.post("/api/sync/names")
async def preview_drive_names(req: NamesRequest):
    """The clean names the songs on the drive could have. Changes nothing."""
    return await _on_drive(req.drive_path, lambda root: clean_names.preview(
        root, os.path.join(root, clean_names.RECORD_NAME), _style(req), True))

async def _change_drive_names(drive_path: str, change, *args) -> Dict[str, str]:
    root = await _on_drive(drive_path, lambda root: root)

    def work():
        result = change(root, os.path.join(root, clean_names.RECORD_NAME), *args, True, mood_job, mood_cancel)
        _songs_renamed(result["renamed"], in_library=False)
        return result
    return _start_mood_job("names", work)

@app.post("/api/sync/names/apply")
async def clean_drive_names(req: NamesRequest):
    """Renames songs on the drive. Poll /api/sync/moods/status."""
    return await _change_drive_names(req.drive_path, clean_names.apply, req.names)

@app.post("/api/sync/names/undo")
async def undo_drive_names(req: NamesRequest):
    return await _change_drive_names(req.drive_path, clean_names.undo)

# ==========================================
# VIDEO HUB ENDPOINTS (EXTRACT AUDIO / TRIM / COMPRESS)
# ==========================================

def _resolve_target_folder(folder: Optional[str]) -> str:
    cfg = load_config()
    return os.path.abspath(folder) if folder and folder.strip() else cfg.get("download_folder", DEFAULT_DOWNLOAD_DIR)

@app.post("/api/video/extract-audio")
async def extract_audio_from_video_api(req: VideoExtractAudioRequest):
    target_dir = _resolve_target_folder(req.folder)
    in_path = validate_file_path(target_dir, req.filename)
    if not os.path.isfile(in_path):
        raise HTTPException(status_code=404, detail="ملف الفيديو غير موجود")

    ext = (req.target_format or "mp3").lower().strip(".")
    if ext not in ("mp3", "m4a", "flac", "wav"):
        ext = "mp3"
    base = os.path.splitext(os.path.basename(in_path))[0]
    out_name = f"{base}.{ext}"
    out_path = os.path.join(target_dir, out_name)

    loop = asyncio.get_running_loop()
    try:
        await loop.run_in_executor(
            None,
            lambda: YouTubeDownloader.extract_audio_from_video(in_path, out_path, ext, req.bitrate)
        )
        return {"status": "success", "filename": out_name, "folder": target_dir}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/video/trim")
async def trim_video_api(req: VideoTrimRequest):
    target_dir = _resolve_target_folder(req.folder)
    in_path = validate_file_path(target_dir, req.filename)
    if not os.path.isfile(in_path):
        raise HTTPException(status_code=404, detail="ملف الفيديو غير موجود")

    check_trim_range(in_path, req.start, req.end)

    base = os.path.splitext(os.path.basename(in_path))[0]
    out_name = f"{base}_trimmed.mp4"
    out_path = os.path.join(target_dir, out_name)

    loop = asyncio.get_running_loop()
    try:
        await loop.run_in_executor(
            None,
            lambda: YouTubeDownloader.trim_video(in_path, req.start, req.end, out_path)
        )
        return {"status": "success", "filename": out_name, "folder": target_dir}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/video/compress")
async def compress_video_api(req: VideoCompressRequest):
    target_dir = _resolve_target_folder(req.folder)
    in_path = validate_file_path(target_dir, req.filename)
    if not os.path.isfile(in_path):
        raise HTTPException(status_code=404, detail="ملف الفيديو غير موجود")

    base = os.path.splitext(os.path.basename(in_path))[0]
    out_name = f"{base}_{int(req.max_height)}p_lite.mp4"
    out_path = os.path.join(target_dir, out_name)

    loop = asyncio.get_running_loop()
    try:
        await loop.run_in_executor(
            None,
            lambda: YouTubeDownloader.compress_video(in_path, out_path, req.max_height)
        )
        return {"status": "success", "filename": out_name, "folder": target_dir}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ==========================================
# LOCAL PLAYLISTS MANAGEMENT ENDPOINTS
# ==========================================

PLAYLISTS_FILE = get_playlists_path()

def load_playlists() -> List[Dict[str, Any]]:
    if os.path.isfile(PLAYLISTS_FILE):
        try:
            with open(PLAYLISTS_FILE, "r", encoding="utf-8") as f:
                data = json.load(f)
                if isinstance(data, list):
                    return data
        except Exception:
            pass
    return []

def save_playlists(playlists: List[Dict[str, Any]]) -> None:
    os.makedirs(os.path.dirname(PLAYLISTS_FILE), exist_ok=True)
    tmp = PLAYLISTS_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(playlists, f, ensure_ascii=False, indent=2)
    os.replace(tmp, PLAYLISTS_FILE)

FAVORITES_ID = "pl_favorites"

class FavoriteRequest(BaseModel):
    filename: str
    on: bool
    name: str = "المفضلة"  # used when the list is made

@app.post("/api/playlists/favorite")
async def set_favorite(req: FavoriteRequest):
    """Favourites are a playlist, so they can be played, synced and sent like any other."""
    playlists = load_playlists()
    pl = next((p for p in playlists if p["id"] == FAVORITES_ID), None)
    if not pl:
        pl = {"id": FAVORITES_ID, "name": req.name.strip() or "المفضلة", "tracks": [], "created_at": int(time.time())}
        playlists.insert(0, pl)
    pl["tracks"] = [t for t in pl["tracks"] if t != req.filename] + ([req.filename] if req.on else [])
    save_playlists(playlists)
    return {"playlists": playlists}

@app.get("/api/playlists")
async def list_playlists_api():
    return {"playlists": load_playlists()}

@app.post("/api/playlists")
async def create_playlist_api(req: PlaylistCreateRequest):
    name = (req.name or "").strip()
    if not name:
        raise HTTPException(status_code=400, detail="اسم القائمة مطلوب")
    playlists = load_playlists()
    pl = {
        "id": f"pl_{uuid.uuid4().hex[:8]}",
        "name": name,
        "tracks": [],
        "created_at": int(time.time())
    }
    playlists.append(pl)
    save_playlists(playlists)
    return {"playlist": pl, "playlists": playlists}

@app.patch("/api/playlists/{playlist_id}")
async def rename_playlist_api(playlist_id: str, req: PlaylistCreateRequest):
    name = (req.name or "").strip()
    if not name:
        raise HTTPException(status_code=400, detail="اسم القائمة مطلوب")
    playlists = load_playlists()
    pl = next((p for p in playlists if p.get("id") == playlist_id), None)
    if not pl:
        raise HTTPException(status_code=404, detail="قائمة التشغيل غير موجودة")
    pl["name"] = name
    save_playlists(playlists)
    return {"playlist": pl, "playlists": playlists}

@app.delete("/api/playlists/{playlist_id}")
async def delete_playlist_api(playlist_id: str):
    playlists = [p for p in load_playlists() if p.get("id") != playlist_id]
    save_playlists(playlists)
    return {"status": "deleted", "playlists": playlists}

@app.post("/api/playlists/{playlist_id}/tracks")
async def add_playlist_tracks_api(playlist_id: str, req: PlaylistTracksRequest):
    playlists = load_playlists()
    pl = next((p for p in playlists if p.get("id") == playlist_id), None)
    if not pl:
        raise HTTPException(status_code=404, detail="قائمة التشغيل غير موجودة")
    existing = set(pl.get("tracks", []))
    for t in req.tracks:
        if t and t not in existing:
            pl["tracks"].append(t)
            existing.add(t)
    save_playlists(playlists)
    return {"playlist": pl, "playlists": playlists}

@app.put("/api/playlists/{playlist_id}/tracks")
async def set_playlist_tracks_api(playlist_id: str, req: PlaylistTracksRequest):
    playlists = load_playlists()
    pl = next((p for p in playlists if p.get("id") == playlist_id), None)
    if not pl:
        raise HTTPException(status_code=404, detail="قائمة التشغيل غير موجودة")
    pl["tracks"] = [t for t in req.tracks if t]
    save_playlists(playlists)
    return {"playlist": pl, "playlists": playlists}

@app.post("/api/playlists/{playlist_id}/export-m3u")
async def export_single_playlist_m3u_api(playlist_id: str, folder: Optional[str] = None):
    playlists = load_playlists()
    pl = next((p for p in playlists if p.get("id") == playlist_id), None)
    if not pl:
        raise HTTPException(status_code=404, detail="قائمة التشغيل غير موجودة")
    target_dir = _resolve_target_folder(folder)
    safe_name = re.sub(r'[<>:"/\\|?*]', '_', pl["name"]).strip() or "playlist"
    out_m3u = os.path.join(target_dir, f"{safe_name}.m3u")
    with open(out_m3u, "w", encoding="utf-8") as f:
        f.write("#EXTM3U\n")
        for fname in pl.get("tracks", []):
            fpath = validate_file_path(target_dir, fname)
            if os.path.isfile(fpath):
                f.write(f"{fname}\n")
    return {"status": "success", "file": out_m3u}

@app.get("/api/playlists/{playlist_id}/download-zip")
async def download_single_playlist_zip_api(playlist_id: str, folder: Optional[str] = None):
    playlists = load_playlists()
    pl = next((p for p in playlists if p.get("id") == playlist_id), None)
    if not pl:
        raise HTTPException(status_code=404, detail="قائمة التشغيل غير موجودة")
    target_dir = _resolve_target_folder(folder)
    safe_name = re.sub(r'[<>:"/\\|?*]', '_', pl["name"]).strip() or "playlist"
    if not any(os.path.isfile(validate_file_path(target_dir, t)) for t in pl.get("tracks", [])):
        raise HTTPException(status_code=404, detail="القائمة فاضية")
    zip_out = os.path.join(tempfile.gettempdir(), f"Mazekty_{safe_name}.zip")
    loop = asyncio.get_running_loop()
    zip_path = await loop.run_in_executor(
        None,
        lambda: YouTubeDownloader.create_playlist_zip(target_dir, file_names=pl.get("tracks", []), output_zip=zip_out)
    )
    return FileResponse(zip_path, media_type="application/zip", filename=f"{safe_name}.zip")

@app.post("/api/analyze")
async def analyze_url(req: AnalyzeRequest, request: Request):
    client_ip = request.client.host if request.client else "127.0.0.1"
    if not analyze_limiter.is_allowed(client_ip):
        raise HTTPException(status_code=429, detail="Too many analyze requests. Please wait a moment.")
    urls = YouTubeDownloader.clean_urls(req.url)
    if not urls:
        raise HTTPException(status_code=400, detail="لم يتم العثور على روابط صالحة")

    downloader = YouTubeDownloader()
    results = []
    loop = asyncio.get_running_loop()

    for u in urls[:10]:
        try:
            info = await loop.run_in_executor(None, downloader.get_info, u)
            results.append({"url": u, "status": "success", "data": info})
        except Exception as e:
            results.append({"url": u, "status": "error", "message": str(e)})

    return {"results": results, "total": len(urls)}

async def resolve_and_enqueue(req: DownloadRequest):
    entries = await asyncio.to_thread(downloader_instance.resolve_urls, req.urls)
    if req.selected_urls:
        chosen = set(req.selected_urls)
        entries = [e for e in entries if e["url"] in chosen or e.get("original_url") in chosen]

    playlist_ids: Dict[str, str] = {}
    new_items_list = []
    for entry in entries:
        source = entry.get("playlist_url")
        if req.make_playlist and source and not entry.get("is_channel") and source not in playlist_ids:
            playlist_ids[source] = _source_playlist(entry["playlist_title"], source)
        item_id = f"item_{uuid.uuid4().hex[:8]}"
        item_data = {
            "id": item_id,
            "url": entry["url"],
            "title": entry.get("title") or "فيديو يوتيوب",
            "thumbnail": entry.get("thumbnail"),
            "duration": entry.get("duration"),
            "quality": req.quality,
            "audio_format": req.audio_format or "mp3",
            "embed_thumbnail": req.embed_thumbnail,
            "embed_metadata": req.embed_metadata,
            "rate_limit_kbps": req.rate_limit_kbps,
            "name_style": req.name_style,
            "external": bool(entry.get("source")),
            "folder": req.folder,
            "playlist_index": entry.get("playlist_index"),
            "playlist_total": entry.get("playlist_total"),
            "playlist_title": entry.get("playlist_title"),
            "playlist_id": playlist_ids.get(source),
            "status": "queued"
        }
        all_items[item_id] = item_data
        new_items_list.append(item_data)
        session_stats["total"] += 1
        await download_queue.put(item_data)

    save_queue()
    if playlist_ids:
        await manager.broadcast({"event": "playlists_changed", "playlists": load_playlists()})
    await manager.broadcast({
        "event": "items_queued",
        "items": new_items_list,
        "stats": session_stats,
        "queue_size": download_queue.qsize()
    })

@app.post("/api/download")
async def start_download(req: DownloadRequest, request: Request):
    client_ip = request.client.host if request.client else "127.0.0.1"
    if not download_limiter.is_allowed(client_ip):
        raise HTTPException(status_code=429, detail="Too many download requests. Please wait a moment.")
    urls = YouTubeDownloader.clean_urls(req.urls)
    if not urls:
        raise HTTPException(status_code=400, detail="يرجى إدخال رابط يوتيوب واحد على الأقل")

    cfg = load_config()
    target_folder = os.path.abspath(req.folder) if req.folder and req.folder.strip() else cfg.get("download_folder", DEFAULT_DOWNLOAD_DIR)
    os.makedirs(target_folder, exist_ok=True)

    save_config({"download_folder": target_folder})

    request_now = req.model_copy(update={"folder": target_folder})
    _wait_then_download(f"now_{uuid.uuid4().hex[:8]}", {"due": time.time(), "later": False, "request": request_now.model_dump()})

    return {
        "status": "processing_urls",
        "message": "جاري فك الروابط وإضافتها إلى الطابور فوراً...",
        "target_folder": target_folder
    }

@app.get("/api/downloads")
async def list_downloads(folder: Optional[str] = None):
    cfg = load_config()
    target_dir = os.path.abspath(folder) if folder and folder.strip() else cfg.get("download_folder", DEFAULT_DOWNLOAD_DIR)
    if not os.path.exists(target_dir):
        return {"files": [], "folder": target_dir}

    try:
        files = await run_in_threadpool(lambda: _with_names(_with_moods(list_media(target_dir))))
    except OSError as e:
        return {"files": [], "folder": target_dir, "error": str(e)}

    return {"files": files, "folder": target_dir}

@app.get("/api/audio/{filename}")
async def get_audio_file(filename: str, folder: Optional[str] = None):
    cfg = load_config()
    target_dir = os.path.abspath(folder) if folder and folder.strip() else cfg.get("download_folder", DEFAULT_DOWNLOAD_DIR)
    file_path = validate_file_path(target_dir, filename)
    if not filename.lower().endswith(MEDIA_EXTS) or not os.path.isfile(file_path):
        raise HTTPException(status_code=404, detail="الملف غير موجود")

    media_type = "audio/mpeg"
    if filename.lower().endswith((".m4a", ".m4r")):
        media_type = "audio/mp4"
    elif filename.lower().endswith(".wav"):
        media_type = "audio/wav"
    elif filename.lower().endswith(".flac"):
        media_type = "audio/flac"
    elif filename.lower().endswith(".mp4"):
        media_type = "video/mp4"

    return FileResponse(file_path, media_type=media_type, filename=filename)

@app.get("/api/cover/{filename}")
async def get_cover(filename: str, folder: Optional[str] = None):
    target_dir = os.path.abspath(folder) if folder and folder.strip() else load_config().get("download_folder", DEFAULT_DOWNLOAD_DIR)
    file_path = validate_file_path(target_dir, filename)
    if not filename.lower().endswith(MEDIA_EXTS) or not os.path.isfile(file_path):
        raise HTTPException(status_code=404, detail="الملف غير موجود")
    cover = await run_in_threadpool(read_cover, file_path)
    if cover is None:
        raise HTTPException(status_code=404, detail="مفيش غلاف للملف ده")
    # The page adds the file's change time to the address, so a new cover gets a new address.
    return Response(cover[0], media_type=cover[1], headers={"Cache-Control": "private, max-age=86400"})

# ==========================================
# COOKIES MANAGEMENT (BYPASS YOUTUBE BOT CHALLENGE)
# ==========================================

@app.get("/api/cookies/status")
async def get_cookies_status_api():
    cookie_file = get_cookies_path()
    has_cookies = os.path.isfile(cookie_file) and os.path.getsize(cookie_file) > 10
    size = os.path.getsize(cookie_file) if has_cookies else 0
    return {
        "enabled": has_cookies,
        "size_bytes": size,
        "size_kb": round(size / 1024, 1),
        "path": cookie_file
    }

@app.post("/api/cookies/upload")
async def upload_cookies_api(file: Optional[UploadFile] = File(None), raw_text: Optional[str] = Form(None)):
    cookie_file = get_cookies_path()
    content = ""
    if file:
        content_bytes = await file.read()
        content = content_bytes.decode("utf-8", errors="ignore")
    elif raw_text:
        content = raw_text

    if not content or not content.strip():
        raise HTTPException(status_code=400, detail="محتوى الكوكيز فارغ")

    try:
        with open(cookie_file, "w", encoding="utf-8") as f:
            f.write(content.strip() + "\n")
        return {
            "success": True,
            "message": "تم حفظ الكوكيز بنجاح وتفعيلها لجميع التحميلات!",
            "size_kb": round(len(content) / 1024, 1)
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"تعذر حفظ الكوكيز: {e}")

@app.post("/api/cookies/delete")
async def delete_cookies_api():
    cookie_file = get_cookies_path()
    if os.path.exists(cookie_file):
        try:
            os.remove(cookie_file)
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"تعذر حذف الكوكيز: {e}")
    return {"success": True, "message": "تم حذف الكوكيز بنجاح"}


# ==========================================
# AUTO-UPDATE ENGINE (GITHUB RELEASES)
# ==========================================

APP_VERSION = "1.6.2"
GITHUB_REPO = "AlAhmedElHamed/Mazekty"
GITHUB_RELEASES_API = f"https://api.github.com/repos/{GITHUB_REPO}/releases/latest"

update_state: Dict[str, Any] = {
    "status": "idle",
    "percent": 0.0,
    "downloaded_mb": 0.0,
    "total_mb": 0.0,
    "speed": "",
    "eta": "",
    "latest_version": "",
    "release_title": "",
    "release_notes": "",
    "asset_name": "",
    "asset_size": 0,
    "download_url": "",
    "installer_path": "",
    "error": None
}

def parse_semver(v: str) -> tuple:
    cleaned = re.sub(r'^[vV]', '', str(v).strip())
    parts = []
    for p in re.split(r'[.-]', cleaned):
        if p.isdigit():
            parts.append(int(p))
    return tuple(parts)

def fetch_latest_github_release() -> Optional[Dict[str, Any]]:
    try:
        req = urllib.request.Request(
            GITHUB_RELEASES_API,
            headers={
                "User-Agent": f"Mazekty-Pro/{APP_VERSION}",
                "Accept": "application/vnd.github.v3+json"
            }
        )
        with urllib.request.urlopen(req, timeout=8) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            return data
    except Exception as err:
        print(f"Error checking GitHub releases: {err}")
        return None

def find_platform_asset(assets: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    os_name = get_os_name().lower()
    if "windows" in os_name or "win" in os_name:
        for a in assets:
            if a.get("name") == "Mazekty_Windows_Setup.exe":
                return a
        for a in assets:
            if a.get("name", "").endswith(".exe"):
                return a
        for a in assets:
            if a.get("name") == "Mazekty-Windows-Portable.zip":
                return a
    elif "mac" in os_name or "darwin" in os_name:
        for a in assets:
            if a.get("name", "").endswith(".dmg"):
                return a
    elif "linux" in os_name:
        for a in assets:
            if a.get("name", "").endswith(".tar.gz"):
                return a
    return assets[0] if assets else None

@app.get("/api/update/check")
async def check_update_api():
    loop = asyncio.get_running_loop()
    release_data = await loop.run_in_executor(None, fetch_latest_github_release)
    if not release_data:
        return {
            "update_available": False,
            "current_version": APP_VERSION,
            "message": "تعذر التحقق من التحديثات عبر GitHub حالياً"
        }

    tag_name = release_data.get("tag_name", "").lstrip("vV")
    latest_version = tag_name
    curr_v = parse_semver(APP_VERSION)
    latest_v = parse_semver(latest_version)

    is_newer = (latest_v > curr_v)
    asset = find_platform_asset(release_data.get("assets", []))

    result = {
        "update_available": is_newer,
        "current_version": APP_VERSION,
        "latest_version": latest_version,
        "release_title": release_data.get("name") or f"Mazekty Pro v{latest_version}",
        "release_notes": release_data.get("body") or "",
        "published_at": release_data.get("published_at"),
        "asset_name": asset.get("name") if asset else None,
        "asset_size": asset.get("size") if asset else 0,
        "download_url": asset.get("browser_download_url") if asset else None
    }

    if is_newer and asset:
        update_state.update({
            "status": "available",
            "latest_version": latest_version,
            "release_title": result["release_title"],
            "release_notes": result["release_notes"],
            "asset_name": asset.get("name"),
            "asset_size": asset.get("size"),
            "download_url": asset.get("browser_download_url")
        })

    return result

@app.post("/api/update/download")
async def download_update_api(background_tasks: BackgroundTasks):
    if update_state.get("status") == "downloading":
        return {"status": "downloading", "message": "جاري التحميل بالفعل"}

    if not update_state.get("download_url"):
        check_res = await check_update_api()
        if not check_res.get("download_url"):
            raise HTTPException(status_code=400, detail="لا يوجد ملف تحديث متاح للتنزيل")

    background_tasks.add_task(start_update_download_worker)
    return {"status": "started", "message": "بدأ تحميل التحديث في الخلفية"}

async def start_update_download_worker():
    download_url = update_state.get("download_url")
    asset_name = update_state.get("asset_name") or "Mazekty_Update.exe"

    update_dir = os.path.join(tempfile.gettempdir(), "Mazekty_Update")
    os.makedirs(update_dir, exist_ok=True)
    target_path = os.path.join(update_dir, asset_name)

    update_state["status"] = "downloading"
    update_state["percent"] = 0.0
    update_state["installer_path"] = target_path
    update_state["error"] = None

    try:
        loop = asyncio.get_running_loop()
        def _download():
            req = urllib.request.Request(download_url, headers={"User-Agent": f"Mazekty-Pro/{APP_VERSION}"})
            with urllib.request.urlopen(req, timeout=60) as resp:
                total = int(resp.headers.get("content-length", 0))
                downloaded = 0
                start_t = time.time()
                last_time = 0

                with open(target_path, "wb") as f_out:
                    while True:
                        chunk = resp.read(64 * 1024)
                        if not chunk:
                            break
                        f_out.write(chunk)
                        downloaded += len(chunk)

                        now = time.time()
                        if now - last_time > 0.25:
                            last_time = now
                            elapsed = now - start_t
                            speed_bps = downloaded / elapsed if elapsed > 0 else 0
                            speed_str = f"{speed_bps / (1024 * 1024):.1f} MB/s" if speed_bps > 1024 * 1024 else f"{speed_bps / 1024:.0f} KB/s"
                            pct = round((downloaded / total * 100), 1) if total > 0 else 0
                            dl_mb = round(downloaded / (1024 * 1024), 1)
                            tot_mb = round(total / (1024 * 1024), 1)

                            update_state.update({
                                "percent": pct,
                                "downloaded_mb": dl_mb,
                                "total_mb": tot_mb,
                                "speed": speed_str
                            })

                            if main_event_loop and main_event_loop.is_running():
                                asyncio.run_coroutine_threadsafe(
                                    manager.broadcast({
                                        "event": "update_progress",
                                        "percent": pct,
                                        "downloaded_mb": dl_mb,
                                        "total_mb": tot_mb,
                                        "speed": speed_str
                                    }),
                                    main_event_loop
                                )
                return target_path

        final_file = await loop.run_in_executor(None, _download)
        update_state["status"] = "downloaded"
        update_state["percent"] = 100.0
        update_state["installer_path"] = final_file

        await manager.broadcast({
            "event": "update_downloaded",
            "installer_path": final_file,
            "latest_version": update_state.get("latest_version")
        })
    except Exception as e:
        update_state["status"] = "error"
        update_state["error"] = str(e)
        await manager.broadcast({
            "event": "update_error",
            "error": str(e)
        })

update_apply_lock = asyncio.Lock()

@app.post("/api/update/apply")
async def apply_update_api():
    async with update_apply_lock:
        if update_state.get("applying"):
            return {"status": "restarting", "message": "جاري تثبيت التحديث بالفعل..."}

        installer = update_state.get("installer_path")
        if not installer or not os.path.isfile(installer):
            raise HTTPException(status_code=400, detail="ملف التحديث غير موجود، يرجى التنزيل أولاً")

        update_state["applying"] = True

        os_name = get_os_name().lower()
        if "windows" in os_name or "win" in os_name:
            runner_dir = os.path.join(tempfile.gettempdir(), "Mazekty_Update")
            os.makedirs(runner_dir, exist_ok=True)
            lock_dir = os.path.join(runner_dir, "install_lock")
            runner_cmd = os.path.join(runner_dir, "apply_update.cmd")
            runner_vbs = os.path.join(runner_dir, "silent_runner.vbs")
            current_exe = os.path.abspath(sys.executable) if getattr(sys, 'frozen', False) else ""
            if "temp" in current_exe.lower() or "tmp" in current_exe.lower():
                current_exe = ""
            
            if installer.lower().endswith(".zip"):
                app_dir = os.path.dirname(current_exe) if current_exe else os.path.abspath(".")
                extracted_dir = os.path.join(runner_dir, "extracted")
                cmd_script = f"""@echo off
setlocal
mkdir "{lock_dir}" 2>nul || exit
timeout /t 2 /nobreak >nul 2>&1
taskkill /F /IM Mazekty.exe >nul 2>&1
timeout /t 1 /nobreak >nul 2>&1
powershell -Command "Expand-Archive -Path '{installer}' -DestinationPath '{extracted_dir}' -Force"
xcopy /E /Y /I "{extracted_dir}\\Mazekty\\*" "{app_dir}"
timeout /t 2 /nobreak >nul 2>&1
rmdir "{lock_dir}" 2>nul
if exist "{current_exe}" (
    start "" "{current_exe}"
)
exit
"""
            else:
                cmd_script = f"""@echo off
setlocal
mkdir "{lock_dir}" 2>nul || exit
timeout /t 2 /nobreak >nul 2>&1
taskkill /F /IM Mazekty.exe >nul 2>&1
timeout /t 1 /nobreak >nul 2>&1
start /wait "" "{installer}" /SILENT /VERYSILENT /SP- /SUPPRESSMSGBOXES /NORESTART /CLOSEAPPLICATIONS
timeout /t 4 /nobreak >nul 2>&1
rmdir "{lock_dir}" 2>nul
if exist "%ProgramFiles(x86)%\\Mazekty\\Mazekty.exe" (
    start "" "%ProgramFiles(x86)%\\Mazekty\\Mazekty.exe"
) else if exist "%ProgramFiles%\\Mazekty\\Mazekty.exe" (
    start "" "%ProgramFiles%\\Mazekty\\Mazekty.exe"
) else if exist "%LOCALAPPDATA%\\Programs\\Mazekty\\Mazekty.exe" (
    start "" "%LOCALAPPDATA%\\Programs\\Mazekty\\Mazekty.exe"
) else if exist "{current_exe}" (
    start "" "{current_exe}"
)
exit
"""
            with open(runner_cmd, "w", encoding="utf-8") as f:
                f.write(cmd_script)

            # Native silent launcher via wscript GUI subsystem (zero console window, no popups)
            with open(runner_vbs, "w", encoding="utf-8") as f:
                f.write(f'CreateObject("Wscript.Shell").Run chr(34) & "{runner_cmd}" & chr(34), 0, False\n')

            subprocess.Popen(["wscript.exe", "//B", "//Nologo", runner_vbs])
        elif "mac" in os_name or "darwin" in os_name:
            subprocess.Popen(["open", installer])
        elif "linux" in os_name:
            pass

        asyncio.get_running_loop().call_later(0.8, lambda: os._exit(0))
        return {"status": "restarting", "message": "جاري تثبيت التحديث وإعادة تشغيل مزيكتي برو..."}

async def background_update_checker():
    await asyncio.sleep(2.0)
    try:
        res = await check_update_api()
        if res.get("update_available") and main_event_loop and main_event_loop.is_running():
            await manager.broadcast({
                "event": "update_available",
                "current_version": res.get("current_version"),
                "latest_version": res.get("latest_version"),
                "release_title": res.get("release_title"),
                "release_notes": res.get("release_notes"),
                "asset_name": res.get("asset_name"),
                "asset_size": res.get("asset_size"),
                "download_url": res.get("download_url")
            })
    except Exception:
        pass

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        cfg = load_config()
        cfg["os_name"] = get_os_name()
        await websocket.send_json({
            "event": "init_state",
            "stats": session_stats,
            "queue_size": download_queue.qsize(),
            "is_paused": is_queue_paused,
            "config": cfg,
            "items": [i for n, i in enumerate(all_items.values(), 50 - len(all_items)) if n >= 0 or i.get("status") in UNFINISHED],
            "scheduled": scheduled_list()
        })
        while True:
            data = await websocket.receive_text()
            if not data:
                continue
            if data == "ping":
                await websocket.send_text("pong")
                continue

            # Process structured JSON WebSocket messages
            try:
                msg = json.loads(data)
                action = msg.get("action")
                if action == "ping":
                    await websocket.send_json({"event": "pong"})
                elif action == "get_state":
                    current_cfg = load_config()
                    current_cfg["os_name"] = get_os_name()
                    await websocket.send_json({
                        "event": "state_snapshot",
                        "stats": session_stats,
                        "queue_size": download_queue.qsize() if download_queue else 0,
                        "is_paused": is_queue_paused,
                        "config": current_cfg,
                        "items": list(all_items.values())[-50:]
                    })
                elif action == "get_stats":
                    await websocket.send_json({
                        "event": "stats_update",
                        "stats": session_stats
                    })
                elif action == "check_update":
                    up_info = await check_update_api()
                    await websocket.send_json({
                        "event": "update_check_result",
                        "data": up_info
                    })
                else:
                    await websocket.send_json({
                        "event": "error",
                        "message": f"Unsupported action: {action}"
                    })
            except json.JSONDecodeError:
                await websocket.send_json({
                    "event": "error",
                    "message": "Malformed message format, expected valid JSON or 'ping'"
                })
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception:
        manager.disconnect(websocket)

app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="static")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
