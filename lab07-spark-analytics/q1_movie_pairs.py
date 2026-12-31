"""Q1: the five pairs of movies that appear together in the most lines (RDD API).

Usage: python q1_movie_pairs.py data/movies.txt
"""
import sys
from itertools import combinations

from pyspark import SparkContext


def create_pairs(line):
    """Return every unordered pair of distinct movies on one line.

    Sorting makes (A, B) and (B, A) the same key.
    """
    movies = sorted({movie.strip() for movie in line.split(",") if movie.strip()})
    return combinations(movies, 2)


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)

    sc = SparkContext(appName="MoviePairs")
    sc.setLogLevel("ERROR")
    try:
        pair_counts = (
            sc.textFile(sys.argv[1])
            .flatMap(create_pairs)
            .map(lambda pair: (pair, 1))
            .reduceByKey(lambda a, b: a + b)
        )
        # Most frequent first, ties in alphabetical order. takeOrdered keeps
        # five rows per partition instead of sorting the whole dataset.
        for (first, second), count in pair_counts.takeOrdered(5, key=lambda x: (-x[1], x[0])):
            print(f"{first}, {second}, {count}")
    finally:
        sc.stop()


if __name__ == "__main__":
    main()
