import asyncio
from unittest.mock import AsyncMock

import pytest
from fastapi import HTTPException
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.main import app, health


def test_chat_endpoint_is_registered() -> None:
    assert "post" in app.openapi()["paths"]["/api/chat"]


def test_health_returns_ok_when_database_and_vector_are_available() -> None:
    db = AsyncMock(spec=AsyncSession)
    db.scalar.return_value = True

    response = asyncio.run(health(db))

    assert response == {"status": "ok"}
    db.execute.assert_awaited_once()
    db.scalar.assert_awaited_once()


def test_health_returns_503_when_vector_extension_is_missing() -> None:
    db = AsyncMock(spec=AsyncSession)
    db.scalar.return_value = False

    with pytest.raises(HTTPException) as exc_info:
        asyncio.run(health(db))

    assert exc_info.value.status_code == 503


def test_health_returns_503_when_database_query_fails() -> None:
    db = AsyncMock(spec=AsyncSession)
    db.execute.side_effect = SQLAlchemyError("database unavailable")

    with pytest.raises(HTTPException) as exc_info:
        asyncio.run(health(db))

    assert exc_info.value.status_code == 503
