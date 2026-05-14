from __future__ import annotations

from app.models.document import ParsedDocument
from app.services.profile_matcher import apply_profile_rules, score_profile_match


def propose_batch_redactions(profile: dict, parsed: ParsedDocument) -> tuple[float, list[dict], bool]:
    score = score_profile_match(profile, parsed)
    proposed = apply_profile_rules(profile, parsed)
    needs_review = score < 0.85 or any(item.get("confidence", 0) < 0.75 for item in proposed)
    return score, proposed, needs_review
