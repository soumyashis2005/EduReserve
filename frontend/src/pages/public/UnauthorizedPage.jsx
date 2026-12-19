import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { getRoleHomePath, getRoleLabel } from '../../utils/formatters';

export default function UnauthorizedPage() {
  const { isAuthenticated, user } = useAuth();

  return (
    <section className="py-5 catalogue-section">
      <div className="container">
        <div className="row justify-content-center">
          <div className="col-md-8 col-lg-6">
            <div className="surface-card p-4 p-md-5 text-center">
              <div className="mb-3">
                <i className="bi bi-shield-lock fs-1" style={{ color: 'var(--brand-primary)' }} />
              </div>
              <h1 className="h3 fw-bold mb-2">Access Restricted</h1>
              <p className="text-muted mb-4">
                {isAuthenticated && user
                  ? `Your current role (${getRoleLabel(user.role)}) does not have permission to view this page.`
                  : 'You do not have permission to view this page.'}
              </p>
              <div className="d-flex justify-content-center gap-2 flex-wrap">
                {isAuthenticated && user ? (
                  <Link to={getRoleHomePath(user.role)} className="btn btn-brand">
                    Return to My Portal
                  </Link>
                ) : (
                  <Link to="/login" className="btn btn-brand">
                    Log in
                  </Link>
                )}
                <Link to="/" className="btn btn-brand-outline">
                  Home
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
