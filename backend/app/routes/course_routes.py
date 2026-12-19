"""Course catalogue and category HTTP routes."""

from flask import Blueprint, request

from app.middleware.auth_middleware import (
    get_current_user,
    get_optional_current_user,
    role_required,
)
from app.services.course_service import (
    create_course,
    delete_course,
    get_course_detail,
    list_categories,
    list_courses,
    set_course_publish_status,
    update_course,
)
from app.utils.responses import success_response

course_bp = Blueprint("courses", __name__, url_prefix="/api")


@course_bp.get("/categories")
def get_categories():
    """Return all course categories."""
    categories = list_categories()
    return success_response(
        data={"items": categories},
        message="Categories retrieved successfully.",
        status_code=200,
    )


@course_bp.get("/courses")
def get_courses():
    """List courses with search, category/credits filtering, and pagination."""
    caller = get_optional_current_user()
    result = list_courses(request.args.to_dict(), caller=caller)
    return success_response(
        data={"items": result["items"]},
        meta=result["meta"],
        message="Courses retrieved successfully.",
        status_code=200,
    )


@course_bp.get("/courses/<int:course_id>")
def get_course(course_id: int):
    """Get detailed course information including prerequisites and offerings."""
    caller = get_optional_current_user()
    course = get_course_detail(course_id, caller=caller)
    return success_response(
        data={"course": course},
        message="Course details retrieved successfully.",
        status_code=200,
    )


@course_bp.post("/courses")
@role_required("admin")
def add_course():
    """Create a new course (admin only)."""
    actor = get_current_user()
    course = create_course(actor, request.get_json(silent=True), ip_address=request.remote_addr)
    return success_response(
        data={"course": course},
        message="Course created successfully.",
        status_code=201,
    )


@course_bp.route("/courses/<int:course_id>", methods=["PUT", "PATCH"])
@role_required("admin", "coordinator")
def edit_course(course_id: int):
    """Update course metadata and prerequisites (admin or coordinator)."""
    actor = get_current_user()
    course = update_course(actor, course_id, request.get_json(silent=True), ip_address=request.remote_addr)
    return success_response(
        data={"course": course},
        message="Course updated successfully.",
        status_code=200,
    )


@course_bp.patch("/courses/<int:course_id>/publish")
@role_required("admin")
def publish_course(course_id: int):
    """Publish a course to make it visible in the public catalogue (admin only)."""
    actor = get_current_user()
    course = set_course_publish_status(actor, course_id, publish=True, ip_address=request.remote_addr)
    return success_response(
        data={"course": course},
        message="Course published successfully.",
        status_code=200,
    )


@course_bp.patch("/courses/<int:course_id>/unpublish")
@role_required("admin")
def unpublish_course(course_id: int):
    """Unpublish a course from the public catalogue (admin only)."""
    actor = get_current_user()
    course = set_course_publish_status(actor, course_id, publish=False, ip_address=request.remote_addr)
    return success_response(
        data={"course": course},
        message="Course unpublished successfully.",
        status_code=200,
    )


@course_bp.delete("/courses/<int:course_id>")
@role_required("admin")
def remove_course(course_id: int):
    """Delete a course if it has no reservation or prerequisite dependencies (admin only)."""
    actor = get_current_user()
    delete_course(actor, course_id, ip_address=request.remote_addr)
    return success_response(
        data=None,
        message="Course deleted successfully.",
        status_code=200,
    )
