"""Local PostgreSQL connection and version-one HireIQ schema."""
import os
import ssl
from urllib.parse import urlsplit, unquote
from pathlib import Path
from contextlib import contextmanager

from dotenv import dotenv_values
from pg8000.native import Connection

ENV_PATH = Path(__file__).with_name(".env")
REQUIRED_TABLES = {"users", "resume_analyses", "interview_sessions"}


def cloud_mode():
    return os.getenv("HIREIQ_CLOUD") == "1"


@contextmanager
def db_connection(password=None):
    if cloud_mode():
        url = urlsplit(os.environ.get("DATABASE_URL", ""))
        if url.scheme not in ("postgres", "postgresql") or not (
            url.hostname and url.username and url.password and url.path.lstrip("/")
        ):
            raise RuntimeError("Configure DATABASE_URL.")
        # Enforce verified TLS for the managed database; never log its connection string.
        connection = Connection(
            user=unquote(url.username),
            password=unquote(url.password),
            host=url.hostname,
            port=url.port or 5432,
            database=unquote(url.path.lstrip("/")),
            timeout=15,
            ssl_context=ssl.create_default_context(),
        )
    else:
        if password is None:
            password = dotenv_values(ENV_PATH, interpolate=False).get("DB_PASSWORD")
        if not password:
            raise RuntimeError("Run setup_db.py first.")
        connection = Connection(
            user="hireiq_app", host="127.0.0.1", port=5432,
            database="hireiq", password=password, timeout=5,
        )
    try:
        yield connection
    finally:
        connection.close()


SCHEMA = (
    """CREATE TABLE IF NOT EXISTS public.users (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        email VARCHAR(254) NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT users_email_lowercase CHECK (email = lower(email))
    )""",
    """CREATE TABLE IF NOT EXISTS public.resume_analyses (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        user_id BIGINT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
        job_description TEXT NOT NULL,
        result JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    )""",
    """CREATE TABLE IF NOT EXISTS public.interview_sessions (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        user_id BIGINT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
        job_description TEXT NOT NULL,
        result JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    )""",
    """CREATE INDEX IF NOT EXISTS resume_analyses_user_created_idx
       ON public.resume_analyses (user_id, created_at DESC)""",
    """CREATE INDEX IF NOT EXISTS interview_sessions_user_created_idx
       ON public.interview_sessions (user_id, created_at DESC)""",
)


def get_tables(conn):
    rows = conn.run("""
        SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
        ORDER BY table_name
    """)
    return sorted(REQUIRED_TABLES.intersection(row[0] for row in rows))


def initialize_schema(password=None):
    """Idempotent initialization; do not drop or overwrite records."""
    with db_connection(password) as conn:
        conn.run("BEGIN")
        try:
            for statement in SCHEMA:
                conn.run(statement)
            tables = get_tables(conn)
            if set(tables) != REQUIRED_TABLES:
                raise RuntimeError("Required tables were not created.")
            conn.run("COMMIT")
        except Exception:
            try:
                conn.run("ROLLBACK")
            except Exception:
                pass
            raise
        return tables


def status():
    with db_connection() as conn:
        conn.run("SELECT 1")
        tables = get_tables(conn)
    return {"connected": True, "tables_ready": set(tables) == REQUIRED_TABLES, "tables": tables}
