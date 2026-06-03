#!/usr/bin/env python3
"""
CLI tool for ingesting documents into the RAG system.

Usage:
    python scripts/ingest.py --dir ./documents
    python scripts/ingest.py --file ./report.pdf
    python scripts/ingest.py --file ./report.pdf --force
    python scripts/ingest.py --stats
    python scripts/ingest.py --delete "report.pdf"
"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from app.ingestion.pipeline import get_pipeline
from app.retrieval.vectorstore import get_vector_store
from app.utils.logger import setup_logging


def main():
    setup_logging()
    parser = argparse.ArgumentParser(description="Ingest documents into RAG system")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--dir", type=Path, help="Directory to ingest recursively")
    group.add_argument("--file", type=Path, help="Single file to ingest")
    group.add_argument("--stats", action="store_true", help="Show index stats")
    group.add_argument("--delete", type=str, help="Delete a document by source filename")

    parser.add_argument("--force", action="store_true", help="Re-ingest even if already indexed")
    args = parser.parse_args()

    pipeline = get_pipeline()

    if args.stats:
        store = get_vector_store()
        stats = store.collection_stats()
        print(f"\nIndex stats:")
        for k, v in stats.items():
            print(f"  {k}: {v}")
        return

    if args.delete:
        result = pipeline.delete_document(args.delete)
        print(f"Deleted: {result}")
        return

    if args.file:
        if not args.file.exists():
            print(f"File not found: {args.file}")
            sys.exit(1)
        result = pipeline.ingest_file(args.file, force=args.force)
        _print_result(result)

    if args.dir:
        if not args.dir.exists():
            print(f"Directory not found: {args.dir}")
            sys.exit(1)
        results = pipeline.ingest_directory(args.dir, force=args.force)
        for r in results:
            _print_result(r)
        ingested = sum(1 for r in results if r["status"] == "ingested")
        print(f"\nDone: {ingested}/{len(results)} files ingested.")


def _print_result(result: dict) -> None:
    status = result["status"]
    file = result["file"]
    if status == "ingested":
        print(f"[OK]      {file} — {result['chunks']} chunks ({result['latency_ms']}ms)")
    elif status == "skipped":
        print(f"[SKIP]    {file} — {result.get('reason', '')}")
    else:
        print(f"[ERROR]   {file}")


if __name__ == "__main__":
    main()
