from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path

from app.settings import resolve_project_path, settings


def write_audit_report(
    *,
    document_filename: str,
    profile_used: str | None,
    model_name: str,
    redactions: list[dict],
    reviewed_by_user: bool,
    verification_result: dict,
) -> str:
    categories = sorted({item.get("category", "UNKNOWN") for item in redactions})
    report = {
        "document_filename": document_filename,
        "profile_used": profile_used,
        "date_time": datetime.utcnow().isoformat() + "Z",
        "model_name": model_name,
        "number_of_redactions": len(redactions),
        "categories_redacted": categories,
        "reviewed_by_user": reviewed_by_user,
        "auto_applied": not reviewed_by_user,
        "verification_result": verification_result.get("verification_status"),
        "warnings": verification_result.get("warnings", []),
    }
    path = resolve_project_path(settings.export_dir) / f"audit-{Path(document_filename).stem}-{datetime.utcnow().strftime('%Y%m%d%H%M%S')}.json"
    path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    return str(path)
