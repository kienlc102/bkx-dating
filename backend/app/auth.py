import hashlib
import hmac
import ipaddress
import os
import re
import secrets
from datetime import datetime, timedelta, timezone
from smtplib import SMTPException
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select, text
from sqlalchemy.orm import Session

from app.db import engine
from app.mail import send_signup_code
from app.models import LoginSession, SignupAttempt, SignupCode, User
from app.schools import enabled_domains

router = APIRouter(prefix="/auth")
COOKIE = "bkx_session"
EMAIL_PATTERN = re.compile(r"[a-z0-9_%+.-]+@[a-z0-9.-]+", re.ASCII)
LIFETIME = timedelta(minutes=5)


def database():
    with Session(engine) as session:
        yield session


DB = Annotated[Session, Depends(database)]


def now() -> datetime:
    return datetime.now(timezone.utc)


def normalized_email(value: str) -> str:
    email = value.strip().lower()
    if not EMAIL_PATTERN.fullmatch(email):
        raise HTTPException(422, "Nhập địa chỉ email hợp lệ.")
    return email


def school_for(email: str) -> str:
    school = enabled_domains().get(email.rsplit("@", 1)[1])
    if school is None:
        raise HTTPException(422, "Hãy dùng email sinh viên HUST, HUCE hoặc NEU.")
    return school


def token_digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def code_digest(email: str, code: str) -> str:
    key = os.getenv("BKX_OTP_SECRET", "")
    if len(key.encode()) < 32:
        raise HTTPException(503, "Xác minh email chưa được cấu hình.")
    return hmac.digest(key.encode(), f"{email}:{code}".encode(), "sha256").hex()


def password_digest(password: str, salt: bytes) -> str:
    return hashlib.scrypt(
        password.encode(), salt=salt, n=32768, r=8, p=1, maxmem=64 * 1024 * 1024
    ).hex()


def find_user(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(func.lower(User.email) == email).order_by(User.id).limit(1))


def lock(db: Session, key: str) -> None:
    db.execute(text("SELECT pg_advisory_xact_lock(hashtextextended(:key, 0))"), {"key": key})


def rate_limit(db: Session, request: Request, action: str, email: str, max_email: int, max_ip: int) -> None:
    ip = request.client.host if request.client else "unknown"
    proxy_secret = os.getenv("BKX_PROXY_SECRET", "")
    if proxy_secret and secrets.compare_digest(
        request.headers.get("x-bkx-proxy", "").encode(), proxy_secret.encode()
    ):
        try:
            ip = str(ipaddress.ip_address(request.headers.get("x-bkx-client-ip", "")))
        except ValueError:
            pass
    lock(db, f"rate:ip:{ip}")
    lock(db, f"rate:email:{email}")
    current = now()
    db.execute(delete(SignupAttempt).where(SignupAttempt.created_at < current - timedelta(hours=1)))
    recent = select(func.count()).select_from(SignupAttempt).where(
        SignupAttempt.action == action,
        SignupAttempt.created_at >= current - timedelta(hours=1),
    )
    if db.scalar(recent.where(SignupAttempt.email == email)) >= max_email or (
        db.scalar(recent.where(SignupAttempt.ip == ip)) >= max_ip
    ):
        raise HTTPException(429, "Quá nhiều lần thử. Vui lòng thử lại sau.", headers={"Retry-After": "3600"})
    db.add(SignupAttempt(action=action, email=email, ip=ip, created_at=current))


def start_session(db: Session, response: Response, user: User) -> None:
    token = secrets.token_urlsafe(32)
    lifetime = timedelta(days=7)
    db.execute(delete(LoginSession).where(LoginSession.expires_at <= now()))
    db.add(LoginSession(digest=token_digest(token), user_id=user.id, expires_at=now() + lifetime))
    db.commit()
    response.set_cookie(
        COOKIE, token, max_age=int(lifetime.total_seconds()), httponly=True,
        secure=os.getenv("BKX_ENV") != "development", samesite="strict",
    )


def current_user(request: Request, db: DB) -> User:
    token = request.cookies.get(COOKIE)
    session = db.get(LoginSession, token_digest(token)) if token else None
    if session is None or session.expires_at <= now():
        raise HTTPException(401, "Bạn cần đăng nhập.")
    user = db.get(User, session.user_id)
    if user is None or not user.school or not user.email_verified_at:
        raise HTTPException(403, "Bạn cần xác minh email trường.")
    return user


Account = Annotated[User, Depends(current_user)]


class EmailInput(BaseModel):
    email: str = Field(max_length=254)


class CodeInput(EmailInput):
    code: str = Field(pattern=r"^[0-9]{6}$")


class FinishInput(EmailInput):
    grant: str = Field(min_length=40, max_length=64)
    password: str = Field(min_length=12, max_length=128)


class LoginInput(EmailInput):
    password: str = Field(max_length=128)


class StudentAccount(BaseModel):
    school: str
    email_verified: bool


def account(user: User) -> StudentAccount:
    return StudentAccount(school=user.school, email_verified=True)


@router.post("/send", status_code=202)
def send(payload: EmailInput, request: Request, db: DB):
    email = normalized_email(payload.email)
    school_for(email)
    rate_limit(db, request, "send", email, 5, 20)
    challenge = db.get(SignupCode, email)
    if challenge and challenge.digest:
        until = challenge.expires_at - LIFETIME + timedelta(seconds=60)
        if until > now():
            raise HTTPException(429, "Hãy chờ trước khi gửi lại mã.", headers={
                "Retry-After": str(int((until - now()).total_seconds()) + 1)
            })

    code = f"{secrets.randbelow(1_000_000):06d}"
    digest = code_digest(email, code)
    while challenge and challenge.digest == digest:
        code = f"{secrets.randbelow(1_000_000):06d}"
        digest = code_digest(email, code)
    try:
        send_signup_code(email, code)
    except (OSError, SMTPException, RuntimeError, ValueError, KeyError):
        db.commit()
        raise HTTPException(503, "Không gửi được email. Vui lòng thử lại sau.") from None

    db.merge(SignupCode(email=email, digest=digest, grant=None, expires_at=now() + LIFETIME, failures=0))
    db.commit()
    local, domain = email.split("@")
    return {"masked_email": f"{local[0]}•••@{domain}", "expires_in": 300, "retry_in": 60}


@router.post("/verify")
def verify(payload: CodeInput, request: Request, db: DB):
    email = normalized_email(payload.email)
    school = school_for(email)
    rate_limit(db, request, "verify", email, 15, 60)
    challenge = db.get(SignupCode, email)
    if challenge is None or not challenge.digest or challenge.expires_at <= now():
        db.commit()
        raise HTTPException(400, "Mã đã hết hạn hoặc đã được dùng. Hãy gửi mã mới.")
    if challenge.failures >= 5:
        db.commit()
        raise HTTPException(429, "Mã đã bị khóa vì nhập sai quá nhiều lần. Hãy gửi mã mới.")
    if not secrets.compare_digest(challenge.digest, code_digest(email, payload.code)):
        challenge.failures += 1
        db.commit()
        raise HTTPException(400, "Mã xác minh không đúng.")

    grant = secrets.token_urlsafe(32)
    challenge.digest = None
    challenge.grant = token_digest(grant)
    challenge.expires_at = now() + timedelta(minutes=10)
    db.commit()
    return {"grant": grant, "school": school}


@router.post("/finish", status_code=201, response_model=StudentAccount)
def finish(payload: FinishInput, response: Response, db: DB):
    email = normalized_email(payload.email)
    school = school_for(email)
    lock(db, f"rate:email:{email}")
    challenge = db.get(SignupCode, email)
    if (
        challenge is None or not challenge.grant or challenge.expires_at <= now()
        or not secrets.compare_digest(challenge.grant, token_digest(payload.grant))
    ):
        raise HTTPException(400, "Phiên xác minh đã hết hạn hoặc đã được dùng.")
    if find_user(db, email):
        raise HTTPException(409, "Email này đã có tài khoản.")
    salt = secrets.token_bytes(16)
    password = f"scrypt:{salt.hex()}:{password_digest(payload.password, salt)}"
    user = User(email=email, password_hash=password, school=school, email_verified_at=now())
    db.add(user)
    db.delete(challenge)
    db.flush()
    start_session(db, response, user)
    return StudentAccount(school=school, email_verified=True)


@router.post("/login", response_model=StudentAccount)
def login(payload: LoginInput, request: Request, response: Response, db: DB):
    email = normalized_email(payload.email)
    rate_limit(db, request, "login", email, 10, 60)
    user = find_user(db, email)
    stored = user.password_hash.split(":") if user else []
    salt, expected = (bytes.fromhex(stored[1]), stored[2]) if len(stored) == 3 and stored[0] == "scrypt" else (bytes(16), "0" * 128)
    valid = secrets.compare_digest(password_digest(payload.password, salt), expected)
    if not valid or user is None or not user.school or not user.email_verified_at:
        db.commit()
        raise HTTPException(401, "Email hoặc mật khẩu không đúng.")
    start_session(db, response, user)
    return account(user)


@router.get("/session", response_model=StudentAccount)
def session(user: Account):
    return account(user)


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, db: DB):
    token = request.cookies.get(COOKIE)
    if token:
        db.execute(delete(LoginSession).where(LoginSession.digest == token_digest(token)))
        db.commit()
    response.delete_cookie(COOKIE)

