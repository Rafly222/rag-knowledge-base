from io import BytesIO
from pathlib import Path

from pypdf import PdfReader
from pypdf.errors import FileNotDecryptedError, PdfReadError

MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024
SUPPORTED_EXTENSIONS = frozenset({".pdf", ".md", ".txt"})
DEFAULT_CHUNK_SIZE = 1000
DEFAULT_CHUNK_OVERLAP = 150


class UnsupportedFileTypeError(ValueError):
    """Raised when an upload has an unsupported filename extension."""


class FileTooLargeError(ValueError):
    """Raised when an upload exceeds the supported size."""


class DocumentParseError(ValueError):
    """Raised when a supported document cannot be parsed."""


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
            reader = PdfReader(BytesIO(file_bytes))
            return "\n".join(
                page_text
                for page in reader.pages
                if (page_text := page.extract_text())
            )
        except (FileNotDecryptedError, PdfReadError) as exc:
            raise DocumentParseError("Unable to read the uploaded PDF") from exc

    return file_bytes.decode("utf-8", errors="replace")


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
        if next_start <= start:
            next_start = window_end - chunk_overlap
        start = next_start

    return chunks
