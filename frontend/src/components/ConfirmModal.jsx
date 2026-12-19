import { useEffect, useState } from 'react';

export default function ConfirmModal({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Keep Reservation',
  confirmVariant = 'danger',
  showReasonInput = false,
  reasonLabel = 'Reason (Optional)',
  reasonPlaceholder = 'Enter a short reason...',
  loading = false,
  onConfirm,
  onClose,
}) {
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (isOpen) {
      setReason('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <>
      <div
        className="modal-backdrop fade show"
        style={{ backgroundColor: 'rgba(15, 23, 42, 0.45)' }}
        onClick={loading ? undefined : onClose}
      />
      <div
        className="modal fade show d-block"
        tabIndex="-1"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirmModalTitle"
      >
        <div className="modal-dialog modal-dialog-centered">
          <div className="modal-content border-0 rounded-4 shadow-lg">
            <div className="modal-header border-bottom-0 pb-0">
              <h2 className="modal-title h5 fw-bold" id="confirmModalTitle">
                {title}
              </h2>
              <button
                type="button"
                className="btn-close"
                aria-label="Close"
                disabled={loading}
                onClick={onClose}
              />
            </div>
            <div className="modal-body">
              <p className="text-muted mb-3">{message}</p>
              {showReasonInput && (
                <div>
                  <label htmlFor="confirmReasonInput" className="form-label small fw-semibold">
                    {reasonLabel}
                  </label>
                  <textarea
                    id="confirmReasonInput"
                    className="form-control"
                    rows="2"
                    maxLength={255}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder={reasonPlaceholder}
                    disabled={loading}
                  />
                </div>
              )}
            </div>
            <div className="modal-footer border-top-0 pt-0">
              <button
                type="button"
                className="btn btn-brand-outline"
                disabled={loading}
                onClick={onClose}
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                className={`btn btn-${confirmVariant}`}
                disabled={loading}
                onClick={() => onConfirm(reason)}
              >
                {loading ? (
                  <>
                    <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true" />
                    Processing...
                  </>
                ) : (
                  confirmLabel
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
