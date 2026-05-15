from __future__ import annotations

import json
import re
import uuid
from datetime import datetime

from app.models.profile import RedactionProfile
from app.services.llm_client import LocalLlmClient, load_prompt, parse_json_lenient


async def generate_profile(document_id: str, document_text: str, reviewed_redactions: list[dict]) -> tuple[RedactionProfile, list[str]]:
    warnings: list[str] = []
    prompt = (
        load_prompt("generate_profile.txt")
        .replace("{{DOCUMENT_TEXT}}", document_text[:20000])
        .replace("{{REVIEWED_REDACTIONS}}", json.dumps(reviewed_redactions, indent=2, default=str))
    )
    payload, llm_warnings = await LocalLlmClient().generate_json(prompt)
    warnings.extend(llm_warnings)

    if not payload:
        payload = heuristic_profile(document_text, reviewed_redactions)
        warnings.append("Generated profile with local heuristics because the local LLM did not return valid JSON.")

    now = datetime.utcnow()
    profile = RedactionProfile(
        id=f"prof_{uuid.uuid4().hex[:12]}",
        name=payload.get("profile_name") or "Phi Shield Redaction Profile",
        document_type=payload.get("document_type") or "Clinical document",
        created_from_document_id=document_id,
        fingerprint_json=payload.get("fingerprint") or {},
        field_rules_json=payload.get("field_rules") or [],
        layout_rules_json=payload.get("layout_rules") or [],
        semantic_rules_json=payload.get("semantic_rules") or [],
        never_redact_json=payload.get("never_redact") or [],
        created_at=now,
        updated_at=now,
    )
    return profile, warnings


def heuristic_profile(document_text: str, reviewed_redactions: list[dict]) -> dict:
    headings = [line.strip() for line in document_text.splitlines() if line.strip() and len(line.strip()) < 80][:12]
    field_rules = []
    for item in reviewed_redactions:
        context = item.get("surrounding_context") or ""
        exact_text = item.get("exact_text") or ""
        if not context and exact_text:
            context = context_for_text(document_text, exact_text)
        label = infer_label(context, exact_text)
        if label:
            field_rules.append(
                {
                    "label": label,
                    "action": "redact_value_after_label",
                    "category": item.get("category", "UNKNOWN"),
                    "confidence": 0.85,
                }
            )

    categories = sorted({item.get("category", "UNKNOWN") for item in reviewed_redactions})
    return {
        "profile_name": "Phi Shield Redaction Profile",
        "document_type": "Clinical document",
        "fingerprint": {"headings": headings, "common_labels": [], "layout_description": "Learned from reviewed sample."},
        "field_rules": dedupe_rules(field_rules),
        "layout_rules": [],
        "semantic_rules": [
            {
                "instruction": f"Identify {category} values similar to the reviewed sample.",
                "category": category,
                "action": "redact",
                "requires_llm_check": True,
            }
            for category in categories
        ],
        "never_redact": ["diagnoses", "medications", "lab values", "procedures"],
        "uncertainty_rules": [{"condition": "confidence < 0.75", "action": "send_to_review"}],
    }


def infer_label(context: str, exact_text: str) -> str | None:
    if not context or not exact_text or exact_text not in context:
        return None
    before = context.split(exact_text, 1)[0][-80:]
    match = re.search(r"([A-Za-z][A-Za-z /#.-]{1,40})[:#]\s*$", before)
    return match.group(1).strip() if match else None


def context_for_text(document_text: str, exact_text: str) -> str:
    start = document_text.find(exact_text)
    if start < 0:
        return ""
    end = start + len(exact_text)
    return document_text[max(0, start - 120) : min(len(document_text), end + 120)]


def dedupe_rules(rules: list[dict]) -> list[dict]:
    seen: set[tuple[str, str]] = set()
    result: list[dict] = []
    for rule in rules:
        key = (rule.get("label", "").lower(), rule.get("category", ""))
        if key in seen:
            continue
        seen.add(key)
        result.append(rule)
    return result
