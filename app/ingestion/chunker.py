from __future__ import annotations
import uuid
from dataclasses import dataclass, field
from typing import List, Sequence

from langchain.text_splitter import RecursiveCharacterTextSplitter
import tiktoken

from app.core.config import get_settings
from app.ingestion.loader import RawDocument
from app.utils.logger import get_logger

logger = get_logger(__name__)


PDF_PAGE_SEPARATOR = "\n\n"


@dataclass
class Chunk:
    """A text chunk ready for embedding and indexing."""
    chunk_id: str
    text: str
    source: str
    page: int
    doc_hash: str
    chunk_index: int        # position within source document
    total_chunks: int       # total chunks from same document
    token_count: int = 0
    metadata: dict = field(default_factory=dict)

    def to_payload(self) -> dict:
        """Serialisable dict stored alongside the Qdrant vector."""
        return {
            "chunk_id": self.chunk_id,
            "text": self.text,
            "source": self.source,
            "page": self.page,
            "doc_hash": self.doc_hash,
            "chunk_index": self.chunk_index,
            "total_chunks": self.total_chunks,
            "token_count": self.token_count,
            **self.metadata,
        }


def _count_tokens(text: str, encoding_name: str = "cl100k_base") -> int:
    try:
        enc = tiktoken.get_encoding(encoding_name)
        return len(enc.encode(text))
    except Exception:
        return len(text.split())


class Chunker:
    def __init__(self) -> None:
        cfg = get_settings().ingestion
        self.splitter = RecursiveCharacterTextSplitter(
            chunk_size=cfg.chunk_size,
            chunk_overlap=cfg.chunk_overlap,
            length_function=_count_tokens,
            separators=[
                "\n\n",
                "\n# ",
                "\n## ",
                "\n### ",
                "\n- ",
                "\n* ",
                "\n",
                ". ",
                "? ",
                "! ",
                "; ",
                " ",
                "",
            ],
        )

    def _build_chunks(
        self,
        splits: Sequence[str],
        doc: RawDocument,
        page: int,
        metadata: dict,
    ) -> List[Chunk]:
        texts = [text.strip() for text in splits if text.strip()]
        chunks = []
        total_chunks = len(texts)
        for i, text in enumerate(texts):
            chunks.append(Chunk(
                chunk_id=str(uuid.uuid4()),
                text=text,
                source=doc.source,
                page=page,
                doc_hash=doc.doc_hash,
                chunk_index=i,
                total_chunks=total_chunks,
                token_count=_count_tokens(text),
                metadata=metadata,
            ))
        return chunks

    def chunk_document(self, doc: RawDocument) -> List[Chunk]:
        splits = self.splitter.split_text(doc.text)
        return self._build_chunks(splits, doc, doc.page, dict(doc.metadata))

    def _chunk_pdf_pages(self, docs: Sequence[RawDocument]) -> List[Chunk]:
        sorted_docs = sorted(docs, key=lambda doc: doc.page)
        parts = []
        page_spans = []
        cursor = 0

        for doc in sorted_docs:
            if parts:
                parts.append(PDF_PAGE_SEPARATOR)
                cursor += len(PDF_PAGE_SEPARATOR)

            text = doc.text.strip()
            start = cursor
            parts.append(text)
            cursor += len(text)
            page_spans.append((doc.page, start, cursor))

        full_text = "".join(parts)
        split_texts = [text.strip() for text in self.splitter.split_text(full_text) if text.strip()]
        if not split_texts:
            return []

        first_doc = sorted_docs[0]
        total_pages = first_doc.metadata.get("total_pages", len(sorted_docs))
        chunks = []
        search_from = 0

        for i, text in enumerate(split_texts):
            start = full_text.find(text, search_from)
            if start == -1:
                start = full_text.find(text)
            if start == -1:
                start = search_from

            end = start + len(text)
            search_from = max(start + 1, end - 1)

            pages = [
                page
                for page, page_start, page_end in page_spans
                if page_start < end and page_end > start
            ]
            if not pages:
                pages = [first_doc.page]

            page_start = min(pages)
            page_end = max(pages)
            metadata = {
                **first_doc.metadata,
                "file_type": "pdf",
                "total_pages": total_pages,
                "page_start": page_start,
                "page_end": page_end,
                "pages": pages,
            }

            chunks.append(Chunk(
                chunk_id=str(uuid.uuid4()),
                text=text,
                source=first_doc.source,
                page=page_start,
                doc_hash=first_doc.doc_hash,
                chunk_index=i,
                total_chunks=len(split_texts),
                token_count=_count_tokens(text),
                metadata=metadata,
            ))

        return chunks

    def chunk_documents(self, docs: List[RawDocument]) -> List[Chunk]:
        pdf_docs = [
            doc
            for doc in docs
            if doc.metadata.get("file_type") == "pdf" and doc.doc_hash and doc.source
        ]
        pdf_keys = {(doc.source, doc.doc_hash) for doc in pdf_docs}
        all_chunks: List[Chunk] = []

        for source, doc_hash in sorted(pdf_keys):
            pages = [
                doc
                for doc in pdf_docs
                if doc.source == source and doc.doc_hash == doc_hash
            ]
            all_chunks.extend(self._chunk_pdf_pages(pages))

        for doc in docs:
            if (doc.source, doc.doc_hash) in pdf_keys:
                continue
            all_chunks.extend(self.chunk_document(doc))

        max_tokens = max(chunk.token_count for chunk in all_chunks)
        avg_tokens = sum(chunk.token_count for chunk in all_chunks) / len(all_chunks)

        print(f"MAX TOKENS: {max_tokens}")
        print(f"AVG TOKENS: {avg_tokens}")

        logger.info("chunking_complete", docs=len(docs), chunks=len(all_chunks))
        return all_chunks


_chunker = None


def get_chunker() -> Chunker:
    global _chunker
    if _chunker is None:
        _chunker = Chunker()
    return _chunker
