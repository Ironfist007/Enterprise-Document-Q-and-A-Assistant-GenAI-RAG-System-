from __future__ import annotations
import json
import tempfile
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, Query
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from app.api.auth import TokenData, verify_token
from app.ingestion.pipeline import get_pipeline
from app.retrieval.generator import get_chain
from app.retrieval.vectorstore import get_vector_store
from app.core.llm import get_llm
from app.utils.logger import get_logger

logger = get_logger(__name__)
router = APIRouter()


# ---------- Request / Response models ----------

class QueryRequest(BaseModel):
    question: str
    filter_source: Optional[str] = None
    stream: bool = True


class QueryResponse(BaseModel):
    answer: str
    sources: List[dict]
    retrieval_debug: dict
    latency_ms: int


class IngestResponse(BaseModel):
    results: List[dict]


class HealthResponse(BaseModel):
    status: str
    ollama: bool
    qdrant: bool
    indexed_chunks: int


# ---------- Health ----------

@router.get("/health", response_model=HealthResponse, tags=["system"])
async def health():
    llm = get_llm()
    store = get_vector_store()
    stats = store.collection_stats()
    return HealthResponse(
        status="ok",
        ollama=llm.check_available(),
        qdrant=True,
        indexed_chunks=stats.get("points_count", 0),
    )


# ---------- Query ----------

@router.post("/query", tags=["rag"])
async def query(
    req: QueryRequest,
    token: TokenData = Depends(verify_token),
):
    chain = get_chain()

    if req.stream:
        async def event_stream():
            sources_sent = False
            async for token in chain.stream_query(req.question, req.filter_source):
                if token.startswith("__SOURCES__") and not sources_sent:
                    # Extract and forward sources as a separate SSE event
                    raw = token.replace("__SOURCES__", "").replace("__END_SOURCES__", "")
                    yield f"event: sources\ndata: {raw}\n\n"
                    sources_sent = True
                else:
                    yield f"data: {json.dumps({'token': token})}\n\n"
            yield "data: [DONE]\n\n"

        return StreamingResponse(event_stream(), media_type="text/event-stream")

    # Non-streaming
    result = chain.query(req.question, req.filter_source)
    return QueryResponse(
        answer=result.answer,
        sources=result.sources,
        retrieval_debug=result.retrieval_debug,
        latency_ms=result.latency_ms,
    )


# ---------- Ingestion ----------

@router.post("/ingest/upload", response_model=IngestResponse, tags=["ingestion"])
async def ingest_upload(
    files: List[UploadFile] = File(...),
    force: bool = Query(False, description="Re-ingest even if already indexed"),
    token: TokenData = Depends(verify_token),
):
    pipeline = get_pipeline()
    results = []

    with tempfile.TemporaryDirectory() as tmpdir:
        for upload in files:
            dest = Path(tmpdir) / upload.filename
            content = await upload.read()
            dest.write_bytes(content)
            result = pipeline.ingest_file(dest, force=force)
            results.append(result)

    return IngestResponse(results=results)


@router.delete("/ingest/{source}", tags=["ingestion"])
async def delete_document(
    source: str,
    token: TokenData = Depends(verify_token),
):
    pipeline = get_pipeline()
    return pipeline.delete_document(source)


@router.get("/ingest/stats", tags=["ingestion"])
async def index_stats(token: TokenData = Depends(verify_token)):
    store = get_vector_store()
    return store.collection_stats()


# ---------- Token endpoint (dev only) ----------

@router.post("/token", tags=["auth"])
async def get_token(subject: str = Query("dev-user")):
    """
    Dev convenience endpoint — generates a JWT.
    In production, replace with proper identity provider integration.
    """
    from app.api.auth import create_access_token
    return {"access_token": create_access_token(subject), "token_type": "bearer"}
