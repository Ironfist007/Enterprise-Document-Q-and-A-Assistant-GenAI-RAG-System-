from __future__ import annotations
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from prometheus_client import make_asgi_app
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded

from app.api.routes import router
from app.core.config import get_settings
from app.utils.logger import setup_logging, get_logger

logger = get_logger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    setup_logging()
    cfg = get_settings()

    # Eager init — fail fast if Ollama or Qdrant are unreachable
    from app.core.llm import get_llm
    from app.retrieval.vectorstore import get_vector_store

    llm = get_llm()
    if not llm.check_available():
        logger.error(
            "startup_failed",
            reason=f"Ollama model '{cfg.ollama.llm_model}' not available. "
                   f"Run: ollama pull {cfg.ollama.llm_model}",
        )

    store = get_vector_store()
    stats = store.collection_stats()
    logger.info("startup_complete", indexed_chunks=stats.get("points_count", 0))

    yield
    logger.info("shutdown")


def create_app() -> FastAPI:
    cfg = get_settings()

    limiter = Limiter(key_func=get_remote_address, default_limits=[cfg.api.rate_limit])

    app = FastAPI(
        title="Enterprise RAG API",
        description="Production RAG system powered by Llama 3 + Ollama",
        version="1.0.0",
        lifespan=lifespan,
    )

    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.api.allowed_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(router, prefix="/api/v1")

    # Prometheus metrics endpoint
    metrics_app = make_asgi_app()
    app.mount("/metrics", metrics_app)

    return app


app = create_app()
