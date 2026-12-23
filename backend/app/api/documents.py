import asyncio
import uuid
from uuid import UUID

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.models import Document, DocumentChunk
from app.schemas.document import DocumentResponse, DocumentUploadResponse
from app.services.parser import (
    DocumentParseError,
    FileTooLargeError,
    MAX_UPLOAD_SIZE_BYTES,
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
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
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
    try:
        content = await asyncio.to_thread(extract_text, file.filename, file_bytes)
    except FileTooLargeError as exc:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=str(exc),
        ) from exc
    except (DocumentParseError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    chunks = chunk_text(content)
    document = Document(
        id=uuid.uuid4(),
        filename=file.filename,
        content_type=file.content_type or "application/octet-stream",
        file_size=len(file_bytes),
        chunk_count=len(chunks),
    )
    db.add(document)
    await db.flush()

    db.add_all(
        [
            DocumentChunk(
                document_id=document.id,
                chunk_index=chunk_index,
                content=chunk,
            )
            for chunk_index, chunk in enumerate(chunks)
        ]
    )
    await db.commit()
    await db.refresh(document)
    return DocumentUploadResponse.model_validate(document)


@router.get("", response_model=list[DocumentResponse])
async def list_documents(
    db: AsyncSession = Depends(get_db),
) -> list[DocumentResponse]:
    result = await db.scalars(
        select(Document).order_by(Document.created_at.desc(), Document.id.desc())
    )
    return [DocumentResponse.model_validate(document) for document in result]


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_document(
    document_id: UUID,
    db: AsyncSession = Depends(get_db),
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
