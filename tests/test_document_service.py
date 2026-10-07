import importlib.util
import os
import sys
from pathlib import Path

import pytest

os.environ["DISABLE_KAFKA_ON_IMPORT"] = "1"

DOC_DIR = Path(__file__).resolve().parent.parent / "services" / "document-service"
if str(DOC_DIR) not in sys.path:
    sys.path.insert(0, str(DOC_DIR))

spec = importlib.util.spec_from_file_location("doc_service_main", DOC_DIR / "main.py")
doc_mod = importlib.util.module_from_spec(spec)
assert spec and spec.loader
spec.loader.exec_module(doc_mod)


def test_sanitize_upload_filename_strips_directory_traversal():
    safe = doc_mod.sanitize_upload_filename("../../etc/passwd")
    assert safe == "passwd"
    assert ".." not in safe
    assert "/" not in safe


def test_presigned_url_rejects_disallowed_executable_mime_type():
    with pytest.raises(ValueError, match="unsupported content_type"):
        doc_mod.generate_s3_presigned_url("payload.exe", "application/x-msdownload", "ws-prod")


def test_presigned_url_scopes_s3_key_by_workspace():
    res = doc_mod.generate_s3_presigned_url("runbook.md", "text/markdown; charset=utf-8", "ws-eng")
    assert res["s3_key"].startswith("workspaces/ws-eng/documents/")
    assert res["s3_key"].endswith("/runbook.md")


def test_trigger_ingestion_deduplicates_identical_sha256_hashes():
    seen = set()
    digest = doc_mod.compute_content_sha256(b"immutable architecture RFC")
    first = doc_mod.trigger_kafka_ingestion("doc-1", "github", "s3://bucket/doc-1.md", digest, seen)
    second = doc_mod.trigger_kafka_ingestion("doc-2", "github", "s3://bucket/doc-2.md", digest, seen)

    assert first["status"] == "QUEUED"
    assert second["status"] == "SKIPPED_DUPLICATE"
