# EduReserve

**Learn. Explore. Reserve.** — *A Smart Online Course Reservation Platform*

EduReserve is a full-stack, modular academic web application built with **React + Vite** and **Python + Flask + MySQL 8.0**. It enables students to browse course catalogues, validate programme/semester/prerequisite eligibility in real time, reserve seats safely without overbooking, join automatic FIFO waitlists when sections reach capacity, and receive in-app notifications—while empowering Course Coordinators and Administrators with section, waitlist, user governance, reporting, and read-only audit workflows.

---

## Table of Contents

- [Key Features](#key-features)
- [Technology Stack](#technology-stack)
- [User Roles](#user-roles)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Environment Configuration](#environment-configuration)
- [Database Setup](#database-setup)
- [Installation & Startup](#installation--startup)
- [Development Demo Credentials](#development-demo-credentials)
- [Testing](#testing)
- [Documentation](#documentation)
- [Known Limitations](#known-limitations)
- [Future Improvements](#future-improvements)
- [License](#license)

---

## Key Features

- **Role-Based Authentication & Security**: JWT access-token authentication (`Flask-JWT-Extended`), server-side token revocation on logout, `Werkzeug` password hashing, strict role-based access guards (`student`, `coordinator`, `admin`), IDOR protections, and CSV formula-injection neutralization.
- **Course Catalogue & Offerings**: Searchable, category- and credits-filtered, paginated course directory with clickable prerequisite trees, delivery modes (`Online` / `Offline`), schedules, capacities, and registration windows.
- **Eligibility Engine**: Validates student profile completeness, programme match, minimum semester, completed prerequisites, offering open status, registration dates, and duplicate active reservation rules before confirming a seat.
- **Concurrency-Safe Seat Allocation**: Atomic database transactions and row-level locking (`SELECT ... FOR UPDATE` in MySQL 8.0) prevent overbooking when multiple students request the final available seat simultaneously.
- **FIFO Waitlist & Automatic Promotion**: Eligible students can join full offerings in strict First-In-First-Out order; cancelling a confirmed reservation automatically promotes the next eligible waitlisted student while respecting capacity constraints.
- **Dashboards, CSV Reports & Audit Logs**: Role-tailored dashboards with KPI summaries, CSV enrolment/utilization exports, in-app notifications, and an immutable read-only admin audit ledger.
- **Responsive Design**: Full-page faded educational imagery paired with blue-indigo linear-gradient overlays, dark glass navigation, collapsible mobile/tablet off-canvas drawer sidebar, and responsive tables verified across `320px` to `1920px` viewports.

---

## Technology Stack

### Frontend
- **React** `18.3.1` & **React Router DOM** `6.28.0`
- **Vite** `6.0.3`
- **Bootstrap** `5.3.3` & **Bootstrap Icons** `1.11.3`
- **Axios** `1.7.9`
- **Context API** (`AuthContext`, `NotificationContext`)

### Backend
- **Python 3.12** & **Flask** `3.1.0`
- **Flask-SQLAlchemy** `3.1.1` & **SQLAlchemy** `2.0.36`
- **Flask-Migrate** `4.1.0`
- **Flask-JWT-Extended** `4.7.1`
- **Flask-CORS** `5.0.1`
- **Werkzeug** `3.1.3` & **Waitress** `3.0.2` (WSGI production server)
- **PyMySQL** `1.1.1` & **cryptography** `44.0.0`

### Database & Testing
- **MySQL 8.0** (InnoDB, `utf8mb4`)
- **Python `unittest`** + Flask test client + multi-threaded concurrency tests

---

## User Roles

| Role | Primary Capabilities |
|---|---|
| **Student** | Register & manage profile, browse course catalogue, check eligibility, reserve available seats, join/leave FIFO waitlists, view & cancel reservations, manage in-app notifications |
| **Course Coordinator** | Manage assigned course details/prerequisites, create & edit course offerings, inspect section enrolments, manage/promote waitlists, export CSV enrolment reports |
| **Administrator** | Monitor platform KPIs, manage user accounts & staff roles, CRUD course categories & courses, oversee reservations, export system reports, review read-only audit logs |

---

## Project Structure

```text
Online Course Reservation/
├── backend/
│   ├── app/
│   │   ├── config/          # Environment-driven configuration classes
│   │   ├── middleware/      # JWT RBAC decorators & JSON error handlers
│   │   ├── models/          # SQLAlchemy ORM models & constraints
│   │   ├── routes/          # Flask REST API blueprints
│   │   ├── services/        # Business logic, locking, eligibility & promotion
│   │   ├── utils/           # Validators, codes, seed runner & token blocklist
│   │   └── __init__.py      # Application factory & health endpoint
│   ├── migrations/          # Flask-Migrate / Alembic revisions
│   ├── tests/               # Unit, integration, security & concurrency tests
│   ├── .env.example
│   ├── requirements.txt
│   └── run.py               # App entry point
├── frontend/
│   ├── public/              # Favicon & optimized WebP background assets
│   ├── src/
│   │   ├── assets/
│   │   ├── components/      # Reusable UI components, modals & route guards
│   │   ├── context/         # AuthContext & NotificationContext
│   │   ├── hooks/           # useAuth & useNotifications hooks
│   │   ├── layouts/         # PublicLayout, PortalLayout & AdaptiveCourseLayout
│   │   ├── pages/           # Public, Student, Coordinator, Admin & Shared views
│   │   ├── services/        # Axios API client & endpoint wrappers
│   │   ├── styles/          # CSS theme tokens, scrollbars & responsive rules
│   │   ├── utils/           # Branding, formatters & validators
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   └── package-lock.json
├── database/
│   ├── schema.sql           # MySQL 8.0 DDL schema & constraints
│   └── seed.sql             # Synthetic development seed data
├── docs/
│   ├── ER_DIAGRAM.md
│   ├── SRS.md
│   ├── TEST_PLAN.md
│   └── USE_CASES.md
├── .gitignore
├── LICENSE
└── README.md
```

---

## Prerequisites

- **Python 3.12+**
- **Node.js 18+ & npm**
- **MySQL Server 8.0** (running on `localhost:3306` or external host)

---

## Environment Configuration

Never commit `.env` files or real credentials to GitHub. Create local `.env` files from the provided templates:

### 1. Backend (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` and configure strong random secrets plus your MySQL credentials:

```env
FLASK_APP=run.py
FLASK_ENV=development
SECRET_KEY=replace-with-a-strong-random-secret-key
JWT_SECRET_KEY=replace-with-a-strong-random-jwt-secret

DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password_here
DB_NAME=online_course_reservation_db

CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

### 2. Frontend (`frontend/.env`)

Copy `frontend/.env.example` to `frontend/.env`:

```env
VITE_API_BASE_URL=http://localhost:5000/api
VITE_APP_NAME=EduReserve
```

---

## Database Setup

1. Ensure MySQL 8.0 Server is running.
2. Apply the schema (`database/schema.sql`) or run migrations after creating the database (`online_course_reservation_db`):
   ```bash
   # Option A: Execute DDL directly in MySQL client / MySQL Workbench
   # Run database/schema.sql

   # Option B: Apply Alembic migrations from backend/
   cd backend
   flask --app run.py db upgrade
   ```
3. Load synthetic development data (for **development and local testing only** — do not run against production databases):
   ```bash
   python backend/app/utils/db_seed.py
   ```

---

## Installation & Startup

### Backend Setup (Development)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
flask --app run.py run --host 127.0.0.1 --port 5000
```

For production WSGI serving with Waitress (`FLASK_ENV=production` in `backend/.env`):

```powershell
cd backend
.\.venv\Scripts\waitress-serve.exe --host=0.0.0.0 --port=5000 run:app
```

### Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

To build the static production bundle (`frontend/dist/`):

```bash
cd frontend
npm run build
```

Visit `http://localhost:5173` in your browser while the backend API runs on `http://127.0.0.1:5000`.

---

## Development Demo Credentials

> **Warning:** The accounts in `database/seed.sql` are **synthetic development-only credentials**. Never use these accounts or passwords in a production deployment.

| Role | Email | Password |
|---|---|---|
| **Administrator** | `admin@coursereserve.edu` | `Admin@123` |
| **Course Coordinator (CS)** | `coord.cs@coursereserve.edu` | `Coord@123` |
| **Course Coordinator (DS & AI)** | `coord.ds@coursereserve.edu` | `Coord@123` |
| **Student** | `aarav.sharma@student.edu` | `Student@123` |
| **Student** | `maya.lin@student.edu` | `Student@123` |
| **Student** | `liam.oconnor@student.edu` | `Student@123` |
| **Student** | `sara.ahmed@student.edu` | `Student@123` |

---

## Testing

Run the complete Python `unittest` suite (models, authentication, JWT revocation, RBAC/IDOR, catalogue, eligibility, reservation concurrency, waitlist auto-promotion, and admin APIs):

```powershell
backend\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v
```

Verify the frontend production bundle compiles cleanly:

```bash
npm --prefix frontend run build
```

---

## Documentation

- [Software Requirements Specification (SRS)](./docs/SRS.md)
- [Entity-Relationship Diagram](./docs/ER_DIAGRAM.md)
- [Use Cases Specification](./docs/USE_CASES.md)
- [Test Plan](./docs/TEST_PLAN.md)

---

## Known Limitations

- **Single-Process JWT Blocklist**: Logout token revocation (`backend/app/utils/token_blocklist.py`) uses a thread-safe in-memory TTL store, so revoked tokens are cleared on server restart and are not shared across multiple separate worker processes without an external Redis/database store.
- **Test Suite Database Engine**: Automated `backend/tests/` execute against isolated SQLite databases (`TestingConfig`), while MySQL 8.0 row-level locking and constraints are verified during live development integration runs.
- **Documentation Baselines**: Documents in `docs/` currently reflect baseline specifications alongside the implementation.

---

## Future Improvements

- Back the JWT revocation blocklist with Redis or a persisted database table for multi-worker production horizontal scaling.
- Add optional SMTP/transactional email delivery alongside existing in-app notifications.
- Expand `docs/` with full OpenAPI/Swagger interactive endpoint specs and automated CI/CD GitHub Actions workflows.

---

## License

This project is licensed under the MIT License — see [LICENSE](./LICENSE) for details.
