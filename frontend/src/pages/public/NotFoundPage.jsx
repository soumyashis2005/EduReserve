import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <section className="py-5 catalogue-section">
      <div className="container">
        <div className="row justify-content-center">
          <div className="col-md-8 col-lg-6">
            <div className="surface-card p-4 p-md-5 text-center">
              <div className="badge rounded-pill badge-soft-purple px-3 py-2 mb-3">404</div>
              <h1 className="h3 fw-bold mb-2">Page Not Found</h1>
              <p className="text-muted mb-4">
                The page you requested could not be found or may have moved.
              </p>
              <Link to="/" className="btn btn-brand">
                Back to Home
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
