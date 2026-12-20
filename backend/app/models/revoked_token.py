"""Persistent JWT revocation record model."""

from app import db
from app.models.base import utc_now


class RevokedToken(db.Model):
    """Stores revoked JWT IDs (jti) for cross-worker and restart-safe logout invalidation."""

    __tablename__ = "revoked_tokens"

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    jti = db.Column(db.String(64), unique=True, nullable=False, index=True)
    expires_at = db.Column(db.DateTime, nullable=False, index=True)
    revoked_at = db.Column(
        db.DateTime,
        nullable=False,
        default=utc_now,
        server_default=db.func.current_timestamp(),
    )
