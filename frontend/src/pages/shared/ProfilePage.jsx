import { useEffect, useState } from 'react';
import { AlertBanner, FormInput, LoadingSpinner } from '../../components';
import { useAuth } from '../../hooks/useAuth';
import { formatDate, getRoleLabel } from '../../utils/formatters';
import { extractApiError, validatePassword } from '../../utils/validators';

export default function ProfilePage() {
  const { user, refreshUser, updateUserProfile } = useAuth();

  const [loadingProfile, setLoadingProfile] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [profileForm, setProfileForm] = useState({
    full_name: '',
    programme: '',
    semester: '1',
    phone: '',
    department: '',
    designation: '',
  });
  const [profileErrors, setProfileErrors] = useState({});
  const [profileMessage, setProfileMessage] = useState('');
  const [profileApiError, setProfileApiError] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [passwordForm, setPasswordForm] = useState({
    current_password: '',
    new_password: '',
    confirm_new_password: '',
  });
  const [passwordErrors, setPasswordErrors] = useState({});
  const [passwordMessage, setPasswordMessage] = useState('');
  const [passwordApiError, setPasswordApiError] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const syncFormFromUser = (u) => {
    if (!u) return;
    setProfileForm({
      full_name: u.full_name || '',
      programme: u.student?.programme || '',
      semester: String(u.student?.semester || 1),
      phone: u.student?.phone || '',
      department: u.coordinator?.department || '',
      designation: u.coordinator?.designation || '',
    });
  };

  useEffect(() => {
    let active = true;
    async function loadLatestProfile() {
      setLoadingProfile(true);
      setLoadError('');
      try {
        const fresh = await refreshUser();
        if (active) syncFormFromUser(fresh);
      } catch (err) {
        if (active) {
          const parsed = extractApiError(err, 'Failed to load profile.');
          setLoadError(parsed.message);
          syncFormFromUser(user);
        }
      } finally {
        if (active) setLoadingProfile(false);
      }
    }

    loadLatestProfile();
    return () => {
      active = false;
    };
  }, [refreshUser]);

  const handleProfileChange = (event) => {
    const { name, value } = event.target;
    setProfileForm((prev) => ({ ...prev, [name]: value }));
    setProfileErrors((prev) => ({ ...prev, [name]: '' }));
    setProfileMessage('');
    setProfileApiError('');
  };

  const handlePasswordChange = (event) => {
    const { name, value } = event.target;
    setPasswordForm((prev) => ({ ...prev, [name]: value }));
    setPasswordErrors((prev) => ({ ...prev, [name]: '' }));
    setPasswordMessage('');
    setPasswordApiError('');
  };

  const handleProfileSubmit = async (event) => {
    event.preventDefault();
    const errs = {};
    if (profileForm.full_name.trim().length < 2) {
      errs.full_name = 'Full name must be at least 2 characters.';
    }
    if (user?.role === 'student') {
      if (profileForm.programme.trim().length < 2) {
        errs.programme = 'Programme is required.';
      }
      const sem = Number(profileForm.semester);
      if (!Number.isInteger(sem) || sem < 1 || sem > 12) {
        errs.semester = 'Semester must be between 1 and 12.';
      }
    }
    if (user?.role === 'coordinator') {
      if (profileForm.department.trim().length < 2) {
        errs.department = 'Department is required.';
      }
      if (profileForm.designation.trim().length < 2) {
        errs.designation = 'Designation is required.';
      }
    }

    if (Object.keys(errs).length > 0) {
      setProfileErrors(errs);
      return;
    }

    setSavingProfile(true);
    setProfileApiError('');
    setProfileMessage('');
    try {
      const payload = { full_name: profileForm.full_name.trim() };
      if (user?.role === 'student') {
        payload.programme = profileForm.programme.trim();
        payload.semester = Number(profileForm.semester);
        payload.phone = profileForm.phone.trim();
      } else if (user?.role === 'coordinator') {
        payload.department = profileForm.department.trim();
        payload.designation = profileForm.designation.trim();
      }

      const updated = await updateUserProfile(payload);
      syncFormFromUser(updated);
      setProfileMessage('Profile updated successfully.');
    } catch (err) {
      const parsed = extractApiError(err, 'Unable to update profile.');
      setProfileApiError(parsed.message);
      setProfileErrors(parsed.fieldErrors);
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (event) => {
    event.preventDefault();
    const errs = {};
    if (!passwordForm.current_password) {
      errs.current_password = 'Current password is required.';
    }
    const pwErr = validatePassword(passwordForm.new_password);
    if (pwErr) {
      errs.new_password = pwErr;
    }
    if (passwordForm.new_password !== passwordForm.confirm_new_password) {
      errs.confirm_new_password = 'New passwords do not match.';
    }
    if (Object.keys(errs).length > 0) {
      setPasswordErrors(errs);
      return;
    }

    setSavingPassword(true);
    setPasswordApiError('');
    setPasswordMessage('');
    try {
      await updateUserProfile({
        current_password: passwordForm.current_password,
        new_password: passwordForm.new_password,
      });
      setPasswordForm({
        current_password: '',
        new_password: '',
        confirm_new_password: '',
      });
      setPasswordMessage('Password changed successfully.');
    } catch (err) {
      const parsed = extractApiError(err, 'Unable to change password.');
      setPasswordApiError(parsed.message);
      setPasswordErrors(parsed.fieldErrors);
    } finally {
      setSavingPassword(false);
    }
  };

  if (loadingProfile) {
    return <LoadingSpinner label="Loading your profile..." />;
  }

  return (
    <div>
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-2 mb-4">
        <div>
          <h1 className="h3 fw-bold mb-1">My Profile</h1>
          <p className="text-muted mb-0">
            Review your EduReserve account details, academic credentials, and password settings.
          </p>
        </div>
        <span className="badge rounded-pill badge-soft-purple px-3 py-2 align-self-start">
          {getRoleLabel(user?.role)}
        </span>
      </div>

      <AlertBanner
        variant="danger"
        message={loadError}
        onClose={() => setLoadError('')}
      />

      <div className="row g-4">
        <div className="col-lg-7">
          <div className="surface-card p-4">
            <h2 className="h5 fw-bold mb-3">Profile Details</h2>
            <AlertBanner
              variant="success"
              message={profileMessage}
              onClose={() => setProfileMessage('')}
            />
            <AlertBanner
              variant="danger"
              message={profileApiError}
              onClose={() => setProfileApiError('')}
            />

            <form onSubmit={handleProfileSubmit} noValidate>
              <FormInput
                name="full_name"
                label="Full Name"
                value={profileForm.full_name}
                onChange={handleProfileChange}
                error={profileErrors.full_name}
                required
              />

              <div className="row">
                <div className="col-md-6">
                  <FormInput
                    name="email_readonly"
                    label="Email Address"
                    value={user?.email || ''}
                    disabled
                  />
                </div>
                <div className="col-md-6">
                  <FormInput
                    name="member_since"
                    label="Member Since"
                    value={formatDate(user?.created_at)}
                    disabled
                  />
                </div>
              </div>

              {user?.role === 'student' && (
                <>
                  <div className="row">
                    <div className="col-md-6">
                      <FormInput
                        name="student_number_readonly"
                        label="Student ID"
                        value={user?.student?.student_number || '—'}
                        disabled
                      />
                    </div>
                    <div className="col-md-6">
                      <FormInput
                        name="phone"
                        label="Phone Number"
                        value={profileForm.phone}
                        onChange={handleProfileChange}
                        error={profileErrors.phone}
                        placeholder="+91-9876543210"
                      />
                    </div>
                  </div>
                  <div className="row">
                    <div className="col-md-7">
                      <FormInput
                        name="programme"
                        label="Programme"
                        value={profileForm.programme}
                        onChange={handleProfileChange}
                        error={profileErrors.programme}
                        required
                      />
                    </div>
                    <div className="col-md-5 mb-3">
                      <label htmlFor="semester" className="form-label fw-medium text-dark">
                        Current Semester <span className="text-danger">*</span>
                      </label>
                      <select
                        id="semester"
                        name="semester"
                        className={`form-select${profileErrors.semester ? ' is-invalid' : ''}`}
                        value={profileForm.semester}
                        onChange={handleProfileChange}
                      >
                        {Array.from({ length: 12 }, (_, idx) => idx + 1).map((sem) => (
                          <option key={sem} value={String(sem)}>
                            Semester {sem}
                          </option>
                        ))}
                      </select>
                      {profileErrors.semester && (
                        <div className="invalid-feedback d-block">{profileErrors.semester}</div>
                      )}
                    </div>
                  </div>
                </>
              )}

              {user?.role === 'coordinator' && (
                <div className="row">
                  <div className="col-md-4">
                    <FormInput
                      name="employee_id_readonly"
                      label="Employee ID"
                      value={user?.coordinator?.employee_id || '—'}
                      disabled
                    />
                  </div>
                  <div className="col-md-4">
                    <FormInput
                      name="department"
                      label="Department"
                      value={profileForm.department}
                      onChange={handleProfileChange}
                      error={profileErrors.department}
                      required
                    />
                  </div>
                  <div className="col-md-4">
                    <FormInput
                      name="designation"
                      label="Designation"
                      value={profileForm.designation}
                      onChange={handleProfileChange}
                      error={profileErrors.designation}
                      required
                    />
                  </div>
                </div>
              )}

              <button type="submit" className="btn btn-brand" disabled={savingProfile}>
                {savingProfile ? (
                  <>
                    <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true" />
                    Saving changes...
                  </>
                ) : (
                  'Save Profile Changes'
                )}
              </button>
            </form>
          </div>
        </div>

        <div className="col-lg-5 d-flex flex-column gap-4">
          <div className="surface-card p-4">
            <h2 className="h5 fw-bold mb-3">Update Password</h2>
            <AlertBanner
              variant="success"
              message={passwordMessage}
              onClose={() => setPasswordMessage('')}
            />
            <AlertBanner
              variant="danger"
              message={passwordApiError}
              onClose={() => setPasswordApiError('')}
            />

            <form onSubmit={handlePasswordSubmit} noValidate>
              <FormInput
                name="current_password"
                label="Current Password"
                type="password"
                value={passwordForm.current_password}
                onChange={handlePasswordChange}
                error={passwordErrors.current_password}
                autoComplete="current-password"
                required
              />
              <FormInput
                name="new_password"
                label="New Password"
                type="password"
                value={passwordForm.new_password}
                onChange={handlePasswordChange}
                error={passwordErrors.new_password}
                autoComplete="new-password"
                required
              />
              <FormInput
                name="confirm_new_password"
                label="Confirm New Password"
                type="password"
                value={passwordForm.confirm_new_password}
                onChange={handlePasswordChange}
                error={passwordErrors.confirm_new_password}
                autoComplete="new-password"
                required
              />
              <button type="submit" className="btn btn-brand-outline w-100" disabled={savingPassword}>
                {savingPassword ? (
                  <>
                    <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true" />
                    Updating password...
                  </>
                ) : (
                  'Change Password'
                )}
              </button>
            </form>
          </div>

          {user?.role === 'student' && (
            <div className="surface-card p-4">
              <h2 className="h5 fw-bold mb-2">Completed Prerequisites</h2>
              <p className="text-muted small mb-3">
                Prior courses recorded on your academic transcript for prerequisite checks.
              </p>
              {Array.isArray(user.completed_courses) && user.completed_courses.length > 0 ? (
                <div className="d-flex flex-column gap-2">
                  {user.completed_courses.map((item) => (
                    <div
                      key={item.id}
                      className="d-flex align-items-center justify-content-between p-2 rounded-3 border"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <div>
                        <div className="fw-semibold small">{item.course_code}</div>
                        <div className="text-muted small">{item.course_title}</div>
                      </div>
                      <span className="badge rounded-pill badge-soft-purple">
                        {item.grade || item.term_completed}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-muted small py-2">
                  No completed prerequisite courses recorded yet.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
