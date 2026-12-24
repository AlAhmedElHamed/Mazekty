import asyncio
import json
import os
import shutil
import subprocess
import sys
import time
from types import SimpleNamespace

import pytest
from fastapi import WebSocketDisconnect
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import android_sync
import library_files
import clean_names
import listen
import mood_sort
import platform_utils
import pro_license
import server
import song_names
from library_files import LibraryError, find_parents, rename_media

FFMPEG = shutil.which(platform_utils.find_ffmpeg())
needs_ffmpeg = pytest.mark.skipif(not FFMPEG, reason="ffmpeg is not installed")

SECRET = bytes(range(32))
SERIAL = pro_license.make_serial(SECRET, 0x3F2A91C0)


@pytest.fixture
def app(tmp_path, monkeypatch):
    class App:
        songs = tmp_path / "songs"

        def client(self, ip="127.0.0.1", host="127.0.0.1:8000", **kw):
            return TestClient(server.app, base_url=f"http://{host}", client=(ip, 5000), **kw)

        def song(self, *names):
            for n in names:
                (self.songs / n).write_bytes(b"x" * 200)

    a = App()
    a.songs.mkdir()
    monkeypatch.setattr(server, "CONFIG_FILE", str(tmp_path / "config.json"))
    monkeypatch.setattr(server, "PLAYLISTS_FILE", str(tmp_path / "playlists.json"))
    monkeypatch.setattr(pro_license, "PUBLIC_KEY", pro_license.public_from_secret(SECRET).hex())
    monkeypatch.setattr(server, "download_queue", asyncio.Queue())
    pro_license.check_serial.cache_clear()
    server.save_config({"download_folder": str(a.songs)})
    a.pc = a.client()
    yield a
    pro_license.check_serial.cache_clear()


@pytest.fixture
def pro(app):
    assert app.pc.post("/api/license/activate", json={"serial": SERIAL}).status_code == 200
    return app


# --- Serials ---

def test_ed25519_matches_rfc8032():
    secret = bytes.fromhex("c5aa8df43f9f837bedb7442f31dcb7b166d38535076f094b85ce3a2e0b4458f7")
    public = bytes.fromhex("fc51cd8e6218a1a38da47ed00230f0580816ed13ba3303ac5deb911548908025")
    signature = bytes.fromhex(
        "6291d657deec24024827e69c3abe01a30ce548a284743a445e3680d7db5ac3ac"
        "18ff9b538d16f290ae67f760984dc6594a7c15e9716ed28dc027beceea1ec40a")
    assert pro_license.public_from_secret(secret) == public
    assert pro_license.sign(secret, b"\xaf\x82") == signature
    assert pro_license.verify(public, b"\xaf\x82", signature)
    assert not pro_license.verify(public, b"\xaf\x83", signature)


def test_serial_survives_copying_but_not_changes(app):
    assert pro_license.check_serial(SERIAL) == "3F2A91C0"
    assert pro_license.check_serial("  " + SERIAL.lower().replace("-", " \n") + " ") == "3F2A91C0"
    for i in range(4, len(SERIAL), 7):
        if SERIAL[i] != "-":
            changed = SERIAL[:i] + ("A" if SERIAL[i] != "A" else "B") + SERIAL[i + 1:]
            assert pro_license.check_serial(changed) is None
    for bad in ("", None, "MZK", SERIAL[:-9], "MZK-" + "A" * 111, pro_license.make_serial(b"z" * 32, 1)):
        assert pro_license.check_serial(bad) is None


def test_activation(app):
    assert app.pc.post("/api/license/activate", json={"serial": "MZK-NOPE"}).status_code == 400
    assert app.pc.get("/api/config").json()["is_pro"] is False
    blocked = app.pc.post("/api/trim", json={"filename": "a.mp3", "start": 0, "end": 5})
    assert blocked.status_code == 402 and blocked.json()["pro_required"]
    assert app.pc.post("/api/license/activate", json={"serial": SERIAL}).json()["license_id"] == "3F2A91C0"
    assert app.pc.get("/api/config").json()["is_pro"] is True
    assert app.pc.post("/api/trim", json={"filename": "a.mp3", "start": 0, "end": 5}).status_code == 404


def test_editing_config_does_not_unlock_pro(app):
    server.save_config({"is_pro": True, "license_key": ["x"]})
    assert server.load_config()["is_pro"] is False


@pytest.mark.parametrize("path", ["/api/search", "/api/studio/stems", "/api/sync-music", "/api/sync/usb-drive", "/api/mobile/info"])
def test_pro_features_are_locked(app, path):
    assert app.pc.post(path, json={}).status_code == 402


def test_free_features_stay_open(app):
    for path in ("/api/downloads", "/api/playlists", "/api/config"):
        assert app.pc.get(path).status_code == 200


# --- Access from other devices and websites ---

def phone(app, **kw):
    return app.client(ip="192.168.1.50", host="192.168.1.10:8000", **kw)


def test_phone_without_key_gets_nothing(pro):
    pro.song("a.mp3")
    for path in ("/", "/mobile", "/mobile?k=wrong", "/api/downloads", "/api/audio/a.mp3", "/api/config", "/app.js"):
        assert phone(pro).get(path).status_code == 403


def test_phone_with_key_reaches_songs_only(pro, tmp_path):
    pro.song("a.mp3")
    (tmp_path / "secret").mkdir()
    (tmp_path / "secret" / "b.mp3").write_bytes(b"private")
    url = pro.pc.get("/api/mobile/info").json()["mobile_url"]
    p = phone(pro)
    assert p.get("/mobile?" + url.split("?")[1]).status_code == 200
    assert [f["name"] for f in p.get("/api/downloads").json()["files"]] == ["a.mp3"]
    assert p.get("/api/audio/a.mp3").status_code == 200
    other = {"folder": str(tmp_path / "secret")}
    assert p.get("/api/audio/b.mp3", params=other).status_code == 403
    assert p.get("/api/downloads", params=other).status_code == 403
    assert p.post("/api/export-m3u", json=other).status_code == 200
    assert not list((tmp_path / "secret").glob("*.m3u"))
    for path in ("/api/config", "/api/tags?filename=a.mp3", "/api/playlists", "/", "/api/mobile/info"):
        assert p.get(path).status_code == 403
    assert p.post("/api/library/delete", json={"filename": "a.mp3"}).status_code == 403
    with pytest.raises(WebSocketDisconnect):
        with p.websocket_connect("ws://192.168.1.10:8000/ws"):
            pass


def test_only_media_is_served(app, tmp_path):
    (tmp_path / "cookies.txt").write_text("secret")
    assert app.pc.get("/api/audio/cookies.txt", params={"folder": str(tmp_path)}).status_code == 404


def test_other_websites_are_refused(app):
    evil = {"Origin": "https://example.com"}
    assert app.pc.get("/api/config", headers=evil).status_code == 403
    assert app.pc.post("/api/config", json={"language": "en"}, headers=evil).status_code == 403
    assert app.client(host="evil.example:8000").get("/api/config").status_code == 403
    assert app.pc.get("/api/config", headers={"Origin": "http://127.0.0.1:8000"}).status_code == 200
    assert app.client(host="localhost:8000").get("/api/config").status_code == 200
    with app.pc.websocket_connect("ws://127.0.0.1:8000/ws") as ws:
        assert ws.receive_json()["event"] == "init_state"
    with pytest.raises(WebSocketDisconnect):
        with app.pc.websocket_connect("ws://127.0.0.1:8000/ws", headers=evil):
            pass


# --- Library ---

def test_versions_are_grouped_under_their_song():
    parents = find_parents([
        "Song.mp3", "Song_trimmed.mp3", "Song_eq_bass_boost_converted.m4a", "Song_pitch_+2.0_speed_1.2x.mp3",
        "Song_stems_bass.mp3", "Song_ringtone.m4r", "Clip.mp4", "Clip_trimmed.mp4", "Clip_boosted.mp3",
        "Lonely_trimmed.mp3", "_trimmed.mp3", "Song Two.mp3",
    ])
    assert {n for n, p in parents.items() if p == "Song.mp3"} == {
        "Song_trimmed.mp3", "Song_eq_bass_boost_converted.m4a", "Song_pitch_+2.0_speed_1.2x.mp3",
        "Song_stems_bass.mp3", "Song_ringtone.m4r"}
    assert parents["Clip_trimmed.mp4"] == "Clip.mp4"
    assert not {"Clip_boosted.mp3", "Lonely_trimmed.mp3", "_trimmed.mp3", "Song Two.mp3"} & set(parents)


def test_rename_moves_versions_lyrics_and_playlists(app):
    app.song("قديم.mp3", "قديم_trimmed.mp3", "قديم.lrc", "other.mp3")
    pl = app.pc.post("/api/playlists", json={"name": "Car"}).json()["playlist"]["id"]
    app.pc.put(f"/api/playlists/{pl}/tracks", json={"tracks": ["other.mp3", "قديم.mp3"]})
    r = app.pc.post("/api/library/rename", json={"filename": "قديم.mp3", "new_name": " جديد .mp3"})
    assert r.json()["filename"] == "جديد.mp3"
    assert sorted(os.listdir(app.songs)) == sorted(["جديد.mp3", "جديد_trimmed.mp3", "جديد.lrc", "other.mp3"])
    assert app.pc.get("/api/playlists").json()["playlists"][0]["tracks"] == ["other.mp3", "جديد.mp3"]


def test_rename_refuses_bad_or_taken_names(app):
    app.song("a.mp3", "a_trimmed.mp3", "b.mp3", "c_trimmed.mp3")
    for bad in ("", "  ", "..", "x/y", "x\\y", 'x"y', "con", "b", "c"):
        with pytest.raises(LibraryError):
            rename_media(str(app.songs), "a.mp3", bad)
    with pytest.raises(LibraryError):
        rename_media(str(app.songs), "../config.json", "x")
    assert sorted(os.listdir(app.songs)) == ["a.mp3", "a_trimmed.mp3", "b.mp3", "c_trimmed.mp3"]
    rename_media(str(app.songs), "a.mp3", "A")
    assert "A.mp3" in os.listdir(app.songs)


def test_delete_uses_the_bin_and_cleans_playlists(app, monkeypatch, tmp_path):
    app.song("a.mp3", "b.mp3")
    (tmp_path / "bin").mkdir()
    monkeypatch.setitem(sys.modules, "send2trash", type("m", (), {
        "send2trash": staticmethod(lambda p: shutil.move(p, tmp_path / "bin"))}))
    pl = app.pc.post("/api/playlists", json={"name": "Car"}).json()["playlist"]["id"]
    app.pc.put(f"/api/playlists/{pl}/tracks", json={"tracks": ["a.mp3", "b.mp3"]})
    assert app.pc.post("/api/library/delete", json={"filename": "a.mp3"}).status_code == 200
    assert os.listdir(tmp_path / "bin") == ["a.mp3"]
    assert app.pc.get("/api/playlists").json()["playlists"][0]["tracks"] == ["b.mp3"]
    assert app.pc.post("/api/library/delete", json={"filename": "../config.json"}).status_code == 400


def test_delete_refuses_drives_without_a_bin(app, monkeypatch):
    app.song("a.mp3")
    monkeypatch.setattr(library_files, "_has_trash", lambda p: False)
    assert app.pc.post("/api/library/delete", json={"filename": "a.mp3"}).status_code == 400
    assert os.listdir(app.songs) == ["a.mp3"]


def test_trim_refuses_an_end_before_the_start(pro):
    pro.song("a.mp3", "v.mp4")
    for path, name in (("/api/trim", "a.mp3"), ("/api/video/trim", "v.mp4")):
        for start, end in ((9, 5), (5, 5), (-1, 5)):
            assert pro.pc.post(path, json={"filename": name, "start": start, "end": end}).status_code == 400


# --- Covers, song details and saved choices ---

def tagged_mp3(path, artist, picture):
    from mutagen.id3 import APIC, ID3, TPE1
    path.write_bytes((b"\xff\xfb\x90\x00" + b"\0" * 413) * 80)  # About two silent seconds.
    tags = ID3()
    tags.add(TPE1(encoding=3, text=artist))
    if picture:
        tags.add(APIC(encoding=3, mime="image/png", type=3, data=picture))
    tags.save(path)


def test_songs_carry_artist_length_and_cover(app):
    tagged_mp3(app.songs / "tagged.mp3", "منير", b"\x89PNG-picture")
    app.song("broken.mp3")
    files = {f["name"]: f for f in app.pc.get("/api/downloads").json()["files"]}
    assert files["tagged.mp3"]["artist"] == "منير"
    assert files["tagged.mp3"]["has_cover"] is True
    assert 1 < files["tagged.mp3"]["duration"] < 4
    assert files["broken.mp3"]["has_cover"] is False

    cover = app.pc.get("/api/cover/tagged.mp3")
    assert cover.status_code == 200 and cover.content == b"\x89PNG-picture"
    assert cover.headers["content-type"] == "image/png"
    for name in ("broken.mp3", "missing.mp3", "..%2Fconfig.json"):
        assert app.pc.get(f"/api/cover/{name}").status_code == 404


def test_changed_cover_is_noticed(app):
    song = app.songs / "a.mp3"
    tagged_mp3(song, "x", None)
    assert app.pc.get("/api/downloads").json()["files"][0]["has_cover"] is False
    tagged_mp3(song, "x", b"\x89PNG-new")
    assert app.pc.get("/api/downloads").json()["files"][0]["has_cover"] is True


def test_phone_sees_covers_of_the_library_only(pro, tmp_path):
    tagged_mp3(pro.songs / "a.mp3", "x", b"\x89PNG-a")
    (tmp_path / "secret").mkdir()
    tagged_mp3(tmp_path / "secret" / "b.mp3", "x", b"\x89PNG-b")
    p = phone(pro)
    assert p.get("/api/cover/a.mp3").status_code == 403
    p.get("/mobile?" + pro.pc.get("/api/mobile/info").json()["mobile_url"].split("?")[1])
    assert p.get("/api/cover/a.mp3").content == b"\x89PNG-a"
    assert p.get("/api/cover/b.mp3", params={"folder": str(tmp_path / "secret")}).status_code == 403


def test_choices_are_kept(app):
    app.pc.post("/api/config", json={"ui_prefs": {"format": "flac", "volume": 40}})
    app.pc.post("/api/config", json={"theme_mode": "light"})
    config = app.pc.get("/api/config").json()
    assert config["ui_prefs"] == {"format": "flac", "volume": 40}
    assert config["theme_mode"] == "light"


# --- The page ---

def test_page_loads_only_files_that_exist(pro):
    import re
    page = pro.pc.get("/").text
    paths = re.findall(r'(?:src|href)="(/[^"#]+)"', page)
    assert "/js/app.js" in paths and "/style.css" in paths
    for path in paths:
        assert pro.pc.get(path).status_code == 200, path


def test_page_and_scripts_agree_on_ids(app):
    import glob
    import re
    static = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "static")
    page = open(os.path.join(static, "index.html"), encoding="utf-8").read()
    ids = re.findall(r'\bid="([^"]+)"', page)
    assert len(ids) == len(set(ids))
    for script in glob.glob(os.path.join(static, "js", "*.js")):
        used = re.findall(r"\$\(['\"]#([\w-]+)", open(script, encoding="utf-8").read())
        assert set(used) <= set(ids), (script, set(used) - set(ids))


# --- Sorting a flash drive by mood ---

MOOD_FOLDERS = {m: m.title() for m in mood_sort.MOODS}


@pytest.fixture
def drive(pro, tmp_path):
    root = tmp_path / "drive"
    root.mkdir()

    def add(*names):
        for n in names:
            (root / n).parent.mkdir(parents=True, exist_ok=True)
            (root / n).write_bytes(n.encode())
    root_files = lambda: sorted(p.relative_to(root).as_posix() for p in root.rglob("*") if p.is_file())
    return SimpleNamespace(root=root, add=add, files=root_files, pc=pro.pc, path=str(root))


def apply_moods(drive, moods, **more):
    return drive.pc.post("/api/sync/moods/apply", json={"drive_path": drive.path, "moods": moods, "names": MOOD_FOLDERS, **more})


@pytest.mark.parametrize("title, mood", [
    ("Garh Tany", "sad"), ("إليسا - تعبت منك", "sad"), ("Fadel Shaker - Ya Ghayeb", "sad"),
    ("Habiby Ya Omry", "love"), ("Elissa - Bastanak", "love"), ("BETEWHASHEINY", "love"),
    ("Nancy Ajram - Ya Tabtab", "party"), ("مهرجان بنت الجيران", "party"),
    ("سورة البقرة", "faith"), ("10 MIN ARMS WORKOUT", "workout"),
])
def test_mood_from_the_title(title, mood):
    assert mood_sort.judge(title, 200, 0.0)[0] == mood


def test_mood_ignores_lookalike_names():
    assert "sad" not in mood_sort.words_score("Ragheb Alama - Tab Leh")
    assert "sad" not in mood_sort.words_score("Ahmed Saad - Wahachitni Eyounak")
    assert mood_sort.judge("Whatever", 3600, 0.0) == ("mixed", True)
    assert not mood_sort.judge("Whatever", 200, None)[1]  # Nothing heard, nothing known


def test_sorting_and_undo_bring_every_file_back(drive):
    drive.add("a.mp3", "b.mp3", "notes.txt", "._a.mp3", "Android/data/x.mp3", "Mazekty/L/01 - s.mp3", "Mazekty/.mazekty-sync.json", "Party/a.mp3")
    before = {n: (drive.root / n).read_bytes() for n in drive.files()}
    info = drive.pc.post("/api/sync/moods/overview", json={"drive_path": drive.path}).json()
    assert (info["songs"], info["loose"], info["in_folders"], info["can_undo"]) == (3, 2, 1, 0)

    assert apply_moods(drive, {"a.mp3": "party", "b.mp3": "sad"}).json()["moved"] == 2
    assert (drive.root / "Party/a.mp3").read_bytes() == b"Party/a.mp3"  # Not overwritten
    assert (drive.root / "Party/a (2).mp3").read_bytes() == b"a.mp3"
    assert (drive.root / "Sad/b.mp3").exists()

    assert apply_moods(drive, {os.path.join("Sad", "b.mp3"): "love"}).json()["moved"] == 1
    assert not (drive.root / "Sad").exists()
    result = drive.pc.post("/api/sync/moods/undo", json={"drive_path": drive.path}).json()
    assert result == {"moved": 2, "failed": []}
    assert {n: (drive.root / n).read_bytes() for n in drive.files()} == before


def test_a_drive_pulled_halfway_can_be_undone(drive, monkeypatch):
    drive.add("a.mp3", "b.mp3", "c.mp3")
    real, calls = mood_sort._rename, []

    def pulled(*args):
        calls.append(args)
        if len(calls) == 2:
            raise KeyboardInterrupt
        real(*args)
    monkeypatch.setattr(mood_sort, "_rename", pulled)
    monkeypatch.setattr(mood_sort, "_tidy", lambda *a: (_ for _ in ()).throw(OSError()))  # The closing save is lost too
    with pytest.raises(KeyboardInterrupt):
        mood_sort.apply(drive.path, dict.fromkeys(["a.mp3", "b.mp3", "c.mp3"], "calm"), MOOD_FOLDERS)
    monkeypatch.undo()
    assert drive.files() == [".mazekty-moods.json", "Calm/a.mp3", "b.mp3", "c.mp3"]
    assert mood_sort.undo(drive.path)["moved"] == 1
    assert drive.files() == ["a.mp3", "b.mp3", "c.mp3"]


def test_a_forged_record_cannot_reach_outside_the_drive(drive, tmp_path):
    (tmp_path / "outside.mp3").write_bytes(b"mine")
    drive.add("a.mp3")
    songs = {"../outside.mp3": "stolen.mp3", "a.mp3": "../planted.mp3", str(tmp_path / "outside.mp3"): "x.mp3"}
    (drive.root / ".mazekty-moods.json").write_text(json.dumps({"folders": {"sad": "../x"}, "songs": songs}), encoding="utf-8")
    assert mood_sort.undo(drive.path)["moved"] == 0
    assert (tmp_path / "outside.mp3").exists() and not (tmp_path / "planted.mp3").exists()


def test_sorting_refuses_bad_requests(drive, app):
    drive.add("a.mp3")
    assert apply_moods(drive, {"a.mp3": "angry"}).status_code == 400
    assert apply_moods(drive, {"a.mp3": "sad"}, names={"sad": "../up"}).status_code == 400
    assert apply_moods(drive, {"a.mp3": "sad"}, drive_path=str(app.songs)).status_code == 400
    assert apply_moods(drive, {"a.mp3": "sad"}, drive_path=str(app.songs.parent)).status_code == 400
    assert apply_moods(drive, {"../songs/x.mp3": "sad"}).json()["missing"] == 1
    assert drive.files() == ["a.mp3"]


def test_scan_remembers_the_users_pick(drive, monkeypatch):
    monkeypatch.setattr(mood_sort, "energy", lambda path, duration: 0.0)
    drive.add("Habiby.mp3", "Album/Garh.mp3")

    def scan(**more):
        assert drive.pc.post("/api/sync/moods/scan", json={"drive_path": drive.path, **more}).status_code == 200
        for _ in range(200):
            job = drive.pc.get("/api/sync/moods/status").json()
            if job["state"] != "running":
                return {s["name"]: s["mood"] for s in job["result"]["songs"]}
            time.sleep(0.01)
    assert scan() == {"Habiby.mp3": "love"}
    assert scan(include_folders=True) == {"Habiby.mp3": "love", "Garh.mp3": "sad"}
    apply_moods(drive, {"Habiby.mp3": "party"}, changed=["Habiby.mp3"])
    drive.pc.post("/api/sync/moods/undo", json={"drive_path": drive.path})
    assert scan() == {"Habiby.mp3": "party"}


def test_energy_tells_a_beat_from_a_hum(tmp_path):
    ffmpeg = platform_utils.find_ffmpeg()
    if not shutil.which(ffmpeg):
        pytest.skip("ffmpeg is not installed")
    beat = "aevalsrc='(sin(2*PI*70*t)+0.5*random(0))*exp(-12*mod(t,0.5))':d=20"
    hum = "sine=frequency=300:duration=20,volume=0.3"
    levels = []
    for i, source in enumerate((beat, hum)):
        path = str(tmp_path / f"{i}.wav")
        subprocess.run([ffmpeg, "-v", "error", "-f", "lavfi", "-i", source, path], check=True, stdin=subprocess.DEVNULL)
        levels.append(mood_sort.energy(path, 20))
    assert levels[0] > 0.5 > -0.5 > levels[1]


# --- Names and repeated songs ---

@pytest.mark.parametrize("raw, latin, arabic", [
    ("Nancy Ajram - Ya Tabtab (Official Music Video) ⧸ نانسي عجرم - يا طبطب", "Nancy Ajram - Ya Tabtab", "نانسي عجرم - يا طبطب"),
    ("Amr Diab - Nour El Ein ｜ Official Music Video - HD Version ｜ عمرو دياب - نور العين", "Amr Diab - Nour El Ein", "عمرو دياب - نور العين"),
    ("Elissa ... Faker ｜ اليسا ... فاكر", "Elissa - Faker", "اليسا - فاكر"),
    ("Sherine - Sabry Aalil (Music Video) ｜ (شيرين - صبري قليل (فيديو كليب", "Sherine - Sabry Aalil", "شيرين - صبري قليل"),
    ("Coldplay - Yellow (Live in Paris)", "Coldplay - Yellow (Live in Paris)", "Coldplay - Yellow (Live in Paris)"),
    ("Radiohead - Video", "Radiohead - Video", "Radiohead - Video"),
    ("(Official Video)", "(Official Video)", "(Official Video)"),
])
def test_clean_names(raw, latin, arabic):
    assert song_names.clean_name(raw).full == latin
    assert song_names.clean_name(raw, "arabic").full == arabic
    assert song_names.clean_name(raw, "original").full == raw


def test_same_song_under_another_name():
    def same(a, b, x, y):
        return song_names.same_song(song_names.identity(a), song_names.identity(b), x, y)
    assert same("Tamer Hosny - Kol Marra", "تامر حسني - كل مرة", 200, 202)
    assert not same("Tamer Hosny - Kol Marra", "تامر حسني - كل مرة", 200, 260)
    assert not same("Tamer Hosny - Kol Marra", "Tamer Hosny - Kol Marra (Remix)", 200, 200)
    assert not same("Amr Diab - Habibi", "Tamer Hosny - Habibi", 200, 200)


def tone(path, *notes, seconds=40, title=None, extra=()):
    """A tune whose loudness moves in its own way."""
    beat = "+".join(f"0.3*sin(2*PI*{f}*t)*gt(sin(2*PI*{r}*t+sin({r}*t)),0.4)" for f, r in notes)
    tags = ["-metadata", f"title={title}"] if title else []
    subprocess.run([FFMPEG, "-v", "error", "-y", "-f", "lavfi", "-i", f"aevalsrc='{beat}':d={seconds}", *extra, *tags, str(path)], check=True)


def wait_for(app, url):
    for _ in range(200):
        job = app.pc.get(url).json()
        if job["state"] != "running":
            return job
        time.sleep(0.05)
    raise AssertionError("still running")


@needs_ffmpeg
def test_duplicates_are_found_by_sound_and_cleaned(app, monkeypatch):
    tone(app.songs / "Kol Marra.mp3", (300, 0.7), (500, 1.1))
    tone(app.songs / "Tamer Hosny - Kol Marra.mp3", (300, 0.7), (500, 1.1), extra=("-af", "volume=0.4,adelay=1000", "-b:a", "64k"))
    tone(app.songs / "Other.mp3", (300, 0.43), (700, 1.9))
    pl = app.pc.post("/api/playlists", json={"name": "P"}).json()["playlist"]
    app.pc.post(f"/api/playlists/{pl['id']}/tracks", json={"tracks": ["Kol Marra.mp3", "Other.mp3"]})
    assert app.pc.post("/api/library/duplicates").status_code == 200
    groups = wait_for(app, "/api/library/job")["result"]["groups"]
    assert [sorted(g) for g in groups] == [["Kol Marra.mp3", "Tamer Hosny - Kol Marra.mp3"]]
    assert groups[0][0] == "Kol Marra.mp3"  # The one in a playlist

    monkeypatch.setattr(server, "trash_media", lambda folder, name: os.remove(os.path.join(folder, name)))
    both = {"keep": "Tamer Hosny - Kol Marra.mp3", "remove": ["Tamer Hosny - Kol Marra.mp3"]}
    assert app.pc.post("/api/library/duplicates/clean", json={"groups": [both]}).status_code == 400
    done = app.pc.post("/api/library/duplicates/clean", json={"groups": [{"keep": "Tamer Hosny - Kol Marra.mp3", "remove": ["Kol Marra.mp3"]}]}).json()
    assert done["deleted"] == ["Kol Marra.mp3"]
    assert app.pc.get("/api/playlists").json()["playlists"][0]["tracks"] == ["Tamer Hosny - Kol Marra.mp3", "Other.mp3"]


# --- Queue: kept, scheduled, playlists ---

def restart(monkeypatch):
    """What a new start of the app sees: the files, nothing from memory."""
    monkeypatch.setattr(server, "all_items", {})
    monkeypatch.setattr(server, "waiting", {})
    monkeypatch.setattr(server, "waiting_tasks", {})
    monkeypatch.setattr(server, "download_queue", asyncio.Queue())
    monkeypatch.setattr(server, "session_stats", dict.fromkeys(server.session_stats, 0))


ENTRIES = [
    {"url": f"https://y/{n}", "title": f"Singer - {n}", "is_playlist": True, "is_channel": False, "duration": None,
     "playlist_title": "Summer", "playlist_url": "https://www.youtube.com/playlist?list=PL1", "playlist_index": i, "playlist_total": 3}
    for i, n in enumerate(["One", "Two", "Three"], 1)
]


@pytest.fixture
def queue(app, monkeypatch):
    restart(monkeypatch)
    monkeypatch.setattr(server.downloader_instance, "resolve_urls", lambda text: [dict(e) for e in ENTRIES])
    return app


def test_queue_survives_a_restart(queue, monkeypatch):
    async def first():
        await server.resolve_and_enqueue(server.DownloadRequest(urls="x", folder=str(queue.songs)))
        ids = list(server.all_items)
        server.all_items[ids[0]]["status"] = "completed"
        server.all_items[ids[1]]["status"] = "downloading"
        server.save_queue()
    asyncio.run(first())
    restart(monkeypatch)

    async def second():
        server.restore_queue()
        return [server.download_queue.get_nowait()["title"] for _ in range(server.download_queue.qsize())]
    assert asyncio.run(second()) == ["Singer - Two", "Singer - Three"]


def test_schedule_survives_a_restart_and_can_be_cancelled(queue, monkeypatch):
    async def first():
        request = server.DownloadRequest(urls="https://y/1").model_dump()
        server._wait_then_download("later_a", {"due": time.time() + 900, "later": True, "request": request})
        server._wait_then_download("later_b", {"due": time.time() + 0.05, "later": True, "request": request})
        for task in server.waiting_tasks.values():
            task.cancel()
        await asyncio.sleep(0)
    asyncio.run(first())
    restart(monkeypatch)

    async def second():
        await asyncio.sleep(0.1)
        server.restore_queue()
        await asyncio.sleep(0.3)
        assert server.download_queue.qsize() == 3  # The time that passed while the app was closed
        assert [e["id"] for e in server.scheduled_list()] == ["later_a"]
        await server.cancel_scheduled_download("later_a")
        assert server.scheduled_list() == []
    asyncio.run(second())
    saved = json.load(open(server._queue_file(), encoding="utf-8"))
    assert saved["waiting"] == {}


def test_a_broken_queue_file_does_not_stop_the_app(queue):
    for text in ("", "[]", '{"items": 3}', '{"items": [{"id": 1}], "waiting": {}}', '{"items": [], "waiting": {"a": {"due": 1, "request": {}}}}'):
        open(server._queue_file(), "w", encoding="utf-8").write(text)
        server.restore_queue()
    assert server.all_items == {}


def test_youtube_playlist_becomes_a_playlist_in_its_order(queue):
    async def run():
        request = server.DownloadRequest(urls="x", folder=str(queue.songs))
        await server.resolve_and_enqueue(request)
        items = list(server.all_items.values())
        for i in (2, 0, 1):
            await server._add_to_source_playlist(items[i], f"{i + 1}.mp3")
        await server.resolve_and_enqueue(request)  # The same link again
        await server.resolve_and_enqueue(request.model_copy(update={"make_playlist": False}))
        assert list(server.all_items.values())[-1]["playlist_id"] is None
    asyncio.run(run())
    playlists = server.load_playlists()
    assert [(p["name"], p["tracks"]) for p in playlists] == [("Summer", ["1.mp3", "2.mp3", "3.mp3"])]


def test_only_the_chosen_songs_are_queued(queue):
    asyncio.run(server.resolve_and_enqueue(server.DownloadRequest(urls="x", selected_urls=["https://y/Two"])))
    assert [i["title"] for i in server.all_items.values()] == ["Singer - Two"]


def run_worker(monkeypatch, download, item):
    monkeypatch.setattr(server.downloader_instance, "download_item", download)

    async def run():
        monkeypatch.setattr(server, "queue_resume_event", asyncio.Event())
        server.queue_resume_event.set()
        monkeypatch.setattr(server, "download_queue", asyncio.Queue())
        server.main_event_loop = asyncio.get_running_loop()
        server.all_items[item["id"]] = item
        await server.download_queue.put(item)
        worker = asyncio.create_task(server.queue_worker())
        await asyncio.wait_for(server.download_queue.join(), 10)
        worker.cancel()
    asyncio.run(run())


def test_cancel_stops_a_running_download(queue, monkeypatch):
    part = queue.songs / "a.webm.part"
    part.write_bytes(b"x")

    def download(progress_hook, **kw):
        progress_hook({"status": "downloading", "tmpfilename": str(part)})
        server.cancelled_item_ids.add("i1")
        progress_hook({"status": "downloading", "tmpfilename": str(part)})
        raise AssertionError("went on")
    item = {"id": "i1", "url": "u", "title": "A", "folder": str(queue.songs), "status": "queued"}
    run_worker(monkeypatch, download, item)
    assert item["status"] == "cancelled" and not part.exists()


@needs_ffmpeg
def test_a_song_under_another_name_is_not_downloaded_again(queue, monkeypatch):
    tone(queue.songs / "تامر حسني - كل مرة.mp3", (300, 0.7), seconds=30)
    calls = []

    def download(**kw):
        calls.append(kw["force"])
        return {"file_name": "new.mp3", "title": "x"}
    item = {"id": "i1", "url": "u", "title": "Tamer Hosny - Kol Marra (Official Video)", "duration": 31, "audio_format": "mp3",
            "folder": str(queue.songs), "status": "queued"}
    run_worker(monkeypatch, download, item)
    assert item["status"] == "skipped" and item["existing_file"] == "تامر حسني - كل مرة.mp3" and not calls
    run_worker(monkeypatch, download, {**item, "force": True})
    assert calls == [True]


# --- Library: favourites, moods, many at once ---

def test_favourites_follow_a_rename(app):
    app.song("a.mp3", "b.mp3")
    for name in ("a.mp3", "b.mp3"):
        app.pc.post("/api/playlists/favorite", json={"filename": name, "on": True, "name": "Fav"})
    app.pc.post("/api/playlists/favorite", json={"filename": "b.mp3", "on": False})
    app.pc.post("/api/library/rename", json={"filename": "a.mp3", "new_name": "c"})
    assert [(p["id"], p["name"], p["tracks"]) for p in server.load_playlists()] == [("pl_favorites", "Fav", ["c.mp3"])]


def test_mood_picks_show_in_the_library(app):
    app.song("a.mp3")
    assert app.pc.post("/api/library/moods", json={"moods": {"a.mp3": "nope"}}).status_code == 400
    assert app.pc.post("/api/library/moods", json={"moods": {"a.mp3": "sad"}}).status_code == 200
    app.pc.post("/api/library/rename", json={"filename": "a.mp3", "new_name": "Another"})
    song = app.pc.get("/api/downloads").json()["files"][0]
    assert (song["name"], song["mood"], song["mood_sure"]) == ("Another.mp3", "sad", True)


@needs_ffmpeg
def test_library_moods_are_worked_out_once(app):
    tone(app.songs / "Habibi.mp3", (300, 0.7))
    app.pc.post("/api/library/moods/scan")
    assert wait_for(app, "/api/library/job")["result"] == {"songs": 1}
    assert app.pc.get("/api/downloads").json()["files"][0]["mood"]
    app.pc.post("/api/library/moods/scan")
    assert wait_for(app, "/api/library/job")["result"] == {"songs": 0}


def test_deleting_many_reports_what_stayed(app, monkeypatch):
    app.song("a.mp3", "b.mp3", "c.mp3")

    def trash(folder, name):
        if name == "b.mp3":
            raise LibraryError("busy")
        os.remove(os.path.join(folder, name))
    monkeypatch.setattr(server, "trash_media", trash)
    done = app.pc.post("/api/library/delete", json={"filenames": ["a.mp3", "b.mp3"]}).json()
    assert done["deleted"] == ["a.mp3"] and done["failed"] == [{"name": "b.mp3", "error": "busy"}]
    assert sorted(os.listdir(app.songs)) == ["b.mp3", "c.mp3"]


# --- Sending songs out ---

@needs_ffmpeg
def test_usb_leaves_out_songs_that_are_elsewhere_on_the_drive(pro, tmp_path):
    drive = tmp_path / "stick"
    (drive / "Old").mkdir(parents=True)
    tone(pro.songs / "Tamer Hosny - Kol Marra.mp3", (300, 0.7), seconds=30)
    tone(pro.songs / "New.mp3", (300, 0.9), seconds=20)
    tone(drive / "Old" / "تامر حسني - كل مرة.mp3", (300, 0.7), seconds=30)
    pl = pro.pc.post("/api/playlists", json={"name": "Road"}).json()["playlist"]
    pro.pc.post(f"/api/playlists/{pl['id']}/tracks", json={"tracks": ["Tamer Hosny - Kol Marra.mp3", "New.mp3"]})
    request = {"drive_path": str(drive), "playlist_ids": [pl["id"]]}

    plan = pro.pc.post("/api/sync/usb-drive/plan", json=request).json()
    assert (plan["elsewhere"], plan["copy"]) == (1, 1)
    assert pro.pc.post("/api/sync/usb-drive/plan", json={**request, "skip_existing": False}).json()["copy"] == 2
    for _ in range(2):  # The second time there is nothing left to do.
        pro.pc.post("/api/sync/usb-drive", json=request)
        result = wait_for(pro, "/api/sync/usb-drive/status")["result"]
    assert (result["copied"], result["elsewhere"], result["deleted"]) == (0, 1, 0)
    m3u = next(drive.rglob("*.m3u*"))
    lines = [x for x in m3u.read_text(encoding="utf-8-sig").splitlines() if x and not x.startswith("#")]
    assert len(lines) == 2
    assert all((m3u.parent / line).is_file() for line in lines)


FAKE_ADB = r'''
import os, re, shutil, sys, shlex, time
root, args = os.environ["FAKE_PHONE"], sys.argv[3:]
local = lambda p: os.path.join(root, p.lstrip("/"))
if args[0] == "get-state": print("device")
elif args[0] == "push":
    if os.environ.get("FAKE_SLOW"): time.sleep(20)
    shutil.copy(args[1], local(args[2]))
else:
    words = shlex.split(args[1])
    if words[0] == "mkdir": os.makedirs(local(words[2]), exist_ok=True)
    elif words[0] == "rm" and os.path.exists(local(words[2])): os.remove(local(words[2]))
    elif words[0] == "find":
        for d, _, names in os.walk(local(words[1])):
            for n in names:
                p = os.path.join(d, n)
                sys.stdout.buffer.write(f"{os.path.getsize(p)} /{os.path.relpath(p, root).replace(os.sep, '/')}\n".encode())
'''


@pytest.fixture
def android(pro, tmp_path, monkeypatch):
    script = tmp_path / "adb.py"
    script.write_text(FAKE_ADB, encoding="utf-8")
    root = tmp_path / "phone"
    root.mkdir()
    monkeypatch.setenv("FAKE_PHONE", str(root))
    monkeypatch.setattr(android_sync, "find_adb_executable", lambda: "adb")
    start = android_sync._Phone.__init__

    def fake(self, adb, device):
        start(self, adb, device)
        self.base = [sys.executable, str(script), "-s", device]
    monkeypatch.setattr(android_sync._Phone, "__init__", fake)
    return root


def test_android_gets_playlists_once(pro, android):
    pro.song("It's a (song).mp3", "أغنية.mp3")
    pl = pro.pc.post("/api/playlists", json={"name": "Road & صيف"}).json()["playlist"]
    pro.pc.post(f"/api/playlists/{pl['id']}/tracks", json={"tracks": ["It's a (song).mp3", "أغنية.mp3"]})
    request = {"device_id": "X1", "playlist_ids": [pl["id"]]}
    assert pro.pc.post("/api/sync/android", json=request).status_code == 200
    result = wait_for(pro, "/api/sync/android/status")["result"]
    assert (result["copied"], result["failed"]) == (2, [])
    folder = android / "sdcard" / "Music" / "Mazekty" / "Road & صيف"
    assert sorted(os.listdir(folder)) == ["It's a (song).mp3", "أغنية.mp3"]
    pro.pc.post("/api/sync/android", json=request)
    result = wait_for(pro, "/api/sync/android/status")["result"]
    assert (result["copied"], result["skipped"]) == (0, 2)


def test_android_can_be_stopped(pro, android, monkeypatch):
    monkeypatch.setenv("FAKE_SLOW", "1")
    pro.song("a.mp3")
    pro.pc.post("/api/sync/android", json={"device_id": "X1", "include_library": True})
    time.sleep(1)
    assert pro.pc.post("/api/sync/android", json={"device_id": "X1", "include_library": True}).status_code == 409
    pro.pc.post("/api/sync/android/cancel")
    assert wait_for(pro, "/api/sync/android/status")["result"]["cancelled"]


def test_phone_reads_playlists_but_cannot_change_them(pro):
    pro.song("a.mp3", "b.mp3")
    pl = pro.pc.post("/api/playlists", json={"name": "P"}).json()["playlist"]
    pro.pc.post(f"/api/playlists/{pl['id']}/tracks", json={"tracks": ["a.mp3"]})
    p = phone(pro)
    assert p.get("/api/mobile/playlists").status_code == 403
    key = pro.pc.get("/api/mobile/info").json()["mobile_url"].split("?", 1)[1]
    p.get(f"/mobile?{key}")
    assert p.get("/api/mobile/playlists").json()["playlists"] == [{"id": pl["id"], "name": "P", "tracks": ["a.mp3"]}]
    assert p.get(f"/api/mobile/download-zip?playlist={pl['id']}").content[:2] == b"PK"
    for method, url in (("post", "/api/playlists"), ("post", "/api/playlists/favorite"), ("post", "/api/library/moods"), ("post", "/api/library/duplicates/clean")):
        assert getattr(p, method)(url, json={}).status_code == 403


# --- Songs of the library that are not on the drive yet ---

def missing(drive):
    return drive.pc.post("/api/sync/moods/missing", json={"drive_path": drive.path}).json()


def copy_moods(drive, moods, **more):
    body = {"drive_path": drive.path, "moods": moods, "names": MOOD_FOLDERS, **more}
    assert drive.pc.post("/api/sync/moods/copy", json=body).status_code == 200
    return wait_for(drive, "/api/sync/moods/status")


def test_missing_songs_are_copied_into_mood_folders(app, drive):
    app.song("a.mp3", "b.mp3", "c.mp3", "a_trimmed.mp3", "clip.mp4", "ring.m4r")
    drive.add("b.mp3")
    (drive.root / "Old").mkdir()
    (drive.root / "Old" / "b.mp3").write_bytes((app.songs / "b.mp3").read_bytes())
    assert missing(drive) == {"count": 2, "videos": 1, "bytes": sum((app.songs / n).stat().st_size for n in ("a.mp3", "c.mp3", "clip.mp4"))}

    job = copy_moods(drive, {"a.mp3": "sad", "c.mp3": "party"}, changed=["a.mp3"])
    assert (job["result"]["copied"], job["result"]["failed"]) == (2, [])
    assert {"Sad/a.mp3", "Party/c.mp3", "b.mp3", "Old/b.mp3"} <= set(drive.files())
    assert missing(drive)["count"] == 0
    info = drive.pc.post("/api/sync/moods/overview", json={"drive_path": drive.path}).json()
    assert info["moods"] == {"sad": 1, "party": 1} and info["can_undo"] == 0
    assert drive.pc.get("/api/downloads").json()["files"] and server._load_mood_choices()  # The pick is remembered


def test_songs_from_a_synced_playlist_are_not_missing(app, drive):
    app.song("a.mp3", "b.mp3")
    pl = drive.pc.post("/api/playlists", json={"name": "P"}).json()["playlist"]
    drive.pc.post(f"/api/playlists/{pl['id']}/tracks", json={"tracks": ["a.mp3"]})
    drive.pc.post("/api/sync/usb-drive", json={"drive_path": drive.path, "playlist_ids": [pl["id"]], "preserve_order": True})
    wait_for(drive, "/api/sync/usb-drive/status")
    assert any(f.endswith("01 - a.mp3") for f in drive.files())
    assert missing(drive)["count"] == 1


def test_copy_joins_a_mood_folder_named_in_another_language(app, drive):
    app.song("a.mp3")
    drive.add("حزين/a.mp3")  # Another song with the same name
    copy_moods(drive, {"a.mp3": "sad"}, other_names={"sad": ["Sad", "حزين"]})
    assert drive.files() == [".mazekty-moods.json", "حزين/a (2).mp3", "حزين/a.mp3"]
    assert (drive.root / "حزين" / "a.mp3").read_bytes() == "حزين/a.mp3".encode()


def test_undo_keeps_copied_songs(app, drive):
    app.song("a.mp3")
    drive.add("old.mp3")
    copy_moods(drive, {"a.mp3": "sad"})
    apply_moods(drive, {"old.mp3": "sad"})
    assert drive.pc.post("/api/sync/moods/undo", json={"drive_path": drive.path}).json()["moved"] == 1
    assert drive.files() == [".mazekty-moods.json", "Sad/a.mp3", "old.mp3"]


def test_copy_refuses_bad_requests(app, drive, monkeypatch):
    app.song("a.mp3")
    (app.songs.parent / "secret.mp3").write_bytes(b"x")
    assert copy_moods(drive, {"../secret.mp3": "sad"})["result"]["missing"] == 1
    assert copy_moods(drive, {"a.mp3": "angry"})["state"] == "error"
    assert copy_moods(drive, {"a.mp3": "sad"}, names={"sad": "../up"})["state"] == "error"
    monkeypatch.setattr(mood_sort.shutil, "disk_usage", lambda p: SimpleNamespace(total=9, used=9, free=0))
    assert copy_moods(drive, {"a.mp3": "sad"})["state"] == "error"
    assert not [f for f in drive.files() if f.endswith(".mp3")]


def test_copy_can_be_stopped_without_half_songs(app, drive, monkeypatch):
    app.song("a.mp3", "b.mp3")
    real = mood_sort._copy_file

    def one_then_stop(*args):
        real(*args)
        server.mood_cancel.set()
    monkeypatch.setattr(mood_sort, "_copy_file", one_then_stop)
    result = copy_moods(drive, {"a.mp3": "sad", "b.mp3": "sad"})["result"]
    assert result["cancelled"] and result["copied"] == 1
    assert [f for f in drive.files() if "json" not in f] == ["Sad/a.mp3"]


@needs_ffmpeg
def test_missing_songs_get_a_mood_first(app, drive):
    tone(app.songs / "Habibi.mp3", (300, 0.7))
    drive.pc.post("/api/sync/moods/missing/scan", json={"drive_path": drive.path})
    result = wait_for(drive, "/api/sync/moods/status")["result"]
    assert result["copy"] and [(s["name"], s["mood"], s["size"] > 0) for s in result["songs"]] == [("Habibi.mp3", "love", True)]
    assert drive.files() == []
    assert drive.pc.get("/api/downloads").json()["files"][0]["mood"] == "love"


def test_missing_videos_go_to_their_own_folder(app, drive):
    app.song("a.mp3", "a.mp4", "b.mp4")
    drive.add("Videos/b.mp4")
    (drive.root / "Videos" / "b.mp4").write_bytes((app.songs / "b.mp4").read_bytes())
    (drive.root / "a.mp3").write_bytes((app.songs / "a.mp3").read_bytes())  # The song is there, its video is not
    assert (missing(drive)["count"], missing(drive)["videos"]) == (0, 1)
    drive.pc.post("/api/sync/moods/missing/scan", json={"drive_path": drive.path})
    songs = wait_for(drive, "/api/sync/moods/status")["result"]["songs"]
    assert [(s["name"], s["mood"]) for s in songs] == [("a.mp4", "videos")]
    names = {"names": {"videos": "فيديوهات"}, "other_names": {"videos": ["Videos"]}}
    assert copy_moods(drive, {"a.mp4": "videos"}, **names)["result"]["copied"] == 1
    assert copy_moods(drive, {"a.mp3": "videos", "a.mp4": "sad"}, names={"videos": "Videos", "sad": "Sad"})["result"]["missing"] == 2
    assert {"Videos/a.mp4", "Videos/b.mp4"} <= set(drive.files()) and missing(drive)["videos"] == 0
    info = drive.pc.post("/api/sync/moods/overview", json={"drive_path": drive.path}).json()
    assert info["videos"] == 2 and info["moods"] == {}


def test_a_song_on_the_drive_does_not_hide_its_video(app, drive):
    app.song("a.mp4")
    drive.add("Old/a.mp3")
    body = {"drive_path": drive.path, "playlist_ids": [], "include_library": True}
    plan = drive.pc.post("/api/sync/usb-drive/plan", json=body).json()
    assert plan["copy"] == 1, plan


# --- Searching by voice ---

@pytest.mark.parametrize("said, query", [
    ("شغل لي أغنية أنغام سيدي وصالك", "أنغام سيدي وصالك"), ("هاتي لي حماقي ادرينالين", "حماقي ادرينالين"),
    ("عايز اغنيه شيرين جرح تاني", "شيرين جرح تاني"), ("دور على كايروكي", "كايروكي"), ("شغللي تملي معاك", "تملي معاك"),
    ("لو سمحت هات لي نانسي", "نانسي"), ("نانسي عجرم يا طبطب", "نانسي عجرم يا طبطب"), ("هات ايديك", "هات ايديك"),
    ("عايز اعيش", "عايز اعيش"), ("على بالي", "على بالي"), ("شغل لي", "شغل لي"),
    ("play me the song Hello", "Hello"), ("Play Hard", "Play Hard"), ("search for Adele", "Adele"),
])
def test_only_the_song_is_searched_for(said, query):
    assert listen.wanted(said) == query


@pytest.mark.parametrize("text, query", [
    ("دور لي على بلاي ليست فيها عمرو دياب", "عمرو دياب"), ("بلاي ليست أغاني أفراح", "أغاني أفراح"),
    ("شغل بلاي ليست بتاعت كايروكي", "كايروكي"), ("عايز بلايليست انغام", "انغام"), ("عمرو دياب بلاي ليست", "عمرو دياب"),
    ("قائمة تشغيل فيروز", "فيروز"), ("احلى بلاي ليست رومانسي", "احلى رومانسي"), ("هات لي البلاي ليست بتاعة وائل جسار", "وائل جسار"),
    ("find me a playlist of Adele", "Adele"), ("90s playlist", "90s"), ("بلاي ليست", "بلاي ليست"),
    ("بلاي ليست منير", "منير"), ("عمرو دياب", None), ("Play Hard", None), ("هات ايديك", None),
])
def test_asking_for_a_playlist(text, query):
    assert listen.playlist_wanted(text) == query


def test_opening_a_playlist_writes_nothing_where_the_app_runs(app, monkeypatch, tmp_path):
    """Installed, the app runs from Program Files, where making a folder is refused."""
    here = tmp_path / "program files"
    here.mkdir()
    monkeypatch.chdir(here)
    monkeypatch.setattr(server.downloader_instance, "get_info", lambda url: {"is_playlist": True, "entries": [], "url": url})
    answer = app.pc.post("/api/analyze", json={"url": "https://www.youtube.com/playlist?list=PL1"})
    assert answer.status_code == 200 and answer.json()["results"][0]["status"] == "success"
    assert os.listdir(here) == []


def test_search_finds_songs_or_playlists(app, pro, monkeypatch):
    asked = []

    class Fake:
        def __init__(self, opts): asked.append(opts["playlistend"])
        def __enter__(self): return self
        def __exit__(self, *rest): return False
        def extract_info(self, query, download):
            asked.append(query)
            return {"entries": iter([None, {"id": "PL1", "title": "Mix", "channel": "Me", "duration": None,
                                            "thumbnails": [{"url": "small"}, {"url": "big"}], "url": "https://www.youtube.com/playlist?list=PL1"}])}

    monkeypatch.setattr("downloader.yt_dlp.YoutubeDL", Fake)
    search = lambda **body: app.pc.post("/api/search", json=body).json()

    lists = search(query="بلاي ليست فيها عمرو & دياب")
    assert (lists["kind"], lists["query"]) == ("playlists", "عمرو & دياب")
    assert lists["results"] == [{"id": "PL1", "title": "Mix", "uploader": "Me", "thumbnail": "big", "url": "https://www.youtube.com/playlist?list=PL1"}]
    assert asked[0] == 12 and asked[1].startswith("https://www.youtube.com/results?search_query=") and " & " not in asked[1]

    assert search(query="عمرو دياب")["kind"] == "songs" and asked[-1] == "ytsearch12:عمرو دياب"
    assert search(query="عمرو دياب", kind="playlists")["kind"] == "playlists" and "/results?" in asked[-1]
    assert search(query="playlist", kind="songs")["kind"] == "songs" and asked[-1] == "ytsearch12:playlist"
    assert app.pc.post("/api/search", json={"query": "x", "kind": "albums"}).status_code == 422


@needs_ffmpeg
def test_listening_picks_the_song_or_the_words(app, pro, tmp_path, monkeypatch):
    def hear(seconds, words, song):
        asked = []
        def answer(name, result):
            def run(sound, *rest):
                asked.append(name)
                assert abs(len(sound) / 2 / listen.RATE - seconds) < 0.2
                if isinstance(result, Exception):
                    raise result
                return result
            return run
        monkeypatch.setattr(listen, "words", answer("words", words))
        monkeypatch.setattr(listen, "song", answer("song", song))
        tone(tmp_path / "r.mp3", (300, 0.5), seconds=seconds)
        reply = pro.pc.post("/api/listen", files={"recording": ("r", (tmp_path / "r.mp3").read_bytes())}, data={"language": "ar"})
        return reply.status_code, reply.json(), sorted(asked)

    assert hear(2, "هات لي نانسي", None) == (200, {"kind": "words", "query": "نانسي", "heard": "هات لي نانسي"}, ["words"])
    assert hear(6, "كلام", ("Sherine", "Katar")) == (200, {"kind": "song", "query": "Sherine Katar", "heard": "Sherine - Katar"}, ["song", "words"])
    assert hear(6, "كلام", listen.Busy())[1]["query"] == "كلام"  # One service failing leaves the other
    assert "دقيقة" in hear(9, "كلام", listen.Busy())[1]["detail"]  # but not for a whole song
    assert hear(6, OSError("offline"), ("A", "B"))[1]["kind"] == "song"
    assert hear(6, "", None)[1]["kind"] is None
    assert "دقيقة" in hear(6, "", listen.Busy())[1]["detail"]
    assert hear(2, OSError("offline"), None)[0] == 502


@needs_ffmpeg
def test_listening_refuses_what_is_not_a_recording(app, pro, monkeypatch):
    monkeypatch.setattr(listen, "words", lambda *a: 1 / 0)
    left = set(os.listdir(listen.tempfile.gettempdir()))
    assert pro.pc.post("/api/listen", files={"recording": ("r", b"not sound")}).status_code == 502
    assert pro.pc.post("/api/listen", files={"recording": ("r", b"0" * (server.MAX_RECORDING_BYTES + 1))}).status_code == 413
    assert not [n for n in set(os.listdir(listen.tempfile.gettempdir())) - left if n.startswith("mazekty_listen_")]


def test_listening_needs_pro(app):
    assert app.pc.post("/api/listen", files={"recording": ("r", b"x")}).status_code == 402


@needs_ffmpeg
def test_both_services_can_read_the_sound(tmp_path):
    from shazamio_core import Recognizer
    tone(tmp_path / "r.webm", (300, 0.5), (900, 1.3), seconds=10, extra=("-c:a", "libopus"))
    sound = listen._samples((tmp_path / "r.webm").read_bytes())

    async def fingerprint():
        return await Recognizer().recognize_bytes(listen._wav(sound))
    assert asyncio.run(fingerprint())
    assert listen._flac(sound)[:4] == b"fLaC"


# --- Clean names for songs that are already here ---

RAW = "Elissa - Bastanak ｜ Official Music Video ｜ اليسا - بستناك"


def clean_library(app, style="latin", names=None):
    found = app.pc.post("/api/library/names", json={"style": style}).json()
    names = names or {s["path"]: s["new"] for s in found["songs"]}
    assert app.pc.post("/api/library/names/apply", json={"names": names}).status_code == 200
    return wait_for(app, "/api/library/job")["result"]


def clean_drive(drive, action="apply", style="latin"):
    body = {"drive_path": drive.path, "style": style}
    found = drive.pc.post("/api/sync/names", json=body).json()
    body["names"] = {s["path"]: s["new"] for s in found["songs"]}
    assert drive.pc.post(f"/api/sync/names/{action}", json=body).status_code == 200
    return wait_for(drive, "/api/sync/moods/status")["result"]


@needs_ffmpeg
def test_library_names_are_cleaned_and_put_back(app):
    tone(app.songs / f"{RAW}.mp3", (300, 0.5), seconds=2, title=RAW, extra=("-metadata", "artist=Rotana"))
    app.song(f"{RAW}_karaoke_inst.mp3", "Hakim - Haboso.mp3")
    (app.songs / f"{RAW}.lrc").write_text("words", encoding="utf-8")
    before = {p.name: (p.read_bytes(), p.stat().st_mtime_ns) for p in app.songs.iterdir()}
    pl = app.pc.post("/api/playlists", json={"name": "P"}).json()["playlist"]
    app.pc.post(f"/api/playlists/{pl['id']}/tracks", json={"tracks": [f"{RAW}.mp3"]})
    app.pc.post("/api/library/moods", json={"moods": {f"{RAW}.mp3": "sad"}})

    result = clean_library(app)
    assert not result["failed"]
    assert {p.name for p in app.songs.iterdir()} == {
        "Elissa - Bastanak.mp3", "Elissa - Bastanak_karaoke_inst.mp3", "Elissa - Bastanak.lrc", "Hakim - Haboso.mp3"}
    song = next(f for f in app.pc.get("/api/downloads").json()["files"] if f["name"] == "Elissa - Bastanak.mp3")
    assert (song["artist"], song["title"], song["mood"]) == ("Elissa", "Bastanak", "sad")
    assert (app.songs / "Elissa - Bastanak.mp3").stat().st_mtime_ns == before[f"{RAW}.mp3"][1]
    assert app.pc.get("/api/playlists").json()["playlists"][0]["tracks"] == ["Elissa - Bastanak.mp3"]
    assert app.pc.post("/api/library/names", json={"style": "latin"}).json() == {"songs": [], "total": 2, "synced": 0, "can_undo": 1}

    clean_library(app, "arabic")  # The other language comes from the name it had first.
    assert (app.songs / "اليسا - بستناك.mp3").is_file()
    app.pc.post("/api/library/names/undo")
    assert not wait_for(app, "/api/library/job")["result"]["failed"]
    assert {p.name for p in app.songs.iterdir()} == set(before)
    audio = clean_names._inside(str(app.songs / f"{RAW}.mp3"))
    assert audio == (RAW, "Rotana")
    assert app.pc.get("/api/playlists").json()["playlists"][0]["tracks"] == [f"{RAW}.mp3"]


def test_cleaned_names_never_overwrite_a_song(app):
    app.song("Hakim - Efred ｜ Official Video.mp3", "Hakim - Efred (Official Audio).mp3", "Hakim - Efred.mp3")
    contents = sorted(p.read_bytes() for p in app.songs.iterdir())
    clean_library(app)
    assert sorted(p.name for p in app.songs.iterdir()) == ["Hakim - Efred (2).mp3", "Hakim - Efred (3).mp3", "Hakim - Efred.mp3"]
    assert sorted(p.read_bytes() for p in app.songs.iterdir()) == contents
    result = clean_library(app, names={"Hakim - Efred.mp3": "../../up: a/b?", "../x.mp3": "y", "Hakim - Efred (2).mp3": "  "})
    assert list(result["renamed"]) == ["Hakim - Efred.mp3"]
    assert len(list(app.songs.iterdir())) == 3


def test_drive_names_are_cleaned_where_they_are(app, drive):
    drive.add(f"{RAW}.mp3", "Album/01 - Hakim - Efred ｜ Official Video.mp3", f"Album/{RAW}.mp4", f"Synced/{RAW}.mp3")
    (drive.root / "Synced" / ".mazekty-sync.json").write_text("{}")
    apply_moods(drive, {f"{RAW}.mp3": "love"})
    (drive.root / "all.m3u").write_text(f"#EXTM3U\nLove/{RAW}.mp3\nother.mp3\n", encoding="utf-8")
    before = drive.files()
    preview = drive.pc.post("/api/sync/names", json={"drive_path": drive.path}).json()
    assert (preview["total"], preview["synced"], drive.files()) == (3, 1, before)

    assert len(clean_drive(drive)["renamed"]) == 3
    assert {"Love/Elissa - Bastanak.mp3", "Album/01 - Hakim - Efred.mp3", "Album/Elissa - Bastanak.mp4", f"Synced/{RAW}.mp3"} <= set(drive.files())
    assert (drive.root / "all.m3u").read_text(encoding="utf-8") == "#EXTM3U\nLove/Elissa - Bastanak.mp3\nother.mp3\n"
    # The two undos do not get in each other's way.
    assert drive.pc.post("/api/sync/moods/undo", json={"drive_path": drive.path}).json()["moved"] == 1
    assert "Elissa - Bastanak.mp3" in drive.files()
    assert not clean_drive(drive, "undo")["failed"]
    assert drive.files() == sorted([f"{RAW}.mp3", "Album/01 - Hakim - Efred ｜ Official Video.mp3", f"Album/{RAW}.mp4",
                                    f"Synced/{RAW}.mp3", "Synced/.mazekty-sync.json", "all.m3u"])


def test_a_bad_names_record_on_a_drive_is_ignored(app, drive):
    drive.add("a.mp3")
    record = drive.root / ".mazekty-names.json"
    entry = {"new": "a.mp3", "old": "../../up.mp3", "title": "", "artist": ""}
    for text in ("[]", "nope", json.dumps({"songs": [entry, 5, {"new": 1}]}), json.dumps({"songs": [{**entry, "old": "x.exe"}]})):
        record.write_text(text)
        assert clean_drive(drive, "undo")["renamed"] == {}
        assert "a.mp3" in drive.files()


def test_a_song_renamed_here_is_renamed_on_the_drive_not_copied_again(app, drive):
    app.song(f"{RAW}.mp3")
    pl = drive.pc.post("/api/playlists", json={"name": "P"}).json()["playlist"]
    drive.pc.post(f"/api/playlists/{pl['id']}/tracks", json={"tracks": [f"{RAW}.mp3"]})
    request = {"drive_path": drive.path, "playlist_ids": [pl["id"]]}
    drive.pc.post("/api/sync/usb-drive", json=request)
    assert wait_for(drive, "/api/sync/usb-drive/status")["result"]["copied"] == 1
    clean_library(app)
    drive.pc.post("/api/sync/usb-drive", json=request)
    result = wait_for(drive, "/api/sync/usb-drive/status")["result"]
    assert (result["copied"], result["moved"], result["deleted"]) == (0, 1, 0)
    assert any(f.endswith("Elissa - Bastanak.mp3") for f in drive.files())


def test_a_copy_is_recognised_after_only_one_was_renamed(app, drive):
    (app.songs / "New.mp3").write_bytes(os.urandom(200_000))
    shutil.copy2(app.songs / "New.mp3", drive.root / "Something else.mp3")
    assert missing(drive)["count"] == 0
    (drive.root / "Something else.mp3").write_bytes(os.urandom(200_000))
    shutil.copystat(app.songs / "New.mp3", drive.root / "Something else.mp3")
    assert missing(drive)["count"] == 1  # The same size and time are not enough
