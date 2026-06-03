from __future__ import annotations
from typing import List, Optional, Tuple
from rank_bm25 import BM25Okapi

from app.core.config import get_settings
from app.core.embedder import get_embedder
from app.retrieval.vectorstore import get_vector_store
from app.utils.logger import get_logger

logger = get_logger(__name__)


def _reciprocal_rank_fusion(
    ranked_lists: List[List[dict]], k: int = 60
) -> List[dict]:
    """
    Merge multiple ranked result lists using Reciprocal Rank Fusion.
    Higher combined RRF score = better.
    """
    scores: dict[str, float] = {}
    docs: dict[str, dict] = {}

    for ranked in ranked_lists:
        for rank, doc in enumerate(ranked):
            doc_id = doc["chunk_id"]
            scores[doc_id] = scores.get(doc_id, 0.0) + 1.0 / (k + rank + 1)
            docs[doc_id] = doc

    sorted_ids = sorted(scores, key=lambda x: scores[x], reverse=True)
    result = []
    for doc_id in sorted_ids:
        d = docs[doc_id].copy()
        d["rrf_score"] = scores[doc_id]
        result.append(d)
    return result


def _rerank(query: str, docs: List[dict], top_k: int) -> List[dict]:
    """
    Cross-encoder reranking. Falls back gracefully if model unavailable.
    Uses ms-marco-MiniLM — small, fast, effective.
    """
    try:
        from sentence_transformers import CrossEncoder
        model = CrossEncoder("cross-encoder/ms-marco-MiniLM-L-6-v2")
        pairs = [(query, d["text"]) for d in docs]
        scores = model.predict(pairs)
        for doc, score in zip(docs, scores):
            doc["rerank_score"] = float(score)
        reranked = sorted(docs, key=lambda x: x["rerank_score"], reverse=True)
        return reranked[:top_k]
    except Exception as e:
        logger.warning("reranker_failed", error=str(e), fallback="using vector scores")
        return docs[:top_k]


class Retriever:
    def __init__(self) -> None:
        self.cfg = get_settings().retrieval
        self.embedder = get_embedder()
        self.store = get_vector_store()

    def retrieve(
        self,
        query: str,
        top_k: Optional[int] = None,
        filter_source: Optional[str] = None,
    ) -> Tuple[List[dict], dict]:
        """
        Full hybrid retrieval pipeline:
          1. Dense search (Qdrant cosine similarity)
          2. BM25 sparse search on dense results (lightweight, no extra index)
          3. RRF fusion
          4. Cross-encoder reranking

        Returns (chunks, debug_info)
        """
        top_k = top_k or self.cfg.rerank_top_k
        fetch_k = self.cfg.top_k

        # --- Step 1: Dense retrieval ---
        query_vec = self.embedder.embed(query)
        dense_results = self.store.search(
            vector=query_vec,
            top_k=fetch_k,
            filter_source=filter_source,
            score_threshold=self.cfg.similarity_threshold,
        )
        logger.info("dense_retrieval", query_len=len(query), results=len(dense_results))

        if not dense_results:
            return [], {"dense": 0, "bm25": 0, "reranked": 0}

        # --- Step 2: BM25 on the dense candidate pool ---
        bm25_results = dense_results
        if self.cfg.enable_hybrid and len(dense_results) > 1:
            tokenized_corpus = [d["text"].lower().split() for d in dense_results]
            bm25 = BM25Okapi(tokenized_corpus)
            bm25_scores = bm25.get_scores(query.lower().split())
            bm25_ranked = [
                dense_results[i]
                for i in sorted(range(len(dense_results)), key=lambda x: bm25_scores[x], reverse=True)
            ]
            # RRF fusion of dense + bm25
            fused = _reciprocal_rank_fusion([dense_results, bm25_ranked])
            bm25_results = fused

        # --- Step 3: Rerank ---
        if self.cfg.enable_reranker:
            final = _rerank(query, bm25_results, top_k)
        else:
            final = bm25_results[:top_k]

        debug = {
            "dense": len(dense_results),
            "after_fusion": len(bm25_results),
            "reranked": len(final),
        }
        logger.info("retrieval_complete", **debug)
        return final, debug


_retriever: Optional[Retriever] = None


def get_retriever() -> Retriever:
    global _retriever
    if _retriever is None:
        _retriever = Retriever()
    return _retriever
