import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  AlertBanner,
  EmptyState,
  LoadingSpinner,
  OfferingEligibilityModal,
  StatusBadge,
} from '../../components';
import { useAuth } from '../../hooks/useAuth';
import { useNotifications } from '../../hooks/useNotifications';
import { fetchCourseById } from '../../services/courseService';
import { formatDateTime } from '../../utils/formatters';
import { extractApiError } from '../../utils/validators';

export default function CourseDetailPage() {
  const { id } = useParams();
  const location = useLocation();
  const { isAuthenticated, user } = useAuth();
  const { refreshUnreadCount } = useNotifications();

  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [selectedOffering, setSelectedOffering] = useState(null);

  const loadCourse = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const data = await fetchCourseById(id);
      setCourse(data);
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Unable to load course details.').message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadCourse();
  }, [loadCourse]);

  const handleReserved = async (reservation, message) => {
    setSelectedOffering(null);
    setActionSuccess(
      `${message} (${reservation.reservation_code} — ${reservation.status})`
    );
    await Promise.all([loadCourse(), refreshUnreadCount()]);
  };

  const inStudentPortal = isAuthenticated && user?.role === 'student';
  const coursesBasePath = inStudentPortal ? '/student/courses' : '/courses';

  const wrapPage = (inner) =>
    inStudentPortal ? (
      inner
    ) : (
      <section className="py-5 catalogue-section">
        <div className="container">{inner}</div>
      </section>
    );

  if (loading) {
    return wrapPage(<LoadingSpinner label="Loading course details and sections..." />);
  }

  if (!course) {
    return wrapPage(
      <div>
        <AlertBanner variant="danger" message={errorMsg || 'Course not found.'} />
        <Link to={coursesBasePath} className="btn btn-brand-outline">
          <i className="bi bi-arrow-left me-2" />
          Back to Course Catalogue
        </Link>
      </div>
    );
  }

  const offerings = Array.isArray(course.offerings) ? course.offerings : [];
  const prerequisites = Array.isArray(course.prerequisites) ? course.prerequisites : [];
  const isStudent = inStudentPortal;

  return wrapPage(
    <>
      <div>
        <Link
          to={coursesBasePath}
          className="small fw-semibold text-decoration-none d-inline-flex align-items-center gap-1 mb-3"
        >
          <i className="bi bi-arrow-left" />
          Back to Course Catalogue
        </Link>

        <AlertBanner
          variant="success"
          message={actionSuccess}
          onClose={() => setActionSuccess('')}
        />
        <AlertBanner variant="danger" message={errorMsg} onClose={() => setErrorMsg('')} />

        {/* Course Overview Card */}
        <div className="surface-card p-4 p-md-5 mb-4">
          <div className="small fw-semibold mb-2" style={{ color: 'var(--brand-primary)' }}>
            EduReserve · Course Details
          </div>
          <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
            <span className="badge rounded-pill badge-soft-purple px-3 py-2">
              {course.course_code}
            </span>
            <span className="badge rounded-pill text-bg-light border text-dark px-3 py-2">
              {course.category_name}
            </span>
            <span className="badge rounded-pill text-bg-light border text-dark px-3 py-2">
              {course.credits} Credits
            </span>
            <StatusBadge status={course.is_active ? 'Published' : 'Unpublished'} />
          </div>

          <h1 className="h2 fw-bold mb-2">{course.title}</h1>
          <p className="text-muted mb-3">
            <i className="bi bi-person-workspace me-2" />
            Instructor: <strong className="text-dark">{course.instructor_name}</strong>
          </p>
          <p className="mb-4" style={{ maxWidth: '820px' }}>
            {course.description}
          </p>

          <div className="pt-3 border-top" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="small fw-semibold text-muted mb-2">Mandatory Prerequisites</div>
            {prerequisites.length > 0 ? (
              <div className="d-flex flex-wrap gap-2">
                {prerequisites.map((prereq) => (
                  <Link
                    key={prereq.id}
                    to={`${coursesBasePath}/${prereq.id}`}
                    className="badge rounded-pill badge-soft-purple text-decoration-none px-3 py-2"
                  >
                    {prereq.course_code}: {prereq.title}
                  </Link>
                ))}
              </div>
            ) : (
              <span className="small text-muted">No prerequisite courses required.</span>
            )}
          </div>
        </div>

        {/* Offerings List */}
        <div className="surface-card p-4">
          <div className="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-2 mb-4">
            <div>
              <h2 className="h4 fw-bold mb-1">Scheduled Course Offerings</h2>
              <p className="small text-muted mb-0">
                Select a section to verify eligibility, check live seats, or reserve your spot.
              </p>
            </div>
            <span className="badge rounded-pill badge-soft-purple align-self-start">
              {offerings.length} Section{offerings.length === 1 ? '' : 's'}
            </span>
          </div>

          {offerings.length === 0 ? (
            <EmptyState
              icon="bi-calendar-x"
              title="No Offerings Scheduled Yet"
              description="This course does not currently have any scheduled sections."
            />
          ) : (
            <div className="row g-3">
              {offerings.map((off) => {
                const enrichedOffering = { ...off, course };
                const isFull = off.available_seats <= 0;
                const isOpen = off.status === 'Open';
                return (
                  <div key={off.id} className="col-lg-6">
                    <div
                      className="p-4 rounded-4 border bg-white h-100 d-flex flex-column justify-content-between gap-3"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <div>
                        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
                          <span className="fw-bold" style={{ color: 'var(--brand-primary)' }}>
                            {off.offering_code} · Section {off.section}
                          </span>
                          <div className="d-flex align-items-center gap-2">
                            <StatusBadge status={off.mode} />
                            <StatusBadge status={off.status} />
                          </div>
                        </div>

                        <div className="small text-muted mb-2">
                          <strong className="text-dark">{off.term}</strong> · {off.schedule}
                        </div>
                        <div className="small text-muted mb-2">
                          <i className="bi bi-geo-alt me-1" />
                          {off.location}
                        </div>
                        <div className="small text-muted mb-2">
                          Eligible: <strong className="text-dark">{off.eligible_programmes}</strong> · Min Semester{' '}
                          <strong className="text-dark">{off.min_semester}</strong>
                        </div>
                        <div className="small text-muted">
                          Registration Window: {formatDateTime(off.registration_start)} to{' '}
                          {formatDateTime(off.registration_end)}
                        </div>
                      </div>

                      <div
                        className="d-flex flex-wrap align-items-center justify-content-between gap-2 pt-3 border-top"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="small">
                          <span className={isFull ? 'text-warning fw-bold' : 'text-success fw-bold'}>
                            {off.available_seats} / {off.capacity} seats left
                          </span>
                          {off.waitlisted_count > 0 && (
                            <span className="text-muted ms-2">
                              ({off.waitlisted_count} waitlisted)
                            </span>
                          )}
                        </div>

                        {isStudent ? (
                          <button
                            type="button"
                            className={`btn btn-sm ${isFull ? 'btn-brand-outline' : 'btn-brand'}`}
                            disabled={!isOpen}
                            onClick={() => setSelectedOffering(enrichedOffering)}
                          >
                            {!isOpen
                              ? off.status
                              : isFull
                              ? 'Check / Waitlist'
                              : 'Check & Reserve'}
                          </button>
                        ) : !isAuthenticated ? (
                          <Link
                            to="/login"
                            state={{ from: location }}
                            className="btn btn-sm btn-brand"
                          >
                            Sign in to Reserve
                          </Link>
                        ) : (
                          <Link
                            to={user?.role === 'coordinator' ? '/coordinator/offerings' : '/admin/courses'}
                            className="btn btn-sm btn-brand-outline"
                          >
                            Manage in Portal
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <OfferingEligibilityModal
        offering={selectedOffering}
        onClose={() => setSelectedOffering(null)}
        onReserved={handleReserved}
      />
    </>
  );
}
