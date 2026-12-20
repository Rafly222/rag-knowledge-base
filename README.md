# rag-knowledge-base
Full-stack RAG Knowledge Base &amp; AI Document Assistant built with Next.js, FastAPI, PostgreSQL (pgvector), and Docker.

## Local database

Copy the root `.env.example` to `.env`, then start PostgreSQL with `docker compose up -d db`. The database uses the `pgvector/pgvector:pg16` image and initializes the `vector` extension on first startup. The database data is kept in the `postgres_data` named volume.

To confirm the extension is enabled, run `docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT extname FROM pg_extension WHERE extname = '\''vector'\'';"'`.
