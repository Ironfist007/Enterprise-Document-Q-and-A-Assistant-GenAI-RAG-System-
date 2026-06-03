# Enterprise RAG System — Llama 3 + Ollama

Production-grade Retrieval-Augmented Generation over enterprise documents.

## Stack
- **LLM**: Llama 3 via Ollama (local, no API costs)
- **Embeddings**: `nomic-embed-text` via Ollama
- **Vector DB**: Qdrant (persistent, filterable)
- **API**: FastAPI with async streaming
- **Ingestion**: async pipeline with Celery + Redis
- **Eval**: RAGAS on a golden dataset

## Quickstart

```bash
# 1. Pull models
ollama pull llama3
ollama pull nomic-embed-text

# 2. Start infrastructure
docker-compose up -d qdrant redis

# 3. Install dependencies
pip install -r requirements.txt

# 4. Configure
cp configs/settings.example.yaml configs/settings.yaml

# 5. Run API
uvicorn app.main:app --reload --port 8000

# 6. Ingest documents
python scripts/ingest.py --dir ./documents
```

## Project Structure
```
rag-system/
├── app/
│   ├── main.py             # FastAPI entrypoint
│   ├── api/
│   │   ├── routes.py       # Query + ingest endpoints
│   │   └── auth.py         # JWT auth middleware
│   ├── core/
│   │   ├── config.py       # Settings (pydantic-settings)
│   │   ├── llm.py          # Ollama LLM client
│   │   └── embedder.py     # Ollama embeddings
│   ├── ingestion/
│   │   ├── pipeline.py     # Orchestrates ingestion
│   │   ├── loader.py       # PDF / text loaders
│   │   ├── chunker.py      # Recursive text splitter
│   │   └── tasks.py        # Celery async tasks
│   ├── retrieval/
│   │   ├── vectorstore.py  # Qdrant client wrapper
│   │   ├── retriever.py    # Hybrid search + reranker
│   │   └── generator.py    # RAG generation chain
│   └── utils/
│       ├── logger.py       # Structured logging
│       └── metrics.py      # Prometheus metrics
├── tests/
├── scripts/
│   └── ingest.py           # CLI ingestion tool
├── configs/
│   └── settings.example.yaml
├── docker-compose.yml
└── requirements.txt
```
