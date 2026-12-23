"""Account-scoped history. Raw resume uploads are not stored."""
import json
from datetime import datetime
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel

from auth import UserOut, get_current_user
from database import db_connection

router = APIRouter(prefix="/history", tags=["History"])
Kind = Literal["resumes", "interviews"]
TABLES = {
    "resumes": "public.resume_analyses",
    "interviews": "public.interview_sessions",
}


class HistoryItem(BaseModel):
    id: int
    job_description: str
    result: dict[str, Any]
    created_at: datetime


def save_result(kind: Kind, user_id: int, job_description: str, result: dict):
    # Table identifiers come exclusively from the fixed allowlist, not user input.
    table = TABLES[kind]
    try:
        with db_connection() as conn:
            conn.run("BEGIN")
            try:
                rows = conn.run(
                    f"""INSERT INTO {table} (user_id, job_description, result)
                        VALUES (:user_id, :description, CAST(:result AS jsonb)) RETURNING id""",
                    user_id=user_id, description=job_description,
                    result=json.dumps(result, ensure_ascii=False, allow_nan=False),
                )
                item_id = rows[0][0]
                conn.run("COMMIT")
                return item_id
            except Exception:
                try:
                    conn.run("ROLLBACK")
                except Exception:
                    pass
                raise
    except Exception:
        raise HTTPException(503, "AI analysis generated, but history could not be saved. Check the database.") from None


def list_results(kind: Kind, user_id: int, limit: int, offset: int):
    table = TABLES[kind]
    try:
        with db_connection() as conn:
            rows = conn.run(
                f"""SELECT id, job_description, result, created_at
                    FROM {table} WHERE user_id = :user_id
                    ORDER BY created_at DESC, id DESC LIMIT :limit OFFSET :offset""",
                user_id=user_id, limit=limit, offset=offset,
            )
        return [
            HistoryItem(id=row[0], job_description=row[1],
                        result=json.loads(row[2]) if isinstance(row[2], str) else row[2],
                        created_at=row[3])
            for row in rows
        ]
    except Exception:
        raise HTTPException(503, "History is unavailable. Check the database.") from None


def delete_result(kind: Kind, user_id: int, item_id: int):
    if not 1 <= item_id <= 2**63-1:
        raise HTTPException(404, "History item not found.")
    table = TABLES[kind]
    try:
        with db_connection() as conn:
            conn.run("BEGIN")
            try:
                rows = conn.run(
                    f"DELETE FROM {table} WHERE id = :id AND user_id = :user_id RETURNING id",
                    id=item_id, user_id=user_id,
                )
                conn.run("COMMIT")
            except Exception:
                try:
                    conn.run("ROLLBACK")
                except Exception:
                    pass
                raise
    except Exception:
        raise HTTPException(503, "Could not delete history item.") from None
    if not rows:
        raise HTTPException(404, "History item not found.")


@router.get("/resumes", response_model=list[HistoryItem])
def resume_history(
    user: UserOut = Depends(get_current_user),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0, le=100000),
):
    return list_results("resumes", user.id, limit, offset)


@router.get("/interviews", response_model=list[HistoryItem])
def interview_history(
    user: UserOut = Depends(get_current_user),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0, le=100000),
):
    return list_results("interviews", user.id, limit, offset)


@router.delete("/resumes/{item_id}", status_code=204)
def delete_resume(item_id: int, user: UserOut = Depends(get_current_user)):
    delete_result("resumes", user.id, item_id)
    return Response(status_code=204)


@router.delete("/interviews/{item_id}", status_code=204)
def delete_interview(item_id: int, user: UserOut = Depends(get_current_user)):
    delete_result("interviews", user.id, item_id)
    return Response(status_code=204)
