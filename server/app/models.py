"""The two server models, each loaded once.

Both vendor codebases name their package `src`. Each one gets its own set of `src` modules, swapped into
sys.modules only while its code runs. Heavy jobs run one at a time (main.py), so the swap is never shared.
"""
import io
import os
import subprocess
import sys
import tempfile
from contextlib import contextmanager
from pathlib import Path

import numpy as np

from . import thresholds as t

VENDOR = Path(__file__).resolve().parents[1] / "vendor"
LANDMARKER = VENDOR / "face_landmarker.task"


def _src_keys():
    return [k for k in sys.modules if k == "src" or k.startswith("src.")]


class Vendor:
    def __init__(self, folder: Path):
        self.folder = str(folder)
        self.modules: dict = {}

    @contextmanager
    def active(self):
        saved = {k: sys.modules.pop(k) for k in _src_keys()}
        sys.modules.update(self.modules)
        sys.path.insert(0, self.folder)
        try:
            yield
        finally:
            self.modules = {k: sys.modules.pop(k) for k in _src_keys()}
            sys.path.remove(self.folder)
            sys.modules.update(saved)


class ClipError(ValueError):
    """The clip cannot be scored. The message is plain and safe to show."""


def clip_length_error(seconds: float, limits: tuple[float, float]) -> ClipError:
    """The voice code's own sentence (vendor/voice/src/inference.py, prepare), so the translations still match."""
    low, high = limits
    return ClipError(f"This clip is {seconds:.1f} s long. Please upload a clip between {low:g} and {high:g} seconds.")


def bounded_audio(data: bytes, limits: tuple[float, float]) -> bytes:
    """The clip as a WAV the voice code can decode in full without risk: never more than limits[1] + 1 seconds.

    A small file can hold hours of sound (an hour of silence is 180 KB as FLAC), and the voice code decodes the
    whole file before it checks the length, with no time limit when it falls back to FFmpeg. So:
    - A file libsndfile opens (WAV, FLAC, OGG, MP3) is refused when its header gives more than limits[1] + 1
      seconds. Otherwise it is decoded here, which stops at the header's length, and passed on as a 32-bit float
      WAV: the voice code then reads exactly the samples it would have read from the original.
    - Anything else (m4a, webm), and files with an unknown length, more than 2 channels or a very high rate,
      go through FFmpeg with a size and a time limit, as in the voice code's own m4a path.
    Raises ClipError, in the voice code's own words, when the clip is too long or cannot be read.
    """
    import soundfile as sf

    keep = limits[1] + 1
    audio = None
    try:
        with sf.SoundFile(io.BytesIO(data)) as f:
            rate, channels, frames = f.samplerate, f.channels, f.frames
            usual = 0 < rate <= t.MAX_AUDIO_RATE and 0 < channels <= t.MAX_AUDIO_CHANNELS and frames < rate * 30 * 86400
            if usual and frames > keep * rate:
                raise clip_length_error(frames / rate, limits)
            if usual:
                audio = f.read(dtype="float32", always_2d=True)
    except ClipError:
        raise
    except Exception:  # noqa: BLE001  (a format libsndfile cannot read, such as m4a: FFmpeg tries, as in the voice code)
        audio = None
    if audio is None:
        return _ffmpeg_wav(data, limits)
    out = io.BytesIO()
    sf.write(out, audio, rate, format="WAV", subtype="FLOAT")
    return out.getvalue()


def _ffmpeg_wav(data: bytes, limits: tuple[float, float]) -> bytes:
    """Mono WAV of the first limits[1] + 1 seconds, at the file's own rate (the voice code resamples it, exactly as
    it does for its own m4a path). Too long: ClipError with the length from the header when it gives one."""
    from .media import header_seconds, run_ffmpeg

    keep = limits[1] + 1
    most_bytes = int(keep * t.MAX_AUDIO_RATE * 2) + 4096
    # The vendor used this suffix for its own m4a temp file. The file lands in the server's private temp folder.
    with tempfile.NamedTemporaryFile(suffix=".m4a") as tmp:
        tmp.write(data)
        tmp.flush()
        args = ["-v", "error", "-i", tmp.name, "-t", f"{keep:g}", "-vn", "-ac", "1", "-fs", str(most_bytes), "-f", "wav", "pipe:1"]
        try:
            wav = run_ffmpeg(args, t.FFMPEG_AUDIO_SECONDS, stdout=subprocess.PIPE, check=True).stdout
        except (subprocess.SubprocessError, OSError) as error:
            raise ClipError(f"Could not read the audio file ({type(error).__name__}).") from error
        seconds = _wav_seconds(wav)
        if seconds >= keep - 0.05:
            raise clip_length_error(max(seconds, header_seconds(tmp.name) or 0.0), limits)
    return wav


def _wav_seconds(wav: bytes) -> float:
    import soundfile as sf

    try:
        info = sf.info(io.BytesIO(wav))
    except (sf.LibsndfileError, RuntimeError):
        return 0.0  # the voice code reports it as unreadable
    return info.frames / info.samplerate if info.samplerate else 0.0


class VoiceModel:
    """Indic voice detector F-01. Research use only."""

    def __init__(self):
        self.vendor = Vendor(VENDOR / "voice")
        # The voice code takes the weights revision from MODEL_REVISION only (src/inference.py, load_detector).
        os.environ["MODEL_REVISION"] = t.VOICE_WEIGHTS_REVISION
        with self.vendor.active():
            from src.inference import load_detector, load_settings

            self.settings = load_settings()
            self.model = load_detector(self.settings)

    def p_fake(self, data: bytes) -> tuple[float, float]:
        """Raw p_fake and the seconds scored. Raises ClipError for clips that are too short, too long or silent."""
        with self.vendor.active():
            from src.inference import AudioError, check_wave, length_limits, prepare
            from src.preprocess import TARGET_SR

            limits = length_limits(self.settings)
            data = bounded_audio(data, limits)
            try:
                wave = prepare(data, limits)
            except AudioError as error:
                raise ClipError(str(error)) from error
            wave = wave[: TARGET_SR * t.VOICE_SCORE_SECONDS]
            result = check_wave(self.model, wave, self.settings)
            return float(result["p_fake"]), float(result["seconds"])


def find_faces(rgb: np.ndarray, detect, levels=t.FACE_SEARCH_LEVELS, long_levels=t.FACE_SEARCH_LONG_LEVELS) -> list[np.ndarray]:
    """Faces in the whole image, or, if none, in overlapping tiles: MediaPipe only finds faces that fill
    a good part of what it sees, so a small face in a big photo needs a closer look. A long photo (screenshot,
    panorama) is searched at long_levels in square tiles instead, see tiles().

    detect(rgb) returns five-point landmarks for each face in that image. Tiles overlap by half,
    and a face found in two tiles is kept once. Nothing smaller than MIN_FACE_TILE on a side goes to detect.
    """
    h, w = rgb.shape[:2]
    if min(h, w) < t.MIN_FACE_TILE:
        return []
    faces = detect(rgb)
    if faces:
        return faces
    for n in long_levels if is_long(w, h) else levels:
        found: list[np.ndarray] = []
        for x0, y0, tile_w, tile_h in tiles(w, h, n):
            tile = rgb[y0 : y0 + tile_h, x0 : x0 + tile_w]
            if min(tile.shape[:2]) < t.MIN_FACE_TILE:
                continue
            for face in detect(np.ascontiguousarray(tile)):
                face = face + np.array([x0, y0], dtype=np.float32)
                eyes = np.linalg.norm(face[1] - face[0])
                if all(np.linalg.norm(face[2] - other[2]) > eyes for other in found):
                    found.append(face)
        if found:
            return found
    return []


def is_long(w: int, h: int, square_from: float = t.FACE_SEARCH_SQUARE_FROM) -> bool:
    """A long photo: its long side is more than square_from times its short side (exactly 2:1 is not long)."""
    return max(w, h) > square_from * min(w, h)


def tiles(w: int, h: int, n: int, min_tile: int = t.MIN_FACE_TILE, square_from: float = t.FACE_SEARCH_SQUARE_FROM) -> list[tuple[int, int, int, int]]:
    """(x, y, width, height) of each region at level n of a w x h image. The same rule as tiles() in
    engine/src/face/search.ts, so the phone and the server look at the same places.

    Not long: an n x n grid of tiles that overlap by half, each 2w/(n+1) x 2h/(n+1), tile (i, j) at
    (i*w/(n+1), j*h/(n+1)), i outer. Long: MediaPipe pads what it sees to a square, so a face in a thin strip would
    be too small to find. The tiles are squares instead: side = 2*short/(n+1), step = max(1, side/2); on each axis
    the starts are 0, step, 2*step, ... while below length - side, then length - side. x outer.
    Either way, a level whose tiles would be under min_tile on a side has no tiles.
    """
    if is_long(w, h, square_from):
        side = 2 * min(w, h) // (n + 1)
        if side < max(1, min_tile):
            return []
        step = max(1, side // 2)
        return [(x, y, side, side) for x in _starts(w, side, step) for y in _starts(h, side, step)]
    tile_w, tile_h = 2 * w // (n + 1), 2 * h // (n + 1)
    if min(tile_w, tile_h) < min_tile:
        return []
    return [(i * w // (n + 1), j * h // (n + 1), tile_w, tile_h) for i in range(n) for j in range(n)]


def _starts(length: int, side: int, step: int) -> list[int]:
    """Where square tiles start on an axis: every step while below length - side, then length - side."""
    return [*range(0, length - side, step), length - side]


# Reference points for the 5 landmarks (eyes, nose tip, mouth corners), from GenD's detector.py (MIT licence).
_DST = np.array([[0.34, 0.46], [0.66, 0.46], [0.5, 0.64], [0.37, 0.82], [0.63, 0.82]], dtype=np.float32)


def align_face(rgb: np.ndarray, landmarks: np.ndarray, size: int = t.FACE_SIZE, scale: float = t.FACE_MARGIN) -> np.ndarray:
    """Port of GenD's align_face with a fixed target size: the face crop the model expects."""
    import cv2

    dst = _DST.copy() * size
    margin = size * (scale - 1) / 2.0
    dst += margin
    dst *= size / (size + 2 * margin)
    matrix = cv2.estimateAffinePartial2D(landmarks.astype(np.float32), dst, method=cv2.LMEDS)[0]
    return cv2.warpAffine(rgb, matrix, (size, size), flags=cv2.INTER_LINEAR)


class FaceModel:
    """GenD (CLIP ViT-L/14), MIT licence. Faces found with MediaPipe Face Landmarker."""

    @staticmethod
    def download():
        """Fetch the weights first, without holding the job lock, so other tests keep working meanwhile."""
        from huggingface_hub import snapshot_download

        snapshot_download("yermandy/GenD_CLIP_L_14", revision=t.FACE_WEIGHTS_REVISION)
        files = ["*.json", "*.txt", "*.safetensors"]
        snapshot_download("openai/clip-vit-large-patch14", allow_patterns=files)  # GenD's backbone
        snapshot_download("openai/clip-vit-base-patch16", allow_patterns=["*.json", "*.txt"])  # its image preprocessor

    def __init__(self):
        self.vendor = Vendor(VENDOR / "gend")
        with self.vendor.active():
            import torch
            from src.hf.modeling_gend import GenD

            self.torch = torch
            self.model = GenD.from_pretrained("yermandy/GenD_CLIP_L_14", revision=t.FACE_WEIGHTS_REVISION).eval()
        self.start_landmarker()

    def start_landmarker(self):
        import mediapipe as mp
        from mediapipe.tasks.python import BaseOptions, vision

        self.mp = mp
        self.landmarker_options = vision.FaceLandmarkerOptions(base_options=BaseOptions(model_asset_path=str(LANDMARKER)), num_faces=4)
        self.landmarker = vision.FaceLandmarker.create_from_options(self.landmarker_options)

    def restart_landmarker(self):
        """After one failed call MediaPipe's graph stays broken ("Graph has errors"), so it is replaced."""
        from mediapipe.tasks.python import vision

        broken, self.landmarker = self.landmarker, None
        if broken is not None:
            try:
                broken.close()
            except Exception:  # noqa: BLE001  (it is being replaced anyway)
                pass
        self.landmarker = vision.FaceLandmarker.create_from_options(self.landmarker_options)

    def landmarks(self, rgb: np.ndarray) -> list[np.ndarray]:
        return find_faces(rgb, self._detect)

    def _detect(self, rgb: np.ndarray) -> list[np.ndarray]:
        """Five points per face, in GenD's order: eyes, nose tip, mouth corners, each pair left to right in the image."""
        h, w = rgb.shape[:2]
        if min(h, w) < t.MIN_FACE_TILE:
            return []
        if self.landmarker is None:  # a restart failed last time
            self.restart_landmarker()
        try:
            found = self.landmarker.detect(self.mp.Image(image_format=self.mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb)))
        except RuntimeError:
            self.restart_landmarker()  # so this input cannot break the face test for every later request
            raise
        faces = []
        for points in found.face_landmarks:
            xy = lambda i: (points[i].x * w, points[i].y * h)  # noqa: E731
            eyes = sorted([xy(468), xy(473)])
            mouth = sorted([xy(61), xy(291)])
            faces.append(np.array([eyes[0], eyes[1], xy(1), mouth[0], mouth[1]], dtype=np.float32))
        return faces

    def p_fake(self, rgb: np.ndarray) -> float | None:
        """Highest chance of a swapped face among the faces found, or None when there is no face."""
        from PIL import Image

        faces = self.landmarks(rgb)
        if not faces:
            return None
        with self.vendor.active(), self.torch.no_grad():
            crops = [self.model.feature_extractor.preprocess(Image.fromarray(align_face(rgb, f))) for f in faces]
            p = self.model(self.torch.stack(crops)).softmax(-1)[:, 1]
        return float(p.max())
