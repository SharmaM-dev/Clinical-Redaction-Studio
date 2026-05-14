from __future__ import annotations

import uuid
from datetime import datetime

from fastapi import APIRouter

from app.api.common import candidate_from_row, get_document_or_404, reviewed_from_row
from app.models.redaction import ReviewRequest
from app.storage import db

router = APIRouter(prefix="/documents", tags=["redactions"])


@router.post("/{document_id}/review")
def save_review(document_id: str, request: ReviewRequest):
    get_document_or_404(document_id)
    saved = []

    with db.get_conn() as conn:
        conn.execute("DELETE FROM reviewed_redactions WHERE document_id=?", [document_id])

    for review in request.reviews:
        if review.candidate_id:
            candidate_row = db.fetch_one("SELECT * FROM redaction_candidates WHERE id=? AND document_id=?", [review.candidate_id, document_id])
            if not candidate_row:
                continue
            candidate = candidate_from_row(candidate_row)
            db.upsert_candidate(
                {
                    **candidate.model_dump(),
                    "status": review.status,
                    "exact_text": review.exact_text,
                    "normalized_text": " ".join(review.exact_text.lower().split()),
                    "category": review.category.value,
                    "replacement_text": review.replacement_text,
                    "bbox": review.bbox,
                    "page_number": review.page_number,
                    "start_char": review.start_char,
                    "end_char": review.end_char,
                }
            )

        if review.status in {"accepted", "edited"} and review.action != "keep":
            reviewed_id = f"rev_{uuid.uuid4().hex[:12]}"
            values = {
                "id": reviewed_id,
                "document_id": document_id,
                "exact_text": review.exact_text,
                "category": review.category.value,
                "page_number": review.page_number,
                "bbox": review.bbox,
                "start_char": review.start_char,
                "end_char": review.end_char,
                "action": review.action,
                "replacement_text": review.replacement_text,
                "reviewer_note": review.reviewer_note,
                "created_at": datetime.utcnow().isoformat(),
            }
            db.insert("reviewed_redactions", values)
            saved.append(values)

    rows = db.fetch_all("SELECT * FROM reviewed_redactions WHERE document_id=? ORDER BY created_at", [document_id])
    return {"reviewed_redactions": [reviewed_from_row(row) for row in rows], "saved_count": len(saved)}
