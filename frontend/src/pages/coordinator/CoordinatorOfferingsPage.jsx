import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertBanner,
  ConfirmModal,
  EmptyState,
  FormInput,
  LoadingSpinner,
  PaginationBar,
  StatusBadge,
} from '../../components';
import { fetchCourses } from '../../services/courseService';
import {
  createOffering,
  deleteOffering,
  fetchOfferings,
  updateOffering,
} from '../../services/offeringService';
import {
  formatDateTime,
  toDateTimeLocalValue,
  toIsoStringOrNull,
} from '../../utils/formatters';
import { extractApiError } from '../../utils/validators';

function buildEmptyForm(defaultCourseId = '') {
  const now = new Date();
  const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const cancelDate = new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000);
  return {
    course_id: defaultCourseId,
    term: 'Spring 2027',
    section: 'B',
    schedule: 'Tue / Thu 14:00 - 15:30',
    mode: 'Online',
    location: 'Virtual Lecture Room 2',
    capacity: '25',
    eligible_programmes: 'ALL',
    min_semester: '1',
    registration_start: toDateTimeLocalValue(now.toISOString()),
    registration_end: toDateTimeLocalValue(nextMonth.toISOString()),
    cancellation_deadline: toDateTimeLocalValue(cancelDate.toISOString()),
    waitlist_enabled: true,
    status: 'Open',
  };
}

export default function CoordinatorOfferingsPage() {
  const [courses, setCourses] = useState([]);
  const [offerings, setOfferings] = useState([]);
  const [meta, setMeta] = useState({ page: 1, per_page: 10, total: 0, total_pages: 1 });

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [termFilter, setTermFilter] = useState('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingOffering, setEditingOffering] = useState(null);
  const [form, setForm] = useState(() => buildEmptyForm());
  const [formErrors, setFormErrors] = useState({});
  const [modalApiError, setModalApiError] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    async function loadCourseOptions() {
      try {
        const res = await fetchCourses({ page: 1, per_page: 50, include_inactive: 'false' });
        setCourses(res.items);
      } catch {
        // ignore; handled when modal opens
      }
    }
    loadCourseOptions();
  }, []);

  const loadOfferings = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setErrorMsg('');
    try {
      const params = {
        my_offerings: 'true',
        include_all: 'true',
        page,
        per_page: 10,
      };
      if (search.trim()) params.search = search.trim();
      if (statusFilter) params.status = statusFilter;
      if (termFilter.trim()) params.term = termFilter.trim();

      const data = await fetchOfferings(params);
      if (seq !== requestSeqRef.current) return;
      setOfferings(data.items);
      setMeta(data.meta);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setErrorMsg(extractApiError(err, 'Unable to load assigned course offerings.').message);
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [page, search, statusFilter, termFilter]);

  useEffect(() => {
    loadOfferings();
  }, [loadOfferings]);

  const openCreateModal = () => {
    const firstCourseId = courses[0]?.id ? String(courses[0].id) : '';
    setEditingOffering(null);
    setForm(buildEmptyForm(firstCourseId));
    setFormErrors({});
    setModalApiError('');
    setModalOpen(true);
  };

  const openEditModal = (off) => {
    setEditingOffering(off);
    setForm({
      course_id: String(off.course_id),
      term: off.term || '',
      section: off.section || '',
      schedule: off.schedule || '',
      mode: off.mode || 'Online',
      location: off.location || '',
      capacity: String(off.capacity || 1),
      eligible_programmes: off.eligible_programmes || 'ALL',
      min_semester: String(off.min_semester || 1),
      registration_start: toDateTimeLocalValue(off.registration_start),
      registration_end: toDateTimeLocalValue(off.registration_end),
      cancellation_deadline: toDateTimeLocalValue(off.cancellation_deadline),
      waitlist_enabled: Boolean(off.waitlist_enabled),
      status: off.status || 'Open',
    });
    setFormErrors({});
    setModalApiError('');
    setModalOpen(true);
  };

  const handleFormChange = (event) => {
    const { name, value, type, checked } = event.target;
    setForm((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
    setFormErrors((prev) => ({ ...prev, [name]: '' }));
    if (modalApiError) setModalApiError('');
  };

  const handleSaveOffering = async (event) => {
    event.preventDefault();
    const errs = {};
    if (!form.course_id) errs.course_id = 'Course is required.';
    if (form.term.trim().length < 3) errs.term = 'Term is required.';
    if (!form.section.trim()) errs.section = 'Section is required.';
    if (form.schedule.trim().length < 3) errs.schedule = 'Schedule is required.';
    if (form.location.trim().length < 2) errs.location = 'Location is required.';
    const cap = Number(form.capacity);
    if (!Number.isInteger(cap) || cap < 1) errs.capacity = 'Capacity must be at least 1.';
    const sem = Number(form.min_semester);
    if (!Number.isInteger(sem) || sem < 1 || sem > 12) errs.min_semester = 'Semester must be 1–12.';
    if (!form.registration_start) errs.registration_start = 'Registration start date is required.';
    if (!form.registration_end) errs.registration_end = 'Registration end date is required.';

    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      return;
    }

    setSaving(true);
    setModalApiError('');
    try {
      const payload = {
        course_id: Number(form.course_id),
        term: form.term.trim(),
        section: form.section.trim().toUpperCase(),
        schedule: form.schedule.trim(),
        mode: form.mode,
        location: form.location.trim(),
        capacity: Number(form.capacity),
        eligible_programmes: form.eligible_programmes.trim() || 'ALL',
        min_semester: Number(form.min_semester),
        registration_start: toIsoStringOrNull(form.registration_start),
        registration_end: toIsoStringOrNull(form.registration_end),
        cancellation_deadline: form.cancellation_deadline
          ? toIsoStringOrNull(form.cancellation_deadline)
          : null,
        waitlist_enabled: Boolean(form.waitlist_enabled),
        status: form.status,
      };

      if (editingOffering) {
        const res = await updateOffering(editingOffering.id, payload);
        setSuccessMsg(`Updated offering ${res.offering.offering_code}.`);
      } else {
        const res = await createOffering(payload);
        setSuccessMsg(`Created offering ${res.offering.offering_code}.`);
      }

      setModalOpen(false);
      await loadOfferings();
    } catch (err) {
      const parsed = extractApiError(err, 'Unable to save course offering.');
      setModalApiError(parsed.message);
      setFormErrors(parsed.fieldErrors);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg('');
    try {
      await deleteOffering(deleteTarget.id);
      setSuccessMsg(`Deleted offering ${deleteTarget.offering_code}.`);
      setDeleteTarget(null);
      await loadOfferings();
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Unable to delete offering.').message);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3 mb-4">
        <div>
          <h1 className="h3 fw-bold mb-1">Manage Course Offerings</h1>
          <p className="text-muted mb-0">
            Create and manage schedules, capacities, eligibility rules, and registration windows for your offerings.
          </p>
        </div>
        <button type="button" className="btn btn-brand align-self-start" onClick={openCreateModal}>
          <i className="bi bi-plus-lg me-2" />
          New Course Offering
        </button>
      </div>

      <AlertBanner variant="success" message={successMsg} onClose={() => setSuccessMsg('')} />
      <AlertBanner variant="danger" message={errorMsg} onClose={() => setErrorMsg('')} />

      {/* Filters */}
      <div className="surface-card p-3 p-md-4 mb-4">
        <div className="row g-3 align-items-end">
          <div className="col-md-5">
            <label htmlFor="offSearch" className="form-label small fw-semibold">
              Search Offering or Course
            </label>
            <input
              id="offSearch"
              type="search"
              className="form-control"
              placeholder="e.g. CS301 or Spring"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="col-md-3">
            <label htmlFor="offTerm" className="form-label small fw-semibold">
              Term
            </label>
            <input
              id="offTerm"
              type="text"
              className="form-control"
              placeholder="e.g. Spring 2027"
              value={termFilter}
              onChange={(e) => {
                setTermFilter(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="col-md-2">
            <label htmlFor="offStatus" className="form-label small fw-semibold">
              Status
            </label>
            <select
              id="offStatus"
              className="form-select"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              <option value="Open">Open</option>
              <option value="Closed">Closed</option>
              <option value="Cancelled">Cancelled</option>
              <option value="Completed">Completed</option>
            </select>
          </div>
          <div className="col-md-2 d-grid">
            <button
              type="button"
              className="btn btn-brand-outline"
              onClick={() => {
                setSearch('');
                setTermFilter('');
                setStatusFilter('');
                setPage(1);
              }}
            >
              Reset
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading your course offerings..." />
      ) : offerings.length === 0 ? (
        <EmptyState
          icon="bi-calendar-x"
          title="No Offerings Found"
          description="No assigned course offerings match your filters."
          actionLabel="Create Offering"
          onAction={openCreateModal}
        />
      ) : (
        <>
          <div className="surface-card overflow-hidden">
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th className="ps-4">Offering &amp; Course</th>
                    <th>Schedule &amp; Mode</th>
                    <th>Seats (Conf / Cap)</th>
                    <th>Waitlist</th>
                    <th>Reg. Window</th>
                    <th>Status</th>
                    <th className="text-end pe-4">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {offerings.map((off) => (
                    <tr key={off.id}>
                      <td className="ps-4">
                        <div className="fw-bold" style={{ color: 'var(--ink-heading)' }}>
                          {off.offering_code}
                        </div>
                        <div className="small text-muted">
                          {off.course?.course_code}: {off.course?.title} ({off.term} · Sec {off.section})
                        </div>
                      </td>
                      <td className="small">
                        <div>{off.schedule}</div>
                        <div className="d-flex align-items-center gap-2 mt-1">
                          <StatusBadge status={off.mode} />
                          <span className="text-muted">{off.location}</span>
                        </div>
                      </td>
                      <td className="small">
                        <div className="fw-bold">
                          {off.confirmed_count} / {off.capacity}
                        </div>
                        <div className={off.available_seats > 0 ? 'text-success' : 'text-warning fw-semibold'}>
                          {off.available_seats} available
                        </div>
                      </td>
                      <td className="small">
                        <Link
                          to={`/coordinator/waitlists?offering_id=${off.id}`}
                          className="fw-semibold text-decoration-none"
                        >
                          {off.waitlisted_count} waiting
                        </Link>
                      </td>
                      <td className="small text-muted">
                        <div>From: {formatDateTime(off.registration_start)}</div>
                        <div>Until: {formatDateTime(off.registration_end)}</div>
                      </td>
                      <td>
                        <StatusBadge status={off.status} />
                      </td>
                      <td className="text-end pe-4">
                        <div className="d-inline-flex gap-2">
                          <Link
                            to={`/coordinator/enrolments?offering_id=${off.id}`}
                            className="btn btn-sm btn-brand-outline"
                          >
                            Enrolments
                          </Link>
                          <button
                            type="button"
                            className="btn btn-sm btn-brand"
                            onClick={() => openEditModal(off)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={() => setDeleteTarget(off)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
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

      {/* Create / Edit Offering Modal */}
      {modalOpen && (
        <>
          <div
            className="modal-backdrop fade show"
            style={{ backgroundColor: 'rgba(33, 11, 58, 0.45)' }}
            onClick={saving ? undefined : () => setModalOpen(false)}
          />
          <div className="modal fade show d-block" tabIndex="-1" role="dialog" aria-modal="true">
            <div className="modal-dialog modal-dialog-centered modal-lg modal-dialog-scrollable">
              <div className="modal-content border-0 rounded-4 shadow-lg">
                <div className="modal-header border-bottom">
                  <h2 className="modal-title h5 fw-bold mb-0">
                    {editingOffering
                      ? `Edit Offering — ${editingOffering.offering_code}`
                      : 'Create New Course Offering'}
                  </h2>
                  <button
                    type="button"
                    className="btn-close"
                    aria-label="Close"
                    disabled={saving}
                    onClick={() => setModalOpen(false)}
                  />
                </div>
                <form onSubmit={handleSaveOffering} noValidate>
                  <div className="modal-body p-4">
                    <AlertBanner
                      variant="danger"
                      message={modalApiError}
                      onClose={() => setModalApiError('')}
                    />

                    <div className="row">
                      <div className="col-md-6 mb-3">
                        <label htmlFor="offCourseId" className="form-label fw-medium text-dark">
                          Course <span className="text-danger">*</span>
                        </label>
                        <select
                          id="offCourseId"
                          name="course_id"
                          className={`form-select${formErrors.course_id ? ' is-invalid' : ''}`}
                          value={form.course_id}
                          onChange={handleFormChange}
                          disabled={Boolean(editingOffering)}
                        >
                          <option value="">Select course...</option>
                          {courses.map((c) => (
                            <option key={c.id} value={String(c.id)}>
                              {c.course_code} — {c.title}
                            </option>
                          ))}
                        </select>
                        {formErrors.course_id && (
                          <div className="invalid-feedback d-block">{formErrors.course_id}</div>
                        )}
                      </div>
                      <div className="col-md-4">
                        <FormInput
                          name="term"
                          label="Academic Term"
                          value={form.term}
                          onChange={handleFormChange}
                          placeholder="Spring 2027"
                          error={formErrors.term}
                          required
                        />
                      </div>
                      <div className="col-md-2">
                        <FormInput
                          name="section"
                          label="Section"
                          value={form.section}
                          onChange={handleFormChange}
                          placeholder="A"
                          error={formErrors.section}
                          required
                        />
                      </div>
                    </div>

                    <div className="row">
                      <div className="col-md-5">
                        <FormInput
                          name="schedule"
                          label="Schedule"
                          value={form.schedule}
                          onChange={handleFormChange}
                          placeholder="Mon / Wed 10:00 - 11:30"
                          error={formErrors.schedule}
                          required
                        />
                      </div>
                      <div className="col-md-3 mb-3">
                        <label htmlFor="offMode" className="form-label fw-medium text-dark">
                          Delivery Mode <span className="text-danger">*</span>
                        </label>
                        <select
                          id="offMode"
                          name="mode"
                          className="form-select"
                          value={form.mode}
                          onChange={handleFormChange}
                        >
                          <option value="Online">Online</option>
                          <option value="Offline">Offline</option>
                        </select>
                      </div>
                      <div className="col-md-4">
                        <FormInput
                          name="location"
                          label="Location / Room"
                          value={form.location}
                          onChange={handleFormChange}
                          placeholder="Room 204 / Zoom Link"
                          error={formErrors.location}
                          required
                        />
                      </div>
                    </div>

                    <div className="row">
                      <div className="col-md-3">
                        <FormInput
                          name="capacity"
                          label="Capacity"
                          type="number"
                          min={1}
                          max={1000}
                          value={form.capacity}
                          onChange={handleFormChange}
                          error={formErrors.capacity}
                          required
                        />
                      </div>
                      <div className="col-md-3">
                        <FormInput
                          name="min_semester"
                          label="Min. Semester"
                          type="number"
                          min={1}
                          max={12}
                          value={form.min_semester}
                          onChange={handleFormChange}
                          error={formErrors.min_semester}
                          required
                        />
                      </div>
                      <div className="col-md-3 mb-3">
                        <label htmlFor="offStatusSelect" className="form-label fw-medium text-dark">
                          Status
                        </label>
                        <select
                          id="offStatusSelect"
                          name="status"
                          className="form-select"
                          value={form.status}
                          onChange={handleFormChange}
                        >
                          <option value="Open">Open</option>
                          <option value="Closed">Closed</option>
                          <option value="Cancelled">Cancelled</option>
                          <option value="Completed">Completed</option>
                        </select>
                      </div>
                      <div className="col-md-3 d-flex align-items-center pt-md-3 mb-3">
                        <div className="form-check form-switch">
                          <input
                            id="waitlistEnabledCheck"
                            name="waitlist_enabled"
                            type="checkbox"
                            className="form-check-input"
                            checked={form.waitlist_enabled}
                            onChange={handleFormChange}
                          />
                          <label htmlFor="waitlistEnabledCheck" className="form-check-label small fw-medium">
                            Waitlist Enabled
                          </label>
                        </div>
                      </div>
                    </div>

                    <FormInput
                      name="eligible_programmes"
                      label="Eligible Programmes"
                      value={form.eligible_programmes}
                      onChange={handleFormChange}
                      placeholder="ALL or comma-separated e.g. B.Tech CS,B.Sc Data Science"
                      helpText="Use 'ALL' to allow all programmes, or comma-separated programme names."
                      error={formErrors.eligible_programmes}
                    />

                    <div className="row">
                      <div className="col-md-4">
                        <FormInput
                          name="registration_start"
                          label="Registration Opens"
                          type="datetime-local"
                          value={form.registration_start}
                          onChange={handleFormChange}
                          error={formErrors.registration_start}
                          required
                        />
                      </div>
                      <div className="col-md-4">
                        <FormInput
                          name="registration_end"
                          label="Registration Deadline"
                          type="datetime-local"
                          value={form.registration_end}
                          onChange={handleFormChange}
                          error={formErrors.registration_end}
                          required
                        />
                      </div>
                      <div className="col-md-4">
                        <FormInput
                          name="cancellation_deadline"
                          label="Cancellation Deadline"
                          type="datetime-local"
                          value={form.cancellation_deadline}
                          onChange={handleFormChange}
                          error={formErrors.cancellation_deadline}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="modal-footer border-top">
                    <button
                      type="button"
                      className="btn btn-brand-outline"
                      disabled={saving}
                      onClick={() => setModalOpen(false)}
                    >
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-brand" disabled={saving}>
                      {saving
                        ? 'Saving...'
                        : editingOffering
                        ? 'Save Offering Changes'
                        : 'Create Offering'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Course Offering"
        message={
          deleteTarget
            ? `Delete offering ${deleteTarget.offering_code}? Offerings with existing reservation records cannot be deleted.`
            : ''
        }
        confirmLabel="Yes, Delete Offering"
        cancelLabel="Cancel"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
