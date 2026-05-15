# Phi Shield

Phi Shield is a Mac-first local desktop MVP for assisted clinical document de-identification. It is designed around one reviewed representative document: upload a sample PDF, detect candidate PHI with a local model, review the candidates, generate a reusable redaction profile, export a truly redacted PDF, and verify the export locally.

This is not a cloud app. Do not configure cloud LLM APIs for this project. Clinical document text and PHI should remain on the user’s machine.

## Current MVP Scope

- Tauri 2 + React + TypeScript + Vite desktop shell scaffold.
- FastAPI local backend with SQLite persistence.
- PDF upload and local storage.
- PDF text/block extraction with PyMuPDF, including page numbers and block bounding boxes.
- Local LLM candidate detection using strict JSON prompts.
- Runtime abstraction for the packaged-app direction: bundled llama.cpp/GGUF, with Ollama retained as a development fallback.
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
- For the current development fallback: Ollama running locally at `http://localhost:11434` and a local model installed, for example:

```bash
ollama pull qwen3.5:4b
ollama serve
```

Tauri desktop packaging also requires Rust. The web frontend can run without Rust via Vite.

## Packaged Mac App Direction

The commercial product target is not an Ollama-dependent developer setup. The app should ship as a normal macOS application:

- Tauri/React frontend packaged in `Phi Shield.app`.
- Tauri Rust core manages app startup, app data paths, model discovery, and sidecar processes.
- llama.cpp runs as an internal app sidecar with Metal acceleration on Apple Silicon.
- GGUF models live in the app support directory, not in the repo:
  `~/Library/Application Support/Phi Shield/Models/`
- Profiles, working files, and SQLite should also move to Application Support for packaged builds.

Current implementation status:

- The backend can use either `ollama` or `llama.cpp` via saved runtime settings.
- The Tauri core can create app support folders, list local `.gguf` models, start the packaged backend sidecar, and return the app-managed backend URL to React.
- The Tauri core can start/stop an internal `llama-server` sidecar on `127.0.0.1:18766` with the selected GGUF model.
- The Python backend can be packaged as `clinical-redaction-backend-*` and bundled as a Tauri sidecar.
- The next packaging step is replacing Ollama fallback usage in development with the bundled llama.cpp sidecar by default.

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

## Build the Mac App Shell

Install Rust if `cargo --version` fails:

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
```

Restart the terminal, then from the project root:

```bash
npm run build:backend-sidecar
npm run build:llama-sidecar
npm run tauri:dev
```

`npm run build:llama-sidecar` builds `llama-server` from llama.cpp with Metal enabled and copies it to the Tauri sidecar binaries folder. If it reports that `cmake` is missing, install it with `brew install cmake` and run the command again.

In Tauri mode, the React app asks the native shell to start the backend sidecar and uses the returned app-managed URL. The user should open the Tauri window, not the browser URL.

For a distributable app/DMG:

```bash
npm run tauri:build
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
- `POST /settings/test-runtime`
- `POST /settings/test-ollama`

Batch endpoints are present as scaffolding and return `not_implemented` until the profile/export loop is validated.

## Safety Notes

This app provides assisted de-identification and redaction profile generation. It does not guarantee HIPAA, PHIPA, or legal compliance. Human review is required, especially for low-confidence items and documents that do not closely match a reviewed profile.
