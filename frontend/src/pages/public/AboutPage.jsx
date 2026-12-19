import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { getRoleHomePath } from '../../utils/formatters';

export default function AboutPage() {
  const { isAuthenticated, user } = useAuth();

  return (
    <section className="py-5 catalogue-section">
      <div className="container">
        <div className="surface-card p-4 p-md-5 mb-4">
          <span className="badge rounded-pill badge-soft-purple px-3 py-2 mb-3">
            About EduReserve
          </span>
          <h1 className="h2 fw-bold mb-2">
            EduReserve — A Smart Online Course Reservation Platform
          </h1>
          <p className="fw-semibold mb-3" style={{ color: 'var(--brand-primary)' }}>
            Learn. Explore. Reserve.
          </p>
          <p className="lead text-muted mb-4" style={{ maxWidth: '760px' }}>
            EduReserve connects students, course coordinators, and academic administrators on one transparent platform backed by automated eligibility validation, atomic MySQL seat booking, and FIFO waitlist promotion.
          </p>
          <div className="d-flex flex-wrap gap-2">
            <Link to="/courses" className="btn btn-brand">
              <i className="bi bi-journal-bookmark me-2" />
              Browse Course Catalogue
            </Link>
            {isAuthenticated && user ? (
              <Link to={getRoleHomePath(user.role)} className="btn btn-brand-outline">
                Open My Portal
              </Link>
            ) : (
              <Link to="/register" className="btn btn-brand-outline">
                Register as Student
              </Link>
            )}
          </div>
        </div>

        <div className="row g-4 mb-4">
          <div className="col-md-6 col-lg-3">
            <div className="surface-card p-4 h-100">
              <div className="brand-mark mb-3">
                <i className="bi bi-shield-check" />
              </div>
              <h2 className="h5 fw-bold">Eligibility Checks</h2>
              <p className="small text-muted mb-0">
                Every reservation validates student programme, semester level, completed prerequisites, and open registration dates.
              </p>
            </div>
          </div>

          <div className="col-md-6 col-lg-3">
            <div className="surface-card p-4 h-100">
              <div className="brand-mark mb-3">
                <i className="bi bi-lock" />
              </div>
              <h2 className="h5 fw-bold">Zero Overbooking</h2>
              <p className="small text-muted mb-0">
                Database transactions and row-level locking protect the final available seat even during simultaneous student requests.
              </p>
            </div>
          </div>

          <div className="col-md-6 col-lg-3">
            <div className="surface-card p-4 h-100">
              <div className="brand-mark mb-3">
                <i className="bi bi-hourglass-split" />
              </div>
              <h2 className="h5 fw-bold">FIFO Waitlists</h2>
              <p className="small text-muted mb-0">
                When a section reaches capacity, eligible students join a fair queue and are promoted automatically on cancellation.
              </p>
            </div>
          </div>

          <div className="col-md-6 col-lg-3">
            <div className="surface-card p-4 h-100">
              <div className="brand-mark mb-3">
                <i className="bi bi-activity" />
              </div>
              <h2 className="h5 fw-bold">Audit &amp; Reporting</h2>
              <p className="small text-muted mb-0">
                Coordinators and administrators monitor seat utilization, waitlists, CSV reports, and immutable audit trails.
              </p>
            </div>
          </div>
        </div>

        <div className="surface-card p-4">
          <h2 className="h5 fw-bold mb-3">Reservation Workflow</h2>
          <div className="row g-3 small">
            <div className="col-md-4">
              <div className="p-3 rounded-3 border bg-light-subtle h-100">
                <div className="fw-bold mb-1" style={{ color: 'var(--brand-primary)' }}>
                  1. Explore Catalogue
                </div>
                <p className="text-muted mb-0">
                  Search published courses, inspect prerequisites, and review term schedules, delivery modes, and live seat counts.
                </p>
              </div>
            </div>
            <div className="col-md-4">
              <div className="p-3 rounded-3 border bg-light-subtle h-100">
                <div className="fw-bold mb-1" style={{ color: 'var(--brand-primary)' }}>
                  2. Verify &amp; Reserve
                </div>
                <p className="text-muted mb-0">
                  Run a real-time backend eligibility check and confirm your seat—or enter the waitlist if the section is full.
                </p>
              </div>
            </div>
            <div className="col-md-4">
              <div className="p-3 rounded-3 border bg-light-subtle h-100">
                <div className="fw-bold mb-1" style={{ color: 'var(--brand-primary)' }}>
                  3. Manage &amp; Track
                </div>
                <p className="text-muted mb-0">
                  View reservation numbers, track in-app notifications on promotions, and cancel anytime within the offering policy.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
