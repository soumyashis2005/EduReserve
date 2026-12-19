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
import { fetchOfferings } from '../../services/offeringService';
import {
  cancelReservation,
  fetchAllReservations,
  fetchReservationById,
} from '../../services/reservationService';
import { formatDateTime } from '../../utils/formatters';
import { extractApiError } from '../../utils/validators';

export default function CoordinatorEnrolmentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [offerings, setOfferings] = useState([]);
  const [offeringId, setOfferingId] = useState(searchParams.get('offering_id') || '');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || '');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ page: 1, per_page: 12, total: 0, total_pages: 1 });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [detailRes, setDetailRes] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    const paramOff = searchParams.get('offering_id') || '';
    setOfferingId(paramOff);
  }, [searchParams]);

  useEffect(() => {
    async function loadAssignedOfferings() {
      try {
        const res = await fetchOfferings({
          my_offerings: 'true',
          include_all: 'true',
          page: 1,
          per_page: 50,
        });
        setOfferings(res.items);
      } catch {
        // handled by reservation fetch error banner
      }
    }
    loadAssignedOfferings();
  }, []);

  const loadReservations = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setErrorMsg('');
    try {
      const params = { page, per_page: 12 };
      if (offeringId) params.offering_id = offeringId;
      if (statusFilter) params.status = statusFilter;
      if (search.trim()) params.search = search.trim();

      const data = await fetchAllReservations(params);
      if (seq !== requestSeqRef.current) return;
      setItems(data.items);
      setMeta(data.meta);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setErrorMsg(extractApiError(err, 'Unable to load enrolments.').message);
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [page, offeringId, statusFilter, search]);

  useEffect(() => {
    loadReservations();
  }, [loadReservations]);

  const handleOfferingChange = (nextOffId) => {
    setOfferingId(nextOffId);
    setPage(1);
    const next = {};
    if (nextOffId) next.offering_id = nextOffId;
    if (statusFilter) next.status = statusFilter;
    setSearchParams(next);
  };

  const handleViewReservation = async (resId) => {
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
        ? ` Next waitlisted student promoted (${res.reservation.promoted_reservation_code}).`
        : '';
      setSuccessMsg(`Cancelled reservation ${res.reservation.reservation_code}.${promotedNote}`);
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
        <h1 className="h3 fw-bold mb-1">Enrolment Management</h1>
        <p className="text-muted mb-0">
          Review enrolled and waitlisted students across your assigned course offerings.
        </p>
      </div>

      <AlertBanner variant="success" message={successMsg} onClose={() => setSuccessMsg('')} />
      <AlertBanner variant="danger" message={errorMsg} onClose={() => setErrorMsg('')} />

      {/* Filters */}
      <div className="surface-card p-3 p-md-4 mb-4">
        <div className="row g-3 align-items-end">
          <div className="col-md-4">
            <label htmlFor="enrolOffering" className="form-label small fw-semibold">
              Assigned Offering
            </label>
            <select
              id="enrolOffering"
              className="form-select"
              value={offeringId}
              onChange={(e) => handleOfferingChange(e.target.value)}
            >
              <option value="">All My Offerings</option>
              {offerings.map((off) => (
                <option key={off.id} value={String(off.id)}>
                  {off.offering_code} — {off.course?.title} ({off.confirmed_count}/{off.capacity})
                </option>
              ))}
            </select>
          </div>
          <div className="col-md-3">
            <label htmlFor="enrolStatus" className="form-label small fw-semibold">
              Reservation Status
            </label>
            <select
              id="enrolStatus"
              className="form-select"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Waitlisted">Waitlisted</option>
              <option value="Cancelled">Cancelled</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>
          <div className="col-md-3">
            <label htmlFor="enrolSearch" className="form-label small fw-semibold">
              Search Student or Code
            </label>
            <input
              id="enrolSearch"
              type="search"
              className="form-control"
              placeholder="Name, STU-ID, RES-code..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="col-md-2 d-grid">
            <button
              type="button"
              className="btn btn-brand-outline"
              onClick={() => {
                setStatusFilter('');
                setSearch('');
                handleOfferingChange('');
              }}
            >
              Reset
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading enrolment records..." />
      ) : items.length === 0 ? (
        <EmptyState
          icon="bi-people"
          title="No Enrolment Records"
          description="No reservations matched your selected offering or status filters."
          actionLabel="Show All"
          onAction={() => {
            setStatusFilter('');
            setSearch('');
            handleOfferingChange('');
          }}
        />
      ) : (
        <>
          <div className="surface-card overflow-hidden">
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th className="ps-4">Student</th>
                    <th>Reservation #</th>
                    <th>Offering &amp; Course</th>
                    <th>Status</th>
                    <th>Reserved At</th>
                    <th className="text-end pe-4">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((res) => {
                    const stu = res.student || {};
                    const off = res.offering || {};
                    const canCancel = res.status === 'Confirmed' || res.status === 'Waitlisted';
                    return (
                      <tr key={res.id}>
                        <td className="ps-4">
                          <div className="fw-bold" style={{ color: 'var(--ink-heading)' }}>
                            {stu.full_name || '—'}
                          </div>
                          <div className="small text-muted">
                            {stu.student_number} · {stu.programme} (Sem {stu.semester})
                          </div>
                        </td>
                        <td className="small fw-semibold">{res.reservation_code}</td>
                        <td className="small">
                          <div className="fw-semibold">{off.offering_code}</div>
                          <div className="text-muted">{off.course?.title}</div>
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
                            <button
                              type="button"
                              className="btn btn-sm btn-brand-outline"
                              onClick={() => handleViewReservation(res.id)}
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

      {/* Reservation Details Modal */}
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
                        <span className="text-muted">Programme / Semester</span>
                        <span>
                          {detailRes.student?.programme} · Sem {detailRes.student?.semester}
                        </span>
                      </div>
                      <div className="d-flex justify-content-between">
                        <span className="text-muted">Course Offering</span>
                        <span className="fw-semibold">{detailRes.offering?.offering_code}</span>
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
                      {detailRes.rejection_reason && (
                        <div className="p-2 rounded bg-danger-subtle text-danger mt-2">
                          <strong>Rejection Reason:</strong> {detailRes.rejection_reason}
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
        title="Cancel Student Reservation"
        message={
          cancelTarget
            ? `Cancel ${cancelTarget.reservation_code} for ${cancelTarget.student?.full_name}? If confirmed, the released seat will automatically promote the next eligible waitlisted student.`
            : ''
        }
        confirmLabel="Yes, Cancel Reservation"
        cancelLabel="Keep Active"
        showReasonInput
        reasonPlaceholder="e.g. Coordinator administrative adjustment"
        loading={cancelling}
        onConfirm={handleConfirmCancel}
        onClose={() => setCancelTarget(null)}
      />
    </div>
  );
}
