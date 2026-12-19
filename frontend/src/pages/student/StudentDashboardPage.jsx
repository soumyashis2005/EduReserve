import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertBanner,
  EmptyState,
  LoadingSpinner,
  OfferingEligibilityModal,
  StatCard,
  StatusBadge,
} from '../../components';
import { useAuth } from '../../hooks/useAuth';
import { useNotifications } from '../../hooks/useNotifications';
import { fetchNotifications } from '../../services/notificationService';
import { fetchOfferings } from '../../services/offeringService';
import { fetchMyReservations } from '../../services/reservationService';
import { fetchMyWaitlist } from '../../services/waitlistService';
import { formatDate, formatDateTime } from '../../utils/formatters';
import { extractApiError } from '../../utils/validators';

export default function StudentDashboardPage() {
  const { user } = useAuth();
  const { setUnreadCount } = useNotifications();

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [reservations, setReservations] = useState([]);
  const [totalReservations, setTotalReservations] = useState(0);
  const [waitlistEntries, setWaitlistEntries] = useState([]);
  const [offerings, setOfferings] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadTotal, setUnreadTotal] = useState(0);
  const [selectedOffering, setSelectedOffering] = useState(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [resData, waitData, offData, notifData] = await Promise.all([
        fetchMyReservations({ page: 1, per_page: 50 }),
        fetchMyWaitlist({ page: 1, per_page: 20, status: 'Waiting' }),
        fetchOfferings({ page: 1, per_page: 6 }),
        fetchNotifications({ page: 1, per_page: 5 }),
      ]);
      setReservations(resData.items);
      setTotalReservations(resData.meta.total ?? resData.items.length);
      setWaitlistEntries(waitData.items);
      setOfferings(offData.items);
      setNotifications(notifData.items);
      setUnreadTotal(notifData.unreadCount);
      setUnreadCount(notifData.unreadCount);
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Unable to load your student dashboard.').message);
    } finally {
      setLoading(false);
    }
  }, [setUnreadCount]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleReserved = (reservation, message) => {
    setSelectedOffering(null);
    setActionSuccess(
      `${message} (${reservation.reservation_code} — ${reservation.status})`
    );
    loadDashboard();
  };

  if (loading) {
    return <LoadingSpinner label="Loading your student dashboard..." />;
  }

  const confirmedCount = reservations.filter((r) => r.status === 'Confirmed').length;
  const waitlistedCount = reservations.filter((r) => r.status === 'Waitlisted').length;
  const student = user?.student || {};

  return (
    <div>
      {/* Header & Student Profile Banner */}
      <div className="surface-card p-4 mb-4">
        <div className="d-flex flex-column flex-lg-row align-items-lg-center justify-content-between gap-3">
          <div>
            <span className="badge rounded-pill badge-soft-purple px-3 py-2 mb-2">
              EduReserve · Student Portal
            </span>
            <h1 className="h3 fw-bold mb-1">Welcome back, {user?.full_name}</h1>
            <div className="d-flex flex-wrap gap-3 small text-muted mt-1">
              <span>
                <i className="bi bi-person-badge me-1" />
                ID: <strong className="text-dark">{student.student_number || '—'}</strong>
              </span>
              <span>
                <i className="bi bi-mortarboard me-1" />
                Programme: <strong className="text-dark">{student.programme || '—'}</strong>
              </span>
              <span>
                <i className="bi bi-layers me-1" />
                Semester: <strong className="text-dark">{student.semester || '—'}</strong>
              </span>
              <span>
                <i className="bi bi-award me-1" />
                Completed Prerequisites:{' '}
                <strong className="text-dark">{user?.completed_courses?.length || 0}</strong>
              </span>
            </div>
          </div>

          <div className="d-flex flex-wrap gap-2">
            <Link to="/student/courses" className="btn btn-brand">
              <i className="bi bi-journal-bookmark me-2" />
              Browse Courses
            </Link>
            <Link to="/student/reservations" className="btn btn-brand-outline">
              <i className="bi bi-journal-check me-2" />
              My Reservations
            </Link>
            <Link to="/student/notifications" className="btn btn-brand-outline">
              <i className="bi bi-bell me-2" />
              Notifications
              {unreadTotal > 0 && (
                <span className="badge rounded-pill text-bg-danger ms-2">{unreadTotal}</span>
              )}
            </Link>
            <Link to="/student/profile" className="btn btn-brand-outline">
              <i className="bi bi-person-gear me-2" />
              My Profile
            </Link>
          </div>
        </div>
      </div>

      <AlertBanner variant="danger" message={errorMsg} onClose={() => setErrorMsg('')} />
      <AlertBanner
        variant="success"
        message={actionSuccess}
        onClose={() => setActionSuccess('')}
      />

      {/* Key Metrics */}
      <div className="row g-3 mb-4">
        <div className="col-12 col-sm-6 col-lg-3">
          <StatCard
            title="Total Reservations"
            value={totalReservations}
            subtitle="All reservation records"
            icon="bi-journal-text"
            to="/student/reservations"
          />
        </div>
        <div className="col-12 col-sm-6 col-lg-3">
          <StatCard
            title="Confirmed Seats"
            value={confirmedCount}
            subtitle="Active enrolments"
            icon="bi-check-circle"
            accentColor="#065f46"
            accentBg="#ecfdf5"
            to="/student/reservations?status=Confirmed"
          />
        </div>
        <div className="col-12 col-sm-6 col-lg-3">
          <StatCard
            title="Waitlisted"
            value={waitlistedCount}
            subtitle={
              waitlistEntries.length > 0
                ? `Top position #${Math.min(...waitlistEntries.map((w) => w.queue_position))}`
                : 'FIFO waitlist queue'
            }
            icon="bi-hourglass-split"
            accentColor="#92400e"
            accentBg="#fffbeb"
            to="/student/reservations?status=Waitlisted"
          />
        </div>
        <div className="col-12 col-sm-6 col-lg-3">
          <StatCard
            title="Unread Alerts"
            value={unreadTotal}
            subtitle="Reservation & waitlist updates"
            icon="bi-bell"
            accentColor="#1e40af"
            accentBg="#dbeafe"
            to="/student/notifications"
          />
        </div>
      </div>

      <div className="row g-4">
        {/* Upcoming Course Offerings */}
        <div className="col-lg-7">
          <div className="surface-card p-4 h-100">
            <div className="d-flex align-items-center justify-content-between gap-2 mb-3">
              <div>
                <h2 className="h5 fw-bold mb-0">Upcoming Course Offerings</h2>
                <p className="text-muted small mb-0">
                  Check eligibility and seat availability for open academic sections.
                </p>
              </div>
              <Link to="/student/courses" className="small fw-semibold text-decoration-none text-nowrap">
                Full Catalogue <i className="bi bi-arrow-right ms-1" />
              </Link>
            </div>

            {offerings.length === 0 ? (
              <EmptyState
                icon="bi-calendar-x"
                title="No Open Offerings"
                description="There are currently no open course offerings available for registration."
              />
            ) : (
              <div className="d-flex flex-column gap-3">
                {offerings.map((off) => {
                  const course = off.course || {};
                  const isFull = off.available_seats <= 0;
                  return (
                    <div
                      key={off.id}
                      className="p-3 rounded-3 border bg-white d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-3"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <div>
                        <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                          <span className="fw-bold small" style={{ color: 'var(--brand-primary)' }}>
                            {course.course_code || off.offering_code}
                          </span>
                          <StatusBadge status={off.mode} />
                          <span className="small text-muted">
                            {off.term} · Sec {off.section}
                          </span>
                        </div>
                        <div className="fw-semibold" style={{ color: 'var(--ink-heading)' }}>
                          {course.title || off.offering_code}
                        </div>
                        <div className="small text-muted mt-1">
                          <i className="bi bi-clock me-1" />
                          {off.schedule} ·{' '}
                          <span className={isFull ? 'text-warning fw-semibold' : 'text-success fw-semibold'}>
                            {off.available_seats} / {off.capacity} seats left
                          </span>
                        </div>
                      </div>

                      <div className="flex-shrink-0">
                        <button
                          type="button"
                          className={`btn btn-sm ${isFull ? 'btn-brand-outline' : 'btn-brand'}`}
                          onClick={() => setSelectedOffering(off)}
                        >
                          {isFull ? 'Check / Waitlist' : 'Check & Reserve'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Recent Notifications & Recent Reservations */}
        <div className="col-lg-5 d-flex flex-column gap-4">
          <div className="surface-card p-4">
            <div className="d-flex align-items-center justify-content-between mb-3">
              <h2 className="h5 fw-bold mb-0">Recent Notifications</h2>
              <Link to="/student/notifications" className="small fw-semibold text-decoration-none">
                View all
              </Link>
            </div>

            {notifications.length === 0 ? (
              <div className="text-muted small py-2">
                No notifications yet. Reservation and waitlist updates will appear here.
              </div>
            ) : (
              <div className="d-flex flex-column gap-2">
                {notifications.map((notif) => (
                  <div
                    key={notif.id}
                    className={`p-3 rounded-3 border ${notif.is_read ? 'bg-white' : 'bg-light'}`}
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="d-flex align-items-center justify-content-between gap-2 mb-1">
                      <span className="fw-semibold small" style={{ color: 'var(--ink-heading)' }}>
                        {notif.title}
                      </span>
                      {!notif.is_read && (
                        <span className="badge rounded-pill badge-soft-purple">New</span>
                      )}
                    </div>
                    <p className="small text-muted mb-1">{notif.message}</p>
                    <div className="small text-muted" style={{ fontSize: '0.75rem' }}>
                      {formatDateTime(notif.created_at)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="surface-card p-3 p-sm-4">
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
              <h2 className="h5 fw-bold mb-0">Recent Reservations</h2>
              <Link to="/student/reservations" className="small fw-semibold text-decoration-none">
                Manage all
              </Link>
            </div>

            {reservations.length === 0 ? (
              <div className="text-muted small py-2">
                You have not reserved any courses yet. Select an upcoming offering to get started.
              </div>
            ) : (
              <div className="d-flex flex-column gap-2">
                {reservations.slice(0, 4).map((res) => {
                  const course = res.offering?.course || {};
                  return (
                    <Link
                      key={res.id}
                      to={`/student/reservations/${res.id}`}
                      className="recent-reservation-item"
                    >
                      <div className="recent-reservation-info">
                        <div className="recent-reservation-title">
                          {course.course_code ? `${course.course_code} — ${course.title}` : res.reservation_code}
                        </div>
                        <div className="recent-reservation-meta">
                          {res.reservation_code} · {formatDate(res.reserved_at)}
                        </div>
                      </div>
                      <span className="recent-reservation-badge">
                        <StatusBadge
                          status={res.status}
                          label={
                            res.status === 'Waitlisted' && res.waitlist_position
                              ? `Waitlisted #${res.waitlist_position}`
                              : res.status
                          }
                        />
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <OfferingEligibilityModal
        offering={selectedOffering}
        onClose={() => setSelectedOffering(null)}
        onReserved={handleReserved}
      />
    </div>
  );
}
