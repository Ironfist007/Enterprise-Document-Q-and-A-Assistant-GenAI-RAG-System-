from __future__ import annotations
from functools import lru_cache
from pathlib import Path
from typing import List
import yaml
from pydantic import BaseModel, Field
from pydantic_settings import BaseSettings


class OllamaConfig(BaseModel):
    base_url: str = "http://localhost:11434"
    llm_model: str = "llama3"
    embed_model: str = "nomic-embed-text"
    temperature: float = 0.0
    num_ctx: int = 4096
    timeout: int = 120


class QdrantConfig(BaseModel):
    host: str = "localhost"
    port: int = 6333
    collection_name: str = "documents"
    vector_size: int = 768


class RedisConfig(BaseModel):
    host: str = "localhost"
    port: int = 6379
    db: int = 0
    cache_ttl: int = 3600


class IngestionConfig(BaseModel):
    chunk_size: int = 512
    chunk_overlap: int = 64
    batch_size: int = 32
    supported_extensions: List[str] = [".pdf", ".txt", ".docx", ".md"]


class RetrievalConfig(BaseModel):
    top_k: int = 10
    rerank_top_k: int = 4
    similarity_threshold: float = 0.45
    enable_hybrid: bool = True
    enable_reranker: bool = True


class APIConfig(BaseModel):
    host: str = "0.0.0.0"
    port: int = 8000
    allowed_origins: List[str] = ["http://localhost:3000"]
    rate_limit: str = "30/minute"


class AuthConfig(BaseModel):
    secret_key: str = "change-me-in-production"
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 60


class LoggingConfig(BaseModel):
    level: str = "INFO"
    format: str = "json"


class Settings(BaseModel):
    ollama: OllamaConfig = OllamaConfig()
    qdrant: QdrantConfig = QdrantConfig()
    redis: RedisConfig = RedisConfig()
    ingestion: IngestionConfig = IngestionConfig()
    retrieval: RetrievalConfig = RetrievalConfig()
    api: APIConfig = APIConfig()
    auth: AuthConfig = AuthConfig()
    logging: LoggingConfig = LoggingConfig()

    @classmethod
    def from_yaml(cls, path: Path) -> "Settings":
        if not path.exists():
            return cls()
        with open(path) as f:
            data = yaml.safe_load(f)
        return cls(**data)


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    config_path = Path(__file__).parent.parent.parent / "configs" / "settings.yaml"
    return Settings.from_yaml(config_path)
