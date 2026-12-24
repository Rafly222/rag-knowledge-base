from uuid import UUID

from pydantic import BaseModel, Field

from app.core.config import settings


class ChatRequest(BaseModel):
    query: str = Field(min_length=1)
    document_id: UUID | None = None
    top_k: int = Field(default=settings.top_k_default, gt=0)


class Citation(BaseModel):
    document_id: UUID
    document_name: str
    chunk_index: int
    excerpt: str
    similarity_score: float | None = None


class ChatResponse(BaseModel):
    answer: str
    citations: list[Citation]
