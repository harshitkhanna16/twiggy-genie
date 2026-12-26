"""Authentication routes including the mandatory POST /api/eval/token contract."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.schemas import (
    EvalTokenRequest,
    EvalTokenResponse,
    LoginRequest,
    SignupRequest,
    TokenResponse,
)
from app.services.auth_service import create_eval_session, login_user, signup_user

router = APIRouter(prefix="/api", tags=["auth"])


@router.post("/auth/signup", response_model=TokenResponse, status_code=201)
def signup(payload: SignupRequest, db: Session = Depends(get_db)) -> TokenResponse:
    token, expires_at, profile = signup_user(db, payload)
    return TokenResponse(
        token=token,
        user_id=profile.user_id,
        expires_at=expires_at,
        profile=profile,
    )


@router.post("/auth/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    token, expires_at, profile = login_user(db, payload)
    return TokenResponse(
        token=token,
        user_id=profile.user_id,
        expires_at=expires_at,
        profile=profile,
    )


@router.post("/eval/token", response_model=EvalTokenResponse, status_code=200)
def eval_token(payload: EvalTokenRequest, db: Session = Depends(get_db)) -> EvalTokenResponse:
    """
    Automated evaluation contract:
    Always provisions a fresh isolated user with the requested diet, allergens, city,
    and optional budget, returning a cryptographically signed Bearer token compatible
    with both the Commerce API and the remote MCP server (/mcp).
    """
    token, expires_at, profile = create_eval_session(db, payload)
    return EvalTokenResponse(
        token=token,
        user_id=profile.user_id,
        expires_at=expires_at,
        profile=profile,
    )
