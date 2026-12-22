import io
import os
import subprocess
import tempfile
from pathlib import Path
from typing import List

import cv2
import numpy as np
import soundfile as sf
from fastapi.testclient import TestClient

os.environ["SKIP_MODEL_LOAD"] = "1"

from server import main as server_main  # noqa: E402
from server.media_utils import get_ffmpeg_exe, prepare_audio_bytes_for_voice  # noqa: E402
from server.schemas import MAX_UPLOAD_BYTES, TestResult  # noqa: E402
from server.voice_detector import classify_voice_sign, map_voice_p_fake_to_probability  # noqa: E402


def _make_wav_bytes(seconds: float, sr: int = 16000) -> bytes:
    buf = io.BytesIO()
    samples = np.zeros(int(sr * seconds), dtype=np.float32)
    sf.write(buf, samples, sr, format="WAV", subtype="PCM_16")
    return buf.getvalue()


def _make_png_bytes() -> bytes:
    img = np.zeros((128, 128, 3), dtype=np.uint8)
    ok, encoded = cv2.imencode(".png", img)
    assert ok
    return encoded.tobytes()


class FakeVoiceService:
    def __init__(self, p_fake: float = 0.0005) -> None:
        self.p_fake = p_fake

    @property
    def is_loaded(self) -> bool:
        return True

    def check_wav_bytes(self, _wav: bytes, orig_seconds: float) -> TestResult:
        if orig_seconds < 2.0 or orig_seconds > 60.0:
            return TestResult(
                id="voice",
                source="real",
                status="done",
                probability=None,
                sign="not_useful",
                finding="Clip length out of bounds.",
                ms=1,
            )
        return TestResult(
            id="voice",
            source="real",
            status="done",
            probability=map_voice_p_fake_to_probability(self.p_fake),
            sign=classify_voice_sign(self.p_fake),  # type: ignore[arg-type]
            finding="Voice test ran.",
            ms=12,
        )


class FakeFaceService:
    @property
    def is_loaded(self) -> bool:
        return True

    def close(self) -> None:
        pass

    def score_frames(self, frames: List[np.ndarray]) -> TestResult:
        assert len(frames) >= 1
        return TestResult(
            id="face_swap",
            source="real",
            status="done",
            probability=0.68,
            sign="weak_fake",
            finding="Weak sign only.",
            ms=15,
        )


def test_health_and_consent_enforcement() -> None:
    with TestClient(server_main.app) as client:
        res = client.get("/health")
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "ok"
        assert body["maxUploadMb"] == 25

        wav = _make_wav_bytes(3.0)
        png = _make_png_bytes()

        # Without consent=true, all media endpoints must refuse.
        r_voice = client.post(
            "/check/voice",
            files={"file": ("clip.wav", wav, "audio/wav")},
            data={"consent": "false"},
        )
        assert r_voice.status_code == 403

        r_face = client.post(
            "/check/face",
            files={"file": ("face.png", png, "image/png")},
        )
        assert r_face.status_code == 403

        r_video = client.post(
            "/check/video",
            files={"file": ("clip.mp4", b"dummy", "video/mp4")},
            data={"consent": "false"},
        )
        assert r_video.status_code == 403


def test_upload_size_limit_enforced() -> None:
    orig_voice = server_main.voice_service
    server_main.voice_service = FakeVoiceService()  # type: ignore[assignment]
    try:
        with TestClient(server_main.app) as client:
            too_big = b"0" * (MAX_UPLOAD_BYTES + 1)
            res = client.post(
                "/check/voice",
                files={"file": ("huge.wav", too_big, "audio/wav")},
                data={"consent": "true"},
            )
            assert res.status_code == 413
    finally:
        server_main.voice_service = orig_voice


def test_voice_thresholds_and_face_endpoint_and_temp_cleanup() -> None:
    assert classify_voice_sign(0.0005) == "none"
    assert classify_voice_sign(0.00106) == "weak_fake"
    assert classify_voice_sign(0.005) == "strong_fake"
    assert map_voice_p_fake_to_probability(0.00106) == 0.5

    orig_voice = server_main.voice_service
    orig_face = server_main.face_service
    server_main.voice_service = FakeVoiceService(p_fake=0.004)  # type: ignore[assignment]
    server_main.face_service = FakeFaceService()  # type: ignore[assignment]
    tmp_root = Path(tempfile.gettempdir())
    before_dirs = set(p.name for p in tmp_root.glob("df_*"))

    try:
        with TestClient(server_main.app) as client:
            wav = _make_wav_bytes(3.0)
            res_v = client.post(
                "/check/voice",
                files={"file": ("clip.wav", wav, "audio/wav")},
                data={"consent": "true"},
            )
            assert res_v.status_code == 200
            assert res_v.json()["sign"] == "strong_fake"

            short_wav = _make_wav_bytes(1.0)
            res_short = client.post(
                "/check/voice",
                files={"file": ("short.wav", short_wav, "audio/wav")},
                data={"consent": "true"},
            )
            assert res_short.status_code == 200
            assert res_short.json()["sign"] == "not_useful"

            png = _make_png_bytes()
            res_f = client.post(
                "/check/face",
                files={"file": ("face.png", png, "image/png")},
                data={"consent": "true"},
            )
            assert res_f.status_code == 200
            assert res_f.json()["sign"] == "weak_fake"
    finally:
        server_main.voice_service = orig_voice
        server_main.face_service = orig_face

    after_dirs = set(p.name for p in tmp_root.glob("df_*"))
    assert before_dirs == after_dirs


def test_webrtc_room_relays_and_cleans_up() -> None:
    with TestClient(server_main.app) as client:
        with client.websocket_connect("/room/abc123") as ws1:
            with client.websocket_connect("/room/abc123") as ws2:
                ws1.send_text('{"type":"offer"}')
                assert ws2.receive_text() == '{"type":"offer"}'
                ws2.send_text('{"type":"answer"}')
                assert ws1.receive_text() == '{"type":"answer"}'
        assert server_main.room_manager.peer_count("abc123") == 0


def test_video_endpoint_extracts_frames_and_audio_and_trims_voice() -> None:
    trimmed_wav, orig_seconds = prepare_audio_bytes_for_voice(_make_wav_bytes(15.0))
    assert round(orig_seconds, 1) == 15.0
    audio_trimmed, sr = sf.read(io.BytesIO(trimmed_wav), dtype="float32")
    assert round(len(audio_trimmed) / sr, 1) == 12.0

    ffmpeg = get_ffmpeg_exe()
    with tempfile.TemporaryDirectory() as tmpdir:
        mp4_path = Path(tmpdir) / "sample.mp4"
        wav_path = Path(tmpdir) / "sample.wav"
        wav_path.write_bytes(_make_wav_bytes(2.5))

        cmd = [
            ffmpeg,
            "-y",
            "-v",
            "error",
            "-f",
            "lavfi",
            "-i",
            "color=c=blue:s=160x120:d=2.5:r=10",
            "-i",
            str(wav_path),
            "-c:v",
            "mpeg4",
            "-c:a",
            "aac",
            "-shortest",
            str(mp4_path),
        ]
        subprocess.run(cmd, check=True, capture_output=True)
        mp4_bytes = mp4_path.read_bytes()

    orig_voice = server_main.voice_service
    orig_face = server_main.face_service
    server_main.voice_service = FakeVoiceService(p_fake=0.0005)  # type: ignore[assignment]
    server_main.face_service = FakeFaceService()  # type: ignore[assignment]
    tmp_root = Path(tempfile.gettempdir())
    before_dirs = set(p.name for p in tmp_root.glob("df_*"))

    try:
        with TestClient(server_main.app) as client:
            res = client.post(
                "/check/video",
                files={"file": ("clip.mp4", mp4_bytes, "video/mp4")},
                data={"consent": "true"},
            )
            assert res.status_code == 200
            items = res.json()
            assert [item["id"] for item in items] == ["face_swap", "voice"]
            assert items[0]["sign"] == "weak_fake"
            assert items[1]["sign"] == "none"
    finally:
        server_main.voice_service = orig_voice
        server_main.face_service = orig_face

    after_dirs = set(p.name for p in tmp_root.glob("df_*"))
    assert before_dirs == after_dirs
