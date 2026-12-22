"""Model server (BUILD.md section 7): voice, face and video tests, and the live-call room.

Rules: media only with consent=true; nothing is kept (files are read into memory, video goes to a temp folder
that is deleted at once); phone numbers and media are never logged; one heavy job at a time.

    uvicorn app.main:app --port 8000        (from the server folder)
"""
import os
import re
import subprocess
import tempfile
import threading
import time
from contextlib import asynccontextmanager
from pathlib import Path

import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware

from . import thresholds as t
from .schemas import TestResult

NO_CONSENT = "Media is sent to our server only after you agree. Nothing was checked."
VOICE_WORDS = {
    "strong_fake": "The voice test found strong signs that this voice was made by AI.",
    "weak_fake": "The voice test found some signs that this voice was made by AI.",
    "none": "The voice test found no sign that this voice was made by AI.",
}
FACE_WORDS = {
    "weak_fake": "The face-swap test found some signs of a swapped face. This test is still being tuned.",
    "none": "The face-swap test found no sign of a swapped face.",
}


def create_app(models: dict | None = None) -> FastAPI:
    """models: {"voice": ..., "face": ...} for tests. Without it, the real models load in the background."""
    @asynccontextmanager
    async def lifespan(_app):
        if models is None:
            threading.Thread(target=load_real_models, daemon=True).start()
        yield

    app = FastAPI(title="DeepfakeDetection model server", lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=os.environ.get("DFD_ALLOWED_ORIGINS", "*").split(","),
        allow_methods=["GET", "POST"],
        allow_headers=["*"],
    )
    loaded: dict = dict(models or {})
    status: dict = {name: "ready" for name in loaded}
    job = threading.Lock()
    rooms: dict[str, set[WebSocket]] = {}

    def load_real_models():
        from .models import FaceModel, VoiceModel

        for name, cls in (("voice", VoiceModel), ("face", FaceModel)):
            status[name] = "loading"
            try:
                if hasattr(cls, "download"):
                    cls.download()
                with job:
                    loaded[name] = cls()
                status[name] = "ready"
            except Exception as error:  # noqa: BLE001  (reported on /health)
                status[name] = f"failed: {type(error).__name__}: {error}"

    def model(name: str):
        if name not in loaded:
            raise HTTPException(503, f"The {name} test is not ready yet ({status.get(name, 'not loaded')}). Try again in a minute.")
        return loaded[name]

    async def read_upload(file: UploadFile, consent: str) -> bytes:
        if consent.strip().lower() != "true":
            raise HTTPException(403, NO_CONSENT)
        data = await file.read(t.MAX_UPLOAD_BYTES + 1)
        await file.close()
        if len(data) > t.MAX_UPLOAD_BYTES:
            raise HTTPException(413, "The file is larger than 25 MB.")
        if not data:
            raise HTTPException(400, "The file is empty.")
        return data

    def run_job(fn, *args):
        with job:
            return fn(*args)

    def voice_result(data: bytes) -> TestResult:
        from .models import ClipError

        t0 = time.perf_counter()
        try:
            p_fake, _ = run_job(model("voice").p_fake, data)
        except ClipError as error:
            return TestResult(id="voice", sign="not_useful", finding=str(error), ms=ms_since(t0))
        sign = t.voice_sign(p_fake)
        return TestResult(id="voice", probability=t.voice_probability(p_fake), sign=sign, finding=VOICE_WORDS[sign], ms=ms_since(t0))

    def face_result(images: list[np.ndarray], what: str) -> TestResult:
        t0 = time.perf_counter()
        face = model("face")
        scores = [p for p in (run_job(face.p_fake, rgb) for rgb in images) if p is not None]
        if not scores:
            return TestResult(id="face_swap", sign="not_useful", finding=f"No face was found in this {what}.", ms=ms_since(t0))
        probability = t.face_probability(float(np.mean(scores)))
        sign = t.face_sign(probability)
        return TestResult(id="face_swap", probability=probability, sign=sign, finding=FACE_WORDS[sign], ms=ms_since(t0))

    @app.get("/health")
    def health():
        return {"models": {name: status.get(name, "not loaded") for name in ("voice", "face")}, "busy": job.locked()}

    @app.post("/check/voice", response_model=TestResult)
    async def check_voice(file: UploadFile = File(...), consent: str = Form("false")):
        data = await read_upload(file, consent)
        return await run_in_threadpool(voice_result, data)

    @app.post("/check/face", response_model=TestResult)
    async def check_face(file: UploadFile = File(...), consent: str = Form("false")):
        data = await read_upload(file, consent)
        rgb = decode_image(data)
        return await run_in_threadpool(face_result, [rgb], "photo")

    @app.post("/check/video", response_model=list[TestResult])
    async def check_video(file: UploadFile = File(...), consent: str = Form("false")):
        data = await read_upload(file, consent)
        frames, sound = await run_in_threadpool(split_video, data)
        face = await run_in_threadpool(face_result, frames, "video")
        if sound is None:
            voice = TestResult(id="voice", sign="not_useful", finding="This video has no sound to check.", ms=0)
        else:
            voice = await run_in_threadpool(voice_result, sound)
        return [face, voice]

    @app.websocket("/room/{code}")
    async def room(ws: WebSocket, code: str):
        """Passes WebRTC setup messages between two people. Stores nothing."""
        peers = rooms.setdefault(code, set())
        if not re.fullmatch(r"[A-Za-z0-9-]{4,32}", code) or len(peers) >= 2:
            if not peers:
                rooms.pop(code, None)
            await ws.close(code=1008)
            return
        await ws.accept()
        for peer in list(peers):
            await peer.send_text('{"type":"peer-joined"}')
        peers.add(ws)
        try:
            while True:
                message = await ws.receive_text()
                if len(message) > 64_000:
                    continue
                for peer in list(peers):
                    if peer is not ws:
                        await peer.send_text(message)
        except WebSocketDisconnect:
            pass
        finally:
            peers.discard(ws)
            for peer in list(peers):
                await peer.send_text('{"type":"peer-left"}')
            if not peers:
                rooms.pop(code, None)

    return app


def ms_since(t0: float) -> int:
    return int((time.perf_counter() - t0) * 1000)


def decode_image(data: bytes) -> np.ndarray:
    """Image bytes to RGB with EXIF rotation, in memory."""
    import io

    from PIL import Image, ImageOps

    try:
        return np.asarray(ImageOps.exif_transpose(Image.open(io.BytesIO(data))).convert("RGB"))
    except Exception as error:  # noqa: BLE001
        raise HTTPException(400, "Could not read this image.") from error


def split_video(data: bytes) -> tuple[list[np.ndarray], bytes | None]:
    """8 frames spread over the clip, and the sound as 16 kHz mono WAV. Everything is deleted on return."""
    import imageio_ffmpeg
    from PIL import Image

    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    with tempfile.TemporaryDirectory(prefix="dfd-") as tmp:
        src = Path(tmp) / "clip"
        src.write_bytes(data)
        try:
            _, seconds = imageio_ffmpeg.count_frames_and_secs(str(src))
        except Exception as error:  # noqa: BLE001
            raise HTTPException(400, "Could not read this video.") from error
        if seconds > t.MAX_VIDEO_SECONDS:
            raise HTTPException(400, f"This video is {seconds:.0f} seconds long. Please send one of {t.MAX_VIDEO_SECONDS} seconds or less.")
        fps = t.VIDEO_FRAMES / max(seconds, 0.1)
        quiet = {"stdout": subprocess.DEVNULL, "stderr": subprocess.DEVNULL, "check": False, "timeout": 60}
        subprocess.run([ffmpeg, "-i", str(src), "-vf", f"fps={fps}", "-frames:v", str(t.VIDEO_FRAMES), f"{tmp}/f%02d.png"], **quiet)
        subprocess.run([ffmpeg, "-i", str(src), "-vn", "-ac", "1", "-ar", "16000", f"{tmp}/sound.wav"], **quiet)
        frames = [np.asarray(Image.open(p).convert("RGB")) for p in sorted(Path(tmp).glob("f*.png"))]
        wav = Path(tmp) / "sound.wav"
        sound = wav.read_bytes() if wav.exists() and wav.stat().st_size > 1000 else None
    return frames, sound


app = create_app()
