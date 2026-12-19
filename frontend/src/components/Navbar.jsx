import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useNotifications } from '../hooks/useNotifications';
import { BRAND_TAGLINE, getBrandName } from '../utils/branding';
import { getRoleHomePath, getRoleLabel } from '../utils/formatters';

export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const { unreadCount } = useNotifications();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const headerRef = useRef(null);

  const appName = getBrandName();

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    const handleClickOutside = (event) => {
      if (headerRef.current && !headerRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [menuOpen]);

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <header ref={headerRef} className="app-navbar sticky-top">
      <nav className="navbar navbar-expand-lg py-2 py-lg-3" aria-label="Main navigation">
        <div className="container">
          <Link
            className="navbar-brand d-flex align-items-center gap-2 fw-bold text-decoration-none me-2"
            to="/"
            title={`${appName} — ${BRAND_TAGLINE}`}
            onClick={() => setMenuOpen(false)}
          >
            <span className="brand-mark">
              <i className="bi bi-mortarboard-fill" aria-hidden="true" />
            </span>
            <span className="d-flex flex-column lh-1">
              <span>{appName}</span>
              <span
                className="d-none d-xl-block fw-medium"
                style={{ fontSize: '0.68rem', marginTop: '2px', color: '#CBD5E1' }}
              >
                {BRAND_TAGLINE}
              </span>
            </span>
          </Link>

          <button
            className="navbar-toggler border-0 shadow-none p-2"
            type="button"
            aria-controls="mainNavbarMenu"
            aria-label={menuOpen ? 'Close main navigation' : 'Open main navigation'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            <i className={`bi ${menuOpen ? 'bi-x-lg' : 'bi-list'} fs-4`} aria-hidden="true" />
          </button>

          <div
            id="mainNavbarMenu"
            className={`collapse navbar-collapse${menuOpen ? ' show' : ''}`}
          >
            <ul className="navbar-nav me-auto mb-2 mb-lg-0 ms-lg-3 gap-lg-1">
              <li className="nav-item">
                <NavLink
                  className="nav-link fw-medium text-nowrap"
                  to="/"
                  end
                  onClick={() => setMenuOpen(false)}
                >
                  Home
                </NavLink>
              </li>
              <li className="nav-item">
                <NavLink
                  className="nav-link fw-medium text-nowrap"
                  to={isAuthenticated && user?.role === 'student' ? '/student/courses' : '/courses'}
                  onClick={() => setMenuOpen(false)}
                >
                  Courses
                </NavLink>
              </li>
              <li className="nav-item">
                <NavLink
                  className="nav-link fw-medium text-nowrap"
                  to="/about"
                  onClick={() => setMenuOpen(false)}
                >
                  About
                </NavLink>
              </li>
              {isAuthenticated && user && (
                <>
                  <li className="nav-item">
                    <NavLink
                      className="nav-link fw-medium text-nowrap"
                      to={getRoleHomePath(user.role)}
                      onClick={() => setMenuOpen(false)}
                    >
                      Dashboard
                    </NavLink>
                  </li>
                  {user.role === 'student' && (
                    <>
                      <li className="nav-item">
                        <NavLink
                          className="nav-link fw-medium text-nowrap"
                          to="/student/reservations"
                          onClick={() => setMenuOpen(false)}
                        >
                          My Reservations
                        </NavLink>
                      </li>
                      <li className="nav-item">
                        <NavLink
                          className="nav-link fw-medium text-nowrap d-inline-flex align-items-center gap-1"
                          to="/student/notifications"
                          onClick={() => setMenuOpen(false)}
                        >
                          <span>Notifications</span>
                          {unreadCount > 0 && (
                            <span className="badge rounded-pill text-bg-danger">
                              {unreadCount}
                            </span>
                          )}
                        </NavLink>
                      </li>
                    </>
                  )}
                  {user.role === 'coordinator' && (
                    <>
                      <li className="nav-item">
                        <NavLink
                          className="nav-link fw-medium text-nowrap"
                          to="/coordinator/offerings"
                          onClick={() => setMenuOpen(false)}
                        >
                          Offerings
                        </NavLink>
                      </li>
                      <li className="nav-item">
                        <NavLink
                          className="nav-link fw-medium text-nowrap"
                          to="/coordinator/waitlists"
                          onClick={() => setMenuOpen(false)}
                        >
                          Waitlists
                        </NavLink>
                      </li>
                    </>
                  )}
                  {user.role === 'admin' && (
                    <>
                      <li className="nav-item">
                        <NavLink
                          className="nav-link fw-medium text-nowrap"
                          to="/admin/users"
                          onClick={() => setMenuOpen(false)}
                        >
                          Users
                        </NavLink>
                      </li>
                      <li className="nav-item">
                        <NavLink
                          className="nav-link fw-medium text-nowrap"
                          to="/admin/reservations"
                          onClick={() => setMenuOpen(false)}
                        >
                          Reservations
                        </NavLink>
                      </li>
                    </>
                  )}
                  <li className="nav-item">
                    <NavLink
                      className="nav-link fw-medium text-nowrap"
                      to={
                        user.role === 'student'
                          ? '/student/profile'
                          : user.role === 'coordinator'
                          ? '/coordinator/profile'
                          : '/admin/profile'
                      }
                      onClick={() => setMenuOpen(false)}
                    >
                      My Profile
                    </NavLink>
                  </li>
                </>
              )}
            </ul>

            <div className="d-flex flex-column flex-lg-row align-items-stretch align-items-lg-center gap-2 mt-2 mt-lg-0 pb-2 pb-lg-0">
              {isAuthenticated && user ? (
                <>
                  <span
                    className="badge rounded-pill badge-soft-brand px-3 py-2 text-truncate align-self-start align-self-lg-center"
                    style={{ maxWidth: '210px' }}
                    title={`${user.full_name} · ${getRoleLabel(user.role)}`}
                  >
                    {user.full_name} · {getRoleLabel(user.role)}
                  </span>
                  <button
                    type="button"
                    className="btn btn-brand-outline btn-sm text-nowrap flex-shrink-0"
                    onClick={handleLogout}
                  >
                    <i className="bi bi-box-arrow-right me-1" aria-hidden="true" />
                    Log out
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="btn btn-brand-outline btn-sm text-nowrap"
                    onClick={() => setMenuOpen(false)}
                  >
                    Log in
                  </Link>
                  <Link
                    to="/register"
                    className="btn btn-brand btn-sm text-nowrap"
                    onClick={() => setMenuOpen(false)}
                  >
                    Get started
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </nav>
    </header>
  );
}
