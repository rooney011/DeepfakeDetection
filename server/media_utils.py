import io
import os
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import List, Optional, Tuple

import cv2
import imageio_ffmpeg
import numpy as np
import soundfile as sf

from server.schemas import (
    MAX_VIDEO_SECONDS,
    VIDEO_FRAME_COUNT,
    VOICE_DEMO_MAX_SECONDS,
)


def get_ffmpeg_exe() -> str:
    return shutil.which("ffmpeg") or imageio_ffmpeg.get_ffmpeg_exe()


def _safe_suffix(filename: Optional[str], default: str) -> str:
    if not filename:
        return default
    ext = Path(filename).suffix.lower()
    if ext and len(ext) <= 8 and ext[1:].isalnum():
        return ext
    return default


def prepare_audio_bytes_for_voice(
    raw_bytes: bytes,
    filename: Optional[str] = None,
    max_demo_seconds: float = VOICE_DEMO_MAX_SECONDS,
) -> Tuple[bytes, float]:
    """
    Decodes uploaded audio in a temporary directory, measures original duration,
    trims to max_demo_seconds (12 s for demo speed), returns 16 kHz mono WAV bytes
    and original duration in seconds. Always deletes temporary files.
    """
    suffix = _safe_suffix(filename, ".wav")

    try:
        audio, sr = sf.read(io.BytesIO(raw_bytes), dtype="float32", always_2d=True)
        mono = audio.mean(axis=1)
        orig_seconds = len(mono) / float(sr) if sr else 0.0
        max_samples = int(round(max_demo_seconds * sr))
        trimmed = mono[:max_samples] if max_samples > 0 else mono
        out = io.BytesIO()
        sf.write(out, trimmed, sr, format="WAV", subtype="PCM_16")
        return out.getvalue(), orig_seconds
    except Exception:
        pass

    ffmpeg = get_ffmpeg_exe()
    with tempfile.TemporaryDirectory(prefix="df_audio_") as tmpdir:
        in_path = Path(tmpdir) / f"input{suffix}"
        out_path = Path(tmpdir) / "decoded.wav"
        in_path.write_bytes(raw_bytes)

        # Decode full clip first to measure true duration, or convert and trim via soundfile.
        cmd = [
            ffmpeg,
            "-y",
            "-v",
            "error",
            "-i",
            str(in_path),
            "-ac",
            "1",
            "-ar",
            "16000",
            "-f",
            "wav",
            str(out_path),
        ]
        subprocess.run(cmd, check=True, capture_output=True)
        audio, sr = sf.read(str(out_path), dtype="float32", always_2d=True)
        mono = audio.mean(axis=1)
        orig_seconds = len(mono) / float(sr) if sr else 0.0

        max_samples = int(round(max_demo_seconds * sr))
        trimmed = mono[:max_samples] if max_samples > 0 else mono
        buf = io.BytesIO()
        sf.write(buf, trimmed, sr, format="WAV", subtype="PCM_16")
        return buf.getvalue(), orig_seconds


def decode_image_bgr(raw_bytes: bytes) -> Optional[np.ndarray]:
    arr = np.frombuffer(raw_bytes, dtype=np.uint8)
    if arr.size == 0:
        return None
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    return img


def extract_video_frames_and_audio(
    raw_bytes: bytes,
    filename: Optional[str] = None,
    num_frames: int = VIDEO_FRAME_COUNT,
    max_seconds: float = MAX_VIDEO_SECONDS,
) -> Tuple[List[np.ndarray], Optional[bytes], float]:
    """
    Writes video bytes to a temporary directory, verifies duration <= max_seconds,
    extracts up to num_frames evenly spread BGR frames plus 16 kHz mono WAV audio
    (if an audio track is present), and cleans up all temp files before returning.
    """
    suffix = _safe_suffix(filename, ".mp4")
    ffmpeg = get_ffmpeg_exe()

    with tempfile.TemporaryDirectory(prefix="df_video_") as tmpdir:
        tmp_path = Path(tmpdir)
        video_path = tmp_path / f"upload{suffix}"
        video_path.write_bytes(raw_bytes)

        cap = cv2.VideoCapture(str(video_path))
        if not cap.isOpened():
            raise ValueError("Could not open the uploaded video file.")

        try:
            frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
            fps = float(cap.get(cv2.CAP_PROP_FPS) or 0.0)
            duration_s = (frame_count / fps) if (frame_count > 0 and fps > 0) else 0.0

            if duration_s > max_seconds + 0.5:
                raise ValueError(
                    f"Video is {duration_s:.1f} s long. Maximum allowed length is {max_seconds:.0f} seconds."
                )

            frames: List[np.ndarray] = []
            if frame_count > 0:
                indices = np.linspace(
                    0,
                    max(0, frame_count - 1),
                    min(num_frames, frame_count),
                    dtype=int,
                )
                for idx in indices:
                    cap.set(cv2.CAP_PROP_POS_FRAMES, int(idx))
                    ok, frame = cap.read()
                    if ok and frame is not None:
                        frames.append(frame)
            else:
                # Fallback sequential read when container omits frame count metadata.
                collected: List[np.ndarray] = []
                while len(collected) < 600:
                    ok, frame = cap.read()
                    if not ok or frame is None:
                        break
                    collected.append(frame)
                if collected:
                    step_indices = np.linspace(
                        0, len(collected) - 1, min(num_frames, len(collected)), dtype=int
                    )
                    frames = [collected[int(i)] for i in step_indices]
        finally:
            cap.release()

        audio_path = tmp_path / "audio_16k.wav"
        cmd = [
            ffmpeg,
            "-y",
            "-v",
            "error",
            "-i",
            str(video_path),
            "-vn",
            "-t",
            str(VOICE_DEMO_MAX_SECONDS),
            "-ac",
            "1",
            "-ar",
            "16000",
            "-f",
            "wav",
            str(audio_path),
        ]
        proc = subprocess.run(cmd, capture_output=True)
        audio_bytes: Optional[bytes] = None
        if proc.returncode == 0 and audio_path.exists() and audio_path.stat().st_size > 44:
            audio_bytes = audio_path.read_bytes()

        return frames, audio_bytes, duration_s
