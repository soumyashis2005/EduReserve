"""Tests for local/production config isolation, CORS, JWT blocklist fallback, and API hardening."""

import base64
import os
import ssl
import sys
import unittest
from datetime import timedelta
from pathlib import Path
from unittest.mock import patch

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import create_app, db
from app.config.settings import (
    DEFAULT_LOCAL_CORS_ORIGINS,
    build_mysql_engine_options,
    normalize_database_url,
    parse_cors_origins,
    resolve_config_name,
)
from app.models import Category, Course, CourseOffering, RevokedToken, User
from app.models.base import utc_now
from app.utils import token_blocklist
from app.utils.validators import parse_bool


class LocalConfigAndSSLIsolationTestCase(unittest.TestCase):
    """Verify local MySQL defaults require no SSL while keeping production options isolated."""

    def test_resolve_config_name_defaults_to_development(self):
        with patch.dict(os.environ, {}, clear=True):
            self.assertEqual(resolve_config_name(), "development")
        with patch.dict(os.environ, {"FLASK_ENV": "production"}, clear=True):
            self.assertEqual(resolve_config_name(), "production")
        with patch.dict(os.environ, {"APP_ENV": "testing"}, clear=True):
            self.assertEqual(resolve_config_name(), "testing")

    def test_local_mysql_engine_options_do_not_require_ssl(self):
        opts = build_mysql_engine_options(include_optional_ssl=False)
        self.assertTrue(opts["pool_pre_ping"])
        self.assertNotIn("ssl", opts["connect_args"])

    def test_parse_cors_origins_normalizes_and_rejects_wildcard(self):
        with patch.dict(
            os.environ,
            {
                "CORS_ORIGINS": "http://localhost:5173/, http://127.0.0.1:5173/ , *",
            },
            clear=False,
        ):
            origins = parse_cors_origins(DEFAULT_LOCAL_CORS_ORIGINS)
            self.assertEqual(origins, ["http://localhost:5173", "http://127.0.0.1:5173"])

    def test_normalize_mysql_database_url(self):
        self.assertEqual(
            normalize_database_url("mysql://user:pass@localhost:3306/online_course_reservation_db"),
            "mysql+pymysql://user:pass@localhost:3306/online_course_reservation_db",
        )

    def test_optional_ssl_cert_does_not_leak_into_testing_or_development(self):
        pem_text = "-----BEGIN CERTIFICATE-----\nMIIBTESTCERTDATA\n-----END CERTIFICATE-----\n"
        wrapped_b64 = base64.b64encode(pem_text.encode("utf-8")).decode("ascii")
        with patch.dict(os.environ, {"DB_SSL_CA_CERT_BASE64": wrapped_b64}, clear=False):
            dev_app = create_app("development")
            self.assertNotIn("ssl", dev_app.config["SQLALCHEMY_ENGINE_OPTIONS"]["connect_args"])

            prod_opts = build_mysql_engine_options(include_optional_ssl=True)
            self.assertEqual(prod_opts["connect_args"]["ssl"]["verify_mode"], ssl.CERT_REQUIRED)

        with patch.dict(os.environ, {"DB_SSL_CA_PATH": "nonexistent_ca.pem"}, clear=False):
            test_app = create_app("testing")
            self.assertEqual(test_app.config["SQLALCHEMY_ENGINE_OPTIONS"], {})


class LocalHardeningAndCORSAPITestCase(unittest.TestCase):
    """Verify CORS headers, persistent/fallback JWT blocklist, health check, and visibility fixes."""

    def setUp(self):
        token_blocklist.clear_revoked_tokens()
        self.app = create_app(
            "testing",
            config_overrides={
                "CORS_ORIGINS": ["http://localhost:5173", "http://127.0.0.1:5173"],
            },
        )
        self.ctx = self.app.app_context()
        self.ctx.push()
        db.create_all()
        self.client = self.app.test_client()

        self.admin = User(email="admin@localtest.edu", full_name="Local Admin", role="admin", is_active=True)
        self.admin.set_password("AdminPass1!")
        self.cat = Category(name="Cloud", slug="cloud")
        db.session.add_all([self.admin, self.cat])
        db.session.flush()

        self.draft_course = Course(
            course_code="CLD900",
            title="Draft Course",
            description="Unpublished draft infrastructure course.",
            category_id=self.cat.id,
            credits=3,
            instructor_name="Dr. Local",
            is_active=False,
        )
        db.session.add(self.draft_course)
        db.session.flush()

        now = utc_now()
        self.draft_offering = CourseOffering(
            offering_code="CLD900-S27-A",
            course_id=self.draft_course.id,
            term="Spring 2027",
            section="A",
            schedule="Mon 10:00",
            mode="Online",
            location="Room 1",
            capacity=10,
            eligible_programmes="ALL",
            min_semester=1,
            registration_start=now - timedelta(days=1),
            registration_end=now + timedelta(days=10),
            status="Open",
        )
        db.session.add(self.draft_offering)
        db.session.commit()

    def tearDown(self):
        token_blocklist.clear_revoked_tokens()
        db.session.remove()
        db.drop_all()
        self.ctx.pop()

    def test_cors_allows_local_vite_origins_only(self):
        for origin in ("http://localhost:5173", "http://127.0.0.1:5173"):
            res = self.client.get("/api/categories", headers={"Origin": origin})
            self.assertEqual(res.status_code, 200)
            self.assertEqual(res.headers.get("Access-Control-Allow-Origin"), origin)

        blocked = self.client.get("/api/categories", headers={"Origin": "https://untrusted.example.com"})
        self.assertEqual(blocked.status_code, 200)
        self.assertIsNone(blocked.headers.get("Access-Control-Allow-Origin"))

    def test_jwt_revocation_works_with_and_without_revoked_tokens_table(self):
        login_res = self.client.post(
            "/api/auth/login",
            json={"email": "admin@localtest.edu", "password": "AdminPass1!"},
        )
        token = login_res.get_json()["data"]["access_token"]

        logout_res = self.client.post("/api/auth/logout", headers={"Authorization": f"Bearer {token}"})
        self.assertEqual(logout_res.status_code, 200)
        self.assertEqual(RevokedToken.query.count(), 1)

        with token_blocklist._LOCK:
            token_blocklist._REVOKED_JTIS.clear()

        me_after_clear = self.client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
        self.assertEqual(me_after_clear.status_code, 401)
        self.assertEqual(me_after_clear.get_json()["code"], "REVOKED_TOKEN")

        # Also verify graceful in-memory revocation when revoked_tokens table does not exist
        RevokedToken.__table__.drop(bind=db.engine)
        login2 = self.client.post(
            "/api/auth/login",
            json={"email": "admin@localtest.edu", "password": "AdminPass1!"},
        ).get_json()["data"]["access_token"]
        self.assertEqual(
            self.client.post("/api/auth/logout", headers={"Authorization": f"Bearer {login2}"}).status_code,
            200,
        )
        self.assertEqual(
            self.client.get("/api/auth/me", headers={"Authorization": f"Bearer {login2}"}).status_code,
            401,
        )

    def test_offerings_status_filter_does_not_leak_unpublished_courses(self):
        pub_res = self.client.get("/api/offerings?status=Open")
        self.assertEqual(pub_res.status_code, 200)
        self.assertEqual(pub_res.get_json()["data"]["items"], [])

        login_res = self.client.post(
            "/api/auth/login",
            json={"email": "admin@localtest.edu", "password": "AdminPass1!"},
        )
        admin_tok = login_res.get_json()["data"]["access_token"]
        admin_res = self.client.get(
            "/api/offerings?status=Open",
            headers={"Authorization": f"Bearer {admin_tok}"},
        )
        self.assertEqual(admin_res.status_code, 200)
        self.assertEqual(len(admin_res.get_json()["data"]["items"]), 1)

    def test_health_endpoint_and_boolean_string_parsing(self):
        root = self.client.get("/")
        self.assertEqual(root.status_code, 200)
        self.assertEqual(root.get_json()["status"], "ok")
        self.assertEqual(self.client.get("/favicon.ico").status_code, 204)

        health = self.client.get("/api/health")
        self.assertEqual(health.status_code, 200)
        body = health.get_json()
        self.assertEqual(body["status"], "ok")
        self.assertEqual(body["database"], "connected")

        self.assertFalse(parse_bool("false"))
        self.assertTrue(parse_bool("true"))
        self.assertIsNone(parse_bool("invalid"))

        login_res = self.client.post(
            "/api/auth/login",
            json={"email": "admin@localtest.edu", "password": "AdminPass1!"},
        )
        admin_tok = login_res.get_json()["data"]["access_token"]

        upd = self.client.patch(
            f"/api/courses/{self.draft_course.id}",
            json={"is_active": "false"},
            headers={"Authorization": f"Bearer {admin_tok}"},
        )
        self.assertEqual(upd.status_code, 200)
        self.assertFalse(upd.get_json()["data"]["course"]["is_active"])


if __name__ == "__main__":
    unittest.main()
