from __future__ import annotations

import json

from fastapi import APIRouter

from app.models.settings import AppSettings, OllamaTestResponse
from app.services.llm_client import LocalLlmClient
from app.storage import db

router = APIRouter(prefix="/settings", tags=["settings"])


@router.get("", response_model=AppSettings)
def get_settings() -> AppSettings:
    rows = db.fetch_all("SELECT key, value FROM settings")
    values = {row["key"]: json.loads(row["value"]) for row in rows}
    return AppSettings(**values)


@router.post("", response_model=AppSettings)
def save_settings(settings: AppSettings) -> AppSettings:
    with db.get_conn() as conn:
        for key, value in settings.model_dump().items():
            conn.execute(
                "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                [key, json.dumps(value)],
            )
    return settings


@router.post("/test-ollama", response_model=OllamaTestResponse)
async def test_ollama(settings_override: AppSettings | None = None) -> OllamaTestResponse:
    client = LocalLlmClient(
        base_url=settings_override.ollama_base_url if settings_override else None,
        model=settings_override.ollama_model if settings_override else None,
    )
    ok, models, message = await client.list_models()
    return OllamaTestResponse(ok=ok, message=message, models=models)
