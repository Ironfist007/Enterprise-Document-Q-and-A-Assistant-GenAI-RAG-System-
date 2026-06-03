from __future__ import annotations

import hashlib
import json
from typing import List, Optional

import redis
import ollama
from tenacity import retry, stop_after_attempt, wait_exponential

from app.ingestion.chunker import _count_tokens
from app.core.config import get_settings
from app.utils.logger import get_logger

logger = get_logger(__name__)


class Embedder:
    """
    Wraps Ollama embedding calls with:
    - Redis caching
    - Retry logic
    - Batch embedding
    """

    def __init__(self) -> None:
        self.settings = get_settings()
        self.model = self.settings.ollama.embed_model
        self.client = ollama.Client(host=self.settings.ollama.base_url)
        self._cache: Optional[redis.Redis] = None
        self._init_cache()

    def _init_cache(self) -> None:
        try:
            cfg = self.settings.redis
            self._cache = redis.Redis(
                host=cfg.host,
                port=cfg.port,
                db=cfg.db
            )
            self._cache.ping()
            logger.info("embedding_cache_connected")
        except Exception:
            logger.warning(
                "embedding_cache_unavailable",
                detail="continuing without cache"
            )
            self._cache = None

    def _cache_key(self, text: str) -> str:
        digest = hashlib.sha256(
            f"{self.model}:{text}".encode()
        ).hexdigest()
        return f"embed:{digest}"

    def _get_cached(self, text: str) -> Optional[List[float]]:
        if not self._cache:
            return None

        try:
            raw = self._cache.get(self._cache_key(text))
            return json.loads(raw) if raw else None
        except Exception:
            return None

    def _set_cached(self, text: str, vector: List[float]) -> None:
        if not self._cache:
            return

        try:
            ttl = self.settings.redis.cache_ttl
            self._cache.setex(
                self._cache_key(text),
                ttl,
                json.dumps(vector)
            )
        except Exception:
            pass

    @retry(
        stop=stop_after_attempt(3),
        wait=wait_exponential(min=1, max=8)
    )
    def _embed_one(self, text: str) -> List[float]:

        # Temporary workaround for TOC pages
        text = text.replace(".", " ")

        response = self.client.embeddings(
            model=self.model,
            prompt=text
        )

        return response["embedding"]

    def embed(self, text: str) -> List[float]:
        cached = self._get_cached(text)

        if cached is not None:
            return cached

        vector = self._embed_one(text)

        self._set_cached(text, vector)

        return vector

    def embed_batch(self, texts: List[str]) -> List[List[float]]:
        results: List[Optional[List[float]]] = [None] * len(texts)
        to_embed: List[tuple[int, str]] = []

        for i, text in enumerate(texts):
            cached = self._get_cached(text)

            if cached is not None:
                results[i] = cached
            else:
                to_embed.append((i, text))

        logger.info(
            "embedding_batch",
            total=len(texts),
            cache_hits=len(texts) - len(to_embed),
        )

        batch_size = self.settings.ingestion.batch_size

        for batch_start in range(0, len(to_embed), batch_size):
            batch = to_embed[
                batch_start: batch_start + batch_size
            ]

            for idx, text in batch:

                vector = self._embed_one(text)

                # IMPORTANT: these lines were missing
                results[idx] = vector
                self._set_cached(text, vector)

        none_count = sum(v is None for v in results)
        print(f"None count = {none_count}")

        if none_count > 0:
            raise ValueError(
                f"{none_count} embeddings are None"
            )

        return results  # type: ignore


_embedder: Optional[Embedder] = None


def get_embedder() -> Embedder:
    global _embedder

    if _embedder is None:
        _embedder = Embedder()

    return _embedder