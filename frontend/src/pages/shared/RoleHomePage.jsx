import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { getRoleLabel } from '../../utils/formatters';

const ROLE_SUMMARIES = {
  student: {
    heading: 'Student Portal Workspace',
    description:
      'Your student session is authenticated and protected. Course browsing, reservation workflows, waitlists, and notifications will be connected here in upcoming phases.',
    capabilities: [
      'Student authentication and JWT session protection verified',
      'Academic profile, programme, semester, and prerequisite visibility active',
      'Restricted from coordinator and administrator endpoints',
    ],
  },
  coordinator: {
    heading: 'Coordinator Portal Workspace',
    description:
      'Your course coordinator session is authenticated. Course offering controls, enrolment rosters, waitlist oversight, and reports will be connected here in upcoming phases.',
    capabilities: [
      'Coordinator JWT session and department profile verified',
      'Profile and password management active',
      'Restricted from administrator-only system controls',
    ],
  },
  admin: {
    heading: 'Administrator Portal Workspace',
    description:
      'Your administrator session is authenticated. User governance, category/course administration, reservation oversight, and audit logs will be connected here in upcoming phases.',
    capabilities: [
      'Administrator JWT session and role guard verified',
      'Account profile and password security active',
      'Protected from student and unauthenticated access',
    ],
  },
};

export default function RoleHomePage({ expectedRole }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const summary = ROLE_SUMMARIES[expectedRole] || ROLE_SUMMARIES.student;

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div>
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-2 mb-4">
        <div>
          <span className="badge rounded-pill badge-soft-purple px-3 py-2 mb-2">
            {getRoleLabel(user?.role)} Access Verified
          </span>
          <h1 className="h3 fw-bold mb-1">{summary.heading}</h1>
          <p className="text-muted mb-0">Welcome, {user?.full_name}.</p>
        </div>
      </div>

      <div className="surface-card p-4 p-md-5 mb-4">
        <p className="mb-4">{summary.description}</p>

        <div className="row g-3 mb-4">
          <div className="col-md-4">
            <div className="p-3 rounded-3 border bg-light-subtle h-100">
              <div className="small text-muted">Account Role</div>
              <div className="fw-bold">{getRoleLabel(user?.role)}</div>
            </div>
          </div>
          <div className="col-md-4">
            <div className="p-3 rounded-3 border bg-light-subtle h-100">
              <div className="small text-muted">Registered Email</div>
              <div className="fw-bold text-break">{user?.email}</div>
            </div>
          </div>
          <div className="col-md-4">
            <div className="p-3 rounded-3 border bg-light-subtle h-100">
              <div className="small text-muted">
                {user?.role === 'student'
                  ? 'Student ID & Programme'
                  : user?.role === 'coordinator'
                  ? 'Employee ID & Department'
                  : 'Account Status'}
              </div>
              <div className="fw-bold">
                {user?.role === 'student'
                  ? `${user?.student?.student_number || '—'} · ${user?.student?.programme || '—'}`
                  : user?.role === 'coordinator'
                  ? `${user?.coordinator?.employee_id || '—'} · ${user?.coordinator?.department || '—'}`
                  : user?.is_active
                  ? 'Active Administrator'
                  : 'Inactive'}
              </div>
            </div>
          </div>
        </div>

        <h2 className="h6 fw-bold mb-2">Verified Phase 8 Access Controls</h2>
        <ul className="list-unstyled d-flex flex-column gap-2 mb-4">
          {summary.capabilities.map((item, idx) => (
            <li key={idx} className="d-flex align-items-center gap-2 small">
              <i className="bi bi-check-circle-fill" style={{ color: 'var(--brand-primary)' }} />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <div className="d-flex flex-wrap gap-2">
          <Link to="/profile" className="btn btn-brand">
            <i className="bi bi-person-gear me-2" />
            Manage My Profile
          </Link>
          <button type="button" className="btn btn-brand-outline" onClick={handleLogout}>
            <i className="bi bi-box-arrow-right me-2" />
            Log out
          </button>
        </div>
      </div>
    </div>
  );
}
