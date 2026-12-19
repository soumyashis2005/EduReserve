"""Utility to load synthetic SQL seed data safely via SQLAlchemy/PyMySQL."""

import sys
from pathlib import Path

from sqlalchemy import text

BACKEND_DIR = Path(__file__).resolve().parents[2]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import create_app, db


def _split_sql_statements(sql_text: str) -> list[str]:
    """Strip single-line SQL comments and split semicolon-delimited statements."""
    cleaned_lines = [
        line for line in sql_text.splitlines() if not line.lstrip().startswith("--")
    ]
    cleaned_sql = "\n".join(cleaned_lines)
    return [stmt.strip() for stmt in cleaned_sql.split(";") if stmt.strip()]


def load_seed_sql(seed_path: Path | None = None) -> int:
    """Execute database/seed.sql statements inside a single transaction."""
    if seed_path is None:
        seed_path = Path(__file__).resolve().parents[3] / "database" / "seed.sql"

    # Close any open ORM session transaction so TRUNCATE never waits on a metadata lock.
    db.session.remove()

    statements = _split_sql_statements(seed_path.read_text(encoding="utf-8"))
    executed = 0
    with db.engine.begin() as conn:
        for stmt in statements:
            if stmt.upper().startswith("USE "):
                continue
            conn.execute(text(stmt))
            executed += 1
    return executed


if __name__ == "__main__":
    app = create_app("development")
    with app.app_context():
        count = load_seed_sql()
        print(f"Executed {count} seed statements successfully.")
