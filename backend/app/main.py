from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import batch, documents, export, profiles, redactions, settings as settings_api, verify
from app.settings import ensure_data_dirs
from app.storage.db import init_db

app = FastAPI(
    title="Phi Shield API",
    description="Local-only assisted clinical document de-identification API.",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:1420",
        "http://127.0.0.1:1420",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://tauri.localhost",
        "https://tauri.localhost",
        "tauri://localhost",
        "null",
    ],
    allow_origin_regex=r"^(https?|tauri)://(localhost|127\.0\.0\.1|tauri\.localhost)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def startup() -> None:
    ensure_data_dirs()
    init_db()


@app.get("/health")
def health():
    return {"ok": True, "local_only": True}


app.include_router(documents.router)
app.include_router(redactions.router)
app.include_router(profiles.router)
app.include_router(batch.router)
app.include_router(export.router)
app.include_router(verify.router)
app.include_router(settings_api.router)
