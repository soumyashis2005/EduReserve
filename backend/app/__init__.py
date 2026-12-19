"""Flask application factory and extension registry."""

from flask import Flask, jsonify
from flask_cors import CORS
from flask_jwt_extended import JWTManager
from flask_migrate import Migrate
from flask_sqlalchemy import SQLAlchemy

from app.config.settings import config_by_name

db = SQLAlchemy()
migrate = Migrate()
jwt = JWTManager()


def create_app(config_name: str = "development", config_overrides: dict | None = None) -> Flask:
    """Create and configure a Flask application instance."""
    app = Flask(__name__)
    app.config.from_object(config_by_name[config_name])
    if config_overrides:
        app.config.update(config_overrides)

    db.init_app(app)
    migrate.init_app(app, db)
    jwt.init_app(app)
    CORS(app, resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}})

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

    @app.get("/api/health")
    def health_check():
        return jsonify({"status": "ok", "service": "online-course-reservation-api"}), 200

    return app
