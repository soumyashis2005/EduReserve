"""Course offering, schedule, capacity, and eligibility rule management service."""

import math
import re
from sqlalchemy import or_

from app import db
from app.middleware.error_handlers import (
    AuthorizationError,
    ConflictError,
    NotFoundError,
    ValidationError,
)
from app.models.coordinator import Coordinator
from app.models.course import Course
from app.models.offering import CourseOffering
from app.models.reservation import Reservation
from app.models.user import User
from app.services.audit_service import record_audit_log
from app.utils.validators import parse_bool, parse_int, parse_iso_datetime, sanitize_str

VALID_MODES = {"Online", "Offline"}
VALID_STATUSES = {"Open", "Closed", "Cancelled", "Completed"}


def _build_offering_code(course_code: str, term: str, section: str) -> str:
    term_slug = re.sub(r"[^A-Z0-9]+", "", term.upper())[:6] or "TERM"
    sec_slug = re.sub(r"[^A-Z0-9]+", "", section.upper())[:6] or "A"
    return f"{course_code}-{term_slug}-{sec_slug}"


def _ensure_offering_write_permission(actor: User, offering: CourseOffering) -> None:
    if actor.role == "admin":
        return
    if actor.role == "coordinator":
        coord = actor.coordinator_profile
        if not coord:
            raise AuthorizationError("Coordinator profile not found.")
        if offering.coordinator_id is not None and offering.coordinator_id != coord.id:
            raise AuthorizationError("You can only manage course offerings assigned to you.")
        return
    raise AuthorizationError("Insufficient permissions to manage course offerings.")


def list_offerings(params: dict, caller: User | None = None) -> dict:
    """List course offerings with term, section, course, status, and seat availability filters."""
    page, page_err = parse_int(params.get("page", 1), "page", minimum=1)
    if page_err:
        raise ValidationError(page_err)
    per_page, per_err = parse_int(params.get("per_page", 12), "per_page", minimum=1, maximum=50)
    if per_err:
        raise ValidationError(per_err)

    query = CourseOffering.query.join(Course)

    is_staff = caller is not None and caller.role in {"admin", "coordinator"}
    include_all = str(params.get("include_all", "")).lower() in {"1", "true", "yes"}
    status_filter = sanitize_str(params.get("status"), 20)

    if not is_staff:
        query = query.filter(
            Course.is_active.is_(True),
            CourseOffering.status.in_(["Open", "Closed"]),
        )

    if status_filter:
        if status_filter not in VALID_STATUSES:
            raise ValidationError(f"Invalid offering status '{status_filter}'.")
        query = query.filter(CourseOffering.status == status_filter)
    elif not (include_all and is_staff):
        query = query.filter(CourseOffering.status == "Open", Course.is_active.is_(True))

    course_id_raw = params.get("course_id")
    if course_id_raw not in (None, ""):
        course_id, cid_err = parse_int(course_id_raw, "course_id", minimum=1)
        if cid_err:
            raise ValidationError(cid_err)
        query = query.filter(CourseOffering.course_id == course_id)

    term = sanitize_str(params.get("term"), 40)
    if term:
        query = query.filter(CourseOffering.term.ilike(f"%{term}%"))

    section = sanitize_str(params.get("section"), 20)
    if section:
        query = query.filter(CourseOffering.section.ilike(section))

    mode = sanitize_str(params.get("mode"), 20)
    if mode:
        if mode not in VALID_MODES:
            raise ValidationError("Mode must be 'Online' or 'Offline'.")
        query = query.filter(CourseOffering.mode == mode)

    search = sanitize_str(params.get("search") or params.get("q"), 120)
    if search:
        like_term = f"%{search}%"
        query = query.filter(
            or_(
                CourseOffering.offering_code.ilike(like_term),
                Course.title.ilike(like_term),
                Course.course_code.ilike(like_term),
            )
        )

    if str(params.get("my_offerings", "")).lower() in {"1", "true", "yes"} and caller and caller.role == "coordinator":
        if caller.coordinator_profile:
            query = query.filter(CourseOffering.coordinator_id == caller.coordinator_profile.id)

    all_matching = query.order_by(CourseOffering.registration_start.asc(), CourseOffering.id.asc()).all()

    available_only = str(params.get("available_only", "")).lower() in {"1", "true", "yes"}
    if available_only:
        all_matching = [off for off in all_matching if off.available_seats() > 0]

    total = len(all_matching)
    total_pages = max(1, math.ceil(total / per_page)) if total > 0 else 1
    start = (page - 1) * per_page
    paged = all_matching[start : start + per_page]

    return {
        "items": [off.to_dict(include_course=True) for off in paged],
        "meta": {
            "page": page,
            "per_page": per_page,
            "total": total,
            "total_pages": total_pages,
        },
    }


def get_offering_detail(offering_id: int, caller: User | None = None) -> dict:
    """Return detailed information for a specific course offering."""
    offering = db.session.get(CourseOffering, offering_id)
    if not offering:
        raise NotFoundError("Course offering not found.")
    is_staff = caller is not None and caller.role in {"admin", "coordinator"}
    if not is_staff and (not offering.course or not offering.course.is_active):
        raise NotFoundError("Course offering not found.")
    return offering.to_dict(include_course=True)


def _validate_offering_payload(actor: User, payload: dict, existing: CourseOffering | None = None) -> dict:
    if not isinstance(payload, dict):
        raise ValidationError("Invalid JSON request body.")

    errors: dict[str, str] = {}
    is_create = existing is None

    if is_create or "course_id" in payload:
        course_id, cid_err = parse_int(payload.get("course_id"), "Course", minimum=1)
        if cid_err:
            errors["course_id"] = cid_err
            course = None
        else:
            course = db.session.get(Course, course_id)
            if not course:
                errors["course_id"] = "Selected course does not exist."
    else:
        course_id = existing.course_id
        course = existing.course

    term = sanitize_str(payload.get("term"), 40) if (is_create or "term" in payload) else existing.term
    if len(term) < 3:
        errors["term"] = "Term is required (e.g., Spring 2027)."

    section = sanitize_str(payload.get("section"), 20).upper() if (is_create or "section" in payload) else existing.section
    if not section:
        errors["section"] = "Section is required (e.g., A)."

    schedule = sanitize_str(payload.get("schedule"), 120) if (is_create or "schedule" in payload) else existing.schedule
    if len(schedule) < 3:
        errors["schedule"] = "Schedule is required."

    mode = sanitize_str(payload.get("mode", "Online"), 20) if (is_create or "mode" in payload) else existing.mode
    if mode not in VALID_MODES:
        errors["mode"] = "Mode must be either 'Online' or 'Offline'."

    location = sanitize_str(payload.get("location"), 160) if (is_create or "location" in payload) else existing.location
    if len(location) < 2:
        errors["location"] = "Location or virtual room is required."

    if is_create or "capacity" in payload:
        capacity, cap_err = parse_int(payload.get("capacity"), "Capacity", minimum=1, maximum=1000)
        if cap_err:
            errors["capacity"] = cap_err
        elif existing and capacity < existing.confirmed_count():
            errors["capacity"] = (
                f"Capacity cannot be lower than existing confirmed reservations ({existing.confirmed_count()})."
            )
    else:
        capacity = existing.capacity

    if is_create or "min_semester" in payload:
        min_semester, sem_err = parse_int(payload.get("min_semester", 1), "Minimum semester", minimum=1, maximum=12)
        if sem_err:
            errors["min_semester"] = sem_err
    else:
        min_semester = existing.min_semester

    if is_create or "registration_start" in payload:
        reg_start, rs_err = parse_iso_datetime(payload.get("registration_start"), "registration_start")
        if rs_err:
            errors["registration_start"] = rs_err
    else:
        reg_start = existing.registration_start

    if is_create or "registration_end" in payload:
        reg_end, re_err = parse_iso_datetime(payload.get("registration_end"), "registration_end")
        if re_err:
            errors["registration_end"] = re_err
    else:
        reg_end = existing.registration_end

    if reg_start and reg_end and reg_start >= reg_end:
        errors["registration_end"] = "Registration end date must be after registration start date."

    if "cancellation_deadline" in payload:
        if payload.get("cancellation_deadline") in (None, ""):
            cancel_deadline = None
        else:
            cancel_deadline, cd_err = parse_iso_datetime(payload.get("cancellation_deadline"), "cancellation_deadline")
            if cd_err:
                errors["cancellation_deadline"] = cd_err
    else:
        cancel_deadline = existing.cancellation_deadline if existing else None

    status = sanitize_str(payload.get("status", "Open"), 20) if (is_create or "status" in payload) else existing.status
    if status not in VALID_STATUSES:
        errors["status"] = "Status must be Open, Closed, Cancelled, or Completed."

    if "eligible_programmes" in payload:
        eligible_programmes = sanitize_str(payload.get("eligible_programmes"), 255) or "ALL"
    elif existing:
        eligible_programmes = existing.eligible_programmes
    else:
        eligible_programmes = "ALL"

    if "waitlist_enabled" in payload:
        parsed_wl = parse_bool(payload.get("waitlist_enabled"))
        if parsed_wl is None:
            errors["waitlist_enabled"] = "waitlist_enabled must be a boolean."
            waitlist_enabled = existing.waitlist_enabled if existing else True
        else:
            waitlist_enabled = parsed_wl
    else:
        waitlist_enabled = existing.waitlist_enabled if existing else True

    coordinator_id = existing.coordinator_id if existing else None
    if actor.role == "coordinator":
        if not actor.coordinator_profile:
            raise AuthorizationError("Coordinator profile not found.")
        coordinator_id = actor.coordinator_profile.id
    elif "coordinator_id" in payload:
        if payload.get("coordinator_id") in (None, ""):
            coordinator_id = None
        else:
            cid, coord_err = parse_int(payload.get("coordinator_id"), "coordinator_id", minimum=1)
            if coord_err:
                errors["coordinator_id"] = coord_err
            elif not db.session.get(Coordinator, cid):
                errors["coordinator_id"] = "Selected coordinator does not exist."
            else:
                coordinator_id = cid

    if errors:
        raise ValidationError("Please correct the highlighted offering fields.", errors=errors)

    # Enforce unique (course_id, term, section)
    dup_slot = CourseOffering.query.filter_by(course_id=course_id, term=term, section=section)
    if existing:
        dup_slot = dup_slot.filter(CourseOffering.id != existing.id)
    if dup_slot.first():
        raise ConflictError(
            f"An offering for this course in '{term}' section '{section}' already exists.",
            errors={"section": "Duplicate term and section for this course."},
        )

    if "offering_code" in payload and sanitize_str(payload.get("offering_code"), 40):
        offering_code = sanitize_str(payload.get("offering_code"), 40).upper()
    elif existing:
        offering_code = existing.offering_code
    else:
        offering_code = _build_offering_code(course.course_code, term, section)

    dup_code = CourseOffering.query.filter_by(offering_code=offering_code)
    if existing:
        dup_code = dup_code.filter(CourseOffering.id != existing.id)
    if dup_code.first():
        raise ConflictError(
            f"Offering code '{offering_code}' already exists.",
            errors={"offering_code": "Offering code must be unique."},
        )

    return {
        "offering_code": offering_code,
        "course_id": course_id,
        "coordinator_id": coordinator_id,
        "term": term,
        "section": section,
        "schedule": schedule,
        "mode": mode,
        "location": location,
        "capacity": capacity,
        "eligible_programmes": eligible_programmes,
        "min_semester": min_semester,
        "registration_start": reg_start,
        "registration_end": reg_end,
        "cancellation_deadline": cancel_deadline,
        "waitlist_enabled": waitlist_enabled,
        "status": status,
    }


def create_offering(actor: User, payload: dict, ip_address: str | None = None) -> dict:
    """Create a new course offering (admin or coordinator)."""
    cleaned = _validate_offering_payload(actor, payload)
    offering = CourseOffering(**cleaned)
    db.session.add(offering)
    db.session.flush()

    record_audit_log(
        actor_user_id=actor.id,
        action="OFFERING_CREATED",
        entity_type="course_offering",
        entity_id=offering.id,
        details=f"Created offering {offering.offering_code} (capacity={offering.capacity}).",
        ip_address=ip_address,
    )
    db.session.commit()
    return offering.to_dict(include_course=True)


def update_offering(actor: User, offering_id: int, payload: dict, ip_address: str | None = None) -> dict:
    """Update an existing course offering after verifying authorization."""
    offering = db.session.get(CourseOffering, offering_id)
    if not offering:
        raise NotFoundError("Course offering not found.")

    _ensure_offering_write_permission(actor, offering)
    cleaned = _validate_offering_payload(actor, payload, existing=offering)

    for key, val in cleaned.items():
        setattr(offering, key, val)

    record_audit_log(
        actor_user_id=actor.id,
        action="OFFERING_UPDATED",
        entity_type="course_offering",
        entity_id=offering.id,
        details=f"Updated offering {offering.offering_code} (status={offering.status}, capacity={offering.capacity}).",
        ip_address=ip_address,
    )
    db.session.commit()
    return offering.to_dict(include_course=True)


def delete_offering(actor: User, offering_id: int, ip_address: str | None = None) -> None:
    """Delete an offering only if it has no reservation records."""
    offering = db.session.get(CourseOffering, offering_id)
    if not offering:
        raise NotFoundError("Course offering not found.")

    _ensure_offering_write_permission(actor, offering)

    if Reservation.query.filter_by(offering_id=offering.id).first():
        raise ConflictError(
            "Cannot delete offering with existing reservation records. Cancel or close the offering instead."
        )

    code = offering.offering_code
    db.session.delete(offering)
    record_audit_log(
        actor_user_id=actor.id,
        action="OFFERING_DELETED",
        entity_type="course_offering",
        entity_id=offering_id,
        details=f"Deleted offering {code}.",
        ip_address=ip_address,
    )
    db.session.commit()
