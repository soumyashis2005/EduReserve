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
  fetchOfferingWaitlist,
  leaveWaitlist,
  promoteNextWaitlisted,
} from '../../services/waitlistService';
import { formatDateTime } from '../../utils/formatters';
import { extractApiError } from '../../utils/validators';

export default function CoordinatorWaitlistsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [offerings, setOfferings] = useState([]);
  const [selectedOfferingId, setSelectedOfferingId] = useState(
    searchParams.get('offering_id') || ''
  );
  const [statusFilter, setStatusFilter] = useState('Waiting');
  const [page, setPage] = useState(1);

  const [offeringDetail, setOfferingDetail] = useState(null);
  const [entries, setEntries] = useState([]);
  const [meta, setMeta] = useState({ page: 1, per_page: 25, total: 0, total_pages: 1 });
  const [loadingOfferings, setLoadingOfferings] = useState(true);
  const [loadingQueue, setLoadingQueue] = useState(false);

  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [promoting, setPromoting] = useState(false);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removing, setRemoving] = useState(false);
  const queueSeqRef = useRef(0);

  useEffect(() => {
    const paramOff = searchParams.get('offering_id') || '';
    if (paramOff) setSelectedOfferingId(paramOff);
  }, [searchParams]);

  const loadAssignedOfferings = useCallback(async () => {
    setLoadingOfferings(true);
    try {
      const res = await fetchOfferings({
        my_offerings: 'true',
        include_all: 'true',
        page: 1,
        per_page: 50,
      });
      setOfferings(res.items);
      if (res.items.length > 0 && !searchParams.get('offering_id')) {
        const preferred =
          res.items.find((o) => o.waitlisted_count > 0) || res.items[0];
        setSelectedOfferingId((prev) => prev || String(preferred.id));
      }
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Unable to load assigned offerings.').message);
    } finally {
      setLoadingOfferings(false);
    }
  }, [searchParams]);

  useEffect(() => {
    loadAssignedOfferings();
  }, [loadAssignedOfferings]);

  const loadWaitlistQueue = useCallback(async () => {
    const seq = ++queueSeqRef.current;
    if (!selectedOfferingId) {
      setEntries([]);
      setOfferingDetail(null);
      return;
    }
    setLoadingQueue(true);
    setErrorMsg('');
    try {
      const params = { page, per_page: 25 };
      if (statusFilter) params.status = statusFilter;
      const data = await fetchOfferingWaitlist(selectedOfferingId, params);
      if (seq !== queueSeqRef.current) return;
      setEntries(data.items);
      setOfferingDetail(data.offering);
      setMeta(data.meta);
    } catch (err) {
      if (seq !== queueSeqRef.current) return;
      setErrorMsg(extractApiError(err, 'Unable to load offering waitlist.').message);
      setEntries([]);
    } finally {
      if (seq === queueSeqRef.current) {
        setLoadingQueue(false);
      }
    }
  }, [selectedOfferingId, page, statusFilter]);

  useEffect(() => {
    loadWaitlistQueue();
  }, [loadWaitlistQueue]);

  const handleSelectOffering = (nextId) => {
    setSelectedOfferingId(nextId);
    setPage(1);
    setSearchParams(nextId ? { offering_id: nextId } : {});
  };

  const handlePromoteNext = async () => {
    if (!selectedOfferingId) return;
    setPromoting(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await promoteNextWaitlisted(selectedOfferingId);
      if (res.promoted && res.waitlistEntry) {
        setSuccessMsg(
          `Promoted ${res.waitlistEntry.student_name} (${res.waitlistEntry.reservation_code}) from waitlist to Confirmed.`
        );
      } else {
        setSuccessMsg(res.message || 'No eligible waitlisted student was available to promote.');
      }
      await Promise.all([loadWaitlistQueue(), loadAssignedOfferings()]);
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Unable to promote next waitlisted student.').message);
    } finally {
      setPromoting(false);
    }
  };

  const handleRemoveEntry = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    setErrorMsg('');
    try {
      await leaveWaitlist(removeTarget.id);
      setSuccessMsg(
        `Removed ${removeTarget.student_name} (${removeTarget.reservation_code}) from the waitlist.`
      );
      setRemoveTarget(null);
      await Promise.all([loadWaitlistQueue(), loadAssignedOfferings()]);
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Unable to remove waitlist entry.').message);
      setRemoveTarget(null);
    } finally {
      setRemoving(false);
    }
  };

  if (loadingOfferings) {
    return <LoadingSpinner label="Loading assigned waitlists..." />;
  }

  return (
    <div>
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3 mb-4">
        <div>
          <h1 className="h3 fw-bold mb-1">Waitlist Management</h1>
          <p className="text-muted mb-0">
            Monitor FIFO waitlist queues and trigger backend-validated seat promotions when seats open.
          </p>
        </div>

        {offeringDetail && (
          <button
            type="button"
            className="btn btn-brand align-self-start"
            disabled={promoting || offeringDetail.available_seats <= 0}
            onClick={handlePromoteNext}
          >
            {promoting ? (
              <>
                <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true" />
                Promoting...
              </>
            ) : (
              <>
                <i className="bi bi-arrow-up-circle me-2" />
                Promote Next Eligible Student
              </>
            )}
          </button>
        )}
      </div>

      <AlertBanner variant="success" message={successMsg} onClose={() => setSuccessMsg('')} />
      <AlertBanner variant="danger" message={errorMsg} onClose={() => setErrorMsg('')} />

      {offerings.length === 0 ? (
        <EmptyState
          icon="bi-hourglass"
          title="No Assigned Offerings"
          description="Create or receive an assigned course offering before managing waitlists."
          actionLabel="Go to Offerings"
          actionTo="/coordinator/offerings"
        />
      ) : (
        <>
          <div className="surface-card p-3 p-md-4 mb-4">
            <div className="row g-3 align-items-end">
              <div className="col-md-6">
                <label htmlFor="wlOfferingSelect" className="form-label small fw-semibold">
                  Select Assigned Offering
                </label>
                <select
                  id="wlOfferingSelect"
                  className="form-select"
                  value={selectedOfferingId}
                  onChange={(e) => handleSelectOffering(e.target.value)}
                >
                  {offerings.map((off) => (
                    <option key={off.id} value={String(off.id)}>
                      {off.offering_code} — {off.course?.title} (Waiting: {off.waitlisted_count}, Open:{' '}
                      {off.available_seats})
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-md-3">
                <label htmlFor="wlStatusSelect" className="form-label small fw-semibold">
                  Queue Status
                </label>
                <select
                  id="wlStatusSelect"
                  className="form-select"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="Waiting">Waiting (FIFO Active)</option>
                  <option value="">All History</option>
                  <option value="Promoted">Promoted</option>
                  <option value="Cancelled">Cancelled</option>
                  <option value="Expired">Expired / Skipped</option>
                </select>
              </div>
              <div className="col-md-3 small">
                {offeringDetail && (
                  <div className="p-2 rounded-3 border bg-light-subtle">
                    <div>
                      Seats: <strong>{offeringDetail.confirmed_count}</strong> /{' '}
                      <strong>{offeringDetail.capacity}</strong> ({offeringDetail.available_seats} open)
                    </div>
                    <div className="text-muted">
                      Waitlist: {offeringDetail.waitlist_enabled ? 'Enabled' : 'Disabled'}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {offeringDetail && (
              <div className="mt-3 pt-3 border-top small text-muted d-flex flex-wrap gap-3">
                <span>
                  <strong className="text-dark">Eligible Programmes:</strong>{' '}
                  {offeringDetail.eligible_programmes || 'ALL'}
                </span>
                <span>
                  <strong className="text-dark">Minimum Semester:</strong>{' '}
                  {offeringDetail.min_semester}
                </span>
                <span>
                  <strong className="text-dark">Prerequisites:</strong>{' '}
                  {offeringDetail.course?.prerequisites?.length > 0
                    ? offeringDetail.course.prerequisites.map((p) => p.course_code).join(', ')
                    : 'None'}
                </span>
              </div>
            )}
          </div>

          {loadingQueue ? (
            <LoadingSpinner label="Loading FIFO waitlist..." />
          ) : entries.length === 0 ? (
            <EmptyState
              icon="bi-hourglass-split"
              title="No Waitlist Entries"
              description={
                statusFilter
                  ? `No ${statusFilter.toLowerCase()} waitlist entries found for this offering.`
                  : 'No students have joined the waitlist for this offering yet.'
              }
            />
          ) : (
            <>
              <div className="surface-card overflow-hidden">
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th className="ps-4">Queue Pos</th>
                        <th>Student</th>
                        <th>Reservation #</th>
                        <th>Status</th>
                        <th>Joined At</th>
                        <th className="text-end pe-4">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {entries.map((entry) => (
                        <tr key={entry.id}>
                          <td className="ps-4">
                            <span className="badge rounded-pill badge-soft-purple px-3 py-2">
                              #{entry.queue_position}
                            </span>
                          </td>
                          <td>
                            <div className="fw-bold" style={{ color: 'var(--ink-heading)' }}>
                              {entry.student_name || '—'}
                            </div>
                            <div className="small text-muted">
                              {entry.student_number} · {entry.student_email}
                            </div>
                          </td>
                          <td className="small fw-semibold">{entry.reservation_code}</td>
                          <td>
                            <StatusBadge status={entry.status} />
                          </td>
                          <td className="small text-muted">
                            <div>{formatDateTime(entry.joined_at)}</div>
                            {entry.promoted_at && (
                              <div className="text-success">
                                Promoted: {formatDateTime(entry.promoted_at)}
                              </div>
                            )}
                          </td>
                          <td className="text-end pe-4">
                            {entry.status === 'Waiting' ? (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-danger"
                                onClick={() => setRemoveTarget(entry)}
                              >
                                Remove
                              </button>
                            ) : (
                              <span className="small text-muted">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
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
        </>
      )}

      <ConfirmModal
        isOpen={Boolean(removeTarget)}
        title="Remove Student from Waitlist"
        message={
          removeTarget
            ? `Remove ${removeTarget.student_name} (${removeTarget.reservation_code}) from queue position #${removeTarget.queue_position}? Remaining waitlisted students will automatically move up.`
            : ''
        }
        confirmLabel="Yes, Remove Entry"
        cancelLabel="Keep in Queue"
        loading={removing}
        onConfirm={handleRemoveEntry}
        onClose={() => setRemoveTarget(null)}
      />
    </div>
  );
}
