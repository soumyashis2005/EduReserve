"""Application configuration classes loaded from environment variables."""

import os
import base64
from datetime import timedelta
from pathlib import Path
from urllib.parse import quote_plus

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BASE_DIR / ".env")


def _build_mysql_uri() -> str:
    """Construct the SQLAlchemy MySQL connection URI."""
    host = os.getenv("DB_HOST", "localhost")
    port = os.getenv("DB_PORT", "3306")
    user = quote_plus(os.getenv("DB_USER", "root"))
    password = quote_plus(os.getenv("DB_PASSWORD", ""))
    db_name = os.getenv("DB_NAME", "online_course_reservation_db")

    return (
        f"mysql+pymysql://{user}:{password}"
        f"@{host}:{port}/{db_name}?charset=utf8mb4"
    )


def _build_engine_options() -> dict:
    """Build SQLAlchemy engine options, including optional TiDB SSL."""
    options = {
        "pool_pre_ping": True,
        "pool_recycle": 300,
    }

    ca_path = os.getenv("DB_SSL_CA_PATH")
    ca_base64 = os.getenv("DB_SSL_CA_CERT_BASE64")

    if ca_base64:
        cert_path = Path("/tmp/tidb-ca.pem")
        cert_content = base64.b64decode(ca_base64, validate=True)
        cert_path.write_bytes(cert_content)
        ca_path = str(cert_path)

    if ca_path:
        options["connect_args"] = {
            "ssl": {
                "ca": ca_path
            }
        }

    return options


class BaseConfig:
    """Shared configuration defaults."""

    SECRET_KEY = os.getenv("SECRET_KEY", "dev-only-change-in-production")
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "dev-jwt-change-in-production")

    JWT_ACCESS_TOKEN_EXPIRES = timedelta(hours=8)

    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS = _build_engine_options()

    CORS_ORIGINS = [
        origin.strip()
        for origin in os.getenv(
            "CORS_ORIGINS",
            "http://localhost:5173"
        ).split(",")
        if origin.strip()
    ]


class DevelopmentConfig(BaseConfig):
    """Local development configuration."""

    DEBUG = True
    SQLALCHEMY_DATABASE_URI = (
        os.getenv("DATABASE_URL") or _build_mysql_uri()
    )


class TestingConfig(BaseConfig):
    """Isolated testing configuration."""

    TESTING = True
    SQLALCHEMY_DATABASE_URI = (
        os.getenv("TEST_DATABASE_URL") or "sqlite:///:memory:"
    )


class ProductionConfig(BaseConfig):
    """Production deployment configuration."""

    DEBUG = False
    SQLALCHEMY_DATABASE_URI = (
        os.getenv("DATABASE_URL") or _build_mysql_uri()
    )


config_by_name = {
    "development": DevelopmentConfig,
    "testing": TestingConfig,
    "production": ProductionConfig,
}