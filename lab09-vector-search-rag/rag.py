"""Answer a question about movies with retrieval-augmented generation."""

import argparse

import requests

from config import CHAT_MODEL, OLLAMA_URL, connect
from model import get_embedding, to_vector

# pgvector distance operators
OPERATORS = {"l2": "<->", "inner": "<#>", "l1": "<+>", "cosine": "<=>"}


def fetch_similar_rows(query_embedding, top_k=5, metric="l2"):
    """Return (title, genre, overview) of the top_k movies nearest to the query."""
    conn = connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                f"""SELECT series_title, genre, overview
                    FROM imdb_staging
                    WHERE embedding IS NOT NULL
                    ORDER BY embedding {OPERATORS[metric]} %s::vector
                    LIMIT %s""",
                (to_vector(query_embedding), top_k),
            )
            return cur.fetchall()
    finally:
        conn.close()


def generate_response(prompt):
    """Send the prompt to the Ollama chat API and return the answer."""
    response = requests.post(
        f"{OLLAMA_URL}/api/chat",
        json={
            "model": CHAT_MODEL,
            "messages": [{"role": "user", "content": prompt}],
            "stream": False,
        },
        timeout=300,
    )
    response.raise_for_status()
    return response.json()["message"]["content"]


def rag_query(user_query, metric="l2"):
    """Return the retrieved movies and the answer based on them."""
    movies = fetch_similar_rows(get_embedding(user_query), metric=metric)
    context = "\n\n".join(
        f"Title: {title}\nGenre: {genre}\nOverview: {overview}"
        for title, genre, overview in movies
    )
    prompt = (
        "Use only the movies listed below to answer the question. "
        "If none of them fits, say so.\n\n"
        f"{context}\n\nQuestion: {user_query}\nAnswer:"
    )
    return movies, generate_response(prompt)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("query", nargs="?", help="the question (asked for if left out)")
    parser.add_argument("--metric", choices=OPERATORS, default="l2")
    args = parser.parse_args()

    movies, answer = rag_query(args.query or input("Enter your query: "), args.metric)
    print("Retrieved movies:")
    for title, genre, _ in movies:
        print(f"  {title} ({genre})")
    print(f"\nResponse: {answer}")


if __name__ == "__main__":
    main()
