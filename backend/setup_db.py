"""Run once (or repeat safely) to set up the local database."""
import getpass
from pathlib import Path

from dotenv import set_key
from database import ENV_PATH, initialize_schema


def ensure_ignore():
    # Keep existing project rules; never put local secrets in the update archive.
    ignore = Path(__file__).resolve().parent.parent / ".gitignore"
    existing = ignore.read_text(encoding="utf-8-sig") if ignore.exists() else ""
    required = [".env", ".venv/", "__pycache__/", "*.pyc"]
    missing = [line for line in required if line not in existing.splitlines()]
    if missing:
        with ignore.open("a", encoding="utf-8") as f:
            f.write("\n" + "\n".join(missing) + "\n")


def main():
    print("Connecting to local PostgreSQL database hireiq as hireiq_app.")
    password = getpass.getpass("Database password (hidden): ")
    if not password:
        print("No password entered. Run this script again.")
        return 1
    try:
        tables = initialize_schema(password)
        ensure_ignore()
        # Save only the verified password, preserving existing Gemini settings.
        set_key(str(ENV_PATH), "DB_PASSWORD", password, quote_mode="always")
    except Exception as exc:
        details = exc.args[0] if exc.args and isinstance(exc.args[0], dict) else {}
        code = details.get("C")
        label = f" (SQLSTATE {code})" if isinstance(code, str) and len(code) == 5 and code.isalnum() else ""
        print(f"Database setup failed{label}. Error type: {type(exc).__name__}.")
        print("Check the PostgreSQL service, hireiq_app password and database ownership.")
        return 1
    print("Database connected successfully.")
    print("Tables ready: " + ", ".join(tables))
    print("Database password saved in backend/.env (do not share or commit it).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
