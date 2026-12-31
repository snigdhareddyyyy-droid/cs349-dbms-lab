# Lab 7: Analytics with PySpark

## Problem statement

*Reconstructed from the starter code.*

**Q1. Movie pairs (RDD API).** Each line of `movies.txt` is a comma-separated list
of movies that belong together. Find the five pairs of movies that appear together
on the most lines. (A, B) and (B, A) are the same pair.

**Q2. Fraud detection (DataFrame API).** `transactions.csv` holds card transactions
with user, merchant, amount, city, time and status.

1. Find the users with the highest number of transactions.
2. Find suspicious users: more than 5000 transactions, more than 10 different
   cities, or more than 50 failed transactions.

Print the first 10 users of each result, ordered by user ID.

## Run

Spark needs Java 17 or later.

```bash
pip install -r requirements.txt
python q1_movie_pairs.py data/movies.txt
python q2_fraud_detection.py data/transactions.csv
```

## Results

| Movie pair | Lines |
|---|---|
| InsideOut, Up | 3 |
| KnivesOut, MurderOnTheOrientExpress | 3 |
| Prisoners, Zodiac | 3 |
| SteveJobs, TheSocialNetwork | 3 |
| AQuietPlace, BirdBox | 2 |

The most active user is `U120019` with 6 transactions. Nobody is suspicious in this
sample: no user has more than 6 cities or 3 failed transactions. Both
answers were checked against a plain Python program.

## Improvements

- The CSV file is read with an explicit schema, which saves a pass over the data.
- The limits are named constants, and ties are broken by name so that the output is
  always the same.
- A movie listed twice on a line is counted once.
