"""Q2: find the most active and the suspicious users (DataFrame API).

Usage: python q2_fraud_detection.py data/transactions.csv
"""
import sys

from pyspark.sql import SparkSession
from pyspark.sql import functions as F

MAX_TRANSACTIONS = 5000
MAX_CITIES = 10
MAX_FAILED = 50

# An explicit schema avoids the extra pass over the file that inferSchema needs.
SCHEMA = """
    txn_id STRING, user_id STRING, merchant STRING, amount DOUBLE,
    city STRING, timestamp TIMESTAMP, status STRING
"""


def print_users(title, users):
    print(title)
    for row in users.select("user_id").orderBy("user_id").limit(10).collect():
        print(row["user_id"])
    print()


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)

    spark = SparkSession.builder.appName("FraudTransactions").getOrCreate()
    spark.sparkContext.setLogLevel("ERROR")
    try:
        transactions = spark.read.csv(sys.argv[1], header=True, schema=SCHEMA)

        # Both parts use the same per-user statistics, so compute them once.
        stats = transactions.groupBy("user_id").agg(
            F.count("txn_id").alias("total_txns"),
            F.countDistinct("city").alias("distinct_cities"),
            F.count(F.when(F.col("status") == "FAILED", 1)).alias("failed_txns"),
        ).cache()

        most = stats.agg(F.max("total_txns")).first()[0]
        print_users("Output for part B1:", stats.filter(F.col("total_txns") == most))

        print_users("Output for part B2:", stats.filter(
            (F.col("total_txns") > MAX_TRANSACTIONS)
            | (F.col("distinct_cities") > MAX_CITIES)
            | (F.col("failed_txns") > MAX_FAILED)
        ))
    finally:
        spark.stop()


if __name__ == "__main__":
    main()
