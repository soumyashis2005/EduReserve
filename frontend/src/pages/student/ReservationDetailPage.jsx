import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertBanner,
  ConfirmModal,
  LoadingSpinner,
  StatusBadge,
} from '../../components';
import { useNotifications } from '../../hooks/useNotifications';
import { cancelReservation, fetchReservationById } from '../../services/reservationService';
import { formatDateTime } from '../../utils/formatters';
import { extractApiError } from '../../utils/validators';

export default function ReservationDetailPage() {
  const { id } = useParams();
  const { refreshUnreadCount } = useNotifications();

  const [reservation, setReservation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const loadReservation = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const data = await fetchReservationById(id);
      setReservation(data);
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Unable to load reservation details.').message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadReservation();
  }, [loadReservation]);

  const handleConfirmCancel = async (reason) => {
    if (!reservation) return;
    setCancelling(true);
    setErrorMsg('');
    try {
      const result = await cancelReservation(reservation.id, reason);
      setReservation(result.reservation);
      setSuccessMsg(result.message || 'Reservation cancelled successfully.');
      setShowCancelModal(false);
      await refreshUnreadCount();
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Unable to cancel reservation.').message);
      setShowCancelModal(false);
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading reservation details..." />;
  }

  if (!reservation) {
    return (
      <div>
        <AlertBanner variant="danger" message={errorMsg || 'Reservation not found.'} />
        <Link to="/student/reservations" className="btn btn-brand-outline">
          <i className="bi bi-arrow-left me-2" />
          Back to My Reservations
        </Link>
      </div>
    );
  }

  const offering = reservation.offering || {};
  const course = offering.course || {};
  const canCancel = reservation.status === 'Confirmed' || reservation.status === 'Waitlisted';
  const deadlinePassed =
    offering.cancellation_deadline && new Date() > new Date(offering.cancellation_deadline);

  return (
    <div>
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3 mb-4">
        <div>
          <Link
            to="/student/reservations"
            className="small fw-semibold text-decoration-none d-inline-flex align-items-center gap-1 mb-2"
          >
            <i className="bi bi-arrow-left" />
            Back to My Reservations
          </Link>
          <div className="d-flex flex-wrap align-items-center gap-2">
            <h1 className="h3 fw-bold mb-0">{reservation.reservation_code}</h1>
            <StatusBadge
              status={reservation.status}
              label={
                reservation.status === 'Waitlisted' && reservation.waitlist_position
                  ? `Waitlisted (#${reservation.waitlist_position})`
                  : reservation.status
              }
            />
          </div>
          <p className="text-muted mb-0 mt-1">
            {course.course_code ? `${course.course_code} — ${course.title}` : offering.offering_code}
          </p>
        </div>

        {canCancel && (
          <div className="d-flex flex-column align-items-md-end gap-1">
            <button
              type="button"
              className="btn btn-outline-danger"
              disabled={Boolean(deadlinePassed)}
              onClick={() => setShowCancelModal(true)}
            >
              <i className="bi bi-x-circle me-2" />
              Cancel Reservation
            </button>
            {deadlinePassed && (
              <span className="small text-danger">
                Cancellation deadline passed ({formatDateTime(offering.cancellation_deadline)})
              </span>
            )}
          </div>
        )}
      </div>

      <AlertBanner variant="success" message={successMsg} onClose={() => setSuccessMsg('')} />
      <AlertBanner variant="danger" message={errorMsg} onClose={() => setErrorMsg('')} />

      <div className="row g-4">
        {/* Course & Offering Details */}
        <div className="col-lg-7">
          <div className="surface-card p-4 mb-4">
            <h2 className="h5 fw-bold mb-3">Course &amp; Offering Details</h2>

            <div className="row g-3 small">
              <div className="col-sm-6">
                <div className="text-muted">Course Code</div>
                <div className="fw-semibold">{course.course_code || '—'}</div>
              </div>
              <div className="col-sm-6">
                <div className="text-muted">Category &amp; Credits</div>
                <div className="fw-semibold">
                  {course.category_name || '—'} · {course.credits ?? '—'} Credits
                </div>
              </div>
              <div className="col-12">
                <div className="text-muted">Course Title</div>
                <div className="fw-bold fs-6" style={{ color: 'var(--ink-heading)' }}>
                  {course.title || '—'}
                </div>
              </div>
              <div className="col-12">
                <div className="text-muted">Description</div>
                <div>{course.description || '—'}</div>
              </div>
              <div className="col-sm-6">
                <div className="text-muted">Instructor</div>
                <div className="fw-semibold">{course.instructor_name || '—'}</div>
              </div>
              <div className="col-sm-6">
                <div className="text-muted">Offering Code</div>
                <div className="fw-semibold">{offering.offering_code || '—'}</div>
              </div>
              <div className="col-sm-6">
                <div className="text-muted">Term &amp; Section</div>
                <div className="fw-semibold">
                  {offering.term || '—'} · Section {offering.section || '—'}
                </div>
              </div>
              <div className="col-sm-6">
                <div className="text-muted">Schedule &amp; Mode</div>
                <div className="fw-semibold d-flex align-items-center gap-2 mt-1">
                  <span>{offering.schedule || '—'}</span>
                  {offering.mode && <StatusBadge status={offering.mode} />}
                </div>
              </div>
              <div className="col-sm-6">
                <div className="text-muted">Location / Room</div>
                <div className="fw-semibold">{offering.location || '—'}</div>
              </div>
              <div className="col-sm-6">
                <div className="text-muted">Live Seat Availability</div>
                <div className="fw-semibold">
                  {offering.available_seats ?? '—'} / {offering.capacity ?? '—'} seats available
                </div>
              </div>
            </div>

            {Array.isArray(course.prerequisites) && course.prerequisites.length > 0 && (
              <div className="mt-4 pt-3 border-top" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="small fw-semibold text-muted mb-2">Mandatory Prerequisites</div>
                <div className="d-flex flex-wrap gap-2">
                  {course.prerequisites.map((p) => (
                    <span key={p.id} className="badge rounded-pill badge-soft-purple px-3 py-2">
                      {p.course_code}: {p.title}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Reservation Summary & Timestamps */}
        <div className="col-lg-5">
          <div className="surface-card p-4">
            <h2 className="h5 fw-bold mb-3">Reservation Timeline &amp; Policy</h2>

            <div className="d-flex flex-column gap-3 small">
              <div className="p-3 rounded-3 border bg-light-subtle">
                <div className="text-muted">Reservation Number</div>
                <div className="fw-bold fs-6">{reservation.reservation_code}</div>
              </div>

              <div className="p-3 rounded-3 border bg-light-subtle d-flex justify-content-between align-items-center">
                <div>
                  <div className="text-muted">Current Status</div>
                  <div className="fw-semibold mt-1">
                    {reservation.status === 'Waitlisted' && reservation.waitlist_position
                      ? `Queue Position #${reservation.waitlist_position}`
                      : reservation.status}
                  </div>
                </div>
                <StatusBadge status={reservation.status} />
              </div>

              <div className="d-flex justify-content-between border-bottom pb-2">
                <span className="text-muted">Reserved At</span>
                <span className="fw-semibold">{formatDateTime(reservation.reserved_at)}</span>
              </div>

              <div className="d-flex justify-content-between border-bottom pb-2">
                <span className="text-muted">Last Updated</span>
                <span className="fw-semibold">{formatDateTime(reservation.updated_at)}</span>
              </div>

              <div className="d-flex justify-content-between border-bottom pb-2">
                <span className="text-muted">Cancellation Deadline</span>
                <span className="fw-semibold">
                  {offering.cancellation_deadline
                    ? formatDateTime(offering.cancellation_deadline)
                    : 'No deadline restriction'}
                </span>
              </div>

              {reservation.cancelled_at && (
                <div className="d-flex justify-content-between border-bottom pb-2">
                  <span className="text-muted">Cancelled At</span>
                  <span className="fw-semibold">{formatDateTime(reservation.cancelled_at)}</span>
                </div>
              )}

              {reservation.cancellation_reason && (
                <div className="p-3 rounded-3 border bg-light-subtle">
                  <div className="text-muted">Cancellation Reason</div>
                  <div className="fw-medium mt-1">{reservation.cancellation_reason}</div>
                </div>
              )}

              {reservation.rejection_reason && (
                <div className="p-3 rounded-3 border border-danger-subtle bg-danger-subtle text-danger">
                  <div className="fw-semibold">Rejection Reason</div>
                  <div className="mt-1">{reservation.rejection_reason}</div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <ConfirmModal
        isOpen={showCancelModal}
        title="Cancel Course Reservation"
        message={`Confirm cancellation of ${reservation.reservation_code}? If this is a confirmed seat, it will immediately be released and offered to the next eligible waitlisted student.`}
        confirmLabel="Yes, Cancel Reservation"
        cancelLabel="Keep Reservation"
        showReasonInput
        reasonPlaceholder="Optional reason for cancellation"
        loading={cancelling}
        onConfirm={handleConfirmCancel}
        onClose={() => setShowCancelModal(false)}
      />
    </div>
  );
}
