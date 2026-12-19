"""Authentication and profile management HTTP routes."""

from flask import Blueprint, request
from flask_jwt_extended import get_jwt

from app.middleware.auth_middleware import get_current_user, role_required
from app.services.audit_service import record_audit_log
from app.services.auth_service import (
    authenticate_user,
    get_user_profile,
    register_staff,
    register_student,
    update_user_profile,
)
from app.utils.responses import success_response
from app.utils.token_blocklist import revoke_jti

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


@auth_bp.post("/register")
def register():
    """Register a new student account."""
    payload = request.get_json(silent=True)
    result = register_student(payload, ip_address=request.remote_addr)
    return success_response(
        data=result,
        message="Student account registered successfully.",
        status_code=201,
    )


@auth_bp.post("/staff")
@role_required("admin")
def create_staff():
    """Register a coordinator or administrator account (admin only)."""
    actor = get_current_user()
    payload = request.get_json(silent=True)
    result = register_staff(actor, payload, ip_address=request.remote_addr)
    return success_response(
        data=result,
        message="Staff account registered successfully.",
        status_code=201,
    )


@auth_bp.post("/login")
def login():
    """Authenticate any active user and return a JWT access token."""
    payload = request.get_json(silent=True)
    result = authenticate_user(payload, ip_address=request.remote_addr)
    return success_response(
        data=result,
        message="Login successful.",
        status_code=200,
    )


@auth_bp.post("/logout")
@role_required("student", "coordinator", "admin")
def logout():
    """Revoke current access token and record user logout event for audit traceability."""
    user = get_current_user()
    jwt_payload = get_jwt()
    revoke_jti(jwt_payload.get("jti"), jwt_payload.get("exp"))
    record_audit_log(
        actor_user_id=user.id,
        action="LOGOUT",
        entity_type="user",
        entity_id=user.id,
        details=f"User {user.email} logged out.",
        ip_address=request.remote_addr,
        commit=True,
    )
    return success_response(data=None, message="Logged out successfully.", status_code=200)


@auth_bp.get("/me")
@role_required("student", "coordinator", "admin")
def me():
    """Return the currently authenticated user's profile."""
    user = get_current_user()
    return success_response(
        data={"user": get_user_profile(user)},
        message="Profile retrieved successfully.",
        status_code=200,
    )


@auth_bp.route("/profile", methods=["PUT", "PATCH"])
@role_required("student", "coordinator", "admin")
def update_profile():
    """Update the currently authenticated user's profile."""
    user = get_current_user()
    payload = request.get_json(silent=True)
    result = update_user_profile(user, payload, ip_address=request.remote_addr)
    return success_response(
        data=result,
        message="Profile updated successfully.",
        status_code=200,
    )
