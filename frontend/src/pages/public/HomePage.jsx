import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { getRoleHomePath } from '../../utils/formatters';

export default function HomePage() {
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const [quickEmail, setQuickEmail] = useState('');

  const handleQuickStart = (event) => {
    event.preventDefault();
    navigate('/register', {
      state: quickEmail.trim() ? { prefillEmail: quickEmail.trim() } : undefined,
    });
  };

  return (
    <>
      <section className="hero-section py-5">
        <div className="container py-lg-4">
          <div className="row align-items-center g-4 g-lg-5">
            <div className="col-lg-6">
              <span className="badge rounded-pill badge-soft-purple px-3 py-2 mb-3">
                EduReserve · Learn. Explore. Reserve.
              </span>
              <h1 className="display-5 fw-bold mb-3">
                Learn. Explore.{' '}
                <span className="hero-highlight">Reserve.</span>
              </h1>
              <p className="lead mb-4" style={{ color: '#E2E8F0' }}>
                EduReserve is a smart online course reservation platform. Verify prerequisites automatically, track live seat availability, and manage reservations and waitlists in one clean academic portal.
              </p>

              <ul className="list-unstyled d-flex flex-column gap-2 mb-4" style={{ color: '#F1F5F9' }}>
                <li className="d-flex align-items-center gap-2">
                  <i className="bi bi-check-circle-fill" style={{ color: '#60A5FA' }} />
                  <span>Instant prerequisite, programme, and semester eligibility checks</span>
                </li>
                <li className="d-flex align-items-center gap-2">
                  <i className="bi bi-check-circle-fill" style={{ color: '#60A5FA' }} />
                  <span>Concurrency-safe seat booking with zero overbooking</span>
                </li>
                <li className="d-flex align-items-center gap-2">
                  <i className="bi bi-check-circle-fill" style={{ color: '#60A5FA' }} />
                  <span>Automatic FIFO waitlist promotion and in-app updates</span>
                </li>
              </ul>

              {isAuthenticated && user ? (
                <div className="d-flex flex-wrap gap-3">
                  <Link to={getRoleHomePath(user.role)} className="btn btn-brand btn-lg">
                    Open My Portal
                  </Link>
                  <Link
                    to={user.role === 'student' ? '/student/courses' : '/courses'}
                    className="btn btn-brand-outline btn-lg"
                  >
                    Browse Courses
                  </Link>
                </div>
              ) : (
                <form onSubmit={handleQuickStart} className="row g-2 align-items-center">
                  <div className="col-sm-7">
                    <label htmlFor="heroEmailInput" className="visually-hidden">
                      Enter university email address
                    </label>
                    <input
                      id="heroEmailInput"
                      type="email"
                      className="form-control form-control-lg bg-white"
                      placeholder="Enter university email address"
                      value={quickEmail}
                      onChange={(e) => setQuickEmail(e.target.value)}
                    />
                  </div>
                  <div className="col-sm-5 d-grid">
                    <button type="submit" className="btn btn-brand btn-lg">
                      Get started
                    </button>
                  </div>
                  <div className="col-12 mt-2 d-flex flex-wrap align-items-center gap-3 small text-muted">
                    <Link to="/courses" className="fw-semibold text-decoration-none">
                      Browse Course Catalogue
                    </Link>
                    <span>·</span>
                    <span>
                      Already registered?{' '}
                      <Link to="/login" className="fw-semibold text-decoration-none">
                        Sign in
                      </Link>
                    </span>
                  </div>
                </form>
              )}
            </div>

            <div className="col-lg-6">
              <div className="hero-showcase-card">
                <div className="floating-stat-pill mb-4" style={{ maxWidth: '300px' }}>
                  <div className="d-flex justify-content-between align-items-center gap-2 small fw-semibold mb-1">
                    <span>Your Learning Journey</span>
                    <span className="badge rounded-pill badge-soft-brand">Ready</span>
                  </div>
                  <p className="small text-muted mb-2">
                    Explore courses and plan your future.
                  </p>
                  <div className="progress" style={{ height: '8px', borderRadius: '999px' }}>
                    <div
                      className="progress-bar"
                      role="progressbar"
                      style={{ width: '78%', backgroundColor: 'var(--brand-primary)' }}
                      aria-valuenow={78}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    />
                  </div>
                </div>

                <div className="p-3 rounded-4 mb-4" style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}>
                  <div
                    className="small text-uppercase fw-semibold mb-1"
                    style={{ color: '#DBEAFE', letterSpacing: '0.04em' }}
                  >
                    WELCOME TO EDURESERVE
                  </div>
                  <h2 className="h4 text-white fw-bold mb-1">Your Future Starts Here</h2>
                  <div className="small fw-semibold mb-2" style={{ color: '#E0F2FE' }}>
                    Discover. Learn. Achieve.
                  </div>
                  <p className="small mb-0" style={{ color: 'rgba(255, 255, 255, 0.92)' }}>
                    Find the right courses, check eligibility, reserve your seat, and manage your learning journey in one place.
                  </p>
                </div>

                <div className="floating-stat-pill ms-auto" style={{ maxWidth: '280px' }}>
                  <div className="small text-muted mb-1">One Platform for Everyone</div>
                  <div className="h5 fw-bold mb-1" style={{ color: 'var(--ink-heading)' }}>
                    3 Academic Roles
                  </div>
                  <div className="small fw-semibold" style={{ color: 'var(--brand-primary)' }}>
                    Student • Coordinator • Admin
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="py-5 features-section">
        <div className="container py-2">
          <div className="text-center mb-4">
            <h2 className="h4 fw-bold mb-2">Built for Every Academic Role</h2>
            <p className="text-muted mb-0">
              Dedicated access controls ensure students, coordinators, and administrators only see authorized workflows.
            </p>
          </div>
          <div className="row g-4">
            <div className="col-md-4">
              <div className="surface-card p-4 h-100">
                <div className="badge rounded-pill badge-soft-purple mb-3">Students</div>
                <h3 className="h5 fw-bold">Self-Service Registration</h3>
                <p className="text-muted small mb-0">
                  Register with your programme and current semester, keep your academic profile up to date, and reserve eligible seats securely.
                </p>
              </div>
            </div>
            <div className="col-md-4">
              <div className="surface-card p-4 h-100">
                <div className="badge rounded-pill badge-soft-purple mb-3">Course Coordinators</div>
                <h3 className="h5 fw-bold">Offering & Waitlist Oversight</h3>
                <p className="text-muted small mb-0">
                  Sign in with staff credentials to manage course offerings, registration windows, prerequisites, and waitlists.
                </p>
              </div>
            </div>
            <div className="col-md-4">
              <div className="surface-card p-4 h-100">
                <div className="badge rounded-pill badge-soft-purple mb-3">Administrators</div>
                <h3 className="h5 fw-bold">Governance & Audit Visibility</h3>
                <p className="text-muted small mb-0">
                  Manage courses, user roles, platform capacity rules, and security audit trails from a protected admin workspace.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
