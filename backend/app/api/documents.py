import asyncio
import uuid
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.models import Document, DocumentChunk
from app.schemas.document import DocumentResponse, DocumentUploadResponse
from app.services.embedding import EmbeddingError, generate_embeddings
from app.services.parser import (
    MAX_UPLOAD_SIZE_BYTES,
    DocumentParseError,
    chunk_text,
    extract_text,
    validate_file_extension,
)

router = APIRouter(prefix="/api/documents", tags=["documents"])


@router.post(
    "/upload",
    response_model=DocumentUploadResponse,
    status_code=status.HTTP_201_CREATED,
)
async def upload_document(
    file: Annotated[UploadFile, File(...)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> DocumentUploadResponse:
    if not file.filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A filename is required",
        )
    try:
        validate_file_extension(file.filename)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=str(exc),
        ) from exc

    file_bytes = await file.read(MAX_UPLOAD_SIZE_BYTES + 1)
    if len(file_bytes) > MAX_UPLOAD_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail="File exceeds the 10 MB upload limit",
        )

    document = Document(
        id=uuid.uuid4(),
        filename=file.filename,
        content_type=file.content_type or "application/octet-stream",
        file_size=len(file_bytes),
        chunk_count=0,
        status="processing",
    )
    db.add(document)
    await db.commit()

    try:
        content = await asyncio.to_thread(extract_text, file.filename, file_bytes)
        chunks = chunk_text(content)
        embeddings = await generate_embeddings(chunks)
    except (DocumentParseError, ValueError, EmbeddingError) as exc:
        await db.rollback()
        failed_document = await db.get(Document, document.id)
        if failed_document is None:
            raise RuntimeError("Document disappeared while processing upload") from exc
        failed_document.status = "failed"
        failed_document.error_message = str(exc)[:500]
        await db.commit()
        await db.refresh(failed_document)
        return DocumentUploadResponse.model_validate(failed_document)

    document.chunk_count = len(chunks)
    document.status = "indexed"
    document.error_message = None

    db.add_all(
        [
            DocumentChunk(
                document_id=document.id,
                chunk_index=chunk_index,
                content=chunk,
                embedding=embedding,
            )
            for chunk_index, (chunk, embedding) in enumerate(
                zip(chunks, embeddings, strict=True)
            )
        ]
    )
    await db.commit()
    await db.refresh(document)
    return DocumentUploadResponse.model_validate(document)


@router.get("", response_model=list[DocumentResponse])
async def list_documents(
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[DocumentResponse]:
    result = await db.scalars(
        select(Document).order_by(Document.created_at.desc(), Document.id.desc())
    )
    return [DocumentResponse.model_validate(document) for document in result]


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_document(
    document_id: UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> Response:
    document = await db.get(Document, document_id)
    if document is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found",
        )

    await db.delete(document)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
