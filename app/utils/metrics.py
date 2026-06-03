from prometheus_client import Counter, Histogram, Gauge

QUERY_LATENCY = Histogram(
    "rag_query_latency_seconds",
    "End-to-end RAG query latency",
    buckets=[0.5, 1.0, 2.0, 3.0, 5.0, 10.0],
)

RETRIEVAL_COUNT = Counter(
    "rag_retrieval_total",
    "Total number of retrieval operations",
)

INGESTION_COUNT = Counter(
    "rag_ingestion_chunks_total",
    "Total chunks ingested",
)

LLM_TOKEN_ESTIMATE = Counter(
    "rag_llm_tokens_estimated_total",
    "Estimated LLM tokens consumed",
)

INDEXED_CHUNKS = Gauge(
    "rag_indexed_chunks_total",
    "Current number of chunks in vector store",
)
