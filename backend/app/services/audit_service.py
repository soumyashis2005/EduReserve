"""Audit logging service for security and operational traceability."""

from app import db
from app.models.audit_log import AuditLog


def record_audit_log(
    actor_user_id: int | None,
    action: str,
    entity_type: str,
    entity_id: int | None = None,
    details: str | None = None,
    ip_address: str | None = None,
    commit: bool = False,
) -> AuditLog:
    """Insert an audit log record into the current SQLAlchemy session."""
    entry = AuditLog(
        actor_user_id=actor_user_id,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        details=details,
        ip_address=ip_address,
    )
    db.session.add(entry)
    if commit:
        db.session.commit()
    return entry
