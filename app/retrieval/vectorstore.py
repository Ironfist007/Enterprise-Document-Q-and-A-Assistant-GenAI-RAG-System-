from __future__ import annotations
from typing import List, Optional
from qdrant_client import QdrantClient
from qdrant_client.models import (
    Distance,
    VectorParams,
    PointStruct,
    Filter,
    FieldCondition,
    MatchValue,
    ScrollRequest,
)

from app.core.config import get_settings
from app.utils.logger import get_logger

logger = get_logger(__name__)


class VectorStore:
    """
    Qdrant wrapper. Handles:
    - Collection init (idempotent)
    - Upsert with dedup by doc_hash
    - Filtered semantic search
    - Delete by source document
    """

    def __init__(self) -> None:
        cfg = get_settings().qdrant
        self.client = QdrantClient(host=cfg.host, port=cfg.port)
        self.collection = cfg.collection_name
        self.vector_size = cfg.vector_size
        self._ensure_collection()

    def _ensure_collection(self) -> None:
        existing = [c.name for c in self.client.get_collections().collections]
        if self.collection not in existing:
            self.client.create_collection(
                collection_name=self.collection,
                vectors_config=VectorParams(size=self.vector_size, distance=Distance.COSINE),
            )
            logger.info("collection_created", collection=self.collection)
        else:
            logger.info("collection_exists", collection=self.collection)

    def doc_already_indexed(self, doc_hash: str) -> bool:
        """Check if a document (by file hash) has already been indexed."""
        results, _ = self.client.scroll(
            collection_name=self.collection,
            scroll_filter=Filter(
                must=[FieldCondition(key="doc_hash", match=MatchValue(value=doc_hash))]
            ),
            limit=1,
            with_payload=False,
            with_vectors=False,
        )
        return len(results) > 0

    def upsert(self, chunks, vectors):
        points = []

        for i, (chunk, vector) in enumerate(zip(chunks, vectors)):
            if vector is None:
                print(f"VECTOR {i} IS NONE")
                print(f"Chunk ID: {chunk.chunk_id}")
                print(f"Chunk chars: {len(chunk.text)}")
                continue

            points.append(
                PointStruct(
                    id=chunk.chunk_id,
                    vector=vector,
                    payload=chunk.to_payload(),
                )
            )

        print(f"Points prepared: {len(points)}")

        self.client.upsert(
            collection_name=self.collection,
            points=points
        )

        return len(points)
    def search(
        self,
        vector: List[float],
        top_k: int = 10,
        filter_source: Optional[str] = None,
        score_threshold: Optional[float] = None,
    ) -> List[dict]:
        """
        Semantic search. Returns list of payload dicts with `score` added.
        """
        query_filter = None
        if filter_source:
            query_filter = Filter(
                must=[FieldCondition(key="source", match=MatchValue(value=filter_source))]
            )

        kwargs = dict(
            collection_name=self.collection,
            query_vector=vector,
            limit=top_k,
            with_payload=True,
            query_filter=query_filter,
        )
        if score_threshold is not None:
            kwargs["score_threshold"] = score_threshold

        results = self.client.search(**kwargs)
        return [
            {**r.payload, "score": r.score, "id": str(r.id)}
            for r in results
        ]

    def delete_by_source(self, source: str) -> None:
        """Remove all chunks from a specific document."""
        self.client.delete(
            collection_name=self.collection,
            points_selector=Filter(
                must=[FieldCondition(key="source", match=MatchValue(value=source))]
            ),
        )
        logger.info("deleted_document", source=source)

    def collection_stats(self) -> dict:
        info = self.client.get_collection(self.collection)
        return {
            "vector_count": info.vectors_count,
            "points_count": info.points_count,
            "status": str(info.status),
        }


_store: Optional[VectorStore] = None


def get_vector_store() -> VectorStore:
    global _store
    if _store is None:
        _store = VectorStore()
    return _store
