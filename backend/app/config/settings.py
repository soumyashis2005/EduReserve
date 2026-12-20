"""Application configuration classes loaded from environment variables."""

import base64
import os
import re
import ssl
import tempfile
from datetime import timedelta
from pathlib import Path
from urllib.parse import quote_plus

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BASE_DIR / ".env")

DEFAULT_LOCAL_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]


def resolve_config_name(explicit_name: str | None = None) -> str:
    """Resolve runtime environment from explicit argument or FLASK_ENV/APP_ENV."""
    if explicit_name and explicit_name in {"development", "testing", "production"}:
        return explicit_name

    raw = (os.getenv("FLASK_ENV") or os.getenv("APP_ENV") or "").strip().lower()
    if raw in {"development", "testing", "production"}:
        return raw

    return "development"


def parse_cors_origins(default_origins: list[str]) -> list[str]:
    """Parse comma-separated CORS origins, normalizing trailing slashes and blocking wildcards."""
    raw = os.getenv("CORS_ORIGINS", "")
    if not raw.strip():
        return list(default_origins)

    origins: list[str] = []
    for item in raw.split(","):
        cleaned = item.strip().rstrip("/")
        if not cleaned or cleaned == "*":
            continue
        if cleaned not in origins:
            origins.append(cleaned)
    return origins or list(default_origins)


def normalize_database_url(raw_url: str | None) -> str | None:
    """Ensure SQLAlchemy MySQL URLs always use the PyMySQL driver."""
    if not raw_url:
        return None
    url = raw_url.strip()
    if url.startswith("mysql://"):
        url = "mysql+pymysql://" + url[len("mysql://") :]
    return url


def build_mysql_uri() -> str:
    """Construct the SQLAlchemy MySQL connection URI from environment variables."""
    host = os.getenv("DB_HOST", "localhost").strip()
    port = os.getenv("DB_PORT", "3306").strip()
    user = quote_plus(os.getenv("DB_USER", "root"))
    password = quote_plus(os.getenv("DB_PASSWORD", ""))
    db_name = os.getenv("DB_NAME", "online_course_reservation_db").strip()

    return (
        f"mysql+pymysql://{user}:{password}"
        f"@{host}:{port}/{db_name}?charset=utf8mb4"
    )


def _materialize_ca_cert_from_base64(raw_value: str) -> str:
    """Decode optional base64/PEM CA certificate into a portable temp file."""
    stripped = raw_value.strip()
    if "-----BEGIN CERTIFICATE-----" in stripped:
        cert_bytes = stripped.replace("\\n", "\n").encode("utf-8")
    else:
        normalized_b64 = re.sub(r"\s+", "", stripped)
        cert_bytes = base64.b64decode(normalized_b64, validate=True)

    cert_path = Path(tempfile.gettempdir()) / "edureserve-ca.pem"
    if not cert_path.exists() or cert_path.read_bytes() != cert_bytes:
        tmp_path = Path(tempfile.gettempdir()) / f"edureserve-ca.{os.getpid()}.tmp"
        tmp_path.write_bytes(cert_bytes)
        os.replace(tmp_path, cert_path)
    return str(cert_path)


def build_mysql_engine_options(include_optional_ssl: bool = False) -> dict:
    """Build SQLAlchemy engine options for local MySQL (SSL disabled unless explicitly requested)."""
    pool_size = max(1, int(os.getenv("DB_POOL_SIZE", "5")))
    max_overflow = max(0, int(os.getenv("DB_MAX_OVERFLOW", "5")))

    connect_args: dict = {
        "connect_timeout": 10,
        "read_timeout": 30,
        "write_timeout": 30,
    }

    if include_optional_ssl:
        ca_path = (os.getenv("DB_SSL_CA_PATH") or "").strip()
        ca_base64 = (os.getenv("DB_SSL_CA_CERT_BASE64") or "").strip()

        if ca_base64:
            ca_path = _materialize_ca_cert_from_base64(ca_base64)
        elif ca_path and not Path(ca_path).is_file():
            raise FileNotFoundError(f"Configured DB_SSL_CA_PATH does not exist: {ca_path}")

        if ca_path:
            connect_args["ssl"] = {
                "ca": ca_path,
                "check_hostname": True,
                "verify_mode": ssl.CERT_REQUIRED,
            }
        elif str(os.getenv("DB_SSL_REQUIRED", "")).strip().lower() in {"1", "true", "yes"}:
            connect_args["ssl"] = ssl.create_default_context()

    return {
        "pool_pre_ping": True,
        "pool_recycle": 280,
        "pool_size": pool_size,
        "max_overflow": max_overflow,
        "pool_timeout": 30,
        "connect_args": connect_args,
    }


def apply_runtime_config(app, config_name: str, config_overrides: dict | None = None) -> None:
    """Apply environment-driven URI, pooling, and CORS settings at app creation."""
    overrides = dict(config_overrides or {})

    if config_name != "testing":
        if "SECRET_KEY" not in overrides:
            app.config["SECRET_KEY"] = os.getenv("SECRET_KEY", BaseConfig.SECRET_KEY)
        if "JWT_SECRET_KEY" not in overrides:
            app.config["JWT_SECRET_KEY"] = os.getenv("JWT_SECRET_KEY", BaseConfig.JWT_SECRET_KEY)
        if "SQLALCHEMY_DATABASE_URI" not in overrides:
            app.config["SQLALCHEMY_DATABASE_URI"] = (
                normalize_database_url(os.getenv("DATABASE_URL")) or build_mysql_uri()
            )
        if "CORS_ORIGINS" not in overrides:
            app.config["CORS_ORIGINS"] = parse_cors_origins(DEFAULT_LOCAL_CORS_ORIGINS)

    if overrides:
        app.config.update(overrides)

    db_uri = str(app.config.get("SQLALCHEMY_DATABASE_URI") or "")
    if config_name != "testing" and db_uri.startswith("mysql") and "SQLALCHEMY_ENGINE_OPTIONS" not in overrides:
        # Local development never requires SSL certificates; production only enables SSL if explicitly configured.
        app.config["SQLALCHEMY_ENGINE_OPTIONS"] = build_mysql_engine_options(
            include_optional_ssl=(config_name == "production")
        )
    elif config_name == "testing" and "SQLALCHEMY_ENGINE_OPTIONS" not in overrides:
        app.config["SQLALCHEMY_ENGINE_OPTIONS"] = {}

    if config_name == "production":
        app.config["DEBUG"] = False
        app.config["TESTING"] = False
        app.config["PROPAGATE_EXCEPTIONS"] = False


class BaseConfig:
    """Shared configuration defaults."""

    SECRET_KEY = os.getenv("SECRET_KEY", "dev-only-change-in-production")
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "dev-jwt-change-in-production")

    JWT_ACCESS_TOKEN_EXPIRES = timedelta(hours=8)

    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS = {}
    CORS_ORIGINS = list(DEFAULT_LOCAL_CORS_ORIGINS)


class DevelopmentConfig(BaseConfig):
    """Local MySQL 8.0 development configuration."""

    DEBUG = True
    SQLALCHEMY_DATABASE_URI = normalize_database_url(os.getenv("DATABASE_URL")) or build_mysql_uri()
    CORS_ORIGINS = list(DEFAULT_LOCAL_CORS_ORIGINS)


class TestingConfig(BaseConfig):
    """Isolated testing configuration."""

    TESTING = True
    DEBUG = False
    SQLALCHEMY_DATABASE_URI = os.getenv("TEST_DATABASE_URL") or "sqlite:///:memory:"
    SQLALCHEMY_ENGINE_OPTIONS = {}
    CORS_ORIGINS = list(DEFAULT_LOCAL_CORS_ORIGINS)


class ProductionConfig(BaseConfig):
    """Isolated production configuration."""

    DEBUG = False
    TESTING = False
    PROPAGATE_EXCEPTIONS = False
    SQLALCHEMY_DATABASE_URI = normalize_database_url(os.getenv("DATABASE_URL")) or build_mysql_uri()
    CORS_ORIGINS = list(DEFAULT_LOCAL_CORS_ORIGINS)


config_by_name = {
    "development": DevelopmentConfig,
    "testing": TestingConfig,
    "production": ProductionConfig,
}
