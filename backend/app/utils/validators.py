"""Input validation helpers for backend services and routes."""

import re
from datetime import datetime, timezone

EMAIL_PATTERN = re.compile(r"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$")


def sanitize_str(value, max_length: int | None = None) -> str:
    """Trim string input and enforce optional max length."""
    if value is None:
        return ""
    text = str(value).strip()
    if max_length is not None and len(text) > max_length:
        return text[:max_length]
    return text


def validate_email(email: str) -> str | None:
    """Return normalized lowercase email or None if invalid."""
    cleaned = sanitize_str(email, 120).lower()
    if not cleaned or not EMAIL_PATTERN.match(cleaned):
        return None
    return cleaned


def validate_password_strength(password: str) -> list[str]:
    """Validate password complexity and return list of violation messages."""
    errors = []
    if not isinstance(password, str) or len(password) < 8:
        errors.append("Password must be at least 8 characters long.")
        return errors
    if not any(ch.isupper() for ch in password):
        errors.append("Password must contain at least one uppercase letter.")
    if not any(ch.islower() for ch in password):
        errors.append("Password must contain at least one lowercase letter.")
    if not any(ch.isdigit() for ch in password):
        errors.append("Password must contain at least one digit.")
    return errors


def parse_int(value, field_name: str, minimum: int | None = None, maximum: int | None = None) -> tuple[int | None, str | None]:
    """Safely parse an integer within optional inclusive bounds."""
    if isinstance(value, bool):
        return None, f"{field_name} must be an integer."
    try:
        parsed = int(value)
    except (TypeError, ValueError):
        return None, f"{field_name} must be a valid integer."
    if minimum is not None and parsed < minimum:
        return None, f"{field_name} must be at least {minimum}."
    if maximum is not None and parsed > maximum:
        return None, f"{field_name} must be at most {maximum}."
    return parsed, None


def parse_bool(value) -> bool | None:
    """Parse strict boolean or boolean-like string/int values safely."""
    if isinstance(value, bool):
        return value
    if isinstance(value, int) and value in (0, 1):
        return bool(value)
    if isinstance(value, str):
        text = value.strip().lower()
        if text in {"1", "true", "yes"}:
            return True
        if text in {"0", "false", "no"}:
            return False
    return None


def parse_iso_datetime(value, field_name: str) -> tuple[datetime | None, str | None]:
    """Parse an ISO-8601 datetime string into a naive UTC datetime."""
    if isinstance(value, datetime):
        if value.tzinfo is not None:
            return value.astimezone(timezone.utc).replace(tzinfo=None), None
        return value, None
    if not isinstance(value, str) or not value.strip():
        return None, f"{field_name} must be a valid ISO datetime string."
    text = value.strip()
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    try:
        parsed = datetime.fromisoformat(text)
    except ValueError:
        return None, f"{field_name} must be a valid ISO datetime string."
    if parsed.tzinfo is not None:
        parsed = parsed.astimezone(timezone.utc).replace(tzinfo=None)
    return parsed, None

