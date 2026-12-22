"""The two server models, each loaded once.

Both vendor codebases name their package `src`. Each one gets its own set of `src` modules, swapped into
sys.modules only while its code runs. Heavy jobs run one at a time (main.py), so the swap is never shared.
"""
import sys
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


class VoiceModel:
    """Indic voice detector F-01. Research use only."""

    def __init__(self):
        self.vendor = Vendor(VENDOR / "voice")
        with self.vendor.active():
            from src.inference import load_detector, load_settings

            self.settings = load_settings()
            self.model = load_detector(self.settings)

    def p_fake(self, data: bytes) -> tuple[float, float]:
        """Raw p_fake and the seconds scored. Raises ClipError for clips that are too short, too long or silent."""
        with self.vendor.active():
            from src.inference import AudioError, check_wave, length_limits, prepare
            from src.preprocess import TARGET_SR

            try:
                wave = prepare(data, length_limits(self.settings))
            except AudioError as error:
                raise ClipError(str(error)) from error
            wave = wave[: TARGET_SR * t.VOICE_SCORE_SECONDS]
            result = check_wave(self.model, wave, self.settings)
            return float(result["p_fake"]), float(result["seconds"])


def find_faces(rgb: np.ndarray, detect, levels=t.FACE_SEARCH_LEVELS) -> list[np.ndarray]:
    """Faces in the whole image, or, if none, in overlapping tiles: MediaPipe only finds faces that fill
    a good part of what it sees, so a small face in a big photo needs a closer look.

    detect(rgb) returns five-point landmarks for each face in that image. Tiles overlap by half,
    and a face found in two tiles is kept once.
    """
    faces = detect(rgb)
    if faces:
        return faces
    h, w = rgb.shape[:2]
    for n in levels:
        tile_w, tile_h = 2 * w // (n + 1), 2 * h // (n + 1)
        found: list[np.ndarray] = []
        for i in range(n):
            for j in range(n):
                x0, y0 = i * w // (n + 1), j * h // (n + 1)
                for face in detect(np.ascontiguousarray(rgb[y0 : y0 + tile_h, x0 : x0 + tile_w])):
                    face = face + np.array([x0, y0], dtype=np.float32)
                    eyes = np.linalg.norm(face[1] - face[0])
                    if all(np.linalg.norm(face[2] - other[2]) > eyes for other in found):
                        found.append(face)
        if found:
            return found
    return []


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

        snapshot_download("yermandy/GenD_CLIP_L_14")
        files = ["*.json", "*.txt", "*.safetensors"]
        snapshot_download("openai/clip-vit-large-patch14", allow_patterns=files)  # GenD's backbone
        snapshot_download("openai/clip-vit-base-patch16", allow_patterns=["*.json", "*.txt"])  # its image preprocessor

    def __init__(self):
        import mediapipe as mp
        from mediapipe.tasks.python import BaseOptions, vision

        self.vendor = Vendor(VENDOR / "gend")
        with self.vendor.active():
            import torch
            from src.hf.modeling_gend import GenD

            self.torch = torch
            self.model = GenD.from_pretrained("yermandy/GenD_CLIP_L_14").eval()
        self.mp = mp
        options = vision.FaceLandmarkerOptions(base_options=BaseOptions(model_asset_path=str(LANDMARKER)), num_faces=4)
        self.landmarker = vision.FaceLandmarker.create_from_options(options)

    def landmarks(self, rgb: np.ndarray) -> list[np.ndarray]:
        return find_faces(rgb, self._detect)

    def _detect(self, rgb: np.ndarray) -> list[np.ndarray]:
        """Five points per face, in GenD's order: eyes, nose tip, mouth corners, each pair left to right in the image."""
        h, w = rgb.shape[:2]
        found = self.landmarker.detect(self.mp.Image(image_format=self.mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb)))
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
