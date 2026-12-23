"""First-party HireIQ account authentication for local development."""
import os
import hashlib
import hmac
import re
import secrets
from datetime import datetime, timedelta, timezone

import jwt
from dotenv import dotenv_values
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from pydantic import BaseModel, SecretStr

from database import ENV_PATH, cloud_mode, db_connection

router = APIRouter(prefix="/auth", tags=["Authentication"])
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")
ITERATIONS = 600_000
ISSUER = "hireiq-local"
AUDIENCE = "hireiq-api"
TOKEN_MINUTES = 30
EMAIL_RE = re.compile(r"[^@\s]+@[^@\s]+\.[^@\s]+", re.ASCII)


class RegisterRequest(BaseModel):
    email: str
    password: SecretStr
    invite_code: SecretStr | None = None


class UserOut(BaseModel):
    id: int
    email: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"


def normalize_email(value):
    email = value.strip().lower()
    if not 3 <= len(email) <= 254 or not EMAIL_RE.fullmatch(email):
        raise HTTPException(400, "Enter a valid email address.")
    return email


def hash_password(password):
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, ITERATIONS)
    return f"pbkdf2_sha256${ITERATIONS}${salt.hex()}${digest.hex()}"


# Use comparable password-verification work even if an email is unknown.
DUMMY_HASH = hash_password(secrets.token_urlsafe(32))


def verify_password(password, encoded):
    try:
        scheme, factor, salt_hex, digest_hex = encoded.split("$")
        if scheme != "pbkdf2_sha256" or int(factor) != ITERATIONS:
            return False
        salt, expected = bytes.fromhex(salt_hex), bytes.fromhex(digest_hex)
        if len(salt) != 16 or len(expected) != 32:
            return False
        actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, ITERATIONS)
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError, AttributeError):
        return False


def jwt_secret():
    secret = os.getenv("JWT_SECRET") if cloud_mode() else dotenv_values(ENV_PATH, interpolate=False).get("JWT_SECRET")
    if not secret or len(secret) < 43:
        raise HTTPException(503, "Authentication is not configured.")
    return secret


def unauthorized():
    return HTTPException(401, "Invalid credentials or expired session.",
                         headers={"WWW-Authenticate": "Bearer"})


def make_token(user_id):
    now = datetime.now(timezone.utc)
    return jwt.encode({
        "sub": str(user_id),
        "iss": ISSUER,
        "aud": AUDIENCE,
        "iat": now,
        "exp": now + timedelta(minutes=TOKEN_MINUTES),
        "jti": secrets.token_hex(16)
    }, jwt_secret(), algorithm="HS256")


def find_user_by_email(email):
    try:
        with db_connection() as conn:
            rows = conn.run(
                "SELECT id, email, password_hash FROM public.users WHERE email = :email",
                email=email,
            )
            return rows[0] if rows else None
    except Exception:
        raise HTTPException(503, "Database unavailable.") from None


@router.post("/register", response_model=UserOut, status_code=201)
def register(request: RegisterRequest):
    if cloud_mode():
        configured = os.getenv("HIREIQ_INVITE_CODE", "")
        submitted = request.invite_code.get_secret_value() if request.invite_code else ""
        if len(configured) < 24:
            raise HTTPException(503, "Cloud registration is not configured.")
        if len(submitted) > 256 or not hmac.compare_digest(submitted.encode("utf-8"), configured.encode("utf-8")):
            raise HTTPException(403, "A valid invitation code is required. Contact the project owner.")
    email = normalize_email(request.email)
    password = request.password.get_secret_value()
    if not 12 <= len(password) <= 128:
        raise HTTPException(400, "Use a password of 12 to 128 characters.")
    encoded = hash_password(password)
    try:
        with db_connection() as conn:
            conn.run("BEGIN")
            try:
                rows = conn.run(
                    """INSERT INTO public.users (email, password_hash)
                       VALUES (:email, :password_hash) RETURNING id, email""",
                    email=email, password_hash=encoded,
                )
                user_id, user_email = rows[0]
                conn.run("COMMIT")
            except Exception:
                try:
                    conn.run("ROLLBACK")
                except Exception:
                    pass
                raise
    except Exception as exc:
        details = exc.args[0] if exc.args and isinstance(exc.args[0], dict) else {}
        if details.get("C") == "23505":
            raise HTTPException(409, "An account with this email already exists.") from None
        raise HTTPException(503, "Database unavailable.") from None
    return UserOut(id=user_id, email=user_email)


@router.post("/login", response_model=TokenOut)
def login(form: OAuth2PasswordRequestForm = Depends()):
    if not 1 <= len(form.password) <= 128:
        raise unauthorized()
    try:
        email = normalize_email(form.username)
    except HTTPException:
        raise unauthorized() from None
    user = find_user_by_email(email)
    valid = verify_password(form.password, user[2] if user else DUMMY_HASH)
    if not user or not valid:
        raise unauthorized()
    return TokenOut(access_token=make_token(user[0]))


def get_current_user(token: str = Depends(oauth2_scheme)):
    secret = jwt_secret()
    try:
        if len(token) > 4096:
            raise ValueError
        claims = jwt.decode(token, secret, algorithms=["HS256"],
                            audience=AUDIENCE, issuer=ISSUER,
                            options={"require": ["sub", "exp", "iat", "aud", "iss", "jti"]})
        sub = claims["sub"]
        if not isinstance(sub, str) or not re.fullmatch("[1-9][0-9]{0,18}", sub):
            raise ValueError
        user_id = int(sub)
        if user_id > 2**63 - 1:
            raise ValueError
    except (jwt.InvalidTokenError, ValueError, TypeError):
        raise unauthorized() from None
    try:
        with db_connection() as conn:
            rows = conn.run("SELECT id, email FROM public.users WHERE id = :id", id=user_id)
    except Exception:
        raise HTTPException(503, "Database unavailable.") from None
    if not rows:
        raise unauthorized()
    return UserOut(id=rows[0][0], email=rows[0][1])


@router.get("/me", response_model=UserOut)
def me(user: UserOut = Depends(get_current_user)):
    return user
