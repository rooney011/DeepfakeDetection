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

VOICE_VENDOR_DIR = Path(__file__).resolve().parent / "vendor" / "voice"

# Cut-offs from BUILD.md section 7 and vendor configs/deploy.yaml
VOICE_LOW_CUTOFF = 0.00094
VOICE_DECISION_CUTOFF = 0.00106
VOICE_HIGH_CUTOFF = 0.00346


def map_voice_p_fake_to_probability(p_fake: float) -> float:
    """
    Maps raw model p_fake using log-odds centered at the 0.00106 decision cutoff
    until a logistic fit on team recordings is available.
    """
    clamped = min(1.0 - 1e-7, max(1e-7, float(p_fake)))
    cutoff_logit = math.log(VOICE_DECISION_CUTOFF / (1.0 - VOICE_DECISION_CUTOFF))
    raw_logit = math.log(clamped / (1.0 - clamped))
    # Slope chosen so 0.00094 -> ~0.46, 0.00106 -> 0.50, 0.00346 -> ~0.82.
    prob = 1.0 / (1.0 + math.exp(-1.25 * (raw_logit - cutoff_logit)))
    return round(min(0.99, max(0.01, prob)), 4)


def classify_voice_sign(p_fake: float) -> str:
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
        sign = classify_voice_sign(raw_p)
        prob = map_voice_p_fake_to_probability(raw_p)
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
