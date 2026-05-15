from __future__ import annotations

import shutil
import uuid
from datetime import datetime
from pathlib import Path

import fitz
from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi.responses import FileResponse, Response

from app.api.common import candidate_from_row, get_document_or_404
from app.models.document import DocumentSummary, UploadResponse
from app.models.redaction import AnalyzeResponse, ReviewRequest
from app.services.document_parser import load_parsed_document, parse_document
from app.services.llm_detector import detect_phi
from app.settings import resolve_project_path, settings
from app.storage import db

router = APIRouter(prefix="/documents", tags=["documents"])


@router.post("/upload", response_model=UploadResponse)
async def upload_document(file: UploadFile = File(...)) -> UploadResponse:
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in {".pdf", ".docx"}:
        raise HTTPException(status_code=400, detail="Only PDF and DOCX files are supported")

    document_id = f"doc_{uuid.uuid4().hex[:12]}"
    file_type = "pdf" if suffix == ".pdf" else "docx"
    safe_name = Path(file.filename or f"{document_id}{suffix}").name
    local_path = resolve_project_path(settings.upload_dir) / f"{document_id}-{safe_name}"
    local_path.parent.mkdir(parents=True, exist_ok=True)

    with local_path.open("wb") as out:
        shutil.copyfileobj(file.file, out)

    created_at = datetime.utcnow().isoformat()
    db.insert(
        "documents",
        {
            "id": document_id,
            "filename": safe_name,
            "file_type": file_type,
            "original_path": str(local_path),
            "parsed_text_path": None,
            "created_at": created_at,
            "status": "uploaded",
            "page_count": 0,
            "metadata_json": {},
        },
    )
    return UploadResponse(document_id=document_id, status="uploaded", filename=safe_name, file_type=file_type)


@router.get("", response_model=list[DocumentSummary])
def list_documents() -> list[DocumentSummary]:
    rows = db.fetch_all("SELECT id, filename, file_type, status, page_count, created_at FROM documents ORDER BY created_at DESC")
    return [DocumentSummary.model_validate(dict(row)) for row in rows]


@router.get("/{document_id}")
def get_document(document_id: str):
    document = get_document_or_404(document_id)
    parsed = None
    if document.parsed_text_path and Path(document.parsed_text_path).exists():
        parsed = load_parsed_document(document.parsed_text_path)
    return {"document": document, "parsed": parsed}


@router.get("/{document_id}/file")
def get_document_file(document_id: str):
    document = get_document_or_404(document_id)
    return FileResponse(document.original_path, media_type="application/pdf" if document.file_type == "pdf" else None)


@router.get("/{document_id}/pages/{page_number}.png")
def get_pdf_page_image(document_id: str, page_number: int, zoom: float = 1.75):
    document = get_document_or_404(document_id)
    if document.file_type != "pdf":
        raise HTTPException(status_code=400, detail="Page image preview is only available for PDFs")
    doc = fitz.open(document.original_path)
    try:
        if page_number < 1 or page_number > doc.page_count:
            raise HTTPException(status_code=404, detail="Page not found")
        page = doc[page_number - 1]
        matrix = fitz.Matrix(max(0.5, min(3.0, zoom)), max(0.5, min(3.0, zoom)))
        pixmap = page.get_pixmap(matrix=matrix, alpha=False)
        return Response(content=pixmap.tobytes("png"), media_type="image/png")
    finally:
        doc.close()


@router.post("/{document_id}/redaction-preview")
def get_redaction_preview(document_id: str, request: ReviewRequest):
    document = get_document_or_404(document_id)
    if document.file_type != "pdf":
        raise HTTPException(status_code=400, detail="Redaction preview is only available for PDFs")

    doc = fitz.open(document.original_path)
    try:
        pages = [
            {
                "page_number": index + 1,
                "width": float(page.rect.width),
                "height": float(page.rect.height),
                "image_url": f"/documents/{document_id}/pages/{index + 1}.png",
            }
            for index, page in enumerate(doc)
        ]
        redactions = []
        unmatched = []

        for review in request.reviews:
            if review.status not in {"accepted", "edited"} or review.action == "keep":
                continue
            exact_text = review.exact_text.strip()
            target_pages = [review.page_number] if review.page_number else list(range(1, doc.page_count + 1))
            found = False

            for target_page_number in target_pages:
                if target_page_number is None or target_page_number < 1 or target_page_number > doc.page_count:
                    continue
                page = doc[target_page_number - 1]
                rects = page.search_for(exact_text) if exact_text else []
                if not rects and review.bbox and review.page_number == target_page_number:
                    rects = [fitz.Rect(*review.bbox)]

                for rect in rects:
                    found = True
                    redactions.append(
                        {
                            "candidate_id": review.candidate_id,
                            "exact_text": review.exact_text,
                            "category": review.category.value,
                            "page_number": target_page_number,
                            "rect": [float(rect.x0), float(rect.y0), float(rect.x1), float(rect.y1)],
                            "replacement_text": review.replacement_text,
                        }
                    )

            if not found:
                unmatched.append(
                    {
                        "candidate_id": review.candidate_id,
                        "exact_text": review.exact_text,
                        "category": review.category.value,
                        "page_number": review.page_number,
                    }
                )

        return {"document_id": document_id, "pages": pages, "redactions": redactions, "unmatched": unmatched}
    finally:
        doc.close()


@router.post("/{document_id}/parse")
def parse_document_endpoint(document_id: str):
    document = get_document_or_404(document_id)
    db.update_document(document_id, {"status": "parsing"})
    parsed_path = str(resolve_project_path(settings.upload_dir) / f"{document_id}.parsed.json")
    try:
        parsed = parse_document(document.model_dump(), parsed_path)
    except Exception as exc:
        db.update_document(document_id, {"status": "error", "metadata_json": {"error": str(exc)}})
        raise HTTPException(status_code=500, detail=f"Could not parse document: {exc}") from exc

    db.update_document(
        document_id,
        {
            "parsed_text_path": parsed_path,
            "page_count": parsed.document.page_count,
            "metadata_json": parsed.document.metadata_json,
            "status": "ready_for_review",
        },
    )
    return parsed


@router.post("/{document_id}/analyze", response_model=AnalyzeResponse)
async def analyze_document(document_id: str) -> AnalyzeResponse:
    document = get_document_or_404(document_id)
    try:
        parsed = load_parsed_document(document.parsed_text_path) if document.parsed_text_path else parse_document_endpoint(document_id)
        if not hasattr(parsed, "text"):
            parsed = load_parsed_document(get_document_or_404(document_id).parsed_text_path or "")

        db.update_document(document_id, {"status": "analyzing"})
        candidates, warnings = await detect_phi(parsed)
        for candidate in candidates:
            db.upsert_candidate(candidate.model_dump())
        db.update_document(document_id, {"status": "ready_for_review"})
        return AnalyzeResponse(document_id=document_id, candidates=candidates, warnings=warnings)
    except HTTPException:
        raise
    except Exception as exc:
        db.update_document(document_id, {"status": "error", "metadata_json": {"error": str(exc)}})
        raise HTTPException(status_code=500, detail=f"Could not analyze document: {exc}") from exc


@router.get("/{document_id}/candidates")
def list_candidates(document_id: str):
    get_document_or_404(document_id)
    rows = db.fetch_all("SELECT * FROM redaction_candidates WHERE document_id=? ORDER BY page_number, start_char", [document_id])
    return [candidate_from_row(row) for row in rows]
