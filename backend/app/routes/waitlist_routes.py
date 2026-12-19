"""Waitlist management HTTP routes."""

from flask import Blueprint, request

from app.middleware.auth_middleware import get_current_user, role_required
from app.services.waitlist_service import (
    join_waitlist,
    leave_waitlist,
    list_my_waitlist_entries,
    list_offering_waitlist,
    promote_next_waitlisted_student,
)
from app.utils.responses import success_response

waitlist_bp = Blueprint("waitlist", __name__, url_prefix="/api/waitlist")


@waitlist_bp.post("")
@role_required("student")
def join():
    """Join the FIFO waitlist for a full course offering (student only)."""
    user = get_current_user()
    result = join_waitlist(user, request.get_json(silent=True), ip_address=request.remote_addr)
    return success_response(
        data=result,
        message="Added to course waitlist successfully.",
        status_code=201,
    )


@waitlist_bp.get("/my")
@role_required("student")
def my_waitlist():
    """Get the authenticated student's waitlist entries and queue positions."""
    user = get_current_user()
    result = list_my_waitlist_entries(user, request.args.to_dict())
    return success_response(
        data={"items": result["items"]},
        meta=result["meta"],
        message="Waitlist entries retrieved successfully.",
        status_code=200,
    )


@waitlist_bp.get("/offering/<int:offering_id>")
@role_required("admin", "coordinator")
def offering_waitlist(offering_id: int):
    """Get FIFO waitlist entries for a course offering (admin or assigned coordinator)."""
    user = get_current_user()
    result = list_offering_waitlist(user, offering_id, request.args.to_dict())
    return success_response(
        data={"items": result["items"], "offering": result["offering"]},
        meta=result["meta"],
        message="Offering waitlist retrieved successfully.",
        status_code=200,
    )


@waitlist_bp.post("/offering/<int:offering_id>/promote")
@role_required("admin", "coordinator")
def promote(offering_id: int):
    """Promote the next eligible FIFO waitlisted student into an available seat."""
    user = get_current_user()
    result = promote_next_waitlisted_student(user, offering_id, ip_address=request.remote_addr)
    msg = (
        "Next eligible waitlisted student promoted successfully."
        if result["promoted"]
        else "No eligible waitlisted student available to promote."
    )
    return success_response(data=result, message=msg, status_code=200)


@waitlist_bp.route("/<int:entry_id>", methods=["DELETE"])
@waitlist_bp.route("/<int:entry_id>/leave", methods=["PATCH", "POST", "DELETE"])
@role_required("student", "coordinator", "admin")
def leave(entry_id: int):
    """Leave or remove a waiting entry and compact remaining queue positions."""
    user = get_current_user()
    entry = leave_waitlist(user, entry_id, ip_address=request.remote_addr)
    return success_response(
        data={"waitlist_entry": entry},
        message="Waitlist entry cancelled successfully.",
        status_code=200,
    )
