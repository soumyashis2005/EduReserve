export default function AlertBanner({
  variant = 'danger',
  message,
  details = [],
  onClose,
}) {
  if (!message && (!details || details.length === 0)) {
    return null;
  }

  return (
    <div className={`alert alert-${variant} d-flex align-items-start justify-content-between gap-3 rounded-3`} role="alert">
      <div>
        {message && <div className="fw-medium">{message}</div>}
        {Array.isArray(details) && details.length > 0 && (
          <ul className="mb-0 mt-1 ps-3 small">
            {details.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        )}
      </div>
      {onClose && (
        <button
          type="button"
          className="btn-close"
          aria-label="Close"
          onClick={onClose}
        />
      )}
    </div>
  );
}
