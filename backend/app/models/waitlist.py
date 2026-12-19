"""Waitlist queue entry model."""

from app import db
from app.models.base import utc_now


class WaitlistEntry(db.Model):
    """First-come-first-served waitlist position linked to a waitlisted reservation."""

    __tablename__ = "waitlist_entries"
    __table_args__ = (
        db.CheckConstraint("queue_position >= 1", name="ck_waitlist_position_positive"),
        db.Index("ix_waitlist_offering_status_pos", "offering_id", "status", "queue_position"),
    )

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    reservation_id = db.Column(
        db.Integer,
        db.ForeignKey("reservations.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
    )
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
    queue_position = db.Column(db.Integer, nullable=False)
    status = db.Column(
        db.Enum("Waiting", "Promoted", "Cancelled", "Expired", name="waitlist_status_enum"),
        nullable=False,
        default="Waiting",
        index=True,
    )
    joined_at = db.Column(
        db.DateTime,
        nullable=False,
        default=utc_now,
        server_default=db.func.current_timestamp(),
    )
    promoted_at = db.Column(db.DateTime, nullable=True)
    updated_at = db.Column(
        db.DateTime,
        nullable=False,
        default=utc_now,
        onupdate=utc_now,
        server_default=db.func.current_timestamp(),
    )

    reservation = db.relationship("Reservation", back_populates="waitlist_entry")
    student = db.relationship("Student", back_populates="waitlist_entries")
    offering = db.relationship("CourseOffering", back_populates="waitlist_entries")

    def to_dict(self, include_offering: bool = False) -> dict:
        data = {
            "id": self.id,
            "reservation_id": self.reservation_id,
            "reservation_code": self.reservation.reservation_code if self.reservation else None,
            "student_id": self.student_id,
            "student_number": self.student.student_number if self.student else None,
            "student_name": (
                self.student.user.full_name if self.student and self.student.user else None
            ),
            "student_email": self.student.user.email if self.student and self.student.user else None,
            "offering_id": self.offering_id,
            "offering_code": self.offering.offering_code if self.offering else None,
            "queue_position": self.queue_position,
            "status": self.status,
            "joined_at": self.joined_at.isoformat() if self.joined_at else None,
            "promoted_at": self.promoted_at.isoformat() if self.promoted_at else None,
        }
        if include_offering and self.offering:
            data["offering"] = self.offering.to_dict(include_course=True)
        return data
