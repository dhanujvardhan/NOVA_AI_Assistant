import os
import datetime
import jwt
import bcrypt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from typing import Optional

from database import get_db
import models

SECRET_KEY = os.getenv("JWT_SECRET_KEY", "nova-super-secret-key-2026-secure-sync")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_DAYS = 60

security = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    """Hashes a plain password using bcrypt."""
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verifies a plain password against the stored bcrypt hash."""
    if not hashed_password:
        return False
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8"), hashed_password.encode("utf-8"))
    except Exception:
        return False


def create_access_token(data: dict, expires_delta: Optional[datetime.timedelta] = None) -> str:
    """Creates a signed JWT access token."""
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.datetime.now(datetime.timezone.utc) + expires_delta
    else:
        expire = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=ACCESS_TOKEN_EXPIRE_DAYS)

    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt


def get_current_user_optional(
    auth: Optional[HTTPAuthorizationCredentials] = Depends(security),
    db: Session = Depends(get_db)
) -> models.User:
    """
    Returns authenticated user if token present and valid;
    otherwise returns default guest user (id=1) for smooth backwards compatibility.
    """
    if auth and auth.credentials:
        token = auth.credentials
        try:
            payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
            user_id = payload.get("sub")
            if user_id:
                user = db.query(models.User).filter(models.User.id == int(user_id)).first()
                if user:
                    return user
        except Exception:
            pass

    # Fallback to default user 1
    user = db.query(models.User).filter(models.User.id == 1).first()
    if not user:
        # Create user 1 if not exists
        user = models.User(id=1, email="user@nova.ai", name="NOVA Explorer", provider="local")
        db.add(user)
        db.commit()
        db.refresh(user)
    return user


def get_current_admin_user(
    current_user: models.User = Depends(get_current_user_optional),
) -> models.User:
    """Reusable dependency that ensures the caller is an authenticated Admin."""
    admin_email = (os.getenv("ADMIN_EMAIL") or "").strip().lower()
    if not bool(current_user.is_admin):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required."
        )
    if admin_email and (current_user.email or "").strip().lower() != admin_email:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required."
        )
    return current_user
