import asyncio
import json

import httpx
import pytest

from app.core.config import settings
from app.services import embedding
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
