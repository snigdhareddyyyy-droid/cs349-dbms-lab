# Lab 10: Indexing and query plans

## Problem statement

Use `EXPLAIN` and `EXPLAIN ANALYZE` to see how PostgreSQL runs queries, and explain
the plans.

**Part 1: a slow lookup.** A table of 10,000 cricket deliveries has no index.
Measure a bulk insert and a lookup by `ball_id`, add an index, and measure both again.

**Part 2: a slow registration portal.** On the large university database, find a
query for each of these plans and explain it:

1. a sequential scan,
2. an `AND` of two conditions where an index serves only one,
3. a bitmap index scan,
4. an index nested loops join.

Then measure a bulk insert with and without a primary key, and compare `EXISTS`,
`IN`, `NOT IN` and `NOT EXISTS`, also when the subquery returns a `NULL`.

## Run

Download the data (it is not in this repository) from
[db-book.com](https://www.db-book.com/university-lab-dir/sample_tables-dir/largeRelations/largeRelationsInsertFile.sql)
into this folder. Then:

```bash
createdb univ
psql -d univ -q -1 -f DDL.sql -f largeRelationsInsertFile.sql
psql -d univ -a -f part1_ipl_index.sql
psql -d univ -a -f part2_university_plans.sql
```

The complete output is in [part1_output.txt](part1_output.txt) and
[part2_output.txt](part2_output.txt), from PostgreSQL 18.3 on a Mac. Times and plans
can differ on other machines and versions.

## Part 1: results

| Operation | Without index | With index |
|---|---|---|
| Look up `ball_id = 1000` | 0.20 ms, sequential scan | 0.01 ms, index scan |
| Insert 10,000 rows | 3.7 ms | 6.8 ms |

- **Lookup.** Without an index, PostgreSQL reads all 10,000 rows and throws away
  9,999 of them. The B-tree leads straight to the one matching row.
- **Insert.** Every new row also needs an entry in the index, so inserting takes
  almost twice as long. An index is worth it when the table is read often enough.
- The table is small and in memory, so even the sequential scan is quick. It gets
  slower in proportion to the size of the table, and the index lookup hardly does.

## Part 2: results

**2.1 Sequential scan.** `takes WHERE grade = 'A+'` has no index to use. It also
matches 3,318 of 30,000 rows, spread over the whole table. For a large share of a
table, or for a very small table, reading everything in order is the cheapest plan.

**2.2 Index for one condition.** In `id = '1000' AND grade = 'A+'`, the primary key
starts with `id`, so it finds the student's roughly 15 rows (`Index Cond`). `grade`
is in no index, so it is checked on those rows afterwards (`Filter`).

**2.3 Bitmap index scan.** After adding an index on `course_id`, the query for
course 362 finds 980 rows. A bitmap scan first collects the matching pages from the
index and then reads each page once, in order. A plain index scan would jump back
and forth between pages. This suits results that are too large for an index scan and
too small for a sequential scan.

**2.4 Index nested loops join.** The query joins the students named Zander with
`takes`. `student` is the outer table and gives 5 rows. For each one, the primary key
of `takes` finds the matching rows. This is fast because the outer side is so small.
Without that index, each student would need a scan of all 30,000 rows, and PostgreSQL
would choose a hash join.

**2.5 and 2.6 Primary key.** Inserting 30,000 rows took about 7 ms without
constraints and about 70 ms with the five-column primary key (six runs each). For each
row PostgreSQL has to find the place in the B-tree, check that the key is new, and
write the entry. The cost is justified: without it, a student could be registered
twice, and lookups by student would need a full scan.

**2.7 and 2.8 `EXISTS` and `IN`.** Both give exactly the same plan, a nested loop semi
join, which stops at the first match for each course. PostgreSQL turns both into the
same join, so rewriting one as the other gains nothing.

**2.9 The `NOT IN` trap.**

| Query | Departments without instructors |
|---|---|
| `NOT IN` | 3 |
| `NOT IN`, after adding an instructor with department `NULL` | **0** |
| `NOT EXISTS`, with the same instructor | 3 |

`x NOT IN (a, NULL)` means `x <> a AND x <> NULL`. The second part is never true, only
unknown, so the condition can never be true and no row is returned. The plan does not
change, only the answer does. `NOT EXISTS` just asks whether a matching row exists, and
a `NULL` never matches, so the answer stays right.

`NOT EXISTS` also gets a better plan. It becomes a hash anti join, while `NOT IN` needs a
subplan because of its `NULL` rule. `NOT EXISTS` is the safer choice.

## Improvements

- All queries are in scripts that can be run again, with the full output saved.
- 2.4 now shows an index nested loops join. My submitted query gave a hash join.
- 2.9 includes the counts, which show the wrong answer of `NOT IN`.
- The extra instructor is added in a transaction that is rolled back.
