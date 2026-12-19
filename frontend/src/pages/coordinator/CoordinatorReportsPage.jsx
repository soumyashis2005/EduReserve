import { useCallback, useEffect, useState } from 'react';
import {
  AlertBanner,
  EmptyState,
  LoadingSpinner,
  StatCard,
  StatusBadge,
} from '../../components';
import { fetchOfferings } from '../../services/offeringService';
import { downloadCsvFile } from '../../utils/formatters';
import { extractApiError } from '../../utils/validators';

export default function CoordinatorReportsPage() {
  const [offerings, setOfferings] = useState([]);
  const [termFilter, setTermFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const loadReport = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const params = { my_offerings: 'true', include_all: 'true', page: 1, per_page: 50 };
      if (termFilter.trim()) params.term = termFilter.trim();
      if (statusFilter) params.status = statusFilter;
      const res = await fetchOfferings(params);
      setOfferings(res.items);
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Unable to load enrolment report.').message);
    } finally {
      setLoading(false);
    }
  }, [termFilter, statusFilter]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const totalCapacity = offerings.reduce((sum, o) => sum + (o.capacity || 0), 0);
  const totalConfirmed = offerings.reduce((sum, o) => sum + (o.confirmed_count || 0), 0);
  const totalAvailable = offerings.reduce((sum, o) => sum + (o.available_seats || 0), 0);
  const totalWaitlisted = offerings.reduce((sum, o) => sum + (o.waitlisted_count || 0), 0);
  const overallUtilization =
    totalCapacity > 0 ? Math.round((totalConfirmed / totalCapacity) * 100) : 0;

  const handleDownloadCsv = () => {
    const headers = [
      'Offering Code',
      'Course Code',
      'Course Title',
      'Term',
      'Section',
      'Mode',
      'Status',
      'Capacity',
      'Confirmed',
      'Available',
      'Waitlisted',
      'Utilization (%)',
    ];
    const rows = offerings.map((off) => {
      const util = off.capacity > 0 ? Math.round((off.confirmed_count / off.capacity) * 100) : 0;
      return [
        off.offering_code,
        off.course?.course_code || '',
        off.course?.title || '',
        off.term,
        off.section,
        off.mode,
        off.status,
        off.capacity,
        off.confirmed_count,
        off.available_seats,
        off.waitlisted_count,
        util,
      ];
    });
    downloadCsvFile('coordinator_enrolment_report.csv', headers, rows);
  };

  return (
    <div>
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3 mb-4">
        <div>
          <h1 className="h3 fw-bold mb-1">Enrolment &amp; Seat Utilization Reports</h1>
          <p className="text-muted mb-0">
            Offering-wise capacity, confirmed enrolments, waitlist demand, and CSV export.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-brand align-self-start"
          disabled={loading || offerings.length === 0}
          onClick={handleDownloadCsv}
        >
          <i className="bi bi-download me-2" />
          Download CSV Report
        </button>
      </div>

      <AlertBanner variant="danger" message={errorMsg} onClose={() => setErrorMsg('')} />

      {/* Summary Stats */}
      <div className="row g-3 mb-4">
        <div className="col-12 col-sm-6 col-lg-3">
          <StatCard
            title="Total Capacity"
            value={totalCapacity}
            subtitle={`Across ${offerings.length} offerings`}
            icon="bi-grid"
          />
        </div>
        <div className="col-12 col-sm-6 col-lg-3">
          <StatCard
            title="Confirmed Enrolments"
            value={totalConfirmed}
            subtitle={`${totalAvailable} seats remaining`}
            icon="bi-check-circle"
            accentColor="#065f46"
            accentBg="#ecfdf5"
          />
        </div>
        <div className="col-12 col-sm-6 col-lg-3">
          <StatCard
            title="Waitlisted Students"
            value={totalWaitlisted}
            subtitle="Active FIFO queue"
            icon="bi-hourglass-split"
            accentColor="#92400e"
            accentBg="#fffbeb"
          />
        </div>
        <div className="col-12 col-sm-6 col-lg-3">
          <StatCard
            title="Seat Utilization"
            value={`${overallUtilization}%`}
            subtitle="Confirmed / Total capacity"
            icon="bi-pie-chart"
            accentColor="#1e40af"
            accentBg="#dbeafe"
          />
        </div>
      </div>

      {/* Filters */}
      <div className="surface-card p-3 p-md-4 mb-4">
        <div className="row g-3 align-items-end">
          <div className="col-md-5">
            <label htmlFor="reportTerm" className="form-label small fw-semibold">
              Filter by Term
            </label>
            <input
              id="reportTerm"
              type="text"
              className="form-control"
              placeholder="e.g. Spring 2027"
              value={termFilter}
              onChange={(e) => setTermFilter(e.target.value)}
            />
          </div>
          <div className="col-md-4">
            <label htmlFor="reportStatus" className="form-label small fw-semibold">
              Filter by Status
            </label>
            <select
              id="reportStatus"
              className="form-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="Open">Open</option>
              <option value="Closed">Closed</option>
              <option value="Cancelled">Cancelled</option>
              <option value="Completed">Completed</option>
            </select>
          </div>
          <div className="col-md-3 d-grid">
            <button
              type="button"
              className="btn btn-brand-outline"
              onClick={() => {
                setTermFilter('');
                setStatusFilter('');
              }}
            >
              Reset Filters
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label="Generating offering summary..." />
      ) : offerings.length === 0 ? (
        <EmptyState
          icon="bi-bar-chart"
          title="No Report Data"
          description="No assigned offerings match the selected filters."
        />
      ) : (
        <div className="surface-card overflow-hidden">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th className="ps-4">Offering</th>
                  <th>Course</th>
                  <th>Term &amp; Section</th>
                  <th>Status</th>
                  <th className="text-end">Capacity</th>
                  <th className="text-end">Confirmed</th>
                  <th className="text-end">Available</th>
                  <th className="text-end">Waitlisted</th>
                  <th className="pe-4" style={{ minWidth: '170px' }}>
                    Seat Utilization
                  </th>
                </tr>
              </thead>
              <tbody>
                {offerings.map((off) => {
                  const util =
                    off.capacity > 0 ? Math.round((off.confirmed_count / off.capacity) * 100) : 0;
                  return (
                    <tr key={off.id}>
                      <td className="ps-4 fw-bold small">{off.offering_code}</td>
                      <td className="small">
                        <div className="fw-semibold">{off.course?.title}</div>
                        <div className="text-muted">{off.course?.course_code}</div>
                      </td>
                      <td className="small">
                        {off.term} · Sec {off.section}
                      </td>
                      <td>
                        <StatusBadge status={off.status} />
                      </td>
                      <td className="text-end fw-semibold">{off.capacity}</td>
                      <td className="text-end text-success fw-semibold">{off.confirmed_count}</td>
                      <td className="text-end">{off.available_seats}</td>
                      <td className="text-end text-warning fw-semibold">{off.waitlisted_count}</td>
                      <td className="pe-4">
                        <div className="d-flex align-items-center gap-2">
                          <div className="progress flex-grow-1" style={{ height: '8px' }}>
                            <div
                              className="progress-bar"
                              role="progressbar"
                              style={{
                                width: `${Math.min(100, util)}%`,
                                backgroundColor: util >= 100 ? '#f59e0b' : 'var(--brand-primary)',
                              }}
                              aria-valuenow={util}
                              aria-valuemin={0}
                              aria-valuemax={100}
                            />
                          </div>
                          <span className="small fw-semibold">{util}%</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
