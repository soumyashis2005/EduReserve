"""In-app notification creation and management service."""

import math

from app import db
from app.middleware.error_handlers import AuthorizationError, NotFoundError, ValidationError
from app.models.notification import Notification
from app.models.user import User
from app.utils.validators import parse_int


def create_notification(
    user_id: int,
    title: str,
    message: str,
    notification_type: str = "system",
    related_entity_type: str | None = None,
    related_entity_id: int | None = None,
    commit: bool = False,
) -> Notification:
    """Create an in-app notification in the current SQLAlchemy session."""
    entry = Notification(
        user_id=user_id,
        title=title[:150],
        message=message,
        type=notification_type,
        is_read=False,
        related_entity_type=related_entity_type,
        related_entity_id=related_entity_id,
    )
    db.session.add(entry)
    if commit:
        db.session.commit()
    return entry


def list_my_notifications(user: User, params: dict) -> dict:
    """List the authenticated user's notifications with optional unread filtering."""
    page, page_err = parse_int(params.get("page", 1), "page", minimum=1)
    if page_err:
        raise ValidationError(page_err)
    per_page, per_err = parse_int(params.get("per_page", 15), "per_page", minimum=1, maximum=50)
    if per_err:
        raise ValidationError(per_err)

    query = Notification.query.filter_by(user_id=user.id)
    unread_only = str(params.get("unread_only", "")).lower() in {"1", "true", "yes"}
    if unread_only:
        query = query.filter(Notification.is_read.is_(False))

    query = query.order_by(Notification.created_at.desc(), Notification.id.desc())
    total = query.count()
    total_pages = max(1, math.ceil(total / per_page)) if total > 0 else 1
    items = query.offset((page - 1) * per_page).limit(per_page).all()
    unread_count = Notification.query.filter_by(user_id=user.id, is_read=False).count()

    return {
        "items": [item.to_dict() for item in items],
        "unread_count": unread_count,
        "meta": {
            "page": page,
            "per_page": per_page,
            "total": total,
            "total_pages": total_pages,
            "unread_count": unread_count,
        },
    }


def get_unread_notification_count(user: User) -> int:
    """Return count of unread notifications for the authenticated user."""
    return Notification.query.filter_by(user_id=user.id, is_read=False).count()


def mark_notification_read(user: User, notification_id: int) -> dict:
    """Mark a single notification as read after checking ownership."""
    notification = db.session.get(Notification, notification_id)
    if not notification:
        raise NotFoundError("Notification not found.")
    if notification.user_id != user.id:
        raise AuthorizationError("You do not have permission to modify this notification.")

    if not notification.is_read:
        notification.is_read = True
        db.session.commit()
    return notification.to_dict()


def mark_all_notifications_read(user: User) -> int:
    """Mark all unread notifications for the user as read and return updated count."""
    updated = (
        Notification.query.filter_by(user_id=user.id, is_read=False)
        .update({"is_read": True}, synchronize_session=False)
    )
    db.session.commit()
    return updated
