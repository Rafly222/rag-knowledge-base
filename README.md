# RAG Knowledge Base

[![CI](https://github.com/Rafly222/rag-knowledge-base/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Rafly222/rag-knowledge-base/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-API-009688?logo=fastapi&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=next.js&logoColor=white)
![PostgreSQL + pgvector](https://img.shields.io/badge/PostgreSQL-pgvector-4169E1?logo=postgresql&logoColor=white)
![Gemini API](https://img.shields.io/badge/AI-Gemini%20API-8E75B2?logo=googlegemini&logoColor=white)

A full-stack document assistant that turns your PDFs, Markdown, and text files into a searchable knowledge base. Ask questions in natural language and get answers grounded in your indexed sources, with citations back to the matching document chunks.

## Features

- **Upload and index documents:** Add PDF, Markdown, and TXT files up to 10 MB. PDFs are converted to Markdown with table-aware `pymupdf4llm` parsing, with a `pypdf` text-extraction fallback. Text is split into overlapping chunks and embedded for search.
- **Manage your library:** Track upload progress and processing, indexed, or failed status; review chunk counts and errors; delete documents; and search one indexed document or all indexed documents.
- **Ask grounded questions:** Retrieve the most relevant indexed chunks with PostgreSQL `pgvector` cosine similarity, then generate an answer using the retrieved context. The assistant is instructed to say when the documents do not contain an answer.
- **Inspect citations:** Answers render Markdown with `react-markdown` and `remark-gfm`. Expand clickable source citations to see the document name, chunk index, and excerpt.
- **Automated CI:** GitHub Actions runs backend `ruff` and `pytest`, then frontend `eslint`, `tsc --noEmit`, and `next build`.

## Tech stack

| Area | Technologies |
| --- | --- |
| Backend | Python 3.11+, FastAPI, Pydantic v2, SQLAlchemy 2 async, Alembic |
| Frontend | Next.js 16 App Router, React 19, TypeScript, Tailwind CSS |
| Database | PostgreSQL 16 |
| Vector search | `pgvector`, cosine-distance retrieval |
| AI | Gemini API for embeddings and chat (OpenAI providers are also supported) |
| DevOps | Docker Compose, GitHub Actions |
| Testing | `pytest`, Ruff, ESLint, TypeScript compiler, Next.js build |

## RAG architecture

```mermaid
flowchart LR
    subgraph Upload["Document ingestion"]
        A["PDF / Markdown / TXT"] --> B["FastAPI upload and validation"]
        B --> C["Parse text<br/>PDF: pymupdf4llm with pypdf fallback"]
        C --> D["Chunk text<br/>1,000 chars · 150 overlap"]
        D --> E["Gemini embeddings<br/>gemini-embedding-001 · 768 dimensions"]
        E --> F[("PostgreSQL + pgvector<br/>documents and chunks")]
    end

    subgraph Ask["Grounded question answering"]
        G["Question + optional document filter"] --> H["Embed question"]
        H --> I["Cosine similarity search<br/>top 5 indexed chunks by default"]
        F --> I
        I --> J["Grounded chat completion<br/>Gemini · configured model"]
        J --> K["Answer + source citations"]
        K --> L["Next.js UI<br/>Markdown and expandable citations"]
    end
```

The checked-in backend defaults to the Gemini chat model `gemini-2.0-flash`; set `CHAT_MODEL` to choose another model. The local setup below uses the requested `gemini-3.5-flash-lite` as an explicit override. The embedding default is `gemini-embedding-001` with 768 dimensions.

## Repository layout

```text
.
├── backend/
│   ├── app/
│   │   ├── api/            # Document and chat routes
│   │   ├── core/           # Settings
│   │   ├── db/             # Async database setup
│   │   ├── models/         # Documents and vector chunks
│   │   ├── schemas/        # API request and response models
│   │   └── services/       # Parsing, embeddings, and RAG
│   ├── alembic/            # Database migrations
│   └── tests/
├── frontend/
│   ├── src/app/
│   ├── src/components/
│   ├── src/lib/
│   ├── src/types/
│   └── tests/
├── .github/workflows/ci.yml
├── docker-compose.yml
└── docs/assets/            # Demo placeholder and future media
```

## Run locally

### Prerequisites

- Python 3.11+
- Node.js 22+ and npm
- Docker Desktop (Windows) or Docker Engine with the Compose plugin (Linux/macOS)
- A Gemini API key with access to the configured embedding and chat models

Docker Compose starts PostgreSQL 16 with `pgvector`, published on `localhost:5433` by the checked-in root `.env.example`. The backend and frontend run directly on the host.

### Windows PowerShell

Run from the repository root. Start PostgreSQL:

```powershell
Copy-Item .env.example .env
docker compose up -d db
```

In a PowerShell terminal for the backend:

```powershell
Set-Location backend
Copy-Item .env.example .env
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
notepad .env
```

In `backend/.env`, set `GEMINI_API_KEY` to your key and `CHAT_MODEL=gemini-3.5-flash-lite`. Keep `DATABASE_URL` pointed at `localhost:5433` as shown in the example. Then create the database tables and start the API:

```powershell
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

In a second PowerShell terminal from the repository root, configure and start the frontend:

```powershell
Set-Location frontend
Copy-Item .env.example .env.local
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The API is at [http://localhost:8000](http://localhost:8000); its health endpoint is `/health`.

### Linux / macOS

Run from the repository root. Start PostgreSQL:

```bash
cp .env.example .env
docker compose up -d db
```

Set up the backend and Python environment:

```bash
cd backend
cp .env.example .env
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
${EDITOR:-nano} .env
```

In `backend/.env`, set `GEMINI_API_KEY` to your key and `CHAT_MODEL=gemini-3.5-flash-lite`. Keep `DATABASE_URL` pointed at `localhost:5433` as shown in the example. Then create the database tables and start the API:

```bash
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

In a second terminal from the repository root, configure and start the frontend:

```bash
cd frontend
cp .env.example .env.local
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The API is at [http://localhost:8000](http://localhost:8000); its health endpoint is `/health`.

## Production Deployment & Runbook

The following production architecture and configuration are user-provided deployment details; they are separate from the checked-in local development defaults above. No production credentials or server IP are included.

### Production services

- **Frontend:** [https://rag.akupastibisa.web.id](https://rag.akupastibisa.web.id), built with Next.js 16 and served by `rag-frontend.service` on `127.0.0.1:3000`.
- **Backend:** FastAPI served by `rag-backend.service` using the backend Python virtual environment and Uvicorn on `127.0.0.1:8000`. The [Swagger UI](https://api-rag.akupastibisa.web.id/docs) is available at `https://api-rag.akupastibisa.web.id/docs`.
- **Database:** PostgreSQL 16 with `pgvector` in Docker Compose.
- **Host and proxy:** Azure VM running Ubuntu B2ats_v2 (2 vCPU, 1 GiB RAM, and a 2 GB swapfile). Nginx reverse proxies to the frontend and backend; free HTTPS certificates are provided by Let's Encrypt and managed with Certbot.

### Environment configuration

Configure these files on the production VM; keep credentials private and do not commit them:

- Root `.env`: Docker Compose PostgreSQL settings, including the production database password.
- `backend/.env`: `DATABASE_URL` configured for the production PostgreSQL port, and `GEMINI_API_KEY`.
- `frontend/.env.production`: set `NEXT_PUBLIC_API_URL=https://api-rag.akupastibisa.web.id`. This value must be present when building the frontend.

### Redeploy

Run these commands from the repository root on the production VM. The backend virtual environment is assumed to be at `backend/.venv`.

Pull the latest `main` and update the backend:

```bash
git pull origin main
(
  cd backend
  source .venv/bin/activate
  python -m pip install -r requirements.txt
  alembic upgrade head
)
```

Build the frontend and restart both services:

```bash
(
  cd frontend
  npm install && npm run build
)
sudo systemctl restart rag-backend rag-frontend
```

### Monitoring and Nginx

Run `docker compose ps` from the repository root. The systemd and Nginx commands can run from any working directory:

```bash
docker compose ps
sudo systemctl status rag-backend rag-frontend
sudo journalctl -u rag-backend -f
sudo journalctl -u rag-frontend -f
sudo nginx -t && sudo systemctl reload nginx
```

## API reference

The API is served locally at `http://localhost:8000`.

| Method | Endpoint | Request | Response |
| --- | --- | --- | --- |
| `GET` | `/api/documents` | — | Array of documents with `id`, `filename`, `file_size`, `chunk_count`, `status`, and timestamps |
| `POST` | `/api/documents/upload` | `multipart/form-data` with a `file` field | `201`; document metadata, processing status, and any indexing error |
| `DELETE` | `/api/documents/{document_id}` | UUID in the path | `204 No Content` |
| `POST` | `/api/chat` | JSON: `{"query":"...", "document_id":"<optional UUID>", "top_k":5}` | `{"answer":"...", "citations":[...]}`; each citation includes `document_name`, `chunk_index`, `excerpt`, and identifiers |

Omit `document_id` to search across all indexed documents. Set it to an indexed document's UUID to limit retrieval to that source. `top_k` is optional and defaults to 5.

## Demo

[![Demo recording placeholder](docs/assets/demo-placeholder.svg)](docs/assets/demo.gif)

No application recording is included yet. Replace the placeholder with a real screen recording at `docs/assets/demo.gif`; the image above links to that intended GIF path.
