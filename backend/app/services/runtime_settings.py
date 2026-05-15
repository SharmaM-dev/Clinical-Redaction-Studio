from __future__ import annotations

import json

from app.models.settings import AppSettings
from app.settings import settings
from app.storage import db


def default_app_settings() -> AppSettings:
    return AppSettings(
        llm_provider=settings.llm_provider,
        ollama_base_url=settings.ollama_base_url,
        ollama_model=settings.ollama_model,
        llama_cpp_base_url=settings.llama_cpp_base_url,
        llama_cpp_model=settings.llama_cpp_model,
        model_dir=settings.model_dir,
    )


def load_app_settings() -> AppSettings:
    try:
        rows = db.fetch_all("SELECT key, value FROM settings")
    except Exception:
        return default_app_settings()
    values = {row["key"]: json.loads(row["value"]) for row in rows}
    return default_app_settings().model_copy(update=values)


def selected_model_name(app_settings: AppSettings | None = None) -> str:
    runtime = app_settings or load_app_settings()
    provider = runtime.llm_provider.lower()
    if provider in {"llama", "llama.cpp", "llamacpp"}:
        return runtime.llama_cpp_model or "llama.cpp GGUF model"
    return runtime.ollama_model
