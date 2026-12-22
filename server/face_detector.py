import importlib.util
import os
import time
from pathlib import Path
from typing import Any, List, Optional, Sequence

import cv2
import mediapipe as mp
import numpy as np
import torch
import torch.nn.functional as F
from mediapipe.tasks import python as mp_python
from mediapipe.tasks.python import vision as mp_vision
from PIL import Image

from server.schemas import TestResult

REPO_ROOT = Path(__file__).resolve().parents[1]
GEND_MODELING_PATH = (
    Path(__file__).resolve().parent / "vendor" / "gend" / "src" / "hf" / "modeling_gend.py"
)
DEFAULT_LANDMARKER_PATH = (
    REPO_ROOT / "web" / "public" / "mediapipe" / "models" / "face_landmarker.task"
)
GEND_CALIBRATED_PATH = REPO_ROOT / "models" / "gend_calibrated.pt"


def _load_gend_class() -> Any:
    """Loads GenD directly by file path so vendor/gend/src never clashes with vendor/voice/src."""
    spec = importlib.util.spec_from_file_location("vendored_modeling_gend", GEND_MODELING_PATH)
    if spec is None or spec.loader is None:
        raise ImportError(f"Cannot load GenD module from {GEND_MODELING_PATH}")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.GenD


def align_face_256(img_bgr: np.ndarray, landmarks_5: np.ndarray, scale: float = 1.3) -> np.ndarray:
    """
    Aligns a face to 256x256 with a 1.3 margin based on 5-point landmarks
    (left_eye, right_eye, nose_tip, left_mouth, right_mouth).
    Matches align_face() in server/vendor/gend/detector.py.
    """
    target_size = (256, 256)
    dst = np.array(
        [
            [0.34, 0.46],
            [0.66, 0.46],
            [0.50, 0.64],
            [0.37, 0.82],
            [0.63, 0.82],
        ],
        dtype=np.float32,
    )

    dst[:, 0] = dst[:, 0] * target_size[0]
    dst[:, 1] = dst[:, 1] * target_size[1]

    margin_rate = scale - 1.0
    x_margin = target_size[0] * margin_rate / 2.0
    y_margin = target_size[1] * margin_rate / 2.0

    dst[:, 0] += x_margin
    dst[:, 1] += y_margin
    dst[:, 0] *= target_size[0] / (target_size[0] + 2.0 * x_margin)
    dst[:, 1] *= target_size[1] / (target_size[1] + 2.0 * y_margin)

    M = cv2.estimateAffinePartial2D(landmarks_5.astype(np.float32), dst, method=cv2.LMEDS)[0]
    return cv2.warpAffine(img_bgr, M, target_size, flags=cv2.INTER_LINEAR)


class FaceSwapDetectorService:
    def __init__(self) -> None:
        self.model: Any = None
        self.landmarker: Optional[mp_vision.FaceLandmarker] = None
        self.calibrated_weight: Optional[torch.Tensor] = None
        self.calibrated_bias: float = 0.0
        self.normalize_inputs: bool = False

    @property
    def is_loaded(self) -> bool:
        return self.model is not None

    def load(self) -> None:
        gend_cls = _load_gend_class()
        self.model = gend_cls.from_pretrained("yermandy/GenD_CLIP_L_14").eval()

        if GEND_CALIBRATED_PATH.exists():
            payload = torch.load(GEND_CALIBRATED_PATH, map_location="cpu", weights_only=True)
            self.calibrated_weight = payload["weight"].float()
            self.calibrated_bias = float(payload["bias"])
            self.normalize_inputs = bool(payload.get("normalize_inputs", False))

        task_path = Path(
            os.environ.get("FACE_LANDMARKER_PATH", str(DEFAULT_LANDMARKER_PATH))
        )
        if task_path.exists():
            opts = mp_vision.FaceLandmarkerOptions(
                base_options=mp_python.BaseOptions(model_asset_path=str(task_path)),
                num_faces=3,
            )
            self.landmarker = mp_vision.FaceLandmarker.create_from_options(opts)

    def close(self) -> None:
        if self.landmarker is not None:
            self.landmarker.close()
            self.landmarker = None

    def extract_aligned_faces(self, img_bgr: np.ndarray) -> List[Image.Image]:
        h, w = img_bgr.shape[:2]
        if h == 0 or w == 0:
            return []

        rgb = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB)
        faces: List[Image.Image] = []

        if self.landmarker is not None:
            mp_img = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
            detected = self.landmarker.detect(mp_img)
            for lm_list in detected.face_landmarks:
                if len(lm_list) < 292:
                    continue
                left_eye = np.array(
                    [
                        (lm_list[33].x + lm_list[133].x) * 0.5 * w,
                        (lm_list[33].y + lm_list[133].y) * 0.5 * h,
                    ]
                )
                right_eye = np.array(
                    [
                        (lm_list[362].x + lm_list[263].x) * 0.5 * w,
                        (lm_list[362].y + lm_list[263].y) * 0.5 * h,
                    ]
                )
                nose = np.array([lm_list[1].x * w, lm_list[1].y * h])
                left_mouth = np.array([lm_list[61].x * w, lm_list[61].y * h])
                right_mouth = np.array([lm_list[291].x * w, lm_list[291].y * h])

                pts5 = np.stack([left_eye, right_eye, nose, left_mouth, right_mouth]).astype(
                    np.float32
                )
                aligned_bgr = align_face_256(img_bgr, pts5, scale=1.3)
                aligned_rgb = cv2.cvtColor(aligned_bgr, cv2.COLOR_BGR2RGB)
                faces.append(Image.fromarray(aligned_rgb))
            return faces

        # Fallback if face_landmarker.task is not present: OpenCV Haar cascade box with 1.3 margin.
        cascade_path = cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
        cascade = cv2.CascadeClassifier(cascade_path)
        gray = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY)
        boxes = cascade.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=4, minSize=(40, 40))
        for x, y, bw, bh in boxes:
            cx, cy = x + bw / 2.0, y + bh / 2.0
            side = max(bw, bh) * 1.3
            x1 = max(0, int(round(cx - side / 2.0)))
            y1 = max(0, int(round(cy - side / 2.0)))
            x2 = min(w, int(round(cx + side / 2.0)))
            y2 = min(h, int(round(cy + side / 2.0)))
            crop = rgb[y1:y2, x1:x2]
            if crop.size > 0:
                faces.append(Image.fromarray(crop).resize((256, 256), Image.Resampling.BILINEAR))
        return faces

    def score_frames(self, frames_bgr: Sequence[np.ndarray]) -> TestResult:
        start = time.perf_counter()

        if not self.is_loaded:
            raise RuntimeError("Face-swap model is not loaded.")

        aligned_faces: List[Image.Image] = []
        for frame in frames_bgr:
            aligned_faces.extend(self.extract_aligned_faces(frame))

        if not aligned_faces:
            ms = int((time.perf_counter() - start) * 1000)
            return TestResult(
                id="face_swap",
                source="real",
                status="done",
                probability=None,
                sign="not_useful",
                finding="No face was found in this media.",
                ms=ms,
            )

        with torch.no_grad():
            batch = torch.stack(
                [self.model.feature_extractor.preprocess(face) for face in aligned_faces]
            )
            if self.calibrated_weight is not None:
                feats = self.model.feature_extractor(batch)
                if self.normalize_inputs:
                    feats = F.normalize(feats, p=2, dim=1)
                logits = feats @ self.calibrated_weight + self.calibrated_bias
                probs = torch.sigmoid(logits).cpu().numpy()
            else:
                probs = self.model(batch).softmax(-1)[:, 1].cpu().numpy()

        raw_p = float(np.max(probs))
        ms = int((time.perf_counter() - start) * 1000)

        # BUILD.md section 7: GenD is not tuned on our cameras/faces yet; cap at weak_fake.
        if raw_p >= 0.5:
            capped_prob = round(min(0.68, raw_p), 4)
            return TestResult(
                id="face_swap",
                source="real",
                status="done",
                probability=capped_prob,
                sign="weak_fake",
                finding="Some face-swap signs were seen (uncalibrated model, weak sign only).",
                ms=ms,
            )

        return TestResult(
            id="face_swap",
            source="real",
            status="done",
            probability=round(max(0.0, raw_p), 4),
            sign="none",
            finding="No strong face-swap sign was seen.",
            ms=ms,
        )
