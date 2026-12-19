"""Unique human-readable identifier generators."""

import secrets
from datetime import datetime, timezone


def generate_student_number() -> str:
    """Generate a unique student identifier such as STU-2026-48219."""
    year = datetime.now(timezone.utc).year
    suffix = secrets.randbelow(90000) + 10000
    return f"STU-{year}-{suffix}"


def generate_employee_id() -> str:
    """Generate a unique coordinator employee identifier."""
    suffix = secrets.randbelow(90000) + 10000
    return f"EMP-{suffix}"


def generate_reservation_code() -> str:
    """Generate a unique reservation code such as RES-2026-A7F3C2."""
    year = datetime.now(timezone.utc).year
    token = secrets.token_hex(3).upper()
    return f"RES-{year}-{token}"
