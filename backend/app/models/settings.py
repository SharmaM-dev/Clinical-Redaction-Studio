from __future__ import annotations

from pydantic import BaseModel


class AppSettings(BaseModel):
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "qwen2.5:7b"
    mode: str = "balanced"
    automatically_review_low_confidence: bool = False
    require_review_for_every_document: bool = True


class OllamaTestResponse(BaseModel):
    ok: bool
    message: str
    models: list[str] = []
