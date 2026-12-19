import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertBanner,
  LoadingSpinner,
  StatCard,
  StatusBadge,
} from '../../components';
import { useAuth } from '../../hooks/useAuth';
import { fetchAdminDashboard } from '../../services/adminService';
import { formatDateTime } from '../../utils/formatters';
import { extractApiError } from '../../utils/validators';

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [dashboard, setDashboard] = useState(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const data = await fetchAdminDashboard();
      setDashboard(data);
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Unable to load administrator dashboard.').message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading) {
    return <LoadingSpinner label="Loading administrator dashboard..." />;
  }

  const m = dashboard?.metrics || {};
  const recentActivity = dashboard?.recent_activity || [];
  const recentReservations = dashboard?.recent_reservations || [];

  return (
    <div>
      {/* Header Banner */}
      <div className="surface-card p-4 mb-4">
        <div className="d-flex flex-column flex-lg-row align-items-lg-center justify-content-between gap-3">
          <div>
            <span className="badge rounded-pill badge-soft-purple px-3 py-2 mb-2">
              EduReserve · System Administrator Portal
            </span>
            <h1 className="h3 fw-bold mb-1">Welcome, {user?.full_name}</h1>
            <p className="text-muted small mb-0">
              Monitor platform-wide enrolments, manage user roles &amp; categories, and audit system activity.
            </p>
          </div>
          <div className="d-flex flex-wrap gap-2">
            <Link to="/admin/users" className="btn btn-brand">
              <i className="bi bi-people me-2" />
              Users &amp; Roles
            </Link>
            <Link to="/admin/courses" className="btn btn-brand-outline">
              <i className="bi bi-book me-2" />
              Manage Courses
            </Link>
            <Link to="/admin/audit-logs" className="btn btn-brand-outline">
              <i className="bi bi-shield-check me-2" />
              Audit Logs
            </Link>
          </div>
        </div>
      </div>

      <AlertBanner variant="danger" message={errorMsg} onClose={() => setErrorMsg('')} />

      {/* Primary KPI Grid */}
      <div className="row g-3 mb-4">
        <div className="col-12 col-sm-6 col-lg-3">
          <StatCard
            title="Total Users"
            value={m.total_users ?? 0}
            subtitle={`${m.active_users ?? 0} active · ${m.total_admins ?? 0} admin(s)`}
            icon="bi-people"
            to="/admin/users"
          />
        </div>
        <div className="col-12 col-sm-6 col-lg-3">
          <StatCard
            title="Students"
            value={m.total_students ?? 0}
            subtitle={`${m.total_coordinators ?? 0} course coordinators`}
            icon="bi-mortarboard"
            accentColor="#075985"
            accentBg="#e0f2fe"
            to="/admin/users?role=student"
          />
        </div>
        <div className="col-12 col-sm-6 col-lg-3">
          <StatCard
            title="Courses & Offerings"
            value={`${m.total_courses ?? 0} / ${m.total_offerings ?? 0}`}
            subtitle={`${m.published_courses ?? 0} published · ${m.open_offerings ?? 0} open`}
            icon="bi-book"
            accentColor="#1e40af"
            accentBg="#dbeafe"
            to="/admin/courses"
          />
        </div>
        <div className="col-12 col-sm-6 col-lg-3">
          <StatCard
            title="Seat Utilization"
            value={`${m.seat_utilization_pct ?? 0}%`}
            subtitle={`${m.occupied_seats ?? 0}/${m.total_capacity ?? 0} seats occupied`}
            icon="bi-pie-chart"
            accentColor="#065f46"
            accentBg="#ecfdf5"
            to="/admin/reports"
          />
        </div>
      </div>

      {/* Reservation Breakdown Row */}
      <div className="row g-3 mb-4">
        <div className="col-12 col-sm-6 col-lg-3">
          <StatCard
            title="Confirmed Reservations"
            value={m.confirmed_reservations ?? 0}
            subtitle="Active seats held"
            icon="bi-check-circle"
            accentColor="#065f46"
            accentBg="#ecfdf5"
            to="/admin/reservations?status=Confirmed"
          />
        </div>
        <div className="col-12 col-sm-6 col-lg-3">
          <StatCard
            title="Waitlisted Students"
            value={m.active_waitlist_entries ?? m.waitlisted_reservations ?? 0}
            subtitle="Queued in FIFO order"
            icon="bi-hourglass-split"
            accentColor="#92400e"
            accentBg="#fffbeb"
            to="/admin/reservations?status=Waitlisted"
          />
        </div>
        <div className="col-12 col-sm-6 col-lg-3">
          <StatCard
            title="Cancelled"
            value={m.cancelled_reservations ?? 0}
            subtitle="Released reservations"
            icon="bi-x-circle"
            accentColor="#4b5563"
            accentBg="#f3f4f6"
            to="/admin/reservations?status=Cancelled"
          />
        </div>
        <div className="col-12 col-sm-6 col-lg-3">
          <StatCard
            title="Categories"
            value={m.total_categories ?? 0}
            subtitle="Academic subject areas"
            icon="bi-tags"
            to="/admin/categories"
          />
        </div>
      </div>

      {/* Utilization Progress & Activity */}
      <div className="surface-card p-4 mb-4">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
          <h2 className="h6 fw-bold mb-0">Overall Seat Utilization</h2>
          <span className="small fw-semibold">
            {m.occupied_seats ?? 0} confirmed · {m.available_seats ?? 0} available ·{' '}
            {m.total_capacity ?? 0} total capacity
          </span>
        </div>
        <div className="progress" style={{ height: '12px', borderRadius: '999px' }}>
          <div
            className="progress-bar"
            role="progressbar"
            style={{
              width: `${Math.min(100, m.seat_utilization_pct || 0)}%`,
              backgroundColor: 'var(--brand-primary)',
            }}
            aria-valuenow={m.seat_utilization_pct || 0}
            aria-valuemin={0}
            aria-valuemax={100}
          />
        </div>
      </div>

      <div className="row g-4">
        <div className="col-lg-6">
          <div className="surface-card p-4 h-100">
            <div className="d-flex align-items-center justify-content-between mb-3">
              <h2 className="h5 fw-bold mb-0">Recent System Activity</h2>
              <Link to="/admin/audit-logs" className="small fw-semibold text-decoration-none">
                Full audit log
              </Link>
            </div>
            {recentActivity.length === 0 ? (
              <div className="text-muted small">No audit events recorded yet.</div>
            ) : (
              <div className="d-flex flex-column gap-2">
                {recentActivity.map((log) => (
                  <div
                    key={log.id}
                    className="p-3 rounded-3 border bg-light-subtle small"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="d-flex flex-wrap justify-content-between gap-2 mb-1">
                      <span className="badge rounded-pill badge-soft-purple">{log.action}</span>
                      <span className="text-muted">{formatDateTime(log.created_at)}</span>
                    </div>
                    <div className="fw-semibold" style={{ color: 'var(--ink-heading)' }}>
                      {log.actor_name} {log.actor_email ? `(${log.actor_email})` : ''}
                    </div>
                    <div className="text-muted">{log.details}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="col-lg-6">
          <div className="surface-card p-4 h-100">
            <div className="d-flex align-items-center justify-content-between mb-3">
              <h2 className="h5 fw-bold mb-0">Recent Reservations</h2>
              <Link to="/admin/reservations" className="small fw-semibold text-decoration-none">
                Manage all
              </Link>
            </div>
            {recentReservations.length === 0 ? (
              <div className="text-muted small">No reservations recorded yet.</div>
            ) : (
              <div className="d-flex flex-column gap-2">
                {recentReservations.map((res) => (
                  <div
                    key={res.id}
                    className="p-3 rounded-3 border bg-white d-flex justify-content-between align-items-center gap-2 small"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="min-w-0">
                      <div className="fw-bold text-truncate" style={{ color: 'var(--ink-heading)' }}>
                        {res.student?.full_name || 'Student'} · {res.offering?.offering_code}
                      </div>
                      <div className="text-muted">
                        {res.reservation_code} · {formatDateTime(res.reserved_at)}
                      </div>
                    </div>
                    <StatusBadge status={res.status} />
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
