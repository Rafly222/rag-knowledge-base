import asyncio
import json
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

import httpx
import pytest
from sqlalchemy.dialects import postgresql

from app.core.config import settings
from app.schemas.chat import ChatRequest
from app.services import embedding, rag
from app.services.parser import chunk_text


def test_recursive_chunking_preserves_boundaries_and_overlap() -> None:
    chunks = chunk_text(
        "alpha beta gamma delta epsilon zeta",
        chunk_size=16,
        chunk_overlap=4,
    )

    assert chunks == ["alpha beta ", "eta gamma delta ", "lta epsilon zeta"]
    assert all(len(chunk) <= 16 for chunk in chunks)
    assert chunks[0][-4:] == chunks[1][:4]
    assert chunks[1][-4:] == chunks[2][:4]


def test_chunking_handles_empty_and_short_content() -> None:
    assert chunk_text("") == []
    assert chunk_text("tiny") == ["tiny"]


def test_generate_embeddings_batches_texts_with_configured_provider(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    requested: list[dict[str, object]] = []

    def handle_request(request: httpx.Request) -> httpx.Response:
        payload = json.loads(request.content)
        requested.append(payload)
        assert request.url.host == "api.openai.com"
        assert request.headers["Authorization"] == "Bearer test-key"
        inputs = payload["input"]
        data = [
            {
                "index": index,
                "embedding": [
                    float(inputs[index].split()[1]),
                    0.2,
                    0.3,
                ],
            }
            for index in reversed(range(len(inputs)))
        ]
        return httpx.Response(200, json={"data": data})

    transport = httpx.MockTransport(handle_request)
    async_client = httpx.AsyncClient

    def mock_client(**kwargs: object) -> httpx.AsyncClient:
        return async_client(transport=transport, **kwargs)

    monkeypatch.setattr(settings, "embedding_provider", "openai")
    monkeypatch.setattr(settings, "openai_api_key", "test-key")
    monkeypatch.setattr(settings, "embedding_dim", 3)
    monkeypatch.setattr(embedding.httpx, "AsyncClient", mock_client)

    texts = [f"text {index}" for index in range(101)]
    vectors = asyncio.run(embedding.generate_embeddings(texts))

    assert [len(payload["input"]) for payload in requested] == [100, 1]
    assert all(payload["model"] == settings.embedding_model for payload in requested)
    assert all(payload["dimensions"] == 3 for payload in requested)
    assert vectors == [[float(index), 0.2, 0.3] for index in range(101)]


def test_chat_searches_indexed_chunks_and_returns_citations(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    document_id = uuid4()
    chunk = SimpleNamespace(
        document_id=document_id,
        chunk_index=2,
        content="The project launched in 2024.",
    )

    async def embed_query(texts: list[str]) -> list[list[float]]:
        assert texts == ["When did the project launch?"]
        return [[0.1, 0.2, 0.3]]

    async def complete_answer(query: str, context: str) -> str:
        assert query == "When did the project launch?"
        assert "The project launched in 2024." in context
        return "The project launched in 2024."

    session = AsyncMock()
    session.execute.return_value = SimpleNamespace(
        all=lambda: [(chunk, "notes.txt", 0.2)]
    )
    monkeypatch.setattr(rag, "generate_embeddings", embed_query)
    monkeypatch.setattr(rag, "_generate_answer", complete_answer)

    response = asyncio.run(
        rag.chat_with_documents(
            session,
            ChatRequest(
                query="When did the project launch?",
                document_id=document_id,
                top_k=3,
            ),
        )
    )

    statement = session.execute.await_args.args[0]
    sql = str(statement.compile(dialect=postgresql.dialect()))
    assert "<=>" in sql
    assert "documents.status" in sql
    assert "documents.id" in sql
    assert response.answer == "The project launched in 2024."
    assert response.citations[0].document_id == document_id
    assert response.citations[0].document_name == "notes.txt"
    assert response.citations[0].chunk_index == 2
    assert response.citations[0].excerpt == "The project launched in 2024."
    assert response.citations[0].similarity_score == pytest.approx(0.8)


def test_chat_without_matches_returns_absence_answer_without_completion(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def embed_query(_: list[str]) -> list[list[float]]:
        return [[0.1, 0.2, 0.3]]

    completion = AsyncMock()
    session = AsyncMock()
    session.execute.return_value = SimpleNamespace(all=lambda: [])
    monkeypatch.setattr(rag, "generate_embeddings", embed_query)
    monkeypatch.setattr(rag, "_generate_answer", completion)

    response = asyncio.run(
        rag.chat_with_documents(session, ChatRequest(query="An unknown fact"))
    )

    assert "couldn't find relevant information" in response.answer
    assert response.citations == []
    completion.assert_not_awaited()


@pytest.mark.parametrize(
    ("provider", "response_body"),
    [
        (
            "gemini",
            {"candidates": [{"content": {"parts": [{"text": "grounded answer"}]}}]},
        ),
        (
            "openai",
            {"choices": [{"message": {"content": "grounded answer"}}]},
        ),
    ],
)
def test_chat_completion_uses_configured_provider_and_grounding_prompt(
    monkeypatch: pytest.MonkeyPatch,
    provider: str,
    response_body: dict[str, object],
) -> None:
    requests: list[httpx.Request] = []

    def handle_request(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        return httpx.Response(200, json=response_body)

    transport = httpx.MockTransport(handle_request)
    async_client = httpx.AsyncClient

    def mock_client(**kwargs: object) -> httpx.AsyncClient:
        return async_client(transport=transport, **kwargs)

    monkeypatch.setattr(settings, "chat_provider", provider)
    monkeypatch.setattr(settings, "chat_model", "test-chat-model")
    monkeypatch.setattr(settings, "gemini_api_key", "gemini-test-key")
    monkeypatch.setattr(settings, "openai_api_key", "openai-test-key")
    monkeypatch.setattr(rag.httpx, "AsyncClient", mock_client)

    answer = asyncio.run(
        rag._generate_answer("What happened?", '[{"content":"It happened."}]')
    )

    assert answer == "grounded answer"
    assert len(requests) == 1
    request = requests[0]
    request_payload = json.loads(request.content)
    if provider == "gemini":
        assert request.url.host == "generativelanguage.googleapis.com"
        assert request.url.params["key"] == "gemini-test-key"
        assert request_payload["system_instruction"]["parts"][0]["text"] == (
            rag.SYSTEM_PROMPT
        )
    else:
        assert request.url.host == "api.openai.com"
        assert request.headers["Authorization"] == "Bearer openai-test-key"
        assert request_payload["model"] == "test-chat-model"
        assert request_payload["messages"][0]["content"] == rag.SYSTEM_PROMPT
    assert "only using the supplied" in rag.SYSTEM_PROMPT
