from __future__ import annotations
import time
from dataclasses import dataclass
from typing import AsyncIterator, List, Optional

from app.core.llm import get_llm, build_prompt
from app.retrieval.retriever import get_retriever
from app.utils.logger import get_logger
from app.utils.metrics import (
    QUERY_LATENCY,
    RETRIEVAL_COUNT,
    LLM_TOKEN_ESTIMATE,
)

logger = get_logger(__name__)

NO_CONTEXT_RESPONSE = (
    "I could not find relevant information in the provided documents to answer your question. "
    "Please try rephrasing, or check that the relevant documents have been ingested."
)


@dataclass
class QueryResult:
    answer: str
    sources: List[dict]
    retrieval_debug: dict
    latency_ms: int
    query: str


def _source_metadata(chunk: dict) -> dict:
    page = chunk.get("page")
    source = {
        "source": chunk["source"],
        "page": page,
        "page_start": chunk.get("page_start", page),
        "page_end": chunk.get("page_end", page),
    }
    if "pages" in chunk:
        source["pages"] = chunk["pages"]
    if "rerank_score" in chunk or "score" in chunk:
        source["score"] = chunk.get("rerank_score", chunk.get("score"))
    return source


class RAGChain:
    def __init__(self) -> None:
        self.retriever = get_retriever()
        self.llm = get_llm()

    def query(
        self,
        question: str,
        filter_source: Optional[str] = None,
    ) -> QueryResult:
        """Blocking RAG query — returns full answer."""
        t0 = time.time()

        chunks, debug = self.retriever.retrieve(question, filter_source=filter_source)

        if not chunks:
            return QueryResult(
                answer=NO_CONTEXT_RESPONSE,
                sources=[],
                retrieval_debug=debug,
                latency_ms=int((time.time() - t0) * 1000),
                query=question,
            )

        messages = build_prompt(question, chunks)
        answer = self.llm.generate(messages)

        latency = int((time.time() - t0) * 1000)
        QUERY_LATENCY.observe(latency / 1000)
        RETRIEVAL_COUNT.inc()

        sources = [_source_metadata(c) for c in chunks]

        logger.info(
            "rag_query_complete",
            question_len=len(question),
            chunks_used=len(chunks),
            latency_ms=latency,
        )

        return QueryResult(
            answer=answer,
            sources=sources,
            retrieval_debug=debug,
            latency_ms=latency,
            query=question,
        )

    async def stream_query(
        self,
        question: str,
        filter_source: Optional[str] = None,
    ) -> AsyncIterator[str]:
        """
        Streaming RAG query. Yields tokens as they arrive from Ollama.
        First yields a JSON header with sources, then the answer tokens.
        """
        import json

        chunks, debug = self.retriever.retrieve(question, filter_source=filter_source)

        if not chunks:
            yield NO_CONTEXT_RESPONSE
            return

        # Yield sources metadata as first event
        sources = [_source_metadata(c) for c in chunks]
        yield f"__SOURCES__{json.dumps(sources)}__END_SOURCES__"

        messages = build_prompt(question, chunks)

        async for token in self.llm.stream(messages):
            yield token


_chain: Optional[RAGChain] = None


def get_chain() -> RAGChain:
    global _chain
    if _chain is None:
        _chain = RAGChain()
    return _chain
