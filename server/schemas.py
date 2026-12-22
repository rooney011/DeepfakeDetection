from typing import Literal, Optional
from pydantic import BaseModel, Field

TestId = Literal[
    "quality",
    "photo",
    "stability",
    "origin",
    "live_look",
    "live_turn",
    "live_hand",
    "face_swap",
    "voice",
]

SourceType = Literal["real", "sample"]
StatusType = Literal["done", "skipped", "failed"]
SignType = Literal["strong_fake", "weak_fake", "none", "not_useful"]

MAX_UPLOAD_BYTES = 25 * 1024 * 1024  # 25 MB
MAX_VIDEO_SECONDS = 20.0
VOICE_DEMO_MAX_SECONDS = 12.0
VOICE_MIN_SECONDS = 2.0
VOICE_MAX_SECONDS = 60.0
VIDEO_FRAME_COUNT = 8


class TestResult(BaseModel):
    """Mirrors contract/src/index.ts TestResult."""

    id: TestId
    source: SourceType
    status: StatusType
    probability: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    sign: SignType
    finding: str
    ms: int = Field(ge=0)


class HealthResponse(BaseModel):
    status: Literal["ok"]
    models: dict[str, bool]
    maxUploadMb: int
    queueBusy: bool
