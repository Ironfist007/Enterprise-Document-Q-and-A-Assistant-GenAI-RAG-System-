# scripts/check_index.py

from app.retrieval.vectorstore import get_vector_store

store = get_vector_store()

print(store.collection_stats())