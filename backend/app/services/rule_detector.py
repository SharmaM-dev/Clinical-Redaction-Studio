from __future__ import annotations

import re
from dataclasses import dataclass


@dataclass(frozen=True)
class RuleHit:
    exact_text: str
    category: str
    confidence: float
    reason: str
    start_char: int
    end_char: int
    surrounding_context: str


RULES: list[tuple[str, str, float, str]] = [
    (r"\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b", "EMAIL", 0.98, "Email address pattern"),
    (r"\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b", "PHONE", 0.92, "Phone number pattern"),
    (r"\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}[/-]\d{1,2}[/-]\d{1,2})\b", "DATE", 0.82, "Date pattern"),
    (r"\b(?:MRN|Medical Record(?: Number)?|Chart(?: No\.?)?)[:#\s]+([A-Z0-9-]{4,})\b", "MEDICAL_RECORD_NUMBER", 0.94, "Medical record number label"),
    (r"\b(?:Account(?: Number)?|Acct)[:#\s]+([A-Z0-9-]{4,})\b", "ACCOUNT_NUMBER", 0.9, "Account number label"),
    (r"\b(?:DOB|Date of Birth)[:#\s]+([A-Za-z0-9, /-]{4,30})", "DATE_OF_BIRTH", 0.92, "Date of birth label"),
    (r"\bhttps?://[^\s)]+", "URL", 0.98, "URL pattern"),
    (r"\b(?:\d{1,3}\.){3}\d{1,3}\b", "IP_ADDRESS", 0.9, "IP address pattern"),
]


def detect_rule_candidates(text: str) -> list[RuleHit]:
    hits: list[RuleHit] = []
    for pattern, category, confidence, reason in RULES:
        for match in re.finditer(pattern, text, flags=re.IGNORECASE):
            exact_text = match.group(1) if match.lastindex else match.group(0)
            start, end = match.span(1) if match.lastindex else match.span(0)
            context = text[max(0, start - 80) : min(len(text), end + 80)]
            hits.append(
                RuleHit(
                    exact_text=exact_text.strip(),
                    category=category,
                    confidence=confidence,
                    reason=reason,
                    start_char=start,
                    end_char=end,
                    surrounding_context=context.strip(),
                )
            )
    return hits
