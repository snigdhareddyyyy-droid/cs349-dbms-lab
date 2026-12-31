"""Settings, read from the environment. The defaults suit a local setup."""

import os

import psycopg2

DB = {
    "host": os.environ.get("PGHOST", "localhost"),
    "port": os.environ.get("PGPORT", "5432"),
    "dbname": os.environ.get("PGDATABASE", "movies"),
    "user": os.environ.get("PGUSER", "postgres"),
    "password": os.environ.get("PGPASSWORD", ""),
}

OLLAMA_URL = os.environ.get("OLLAMA_URL", "http://localhost:11434")

# Any chat model can answer, but the movies and the questions must be embedded
# by the same model, and EMBEDDING_DIM must be the size of its vectors.
CHAT_MODEL = os.environ.get("CHAT_MODEL", "smollm2:135m")
EMBED_MODEL = os.environ.get("EMBED_MODEL", "smollm2:135m")
EMBEDDING_DIM = int(os.environ.get("EMBEDDING_DIM", "576"))


def connect():
    return psycopg2.connect(**DB)
