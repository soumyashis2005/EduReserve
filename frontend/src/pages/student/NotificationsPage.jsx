import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertBanner,
  EmptyState,
  LoadingSpinner,
  PaginationBar,
} from '../../components';
import { useNotifications } from '../../hooks/useNotifications';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../services/notificationService';
import { formatDateTime } from '../../utils/formatters';
import { extractApiError } from '../../utils/validators';

const TYPE_META = {
  reservation: { icon: 'bi-check-circle-fill', color: '#065f46', bg: '#ecfdf5', label: 'Reservation' },
  promotion: { icon: 'bi-arrow-up-circle-fill', color: '#1e40af', bg: '#dbeafe', label: 'Promoted' },
  waitlist: { icon: 'bi-hourglass-split', color: '#92400e', bg: '#fffbeb', label: 'Waitlist' },
  cancellation: { icon: 'bi-x-circle-fill', color: '#991b1b', bg: '#fef2f2', label: 'Cancellation' },
  system: { icon: 'bi-info-circle-fill', color: '#374151', bg: '#f3f4f6', label: 'System' },
};

export default function NotificationsPage() {
  const { unreadCount, setUnreadCount } = useNotifications();

  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ page: 1, per_page: 10, total: 0, total_pages: 1 });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const data = await fetchNotifications({
        page,
        per_page: 10,
        unread_only: unreadOnly ? 'true' : 'false',
      });
      setItems(data.items);
      setMeta(data.meta);
      setUnreadCount(data.unreadCount);
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Unable to load notifications.').message);
    } finally {
      setLoading(false);
    }
  }, [page, unreadOnly, setUnreadCount]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleMarkRead = async (notificationId) => {
    setBusyId(notificationId);
    setErrorMsg('');
    try {
      await markNotificationRead(notificationId);
      setItems((prev) =>
        prev
          .map((item) => (item.id === notificationId ? { ...item, is_read: true } : item))
          .filter((item) => (!unreadOnly ? true : !item.is_read))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Unable to mark notification as read.').message);
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    setErrorMsg('');
    try {
      const res = await markAllNotificationsRead();
      setUnreadCount(0);
      setSuccessMsg(`Marked ${res.updated_count ?? 0} notification(s) as read.`);
      await loadNotifications();
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Unable to mark all notifications as read.').message);
    } finally {
      setMarkingAll(false);
    }
  };

  const handleFilterChange = (onlyUnread) => {
    setUnreadOnly(onlyUnread);
    setPage(1);
  };

  return (
    <div>
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3 mb-4">
        <div>
          <div className="d-flex align-items-center gap-2 mb-1">
            <h1 className="h3 fw-bold mb-0">Notifications</h1>
            <span className={`badge rounded-pill ${unreadCount > 0 ? 'text-bg-danger' : 'badge-soft-purple'}`}>
              {unreadCount} Unread
            </span>
          </div>
          <p className="text-muted mb-0">
            Stay updated on your EduReserve seat confirmations, waitlist positions, promotions, and cancellations.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-brand-outline align-self-start"
          disabled={unreadCount === 0 || markingAll}
          onClick={handleMarkAllRead}
        >
          {markingAll ? (
            <>
              <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true" />
              Marking all...
            </>
          ) : (
            <>
              <i className="bi bi-check2-all me-2" />
              Mark all as read
            </>
          )}
        </button>
      </div>

      <AlertBanner variant="success" message={successMsg} onClose={() => setSuccessMsg('')} />
      <AlertBanner variant="danger" message={errorMsg} onClose={() => setErrorMsg('')} />

      {/* Filter Pills */}
      <div className="d-flex gap-2 mb-4">
        <button
          type="button"
          className={`btn btn-sm ${!unreadOnly ? 'btn-brand' : 'btn-brand-outline'}`}
          onClick={() => handleFilterChange(false)}
        >
          All Notifications
        </button>
        <button
          type="button"
          className={`btn btn-sm ${unreadOnly ? 'btn-brand' : 'btn-brand-outline'}`}
          onClick={() => handleFilterChange(true)}
        >
          Unread Only ({unreadCount})
        </button>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading your notifications..." />
      ) : items.length === 0 ? (
        <EmptyState
          icon="bi-bell-slash"
          title={unreadOnly ? 'No Unread Notifications' : 'No Notifications Yet'}
          description={
            unreadOnly
              ? 'You are all caught up! Switch to All Notifications to view past updates.'
              : 'Reservation confirmations, waitlist updates, and cancellations will appear here.'
          }
          actionLabel={unreadOnly ? 'View All Notifications' : 'Go to Student Dashboard'}
          actionTo={unreadOnly ? undefined : '/student/dashboard'}
          onAction={unreadOnly ? () => handleFilterChange(false) : undefined}
        />
      ) : (
        <>
          <div className="d-flex flex-column gap-3">
            {items.map((notif) => {
              const typeMeta = TYPE_META[notif.type] || TYPE_META.system;
              const isReservationLink =
                notif.related_entity_type === 'reservation' && notif.related_entity_id;

              return (
                <div
                  key={notif.id}
                  className={`surface-card p-3 p-md-4 ${notif.is_read ? '' : 'border-start border-4'}`}
                  style={!notif.is_read ? { borderLeftColor: 'var(--brand-primary)' } : undefined}
                >
                  <div className="d-flex flex-column flex-md-row align-items-md-start justify-content-between gap-3">
                    <div className="d-flex align-items-start gap-3">
                      <span
                        className="d-inline-flex align-items-center justify-content-center rounded-3 flex-shrink-0 mt-1"
                        style={{
                          width: '40px',
                          height: '40px',
                          backgroundColor: typeMeta.bg,
                          color: typeMeta.color,
                        }}
                      >
                        <i className={`bi ${typeMeta.icon} fs-5`} />
                      </span>
                      <div>
                        <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                          <span className="fw-bold" style={{ color: 'var(--ink-heading)' }}>
                            {notif.title}
                          </span>
                          <span
                            className="badge rounded-pill"
                            style={{ backgroundColor: typeMeta.bg, color: typeMeta.color }}
                          >
                            {typeMeta.label}
                          </span>
                          {!notif.is_read ? (
                            <span className="badge rounded-pill text-bg-primary">Unread</span>
                          ) : (
                            <span className="badge rounded-pill text-bg-light text-muted">Read</span>
                          )}
                        </div>
                        <p className="mb-2 text-body">{notif.message}</p>
                        <div className="d-flex flex-wrap align-items-center gap-3 small text-muted">
                          <span>{formatDateTime(notif.created_at)}</span>
                          {isReservationLink && (
                            <Link
                              to={`/student/reservations/${notif.related_entity_id}`}
                              className="fw-semibold text-decoration-none"
                            >
                              View Reservation Details
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>

                    {!notif.is_read && (
                      <button
                        type="button"
                        className="btn btn-sm btn-brand-outline flex-shrink-0 align-self-start"
                        disabled={busyId === notif.id}
                        onClick={() => handleMarkRead(notif.id)}
                      >
                        {busyId === notif.id ? 'Updating...' : 'Mark as read'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <PaginationBar
            page={meta.page}
            totalPages={meta.total_pages}
            total={meta.total}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
}
