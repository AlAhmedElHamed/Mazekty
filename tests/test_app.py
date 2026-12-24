import asyncio
import os
import shutil
import sys

import pytest
from fastapi import WebSocketDisconnect
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import library_files
import pro_license
import server
from library_files import LibraryError, find_parents, rename_media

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
