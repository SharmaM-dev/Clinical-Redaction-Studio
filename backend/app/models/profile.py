from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class RedactionProfile(BaseModel):
    id: str
    name: str
    document_type: str = "Clinical document"
    created_from_document_id: str
    fingerprint_json: dict[str, Any] = {}
    field_rules_json: list[dict[str, Any]] = []
    layout_rules_json: list[dict[str, Any]] = []
    semantic_rules_json: list[dict[str, Any]] = []
    never_redact_json: list[str] = []
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)


class ProfileCreateResponse(BaseModel):
    profile: RedactionProfile
    warnings: list[str] = []


class ProfileTestResponse(BaseModel):
    profile_id: str
    document_id: str
    profile_match_score: float
    proposed_redactions: list[dict[str, Any]]
    needs_review: bool
    warnings: list[str] = []
