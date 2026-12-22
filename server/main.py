import asyncio
import os
from contextlib import asynccontextmanager
from typing import List

from fastapi import FastAPI, File, Form, HTTPException, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from server.face_detector import FaceSwapDetectorService
from server.media_utils import (
    decode_image_bgr,
    extract_video_frames_and_audio,
    prepare_audio_bytes_for_voice,
)
from server.rooms import RoomManager
from server.schemas import MAX_UPLOAD_BYTES, HealthResponse, TestResult
from server.voice_detector import VoiceDetectorService

voice_service = VoiceDetectorService()
face_service = FaceSwapDetectorService()
room_manager = RoomManager()
job_lock = asyncio.Lock()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    skip_load = os.environ.get("SKIP_MODEL_LOAD", "0") == "1"
    if not skip_load:
        voice_service.load()
        face_service.load()
    try:
        yield
    finally:
        if hasattr(face_service, "close"):
            face_service.close()


app = FastAPI(title="DeepfakeDetection Model Server", lifespan=lifespan)

cors_origins_env = os.environ.get("CORS_ORIGINS", "http://localhost:3000")
cors_origins = [o.strip() for o in cors_origins_env.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_origin_regex=r"^https://.*\.trycloudflare\.com$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _require_consent(consent: bool) -> None:
    if not consent:
        raise HTTPException(
            status_code=403,
            detail="Media can only be processed after user consent (consent=true).",
        )


async def _read_upload_bounded(file: UploadFile) -> bytes:
    chunks: List[bytes] = []
    total = 0
    while True:
        chunk = await file.read(1024 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > MAX_UPLOAD_BYTES:
            raise HTTPException(
                status_code=413,
                detail="File is too large. Maximum allowed upload size is 25 MB.",
            )
        chunks.append(chunk)
    data = b"".join(chunks)
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    return data


@app.get("/health", response_model=HealthResponse)
async def health() -> HealthResponse:
    return HealthResponse(
        status="ok",
        models={
            "voice": voice_service.is_loaded,
            "face": face_service.is_loaded,
        },
        maxUploadMb=MAX_UPLOAD_BYTES // (1024 * 1024),
        queueBusy=job_lock.locked(),
    )


@app.post("/check/voice", response_model=TestResult)
async def check_voice(
    file: UploadFile = File(...),
    consent: bool = Form(False),
) -> TestResult:
    _require_consent(consent)
    if not voice_service.is_loaded:
        raise HTTPException(status_code=503, detail="Voice model is not loaded.")

    raw_bytes = await _read_upload_bounded(file)
    try:
        async with job_lock:
            def _run() -> TestResult:
                wav_bytes, orig_seconds = prepare_audio_bytes_for_voice(
                    raw_bytes, file.filename
                )
                return voice_service.check_wav_bytes(wav_bytes, orig_seconds)

            return await asyncio.to_thread(_run)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not process audio: {exc}") from exc
    finally:
        del raw_bytes


@app.post("/check/face", response_model=TestResult)
async def check_face(
    file: UploadFile = File(...),
    consent: bool = Form(False),
) -> TestResult:
    _require_consent(consent)
    if not face_service.is_loaded:
        raise HTTPException(status_code=503, detail="Face-swap model is not loaded.")

    raw_bytes = await _read_upload_bounded(file)
    try:
        async with job_lock:
            def _run() -> TestResult:
                bgr = decode_image_bgr(raw_bytes)
                if bgr is None:
                    raise ValueError("Could not decode image file.")
                return face_service.score_frames([bgr])

            return await asyncio.to_thread(_run)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not process image: {exc}") from exc
    finally:
        del raw_bytes


@app.post("/check/video", response_model=List[TestResult])
async def check_video(
    file: UploadFile = File(...),
    consent: bool = Form(False),
) -> List[TestResult]:
    _require_consent(consent)
    if not face_service.is_loaded and not voice_service.is_loaded:
        raise HTTPException(status_code=503, detail="No video check models are loaded.")

    raw_bytes = await _read_upload_bounded(file)
    try:
        async with job_lock:
            def _run() -> List[TestResult]:
                frames, audio_bytes, _duration = extract_video_frames_and_audio(
                    raw_bytes, file.filename
                )
                results: List[TestResult] = []
                if face_service.is_loaded and frames:
                    results.append(face_service.score_frames(frames))
                if voice_service.is_loaded and audio_bytes is not None:
                    wav_bytes, orig_seconds = prepare_audio_bytes_for_voice(
                        audio_bytes, "extracted.wav"
                    )
                    results.append(voice_service.check_wav_bytes(wav_bytes, orig_seconds))
                if not results:
                    raise ValueError("No frames or audio could be extracted from the video.")
                return results

            return await asyncio.to_thread(_run)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not process video: {exc}") from exc
    finally:
        del raw_bytes


@app.websocket("/room/{code}")
async def signaling_room(websocket: WebSocket, code: str) -> None:
    if not room_manager.is_valid_code(code):
        await websocket.close(code=1008)
        return

    accepted = await room_manager.connect(code, websocket)
    if not accepted:
        await websocket.close(code=1008)
        return

    try:
        while True:
            message = await websocket.receive_text()
            await room_manager.relay_to_other(code, websocket, message)
    except WebSocketDisconnect:
        pass
    finally:
        room_manager.disconnect(code, websocket)
