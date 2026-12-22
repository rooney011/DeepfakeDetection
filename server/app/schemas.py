"""Mirror of contract/src/index.ts TestResult. Keep the two in step."""
from typing import Literal, Optional
from pydantic import BaseModel, Field

TestId = Literal["quality", "photo", "stability", "origin", "live_look", "live_turn", "live_hand", "face_swap", "voice"]


class TestResult(BaseModel):
    id: TestId
    source: Literal["real", "sample"] = "real"
    status: Literal["done", "skipped", "failed"] = "done"
    probability: Optional[float] = Field(default=None, ge=0, le=1)
    sign: Literal["strong_fake", "weak_fake", "none", "not_useful"]
    finding: str
    ms: int
