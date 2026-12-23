"""Persistent attempt limits for the hosted portfolio, independent of process restarts."""
import os
from fastapi import HTTPException
from database import cloud_mode, db_connection

def quota(name, default, maximum):
    try:
        value = int(os.getenv(name, str(default)))
        if not 1 <= value <= maximum:
            raise ValueError
        return value
    except ValueError:
        raise RuntimeError(f"Invalid {name}.") from None

def initialize_limits():
    # Separate table; no local schema change in the original development workflow.
    with db_connection() as conn:
        conn.run("""CREATE TABLE IF NOT EXISTS public.demo_generation_budget (
            day DATE NOT NULL, bucket TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY (day, bucket)
        )""")

def reserve_generation(user_id):
    if not cloud_mode():
        return
    limits = [("all", quota("HIREIQ_GLOBAL_DAILY_LIMIT", 30, 1000)),
              (f"user:{int(user_id)}", quota("HIREIQ_USER_DAILY_LIMIT", 5, 100))]
    try:
        with db_connection() as conn:
            conn.run("BEGIN")
            try:
                # Fixed lock order prevents global/user lock inversion; rollback both on rejection.
                for bucket, limit in limits:
                    rows = conn.run("""
                        INSERT INTO public.demo_generation_budget (day, bucket, attempts)
                        VALUES ((NOW() AT TIME ZONE 'UTC')::date, :bucket, 1)
                        ON CONFLICT (day, bucket) DO UPDATE
                          SET attempts = demo_generation_budget.attempts + 1
                          WHERE demo_generation_budget.attempts < :limit
                        RETURNING attempts
                    """, bucket=bucket, limit=limit)
                    if not rows:
                        raise HTTPException(429, "Daily demo AI limit reached. Try again tomorrow (UTC).")
                conn.run("COMMIT")
            except Exception:
                try: conn.run("ROLLBACK")
                except Exception: pass
                raise
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(503, "Demo usage limit is unavailable. Try again later.") from None
