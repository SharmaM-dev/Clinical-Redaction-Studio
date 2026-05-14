from __future__ import annotations

import re
from typing import Any

from app.models.document import ParsedDocument


def score_profile_match(profile: dict[str, Any], parsed: ParsedDocument) -> float:
    fingerprint = profile.get("fingerprint_json") or {}
    headings = [str(item).lower() for item in fingerprint.get("headings", [])]
    labels = [str(rule.get("label", "")).lower() for rule in profile.get("field_rules_json", [])]
    text = parsed.text.lower()

    signals = headings + labels
    if not signals:
        return 0.5
    matches = sum(1 for signal in signals if signal and signal in text)
    return round(min(1.0, matches / max(1, len(signals))), 2)


def apply_profile_rules(profile: dict[str, Any], parsed: ParsedDocument) -> list[dict[str, Any]]:
    proposed: list[dict[str, Any]] = []
    for rule in profile.get("field_rules_json") or []:
        label = rule.get("label")
        if not label:
            continue
        pattern = re.compile(rf"({re.escape(label)}\s*[:#]\s*)([^\n\r]+)", re.IGNORECASE)
        for match in pattern.finditer(parsed.text):
            value = match.group(2).strip()
            if not value:
                continue
            proposed.append(
                {
                    "exact_text": value,
                    "category": rule.get("category", "UNKNOWN"),
                    "confidence": rule.get("confidence", 0.8),
                    "reason": f"Matched profile field rule for {label}",
                    "source": "profile",
                    "start_char": match.start(2),
                    "end_char": match.end(2),
                    "replacement_text": "[REDACTED]",
                }
            )
    return proposed
