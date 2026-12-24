"""
Shared Security, Authentication, RBAC, Rate-Limiting & Audit Utilities
Used across NOIRÉ COFFEE, ATELIER 09, and AURELIA GOLD independent backends.
Zero hardcoded secrets: reads APP_SECRET_KEY from environment (generates ephemeral CSPRNG key in dev if unset).
"""

import base64
import hashlib
import hmac
import html
import json
import os
import secrets
import time
from collections import defaultdict, deque
from typing import Any, Dict, Optional

from fastapi import HTTPException, Request, Response

SECRET_KEY = os.environ.get("APP_SECRET_KEY") or secrets.token_hex(32)
TOKEN_TTL_SECONDS = int(os.environ.get("TOKEN_TTL_SECONDS", "86400"))
PBKDF2_ITERATIONS = 260000


def hash_password(password: str) -> str:
    """Hash password with PBKDF2-HMAC-SHA256 + 16-byte CSPRNG salt."""
    if not password or len(password) < 8:
        raise ValueError("Password must be at least 8 characters.")
    salt = secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt.hex()}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Constant-time PBKDF2 password verification."""
    try:
        algo, iter_str, salt_hex, hash_hex = stored_hash.split("$")
        if algo != "pbkdf2_sha256":
            return False
        dk = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            bytes.fromhex(salt_hex),
            int(iter_str),
        )
        return hmac.compare_digest(dk.hex(), hash_hex)
    except Exception:
        return False


def create_token(payload: Dict[str, Any], ttl: int = TOKEN_TTL_SECONDS) -> str:
    """Create HMAC-SHA256 signed JWT-style token."""
    header = base64.urlsafe_b64encode(json.dumps({"alg": "HS256", "typ": "JWT"}).encode()).decode().rstrip("=")
    body_data = dict(payload)
    body_data["exp"] = int(time.time()) + ttl
    body_data["iat"] = int(time.time())
    body = base64.urlsafe_b64encode(json.dumps(body_data).encode()).decode().rstrip("=")
    signing_input = f"{header}.{body}".encode("utf-8")
    sig = base64.urlsafe_b64encode(
        hmac.new(SECRET_KEY.encode("utf-8"), signing_input, hashlib.sha256).digest()
    ).decode().rstrip("=")
    return f"{header}.{body}.{sig}"


def decode_token(token: str) -> Optional[Dict[str, Any]]:
    """Verify HMAC signature and expiration of token."""
    try:
        parts = token.split(".")
        if len(parts) != 3:
            return None
        header, body, sig = parts
        signing_input = f"{header}.{body}".encode("utf-8")
        expected_sig = base64.urlsafe_b64encode(
            hmac.new(SECRET_KEY.encode("utf-8"), signing_input, hashlib.sha256).digest()
        ).decode().rstrip("=")
        if not hmac.compare_digest(sig, expected_sig):
            return None
        padded = body + "=" * (-len(body) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded).decode("utf-8"))
        if payload.get("exp", 0) < int(time.time()):
            return None
        return payload
    except Exception:
        return None


def sanitize_text(value: Optional[str], max_len: int = 2000) -> str:
    """Escape HTML special chars to neutralize stored XSS payloads."""
    if value is None:
        return ""
    cleaned = value.strip()[:max_len]
    return html.escape(cleaned, quote=True)


def set_auth_cookie(response: Response, token: str, cookie_name: str = "session_token") -> None:
    response.set_cookie(
        key=cookie_name,
        value=token,
        httponly=True,
        samesite="lax",
        secure=os.environ.get("COOKIE_SECURE", "false").lower() == "true",
        max_age=TOKEN_TTL_SECONDS,
        path="/",
    )


def extract_token(request: Request, cookie_name: str = "session_token") -> Optional[str]:
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        return auth_header[7:].strip()
    return request.cookies.get(cookie_name)


def require_user(request: Request, cookie_name: str = "session_token") -> Dict[str, Any]:
    token = extract_token(request, cookie_name)
    if not token:
        raise HTTPException(status_code=401, detail="Authentication required.")
    payload = decode_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid or expired session token.")
    return payload


def require_admin(request: Request, cookie_name: str = "session_token") -> Dict[str, Any]:
    user = require_user(request, cookie_name)
    if user.get("role") not in ("ADMIN", "STAFF"):
        raise HTTPException(status_code=403, detail="Admin or staff privileges required.")
    return user


class SlidingWindowRateLimiter:
    """In-memory per-IP sliding window rate limiter for auth & write endpoints."""

    def __init__(self, max_requests: int = 120, window_seconds: int = 60):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self.hits: Dict[str, deque] = defaultdict(deque)

    def check(self, key: str) -> None:
        now = time.time()
        q = self.hits[key]
        while q and q[0] < now - self.window_seconds:
            q.popleft()
        if len(q) >= self.max_requests:
            raise HTTPException(status_code=429, detail="Rate limit exceeded. Please try again shortly.")
        q.append(now)
