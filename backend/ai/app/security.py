"""Autentikasi antar-service: endpoint internal hanya menerima header X-Internal-Token."""

import secrets

from fastapi import Header, HTTPException

from .config import settings


def require_internal_token(x_internal_token: str | None = Header(default=None)) -> None:
    if not settings.internal_token:
        raise HTTPException(503, "INTERNAL_TOKEN belum dikonfigurasi pada AI service.")
    if not x_internal_token or not secrets.compare_digest(x_internal_token, settings.internal_token):
        raise HTTPException(401, "Token internal tidak valid.")
