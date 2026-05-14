from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field


DocumentStatus = Literal["uploaded", "parsing", "analyzing", "ready_for_review", "error", "redacted"]
FileType = Literal["pdf", "docx"]


class TextBlock(BaseModel):
    page_number: int
    text: str
    bbox: list[float] | None = None
    block_index: int


class Page(BaseModel):
    document_id: str
    page_number: int
    text: str
    blocks: list[TextBlock] = []


class Document(BaseModel):
    id: str
    filename: str
    file_type: FileType
    original_path: str
    parsed_text_path: str | None = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    status: DocumentStatus = "uploaded"
    page_count: int = 0
    metadata_json: dict[str, Any] = {}


class ParsedDocument(BaseModel):
    document: Document
    text: str
    pages: list[Page]
    blocks: list[TextBlock]


class UploadResponse(BaseModel):
    document_id: str
    status: DocumentStatus
    filename: str
    file_type: FileType


class DocumentSummary(BaseModel):
    id: str
    filename: str
    file_type: FileType
    status: DocumentStatus
    page_count: int = 0
    created_at: datetime
