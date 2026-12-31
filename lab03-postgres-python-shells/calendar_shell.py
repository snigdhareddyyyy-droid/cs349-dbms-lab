"""A command-line calendar stored in PostgreSQL.

Commands
    connect <host> <port> <db> <user> <password>
    ddl                                     create the tables
    add <YYYY-MM-DD> <HH:MM> <HH:MM> <title>
    list all | list today
    delete <event id>
    invite <event id> <email>
    drop <event id> <email>
    quit
"""
import psycopg2 as pg
from tabulate import tabulate

SCHEMA = """
    CREATE TABLE IF NOT EXISTS events (
        id         SERIAL PRIMARY KEY,
        start_date DATE NOT NULL,
        start_time TIME NOT NULL,
        end_time   TIME NOT NULL,
        title      TEXT NOT NULL,
        CHECK (end_time > start_time)
    );

    CREATE TABLE IF NOT EXISTS invitations (
        event_id INTEGER REFERENCES events(id) ON DELETE CASCADE,
        email    TEXT NOT NULL,
        PRIMARY KEY (event_id, email)
    );
"""

HEADERS = ["ID", "start_date", "start_time", "end_time", "title"]


class CalendarShell:
    def __init__(self, hostname, port, database, username, password):
        self.conn = pg.connect(
            host=hostname,
            port=port,
            dbname=database,
            user=username,
            password=password,
        )
        print("Database connected successfully!")

    def close(self):
        self.conn.close()

    def _execute(self, query, params=None):
        """Run one statement in its own transaction and return the row count."""
        with self.conn, self.conn.cursor() as cursor:
            cursor.execute(query, params)
            return cursor.rowcount

    def _print_events(self, query):
        with self.conn, self.conn.cursor() as cursor:
            cursor.execute(query)
            print(tabulate(cursor.fetchall(), headers=HEADERS, tablefmt="grid"))

    def loadSchema(self):
        self._execute(SCHEMA)
        print("Schema loaded successfully!")

    # Event operations
    def addEvent(self, start_date, start_time, end_time, title):
        self._execute(
            "INSERT INTO events (start_date, start_time, end_time, title) "
            "VALUES (%s, %s, %s, %s)",
            (start_date, start_time, end_time, title),
        )
        print("Event added successfully!")

    def listAllEvents(self):
        self._print_events("""
            SELECT id, start_date, start_time, end_time, title
            FROM events
            ORDER BY start_date, start_time
        """)

    def listTodayEvents(self):
        self._print_events("""
            SELECT id, start_date, start_time, end_time, title
            FROM events
            WHERE start_date = CURRENT_DATE
            ORDER BY start_time
        """)

    def deleteEvent(self, event_id):
        # Invitations go with the event through ON DELETE CASCADE.
        if self._execute("DELETE FROM events WHERE id = %s", (event_id,)):
            print(f"Event {event_id} deleted successfully!")
        else:
            print(f"No event with ID {event_id}.")

    # Invitation operations
    def invite(self, event_id, email):
        self._execute(
            "INSERT INTO invitations (event_id, email) VALUES (%s, %s)",
            (event_id, email),
        )
        print(f"Invited {email} to event {event_id}.")

    def dropInvite(self, event_id, email):
        removed = self._execute(
            "DELETE FROM invitations WHERE event_id = %s AND email = %s",
            (event_id, email),
        )
        if removed:
            print(f"Removed the invitation of {email} to event {event_id}.")
        else:
            print(f"{email} is not invited to event {event_id}.")


myCalendar = None


def parse_cmd(cmd):
    global myCalendar
    tokens = cmd.split()
    if not tokens:
        return

    name, args = tokens[0], tokens[1:]
    if name == "quit":
        if myCalendar:
            myCalendar.close()
        raise SystemExit
    if name == "connect":
        if len(args) != 5:
            raise ValueError("Usage: connect <host> <port> <db> <user> <password>")
        if myCalendar:
            myCalendar.close()
            myCalendar = None
        myCalendar = CalendarShell(*args)
        return
    if name not in ("ddl", "add", "list", "delete", "invite", "drop"):
        raise ValueError(f"Invalid command: {name}")
    if myCalendar is None:
        raise ValueError("Not connected")

    if name == "ddl":
        myCalendar.loadSchema()
    elif name == "add":
        if len(args) < 4:
            raise ValueError("Usage: add <date> <start time> <end time> <title>")
        myCalendar.addEvent(args[0], args[1], args[2], " ".join(args[3:]))
    elif name == "list":
        if args == ["all"]:
            myCalendar.listAllEvents()
        elif args == ["today"]:
            myCalendar.listTodayEvents()
        else:
            raise ValueError("Usage: list all | list today")
    elif name == "delete":
        if len(args) != 1:
            raise ValueError("Usage: delete <ID>")
        myCalendar.deleteEvent(int(args[0]))
    elif name == "invite":
        if len(args) != 2:
            raise ValueError("Usage: invite <ID> <email>")
        myCalendar.invite(int(args[0]), args[1])
    else:
        if len(args) != 2:
            raise ValueError("Usage: drop <ID> <email>")
        myCalendar.dropInvite(int(args[0]), args[1])


def main():
    while True:
        try:
            parse_cmd(input("calendar# ").strip())
        except EOFError:
            break
        except (pg.Error, ValueError) as e:
            print(f"Error: {str(e).strip()}")


if __name__ == "__main__":
    main()
