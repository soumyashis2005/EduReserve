"""User authentication and role model."""

from werkzeug.security import check_password_hash, generate_password_hash

from app import db
from app.models.base import TimestampMixin


class User(TimestampMixin, db.Model):
    """Represents any authenticated user (student, coordinator, or admin)."""

    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    email = db.Column(db.String(120), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    full_name = db.Column(db.String(120), nullable=False)
    role = db.Column(
        db.Enum("student", "coordinator", "admin", name="user_role_enum"),
        nullable=False,
        default="student",
        index=True,
    )
    is_active = db.Column(db.Boolean, nullable=False, default=True)

    student_profile = db.relationship(
        "Student",
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )
    coordinator_profile = db.relationship(
        "Coordinator",
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )
    notifications = db.relationship(
        "Notification",
        back_populates="user",
        cascade="all, delete-orphan",
        lazy="dynamic",
    )
    audit_logs = db.relationship(
        "AuditLog",
        back_populates="actor",
        lazy="dynamic",
    )

    def set_password(self, raw_password: str) -> None:
        """Hash and store password securely using Werkzeug."""
        self.password_hash = generate_password_hash(raw_password)

    def check_password(self, raw_password: str) -> bool:
        """Verify plaintext password against stored hash."""
        return check_password_hash(self.password_hash, raw_password)

    def to_dict(self, include_profile: bool = False) -> dict:
        """Serialize user without exposing sensitive credential hashes."""
        data = {
            "id": self.id,
            "email": self.email,
            "full_name": self.full_name,
            "role": self.role,
            "is_active": self.is_active,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
        if include_profile:
            if self.role == "student" and self.student_profile:
                data["student"] = self.student_profile.to_dict()
            elif self.role == "coordinator" and self.coordinator_profile:
                data["coordinator"] = self.coordinator_profile.to_dict()
        return data
