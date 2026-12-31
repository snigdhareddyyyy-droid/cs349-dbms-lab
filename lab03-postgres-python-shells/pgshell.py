"""A tiny psql-like shell that inspects a PostgreSQL schema.

Commands
    \\connect <host> <port> <db> <user> <password>
    \\ddl <file.sql>   run a SQL file
    \\d                list user tables
    \\f                list foreign-key dependencies (r references s)
    \\s                list tables in foreign-key topological order
    \\q                quit
"""
import psycopg2 as pg
from tabulate import tabulate

# Foreign keys are read from pg_constraint instead of information_schema:
# constraint names are only unique per table in PostgreSQL, so joining the
# information_schema views on constraint_name alone can pair unrelated tables.
FK_EDGES = """
    SELECT DISTINCT child.relname AS r, parent.relname AS s
    FROM pg_constraint c
    JOIN pg_class child      ON child.oid = c.conrelid
    JOIN pg_class parent     ON parent.oid = c.confrelid
    JOIN pg_namespace n      ON n.oid = child.relnamespace
    WHERE c.contype = 'f' AND n.nspname = 'public'
    ORDER BY r, s
"""

# depth(table) = length of the longest foreign-key chain below it. Every table
# is therefore printed after all the tables it references. The path array stops
# the recursion on cycles, and self-references are ignored.
FK_TOPOSORT = """
    WITH RECURSIVE tables AS (
        SELECT c.oid, c.relname
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
    ),
    fk AS (
        SELECT DISTINCT conrelid AS child, confrelid AS parent
        FROM pg_constraint
        WHERE contype = 'f' AND conrelid <> confrelid
    ),
    walk AS (
        SELECT oid, 0 AS depth, ARRAY[oid] AS path
        FROM tables
        WHERE NOT EXISTS (SELECT 1 FROM fk WHERE fk.child = tables.oid)

        UNION ALL

        SELECT fk.child, walk.depth + 1, walk.path || fk.child
        FROM walk
        JOIN fk ON fk.parent = walk.oid
        WHERE NOT fk.child = ANY (walk.path)
    )
    SELECT t.relname
    FROM tables t
    LEFT JOIN walk w ON w.oid = t.oid
    GROUP BY t.relname
    ORDER BY MAX(w.depth) NULLS LAST, t.relname
"""


class PGShell:
    def __init__(self, hostname, port, database, username, password):
        self.conn = pg.connect(
            host=hostname,
            port=port,
            dbname=database,
            user=username,
            password=password,
        )

    def close(self):
        self.conn.close()

    def _query(self, query):
        # "with conn" commits on success and rolls back on error.
        with self.conn, self.conn.cursor() as cursor:
            cursor.execute(query)
            return cursor.fetchall()

    def loadSchema(self, filename):
        """Run every statement of a SQL file in one transaction."""
        with open(filename) as f, self.conn, self.conn.cursor() as cursor:
            cursor.execute(f.read())

    def getTables(self):
        """Print all non-system tables."""
        rows = self._query("""
            SELECT table_name
            FROM information_schema.tables
            WHERE table_schema NOT IN ('information_schema', 'pg_catalog')
              AND table_type = 'BASE TABLE'
            ORDER BY table_name
        """)
        print(tabulate(rows, headers=["tables"], tablefmt="grid"))

    def printForeignKeys(self):
        """Print pairs (r, s) where table r references table s."""
        print(tabulate(self._query(FK_EDGES), headers=["r", "s"], tablefmt="grid"))

    def print_fk_toposort(self):
        """Print tables so that referenced tables come before referencing ones."""
        rows = self._query(FK_TOPOSORT)
        position = {name: i for i, (name,) in enumerate(rows)}
        broken = [
            (r, s) for r, s in self._query(FK_EDGES)
            if r != s and r in position and s in position and position[s] > position[r]
        ]
        print(tabulate(rows, headers=["tables"], tablefmt="grid"))
        if broken:
            print("Warning: foreign keys form a cycle, so no exact order exists.")
            print("Not satisfied:", ", ".join(f"{r} -> {s}" for r, s in broken))


dbconn = None


def parse_cmd(cmd):
    global dbconn
    parts = cmd.split()
    if not parts:
        return

    name, args = parts[0], parts[1:]
    if name == "\\q":
        if dbconn:
            dbconn.close()
        raise SystemExit
    if name == "\\connect":
        if len(args) != 5:
            raise ValueError("Usage: \\connect <host> <port> <db> <user> <password>")
        if dbconn:
            dbconn.close()
            dbconn = None
        dbconn = PGShell(*args)
        return
    if name not in ("\\ddl", "\\d", "\\f", "\\s"):
        raise ValueError(f"Invalid command: {name}")
    if dbconn is None:
        raise ValueError("Not connected. Use \\connect first.")

    if name == "\\ddl":
        if len(args) != 1:
            raise ValueError("Usage: \\ddl <file.sql>")
        dbconn.loadSchema(args[0])
    elif name == "\\d":
        dbconn.getTables()
    elif name == "\\f":
        dbconn.printForeignKeys()
    else:
        dbconn.print_fk_toposort()


def main():
    while True:
        try:
            parse_cmd(input("pgshell# ").strip())
        except EOFError:
            break
        except (pg.Error, OSError, ValueError) as e:
            print(f"Error: {e}")


if __name__ == "__main__":
    main()
