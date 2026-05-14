from __future__ import annotations

import json
import sqlite3
from collections.abc import Iterable
from datetime import datetime
from enum import Enum
from pathlib import Path
from typing import Any

from app.settings import settings


def _adapt(value: Any) -> Any:
    if isinstance(value, (dict, list)):
        return json.dumps(value)
    if isinstance(value, datetime):
        return value.isoformat()
    if isinstance(value, Enum):
        return value.value
    return value


def get_conn() -> sqlite3.Connection:
    Path(settings.db_path).parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(settings.db_path)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS documents (
                id TEXT PRIMARY KEY,
                filename TEXT NOT NULL,
                file_type TEXT NOT NULL,
                original_path TEXT NOT NULL,
                parsed_text_path TEXT,
                created_at TEXT NOT NULL,
                status TEXT NOT NULL,
                page_count INTEGER DEFAULT 0,
                metadata_json TEXT DEFAULT '{}'
            );

            CREATE TABLE IF NOT EXISTS redaction_candidates (
                id TEXT PRIMARY KEY,
                document_id TEXT NOT NULL,
                exact_text TEXT NOT NULL,
                normalized_text TEXT NOT NULL,
                category TEXT NOT NULL,
                confidence REAL NOT NULL,
                reason TEXT DEFAULT '',
                source TEXT NOT NULL,
                page_number INTEGER,
                bbox TEXT,
                start_char INTEGER,
                end_char INTEGER,
                surrounding_context TEXT DEFAULT '',
                status TEXT NOT NULL,
                replacement_text TEXT DEFAULT '[REDACTED]',
                created_at TEXT NOT NULL,
                FOREIGN KEY(document_id) REFERENCES documents(id)
            );

            CREATE TABLE IF NOT EXISTS reviewed_redactions (
                id TEXT PRIMARY KEY,
                document_id TEXT NOT NULL,
                exact_text TEXT NOT NULL,
                category TEXT NOT NULL,
                page_number INTEGER,
                bbox TEXT,
                start_char INTEGER,
                end_char INTEGER,
                action TEXT NOT NULL,
                replacement_text TEXT DEFAULT '[REDACTED]',
                reviewer_note TEXT DEFAULT '',
                created_at TEXT NOT NULL,
                FOREIGN KEY(document_id) REFERENCES documents(id)
            );

            CREATE TABLE IF NOT EXISTS profiles (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                document_type TEXT NOT NULL,
                created_from_document_id TEXT NOT NULL,
                fingerprint_json TEXT DEFAULT '{}',
                field_rules_json TEXT DEFAULT '[]',
                layout_rules_json TEXT DEFAULT '[]',
                semantic_rules_json TEXT DEFAULT '[]',
                never_redact_json TEXT DEFAULT '[]',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            """
        )


def insert(table: str, values: dict[str, Any]) -> None:
    columns = ", ".join(values.keys())
    placeholders = ", ".join("?" for _ in values)
    with get_conn() as conn:
        conn.execute(
            f"INSERT INTO {table} ({columns}) VALUES ({placeholders})",
            [_adapt(v) for v in values.values()],
        )


def upsert_candidate(values: dict[str, Any]) -> None:
    columns = list(values.keys())
    assignments = ", ".join(f"{column}=excluded.{column}" for column in columns if column != "id")
    placeholders = ", ".join("?" for _ in columns)
    with get_conn() as conn:
        conn.execute(
            f"""
            INSERT INTO redaction_candidates ({", ".join(columns)})
            VALUES ({placeholders})
            ON CONFLICT(id) DO UPDATE SET {assignments}
            """,
            [_adapt(values[column]) for column in columns],
        )


def update_document(document_id: str, values: dict[str, Any]) -> None:
    assignments = ", ".join(f"{key}=?" for key in values)
    with get_conn() as conn:
        conn.execute(
            f"UPDATE documents SET {assignments} WHERE id=?",
            [_adapt(value) for value in values.values()] + [document_id],
        )


def fetch_one(query: str, params: Iterable[Any] = ()) -> sqlite3.Row | None:
    with get_conn() as conn:
        return conn.execute(query, list(params)).fetchone()


def fetch_all(query: str, params: Iterable[Any] = ()) -> list[sqlite3.Row]:
    with get_conn() as conn:
        return conn.execute(query, list(params)).fetchall()


def row_to_dict(row: sqlite3.Row | None) -> dict[str, Any] | None:
    if row is None:
        return None
    return dict(row)


def json_load(value: Any, fallback: Any) -> Any:
    if value in (None, ""):
        return fallback
    if isinstance(value, (dict, list)):
        return value
    try:
        return json.loads(value)
    except json.JSONDecodeError:
        return fallback
