"""Rule 6: nothing a person sends stays on disk, even when the server is killed or the terminal is closed."""
import fcntl
import os
import signal
import socket
import stat
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

import app.main as server
from app import media
from app.main import create_app

SERVER = Path(__file__).resolve().parents[1]


def stand_in_app():
    return create_app({"voice": object(), "face": object()})


def runs(root: Path) -> list[Path]:
    return sorted(p for p in root.iterdir() if p.name != ".sweep") if root.exists() else []


@pytest.fixture
def runtime(tmp_path, monkeypatch):
    monkeypatch.setenv("XDG_RUNTIME_DIR", str(tmp_path))
    return tmp_path / "dfd"


def test_start_deletes_what_a_stopped_server_left_behind(runtime):
    runtime.mkdir(mode=0o700)
    (runtime / "dfd-x").mkdir()
    (runtime / "dfd-x" / "clip").write_bytes(b"someone's video")
    (runtime / "run-old").mkdir()
    (runtime / "run-old" / ".lock").touch()  # its server is gone, so nobody holds the lock
    (runtime / "tmpab12.m4a").write_bytes(b"someone's voice")
    with TestClient(stand_in_app()):
        left = runs(runtime)
        assert len(left) == 1 and left[0].name.startswith("run-") and left[0].name != "run-old"
        assert [p.name for p in left[0].iterdir()] == [".lock"]
        assert tempfile.gettempdir() == str(left[0])
        assert stat.S_IMODE(runtime.stat().st_mode) == 0o700
    assert runs(runtime) == [], "deleted on a normal stop too"
    assert tempfile.gettempdir() != str(left[0])


def test_start_keeps_the_folder_of_a_server_that_still_runs(runtime):
    runtime.mkdir(mode=0o700)
    other = runtime / "run-other"
    other.mkdir()
    fd = os.open(other / ".lock", os.O_CREAT | os.O_RDWR, 0o600)
    fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)  # another server is running and holds it
    (other / "clip").write_bytes(b"in use")
    try:
        with TestClient(stand_in_app()):
            assert (other / "clip").exists()
    finally:
        os.close(fd)


def test_without_xdg_runtime_dir_a_private_folder_in_tmp_is_used(tmp_path, monkeypatch):
    monkeypatch.delenv("XDG_RUNTIME_DIR", raising=False)
    monkeypatch.setattr(server, "SYSTEM_TEMP", str(tmp_path))
    with TestClient(stand_in_app()):
        root = tmp_path / f"dfd-server-{os.getuid()}"
        assert stat.S_IMODE(root.stat().st_mode) == 0o700
        assert tempfile.gettempdir().startswith(str(root) + os.sep)
    assert runs(root) == []


def test_refuses_a_folder_that_is_not_its_own(tmp_path, monkeypatch):
    elsewhere = tmp_path / "elsewhere"
    elsewhere.mkdir()
    runtime = tmp_path / "runtime"
    runtime.mkdir()
    (runtime / "dfd").symlink_to(elsewhere)
    monkeypatch.setenv("XDG_RUNTIME_DIR", str(runtime))
    with pytest.raises(RuntimeError, match="not a private folder"):
        with TestClient(stand_in_app()):
            pass


def test_video_files_go_to_the_private_folder_and_are_deleted(runtime, monkeypatch):
    seen = []

    def no_length(path):
        seen.append(Path(path))
        assert Path(path).read_bytes() == b"not a video"
        return None

    monkeypatch.setattr(media, "header_seconds", no_length)
    with TestClient(stand_in_app()) as client:
        r = client.post("/check/video", files={"file": ("v.mp4", b"not a video")}, data={"consent": "true"})
        assert r.status_code == 400
        run = runs(runtime)[0]
        assert seen and seen[0].is_relative_to(run)
        assert [p.name for p in run.iterdir()] == [".lock"]


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def start_server(runtime_dir: Path, port: int) -> subprocess.Popen:
    code = (
        "import uvicorn; from app.main import create_app; "
        f"uvicorn.run(create_app({{'voice': object(), 'face': object()}}), host='127.0.0.1', port={port}, log_level='warning')"
    )
    env = {**os.environ, "XDG_RUNTIME_DIR": str(runtime_dir)}
    process = subprocess.Popen([sys.executable, "-c", code], cwd=SERVER, env=env)
    for _ in range(200):
        try:
            if httpx.get(f"http://127.0.0.1:{port}/health", timeout=1).status_code == 200:
                return process
        except httpx.HTTPError:
            pass
        if process.poll() is not None:
            break
        time.sleep(0.1)
    process.kill()
    raise AssertionError("the test server did not start")


@pytest.mark.parametrize("how", ["hang-up", "kill -9"])
def test_nothing_stays_after_a_hang_up_or_a_kill(tmp_path, monkeypatch, how):
    root = tmp_path / "dfd"
    process = start_server(tmp_path, free_port())
    try:
        [run] = runs(root)
        (run / "dfd-abc").mkdir()
        (run / "dfd-abc" / "clip").write_bytes(b"a video being checked")
        process.send_signal(signal.SIGHUP if how == "hang-up" else signal.SIGKILL)
        process.wait(15)
    finally:
        if process.poll() is None:
            process.kill()
    if how == "hang-up":
        assert runs(root) == [], "SIGHUP stops the server cleanly, like Ctrl+C"
        return
    assert runs(root) == [run], "kill -9 allows no clean-up..."
    monkeypatch.setenv("XDG_RUNTIME_DIR", str(tmp_path))
    with TestClient(stand_in_app()):
        assert not run.exists(), "...so the next start deletes it"
