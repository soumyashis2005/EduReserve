import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertBanner,
  ConfirmModal,
  EmptyState,
  FormInput,
  LoadingSpinner,
  PaginationBar,
  StatusBadge,
} from '../../components';
import {
  createCourse,
  deleteCourse,
  fetchCategories,
  fetchCourses,
  publishCourse,
  unpublishCourse,
  updateCourse,
} from '../../services/courseService';
import { extractApiError } from '../../utils/validators';

const EMPTY_COURSE_FORM = {
  course_code: '',
  title: '',
  description: '',
  category_id: '',
  credits: '3',
  instructor_name: '',
  image_url: '',
  is_active: true,
  prerequisite_ids: [],
};

export default function AdminCoursesPage() {
  const [categories, setCategories] = useState([]);
  const [allCourses, setAllCourses] = useState([]);

  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [credits, setCredits] = useState('');
  const [includeInactive, setIncludeInactive] = useState(true);
  const [page, setPage] = useState(1);

  const [courses, setCourses] = useState([]);
  const [meta, setMeta] = useState({ page: 1, per_page: 9, total: 0, total_pages: 1 });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState(null);
  const [form, setForm] = useState(EMPTY_COURSE_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [modalApiError, setModalApiError] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState(null);

  const seqRef = useRef(0);

  const loadMetadata = useCallback(async () => {
    try {
      const [cats, allRes] = await Promise.all([
        fetchCategories(),
        fetchCourses({ page: 1, per_page: 50, include_inactive: 'true' }),
      ]);
      setCategories(cats);
      setAllCourses(allRes.items);
    } catch {
      // handled cleanly during course list load
    }
  }, []);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  const loadCourses = useCallback(async () => {
    const seq = ++seqRef.current;
    setLoading(true);
    setErrorMsg('');
    try {
      const params = {
        page,
        per_page: 9,
        include_inactive: includeInactive ? 'true' : 'false',
      };
      if (search.trim()) params.search = search.trim();
      if (categoryId) params.category_id = categoryId;
      if (credits) params.credits = credits;

      const data = await fetchCourses(params);
      if (seq !== seqRef.current) return;
      setCourses(data.items);
      setMeta(data.meta);
    } catch (err) {
      if (seq !== seqRef.current) return;
      setErrorMsg(extractApiError(err, 'Unable to load courses.').message);
    } finally {
      if (seq === seqRef.current) {
        setLoading(false);
      }
    }
  }, [page, search, categoryId, credits, includeInactive]);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  const openCreateModal = () => {
    setEditingCourse(null);
    setForm({
      ...EMPTY_COURSE_FORM,
      category_id: categories[0]?.id ? String(categories[0].id) : '',
    });
    setFormErrors({});
    setModalApiError('');
    setModalOpen(true);
  };

  const openEditModal = (course) => {
    setEditingCourse(course);
    setForm({
      course_code: course.course_code || '',
      title: course.title || '',
      description: course.description || '',
      category_id: String(course.category_id || ''),
      credits: String(course.credits || 3),
      instructor_name: course.instructor_name || '',
      image_url: course.image_url || '',
      is_active: Boolean(course.is_active),
      prerequisite_ids: (course.prerequisites || []).map((p) => p.id),
    });
    setFormErrors({});
    setModalApiError('');
    setModalOpen(true);
  };

  const handleTogglePrereq = (prereqId) => {
    setForm((prev) => {
      const exists = prev.prerequisite_ids.includes(prereqId);
      return {
        ...prev,
        prerequisite_ids: exists
          ? prev.prerequisite_ids.filter((id) => id !== prereqId)
          : [...prev.prerequisite_ids, prereqId],
      };
    });
  };

  const handleSaveCourse = async (event) => {
    event.preventDefault();
    const errs = {};
    if (form.course_code.trim().length < 3) errs.course_code = 'Course code must be at least 3 characters.';
    if (form.title.trim().length < 3) errs.title = 'Title must be at least 3 characters.';
    if (form.description.trim().length < 10) errs.description = 'Description must be at least 10 characters.';
    if (!form.category_id) errs.category_id = 'Category is required.';
    if (form.instructor_name.trim().length < 2) errs.instructor_name = 'Instructor name is required.';

    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      return;
    }

    setSaving(true);
    setModalApiError('');
    try {
      const payload = {
        course_code: form.course_code.trim().toUpperCase(),
        title: form.title.trim(),
        description: form.description.trim(),
        category_id: Number(form.category_id),
        credits: Number(form.credits),
        instructor_name: form.instructor_name.trim(),
        image_url: form.image_url.trim() || null,
        is_active: Boolean(form.is_active),
        prerequisite_ids: form.prerequisite_ids,
      };
      if (editingCourse) {
        const res = await updateCourse(editingCourse.id, payload);
        setSuccessMsg(`Updated course ${res.course.course_code}.`);
      } else {
        const res = await createCourse(payload);
        setSuccessMsg(`Created course ${res.course.course_code} (${res.course.title}).`);
      }
      setModalOpen(false);
      await Promise.all([loadCourses(), loadMetadata()]);
    } catch (err) {
      const parsed = extractApiError(err, 'Unable to save course.');
      setModalApiError(parsed.message);
      setFormErrors(parsed.fieldErrors);
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (course) => {
    setTogglingId(course.id);
    setErrorMsg('');
    try {
      const res = course.is_active
        ? await unpublishCourse(course.id)
        : await publishCourse(course.id);
      setSuccessMsg(
        `${res.course.course_code} is now ${res.course.is_active ? 'Published' : 'Unpublished'}.`
      );
      await loadCourses();
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Unable to change publish status.').message);
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg('');
    try {
      await deleteCourse(deleteTarget.id);
      setSuccessMsg(`Deleted course ${deleteTarget.course_code}.`);
      setDeleteTarget(null);
      await Promise.all([loadCourses(), loadMetadata()]);
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Unable to delete course.').message);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3 mb-4">
        <div>
          <h1 className="h3 fw-bold mb-1">Manage Courses</h1>
          <p className="text-muted mb-0">
            Create courses, configure prerequisites, publish/unpublish visibility, and enforce deletion integrity.
          </p>
        </div>
        <button type="button" className="btn btn-brand align-self-start" onClick={openCreateModal}>
          <i className="bi bi-plus-lg me-2" />
          New Course
        </button>
      </div>

      <AlertBanner variant="success" message={successMsg} onClose={() => setSuccessMsg('')} />
      <AlertBanner variant="danger" message={errorMsg} onClose={() => setErrorMsg('')} />

      {/* Filters */}
      <div className="surface-card p-3 p-md-4 mb-4">
        <div className="row g-3 align-items-end">
          <div className="col-md-4">
            <label htmlFor="adminCourseSearch" className="form-label small fw-semibold">
              Search Title or Code
            </label>
            <input
              id="adminCourseSearch"
              type="search"
              className="form-control"
              placeholder="e.g. CS301 or Machine Learning"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="col-md-3">
            <label htmlFor="adminCourseCat" className="form-label small fw-semibold">
              Category
            </label>
            <select
              id="adminCourseCat"
              className="form-select"
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={String(cat.id)}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>
          <div className="col-md-2">
            <label htmlFor="adminCourseCredits" className="form-label small fw-semibold">
              Credits
            </label>
            <select
              id="adminCourseCredits"
              className="form-select"
              value={credits}
              onChange={(e) => {
                setCredits(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Any</option>
              {[1, 2, 3, 4, 5, 6].map((c) => (
                <option key={c} value={String(c)}>
                  {c} Credits
                </option>
              ))}
            </select>
          </div>
          <div className="col-md-3 d-flex align-items-center justify-content-between gap-2">
            <div className="form-check form-switch mb-2">
              <input
                id="adminInactiveSwitch"
                type="checkbox"
                className="form-check-input"
                checked={includeInactive}
                onChange={(e) => {
                  setIncludeInactive(e.target.checked);
                  setPage(1);
                }}
              />
              <label htmlFor="adminInactiveSwitch" className="form-check-label small">
                Include unpublished
              </label>
            </div>
            {(search || categoryId || credits) && (
              <button
                type="button"
                className="btn btn-sm btn-brand-outline mb-1"
                onClick={() => {
                  setSearch('');
                  setCategoryId('');
                  setCredits('');
                  setPage(1);
                }}
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading courses..." />
      ) : courses.length === 0 ? (
        <EmptyState
          icon="bi-book"
          title="No Courses Found"
          description="No courses matched your filters, or none have been created yet."
          actionLabel="Create Course"
          onAction={openCreateModal}
        />
      ) : (
        <>
          <div className="row g-4">
            {courses.map((course) => (
              <div key={course.id} className="col-md-6 col-lg-4">
                <div className="surface-card p-4 h-100 d-flex flex-column justify-content-between">
                  <div>
                    <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
                      <span className="badge rounded-pill badge-soft-purple">
                        {course.course_code}
                      </span>
                      <StatusBadge
                        status={course.is_active ? 'Published' : 'Unpublished'}
                      />
                    </div>
                    <h2 className="h5 fw-bold mb-1">{course.title}</h2>
                    <div className="small text-muted mb-2">
                      {course.category_name} · {course.credits} Credits · {course.instructor_name}
                    </div>
                    <p className="small text-body mb-3">
                      {course.description?.length > 100
                        ? `${course.description.slice(0, 100)}...`
                        : course.description}
                    </p>
                    <div className="mb-3">
                      <div className="small fw-semibold text-muted mb-1">Prerequisites</div>
                      {course.prerequisites?.length > 0 ? (
                        <div className="d-flex flex-wrap gap-1">
                          {course.prerequisites.map((p) => (
                            <span key={p.id} className="badge text-bg-light border text-dark">
                              {p.course_code}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="small text-muted">None</span>
                      )}
                    </div>
                  </div>

                  <div className="d-flex flex-wrap gap-2 pt-3 border-top" style={{ borderColor: 'var(--border-subtle)' }}>
                    <button
                      type="button"
                      className="btn btn-sm btn-brand"
                      onClick={() => openEditModal(course)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-brand-outline"
                      disabled={togglingId === course.id}
                      onClick={() => handleTogglePublish(course)}
                    >
                      {course.is_active ? 'Unpublish' : 'Publish'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger ms-auto"
                      onClick={() => setDeleteTarget(course)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <PaginationBar
            page={meta.page}
            totalPages={meta.total_pages}
            total={meta.total}
            onPageChange={setPage}
          />
        </>
      )}

      {/* Create / Edit Course Modal */}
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
                    {editingCourse ? `Edit Course — ${editingCourse.course_code}` : 'Create New Course'}
                  </h2>
                  <button
                    type="button"
                    className="btn-close"
                    aria-label="Close"
                    disabled={saving}
                    onClick={() => setModalOpen(false)}
                  />
                </div>
                <form onSubmit={handleSaveCourse} noValidate>
                  <div className="modal-body p-4">
                    <AlertBanner
                      variant="danger"
                      message={modalApiError}
                      onClose={() => setModalApiError('')}
                    />
                    <div className="row">
                      <div className="col-md-4">
                        <FormInput
                          name="course_code"
                          label="Course Code"
                          value={form.course_code}
                          onChange={(e) =>
                            setForm((prev) => ({ ...prev, course_code: e.target.value }))
                          }
                          placeholder="e.g. AI310"
                          error={formErrors.course_code}
                          required
                        />
                      </div>
                      <div className="col-md-8">
                        <FormInput
                          name="title"
                          label="Course Title"
                          value={form.title}
                          onChange={(e) =>
                            setForm((prev) => ({ ...prev, title: e.target.value }))
                          }
                          error={formErrors.title}
                          required
                        />
                      </div>
                    </div>

                    <div className="mb-3">
                      <label htmlFor="adminCourseDesc" className="form-label fw-medium text-dark">
                        Description <span className="text-danger">*</span>
                      </label>
                      <textarea
                        id="adminCourseDesc"
                        className={`form-control${formErrors.description ? ' is-invalid' : ''}`}
                        rows="3"
                        value={form.description}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, description: e.target.value }))
                        }
                      />
                      {formErrors.description && (
                        <div className="invalid-feedback d-block">{formErrors.description}</div>
                      )}
                    </div>

                    <div className="row">
                      <div className="col-md-5 mb-3">
                        <label htmlFor="adminCourseCatSelect" className="form-label fw-medium text-dark">
                          Category <span className="text-danger">*</span>
                        </label>
                        <select
                          id="adminCourseCatSelect"
                          className={`form-select${formErrors.category_id ? ' is-invalid' : ''}`}
                          value={form.category_id}
                          onChange={(e) =>
                            setForm((prev) => ({ ...prev, category_id: e.target.value }))
                          }
                        >
                          <option value="">Select category...</option>
                          {categories.map((cat) => (
                            <option key={cat.id} value={String(cat.id)}>
                              {cat.name}
                            </option>
                          ))}
                        </select>
                        {formErrors.category_id && (
                          <div className="invalid-feedback d-block">{formErrors.category_id}</div>
                        )}
                      </div>
                      <div className="col-md-3">
                        <FormInput
                          name="credits"
                          label="Credits"
                          type="number"
                          min={1}
                          max={10}
                          value={form.credits}
                          onChange={(e) =>
                            setForm((prev) => ({ ...prev, credits: e.target.value }))
                          }
                          error={formErrors.credits}
                          required
                        />
                      </div>
                      <div className="col-md-4">
                        <FormInput
                          name="instructor_name"
                          label="Instructor Name"
                          value={form.instructor_name}
                          onChange={(e) =>
                            setForm((prev) => ({ ...prev, instructor_name: e.target.value }))
                          }
                          error={formErrors.instructor_name}
                          required
                        />
                      </div>
                    </div>

                    <div className="form-check form-switch mb-3">
                      <input
                        id="coursePublishedCheck"
                        type="checkbox"
                        className="form-check-input"
                        checked={form.is_active}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, is_active: e.target.checked }))
                        }
                      />
                      <label htmlFor="coursePublishedCheck" className="form-check-label small fw-medium">
                        Published in public catalogue
                      </label>
                    </div>

                    <div>
                      <div className="form-label fw-medium text-dark">Mandatory Prerequisites</div>
                      {formErrors.prerequisite_ids && (
                        <div className="text-danger small mb-2">{formErrors.prerequisite_ids}</div>
                      )}
                      <div className="d-flex flex-wrap gap-2 p-3 rounded-3 border bg-light-subtle">
                        {allCourses
                          .filter((c) => !editingCourse || c.id !== editingCourse.id)
                          .map((c) => (
                            <label
                              key={c.id}
                              className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-2"
                            >
                              <input
                                type="checkbox"
                                className="form-check-input mt-0"
                                checked={form.prerequisite_ids.includes(c.id)}
                                onChange={() => handleTogglePrereq(c.id)}
                              />
                              <span>
                                {c.course_code} — {c.title}
                              </span>
                            </label>
                          ))}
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
                      {saving ? 'Saving...' : editingCourse ? 'Save Changes' : 'Create Course'}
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
        title="Delete Course"
        message={
          deleteTarget
            ? `Delete course ${deleteTarget.course_code} (${deleteTarget.title})? Courses referenced by reservations, prerequisites, or completed transcripts are protected.`
            : ''
        }
        confirmLabel="Yes, Delete Course"
        cancelLabel="Cancel"
        loading={deleting}
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
