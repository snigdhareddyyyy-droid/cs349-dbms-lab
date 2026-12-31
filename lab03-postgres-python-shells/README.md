# Lab 3: PostgreSQL shells in Python

## Problem statement

*Reconstructed from the starter code.*

Write two command-line programs that talk to PostgreSQL through `psycopg2`.

**A. Schema shell (`pgshell.py`).** Build a small version of `psql` that connects
to a database and answers questions about its schema from the system catalogs:

| Command | Action |
|---|---|
| `\connect <host> <port> <db> <user> <password>` | connect to a database |
| `\ddl <file.sql>` | run a SQL file |
| `\d` | list the tables |
| `\f` | list pairs (r, s) where table r has a foreign key to table s |
| `\s` | list the tables in topological order of their foreign keys, so that every table comes after the tables it references |
| `\q` | quit |

The topological order has to be computed in SQL, with a recursive query.

**B. Calendar shell (`calendar_shell.py`).** Store events and invitations in
PostgreSQL. Deleting an event also deletes its invitations.

| Command | Action |
|---|---|
| `connect <host> <port> <db> <user> <password>` | connect and create the tables |
| `add <date> <start time> <end time> <title>` | add an event |
| `list all`, `list today` | show events |
| `delete <ID>` | delete an event |
| `invite <ID> <email>`, `drop <ID> <email>` | add or remove an invitation |

## Run

```bash
pip install -r requirements.txt
createdb lab3
python pgshell.py
```

Then, inside the shell, for example:

```
\connect localhost 5432 lab3 your_username your_password
\ddl university_ddl.sql
\s
```

The calendar starts with `python calendar_shell.py`.

## Improvements

- Foreign keys are read from `pg_constraint`. The first version joined
  `information_schema` views on the constraint name, which is only unique within
  one table, so it could pair unrelated tables.
- The topological sort no longer loops or leaves tables out when foreign keys form
  a cycle. It prints a warning instead.
- Wrong input or a missing connection shows a message instead of ending the program.
- `delete` and `drop` say so when nothing matched, and an event must end after it starts.
