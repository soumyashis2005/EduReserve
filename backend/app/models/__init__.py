"""SQLAlchemy ORM models registry."""

from app.models.audit_log import AuditLog
from app.models.category import Category
from app.models.coordinator import Coordinator
from app.models.course import Course, course_prerequisites
from app.models.notification import Notification
from app.models.offering import CourseOffering
from app.models.reservation import Reservation
from app.models.revoked_token import RevokedToken
from app.models.student import Student, StudentCompletedCourse
from app.models.user import User
from app.models.waitlist import WaitlistEntry

__all__ = [
    "AuditLog",
    "Category",
    "Coordinator",
    "Course",
    "CourseOffering",
    "Notification",
    "Reservation",
    "RevokedToken",
    "Student",
    "StudentCompletedCourse",
    "User",
    "WaitlistEntry",
    "course_prerequisites",
]
