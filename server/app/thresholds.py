"""Every limit the server uses. Placeholders are marked: fit them on our own recordings before quoting any result."""
import math

MAX_UPLOAD_BYTES = 25 * 1024 * 1024
MAX_VIDEO_SECONDS = 20
VOICE_SCORE_SECONDS = 12      # score only the first 12 seconds (BUILD.md, voice test)
VIDEO_FRAMES = 8

# Voice model F-01: raw p_fake is not a percentage. Its cut-off is 0.00106 (CLAUDE.md section 8).
VOICE_CUTOFF = 0.00106
VOICE_NONE_BELOW = 0.00094
VOICE_STRONG_FROM = 0.00346
# PLACEHOLDER mapping to a probability until we fit a logistic on our own recordings:
# the cut-off maps to 0.5 and the strong band starts at 0.9.
VOICE_SLOPE = 1.858

# Face-swap model GenD: not tuned on our cameras yet, so it may give a weak sign at most (CLAUDE.md section 8).
FACE_MAX_PROBABILITY = 0.75
FACE_WEAK_FROM = 0.6
FACE_SIZE = 256
FACE_MARGIN = 1.3
# Tile grids to search when no face is found in the whole photo: 2x2, then 4x4, each overlapping by half.
FACE_SEARCH_LEVELS = (2, 4)


def _logit(p: float) -> float:
    p = min(max(p, 1e-9), 1 - 1e-9)
    return math.log(p / (1 - p))


def voice_probability(p_fake: float) -> float:
    return 1 / (1 + math.exp(-VOICE_SLOPE * (_logit(p_fake) - _logit(VOICE_CUTOFF))))


def voice_sign(p_fake: float) -> str:
    if p_fake >= VOICE_STRONG_FROM:
        return "strong_fake"
    if p_fake >= VOICE_NONE_BELOW:
        return "weak_fake"
    return "none"


def face_probability(p_fake: float) -> float:
    return min(p_fake, FACE_MAX_PROBABILITY)


def face_sign(probability: float) -> str:
    return "weak_fake" if probability >= FACE_WEAK_FROM else "none"
