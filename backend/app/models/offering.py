"""Course offering and schedule model."""

from app import db
from app.models.base import TimestampMixin


class CourseOffering(TimestampMixin, db.Model):
    """Specific term and section delivery of a course with capacity and eligibility rules."""

    __tablename__ = "course_offerings"
    __table_args__ = (
        db.CheckConstraint("capacity > 0", name="ck_offerings_capacity_positive"),
        db.CheckConstraint("min_semester >= 1", name="ck_offerings_min_semester_positive"),
        db.UniqueConstraint("course_id", "term", "section", name="uq_offering_course_term_section"),
    )

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    offering_code = db.Column(db.String(40), unique=True, nullable=False, index=True)
    course_id = db.Column(
        db.Integer,
        db.ForeignKey("courses.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    coordinator_id = db.Column(
        db.Integer,
        db.ForeignKey("coordinators.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    term = db.Column(db.String(40), nullable=False)
    section = db.Column(db.String(20), nullable=False)
    schedule = db.Column(db.String(120), nullable=False)
    mode = db.Column(
        db.Enum("Online", "Offline", name="offering_mode_enum"),
        nullable=False,
        default="Online",
    )
    location = db.Column(db.String(160), nullable=False)
    capacity = db.Column(db.Integer, nullable=False)
    eligible_programmes = db.Column(db.String(255), nullable=True)
    min_semester = db.Column(db.Integer, nullable=False, default=1)
    registration_start = db.Column(db.DateTime, nullable=False)
    registration_end = db.Column(db.DateTime, nullable=False)
    cancellation_deadline = db.Column(db.DateTime, nullable=True)
    waitlist_enabled = db.Column(db.Boolean, nullable=False, default=True)
    status = db.Column(
        db.Enum("Open", "Closed", "Cancelled", "Completed", name="offering_status_enum"),
        nullable=False,
        default="Open",
        index=True,
    )

    course = db.relationship("Course", back_populates="offerings")
    coordinator = db.relationship("Coordinator", back_populates="offerings")
    reservations = db.relationship(
        "Reservation",
        back_populates="offering",
        cascade="all, delete-orphan",
        lazy="dynamic",
    )
    waitlist_entries = db.relationship(
        "WaitlistEntry",
        back_populates="offering",
        cascade="all, delete-orphan",
        lazy="dynamic",
    )

    def confirmed_count(self) -> int:
        """Return authoritative count of confirmed reservations from the database."""
        return self.reservations.filter_by(status="Confirmed").count()

    def waitlisted_count(self) -> int:
        """Return count of active waiting waitlist entries."""
        return self.waitlist_entries.filter_by(status="Waiting").count()

    def available_seats(self) -> int:
        """Compute available seats as capacity minus confirmed reservations."""
        return max(0, self.capacity - self.confirmed_count())

    def to_dict(self, include_course: bool = True) -> dict:
        confirmed = self.confirmed_count()
        waitlisted = self.waitlisted_count()
        data = {
            "id": self.id,
            "offering_code": self.offering_code,
            "course_id": self.course_id,
            "coordinator_id": self.coordinator_id,
            "term": self.term,
            "section": self.section,
            "schedule": self.schedule,
            "mode": self.mode,
            "location": self.location,
            "capacity": self.capacity,
            "confirmed_count": confirmed,
            "waitlisted_count": waitlisted,
            "available_seats": max(0, self.capacity - confirmed),
            "eligible_programmes": self.eligible_programmes,
            "min_semester": self.min_semester,
            "registration_start": self.registration_start.isoformat() if self.registration_start else None,
            "registration_end": self.registration_end.isoformat() if self.registration_end else None,
            "cancellation_deadline": (
                self.cancellation_deadline.isoformat() if self.cancellation_deadline else None
            ),
            "waitlist_enabled": self.waitlist_enabled,
            "status": self.status,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
        if include_course and self.course:
            data["course"] = self.course.to_dict()
        return data
