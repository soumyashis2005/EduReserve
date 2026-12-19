"""Course category model."""

from app import db
from app.models.base import TimestampMixin


class Category(TimestampMixin, db.Model):
    """Subject category grouping courses in the catalogue."""

    __tablename__ = "categories"

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    name = db.Column(db.String(80), unique=True, nullable=False)
    slug = db.Column(db.String(90), unique=True, nullable=False, index=True)
    description = db.Column(db.Text, nullable=True)

    courses = db.relationship("Course", back_populates="category", lazy="dynamic")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "slug": self.slug,
            "description": self.description,
            "course_count": self.courses.count(),
        }
