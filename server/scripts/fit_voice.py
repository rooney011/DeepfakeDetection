"""Fit the voice probability mapping (VOICE_CUTOFF and VOICE_SLOPE in server/app/thresholds.py) on our own clips,
and print the lines to paste.

Usage, from the server folder:

    ~/.venvs/dfd-server/bin/python scripts/fit_voice.py [real folder] [fake folder]

Defaults: data/voice/real and data/voice/fake in the project folder. Subfolders are read too, so
data/voice/fake/<generator>/ works. Needs at least 3 real and 3 fake clips, each 2 to 60 seconds.
Use only our own team's voices and AI copies of them, with consent (CLAUDE.md rule 9).

Scoring takes 6 to 8 seconds per clip on the laptop. To fit again without scoring again:

    ... fit_voice.py --save-scores scores.csv          # writes file names and raw scores only, never audio
    ... fit_voice.py --load-scores scores.csv          # refits in a second, no model needed

Each clip is read, scored and dropped. Nothing of the audio is kept or copied (CLAUDE.md rule 6).

The server maps the raw score p_fake to a probability as
    probability = 1 / (1 + exp(-VOICE_SLOPE * (logit(p_fake) - logit(VOICE_CUTOFF))))
so a logistic regression on logit(p_fake) gives both numbers directly: VOICE_CUTOFF is the p_fake where the
probability is 0.5, and VOICE_SLOPE is how fast it rises.
"""
from __future__ import annotations

import argparse
import csv
import math
import sys
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score

SERVER = Path(__file__).resolve().parents[1]
PROJECT = SERVER.parent
if str(SERVER) not in sys.path:
    sys.path.insert(0, str(SERVER))

from app import thresholds as t  # noqa: E402  (needs the server folder on the path first)

AUDIO = {".wav", ".mp3", ".m4a", ".ogg", ".opus", ".flac", ".aac", ".webm", ".mp4", ".3gp", ".amr"}
MIN_PER_LABEL = 3
WEAK_AUC = 0.8
FEW_CLIPS = 20
LEAVE_ONE_OUT_UP_TO = 300
# Probabilities where a test's sign turns weak and strong, as SIGN in engine/src/thresholds.ts.
SIGN_WEAK_AT = 0.6
SIGN_STRONG_AT = 0.9


def logit(p: float) -> float:
    """The same clipped logit the server uses, so the fit matches voice_probability exactly."""
    return t._logit(p)


def sigmoid(z: float) -> float:
    return 1 / (1 + math.exp(-z)) if z >= 0 else math.exp(z) / (1 + math.exp(z))


def _fit_line(x: np.ndarray, y: np.ndarray, c: float) -> tuple[float, float]:
    """Logistic regression of y on x. Returns (centre, slope): probability = sigmoid(slope * (x - centre)).

    x is standardised first, so c (scikit-learn's inverse penalty) means the same whatever the spread of scores.
    The penalty keeps the slope finite when real and fake scores do not overlap at all.
    """
    mean, spread = float(x.mean()), float(x.std())
    if spread < 1e-12:
        raise ValueError("Every clip has the same score, so there is nothing to fit.")
    try:
        model = LogisticRegression(alpha=1 / c)  # scikit-learn 1.10 and newer
    except TypeError:
        model = LogisticRegression(C=c)  # older scikit-learn: the same penalty under its old name
    model.fit(((x - mean) / spread).reshape(-1, 1), y)
    b, a = float(model.coef_[0][0]), float(model.intercept_[0])
    slope = b / spread
    centre = mean if abs(b) < 1e-12 else mean - a * spread / b
    return centre, slope


@dataclass
class VoiceFit:
    cutoff: float          # VOICE_CUTOFF: the p_fake where the probability is 0.5
    slope: float           # VOICE_SLOPE
    n_real: int
    n_fake: int
    accuracy: float        # share of clips on the right side of the cut-off, on the same clips used to fit
    real_called_fake: int  # real clips at or above the cut-off
    fake_missed: int       # fake clips below the cut-off
    auc: float
    loo_accuracy: float | None  # each clip judged by a fit made without it: a fairer guess for new clips
    warnings: list[str] = field(default_factory=list)

    def probability(self, p_fake: float) -> float:
        """What the server would report with these constants (thresholds.voice_probability)."""
        return sigmoid(self.slope * (logit(p_fake) - logit(self.cutoff)))

    def p_fake_at(self, probability: float) -> float:
        """The raw score where the probability reaches this value."""
        return sigmoid(logit(self.cutoff) + logit(probability) / self.slope)


def _counts(real: np.ndarray, fake: np.ndarray, centre: float) -> tuple[float, int, int]:
    """Accuracy, real clips called fake and fakes missed, when logit(p_fake) >= centre means fake."""
    real_called_fake = int((real >= centre).sum())
    fake_missed = int((fake < centre).sum())
    return 1 - (real_called_fake + fake_missed) / (len(real) + len(fake)), real_called_fake, fake_missed


def fit_voice(real_p_fake, fake_p_fake, c: float = 1.0) -> VoiceFit:
    """Fit VOICE_CUTOFF and VOICE_SLOPE on raw p_fake scores of our own real and fake clips. No model needed."""
    real = np.array([logit(float(p)) for p in real_p_fake], dtype=float)
    fake = np.array([logit(float(p)) for p in fake_p_fake], dtype=float)
    if len(real) < MIN_PER_LABEL or len(fake) < MIN_PER_LABEL:
        raise ValueError(f"Need at least {MIN_PER_LABEL} real and {MIN_PER_LABEL} fake clips. "
                         f"Got {len(real)} real and {len(fake)} fake.")
    x = np.concatenate([real, fake])
    y = np.concatenate([np.zeros(len(real), int), np.ones(len(fake), int)])
    centre, slope = _fit_line(x, y, c)
    accuracy, real_called_fake, fake_missed = _counts(real, fake, centre)
    auc = float(roc_auc_score(y, x))

    # Judge each clip with a fit made without it: leave one out, or 10 parts when there are many clips.
    if len(x) <= LEAVE_ONE_OUT_UP_TO:
        held_out = [np.arange(len(x)) == i for i in range(len(x))]
    else:
        from sklearn.model_selection import StratifiedKFold

        folds = StratifiedKFold(n_splits=10, shuffle=True, random_state=0).split(x.reshape(-1, 1), y)
        held_out = [np.isin(np.arange(len(x)), test) for _, test in folds]
    right = 0
    try:
        for out in held_out:
            c_i, s_i = _fit_line(x[~out], y[~out], c)
            right += int(((s_i * (x[out] - c_i) >= 0) == y[out].astype(bool)).sum())  # probability 0.5 or more = fake
        loo_accuracy: float | None = right / len(x)
    except ValueError:
        loo_accuracy = None

    fit = VoiceFit(cutoff=sigmoid(centre), slope=slope, n_real=len(real), n_fake=len(fake), accuracy=accuracy,
                   real_called_fake=real_called_fake, fake_missed=fake_missed, auc=auc, loo_accuracy=loo_accuracy)
    if slope <= 0:
        fit.warnings.append("Fake clips did not score higher than real ones. Do not paste these numbers.")
    elif auc < WEAK_AUC:
        fit.warnings.append(f"Weak separation: AUC {auc:.2f} (below {WEAK_AUC}). The model does not tell our real and "
                            "fake clips apart well. Do not quote voice results yet.")
    if slope > 0 and real.max() < fake.min():
        fit.warnings.append("Real and fake scores do not overlap at all, so the slope comes from the safety limit, "
                            "not the data. More clips will make it firmer.")
    if len(real) < FEW_CLIPS or len(fake) < FEW_CLIPS:
        fit.warnings.append(f"Few clips: {len(real)} real and {len(fake)} fake. Treat these numbers as rough.")
    return fit


def report(fit: VoiceFit) -> str:
    """The printed result: lines to paste, how well it separates, and plain warnings."""
    usable = fit.slope > 0
    cutoff, slope = float(f"{fit.cutoff:.4g}"), round(fit.slope, 3)
    lines = [f"Fitted on {fit.n_real} real and {fit.n_fake} fake clips.", ""]
    lines.append("Paste into server/app/thresholds.py, replacing the lines there:" if usable
                 else "Do NOT paste these. Fake clips did not score higher than real ones:")
    lines += [f"VOICE_CUTOFF = {cutoff}", f"VOICE_SLOPE = {slope}"]
    if usable:
        lines.append("VOICE_FITTED = True")
    lines += [f"(now: VOICE_CUTOFF = {t.VOICE_CUTOFF}, VOICE_SLOPE = {t.VOICE_SLOPE}, VOICE_FITTED = {t.VOICE_FITTED})", ""]
    if usable:
        lines += [f"Optional, so the voice signs agree with the new probability the way other tests do "
                  f"(weak from {SIGN_WEAK_AT}, strong from {SIGN_STRONG_AT}, as SIGN in engine/src/thresholds.ts):",
                  f"VOICE_NONE_BELOW = {float(f'{fit.p_fake_at(SIGN_WEAK_AT):.4g}')}",
                  f"VOICE_STRONG_FROM = {float(f'{fit.p_fake_at(SIGN_STRONG_AT):.4g}')}",
                  f"(now: VOICE_NONE_BELOW = {t.VOICE_NONE_BELOW}, VOICE_STRONG_FROM = {t.VOICE_STRONG_FROM})", ""]
    total = fit.n_real + fit.n_fake
    lines += [f"At the new cut-off: {fit.accuracy:.1%} right ({total - fit.real_called_fake - fit.fake_missed} of {total}), "
              f"{fit.real_called_fake} of {fit.n_real} real clips called fake, {fit.fake_missed} of {fit.n_fake} fakes missed.",
              "  (on the same clips used to fit, so new clips will do a little worse)"]
    if fit.loo_accuracy is not None:
        lines.append(f"Each clip judged by a fit made without it: {fit.loo_accuracy:.1%} right.")
    lines.append(f"AUC {fit.auc:.3f}  (1 = always tells real and fake apart, 0.5 = a coin toss)")
    if fit.warnings:
        lines += ["", "Warnings:"] + [f"  - {w}" for w in fit.warnings]
    return "\n".join(lines)


def compare_today(real_p_fake, fake_p_fake) -> str:
    """How the cut-off in thresholds.py today does on the same clips."""
    real = np.array([logit(p) for p in real_p_fake])
    fake = np.array([logit(p) for p in fake_p_fake])
    accuracy, real_called_fake, fake_missed = _counts(real, fake, logit(t.VOICE_CUTOFF))
    return (f"At today's cut-off {t.VOICE_CUTOFF}: {accuracy:.1%} right, {real_called_fake} of {len(real)} real clips "
            f"called fake, {fake_missed} of {len(fake)} fakes missed.")


def audio_files(folder: Path) -> list[Path]:
    if not folder.is_dir():
        raise FileNotFoundError(f"No folder {folder}. Put the clips there, or pass the folder as an argument.")
    return sorted(p for p in folder.rglob("*")
                  if p.is_file() and p.suffix.lower() in AUDIO and not p.name.startswith("."))


def score_folder(model, folder: Path, say=print) -> tuple[dict[str, float], list[tuple[str, str]]]:
    """Raw p_fake for every clip in the folder, and the clips that could not be scored, with the reason.

    model needs a p_fake(bytes) -> (p_fake, seconds) method, like app.models.VoiceModel.
    Each clip is read into memory, scored and dropped. Nothing is written.
    """
    from app.models import ClipError

    scores: dict[str, float] = {}
    skipped: list[tuple[str, str]] = []
    files = audio_files(folder)
    for n, path in enumerate(files, 1):
        name = str(path.relative_to(folder))
        data = path.read_bytes()
        try:
            scores[name] = float(model.p_fake(data)[0])
        except ClipError as error:
            skipped.append((name, str(error)))
        finally:
            del data
        say(f"  [{n}/{len(files)}] {name}: " + (f"{scores[name]:.6f}" if name in scores else "skipped"))
    return scores, skipped


def save_scores(path: Path, real: dict[str, float], fake: dict[str, float]) -> None:
    with open(path, "w", newline="") as out:
        writer = csv.writer(out)
        writer.writerow(["label", "file", "p_fake"])
        for label, scores in (("real", real), ("fake", fake)):
            for name, p in scores.items():
                writer.writerow([label, name, repr(p)])


def load_scores(path: Path) -> tuple[dict[str, float], dict[str, float]]:
    real: dict[str, float] = {}
    fake: dict[str, float] = {}
    with open(path, newline="") as f:
        for row in csv.DictReader(f):
            if row["label"] not in ("real", "fake"):
                raise ValueError(f"{path}: label must be real or fake, not {row['label']!r}.")
            (real if row["label"] == "real" else fake)[row["file"]] = float(row["p_fake"])
    return real, fake


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Fit VOICE_CUTOFF and VOICE_SLOPE on our own clips.")
    parser.add_argument("real", nargs="?", type=Path, default=PROJECT / "data/voice/real")
    parser.add_argument("fake", nargs="?", type=Path, default=PROJECT / "data/voice/fake")
    parser.add_argument("--save-scores", type=Path, help="also write file names and raw scores to this CSV")
    parser.add_argument("--load-scores", type=Path, help="fit from this CSV instead of scoring clips")
    parser.add_argument("--c", type=float, default=1.0, help="inverse penalty for the fit (default 1)")
    args = parser.parse_args(argv)

    try:
        if args.load_scores:
            real, fake = load_scores(args.load_scores)
            print(f"Read {len(real)} real and {len(fake)} fake scores from {args.load_scores}.")
        else:
            real_files, fake_files = audio_files(args.real), audio_files(args.fake)
            if len(real_files) < MIN_PER_LABEL or len(fake_files) < MIN_PER_LABEL:
                raise ValueError(f"Need at least {MIN_PER_LABEL} real and {MIN_PER_LABEL} fake clips. Found "
                                 f"{len(real_files)} in {args.real} and {len(fake_files)} in {args.fake}.")
            print(f"Loading the voice model, then scoring {len(real_files) + len(fake_files)} clips "
                  "(6 to 8 seconds each on the laptop).")
            from app.models import VoiceModel

            model = VoiceModel()
            print(f"Real clips in {args.real}:")
            real, real_skipped = score_folder(model, args.real)
            print(f"Fake clips in {args.fake}:")
            fake, fake_skipped = score_folder(model, args.fake)
            for name, reason in real_skipped + fake_skipped:
                print(f"Skipped {name}: {reason}")
            if args.save_scores:
                save_scores(args.save_scores, real, fake)
                print(f"Saved the scores (no audio) to {args.save_scores}.")
        print()
        fit = fit_voice(list(real.values()), list(fake.values()), c=args.c)
        print(report(fit))
        print(compare_today(list(real.values()), list(fake.values())))
        print("\nOnly quote voice results after these numbers also hold on clips of a person not used here.")
    except (ValueError, FileNotFoundError) as error:
        print(error, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
