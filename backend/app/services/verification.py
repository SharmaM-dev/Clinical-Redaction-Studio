from __future__ import annotations

from app.models.redaction import VerificationIssue, VerificationResult
from app.services.docx_parser import extract_docx_text
from app.services.llm_client import LocalLlmClient, load_prompt
from app.services.pdf_parser import extract_pdf_text
from app.services.rule_detector import detect_rule_candidates


async def verify_exported_document(path: str, file_type: str, expected_removed: list[str]) -> VerificationResult:
    text = extract_pdf_text(path) if file_type == "pdf" else extract_docx_text(path)
    issues: list[VerificationIssue] = []
    warnings: list[str] = []
    expected_failures = 0

    for value in expected_removed:
        if value and value in text:
            expected_failures += 1
            issues.append(
                VerificationIssue(
                    exact_text=value,
                    category="UNKNOWN",
                    confidence=1.0,
                    reason="Reviewed redaction text is still extractable from exported file.",
                    surrounding_context="",
                )
            )

    for hit in detect_rule_candidates(text):
        if is_ignored_verification_text(hit.exact_text):
            continue
        issues.append(
            VerificationIssue(
                exact_text=hit.exact_text,
                category=hit.category,
                confidence=hit.confidence,
                reason=f"Rule verification: {hit.reason}",
                surrounding_context=hit.surrounding_context,
            )
        )

    if len(text) < 20000:
        prompt = load_prompt("verify_phi.txt").replace("{{DOCUMENT_TEXT}}", text)
        payload, llm_warnings = await LocalLlmClient().generate_json(prompt)
        warnings.extend(llm_warnings)
        for item in payload.get("possible_remaining_phi", []) if payload else []:
            issue = VerificationIssue.model_validate(item)
            if not is_ignored_verification_text(issue.exact_text):
                issues.append(issue)

    issues = dedupe_issues(issues)
    status = "pass"
    if expected_failures:
        status = "fail"
    elif issues:
        status = "warning"
    return VerificationResult(possible_remaining_phi=issues, verification_status=status, warnings=warnings)


def is_ignored_verification_text(value: str) -> bool:
    normalized = " ".join(value.strip().lower().split())
    return normalized in {"", "[redacted]", "redacted", "████", "n/a"}


def dedupe_issues(issues: list[VerificationIssue]) -> list[VerificationIssue]:
    by_key: dict[tuple[str, str], VerificationIssue] = {}
    for issue in issues:
        key = (issue.exact_text.lower(), issue.category.lower())
        existing = by_key.get(key)
        if not existing or issue.confidence > existing.confidence:
            by_key[key] = issue
    return list(by_key.values())
