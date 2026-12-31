# CS 349 DBMS Lab

My solutions to the lab exercises of CS 349, the Database Management Systems lab
(Spring 2026). The code was cleaned up after the course: bugs
were fixed and problem statements added.

| Lab | Topic | Built with |
|---|---|---|
| [Lab 3](lab03-postgres-python-shells) | Schema inspector and calendar shells | Python, psycopg2 |
| [Lab 4](lab04-course-registration) | Course registration web app | Node.js, Express, EJS |
| [Lab 5](lab05-expense-splitter) | Expense splitting app | Express, React |
| [Lab 6](lab06-mobile-shopping-app) | Mobile shopping app | Express, React Native (Expo) |
| [Lab 7](lab07-spark-analytics) | Batch analytics on text and CSV data | PySpark |
| [Kafka lab](kafka-stock-pipeline) | Streaming stock prices to a live dashboard | Kafka, Node.js, Chart.js |
| [Lab 9](lab09-vector-search-rag) | Vector search and question answering | pgvector, Ollama |
| [Lab 10](lab10-indexing-query-plans) | Indexes and query plans | PostgreSQL `EXPLAIN` |

Each folder has its own README with the problem statement, how to run it, and
what was improved over the version I submitted. The problem statements are in my
own words. Labs 1, 2 and 8 are not included, and the Kafka lab had no number.

## Requirements

- PostgreSQL (tested with version 18), plus the pgvector extension for lab 9
- Node.js 20.6 or later for labs 4, 5, 6 and the Kafka lab
- Python 3.9 or later for labs 3, 7 and 9
- Java 17 or later for Spark (lab 7), Docker for Kafka, Ollama for lab 9

For the Python labs, use a virtual environment:

```bash
python3 -m venv .venv && source .venv/bin/activate
```

Passwords and other settings are read from `.env` files or environment
variables. Copy the `.env.example` file of a lab to `.env` and fill it in.

## Credits

Labs 4, 5, 6 and 9 were done in pairs. Starter code and the datasets in the
repository were provided by the course.
