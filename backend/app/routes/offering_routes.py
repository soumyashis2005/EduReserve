"""Course offering HTTP routes."""

from flask import Blueprint, request

from app.middleware.auth_middleware import (
    get_current_user,
    get_optional_current_user,
    role_required,
)
from app.services.eligibility_service import check_offering_eligibility_for_user
from app.services.offering_service import (
    create_offering,
    delete_offering,
    get_offering_detail,
    list_offerings,
    update_offering,
)
from app.services.reservation_service import list_all_reservations
from app.utils.responses import success_response

offering_bp = Blueprint("offerings", __name__, url_prefix="/api/offerings")


@offering_bp.get("")
def get_offerings():
    """List course offerings with term, section, course, and seat availability filters."""
    caller = get_optional_current_user()
    result = list_offerings(request.args.to_dict(), caller=caller)
    return success_response(
        data={"items": result["items"]},
        meta=result["meta"],
        message="Course offerings retrieved successfully.",
        status_code=200,
    )


@offering_bp.get("/<int:offering_id>")
def get_offering(offering_id: int):
    """Get offering details including capacity, confirmed seats, available seats, and waitlist count."""
    caller = get_optional_current_user()
    offering = get_offering_detail(offering_id, caller=caller)
    return success_response(
        data={"offering": offering},
        message="Course offering retrieved successfully.",
        status_code=200,
    )


@offering_bp.get("/<int:offering_id>/eligibility")
@role_required("student")
def check_eligibility(offering_id: int):
    """Evaluate the authenticated student's eligibility for a course offering."""
    user = get_current_user()
    result = check_offering_eligibility_for_user(user, offering_id)
    return success_response(
        data={"eligibility": result},
        message="Eligibility evaluated successfully.",
        status_code=200,
    )


@offering_bp.get("/<int:offering_id>/reservations")
@role_required("admin", "coordinator")
def get_offering_reservations(offering_id: int):
    """List reservations for a specific offering (admin or assigned coordinator)."""
    user = get_current_user()
    params = request.args.to_dict()
    params["offering_id"] = str(offering_id)
    result = list_all_reservations(user, params)
    return success_response(
        data={"items": result["items"]},
        meta=result["meta"],
        message="Offering reservations retrieved successfully.",
        status_code=200,
    )


@offering_bp.post("")
@role_required("admin", "coordinator")
def add_offering():
    """Create a new course offering (admin or coordinator)."""
    actor = get_current_user()
    offering = create_offering(actor, request.get_json(silent=True), ip_address=request.remote_addr)
    return success_response(
        data={"offering": offering},
        message="Course offering created successfully.",
        status_code=201,
    )


@offering_bp.route("/<int:offering_id>", methods=["PUT", "PATCH"])
@role_required("admin", "coordinator")
def edit_offering(offering_id: int):
    """Update an existing course offering (admin or assigned coordinator)."""
    actor = get_current_user()
    offering = update_offering(actor, offering_id, request.get_json(silent=True), ip_address=request.remote_addr)
    return success_response(
        data={"offering": offering},
        message="Course offering updated successfully.",
        status_code=200,
    )


@offering_bp.delete("/<int:offering_id>")
@role_required("admin", "coordinator")
def remove_offering(offering_id: int):
    """Delete an offering if it has no reservation records (admin or assigned coordinator)."""
    actor = get_current_user()
    delete_offering(actor, offering_id, ip_address=request.remote_addr)
    return success_response(
        data=None,
        message="Course offering deleted successfully.",
        status_code=200,
    )
