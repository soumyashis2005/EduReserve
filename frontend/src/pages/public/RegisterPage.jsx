import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertBanner, FormInput } from '../../components';
import { useAuth } from '../../hooks/useAuth';
import { extractApiError, isValidEmail, validatePassword } from '../../utils/validators';

const PROGRAMMES = [
  'B.Tech CS',
  'B.Sc Data Science',
  'B.Tech AI & ML',
  'BCA',
  'MCA',
  'M.Tech Software Engineering',
];

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [form, setForm] = useState({
    full_name: '',
    email: location.state?.prefillEmail || '',
    programme: 'B.Tech CS',
    semester: '1',
    student_number: '',
    phone: '',
    password: '',
    confirm_password: '',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    if (apiError) setApiError('');
  };

  const validate = () => {
    const errs = {};
    if (form.full_name.trim().length < 2) {
      errs.full_name = 'Full name must be at least 2 characters.';
    }
    if (!isValidEmail(form.email)) {
      errs.email = 'Please enter a valid email address.';
    }
    if (form.programme.trim().length < 2) {
      errs.programme = 'Please select or enter your programme.';
    }
    const sem = Number(form.semester);
    if (!Number.isInteger(sem) || sem < 1 || sem > 12) {
      errs.semester = 'Semester must be between 1 and 12.';
    }
    const pwErr = validatePassword(form.password);
    if (pwErr) {
      errs.password = pwErr;
    }
    if (form.password !== form.confirm_password) {
      errs.confirm_password = 'Passwords do not match.';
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
      const payload = {
        full_name: form.full_name.trim(),
        email: form.email.trim().toLowerCase(),
        programme: form.programme.trim(),
        semester: Number(form.semester),
        password: form.password,
      };
      if (form.student_number.trim()) {
        payload.student_number = form.student_number.trim();
      }
      if (form.phone.trim()) {
        payload.phone = form.phone.trim();
      }

      await register(payload);
      navigate('/student/dashboard', { replace: true });
    } catch (error) {
      const parsed = extractApiError(error, 'Registration failed. Please check your details.');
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
          <div className="col-12 col-md-10 col-lg-7">
            <div className="surface-card p-4 p-md-5">
              <div className="text-center mb-4">
                <span className="badge rounded-pill badge-soft-purple px-3 py-2 mb-2">
                  EduReserve · Student Registration
                </span>
                <h1 className="h3 fw-bold mb-1">Create Your EduReserve Account</h1>
                <p className="text-muted small mb-0">
                  Learn. Explore. Reserve. — Register as a student to browse courses and reserve seats.
                </p>
              </div>

              <AlertBanner
                variant="danger"
                message={apiError}
                onClose={() => setApiError('')}
              />

              <form onSubmit={handleSubmit} noValidate>
                <div className="row">
                  <div className="col-md-6">
                    <FormInput
                      name="full_name"
                      label="Full Name"
                      value={form.full_name}
                      onChange={handleChange}
                      placeholder="e.g. Ananya Rao"
                      error={fieldErrors.full_name}
                      autoComplete="name"
                      required
                    />
                  </div>
                  <div className="col-md-6">
                    <FormInput
                      name="email"
                      label="Email Address"
                      type="email"
                      value={form.email}
                      onChange={handleChange}
                      placeholder="you@student.edu"
                      error={fieldErrors.email}
                      autoComplete="email"
                      required
                    />
                  </div>
                </div>

                <div className="row">
                  <div className="col-md-7 mb-3">
                    <label htmlFor="programme" className="form-label fw-medium text-dark">
                      Programme <span className="text-danger">*</span>
                    </label>
                    <input
                      id="programme"
                      name="programme"
                      list="programmeOptions"
                      className={`form-control${fieldErrors.programme ? ' is-invalid' : ''}`}
                      value={form.programme}
                      onChange={handleChange}
                      placeholder="Select or type your programme"
                      required
                    />
                    <datalist id="programmeOptions">
                      {PROGRAMMES.map((prog) => (
                        <option key={prog} value={prog} />
                      ))}
                    </datalist>
                    {fieldErrors.programme && (
                      <div className="invalid-feedback d-block">{fieldErrors.programme}</div>
                    )}
                  </div>

                  <div className="col-md-5 mb-3">
                    <label htmlFor="semester" className="form-label fw-medium text-dark">
                      Current Semester <span className="text-danger">*</span>
                    </label>
                    <select
                      id="semester"
                      name="semester"
                      className={`form-select${fieldErrors.semester ? ' is-invalid' : ''}`}
                      value={form.semester}
                      onChange={handleChange}
                      required
                    >
                      {Array.from({ length: 12 }, (_, idx) => idx + 1).map((sem) => (
                        <option key={sem} value={String(sem)}>
                          Semester {sem}
                        </option>
                      ))}
                    </select>
                    {fieldErrors.semester && (
                      <div className="invalid-feedback d-block">{fieldErrors.semester}</div>
                    )}
                  </div>
                </div>

                <div className="row">
                  <div className="col-md-6">
                    <FormInput
                      name="student_number"
                      label="Student ID (Optional)"
                      value={form.student_number}
                      onChange={handleChange}
                      placeholder="Auto-generated if left blank"
                      error={fieldErrors.student_number}
                      helpText="Leave blank to generate a unique STU-YYYY-XXXXX ID."
                    />
                  </div>
                  <div className="col-md-6">
                    <FormInput
                      name="phone"
                      label="Phone Number (Optional)"
                      type="tel"
                      value={form.phone}
                      onChange={handleChange}
                      placeholder="+91-9876543210"
                      error={fieldErrors.phone}
                      autoComplete="tel"
                    />
                  </div>
                </div>

                <div className="row">
                  <div className="col-md-6">
                    <FormInput
                      name="password"
                      label="Password"
                      type="password"
                      value={form.password}
                      onChange={handleChange}
                      placeholder="Min 8 chars, upper, lower, digit"
                      error={fieldErrors.password}
                      autoComplete="new-password"
                      required
                    />
                  </div>
                  <div className="col-md-6">
                    <FormInput
                      name="confirm_password"
                      label="Confirm Password"
                      type="password"
                      value={form.confirm_password}
                      onChange={handleChange}
                      placeholder="Re-enter password"
                      error={fieldErrors.confirm_password}
                      autoComplete="new-password"
                      required
                    />
                  </div>
                </div>

                <div className="d-grid mt-2">
                  <button type="submit" className="btn btn-brand btn-lg" disabled={submitting}>
                    {submitting ? (
                      <>
                        <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true" />
                        Creating account...
                      </>
                    ) : (
                      'Register Student Account'
                    )}
                  </button>
                </div>
              </form>

              <hr className="my-4" style={{ borderColor: 'var(--border-subtle)' }} />
              <p className="text-center small text-muted mb-0">
                Already have an account?{' '}
                <Link to="/login" className="fw-semibold text-decoration-none">
                  Log in here
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
