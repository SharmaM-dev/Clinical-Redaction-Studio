from __future__ import annotations

import json
from pathlib import Path

from fastapi import APIRouter, HTTPException

from app.api.common import get_document_or_404, get_parsed_or_404, profile_from_row, reviewed_from_row
from app.models.profile import ProfileCreateResponse, ProfileTestResponse
from app.services.profile_generator import generate_profile
from app.services.profile_matcher import apply_profile_rules, score_profile_match
from app.settings import resolve_project_path, settings
from app.storage import db

router = APIRouter(prefix="/profiles", tags=["profiles"])


@router.post("/from-document/{document_id}", response_model=ProfileCreateResponse)
async def create_profile_from_document(document_id: str) -> ProfileCreateResponse:
    parsed = get_parsed_or_404(document_id)
    rows = db.fetch_all("SELECT * FROM reviewed_redactions WHERE document_id=?", [document_id])
    reviewed = [
        enrich_review_context(parsed.text, reviewed_from_row(row).model_dump(mode="json"))
        for row in rows
    ]
    if not reviewed:
        raise HTTPException(status_code=409, detail="Review at least one redaction before generating a profile")

    profile, warnings = await generate_profile(document_id, parsed.text, reviewed)
    db.insert("profiles", profile.model_dump())
    profile_path = resolve_project_path(settings.profile_dir) / f"{profile.id}.json"
    profile_path.write_text(profile.model_dump_json(indent=2), encoding="utf-8")
    return ProfileCreateResponse(profile=profile, warnings=warnings)


def enrich_review_context(document_text: str, review: dict) -> dict:
    exact_text = review.get("exact_text") or ""
    start_char = review.get("start_char")
    end_char = review.get("end_char")

    if start_char is None or end_char is None:
        found = document_text.find(exact_text) if exact_text else -1
        if found >= 0:
            start_char = found
            end_char = found + len(exact_text)
            review["start_char"] = start_char
            review["end_char"] = end_char

    if start_char is not None and end_char is not None:
        context_start = max(0, int(start_char) - 120)
        context_end = min(len(document_text), int(end_char) + 120)
        review["surrounding_context"] = document_text[context_start:context_end]
    return review


@router.get("")
def list_profiles():
    rows = db.fetch_all("SELECT * FROM profiles ORDER BY updated_at DESC")
    return [profile_from_row(row) for row in rows]


@router.get("/{profile_id}")
def get_profile(profile_id: str):
    row = db.fetch_one("SELECT * FROM profiles WHERE id=?", [profile_id])
    if not row:
        raise HTTPException(status_code=404, detail="Profile not found")
    return profile_from_row(row)


@router.post("/{profile_id}/test", response_model=ProfileTestResponse)
def test_profile(profile_id: str, document_id: str) -> ProfileTestResponse:
    profile = get_profile(profile_id).model_dump()
    parsed = get_parsed_or_404(document_id)
    score = score_profile_match(profile, parsed)
    proposed = apply_profile_rules(profile, parsed)
    return ProfileTestResponse(
        profile_id=profile_id,
        document_id=document_id,
        profile_match_score=score,
        proposed_redactions=proposed,
        needs_review=score < 0.85 or any(item.get("confidence", 0) < 0.75 for item in proposed),
        warnings=[] if score >= 0.65 else ["Profile match score is below auto-redaction threshold; review or create a new profile."],
    )
