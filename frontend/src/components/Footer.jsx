import { Link } from 'react-router-dom';
import { BRAND_DESCRIPTION, BRAND_TAGLINE, getBrandName } from '../utils/branding';

export default function Footer() {
  const appName = getBrandName();

  return (
    <footer className="app-footer py-4 mt-auto">
      <div className="container d-flex flex-column flex-md-row align-items-center justify-content-between gap-2 small">
        <div>
          <span className="fw-semibold text-white">{appName}</span> — {BRAND_DESCRIPTION} ·{' '}
          <span className="fw-medium">{BRAND_TAGLINE}</span>
        </div>
        <div className="d-flex flex-wrap align-items-center gap-3">
          <Link to="/" className="text-decoration-none">
            Home
          </Link>
          <Link to="/courses" className="text-decoration-none">
            Courses
          </Link>
          <Link to="/about" className="text-decoration-none">
            About
          </Link>
          <Link to="/login" className="text-decoration-none">
            Sign in
          </Link>
          <Link to="/register" className="text-decoration-none">
            Register
          </Link>
        </div>
      </div>
    </footer>
  );
}
