"""Reservation management HTTP routes."""

from flask import Blueprint, request

from app.middleware.auth_middleware import get_current_user, role_required
from app.services.reservation_service import (
    cancel_reservation,
    create_reservation,
    get_reservation_detail,
    list_all_reservations,
    list_my_reservations,
)
from app.utils.responses import success_response

reservation_bp = Blueprint("reservations", __name__, url_prefix="/api/reservations")


@reservation_bp.post("")
@role_required("student")
def reserve_course():
    """Reserve a seat in an eligible course offering (student only)."""
    user = get_current_user()
    reservation = create_reservation(
        user,
        request.get_json(silent=True),
        ip_address=request.remote_addr,
    )
    msg = (
        "Added to course waitlist successfully."
        if reservation.get("status") == "Waitlisted"
        else "Course seat reserved successfully."
    )
    return success_response(
        data={"reservation": reservation},
        message=msg,
        status_code=201,
    )


@reservation_bp.get("/my")
@role_required("student")
def my_reservations():
    """List the authenticated student's reservations."""
    user = get_current_user()
    result = list_my_reservations(user, request.args.to_dict())
    return success_response(
        data={"items": result["items"]},
        meta=result["meta"],
        message="Student reservations retrieved successfully.",
        status_code=200,
    )


@reservation_bp.get("")
@role_required("admin", "coordinator")
def all_reservations():
    """List reservations for administrators or assigned coordinators."""
    user = get_current_user()
    result = list_all_reservations(user, request.args.to_dict())
    return success_response(
        data={"items": result["items"]},
        meta=result["meta"],
        message="Reservations retrieved successfully.",
        status_code=200,
    )


@reservation_bp.get("/<int:reservation_id>")
@role_required("student", "coordinator", "admin")
def get_reservation(reservation_id: int):
    """Get reservation details after verifying ownership/role permissions."""
    user = get_current_user()
    reservation = get_reservation_detail(user, reservation_id)
    return success_response(
        data={"reservation": reservation},
        message="Reservation retrieved successfully.",
        status_code=200,
    )


@reservation_bp.route("/<int:reservation_id>/cancel", methods=["PATCH", "POST"])
@role_required("student", "coordinator", "admin")
def cancel(reservation_id: int):
    """Cancel an active reservation and release its confirmed seat."""
    user = get_current_user()
    payload = request.get_json(silent=True)
    reservation = cancel_reservation(
        user,
        reservation_id,
        payload=payload,
        ip_address=request.remote_addr,
    )
    return success_response(
        data={"reservation": reservation},
        message="Reservation cancelled successfully.",
        status_code=200,
    )
