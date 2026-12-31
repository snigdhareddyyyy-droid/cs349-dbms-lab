# Lab 4: Course registration web app

## Problem statement

*Reconstructed from the starter code.*

Build a course registration site with Node.js, Express, EJS and PostgreSQL. Users
log in as a student or an instructor.

**Students** see the available courses and their own registrations, and can
register for or drop a course. A registration must be refused when

- the course is full,
- the student is already registered, or
- it would take the student above 24 credits.

**Instructors** see the courses they teach and the students in each, and can add
or remove students in their own courses.

The number of free seats and the registrations must always agree, also when
several students register at the same moment.

## Run

```bash
createdb course_registration
psql -d course_registration -f DDL.sql -f data.sql
cp .env.example .env
npm install
npm start
```

Fill in `.env` before the last step. The site runs at http://localhost:3000. The
sample users are `student1`, `student2` and the instructors in `data.sql`, all
with the password `password`.

## Improvements

- The student pages now work. They read the user from the wrong session field
  before, so no student could see or register for a course.
- Registration locks the rows it checks, so two students can no longer take the
  last seat and parallel requests can no longer pass the credit limit.
- Instructors can only change their own courses. Before, any instructor could
  change any course by sending another course ID.
- Passwords are stored as bcrypt hashes instead of plain text.
- Every error is answered with a message. Some requests used to hang.
