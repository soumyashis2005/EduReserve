"""Administrator-only HTTP routes."""

from flask import Blueprint, request

from app.middleware.auth_middleware import get_current_user, role_required
from app.services.admin_service import (
    create_category,
    delete_category,
    get_admin_dashboard_summary,
    get_admin_reports,
    get_user_detail,
    list_admin_categories,
    list_audit_logs,
    list_users,
    update_category,
    update_user_role,
    update_user_status,
)
from app.utils.responses import success_response

admin_bp = Blueprint("admin", __name__, url_prefix="/api/admin")


@admin_bp.get("/dashboard")
@role_required("admin")
def dashboard():
    """Return system-wide metrics, recent audit logs, and recent reservations."""
    data = get_admin_dashboard_summary()
    return success_response(
        data=data,
        message="Admin dashboard retrieved successfully.",
        status_code=200,
    )


@admin_bp.get("/users")
@role_required("admin")
def get_users():
    """List all users with search, role, active status, and pagination."""
    result = list_users(request.args.to_dict())
    return success_response(
        data={"items": result["items"]},
        meta=result["meta"],
        message="Users retrieved successfully.",
        status_code=200,
    )


@admin_bp.get("/users/<int:user_id>")
@role_required("admin")
def get_user(user_id: int):
    """Get detailed information for a specific user."""
    user = get_user_detail(user_id)
    return success_response(
        data={"user": user},
        message="User retrieved successfully.",
        status_code=200,
    )


@admin_bp.patch("/users/<int:user_id>/status")
@role_required("admin")
def patch_user_status(user_id: int):
    """Activate or deactivate a user account."""
    actor = get_current_user()
    user = update_user_status(
        actor,
        user_id,
        request.get_json(silent=True),
        ip_address=request.remote_addr,
    )
    return success_response(
        data={"user": user},
        message="User account status updated successfully.",
        status_code=200,
    )


@admin_bp.patch("/users/<int:user_id>/role")
@role_required("admin")
def patch_user_role(user_id: int):
    """Update a staff user's role safely."""
    actor = get_current_user()
    user = update_user_role(
        actor,
        user_id,
        request.get_json(silent=True),
        ip_address=request.remote_addr,
    )
    return success_response(
        data={"user": user},
        message="User role updated successfully.",
        status_code=200,
    )


@admin_bp.get("/categories")
@role_required("admin")
def get_categories():
    """List categories with optional search filtering."""
    items = list_admin_categories(request.args.to_dict())
    return success_response(
        data={"items": items},
        message="Categories retrieved successfully.",
        status_code=200,
    )


@admin_bp.post("/categories")
@role_required("admin")
def add_category():
    """Create a new course category."""
    actor = get_current_user()
    category = create_category(
        actor,
        request.get_json(silent=True),
        ip_address=request.remote_addr,
    )
    return success_response(
        data={"category": category},
        message="Category created successfully.",
        status_code=201,
    )


@admin_bp.route("/categories/<int:category_id>", methods=["PUT", "PATCH"])
@role_required("admin")
def edit_category(category_id: int):
    """Update an existing category."""
    actor = get_current_user()
    category = update_category(
        actor,
        category_id,
        request.get_json(silent=True),
        ip_address=request.remote_addr,
    )
    return success_response(
        data={"category": category},
        message="Category updated successfully.",
        status_code=200,
    )


@admin_bp.delete("/categories/<int:category_id>")
@role_required("admin")
def remove_category(category_id: int):
    """Delete a category only if no courses reference it."""
    actor = get_current_user()
    delete_category(actor, category_id, ip_address=request.remote_addr)
    return success_response(
        data=None,
        message="Category deleted successfully.",
        status_code=200,
    )


@admin_bp.get("/audit-logs")
@role_required("admin")
def get_audit_logs():
    """List read-only audit logs with filters and pagination."""
    result = list_audit_logs(request.args.to_dict())
    return success_response(
        data={
            "items": result["items"],
            "available_actions": result["available_actions"],
            "available_entities": result["available_entities"],
        },
        meta=result["meta"],
        message="Audit logs retrieved successfully.",
        status_code=200,
    )


@admin_bp.get("/reports")
@role_required("admin")
def get_reports():
    """Return system-wide, course-wise, and offering-wise reports."""
    data = get_admin_reports(request.args.to_dict())
    return success_response(
        data=data,
        message="Admin reports retrieved successfully.",
        status_code=200,
    )
