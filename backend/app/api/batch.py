from __future__ import annotations

from fastapi import APIRouter

router = APIRouter(prefix="/batch", tags=["batch"])


@router.post("/create")
def create_batch():
    return {"status": "not_implemented", "message": "Batch scaffolding is present; implement after profile export flow is validated."}


@router.post("/{batch_id}/run")
def run_batch(batch_id: str):
    return {"batch_id": batch_id, "status": "not_implemented"}


@router.get("/{batch_id}/status")
def batch_status(batch_id: str):
    return {"batch_id": batch_id, "status": "not_implemented", "files": []}
