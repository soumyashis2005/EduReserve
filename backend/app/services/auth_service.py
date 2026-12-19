"""Authentication, registration, and profile management business logic."""

from flask_jwt_extended import create_access_token

from app import db
from app.middleware.error_handlers import (
    AuthenticationError,
    AuthorizationError,
    ConflictError,
    ValidationError,
)
from app.models.coordinator import Coordinator
from app.models.student import Student
from app.models.user import User
from app.services.audit_service import record_audit_log
from app.utils.codes import generate_employee_id, generate_student_number
from app.utils.validators import (
    parse_int,
    sanitize_str,
    validate_email,
    validate_password_strength,
)


def _generate_unique_student_number() -> str:
    for _ in range(10):
        candidate = generate_student_number()
        if not Student.query.filter_by(student_number=candidate).first():
            return candidate
    raise ConflictError("Unable to allocate a unique student number. Please retry.")


def _generate_unique_employee_id() -> str:
    for _ in range(10):
        candidate = generate_employee_id()
        if not Coordinator.query.filter_by(employee_id=candidate).first():
            return candidate
    raise ConflictError("Unable to allocate a unique employee ID. Please retry.")


def _issue_access_token(user: User) -> str:
    return create_access_token(
        identity=str(user.id),
        additional_claims={"role": user.role},
    )


def register_student(payload: dict, ip_address: str | None = None) -> dict:
    """Register a new student account and linked student profile."""
    if not isinstance(payload, dict):
        raise ValidationError("Invalid JSON request body.")

    requested_role = sanitize_str(payload.get("role", "student")).lower()
    if requested_role and requested_role != "student":
        raise AuthorizationError("Public registration is restricted to student accounts.")

    errors: dict[str, str] = {}
    full_name = sanitize_str(payload.get("full_name"), 120)
    if len(full_name) < 2:
        errors["full_name"] = "Full name must be at least 2 characters."

    email = validate_email(payload.get("email", ""))
    if not email:
        errors["email"] = "Please provide a valid email address."

    password = payload.get("password", "")
    pw_errors = validate_password_strength(password)
    if pw_errors:
        errors["password"] = pw_errors[0]

    programme = sanitize_str(payload.get("programme"), 100)
    if len(programme) < 2:
        errors["programme"] = "Programme is required (e.g., B.Tech CS)."

    semester, sem_err = parse_int(payload.get("semester", 1), "Semester", minimum=1, maximum=12)
    if sem_err:
        errors["semester"] = sem_err

    student_number = sanitize_str(payload.get("student_number"), 32)
    phone = sanitize_str(payload.get("phone"), 25) or None

    if errors:
        raise ValidationError("Please correct the highlighted registration fields.", errors=errors)

    if User.query.filter_by(email=email).first():
        raise ConflictError(
            "An account with this email already exists.",
            errors={"email": "This email is already registered."},
        )

    if student_number:
        if Student.query.filter_by(student_number=student_number).first():
            raise ConflictError(
                "This student number is already registered.",
                errors={"student_number": "Student number must be unique."},
            )
    else:
        student_number = _generate_unique_student_number()

    user = User(email=email, full_name=full_name, role="student", is_active=True)
    user.set_password(password)
    db.session.add(user)
    db.session.flush()

    student = Student(
        user_id=user.id,
        student_number=student_number,
        programme=programme,
        semester=semester,
        phone=phone,
    )
    db.session.add(student)
    db.session.flush()

    record_audit_log(
        actor_user_id=user.id,
        action="STUDENT_REGISTERED",
        entity_type="user",
        entity_id=user.id,
        details=f"Registered student {student_number} ({email}).",
        ip_address=ip_address,
    )
    db.session.commit()

    return {
        "user": get_user_profile(user),
        "access_token": _issue_access_token(user),
    }


def register_staff(actor_user: User, payload: dict, ip_address: str | None = None) -> dict:
    """Register a coordinator or administrator account (admin-only operation)."""
    if not isinstance(payload, dict):
        raise ValidationError("Invalid JSON request body.")

    errors: dict[str, str] = {}
    role = sanitize_str(payload.get("role")).lower()
    if role not in {"coordinator", "admin"}:
        errors["role"] = "Staff role must be either 'coordinator' or 'admin'."

    full_name = sanitize_str(payload.get("full_name"), 120)
    if len(full_name) < 2:
        errors["full_name"] = "Full name must be at least 2 characters."

    email = validate_email(payload.get("email", ""))
    if not email:
        errors["email"] = "Please provide a valid email address."

    password = payload.get("password", "")
    pw_errors = validate_password_strength(password)
    if pw_errors:
        errors["password"] = pw_errors[0]

    department = sanitize_str(payload.get("department"), 100)
    designation = sanitize_str(payload.get("designation"), 100) or "Course Coordinator"
    employee_id = sanitize_str(payload.get("employee_id"), 32)
    if role == "coordinator" and len(department) < 2:
        errors["department"] = "Department is required for coordinator accounts."

    if errors:
        raise ValidationError("Please correct the highlighted staff registration fields.", errors=errors)

    if User.query.filter_by(email=email).first():
        raise ConflictError(
            "An account with this email already exists.",
            errors={"email": "This email is already registered."},
        )

    if role == "coordinator":
        if employee_id:
            if Coordinator.query.filter_by(employee_id=employee_id).first():
                raise ConflictError(
                    "This employee ID is already assigned.",
                    errors={"employee_id": "Employee ID must be unique."},
                )
        else:
            employee_id = _generate_unique_employee_id()

    user = User(email=email, full_name=full_name, role=role, is_active=True)
    user.set_password(password)
    db.session.add(user)
    db.session.flush()

    if role == "coordinator":
        coordinator = Coordinator(
            user_id=user.id,
            employee_id=employee_id,
            department=department,
            designation=designation,
        )
        db.session.add(coordinator)

    record_audit_log(
        actor_user_id=actor_user.id,
        action="STAFF_REGISTERED",
        entity_type="user",
        entity_id=user.id,
        details=f"Admin {actor_user.email} created {role} account for {email}.",
        ip_address=ip_address,
    )
    db.session.commit()

    return {"user": get_user_profile(user)}


def authenticate_user(payload: dict, ip_address: str | None = None) -> dict:
    """Authenticate student, coordinator, or admin and issue JWT access token."""
    if not isinstance(payload, dict):
        raise ValidationError("Invalid JSON request body.")

    email = validate_email(payload.get("email", ""))
    password = payload.get("password", "")
    errors: dict[str, str] = {}
    if not email:
        errors["email"] = "Please provide a valid email address."
    if not isinstance(password, str) or not password:
        errors["password"] = "Password is required."
    if errors:
        raise ValidationError("Email and password are required.", errors=errors)

    user = User.query.filter_by(email=email).first()
    if not user or not user.check_password(password):
        record_audit_log(
            actor_user_id=user.id if user else None,
            action="LOGIN_FAILED",
            entity_type="user",
            entity_id=user.id if user else None,
            details=f"Failed login attempt for {email}.",
            ip_address=ip_address,
            commit=True,
        )
        raise AuthenticationError("Invalid email or password.")

    if not user.is_active:
        raise AuthorizationError("Your account has been deactivated. Contact an administrator.")

    record_audit_log(
        actor_user_id=user.id,
        action="LOGIN_SUCCESS",
        entity_type="user",
        entity_id=user.id,
        details=f"User {user.email} ({user.role}) logged in.",
        ip_address=ip_address,
        commit=True,
    )

    return {
        "user": get_user_profile(user),
        "access_token": _issue_access_token(user),
    }


def get_user_profile(user: User) -> dict:
    """Serialize current user along with role-specific profile metadata."""
    profile = user.to_dict(include_profile=True)
    if user.role == "student" and user.student_profile:
        profile["completed_courses"] = [
            entry.to_dict() for entry in user.student_profile.completed_courses
        ]
    return profile


def update_user_profile(user: User, payload: dict, ip_address: str | None = None) -> dict:
    """Update editable fields for the authenticated user's profile."""
    if not isinstance(payload, dict):
        raise ValidationError("Invalid JSON request body.")

    if "role" in payload and sanitize_str(payload.get("role")).lower() != user.role:
        raise AuthorizationError("You cannot modify your own account role.")

    errors: dict[str, str] = {}
    if "full_name" in payload:
        full_name = sanitize_str(payload.get("full_name"), 120)
        if len(full_name) < 2:
            errors["full_name"] = "Full name must be at least 2 characters."
        else:
            user.full_name = full_name

    new_password = payload.get("new_password")
    if new_password:
        current_password = payload.get("current_password", "")
        if not current_password or not user.check_password(current_password):
            errors["current_password"] = "Current password is incorrect."
        pw_errors = validate_password_strength(new_password)
        if pw_errors:
            errors["new_password"] = pw_errors[0]
        elif not errors.get("current_password"):
            user.set_password(new_password)

    if user.role == "student" and user.student_profile:
        student = user.student_profile
        if "programme" in payload:
            programme = sanitize_str(payload.get("programme"), 100)
            if len(programme) < 2:
                errors["programme"] = "Programme must be at least 2 characters."
            else:
                student.programme = programme
        if "semester" in payload:
            semester, sem_err = parse_int(payload.get("semester"), "Semester", minimum=1, maximum=12)
            if sem_err:
                errors["semester"] = sem_err
            else:
                student.semester = semester
        if "phone" in payload:
            student.phone = sanitize_str(payload.get("phone"), 25) or None

    if user.role == "coordinator" and user.coordinator_profile:
        coordinator = user.coordinator_profile
        if "department" in payload:
            department = sanitize_str(payload.get("department"), 100)
            if len(department) < 2:
                errors["department"] = "Department must be at least 2 characters."
            else:
                coordinator.department = department
        if "designation" in payload:
            designation = sanitize_str(payload.get("designation"), 100)
            if len(designation) < 2:
                errors["designation"] = "Designation must be at least 2 characters."
            else:
                coordinator.designation = designation

    if errors:
        db.session.rollback()
        raise ValidationError("Please correct the highlighted profile fields.", errors=errors)

    record_audit_log(
        actor_user_id=user.id,
        action="PROFILE_UPDATED",
        entity_type="user",
        entity_id=user.id,
        details=f"User {user.email} updated profile details.",
        ip_address=ip_address,
    )
    db.session.commit()

    return {"user": get_user_profile(user)}
