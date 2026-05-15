from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, HTTPException

from app.api.common import get_document_or_404, reviewed_from_row
from app.services.audit import write_audit_report
from app.services.docx_redactor import redact_docx
from app.services.pdf_redactor import redact_pdf
from app.services.runtime_settings import selected_model_name
from app.services.verification import verify_exported_document
from app.settings import resolve_project_path, settings
from app.storage import db

router = APIRouter(prefix="/export", tags=["export"])


@router.post("/pdf/{document_id}")
async def export_pdf(document_id: str):
    document = get_document_or_404(document_id)
    if document.file_type != "pdf":
        raise HTTPException(status_code=400, detail="Document is not a PDF")
    return await export_document(document_id)


@router.post("/docx/{document_id}")
async def export_docx(document_id: str):
    document = get_document_or_404(document_id)
    if document.file_type != "docx":
        raise HTTPException(status_code=400, detail="Document is not a DOCX")
    return await export_document(document_id)


async def export_document(document_id: str):
    document = get_document_or_404(document_id)
    rows = db.fetch_all("SELECT * FROM reviewed_redactions WHERE document_id=? AND action != 'keep'", [document_id])
    redactions = [reviewed_from_row(row).model_dump() for row in rows]
    if not redactions:
        raise HTTPException(status_code=409, detail="No accepted reviewed redactions found")

    output_path = resolve_project_path(settings.export_dir) / f"{Path(document.filename).stem}-redacted.{document.file_type}"
    if document.file_type == "pdf":
        applied = redact_pdf(document.original_path, str(output_path), redactions)
    else:
        applied = redact_docx(document.original_path, str(output_path), redactions)

    verification = await verify_exported_document(str(output_path), document.file_type, [item["exact_text"] for item in redactions])
    verification.exported_path = str(output_path)
    verification.redactions_applied = applied
    audit_path = write_audit_report(
        document_filename=document.filename,
        profile_used=None,
        model_name=selected_model_name(),
        redactions=redactions,
        reviewed_by_user=True,
        verification_result=verification.model_dump(),
    )
    verification.audit_report_path = audit_path
    db.update_document(document_id, {"status": "redacted"})
    return verification
