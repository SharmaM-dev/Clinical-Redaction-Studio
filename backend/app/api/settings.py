from __future__ import annotations

import json

from fastapi import APIRouter

from app.models.settings import AppSettings, RuntimeTestResponse
from app.services.llm_client import LocalLlmClient
from app.services.runtime_settings import load_app_settings
from app.storage import db

router = APIRouter(prefix="/settings", tags=["settings"])


@router.get("", response_model=AppSettings)
def get_settings() -> AppSettings:
    return load_app_settings()


@router.post("", response_model=AppSettings)
def save_settings(settings: AppSettings) -> AppSettings:
    with db.get_conn() as conn:
        for key, value in settings.model_dump().items():
            conn.execute(
                "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                [key, json.dumps(value)],
            )
    return settings


@router.post("/test-runtime", response_model=RuntimeTestResponse)
async def test_runtime(settings_override: AppSettings | None = None) -> RuntimeTestResponse:
    provider = settings_override.llm_provider if settings_override else None
    base_url = None
    model = None
    if settings_override:
        if settings_override.llm_provider in {"llama.cpp", "llama", "llamacpp"}:
            base_url = settings_override.llama_cpp_base_url
            model = settings_override.llama_cpp_model
        else:
            base_url = settings_override.ollama_base_url
            model = settings_override.ollama_model
    client = LocalLlmClient(
        base_url=base_url,
        model=model,
        provider=provider,
    )
    ok, models, message = await client.list_models()
    return RuntimeTestResponse(ok=ok, message=message, models=models, provider=client.provider)


@router.post("/test-ollama", response_model=RuntimeTestResponse)
async def test_ollama(settings_override: AppSettings | None = None) -> RuntimeTestResponse:
    return await test_runtime(settings_override)
