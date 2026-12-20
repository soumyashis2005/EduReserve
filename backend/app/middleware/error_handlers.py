"""Domain exceptions and centralized HTTP/JWT error handlers."""

from flask import current_app
from werkzeug.exceptions import HTTPException

from app import db
from app.utils.responses import error_response


class AppError(Exception):
    """Base application error carrying HTTP status code and structured errors."""

    def __init__(self, message: str, status_code: int = 400, errors: dict | None = None, code: str | None = None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.errors = errors
        self.code = code


class ValidationError(AppError):
    def __init__(self, message: str = "Validation failed.", errors: dict | None = None, code: str = "VALIDATION_ERROR"):
        super().__init__(message=message, status_code=400, errors=errors, code=code)


class AuthenticationError(AppError):
    def __init__(self, message: str = "Invalid credentials.", code: str = "AUTHENTICATION_ERROR"):
        super().__init__(message=message, status_code=401, code=code)


class AuthorizationError(AppError):
    def __init__(self, message: str = "You do not have permission to perform this action."):
        super().__init__(message=message, status_code=403, code="FORBIDDEN")


class NotFoundError(AppError):
    def __init__(self, message: str = "Requested resource was not found."):
        super().__init__(message=message, status_code=404, code="NOT_FOUND")


class ConflictError(AppError):
    def __init__(self, message: str = "Resource conflict.", errors: dict | None = None, code: str = "CONFLICT"):
        super().__init__(message=message, status_code=409, errors=errors, code=code)


def register_error_handlers(app, jwt_manager) -> None:
    """Attach JSON error handlers for application, HTTP, and JWT errors."""

    @app.errorhandler(AppError)
    def handle_app_error(err: AppError):
        return error_response(err.message, status_code=err.status_code, errors=err.errors, code=err.code)

    @app.errorhandler(404)
    def handle_not_found(_err):
        return error_response("Endpoint or resource not found.", status_code=404, code="NOT_FOUND")

    @app.errorhandler(405)
    def handle_method_not_allowed(_err):
        return error_response("HTTP method not allowed for this endpoint.", status_code=405, code="METHOD_NOT_ALLOWED")

    @app.errorhandler(HTTPException)
    def handle_http_exception(err: HTTPException):
        status_code = err.code or 400
        code_name = err.name.upper().replace(" ", "_") if err.name else "HTTP_ERROR"
        return error_response(err.description or "Request failed.", status_code=status_code, code=code_name)

    @app.errorhandler(500)
    def handle_internal_error(err):
        db.session.rollback()
        current_app.logger.exception("Unhandled server exception: %s", err)
        return error_response("An unexpected server error occurred.", status_code=500, code="INTERNAL_ERROR")

    @jwt_manager.expired_token_loader
    def handle_expired_token(_jwt_header, _jwt_payload):
        return error_response("Access token has expired. Please log in again.", status_code=401, code="TOKEN_EXPIRED")

    @jwt_manager.invalid_token_loader
    def handle_invalid_token(_reason):
        return error_response("Invalid authentication token.", status_code=401, code="INVALID_TOKEN")

    @jwt_manager.unauthorized_loader
    def handle_missing_token(_reason):
        return error_response("Authentication token is missing.", status_code=401, code="MISSING_TOKEN")

    @jwt_manager.revoked_token_loader
    def handle_revoked_token(_jwt_header, _jwt_payload):
        return error_response("Authentication token has been revoked.", status_code=401, code="REVOKED_TOKEN")
