"""Backend entry point for development and WSGI execution."""

import os

from app import create_app

env_name = os.getenv("FLASK_ENV", "development")
app = create_app(env_name if env_name in {"development", "testing", "production"} else "development")

if __name__ == "__main__":
    port = int(os.getenv("PORT", "5000"))
    app.run(host="0.0.0.0", port=port, debug=app.config.get("DEBUG", False))
