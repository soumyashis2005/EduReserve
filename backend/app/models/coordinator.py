"""Course coordinator staff profile model."""

from app import db
from app.models.base import TimestampMixin


class Coordinator(TimestampMixin, db.Model):
    """Academic staff profile linked 1:1 with a User account of role 'coordinator'."""

    __tablename__ = "coordinators"

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
    )
    employee_id = db.Column(db.String(32), unique=True, nullable=False, index=True)
    department = db.Column(db.String(100), nullable=False)
    designation = db.Column(db.String(100), nullable=False, default="Course Coordinator")

    user = db.relationship("User", back_populates="coordinator_profile")
    offerings = db.relationship("CourseOffering", back_populates="coordinator", lazy="dynamic")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "user_id": self.user_id,
            "employee_id": self.employee_id,
            "department": self.department,
            "designation": self.designation,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
