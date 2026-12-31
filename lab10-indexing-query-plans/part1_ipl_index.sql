-- Part 1: what an index does to a lookup and to a bulk insert.
-- Run with: psql -d univ -a -f part1_ipl_index.sql

DROP TABLE IF EXISTS ipl_deliveries;
CREATE TABLE ipl_deliveries (
    ball_id     INT,
    runs_scored INT
);

-- 1.1 Bulk insert into a table without an index
EXPLAIN ANALYZE
WITH RECURSIVE deliveries AS (
    SELECT 1 AS ball_id, 2 AS runs_scored
    UNION ALL
    SELECT ball_id + 1, runs_scored + 1 FROM deliveries WHERE ball_id < 10000
)
INSERT INTO ipl_deliveries SELECT * FROM deliveries;

ANALYZE ipl_deliveries;

-- 1.2 Look up one delivery without an index
EXPLAIN ANALYZE SELECT * FROM ipl_deliveries WHERE ball_id = 1000;

-- 1.3 Add the index
CREATE INDEX idx_ball_id ON ipl_deliveries (ball_id);

-- 1.4 The same lookup with the index
EXPLAIN ANALYZE SELECT * FROM ipl_deliveries WHERE ball_id = 1000;

-- 1.5 Empty the table. VACUUM also clears the dead rows and index entries.
DELETE FROM ipl_deliveries;
VACUUM ipl_deliveries;
SELECT count(*) FROM ipl_deliveries;

-- 1.6 The same bulk insert, now with an index to maintain
EXPLAIN ANALYZE
WITH RECURSIVE deliveries AS (
    SELECT 1 AS ball_id, 2 AS runs_scored
    UNION ALL
    SELECT ball_id + 1, runs_scored + 1 FROM deliveries WHERE ball_id < 10000
)
INSERT INTO ipl_deliveries SELECT * FROM deliveries;
