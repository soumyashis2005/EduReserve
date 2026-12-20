"""Thread-safe JWT revocation store with optional database persistence."""

from datetime import datetime, timezone
import threading
import time

from flask import current_app, has_app_context
from sqlalchemy import inspect as sa_inspect
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from app import db

_LOCK = threading.Lock()
_REVOKED_JTIS: dict[str, float] = {}


def _prune_expired_locked(now_ts: float) -> None:
    expired = [jti for jti, exp_ts in _REVOKED_JTIS.items() if exp_ts and exp_ts <= now_ts]
    for jti in expired:
        _REVOKED_JTIS.pop(jti, None)


def _expires_at_utc(exp_timestamp: float) -> datetime:
    return datetime.fromtimestamp(exp_timestamp, tz=timezone.utc).replace(tzinfo=None)


def revoke_jti(jti: str | None, exp_timestamp: float | int | None = None) -> None:
    """Record a JWT ID as revoked in memory, and in revoked_tokens if that table exists."""
    if not jti:
        return
    now_ts = time.time()
    exp_val = float(exp_timestamp) if exp_timestamp is not None else (now_ts + 86400.0)
    with _LOCK:
        _prune_expired_locked(now_ts)
        _REVOKED_JTIS[jti] = exp_val

    if not has_app_context():
        return

    from app.models.revoked_token import RevokedToken

    now_dt = _expires_at_utc(now_ts)
    exp_dt = _expires_at_utc(exp_val)
    try:
        if not sa_inspect(db.engine).has_table("revoked_tokens"):
            return
        RevokedToken.query.filter(RevokedToken.expires_at <= now_dt).delete(synchronize_session=False)
        existing = RevokedToken.query.filter_by(jti=jti).first()
        if not existing:
            db.session.add(RevokedToken(jti=jti, expires_at=exp_dt))
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
    except SQLAlchemyError as exc:
        db.session.rollback()
        current_app.logger.warning("Failed to persist revoked JWT jti: %s", exc)


def is_jti_revoked(jti: str | None) -> bool:
    """Return True if the JWT ID is revoked in memory or persisted revoked_tokens table."""
    if not jti:
        return False
    now_ts = time.time()
    with _LOCK:
        exp_val = _REVOKED_JTIS.get(jti)
        if exp_val is not None:
            if exp_val <= now_ts:
                _REVOKED_JTIS.pop(jti, None)
            else:
                return True

    if not has_app_context():
        return False

    from app.models.revoked_token import RevokedToken

    now_dt = _expires_at_utc(now_ts)
    try:
        if not sa_inspect(db.engine).has_table("revoked_tokens"):
            return False
        row = RevokedToken.query.filter_by(jti=jti).first()
        if not row:
            return False
        if row.expires_at <= now_dt:
            db.session.delete(row)
            db.session.commit()
            return False
        with _LOCK:
            _REVOKED_JTIS[jti] = row.expires_at.replace(tzinfo=timezone.utc).timestamp()
        return True
    except SQLAlchemyError as exc:
        db.session.rollback()
        current_app.logger.warning("Revoked token DB lookup skipped: %s", exc)
        return False


def clear_revoked_tokens() -> None:
    """Reset the in-memory and database token blocklist (for isolated tests)."""
    with _LOCK:
        _REVOKED_JTIS.clear()

    if not has_app_context():
        return

    from app.models.revoked_token import RevokedToken

    try:
        if sa_inspect(db.engine).has_table("revoked_tokens"):
            RevokedToken.query.delete(synchronize_session=False)
            db.session.commit()
    except SQLAlchemyError:
        db.session.rollback()
