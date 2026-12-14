from typing import Optional

from fastapi import Depends, Header, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from slowapi import Limiter
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.errors import AppError
from app.core.security import decode_access_token, hash_device_id
from app.models import User

bearer_scheme = HTTPBearer(auto_error=False)


def _client_ip(request: Request) -> str:
    peer_ip = request.client.host if request.client else "unknown"
    if peer_ip in settings.trusted_proxy_ip_list:
        forwarded = request.headers.get("X-Forwarded-For")
        if forwarded:
            return forwarded.split(",")[0].strip()
    return peer_ip


def ip_rate_limit_key(request: Request) -> str:
    return f"ip:{_client_ip(request)}"


def device_rate_limit_key(request: Request) -> str:
    device_id = (request.headers.get("X-Device-Id") or "").strip() or _client_ip(request)
    return f"dev:{device_id}"


limiter = Limiter(key_func=ip_rate_limit_key)


def get_device_hash(
    request: Request,
    x_device_id: Optional[str] = Header(default=None, alias="X-Device-Id"),
) -> str:
    raw = (x_device_id or "").strip() or f"ip:{_client_ip(request)}"
    return hash_device_id(raw)


def get_optional_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> Optional[User]:
    if not credentials:
        return None
    try:
        payload = decode_access_token(credentials.credentials)
    except jwt.PyJWTError as exc:
        raise AppError("UNAUTHORIZED", "Invalid or expired token.", status_code=401) from exc
    user_id = payload.get("sub")
    if not user_id:
        raise AppError("UNAUTHORIZED", "Invalid token payload.", status_code=401)
    user = db.query(User).filter(User.id == user_id, User.active.is_(True)).first()
    if not user:
        raise AppError("UNAUTHORIZED", "User not found or inactive.", status_code=401)
    return user


def get_current_user(
    user: Optional[User] = Depends(get_optional_user),
) -> User:
    if not user:
        raise AppError("UNAUTHORIZED", "Authentication required.", status_code=401)
    return user


def require_staff(user: User = Depends(get_current_user)) -> User:
    if user.role not in {"officer", "admin"}:
        raise AppError("FORBIDDEN", "Staff access required.", status_code=403)
    return user


def require_admin(user: User = Depends(get_current_user)) -> User:
    if user.role != "admin":
        raise AppError("FORBIDDEN", "Admin access required.", status_code=403)
    return user
