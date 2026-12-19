"""Waitlist queue management, FIFO ordering, and automatic promotion service."""

import math
from sqlalchemy.exc import IntegrityError

from app import db
from app.middleware.error_handlers import (
    AuthorizationError,
    ConflictError,
    NotFoundError,
    ValidationError,
)
from app.models.base import utc_now
from app.models.offering import CourseOffering
from app.models.reservation import Reservation
from app.models.user import User
from app.models.waitlist import WaitlistEntry
from app.services.audit_service import record_audit_log
from app.services.eligibility_service import evaluate_student_eligibility
from app.services.notification_service import create_notification
from app.services.seat_lock_service import (
    count_confirmed_seats,
    generate_unique_reservation_code,
    get_sqlite_offering_lock,
    lock_offering_row,
)
from app.utils.validators import parse_int, sanitize_str


def _offering_label(offering: CourseOffering) -> str:
    code = offering.course.course_code if offering.course else offering.offering_code
    return f"{code} ({offering.term} - Section {offering.section})"


def resequence_waitlist_in_locked_tx(
    offering: CourseOffering,
    notify_position_change: bool = True,
) -> None:
    """Compact queue positions (1..N) in FIFO order and optionally notify students who moved up."""
    waiting_entries = (
        db.session.query(WaitlistEntry)
        .filter(WaitlistEntry.offering_id == offering.id, WaitlistEntry.status == "Waiting")
        .order_by(
            WaitlistEntry.queue_position.asc(),
            WaitlistEntry.joined_at.asc(),
            WaitlistEntry.id.asc(),
        )
        .with_for_update()
        .all()
    )
    label = _offering_label(offering)
    for new_pos, entry in enumerate(waiting_entries, start=1):
        if entry.queue_position != new_pos:
            old_pos = entry.queue_position
            entry.queue_position = new_pos
            if notify_position_change and entry.student and entry.student.user_id:
                create_notification(
                    user_id=entry.student.user_id,
                    title="Waitlist Position Updated",
                    message=(
                        f"Your waitlist position for {label} moved from #{old_pos} to #{new_pos}."
                    ),
                    notification_type="waitlist",
                    related_entity_type="waitlist_entry",
                    related_entity_id=entry.id,
                )


def create_waitlist_entry_in_locked_tx(
    user: User,
    offering: CourseOffering,
    ip_address: str | None = None,
) -> WaitlistEntry:
    """Append an eligible student to the FIFO waitlist inside an already-locked offering transaction."""
    if not offering.waitlist_enabled:
        raise ConflictError(
            "This course offering is full and waitlist is disabled.",
            code="WAITLIST_DISABLED",
        )

    student = user.student_profile
    waiting_rows = (
        db.session.query(WaitlistEntry)
        .filter(WaitlistEntry.offering_id == offering.id, WaitlistEntry.status == "Waiting")
        .order_by(WaitlistEntry.queue_position.desc())
        .with_for_update()
        .all()
    )
    next_position = (waiting_rows[0].queue_position + 1) if waiting_rows else 1

    reservation = Reservation(
        reservation_code=generate_unique_reservation_code(),
        student_id=student.id,
        offering_id=offering.id,
        status="Waitlisted",
        active_key=Reservation.build_active_key(student.id, offering.id),
        reserved_at=utc_now(),
    )
    db.session.add(reservation)
    db.session.flush()

    entry = WaitlistEntry(
        reservation_id=reservation.id,
        student_id=student.id,
        offering_id=offering.id,
        queue_position=next_position,
        status="Waiting",
        joined_at=utc_now(),
    )
    db.session.add(entry)
    db.session.flush()

    label = _offering_label(offering)
    create_notification(
        user_id=user.id,
        title="Added to Waitlist",
        message=(
            f"{label} is currently full. You have been added to the waitlist at position #{next_position} "
            f"(Code: {reservation.reservation_code})."
        ),
        notification_type="waitlist",
        related_entity_type="reservation",
        related_entity_id=reservation.id,
    )

    record_audit_log(
        actor_user_id=user.id,
        action="WAITLIST_JOINED",
        entity_type="waitlist_entry",
        entity_id=entry.id,
        details=(
            f"Student {student.student_number} joined waitlist #{next_position} for {offering.offering_code} "
            f"({reservation.reservation_code})."
        ),
        ip_address=ip_address,
    )
    return entry


def promote_next_eligible_in_locked_tx(
    offering: CourseOffering,
    actor_user_id: int | None,
    ip_address: str | None = None,
) -> WaitlistEntry | None:
    """Promote the first eligible FIFO waitlisted student inside an already-locked offering transaction."""
    if not offering.course or not offering.course.is_active or offering.status != "Open":
        return None

    if count_confirmed_seats(offering.id) >= offering.capacity:
        return None

    candidates = (
        db.session.query(WaitlistEntry)
        .filter(WaitlistEntry.offering_id == offering.id, WaitlistEntry.status == "Waiting")
        .order_by(
            WaitlistEntry.queue_position.asc(),
            WaitlistEntry.joined_at.asc(),
            WaitlistEntry.id.asc(),
        )
        .with_for_update()
        .all()
    )
    if not candidates:
        return None

    label = _offering_label(offering)
    promoted_entry: WaitlistEntry | None = None

    for entry in candidates:
        res = entry.reservation
        student = entry.student
        stu_user = student.user if student else None

        if not res or res.status != "Waitlisted" or not stu_user:
            entry.status = "Cancelled"
            continue

        eligibility = evaluate_student_eligibility(
            stu_user,
            offering,
            ignore_reservation_id=res.id,
        )
        if not eligibility["eligible"]:
            reason = "; ".join(eligibility["reasons"])[:255]
            entry.status = "Expired"
            res.status = "Rejected"
            res.active_key = None
            res.rejection_reason = reason

            record_audit_log(
                actor_user_id=actor_user_id,
                action="WAITLIST_ENTRY_SKIPPED_INELIGIBLE",
                entity_type="waitlist_entry",
                entity_id=entry.id,
                details=(
                    f"Skipped waitlist entry #{entry.queue_position} for {student.student_number} "
                    f"in {offering.offering_code}: {reason}"
                ),
                ip_address=ip_address,
            )
            create_notification(
                user_id=stu_user.id,
                title="Waitlist Eligibility Expired",
                message=(
                    f"A seat became available in {label}, but your waitlist entry was skipped: {reason}"
                ),
                notification_type="waitlist",
                related_entity_type="reservation",
                related_entity_id=res.id,
            )
            continue

        # Final capacity check right before confirming promotion
        if count_confirmed_seats(offering.id) >= offering.capacity:
            break

        entry.status = "Promoted"
        entry.promoted_at = utc_now()
        res.status = "Confirmed"
        res.active_key = Reservation.build_active_key(entry.student_id, offering.id)
        db.session.flush()

        record_audit_log(
            actor_user_id=actor_user_id,
            action="WAITLIST_PROMOTED",
            entity_type="waitlist_entry",
            entity_id=entry.id,
            details=(
                f"Promoted student {student.student_number} from waitlist #{entry.queue_position} "
                f"to Confirmed in {offering.offering_code} ({res.reservation_code})."
            ),
            ip_address=ip_address,
        )
        create_notification(
            user_id=stu_user.id,
            title="Promoted from Waitlist",
            message=(
                f"Great news! A seat opened up in {label}. Your reservation {res.reservation_code} "
                f"is now Confirmed."
            ),
            notification_type="promotion",
            related_entity_type="reservation",
            related_entity_id=res.id,
        )
        promoted_entry = entry
        break

    resequence_waitlist_in_locked_tx(offering, notify_position_change=True)
    return promoted_entry


def join_waitlist(user: User, payload: dict, ip_address: str | None = None) -> dict:
    """Validate eligibility and add a student to the waitlist for a full offering."""
    if not isinstance(payload, dict):
        raise ValidationError("Invalid JSON request body.")

    offering_id, off_err = parse_int(payload.get("offering_id"), "offering_id", minimum=1)
    if off_err:
        raise ValidationError(off_err, errors={"offering_id": off_err})

    if user.role != "student":
        raise AuthorizationError("Only student accounts can join course waitlists.")
    if not user.student_profile:
        raise ValidationError(
            "Student profile is missing. Complete your student profile before joining waitlists.",
            code="PROFILE_INCOMPLETE",
        )

    user_id = user.id
    dialect = db.engine.dialect.name
    sqlite_lock = get_sqlite_offering_lock(offering_id) if dialect != "mysql" else None
    if sqlite_lock:
        sqlite_lock.acquire()
    try:
        if not db.session.new and not db.session.dirty and not db.session.deleted:
            db.session.commit()

        fresh_user = db.session.get(User, user_id)
        if not fresh_user or not fresh_user.student_profile:
            raise ValidationError(
                "Student profile is missing. Complete your student profile before joining waitlists.",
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
        if confirmed < offering.capacity:
            raise ConflictError(
                "Seats are currently available for this offering. Please reserve a seat directly.",
                errors={"available_seats": offering.capacity - confirmed},
                code="SEATS_AVAILABLE",
            )

        entry = create_waitlist_entry_in_locked_tx(fresh_user, offering, ip_address=ip_address)
        db.session.commit()
        return {
            "waitlist_entry": entry.to_dict(include_offering=True),
            "reservation": entry.reservation.to_dict(include_details=True),
        }
    except IntegrityError:
        db.session.rollback()
        raise ConflictError(
            "You already have an active reservation or waitlist entry for this offering.",
            code="DUPLICATE_RESERVATION",
        )
    except Exception:
        db.session.rollback()
        raise
    finally:
        if sqlite_lock:
            sqlite_lock.release()


def list_my_waitlist_entries(user: User, params: dict) -> dict:
    """List waitlist entries belonging to the authenticated student."""
    if not user.student_profile:
        raise ValidationError("Student profile not found.")

    page, page_err = parse_int(params.get("page", 1), "page", minimum=1)
    if page_err:
        raise ValidationError(page_err)
    per_page, per_err = parse_int(params.get("per_page", 12), "per_page", minimum=1, maximum=50)
    if per_err:
        raise ValidationError(per_err)

    query = WaitlistEntry.query.filter_by(student_id=user.student_profile.id)

    status_filter = sanitize_str(params.get("status"), 20)
    if status_filter:
        if status_filter not in {"Waiting", "Promoted", "Cancelled", "Expired"}:
            raise ValidationError("Invalid waitlist status filter.")
        query = query.filter(WaitlistEntry.status == status_filter)

    query = query.order_by(WaitlistEntry.joined_at.desc(), WaitlistEntry.id.desc())
    total = query.count()
    total_pages = max(1, math.ceil(total / per_page)) if total > 0 else 1
    items = query.offset((page - 1) * per_page).limit(per_page).all()

    return {
        "items": [entry.to_dict(include_offering=True) for entry in items],
        "meta": {
            "page": page,
            "per_page": per_page,
            "total": total,
            "total_pages": total_pages,
        },
    }


def _ensure_waitlist_offering_staff_access(user: User, offering: CourseOffering) -> None:
    if user.role == "admin":
        return
    if user.role == "coordinator":
        if not user.coordinator_profile:
            raise AuthorizationError("Coordinator profile not found.")
        if offering.coordinator_id not in (None, user.coordinator_profile.id):
            raise AuthorizationError("You can only view or manage waitlists for your assigned offerings.")
        return
    raise AuthorizationError("Access denied.")


def list_offering_waitlist(user: User, offering_id: int, params: dict) -> dict:
    """List waitlist entries for a course offering in FIFO order (admin or assigned coordinator)."""
    offering = db.session.get(CourseOffering, offering_id)
    if not offering:
        raise NotFoundError("Course offering not found.")
    _ensure_waitlist_offering_staff_access(user, offering)

    page, page_err = parse_int(params.get("page", 1), "page", minimum=1)
    if page_err:
        raise ValidationError(page_err)
    per_page, per_err = parse_int(params.get("per_page", 25), "per_page", minimum=1, maximum=100)
    if per_err:
        raise ValidationError(per_err)

    query = WaitlistEntry.query.filter_by(offering_id=offering.id)
    status_filter = sanitize_str(params.get("status"), 20)
    if status_filter:
        if status_filter not in {"Waiting", "Promoted", "Cancelled", "Expired"}:
            raise ValidationError("Invalid waitlist status filter.")
        query = query.filter(WaitlistEntry.status == status_filter)

    query = query.order_by(
        WaitlistEntry.queue_position.asc(),
        WaitlistEntry.joined_at.asc(),
        WaitlistEntry.id.asc(),
    )
    total = query.count()
    total_pages = max(1, math.ceil(total / per_page)) if total > 0 else 1
    items = query.offset((page - 1) * per_page).limit(per_page).all()

    return {
        "items": [entry.to_dict(include_offering=False) for entry in items],
        "offering": offering.to_dict(include_course=True),
        "meta": {
            "page": page,
            "per_page": per_page,
            "total": total,
            "total_pages": total_pages,
        },
    }


def leave_waitlist(
    user: User,
    entry_id: int,
    ip_address: str | None = None,
) -> dict:
    """Allow an owning student (or authorized staff) to leave an active waiting entry."""
    entry = db.session.get(WaitlistEntry, entry_id)
    if not entry:
        raise NotFoundError("Waitlist entry not found.")

    if user.role == "student":
        if not user.student_profile or entry.student_id != user.student_profile.id:
            raise AuthorizationError("You do not have permission to modify this waitlist entry.")
    elif user.role in {"coordinator", "admin"}:
        _ensure_waitlist_offering_staff_access(user, entry.offering)
    else:
        raise AuthorizationError("Access denied.")

    if entry.status != "Waiting":
        raise ConflictError(
            f"Waitlist entry cannot be cancelled because its status is '{entry.status}'.",
            code="WAITLIST_NOT_ACTIVE",
        )

    offering_id_val = entry.offering_id
    entry_id_val = entry.id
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
        locked_entry = (
            db.session.query(WaitlistEntry)
            .filter(WaitlistEntry.id == entry_id_val)
            .with_for_update()
            .first()
        )
        if not locked_entry:
            raise NotFoundError("Waitlist entry not found.")
        if locked_entry.status != "Waiting":
            raise ConflictError(
                f"Waitlist entry cannot be cancelled because its status is '{locked_entry.status}'.",
                code="WAITLIST_NOT_ACTIVE",
            )

        res = locked_entry.reservation
        reason = "Left waitlist" if actor_role == "student" else f"Removed from waitlist by {actor_role}"
        locked_entry.status = "Cancelled"
        if res:
            res.status = "Cancelled"
            res.active_key = None
            res.cancelled_at = utc_now()
            res.cancellation_reason = reason

        if locked_entry.student and locked_entry.student.user_id:
            create_notification(
                user_id=locked_entry.student.user_id,
                title="Removed from Waitlist",
                message=(
                    f"You have been removed from the waitlist for {_offering_label(offering)}."
                ),
                notification_type="cancellation",
                related_entity_type="waitlist_entry",
                related_entity_id=locked_entry.id,
            )

        record_audit_log(
            actor_user_id=actor_id,
            action="WAITLIST_LEFT",
            entity_type="waitlist_entry",
            entity_id=locked_entry.id,
            details=f"Cancelled waitlist entry #{locked_entry.queue_position} for {offering.offering_code}.",
            ip_address=ip_address,
        )

        resequence_waitlist_in_locked_tx(offering, notify_position_change=True)
        db.session.commit()
        return locked_entry.to_dict(include_offering=True)
    except Exception:
        db.session.rollback()
        raise
    finally:
        if sqlite_lock:
            sqlite_lock.release()


def promote_next_waitlisted_student(
    actor: User,
    offering_id: int,
    ip_address: str | None = None,
) -> dict:
    """Manually trigger FIFO promotion for an offering with open seats (admin or assigned coordinator)."""
    offering_check = db.session.get(CourseOffering, offering_id)
    if not offering_check:
        raise NotFoundError("Course offering not found.")
    _ensure_waitlist_offering_staff_access(actor, offering_check)

    actor_id = actor.id
    dialect = db.engine.dialect.name
    sqlite_lock = get_sqlite_offering_lock(offering_id) if dialect != "mysql" else None
    if sqlite_lock:
        sqlite_lock.acquire()
    try:
        if not db.session.new and not db.session.dirty and not db.session.deleted:
            db.session.commit()

        offering = lock_offering_row(offering_id)
        confirmed = count_confirmed_seats(offering.id)
        if confirmed >= offering.capacity:
            raise ConflictError(
                "No available seats in this offering to promote a waitlisted student.",
                code="COURSE_FULL",
            )

        promoted = promote_next_eligible_in_locked_tx(
            offering,
            actor_user_id=actor_id,
            ip_address=ip_address,
        )
        db.session.commit()
        return {
            "promoted": promoted is not None,
            "waitlist_entry": promoted.to_dict(include_offering=True) if promoted else None,
            "offering": offering.to_dict(include_course=True),
        }
    except Exception:
        db.session.rollback()
        raise
    finally:
        if sqlite_lock:
            sqlite_lock.release()
