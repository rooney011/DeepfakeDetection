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

# Voice model F-01: raw p_fake is not a percentage. The model's own cut-off is 0.00106 (CLAUDE.md section 8).
# The mapping to a probability was fitted by Vishal on 23 Dec 2026 on 186 clips, our own team's voices and AI
# copies of them included (training/calibrate_voice.py -> models/voice_calibration.json:
# coef 0.41216, intercept 1.16428). Written here in this file's form: probability 0.5 at VOICE_CUTOFF.
# On team clips kept out of the fit (29): 86% right, 69% of fakes caught, no real clip called fake.
VOICE_CUTOFF = 0.05599
VOICE_SLOPE = 0.412
# The signs follow the probability the way other tests do: weak from 0.6, strong from 0.9.
VOICE_NONE_BELOW = 0.1369
VOICE_STRONG_FROM = 0.9246
# True since the mapping above was fitted on our own recordings. While False, every scored voice result is
# marked "sample", so the report shows "Sample" (CLAUDE.md section 3, rule 1).
VOICE_FITTED = True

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

# Check what was said (/check/claims, app/claims.py). Gemini reads the evidence; these fixed limits decide.
CLAIM_AUDIO_SECONDS = 60      # only the first 60 seconds of sound are written down and checked
CLAIM_MIN_SECONDS = 2         # shorter sound is refused, as for the voice test
CLAIM_MAX_CLAIMS = 3          # at most this many claims are checked per file
# The sound is written down twice. Below this likeness (0 to 1, letters only) the two versions disagree, the speech
# counts as unclear and nothing is shown. Measured on 23 Dec: two clear voice clips 1.00, two unclear videos 0.09 and 0.00.
CLAIM_SAME_WORDS = 0.7
CLAIM_MIN_SITES = 2           # "supported" or "contradicted" needs at least this many different websites
CLAIM_MAX_SOURCES = 5         # links shown per claim, one per website
CLAIM_REASON_CHARS = 300      # a longer reason from the model is cut
GEMINI_TIMEOUT_SECONDS = 40   # time limit for each Gemini call
GEMINI_MODEL_TRIES = 4        # when a model is overloaded or too slow, the next one is tried, this many in all
