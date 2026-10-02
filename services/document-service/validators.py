import os
import re
from typing import Tuple

ALLOWED_CONTENT_TYPES = {
    "application/pdf",
    "text/markdown",
    "text/plain",
    "application/json",
    "text/csv",
}

MAX_FILENAME_LENGTH = 180
_SAFE_CHARS_RE = re.compile(r"[^A-Za-z0-9._-]+")


def sanitize_upload_filename(raw_name: str) -> str:
    """
    Strip directory traversal segments, null bytes, and unsafe shell/URI characters
    before constructing an S3 object key.
    """
    if not raw_name or not raw_name.strip():
        raise ValueError("file_name is required")

    cleaned = raw_name.replace("\x00", "").replace("\\", "/")
    base = os.path.basename(cleaned).strip().lstrip(".")
    base = _SAFE_CHARS_RE.sub("_", base)
    if not base or base in {".", ".."}:
        raise ValueError("file_name resolved to empty safe basename")

    return base[:MAX_FILENAME_LENGTH]


def validate_content_type(content_type: str) -> Tuple[bool, str]:
    normalized = (content_type or "").split(";")[0].strip().lower()
    if normalized not in ALLOWED_CONTENT_TYPES:
        return False, f"unsupported content_type '{content_type}'"
    return True, normalized
