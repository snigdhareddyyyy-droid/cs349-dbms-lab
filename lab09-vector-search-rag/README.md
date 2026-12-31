# Lab 9: Vector search and question answering

## Problem statement

Search 1,000 IMDB movies by meaning instead of by keyword, and use the result to
answer questions with a language model (retrieval-augmented generation, RAG).

1. Load the movies into PostgreSQL. Create an embedding of each plot overview with a
   local model in Ollama, and store it in a pgvector column.
2. For a question, embed the question and fetch the 5 movies with the closest vectors.
3. Give these movies to a chat model as context and let it write the answer.
4. Compare the distance operators L2 (`<->`), inner product (`<#>`), L1 (`<+>`) and
   cosine (`<=>`), and compare no index with HNSW and IVFFlat indexes (100 lists).

| File | Purpose |
|---|---|
| `config.py` | settings from environment variables |
| `model.py` | loads the CSV file and stores the embeddings |
| `rag.py` | answers a question |
| `experiments.py` | compares metrics and indexes |

## Run

You need the [pgvector](https://github.com/pgvector/pgvector) extension, a running
[Ollama](https://ollama.com), and the file `imdb_top_1000.csv` in this folder. It is
the "IMDB Movies Dataset" on Kaggle and is not in this repository.

```bash
ollama pull smollm2:135m
createdb movies
pip install -r requirements.txt
export PGUSER=your_username PGPASSWORD=your_password
python model.py
python rag.py "Sci-fi adventure in space with aliens"
python experiments.py
```

`model.py` replaces the table `imdb_staging` if it exists. `rag.py` takes
`--metric l2`, `inner`, `l1` or `cosine`. To use a real embedding model, set these
before running `model.py`:

```bash
ollama pull nomic-embed-text
export EMBED_MODEL=nomic-embed-text EMBEDDING_DIM=768
```

## Results

Average over 6 questions, 20 runs each, on a Mac with PostgreSQL 18.3. Recall is the
share of the exact top 5 that the index found.

| Metric | Index | `smollm2:135m`: time | recall | `nomic-embed-text`: time | recall |
|---|---|---|---|---|---|
| L2 | none | 1.37 ms | 1.00 | 1.58 ms | 1.00 |
| L2 | HNSW | 0.32 ms | 1.00 | 0.53 ms | 0.97 |
| L2 | IVFFlat | 0.16 ms | 0.47 | 0.19 ms | 0.27 |
| Inner product | none | 1.36 ms | 1.00 | 1.55 ms | 1.00 |
| Inner product | HNSW | 0.28 ms | 1.00 | 0.50 ms | 1.00 |
| Inner product | IVFFlat | 0.16 ms | 0.20 | 0.20 ms | 0.17 |
| L1 | none | 1.25 ms | 1.00 | 1.40 ms | 1.00 |
| L1 | HNSW | 0.29 ms | 1.00 | 0.42 ms | 1.00 |
| Cosine | none | 1.38 ms | 1.00 | 1.57 ms | 1.00 |
| Cosine | HNSW | 0.31 ms | 1.00 | 0.55 ms | 1.00 |
| Cosine | IVFFlat | 0.16 ms | 0.47 | 0.19 ms | 0.17 |

### What I learned

- **The embedding model matters most.** `smollm2:135m` is a small chat model. Its
  vectors hardly separate the questions: *Vizontele*, *Inception* and *The Perks of
  Being a Wallflower* come up for almost everything. With the same code,
  `nomic-embed-text` finds *Interstellar*, *District 9*, *Arrival*, *Gravity* and
  *Planet of the Apes* for "Sci-fi adventure in space with aliens".
- **HNSW is the better index here.** It is 3 to 5 times as fast as no index and finds
  almost the same movies. IVFFlat is faster still but misses most of them, because it
  searches only 1 of its 100 lists by default. Raising `ivfflat.probes` or using fewer
  lists would help.
- **No index is needed at this size.** An exact search of 1,000 rows takes under 2 ms.
- **The metric matters less.** L2 and cosine give nearly the same movies. IVFFlat has
  no support for L1.
- **The answers are not reliable.** `smollm2:135m` often invents titles or years even
  when the retrieved movies are good, so `rag.py` prints those too. A larger
  `CHAT_MODEL` should do better.
- Questions such as "Top 5 thriller movies" suit SQL better than vector search. Only
  the overview is embedded, not the genre or the rating.

## Improvements

- The database password is no longer in the code.
- `experiments.py` prints its summary, which used to be calculated and never shown. It
  also measures recall and checks that the index is really used.
- Errors stop the program instead of being recorded as a time of 0.
- Movies have an `id` column. The first version updated rows by their physical position.
- The embedding model and the chat model can be chosen separately.
