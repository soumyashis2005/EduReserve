"""Shared model helpers and timestamp mixin."""

from datetime import datetime, timezone

from app import db


def utc_now() -> datetime:
    """Return current UTC timestamp as naive datetime for MySQL/SQLite compatibility."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


class TimestampMixin:
    """Reusable created_at and updated_at columns."""

    created_at = db.Column(
        db.DateTime,
        nullable=False,
        default=utc_now,
        server_default=db.func.current_timestamp(),
    )
    updated_at = db.Column(
        db.DateTime,
        nullable=False,
        default=utc_now,
        onupdate=utc_now,
        server_default=db.func.current_timestamp(),
    )
