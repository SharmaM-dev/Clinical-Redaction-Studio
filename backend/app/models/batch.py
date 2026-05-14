from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field


class BatchFileResult(BaseModel):
    id: str
    batch_id: str
    document_id: str
    filename: str
    profile_match_score: float = 0
    status: str = "pending"
    redaction_count: int = 0
    uncertain_count: int = 0
    export_path: str | None = None
    verification_status: str | None = None
    warnings_json: list[str] = []


class BatchJob(BaseModel):
    id: str
    profile_id: str
    status: Literal["created", "running", "completed", "error"] = "created"
    created_at: datetime = Field(default_factory=datetime.utcnow)
    completed_at: datetime | None = None
    summary_json: dict[str, Any] = {}
    files: list[BatchFileResult] = []
