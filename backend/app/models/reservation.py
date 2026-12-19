"""Course reservation model."""

from app import db
from app.models.base import utc_now


class Reservation(db.Model):
    """Represents a student's reservation attempt or active seat/waitlist allocation."""

    __tablename__ = "reservations"

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    reservation_code = db.Column(db.String(32), unique=True, nullable=False, index=True)
    student_id = db.Column(
        db.Integer,
        db.ForeignKey("students.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    offering_id = db.Column(
        db.Integer,
        db.ForeignKey("course_offerings.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    status = db.Column(
        db.Enum("Confirmed", "Waitlisted", "Cancelled", "Rejected", name="reservation_status_enum"),
        nullable=False,
        index=True,
    )
    # Populated as "{student_id}:{offering_id}" only for active (Confirmed/Waitlisted) rows
    # to enforce unique active reservations per student and offering at the database level.
    active_key = db.Column(db.String(64), unique=True, nullable=True)
    rejection_reason = db.Column(db.String(255), nullable=True)
    cancellation_reason = db.Column(db.String(255), nullable=True)
    reserved_at = db.Column(
        db.DateTime,
        nullable=False,
        default=utc_now,
        server_default=db.func.current_timestamp(),
    )
    cancelled_at = db.Column(db.DateTime, nullable=True)
    updated_at = db.Column(
        db.DateTime,
        nullable=False,
        default=utc_now,
        onupdate=utc_now,
        server_default=db.func.current_timestamp(),
    )

    student = db.relationship("Student", back_populates="reservations")
    offering = db.relationship("CourseOffering", back_populates="reservations")
    waitlist_entry = db.relationship(
        "WaitlistEntry",
        back_populates="reservation",
        uselist=False,
        cascade="all, delete-orphan",
    )

    @staticmethod
    def build_active_key(student_id: int, offering_id: int) -> str:
        return f"{student_id}:{offering_id}"

    def to_dict(self, include_details: bool = True) -> dict:
        data = {
            "id": self.id,
            "reservation_code": self.reservation_code,
            "student_id": self.student_id,
            "offering_id": self.offering_id,
            "status": self.status,
            "rejection_reason": self.rejection_reason,
            "cancellation_reason": self.cancellation_reason,
            "reserved_at": self.reserved_at.isoformat() if self.reserved_at else None,
            "cancelled_at": self.cancelled_at.isoformat() if self.cancelled_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
            "waitlist_position": (
                self.waitlist_entry.queue_position
                if self.waitlist_entry and self.waitlist_entry.status == "Waiting"
                else None
            ),
        }
        if include_details:
            if self.offering:
                data["offering"] = self.offering.to_dict(include_course=True)
            if self.student and self.student.user:
                data["student"] = {
                    "id": self.student.id,
                    "student_number": self.student.student_number,
                    "full_name": self.student.user.full_name,
                    "email": self.student.user.email,
                    "programme": self.student.programme,
                    "semester": self.student.semester,
                }
        return data
