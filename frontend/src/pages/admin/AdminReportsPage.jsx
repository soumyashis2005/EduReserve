import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertBanner,
  EmptyState,
  LoadingSpinner,
  StatCard,
  StatusBadge,
} from '../../components';
import { fetchAdminReports } from '../../services/adminService';
import { downloadCsvFile } from '../../utils/formatters';
import { extractApiError } from '../../utils/validators';

export default function AdminReportsPage() {
  const [termFilter, setTermFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const seqRef = useRef(0);

  const loadReports = useCallback(async () => {
    const seq = ++seqRef.current;
    setLoading(true);
    setErrorMsg('');
    try {
      const params = {};
      if (termFilter.trim()) params.term = termFilter.trim();
      if (statusFilter) params.status = statusFilter;
      const data = await fetchAdminReports(params);
      if (seq !== seqRef.current) return;
      setReport(data);
    } catch (err) {
      if (seq !== seqRef.current) return;
      setErrorMsg(extractApiError(err, 'Unable to load administrator reports.').message);
    } finally {
      if (seq === seqRef.current) {
        setLoading(false);
      }
    }
  }, [termFilter, statusFilter]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const summary = report?.summary || {};
  const courseReports = report?.course_reports || [];
  const offeringReports = report?.offering_reports || [];

  const handleExportCoursesCsv = () => {
    const headers = [
      'Course Code',
      'Course Title',
      'Category',
      'Offerings',
      'Total Capacity',
      'Confirmed',
      'Waitlisted',
      'Cancelled',
      'Rejected',
      'Utilization (%)',
    ];
    const rows = courseReports.map((c) => [
      c.course_code,
      c.course_title,
      c.category_name,
      c.offerings_count,
      c.total_capacity,
      c.confirmed_count,
      c.waitlisted_count,
      c.cancelled_count,
      c.rejected_count,
      c.utilization_pct,
    ]);
    downloadCsvFile('admin_course_reservation_report.csv', headers, rows);
  };

  const handleExportOfferingsCsv = () => {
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
    const rows = offeringReports.map((o) => [
      o.offering_code,
      o.course_code,
      o.course_title,
      o.term,
      o.section,
      o.mode,
      o.status,
      o.capacity,
      o.confirmed_count,
      o.available_seats,
      o.waitlisted_count,
      o.utilization_pct,
    ]);
    downloadCsvFile('admin_offering_utilization_report.csv', headers, rows);
  };

  return (
    <div>
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3 mb-4">
        <div>
          <h1 className="h3 fw-bold mb-1">System Analytics &amp; Reports</h1>
          <p className="text-muted mb-0">
            Course-wise and offering-wise enrolment statistics, waitlist comparison, and CSV exports.
          </p>
        </div>
        <div className="d-flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-brand-outline"
            disabled={loading || courseReports.length === 0}
            onClick={handleExportCoursesCsv}
          >
            <i className="bi bi-download me-2" />
            Export Course CSV
          </button>
          <button
            type="button"
            className="btn btn-brand"
            disabled={loading || offeringReports.length === 0}
            onClick={handleExportOfferingsCsv}
          >
            <i className="bi bi-download me-2" />
            Export Offering CSV
          </button>
        </div>
      </div>

      <AlertBanner variant="danger" message={errorMsg} onClose={() => setErrorMsg('')} />

      {/* Summary Stats */}
      <div className="row g-3 mb-4">
        <div className="col-12 col-sm-6 col-lg-3">
          <StatCard
            title="Students / Coordinators"
            value={`${summary.total_students ?? 0} / ${summary.total_coordinators ?? 0}`}
            subtitle={`${summary.total_users ?? 0} total platform users`}
            icon="bi-people"
          />
        </div>
        <div className="col-12 col-sm-6 col-lg-3">
          <StatCard
            title="Confirmed vs Waitlisted"
            value={`${summary.total_confirmed ?? 0} vs ${summary.total_waitlisted ?? 0}`}
            subtitle={`${summary.total_cancelled ?? 0} cancelled · ${summary.total_rejected ?? 0} rejected`}
            icon="bi-bar-chart"
            accentColor="#065f46"
            accentBg="#ecfdf5"
          />
        </div>
        <div className="col-12 col-sm-6 col-lg-3">
          <StatCard
            title="Total Capacity"
            value={summary.total_capacity ?? 0}
            subtitle={`${summary.total_available ?? 0} seats available`}
            icon="bi-grid"
            accentColor="#075985"
            accentBg="#e0f2fe"
          />
        </div>
        <div className="col-12 col-sm-6 col-lg-3">
          <StatCard
            title="Overall Utilization"
            value={`${summary.seat_utilization_pct ?? 0}%`}
            subtitle={`Across ${summary.total_offerings ?? 0} offerings`}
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
            <label htmlFor="adminRepTerm" className="form-label small fw-semibold">
              Filter by Term
            </label>
            <input
              id="adminRepTerm"
              type="text"
              className="form-control"
              placeholder="e.g. Spring 2027"
              value={termFilter}
              onChange={(e) => setTermFilter(e.target.value)}
            />
          </div>
          <div className="col-md-4">
            <label htmlFor="adminRepStatus" className="form-label small fw-semibold">
              Filter by Offering Status
            </label>
            <select
              id="adminRepStatus"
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
              Reset
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label="Aggregating system reports..." />
      ) : offeringReports.length === 0 ? (
        <EmptyState
          icon="bi-bar-chart"
          title="No Report Data"
          description="No offerings matched your current term or status filter."
        />
      ) : (
        <div className="d-flex flex-column gap-4">
          {/* Course-wise Summary */}
          <div className="surface-card overflow-hidden">
            <div className="p-4 border-bottom">
              <h2 className="h5 fw-bold mb-0">Course-Wise Reservation Summary</h2>
            </div>
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th className="ps-4">Course</th>
                    <th>Category</th>
                    <th className="text-end">Offerings</th>
                    <th className="text-end">Capacity</th>
                    <th className="text-end">Confirmed</th>
                    <th className="text-end">Waitlisted</th>
                    <th className="text-end pe-4">Utilization</th>
                  </tr>
                </thead>
                <tbody>
                  {courseReports.map((c) => (
                    <tr key={c.course_id}>
                      <td className="ps-4 small">
                        <div className="fw-bold">{c.course_code}</div>
                        <div className="text-muted">{c.course_title}</div>
                      </td>
                      <td className="small">{c.category_name}</td>
                      <td className="text-end">{c.offerings_count}</td>
                      <td className="text-end fw-semibold">{c.total_capacity}</td>
                      <td className="text-end text-success fw-semibold">{c.confirmed_count}</td>
                      <td className="text-end text-warning fw-semibold">{c.waitlisted_count}</td>
                      <td className="text-end pe-4 fw-semibold">{c.utilization_pct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Offering-wise Capacity & Utilization */}
          <div className="surface-card overflow-hidden">
            <div className="p-4 border-bottom">
              <h2 className="h5 fw-bold mb-0">Offering-Wise Capacity &amp; Seat Utilization</h2>
            </div>
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th className="ps-4">Offering</th>
                    <th>Term &amp; Section</th>
                    <th>Status</th>
                    <th className="text-end">Capacity</th>
                    <th className="text-end">Confirmed</th>
                    <th className="text-end">Available</th>
                    <th className="text-end">Waitlisted</th>
                    <th className="pe-4" style={{ minWidth: '170px' }}>
                      Utilization
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {offeringReports.map((off) => (
                    <tr key={off.offering_id}>
                      <td className="ps-4 small">
                        <div className="fw-bold">{off.offering_code}</div>
                        <div className="text-muted">{off.course_title}</div>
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
                                width: `${Math.min(100, off.utilization_pct)}%`,
                                backgroundColor:
                                  off.utilization_pct >= 100 ? '#f59e0b' : 'var(--brand-primary)',
                              }}
                              aria-valuenow={off.utilization_pct}
                              aria-valuemin={0}
                              aria-valuemax={100}
                            />
                          </div>
                          <span className="small fw-semibold">{off.utilization_pct}%</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
