"""Course catalogue, category listing, and prerequisite validation service."""

import math
from sqlalchemy import or_

from app import db
from app.middleware.error_handlers import (
    ConflictError,
    NotFoundError,
    ValidationError,
)
from app.models.category import Category
from app.models.course import Course, course_prerequisites
from app.models.offering import CourseOffering
from app.models.reservation import Reservation
from app.models.student import StudentCompletedCourse
from app.models.user import User
from app.services.audit_service import record_audit_log
from app.utils.validators import parse_bool, parse_int, sanitize_str


def list_categories() -> list[dict]:
    """Return all course categories ordered alphabetically."""
    categories = Category.query.order_by(Category.name.asc()).all()
    return [category.to_dict() for category in categories]


def _resolve_prerequisites(prerequisite_ids, target_course_id: int | None = None) -> list[Course]:
    """Validate prerequisite IDs, reject self-references, and detect cycles."""
    if prerequisite_ids is None:
        return []
    if not isinstance(prerequisite_ids, list):
        raise ValidationError("prerequisite_ids must be a list of course IDs.", errors={"prerequisite_ids": "Expected an array of integers."})

    unique_ids: list[int] = []
    for raw_id in prerequisite_ids:
        parsed, err = parse_int(raw_id, "Prerequisite course ID", minimum=1)
        if err:
            raise ValidationError(err, errors={"prerequisite_ids": err})
        if target_course_id is not None and parsed == target_course_id:
            raise ValidationError(
                "A course cannot list itself as a prerequisite.",
                errors={"prerequisite_ids": "Self-prerequisite is not allowed."},
            )
        if parsed not in unique_ids:
            unique_ids.append(parsed)

    if not unique_ids:
        return []

    prereqs = Course.query.filter(Course.id.in_(unique_ids)).all()
    if len(prereqs) != len(unique_ids):
        found = {c.id for c in prereqs}
        missing = [cid for cid in unique_ids if cid not in found]
        raise ValidationError(
            f"Prerequisite course ID(s) not found: {missing}.",
            errors={"prerequisite_ids": "One or more prerequisite courses do not exist."},
        )

    # Detect cycles when updating an existing course
    if target_course_id is not None:
        visited: set[int] = set()
        stack = list(unique_ids)
        while stack:
            current_id = stack.pop()
            if current_id == target_course_id:
                raise ValidationError(
                    "Circular prerequisite dependency detected.",
                    errors={"prerequisite_ids": "Prerequisites cannot form a cycle."},
                )
            if current_id in visited:
                continue
            visited.add(current_id)
            current_course = db.session.get(Course, current_id)
            if current_course:
                stack.extend(p.id for p in current_course.prerequisites)

    return prereqs


def list_courses(params: dict, caller: User | None = None) -> dict:
    """List courses with search, category/credits filtering, and pagination."""
    page, page_err = parse_int(params.get("page", 1), "page", minimum=1)
    if page_err:
        raise ValidationError(page_err)
    per_page, per_err = parse_int(params.get("per_page", 9), "per_page", minimum=1, maximum=50)
    if per_err:
        raise ValidationError(per_err)

    query = Course.query

    include_inactive = str(params.get("include_inactive", "")).lower() in {"1", "true", "yes"}
    is_staff = caller is not None and caller.role in {"admin", "coordinator"}
    if not (include_inactive and is_staff):
        query = query.filter(Course.is_active.is_(True))

    search = sanitize_str(params.get("search") or params.get("q"), 120)
    if search:
        like_term = f"%{search}%"
        query = query.filter(
            or_(Course.title.ilike(like_term), Course.course_code.ilike(like_term))
        )

    category_id_raw = params.get("category_id")
    if category_id_raw not in (None, ""):
        cat_id, cat_err = parse_int(category_id_raw, "category_id", minimum=1)
        if cat_err:
            raise ValidationError(cat_err)
        query = query.filter(Course.category_id == cat_id)

    category_slug = sanitize_str(params.get("category"), 90).lower()
    if category_slug:
        query = query.join(Category).filter(
            or_(Category.slug == category_slug, Category.name.ilike(category_slug))
        )

    credits_raw = params.get("credits")
    if credits_raw not in (None, ""):
        credits_val, cred_err = parse_int(credits_raw, "credits", minimum=1, maximum=10)
        if cred_err:
            raise ValidationError(cred_err)
        query = query.filter(Course.credits == credits_val)

    query = query.order_by(Course.course_code.asc())
    total = query.count()
    total_pages = max(1, math.ceil(total / per_page)) if total > 0 else 1
    items = query.offset((page - 1) * per_page).limit(per_page).all()

    serialized = []
    for course in items:
        data = course.to_dict(include_prerequisites=True)
        open_offerings = course.offerings.filter_by(status="Open").all()
        data["open_offerings_count"] = len(open_offerings)
        data["total_available_seats"] = sum(off.available_seats() for off in open_offerings)
        serialized.append(data)

    return {
        "items": serialized,
        "meta": {
            "page": page,
            "per_page": per_page,
            "total": total,
            "total_pages": total_pages,
        },
    }


def get_course_detail(course_id: int, caller: User | None = None) -> dict:
    """Retrieve full course details, prerequisites, and offerings."""
    course = db.session.get(Course, course_id)
    if not course:
        raise NotFoundError("Course not found.")

    is_staff = caller is not None and caller.role in {"admin", "coordinator"}
    if not course.is_active and not is_staff:
        raise NotFoundError("Course not found.")

    data = course.to_dict(include_prerequisites=True)
    offerings_query = CourseOffering.query.filter_by(course_id=course.id).order_by(
        CourseOffering.registration_start.asc()
    )
    if not is_staff:
        offerings_query = offerings_query.filter(CourseOffering.status.in_(["Open", "Closed"]))
    data["offerings"] = [off.to_dict(include_course=False) for off in offerings_query.all()]
    return data


def _validate_course_payload(payload: dict, existing_course: Course | None = None) -> dict:
    if not isinstance(payload, dict):
        raise ValidationError("Invalid JSON request body.")

    errors: dict[str, str] = {}
    is_create = existing_course is None

    if is_create or "course_code" in payload:
        code = sanitize_str(payload.get("course_code"), 24).upper()
        if len(code) < 3:
            errors["course_code"] = "Course code must be at least 3 characters (e.g., CS101)."
    else:
        code = existing_course.course_code

    if is_create or "title" in payload:
        title = sanitize_str(payload.get("title"), 160)
        if len(title) < 3:
            errors["title"] = "Course title must be at least 3 characters."
    else:
        title = existing_course.title

    if is_create or "description" in payload:
        description = sanitize_str(payload.get("description"), 5000)
        if len(description) < 10:
            errors["description"] = "Course description must be at least 10 characters."
    else:
        description = existing_course.description

    if is_create or "category_id" in payload:
        category_id, cat_err = parse_int(payload.get("category_id"), "Category", minimum=1)
        if cat_err:
            errors["category_id"] = cat_err
        elif not db.session.get(Category, category_id):
            errors["category_id"] = "Selected category does not exist."
    else:
        category_id = existing_course.category_id

    if is_create or "credits" in payload:
        credits, cred_err = parse_int(payload.get("credits", 3), "Credits", minimum=1, maximum=10)
        if cred_err:
            errors["credits"] = cred_err
    else:
        credits = existing_course.credits

    if is_create or "instructor_name" in payload:
        instructor_name = sanitize_str(payload.get("instructor_name"), 120)
        if len(instructor_name) < 2:
            errors["instructor_name"] = "Instructor name is required."
    else:
        instructor_name = existing_course.instructor_name

    if "image_url" in payload:
        image_url = sanitize_str(payload.get("image_url"), 500) or None
        if image_url and not (
            image_url.startswith("https://")
            or image_url.startswith("http://")
            or image_url.startswith("/")
        ):
            errors["image_url"] = "Image URL must start with https://, http://, or /."
    elif existing_course:
        image_url = existing_course.image_url
    else:
        image_url = None

    if "is_active" in payload:
        parsed_active = parse_bool(payload.get("is_active"))
        if parsed_active is None:
            errors["is_active"] = "is_active must be a boolean."
        else:
            is_active = parsed_active
    else:
        is_active = existing_course.is_active if existing_course else True

    if errors:
        raise ValidationError("Please correct the highlighted course fields.", errors=errors)

    dup_query = Course.query.filter_by(course_code=code)
    if existing_course:
        dup_query = dup_query.filter(Course.id != existing_course.id)
    if dup_query.first():
        raise ConflictError(
            f"Course code '{code}' already exists.",
            errors={"course_code": "Course code must be unique."},
        )

    return {
        "course_code": code,
        "title": title,
        "description": description,
        "category_id": category_id,
        "credits": credits,
        "instructor_name": instructor_name,
        "image_url": image_url,
        "is_active": is_active,
    }


def create_course(actor: User, payload: dict, ip_address: str | None = None) -> dict:
    """Create a new catalogue course with optional prerequisites."""
    cleaned = _validate_course_payload(payload)
    prereqs = _resolve_prerequisites(payload.get("prerequisite_ids"))

    course = Course(**cleaned)
    course.prerequisites = prereqs
    db.session.add(course)
    db.session.flush()

    record_audit_log(
        actor_user_id=actor.id,
        action="COURSE_CREATED",
        entity_type="course",
        entity_id=course.id,
        details=f"Created course {course.course_code} ({course.title}).",
        ip_address=ip_address,
    )
    db.session.commit()
    return course.to_dict(include_prerequisites=True)


def update_course(actor: User, course_id: int, payload: dict, ip_address: str | None = None) -> dict:
    """Update an existing course's metadata and prerequisites."""
    course = db.session.get(Course, course_id)
    if not course:
        raise NotFoundError("Course not found.")

    cleaned = _validate_course_payload(payload, existing_course=course)
    if "prerequisite_ids" in payload:
        course.prerequisites = _resolve_prerequisites(payload.get("prerequisite_ids"), target_course_id=course.id)

    for key, val in cleaned.items():
        setattr(course, key, val)

    record_audit_log(
        actor_user_id=actor.id,
        action="COURSE_UPDATED",
        entity_type="course",
        entity_id=course.id,
        details=f"Updated course {course.course_code}.",
        ip_address=ip_address,
    )
    db.session.commit()
    return course.to_dict(include_prerequisites=True)


def set_course_publish_status(actor: User, course_id: int, publish: bool, ip_address: str | None = None) -> dict:
    """Publish or unpublish a course in the public catalogue."""
    course = db.session.get(Course, course_id)
    if not course:
        raise NotFoundError("Course not found.")

    course.is_active = publish
    record_audit_log(
        actor_user_id=actor.id,
        action="COURSE_PUBLISHED" if publish else "COURSE_UNPUBLISHED",
        entity_type="course",
        entity_id=course.id,
        details=f"{'Published' if publish else 'Unpublished'} course {course.course_code}.",
        ip_address=ip_address,
    )
    db.session.commit()
    return course.to_dict(include_prerequisites=True)


def delete_course(actor: User, course_id: int, ip_address: str | None = None) -> None:
    """Delete a course only if no offerings with reservations or prerequisite/completion links exist."""
    course = db.session.get(Course, course_id)
    if not course:
        raise NotFoundError("Course not found.")

    offering_ids = [off.id for off in course.offerings.all()]
    if offering_ids:
        has_reservations = Reservation.query.filter(Reservation.offering_id.in_(offering_ids)).first()
        if has_reservations:
            raise ConflictError(
                "Cannot delete course because one or more of its offerings have reservation records. Unpublish it instead."
            )

    dependent_prereq = db.session.execute(
        course_prerequisites.select().where(course_prerequisites.c.prerequisite_course_id == course.id)
    ).first()
    if dependent_prereq:
        raise ConflictError(
            "Cannot delete course because other courses list it as a prerequisite."
        )

    if StudentCompletedCourse.query.filter_by(course_id=course.id).first():
        raise ConflictError(
            "Cannot delete course because students have completed-course records referencing it."
        )

    code = course.course_code
    db.session.delete(course)
    record_audit_log(
        actor_user_id=actor.id,
        action="COURSE_DELETED",
        entity_type="course",
        entity_id=course_id,
        details=f"Deleted course {code}.",
        ip_address=ip_address,
    )
    db.session.commit()
