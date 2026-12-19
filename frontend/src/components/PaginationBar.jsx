export default function PaginationBar({ page, totalPages, total, onPageChange }) {
  if (!totalPages || totalPages <= 1) {
    return null;
  }

  const pages = Array.from({ length: totalPages }, (_, idx) => idx + 1);

  return (
    <div className="d-flex flex-column flex-sm-row align-items-center justify-content-between gap-2 mt-4">
      <div className="small text-muted">
        Page {page} of {totalPages}
        {typeof total === 'number' ? ` (${total} total)` : ''}
      </div>
      <nav aria-label="Pagination">
        <ul className="pagination pagination-sm mb-0">
          <li className={`page-item${page <= 1 ? ' disabled' : ''}`}>
            <button
              type="button"
              className="page-link"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
            >
              Previous
            </button>
          </li>
          {pages.map((num) => (
            <li key={num} className={`page-item${num === page ? ' active' : ''}`}>
              <button
                type="button"
                className="page-link"
                onClick={() => onPageChange(num)}
              >
                {num}
              </button>
            </li>
          ))}
          <li className={`page-item${page >= totalPages ? ' disabled' : ''}`}>
            <button
              type="button"
              className="page-link"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
            >
              Next
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}
