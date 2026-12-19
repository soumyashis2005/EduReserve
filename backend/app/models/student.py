"""Student profile and completed-course models."""

from app import db
from app.models.base import TimestampMixin, utc_now


class Student(TimestampMixin, db.Model):
    """Academic profile linked 1:1 with a User account of role 'student'."""

    __tablename__ = "students"
    __table_args__ = (
        db.CheckConstraint("semester >= 1 AND semester <= 12", name="ck_students_semester_range"),
    )

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
    )
    student_number = db.Column(db.String(32), unique=True, nullable=False, index=True)
    programme = db.Column(db.String(100), nullable=False)
    semester = db.Column(db.Integer, nullable=False, default=1)
    phone = db.Column(db.String(25), nullable=True)

    user = db.relationship("User", back_populates="student_profile")
    reservations = db.relationship(
        "Reservation",
        back_populates="student",
        cascade="all, delete-orphan",
        lazy="dynamic",
    )
    waitlist_entries = db.relationship(
        "WaitlistEntry",
        back_populates="student",
        cascade="all, delete-orphan",
        lazy="dynamic",
    )
    completed_courses = db.relationship(
        "StudentCompletedCourse",
        back_populates="student",
        cascade="all, delete-orphan",
        lazy="selectin",
    )

    def completed_course_ids(self) -> set[int]:
        """Return set of course IDs completed by this student."""
        return {entry.course_id for entry in self.completed_courses}

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "user_id": self.user_id,
            "student_number": self.student_number,
            "programme": self.programme,
            "semester": self.semester,
            "phone": self.phone,
            "completed_course_ids": sorted(self.completed_course_ids()),
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class StudentCompletedCourse(db.Model):
    """Tracks courses a student has completed for prerequisite validation."""

    __tablename__ = "student_completed_courses"
    __table_args__ = (
        db.UniqueConstraint("student_id", "course_id", name="uq_student_completed_course"),
    )

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    student_id = db.Column(
        db.Integer,
        db.ForeignKey("students.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    course_id = db.Column(
        db.Integer,
        db.ForeignKey("courses.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    term_completed = db.Column(db.String(40), nullable=False)
    grade = db.Column(db.String(10), nullable=True)
    completed_at = db.Column(
        db.DateTime,
        nullable=False,
        default=utc_now,
        server_default=db.func.current_timestamp(),
    )

    student = db.relationship("Student", back_populates="completed_courses")
    course = db.relationship("Course")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "student_id": self.student_id,
            "course_id": self.course_id,
            "course_code": self.course.course_code if self.course else None,
            "course_title": self.course.title if self.course else None,
            "term_completed": self.term_completed,
            "grade": self.grade,
        }
