# Project Instructions: RAG Knowledge Base & AI Document Assistant

## Project Overview
A full-stack Retrieval-Augmented Generation (RAG) SaaS application that allows users to upload documents (PDF, Markdown, TXT), index them as vector embeddings, and chat with an AI assistant grounded strictly in the uploaded document context.

## Tech Stack
- **Frontend (`/frontend`):** Next.js (App Router), TypeScript (strict mode), Tailwind CSS, Lucide Icons.
- **Backend (`/backend`):** FastAPI (Python 3.11+), Pydantic v2, SQLAlchemy 2.0 (async), Alembic.
- **Database:** PostgreSQL with `pgvector` extension (running via Docker).
- **AI / RAG Pipeline:** Google Gemini API (or OpenAI API) for embeddings & chat completion, LangChain text splitters or custom chunking logic.

## Repository Structure
- `/frontend` — Next.js App Router application (`src/app`, `src/components`, `src/lib`).
- `/backend` — FastAPI application (`app/api`, `app/core`, `app/models`, `app/schemas`, `app/services`).
- `docker-compose.yml` — Local orchestration for PostgreSQL (`pgvector`), backend, and frontend.

## Coding Standards & Conventions

### Backend (`/backend`)
- **Architecture:** Follow layered architecture: `API Routes (routers)` -> `Services (business & RAG logic)` -> `Models/Repositories (DB access)`. Do not put database queries or AI calls directly inside route handlers.
- **Async First:** Use `async def` for endpoints and I/O operations (database queries, external API calls).
- **Typing & Validation:** Always use strict Python type hints and Pydantic v2 models (`BaseModel`) for request/response schemas.
- **Database & Vector Search:**
  - Always use parameterized SQLAlchemy queries (never raw string-interpolated SQL).
  - Use cosine distance (`<=>`) in `pgvector` for similarity search.
  - Ensure all chunk tables store `document_id`, `chunk_index`, `content`, and `embedding` (with explicit vector dimension matching the chosen embedding model).
- **Error Handling:** Raise `HTTPException` with clear, safe error messages and appropriate HTTP status codes. Log detailed stack traces server-side only.

### Frontend (`/frontend`)
- **Next.js App Router:** Default to Server Components. Add `"use client"` only for interactive components (chat input, file upload dropzone, stateful modals).
- **TypeScript:** Never use `any`. Define explicit interfaces matching backend Pydantic schemas inside `src/types/`.
- **Styling:** Use Tailwind CSS utility classes exclusively. Maintain a clean, modern, responsive UI with proper loading states, empty states, and error feedback.
- **API Communication:** Centralize API calls in `src/lib/api.ts` using `process.env.NEXT_PUBLIC_API_URL`.

### RAG Pipeline Guidelines
- **Chunking:** Use overlapping chunks (e.g., `chunk_size=1000`, `chunk_overlap=150`) to preserve semantic context across boundaries.
- **Grounding & Citations:** Instruct the LLM to answer **only** from the retrieved context chunks. If the answer is not found in the context, respond that the information is unavailable in the uploaded documents. Always return source citations (`document_name`, `page/chunk_index`) alongside the answer.

## Security & Environment Variables
- Never hardcode API keys, database URLs, or secrets. Always read from `.env` using `pydantic-settings` (backend) and `.env.local` (frontend).
- Validate uploaded file types (`.pdf`, `.md`, `.txt`) and enforce file size limits (e.g., max 10 MB) before processing.
- Keep `.env` files out of version control and maintain updated `.env.example` files.

## Testing & Verification
- When adding a new backend endpoint or service, include concise `pytest` tests in `/backend/tests`.
- Before finishing a task, verify there are no TypeScript compilation errors (`npm run build` or `tsc --noEmit`) and no Python syntax/import issues.