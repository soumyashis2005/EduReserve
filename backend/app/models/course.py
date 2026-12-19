"""Course catalogue and prerequisite association models."""

from app import db
from app.models.base import TimestampMixin

course_prerequisites = db.Table(
    "course_prerequisites",
    db.Column(
        "course_id",
        db.Integer,
        db.ForeignKey("courses.id", ondelete="CASCADE"),
        primary_key=True,
    ),
    db.Column(
        "prerequisite_course_id",
        db.Integer,
        db.ForeignKey("courses.id", ondelete="CASCADE"),
        primary_key=True,
    ),
    db.CheckConstraint("course_id <> prerequisite_course_id", name="ck_no_self_prerequisite"),
)


class Course(TimestampMixin, db.Model):
    """Academic course metadata and prerequisite relationships."""

    __tablename__ = "courses"
    __table_args__ = (
        db.CheckConstraint("credits >= 1 AND credits <= 10", name="ck_courses_credits_range"),
    )

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    course_code = db.Column(db.String(24), unique=True, nullable=False, index=True)
    title = db.Column(db.String(160), nullable=False)
    description = db.Column(db.Text, nullable=False)
    category_id = db.Column(
        db.Integer,
        db.ForeignKey("categories.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    credits = db.Column(db.Integer, nullable=False, default=3)
    instructor_name = db.Column(db.String(120), nullable=False)
    image_url = db.Column(db.String(500), nullable=True)
    is_active = db.Column(db.Boolean, nullable=False, default=True)

    category = db.relationship("Category", back_populates="courses")
    offerings = db.relationship(
        "CourseOffering",
        back_populates="course",
        cascade="all, delete-orphan",
        lazy="dynamic",
    )
    prerequisites = db.relationship(
        "Course",
        secondary=course_prerequisites,
        primaryjoin=(id == course_prerequisites.c.course_id),
        secondaryjoin=(id == course_prerequisites.c.prerequisite_course_id),
        lazy="selectin",
    )

    def to_dict(self, include_prerequisites: bool = True) -> dict:
        data = {
            "id": self.id,
            "course_code": self.course_code,
            "title": self.title,
            "description": self.description,
            "category_id": self.category_id,
            "category_name": self.category.name if self.category else None,
            "credits": self.credits,
            "instructor_name": self.instructor_name,
            "image_url": self.image_url,
            "is_active": self.is_active,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
        if include_prerequisites:
            data["prerequisites"] = [
                {"id": prereq.id, "course_code": prereq.course_code, "title": prereq.title}
                for prereq in self.prerequisites
            ]
        return data
