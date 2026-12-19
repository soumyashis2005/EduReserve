"""Unit, API, concurrency, and rollback tests for Phase 6 eligibility and reservations."""

import os
import sys
import tempfile
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from pathlib import Path
from unittest.mock import patch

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
    Reservation,
    Student,
    StudentCompletedCourse,
    User,
)
from app.models.base import utc_now
from app.services.reservation_service import create_reservation


class ReservationAndEligibilityTestCase(unittest.TestCase):
    """Covers eligibility checks, seat allocation, cancellation, RBAC, rollback, and concurrency."""

    def setUp(self):
        self.app = create_app("testing")
        self.ctx = self.app.app_context()
        self.ctx.push()
        db.create_all()
        self.client = self.app.test_client()

        # Create admin, two coordinators, and three students
        self.admin_user = User(email="admin@res.edu", full_name="Admin", role="admin")
        self.admin_user.set_password("AdminPass1!")
        self.coord1_user = User(email="c1@res.edu", full_name="Coord 1", role="coordinator")
        self.coord1_user.set_password("CoordPass1!")
        self.coord2_user = User(email="c2@res.edu", full_name="Coord 2", role="coordinator")
        self.coord2_user.set_password("CoordPass1!")

        self.stu1_user = User(email="s1@res.edu", full_name="Student One", role="student")
        self.stu1_user.set_password("StudentPass1!")
        self.stu2_user = User(email="s2@res.edu", full_name="Student Two", role="student")
        self.stu2_user.set_password("StudentPass1!")
        self.stu_missing_profile = User(email="noprof@res.edu", full_name="No Profile", role="student")
        self.stu_missing_profile.set_password("StudentPass1!")

        db.session.add_all([
            self.admin_user,
            self.coord1_user,
            self.coord2_user,
            self.stu1_user,
            self.stu2_user,
            self.stu_missing_profile,
        ])
        db.session.flush()

        self.coord1 = Coordinator(user_id=self.coord1_user.id, employee_id="EMP-R1", department="CS")
        self.coord2 = Coordinator(user_id=self.coord2_user.id, employee_id="EMP-R2", department="AI")
        self.stu1 = Student(user_id=self.stu1_user.id, student_number="STU-R1", programme="B.Tech CS", semester=4)
        self.stu2 = Student(user_id=self.stu2_user.id, student_number="STU-R2", programme="B.Tech CS", semester=2)
        self.category = Category(name="Computer Science", slug="cs")
        db.session.add_all([self.coord1, self.coord2, self.stu1, self.stu2, self.category])
        db.session.flush()

        self.cs101 = Course(
            course_code="CS101",
            title="Python Basics",
            description="Intro programming.",
            category_id=self.category.id,
            credits=4,
            instructor_name="Dr. Rivera",
        )
        self.cs301 = Course(
            course_code="CS301",
            title="Database Systems",
            description="Relational databases and transactions.",
            category_id=self.category.id,
            credits=4,
            instructor_name="Dr. Rostova",
        )
        self.cs301.prerequisites.append(self.cs101)
        db.session.add_all([self.cs101, self.cs301])
        db.session.flush()

        # Stu1 completed CS101; Stu2 did NOT complete CS101
        db.session.add(
            StudentCompletedCourse(
                student_id=self.stu1.id,
                course_id=self.cs101.id,
                term_completed="Fall 2026",
                grade="A",
            )
        )

        now = utc_now()
        self.off_one_seat = CourseOffering(
            offering_code="CS301-S27-A",
            course_id=self.cs301.id,
            coordinator_id=self.coord1.id,
            term="Spring 2027",
            section="A",
            schedule="Mon/Wed 10:00",
            mode="Offline",
            location="Lab 3",
            capacity=1,
            eligible_programmes="B.Tech CS",
            min_semester=3,
            registration_start=now - timedelta(days=2),
            registration_end=now + timedelta(days=20),
            cancellation_deadline=now + timedelta(days=10),
            status="Open",
        )
        self.off_expired = CourseOffering(
            offering_code="CS101-F26-A",
            course_id=self.cs101.id,
            coordinator_id=self.coord1.id,
            term="Fall 2026",
            section="A",
            schedule="Tue/Thu 09:00",
            mode="Online",
            location="Zoom",
            capacity=10,
            eligible_programmes="ALL",
            min_semester=1,
            registration_start=now - timedelta(days=30),
            registration_end=now - timedelta(days=1),
            status="Open",
        )
        self.off_open_general = CourseOffering(
            offering_code="CS101-S27-A",
            course_id=self.cs101.id,
            coordinator_id=self.coord1.id,
            term="Spring 2027",
            section="A",
            schedule="Fri 10:00",
            mode="Online",
            location="Zoom 2",
            capacity=5,
            eligible_programmes="ALL",
            min_semester=1,
            registration_start=now - timedelta(days=2),
            registration_end=now + timedelta(days=20),
            cancellation_deadline=now - timedelta(hours=1),  # deadline already passed
            status="Open",
        )
        db.session.add_all([self.off_one_seat, self.off_expired, self.off_open_general])
        db.session.commit()

        self.admin_token = self._login("admin@res.edu", "AdminPass1!")
        self.coord1_token = self._login("c1@res.edu", "CoordPass1!")
        self.coord2_token = self._login("c2@res.edu", "CoordPass1!")
        self.stu1_token = self._login("s1@res.edu", "StudentPass1!")
        self.stu2_token = self._login("s2@res.edu", "StudentPass1!")
        self.noprof_token = self._login("noprof@res.edu", "StudentPass1!")

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.ctx.pop()

    def _login(self, email: str, password: str) -> str:
        res = self.client.post("/api/auth/login", json={"email": email, "password": password})
        return res.get_json()["data"]["access_token"]

    def _auth(self, token: str) -> dict:
        return {"Authorization": f"Bearer {token}"}

    def test_successful_reservation_and_duplicate_prevention(self):
        # Check eligibility endpoint first
        elig = self.client.get(
            f"/api/offerings/{self.off_one_seat.id}/eligibility",
            headers=self._auth(self.stu1_token),
        )
        self.assertEqual(elig.status_code, 200)
        self.assertTrue(elig.get_json()["data"]["eligibility"]["eligible"])

        # Reserve seat (TC-01)
        res = self.client.post(
            "/api/reservations",
            json={"offering_id": self.off_one_seat.id},
            headers=self._auth(self.stu1_token),
        )
        self.assertEqual(res.status_code, 201)
        reservation = res.get_json()["data"]["reservation"]
        self.assertEqual(reservation["status"], "Confirmed")
        self.assertTrue(reservation["reservation_code"].startswith("RES-"))
        self.assertEqual(reservation["offering"]["available_seats"], 0)
        self.assertEqual(AuditLog.query.filter_by(action="RESERVATION_CONFIRMED").count(), 1)

        # Duplicate active reservation rejected (TC-05)
        dup = self.client.post(
            "/api/reservations",
            json={"offering_id": self.off_one_seat.id},
            headers=self._auth(self.stu1_token),
        )
        self.assertEqual(dup.status_code, 409)
        self.assertEqual(dup.get_json()["code"], "DUPLICATE_RESERVATION")

    def test_eligibility_failures_missing_profile_prereq_semester_window_and_invalid_offering(self):
        # Missing student profile
        missing_prof = self.client.post(
            "/api/reservations",
            json={"offering_id": self.off_open_general.id},
            headers=self._auth(self.noprof_token),
        )
        self.assertEqual(missing_prof.status_code, 400)
        self.assertEqual(missing_prof.get_json()["code"], "PROFILE_INCOMPLETE")

        # Invalid offering ID -> 404
        not_found = self.client.post(
            "/api/reservations",
            json={"offering_id": 99999},
            headers=self._auth(self.stu1_token),
        )
        self.assertEqual(not_found.status_code, 404)

        # Stu2 fails BOTH min_semester (2 < 3) AND missing prerequisite CS101 (TC-02)
        ineligible = self.client.post(
            "/api/reservations",
            json={"offering_id": self.off_one_seat.id},
            headers=self._auth(self.stu2_token),
        )
        self.assertEqual(ineligible.status_code, 400)
        body = ineligible.get_json()
        self.assertEqual(body["code"], "ELIGIBILITY_FAILED")
        reasons_joined = " ".join(body["errors"]["reasons"])
        self.assertIn("Minimum semester required is 3", reasons_joined)
        self.assertIn("CS101", reasons_joined)

        # Closed registration window (TC-03)
        expired = self.client.post(
            "/api/reservations",
            json={"offering_id": self.off_expired.id},
            headers=self._auth(self.stu1_token),
        )
        self.assertEqual(expired.status_code, 400)
        self.assertEqual(expired.get_json()["code"], "ELIGIBILITY_FAILED")
        self.assertIn("Registration deadline closed", expired.get_json()["message"])

    def test_full_course_rejection(self):
        # Stu1 takes the 1 available seat
        first = self.client.post(
            "/api/reservations",
            json={"offering_id": self.off_one_seat.id},
            headers=self._auth(self.stu1_token),
        )
        self.assertEqual(first.status_code, 201)

        # Make Stu2 eligible so only capacity blocks Stu2
        self.stu2.semester = 4
        db.session.add(
            StudentCompletedCourse(
                student_id=self.stu2.id,
                course_id=self.cs101.id,
                term_completed="Fall 2026",
            )
        )
        db.session.commit()

        full_res = self.client.post(
            "/api/reservations",
            json={"offering_id": self.off_one_seat.id},
            headers=self._auth(self.stu2_token),
        )
        self.assertEqual(full_res.status_code, 409)
        self.assertEqual(full_res.get_json()["code"], "COURSE_FULL")

    def test_cancellation_seat_release_deadline_and_duplicate_cancel(self):
        created = self.client.post(
            "/api/reservations",
            json={"offering_id": self.off_one_seat.id},
            headers=self._auth(self.stu1_token),
        )
        res_id = created.get_json()["data"]["reservation"]["id"]

        # Unauthorized student cannot view or cancel another student's reservation
        self.assertEqual(
            self.client.get(f"/api/reservations/{res_id}", headers=self._auth(self.stu2_token)).status_code,
            403,
        )
        self.assertEqual(
            self.client.patch(f"/api/reservations/{res_id}/cancel", headers=self._auth(self.stu2_token)).status_code,
            403,
        )

        # Stu1 cancels (TC-06) -> releases seat
        cancelled = self.client.patch(
            f"/api/reservations/{res_id}/cancel",
            json={"reason": "Schedule conflict"},
            headers=self._auth(self.stu1_token),
        )
        self.assertEqual(cancelled.status_code, 200)
        self.assertEqual(cancelled.get_json()["data"]["reservation"]["status"], "Cancelled")
        self.assertEqual(cancelled.get_json()["data"]["reservation"]["offering"]["available_seats"], 1)

        # Duplicate cancellation blocked
        dup_cancel = self.client.patch(
            f"/api/reservations/{res_id}/cancel",
            headers=self._auth(self.stu1_token),
        )
        self.assertEqual(dup_cancel.status_code, 409)
        self.assertEqual(dup_cancel.get_json()["code"], "ALREADY_CANCELLED")

        # Cancellation deadline passed for student on off_open_general
        res2 = self.client.post(
            "/api/reservations",
            json={"offering_id": self.off_open_general.id},
            headers=self._auth(self.stu1_token),
        )
        res2_id = res2.get_json()["data"]["reservation"]["id"]
        past_deadline = self.client.patch(
            f"/api/reservations/{res2_id}/cancel",
            headers=self._auth(self.stu1_token),
        )
        self.assertEqual(past_deadline.status_code, 400)
        self.assertEqual(past_deadline.get_json()["code"], "CANCELLATION_DEADLINE_PASSED")

    def test_my_reservations_and_staff_access_controls(self):
        self.client.post(
            "/api/reservations",
            json={"offering_id": self.off_one_seat.id},
            headers=self._auth(self.stu1_token),
        )

        my_res = self.client.get("/api/reservations/my", headers=self._auth(self.stu1_token))
        self.assertEqual(my_res.status_code, 200)
        self.assertEqual(len(my_res.get_json()["data"]["items"]), 1)

        # Student cannot view all reservations
        self.assertEqual(
            self.client.get("/api/reservations", headers=self._auth(self.stu1_token)).status_code,
            403,
        )
        # Coord2 cannot access Coord1's offering reservations
        self.assertEqual(
            self.client.get(
                f"/api/offerings/{self.off_one_seat.id}/reservations",
                headers=self._auth(self.coord2_token),
            ).status_code,
            403,
        )
        # Coord1 & Admin CAN access
        self.assertEqual(
            len(
                self.client.get(
                    f"/api/offerings/{self.off_one_seat.id}/reservations",
                    headers=self._auth(self.coord1_token),
                ).get_json()["data"]["items"]
            ),
            1,
        )
        self.assertEqual(
            len(
                self.client.get("/api/reservations", headers=self._auth(self.admin_token)).get_json()["data"]["items"]
            ),
            1,
        )

    def test_transaction_rollback_on_failure(self):
        initial_count = Reservation.query.count()
        with patch("app.services.reservation_service.record_audit_log", side_effect=RuntimeError("Simulated failure")):
            with self.assertRaises(RuntimeError):
                create_reservation(self.stu1_user, {"offering_id": self.off_one_seat.id})

        self.assertEqual(Reservation.query.count(), initial_count)

    def test_staff_cannot_reserve_and_cancel_without_body_succeeds(self):
        # Admin and coordinator cannot create student reservations
        self.assertEqual(
            self.client.post(
                "/api/reservations",
                json={"offering_id": self.off_one_seat.id},
                headers=self._auth(self.admin_token),
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.post(
                "/api/reservations",
                json={"offering_id": self.off_one_seat.id},
                headers=self._auth(self.coord1_token),
            ).status_code,
            403,
        )

        created = self.client.post(
            "/api/reservations",
            json={"offering_id": self.off_one_seat.id},
            headers=self._auth(self.stu1_token),
        )
        self.assertEqual(created.status_code, 201)
        res_id = created.get_json()["data"]["reservation"]["id"]

        # Cancel with no JSON body
        cancelled = self.client.patch(
            f"/api/reservations/{res_id}/cancel",
            headers=self._auth(self.stu1_token),
        )
        self.assertEqual(cancelled.status_code, 200)
        self.assertEqual(cancelled.get_json()["data"]["reservation"]["status"], "Cancelled")


class ConcurrencyReservationTestCase(unittest.TestCase):
    """Tests simultaneous requests for the final available seat (TC-07)."""

    def setUp(self):
        fd, self.db_path = tempfile.mkstemp(suffix=".db")
        os.close(fd)
        self.app = create_app("testing", {"SQLALCHEMY_DATABASE_URI": f"sqlite:///{self.db_path}"})
        with self.app.app_context():
            db.create_all()
            u1 = User(email="race1@test.edu", full_name="Race One", role="student")
            u1.set_password("RacePass1!")
            u2 = User(email="race2@test.edu", full_name="Race Two", role="student")
            u2.set_password("RacePass1!")
            cat = Category(name="Concurrency", slug="concurrency")
            db.session.add_all([u1, u2, cat])
            db.session.flush()

            s1 = Student(user_id=u1.id, student_number="STU-RACE-1", programme="B.Tech CS", semester=4)
            s2 = Student(user_id=u2.id, student_number="STU-RACE-2", programme="B.Tech CS", semester=4)
            course = Course(
                course_code="CS450",
                title="Concurrency Lab",
                description="Transaction locking and concurrency.",
                category_id=cat.id,
                credits=3,
                instructor_name="Prof. Lock",
            )
            db.session.add_all([s1, s2, course])
            db.session.flush()

            now = utc_now()
            offering = CourseOffering(
                offering_code="CS450-S27-A",
                course_id=course.id,
                term="Spring 2027",
                section="A",
                schedule="Mon 12:00",
                mode="Online",
                location="Lab",
                capacity=1,
                eligible_programmes="ALL",
                min_semester=1,
                registration_start=now - timedelta(days=1),
                registration_end=now + timedelta(days=10),
                status="Open",
            )
            db.session.add(offering)
            db.session.commit()
            self.offering_id = offering.id

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.engine.dispose()
        if os.path.exists(self.db_path):
            os.remove(self.db_path)

    def test_two_students_concurrently_request_final_seat(self):
        client1 = self.app.test_client()
        client2 = self.app.test_client()
        tok1 = client1.post("/api/auth/login", json={"email": "race1@test.edu", "password": "RacePass1!"}).get_json()["data"]["access_token"]
        tok2 = client2.post("/api/auth/login", json={"email": "race2@test.edu", "password": "RacePass1!"}).get_json()["data"]["access_token"]

        barrier = threading.Barrier(2)

        def attempt(token: str):
            client = self.app.test_client()
            barrier.wait()
            return client.post(
                "/api/reservations",
                json={"offering_id": self.offering_id},
                headers={"Authorization": f"Bearer {token}"},
            )

        with ThreadPoolExecutor(max_workers=2) as pool:
            f1 = pool.submit(attempt, tok1)
            f2 = pool.submit(attempt, tok2)
            r1 = f1.result()
            r2 = f2.result()

        statuses = sorted([r1.status_code, r2.status_code])
        self.assertEqual(statuses, [201, 409])

        with self.app.app_context():
            confirmed_count = Reservation.query.filter_by(offering_id=self.offering_id, status="Confirmed").count()
            self.assertEqual(confirmed_count, 1)

    def test_same_student_concurrent_duplicate_requests(self):
        with self.app.app_context():
            offering = db.session.get(CourseOffering, self.offering_id)
            offering.capacity = 5
            db.session.commit()

        client1 = self.app.test_client()
        tok1 = client1.post(
            "/api/auth/login",
            json={"email": "race1@test.edu", "password": "RacePass1!"},
        ).get_json()["data"]["access_token"]

        barrier = threading.Barrier(2)

        def attempt():
            client = self.app.test_client()
            barrier.wait()
            return client.post(
                "/api/reservations",
                json={"offering_id": self.offering_id},
                headers={"Authorization": f"Bearer {tok1}"},
            )

        with ThreadPoolExecutor(max_workers=2) as pool:
            f1 = pool.submit(attempt)
            f2 = pool.submit(attempt)
            r1 = f1.result()
            r2 = f2.result()

        statuses = sorted([r1.status_code, r2.status_code])
        self.assertEqual(statuses, [201, 409])
        codes = [r.get_json().get("code") for r in (r1, r2) if r.status_code == 409]
        self.assertEqual(codes, ["DUPLICATE_RESERVATION"])

        with self.app.app_context():
            confirmed_count = Reservation.query.filter_by(offering_id=self.offering_id, status="Confirmed").count()
            self.assertEqual(confirmed_count, 1)


if __name__ == "__main__":
    unittest.main()
