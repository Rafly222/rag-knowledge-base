from io import BytesIO
from typing import Self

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


def test_extracts_pdf_as_markdown_with_tables(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    markdown = "# Report\n\n| Name | Value |\n| --- | --- |\n| Alpha | 10 |"

    class FakeDocument:
        def __enter__(self) -> Self:
            return self

        def __exit__(self, *args: object) -> None:
            pass

    def open_document(*, stream: bytes, filetype: str) -> FakeDocument:
        assert stream == b"pdf"
        assert filetype == "pdf"
        return FakeDocument()

    monkeypatch.setattr(parser.pymupdf, "open", open_document)
    monkeypatch.setattr(
        parser.pymupdf4llm, "to_markdown", lambda _: markdown
    )

    extracted = extract_text("report.pdf", b"pdf")

    assert extracted
    assert "| Name | Value |" in extracted
    assert "| Alpha | 10 |" in extracted


def test_extracts_nonempty_text_from_generated_pdf() -> None:
    document = parser.pymupdf.open()
    page = document.new_page()
    page.insert_text((72, 72), "Generated PDF content")
    pdf_bytes = document.tobytes()
    document.close()

    assert "Generated PDF content" in extract_text("generated.pdf", pdf_bytes)


@pytest.mark.parametrize("markdown_result", ["", RuntimeError("cannot extract")])
def test_pdf_markdown_failure_or_empty_result_uses_pypdf_fallback(
    monkeypatch: pytest.MonkeyPatch,
    markdown_result: str | RuntimeError,
) -> None:
    class FakeDocument:
        def __enter__(self) -> Self:
            return self

        def __exit__(self, *args: object) -> None:
            pass

    class Page:
        def extract_text(self) -> str:
            return "fallback text"

    class FakePdfReader:
        def __init__(self, _: BytesIO) -> None:
            self.pages = [Page()]

    monkeypatch.setattr(parser.pymupdf, "open", lambda **_: FakeDocument())

    def to_markdown(_: FakeDocument) -> str:
        if isinstance(markdown_result, RuntimeError):
            raise markdown_result
        return markdown_result

    monkeypatch.setattr(parser.pymupdf4llm, "to_markdown", to_markdown)
    monkeypatch.setattr(parser, "PdfReader", FakePdfReader)

    assert extract_text("report.pdf", b"pdf") == "fallback text"


def test_normalizes_duplicate_spaces_and_blank_lines_without_changing_tables() -> None:
    markdown = "Heading   here\n\n\n| A  | B |\n| --- | --- |\n\n\nparagraph   text"

    assert parser._normalize_text(markdown) == (
        "Heading here\n\n| A  | B |\n| --- | --- |\n\nparagraph text"
    )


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


def test_chunking_keeps_markdown_table_rows_together() -> None:
    rows = [
        "| Name | Value |",
        "| --- | --- |",
        "| Alpha | 10 |",
        "| Beta | 20 |",
    ]
    chunks = chunk_text(
        "Introductory paragraph before the table.\n"
        + "\n".join(rows)
        + "\nClosing paragraph after the table.",
        chunk_size=46,
        chunk_overlap=10,
    )

    for row in rows:
        assert any(row in chunk.splitlines() for chunk in chunks)


@pytest.mark.parametrize(
    ("chunk_size", "chunk_overlap"),
    [(0, 0), (5, -1), (5, 5)],
)
def test_rejects_invalid_chunk_parameters(
    chunk_size: int, chunk_overlap: int
) -> None:
    with pytest.raises(ValueError):
        chunk_text("content", chunk_size, chunk_overlap)
