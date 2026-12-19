import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertBanner,
  EmptyState,
  FormInput,
  LoadingSpinner,
  PaginationBar,
  StatusBadge,
} from '../../components';
import {
  fetchCategories,
  fetchCourseById,
  fetchCourses,
  updateCourse,
} from '../../services/courseService';
import { extractApiError } from '../../utils/validators';

export default function CoordinatorCoursesPage() {
  const [categories, setCategories] = useState([]);
  const [allCoursesForPrereq, setAllCoursesForPrereq] = useState([]);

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

  const [detailCourse, setDetailCourse] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [editingCourse, setEditingCourse] = useState(null);
  const [editForm, setEditForm] = useState({
    course_code: '',
    title: '',
    description: '',
    category_id: '',
    credits: '3',
    instructor_name: '',
    image_url: '',
    prerequisite_ids: [],
  });
  const [editErrors, setEditErrors] = useState({});
  const [editApiError, setEditApiError] = useState('');
  const [saving, setSaving] = useState(false);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    async function loadMeta() {
      try {
        const [cats, allRes] = await Promise.all([
          fetchCategories(),
          fetchCourses({ page: 1, per_page: 50, include_inactive: 'true' }),
        ]);
        setCategories(cats);
        setAllCoursesForPrereq(allRes.items);
      } catch {
        // handled cleanly during course list fetch
      }
    }
    loadMeta();
  }, []);

  const loadCourses = useCallback(async () => {
    const seq = ++requestSeqRef.current;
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
      if (seq !== requestSeqRef.current) return;
      setCourses(data.items);
      setMeta(data.meta);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setErrorMsg(extractApiError(err, 'Unable to load courses.').message);
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [page, search, categoryId, credits, includeInactive]);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  const handleViewDetails = async (courseId) => {
    setDetailLoading(true);
    setDetailCourse({ id: courseId });
    try {
      const data = await fetchCourseById(courseId);
      setDetailCourse(data);
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Unable to load course details.').message);
      setDetailCourse(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const openEditModal = (course) => {
    setEditingCourse(course);
    setEditForm({
      course_code: course.course_code || '',
      title: course.title || '',
      description: course.description || '',
      category_id: String(course.category_id || ''),
      credits: String(course.credits || 3),
      instructor_name: course.instructor_name || '',
      image_url: course.image_url || '',
      prerequisite_ids: (course.prerequisites || []).map((p) => p.id),
    });
    setEditErrors({});
    setEditApiError('');
  };

  const handleTogglePrerequisite = (prereqId) => {
    setEditForm((prev) => {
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
    if (editForm.course_code.trim().length < 3) errs.course_code = 'Course code must be at least 3 characters.';
    if (editForm.title.trim().length < 3) errs.title = 'Title must be at least 3 characters.';
    if (editForm.description.trim().length < 10) errs.description = 'Description must be at least 10 characters.';
    if (!editForm.category_id) errs.category_id = 'Category is required.';
    if (editForm.instructor_name.trim().length < 2) errs.instructor_name = 'Instructor name is required.';

    if (Object.keys(errs).length > 0) {
      setEditErrors(errs);
      return;
    }

    setSaving(true);
    setEditApiError('');
    try {
      const res = await updateCourse(editingCourse.id, {
        course_code: editForm.course_code.trim().toUpperCase(),
        title: editForm.title.trim(),
        description: editForm.description.trim(),
        category_id: Number(editForm.category_id),
        credits: Number(editForm.credits),
        instructor_name: editForm.instructor_name.trim(),
        image_url: editForm.image_url.trim() || null,
        prerequisite_ids: editForm.prerequisite_ids,
      });
      setSuccessMsg(`Updated course ${res.course.course_code} (${res.course.title}).`);
      setEditingCourse(null);
      await loadCourses();
    } catch (err) {
      const parsed = extractApiError(err, 'Unable to update course.');
      setEditApiError(parsed.message);
      setEditErrors(parsed.fieldErrors);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-2 mb-4">
        <div>
          <h1 className="h3 fw-bold mb-1">Manage Courses</h1>
          <p className="text-muted mb-0">
            Browse catalogue courses, review prerequisites, and update course metadata and prerequisite rules.
          </p>
        </div>
        <span className="badge rounded-pill badge-soft-purple px-3 py-2 align-self-start">
          Course creation &amp; deletion are Admin-only
        </span>
      </div>

      <AlertBanner variant="success" message={successMsg} onClose={() => setSuccessMsg('')} />
      <AlertBanner variant="danger" message={errorMsg} onClose={() => setErrorMsg('')} />

      {/* Search & Filters */}
      <div className="surface-card p-3 p-md-4 mb-4">
        <div className="row g-3 align-items-end">
          <div className="col-md-4">
            <label htmlFor="courseSearch" className="form-label small fw-semibold">
              Search by Title or Code
            </label>
            <input
              id="courseSearch"
              type="search"
              className="form-control"
              placeholder="e.g. CS301 or Database"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="col-md-3">
            <label htmlFor="categoryFilter" className="form-label small fw-semibold">
              Category
            </label>
            <select
              id="categoryFilter"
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
            <label htmlFor="creditsFilter" className="form-label small fw-semibold">
              Credits
            </label>
            <select
              id="creditsFilter"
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
                id="includeInactiveSwitch"
                type="checkbox"
                className="form-check-input"
                checked={includeInactive}
                onChange={(e) => {
                  setIncludeInactive(e.target.checked);
                  setPage(1);
                }}
              />
              <label htmlFor="includeInactiveSwitch" className="form-check-label small">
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
        <LoadingSpinner label="Loading catalogue courses..." />
      ) : courses.length === 0 ? (
        <EmptyState
          icon="bi-book"
          title="No Matching Courses"
          description="No courses matched your current search or filter criteria."
          actionLabel="Clear Filters"
          onAction={() => {
            setSearch('');
            setCategoryId('');
            setCredits('');
            setPage(1);
          }}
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
                    <p className="small text-body mb-3" style={{ minHeight: '42px' }}>
                      {course.description?.length > 110
                        ? `${course.description.slice(0, 110)}...`
                        : course.description}
                    </p>

                    <div className="mb-3">
                      <div className="small fw-semibold text-muted mb-1">Prerequisites</div>
                      {Array.isArray(course.prerequisites) && course.prerequisites.length > 0 ? (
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

                  <div className="d-flex gap-2 pt-3 border-top" style={{ borderColor: 'var(--border-subtle)' }}>
                    <button
                      type="button"
                      className="btn btn-sm btn-brand-outline flex-grow-1"
                      onClick={() => handleViewDetails(course.id)}
                    >
                      Details
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-brand flex-grow-1"
                      onClick={() => openEditModal(course)}
                    >
                      <i className="bi bi-pencil-square me-1" />
                      Edit Course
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

      {/* View Course Details Modal */}
      {detailCourse && (
        <>
          <div
            className="modal-backdrop fade show"
            style={{ backgroundColor: 'rgba(33, 11, 58, 0.45)' }}
            onClick={() => setDetailCourse(null)}
          />
          <div className="modal fade show d-block" tabIndex="-1" role="dialog" aria-modal="true">
            <div className="modal-dialog modal-dialog-centered modal-lg">
              <div className="modal-content border-0 rounded-4 shadow-lg">
                <div className="modal-header border-bottom">
                  <h2 className="modal-title h5 fw-bold mb-0">
                    {detailCourse.course_code
                      ? `${detailCourse.course_code}: ${detailCourse.title}`
                      : 'Course Details'}
                  </h2>
                  <button
                    type="button"
                    className="btn-close"
                    aria-label="Close"
                    onClick={() => setDetailCourse(null)}
                  />
                </div>
                <div className="modal-body p-4">
                  {detailLoading ? (
                    <LoadingSpinner label="Loading course details..." />
                  ) : (
                    <>
                      <div className="d-flex flex-wrap gap-2 mb-3">
                        <span className="badge rounded-pill badge-soft-purple">
                          {detailCourse.category_name}
                        </span>
                        <span className="badge rounded-pill text-bg-light border text-dark">
                          {detailCourse.credits} Credits
                        </span>
                        <StatusBadge
                          status={detailCourse.is_active ? 'Published' : 'Unpublished'}
                        />
                      </div>
                      <p className="mb-3">{detailCourse.description}</p>
                      <div className="small text-muted mb-3">
                        Instructor: <strong className="text-dark">{detailCourse.instructor_name}</strong>
                      </div>
                      <div className="mb-3">
                        <div className="small fw-semibold text-muted mb-1">Prerequisites</div>
                        {detailCourse.prerequisites?.length > 0 ? (
                          <div className="d-flex flex-wrap gap-2">
                            {detailCourse.prerequisites.map((p) => (
                              <span key={p.id} className="badge rounded-pill badge-soft-purple px-3 py-2">
                                {p.course_code}: {p.title}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <div className="small text-muted">No prerequisites required.</div>
                        )}
                      </div>
                      <div>
                        <div className="small fw-semibold text-muted mb-2">
                          Course Offerings ({detailCourse.offerings?.length || 0})
                        </div>
                        {detailCourse.offerings?.length > 0 ? (
                          <div className="d-flex flex-column gap-2">
                            {detailCourse.offerings.map((off) => (
                              <div
                                key={off.id}
                                className="p-2 rounded-3 border small d-flex justify-content-between align-items-center"
                              >
                                <span>
                                  <strong>{off.offering_code}</strong> · {off.term} Sec {off.section} ·{' '}
                                  {off.schedule}
                                </span>
                                <span className="fw-semibold">
                                  {off.confirmed_count}/{off.capacity} seats
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="small text-muted">No offerings scheduled yet.</div>
                        )}
                      </div>
                    </>
                  )}
                </div>
                <div className="modal-footer border-top">
                  <button
                    type="button"
                    className="btn btn-brand-outline"
                    onClick={() => setDetailCourse(null)}
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Edit Course Modal */}
      {editingCourse && (
        <>
          <div
            className="modal-backdrop fade show"
            style={{ backgroundColor: 'rgba(33, 11, 58, 0.45)' }}
            onClick={saving ? undefined : () => setEditingCourse(null)}
          />
          <div className="modal fade show d-block" tabIndex="-1" role="dialog" aria-modal="true">
            <div className="modal-dialog modal-dialog-centered modal-lg">
              <div className="modal-content border-0 rounded-4 shadow-lg">
                <div className="modal-header border-bottom">
                  <h2 className="modal-title h5 fw-bold mb-0">
                    Edit Course — {editingCourse.course_code}
                  </h2>
                  <button
                    type="button"
                    className="btn-close"
                    aria-label="Close"
                    disabled={saving}
                    onClick={() => setEditingCourse(null)}
                  />
                </div>
                <form onSubmit={handleSaveCourse} noValidate>
                  <div className="modal-body p-4">
                    <AlertBanner
                      variant="danger"
                      message={editApiError}
                      onClose={() => setEditApiError('')}
                    />
                    <div className="row">
                      <div className="col-md-4">
                        <FormInput
                          name="course_code"
                          label="Course Code"
                          value={editForm.course_code}
                          onChange={(e) =>
                            setEditForm((prev) => ({ ...prev, course_code: e.target.value }))
                          }
                          error={editErrors.course_code}
                          required
                        />
                      </div>
                      <div className="col-md-8">
                        <FormInput
                          name="title"
                          label="Course Title"
                          value={editForm.title}
                          onChange={(e) =>
                            setEditForm((prev) => ({ ...prev, title: e.target.value }))
                          }
                          error={editErrors.title}
                          required
                        />
                      </div>
                    </div>

                    <div className="mb-3">
                      <label htmlFor="courseDescription" className="form-label fw-medium text-dark">
                        Description <span className="text-danger">*</span>
                      </label>
                      <textarea
                        id="courseDescription"
                        className={`form-control${editErrors.description ? ' is-invalid' : ''}`}
                        rows="3"
                        value={editForm.description}
                        onChange={(e) =>
                          setEditForm((prev) => ({ ...prev, description: e.target.value }))
                        }
                      />
                      {editErrors.description && (
                        <div className="invalid-feedback d-block">{editErrors.description}</div>
                      )}
                    </div>

                    <div className="row">
                      <div className="col-md-5 mb-3">
                        <label htmlFor="editCategory" className="form-label fw-medium text-dark">
                          Category <span className="text-danger">*</span>
                        </label>
                        <select
                          id="editCategory"
                          className={`form-select${editErrors.category_id ? ' is-invalid' : ''}`}
                          value={editForm.category_id}
                          onChange={(e) =>
                            setEditForm((prev) => ({ ...prev, category_id: e.target.value }))
                          }
                        >
                          {categories.map((cat) => (
                            <option key={cat.id} value={String(cat.id)}>
                              {cat.name}
                            </option>
                          ))}
                        </select>
                        {editErrors.category_id && (
                          <div className="invalid-feedback d-block">{editErrors.category_id}</div>
                        )}
                      </div>
                      <div className="col-md-3">
                        <FormInput
                          name="credits"
                          label="Credits"
                          type="number"
                          min={1}
                          max={10}
                          value={editForm.credits}
                          onChange={(e) =>
                            setEditForm((prev) => ({ ...prev, credits: e.target.value }))
                          }
                          error={editErrors.credits}
                          required
                        />
                      </div>
                      <div className="col-md-4">
                        <FormInput
                          name="instructor_name"
                          label="Instructor Name"
                          value={editForm.instructor_name}
                          onChange={(e) =>
                            setEditForm((prev) => ({ ...prev, instructor_name: e.target.value }))
                          }
                          error={editErrors.instructor_name}
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <div className="form-label fw-medium text-dark">Prerequisites</div>
                      {editErrors.prerequisite_ids && (
                        <div className="text-danger small mb-2">{editErrors.prerequisite_ids}</div>
                      )}
                      <div className="d-flex flex-wrap gap-2 p-3 rounded-3 border bg-light-subtle">
                        {allCoursesForPrereq
                          .filter((c) => c.id !== editingCourse.id)
                          .map((c) => {
                            const checked = editForm.prerequisite_ids.includes(c.id);
                            return (
                              <label
                                key={c.id}
                                className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-2"
                              >
                                <input
                                  type="checkbox"
                                  className="form-check-input mt-0"
                                  checked={checked}
                                  onChange={() => handleTogglePrerequisite(c.id)}
                                />
                                <span>
                                  {c.course_code} — {c.title}
                                </span>
                              </label>
                            );
                          })}
                      </div>
                    </div>
                  </div>
                  <div className="modal-footer border-top">
                    <button
                      type="button"
                      className="btn btn-brand-outline"
                      disabled={saving}
                      onClick={() => setEditingCourse(null)}
                    >
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-brand" disabled={saving}>
                      {saving ? 'Saving...' : 'Save Course Changes'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
