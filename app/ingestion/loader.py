from __future__ import annotations
import hashlib
from dataclasses import dataclass, field
from pathlib import Path
from typing import List

from app.utils.logger import get_logger

logger = get_logger(__name__)


@dataclass
class RawDocument:
    """A single page or section extracted from a source file."""
    text: str
    source: str          # original filename
    page: int = 0
    doc_hash: str = ""   # sha256 of file — used for dedup / change detection
    metadata: dict = field(default_factory=dict)


def _file_hash(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def load_pdf(path: Path) -> List[RawDocument]:
    from pypdf import PdfReader
    reader = PdfReader(str(path))
    doc_hash = _file_hash(path)
    docs = []
    for i, page in enumerate(reader.pages):
        text = page.extract_text() or ""
        text = text.strip()
        if not text:
            continue
        docs.append(RawDocument(
            text=text,
            source=path.name,
            page=i + 1,
            doc_hash=doc_hash,
            metadata={"file_type": "pdf", "total_pages": len(reader.pages)},
        ))
    logger.info("loaded_pdf", file=path.name, pages=len(docs))
    return docs


def load_docx(path: Path) -> List[RawDocument]:
    from docx import Document
    doc = Document(str(path))
    doc_hash = _file_hash(path)
    full_text = "\n".join(p.text for p in doc.paragraphs if p.text.strip())
    if not full_text:
        return []
    return [RawDocument(
        text=full_text,
        source=path.name,
        page=1,
        doc_hash=doc_hash,
        metadata={"file_type": "docx"},
    )]


def load_text(path: Path) -> List[RawDocument]:
    doc_hash = _file_hash(path)
    text = path.read_text(encoding="utf-8", errors="replace").strip()
    if not text:
        return []
    return [RawDocument(
        text=text,
        source=path.name,
        page=1,
        doc_hash=doc_hash,
        metadata={"file_type": path.suffix.lstrip(".")},
    )]


LOADERS = {
    ".pdf": load_pdf,
    ".docx": load_docx,
    ".txt": load_text,
    ".md": load_text,
}


def load_document(path: Path) -> List[RawDocument]:
    suffix = path.suffix.lower()
    loader = LOADERS.get(suffix)
    if not loader:
        logger.warning("unsupported_file_type", file=path.name, suffix=suffix)
        return []
    try:
        return loader(path)
    except Exception as e:
        logger.error("load_failed", file=path.name, error=str(e))
        return []


def load_directory(directory: Path, recursive: bool = True) -> List[RawDocument]:
    pattern = "**/*" if recursive else "*"
    all_docs: List[RawDocument] = []
    for path in sorted(directory.glob(pattern)):
        if path.is_file() and path.suffix.lower() in LOADERS:
            all_docs.extend(load_document(path))
    logger.info("directory_loaded", path=str(directory), documents=len(all_docs))
    return all_docs
