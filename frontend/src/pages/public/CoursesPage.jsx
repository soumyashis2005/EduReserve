import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertBanner,
  EmptyState,
  LoadingSpinner,
  PaginationBar,
  StatusBadge,
} from '../../components';
import { useAuth } from '../../hooks/useAuth';
import { fetchCategories, fetchCourses } from '../../services/courseService';
import { extractApiError } from '../../utils/validators';

export default function CoursesPage() {
  const { isAuthenticated, user } = useAuth();
  const inStudentPortal = isAuthenticated && user?.role === 'student';
  const coursesBasePath = inStudentPortal ? '/student/courses' : '/courses';
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [credits, setCredits] = useState('');
  const [page, setPage] = useState(1);

  const [courses, setCourses] = useState([]);
  const [meta, setMeta] = useState({ page: 1, per_page: 9, total: 0, total_pages: 1 });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const seqRef = useRef(0);

  useEffect(() => {
    async function loadCategories() {
      try {
        const cats = await fetchCategories();
        setCategories(cats);
      } catch {
        // filter degrades cleanly if categories fail
      }
    }
    loadCategories();
  }, []);

  const loadCourses = useCallback(async () => {
    const seq = ++seqRef.current;
    setLoading(true);
    setErrorMsg('');
    try {
      const params = { page, per_page: 9 };
      if (search.trim()) params.search = search.trim();
      if (categoryId) params.category_id = categoryId;
      if (credits) params.credits = credits;

      const data = await fetchCourses(params);
      if (seq !== seqRef.current) return;
      setCourses(data.items);
      setMeta(data.meta);
    } catch (err) {
      if (seq !== seqRef.current) return;
      setErrorMsg(extractApiError(err, 'Unable to load the course catalogue.').message);
    } finally {
      if (seq === seqRef.current) {
        setLoading(false);
      }
    }
  }, [page, search, categoryId, credits]);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  const handleResetFilters = () => {
    setSearch('');
    setCategoryId('');
    setCredits('');
    setPage(1);
  };

  const content = (
    <div>
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3 mb-4">
          <div>
            <span className="badge rounded-pill badge-soft-purple px-3 py-2 mb-2">
              EduReserve Course Catalogue
            </span>
            <h1 className="h2 fw-bold mb-1">Explore Available Courses</h1>
            <p className="text-muted mb-0">
              Search published EduReserve courses, check mandatory prerequisites, and inspect live section availability.
            </p>
          </div>
          <div className="small text-muted fw-semibold">
            {meta.total} published course{meta.total === 1 ? '' : 's'}
          </div>
        </div>

        <AlertBanner variant="danger" message={errorMsg} onClose={() => setErrorMsg('')} />

        {/* Search & Filters */}
        <div className="surface-card p-3 p-md-4 mb-4">
          <div className="row g-3 align-items-end">
            <div className="col-md-5">
              <label htmlFor="catalogueSearch" className="form-label small fw-semibold">
                Search Title or Course Code
              </label>
              <input
                id="catalogueSearch"
                type="search"
                className="form-control"
                placeholder="e.g. CS301 or Algorithms"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div className="col-md-3">
              <label htmlFor="catalogueCategory" className="form-label small fw-semibold">
                Category
              </label>
              <select
                id="catalogueCategory"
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
              <label htmlFor="catalogueCredits" className="form-label small fw-semibold">
                Credits
              </label>
              <select
                id="catalogueCredits"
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

            <div className="col-md-2 d-grid">
              <button
                type="button"
                className="btn btn-brand-outline"
                disabled={!search && !categoryId && !credits}
                onClick={handleResetFilters}
              >
                Reset
              </button>
            </div>
          </div>
        </div>

        {loading ? (
          <LoadingSpinner label="Loading published courses..." />
        ) : courses.length === 0 ? (
          <EmptyState
            icon="bi-book"
            title="No Matching Courses"
            description="Try adjusting your search keywords, category, or credit filter."
            actionLabel={search || categoryId || credits ? 'Reset Filters' : undefined}
            onAction={search || categoryId || credits ? handleResetFilters : undefined}
          />
        ) : (
          <>
            <div className="row g-4">
              {courses.map((course) => {
                const openCount = course.open_offerings_count ?? 0;
                const seatCount = course.total_available_seats ?? 0;
                return (
                  <div key={course.id} className="col-md-6 col-lg-4">
                    <div className="surface-card p-4 h-100 d-flex flex-column justify-content-between">
                      <div>
                        <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
                          <span className="badge rounded-pill badge-soft-purple">
                            {course.course_code}
                          </span>
                          <StatusBadge
                            status={openCount > 0 ? 'Open' : 'Closed'}
                            label={openCount > 0 ? `${openCount} Open Section${openCount > 1 ? 's' : ''}` : 'No Open Sections'}
                          />
                        </div>

                        <h2 className="h5 fw-bold mb-1">{course.title}</h2>
                        <div className="small text-muted mb-2">
                          {course.category_name} · {course.credits} Credits · {course.instructor_name}
                        </div>

                        <p className="small text-body mb-3">
                          {course.description?.length > 125
                            ? `${course.description.slice(0, 125)}...`
                            : course.description}
                        </p>

                        <div className="mb-3">
                          <div className="small fw-semibold text-muted mb-1">Prerequisites</div>
                          {Array.isArray(course.prerequisites) && course.prerequisites.length > 0 ? (
                            <div className="d-flex flex-wrap gap-1">
                              {course.prerequisites.map((prereq) => (
                                <span
                                  key={prereq.id}
                                  className="badge text-bg-light border text-dark"
                                >
                                  {prereq.course_code}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="small text-muted">None required</span>
                          )}
                        </div>
                      </div>

                      <div
                        className="d-flex align-items-center justify-content-between gap-2 pt-3 border-top"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <span className="small text-muted">
                          <strong className="text-dark">{seatCount}</strong> seat{seatCount === 1 ? '' : 's'} available
                        </span>
                        <Link to={`${coursesBasePath}/${course.id}`} className="btn btn-sm btn-brand">
                          View Offerings
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })}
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

  if (inStudentPortal) {
    return content;
  }

  return (
    <section className="py-5 catalogue-section">
      <div className="container">{content}</div>
    </section>
  );
}
