"""Load the IMDB movies into PostgreSQL and store an embedding of each overview."""

from pathlib import Path

import requests

from config import EMBED_MODEL, EMBEDDING_DIM, OLLAMA_URL, connect

CSV_FILE = Path(__file__).with_name("imdb_top_1000.csv")

CSV_COLUMNS = """poster_link, series_title, released_year, certificate, runtime,
    genre, imdb_rating, overview, meta_score, director, star1, star2, star3,
    star4, no_of_votes, gross"""


def get_embedding(text):
    """Return the embedding of text as a list of floats."""
    response = requests.post(
        f"{OLLAMA_URL}/api/embeddings",
        json={"model": EMBED_MODEL, "prompt": text},
        timeout=60,
    )
    response.raise_for_status()
    return response.json()["embedding"]


def to_vector(embedding):
    """Format a list of floats as a pgvector literal."""
    return "[" + ",".join(map(str, embedding)) + "]"


def setup_database(conn):
    """Create the table (dropping an old one) and load the CSV file."""
    columns = [c.strip() for c in CSV_COLUMNS.split(",")]
    with conn.cursor() as cur, open(CSV_FILE, encoding="utf-8") as f:
        cur.execute("CREATE EXTENSION IF NOT EXISTS vector")
        cur.execute("DROP TABLE IF EXISTS imdb_staging")
        cur.execute(
            "CREATE TABLE imdb_staging ("
            "id SERIAL PRIMARY KEY, "
            + ", ".join(f"{c} TEXT" for c in columns)
            + f", embedding vector({EMBEDDING_DIM}))"
        )
        cur.copy_expert(
            f"COPY imdb_staging ({CSV_COLUMNS}) FROM STDIN WITH (FORMAT CSV, HEADER)", f
        )


def update_embeddings(conn):
    """Embed the overview of every movie that has no embedding yet."""
    with conn.cursor() as cur:
        cur.execute(
            """SELECT id, overview FROM imdb_staging
               WHERE embedding IS NULL AND trim(overview) <> '' ORDER BY id"""
        )
        rows = cur.fetchall()
        for done, (movie_id, overview) in enumerate(rows, start=1):
            cur.execute(
                "UPDATE imdb_staging SET embedding = %s::vector WHERE id = %s",
                (to_vector(get_embedding(overview)), movie_id),
            )
            if done % 100 == 0 or done == len(rows):
                conn.commit()
                print(f"Embedded {done} of {len(rows)} movies")


def main():
    conn = connect()
    try:
        setup_database(conn)
        conn.commit()
        update_embeddings(conn)
    finally:
        conn.close()


if __name__ == "__main__":
    main()
