from __future__ import annotations

import json
from pathlib import Path

from app.models.document import ParsedDocument
from app.services.docx_parser import parse_docx
from app.services.pdf_parser import parse_pdf


def parse_document(document: dict, parsed_path: str) -> ParsedDocument:
    if document["file_type"] == "pdf":
        text, pages, blocks, metadata = parse_pdf(document["id"], document["original_path"])
    elif document["file_type"] == "docx":
        text, pages, blocks, metadata = parse_docx(document["id"], document["original_path"])
    else:
        raise ValueError(f"Unsupported file type: {document['file_type']}")

    document_model = {
        **document,
        "parsed_text_path": parsed_path,
        "page_count": metadata.get("page_count", len(pages)),
        "metadata_json": {**document.get("metadata_json", {}), **metadata},
        "status": "ready_for_review",
    }
    parsed = ParsedDocument(document=document_model, text=text, pages=pages, blocks=blocks)

    Path(parsed_path).parent.mkdir(parents=True, exist_ok=True)
    Path(parsed_path).write_text(parsed.model_dump_json(indent=2), encoding="utf-8")
    return parsed


def load_parsed_document(parsed_path: str) -> ParsedDocument:
    return ParsedDocument.model_validate(json.loads(Path(parsed_path).read_text(encoding="utf-8")))
