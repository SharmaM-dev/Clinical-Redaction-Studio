from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Any, Literal

from pydantic import BaseModel, Field


class RedactionCategory(str, Enum):
    PATIENT_NAME = "PATIENT_NAME"
    DATE_OF_BIRTH = "DATE_OF_BIRTH"
    DATE = "DATE"
    MEDICAL_RECORD_NUMBER = "MEDICAL_RECORD_NUMBER"
    HEALTH_CARD_NUMBER = "HEALTH_CARD_NUMBER"
    PHONE = "PHONE"
    EMAIL = "EMAIL"
    ADDRESS = "ADDRESS"
    LOCATION = "LOCATION"
    PROVIDER_NAME = "PROVIDER_NAME"
    ORGANIZATION = "ORGANIZATION"
    ACCOUNT_NUMBER = "ACCOUNT_NUMBER"
    DEVICE_IDENTIFIER = "DEVICE_IDENTIFIER"
    URL = "URL"
    IP_ADDRESS = "IP_ADDRESS"
    BIOMETRIC_IDENTIFIER = "BIOMETRIC_IDENTIFIER"
    IMAGE_OR_FACE = "IMAGE_OR_FACE"
    OTHER_UNIQUE_IDENTIFIER = "OTHER_UNIQUE_IDENTIFIER"
    INDIRECT_IDENTIFIER = "INDIRECT_IDENTIFIER"
    UNKNOWN = "UNKNOWN"


CandidateSource = Literal["llm", "rule", "user", "profile"]
CandidateStatus = Literal["pending", "accepted", "rejected", "edited"]


class RedactionCandidate(BaseModel):
    id: str
    document_id: str
    exact_text: str
    normalized_text: str
    category: RedactionCategory
    confidence: float = Field(ge=0, le=1)
    reason: str
    source: CandidateSource
    page_number: int | None = None
    bbox: list[float] | None = None
    start_char: int | None = None
    end_char: int | None = None
    surrounding_context: str = ""
    status: CandidateStatus = "pending"
    replacement_text: str = "[REDACTED]"
    created_at: datetime = Field(default_factory=datetime.utcnow)


class CandidateReview(BaseModel):
    candidate_id: str | None = None
    exact_text: str
    category: RedactionCategory
    page_number: int | None = None
    bbox: list[float] | None = None
    start_char: int | None = None
    end_char: int | None = None
    status: CandidateStatus = "accepted"
    action: Literal["redact", "pseudonymize", "date_shift", "keep"] = "redact"
    replacement_text: str = "[REDACTED]"
    reviewer_note: str = ""


class ReviewRequest(BaseModel):
    reviews: list[CandidateReview]


class AnalyzeResponse(BaseModel):
    document_id: str
    candidates: list[RedactionCandidate]
    warnings: list[str] = []


class LlmRedaction(BaseModel):
    exact_text: str
    category: RedactionCategory = RedactionCategory.UNKNOWN
    confidence: float = Field(default=0.5, ge=0, le=1)
    reason: str = ""
    surrounding_context: str = ""
    direct_identifier: bool = False
    indirect_identifier: bool = False


class LlmDetectionResult(BaseModel):
    redactions: list[LlmRedaction] = []
    warnings: list[str] = []


class ReviewedRedaction(BaseModel):
    id: str
    document_id: str
    exact_text: str
    category: RedactionCategory
    page_number: int | None = None
    bbox: list[float] | None = None
    start_char: int | None = None
    end_char: int | None = None
    action: Literal["redact", "pseudonymize", "date_shift", "keep"] = "redact"
    replacement_text: str = "[REDACTED]"
    reviewer_note: str = ""
    created_at: datetime = Field(default_factory=datetime.utcnow)


class VerificationIssue(BaseModel):
    exact_text: str
    category: str
    confidence: float
    reason: str
    surrounding_context: str = ""


class VerificationResult(BaseModel):
    possible_remaining_phi: list[VerificationIssue] = []
    verification_status: Literal["pass", "warning", "fail"] = "pass"
    warnings: list[str] = []
    exported_path: str | None = None
    redactions_applied: int = 0
    audit_report_path: str | None = None
