import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertBanner,
  EmptyState,
  LoadingSpinner,
  StatCard,
  StatusBadge,
} from '../../components';
import { useAuth } from '../../hooks/useAuth';
import { fetchOfferings } from '../../services/offeringService';
import { fetchAllReservations } from '../../services/reservationService';
import { formatDateTime } from '../../utils/formatters';
import { extractApiError } from '../../utils/validators';

export default function CoordinatorDashboardPage() {
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [offerings, setOfferings] = useState([]);
  const [recentReservations, setRecentReservations] = useState([]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [offRes, resData] = await Promise.all([
        fetchOfferings({ my_offerings: 'true', include_all: 'true', page: 1, per_page: 50 }),
        fetchAllReservations({ page: 1, per_page: 8 }),
      ]);
      setOfferings(offRes.items);
      setRecentReservations(resData.items);
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Unable to load coordinator dashboard.').message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading) {
    return <LoadingSpinner label="Loading coordinator dashboard..." />;
  }

  const coordinator = user?.coordinator || {};
  const totalCapacity = offerings.reduce((sum, off) => sum + (off.capacity || 0), 0);
  const totalConfirmed = offerings.reduce((sum, off) => sum + (off.confirmed_count || 0), 0);
  const totalAvailable = offerings.reduce((sum, off) => sum + (off.available_seats || 0), 0);
  const totalWaitlisted = offerings.reduce((sum, off) => sum + (off.waitlisted_count || 0), 0);
  const openOfferingsCount = offerings.filter((off) => off.status === 'Open').length;

  return (
    <div>
      {/* Profile & Department Header */}
      <div className="surface-card p-4 mb-4">
        <div className="d-flex flex-column flex-lg-row align-items-lg-center justify-content-between gap-3">
          <div>
            <span className="badge rounded-pill badge-soft-purple px-3 py-2 mb-2">
              EduReserve · Course Coordinator Portal
            </span>
            <h1 className="h3 fw-bold mb-1">Welcome, {user?.full_name}</h1>
            <div className="d-flex flex-wrap gap-3 small text-muted mt-1">
              <span>
                <i className="bi bi-person-badge me-1" />
                Employee ID: <strong className="text-dark">{coordinator.employee_id || '—'}</strong>
              </span>
              <span>
                <i className="bi bi-building me-1" />
                Department: <strong className="text-dark">{coordinator.department || '—'}</strong>
              </span>
              <span>
                <i className="bi bi-award me-1" />
                Designation: <strong className="text-dark">{coordinator.designation || '—'}</strong>
              </span>
            </div>
          </div>

          <div className="d-flex flex-wrap gap-2">
            <Link to="/coordinator/offerings" className="btn btn-brand">
              <i className="bi bi-plus-circle me-2" />
              Manage Offerings
            </Link>
            <Link to="/coordinator/waitlists" className="btn btn-brand-outline">
              <i className="bi bi-hourglass-split me-2" />
              Waitlists ({totalWaitlisted})
            </Link>
            <Link to="/coordinator/reports" className="btn btn-brand-outline">
              <i className="bi bi-bar-chart-line me-2" />
              Reports
            </Link>
          </div>
        </div>
      </div>

      <AlertBanner variant="danger" message={errorMsg} onClose={() => setErrorMsg('')} />

      {/* Metric Cards */}
      <div className="row g-3 mb-4">
        <div className="col-12 col-sm-6 col-lg-3">
          <StatCard
            title="Assigned Offerings"
            value={offerings.length}
            subtitle={`${openOfferingsCount} currently open`}
            icon="bi-calendar3"
            to="/coordinator/offerings"
          />
        </div>
        <div className="col-12 col-sm-6 col-lg-3">
          <StatCard
            title="Enrolled Students"
            value={totalConfirmed}
            subtitle={`Across ${totalCapacity} total seats`}
            icon="bi-people"
            accentColor="#065f46"
            accentBg="#ecfdf5"
            to="/coordinator/enrolments"
          />
        </div>
        <div className="col-12 col-sm-6 col-lg-3">
          <StatCard
            title="Available Seats"
            value={totalAvailable}
            subtitle={`${totalConfirmed} occupied`}
            icon="bi-check2-square"
            accentColor="#075985"
            accentBg="#e0f2fe"
            to="/coordinator/offerings"
          />
        </div>
        <div className="col-12 col-sm-6 col-lg-3">
          <StatCard
            title="Pending Waitlist"
            value={totalWaitlisted}
            subtitle="FIFO waiting entries"
            icon="bi-hourglass-split"
            accentColor="#92400e"
            accentBg="#fffbeb"
            to="/coordinator/waitlists"
          />
        </div>
      </div>

      <div className="row g-4">
        {/* Assigned Offerings Summary */}
        <div className="col-lg-7">
          <div className="surface-card p-4 h-100">
            <div className="d-flex align-items-center justify-content-between gap-2 mb-3">
              <div>
                <h2 className="h5 fw-bold mb-0">Assigned Course Offerings</h2>
                <p className="text-muted small mb-0">
                  Live seat occupancy and waitlist load for your sections.
                </p>
              </div>
              <Link to="/coordinator/offerings" className="small fw-semibold text-decoration-none">
                Manage all
              </Link>
            </div>

            {offerings.length === 0 ? (
              <EmptyState
                icon="bi-calendar-plus"
                title="No Assigned Offerings"
                description="You have not been assigned any course offerings yet. Create an offering to get started."
                actionLabel="Create Offering"
                actionTo="/coordinator/offerings"
              />
            ) : (
              <div className="d-flex flex-column gap-3">
                {offerings.slice(0, 6).map((off) => {
                  const pct = off.capacity > 0 ? Math.round((off.confirmed_count / off.capacity) * 100) : 0;
                  return (
                    <div
                      key={off.id}
                      className="p-3 rounded-3 border bg-white"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-1">
                        <div className="fw-bold" style={{ color: 'var(--ink-heading)' }}>
                          {off.course?.course_code}: {off.course?.title || off.offering_code}
                        </div>
                        <div className="d-flex align-items-center gap-2">
                          <StatusBadge status={off.status} />
                          <StatusBadge status={off.mode} />
                        </div>
                      </div>
                      <div className="small text-muted mb-2">
                        {off.offering_code} · {off.term} · Section {off.section} · {off.schedule}
                      </div>
                      <div className="d-flex align-items-center gap-3 mb-2">
                        <div className="progress flex-grow-1" style={{ height: '8px' }}>
                          <div
                            className="progress-bar"
                            role="progressbar"
                            style={{
                              width: `${Math.min(100, pct)}%`,
                              backgroundColor: pct >= 100 ? '#f59e0b' : 'var(--brand-primary)',
                            }}
                            aria-valuenow={pct}
                            aria-valuemin={0}
                            aria-valuemax={100}
                          />
                        </div>
                        <span className="small fw-semibold text-nowrap">
                          {off.confirmed_count}/{off.capacity} enrolled ({off.available_seats} left)
                        </span>
                      </div>
                      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 small">
                        <span className="text-muted">
                          Waitlisted: <strong className="text-dark">{off.waitlisted_count}</strong>
                        </span>
                        <div className="d-flex gap-2">
                          <Link
                            to={`/coordinator/enrolments?offering_id=${off.id}`}
                            className="text-decoration-none fw-semibold"
                          >
                            Enrolments
                          </Link>
                          <span className="text-muted">·</span>
                          <Link
                            to={`/coordinator/waitlists?offering_id=${off.id}`}
                            className="text-decoration-none fw-semibold"
                          >
                            Waitlist
                          </Link>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Recent Reservation Activity */}
        <div className="col-lg-5">
          <div className="surface-card p-4 h-100">
            <div className="d-flex align-items-center justify-content-between mb-3">
              <h2 className="h5 fw-bold mb-0">Recent Reservation Activity</h2>
              <Link to="/coordinator/enrolments" className="small fw-semibold text-decoration-none">
                View all
              </Link>
            </div>

            {recentReservations.length === 0 ? (
              <div className="text-muted small py-2">
                No reservation activity recorded yet for your offerings.
              </div>
            ) : (
              <div className="d-flex flex-column gap-2">
                {recentReservations.map((res) => (
                  <div
                    key={res.id}
                    className="p-3 rounded-3 border bg-light-subtle"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="d-flex align-items-center justify-content-between gap-2 mb-1">
                      <span className="fw-semibold small" style={{ color: 'var(--ink-heading)' }}>
                        {res.student?.full_name || 'Student'} ({res.student?.student_number || '—'})
                      </span>
                      <StatusBadge status={res.status} />
                    </div>
                    <div className="small text-muted">
                      {res.offering?.offering_code} · {res.reservation_code}
                    </div>
                    <div className="small text-muted" style={{ fontSize: '0.75rem' }}>
                      {formatDateTime(res.reserved_at)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
