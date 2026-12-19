"""Unit and API tests for Phase 4 authentication, JWT, RBAC, and profile endpoints."""

import sys
import unittest
from datetime import timedelta
from pathlib import Path

from flask_jwt_extended import create_access_token

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import create_app, db
from app.models import AuditLog, Coordinator, Student, User
from app.utils.token_blocklist import clear_revoked_tokens


class AuthAndProfileTestCase(unittest.TestCase):
    """Covers registration, login, JWT errors, RBAC, and profile APIs."""

    def setUp(self):
        clear_revoked_tokens()
        self.app = create_app("testing")
        self.ctx = self.app.app_context()
        self.ctx.push()
        db.create_all()
        self.client = self.app.test_client()

        # Seed one admin and one coordinator for multi-role tests
        self.admin = User(email="admin@test.edu", full_name="Admin User", role="admin", is_active=True)
        self.admin.set_password("AdminPass1!")
        self.coord_user = User(email="coord@test.edu", full_name="Coord User", role="coordinator", is_active=True)
        self.coord_user.set_password("CoordPass1!")
        db.session.add_all([self.admin, self.coord_user])
        db.session.flush()

        self.coordinator = Coordinator(
            user_id=self.coord_user.id,
            employee_id="EMP-9001",
            department="Computer Science",
            designation="Lead Coordinator",
        )
        db.session.add(self.coordinator)
        db.session.commit()

    def tearDown(self):
        clear_revoked_tokens()
        db.session.remove()
        db.drop_all()
        self.ctx.pop()

    def _register_student(self, **overrides):
        payload = {
            "full_name": "Neha Verma",
            "email": "neha.verma@student.edu",
            "password": "Password123!",
            "programme": "B.Tech CS",
            "semester": 3,
            "phone": "+91-9876500001",
        }
        payload.update(overrides)
        return self.client.post("/api/auth/register", json=payload)

    def _login(self, email: str, password: str):
        return self.client.post("/api/auth/login", json={"email": email, "password": password})

    def test_student_registration_success_and_safe_payload(self):
        res = self._register_student()
        self.assertEqual(res.status_code, 201)
        body = res.get_json()
        self.assertTrue(body["success"])
        self.assertIn("access_token", body["data"])
        user = body["data"]["user"]
        self.assertEqual(user["role"], "student")
        self.assertNotIn("password_hash", user)
        self.assertEqual(user["student"]["programme"], "B.Tech CS")
        self.assertTrue(user["student"]["student_number"].startswith("STU-"))
        self.assertEqual(AuditLog.query.filter_by(action="STUDENT_REGISTERED").count(), 1)

    def test_registration_rejects_duplicate_email_invalid_input_and_role_escalation(self):
        first = self._register_student()
        self.assertEqual(first.status_code, 201)

        dup = self._register_student()
        self.assertEqual(dup.status_code, 409)
        self.assertFalse(dup.get_json()["success"])

        weak = self._register_student(email="weak@student.edu", password="abc", semester=99)
        self.assertEqual(weak.status_code, 400)
        self.assertIn("password", weak.get_json()["errors"])
        self.assertIn("semester", weak.get_json()["errors"])

        escalation = self._register_student(email="hacker@student.edu", role="admin")
        self.assertEqual(escalation.status_code, 403)

    def test_login_all_roles_and_invalid_credentials(self):
        self._register_student()
        for email, pw, expected_role in [
            ("neha.verma@student.edu", "Password123!", "student"),
            ("coord@test.edu", "CoordPass1!", "coordinator"),
            ("admin@test.edu", "AdminPass1!", "admin"),
        ]:
            res = self._login(email, pw)
            self.assertEqual(res.status_code, 200)
            data = res.get_json()["data"]
            self.assertEqual(data["user"]["role"], expected_role)
            self.assertTrue(data["access_token"])

        bad = self._login("neha.verma@student.edu", "WrongPassword1!")
        self.assertEqual(bad.status_code, 401)
        self.assertEqual(AuditLog.query.filter_by(action="LOGIN_FAILED").count(), 1)

    def test_jwt_missing_invalid_expired_and_inactive_account(self):
        missing = self.client.get("/api/auth/me")
        self.assertEqual(missing.status_code, 401)
        self.assertEqual(missing.get_json()["code"], "MISSING_TOKEN")

        invalid = self.client.get("/api/auth/me", headers={"Authorization": "Bearer not.a.jwt"})
        self.assertEqual(invalid.status_code, 401)
        self.assertEqual(invalid.get_json()["code"], "INVALID_TOKEN")

        expired_token = create_access_token(
            identity=str(self.admin.id),
            expires_delta=timedelta(seconds=-10),
        )
        expired = self.client.get("/api/auth/me", headers={"Authorization": f"Bearer {expired_token}"})
        self.assertEqual(expired.status_code, 401)
        self.assertEqual(expired.get_json()["code"], "TOKEN_EXPIRED")

        # Deactivated user is rejected even with valid token
        valid_token = create_access_token(identity=str(self.coord_user.id))
        self.coord_user.is_active = False
        db.session.commit()
        deactivated = self.client.get("/api/auth/me", headers={"Authorization": f"Bearer {valid_token}"})
        self.assertEqual(deactivated.status_code, 403)

    def test_profile_get_update_password_change_and_logout(self):
        reg = self._register_student()
        token = reg.get_json()["data"]["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        me_res = self.client.get("/api/auth/me", headers=headers)
        self.assertEqual(me_res.status_code, 200)
        self.assertEqual(me_res.get_json()["data"]["user"]["email"], "neha.verma@student.edu")

        # Attempt to escalate role via profile update -> 403
        role_escalation = self.client.put(
            "/api/auth/profile",
            json={"role": "admin"},
            headers=headers,
        )
        self.assertEqual(role_escalation.status_code, 403)

        # Wrong current password -> 400
        bad_pw = self.client.put(
            "/api/auth/profile",
            json={"current_password": "Wrong1!", "new_password": "NewPassword1!"},
            headers=headers,
        )
        self.assertEqual(bad_pw.status_code, 400)

        # Valid profile & password update
        upd = self.client.patch(
            "/api/auth/profile",
            json={
                "full_name": "Neha K. Verma",
                "programme": "B.Sc Data Science",
                "semester": 5,
                "current_password": "Password123!",
                "new_password": "NewPassword1!",
            },
            headers=headers,
        )
        self.assertEqual(upd.status_code, 200)
        updated_user = upd.get_json()["data"]["user"]
        self.assertEqual(updated_user["full_name"], "Neha K. Verma")
        self.assertEqual(updated_user["student"]["programme"], "B.Sc Data Science")
        self.assertEqual(updated_user["student"]["semester"], 5)

        # Old password fails, new password succeeds
        self.assertEqual(self._login("neha.verma@student.edu", "Password123!").status_code, 401)
        self.assertEqual(self._login("neha.verma@student.edu", "NewPassword1!").status_code, 200)

        logout_res = self.client.post("/api/auth/logout", headers=headers)
        self.assertEqual(logout_res.status_code, 200)

        # Revoked token must be rejected after logout
        after_logout = self.client.get("/api/auth/me", headers=headers)
        self.assertEqual(after_logout.status_code, 401)
        self.assertEqual(after_logout.get_json()["code"], "REVOKED_TOKEN")

    def test_role_based_staff_creation_endpoint(self):
        stu_token = self._register_student().get_json()["data"]["access_token"]
        coord_token = self._login("coord@test.edu", "CoordPass1!").get_json()["data"]["access_token"]
        admin_token = self._login("admin@test.edu", "AdminPass1!").get_json()["data"]["access_token"]

        payload = {
            "role": "coordinator",
            "full_name": "Dr. Samir Patel",
            "email": "samir.patel@coursereserve.edu",
            "password": "CoordPass99!",
            "department": "Cybersecurity",
        }

        # Student & coordinator cannot create staff
        self.assertEqual(
            self.client.post("/api/auth/staff", json=payload, headers={"Authorization": f"Bearer {stu_token}"}).status_code,
            403,
        )
        self.assertEqual(
            self.client.post("/api/auth/staff", json=payload, headers={"Authorization": f"Bearer {coord_token}"}).status_code,
            403,
        )

        # Admin can create staff
        ok = self.client.post(
            "/api/auth/staff",
            json=payload,
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        self.assertEqual(ok.status_code, 201)
        staff_user = ok.get_json()["data"]["user"]
        self.assertEqual(staff_user["role"], "coordinator")
        self.assertEqual(staff_user["coordinator"]["department"], "Cybersecurity")
        self.assertEqual(Student.query.count(), 1)
        self.assertEqual(Coordinator.query.count(), 2)


if __name__ == "__main__":
    unittest.main()
