"""Unit and API tests for Phase 11 administrator APIs and RBAC."""

import sys
import unittest
from datetime import timedelta
from pathlib import Path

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
    User,
)
from app.models.base import utc_now


class AdminApiTestCase(unittest.TestCase):
    """Covers admin dashboard, user/role management, categories, audit logs, reports, and RBAC."""

    def setUp(self):
        self.app = create_app("testing")
        self.ctx = self.app.app_context()
        self.ctx.push()
        db.create_all()
        self.client = self.app.test_client()

        self.admin = User(email="admin@adm.edu", full_name="Main Admin", role="admin", is_active=True)
        self.admin.set_password("AdminPass1!")
        self.coord_user = User(email="coord@adm.edu", full_name="Coord User", role="coordinator", is_active=True)
        self.coord_user.set_password("CoordPass1!")
        self.stu_user = User(email="stu@adm.edu", full_name="Student User", role="student", is_active=True)
        self.stu_user.set_password("StudentPass1!")
        db.session.add_all([self.admin, self.coord_user, self.stu_user])
        db.session.flush()

        self.coord = Coordinator(user_id=self.coord_user.id, employee_id="EMP-A1", department="CS")
        self.stu = Student(user_id=self.stu_user.id, student_number="STU-A1", programme="B.Tech CS", semester=4)
        self.cat_cs = Category(name="Computer Science", slug="computer-science", description="Core CS")
        self.cat_empty = Category(name="Empty Category", slug="empty-category", description="Unused")
        db.session.add_all([self.coord, self.stu, self.cat_cs, self.cat_empty])
        db.session.flush()

        self.course = Course(
            course_code="CS101",
            title="Intro Python",
            description="Foundational programming course.",
            category_id=self.cat_cs.id,
            credits=4,
            instructor_name="Dr. Rivera",
            is_active=True,
        )
        db.session.add(self.course)
        db.session.flush()

        now = utc_now()
        self.offering = CourseOffering(
            offering_code="CS101-S27-A",
            course_id=self.course.id,
            coordinator_id=self.coord.id,
            term="Spring 2027",
            section="A",
            schedule="Mon/Wed 10:00",
            mode="Online",
            location="Zoom",
            capacity=5,
            eligible_programmes="ALL",
            min_semester=1,
            registration_start=now - timedelta(days=2),
            registration_end=now + timedelta(days=20),
            status="Open",
        )
        db.session.add(self.offering)
        db.session.flush()

        self.reservation = Reservation(
            reservation_code="RES-ADM-001",
            student_id=self.stu.id,
            offering_id=self.offering.id,
            status="Confirmed",
            active_key=Reservation.build_active_key(self.stu.id, self.offering.id),
        )
        db.session.add(self.reservation)
        db.session.add(
            AuditLog(
                actor_user_id=self.admin.id,
                action="SYSTEM_INIT",
                entity_type="system",
                details="Seeded admin test environment.",
            )
        )
        db.session.commit()

        self.admin_token = self._login("admin@adm.edu", "AdminPass1!")
        self.coord_token = self._login("coord@adm.edu", "CoordPass1!")
        self.stu_token = self._login("stu@adm.edu", "StudentPass1!")

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.ctx.pop()

    def _login(self, email: str, password: str) -> str:
        return self.client.post("/api/auth/login", json={"email": email, "password": password}).get_json()["data"]["access_token"]

    def _auth(self, token: str) -> dict:
        return {"Authorization": f"Bearer {token}"}

    def test_admin_endpoints_reject_students_and_coordinators(self):
        protected = [
            ("GET", "/api/admin/dashboard"),
            ("GET", "/api/admin/users"),
            ("PATCH", f"/api/admin/users/{self.stu_user.id}/status"),
            ("PATCH", f"/api/admin/users/{self.coord_user.id}/role"),
            ("POST", "/api/admin/categories"),
            ("GET", "/api/admin/audit-logs"),
            ("GET", "/api/admin/reports"),
        ]
        for method, path in protected:
            for tok in (self.stu_token, self.coord_token):
                res = self.client.open(path, method=method, headers=self._auth(tok), json={})
                self.assertEqual(res.status_code, 403, f"Expected 403 for {method} {path}")

    def test_admin_dashboard_and_reports_aggregation(self):
        dash = self.client.get("/api/admin/dashboard", headers=self._auth(self.admin_token))
        self.assertEqual(dash.status_code, 200)
        metrics = dash.get_json()["data"]["metrics"]
        self.assertEqual(metrics["total_users"], 3)
        self.assertEqual(metrics["total_students"], 1)
        self.assertEqual(metrics["total_coordinators"], 1)
        self.assertEqual(metrics["confirmed_reservations"], 1)
        self.assertEqual(metrics["total_capacity"], 5)
        self.assertEqual(metrics["seat_utilization_pct"], 20.0)

        rep = self.client.get("/api/admin/reports?term=Spring", headers=self._auth(self.admin_token))
        self.assertEqual(rep.status_code, 200)
        rep_data = rep.get_json()["data"]
        self.assertEqual(len(rep_data["course_reports"]), 1)
        self.assertEqual(len(rep_data["offering_reports"]), 1)
        self.assertEqual(rep_data["summary"]["total_confirmed"], 1)

    def test_user_listing_status_toggle_role_management_and_safety_guards(self):
        users_res = self.client.get("/api/admin/users?role=student&search=STU-A1", headers=self._auth(self.admin_token))
        self.assertEqual(users_res.status_code, 200)
        self.assertEqual(len(users_res.get_json()["data"]["items"]), 1)

        # Cannot deactivate self
        self_deact = self.client.patch(
            f"/api/admin/users/{self.admin.id}/status",
            json={"is_active": False},
            headers=self._auth(self.admin_token),
        )
        self.assertEqual(self_deact.status_code, 409)

        # Deactivate & reactivate student
        deact = self.client.patch(
            f"/api/admin/users/{self.stu_user.id}/status",
            json={"is_active": False},
            headers=self._auth(self.admin_token),
        )
        self.assertEqual(deact.status_code, 200)
        self.assertFalse(deact.get_json()["data"]["user"]["is_active"])

        react = self.client.patch(
            f"/api/admin/users/{self.stu_user.id}/status",
            json={"is_active": True},
            headers=self._auth(self.admin_token),
        )
        self.assertEqual(react.status_code, 200)
        self.assertTrue(react.get_json()["data"]["user"]["is_active"])

        # Cannot convert student role to staff or modify own role
        self.assertEqual(
            self.client.patch(
                f"/api/admin/users/{self.stu_user.id}/role",
                json={"role": "coordinator"},
                headers=self._auth(self.admin_token),
            ).status_code,
            409,
        )
        self.assertEqual(
            self.client.patch(
                f"/api/admin/users/{self.admin.id}/role",
                json={"role": "coordinator"},
                headers=self._auth(self.admin_token),
            ).status_code,
            409,
        )

        # Promote coordinator to admin and back
        promoted = self.client.patch(
            f"/api/admin/users/{self.coord_user.id}/role",
            json={"role": "admin"},
            headers=self._auth(self.admin_token),
        )
        self.assertEqual(promoted.status_code, 200)
        self.assertEqual(promoted.get_json()["data"]["user"]["role"], "admin")

    def test_category_crud_and_integrity_protection(self):
        # Create category
        created = self.client.post(
            "/api/admin/categories",
            json={"name": "Quantum Computing", "description": "Qubits and quantum algorithms."},
            headers=self._auth(self.admin_token),
        )
        self.assertEqual(created.status_code, 201)
        cat_id = created.get_json()["data"]["category"]["id"]
        self.assertEqual(created.get_json()["data"]["category"]["slug"], "quantum-computing")

        # Duplicate name blocked
        dup = self.client.post(
            "/api/admin/categories",
            json={"name": "Quantum Computing"},
            headers=self._auth(self.admin_token),
        )
        self.assertEqual(dup.status_code, 409)

        # Update category
        upd = self.client.put(
            f"/api/admin/categories/{cat_id}",
            json={"name": "Quantum Engineering", "description": "Updated description."},
            headers=self._auth(self.admin_token),
        )
        self.assertEqual(upd.status_code, 200)
        self.assertEqual(upd.get_json()["data"]["category"]["name"], "Quantum Engineering")

        # Cannot delete category with courses
        blocked = self.client.delete(
            f"/api/admin/categories/{self.cat_cs.id}",
            headers=self._auth(self.admin_token),
        )
        self.assertEqual(blocked.status_code, 409)

        # Can delete unused category
        ok = self.client.delete(
            f"/api/admin/categories/{cat_id}",
            headers=self._auth(self.admin_token),
        )
        self.assertEqual(ok.status_code, 200)

    def test_audit_logs_readonly_and_filtering_and_reservation_term_filter(self):
        logs = self.client.get(
            "/api/admin/audit-logs?action=SYSTEM_INIT&entity_type=system",
            headers=self._auth(self.admin_token),
        )
        self.assertEqual(logs.status_code, 200)
        self.assertEqual(len(logs.get_json()["data"]["items"]), 1)

        # Audit logs have no write/delete endpoints
        self.assertEqual(
            self.client.delete("/api/admin/audit-logs", headers=self._auth(self.admin_token)).status_code,
            405,
        )

        # Term filter on reservations
        res_spring = self.client.get("/api/reservations?term=Spring", headers=self._auth(self.admin_token))
        self.assertEqual(len(res_spring.get_json()["data"]["items"]), 1)
        res_fall = self.client.get("/api/reservations?term=Fall", headers=self._auth(self.admin_token))
        self.assertEqual(len(res_fall.get_json()["data"]["items"]), 0)


if __name__ == "__main__":
    unittest.main()
