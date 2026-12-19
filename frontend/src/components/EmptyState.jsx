import { Link } from 'react-router-dom';

export default function EmptyState({
  icon = 'bi-inbox',
  title = 'Nothing here yet',
  description,
  actionLabel,
  actionTo,
  onAction,
}) {
  return (
    <div className="surface-card p-4 p-md-5 text-center">
      <div
        className="d-inline-flex align-items-center justify-content-center rounded-circle mb-3"
        style={{
          width: '56px',
          height: '56px',
          backgroundColor: 'var(--brand-primary-soft)',
          color: 'var(--brand-primary)',
        }}
      >
        <i className={`bi ${icon} fs-4`} />
      </div>
      <h3 className="h5 fw-bold mb-2">{title}</h3>
      {description && (
        <p className="text-muted small mb-3 mx-auto" style={{ maxWidth: '420px' }}>
          {description}
        </p>
      )}
      {actionLabel && actionTo && (
        <Link to={actionTo} className="btn btn-brand">
          {actionLabel}
        </Link>
      )}
      {actionLabel && !actionTo && onAction && (
        <button type="button" className="btn btn-brand" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}
