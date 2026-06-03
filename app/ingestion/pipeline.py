from __future__ import annotations
import time
from pathlib import Path
from typing import List, Optional

from app.core.embedder import get_embedder
from app.ingestion.loader import load_document, load_directory, RawDocument
from app.ingestion.chunker import get_chunker, Chunk
from app.retrieval.vectorstore import get_vector_store
from app.utils.logger import get_logger
from app.utils.metrics import INGESTION_COUNT, INDEXED_CHUNKS

logger = get_logger(__name__)


class IngestionPipeline:
    def __init__(self) -> None:
        self.embedder = get_embedder()
        self.chunker = get_chunker()
        self.store = get_vector_store()

    def ingest_file(self, path: Path, force: bool = False) -> dict:
        """
        Ingest a single file.
        - Skips if already indexed (by hash) unless force=True
        - Returns stats dict
        """
        t0 = time.time()
        docs = load_document(path)

        if not docs:
            return {"file": path.name, "status": "skipped", "reason": "no_text_extracted"}

        doc_hash = docs[0].doc_hash

        if not force and self.store.doc_already_indexed(doc_hash):
            logger.info("document_already_indexed", file=path.name, hash=doc_hash[:8])
            return {"file": path.name, "status": "skipped", "reason": "already_indexed"}

        chunks = self.chunker.chunk_documents(docs)
        if not chunks:
            return {"file": path.name, "status": "skipped", "reason": "no_chunks"}

        vectors = self.embedder.embed_batch([c.text for c in chunks])
        written = self.store.upsert(chunks, vectors)

        INGESTION_COUNT.inc(written)
        elapsed = int((time.time() - t0) * 1000)

        stats = self.store.collection_stats()
        INDEXED_CHUNKS.set(stats.get("points_count", 0))

        logger.info(
            "ingestion_complete",
            file=path.name,
            chunks=written,
            latency_ms=elapsed,
        )
        return {
            "file": path.name,
            "status": "ingested",
            "chunks": written,
            "latency_ms": elapsed,
        }

    def ingest_directory(self, directory: Path, force: bool = False) -> List[dict]:
        """Ingest all supported files in a directory."""
        from app.core.config import get_settings
        extensions = get_settings().ingestion.supported_extensions

        results = []
        files = [p for p in sorted(directory.rglob("*")) if p.suffix.lower() in extensions]
        logger.info("directory_scan", path=str(directory), files=len(files))

        for file in files:
            result = self.ingest_file(file, force=force)
            results.append(result)

        ingested = sum(1 for r in results if r["status"] == "ingested")
        skipped = sum(1 for r in results if r["status"] == "skipped")
        logger.info("batch_ingestion_complete", ingested=ingested, skipped=skipped)
        return results

    def delete_document(self, source: str) -> dict:
        self.store.delete_by_source(source)
        return {"deleted": source}


_pipeline: Optional[IngestionPipeline] = None


def get_pipeline() -> IngestionPipeline:
    global _pipeline
    if _pipeline is None:
        _pipeline = IngestionPipeline()
    return _pipeline
