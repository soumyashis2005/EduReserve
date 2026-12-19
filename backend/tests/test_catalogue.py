"""Unit and API tests for Phase 5 course catalogue and offering management APIs."""

import sys
import unittest
from datetime import datetime, timedelta
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import create_app, db
from app.models import (
    Category,
    Coordinator,
    Course,
    CourseOffering,
    Reservation,
    Student,
    User,
)


class CatalogueAndOfferingTestCase(unittest.TestCase):
    """Covers catalogue browsing, filtering, pagination, RBAC, and integrity rules."""

    def setUp(self):
        self.app = create_app("testing")
        self.ctx = self.app.app_context()
        self.ctx.push()
        db.create_all()
        self.client = self.app.test_client()

        # Users
        self.admin_user = User(email="admin@cat.edu", full_name="Admin", role="admin")
        self.admin_user.set_password("AdminPass1!")
        self.coord1_user = User(email="c1@cat.edu", full_name="Coord One", role="coordinator")
        self.coord1_user.set_password("CoordPass1!")
        self.coord2_user = User(email="c2@cat.edu", full_name="Coord Two", role="coordinator")
        self.coord2_user.set_password("CoordPass1!")
        self.student_user = User(email="stu@cat.edu", full_name="Student One", role="student")
        self.student_user.set_password("StudentPass1!")
        db.session.add_all([self.admin_user, self.coord1_user, self.coord2_user, self.student_user])
        db.session.flush()

        self.coord1 = Coordinator(user_id=self.coord1_user.id, employee_id="EMP-1", department="CS")
        self.coord2 = Coordinator(user_id=self.coord2_user.id, employee_id="EMP-2", department="AI")
        self.student = Student(user_id=self.student_user.id, student_number="STU-1", programme="B.Tech CS", semester=4)
        self.cat_cs = Category(name="Computer Science", slug="computer-science")
        self.cat_ai = Category(name="Data Science", slug="data-science")
        db.session.add_all([self.coord1, self.coord2, self.student, self.cat_cs, self.cat_ai])
        db.session.flush()

        self.cs101 = Course(
            course_code="CS101",
            title="Python Programming",
            description="Introductory programming in Python.",
            category_id=self.cat_cs.id,
            credits=4,
            instructor_name="Dr. Rivera",
            is_active=True,
        )
        self.cs201 = Course(
            course_code="CS201",
            title="Algorithms & Data Structures",
            description="Trees, graphs, and algorithm design.",
            category_id=self.cat_cs.id,
            credits=4,
            instructor_name="Prof. Vance",
            is_active=True,
        )
        self.ds301 = Course(
            course_code="DS301",
            title="Neural Networks",
            description="Deep learning fundamentals and architectures.",
            category_id=self.cat_ai.id,
            credits=3,
            instructor_name="Dr. Nair",
            is_active=True,
        )
        self.draft_course = Course(
            course_code="CS999",
            title="Unpublished Seminar",
            description="Internal draft course not yet published.",
            category_id=self.cat_cs.id,
            credits=2,
            instructor_name="Dr. Draft",
            is_active=False,
        )
        self.cs201.prerequisites.append(self.cs101)
        db.session.add_all([self.cs101, self.cs201, self.ds301, self.draft_course])
        db.session.flush()

        now = datetime(2026, 12, 16, 12, 0, 0)
        self.off_open = CourseOffering(
            offering_code="CS101-S27-A",
            course_id=self.cs101.id,
            coordinator_id=self.coord1.id,
            term="Spring 2027",
            section="A",
            schedule="Mon/Wed 09:00",
            mode="Online",
            location="Zoom 1",
            capacity=10,
            eligible_programmes="ALL",
            min_semester=1,
            registration_start=now - timedelta(days=2),
            registration_end=now + timedelta(days=20),
            status="Open",
        )
        self.off_full = CourseOffering(
            offering_code="CS201-S27-B",
            course_id=self.cs201.id,
            coordinator_id=self.coord1.id,
            term="Spring 2027",
            section="B",
            schedule="Tue/Thu 11:00",
            mode="Offline",
            location="Room 204",
            capacity=1,
            eligible_programmes="B.Tech CS",
            min_semester=2,
            registration_start=now - timedelta(days=2),
            registration_end=now + timedelta(days=20),
            status="Open",
        )
        db.session.add_all([self.off_open, self.off_full])
        db.session.flush()

        # Occupy the 1 seat in off_full
        res = Reservation(
            reservation_code="RES-SEED-01",
            student_id=self.student.id,
            offering_id=self.off_full.id,
            status="Confirmed",
            active_key=Reservation.build_active_key(self.student.id, self.off_full.id),
        )
        db.session.add(res)
        db.session.commit()

        self.admin_token = self._login("admin@cat.edu", "AdminPass1!")
        self.coord1_token = self._login("c1@cat.edu", "CoordPass1!")
        self.coord2_token = self._login("c2@cat.edu", "CoordPass1!")
        self.student_token = self._login("stu@cat.edu", "StudentPass1!")

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.ctx.pop()

    def _login(self, email: str, password: str) -> str:
        res = self.client.post("/api/auth/login", json={"email": email, "password": password})
        return res.get_json()["data"]["access_token"]

    def _auth(self, token: str) -> dict:
        return {"Authorization": f"Bearer {token}"}

    def test_public_catalogue_search_filter_pagination_and_details(self):
        cats = self.client.get("/api/categories")
        self.assertEqual(cats.status_code, 200)
        self.assertEqual(len(cats.get_json()["data"]["items"]), 2)

        # Public sees 3 published courses (not draft_course)
        res = self.client.get("/api/courses?page=1&per_page=2")
        self.assertEqual(res.status_code, 200)
        body = res.get_json()
        self.assertEqual(len(body["data"]["items"]), 2)
        self.assertEqual(body["meta"]["total"], 3)
        self.assertEqual(body["meta"]["total_pages"], 2)

        # Search by code & filter by category/credits
        search_res = self.client.get("/api/courses?search=CS201")
        self.assertEqual(len(search_res.get_json()["data"]["items"]), 1)
        self.assertEqual(search_res.get_json()["data"]["items"][0]["prerequisites"][0]["course_code"], "CS101")

        filter_res = self.client.get(f"/api/courses?category_id={self.cat_ai.id}&credits=3")
        self.assertEqual(len(filter_res.get_json()["data"]["items"]), 1)
        self.assertEqual(filter_res.get_json()["data"]["items"][0]["course_code"], "DS301")

        # Unpublished course hidden from public, visible to staff
        self.assertEqual(self.client.get(f"/api/courses/{self.draft_course.id}").status_code, 404)
        staff_detail = self.client.get(
            f"/api/courses/{self.draft_course.id}",
            headers=self._auth(self.admin_token),
        )
        self.assertEqual(staff_detail.status_code, 200)
        self.assertEqual(self.client.get("/api/courses/99999").status_code, 404)

    def test_offerings_listing_filters_and_seat_counts(self):
        all_res = self.client.get("/api/offerings")
        self.assertEqual(all_res.status_code, 200)
        self.assertEqual(len(all_res.get_json()["data"]["items"]), 2)

        avail_res = self.client.get("/api/offerings?available_only=true&term=Spring&section=A")
        items = avail_res.get_json()["data"]["items"]
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["offering_code"], "CS101-S27-A")
        self.assertEqual(items[0]["available_seats"], 10)

        full_detail = self.client.get(f"/api/offerings/{self.off_full.id}").get_json()["data"]["offering"]
        self.assertEqual(full_detail["confirmed_count"], 1)
        self.assertEqual(full_detail["available_seats"], 0)
        self.assertEqual(full_detail["waitlisted_count"], 0)
        self.assertEqual(self.client.get("/api/offerings/99999").status_code, 404)

    def test_course_admin_crud_publish_unpublish_and_integrity_guards(self):
        new_payload = {
            "course_code": "SEC101",
            "title": "Security Basics",
            "description": "Introduction to web and network security.",
            "category_id": self.cat_cs.id,
            "credits": 3,
            "instructor_name": "Dr. Cole",
            "prerequisite_ids": [self.cs101.id],
        }
        # Student forbidden
        self.assertEqual(
            self.client.post("/api/courses", json=new_payload, headers=self._auth(self.student_token)).status_code,
            403,
        )
        # Coordinator forbidden from creating/deleting courses
        self.assertEqual(
            self.client.post("/api/courses", json=new_payload, headers=self._auth(self.coord1_token)).status_code,
            403,
        )

        # Admin creates course
        created = self.client.post("/api/courses", json=new_payload, headers=self._auth(self.admin_token))
        self.assertEqual(created.status_code, 201)
        new_id = created.get_json()["data"]["course"]["id"]

        # Unpublish & publish
        self.assertEqual(
            self.client.patch(f"/api/courses/{new_id}/unpublish", headers=self._auth(self.admin_token)).get_json()["data"]["course"]["is_active"],
            False,
        )
        self.assertEqual(
            self.client.patch(f"/api/courses/{new_id}/publish", headers=self._auth(self.admin_token)).get_json()["data"]["course"]["is_active"],
            True,
        )

        # Circular prerequisite cycle rejected (CS101 <- CS201 already, so CS101 requiring CS201 forms cycle)
        cycle = self.client.put(
            f"/api/courses/{self.cs101.id}",
            json={"prerequisite_ids": [self.cs201.id]},
            headers=self._auth(self.admin_token),
        )
        self.assertEqual(cycle.status_code, 400)

        # Cannot delete CS201 because its offering has a reservation; cannot delete CS101 because it's a prerequisite
        self.assertEqual(
            self.client.delete(f"/api/courses/{self.cs201.id}", headers=self._auth(self.admin_token)).status_code,
            409,
        )
        self.assertEqual(
            self.client.delete(f"/api/courses/{self.cs101.id}", headers=self._auth(self.admin_token)).status_code,
            409,
        )

        # Can delete unused SEC101
        self.assertEqual(
            self.client.delete(f"/api/courses/{new_id}", headers=self._auth(self.admin_token)).status_code,
            200,
        )

    def test_offering_crud_rbac_validation_and_deletion_guard(self):
        payload = {
            "course_id": self.ds301.id,
            "term": "Spring 2027",
            "section": "A",
            "schedule": "Fri 10:00 - 12:00",
            "mode": "Online",
            "location": "AI Virtual Room",
            "capacity": 20,
            "eligible_programmes": "B.Tech CS,B.Sc Data Science",
            "min_semester": 3,
            "registration_start": "2026-12-01T00:00:00",
            "registration_end": "2027-02-28T23:59:59",
        }
        # Student forbidden
        self.assertEqual(
            self.client.post("/api/offerings", json=payload, headers=self._auth(self.student_token)).status_code,
            403,
        )

        # Coord1 creates offering
        res = self.client.post("/api/offerings", json=payload, headers=self._auth(self.coord1_token))
        self.assertEqual(res.status_code, 201)
        off_id = res.get_json()["data"]["offering"]["id"]

        # Duplicate course+term+section rejected
        dup = self.client.post("/api/offerings", json=payload, headers=self._auth(self.coord1_token))
        self.assertEqual(dup.status_code, 409)

        # Invalid capacity and dates rejected
        bad = self.client.post(
            "/api/offerings",
            json={
                **payload,
                "section": "Z",
                "capacity": 0,
                "registration_start": "2027-03-01T00:00:00",
                "registration_end": "2027-02-01T00:00:00",
            },
            headers=self._auth(self.coord1_token),
        )
        self.assertEqual(bad.status_code, 400)

        # Coord2 cannot edit Coord1's offering
        forbidden_edit = self.client.patch(
            f"/api/offerings/{off_id}",
            json={"capacity": 25},
            headers=self._auth(self.coord2_token),
        )
        self.assertEqual(forbidden_edit.status_code, 403)

        # Coord1 can update own offering
        ok_edit = self.client.patch(
            f"/api/offerings/{off_id}",
            json={"capacity": 25, "min_semester": 4},
            headers=self._auth(self.coord1_token),
        )
        self.assertEqual(ok_edit.status_code, 200)
        self.assertEqual(ok_edit.get_json()["data"]["offering"]["capacity"], 25)

        # Cannot delete off_full (has reservation), can delete newly created offering
        self.assertEqual(
            self.client.delete(f"/api/offerings/{self.off_full.id}", headers=self._auth(self.admin_token)).status_code,
            409,
        )
        self.assertEqual(
            self.client.delete(f"/api/offerings/{off_id}", headers=self._auth(self.coord1_token)).status_code,
            200,
        )


if __name__ == "__main__":
    unittest.main()
