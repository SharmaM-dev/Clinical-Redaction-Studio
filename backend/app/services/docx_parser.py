from __future__ import annotations

from pathlib import Path

from docx import Document as DocxDocument

from app.models.document import Page, TextBlock


def parse_docx(document_id: str, path: str) -> tuple[str, list[Page], list[TextBlock], dict]:
    doc = DocxDocument(path)
    blocks: list[TextBlock] = []
    text_parts: list[str] = []
    for index, paragraph in enumerate(doc.paragraphs):
        text = paragraph.text.strip()
        if not text:
            continue
        text_parts.append(text)
        blocks.append(TextBlock(page_number=1, text=text, bbox=None, block_index=index))

    text = "\n".join(text_parts)
    page = Page(document_id=document_id, page_number=1, text=text, blocks=blocks)
    return text, [page], blocks, {"page_count": 1, "paragraph_count": len(doc.paragraphs)}


def redact_docx(source_path: str, output_path: str, redactions: list[dict]) -> int:
    doc = DocxDocument(source_path)
    applied = 0
    replacements = [(item.get("exact_text", ""), item.get("replacement_text") or "[REDACTED]") for item in redactions]

    for paragraph in doc.paragraphs:
        for exact_text, replacement in replacements:
            if exact_text and exact_text in paragraph.text:
                for run in paragraph.runs:
                    if exact_text in run.text:
                        run.text = run.text.replace(exact_text, replacement)
                        applied += 1
                if exact_text in paragraph.text:
                    paragraph.text = paragraph.text.replace(exact_text, replacement)
                    applied += 1

    Path(output_path).parent.mkdir(parents=True, exist_ok=True)
    doc.save(output_path)
    return applied


def extract_docx_text(path: str) -> str:
    doc = DocxDocument(path)
    return "\n".join(paragraph.text for paragraph in doc.paragraphs)
