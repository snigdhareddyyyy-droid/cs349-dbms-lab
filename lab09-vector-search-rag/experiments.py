"""Compare distance metrics and index types on the movie embeddings.

For each combination this prints the index build time, the average query time,
recall@5 (the share of the exact top 5 that was found) and whether the planner
really used the index.
"""

import time

from config import connect
from model import get_embedding, to_vector
from rag import OPERATORS

QUERIES = [
    "Top 5 thriller movies",
    "Top 5 horror movies",
    "Top 5 comedy movies",
    "Top 5 action movies",
    "Sci-fi adventure in space with aliens",
    "Documentary about nature and wild animals",
]
TOP_K = 5
REPEATS = 20

# IVFFlat has no operator class for L1.
INDEXES = {
    "hnsw": ("l2", "inner", "l1", "cosine"),
    "ivfflat": ("l2", "inner", "cosine"),
}
OP_CLASS = {"l2": "vector_l2_ops", "inner": "vector_ip_ops",
            "l1": "vector_l1_ops", "cosine": "vector_cosine_ops"}


def run_searches(cur, metric, vectors):
    """Return the titles found per query, the average time in ms, and the plan type."""
    sql = f"""SELECT id, series_title FROM imdb_staging
              ORDER BY embedding {OPERATORS[metric]} %s::vector LIMIT {TOP_K}"""

    cur.execute("EXPLAIN " + sql, (vectors[0],))
    plan = "\n".join(row[0] for row in cur.fetchall())
    uses_index = "Index Scan" in plan

    found, elapsed = [], 0.0
    for vector in vectors:
        cur.execute(sql, (vector,))  # warm the cache, not timed
        found.append(cur.fetchall())
        for _ in range(REPEATS):
            start = time.perf_counter()
            cur.execute(sql, (vector,))
            cur.fetchall()
            elapsed += time.perf_counter() - start
    return found, 1000 * elapsed / (len(vectors) * REPEATS), uses_index


def recall(exact, found):
    hits = sum(len(set(e) & set(f)) for e, f in zip(exact, found))
    return hits / sum(len(e) for e in exact)


def main():
    vectors = [to_vector(get_embedding(q)) for q in QUERIES]
    conn = connect()
    conn.autocommit = True
    cur = conn.cursor()
    cur.execute("DROP INDEX IF EXISTS imdb_hnsw_idx, imdb_ivfflat_idx")
    cur.execute("VACUUM ANALYZE imdb_staging")

    print("| Metric | Index | Build (s) | Avg query (ms) | Recall@5 | Index used |")
    print("|---|---|---|---|---|---|")
    exact = {}
    for metric in OPERATORS:
        exact[metric], ms, _ = run_searches(cur, metric, vectors)
        print(f"| {metric} | none | - | {ms:.2f} | 1.00 | - |")

        for index, metrics in INDEXES.items():
            if metric not in metrics:
                print(f"| {metric} | {index} | not supported | | | |")
                continue
            options = " WITH (lists = 100)" if index == "ivfflat" else ""
            start = time.perf_counter()
            cur.execute(
                f"CREATE INDEX imdb_{index}_idx ON imdb_staging "
                f"USING {index} (embedding {OP_CLASS[metric]}){options}"
            )
            build = time.perf_counter() - start
            found, ms, used = run_searches(cur, metric, vectors)
            print(f"| {metric} | {index} | {build:.2f} | {ms:.2f} "
                  f"| {recall(exact[metric], found):.2f} | {'yes' if used else 'no'} |")
            cur.execute(f"DROP INDEX imdb_{index}_idx")

    print("\nExact top 5 per query:")
    for i, query in enumerate(QUERIES):
        print(f"\n{query}")
        for metric in OPERATORS:
            print(f"  {metric}: " + "; ".join(title for _, title in exact[metric][i]))
    conn.close()


if __name__ == "__main__":
    main()
