"""Calibrate the Indic deepfake voice model using FLEURS, IndicSynth, and team voice clips.

Fits a 2-parameter logistic regression on log(p_fake / (1 - p_fake)) and saves
models/voice_calibration.json + models/voice_results.json.

Usage:
    .\.venv-train\Scripts\python.exe training\calibrate_voice.py
"""
import io
import json
import math
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import List, Tuple

import imageio_ffmpeg
import numpy as np
import soundfile as sf
import torch
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedShuffleSplit

REPO_ROOT = Path(__file__).resolve().parents[1]
VOICE_VENDOR_DIR = REPO_ROOT / "server" / "vendor" / "voice"
DATA_DIR = REPO_ROOT / "data" / "voice"
MODELS_DIR = REPO_ROOT / "models"
AUDIO_EXTS = {".wav", ".aac", ".ogg", ".mp3", ".m4a", ".opus"}


def decode_to_16k_wav(path: Path, max_seconds: float = 12.0) -> Tuple[bytes, float] | None:
    raw = path.read_bytes()
    try:
        audio, sr = sf.read(io.BytesIO(raw), dtype="float32", always_2d=True)
        mono = audio.mean(axis=1)
        orig_s = len(mono) / float(sr) if sr else 0.0
        trimmed = mono[: int(round(max_seconds * sr))]
        out = io.BytesIO()
        sf.write(out, trimmed, sr, format="WAV", subtype="PCM_16")
        return out.getvalue(), orig_s
    except Exception:
        pass

    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    with tempfile.TemporaryDirectory(prefix="df_vcal_") as tmpdir:
        in_p = Path(tmpdir) / f"in{path.suffix.lower()}"
        out_p = Path(tmpdir) / "out.wav"
        in_p.write_bytes(raw)
        proc = subprocess.run(
            [ffmpeg, "-v", "error", "-y", "-i", str(in_p), "-ac", "1", "-ar", "16000", "-f", "wav", str(out_p)],
            capture_output=True,
        )
        if proc.returncode != 0 or not out_p.exists():
            return None
        audio, sr = sf.read(str(out_p), dtype="float32", always_2d=True)
        mono = audio.mean(axis=1)
        orig_s = len(mono) / float(sr) if sr else 0.0
        trimmed = mono[: int(round(max_seconds * sr))]
        out = io.BytesIO()
        sf.write(out, trimmed, sr, format="WAV", subtype="PCM_16")
        return out.getvalue(), orig_s


def gather_clips() -> List[Tuple[Path, int, str]]:
    items: List[Tuple[Path, int, str]] = []
    # Team real & fake (all clips)
    for p in sorted((DATA_DIR / "real" / "team").rglob("*")):
        if p.is_file() and p.suffix.lower() in AUDIO_EXTS:
            items.append((p, 0, "team_real"))
    for p in sorted((DATA_DIR / "fake" / "team").rglob("*")):
        if p.is_file() and p.suffix.lower() in AUDIO_EXTS:
            items.append((p, 1, "team_fake"))

    # Balanced public subsets (40 per subfolder)
    for sub in ("te_in", "hi_in", "en_us"):
        for p in sorted((DATA_DIR / "real" / sub).glob("*.wav"))[:40]:
            items.append((p, 0, f"fleurs_{sub}"))
    for sub in ("te", "hi"):
        for p in sorted((DATA_DIR / "fake" / sub).glob("*.wav"))[:60]:
            items.append((p, 1, f"indicsynth_{sub}"))
    return items


def logit(p: float) -> float:
    c = min(1.0 - 1e-7, max(1e-7, float(p)))
    return math.log(c / (1.0 - c))


def eval_scores(probs: np.ndarray, y: np.ndarray, thr: float = 0.5) -> dict:
    return {
        "count": int(len(y)),
        "correct": float(np.mean((probs >= thr) == y)),
        "fakes_caught": float(np.mean(probs[y == 1] >= thr)) if (y == 1).any() else None,
        "real_called_fake": float(np.mean(probs[y == 0] >= thr)) if (y == 0).any() else None,
    }


def main() -> None:
    if str(VOICE_VENDOR_DIR) not in sys.path:
        sys.path.insert(0, str(VOICE_VENDOR_DIR))

    from src.inference import AudioError, check_bytes, load_detector, load_settings

    device = "cuda" if torch.cuda.is_available() else "cpu"
    print(f"[calibrate_voice] Using device: {device}", flush=True)

    settings = load_settings(VOICE_VENDOR_DIR / "configs" / "deploy.yaml")
    model = load_detector(settings, device=device)
    raw_cutoff = float(settings["threshold"]["decision"])

    items = gather_clips()
    print(f"[calibrate_voice] Scoring {len(items)} clips...", flush=True)

    logits, labels, raw_ps, groups = [], [], [], []
    skipped = 0
    for idx, (path, label, group) in enumerate(items, 1):
        decoded = decode_to_16k_wav(path)
        if decoded is None:
            skipped += 1
            continue
        wav_bytes, orig_s = decoded
        if orig_s < 2.0 or orig_s > 60.0:
            skipped += 1
            continue
        try:
            res = check_bytes(model, wav_bytes, settings, device=device)
        except AudioError:
            skipped += 1
            continue
        p_fake = float(res["p_fake"])
        raw_ps.append(p_fake)
        logits.append(logit(p_fake))
        labels.append(label)
        groups.append(group)
        if idx % 50 == 0:
            print(f"[calibrate_voice] Scored {idx}/{len(items)}", flush=True)

    X = np.array(logits, dtype=np.float64)[:, None]
    y = np.array(labels, dtype=np.int64)
    raw_arr = np.array(raw_ps, dtype=np.float64)
    grp_arr = np.array(groups)

    # Stratify by group (so team_real, team_fake, fleurs, and indicsynth are balanced in cal vs test).
    splitter = StratifiedShuffleSplit(n_splits=1, test_size=0.4, random_state=7)
    cal_idx, test_idx = next(splitter.split(X, grp_arr))

    cal_model = LogisticRegression(class_weight="balanced").fit(X[cal_idx], y[cal_idx])
    coef = float(cal_model.coef_[0, 0])
    intercept = float(cal_model.intercept_[0])

    cal_probs_test = 1.0 / (1.0 + np.exp(-np.clip(X[test_idx, 0] * coef + intercept, -30, 30)))
    team_test_mask = np.isin(grp_arr[test_idx], ["team_real", "team_fake"])
    pub_test_mask = ~team_test_mask

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    cal_payload = {
        "coef": coef,
        "intercept": intercept,
        "raw_decision_cutoff": raw_cutoff,
        "fitted_on_clips": int(len(cal_idx)),
    }
    (MODELS_DIR / "voice_calibration.json").write_text(json.dumps(cal_payload, indent=2))

    report = {
        "scored_clips": int(len(y)),
        "skipped_clips": int(skipped),
        "calibration": cal_payload,
        "team_unseen": {
            "raw_cutoff_0.00106": eval_scores(raw_arr[test_idx][team_test_mask], y[test_idx][team_test_mask], raw_cutoff),
            "after_calibration_0.5": eval_scores(cal_probs_test[team_test_mask], y[test_idx][team_test_mask], 0.5),
        },
        "public_unseen": {
            "raw_cutoff_0.00106": eval_scores(raw_arr[test_idx][pub_test_mask], y[test_idx][pub_test_mask], raw_cutoff),
            "after_calibration_0.5": eval_scores(cal_probs_test[pub_test_mask], y[test_idx][pub_test_mask], 0.5),
        },
    }
    (MODELS_DIR / "voice_results.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2), flush=True)


if __name__ == "__main__":
    main()
