import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { checkOfferingEligibility } from '../services/offeringService';
import { createReservation } from '../services/reservationService';
import { joinWaitlist } from '../services/waitlistService';
import { formatDateTime } from '../utils/formatters';
import { extractApiError } from '../utils/validators';
import AlertBanner from './AlertBanner';
import LoadingSpinner from './LoadingSpinner';
import StatusBadge from './StatusBadge';

export default function OfferingEligibilityModal({ offering, onClose, onReserved }) {
  const [loading, setLoading] = useState(true);
  const [eligibility, setEligibility] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!offering) return;
    let active = true;

    async function loadEligibility() {
      setLoading(true);
      setErrorMsg('');
      try {
        const data = await checkOfferingEligibility(offering.id);
        if (active) setEligibility(data);
      } catch (err) {
        if (active) setErrorMsg(extractApiError(err, 'Unable to check eligibility.').message);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadEligibility();
    return () => {
      active = false;
    };
  }, [offering]);

  if (!offering) return null;

  const handleReserve = async () => {
    setSubmitting(true);
    setErrorMsg('');
    try {
      const result = await createReservation({ offering_id: offering.id });
      onReserved(result.reservation, result.message);
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Unable to reserve seat.').message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinWaitlist = async () => {
    setSubmitting(true);
    setErrorMsg('');
    try {
      const result = await joinWaitlist(offering.id);
      onReserved(result.reservation, result.message);
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Unable to join waitlist.').message);
    } finally {
      setSubmitting(false);
    }
  };

  const course = offering.course || {};
  const canReserve = eligibility?.eligible && eligibility?.has_available_seat;
  const canWaitlist =
    eligibility?.eligible && !eligibility?.has_available_seat && offering.waitlist_enabled;

  return (
    <>
      <div
        className="modal-backdrop fade show"
        style={{ backgroundColor: 'rgba(15, 23, 42, 0.45)' }}
        onClick={submitting ? undefined : onClose}
      />
      <div className="modal fade show d-block" tabIndex="-1" role="dialog" aria-modal="true">
        <div className="modal-dialog modal-dialog-centered modal-lg">
          <div className="modal-content border-0 rounded-4 shadow-lg">
            <div className="modal-header border-bottom">
              <div>
                <div className="small fw-semibold text-muted">{offering.offering_code}</div>
                <h2 className="modal-title h5 fw-bold mb-0">
                  {course.course_code ? `${course.course_code}: ${course.title}` : offering.offering_code}
                </h2>
              </div>
              <button
                type="button"
                className="btn-close"
                aria-label="Close"
                disabled={submitting}
                onClick={onClose}
              />
            </div>

            <div className="modal-body p-4">
              <AlertBanner variant="danger" message={errorMsg} onClose={() => setErrorMsg('')} />

              <div className="row g-3 mb-4">
                <div className="col-sm-6">
                  <div className="p-3 rounded-3 border bg-light-subtle h-100 small">
                    <div className="text-muted">Term &amp; Section</div>
                    <div className="fw-semibold">
                      {offering.term} · Section {offering.section}
                    </div>
                    <div className="text-muted mt-2">Schedule &amp; Mode</div>
                    <div className="fw-semibold d-flex align-items-center gap-2 mt-1">
                      <span>{offering.schedule}</span>
                      <StatusBadge status={offering.mode} />
                    </div>
                  </div>
                </div>
                <div className="col-sm-6">
                  <div className="p-3 rounded-3 border bg-light-subtle h-100 small">
                    <div className="text-muted">Seats Availability</div>
                    <div className="fw-bold fs-6">
                      {offering.available_seats} of {offering.capacity} seats available
                    </div>
                    <div className="text-muted mt-2">Registration Deadline</div>
                    <div className="fw-semibold">{formatDateTime(offering.registration_end)}</div>
                  </div>
                </div>
              </div>

              {loading ? (
                <LoadingSpinner label="Checking prerequisites and eligibility..." />
              ) : eligibility ? (
                <div className="p-3 rounded-3 border" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="d-flex align-items-center justify-content-between mb-2">
                    <span className="fw-bold">Eligibility Summary</span>
                    <StatusBadge
                      status={eligibility.eligible ? 'Confirmed' : 'Rejected'}
                      label={eligibility.eligible ? 'Eligible' : 'Not Eligible'}
                    />
                  </div>
                  {eligibility.eligible ? (
                    <p className="small text-muted mb-0">
                      {eligibility.has_available_seat
                        ? 'You meet all programme, semester, prerequisite, and registration-window requirements. A seat is ready to be reserved.'
                        : offering.waitlist_enabled
                        ? 'You meet all eligibility requirements. This offering is currently full, so you can join the FIFO waitlist.'
                        : 'This offering is currently full and waitlisting is disabled.'}
                    </p>
                  ) : (
                    <ul className="small text-danger mb-0 ps-3">
                      {(eligibility.reasons || []).map((reason, idx) => (
                        <li key={idx}>{reason}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}
            </div>

            <div className="modal-footer border-top">
              <Link
                to="/student/reservations"
                className="btn btn-link text-decoration-none me-auto"
                onClick={onClose}
              >
                View My Reservations
              </Link>
              <button
                type="button"
                className="btn btn-brand-outline"
                disabled={submitting}
                onClick={onClose}
              >
                Close
              </button>
              {canReserve && (
                <button
                  type="button"
                  className="btn btn-brand"
                  disabled={submitting || loading}
                  onClick={handleReserve}
                >
                  {submitting ? 'Reserving...' : 'Confirm Seat Reservation'}
                </button>
              )}
              {canWaitlist && (
                <button
                  type="button"
                  className="btn btn-warning fw-semibold"
                  disabled={submitting || loading}
                  onClick={handleJoinWaitlist}
                >
                  {submitting ? 'Joining...' : 'Join FIFO Waitlist'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
