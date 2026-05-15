from __future__ import annotations

from pydantic import BaseModel


class AppSettings(BaseModel):
    llm_provider: str = "ollama"
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "qwen3.5:4b"
    llama_cpp_base_url: str = "http://127.0.0.1:18766"
    llama_cpp_model: str = ""
    model_dir: str = "data/models"
    mode: str = "balanced"
    automatically_review_low_confidence: bool = False
    require_review_for_every_document: bool = True


class RuntimeTestResponse(BaseModel):
    ok: bool
    message: str
    models: list[str] = []
    provider: str = "ollama"


OllamaTestResponse = RuntimeTestResponse
