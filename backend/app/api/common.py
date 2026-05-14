from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from fastapi import HTTPException

from app.models.document import Document, ParsedDocument
from app.models.profile import RedactionProfile
from app.models.redaction import RedactionCandidate, ReviewedRedaction
from app.storage import db


def document_from_row(row: Any) -> Document:
    data = dict(row)
    data["metadata_json"] = db.json_load(data.get("metadata_json"), {})
    return Document.model_validate(data)


def candidate_from_row(row: Any) -> RedactionCandidate:
    data = dict(row)
    data["bbox"] = db.json_load(data.get("bbox"), None)
    return RedactionCandidate.model_validate(data)


def reviewed_from_row(row: Any) -> ReviewedRedaction:
    data = dict(row)
    data["bbox"] = db.json_load(data.get("bbox"), None)
    return ReviewedRedaction.model_validate(data)


def profile_from_row(row: Any) -> RedactionProfile:
    data = dict(row)
    for field, fallback in [
        ("fingerprint_json", {}),
        ("field_rules_json", []),
        ("layout_rules_json", []),
        ("semantic_rules_json", []),
        ("never_redact_json", []),
    ]:
        data[field] = db.json_load(data.get(field), fallback)
    return RedactionProfile.model_validate(data)


def get_document_or_404(document_id: str) -> Document:
    row = db.fetch_one("SELECT * FROM documents WHERE id=?", [document_id])
    if not row:
        raise HTTPException(status_code=404, detail="Document not found")
    return document_from_row(row)


def get_parsed_or_404(document_id: str) -> ParsedDocument:
    document = get_document_or_404(document_id)
    if not document.parsed_text_path or not Path(document.parsed_text_path).exists():
        raise HTTPException(status_code=409, detail="Document has not been parsed")
    return ParsedDocument.model_validate_json(Path(document.parsed_text_path).read_text(encoding="utf-8"))
