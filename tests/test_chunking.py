import importlib.util
import math
from pathlib import Path

import pytest

WORKER_PATH = Path(__file__).resolve().parent.parent / "lambda" / "embedding_worker.py"
spec = importlib.util.spec_from_file_location("embedding_worker", WORKER_PATH)
worker = importlib.util.module_from_spec(spec)
assert spec and spec.loader
spec.loader.exec_module(worker)


def test_semantic_chunking_preserves_paragraph_boundaries_and_overlap():
    p1 = " ".join(f"alpha{i}" for i in range(12))
    p2 = " ".join(f"beta{i}" for i in range(12))
    p3 = " ".join(f"gamma{i}" for i in range(12))
    doc = f"{p1}\n\n{p2}\n\n{p3}"

    chunks = worker.semantic_text_chunking(doc, max_tokens=20, overlap=5)
    assert len(chunks) == 3
    for chunk in chunks:
        assert len(chunk.split()) <= 20
    # Overlap tokens from chunk 0 should appear at start of chunk 1
    c0_tail = chunks[0].split()[-5:]
    assert chunks[1].split()[:5] == c0_tail


def test_semantic_chunking_splits_oversized_single_paragraph():
    words = [f"tok{i}" for i in range(55)]
    chunks = worker.semantic_text_chunking(" ".join(words), max_tokens=20, overlap=4)
    assert len(chunks) >= 3
    assert all(len(c.split()) <= 20 for c in chunks)
    assert chunks[0].split()[0] == "tok0"
    assert chunks[-1].split()[-1] == "tok54"


def test_semantic_chunking_validates_parameters_and_empty_text():
    assert worker.semantic_text_chunking("   \n\n  ") == []
    with pytest.raises(ValueError):
        worker.semantic_text_chunking("hello world", max_tokens=10, overlap=10)


def test_deterministic_fallback_embedding_is_normalized_and_stable():
    vecs_a = worker.generate_openai_embedding(["Kafka buffers webhook spikes"], api_key="")
    vecs_b = worker.generate_openai_embedding(["Kafka buffers webhook spikes"], api_key="")
    vecs_c = worker.generate_openai_embedding(["Qdrant indexes HNSW vectors"], api_key="")

    assert len(vecs_a) == 1
    assert len(vecs_a[0]) == 1536
    assert vecs_a[0] == vecs_b[0]
    assert vecs_a[0] != vecs_c[0]
    norm = math.sqrt(sum(v * v for v in vecs_a[0]))
    assert math.isclose(norm, 1.0, rel_tol=1e-6)
