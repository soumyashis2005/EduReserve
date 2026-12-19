"""Standardized JSON response helpers for Flask routes."""

from flask import jsonify


def success_response(data=None, message: str = "Success", status_code: int = 200, meta: dict | None = None):
    """Build a consistent success JSON response."""
    payload = {
        "success": True,
        "message": message,
        "data": data,
    }
    if meta is not None:
        payload["meta"] = meta
    return jsonify(payload), status_code


def error_response(message: str, status_code: int = 400, errors: dict | None = None, code: str | None = None):
    """Build a consistent error JSON response without leaking internals."""
    payload = {
        "success": False,
        "message": message,
    }
    if errors is not None:
        payload["errors"] = errors
    if code is not None:
        payload["code"] = code
    return jsonify(payload), status_code
