import pytest
from unittest.mock import MagicMock, patch
from pathlib import Path


# ---- Chunker tests ----

def test_chunker_splits_long_text():
    from app.ingestion.chunker import Chunker
    from app.ingestion.loader import RawDocument

    chunker = Chunker()
    long_text = "This is a sentence. " * 200
    doc = RawDocument(text=long_text, source="test.txt", page=1, doc_hash="abc123")
    chunks = chunker.chunk_document(doc)

    assert len(chunks) > 1
    for chunk in chunks:
        assert chunk.source == "test.txt"
        assert chunk.doc_hash == "abc123"
        assert len(chunk.text) > 0


def test_chunker_preserves_metadata():
    from app.ingestion.chunker import Chunker
    from app.ingestion.loader import RawDocument

    chunker = Chunker()
    doc = RawDocument(
        text="Short text.", source="doc.pdf", page=3, doc_hash="xyz",
        metadata={"file_type": "pdf"}
    )
    chunks = chunker.chunk_document(doc)
    assert chunks[0].page == 3
    assert chunks[0].metadata["file_type"] == "pdf"


def test_chunker_skips_empty_text():
    from app.ingestion.chunker import Chunker
    from app.ingestion.loader import RawDocument

    chunker = Chunker()
    doc = RawDocument(text="   \n\n  ", source="empty.txt", page=1, doc_hash="000")
    chunks = chunker.chunk_document(doc)
    assert chunks == []


# ---- Loader tests ----

def test_loader_unsupported_extension(tmp_path):
    from app.ingestion.loader import load_document
    p = tmp_path / "file.xyz"
    p.write_text("hello")
    result = load_document(p)
    assert result == []


def test_loader_text_file(tmp_path):
    from app.ingestion.loader import load_document
    p = tmp_path / "doc.txt"
    p.write_text("Hello world. This is a test document.")
    docs = load_document(p)
    assert len(docs) == 1
    assert "Hello world" in docs[0].text
    assert docs[0].source == "doc.txt"
    assert docs[0].doc_hash != ""


# ---- RRF fusion test ----

def test_rrf_fusion_merges_correctly():
    from app.retrieval.retriever import _reciprocal_rank_fusion

    list1 = [{"chunk_id": "a", "text": "a"}, {"chunk_id": "b", "text": "b"}]
    list2 = [{"chunk_id": "b", "text": "b"}, {"chunk_id": "c", "text": "c"}]

    result = _reciprocal_rank_fusion([list1, list2])
    ids = [r["chunk_id"] for r in result]

    # "b" appears in both lists at high rank — should score highest
    assert ids[0] == "b"
    assert set(ids) == {"a", "b", "c"}


# ---- Config tests ----

def test_settings_defaults():
    from app.core.config import Settings
    s = Settings()
    assert s.ollama.llm_model == "llama3"
    assert s.retrieval.top_k == 10
    assert s.ingestion.chunk_size == 512


# ---- Prompt test ----

def test_build_prompt_includes_sources():
    from app.core.llm import build_prompt
    chunks = [
        {"text": "The refund period is 30 days.", "source": "policy.pdf", "page": 2},
        {"text": "Contact support at help@company.com.", "source": "faq.pdf", "page": 1},
    ]
    messages = build_prompt("What is the refund policy?", chunks)
    combined = " ".join(m["content"] for m in messages)
    assert "policy.pdf" in combined
    assert "30 days" in combined
    assert "faq.pdf" in combined
