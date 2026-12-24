import logging
import re
from io import BytesIO
from pathlib import Path

import pymupdf
import pymupdf4llm
from pypdf import PdfReader
from pypdf.errors import FileNotDecryptedError, PdfReadError

logger = logging.getLogger(__name__)

MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024
SUPPORTED_EXTENSIONS = frozenset({".pdf", ".md", ".txt"})
DEFAULT_CHUNK_SIZE = 1000
DEFAULT_CHUNK_OVERLAP = 150

_MARKDOWN_TABLE_ROW = re.compile(r"^\s*\|.*\|\s*$")


class UnsupportedFileTypeError(ValueError):
    """Raised when an upload has an unsupported filename extension."""


class FileTooLargeError(ValueError):
    """Raised when an upload exceeds the supported size."""


class DocumentParseError(ValueError):
    """Raised when a supported document cannot be parsed."""


def _is_markdown_table_row(line: str) -> bool:
    return bool(_MARKDOWN_TABLE_ROW.match(line))


def _normalize_text(text: str) -> str:
    normalized_lines: list[str] = []
    in_code_block = False
    for line in text.splitlines():
        stripped_line = line.lstrip()
        is_fence = stripped_line.startswith(("```", "~~~"))
        if in_code_block or is_fence or _is_markdown_table_row(line):
            normalized_lines.append(line.rstrip())
        else:
            normalized_lines.append(
                re.sub(r"(?<=\S)[ \t]{2,}(?=\S)", " ", line).rstrip()
            )
        if is_fence:
            in_code_block = not in_code_block

    return re.sub(r"\n{3,}", "\n\n", "\n".join(normalized_lines)).strip()


def validate_file_extension(filename: str) -> str:
    extension = Path(filename).suffix.lower()
    if extension not in SUPPORTED_EXTENSIONS:
        raise UnsupportedFileTypeError(
            "Only PDF, Markdown, and TXT files are supported"
        )
    return extension


def extract_text(filename: str, file_bytes: bytes) -> str:
    extension = validate_file_extension(filename)
    if len(file_bytes) > MAX_UPLOAD_SIZE_BYTES:
        raise FileTooLargeError("File exceeds the 10 MB upload limit")

    if extension == ".pdf":
        try:
            with pymupdf.open(stream=file_bytes, filetype="pdf") as document:
                markdown = _normalize_text(pymupdf4llm.to_markdown(document))
            if markdown:
                return markdown
        except Exception:
            logger.warning(
                "PyMuPDF Markdown extraction failed; falling back to pypdf",
                exc_info=True,
            )

        try:
            reader = PdfReader(BytesIO(file_bytes))
            text = "\n".join(
                page_text
                for page in reader.pages
                if (page_text := page.extract_text())
            )
            return _normalize_text(text)
        except (FileNotDecryptedError, PdfReadError) as exc:
            raise DocumentParseError("Unable to read the uploaded PDF") from exc

    return _normalize_text(file_bytes.decode("utf-8", errors="replace"))


def chunk_text(
    text: str,
    chunk_size: int = DEFAULT_CHUNK_SIZE,
    chunk_overlap: int = DEFAULT_CHUNK_OVERLAP,
) -> list[str]:
    if chunk_size <= 0:
        raise ValueError("chunk_size must be greater than zero")
    if chunk_overlap < 0 or chunk_overlap >= chunk_size:
        raise ValueError("chunk_overlap must be between zero and chunk_size - 1")
    if not text:
        return []

    separators = ("\n\n", "\n", " ")

    def find_boundary(start: int, window_end: int, index: int = 0) -> int:
        if index == len(separators):
            return window_end
        separator = separators[index]
        match = text.rfind(separator, start + chunk_overlap + 1, window_end)
        if match >= 0:
            boundary = match + len(separator)
            if boundary > start + chunk_overlap:
                return boundary
        return find_boundary(start, window_end, index + 1)

    chunks: list[str] = []
    start = 0
    while start < len(text):
        window_end = min(start + chunk_size, len(text))
        if window_end == len(text):
            chunks.append(text[start:window_end])
            break

        boundary = find_boundary(start, window_end)
        chunks.append(text[start:boundary])
        next_start = boundary - chunk_overlap
        line_start = text.rfind("\n", 0, next_start) + 1
        line_end = text.find("\n", line_start)
        if line_end < 0:
            line_end = len(text)
        if _is_markdown_table_row(text[line_start:line_end]):
            next_start = line_start if line_start > start else boundary
        if next_start <= start:
            next_start = window_end - chunk_overlap
        start = next_start

    return chunks
