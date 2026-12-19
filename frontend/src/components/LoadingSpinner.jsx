export default function LoadingSpinner({ label = 'Loading...', fullPage = false }) {
  if (fullPage) {
    return (
      <div className="d-flex flex-column align-items-center justify-content-center min-vh-100 py-5">
        <div className="spinner-border mb-3" style={{ color: 'var(--brand-primary)' }} role="status">
          <span className="visually-hidden">{label}</span>
        </div>
        <p className="text-muted mb-0 fw-medium">{label}</p>
      </div>
    );
  }

  return (
    <div className="d-flex align-items-center justify-content-center gap-2 py-4 text-muted">
      <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
