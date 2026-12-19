import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertBanner,
  ConfirmModal,
  EmptyState,
  LoadingSpinner,
  PaginationBar,
  StatusBadge,
} from '../../components';
import {
  cancelReservation,
  fetchAllReservations,
  fetchReservationById,
} from '../../services/reservationService';
import { formatDateTime } from '../../utils/formatters';
import { extractApiError } from '../../utils/validators';

export default function AdminReservationsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || '');
  const [termFilter, setTermFilter] = useState('');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ page: 1, per_page: 15, total: 0, total_pages: 1 });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [detailRes, setDetailRes] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const seqRef = useRef(0);

  useEffect(() => {
    setStatusFilter(searchParams.get('status') || '');
  }, [searchParams]);

  const loadReservations = useCallback(async () => {
    const seq = ++seqRef.current;
    setLoading(true);
    setErrorMsg('');
    try {
      const params = { page, per_page: 15 };
      if (search.trim()) params.search = search.trim();
      if (statusFilter) params.status = statusFilter;
      if (termFilter.trim()) params.term = termFilter.trim();

      const data = await fetchAllReservations(params);
      if (seq !== seqRef.current) return;
      setItems(data.items);
      setMeta(data.meta);
    } catch (err) {
      if (seq !== seqRef.current) return;
      setErrorMsg(extractApiError(err, 'Unable to load reservations.').message);
    } finally {
      if (seq === seqRef.current) {
        setLoading(false);
      }
    }
  }, [page, search, statusFilter, termFilter]);

  useEffect(() => {
    loadReservations();
  }, [loadReservations]);

  const handleViewDetails = async (resId) => {
    setDetailLoading(true);
    setDetailRes({ id: resId });
    try {
      const data = await fetchReservationById(resId);
      setDetailRes(data);
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Unable to load reservation details.').message);
      setDetailRes(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleConfirmCancel = async (reason) => {
    if (!cancelTarget) return;
    setCancelling(true);
    setErrorMsg('');
    try {
      const res = await cancelReservation(cancelTarget.id, reason);
      const promotedNote = res.reservation?.promoted_reservation_code
        ? ` Automatic waitlist promotion confirmed: ${res.reservation.promoted_reservation_code}.`
        : '';
      setSuccessMsg(`Cancelled ${res.reservation.reservation_code}.${promotedNote}`);
      setCancelTarget(null);
      await loadReservations();
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Unable to cancel reservation.').message);
      setCancelTarget(null);
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div>
      <div className="mb-4">
        <h1 className="h3 fw-bold mb-1">All Reservations</h1>
        <p className="text-muted mb-0">
          Inspect all platform reservations across courses and terms. Cancellations preserve automatic FIFO waitlist promotion.
        </p>
      </div>

      <AlertBanner variant="success" message={successMsg} onClose={() => setSuccessMsg('')} />
      <AlertBanner variant="danger" message={errorMsg} onClose={() => setErrorMsg('')} />

      {/* Filters */}
      <div className="surface-card p-3 p-md-4 mb-4">
        <div className="row g-3 align-items-end">
          <div className="col-md-4">
            <label htmlFor="adminResSearch" className="form-label small fw-semibold">
              Search Student, Code, Course, or Offering
            </label>
            <input
              id="adminResSearch"
              type="search"
              className="form-control"
              placeholder="e.g. RES-2026, Aarav, DS204"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="col-md-3">
            <label htmlFor="adminResTerm" className="form-label small fw-semibold">
              Academic Term
            </label>
            <input
              id="adminResTerm"
              type="text"
              className="form-control"
              placeholder="e.g. Spring 2027"
              value={termFilter}
              onChange={(e) => {
                setTermFilter(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="col-md-3">
            <label htmlFor="adminResStatus" className="form-label small fw-semibold">
              Status
            </label>
            <select
              id="adminResStatus"
              className="form-select"
              value={statusFilter}
              onChange={(e) => {
                const val = e.target.value;
                setStatusFilter(val);
                setPage(1);
                setSearchParams(val ? { status: val } : {});
              }}
            >
              <option value="">All Statuses</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Waitlisted">Waitlisted</option>
              <option value="Cancelled">Cancelled</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>
          <div className="col-md-2 d-grid">
            <button
              type="button"
              className="btn btn-brand-outline"
              onClick={() => {
                setSearch('');
                setTermFilter('');
                setStatusFilter('');
                setPage(1);
                setSearchParams({});
              }}
            >
              Reset
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading reservations..." />
      ) : items.length === 0 ? (
        <EmptyState
          icon="bi-journal-x"
          title="No Reservations Found"
          description="No reservations matched your search, status, or term filters."
        />
      ) : (
        <>
          <div className="surface-card overflow-hidden">
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th className="ps-4">Reservation #</th>
                    <th>Student</th>
                    <th>Course &amp; Offering</th>
                    <th>Term</th>
                    <th>Status</th>
                    <th>Reserved At</th>
                    <th className="text-end pe-4">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((res) => {
                    const canCancel = res.status === 'Confirmed' || res.status === 'Waitlisted';
                    return (
                      <tr key={res.id}>
                        <td className="ps-4 fw-bold small">{res.reservation_code}</td>
                        <td className="small">
                          <div className="fw-semibold" style={{ color: 'var(--ink-heading)' }}>
                            {res.student?.full_name || '—'}
                          </div>
                          <div className="text-muted">
                            {res.student?.student_number} · {res.student?.programme}
                          </div>
                        </td>
                        <td className="small">
                          <div className="fw-semibold">{res.offering?.offering_code}</div>
                          <div className="text-muted">{res.offering?.course?.title}</div>
                        </td>
                        <td className="small">{res.offering?.term || '—'}</td>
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
                            <button
                              type="button"
                              className="btn btn-sm btn-brand-outline"
                              onClick={() => handleViewDetails(res.id)}
                            >
                              Details
                            </button>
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
            onPageChange={setPage}
          />
        </>
      )}

      {detailRes && (
        <>
          <div
            className="modal-backdrop fade show"
            style={{ backgroundColor: 'rgba(33, 11, 58, 0.45)' }}
            onClick={() => setDetailRes(null)}
          />
          <div className="modal fade show d-block" tabIndex="-1" role="dialog" aria-modal="true">
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content border-0 rounded-4 shadow-lg">
                <div className="modal-header border-bottom">
                  <h2 className="modal-title h5 fw-bold mb-0">
                    {detailRes.reservation_code || 'Reservation Details'}
                  </h2>
                  <button
                    type="button"
                    className="btn-close"
                    aria-label="Close"
                    onClick={() => setDetailRes(null)}
                  />
                </div>
                <div className="modal-body p-4 small">
                  {detailLoading ? (
                    <LoadingSpinner label="Loading reservation..." />
                  ) : (
                    <div className="d-flex flex-column gap-2">
                      <div className="d-flex justify-content-between">
                        <span className="text-muted">Status</span>
                        <StatusBadge status={detailRes.status} />
                      </div>
                      <div className="d-flex justify-content-between">
                        <span className="text-muted">Student</span>
                        <span className="fw-semibold">
                          {detailRes.student?.full_name} ({detailRes.student?.student_number})
                        </span>
                      </div>
                      <div className="d-flex justify-content-between">
                        <span className="text-muted">Course Offering</span>
                        <span className="fw-semibold">
                          {detailRes.offering?.offering_code} · {detailRes.offering?.term}
                        </span>
                      </div>
                      <div className="d-flex justify-content-between">
                        <span className="text-muted">Reserved At</span>
                        <span>{formatDateTime(detailRes.reserved_at)}</span>
                      </div>
                      {detailRes.cancelled_at && (
                        <div className="d-flex justify-content-between">
                          <span className="text-muted">Cancelled At</span>
                          <span>{formatDateTime(detailRes.cancelled_at)}</span>
                        </div>
                      )}
                      {detailRes.cancellation_reason && (
                        <div className="p-2 rounded bg-light mt-2">
                          <strong>Cancellation Reason:</strong> {detailRes.cancellation_reason}
                        </div>
                      )}
                    </div>
                  )}
                </div>
                <div className="modal-footer border-top">
                  <button
                    type="button"
                    className="btn btn-brand-outline"
                    onClick={() => setDetailRes(null)}
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      <ConfirmModal
        isOpen={Boolean(cancelTarget)}
        title="Admin Cancel Reservation"
        message={
          cancelTarget
            ? `Cancel ${cancelTarget.reservation_code} for ${cancelTarget.student?.full_name}? Confirmed cancellations automatically release the seat and promote the next eligible FIFO waitlisted student.`
            : ''
        }
        confirmLabel="Yes, Cancel Reservation"
        cancelLabel="Keep Active"
        showReasonInput
        reasonPlaceholder="e.g. Administrative cancellation"
        loading={cancelling}
        onConfirm={handleConfirmCancel}
        onClose={() => setCancelTarget(null)}
      />
    </div>
  );
}
