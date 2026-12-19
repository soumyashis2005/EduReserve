"""Administrator analytics, user/role governance, category CRUD, audit logs, and reports service."""

import math
import re
from datetime import datetime, time
from sqlalchemy import func, or_

from app import db
from app.middleware.error_handlers import (
    ConflictError,
    NotFoundError,
    ValidationError,
)
from app.models.audit_log import AuditLog
from app.models.category import Category
from app.models.coordinator import Coordinator
from app.models.course import Course
from app.models.offering import CourseOffering
from app.models.reservation import Reservation
from app.models.student import Student
from app.models.user import User
from app.models.waitlist import WaitlistEntry
from app.services.audit_service import record_audit_log
from app.utils.codes import generate_employee_id
from app.utils.validators import parse_int, parse_iso_datetime, sanitize_str


def _slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return slug[:90] or "category"


def _parse_bool_flag(raw) -> bool | None:
    if isinstance(raw, bool):
        return raw
    text = str(raw).strip().lower()
    if text in {"1", "true", "yes"}:
        return True
    if text in {"0", "false", "no"}:
        return False
    return None


def get_admin_dashboard_summary() -> dict:
    """Compute system-wide statistics and recent activity for the admin dashboard."""
    total_users = User.query.count()
    active_users = User.query.filter_by(is_active=True).count()
    total_students = User.query.filter_by(role="student").count()
    total_coordinators = User.query.filter_by(role="coordinator").count()
    total_admins = User.query.filter_by(role="admin").count()

    total_courses = Course.query.count()
    published_courses = Course.query.filter_by(is_active=True).count()
    total_categories = Category.query.count()

    offerings = CourseOffering.query.all()
    total_offerings = len(offerings)
    open_offerings = sum(1 for off in offerings if off.status == "Open")
    total_capacity = sum(off.capacity for off in offerings)

    total_reservations = Reservation.query.count()
    confirmed_reservations = Reservation.query.filter_by(status="Confirmed").count()
    waitlisted_reservations = Reservation.query.filter_by(status="Waitlisted").count()
    cancelled_reservations = Reservation.query.filter_by(status="Cancelled").count()
    rejected_reservations = Reservation.query.filter_by(status="Rejected").count()

    active_waitlist_entries = WaitlistEntry.query.filter_by(status="Waiting").count()
    available_seats = max(0, total_capacity - confirmed_reservations)
    utilization_pct = (
        round((confirmed_reservations / total_capacity) * 100, 1) if total_capacity > 0 else 0.0
    )

    recent_logs = (
        AuditLog.query.order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
        .limit(10)
        .all()
    )
    recent_reservations = (
        Reservation.query.order_by(Reservation.reserved_at.desc(), Reservation.id.desc())
        .limit(8)
        .all()
    )

    return {
        "metrics": {
            "total_users": total_users,
            "active_users": active_users,
            "total_students": total_students,
            "total_coordinators": total_coordinators,
            "total_admins": total_admins,
            "total_categories": total_categories,
            "total_courses": total_courses,
            "published_courses": published_courses,
            "total_offerings": total_offerings,
            "open_offerings": open_offerings,
            "total_reservations": total_reservations,
            "confirmed_reservations": confirmed_reservations,
            "waitlisted_reservations": waitlisted_reservations,
            "active_waitlist_entries": active_waitlist_entries,
            "cancelled_reservations": cancelled_reservations,
            "rejected_reservations": rejected_reservations,
            "total_capacity": total_capacity,
            "occupied_seats": confirmed_reservations,
            "available_seats": available_seats,
            "seat_utilization_pct": utilization_pct,
        },
        "recent_activity": [entry.to_dict() for entry in recent_logs],
        "recent_reservations": [res.to_dict(include_details=True) for res in recent_reservations],
    }


def list_users(params: dict) -> dict:
    """List users with search and role/active filtering and pagination."""
    page, page_err = parse_int(params.get("page", 1), "page", minimum=1)
    if page_err:
        raise ValidationError(page_err)
    per_page, per_err = parse_int(params.get("per_page", 12), "per_page", minimum=1, maximum=100)
    if per_err:
        raise ValidationError(per_err)

    query = User.query.outerjoin(Student).outerjoin(Coordinator)

    role_filter = sanitize_str(params.get("role"), 20).lower()
    if role_filter:
        if role_filter not in {"student", "coordinator", "admin"}:
            raise ValidationError("Invalid role filter.")
        query = query.filter(User.role == role_filter)

    is_active_raw = params.get("is_active")
    if is_active_raw not in (None, ""):
        active_bool = _parse_bool_flag(is_active_raw)
        if active_bool is None:
            raise ValidationError("is_active must be true or false.")
        query = query.filter(User.is_active.is_(active_bool))

    search = sanitize_str(params.get("search") or params.get("q"), 120)
    if search:
        like_term = f"%{search}%"
        query = query.filter(
            or_(
                User.full_name.ilike(like_term),
                User.email.ilike(like_term),
                Student.student_number.ilike(like_term),
                Coordinator.employee_id.ilike(like_term),
            )
        )

    query = query.order_by(User.created_at.desc(), User.id.asc())
    total = query.count()
    total_pages = max(1, math.ceil(total / per_page)) if total > 0 else 1
    users = query.offset((page - 1) * per_page).limit(per_page).all()

    return {
        "items": [u.to_dict(include_profile=True) for u in users],
        "meta": {
            "page": page,
            "per_page": per_page,
            "total": total,
            "total_pages": total_pages,
        },
    }


def get_user_detail(user_id: int) -> dict:
    """Return safe detailed information for a specific user."""
    user = db.session.get(User, user_id)
    if not user:
        raise NotFoundError("User account not found.")

    data = user.to_dict(include_profile=True)
    if user.role == "student" and user.student_profile:
        data["reservation_count"] = user.student_profile.reservations.count()
        data["confirmed_count"] = user.student_profile.reservations.filter_by(status="Confirmed").count()
        data["completed_courses"] = [c.to_dict() for c in user.student_profile.completed_courses]
    elif user.role == "coordinator" and user.coordinator_profile:
        data["assigned_offerings_count"] = user.coordinator_profile.offerings.count()
    return data


def update_user_status(actor: User, user_id: int, payload: dict, ip_address: str | None = None) -> dict:
    """Activate or deactivate a user account, blocking accidental self-deactivation."""
    if not isinstance(payload, dict) or "is_active" not in payload:
        raise ValidationError("is_active boolean field is required.", errors={"is_active": "Required."})

    next_active = _parse_bool_flag(payload.get("is_active"))
    if next_active is None:
        raise ValidationError("is_active must be a boolean.", errors={"is_active": "Expected true or false."})

    target = db.session.get(User, user_id)
    if not target:
        raise NotFoundError("User account not found.")

    if target.id == actor.id and not next_active:
        raise ConflictError("You cannot deactivate your own administrator account.")

    if target.role == "admin" and not next_active:
        active_admins = User.query.filter_by(role="admin", is_active=True).count()
        if active_admins <= 1:
            raise ConflictError("Cannot deactivate the last active administrator account.")

    target.is_active = next_active
    record_audit_log(
        actor_user_id=actor.id,
        action="USER_ACTIVATED" if next_active else "USER_DEACTIVATED",
        entity_type="user",
        entity_id=target.id,
        details=f"Admin {actor.email} {'activated' if next_active else 'deactivated'} {target.email}.",
        ip_address=ip_address,
    )
    db.session.commit()
    return get_user_detail(target.id)


def update_user_role(actor: User, user_id: int, payload: dict, ip_address: str | None = None) -> dict:
    """Update a staff user's role safely while protecting self-demotion and student integrity."""
    if not isinstance(payload, dict):
        raise ValidationError("Invalid JSON request body.")

    next_role = sanitize_str(payload.get("role"), 20).lower()
    if next_role not in {"student", "coordinator", "admin"}:
        raise ValidationError("Role must be student, coordinator, or admin.", errors={"role": "Invalid role."})

    target = db.session.get(User, user_id)
    if not target:
        raise NotFoundError("User account not found.")

    if target.id == actor.id and next_role != actor.role:
        raise ConflictError("You cannot modify your own administrator role.")

    if target.role == next_role:
        return get_user_detail(target.id)

    if target.role == "student" or next_role == "student":
        raise ConflictError(
            "Student accounts are bound to academic enrolment records and cannot be converted to or from staff roles."
        )

    if target.role == "admin" and next_role != "admin":
        active_admins = User.query.filter_by(role="admin", is_active=True).count()
        if target.is_active and active_admins <= 1:
            raise ConflictError("Cannot demote the last active administrator.")

    old_role = target.role
    if next_role == "coordinator" and not target.coordinator_profile:
        department = sanitize_str(payload.get("department"), 100) or "General Studies"
        designation = sanitize_str(payload.get("designation"), 100) or "Course Coordinator"
        emp_id = generate_employee_id()
        while Coordinator.query.filter_by(employee_id=emp_id).first():
            emp_id = generate_employee_id()
        db.session.add(
            Coordinator(
                user_id=target.id,
                employee_id=emp_id,
                department=department,
                designation=designation,
            )
        )

    target.role = next_role
    record_audit_log(
        actor_user_id=actor.id,
        action="USER_ROLE_UPDATED",
        entity_type="user",
        entity_id=target.id,
        details=f"Admin {actor.email} changed role for {target.email} from {old_role} to {next_role}.",
        ip_address=ip_address,
    )
    db.session.commit()
    return get_user_detail(target.id)


def list_admin_categories(params: dict) -> list[dict]:
    """List categories with optional search filtering."""
    query = Category.query
    search = sanitize_str(params.get("search") or params.get("q"), 100)
    if search:
        like_term = f"%{search}%"
        query = query.filter(
            or_(
                Category.name.ilike(like_term),
                Category.slug.ilike(like_term),
                Category.description.ilike(like_term),
            )
        )
    return [cat.to_dict() for cat in query.order_by(Category.name.asc()).all()]


def create_category(actor: User, payload: dict, ip_address: str | None = None) -> dict:
    """Create a new course category."""
    if not isinstance(payload, dict):
        raise ValidationError("Invalid JSON request body.")

    errors: dict[str, str] = {}
    name = sanitize_str(payload.get("name"), 80)
    if len(name) < 2:
        errors["name"] = "Category name must be at least 2 characters."

    raw_slug = sanitize_str(payload.get("slug"), 90)
    slug = _slugify(raw_slug or name) if name else ""
    description = sanitize_str(payload.get("description"), 2000) or None

    if errors:
        raise ValidationError("Please correct the highlighted category fields.", errors=errors)

    if Category.query.filter(func.lower(Category.name) == name.lower()).first():
        raise ConflictError(
            f"Category '{name}' already exists.",
            errors={"name": "Category name must be unique."},
        )
    if Category.query.filter_by(slug=slug).first():
        raise ConflictError(
            f"Category slug '{slug}' already exists.",
            errors={"slug": "Category slug must be unique."},
        )

    category = Category(name=name, slug=slug, description=description)
    db.session.add(category)
    db.session.flush()

    record_audit_log(
        actor_user_id=actor.id,
        action="CATEGORY_CREATED",
        entity_type="category",
        entity_id=category.id,
        details=f"Created category '{category.name}' ({category.slug}).",
        ip_address=ip_address,
    )
    db.session.commit()
    return category.to_dict()


def update_category(actor: User, category_id: int, payload: dict, ip_address: str | None = None) -> dict:
    """Update an existing course category."""
    category = db.session.get(Category, category_id)
    if not category:
        raise NotFoundError("Category not found.")
    if not isinstance(payload, dict):
        raise ValidationError("Invalid JSON request body.")

    errors: dict[str, str] = {}
    name = sanitize_str(payload.get("name"), 80) if "name" in payload else category.name
    if len(name) < 2:
        errors["name"] = "Category name must be at least 2 characters."

    if "slug" in payload and sanitize_str(payload.get("slug"), 90):
        slug = _slugify(sanitize_str(payload.get("slug"), 90))
    elif "name" in payload and not payload.get("slug"):
        slug = _slugify(name)
    else:
        slug = category.slug

    description = (
        sanitize_str(payload.get("description"), 2000) or None
        if "description" in payload
        else category.description
    )

    if errors:
        raise ValidationError("Please correct the highlighted category fields.", errors=errors)

    dup_name = Category.query.filter(
        func.lower(Category.name) == name.lower(), Category.id != category.id
    ).first()
    if dup_name:
        raise ConflictError(
            f"Category '{name}' already exists.",
            errors={"name": "Category name must be unique."},
        )

    dup_slug = Category.query.filter(Category.slug == slug, Category.id != category.id).first()
    if dup_slug:
        raise ConflictError(
            f"Category slug '{slug}' already exists.",
            errors={"slug": "Category slug must be unique."},
        )

    category.name = name
    category.slug = slug
    category.description = description

    record_audit_log(
        actor_user_id=actor.id,
        action="CATEGORY_UPDATED",
        entity_type="category",
        entity_id=category.id,
        details=f"Updated category '{category.name}' ({category.slug}).",
        ip_address=ip_address,
    )
    db.session.commit()
    return category.to_dict()


def delete_category(actor: User, category_id: int, ip_address: str | None = None) -> None:
    """Delete a category only if no courses reference it."""
    category = db.session.get(Category, category_id)
    if not category:
        raise NotFoundError("Category not found.")

    course_count = category.courses.count()
    if course_count > 0:
        raise ConflictError(
            f"Cannot delete category '{category.name}' because {course_count} course(s) belong to it."
        )

    cat_name = category.name
    db.session.delete(category)
    record_audit_log(
        actor_user_id=actor.id,
        action="CATEGORY_DELETED",
        entity_type="category",
        entity_id=category_id,
        details=f"Deleted category '{cat_name}'.",
        ip_address=ip_address,
    )
    db.session.commit()


def list_audit_logs(params: dict) -> dict:
    """Read-only paginated audit log listing with action, actor, entity, and date filters."""
    page, page_err = parse_int(params.get("page", 1), "page", minimum=1)
    if page_err:
        raise ValidationError(page_err)
    per_page, per_err = parse_int(params.get("per_page", 20), "per_page", minimum=1, maximum=100)
    if per_err:
        raise ValidationError(per_err)

    query = AuditLog.query.outerjoin(User, AuditLog.actor_user_id == User.id)

    action_filter = sanitize_str(params.get("action"), 80)
    if action_filter:
        query = query.filter(AuditLog.action == action_filter)

    entity_filter = sanitize_str(params.get("entity_type"), 60)
    if entity_filter:
        query = query.filter(AuditLog.entity_type == entity_filter)

    actor_id_raw = params.get("actor_user_id")
    if actor_id_raw not in (None, ""):
        actor_id, aid_err = parse_int(actor_id_raw, "actor_user_id", minimum=1)
        if aid_err:
            raise ValidationError(aid_err)
        query = query.filter(AuditLog.actor_user_id == actor_id)

    date_from_raw = sanitize_str(params.get("date_from"), 40)
    if date_from_raw:
        dt_from, df_err = parse_iso_datetime(date_from_raw, "date_from")
        if df_err:
            raise ValidationError(df_err)
        query = query.filter(AuditLog.created_at >= dt_from)

    date_to_raw = sanitize_str(params.get("date_to"), 40)
    if date_to_raw:
        if len(date_to_raw) == 10:
            try:
                parsed_date = datetime.strptime(date_to_raw, "%Y-%m-%d").date()
                dt_to = datetime.combine(parsed_date, time(23, 59, 59))
            except ValueError:
                raise ValidationError("date_to must be a valid YYYY-MM-DD or ISO datetime string.")
        else:
            dt_to, dt_err = parse_iso_datetime(date_to_raw, "date_to")
            if dt_err:
                raise ValidationError(dt_err)
        query = query.filter(AuditLog.created_at <= dt_to)

    search = sanitize_str(params.get("search") or params.get("q"), 120)
    if search:
        like_term = f"%{search}%"
        query = query.filter(
            or_(
                AuditLog.action.ilike(like_term),
                AuditLog.entity_type.ilike(like_term),
                AuditLog.details.ilike(like_term),
                User.full_name.ilike(like_term),
                User.email.ilike(like_term),
            )
        )

    query = query.order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
    total = query.count()
    total_pages = max(1, math.ceil(total / per_page)) if total > 0 else 1
    logs = query.offset((page - 1) * per_page).limit(per_page).all()

    available_actions = [
        row[0] for row in db.session.query(AuditLog.action).distinct().order_by(AuditLog.action.asc()).all()
    ]
    available_entities = [
        row[0]
        for row in db.session.query(AuditLog.entity_type).distinct().order_by(AuditLog.entity_type.asc()).all()
    ]

    return {
        "items": [entry.to_dict() for entry in logs],
        "available_actions": available_actions,
        "available_entities": available_entities,
        "meta": {
            "page": page,
            "per_page": per_page,
            "total": total,
            "total_pages": total_pages,
        },
    }


def get_admin_reports(params: dict) -> dict:
    """Aggregate system-wide, course-wise, and offering-wise enrolment & waitlist reports."""
    term_filter = sanitize_str(params.get("term"), 40)
    status_filter = sanitize_str(params.get("status"), 20)

    offerings_query = CourseOffering.query.join(Course)
    if term_filter:
        offerings_query = offerings_query.filter(CourseOffering.term.ilike(f"%{term_filter}%"))
    if status_filter:
        if status_filter not in {"Open", "Closed", "Cancelled", "Completed"}:
            raise ValidationError("Invalid offering status filter.")
        offerings_query = offerings_query.filter(CourseOffering.status == status_filter)

    offerings = offerings_query.order_by(Course.course_code.asc(), CourseOffering.term.asc(), CourseOffering.section.asc()).all()

    offering_reports = []
    course_map: dict[int, dict] = {}
    total_capacity = 0
    total_confirmed = 0
    total_available = 0
    total_waitlisted = 0
    total_cancelled = 0
    total_rejected = 0

    for off in offerings:
        confirmed = off.confirmed_count()
        waitlisted = off.waitlisted_count()
        available = off.available_seats()
        cancelled = off.reservations.filter_by(status="Cancelled").count()
        rejected = off.reservations.filter_by(status="Rejected").count()
        util = round((confirmed / off.capacity) * 100, 1) if off.capacity > 0 else 0.0

        total_capacity += off.capacity
        total_confirmed += confirmed
        total_available += available
        total_waitlisted += waitlisted
        total_cancelled += cancelled
        total_rejected += rejected

        course = off.course
        offering_reports.append({
            "offering_id": off.id,
            "offering_code": off.offering_code,
            "course_id": off.course_id,
            "course_code": course.course_code if course else "",
            "course_title": course.title if course else "",
            "category_name": course.category.name if course and course.category else "",
            "term": off.term,
            "section": off.section,
            "mode": off.mode,
            "status": off.status,
            "capacity": off.capacity,
            "confirmed_count": confirmed,
            "available_seats": available,
            "waitlisted_count": waitlisted,
            "cancelled_count": cancelled,
            "rejected_count": rejected,
            "utilization_pct": util,
        })

        if course:
            agg = course_map.setdefault(
                course.id,
                {
                    "course_id": course.id,
                    "course_code": course.course_code,
                    "course_title": course.title,
                    "category_name": course.category.name if course.category else "",
                    "offerings_count": 0,
                    "total_capacity": 0,
                    "confirmed_count": 0,
                    "available_seats": 0,
                    "waitlisted_count": 0,
                    "cancelled_count": 0,
                    "rejected_count": 0,
                },
            )
            agg["offerings_count"] += 1
            agg["total_capacity"] += off.capacity
            agg["confirmed_count"] += confirmed
            agg["available_seats"] += available
            agg["waitlisted_count"] += waitlisted
            agg["cancelled_count"] += cancelled
            agg["rejected_count"] += rejected

    course_reports = []
    for agg in course_map.values():
        cap = agg["total_capacity"]
        agg["utilization_pct"] = round((agg["confirmed_count"] / cap) * 100, 1) if cap > 0 else 0.0
        course_reports.append(agg)
    course_reports.sort(key=lambda item: item["course_code"])

    overall_util = round((total_confirmed / total_capacity) * 100, 1) if total_capacity > 0 else 0.0

    return {
        "summary": {
            "total_users": User.query.count(),
            "active_users": User.query.filter_by(is_active=True).count(),
            "total_students": User.query.filter_by(role="student").count(),
            "total_coordinators": User.query.filter_by(role="coordinator").count(),
            "total_admins": User.query.filter_by(role="admin").count(),
            "total_courses": Course.query.count(),
            "total_offerings": len(offerings),
            "total_capacity": total_capacity,
            "total_confirmed": total_confirmed,
            "total_available": total_available,
            "total_waitlisted": total_waitlisted,
            "total_cancelled": total_cancelled,
            "total_rejected": total_rejected,
            "seat_utilization_pct": overall_util,
        },
        "course_reports": course_reports,
        "offering_reports": offering_reports,
    }
