import asyncio
from datetime import datetime, timezone
from io import BytesIO
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest
from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.datastructures import UploadFile

from app.api.documents import delete_document, list_documents, upload_document
from app.models import Document, DocumentChunk
from app.services.embedding import EmbeddingError
from app.services.parser import DocumentParseError, MAX_UPLOAD_SIZE_BYTES


def test_upload_persists_document_and_chunks(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    db = AsyncMock(spec=AsyncSession)
    committed_statuses: list[str] = []

    async def set_created_at(document: Document) -> None:
        document.created_at = datetime.now(timezone.utc)

    async def record_commit() -> None:
        committed_statuses.append(db.add.call_args.args[0].status)

    async def embed_texts(texts: list[str]) -> list[list[float]]:
        assert texts == ["alpha beta gamma"]
        return [[0.25] * 768]

    monkeypatch.setattr("app.api.documents.generate_embeddings", embed_texts)
    db.commit.side_effect = record_commit
    db.refresh.side_effect = set_created_at
    upload = UploadFile(filename="notes.txt", file=BytesIO(b"alpha beta gamma"))

    response = asyncio.run(upload_document(upload, db))

    saved_document = db.add.call_args.args[0]
    saved_chunks = db.add_all.call_args.args[0]
    assert response.id == saved_document.id
    assert response.chunk_count == 1
    assert response.status == "indexed"
    assert saved_document.file_size == len(b"alpha beta gamma")
    assert all(isinstance(chunk, DocumentChunk) for chunk in saved_chunks)
    assert [chunk.chunk_index for chunk in saved_chunks] == [0]
    assert saved_chunks[0].content == "alpha beta gamma"
    assert saved_chunks[0].embedding == [0.25] * 768
    assert db.commit.await_count == 2
    assert committed_statuses == ["processing", "indexed"]


def test_upload_marks_document_failed_when_embedding_fails(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    db = AsyncMock(spec=AsyncSession)
    committed_statuses: list[str] = []

    async def fail_to_embed(_: list[str]) -> list[list[float]]:
        raise EmbeddingError("OpenAI embedding request failed (HTTP 503)")

    async def record_commit() -> None:
        committed_statuses.append(db.add.call_args.args[0].status)

    async def set_created_at(document: Document) -> None:
        document.created_at = datetime.now(timezone.utc)

    monkeypatch.setattr("app.api.documents.generate_embeddings", fail_to_embed)
    db.commit.side_effect = record_commit
    db.get.side_effect = lambda _model, _document_id: db.add.call_args.args[0]
    db.refresh.side_effect = set_created_at
    upload = UploadFile(filename="notes.txt", file=BytesIO(b"some text"))

    response = asyncio.run(upload_document(upload, db))

    assert response.status == "failed"
    assert response.error_message == "OpenAI embedding request failed (HTTP 503)"
    assert response.chunk_count == 0
    db.rollback.assert_awaited_once()
    db.add_all.assert_not_called()
    assert db.commit.await_count == 2
    assert committed_statuses == ["processing", "failed"]


def test_upload_marks_document_failed_when_parsing_fails(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    db = AsyncMock(spec=AsyncSession)

    def fail_to_parse(_: str, __: bytes) -> str:
        raise DocumentParseError("Unable to read the uploaded PDF")

    async def set_created_at(document: Document) -> None:
        document.created_at = datetime.now(timezone.utc)

    monkeypatch.setattr("app.api.documents.extract_text", fail_to_parse)
    db.get.side_effect = lambda _model, _document_id: db.add.call_args.args[0]
    db.refresh.side_effect = set_created_at
    upload = UploadFile(filename="notes.pdf", file=BytesIO(b"invalid"))

    response = asyncio.run(upload_document(upload, db))

    assert response.status == "failed"
    assert response.error_message == "Unable to read the uploaded PDF"
    db.rollback.assert_awaited_once()
    db.add_all.assert_not_called()
    assert db.commit.await_count == 2


def test_upload_rejects_unsupported_extension() -> None:
    db = AsyncMock(spec=AsyncSession)
    upload = UploadFile(filename="notes.docx", file=BytesIO(b"content"))

    with pytest.raises(HTTPException) as exc_info:
        asyncio.run(upload_document(upload, db))

    assert exc_info.value.status_code == 415
    db.add.assert_not_called()


def test_upload_rejects_files_over_ten_megabytes() -> None:
    db = AsyncMock(spec=AsyncSession)
    upload = UploadFile(
        filename="notes.txt",
        file=BytesIO(b"x" * (MAX_UPLOAD_SIZE_BYTES + 1)),
    )

    with pytest.raises(HTTPException) as exc_info:
        asyncio.run(upload_document(upload, db))

    assert exc_info.value.status_code == 413
    db.add.assert_not_called()


def test_list_documents_returns_metadata_in_database_order() -> None:
    db = AsyncMock(spec=AsyncSession)
    document = Document(
        id=uuid4(),
        filename="notes.txt",
        content_type="text/plain",
        file_size=12,
        chunk_count=2,
        status="indexed",
        created_at=datetime.now(timezone.utc),
    )
    db.scalars.return_value = [document]

    response = asyncio.run(list_documents(db))

    assert len(response) == 1
    assert response[0].filename == "notes.txt"
    assert response[0].chunk_count == 2
    assert response[0].status == "indexed"


def test_delete_returns_404_when_document_is_missing() -> None:
    db = AsyncMock(spec=AsyncSession)
    db.get.return_value = None

    with pytest.raises(HTTPException) as exc_info:
        asyncio.run(delete_document(uuid4(), db))

    assert exc_info.value.status_code == 404
    db.commit.assert_not_awaited()


def test_delete_commits_document_removal() -> None:
    db = AsyncMock(spec=AsyncSession)
    document = Document(
        id=uuid4(),
        filename="notes.txt",
        content_type="text/plain",
        file_size=12,
        chunk_count=0,
        created_at=datetime.now(timezone.utc),
    )
    db.get.return_value = document

    response = asyncio.run(delete_document(document.id, db))

    assert response.status_code == 204
    db.delete.assert_awaited_once_with(document)
    db.commit.assert_awaited_once()
