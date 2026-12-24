import json
import os
import sys
import threading

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import usb_sync
from usb_sync import LIBRARY_ID, MANIFEST_NAME, Source, SyncError, build_plan, execute_plan


@pytest.fixture
def env(tmp_path):
    class Env:
        src = tmp_path / "downloads"
        usb = tmp_path / "usb"
        root = usb / "Mazekty"
        known = {"car", "gym"}

        def song(self, name, data=None):
            (self.src / name).write_bytes(data if data is not None else name.encode() * 50)
            return name

        def pl(self, pid, name, *tracks):
            return Source(pid, name, [(t, str(self.src / t)) for t in tracks])

        def plan(self, *sources, **kw):
            return build_plan(str(self.usb), "Mazekty", list(sources), set(self.known), str(self.src), **kw)

        def sync(self, *sources, **kw):
            return execute_plan(self.plan(*sources, **kw))

        def ls(self, folder=""):
            return sorted(p.name for p in (self.root / folder).iterdir() if p.is_file() and p.name != MANIFEST_NAME)

    e = Env()
    e.src.mkdir()
    e.usb.mkdir()
    for n in ("A.mp3", "B.mp3", "C.mp3"):
        e.song(n)
    return e


def test_several_playlists_get_their_own_folder_and_m3u(env):
    r = env.sync(env.pl("car", "Car", "B.mp3", "A.mp3"), env.pl("gym", "جيم", "A.mp3"))
    assert r["copied"] == 3
    assert env.ls("Car") == ["01 - B.mp3", "02 - A.mp3", "Car.m3u"]
    assert env.ls("جيم") == ["01 - A.mp3", "جيم.m3u"]
    assert (env.root / "Car/Car.m3u").read_text("utf-8").split() == "#EXTM3U 01 - B.mp3 02 - A.mp3".split()


def test_second_sync_does_nothing(env):
    env.sync(env.pl("car", "Car", "A.mp3", "B.mp3"))
    r = env.sync(env.pl("car", "Car", "A.mp3", "B.mp3"))
    assert (r["copied"], r["moved"], r["deleted"], r["skipped"]) == (0, 0, 0, 2)


def test_reorder_renames_instead_of_copying(env):
    env.sync(env.pl("car", "Car", "A.mp3", "B.mp3", "C.mp3"))
    r = env.sync(env.pl("car", "Car", "C.mp3", "A.mp3", "B.mp3"))
    assert (r["copied"], r["moved"], r["deleted"]) == (0, 3, 0)
    assert env.ls("Car") == ["01 - C.mp3", "02 - A.mp3", "03 - B.mp3", "Car.m3u"]


def test_playlist_rename_moves_the_folder(env):
    env.sync(env.pl("car", "Car", "A.mp3"))
    r = env.sync(env.pl("car", "Road", "A.mp3"))
    assert (r["copied"], r["moved"]) == (0, 1)
    assert not (env.root / "Car").exists()
    assert env.ls("Road") == ["01 - A.mp3", "Road.m3u"]


def test_mirror_deletes_only_what_mazekty_copied(env):
    env.sync(env.pl("car", "Car", "A.mp3", "B.mp3"))
    (env.root / "Car/mine.mp3").write_bytes(b"user file")
    plan = env.plan(env.pl("car", "Car", "A.mp3"))
    assert plan.summary()["delete_names"] == [os.path.join("Car", "02 - B.mp3")]
    execute_plan(plan)
    assert env.ls("Car") == ["01 - A.mp3", "Car.m3u", "mine.mp3"]


def test_planning_changes_nothing(env):
    env.plan(env.pl("car", "Car", "A.mp3"))
    assert not env.root.exists()


def test_mirror_off_keeps_removed_songs_until_mirror_is_on(env):
    env.sync(env.pl("car", "Car", "A.mp3", "B.mp3"))
    assert env.sync(env.pl("car", "Car", "A.mp3"), mirror=False)["deleted"] == 0
    assert "02 - B.mp3" in env.ls("Car")
    assert env.sync(env.pl("car", "Car", "A.mp3"))["deleted"] == 1


def test_unselected_playlist_is_left_alone(env):
    env.sync(env.pl("car", "Car", "A.mp3"), env.pl("gym", "Gym", "B.mp3"))
    env.sync(env.pl("car", "Car"))
    assert not (env.root / "Car").exists()
    assert env.ls("Gym") == ["01 - B.mp3", "Gym.m3u"]


def test_song_missing_on_pc_is_kept_on_drive_and_in_m3u(env):
    env.sync(env.pl("car", "Car", "A.mp3", "B.mp3"))
    (env.src / "A.mp3").unlink()
    r = env.sync(env.pl("car", "Car", "B.mp3", "A.mp3"))
    assert (r["deleted"], r["missing"]) == (0, [])
    assert env.ls("Car") == ["01 - B.mp3", "02 - A.mp3", "Car.m3u"]


def test_library_from_another_folder_deletes_nothing(env, tmp_path):
    env.sync(env.pl(LIBRARY_ID, "Library", "A.mp3", "B.mp3"), number_files=False)
    other = tmp_path / "other"
    other.mkdir()
    plan = build_plan(str(env.usb), "Mazekty", [Source(LIBRARY_ID, "Library", [])], set(), str(other))
    assert plan.delete_names == []
    assert env.sync(env.pl(LIBRARY_ID, "Library", "A.mp3"), number_files=False)["deleted"] == 1


def test_library_and_playlist_folders_do_not_touch_each_other(env):
    env.sync(env.pl(LIBRARY_ID, "Library", "A.mp3"), env.pl("car", "Car", "B.mp3"))
    env.sync(env.pl(LIBRARY_ID, "Library", "C.mp3"))
    assert env.ls() == ["01 - C.mp3", "Mazekty.m3u"]
    assert env.ls("Car") == ["01 - B.mp3", "Car.m3u"]


def test_changed_song_with_same_size_is_copied_again(env):
    env.sync(env.pl("car", "Car", "A.mp3"))
    env.song("A.mp3", b"x" * (env.src / "A.mp3").stat().st_size)
    os.utime(env.src / "A.mp3", (2e9, 2e9))
    assert env.sync(env.pl("car", "Car", "A.mp3"))["copied"] == 1
    assert (env.root / "Car/01 - A.mp3").read_bytes().startswith(b"xxx")


def test_foreign_file_is_not_overwritten(env):
    (env.root / "Car").mkdir(parents=True)
    (env.root / "Car/01 - A.mp3").write_bytes(b"not ours")
    env.sync(env.pl("car", "Car", "A.mp3"))
    assert (env.root / "Car/01 - A.mp3").read_bytes() == b"not ours"
    assert "01 - A (2).mp3" in env.ls("Car")
    assert env.sync(env.pl("car", "Car", "A.mp3"))["skipped"] == 1


def test_same_named_playlists_and_recreated_playlist(env):
    env.sync(env.pl("car", "Mix", "A.mp3"), env.pl("gym", "mix", "B.mp3"))
    assert env.ls("Mix") == ["01 - A.mp3", "Mix.m3u"]
    assert env.ls("mix (2)") == ["01 - B.mp3", "mix (2).m3u"]
    env.known = {"new", "gym"}
    plan = env.plan(env.pl("new", "Mix", "A.mp3"))
    assert plan.summary()["keep"] == 1 and plan.orphans == []


def test_deleted_playlist_is_reported_not_removed(env):
    env.sync(env.pl("car", "Car", "A.mp3"), env.pl("gym", "Gym", "B.mp3"))
    env.known = {"car"}
    r = env.sync(env.pl("car", "Car", "A.mp3"))
    assert r["orphans"] == ["Gym"] and "01 - B.mp3" in env.ls("Gym")


def test_tampered_manifest_cannot_reach_outside(env):
    victim = env.usb / "victim.mp3"
    victim.write_bytes(b"12345")
    env.root.mkdir()
    entry = {"src": "Z", "size": 5, "mtime": 0}
    (env.root / MANIFEST_NAME).write_text(json.dumps({"playlists": {
        "car": {"name": "Car", "folder": "Car", "files": {"../../victim.mp3": entry}},
        "gym": {"name": "Gym", "folder": "..", "files": {"victim.mp3": entry}},
    }}))
    env.sync(env.pl("car", "Car", "A.mp3"), env.pl("gym", "Gym", "A.mp3"))
    assert victim.exists()


@pytest.mark.parametrize("text", ["", "[]", "{}", '{"playlists": 3}', '{"playlists": {"car": {"folder": "Car", "files": 1}}}'])
def test_broken_manifest_is_survivable(env, text):
    env.root.mkdir()
    (env.root / MANIFEST_NAME).write_text(text)
    assert env.sync(env.pl("car", "Car", "A.mp3"))["copied"] == 1


def test_download_folder_inside_target_is_refused(env):
    with pytest.raises(SyncError):
        build_plan(str(env.src.parent), "downloads", [env.pl("car", "Car", "A.mp3")], {"car"}, str(env.src))


def test_full_drive_is_refused_before_touching_anything(env):
    env.sync(env.pl("car", "Car", "A.mp3"))
    plan = env.plan(env.pl("car", "Car", "B.mp3"))
    plan.free_bytes = -10**6
    with pytest.raises(SyncError):
        execute_plan(plan)
    assert "01 - A.mp3" in env.ls("Car")


def test_cancel_leaves_no_partial_file_and_resumes(env, monkeypatch):
    monkeypatch.setattr(usb_sync, "COPY_CHUNK", 10)
    cancel, progress = threading.Event(), {}
    real = usb_sync._copy_file

    def cancel_on_second(src, dest, on_bytes, ev):
        if src.endswith("B.mp3"):
            ev.set()
        real(src, dest, on_bytes, ev)

    monkeypatch.setattr(usb_sync, "_copy_file", cancel_on_second)
    pl = env.pl("car", "Car", "A.mp3", "B.mp3")
    r = execute_plan(env.plan(pl), progress, cancel)
    assert r["cancelled"] and env.ls("Car") == ["01 - A.mp3", "Car.m3u"]
    monkeypatch.setattr(usb_sync, "_copy_file", real)
    r = env.sync(pl)
    assert (r["copied"], r["skipped"]) == (1, 1)


def test_one_bad_file_does_not_stop_the_rest(env, monkeypatch):
    real = usb_sync._copy_file

    def flaky(src, *a):
        if src.endswith("A.mp3"):
            raise OSError(5, "I/O error")
        real(src, *a)

    monkeypatch.setattr(usb_sync, "_copy_file", flaky)
    r = env.sync(env.pl("car", "Car", "A.mp3", "B.mp3"))
    assert r["copied"] == 1 and [f["name"] for f in r["failed"]] == ["01 - A.mp3"]
    assert (env.root / "Car/Car.m3u").read_text("utf-8").split("\n")[1] == "02 - B.mp3"


def test_track_listed_twice_is_copied_once(env):
    r = env.sync(env.pl("car", "Car", "A.mp3", "B.mp3", "A.mp3"))
    assert r["copied"] == 2
    assert (env.root / "Car/Car.m3u").read_text("utf-8").split("\n")[1:4] == ["01 - A.mp3", "02 - B.mp3", "01 - A.mp3"]


@pytest.mark.parametrize("raw,clean", [('a/b:c?.mp3', "a_b_c_.mp3"), ("CON", "_CON"), ("..", "track"), ("x" * 300 + ".mp3", "x" * 196 + ".mp3")])
def test_safe_name(raw, clean):
    assert usb_sync.safe_name(raw) == clean
