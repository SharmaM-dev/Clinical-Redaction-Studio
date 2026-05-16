from __future__ import annotations

import hashlib
import uuid

from app.models.document import ParsedDocument, TextBlock
from app.models.redaction import LlmDetectionResult, RedactionCandidate, RedactionCategory
from app.services.llm_client import LocalLlmClient, load_prompt, validate_detection_payload
from app.services.rule_detector import detect_rule_candidates


MAX_CHARS_PER_CHUNK = 5000


async def detect_phi(parsed: ParsedDocument) -> tuple[list[RedactionCandidate], list[str]]:
    warnings: list[str] = []
    prompt_template = load_prompt("detect_phi.txt")
    llm = LocalLlmClient()
    llm_results: list[LlmDetectionResult] = []

    for chunk, offset in chunk_text(parsed.text):
        prompt = prompt_template.replace("{{DOCUMENT_TEXT}}", chunk)
        payload, llm_warnings = await llm.generate_json(prompt)
        warnings.extend(llm_warnings)
        if not payload:
            continue
        result = validate_detection_payload(payload)
        llm_results.append(result)
        warnings.extend(result.warnings)

    candidates: list[RedactionCandidate] = []
    for result in llm_results:
        for item in result.redactions:
            mapped = map_text_to_document(parsed, item.exact_text)
            candidate = build_candidate(
                document_id=parsed.document.id,
                exact_text=item.exact_text,
                category=item.category.value,
                confidence=item.confidence,
                reason=item.reason,
                source="llm",
                surrounding_context=item.surrounding_context,
                **mapped,
            )
            candidates.append(candidate)

    for hit in detect_rule_candidates(parsed.text):
        mapped = map_text_to_document(parsed, hit.exact_text)
        candidates.append(
            build_candidate(
                document_id=parsed.document.id,
                exact_text=hit.exact_text,
                category=hit.category,
                confidence=hit.confidence,
                reason=hit.reason,
                source="rule",
                surrounding_context=hit.surrounding_context,
                start_char=mapped.get("start_char") or hit.start_char,
                end_char=mapped.get("end_char") or hit.end_char,
                page_number=mapped.get("page_number"),
                bbox=mapped.get("bbox"),
            )
        )

    return merge_candidates(candidates), warnings


def chunk_text(text: str) -> list[tuple[str, int]]:
    if len(text) <= MAX_CHARS_PER_CHUNK:
        return [(text, 0)]
    chunks: list[tuple[str, int]] = []
    start = 0
    while start < len(text):
        end = min(len(text), start + MAX_CHARS_PER_CHUNK)
        if end < len(text):
            break_at = text.rfind("\n\n", start, end)
            if break_at > start + 1000:
                end = break_at
        chunks.append((text[start:end], start))
        start = end
    return chunks


def map_text_to_document(parsed: ParsedDocument, exact_text: str) -> dict:
    if not exact_text:
        return {}
    start = parsed.text.find(exact_text)
    end = start + len(exact_text) if start >= 0 else None
    block_match = find_block_for_text(parsed.blocks, exact_text)
    return {
        "start_char": start if start >= 0 else None,
        "end_char": end,
        "page_number": block_match.page_number if block_match else None,
        "bbox": block_match.bbox if block_match else None,
    }


def find_block_for_text(blocks: list[TextBlock], exact_text: str) -> TextBlock | None:
    lowered = exact_text.lower()
    for block in blocks:
        if lowered in block.text.lower():
            return block
    return None


def build_candidate(
    *,
    document_id: str,
    exact_text: str,
    category: str,
    confidence: float,
    reason: str,
    source: str,
    surrounding_context: str,
    page_number: int | None = None,
    bbox: list[float] | None = None,
    start_char: int | None = None,
    end_char: int | None = None,
) -> RedactionCandidate:
    normalized = " ".join(exact_text.lower().split())
    digest = hashlib.sha1(f"{document_id}:{normalized}:{category}:{page_number}:{start_char}".encode()).hexdigest()[:16]
    return RedactionCandidate(
        id=f"cand_{digest or uuid.uuid4().hex}",
        document_id=document_id,
        exact_text=exact_text,
        normalized_text=normalized,
        category=RedactionCategory(category) if category in RedactionCategory.__members__ else RedactionCategory.UNKNOWN,
        confidence=max(0, min(1, confidence)),
        reason=reason,
        source=source,  # type: ignore[arg-type]
        page_number=page_number,
        bbox=bbox,
        start_char=start_char,
        end_char=end_char,
        surrounding_context=surrounding_context,
    )


def merge_candidates(candidates: list[RedactionCandidate]) -> list[RedactionCandidate]:
    by_key: dict[tuple[str, str, int | None], RedactionCandidate] = {}
    for candidate in candidates:
        key = (candidate.normalized_text, candidate.category.value, candidate.page_number)
        existing = by_key.get(key)
        if not existing or candidate.confidence > existing.confidence:
            by_key[key] = candidate
        elif existing.source != candidate.source:
            existing.reason = f"{existing.reason}; also matched by {candidate.source}"
    return sorted(by_key.values(), key=lambda item: (item.page_number or 9999, item.start_char or 10**9, item.exact_text))
