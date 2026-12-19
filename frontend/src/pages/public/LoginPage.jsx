import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertBanner, FormInput } from '../../components';
import { useAuth } from '../../hooks/useAuth';
import { getRoleHomePath } from '../../utils/formatters';
import { extractApiError, isValidEmail } from '../../utils/validators';

function getSafeRedirectPath(fromLocation, role) {
  const pathname = fromLocation?.pathname || '';
  if (!pathname || pathname === '/login' || pathname === '/register' || pathname === '/unauthorized') {
    return getRoleHomePath(role);
  }
  const search = fromLocation?.search || '';
  if (pathname === '/courses' || pathname.startsWith('/courses/') || pathname === '/about' || pathname === '/profile') {
    return `${pathname}${search}`;
  }
  if (role === 'student' && pathname.startsWith('/student/')) return `${pathname}${search}`;
  if (role === 'coordinator' && pathname.startsWith('/coordinator/')) return `${pathname}${search}`;
  if (role === 'admin' && pathname.startsWith('/admin/')) return `${pathname}${search}`;
  return getRoleHomePath(role);
}

export default function LoginPage() {
  const { login, sessionMessage, clearSessionMessage } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [form, setForm] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    if (apiError) setApiError('');
    if (sessionMessage) clearSessionMessage();
  };

  const validate = () => {
    const errs = {};
    if (!isValidEmail(form.email)) {
      errs.email = 'Please enter a valid email address.';
    }
    if (!form.password) {
      errs.password = 'Password is required.';
    }
    return errs;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setSubmitting(true);
    setApiError('');
    try {
      const user = await login({
        email: form.email.trim().toLowerCase(),
        password: form.password,
      });
      navigate(getSafeRedirectPath(location.state?.from, user.role), { replace: true });
    } catch (error) {
      const parsed = extractApiError(error, 'Invalid email or password.');
      setApiError(parsed.message);
      setFieldErrors(parsed.fieldErrors);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="py-5 auth-section">
      <div className="container">
        <div className="row justify-content-center">
          <div className="col-12 col-md-8 col-lg-5">
            <div className="surface-card p-4 p-md-5">
              <div className="text-center mb-4">
                <span className="badge rounded-pill badge-soft-purple px-3 py-2 mb-2">
                  EduReserve · Portal Sign In
                </span>
                <h1 className="h3 fw-bold mb-1">Welcome to EduReserve</h1>
                <p className="text-muted small mb-0">
                  Learn. Explore. Reserve. — Sign in with your Student, Coordinator, or Administrator account.
                </p>
              </div>

              {sessionMessage && (
                <AlertBanner
                  variant="warning"
                  message={sessionMessage}
                  onClose={clearSessionMessage}
                />
              )}

              <AlertBanner
                variant="danger"
                message={apiError}
                onClose={() => setApiError('')}
              />

              <form onSubmit={handleSubmit} noValidate>
                <FormInput
                  name="email"
                  label="Email Address"
                  type="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="you@university.edu"
                  error={fieldErrors.email}
                  autoComplete="email"
                  required
                />

                <div className="mb-4">
                  <label htmlFor="password" className="form-label fw-medium text-dark">
                    Password <span className="text-danger">*</span>
                  </label>
                  <div className="input-group">
                    <input
                      id="password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      className={`form-control${fieldErrors.password ? ' is-invalid' : ''}`}
                      value={form.password}
                      onChange={handleChange}
                      placeholder="Enter your password"
                      autoComplete="current-password"
                      required
                    />
                    <button
                      type="button"
                      className="btn btn-outline-secondary"
                      style={{ borderColor: 'var(--border-subtle)' }}
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      <i className={`bi ${showPassword ? 'bi-eye-slash' : 'bi-eye'}`} />
                    </button>
                  </div>
                  {fieldErrors.password && (
                    <div className="invalid-feedback d-block">{fieldErrors.password}</div>
                  )}
                </div>

                <div className="d-grid">
                  <button type="submit" className="btn btn-brand btn-lg" disabled={submitting}>
                    {submitting ? (
                      <>
                        <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true" />
                        Signing in...
                      </>
                    ) : (
                      'Log in'
                    )}
                  </button>
                </div>
              </form>

              <hr className="my-4" style={{ borderColor: 'var(--border-subtle)' }} />
              <p className="text-center small text-muted mb-0">
                New student?{' '}
                <Link to="/register" className="fw-semibold text-decoration-none">
                  Create a student account
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
