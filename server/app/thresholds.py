"""Every limit the server uses. Placeholders are marked: fit them on our own recordings before quoting any result."""
import math

MAX_UPLOAD_BYTES = 25 * 1024 * 1024
# A whole request to /check/...: the file plus the form's own bytes. A bigger one is refused before it is read
# (from its Content-Length, or as soon as this many bytes have come), so it never fills the temp folder.
MAX_BODY_BYTES = MAX_UPLOAD_BYTES + 1024 * 1024
MAX_VIDEO_SECONDS = 20
VOICE_SCORE_SECONDS = 12      # score only the first 12 seconds (BUILD.md, voice test)
VIDEO_FRAMES = 8

# A small file can hold a huge picture or hours of sound, so sizes are checked before anything is decoded.
MAX_IMAGE_PIXELS = 60_000_000  # a photo with more pixels is refused before decoding (a 21 KB PNG can hold 177 million)
VIDEO_FRAME_SIDE = 1280        # video frames are shrunk to at most this many pixels on each side
MAX_AUDIO_RATE = 192_000       # sound above this rate or with more than 2 channels is converted by FFmpeg first
MAX_AUDIO_CHANNELS = 2
FFMPEG_PROBE_SECONDS = 10      # time limit for reading a file's header
FFMPEG_AUDIO_SECONDS = 30      # time limit for converting a voice note
FFMPEG_VIDEO_SECONDS = 60      # time limit for each step of splitting a video

# Voice model F-01: raw p_fake is not a percentage. Its cut-off is 0.00106 (CLAUDE.md section 8).
VOICE_CUTOFF = 0.00106
VOICE_NONE_BELOW = 0.00094
VOICE_STRONG_FROM = 0.00346
# PLACEHOLDER mapping to a probability until we fit a logistic on our own recordings:
# the cut-off maps to 0.5 and the strong band starts at 0.9.
VOICE_SLOPE = 1.858
# False until VOICE_CUTOFF and VOICE_SLOPE are fitted on our own recordings (scripts/fit_voice.py prints the line).
# Until then every scored voice result is marked "sample", so the report shows "Sample" (CLAUDE.md section 3, rule 1).
VOICE_FITTED = False

# Face-swap model GenD: not tuned on our cameras yet, so it may give a weak sign at most (CLAUDE.md section 8).
FACE_MAX_PROBABILITY = 0.75
FACE_WEAK_FROM = 0.6
FACE_SIZE = 256
FACE_MARGIN = 1.3
# Tile grids to search when no face is found in the whole photo: 2x2, then 4x4, each overlapping by half.
FACE_SEARCH_LEVELS = (2, 4)
# A photo whose long side is more than this many times its short side (screenshots, panoramas) is searched in
# square tiles instead, at these levels after the whole photo: 1 = squares the size of the short side.
# The same rule as tiles() in engine/src/face/search.ts (FACE_SEARCH.squareFromAspect and longLevels).
FACE_SEARCH_SQUARE_FROM = 2
FACE_SEARCH_LONG_LEVELS = (1, 2, 4)
# MediaPipe fails on an empty image and then on every later call, so nothing smaller than this goes to it.
MIN_FACE_TILE = 32

# The model code and weights in use, pinned so an upstream change cannot alter or break the server.
# setup.sh checks the code out at these commits; models.py loads the weights at these revisions.
VOICE_CODE_COMMIT = "928619f0bb0e0eef8791c9a3e501ca49fd9fb399"      # github.com/thehimanshhu/Group-3-DS-and-AI-Lab-Project
FACE_CODE_COMMIT = "387a42266dd385fbe8f7626c5d3aa03eea3bfaab"       # github.com/yermandy/GenD
VOICE_WEIGHTS_REVISION = "8c341c75fc1327dd9778a66515b859b37219783c"  # TarikaHedaoo/indic-deepfake-voice-detection
FACE_WEIGHTS_REVISION = "891ce014a0308386c4d7d25b3dcf436a22db5504"   # yermandy/GenD_CLIP_L_14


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
