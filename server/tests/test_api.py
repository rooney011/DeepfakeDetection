"""Server rules, with stand-in models so the tests run without the big weights."""
import asyncio
import io
import struct
import subprocess
import tempfile
import threading
import time
from pathlib import Path

import httpx
import numpy as np
import pytest
from fastapi import WebSocketDisconnect
from fastapi.testclient import TestClient
from PIL import EpsImagePlugin, Image, ImageFile

import app.main as server
from app import thresholds as t
from app.main import create_app
from app.models import ClipError

TOO_LARGE = "The file is larger than 25 MB."


class FakeVoice:
    def __init__(self, p_fake=0.01, error=None):
        self.p, self.error, self.calls = p_fake, error, 0

    def p_fake(self, data):
        self.calls += 1
        if self.error:
            raise ClipError(self.error)
        return self.p, 4.0


class FakeFace:
    def __init__(self, p_fake=0.3):
        self.p, self.calls, self.shapes = p_fake, 0, []

    def p_fake(self, rgb):
        self.calls += 1
        self.shapes.append(rgb.shape)
        return self.p


def client(voice=None, face=None):
    return TestClient(create_app({"voice": voice or FakeVoice(), "face": face or FakeFace()}))


def jpeg_bytes():
    buffer = io.BytesIO()
    Image.fromarray(np.zeros((32, 32, 3), np.uint8)).save(buffer, "JPEG")
    return buffer.getvalue()


def test_health_lists_models():
    assert client().get("/health").json()["models"] == {"voice": "ready", "face": "ready"}


@pytest.mark.parametrize("path", ["/check/voice", "/check/face", "/check/video"])
@pytest.mark.parametrize("consent", [None, "false", "no", ""])
def test_refuses_media_without_consent(path, consent):
    voice, face = FakeVoice(), FakeFace()
    data = {} if consent is None else {"consent": consent}
    r = client(voice, face).post(path, files={"file": ("x", b"123")}, data=data)
    assert r.status_code == 403
    assert voice.calls == 0 and face.calls == 0


def test_refuses_files_over_25_mb():
    r = client().post("/check/voice", files={"file": ("x", b"0" * (t.MAX_UPLOAD_BYTES + 1))}, data={"consent": "true"})
    assert r.status_code == 413


def test_voice_strong_sign():
    r = client(FakeVoice(0.99)).post("/check/voice", files={"file": ("a.wav", b"123")}, data={"consent": "true"})
    body = r.json()
    assert r.status_code == 200
    assert body["id"] == "voice" and body["sign"] == "strong_fake"
    assert body["probability"] > 0.9


def test_voice_is_marked_sample_until_fitted(monkeypatch):
    monkeypatch.setattr(t, "VOICE_FITTED", False)
    r = client(FakeVoice(0.01)).post("/check/voice", files={"file": ("a.wav", b"123")}, data={"consent": "true"})
    assert r.json()["source"] == "sample"
    monkeypatch.setattr(t, "VOICE_FITTED", True)
    r = client(FakeVoice(0.01)).post("/check/voice", files={"file": ("a.wav", b"123")}, data={"consent": "true"})
    assert r.json()["source"] == "real"


def test_voice_bands_follow_the_cutoff():
    assert t.voice_sign(0.05) == "none"
    assert t.voice_sign(0.2) == "weak_fake"
    assert t.voice_sign(0.95) == "strong_fake"
    assert t.voice_probability(t.VOICE_NONE_BELOW) == pytest.approx(0.6, abs=0.001)
    assert t.voice_probability(t.VOICE_CUTOFF) == pytest.approx(0.5)
    assert t.voice_probability(t.VOICE_STRONG_FROM) == pytest.approx(0.9, abs=0.001)
    assert t.voice_probability(0.00001) < 0.05


def test_voice_clip_problem_is_not_useful():
    r = client(FakeVoice(error="This clip is 1.0 s long.")).post("/check/voice", files={"file": ("a.wav", b"1")}, data={"consent": "true"})
    assert r.json()["sign"] == "not_useful" and r.json()["probability"] is None


def test_face_gives_a_weak_sign_at_most():
    r = client(face=FakeFace(0.99)).post("/check/face", files={"file": ("f.jpg", jpeg_bytes())}, data={"consent": "true"})
    body = r.json()
    assert body["sign"] == "weak_fake"
    assert body["probability"] == t.FACE_MAX_PROBABILITY


def test_face_not_found():
    r = client(face=FakeFace(None)).post("/check/face", files={"file": ("f.jpg", jpeg_bytes())}, data={"consent": "true"})
    assert r.json()["sign"] == "not_useful"


def test_unreadable_image():
    r = client().post("/check/face", files={"file": ("f.jpg", b"not an image")}, data={"consent": "true"})
    assert r.status_code == 400


# --- Picture formats (only what phones and browsers send) -------------------------------------------------------

EPS = b"%!PS-Adobe-3.0 EPSF-3.0\n%%BoundingBox: 0 0 100 100\n%%EndComments\nnewpath 10 10 moveto 90 90 lineto stroke\nshowpage\n"
EPS_LOOP = b"%!PS-Adobe-3.0 EPSF-3.0\n%%BoundingBox: 0 0 100 100\n%%EndComments\n{ } loop\n"


def picture(fmt: str, **options) -> bytes:
    rgb = np.random.RandomState(0).randint(0, 255, (40, 50, 3), dtype=np.uint8)
    buffer = io.BytesIO()
    Image.fromarray(rgb).save(buffer, fmt, **options)
    return buffer.getvalue()


@pytest.mark.parametrize("data", [EPS, EPS_LOOP], ids=["eps", "looping eps"])
def test_eps_is_refused_without_running_ghostscript(data, monkeypatch):
    started = []
    monkeypatch.setattr(subprocess, "check_call", lambda *a, **k: started.append(a))  # Pillow starts gs with it
    monkeypatch.setattr(subprocess, "Popen", lambda *a, **k: started.append(a))
    face = FakeFace()
    t0 = time.perf_counter()
    r = client(face=face).post("/check/face", files={"file": ("f.eps", data)}, data={"consent": "true"})
    assert r.status_code == 400 and r.json()["detail"] == "Could not read this image."
    assert time.perf_counter() - t0 < 5
    assert started == [] and face.calls == 0


def test_ghostscript_is_switched_off():
    assert EpsImagePlugin.gs_binary is False and not EpsImagePlugin.has_ghostscript()


def test_ico_holding_a_huge_png_is_refused_before_decoding(monkeypatch):
    png = io.BytesIO()
    Image.new("1", (8000, 8000)).save(png, "PNG")  # 64 million pixels in 8 KB
    png = png.getvalue()
    ico = struct.pack("<HHH", 0, 1, 1) + struct.pack("<BBBBHHII", 0, 0, 0, 0, 1, 32, len(png), 22) + png
    loads = []
    real_load = ImageFile.ImageFile.load
    monkeypatch.setattr(ImageFile.ImageFile, "load", lambda self: loads.append(self.format) or real_load(self))
    face = FakeFace()
    r = client(face=face).post("/check/face", files={"file": ("f.ico", ico)}, data={"consent": "true"})
    assert r.status_code == 400 and r.json()["detail"] == "Could not read this image."
    assert loads == [] and face.calls == 0


@pytest.mark.parametrize("fmt", ["TIFF", "ICO", "PPM"])
def test_other_formats_are_refused(fmt):
    face = FakeFace()
    r = client(face=face).post("/check/face", files={"file": ("f", picture(fmt))}, data={"consent": "true"})
    assert r.status_code == 400 and face.calls == 0


@pytest.mark.parametrize(
    "data",
    [picture("JPEG"), picture("PNG"), picture("WEBP"), picture("GIF"), picture("BMP"),
     picture("MPO", save_all=True, append_images=[Image.new("RGB", (50, 40))])],
    ids=["jpeg", "png", "webp", "gif", "bmp", "multi-picture jpeg"],
)
def test_phone_formats_reach_the_face_test(data):
    face = FakeFace()
    r = client(face=face).post("/check/face", files={"file": ("f", data)}, data={"consent": "true"})
    assert r.status_code == 200 and r.json()["id"] == "face_swap"
    assert face.shapes == [(40, 50, 3)]


def test_photos_are_decoded_one_at_a_time(monkeypatch):
    """Each photo is decoded inside the job, so 8 uploads at once never decode (and hold) 8 photos together."""
    running, most, guard = 0, 0, threading.Lock()

    def slow_decode(data):
        nonlocal running, most
        with guard:
            running += 1
            most = max(most, running)
        time.sleep(0.05)
        with guard:
            running -= 1
        return np.zeros((32, 32, 3), np.uint8)

    monkeypatch.setattr(server, "decode_image", slow_decode)
    face = FakeFace()
    app = create_app({"voice": FakeVoice(), "face": face})

    async def eight():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as c:
            upload = lambda: c.post("/check/face", files={"file": ("f.jpg", jpeg_bytes())}, data={"consent": "true"})  # noqa: E731
            return await asyncio.gather(*(upload() for _ in range(8)))

    responses = asyncio.run(eight())
    assert [r.status_code for r in responses] == [200] * 8
    assert most == 1 and face.calls == 8


def test_face_test_not_ready_decodes_nothing(monkeypatch):
    decoded = []
    monkeypatch.setattr(server, "decode_image", lambda data: decoded.append(data))
    r = TestClient(create_app({"voice": FakeVoice()})).post("/check/face", files={"file": ("f.jpg", jpeg_bytes())}, data={"consent": "true"})
    assert r.status_code == 503 and decoded == []


# --- Upload size, before the form is read -----------------------------------------------------------------------

ORIGIN = "https://web.example"


async def call_asgi(app, path: str, headers: dict, body_chunks):
    """Calls the app as a server would. body_chunks yields the body; returns (status, headers, body, chunks read)."""
    read = 0
    chunks = iter(body_chunks)

    async def receive():
        nonlocal read
        try:
            chunk = next(chunks)
        except StopIteration:
            return {"type": "http.request", "body": b"", "more_body": False}
        read += 1
        return {"type": "http.request", "body": chunk, "more_body": True}

    sent = []

    async def send(message):
        sent.append(message)

    scope = {
        "type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1", "method": "POST", "scheme": "http",
        "path": path, "raw_path": path.encode(), "query_string": b"", "root_path": "",
        "headers": [(k.lower().encode(), v.encode()) for k, v in {"host": "test", "origin": ORIGIN, **headers}.items()],
        "client": ("127.0.0.1", 1), "server": ("test", 80),
    }
    await app(scope, receive, send)
    start = next(m for m in sent if m["type"] == "http.response.start")
    body = b"".join(m.get("body", b"") for m in sent if m["type"] == "http.response.body")
    return start["status"], {k.decode(): v.decode() for k, v in start["headers"]}, body, read


FORM_HEAD = b'--x\r\nContent-Disposition: form-data; name="file"; filename="media"\r\nContent-Type: application/octet-stream\r\n\r\n'
MULTIPART = {"content-type": "multipart/form-data; boundary=x"}


@pytest.mark.parametrize("path", ["/check/voice", "/check/face", "/check/video"])
def test_a_large_content_length_is_refused_before_the_body_is_read(path):
    voice, face = FakeVoice(), FakeFace()
    app = create_app({"voice": voice, "face": face})
    big = (FORM_HEAD if i == 0 else b"0" * 1024 * 1024 for i in range(64))  # 63 MB, more than the header says
    status, headers, body, read = asyncio.run(call_asgi(app, path, {**MULTIPART, "content-length": str(40 * 1024 * 1024)}, big))
    assert status == 413 and body == b'{"detail":"' + TOO_LARGE.encode() + b'"}'
    assert read == 0, "nothing of the body was read, so nothing reached the temp folder"
    assert voice.calls == 0 and face.calls == 0
    assert headers.get("access-control-allow-origin") == "*", "the browser can read the answer"


def test_a_body_sent_in_chunks_is_stopped_once_it_passes_the_limit(tmp_path, monkeypatch):
    monkeypatch.setattr(tempfile, "tempdir", str(tmp_path))  # where the form parser spools what it has read
    voice = FakeVoice()
    app = create_app({"voice": voice, "face": FakeFace()})
    mb = 1024 * 1024
    big = (FORM_HEAD if i == 0 else b"0" * mb for i in range(64))  # 63 MB with no Content-Length: sent in chunks
    status, headers, body, read = asyncio.run(call_asgi(app, "/check/voice", MULTIPART, big))
    assert status == 413 and TOO_LARGE in body.decode()
    assert read <= t.MAX_BODY_BYTES // mb + 2, f"kept reading: {read} chunks"
    assert voice.calls == 0
    assert headers.get("access-control-allow-origin") == "*"


def test_a_file_of_exactly_25_mb_still_reaches_the_test():
    voice = FakeVoice()
    r = client(voice).post("/check/voice", files={"file": ("a.wav", b"0" * t.MAX_UPLOAD_BYTES)}, data={"consent": "true"})
    assert r.status_code == 200 and voice.calls == 1


def test_a_413_from_the_form_check_carries_the_cors_header_too():
    r = client().post("/check/voice", files={"file": ("x", b"0" * (t.MAX_UPLOAD_BYTES + 1))}, data={"consent": "true"}, headers={"origin": ORIGIN})
    assert r.status_code == 413 and r.json()["detail"] == TOO_LARGE
    assert r.headers.get("access-control-allow-origin") == "*"


def test_leaves_no_temp_files(tmp_path, monkeypatch):
    monkeypatch.setenv("XDG_RUNTIME_DIR", str(tmp_path))
    system_before = set(Path(tempfile.gettempdir()).glob("dfd-*"))
    with client() as c:  # as a context manager, so the app starts and uses its private temp folder
        r = c.post("/check/video", files={"file": ("v.mp4", b"not a video")}, data={"consent": "true"})
        assert r.status_code == 400
        [run] = [p for p in (tmp_path / "dfd").iterdir() if p.name.startswith("run-")]
        assert [p.name for p in run.iterdir()] == [".lock"]
    assert not run.exists()
    assert set(Path(tempfile.gettempdir()).glob("dfd-*")) == system_before


def test_room_passes_messages_between_two_people_only(tmp_path, monkeypatch):
    # As a context manager every connection shares one event loop, as under uvicorn. Without it each connection
    # gets its own loop and thread, and the shared room could hang about 1 run in 40 (seen before these fixes too).
    monkeypatch.setenv("XDG_RUNTIME_DIR", str(tmp_path))
    with client() as c:
        with c.websocket_connect("/room/abcd-1234") as a, c.websocket_connect("/room/abcd-1234") as b:
            assert a.receive_text() == '{"type":"peer-joined"}'
            a.send_text('{"type":"offer"}')
            assert b.receive_text() == '{"type":"offer"}'
            with pytest.raises(WebSocketDisconnect):
                with c.websocket_connect("/room/abcd-1234") as third:
                    third.receive_text()


def test_room_refuses_bad_codes(tmp_path, monkeypatch):
    monkeypatch.setenv("XDG_RUNTIME_DIR", str(tmp_path))
    with client() as c, pytest.raises(WebSocketDisconnect):
        with c.websocket_connect("/room/x") as ws:
            ws.receive_text()
