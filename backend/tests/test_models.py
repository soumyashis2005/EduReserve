"""Unit tests for Phase 3 SQLAlchemy ORM models, relationships, and constraints."""

import os
import sys
import unittest
from datetime import datetime, timedelta
from pathlib import Path

from sqlalchemy.exc import IntegrityError

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import create_app, db
from app.models import (
    AuditLog,
    Category,
    Coordinator,
    Course,
    CourseOffering,
    Notification,
    Reservation,
    Student,
    StudentCompletedCourse,
    User,
    WaitlistEntry,
)


class DatabaseModelsTestCase(unittest.TestCase):
    """Verifies ORM model creation, relationships, serialization, and constraints."""

    def setUp(self):
        self.app = create_app("testing")
        self.ctx = self.app.app_context()
        self.ctx.push()
        db.create_all()

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.ctx.pop()

    def _create_base_entities(self):
        student_user = User(email="stu1@test.edu", full_name="Test Student", role="student")
        student_user.set_password("StrongPass@1")
        coord_user = User(email="coord1@test.edu", full_name="Test Coordinator", role="coordinator")
        coord_user.set_password("StrongPass@2")
        db.session.add_all([student_user, coord_user])
        db.session.flush()

        student = Student(
            user_id=student_user.id,
            student_number="STU-TEST-01",
            programme="B.Tech CS",
            semester=4,
        )
        coordinator = Coordinator(
            user_id=coord_user.id,
            employee_id="EMP-TEST-01",
            department="Computer Science",
        )
        category = Category(name="Computer Science", slug="computer-science")
        db.session.add_all([student, coordinator, category])
        db.session.flush()

        prereq = Course(
            course_code="CS101",
            title="Intro to Python",
            description="Foundational programming.",
            category_id=category.id,
            credits=4,
            instructor_name="Dr. Rivera",
        )
        course = Course(
            course_code="CS201",
            title="Data Structures",
            description="Core algorithms and structures.",
            category_id=category.id,
            credits=4,
            instructor_name="Prof. Vance",
        )
        course.prerequisites.append(prereq)
        db.session.add_all([prereq, course])
        db.session.flush()

        now = datetime(2026, 12, 15, 10, 0, 0)
        offering = CourseOffering(
            offering_code="CS201-S27-A",
            course_id=course.id,
            coordinator_id=coordinator.id,
            term="Spring 2027",
            section="A",
            schedule="Mon/Wed 10:00",
            mode="Online",
            location="Room 101",
            capacity=2,
            eligible_programmes="B.Tech CS",
            min_semester=2,
            registration_start=now - timedelta(days=5),
            registration_end=now + timedelta(days=30),
            cancellation_deadline=now + timedelta(days=15),
            waitlist_enabled=True,
            status="Open",
        )
        db.session.add(offering)
        db.session.commit()
        return student_user, student, coordinator, prereq, course, offering

    def test_user_password_hashing_and_safe_serialization(self):
        user = User(email="alice@test.edu", full_name="Alice", role="student")
        user.set_password("MySecret123!")
        db.session.add(user)
        db.session.commit()

        self.assertTrue(user.check_password("MySecret123!"))
        self.assertFalse(user.check_password("WrongPass"))
        payload = user.to_dict()
        self.assertNotIn("password_hash", payload)
        self.assertEqual(payload["email"], "alice@test.edu")

    def test_relationships_and_available_seats_calculation(self):
        student_user, student, _, prereq, course, offering = self._create_base_entities()

        completed = StudentCompletedCourse(
            student_id=student.id,
            course_id=prereq.id,
            term_completed="Fall 2026",
            grade="A",
        )
        db.session.add(completed)

        reservation = Reservation(
            reservation_code="RES-TEST-001",
            student_id=student.id,
            offering_id=offering.id,
            status="Confirmed",
            active_key=Reservation.build_active_key(student.id, offering.id),
        )
        db.session.add(reservation)
        db.session.commit()

        self.assertEqual(len(course.prerequisites), 1)
        self.assertEqual(course.prerequisites[0].course_code, "CS101")
        self.assertIn(prereq.id, student.completed_course_ids())
        self.assertEqual(offering.confirmed_count(), 1)
        self.assertEqual(offering.available_seats(), 1)

        notification = Notification(
            user_id=student_user.id,
            title="Confirmed",
            message="Seat reserved.",
            type="reservation",
            related_entity_type="reservation",
            related_entity_id=reservation.id,
        )
        audit = AuditLog(
            actor_user_id=student_user.id,
            action="RESERVATION_CONFIRMED",
            entity_type="reservation",
            entity_id=reservation.id,
            details="Confirmed test seat.",
        )
        db.session.add_all([notification, audit])
        db.session.commit()
        self.assertEqual(Notification.query.count(), 1)
        self.assertEqual(AuditLog.query.count(), 1)

    def test_duplicate_active_reservation_constraint_and_re_reserve_after_cancel(self):
        _, student, _, _, _, offering = self._create_base_entities()
        key = Reservation.build_active_key(student.id, offering.id)

        first = Reservation(
            reservation_code="RES-TEST-101",
            student_id=student.id,
            offering_id=offering.id,
            status="Confirmed",
            active_key=key,
        )
        db.session.add(first)
        db.session.commit()

        duplicate = Reservation(
            reservation_code="RES-TEST-102",
            student_id=student.id,
            offering_id=offering.id,
            status="Waitlisted",
            active_key=key,
        )
        db.session.add(duplicate)
        with self.assertRaises(IntegrityError):
            db.session.commit()
        db.session.rollback()

        first.status = "Cancelled"
        first.active_key = None
        db.session.commit()

        re_reserved = Reservation(
            reservation_code="RES-TEST-103",
            student_id=student.id,
            offering_id=offering.id,
            status="Confirmed",
            active_key=key,
        )
        db.session.add(re_reserved)
        db.session.commit()
        self.assertEqual(offering.confirmed_count(), 1)

    def test_waitlist_entry_and_capacity_check_constraint(self):
        _, student, coordinator, _, course, offering = self._create_base_entities()
        res = Reservation(
            reservation_code="RES-TEST-201",
            student_id=student.id,
            offering_id=offering.id,
            status="Waitlisted",
            active_key=Reservation.build_active_key(student.id, offering.id),
        )
        db.session.add(res)
        db.session.flush()

        wl = WaitlistEntry(
            reservation_id=res.id,
            student_id=student.id,
            offering_id=offering.id,
            queue_position=1,
            status="Waiting",
        )
        db.session.add(wl)
        db.session.commit()
        self.assertEqual(offering.waitlisted_count(), 1)

        now = datetime(2026, 12, 15, 10, 0, 0)
        invalid_offering = CourseOffering(
            offering_code="CS201-INVALID",
            course_id=course.id,
            coordinator_id=coordinator.id,
            term="Spring 2027",
            section="Z",
            schedule="Fri 10:00",
            mode="Online",
            location="Online",
            capacity=0,
            registration_start=now,
            registration_end=now + timedelta(days=10),
        )
        db.session.add(invalid_offering)
        with self.assertRaises(IntegrityError):
            db.session.commit()
        db.session.rollback()


if __name__ == "__main__":
    unittest.main()
