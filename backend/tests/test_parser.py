from io import BytesIO

import pytest

from app.services import parser
from app.services.parser import (
    DocumentParseError,
    FileTooLargeError,
    UnsupportedFileTypeError,
    chunk_text,
    extract_text,
)


def test_extracts_text_and_replaces_invalid_utf8() -> None:
    assert extract_text("notes.md", b"hello \xff world") == "hello \ufffd world"


def test_rejects_unsupported_file_type() -> None:
    with pytest.raises(UnsupportedFileTypeError):
        extract_text("notes.docx", b"content")


def test_rejects_files_larger_than_ten_megabytes() -> None:
    with pytest.raises(FileTooLargeError):
        extract_text("notes.txt", b"x" * (parser.MAX_UPLOAD_SIZE_BYTES + 1))


def test_extracts_text_from_pdf_pages(monkeypatch: pytest.MonkeyPatch) -> None:
    class Page:
        def __init__(self, value: str | None) -> None:
            self.value = value

        def extract_text(self) -> str | None:
            return self.value

    class FakePdfReader:
        def __init__(self, file: BytesIO) -> None:
            assert file.read() == b"pdf"
            self.pages = [Page("first"), Page(None), Page("second")]

    monkeypatch.setattr(parser, "PdfReader", FakePdfReader)
    assert extract_text("notes.pdf", b"pdf") == "first\nsecond"


def test_reports_invalid_pdf_as_parse_error(monkeypatch: pytest.MonkeyPatch) -> None:
    def fail_to_read(_: BytesIO) -> None:
        raise parser.PdfReadError("invalid")

    monkeypatch.setattr(parser, "PdfReader", fail_to_read)
    with pytest.raises(DocumentParseError, match="Unable to read"):
        extract_text("notes.pdf", b"pdf")


def test_chunks_preserve_overlap_and_respect_size_limit() -> None:
    chunks = chunk_text("abcdefghijklmnopqrstuvwxyz", chunk_size=10, chunk_overlap=3)

    assert chunks == ["abcdefghij", "hijklmnopq", "opqrstuvwx", "vwxyz"]
    assert all(len(chunk) <= 10 for chunk in chunks)


def test_chunking_uses_text_boundaries() -> None:
    chunks = chunk_text("alpha beta gamma", chunk_size=11, chunk_overlap=2)

    assert chunks == ["alpha beta ", "a gamma"]


@pytest.mark.parametrize(
    ("chunk_size", "chunk_overlap"),
    [(0, 0), (5, -1), (5, 5)],
)
def test_rejects_invalid_chunk_parameters(
    chunk_size: int, chunk_overlap: int
) -> None:
    with pytest.raises(ValueError):
        chunk_text("content", chunk_size, chunk_overlap)
