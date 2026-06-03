from __future__ import annotations
from typing import AsyncIterator, List, Optional
import ollama
from tenacity import retry, stop_after_attempt, wait_exponential

from app.core.config import get_settings
from app.utils.logger import get_logger

logger = get_logger(__name__)

SYSTEM_PROMPT = """You are an enterprise document assistant. Your job is to answer questions accurately based ONLY on the provided context.

Rules you must follow:
1. Answer ONLY from the context provided below. Do not use outside knowledge.
2. If the context does not contain enough information, say: "I don't have enough information in the provided documents to answer this."
3. Always cite your sources using [Source: filename, page N] or [Source: filename, pages N-M] at the end of each claim.
4. Be concise and factual. Do not speculate or infer beyond what is stated.
5. If asked about something clearly outside the documents, say so directly."""


def _source_label(chunk: dict) -> str:
    page_start = chunk.get("page_start", chunk.get("page"))
    page_end = chunk.get("page_end", page_start)
    if page_start and page_end and page_start != page_end:
        return f"[Source: {chunk['source']}, pages {page_start}-{page_end}]"
    return f"[Source: {chunk['source']}, page {page_start or '?'}]"


def build_prompt(question: str, context_chunks: List[dict]) -> List[dict]:
    """
    Build a structured message list for Ollama chat.
    context_chunks: list of {"text": ..., "source": ..., "page": ...}
    """
    context_str = "\n\n---\n\n".join(
        f"{_source_label(c)}\n{c['text']}"
        for c in context_chunks
    )
    user_message = f"""Context documents:
{context_str}

---

Question: {question}

Answer based only on the context above:"""

    return [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": user_message},
    ]


class LLMClient:
    def __init__(self) -> None:
        self.settings = get_settings()
        cfg = self.settings.ollama
        self.client = ollama.Client(host=cfg.base_url)
        self.model = cfg.llm_model
        self.options = {
            "temperature": cfg.temperature,
            "num_ctx": cfg.num_ctx,
        }

    @retry(stop=stop_after_attempt(2), wait=wait_exponential(min=1, max=4))
    def generate(self, messages: List[dict]) -> str:
        """Blocking generation — use for short answers or eval."""
        response = self.client.chat(
            model=self.model,
            messages=messages,
            options=self.options,
        )
        return response["message"]["content"]

    async def stream(self, messages: List[dict]) -> AsyncIterator[str]:
        """
        Async token streaming.
        Yields one token string at a time for SSE.
        """
        # ollama streaming is sync under the hood; wrap in async generator
        import asyncio

        loop = asyncio.get_event_loop()

        def _sync_stream():
            return self.client.chat(
                model=self.model,
                messages=messages,
                stream=True,
                options=self.options,
            )

        stream = await loop.run_in_executor(None, _sync_stream)
        for chunk in stream:
            token = chunk["message"]["content"]
            if token:
                yield token

    def check_available(self) -> bool:
        """Verify Ollama is running and the model is pulled."""
        try:
            models = self.client.list()
            names = [m["name"] for m in models.get("models", [])]
            available = any(self.model in n for n in names)
            if not available:
                logger.error("model_not_found", model=self.model, available=names)
            return available
        except Exception as e:
            logger.error("ollama_unreachable", error=str(e))
            return False


_llm: Optional[LLMClient] = None


def get_llm() -> LLMClient:
    global _llm
    if _llm is None:
        _llm = LLMClient()
    return _llm
