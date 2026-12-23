"""Create a persistent local JWT signing secret without displaying it."""
import secrets
from dotenv import dotenv_values, set_key
from database import ENV_PATH
from setup_db import ensure_ignore


def main():
    ensure_ignore()
    cfg = dotenv_values(ENV_PATH, interpolate=False)
    if not cfg.get("DB_PASSWORD"):
        print("Database is not configured. Run setup_db.py first.")
        return 1
    existing = cfg.get("JWT_SECRET")
    if existing:
        if len(existing) < 43:
            print("Existing JWT_SECRET is too short. Remove that entry locally and rerun this script.")
            return 1
        print("Authentication is already configured.")
        return 0
    success, _, _ = set_key(str(ENV_PATH), "JWT_SECRET", secrets.token_urlsafe(48), quote_mode="always")
    if not success:
        print("Authentication setup could not save the secret.")
        return 1
    print("Authentication configured successfully.")
    print("Keep backend/.env private.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
