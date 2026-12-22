"""Model server (BUILD.md section 7): voice, face and video tests, and the live-call room.

Rules: media only with consent=true; nothing is kept (files are read into memory, and whatever must go to disk goes
into a private temp folder that is deleted on stop and swept at every start, even after a crash); phone numbers and
media are never logged; one heavy job at a time, photo decoding included; an upload over MAX_BODY_BYTES is refused
before it is read; only common picture formats are opened.

    uvicorn app.main:app --port 8000 --timeout-graceful-shutdown 5       (from the server folder)
"""
import asyncio
import fcntl
import os
import re
import shutil
import signal
import stat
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
from fastapi.responses import JSONResponse
from PIL import EpsImagePlugin
from starlette.datastructures import Headers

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
# The picture formats a phone or a browser sends. Anything else is refused before Pillow decodes it: EPS would run
# Ghostscript on the upload, and ICO and ICNS decode their pictures inside Image.open, before the size check.
IMAGE_FORMATS = ("JPEG", "PNG", "WEBP", "GIF", "BMP", "AVIF")
# Second guard: Pillow never starts Ghostscript, even if EPS were allowed again.
EpsImagePlugin.gs_binary = False
PEER_JOINED = '{"type":"peer-joined"}'
PEER_LEFT = '{"type":"peer-left"}'
SYSTEM_TEMP = tempfile.gettempdir()


def create_app(models: dict | None = None) -> FastAPI:
    """models: {"voice": ..., "face": ...} for tests, and "claims" for a stand-in Gemini reader. Without it, the real
    models load in the background, and the reader is made from GEMINI_API_KEY on first use."""
    models = None if models is None else dict(models)
    claims_reader = models.pop("claims", None) if models is not None else None
    @asynccontextmanager
    async def lifespan(_app):
        work = PrivateTemp()
        undo_hang_up = stop_on_hang_up()
        try:
            if models is None:
                threading.Thread(target=load_real_models, daemon=True).start()
            yield
        finally:
            undo_hang_up()
            work.close()

    app = FastAPI(title="DeepfakeDetection model server", lifespan=lifespan)
    app.add_middleware(UploadLimit)  # added first, so CORS stays outside it and the browser can read its 413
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

    def check_consent(consent: str) -> None:
        if consent.strip().lower() != "true":
            raise HTTPException(403, NO_CONSENT)

    async def read_upload(file: UploadFile, consent: str) -> bytes:
        check_consent(consent)
        data = await file.read(t.MAX_UPLOAD_BYTES + 1)
        await file.close()
        if len(data) > t.MAX_UPLOAD_BYTES:
            raise too_large()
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
        return TestResult(
            id="voice",
            source="real" if t.VOICE_FITTED else "sample",  # the probability mapping is a placeholder until fitted
            probability=t.voice_probability(p_fake),
            sign=sign,
            finding=VOICE_WORDS[sign],
            ms=ms_since(t0),
        )

    def face_result(images: list[np.ndarray], what: str) -> TestResult:
        t0 = time.perf_counter()
        face = model("face")
        return face_answer([run_job(face.p_fake, rgb) for rgb in images], what, t0)

    def face_answer(found: list[float | None], what: str, t0: float) -> TestResult:
        scores = [p for p in found if p is not None]
        if not scores:
            return TestResult(id="face_swap", sign="not_useful", finding=f"No face was found in this {what}.", ms=ms_since(t0))
        probability = t.face_probability(float(np.mean(scores)))
        sign = t.face_sign(probability)
        return TestResult(id="face_swap", probability=probability, sign=sign, finding=FACE_WORDS[sign], ms=ms_since(t0))

    @app.get("/health")
    async def health():
        # async on purpose: it needs no worker thread, so it answers even when every thread waits for the job lock
        return {"models": {name: status.get(name, "not loaded") for name in ("voice", "face")}, "busy": job.locked()}

    @app.post("/check/voice", response_model=TestResult)
    async def check_voice(file: UploadFile = File(...), consent: str = Form("false")):
        data = await read_upload(file, consent)
        return await run_in_threadpool(voice_result, data)

    @app.post("/check/face", response_model=TestResult)
    async def check_face(file: UploadFile = File(...), consent: str = Form("false")):
        data = await read_upload(file, consent)
        face = model("face")  # before decoding: no work for a test that is not ready
        t0 = time.perf_counter()
        # Decoded under the job lock, in the same job as the test (the lock cannot be taken twice): one photo is
        # decoded at a time, and no decoded photo waits in memory for its turn.
        p_fake = await run_in_threadpool(run_job, lambda: face.p_fake(decode_image(data)))
        return face_answer([p_fake], "photo", t0)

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

    @app.post("/check/claims")
    async def check_claims(file: UploadFile = File(...), consent: str = Form("false")):
        """What was said, and whether web sources support its checkable claims. Read by AI (Gemini), decided by
        fixed rules (claims.claim_answer), and separate from the fake result. Logs nothing of what was said."""
        from . import claims

        check_consent(consent)  # before the file is read, as for every check
        reader = claims_reader or claims.reader_from_env()
        if reader is None:
            raise HTTPException(503, claims.NOT_SET_UP)
        data = await read_upload(file, consent)
        t0 = time.perf_counter()
        sound = await run_in_threadpool(claims.speech_sound, data)
        del data
        try:  # written down twice, at the same time: unclear speech gives different words each time
            heard, again = await asyncio.gather(run_in_threadpool(reader.transcribe, sound),
                                                run_in_threadpool(reader.transcribe, sound))
        except Exception as error:  # noqa: BLE001  (any failure of call 1: time-out, HTTP error, unreadable reply)
            raise HTTPException(502, claims.DID_NOT_FINISH) from error
        del sound
        if not claims.same_words(heard["transcript"], again["transcript"]):
            raise HTTPException(400, claims.UNCLEAR_WORDS)
        note = None
        found = heard["claims"]
        if not heard["transcript"]:
            note, found = "no_speech", []
        elif not found:
            note = "no_claims"
        replies = await asyncio.gather(*(run_in_threadpool(reader.check, c["text"]) for c in found), return_exceptions=True)
        return {
            "source": "real",
            "read_by": "ai",
            "seconds": round(time.perf_counter() - t0, 1),
            "language": heard["language"],
            "transcript": heard["transcript"],
            "note": note,
            "claims": [claims.checked_claim(c, r) for c, r in zip(found, replies)],
        }

    async def send(peers: set[WebSocket], peer: WebSocket, text: str) -> None:
        """A message to one person. If their connection is gone, only they leave the room, never the sender."""
        try:
            await peer.send_text(text)
        except (WebSocketDisconnect, RuntimeError, OSError):
            await leave(peers, peer)

    async def leave(peers: set[WebSocket], gone: WebSocket) -> None:
        """Takes one person out of the room and tells whoever is left, once."""
        if gone not in peers:
            return
        peers.discard(gone)
        for peer in list(peers):
            await send(peers, peer, PEER_LEFT)

    @app.websocket("/room/{code}")
    async def room(ws: WebSocket, code: str):
        """Passes WebRTC setup messages between two people. Stores nothing."""
        if not re.fullmatch(r"[A-Za-z0-9-]{4,32}", code):
            await ws.close(code=1008)
            return
        peers = rooms.setdefault(code, set())
        if len(peers) >= 2:
            await ws.close(code=1008)
            return
        peers.add(ws)  # the place is taken before any await, so two people joining at once cannot both get in
        try:
            await ws.accept()
            for peer in list(peers):
                if peer is not ws:
                    await send(peers, peer, PEER_JOINED)
            while True:
                message = await ws.receive_text()
                if len(message) > 64_000:
                    continue
                for peer in list(peers):
                    if peer is not ws:
                        await send(peers, peer, message)
        except WebSocketDisconnect:
            pass
        finally:
            await leave(peers, ws)
            if not peers and rooms.get(code) is peers:
                rooms.pop(code, None)

    return app


def ms_since(t0: float) -> int:
    return int((time.perf_counter() - t0) * 1000)


def too_large() -> HTTPException:
    return HTTPException(413, "The file is larger than 25 MB.")


class UploadLimit:
    """Refuses a request to /check/... of more than MAX_BODY_BYTES before the form is parsed. Without it the whole
    upload, of any size and with or without consent, would be written to the temp folder (in memory) first.

    A Content-Length over the limit is answered at once, without reading the body. A body without one (sent in
    chunks) is counted as it comes and stopped once it passes the limit; FastAPI passes the HTTPException on.
    """

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or not scope["path"].startswith("/check/"):
            await self.app(scope, receive, send)
            return
        length = Headers(scope=scope).get("content-length", "").strip()
        if length.isdigit() and int(length) > t.MAX_BODY_BYTES:
            error = too_large()
            await JSONResponse({"detail": error.detail}, status_code=error.status_code)(scope, receive, send)
            return
        received = 0

        async def counted():
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > t.MAX_BODY_BYTES:
                    raise too_large()
            return message

        await self.app(scope, counted, send)


class PrivateTemp:
    """A folder only this user can open, for anything a check must write to disk (CLAUDE.md rule 6).

    $XDG_RUNTIME_DIR/dfd, which is in memory on most Linux systems, else <tmp>/dfd-server-<uid>. Each running
    server keeps its own subfolder there, locked while it runs. At start, every subfolder whose server is gone
    (stopped, killed or crashed) is deleted, and Python's tempfile points into ours, so video clips, converted
    sound and large uploads all land in it. On a normal stop it is deleted.
    """

    def __init__(self):
        root = private_root()
        with open(root / ".sweep", "a") as guard:  # one server at a time sweeps and claims its folder
            fcntl.flock(guard, fcntl.LOCK_EX)
            for entry in root.iterdir():
                if entry.name == ".sweep" or (entry.is_dir() and not entry.is_symlink() and in_use(entry)):
                    continue
                if entry.is_dir() and not entry.is_symlink():
                    shutil.rmtree(entry, ignore_errors=True)
                else:
                    entry.unlink(missing_ok=True)
            self.folder = Path(tempfile.mkdtemp(prefix="run-", dir=root))
            self._lock = os.open(self.folder / ".lock", os.O_CREAT | os.O_RDWR, 0o600)
            fcntl.flock(self._lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        self._previous = tempfile.tempdir
        tempfile.tempdir = str(self.folder)

    def close(self):
        if tempfile.tempdir == str(self.folder):
            tempfile.tempdir = self._previous
        shutil.rmtree(self.folder, ignore_errors=True)
        os.close(self._lock)


def private_root() -> Path:
    runtime = os.environ.get("XDG_RUNTIME_DIR")
    root = Path(runtime) / "dfd" if runtime and os.path.isdir(runtime) else Path(SYSTEM_TEMP) / f"dfd-server-{os.getuid()}"
    root.mkdir(mode=0o700, exist_ok=True)
    info = os.lstat(root)
    if not stat.S_ISDIR(info.st_mode) or info.st_uid != os.getuid():
        raise RuntimeError(f"{root} is not a private folder of this user. Remove it, then start the server again.")
    os.chmod(root, 0o700)
    return root


def in_use(folder: Path) -> bool:
    """True while the server that made this folder still runs: it holds a lock on .lock until it ends, however it ends."""
    try:
        fd = os.open(folder / ".lock", os.O_RDWR)
    except OSError:
        return False
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        return False
    except OSError:
        return True
    finally:
        os.close(fd)


def stop_on_hang_up():
    """Closing the terminal sends SIGHUP, which would end the server at once, with no clean-up. Treat it like
    Ctrl+C or kill (SIGTERM): uvicorn then stops properly and the temp folder is deleted. Returns the undo."""
    if threading.current_thread() is not threading.main_thread():
        return lambda: None  # signals can only be set from the main thread (TestClient runs the app elsewhere)
    if signal.getsignal(signal.SIGHUP) is not signal.SIG_DFL:
        return lambda: None  # started with nohup, or someone else handles it: leave it alone
    signal.signal(signal.SIGHUP, lambda *_: signal.raise_signal(signal.SIGTERM))
    return lambda: signal.signal(signal.SIGHUP, signal.SIG_DFL)


def decode_image(data: bytes) -> np.ndarray:
    """Image bytes to RGB with EXIF rotation, in memory. Only IMAGE_FORMATS are read. A photo of more than
    MAX_IMAGE_PIXELS is refused from its header, before any pixel is decoded: a small file can hold a huge picture."""
    import io

    from PIL import Image, ImageOps

    Image.init()  # registers every format, so the list below only depends on what this Pillow can read
    try:
        image = Image.open(io.BytesIO(data), formats=[f for f in IMAGE_FORMATS if f in Image.OPEN])
    except Image.DecompressionBombError as error:
        raise HTTPException(400, "This photo is too large. Please send a smaller copy.") from error
    except Exception as error:  # noqa: BLE001
        raise HTTPException(400, "Could not read this image.") from error
    if image.width * image.height > t.MAX_IMAGE_PIXELS:
        raise HTTPException(400, "This photo is too large. Please send a smaller copy.")
    try:
        return np.asarray(ImageOps.exif_transpose(image).convert("RGB"))
    except Exception as error:  # noqa: BLE001
        raise HTTPException(400, "Could not read this image.") from error


def split_video(data: bytes) -> tuple[list[np.ndarray], bytes | None]:
    """8 frames spread over the clip, at most VIDEO_FRAME_SIDE pixels on each side, and the sound as 16 kHz mono WAV.

    The length comes from the file's header, read before anything is decoded. A header can lie, so FFmpeg also
    stops after MAX_VIDEO_SECONDS and each step has a time limit. Everything is deleted on return.
    """
    from PIL import Image

    from .media import header_seconds, run_ffmpeg

    with tempfile.TemporaryDirectory(prefix="dfd-") as tmp:
        src = Path(tmp) / "clip"
        src.write_bytes(data)
        seconds = header_seconds(src)
        if seconds is None:
            raise HTTPException(400, "Could not read this video.")
        if seconds > t.MAX_VIDEO_SECONDS:
            raise HTTPException(400, f"This video is {seconds:.0f} seconds long. Please send one of {t.MAX_VIDEO_SECONDS} seconds or less.")
        fps = t.VIDEO_FRAMES / max(seconds, 0.1)
        side = t.VIDEO_FRAME_SIDE
        shrink = f"scale=w='min({side},iw)':h='min({side},ih)':force_original_aspect_ratio=decrease"
        clip = ["-v", "error", "-t", str(t.MAX_VIDEO_SECONDS), "-i", str(src)]
        try:
            run_ffmpeg([*clip, "-vf", f"fps={fps},{shrink}", "-frames:v", str(t.VIDEO_FRAMES), f"{tmp}/f%02d.png"], t.FFMPEG_VIDEO_SECONDS)
            run_ffmpeg([*clip, "-vn", "-ac", "1", "-ar", "16000", f"{tmp}/sound.wav"], t.FFMPEG_VIDEO_SECONDS)
        except subprocess.TimeoutExpired as error:
            raise HTTPException(400, "Could not read this video.") from error
        frames = [np.asarray(Image.open(p).convert("RGB")) for p in sorted(Path(tmp).glob("f*.png"))]
        wav = Path(tmp) / "sound.wav"
        sound = wav.read_bytes() if wav.exists() and wav.stat().st_size > 1000 else None
    return frames, sound


app = create_app()
