import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertBanner,
  ConfirmModal,
  EmptyState,
  LoadingSpinner,
  PaginationBar,
  StatusBadge,
} from '../../components';
import { useNotifications } from '../../hooks/useNotifications';
import { cancelReservation, fetchMyReservations } from '../../services/reservationService';
import { formatDateTime } from '../../utils/formatters';
import { extractApiError } from '../../utils/validators';

const STATUS_FILTERS = ['', 'Confirmed', 'Waitlisted', 'Cancelled', 'Rejected'];

export default function MyReservationsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { refreshUnreadCount } = useNotifications();

  const initialStatus = searchParams.get('status') || '';
  const initialPage = Number(searchParams.get('page')) || 1;

  const [statusFilter, setStatusFilter] = useState(
    STATUS_FILTERS.includes(initialStatus) ? initialStatus : ''
  );
  const [page, setPage] = useState(initialPage > 0 ? initialPage : 1);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    const paramStatus = searchParams.get('status') || '';
    const nextStatus = STATUS_FILTERS.includes(paramStatus) ? paramStatus : '';
    const paramPage = Number(searchParams.get('page')) || 1;
    const nextPage = paramPage > 0 ? paramPage : 1;
    setStatusFilter(nextStatus);
    setPage(nextPage);
  }, [searchParams]);

  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ page: 1, per_page: 8, total: 0, total_pages: 1 });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const loadReservations = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const params = { page, per_page: 8 };
      if (statusFilter) params.status = statusFilter;
      const res = await fetchMyReservations(params);
      setItems(res.items);
      setMeta(res.meta);
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Unable to load your reservations.').message);
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    loadReservations();
  }, [loadReservations]);

  const handleStatusChange = (nextStatus) => {
    setStatusFilter(nextStatus);
    setPage(1);
    const nextParams = {};
    if (nextStatus) nextParams.status = nextStatus;
    setSearchParams(nextParams);
  };

  const handlePageChange = (nextPage) => {
    setPage(nextPage);
    const nextParams = {};
    if (statusFilter) nextParams.status = statusFilter;
    if (nextPage > 1) nextParams.page = String(nextPage);
    setSearchParams(nextParams);
  };

  const handleConfirmCancel = async (reason) => {
    if (!cancelTarget) return;
    setCancelling(true);
    setErrorMsg('');
    try {
      const result = await cancelReservation(cancelTarget.id, reason);
      setSuccessMsg(
        `Reservation ${result.reservation.reservation_code} has been cancelled.`
      );
      setCancelTarget(null);
      await Promise.all([loadReservations(), refreshUnreadCount()]);
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Unable to cancel reservation.').message);
      setCancelTarget(null);
    } finally {
      setCancelling(false);
    }
  };

  const filteredItems = searchTerm.trim()
    ? items.filter((item) => {
        const q = searchTerm.trim().toLowerCase();
        const code = (item.reservation_code || '').toLowerCase();
        const offCode = (item.offering?.offering_code || '').toLowerCase();
        const title = (item.offering?.course?.title || '').toLowerCase();
        const courseCode = (item.offering?.course?.course_code || '').toLowerCase();
        return (
          code.includes(q) ||
          offCode.includes(q) ||
          title.includes(q) ||
          courseCode.includes(q)
        );
      })
    : items;

  return (
    <div>
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-2 mb-4">
        <div>
          <h1 className="h3 fw-bold mb-1">My Reservations</h1>
          <p className="text-muted mb-0">
            Track your confirmed seats, waitlist positions, and reservation history.
          </p>
        </div>
        <Link to="/student/dashboard" className="btn btn-brand-outline align-self-start">
          <i className="bi bi-arrow-left me-2" />
          Back to Dashboard
        </Link>
      </div>

      <AlertBanner variant="success" message={successMsg} onClose={() => setSuccessMsg('')} />
      <AlertBanner variant="danger" message={errorMsg} onClose={() => setErrorMsg('')} />

      {/* Filter & Search Bar */}
      <div className="surface-card p-3 p-md-4 mb-4">
        <div className="row g-3 align-items-center">
          <div className="col-lg-8">
            <div className="d-flex flex-wrap gap-2">
              {STATUS_FILTERS.map((st) => {
                const label = st || 'All';
                const active = statusFilter === st;
                return (
                  <button
                    key={label}
                    type="button"
                    className={`btn btn-sm ${active ? 'btn-brand' : 'btn-brand-outline'}`}
                    onClick={() => handleStatusChange(st)}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="col-lg-4">
            <input
              type="search"
              className="form-control"
              placeholder="Filter by course or reservation ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              aria-label="Filter reservations"
            />
          </div>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading your reservations..." />
      ) : filteredItems.length === 0 ? (
        <EmptyState
          icon="bi-journal-x"
          title="No Reservations Found"
          description={
            statusFilter
              ? `You do not have any ${statusFilter.toLowerCase()} reservations.`
              : 'You have not made any course reservations yet.'
          }
          actionLabel={statusFilter ? 'Show All Reservations' : 'Browse Offerings on Dashboard'}
          actionTo={statusFilter ? undefined : '/student/dashboard'}
          onAction={statusFilter ? () => handleStatusChange('') : undefined}
        />
      ) : (
        <>
          <div className="surface-card overflow-hidden">
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th className="ps-4">Course &amp; Offering</th>
                    <th>Reservation #</th>
                    <th>Term &amp; Section</th>
                    <th>Status</th>
                    <th>Reserved On</th>
                    <th className="text-end pe-4">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredItems.map((res) => {
                    const offering = res.offering || {};
                    const course = offering.course || {};
                    const canCancel = res.status === 'Confirmed' || res.status === 'Waitlisted';
                    return (
                      <tr key={res.id}>
                        <td className="ps-4">
                          <div className="fw-bold" style={{ color: 'var(--ink-heading)' }}>
                            {course.title || offering.offering_code || 'Course Offering'}
                          </div>
                          <div className="small text-muted">
                            {course.course_code || '—'} · {offering.offering_code || '—'}
                          </div>
                        </td>
                        <td className="fw-semibold small">{res.reservation_code}</td>
                        <td className="small">
                          <div>{offering.term || '—'}</div>
                          <div className="text-muted">Section {offering.section || '—'}</div>
                        </td>
                        <td>
                          <StatusBadge
                            status={res.status}
                            label={
                              res.status === 'Waitlisted' && res.waitlist_position
                                ? `Waitlisted (#${res.waitlist_position})`
                                : res.status
                            }
                          />
                        </td>
                        <td className="small text-muted">{formatDateTime(res.reserved_at)}</td>
                        <td className="text-end pe-4">
                          <div className="d-inline-flex gap-2">
                            <Link
                              to={`/student/reservations/${res.id}`}
                              className="btn btn-sm btn-brand-outline"
                            >
                              Details
                            </Link>
                            {canCancel && (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-danger"
                                onClick={() => setCancelTarget(res)}
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <PaginationBar
            page={meta.page}
            totalPages={meta.total_pages}
            total={meta.total}
            onPageChange={handlePageChange}
          />
        </>
      )}

      <ConfirmModal
        isOpen={Boolean(cancelTarget)}
        title="Cancel Course Reservation"
        message={
          cancelTarget
            ? `Are you sure you want to cancel reservation ${cancelTarget.reservation_code} (${
                cancelTarget.offering?.course?.title || cancelTarget.offering?.offering_code || ''
              })? Any confirmed seat will be released immediately.`
            : ''
        }
        confirmLabel="Yes, Cancel Reservation"
        cancelLabel="Keep Reservation"
        showReasonInput
        reasonPlaceholder="e.g. Schedule conflict"
        loading={cancelling}
        onConfirm={handleConfirmCancel}
        onClose={() => setCancelTarget(null)}
      />
    </div>
  );
}
