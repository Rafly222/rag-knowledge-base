from collections.abc import Sequence
from math import isfinite
from urllib.parse import quote

import httpx

from app.core.config import settings

EMBEDDING_BATCH_SIZE = 100


class EmbeddingError(RuntimeError):
    """Raised when an embedding provider cannot return valid vectors."""


async def generate_embeddings(texts: Sequence[str]) -> list[list[float]]:
    if not texts:
        return []

    if settings.embedding_provider == "gemini":
        api_key = settings.gemini_api_key
        if not api_key:
            raise EmbeddingError("GEMINI_API_KEY is required for Gemini embeddings")
        embed_batch = _embed_with_gemini
    elif settings.embedding_provider == "openai":
        api_key = settings.openai_api_key
        if not api_key:
            raise EmbeddingError("OPENAI_API_KEY is required for OpenAI embeddings")
        embed_batch = _embed_with_openai
    else:
        raise EmbeddingError("EMBEDDING_PROVIDER must be 'gemini' or 'openai'")

    all_vectors: list[list[float]] = []
    for start in range(0, len(texts), EMBEDDING_BATCH_SIZE):
        batch = texts[start : start + EMBEDDING_BATCH_SIZE]
        vectors = await embed_batch(batch, api_key)
        all_vectors.extend(_validate_vectors(vectors, expected_count=len(batch)))
    return all_vectors


async def _embed_with_gemini(
    texts: Sequence[str], api_key: str
) -> list[list[float]]:
    model = quote(settings.embedding_model, safe="")
    url = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        f"{model}:batchEmbedContents"
    )
    requests = [
        {
            "model": f"models/{settings.embedding_model}",
            "content": {"parts": [{"text": text}]},
            "outputDimensionality": settings.embedding_dim,
        }
        for text in texts
    ]
    payload = await _post_json(
        "Gemini",
        url,
        json={"requests": requests},
        params={"key": api_key},
    )
    raw_embeddings = _read_list(payload, "embeddings", "Gemini")
    vectors: list[list[float]] = []
    for item in raw_embeddings:
        if not isinstance(item, dict):
            raise EmbeddingError("Gemini returned an invalid embedding response")
        vectors.append(_read_vector(item.get("values"), "Gemini"))
    return vectors


async def _embed_with_openai(
    texts: Sequence[str], api_key: str
) -> list[list[float]]:
    payload = await _post_json(
        "OpenAI",
        "https://api.openai.com/v1/embeddings",
        json={
            "input": list(texts),
            "model": settings.embedding_model,
            "dimensions": settings.embedding_dim,
        },
        headers={"Authorization": f"Bearer {api_key}"},
    )
    raw_data = _read_list(payload, "data", "OpenAI")
    indexed_vectors: list[tuple[int, list[float]]] = []
    for item in raw_data:
        if not isinstance(item, dict):
            raise EmbeddingError("OpenAI returned an invalid embedding response")
        index = item.get("index")
        if not isinstance(index, int) or isinstance(index, bool):
            raise EmbeddingError("OpenAI returned an invalid embedding response")
        indexed_vectors.append((index, _read_vector(item.get("embedding"), "OpenAI")))

    indexed_vectors.sort(key=lambda entry: entry[0])
    if [index for index, _ in indexed_vectors] != list(range(len(texts))):
        raise EmbeddingError("OpenAI returned an invalid embedding order")
    return [vector for _, vector in indexed_vectors]


async def _post_json(
    provider: str,
    url: str,
    *,
    json: dict[str, object],
    headers: dict[str, str] | None = None,
    params: dict[str, str] | None = None,
) -> object:
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(
                url, json=json, headers=headers, params=params
            )
    except httpx.RequestError as exc:
        raise EmbeddingError(
            f"{provider} embedding request could not be completed"
        ) from exc

    if response.is_error:
        raise EmbeddingError(
            f"{provider} embedding request failed (HTTP {response.status_code})"
        )
    try:
        return response.json()
    except ValueError as exc:
        raise EmbeddingError(
            f"{provider} returned an invalid embedding response"
        ) from exc


def _read_list(payload: object, key: str, provider: str) -> list[object]:
    if not isinstance(payload, dict):
        raise EmbeddingError(f"{provider} returned an invalid embedding response")
    values = payload.get(key)
    if not isinstance(values, list):
        raise EmbeddingError(f"{provider} returned an invalid embedding response")
    return values


def _read_vector(raw_vector: object, provider: str) -> list[float]:
    if not isinstance(raw_vector, list) or any(
        not isinstance(value, (int, float)) or isinstance(value, bool)
        for value in raw_vector
    ):
        raise EmbeddingError(f"{provider} returned an invalid embedding vector")
    return [float(value) for value in raw_vector]


def _validate_vectors(
    vectors: list[list[float]], *, expected_count: int
) -> list[list[float]]:
    if len(vectors) != expected_count:
        raise EmbeddingError("Embedding provider returned an unexpected vector count")
    for vector in vectors:
        if len(vector) != settings.embedding_dim or not all(
            isfinite(value) for value in vector
        ):
            raise EmbeddingError(
                "Embedding provider returned a vector with an invalid dimension"
            )
    return vectors
