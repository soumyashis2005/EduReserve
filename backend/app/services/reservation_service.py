"""Transactional course reservation and cancellation service."""

import math
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError

from app import db
from app.middleware.error_handlers import (
    AuthorizationError,
    ConflictError,
    NotFoundError,
    ValidationError,
)
from app.models.base import utc_now
from app.models.course import Course
from app.models.offering import CourseOffering
from app.models.reservation import Reservation
from app.models.student import Student
from app.models.user import User
from app.services.audit_service import record_audit_log
from app.services.eligibility_service import evaluate_student_eligibility
from app.services.notification_service import create_notification
from app.services.seat_lock_service import (
    count_confirmed_seats,
    generate_unique_reservation_code,
    get_sqlite_offering_lock,
    lock_offering_row,
)
from app.services.waitlist_service import (
    create_waitlist_entry_in_locked_tx,
    promote_next_eligible_in_locked_tx,
    resequence_waitlist_in_locked_tx,
)
from app.utils.validators import parse_int, sanitize_str


def _offering_label(offering: CourseOffering) -> str:
    code = offering.course.course_code if offering.course else offering.offering_code
    return f"{code} ({offering.term} - Section {offering.section})"


def create_reservation(user: User, payload: dict, ip_address: str | None = None) -> dict:
    """Validate eligibility and atomically confirm a seat or join waitlist if requested."""
    if not isinstance(payload, dict):
        raise ValidationError("Invalid JSON request body.")

    offering_id, off_err = parse_int(payload.get("offering_id"), "offering_id", minimum=1)
    if off_err:
        raise ValidationError(off_err, errors={"offering_id": off_err})

    join_waitlist_flag = bool(payload.get("join_waitlist", False))

    if user.role != "student":
        raise AuthorizationError("Only student accounts can create course reservations.")
    if not user.student_profile:
        raise ValidationError(
            "Student profile is missing. Complete your student profile before reserving courses.",
            code="PROFILE_INCOMPLETE",
        )

    user_id = user.id
    dialect = db.engine.dialect.name
    sqlite_lock = get_sqlite_offering_lock(offering_id) if dialect != "mysql" else None

    if sqlite_lock:
        sqlite_lock.acquire()
    try:
        # Close any prior read-only snapshot (e.g. from auth middleware) before locking
        if not db.session.new and not db.session.dirty and not db.session.deleted:
            db.session.commit()

        fresh_user = db.session.get(User, user_id)
        if not fresh_user or not fresh_user.student_profile:
            raise ValidationError(
                "Student profile is missing. Complete your student profile before reserving courses.",
                code="PROFILE_INCOMPLETE",
            )

        offering = lock_offering_row(offering_id)
        existing_active = (
            db.session.query(Reservation)
            .filter(
                Reservation.student_id == fresh_user.student_profile.id,
                Reservation.offering_id == offering.id,
                Reservation.status.in_(["Confirmed", "Waitlisted"]),
            )
            .with_for_update()
            .first()
        )
        eligibility = evaluate_student_eligibility(fresh_user, offering)

        if existing_active or not eligibility["checks"]["no_duplicate_reservation"]:
            dup_msg = (
                f"You already have an active '{existing_active.status}' reservation ({existing_active.reservation_code}) for this offering."
                if existing_active
                else next(
                    (r for r in eligibility["reasons"] if "already have an active" in r),
                    "You already have an active reservation or waitlist entry for this offering.",
                )
            )
            raise ConflictError(dup_msg, code="DUPLICATE_RESERVATION")

        if not eligibility["eligible"]:
            raise ValidationError(
                eligibility["reasons"][0],
                errors={"reasons": eligibility["reasons"], "checks": eligibility["checks"]},
                code="ELIGIBILITY_FAILED",
            )

        confirmed = count_confirmed_seats(offering.id)
        if confirmed >= offering.capacity:
            if join_waitlist_flag:
                entry = create_waitlist_entry_in_locked_tx(
                    fresh_user,
                    offering,
                    ip_address=ip_address,
                )
                db.session.commit()
                return entry.reservation.to_dict(include_details=True)

            raise ConflictError(
                "This course offering is currently full. No available seats remain.",
                errors={
                    "available_seats": 0,
                    "capacity": offering.capacity,
                    "waitlist_enabled": offering.waitlist_enabled,
                    "waitlisted_count": offering.waitlisted_count(),
                },
                code="COURSE_FULL",
            )

        student = fresh_user.student_profile
        reservation = Reservation(
            reservation_code=generate_unique_reservation_code(),
            student_id=student.id,
            offering_id=offering.id,
            status="Confirmed",
            active_key=Reservation.build_active_key(student.id, offering.id),
            reserved_at=utc_now(),
        )
        db.session.add(reservation)
        db.session.flush()

        create_notification(
            user_id=fresh_user.id,
            title="Reservation Confirmed",
            message=(
                f"Your seat in {_offering_label(offering)} is confirmed. "
                f"Reservation code: {reservation.reservation_code}."
            ),
            notification_type="reservation",
            related_entity_type="reservation",
            related_entity_id=reservation.id,
        )

        record_audit_log(
            actor_user_id=fresh_user.id,
            action="RESERVATION_CONFIRMED",
            entity_type="reservation",
            entity_id=reservation.id,
            details=(
                f"Student {student.student_number} confirmed seat in {offering.offering_code} "
                f"({reservation.reservation_code})."
            ),
            ip_address=ip_address,
        )
        db.session.commit()
        return reservation.to_dict(include_details=True)

    except IntegrityError:
        db.session.rollback()
        raise ConflictError(
            "You already have an active reservation for this offering.",
            code="DUPLICATE_RESERVATION",
        )
    except Exception:
        db.session.rollback()
        raise
    finally:
        if sqlite_lock:
            sqlite_lock.release()


def list_my_reservations(user: User, params: dict) -> dict:
    """List reservations belonging to the authenticated student."""
    if not user.student_profile:
        raise ValidationError("Student profile not found.")

    page, page_err = parse_int(params.get("page", 1), "page", minimum=1)
    if page_err:
        raise ValidationError(page_err)
    per_page, per_err = parse_int(params.get("per_page", 12), "per_page", minimum=1, maximum=50)
    if per_err:
        raise ValidationError(per_err)

    query = Reservation.query.filter_by(student_id=user.student_profile.id)

    status_filter = sanitize_str(params.get("status"), 20)
    if status_filter:
        if status_filter not in {"Confirmed", "Waitlisted", "Cancelled", "Rejected"}:
            raise ValidationError("Invalid reservation status filter.")
        query = query.filter(Reservation.status == status_filter)

    query = query.order_by(Reservation.reserved_at.desc(), Reservation.id.desc())
    total = query.count()
    total_pages = max(1, math.ceil(total / per_page)) if total > 0 else 1
    items = query.offset((page - 1) * per_page).limit(per_page).all()

    return {
        "items": [res.to_dict(include_details=True) for res in items],
        "meta": {
            "page": page,
            "per_page": per_page,
            "total": total,
            "total_pages": total_pages,
        },
    }


def _ensure_reservation_access(user: User, reservation: Reservation) -> None:
    if user.role == "admin":
        return
    if user.role == "student":
        if not user.student_profile or reservation.student_id != user.student_profile.id:
            raise AuthorizationError("You do not have permission to access this reservation.")
        return
    if user.role == "coordinator":
        if not user.coordinator_profile:
            raise AuthorizationError("Coordinator profile not found.")
        offering = reservation.offering
        if offering and offering.coordinator_id not in (None, user.coordinator_profile.id):
            raise AuthorizationError("You can only access reservations for your assigned offerings.")
        return
    raise AuthorizationError("Access denied.")


def get_reservation_detail(user: User, reservation_id: int) -> dict:
    """Retrieve a single reservation after verifying role/ownership permissions."""
    reservation = db.session.get(Reservation, reservation_id)
    if not reservation:
        raise NotFoundError("Reservation not found.")
    _ensure_reservation_access(user, reservation)
    return reservation.to_dict(include_details=True)


def cancel_reservation(
    user: User,
    reservation_id: int,
    payload: dict | None = None,
    ip_address: str | None = None,
) -> dict:
    """Cancel an active reservation, release seat, promote next eligible waitlisted student, and notify."""
    reservation = db.session.get(Reservation, reservation_id)
    if not reservation:
        raise NotFoundError("Reservation not found.")

    _ensure_reservation_access(user, reservation)

    if reservation.status in {"Cancelled", "Rejected"}:
        raise ConflictError(
            f"Reservation {reservation.reservation_code} is already {reservation.status.lower()}.",
            code="ALREADY_CANCELLED",
        )

    reason = sanitize_str((payload or {}).get("reason"), 255) or (
        "Cancelled by student" if user.role == "student" else f"Cancelled by {user.role}"
    )

    reservation_id_val = reservation.id
    offering_id_val = reservation.offering_id
    actor_id = user.id
    actor_role = user.role
    dialect = db.engine.dialect.name
    sqlite_lock = get_sqlite_offering_lock(offering_id_val) if dialect != "mysql" else None
    if sqlite_lock:
        sqlite_lock.acquire()
    try:
        if not db.session.new and not db.session.dirty and not db.session.deleted:
            db.session.commit()

        offering = lock_offering_row(offering_id_val)
        locked_reservation = (
            db.session.query(Reservation)
            .filter(Reservation.id == reservation_id_val)
            .with_for_update()
            .first()
        )
        if not locked_reservation:
            raise NotFoundError("Reservation not found.")
        if locked_reservation.status in {"Cancelled", "Rejected"}:
            raise ConflictError(
                f"Reservation {locked_reservation.reservation_code} is already {locked_reservation.status.lower()}.",
                code="ALREADY_CANCELLED",
            )

        if actor_role == "student" and offering.cancellation_deadline:
            if utc_now() > offering.cancellation_deadline:
                raise ValidationError(
                    f"Cancellation deadline passed on {offering.cancellation_deadline.strftime('%Y-%m-%d %H:%M UTC')}.",
                    code="CANCELLATION_DEADLINE_PASSED",
                )

        previous_status = locked_reservation.status
        locked_reservation.status = "Cancelled"
        locked_reservation.active_key = None
        locked_reservation.cancelled_at = utc_now()
        locked_reservation.cancellation_reason = reason

        if locked_reservation.waitlist_entry and locked_reservation.waitlist_entry.status == "Waiting":
            locked_reservation.waitlist_entry.status = "Cancelled"

        if locked_reservation.student and locked_reservation.student.user_id:
            create_notification(
                user_id=locked_reservation.student.user_id,
                title="Reservation Cancelled",
                message=(
                    f"Your reservation {locked_reservation.reservation_code} for "
                    f"{_offering_label(offering)} has been cancelled. Reason: {reason}."
                ),
                notification_type="cancellation",
                related_entity_type="reservation",
                related_entity_id=locked_reservation.id,
            )

        record_audit_log(
            actor_user_id=actor_id,
            action="RESERVATION_CANCELLED",
            entity_type="reservation",
            entity_id=locked_reservation.id,
            details=(
                f"Cancelled {previous_status} reservation {locked_reservation.reservation_code} "
                f"for {offering.offering_code}. Reason: {reason}"
            ),
            ip_address=ip_address,
        )

        promoted_entry = None
        if previous_status == "Confirmed":
            promoted_entry = promote_next_eligible_in_locked_tx(
                offering,
                actor_user_id=actor_id,
                ip_address=ip_address,
            )
        elif previous_status == "Waitlisted":
            resequence_waitlist_in_locked_tx(offering, notify_position_change=True)

        db.session.commit()
        result = locked_reservation.to_dict(include_details=True)
        if promoted_entry:
            result["promoted_reservation_code"] = (
                promoted_entry.reservation.reservation_code if promoted_entry.reservation else None
            )
        return result
    except Exception:
        db.session.rollback()
        raise
    finally:
        if sqlite_lock:
            sqlite_lock.release()


def list_all_reservations(user: User, params: dict) -> dict:
    """List reservations for admin or assigned offerings for coordinator."""
    page, page_err = parse_int(params.get("page", 1), "page", minimum=1)
    if page_err:
        raise ValidationError(page_err)
    per_page, per_err = parse_int(params.get("per_page", 15), "per_page", minimum=1, maximum=100)
    if per_err:
        raise ValidationError(per_err)

    query = (
        Reservation.query.join(CourseOffering)
        .join(Course)
        .join(Student)
        .join(User, Student.user_id == User.id)
    )

    if user.role == "coordinator":
        if not user.coordinator_profile:
            raise AuthorizationError("Coordinator profile not found.")
        query = query.filter(
            or_(
                CourseOffering.coordinator_id == user.coordinator_profile.id,
                CourseOffering.coordinator_id.is_(None),
            )
        )

    offering_id_raw = params.get("offering_id")
    if offering_id_raw not in (None, ""):
        off_id, off_err = parse_int(offering_id_raw, "offering_id", minimum=1)
        if off_err:
            raise ValidationError(off_err)
        if user.role == "coordinator":
            offering = db.session.get(CourseOffering, off_id)
            if not offering:
                raise NotFoundError("Course offering not found.")
            if offering.coordinator_id not in (None, user.coordinator_profile.id):
                raise AuthorizationError("You can only view reservations for your assigned offerings.")
        query = query.filter(Reservation.offering_id == off_id)

    status_filter = sanitize_str(params.get("status"), 20)
    if status_filter:
        if status_filter not in {"Confirmed", "Waitlisted", "Cancelled", "Rejected"}:
            raise ValidationError("Invalid status filter.")
        query = query.filter(Reservation.status == status_filter)

    term_filter = sanitize_str(params.get("term"), 40)
    if term_filter:
        query = query.filter(CourseOffering.term.ilike(f"%{term_filter}%"))

    search = sanitize_str(params.get("search") or params.get("q"), 120)
    if search:
        like_term = f"%{search}%"
        query = query.filter(
            or_(
                Reservation.reservation_code.ilike(like_term),
                CourseOffering.offering_code.ilike(like_term),
                Course.course_code.ilike(like_term),
                Course.title.ilike(like_term),
                Student.student_number.ilike(like_term),
                User.full_name.ilike(like_term),
            )
        )

    query = query.order_by(Reservation.reserved_at.desc(), Reservation.id.desc())
    total = query.count()
    total_pages = max(1, math.ceil(total / per_page)) if total > 0 else 1
    items = query.offset((page - 1) * per_page).limit(per_page).all()

    return {
        "items": [res.to_dict(include_details=True) for res in items],
        "meta": {
            "page": page,
            "per_page": per_page,
            "total": total,
            "total_pages": total_pages,
        },
    }
