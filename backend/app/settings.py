from __future__ import annotations

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

PROJECT_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    llm_provider: str = "ollama"
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "qwen3.5:4b"
    llama_cpp_base_url: str = "http://127.0.0.1:18766"
    llama_cpp_model: str = ""
    model_dir: str = "data/models"
    database_url: str = "sqlite:///data/app.db"
    upload_dir: str = "data/uploads"
    export_dir: str = "data/exports"
    profile_dir: str = "data/profiles"

    model_config = SettingsConfigDict(env_file=PROJECT_ROOT / ".env", env_file_encoding="utf-8")

    @property
    def db_path(self) -> Path:
        if self.database_url.startswith("sqlite:///"):
            return resolve_project_path(self.database_url.removeprefix("sqlite:///"))
        return resolve_project_path("data/app.db")


settings = Settings()


def ensure_data_dirs() -> None:
    for path in [settings.upload_dir, settings.export_dir, settings.profile_dir, settings.model_dir, settings.db_path.parent]:
        resolve_project_path(path).mkdir(parents=True, exist_ok=True)


def resolve_project_path(path: str | Path) -> Path:
    candidate = Path(path)
    return candidate if candidate.is_absolute() else PROJECT_ROOT / candidate
