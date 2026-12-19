"""Student eligibility validation service for course offerings."""

from datetime import datetime

from app import db
from app.middleware.error_handlers import NotFoundError
from app.models.base import utc_now
from app.models.offering import CourseOffering
from app.models.reservation import Reservation
from app.models.student import Student
from app.models.user import User


def evaluate_student_eligibility(
    user: User,
    offering: CourseOffering,
    now: datetime | None = None,
    ignore_reservation_id: int | None = None,
) -> dict:
    """Validate all academic, registration-window, and duplicate rules for a student."""
    current_time = now or utc_now()
    reasons: list[str] = []
    checks = {
        "profile_complete": False,
        "offering_open": False,
        "registration_window_open": False,
        "programme_eligible": False,
        "semester_eligible": False,
        "prerequisites_met": False,
        "no_duplicate_reservation": False,
    }

    student: Student | None = user.student_profile if user else None
    if not user or not user.is_active:
        reasons.append("Your user account is inactive.")
    elif user.role != "student" or not student:
        reasons.append("A complete student profile is required to reserve courses.")
    elif not student.student_number or not student.programme or not student.semester:
        reasons.append("Your student profile is incomplete. Please update programme and semester.")
    else:
        checks["profile_complete"] = True

    if not offering.course or not offering.course.is_active:
        reasons.append("This course is currently unpublished and unavailable for registration.")
    elif offering.status != "Open":
        reasons.append(f"Course offering is currently '{offering.status}' and not accepting registrations.")
    else:
        checks["offering_open"] = True

    if offering.registration_start and current_time < offering.registration_start:
        reasons.append(
            f"Registration has not opened yet (opens {offering.registration_start.strftime('%Y-%m-%d %H:%M UTC')})."
        )
    elif offering.registration_end and current_time > offering.registration_end:
        reasons.append(
            f"Registration deadline closed on {offering.registration_end.strftime('%Y-%m-%d %H:%M UTC')}."
        )
    else:
        checks["registration_window_open"] = True

    if student and checks["profile_complete"]:
        allowed_raw = (offering.eligible_programmes or "ALL").strip()
        if allowed_raw.upper() == "ALL" or not allowed_raw:
            checks["programme_eligible"] = True
        else:
            allowed_list = [item.strip().lower() for item in allowed_raw.split(",") if item.strip()]
            if student.programme.strip().lower() in allowed_list:
                checks["programme_eligible"] = True
            else:
                reasons.append(
                    f"Programme '{student.programme}' is not eligible. Allowed programme(s): {offering.eligible_programmes}."
                )

        if student.semester >= offering.min_semester:
            checks["semester_eligible"] = True
        else:
            reasons.append(
                f"Minimum semester required is {offering.min_semester}; your current semester is {student.semester}."
            )

        completed_ids = student.completed_course_ids()
        missing_prereqs = [
            prereq
            for prereq in (offering.course.prerequisites if offering.course else [])
            if prereq.id not in completed_ids
        ]
        if not missing_prereqs:
            checks["prerequisites_met"] = True
        else:
            missing_labels = ", ".join(f"{p.course_code} ({p.title})" for p in missing_prereqs)
            reasons.append(f"Missing mandatory prerequisite(s): {missing_labels}.")

        dup_query = Reservation.query.filter(
            Reservation.student_id == student.id,
            Reservation.offering_id == offering.id,
            Reservation.status.in_(["Confirmed", "Waitlisted"]),
        )
        if ignore_reservation_id is not None:
            dup_query = dup_query.filter(Reservation.id != ignore_reservation_id)
        existing_active = dup_query.first()
        if not existing_active:
            checks["no_duplicate_reservation"] = True
        else:
            reasons.append(
                f"You already have an active '{existing_active.status}' reservation ({existing_active.reservation_code}) for this offering."
            )

    available_seats = offering.available_seats()
    return {
        "eligible": len(reasons) == 0,
        "reasons": reasons,
        "checks": checks,
        "offering_id": offering.id,
        "offering_code": offering.offering_code,
        "capacity": offering.capacity,
        "confirmed_count": offering.confirmed_count(),
        "available_seats": available_seats,
        "waitlisted_count": offering.waitlisted_count(),
        "has_available_seat": available_seats > 0,
    }


def check_offering_eligibility_for_user(user: User, offering_id: int) -> dict:
    """Load an offering and evaluate eligibility for the requesting student."""
    offering = db.session.get(CourseOffering, offering_id)
    if not offering:
        raise NotFoundError("Course offering not found.")
    return evaluate_student_eligibility(user, offering)
