"""Big pictures, long sound and long videos are refused before they are decoded. Files are made with FFmpeg and
soundfile on the spot."""
import io
import os
import subprocess
import time
import tracemalloc
from pathlib import Path

import numpy as np
import pytest
import soundfile as sf
from fastapi import HTTPException
from fastapi.testclient import TestClient
from PIL import Image

import app.main as server
from app import media
from app import thresholds as t
from app.main import create_app, decode_image, split_video
from app.models import ClipError, bounded_audio

LIMITS = (2.0, 60.0)
VOICE_CODE = Path(__file__).resolve().parents[1] / "vendor" / "voice" / "src"


def ffmpeg(*args: str, out: Path) -> bytes:
    subprocess.run([media.ffmpeg_exe(), "-v", "error", "-y", *args, str(out)], check=True, timeout=120)
    return out.read_bytes()


def flac_of_silence(seconds: int, rate=16000) -> bytes:
    buffer = io.BytesIO()
    with sf.SoundFile(buffer, "w", rate, 1, format="FLAC", subtype="PCM_16") as f:
        block = np.zeros(rate * 60, dtype=np.int16)
        for _ in range(seconds // 60):
            f.write(block)
        f.write(np.zeros(rate * (seconds % 60), dtype=np.int16))
    return buffer.getvalue()


def ffmpeg_children() -> list[str]:
    found = subprocess.run(["pgrep", "-a", "-P", str(os.getpid())], capture_output=True, text=True).stdout
    return [line for line in found.splitlines() if "ffmpeg" in line]


# ---------------------------------------------------------------- sound (C3)

def test_an_hour_of_flac_is_refused_without_decoding_it():
    data = flac_of_silence(3600)
    assert len(data) < 1_000_000
    tracemalloc.start()
    t0 = time.perf_counter()
    with pytest.raises(ClipError) as refused:
        bounded_audio(data, LIMITS)
    took = time.perf_counter() - t0
    _, peak = tracemalloc.get_traced_memory()
    tracemalloc.stop()
    assert took < 1 and peak < 100_000_000
    assert str(refused.value) == "This clip is 3600.0 s long. Please upload a clip between 2 and 60 seconds."


def test_a_normal_clip_reaches_the_voice_code_with_the_same_samples():
    rate = 44100
    stereo = np.random.default_rng(0).uniform(-0.5, 0.5, (rate * 5, 2)).astype(np.float32)
    for subtype, fmt in (("PCM_16", "WAV"), ("PCM_24", "FLAC")):
        buffer = io.BytesIO()
        sf.write(buffer, stereo, rate, format=fmt, subtype=subtype)
        original = buffer.getvalue()
        passed = bounded_audio(original, LIMITS)
        before, _ = sf.read(io.BytesIO(original), dtype="float32", always_2d=True)
        after, after_rate = sf.read(io.BytesIO(passed), dtype="float32", always_2d=True)
        assert after_rate == rate and np.array_equal(before, after)  # exactly what the voice code read before


def test_a_long_m4a_is_cut_by_ffmpeg_and_refused(tmp_path):
    data = ffmpeg("-f", "lavfi", "-i", "sine=f=300:d=120:sample_rate=48000", "-ac", "2", "-c:a", "aac", out=tmp_path / "long.m4a")
    t0 = time.perf_counter()
    with pytest.raises(ClipError) as refused:
        bounded_audio(data, LIMITS)
    assert time.perf_counter() - t0 < 10
    assert str(refused.value) == "This clip is 120.0 s long. Please upload a clip between 2 and 60 seconds."
    assert ffmpeg_children() == []


def test_a_short_m4a_becomes_a_wav_of_the_same_length(tmp_path):
    data = ffmpeg("-f", "lavfi", "-i", "sine=f=300:d=5:sample_rate=48000", "-c:a", "aac", out=tmp_path / "short.m4a")
    wav = bounded_audio(data, LIMITS)
    info = sf.info(io.BytesIO(wav))
    assert info.samplerate == 48000 and info.channels == 1  # the voice code resamples it itself, as before
    assert abs(info.frames / info.samplerate - 5) < 0.1


def test_unreadable_sound_gives_the_voice_codes_sentence():
    with pytest.raises(ClipError, match=r"^Could not read the audio file \(\w+\)\.$"):
        bounded_audio(b"not sound at all" * 100, LIMITS)


@pytest.mark.skipif(not (VOICE_CODE / "inference.py").exists(), reason="voice code not set up (bash server/setup.sh)")
def test_the_too_long_sentence_is_the_voice_codes_own():
    source = (VOICE_CODE / "inference.py").read_text()
    assert 'f"This clip is {seconds:.1f} s long. Please upload a clip between {min_seconds:g} and "' in source
    assert 'f"{max_seconds:g} seconds."' in source


# ---------------------------------------------------------------- photos (C4)

def png(width: int, height: int, mode="1") -> bytes:
    buffer = io.BytesIO()
    Image.new(mode, (width, height)).save(buffer, "PNG")
    return buffer.getvalue()


def test_a_huge_photo_is_refused_before_decoding():
    data = png(8000, 8000)  # 64 million pixels in a small file
    assert len(data) < 200_000
    tracemalloc.start()
    t0 = time.perf_counter()
    with pytest.raises(HTTPException) as refused:
        decode_image(data)
    took = time.perf_counter() - t0
    _, peak = tracemalloc.get_traced_memory()
    tracemalloc.stop()
    assert refused.value.status_code == 400
    assert refused.value.detail == "This photo is too large. Please send a smaller copy."
    assert took < 0.5 and peak < 20_000_000


def test_a_photo_beyond_pillows_own_limit_gets_the_same_answer():
    data = png(14000, 14000)  # 196 million pixels: Pillow itself refuses this one as it opens it
    with pytest.raises(HTTPException) as refused:
        decode_image(data)
    assert refused.value.detail == "This photo is too large. Please send a smaller copy."


def test_a_12_megapixel_photo_still_reaches_the_face_test():
    seen = []

    class Face:
        def p_fake(self, rgb):
            seen.append(rgb.shape)
            return 0.3

    buffer = io.BytesIO()
    Image.new("RGB", (4000, 3000), (90, 120, 150)).save(buffer, "JPEG")
    client = TestClient(create_app({"voice": object(), "face": Face()}))
    r = client.post("/check/face", files={"file": ("f.jpg", buffer.getvalue())}, data={"consent": "true"})
    assert r.status_code == 200 and seen == [(3000, 4000, 3)]
    big = client.post("/check/face", files={"file": ("f.png", png(8000, 8000))}, data={"consent": "true"})
    assert big.status_code == 400 and big.json()["detail"] == "This photo is too large. Please send a smaller copy."
    assert len(seen) == 1


# ---------------------------------------------------------------- video (C5, C3)

def test_a_ten_minute_video_is_refused_from_its_header(tmp_path):
    data = ffmpeg("-f", "lavfi", "-i", "color=c=gray:s=320x240:r=1:d=600", "-c:v", "mpeg4", out=tmp_path / "long.mkv")
    t0 = time.perf_counter()
    with pytest.raises(HTTPException) as refused:
        split_video(data)
    assert time.perf_counter() - t0 < 2
    assert refused.value.status_code == 400
    assert refused.value.detail == "This video is 600 seconds long. Please send one of 20 seconds or less."
    assert ffmpeg_children() == []


def test_a_video_without_a_length_is_refused():
    with pytest.raises(HTTPException) as refused:
        split_video(b"not a video" * 100)
    assert refused.value.detail == "Could not read this video."


def test_huge_frames_are_shrunk(tmp_path):
    data = ffmpeg("-f", "lavfi", "-i", "color=c=gray:s=8000x8000:r=1:d=1", "-c:v", "png", out=tmp_path / "big.mkv")
    frames, _ = split_video(data)
    assert frames and all(max(f.shape[:2]) <= t.VIDEO_FRAME_SIDE for f in frames)
    portrait = ffmpeg("-f", "lavfi", "-i", "testsrc=s=1080x1920:r=10:d=2", "-c:v", "mpeg4", out=tmp_path / "portrait.mp4")
    frames, _ = split_video(portrait)
    assert frames and all(f.shape[:2] == (1280, 720) for f in frames)


def test_a_normal_video_gives_8_frames_and_its_sound(tmp_path):
    data = ffmpeg("-f", "lavfi", "-i", "testsrc=s=320x240:r=10:d=5", "-f", "lavfi", "-i", "sine=f=300:d=5",
                  "-c:v", "mpeg4", "-c:a", "aac", "-shortest", out=tmp_path / "normal.mp4")
    frames, sound = split_video(data)
    assert len(frames) == 8 and frames[0].shape == (240, 320, 3)
    info = sf.info(io.BytesIO(sound))
    assert info.samplerate == 16000 and info.channels == 1 and 4.5 < info.frames / 16000 < 5.5


def test_sound_is_cut_at_20_seconds_even_when_the_header_lies(tmp_path, monkeypatch):
    data = ffmpeg("-f", "lavfi", "-i", "color=c=gray:s=64x64:r=1:d=2", "-f", "lavfi", "-i", "sine=f=300:d=120",
                  "-c:v", "mpeg4", "-c:a", "aac", out=tmp_path / "long_sound.mkv")
    monkeypatch.setattr(media, "header_seconds", lambda path: 5.0)  # as if the header said 5 seconds
    _, sound = split_video(data)
    info = sf.info(io.BytesIO(sound))
    assert info.frames / info.samplerate <= t.MAX_VIDEO_SECONDS + 0.1


def test_header_length_is_read_without_decoding(tmp_path):
    clip = tmp_path / "c.mkv"
    ffmpeg("-f", "lavfi", "-i", "color=c=gray:s=64x64:r=1:d=7", "-c:v", "mpeg4", out=clip)
    assert media.header_seconds(clip) == pytest.approx(7.0, abs=0.1)
    (tmp_path / "x").write_bytes(b"nothing")
    assert media.header_seconds(tmp_path / "x") is None


def test_every_ffmpeg_call_goes_through_run_ffmpeg():
    """run_ffmpeg gives each call a time limit and keeps FFmpeg off the server's stdin."""
    import app.models as models

    for module in (server, models):
        assert "subprocess.run(" not in Path(module.__file__).read_text()
