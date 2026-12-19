"""JWT verification and role-based access control decorators."""

from functools import wraps

from flask import g
from flask_jwt_extended import get_jwt_identity, verify_jwt_in_request

from app import db
from app.middleware.error_handlers import AuthenticationError, AuthorizationError
from app.models.user import User


def role_required(*allowed_roles: str):
    """Ensure the request carries a valid JWT belonging to an active user with an allowed role."""

    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            verify_jwt_in_request()
            identity = get_jwt_identity()
            try:
                user_id = int(identity)
            except (TypeError, ValueError):
                raise AuthenticationError("Invalid token subject.", code="INVALID_TOKEN")

            user = db.session.get(User, user_id)
            if not user:
                raise AuthenticationError("User account no longer exists.", code="INVALID_TOKEN")
            if not user.is_active:
                raise AuthorizationError("Your account has been deactivated. Contact an administrator.")

            if allowed_roles and user.role not in allowed_roles:
                raise AuthorizationError(
                    f"Access denied. Required role: {', '.join(allowed_roles)}."
                )

            g.current_user = user
            return fn(*args, **kwargs)

        return wrapper

    return decorator


def get_current_user() -> User:
    """Return the authenticated User attached by @role_required."""
    user = getattr(g, "current_user", None)
    if user is None:
        raise AuthenticationError("Authentication required.")
    return user


def get_optional_current_user() -> User | None:
    """Return authenticated active User if a valid JWT is provided, otherwise None."""
    try:
        verify_jwt_in_request(optional=True)
        identity = get_jwt_identity()
        if not identity:
            return None
        user = db.session.get(User, int(identity))
        if user and user.is_active:
            return user
    except Exception:
        return None
    return None
