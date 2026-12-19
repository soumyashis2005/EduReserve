"""Shared locking and transactional seat-counting primitives for reservations and waitlists."""

import threading

from app import db
from app.middleware.error_handlers import ConflictError, NotFoundError
from app.models.offering import CourseOffering
from app.models.reservation import Reservation
from app.utils.codes import generate_reservation_code

# Fallback in-process lock per offering for non-MySQL dialects (e.g., SQLite tests)
_SQLITE_OFFERING_LOCKS: dict[int, threading.Lock] = {}
_LOCKS_GUARD = threading.Lock()


def get_sqlite_offering_lock(offering_id: int) -> threading.Lock:
    """Return a per-offering threading lock for non-MySQL test databases."""
    with _LOCKS_GUARD:
        lock = _SQLITE_OFFERING_LOCKS.get(offering_id)
        if lock is None:
            lock = threading.Lock()
            _SQLITE_OFFERING_LOCKS[offering_id] = lock
        return lock


def generate_unique_reservation_code() -> str:
    """Generate a unique human-readable reservation code."""
    for _ in range(10):
        candidate = generate_reservation_code()
        if not Reservation.query.filter_by(reservation_code=candidate).first():
            return candidate
    raise ConflictError("Unable to generate a unique reservation code. Please retry.")


def lock_offering_row(offering_id: int) -> CourseOffering:
    """Acquire a row-level exclusive lock on the target offering inside the active transaction."""
    offering = (
        db.session.query(CourseOffering)
        .filter(CourseOffering.id == offering_id)
        .with_for_update()
        .first()
    )
    if not offering:
        raise NotFoundError("Course offering not found.")
    return offering


def count_confirmed_seats(offering_id: int) -> int:
    """Count confirmed seats using a locking read so InnoDB REPEATABLE READ sees latest commits."""
    rows = (
        db.session.query(Reservation.id)
        .filter(Reservation.offering_id == offering_id, Reservation.status == "Confirmed")
        .with_for_update()
        .all()
    )
    return len(rows)
