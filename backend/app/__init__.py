"""Flask application factory and extension registry."""

from flask import Flask, jsonify
from flask_cors import CORS
from flask_jwt_extended import JWTManager
from flask_migrate import Migrate
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import text
from werkzeug.middleware.proxy_fix import ProxyFix

from app.config.settings import apply_runtime_config, config_by_name

db = SQLAlchemy()
migrate = Migrate()
jwt = JWTManager()


def create_app(config_name: str = "development", config_overrides: dict | None = None) -> Flask:
    """Create and configure a Flask application instance."""
    app = Flask(__name__)
    app.config.from_object(config_by_name[config_name])
    apply_runtime_config(app, config_name, config_overrides=config_overrides)

    app.url_map.strict_slashes = False
    if config_name == "production":
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)

    db.init_app(app)
    migrate.init_app(app, db)
    jwt.init_app(app)
    CORS(
        app,
        resources={
            r"/api/*": {
                "origins": app.config["CORS_ORIGINS"],
                "methods": ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
                "allow_headers": ["Content-Type", "Authorization"],
            }
        },
    )

    # Import models so SQLAlchemy and Flask-Migrate register all metadata
    from app import models  # noqa: F401
    from app.middleware.error_handlers import register_error_handlers
    from app.routes.admin_routes import admin_bp
    from app.routes.auth_routes import auth_bp
    from app.routes.course_routes import course_bp
    from app.routes.notification_routes import notification_bp
    from app.routes.offering_routes import offering_bp
    from app.routes.reservation_routes import reservation_bp
    from app.routes.waitlist_routes import waitlist_bp
    from app.utils.token_blocklist import is_jti_revoked

    @jwt.token_in_blocklist_loader
    def check_if_token_revoked(_jwt_header, jwt_payload: dict) -> bool:
        return is_jti_revoked(jwt_payload.get("jti"))

    register_error_handlers(app, jwt)
    app.register_blueprint(auth_bp)
    app.register_blueprint(course_bp)
    app.register_blueprint(offering_bp)
    app.register_blueprint(reservation_bp)
    app.register_blueprint(waitlist_bp)
    app.register_blueprint(notification_bp)
    app.register_blueprint(admin_bp)

    @app.get("/")
    def index():
        return jsonify(
            {
                "status": "ok",
                "service": "EduReserve API",
                "health": "/api/health",
                "endpoints": ["/api/categories", "/api/courses", "/api/offerings"],
            }
        ), 200

    @app.get("/favicon.ico")
    def favicon():
        return "", 204

    @app.get("/api/health")
    def health_check():
        ssl_configured = bool(
            (app.config.get("SQLALCHEMY_ENGINE_OPTIONS") or {})
            .get("connect_args", {})
            .get("ssl")
        )
        try:
            db.session.execute(text("SELECT 1"))
            return jsonify(
                {
                    "status": "ok",
                    "service": "online-course-reservation-api",
                    "database": "connected",
                    "ssl_configured": ssl_configured,
                }
            ), 200
        except Exception as exc:
            db.session.rollback()
            app.logger.error("Health check database probe failed: %s", type(exc).__name__)
            return jsonify(
                {
                    "status": "error",
                    "service": "online-course-reservation-api",
                    "database": "disconnected",
                    "ssl_configured": ssl_configured,
                }
            ), 503

    return app
