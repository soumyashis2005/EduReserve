"""Phase 13 comprehensive security, IDOR, validation, TC-01..TC-08, and concurrency tests."""

import os
import sys
import tempfile
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from pathlib import Path

from flask_jwt_extended import create_access_token

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import create_app, db
from app.models import (
    Category,
    Coordinator,
    Course,
    CourseOffering,
    Notification,
    Reservation,
    Student,
    StudentCompletedCourse,
    User,
)
from app.models.base import utc_now
from app.services.eligibility_service import evaluate_student_eligibility
from app.utils.token_blocklist import clear_revoked_tokens


class SecurityAndTestCasesTestCase(unittest.TestCase):
    """Covers security hardening, IDOR checks, SQLi safety, and TC-01 through TC-07."""

    def setUp(self):
        clear_revoked_tokens()
        self.app = create_app("testing")
        self.ctx = self.app.app_context()
        self.ctx.push()
        db.create_all()
        self.client = self.app.test_client()

        self.admin = User(email="admin@sec.edu", full_name="Sec Admin", role="admin", is_active=True)
        self.admin.set_password("AdminPass1!")

        self.coord1_user = User(email="coord1@sec.edu", full_name="Coord One", role="coordinator", is_active=True)
        self.coord1_user.set_password("CoordPass1!")
        self.coord2_user = User(email="coord2@sec.edu", full_name="Coord Two", role="coordinator", is_active=True)
        self.coord2_user.set_password("CoordPass1!")

        self.stu1_user = User(email="stu1@sec.edu", full_name="Student One", role="student", is_active=True)
        self.stu1_user.set_password("StudentPass1!")
        self.stu2_user = User(email="stu2@sec.edu", full_name="Student Two", role="student", is_active=True)
        self.stu2_user.set_password("StudentPass1!")
        self.stu3_user = User(email="stu3@sec.edu", full_name="Student Three", role="student", is_active=True)
        self.stu3_user.set_password("StudentPass1!")

        db.session.add_all([
            self.admin,
            self.coord1_user,
            self.coord2_user,
            self.stu1_user,
            self.stu2_user,
            self.stu3_user,
        ])
        db.session.flush()

        self.coord1 = Coordinator(user_id=self.coord1_user.id, employee_id="EMP-S1", department="CS")
        self.coord2 = Coordinator(user_id=self.coord2_user.id, employee_id="EMP-S2", department="AI")
        self.stu1 = Student(user_id=self.stu1_user.id, student_number="STU-S1", programme="B.Tech CS", semester=4)
        self.stu2 = Student(user_id=self.stu2_user.id, student_number="STU-S2", programme="B.Tech CS", semester=4)
        self.stu3 = Student(user_id=self.stu3_user.id, student_number="STU-S3", programme="B.Tech CS", semester=4)
        self.category = Category(name="Computer Science", slug="computer-science")
        db.session.add_all([self.coord1, self.coord2, self.stu1, self.stu2, self.stu3, self.category])
        db.session.flush()

        self.prereq_course = Course(
            course_code="CS101",
            title="Python Basics",
            description="Introductory Python programming.",
            category_id=self.category.id,
            credits=4,
            instructor_name="Dr. Ada",
            is_active=True,
        )
        self.target_course = Course(
            course_code="CS301",
            title="Database Systems",
            description="Relational design, ACID transactions, and indexing.",
            category_id=self.category.id,
            credits=4,
            instructor_name="Prof. Vance",
            is_active=True,
        )
        self.target_course.prerequisites = [self.prereq_course]

        self.draft_course = Course(
            course_code="CS999",
            title="Unpublished Draft Course",
            description="Internal draft curriculum not yet published.",
            category_id=self.category.id,
            credits=3,
            instructor_name="Dr. Hidden",
            is_active=False,
        )
        db.session.add_all([self.prereq_course, self.target_course, self.draft_course])
        db.session.flush()

        # Stu1 and Stu3 completed CS101; Stu2 did NOT
        db.session.add_all([
            StudentCompletedCourse(
                student_id=self.stu1.id,
                course_id=self.prereq_course.id,
                term_completed="Fall 2026",
                grade="A",
            ),
            StudentCompletedCourse(
                student_id=self.stu3.id,
                course_id=self.prereq_course.id,
                term_completed="Fall 2026",
                grade="B+",
            ),
        ])

        now = utc_now()
        self.offering_c1 = CourseOffering(
            offering_code="CS301-S27-A",
            course_id=self.target_course.id,
            coordinator_id=self.coord1.id,
            term="Spring 2027",
            section="A",
            schedule="Mon/Wed 10:00",
            mode="Online",
            location="Room 101",
            capacity=1,
            eligible_programmes="ALL",
            min_semester=2,
            registration_start=now - timedelta(days=1),
            registration_end=now + timedelta(days=14),
            waitlist_enabled=True,
            status="Open",
        )
        self.offering_c2 = CourseOffering(
            offering_code="CS101-S27-B",
            course_id=self.prereq_course.id,
            coordinator_id=self.coord2.id,
            term="Spring 2027",
            section="B",
            schedule="Tue/Thu 11:00",
            mode="Offline",
            location="Hall B",
            capacity=5,
            eligible_programmes="ALL",
            min_semester=1,
            registration_start=now - timedelta(days=1),
            registration_end=now + timedelta(days=14),
            waitlist_enabled=True,
            status="Open",
        )
        self.draft_offering = CourseOffering(
            offering_code="CS999-S27-A",
            course_id=self.draft_course.id,
            coordinator_id=self.coord1.id,
            term="Spring 2027",
            section="A",
            schedule="Fri 09:00",
            mode="Online",
            location="Hidden Room",
            capacity=10,
            eligible_programmes="ALL",
            min_semester=1,
            registration_start=now - timedelta(days=1),
            registration_end=now + timedelta(days=14),
            waitlist_enabled=True,
            status="Open",
        )
        db.session.add_all([self.offering_c1, self.offering_c2, self.draft_offering])
        db.session.commit()

        self.admin_token = self._login("admin@sec.edu", "AdminPass1!")
        self.coord1_token = self._login("coord1@sec.edu", "CoordPass1!")
        self.coord2_token = self._login("coord2@sec.edu", "CoordPass1!")
        self.stu1_token = self._login("stu1@sec.edu", "StudentPass1!")
        self.stu2_token = self._login("stu2@sec.edu", "StudentPass1!")
        self.stu3_token = self._login("stu3@sec.edu", "StudentPass1!")

    def tearDown(self):
        clear_revoked_tokens()
        db.session.remove()
        db.drop_all()
        self.ctx.pop()

    def _login(self, email: str, password: str) -> str:
        res = self.client.post("/api/auth/login", json={"email": email, "password": password})
        return res.get_json()["data"]["access_token"]

    def _auth(self, token: str) -> dict:
        return {"Authorization": f"Bearer {token}"}

    def test_tc01_tc02_registration_login_invalid_and_jwt_revocation(self):
        # TC-01: Register & login student safely
        reg = self.client.post(
            "/api/auth/register",
            json={
                "full_name": "TC01 Student",
                "email": "tc01@sec.edu",
                "password": "Password123!",
                "programme": "B.Tech CS",
                "semester": 3,
            },
        )
        self.assertEqual(reg.status_code, 201)
        token = reg.get_json()["data"]["access_token"]
        self.assertNotIn("password_hash", reg.get_json()["data"]["user"])

        # TC-02: Invalid login rejected without leaking details
        bad = self.client.post("/api/auth/login", json={"email": "tc01@sec.edu", "password": "WrongPassword1!"})
        self.assertEqual(bad.status_code, 401)
        self.assertFalse(bad.get_json()["success"])

        # Logout invalidates JWT token on subsequent protected requests
        self.assertEqual(self.client.post("/api/auth/logout", headers=self._auth(token)).status_code, 200)
        revoked = self.client.get("/api/auth/me", headers=self._auth(token))
        self.assertEqual(revoked.status_code, 401)
        self.assertEqual(revoked.get_json()["code"], "REVOKED_TOKEN")

        # Expired token is rejected
        expired_tok = create_access_token(identity=str(self.stu1_user.id), expires_delta=timedelta(seconds=-5))
        expired = self.client.get("/api/auth/me", headers=self._auth(expired_tok))
        self.assertEqual(expired.status_code, 401)
        self.assertEqual(expired.get_json()["code"], "TOKEN_EXPIRED")

    def test_tc03_cross_role_and_idor_protections(self):
        # Stu1 reserves offering_c1
        r1 = self.client.post(
            "/api/reservations",
            json={"offering_id": self.offering_c1.id},
            headers=self._auth(self.stu1_token),
        )
        self.assertEqual(r1.status_code, 201)
        res_id = r1.get_json()["data"]["reservation"]["id"]

        # Stu3 joins waitlist on offering_c1
        w3 = self.client.post(
            "/api/waitlist",
            json={"offering_id": self.offering_c1.id},
            headers=self._auth(self.stu3_token),
        )
        self.assertEqual(w3.status_code, 201)
        wl3_id = w3.get_json()["data"]["waitlist_entry"]["id"]

        # IDOR: Stu2 cannot view or cancel Stu1's reservation or remove Stu3's waitlist entry
        self.assertEqual(self.client.get(f"/api/reservations/{res_id}", headers=self._auth(self.stu2_token)).status_code, 403)
        self.assertEqual(self.client.patch(f"/api/reservations/{res_id}/cancel", headers=self._auth(self.stu2_token)).status_code, 403)
        self.assertEqual(self.client.delete(f"/api/waitlist/{wl3_id}", headers=self._auth(self.stu2_token)).status_code, 403)

        # IDOR: Stu2 cannot read Stu1's notifications
        n1 = self.client.get("/api/notifications", headers=self._auth(self.stu1_token)).get_json()["data"]["items"][0]["id"]
        self.assertEqual(self.client.patch(f"/api/notifications/{n1}/read", headers=self._auth(self.stu2_token)).status_code, 403)

        # Cross-coordinator IDOR: Coord2 cannot edit offering_c1, inspect its waitlist, or cancel its reservation
        self.assertEqual(
            self.client.put(f"/api/offerings/{self.offering_c1.id}", json={"capacity": 99}, headers=self._auth(self.coord2_token)).status_code,
            403,
        )
        self.assertEqual(
            self.client.get(f"/api/waitlist/offering/{self.offering_c1.id}", headers=self._auth(self.coord2_token)).status_code,
            403,
        )
        self.assertEqual(
            self.client.patch(f"/api/reservations/{res_id}/cancel", headers=self._auth(self.coord2_token)).status_code,
            403,
        )

        # Student & Coordinator cannot access Admin endpoints
        for tok in (self.stu1_token, self.coord1_token):
            self.assertEqual(self.client.get("/api/admin/dashboard", headers=self._auth(tok)).status_code, 403)
            self.assertEqual(self.client.get("/api/admin/users", headers=self._auth(tok)).status_code, 403)
            self.assertEqual(self.client.get("/api/admin/audit-logs", headers=self._auth(tok)).status_code, 403)

    def test_tc04_tc05_tc06_tc07_eligibility_capacity_and_fifo_promotion(self):
        # TC-04: White-box & API prerequisite failure for Stu2
        elig = evaluate_student_eligibility(self.stu2_user, self.offering_c1)
        self.assertFalse(elig["eligible"])
        self.assertFalse(elig["checks"]["prerequisites_met"])

        prereq_fail = self.client.post(
            "/api/reservations",
            json={"offering_id": self.offering_c1.id},
            headers=self._auth(self.stu2_token),
        )
        self.assertEqual(prereq_fail.status_code, 400)
        self.assertEqual(prereq_fail.get_json()["code"], "ELIGIBILITY_FAILED")

        # TC-05: Duplicate reservation rejected
        ok = self.client.post(
            "/api/reservations",
            json={"offering_id": self.offering_c1.id},
            headers=self._auth(self.stu1_token),
        )
        self.assertEqual(ok.status_code, 201)
        res1_id = ok.get_json()["data"]["reservation"]["id"]

        dup = self.client.post(
            "/api/reservations",
            json={"offering_id": self.offering_c1.id},
            headers=self._auth(self.stu1_token),
        )
        self.assertEqual(dup.status_code, 409)
        self.assertEqual(dup.get_json()["code"], "DUPLICATE_RESERVATION")

        # TC-06: Capacity limit blocks direct confirmation & allows waitlist join
        full = self.client.post(
            "/api/reservations",
            json={"offering_id": self.offering_c1.id},
            headers=self._auth(self.stu3_token),
        )
        self.assertEqual(full.status_code, 409)
        self.assertEqual(full.get_json()["code"], "COURSE_FULL")

        wl_join = self.client.post(
            "/api/waitlist",
            json={"offering_id": self.offering_c1.id},
            headers=self._auth(self.stu3_token),
        )
        self.assertEqual(wl_join.status_code, 201)
        self.assertEqual(wl_join.get_json()["data"]["waitlist_entry"]["queue_position"], 1)

        # TC-07: Cancellation releases seat and promotes Stu3
        cancel = self.client.patch(f"/api/reservations/{res1_id}/cancel", headers=self._auth(self.stu1_token))
        self.assertEqual(cancel.status_code, 200)
        self.assertEqual(cancel.get_json()["data"]["reservation"]["promoted_reservation_code"][:4], "RES-")
        stu3_res = self.client.get("/api/reservations/my", headers=self._auth(self.stu3_token)).get_json()["data"]["items"][0]
        self.assertEqual(stu3_res["status"], "Confirmed")
        self.assertEqual(self.offering_c1.confirmed_count(), 1)

    def test_security_sqli_unsafe_image_url_unpublished_offering_and_no_secret_leakage(self):
        # SQLi payloads in search inputs must not fail or expose errors
        sqli = "' OR '1'='1; DROP TABLE courses;--"
        for path, headers in [
            (f"/api/courses?search={sqli}", {}),
            (f"/api/offerings?search={sqli}", {}),
            (f"/api/admin/users?search={sqli}", self._auth(self.admin_token)),
        ]:
            resp = self.client.get(path, headers=headers)
            self.assertEqual(resp.status_code, 200)
            self.assertEqual(Course.query.count(), 3)

        # Unsafe javascript: URL rejected for image_url
        bad_course = self.client.post(
            "/api/courses",
            json={
                "course_code": "XSS101",
                "title": "XSS Check Course",
                "description": "Testing strict URL validation on course images.",
                "category_id": self.category.id,
                "credits": 3,
                "instructor_name": "Dr. Safe",
                "image_url": "javascript:alert(1)",
            },
            headers=self._auth(self.admin_token),
        )
        self.assertEqual(bad_course.status_code, 400)
        self.assertIn("image_url", bad_course.get_json()["errors"])

        # Unpublished course offering hidden from public & students (404), visible to staff (200)
        self.assertEqual(self.client.get(f"/api/offerings/{self.draft_offering.id}").status_code, 404)
        self.assertEqual(
            self.client.get(f"/api/offerings/{self.draft_offering.id}", headers=self._auth(self.stu1_token)).status_code,
            404,
        )
        self.assertEqual(
            self.client.get(f"/api/offerings/{self.draft_offering.id}", headers=self._auth(self.admin_token)).status_code,
            200,
        )

        # Sensitive data never leaked in /api/admin/users or /api/auth/me
        users_resp = self.client.get("/api/admin/users", headers=self._auth(self.admin_token)).get_data(as_text=True)
        self.assertNotIn("password_hash", users_resp)
        self.assertNotIn("JWT_SECRET_KEY", users_resp)


class ConcurrencyTC08TestCase(unittest.TestCase):
    """TC-08: Three-way concurrent final-seat booking must confirm exactly one student."""

    def setUp(self):
        clear_revoked_tokens()
        fd, self.db_path = tempfile.mkstemp(prefix="ocr_p13_race_", suffix=".db")
        os.close(fd)
        self.app = create_app(
            "testing",
            config_overrides={
                "SQLALCHEMY_DATABASE_URI": f"sqlite:///{self.db_path}",
                "SQLALCHEMY_ENGINE_OPTIONS": {"connect_args": {"check_same_thread": False, "timeout": 30}},
            },
        )
        with self.app.app_context():
            db.create_all()
            cat = Category(name="CS", slug="cs")
            db.session.add(cat)
            db.session.flush()

            tokens_emails = []
            for idx in range(1, 4):
                u = User(email=f"race{idx}@sec.edu", full_name=f"Race {idx}", role="student")
                u.set_password("RacePass1!")
                db.session.add(u)
                db.session.flush()
                db.session.add(Student(user_id=u.id, student_number=f"STU-P13-{idx}", programme="B.Tech CS", semester=4))
                tokens_emails.append(u.email)

            course = Course(
                course_code="CS499",
                title="Concurrency Seminar",
                description="Final seat contention test course.",
                category_id=cat.id,
                credits=3,
                instructor_name="Prof. Lock",
                is_active=True,
            )
            db.session.add(course)
            db.session.flush()

            now = utc_now()
            offering = CourseOffering(
                offering_code="CS499-S27-A",
                course_id=course.id,
                term="Spring 2027",
                section="A",
                schedule="Fri 10:00",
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
            self.emails = tokens_emails

    def tearDown(self):
        clear_revoked_tokens()
        with self.app.app_context():
            db.session.remove()
            db.engine.dispose()
        if os.path.exists(self.db_path):
            os.remove(self.db_path)

    def test_tc08_three_students_concurrent_final_seat(self):
        tokens = []
        for email in self.emails:
            c = self.app.test_client()
            tok = c.post("/api/auth/login", json={"email": email, "password": "RacePass1!"}).get_json()["data"]["access_token"]
            tokens.append(tok)

        barrier = threading.Barrier(3)

        def book(tok: str):
            c = self.app.test_client()
            barrier.wait()
            return c.post("/api/reservations", json={"offering_id": self.offering_id}, headers={"Authorization": f"Bearer {tok}"})

        with ThreadPoolExecutor(max_workers=3) as pool:
            responses = [f.result() for f in [pool.submit(book, t) for t in tokens]]

        statuses = sorted(r.status_code for r in responses)
        self.assertEqual(statuses, [201, 409, 409])
        with self.app.app_context():
            self.assertEqual(Reservation.query.filter_by(offering_id=self.offering_id, status="Confirmed").count(), 1)


if __name__ == "__main__":
    unittest.main()
