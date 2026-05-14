# Clinical Redaction Studio

Clinical Redaction Studio is a Mac-first local desktop MVP for assisted clinical document de-identification. It is designed around one reviewed representative document: upload a sample PDF, detect candidate PHI with a local Ollama model, review the candidates, generate a reusable redaction profile, export a truly redacted PDF, and verify the export locally.

This is not a cloud app. Do not configure cloud LLM APIs for this project. Clinical document text and PHI should remain on the user’s machine.

## Current MVP Scope

- Tauri 2 + React + TypeScript + Vite desktop shell scaffold.
- FastAPI local backend with SQLite persistence.
- PDF upload and local storage.
- PDF text/block extraction with PyMuPDF, including page numbers and block bounding boxes.
- Local Ollama candidate detection using strict JSON prompts.
- Rule-based fallback detectors for email, phone, dates, MRN/account labels, URL, and IP address.
- Candidate review UI: accept, reject, edit exact span, and change category.
- Reviewed redactions saved to SQLite.
- Redaction profile generation from reviewed redactions.
- PDF export using real PDF redaction annotations, not black boxes.
- Export verification by re-extracting text and scanning for possible remaining PHI.
- JSON audit report written to `data/exports`.

DOCX and batch workflows are scaffolded, with PDF prioritized for the MVP.

## Requirements

- macOS, Apple Silicon recommended.
- Node.js 20+.
- Python 3.11+.
- Ollama running locally at `http://localhost:11434`.
- A local model installed, for example:

```bash
ollama pull qwen2.5:7b
ollama serve
```

Tauri desktop packaging also requires Rust. The web frontend can run without Rust via Vite.

## Setup

From this directory:

```bash
cp .env.example .env
npm install
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
```

If your machine has `python3.11`, use that instead of `python3.12`.

## Run

Start the backend:

```bash
cd backend
source ../.venv/bin/activate
uvicorn app.main:app --reload
```

Start the frontend:

```bash
npm run dev
```

Open [http://127.0.0.1:1420](http://127.0.0.1:1420).

Run the Tauri shell after installing Rust:

```bash
npm run tauri:dev
```

## Workflow

1. Open Upload Sample.
2. Drop one representative PDF.
3. Click Analyze with Local LLM.
4. Review candidate redactions.
5. Accept, reject, edit text, or change categories.
6. Save review.
7. Create a redaction profile.
8. Export a redacted PDF.
9. Review the verification report and audit JSON.

## API

The backend exposes:

- `POST /documents/upload`
- `GET /documents/{document_id}`
- `POST /documents/{document_id}/parse`
- `POST /documents/{document_id}/analyze`
- `GET /documents/{document_id}/candidates`
- `POST /documents/{document_id}/review`
- `POST /profiles/from-document/{document_id}`
- `GET /profiles`
- `GET /profiles/{profile_id}`
- `POST /profiles/{profile_id}/test`
- `POST /export/pdf/{document_id}`
- `POST /export/docx/{document_id}`
- `POST /verify/{document_id}`
- `GET /settings`
- `POST /settings`
- `POST /settings/test-ollama`

Batch endpoints are present as scaffolding and return `not_implemented` until the profile/export loop is validated.

## Safety Notes

This app provides assisted de-identification and redaction profile generation. It does not guarantee HIPAA, PHIPA, or legal compliance. Human review is required, especially for low-confidence items and documents that do not closely match a reviewed profile.
