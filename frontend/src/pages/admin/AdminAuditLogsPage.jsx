import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertBanner,
  EmptyState,
  LoadingSpinner,
  PaginationBar,
} from '../../components';
import { fetchAuditLogs } from '../../services/adminService';
import { formatDateTime } from '../../utils/formatters';
import { extractApiError } from '../../utils/validators';

export default function AdminAuditLogsPage() {
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [entityFilter, setEntityFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);

  const [logs, setLogs] = useState([]);
  const [availableActions, setAvailableActions] = useState([]);
  const [availableEntities, setAvailableEntities] = useState([]);
  const [meta, setMeta] = useState({ page: 1, per_page: 20, total: 0, total_pages: 1 });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const seqRef = useRef(0);

  const loadLogs = useCallback(async () => {
    const seq = ++seqRef.current;
    setLoading(true);
    setErrorMsg('');
    try {
      const params = { page, per_page: 20 };
      if (search.trim()) params.search = search.trim();
      if (actionFilter) params.action = actionFilter;
      if (entityFilter) params.entity_type = entityFilter;
      if (dateFrom) params.date_from = dateFrom;
      if (dateTo) params.date_to = dateTo;

      const data = await fetchAuditLogs(params);
      if (seq !== seqRef.current) return;
      setLogs(data.items);
      setAvailableActions(data.availableActions);
      setAvailableEntities(data.availableEntities);
      setMeta(data.meta);
    } catch (err) {
      if (seq !== seqRef.current) return;
      setErrorMsg(extractApiError(err, 'Unable to load audit logs.').message);
    } finally {
      if (seq === seqRef.current) {
        setLoading(false);
      }
    }
  }, [page, search, actionFilter, entityFilter, dateFrom, dateTo]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  return (
    <div>
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-2 mb-4">
        <div>
          <h1 className="h3 fw-bold mb-1">System Audit Logs</h1>
          <p className="text-muted mb-0">
            Immutable, read-only trail of authentication, catalogue, reservation, waitlist, and admin events.
          </p>
        </div>
        <span className="badge rounded-pill badge-soft-purple px-3 py-2 align-self-start">
          <i className="bi bi-lock me-1" />
          Read-Only Ledger
        </span>
      </div>

      <AlertBanner variant="danger" message={errorMsg} onClose={() => setErrorMsg('')} />

      {/* Filter Bar */}
      <div className="surface-card p-3 p-md-4 mb-4">
        <div className="row g-3 align-items-end">
          <div className="col-md-3">
            <label htmlFor="auditSearch" className="form-label small fw-semibold">
              Search User or Details
            </label>
            <input
              id="auditSearch"
              type="search"
              className="form-control"
              placeholder="Actor email, name, details..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="col-md-3">
            <label htmlFor="auditAction" className="form-label small fw-semibold">
              Action
            </label>
            <select
              id="auditAction"
              className="form-select"
              value={actionFilter}
              onChange={(e) => {
                setActionFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Actions</option>
              {availableActions.map((act) => (
                <option key={act} value={act}>
                  {act}
                </option>
              ))}
            </select>
          </div>
          <div className="col-md-2">
            <label htmlFor="auditEntity" className="form-label small fw-semibold">
              Entity Type
            </label>
            <select
              id="auditEntity"
              className="form-select"
              value={entityFilter}
              onChange={(e) => {
                setEntityFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Entities</option>
              {availableEntities.map((ent) => (
                <option key={ent} value={ent}>
                  {ent}
                </option>
              ))}
            </select>
          </div>
          <div className="col-md-2">
            <label htmlFor="auditFrom" className="form-label small fw-semibold">
              From Date
            </label>
            <input
              id="auditFrom"
              type="date"
              className="form-control"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="col-md-2">
            <label htmlFor="auditTo" className="form-label small fw-semibold">
              To Date
            </label>
            <input
              id="auditTo"
              type="date"
              className="form-control"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>
        {(search || actionFilter || entityFilter || dateFrom || dateTo) && (
          <div className="mt-3 text-end">
            <button
              type="button"
              className="btn btn-sm btn-brand-outline"
              onClick={() => {
                setSearch('');
                setActionFilter('');
                setEntityFilter('');
                setDateFrom('');
                setDateTo('');
                setPage(1);
              }}
            >
              Clear Filters
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <LoadingSpinner label="Loading audit logs..." />
      ) : logs.length === 0 ? (
        <EmptyState
          icon="bi-shield-check"
          title="No Audit Records"
          description="No audit log entries matched your active filters."
        />
      ) : (
        <>
          <div className="surface-card overflow-hidden">
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th className="ps-4">Timestamp</th>
                    <th>Actor</th>
                    <th>Action</th>
                    <th>Entity</th>
                    <th className="pe-4">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr key={log.id}>
                      <td className="ps-4 small text-muted text-nowrap">
                        {formatDateTime(log.created_at)}
                      </td>
                      <td className="small">
                        <div className="fw-semibold" style={{ color: 'var(--ink-heading)' }}>
                          {log.actor_name}
                        </div>
                        <div className="text-muted">{log.actor_email || 'System'}</div>
                      </td>
                      <td>
                        <span className="badge rounded-pill badge-soft-purple">
                          {log.action}
                        </span>
                      </td>
                      <td className="small">
                        <span className="fw-semibold">{log.entity_type}</span>
                        {log.entity_id ? ` #${log.entity_id}` : ''}
                      </td>
                      <td className="small pe-4">{log.details || '—'}</td>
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
    </div>
  );
}
