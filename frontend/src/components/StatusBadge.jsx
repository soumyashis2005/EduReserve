const STATUS_STYLES = {
  Confirmed: { bg: '#ecfdf5', color: '#065f46', icon: 'bi-check-circle-fill' },
  Waitlisted: { bg: '#fffbeb', color: '#92400e', icon: 'bi-hourglass-split' },
  Waiting: { bg: '#fffbeb', color: '#92400e', icon: 'bi-hourglass-split' },
  Promoted: { bg: '#ecfdf5', color: '#065f46', icon: 'bi-arrow-up-circle-fill' },
  Cancelled: { bg: '#f3f4f6', color: '#4b5563', icon: 'bi-x-circle' },
  Rejected: { bg: '#fef2f2', color: '#991b1b', icon: 'bi-slash-circle' },
  Expired: { bg: '#fef2f2', color: '#991b1b', icon: 'bi-clock-history' },
  Open: { bg: '#ecfdf5', color: '#065f46', icon: 'bi-door-open' },
  Closed: { bg: '#f3f4f6', color: '#4b5563', icon: 'bi-lock' },
  Completed: { bg: '#dbeafe', color: '#1e40af', icon: 'bi-flag-fill' },
  Published: { bg: '#ecfdf5', color: '#065f46', icon: 'bi-eye-fill' },
  Unpublished: { bg: '#f3f4f6', color: '#4b5563', icon: 'bi-eye-slash' },
  Active: { bg: '#ecfdf5', color: '#065f46', icon: 'bi-check-circle-fill' },
  Inactive: { bg: '#fef2f2', color: '#991b1b', icon: 'bi-pause-circle-fill' },
  Online: { bg: '#dbeafe', color: '#1e40af', icon: 'bi-laptop' },
  Offline: { bg: '#e0f2fe', color: '#075985', icon: 'bi-building' },
};

export default function StatusBadge({ status, label }) {
  const style = STATUS_STYLES[status] || {
    bg: '#f3f4f6',
    color: '#374151',
    icon: 'bi-info-circle',
  };

  return (
    <span
      className="badge rounded-pill d-inline-flex align-items-center gap-1 px-2 py-1 fw-semibold"
      style={{
        backgroundColor: style.bg,
        color: style.color,
        fontSize: '0.78rem',
        maxWidth: '100%',
        whiteSpace: 'normal',
        lineHeight: 1.25,
      }}
    >
      <i className={`bi ${style.icon} flex-shrink-0`} />
      <span>{label || status}</span>
    </span>
  );
}
