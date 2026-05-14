from __future__ import annotations

from pathlib import Path

import fitz

from app.models.document import Page, TextBlock


def parse_pdf(document_id: str, path: str) -> tuple[str, list[Page], list[TextBlock], dict]:
    doc = fitz.open(path)
    pages: list[Page] = []
    all_blocks: list[TextBlock] = []
    page_texts: list[str] = []

    for page_index, page in enumerate(doc, start=1):
        page_blocks: list[TextBlock] = []
        raw_blocks = page.get_text("blocks")
        raw_blocks = sorted(raw_blocks, key=lambda block: (block[1], block[0]))
        text_parts: list[str] = []

        for block_index, block in enumerate(raw_blocks):
            x0, y0, x1, y1, text, *_ = block
            clean_text = str(text).strip()
            if not clean_text:
                continue
            text_parts.append(clean_text)
            text_block = TextBlock(
                page_number=page_index,
                text=clean_text,
                bbox=[float(x0), float(y0), float(x1), float(y1)],
                block_index=block_index,
            )
            page_blocks.append(text_block)
            all_blocks.append(text_block)

        page_text = "\n".join(text_parts)
        page_texts.append(page_text)
        pages.append(Page(document_id=document_id, page_number=page_index, text=page_text, blocks=page_blocks))

    metadata = {
        "page_count": doc.page_count,
        "title": doc.metadata.get("title") if doc.metadata else None,
        "author": doc.metadata.get("author") if doc.metadata else None,
    }
    doc.close()
    return "\n\n".join(page_texts), pages, all_blocks, metadata


def redact_pdf(source_path: str, output_path: str, redactions: list[dict]) -> int:
    doc = fitz.open(source_path)
    applied = 0

    for redaction in redactions:
        exact_text = redaction.get("exact_text", "")
        replacement = redaction.get("replacement_text") or "[REDACTED]"
        page_number = redaction.get("page_number")
        bbox = redaction.get("bbox")

        target_pages = []
        if page_number:
            target_pages = [doc[int(page_number) - 1]]
        else:
            target_pages = list(doc)

        for page in target_pages:
            rects = []
            if exact_text:
                rects = page.search_for(exact_text)
            if not rects and bbox and page_number:
                rects = [fitz.Rect(*bbox)]

            for rect in rects:
                page.add_redact_annot(rect, text=replacement, fill=(0, 0, 0), text_color=(1, 1, 1))
                applied += 1

    for page in doc:
        page.apply_redactions(images=fitz.PDF_REDACT_IMAGE_PIXELS)

    Path(output_path).parent.mkdir(parents=True, exist_ok=True)
    doc.save(output_path, garbage=4, deflate=True)
    doc.close()
    return applied


def extract_pdf_text(path: str) -> str:
    doc = fitz.open(path)
    try:
        return "\n".join(page.get_text() for page in doc)
    finally:
        doc.close()
