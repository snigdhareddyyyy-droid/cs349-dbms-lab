-- Part 2: query plans on the large university database.
-- Run with: psql -d univ -a -f part2_university_plans.sql

-- The planner needs up-to-date statistics.
ANALYZE;

-- 2.1 Sequential scan
EXPLAIN SELECT * FROM takes WHERE grade = 'A+';

-- 2.2 AND of two predicates, index used for only one of them
EXPLAIN SELECT * FROM takes WHERE id = '1000' AND grade = 'A+';

-- 2.3 Bitmap index scan
DROP INDEX IF EXISTS idx_takes_course;
CREATE INDEX idx_takes_course ON takes (course_id);
EXPLAIN SELECT * FROM takes WHERE course_id = '362';
DROP INDEX idx_takes_course;

-- 2.4 Index nested loops join
EXPLAIN
SELECT s.name, t.course_id, t.grade
FROM student s JOIN takes t ON t.id = s.id
WHERE s.name = 'Zander';

-- 2.5 Bulk insert without constraints
DROP TABLE IF EXISTS takes2;
CREATE TABLE takes2 (
    id        VARCHAR(5),
    course_id VARCHAR(8),
    sec_id    VARCHAR(8),
    semester  VARCHAR(6),
    year      NUMERIC(4,0),
    grade     VARCHAR(2)
);
EXPLAIN ANALYZE INSERT INTO takes2 SELECT * FROM takes;

-- 2.6 The same insert with a primary key
DROP TABLE takes2;
CREATE TABLE takes2 (
    id        VARCHAR(5),
    course_id VARCHAR(8),
    sec_id    VARCHAR(8),
    semester  VARCHAR(6),
    year      NUMERIC(4,0),
    grade     VARCHAR(2),
    PRIMARY KEY (id, course_id, sec_id, semester, year)
);
EXPLAIN ANALYZE INSERT INTO takes2 SELECT * FROM takes;
DROP TABLE takes2;

-- 2.7 Courses that somebody has taken, with EXISTS
EXPLAIN
SELECT count(*) FROM course c
WHERE EXISTS (SELECT * FROM takes t WHERE t.course_id = c.course_id);

-- 2.8 The same with IN
EXPLAIN
SELECT count(*) FROM course c
WHERE c.course_id IN (SELECT course_id FROM takes t);

-- 2.9 Departments without instructors: NOT IN and NULL.
-- The transaction is rolled back, so the extra instructor does not stay.
BEGIN;

EXPLAIN
SELECT count(*) FROM department d
WHERE d.dept_name NOT IN (SELECT dept_name FROM instructor);

SELECT count(*) AS not_in_before_null FROM department d
WHERE d.dept_name NOT IN (SELECT dept_name FROM instructor);

INSERT INTO instructor VALUES ('99999', 'foo', NULL, 99999);

EXPLAIN
SELECT count(*) FROM department d
WHERE d.dept_name NOT IN (SELECT dept_name FROM instructor);

SELECT count(*) AS not_in_after_null FROM department d
WHERE d.dept_name NOT IN (SELECT dept_name FROM instructor);

EXPLAIN ANALYZE
SELECT count(*) FROM department d
WHERE NOT EXISTS (SELECT 1 FROM instructor i WHERE i.dept_name = d.dept_name);

SELECT count(*) AS not_exists_after_null FROM department d
WHERE NOT EXISTS (SELECT 1 FROM instructor i WHERE i.dept_name = d.dept_name);

ROLLBACK;
