"""In-app notification HTTP routes."""

from flask import Blueprint, request

from app.middleware.auth_middleware import get_current_user, role_required
from app.services.notification_service import (
    get_unread_notification_count,
    list_my_notifications,
    mark_all_notifications_read,
    mark_notification_read,
)
from app.utils.responses import success_response

notification_bp = Blueprint("notifications", __name__, url_prefix="/api/notifications")


@notification_bp.get("")
@role_required("student", "coordinator", "admin")
def my_notifications():
    """List the authenticated user's notifications and unread count."""
    user = get_current_user()
    result = list_my_notifications(user, request.args.to_dict())
    return success_response(
        data={"items": result["items"], "unread_count": result["unread_count"]},
        meta=result["meta"],
        message="Notifications retrieved successfully.",
        status_code=200,
    )


@notification_bp.get("/unread-count")
@role_required("student", "coordinator", "admin")
def unread_count():
    """Get the count of unread notifications for the current user."""
    user = get_current_user()
    count = get_unread_notification_count(user)
    return success_response(
        data={"unread_count": count},
        message="Unread notification count retrieved successfully.",
        status_code=200,
    )


@notification_bp.patch("/<int:notification_id>/read")
@role_required("student", "coordinator", "admin")
def read_one(notification_id: int):
    """Mark a single notification as read."""
    user = get_current_user()
    notification = mark_notification_read(user, notification_id)
    return success_response(
        data={"notification": notification},
        message="Notification marked as read.",
        status_code=200,
    )


@notification_bp.patch("/read-all")
@role_required("student", "coordinator", "admin")
def read_all():
    """Mark all unread notifications for the authenticated user as read."""
    user = get_current_user()
    updated_count = mark_all_notifications_read(user)
    return success_response(
        data={"updated_count": updated_count, "unread_count": 0},
        message="All notifications marked as read.",
        status_code=200,
    )
