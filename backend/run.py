"""Backend entry point for local development and Render Gunicorn WSGI execution."""

import os

from app import create_app
from app.config.settings import resolve_config_name

env_name = resolve_config_name()
app = create_app(env_name)

if __name__ == "__main__":
    port = int(os.getenv("PORT", "5000"))
    app.run(host="0.0.0.0", port=port, debug=bool(app.config.get("DEBUG", False)))
