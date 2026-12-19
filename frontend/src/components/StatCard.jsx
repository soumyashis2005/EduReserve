import { Link } from 'react-router-dom';

export default function StatCard({
  title,
  value,
  subtitle,
  icon = 'bi-bar-chart',
  accentColor = 'var(--brand-primary)',
  accentBg = 'var(--brand-primary-soft)',
  to,
}) {
  const content = (
    <div
      className={`surface-card p-3 p-md-4 h-100 d-flex flex-column justify-content-between${
        to ? ' stat-card-interactive' : ''
      }`}
    >
      <div className="d-flex align-items-start justify-content-between gap-2 mb-2">
        <span className="small fw-semibold text-muted">{title}</span>
        <span
          className="d-inline-flex align-items-center justify-content-center rounded-3 flex-shrink-0"
          style={{ width: '38px', height: '38px', backgroundColor: accentBg, color: accentColor }}
        >
          <i className={`bi ${icon} fs-5`} aria-hidden="true" />
        </span>
      </div>
      <div>
        <div className="h3 fw-bold mb-1" style={{ color: 'var(--ink-heading)' }}>
          {value}
        </div>
        {subtitle && <div className="small text-muted">{subtitle}</div>}
      </div>
    </div>
  );

  if (to) {
    return (
      <Link to={to} className="text-decoration-none d-block h-100">
        {content}
      </Link>
    );
  }

  return content;
}
