import json
import math
import sys
import time
from pathlib import Path
from typing import Any, Optional

from server.schemas import (
    VOICE_MAX_SECONDS,
    VOICE_MIN_SECONDS,
    TestResult,
)

REPO_ROOT = Path(__file__).resolve().parents[1]
VOICE_VENDOR_DIR = Path(__file__).resolve().parent / "vendor" / "voice"
VOICE_CALIBRATION_PATH = REPO_ROOT / "models" / "voice_calibration.json"

# Cut-offs from BUILD.md section 7 and vendor configs/deploy.yaml
VOICE_LOW_CUTOFF = 0.00094
VOICE_DECISION_CUTOFF = 0.00106
VOICE_HIGH_CUTOFF = 0.00346


def load_voice_calibration() -> Optional[tuple[float, float]]:
    if not VOICE_CALIBRATION_PATH.exists():
        return None
    try:
        data = json.loads(VOICE_CALIBRATION_PATH.read_text(encoding="utf-8"))
        return float(data["coef"]), float(data["intercept"])
    except Exception:
        return None


def map_voice_p_fake_to_probability(
    p_fake: float,
    calibration: Optional[tuple[float, float]] = None,
) -> float:
    """
    Maps raw model p_fake using fitted logistic calibration on log(p_fake / (1 - p_fake))
    when models/voice_calibration.json exists, or the cutoff-centered fallback otherwise.
    """
    clamped = min(1.0 - 1e-7, max(1e-7, float(p_fake)))
    raw_logit = math.log(clamped / (1.0 - clamped))
    if calibration is not None:
        coef, intercept = calibration
        z = max(-30.0, min(30.0, coef * raw_logit + intercept))
        prob = 1.0 / (1.0 + math.exp(-z))
    else:
        cutoff_logit = math.log(VOICE_DECISION_CUTOFF / (1.0 - VOICE_DECISION_CUTOFF))
        prob = 1.0 / (1.0 + math.exp(-1.25 * (raw_logit - cutoff_logit)))
    return round(min(0.99, max(0.01, prob)), 4)


def classify_voice_sign(
    p_fake: float,
    calibrated_prob: Optional[float] = None,
) -> str:
    if calibrated_prob is not None:
        if calibrated_prob >= 0.8:
            return "strong_fake"
        if calibrated_prob >= 0.5:
            return "weak_fake"
        return "none"
    if p_fake < VOICE_LOW_CUTOFF:
        return "none"
    if p_fake >= VOICE_HIGH_CUTOFF:
        return "strong_fake"
    return "weak_fake"


class VoiceDetectorService:
    def __init__(self) -> None:
        self.model: Any = None
        self.settings: Optional[dict[str, Any]] = None
        self._check_bytes: Any = None
        self._audio_error_cls: Any = None
        self.calibration: Optional[tuple[float, float]] = load_voice_calibration()

    @property
    def is_loaded(self) -> bool:
        return self.model is not None and self.settings is not None

    def load(self) -> None:
        vendor_str = str(VOICE_VENDOR_DIR)
        if vendor_str not in sys.path:
            sys.path.insert(0, vendor_str)

        from src.inference import AudioError, check_bytes, load_detector, load_settings

        settings = load_settings(VOICE_VENDOR_DIR / "configs" / "deploy.yaml")
        model = load_detector(settings, device="cpu")
        self.settings = settings
        self.model = model
        self._check_bytes = check_bytes
        self._audio_error_cls = AudioError
        self.calibration = load_voice_calibration()

    def check_wav_bytes(self, wav_bytes: bytes, orig_seconds: float) -> TestResult:
        start = time.perf_counter()

        if orig_seconds < VOICE_MIN_SECONDS or orig_seconds > VOICE_MAX_SECONDS:
            ms = int((time.perf_counter() - start) * 1000)
            return TestResult(
                id="voice",
                source="real",
                status="done",
                probability=None,
                sign="not_useful",
                finding=(
                    f"Audio is {orig_seconds:.1f} s long. Voice check needs 2 to 60 seconds."
                ),
                ms=ms,
            )

        if not self.is_loaded:
            raise RuntimeError("Voice model is not loaded.")

        try:
            res = self._check_bytes(self.model, wav_bytes, self.settings, device="cpu")
        except self._audio_error_cls as err:
            ms = int((time.perf_counter() - start) * 1000)
            return TestResult(
                id="voice",
                source="real",
                status="done",
                probability=None,
                sign="not_useful",
                finding=str(err),
                ms=ms,
            )

        raw_p = float(res["p_fake"])
        prob = map_voice_p_fake_to_probability(raw_p, self.calibration)
        sign = classify_voice_sign(raw_p, prob if self.calibration is not None else None)
        ms = int((time.perf_counter() - start) * 1000)

        finding = (
            "Strong signs of an AI-generated voice were found."
            if sign == "strong_fake"
            else "Some signs of an AI-generated voice were found."
            if sign == "weak_fake"
            else "No sign of an AI-generated voice was found."
        )

        return TestResult(
            id="voice",
            source="real",
            status="done",
            probability=prob,
            sign=sign,  # type: ignore[arg-type]
            finding=finding,
            ms=ms,
        )
