"""Server rules, with stand-in models so the tests run without the big weights."""
import io
import tempfile
from pathlib import Path

import numpy as np
import pytest
from fastapi import WebSocketDisconnect
from fastapi.testclient import TestClient
from PIL import Image

from app import thresholds as t
from app.main import create_app
from app.models import ClipError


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
        self.p, self.calls = p_fake, 0

    def p_fake(self, rgb):
        self.calls += 1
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
    r = client(FakeVoice(0.01)).post("/check/voice", files={"file": ("a.wav", b"123")}, data={"consent": "true"})
    body = r.json()
    assert r.status_code == 200
    assert body["id"] == "voice" and body["source"] == "real" and body["sign"] == "strong_fake"
    assert body["probability"] > 0.9


def test_voice_bands_follow_the_cutoff():
    assert t.voice_sign(0.0005) == "none"
    assert t.voice_sign(0.001) == "weak_fake"
    assert t.voice_sign(0.00346) == "strong_fake"
    assert t.voice_probability(t.VOICE_CUTOFF) == pytest.approx(0.5)
    assert t.voice_probability(t.VOICE_STRONG_FROM) == pytest.approx(0.9, abs=0.001)
    assert t.voice_probability(0.00001) < 0.01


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
