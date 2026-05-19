from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

import httpx
from pydantic import ValidationError

from app.models.redaction import LlmDetectionResult
from app.services.runtime_settings import load_app_settings
from app.settings import settings


class OllamaClient:
    provider = "ollama"

    def __init__(self, base_url: str | None = None, model: str | None = None) -> None:
        self.base_url = (base_url or settings.ollama_base_url).rstrip("/")
        self.model = model or settings.ollama_model

    async def generate_json(self, prompt: str) -> tuple[dict[str, Any], list[str]]:
        warnings: list[str] = []
        payload = {
            "model": self.model,
            "prompt": f"/no_think\n{prompt}",
            "stream": False,
            "format": "json",
            "think": False,
            "options": {"temperature": 0},
        }
        try:
            async with httpx.AsyncClient(timeout=180) as client:
                response = await client.post(f"{self.base_url}/api/generate", json=payload)
                response.raise_for_status()
                body = response.json()
                raw = body.get("response") or body.get("thinking") or ""
        except Exception as exc:
            return {}, [f"Ollama request failed: {exc}"]

        parsed, repair_warning = parse_json_lenient(raw)
        if repair_warning:
            warnings.append(repair_warning)
        if parsed:
            return parsed, warnings

        repaired, repair_warnings = await self.repair_json(raw)
        warnings.extend(repair_warnings)
        if repaired:
            return repaired, warnings
        return {}, warnings

    async def repair_json(self, raw: str) -> tuple[dict[str, Any], list[str]]:
        if not raw.strip():
            return {}, ["LLM response was empty and could not be repaired locally."]
        repair_prompt = (
            "/no_think\n"
            "Convert this malformed model output into one valid JSON object only. "
            "Do not include markdown or explanation. Preserve fields when possible.\n\n"
            f"{raw}"
        )
        payload = {
            "model": self.model,
            "prompt": repair_prompt,
            "stream": False,
            "format": "json",
            "think": False,
            "options": {"temperature": 0},
        }
        try:
            async with httpx.AsyncClient(timeout=60) as client:
                response = await client.post(f"{self.base_url}/api/generate", json=payload)
                response.raise_for_status()
                body = response.json()
                repaired_raw = body.get("response") or body.get("thinking") or ""
        except Exception as exc:
            return {}, [f"LLM JSON repair pass failed: {exc}"]
        parsed, warning = parse_json_lenient(repaired_raw)
        warnings = ["LLM response was repaired with a local JSON cleanup pass."]
        if warning:
            warnings.append(warning)
        return parsed, warnings

    async def list_models(self) -> tuple[bool, list[str], str]:
        try:
            async with httpx.AsyncClient(timeout=10) as client:
                response = await client.get(f"{self.base_url}/api/tags")
                response.raise_for_status()
            models = [item.get("name", "") for item in response.json().get("models", []) if item.get("name")]
            return True, models, "Connected to Ollama"
        except Exception as exc:
            return False, [], f"Could not connect to Ollama: {exc}"


class LlamaCppClient:
    provider = "llama.cpp"

    def __init__(self, base_url: str | None = None, model: str | None = None) -> None:
        self.base_url = (base_url or settings.llama_cpp_base_url).rstrip("/")
        self.model = model or settings.llama_cpp_model

    async def generate_json(self, prompt: str) -> tuple[dict[str, Any], list[str]]:
        warnings: list[str] = []
        payload = {
            "prompt": (
                "/no_think\n"
                "Return one valid JSON object only. Do not include markdown, analysis, or extra text.\n\n"
                f"{prompt}"
            ),
            "temperature": 0,
            "n_predict": 1024,
            "cache_prompt": True,
            "stop": ["```"],
        }
        if self.model:
            payload["model"] = self.model

        try:
            async with httpx.AsyncClient(timeout=180) as client:
                response = await client.post(f"{self.base_url}/completion", json=payload)
                response.raise_for_status()
                body = response.json()
                raw = body.get("content") or body.get("response") or body.get("text") or ""
        except Exception as exc:
            return {}, [f"Local AI model did not return structured candidates in time, so fast local rule detection was used for this pass. Details: {exc}"]

        parsed, repair_warning = parse_json_lenient(raw)
        if repair_warning:
            warnings.append(repair_warning)
        return parsed, warnings

    async def list_models(self) -> tuple[bool, list[str], str]:
        try:
            async with httpx.AsyncClient(timeout=10) as client:
                response = await client.get(f"{self.base_url}/health")
                if response.status_code == 404:
                    response = await client.get(f"{self.base_url}/")
                response.raise_for_status()
            return True, [self.model] if self.model else [], "Connected to internal llama.cpp runtime"
        except Exception as exc:
            return False, [], f"Could not connect to llama.cpp runtime: {exc}"


class LocalLlmClient:
    def __init__(
        self,
        base_url: str | None = None,
        model: str | None = None,
        provider: str | None = None,
    ) -> None:
        runtime_settings = load_app_settings()
        selected = (provider or runtime_settings.llm_provider).lower()
        if selected in {"llama", "llama.cpp", "llamacpp"}:
            self.client = LlamaCppClient(
                base_url=base_url or runtime_settings.llama_cpp_base_url,
                model=model or runtime_settings.llama_cpp_model,
            )
        else:
            self.client = OllamaClient(
                base_url=base_url or runtime_settings.ollama_base_url,
                model=model or runtime_settings.ollama_model,
            )
        self.provider = self.client.provider

    async def generate_json(self, prompt: str) -> tuple[dict[str, Any], list[str]]:
        return await self.client.generate_json(prompt)

    async def list_models(self) -> tuple[bool, list[str], str]:
        return await self.client.list_models()


def load_prompt(name: str) -> str:
    prompt_path = Path(__file__).resolve().parent.parent / "prompts" / name
    return prompt_path.read_text(encoding="utf-8")


def parse_json_lenient(raw: str) -> tuple[dict[str, Any], str | None]:
    raw = raw.strip()
    if raw.startswith("```"):
        raw = re.sub(r"^```(?:json)?", "", raw, flags=re.IGNORECASE).strip()
        raw = re.sub(r"```$", "", raw).strip()
    try:
        return json.loads(raw), None
    except json.JSONDecodeError:
        pass

    candidate = extract_balanced_json_object(raw)
    if candidate:
        try:
            return json.loads(candidate), "LLM response contained extra text; extracted JSON object locally."
        except json.JSONDecodeError:
            pass
    return {}, "LLM response was not valid JSON and could not be repaired locally."


def extract_balanced_json_object(raw: str) -> str | None:
    start = raw.find("{")
    if start < 0:
        return None
    depth = 0
    in_string = False
    escaped = False
    for index in range(start, len(raw)):
        char = raw[index]
        if in_string:
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == '"':
                in_string = False
            continue
        if char == '"':
            in_string = True
        elif char == "{":
            depth += 1
        elif char == "}":
            depth -= 1
            if depth == 0:
                return raw[start : index + 1]
    return None


def validate_detection_payload(payload: dict[str, Any]) -> LlmDetectionResult:
    if not payload:
        return LlmDetectionResult(redactions=[], warnings=["No valid LLM payload returned."])
    try:
        return LlmDetectionResult.model_validate(payload)
    except ValidationError as exc:
        return LlmDetectionResult(redactions=[], warnings=[f"LLM JSON did not match the detection schema: {exc.errors()[0]['msg']}"])
