from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, HTTPException

from app.api.common import get_document_or_404, reviewed_from_row
from app.services.verification import verify_exported_document
from app.settings import resolve_project_path, settings
from app.storage import db

router = APIRouter(prefix="/verify", tags=["verify"])


@router.post("/{document_id}")
async def verify_document(document_id: str):
    document = get_document_or_404(document_id)
    output_path = resolve_project_path(settings.export_dir) / f"{Path(document.filename).stem}-redacted.{document.file_type}"
    if not output_path.exists():
        raise HTTPException(status_code=404, detail="Exported redacted file not found")
    rows = db.fetch_all("SELECT * FROM reviewed_redactions WHERE document_id=? AND action != 'keep'", [document_id])
    expected_removed = [reviewed_from_row(row).exact_text for row in rows]
    result = await verify_exported_document(str(output_path), document.file_type, expected_removed)
    result.exported_path = str(output_path)
    return result
