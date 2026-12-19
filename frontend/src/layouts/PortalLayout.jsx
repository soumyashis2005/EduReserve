import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { useAuth } from '../hooks/useAuth';
import { useNotifications } from '../hooks/useNotifications';
import { BRAND_TAGLINE, getBrandName } from '../utils/branding';
import { getRoleHomePath, getRoleLabel } from '../utils/formatters';

export default function PortalLayout() {
  const { user, logout } = useAuth();
  const { unreadCount } = useNotifications();
  const navigate = useNavigate();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Close off-canvas drawer automatically on navigation
  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  // Prevent background scrolling while drawer is open & close on Escape or desktop resize
  useEffect(() => {
    if (!drawerOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setDrawerOpen(false);
    };
    const handleResize = () => {
      if (window.innerWidth >= 992) setDrawerOpen(false);
    };

    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [drawerOpen]);

  const handleLogout = async () => {
    setDrawerOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  if (!user) return null;

  const homePath = getRoleHomePath(user.role);
  const isStudent = user.role === 'student';
  const isCoordinator = user.role === 'coordinator';
  const isAdmin = user.role === 'admin';
  const profilePath = isStudent
    ? '/student/profile'
    : isCoordinator
    ? '/coordinator/profile'
    : '/admin/profile';

  const closeDrawer = () => setDrawerOpen(false);

  return (
    <div className={`portal-shell portal-role-${user.role}`}>
      <Navbar />

      {/* Mobile & Tablet Drawer Toggle Bar */}
      <div className="portal-mobile-bar d-lg-none">
        <button
          type="button"
          className="btn btn-brand-outline btn-sm gap-2"
          aria-controls="portalSidebarDrawer"
          aria-expanded={drawerOpen}
          aria-label="Open portal navigation menu"
          onClick={() => setDrawerOpen(true)}
        >
          <i className="bi bi-layout-sidebar-inset fs-6" aria-hidden="true" />
          <span>Portal Menu</span>
        </button>

        <div className="d-flex align-items-center gap-2 min-width-0">
          <span className="badge rounded-pill badge-soft-brand text-truncate" style={{ maxWidth: '150px' }}>
            {getRoleLabel(user.role)}
          </span>
        </div>
      </div>

      <div className="portal-body">
        {drawerOpen && (
          <div
            className="portal-drawer-backdrop d-lg-none"
            aria-hidden="true"
            onClick={closeDrawer}
          />
        )}

        <aside
          id="portalSidebarDrawer"
          className={`portal-sidebar p-3 p-lg-4${drawerOpen ? ' drawer-open' : ''}`}
          aria-label="Portal sidebar navigation"
        >
          <div className="mb-3 pb-3 border-bottom portal-sidebar-divider">
            <div className="d-flex align-items-center justify-content-between gap-2 mb-3">
              <div className="d-flex align-items-center gap-2">
                <span className="brand-mark" style={{ width: '30px', height: '30px', fontSize: '0.88rem' }}>
                  <i className="bi bi-mortarboard-fill" aria-hidden="true" />
                </span>
                <div>
                  <div className="fw-bold small lh-1 text-white">
                    {getBrandName()}
                  </div>
                  <div className="text-muted" style={{ fontSize: '0.7rem' }}>
                    {BRAND_TAGLINE}
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="btn-close btn-close-white d-lg-none"
                aria-label="Close portal navigation menu"
                onClick={closeDrawer}
              />
            </div>

            <div className="small text-uppercase fw-semibold text-muted mb-1">Signed in as</div>
            <div className="fw-bold text-truncate text-white">
              {user.full_name}
            </div>
            <span className="badge rounded-pill badge-soft-brand mt-1">
              {getRoleLabel(user.role)}
            </span>
            {isStudent && user.student?.student_number && (
              <div className="small text-muted mt-2">
                {user.student.student_number} · Sem {user.student.semester}
              </div>
            )}
            {isCoordinator && user.coordinator?.department && (
              <div className="small text-muted mt-2">
                {user.coordinator.employee_id} · {user.coordinator.department}
              </div>
            )}
          </div>

          <nav className="d-flex flex-column gap-1">
            <NavLink
              to={homePath}
              className={({ isActive }) => `portal-nav-link${isActive ? ' active' : ''}`}
              onClick={closeDrawer}
            >
              <i className="bi bi-grid-1x2" aria-hidden="true" />
              <span>
                {isStudent
                  ? 'Student Dashboard'
                  : isCoordinator
                  ? 'Coordinator Dashboard'
                  : 'Admin Dashboard'}
              </span>
            </NavLink>

            {isAdmin && (
              <>
                <NavLink
                  to="/admin/users"
                  className={({ isActive }) => `portal-nav-link${isActive ? ' active' : ''}`}
                  onClick={closeDrawer}
                >
                  <i className="bi bi-people" aria-hidden="true" />
                  <span>Users &amp; Roles</span>
                </NavLink>
                <NavLink
                  to="/admin/categories"
                  className={({ isActive }) => `portal-nav-link${isActive ? ' active' : ''}`}
                  onClick={closeDrawer}
                >
                  <i className="bi bi-tags" aria-hidden="true" />
                  <span>Categories</span>
                </NavLink>
                <NavLink
                  to="/admin/courses"
                  className={({ isActive }) => `portal-nav-link${isActive ? ' active' : ''}`}
                  onClick={closeDrawer}
                >
                  <i className="bi bi-book" aria-hidden="true" />
                  <span>Manage Courses</span>
                </NavLink>
                <NavLink
                  to="/admin/reservations"
                  className={({ isActive }) => `portal-nav-link${isActive ? ' active' : ''}`}
                  onClick={closeDrawer}
                >
                  <i className="bi bi-journal-check" aria-hidden="true" />
                  <span>Reservations</span>
                </NavLink>
                <NavLink
                  to="/admin/audit-logs"
                  className={({ isActive }) => `portal-nav-link${isActive ? ' active' : ''}`}
                  onClick={closeDrawer}
                >
                  <i className="bi bi-shield-check" aria-hidden="true" />
                  <span>Audit Logs</span>
                </NavLink>
                <NavLink
                  to="/admin/reports"
                  className={({ isActive }) => `portal-nav-link${isActive ? ' active' : ''}`}
                  onClick={closeDrawer}
                >
                  <i className="bi bi-bar-chart-line" aria-hidden="true" />
                  <span>Reports</span>
                </NavLink>
              </>
            )}

            {isStudent && (
              <>
                <NavLink
                  to="/student/courses"
                  className={({ isActive }) => `portal-nav-link${isActive ? ' active' : ''}`}
                  onClick={closeDrawer}
                >
                  <i className="bi bi-journal-bookmark" aria-hidden="true" />
                  <span>Browse Courses</span>
                </NavLink>
                <NavLink
                  to="/student/reservations"
                  className={({ isActive }) => `portal-nav-link${isActive ? ' active' : ''}`}
                  onClick={closeDrawer}
                >
                  <i className="bi bi-journal-check" aria-hidden="true" />
                  <span>My Reservations</span>
                </NavLink>
                <NavLink
                  to="/student/notifications"
                  className={({ isActive }) =>
                    `portal-nav-link justify-content-between${isActive ? ' active' : ''}`
                  }
                  onClick={closeDrawer}
                >
                  <span className="d-flex align-items-center gap-2">
                    <i className="bi bi-bell" aria-hidden="true" />
                    <span>Notifications</span>
                  </span>
                  {unreadCount > 0 && (
                    <span className="badge rounded-pill text-bg-danger">{unreadCount}</span>
                  )}
                </NavLink>
              </>
            )}

            {isCoordinator && (
              <>
                <NavLink
                  to="/coordinator/courses"
                  className={({ isActive }) => `portal-nav-link${isActive ? ' active' : ''}`}
                  onClick={closeDrawer}
                >
                  <i className="bi bi-book" aria-hidden="true" />
                  <span>Manage Courses</span>
                </NavLink>
                <NavLink
                  to="/coordinator/offerings"
                  className={({ isActive }) => `portal-nav-link${isActive ? ' active' : ''}`}
                  onClick={closeDrawer}
                >
                  <i className="bi bi-calendar3" aria-hidden="true" />
                  <span>Course Offerings</span>
                </NavLink>
                <NavLink
                  to="/coordinator/enrolments"
                  className={({ isActive }) => `portal-nav-link${isActive ? ' active' : ''}`}
                  onClick={closeDrawer}
                >
                  <i className="bi bi-people" aria-hidden="true" />
                  <span>Enrolments</span>
                </NavLink>
                <NavLink
                  to="/coordinator/waitlists"
                  className={({ isActive }) => `portal-nav-link${isActive ? ' active' : ''}`}
                  onClick={closeDrawer}
                >
                  <i className="bi bi-hourglass-split" aria-hidden="true" />
                  <span>Waitlists</span>
                </NavLink>
                <NavLink
                  to="/coordinator/reports"
                  className={({ isActive }) => `portal-nav-link${isActive ? ' active' : ''}`}
                  onClick={closeDrawer}
                >
                  <i className="bi bi-bar-chart-line" aria-hidden="true" />
                  <span>Reports</span>
                </NavLink>
              </>
            )}

            <NavLink
              to={profilePath}
              className={({ isActive }) => `portal-nav-link${isActive ? ' active' : ''}`}
              onClick={closeDrawer}
            >
              <i className="bi bi-person-circle" aria-hidden="true" />
              <span>My Profile</span>
            </NavLink>

            <button
              type="button"
              className="portal-nav-link portal-logout-btn border-0 bg-transparent text-start w-100 mt-2"
              onClick={handleLogout}
            >
              <i className="bi bi-box-arrow-right" aria-hidden="true" />
              <span>Log out</span>
            </button>
          </nav>
        </aside>

        <main className="flex-grow-1 p-3 p-md-4 p-lg-5">
          <div className="container-fluid px-0 portal-main-inner">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
